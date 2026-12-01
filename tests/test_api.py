"""Integration tests for FastAPI GridSpan endpoints."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_presets_endpoint() -> None:
    res = client.get("/api/presets")
    assert res.status_code == 200
    payload = res.json()
    assert len(payload["presets"]) == 5
    assert payload["presets"][0]["id"] == "metro-core-ring"
    tangled = payload["presets"][4]
    assert tangled["id"] == "tangled-mega-web"
    assert tangled["isConnected"] is True
    assert len(tangled["nodes"]) == 14
    assert len(tangled["edges"]) == 36
    assert tangled["originalWeight"] == 671.0

    prim_res = client.post(
        "/api/run",
        json={
            "algorithm": "prims",
            "startNodeId": tangled["defaultStartNodeId"],
            "nodes": tangled["nodes"],
            "edges": tangled["edges"],
        },
    )
    assert prim_res.status_code == 200
    prim_data = prim_res.json()
    assert prim_data["mstWeight"] == 97.0
    assert prim_data["savingsPct"] == 85.5

    kruskal_res = client.post(
        "/api/run",
        json={
            "algorithm": "kruskals",
            "nodes": tangled["nodes"],
            "edges": tangled["edges"],
        },
    )
    assert kruskal_res.status_code == 200
    assert kruskal_res.json()["mstWeight"] == 97.0
    assert set(kruskal_res.json()["mstEdgeIds"]) == set(prim_data["mstEdgeIds"])


def test_run_prims_and_kruskals_parity_via_api() -> None:
    presets_res = client.get("/api/presets")
    metro = presets_res.json()["presets"][0]

    prim_res = client.post(
        "/api/run",
        json={
            "algorithm": "prims",
            "startNodeId": "D",
            "nodes": metro["nodes"],
            "edges": metro["edges"],
        },
    )
    assert prim_res.status_code == 200
    prim_data = prim_res.json()
    assert prim_data["startNodeId"] == "D"
    assert prim_data["mstWeight"] == 35.0

    kruskal_res = client.post(
        "/api/run",
        json={
            "algorithm": "kruskals",
            "nodes": metro["nodes"],
            "edges": metro["edges"],
        },
    )
    assert kruskal_res.status_code == 200
    kruskal_data = kruskal_res.json()
    assert kruskal_data["mstWeight"] == prim_data["mstWeight"]


def test_run_invalid_start_node_returns_400() -> None:
    presets_res = client.get("/api/presets")
    metro = presets_res.json()["presets"][0]

    res = client.post(
        "/api/run",
        json={
            "algorithm": "prims",
            "startNodeId": "NON_EXISTENT",
            "nodes": metro["nodes"],
            "edges": metro["edges"],
        },
    )
    assert res.status_code == 400


def test_run_self_loop_returns_400() -> None:
    res = client.post(
        "/api/run",
        json={
            "algorithm": "kruskals",
            "nodes": [{"id": "A", "label": "A", "x": 100, "y": 100}],
            "edges": [{"id": "e1", "u": "A", "v": "A", "weight": 5}],
        },
    )
    assert res.status_code == 400


def test_unknown_api_route_returns_404() -> None:
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
