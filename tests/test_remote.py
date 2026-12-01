"""Tests for pure-Python QR SVG encoding and WebSocket Wi-Fi Presenter Remote relay."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.main import app, remote_hub
from backend.qr import encode_qr_matrix, render_qr_svg
from backend.remote import discover_lan_ips, is_local_client

client = TestClient(app)


def test_qr_encoder_versions_and_finder_patterns() -> None:
    for payload, expected_size in [
        ("http://10.0.0.1", 25),
        ("http://10.21.156.1:8000/remote?pin=4829", 29),
        ("https://gridspan.local/" + "a" * 70, 41),
        ("https://gridspan.local/" + "b" * 100, 41),
    ]:
        matrix = encode_qr_matrix(payload)
        assert len(matrix) == expected_size
        assert all(len(row) == expected_size for row in matrix)
        # Top-left 7x7 finder outer ring corner checks
        assert matrix[0][0] is True
        assert matrix[0][6] is True
        assert matrix[6][0] is True
        assert matrix[1][1] is False
        assert matrix[3][3] is True

    svg = render_qr_svg("http://192.168.1.42:8000/remote?pin=1234")
    assert svg.startswith('<svg xmlns="http://www.w3.org/2000/svg"')
    assert 'shape-rendering="crispEdges"' in svg
    assert "<path d=" in svg

    with pytest.raises(ValueError):
        encode_qr_matrix("x" * 140)


def test_local_client_and_lan_discovery() -> None:
    assert is_local_client("127.0.0.1")
    assert is_local_client("::1")
    assert is_local_client("localhost")
    assert is_local_client("testclient")
    assert not is_local_client("192.168.1.25")
    assert not is_local_client("10.21.156.5")
    assert not is_local_client(None)

    ips = discover_lan_ips()
    assert len(ips) >= 1


def test_remote_info_and_pin_rotation() -> None:
    res = client.get("/api/remote/info")
    assert res.status_code == 200
    data = res.json()
    assert data["trusted"] is True
    assert len(data["pin"]) == 4
    assert data["pin"].isdigit()
    assert data["remoteUrl"].endswith(f"/remote?pin={data['pin']}")
    assert "<svg" in data["qrSvg"]

    old_pin = data["pin"]
    rot = client.post("/api/remote/regenerate-pin")
    assert rot.status_code == 200
    rot_data = rot.json()
    assert rot_data["pin"] != old_pin
    assert len(rot_data["pin"]) == 4
    assert rot_data["pin"].isdigit()


def test_websocket_remote_auth_relay_and_cached_sync() -> None:
    info = client.get("/api/remote/info").json()
    pin = info["pin"]

    # Wrong PIN is rejected immediately with auth_error
    with client.websocket_connect("/ws/remote?role=remote&pin=0000") as bad_ws:
        err = bad_ws.receive_json()
        assert err["type"] == "auth_error"

    # Host connects, pushes topology & state, remote joins and relays commands
    with client.websocket_connect("/ws/remote?role=host") as host_ws:
        ready = host_ws.receive_json()
        assert ready["type"] == "host_ready"
        assert ready["pin"] == pin

        host_ws.send_json({"type": "topology_sync", "traceVersion": 1, "mstWeight": 35.0})
        host_ws.send_json({"type": "state_sync", "traceVersion": 1, "stepIndex": 4, "isPlaying": False})

        with client.websocket_connect(f"/ws/remote?role=remote&pin={pin}") as remote_ws:
            r_ready = remote_ws.receive_json()
            assert r_ready["type"] == "remote_ready"
            assert r_ready["hostConnected"] is True

            cached_topo = remote_ws.receive_json()
            assert cached_topo["type"] == "topology_sync"
            assert cached_topo["mstWeight"] == 35.0

            cached_state = remote_ws.receive_json()
            assert cached_state["type"] == "state_sync"
            assert cached_state["stepIndex"] == 4

            count_msg = host_ws.receive_json()
            assert count_msg["type"] == "remote_count"
            assert count_msg["remoteCount"] == 1

            # Latency ping/pong
            remote_ws.send_json({"type": "ping", "ts": 1234.5})
            pong = remote_ws.receive_json()
            assert pong["type"] == "pong"
            assert pong["ts"] == 1234.5

            # Command relay & ack
            remote_ws.send_json(
                {
                    "type": "cmd",
                    "cmdId": "c1",
                    "action": "set_algorithm",
                    "payload": {"algorithm": "kruskals"},
                }
            )
            relayed = host_ws.receive_json()
            assert relayed["type"] == "cmd"
            assert relayed["action"] == "set_algorithm"
            assert relayed["payload"] == {"algorithm": "kruskals"}

            host_ws.send_json(
                {
                    "type": "ack",
                    "targetRemoteId": relayed["remoteId"],
                    "cmdId": "c1",
                }
            )
            ack = remote_ws.receive_json()
            assert ack["type"] == "ack"
            assert ack["cmdId"] == "c1"

        # Verify remote disconnect notified host
        after_leave = host_ws.receive_json()
        assert after_leave["type"] == "remote_count"
        assert after_leave["remoteCount"] == 0

    assert remote_hub.host_ws is None


def test_remote_spa_route_serves_html() -> None:
    res = client.get("/remote?pin=1234")
    assert res.status_code == 200
    assert "text/html" in res.headers.get("content-type", "") or "message" in res.json()


def test_websocket_finale_commands_and_state_sync() -> None:
    info = client.get("/api/remote/info").json()
    pin = info["pin"]

    with client.websocket_connect("/ws/remote?role=host") as host_ws:
        host_ws.receive_json()  # host_ready
        host_ws.send_json({"type": "topology_sync", "traceVersion": 2, "mstWeight": 42.0})
        host_ws.send_json(
            {
                "type": "state_sync",
                "traceVersion": 2,
                "stepIndex": 1,
                "isPlaying": False,
                "finaleOpen": False,
                "finalePulseNonce": 0,
            }
        )

        with client.websocket_connect(f"/ws/remote?role=remote&pin={pin}") as remote_ws:
            remote_ws.receive_json()  # remote_ready
            cached_topo = remote_ws.receive_json()
            assert cached_topo["type"] == "topology_sync"
            cached_state = remote_ws.receive_json()
            assert cached_state["type"] == "state_sync"
            assert cached_state["finaleOpen"] is False

            host_ws.receive_json()  # remote_count = 1

            for idx, action in enumerate(
                ["open_finale", "pulse_finale", "replay_finale", "close_finale"], start=1
            ):
                remote_ws.send_json(
                    {
                        "type": "cmd",
                        "cmdId": f"fin-{idx}",
                        "action": action,
                        "payload": {},
                    }
                )
                relayed = host_ws.receive_json()
                assert relayed["type"] == "cmd"
                assert relayed["action"] == action

            host_ws.send_json(
                {
                    "type": "state_sync",
                    "traceVersion": 2,
                    "stepIndex": 1,
                    "isPlaying": False,
                    "finaleOpen": True,
                    "finalePulseNonce": 1,
                }
            )
            synced = remote_ws.receive_json()
            assert synced["type"] == "state_sync"
            assert synced["finaleOpen"] is True
            assert synced["finalePulseNonce"] == 1
