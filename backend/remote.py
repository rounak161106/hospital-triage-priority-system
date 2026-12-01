"""Low-latency WebSocket relay and LAN discovery for GridSpan Wi-Fi Presenter Remote."""

from __future__ import annotations

import os
import secrets
import socket
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect


def _probe_default_lan_ip(target: str) -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect((target, 1))
            ip = sock.getsockname()[0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                return str(ip)
    except OSError:
        return None
    return None


def _ip_priority(ip: str, preferred: set[str]) -> tuple[int, str]:
    if ip in preferred:
        return (0, ip)
    if ip.startswith("192.168.") and not ip.startswith("192.168.56."):
        return (1, ip)
    if ip.startswith("10."):
        return (2, ip)
    if ip.startswith("172."):
        second = int(ip.split(".")[1])
        # Deprioritize common virtual bridge / WSL ranges (172.17-31.*) below real 192.168/10 LANs
        if 16 <= second <= 31:
            return (4, ip)
        return (3, ip)
    return (5, ip)


def discover_lan_ips() -> list[str]:
    """Return non-loopback local IPv4 addresses ranked with the active Wi-Fi interface first."""
    preferred: set[str] = set()
    for probe in ("10.255.255.255", "192.168.1.1"):
        found = _probe_default_lan_ip(probe)
        if found:
            preferred.add(found)

    candidates: set[str] = set(preferred)
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addr = str(info[4][0])
            if (
                addr
                and not addr.startswith("127.")
                and not addr.startswith("0.")
                and not addr.startswith("169.254.")
            ):
                candidates.add(addr)
    except OSError:
        pass

    if not candidates:
        return ["127.0.0.1"]

    return sorted(candidates, key=lambda ip: _ip_priority(ip, preferred))


def is_local_client(client_host: str | None) -> bool:
    """Return True when the request originates from loopback or TestClient."""
    if not client_host:
        return False
    normalized = client_host.strip().lower()
    return normalized in {"127.0.0.1", "::1", "localhost", "testclient", "::ffff:127.0.0.1"}


async def _safe_send(ws: WebSocket, payload: dict[str, Any]) -> bool:
    try:
        await ws.send_json(payload)
        return True
    except (WebSocketDisconnect, RuntimeError, OSError):
        return False


class RemoteHub:
    """In-memory WebSocket relay pairing one local laptop host with Wi-Fi remote controllers."""

    def __init__(self) -> None:
        self.pin: str = self._generate_pin()
        self.port: int = int(os.environ.get("GRIDSPAN_PORT", "8000"))
        self.host_ws: WebSocket | None = None
        self.remotes: dict[str, WebSocket] = {}
        self.last_topology: dict[str, Any] | None = None
        self.last_state: dict[str, Any] | None = None

    @staticmethod
    def _generate_pin(exclude: str | None = None) -> str:
        while True:
            candidate = f"{secrets.randbelow(9000) + 1000}"
            if candidate != exclude:
                return candidate

    async def regenerate_pin(self) -> str:
        """Rotate the 4-digit PIN and disconnect any currently paired remote devices."""
        self.pin = self._generate_pin(exclude=self.pin)
        stale_remotes = list(self.remotes.items())
        self.remotes.clear()
        for _, ws in stale_remotes:
            try:
                await ws.send_json({"type": "auth_error", "detail": "Session PIN rotated on host."})
                await ws.close(code=4402)
            except (WebSocketDisconnect, RuntimeError, OSError):
                pass
        await self._notify_host_remote_count()
        return self.pin

    async def connect_host(self, ws: WebSocket) -> None:
        previous = self.host_ws
        await ws.accept()
        self.host_ws = ws
        if previous is not None and previous is not ws:
            try:
                await previous.close(code=4000)
            except (WebSocketDisconnect, RuntimeError, OSError):
                pass

        await _safe_send(
            ws,
            {
                "type": "host_ready",
                "pin": self.pin,
                "remoteCount": len(self.remotes),
            },
        )
        await self._broadcast_to_remotes(
            {
                "type": "host_status",
                "hostConnected": True,
                "remoteCount": len(self.remotes),
            }
        )

    async def disconnect_host(self, ws: WebSocket) -> None:
        if self.host_ws is not ws:
            return
        self.host_ws = None
        await self._broadcast_to_remotes(
            {
                "type": "host_status",
                "hostConnected": False,
                "remoteCount": len(self.remotes),
            }
        )

    async def connect_remote(self, ws: WebSocket) -> str:
        remote_id = secrets.token_hex(4)
        await ws.accept()
        self.remotes[remote_id] = ws

        await _safe_send(
            ws,
            {
                "type": "remote_ready",
                "remoteId": remote_id,
                "hostConnected": self.host_ws is not None,
                "remoteCount": len(self.remotes),
            },
        )
        if self.last_topology is not None:
            await _safe_send(ws, self.last_topology)
        if self.last_state is not None:
            await _safe_send(ws, self.last_state)

        await self._notify_host_remote_count()
        return remote_id

    async def disconnect_remote(self, remote_id: str) -> None:
        if remote_id in self.remotes:
            del self.remotes[remote_id]
            await self._notify_host_remote_count()

    async def handle_host_message(self, data: dict[str, Any]) -> None:
        msg_type = data.get("type")
        if msg_type == "ping":
            if self.host_ws is not None:
                await _safe_send(self.host_ws, {"type": "pong", "ts": data.get("ts")})
            return

        if msg_type == "topology_sync":
            self.last_topology = data
            await self._broadcast_to_remotes(data)
            return

        if msg_type == "state_sync":
            self.last_state = data
            await self._broadcast_to_remotes(data)
            return

        if msg_type == "ack":
            target_id = data.get("targetRemoteId")
            if isinstance(target_id, str) and target_id in self.remotes:
                await _safe_send(self.remotes[target_id], data)
            else:
                await self._broadcast_to_remotes(data)

    async def handle_remote_message(self, remote_id: str, ws: WebSocket, data: dict[str, Any]) -> None:
        msg_type = data.get("type")
        if msg_type == "ping":
            await _safe_send(
                ws,
                {
                    "type": "pong",
                    "ts": data.get("ts"),
                    "hostConnected": self.host_ws is not None,
                    "remoteCount": len(self.remotes),
                },
            )
            return

        if msg_type == "cmd":
            if self.host_ws is None:
                await _safe_send(
                    ws,
                    {
                        "type": "host_status",
                        "hostConnected": False,
                        "remoteCount": len(self.remotes),
                    },
                )
                return
            forwarded = {
                "type": "cmd",
                "remoteId": remote_id,
                "cmdId": data.get("cmdId"),
                "action": data.get("action"),
                "payload": data.get("payload") or {},
            }
            delivered = await _safe_send(self.host_ws, forwarded)
            if not delivered:
                await self.disconnect_host(self.host_ws)

    async def _notify_host_remote_count(self) -> None:
        if self.host_ws is not None:
            ok = await _safe_send(
                self.host_ws,
                {
                    "type": "remote_count",
                    "remoteCount": len(self.remotes),
                },
            )
            if not ok:
                await self.disconnect_host(self.host_ws)

    async def _broadcast_to_remotes(self, payload: dict[str, Any]) -> None:
        if not self.remotes:
            return
        dead: list[str] = []
        for rid, ws in list(self.remotes.items()):
            ok = await _safe_send(ws, payload)
            if not ok:
                dead.append(rid)
        if dead:
            for rid in dead:
                self.remotes.pop(rid, None)
            await self._notify_host_remote_count()
