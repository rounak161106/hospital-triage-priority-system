"""FastAPI server for GridSpan — serving pure-Python MST traces and static UI."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from dsa.mst import run_kruskals_trace, run_prims_trace
from dsa.presets import PRESETS, build_graph_from_dict

from .qr import render_qr_svg
from .remote import RemoteHub, discover_lan_ips, is_local_client
from .schemas import RunMSTRequest

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

remote_hub = RemoteHub()

app = FastAPI(
    title="GridSpan MST Engine",
    description="Pure-Python Prim's and Kruskal's MST optimizer for Telecom City Grids",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _remote_info_payload(ip: str | None = None) -> dict[str, Any]:
    lan_ips = discover_lan_ips()
    selected_ip = ip if ip in lan_ips else lan_ips[0]
    remote_url = f"http://{selected_ip}:{remote_hub.port}/remote?pin={remote_hub.pin}"
    return {
        "trusted": True,
        "pinRequired": True,
        "pin": remote_hub.pin,
        "lanIps": lan_ips,
        "selectedIp": selected_ip,
        "port": remote_hub.port,
        "remoteUrl": remote_url,
        "qrSvg": render_qr_svg(remote_url),
        "hostConnected": remote_hub.host_ws is not None,
        "remoteCount": len(remote_hub.remotes),
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/presets")
def get_presets() -> dict[str, list[dict[str, Any]]]:
    enriched: list[dict[str, Any]] = []
    for preset in PRESETS:
        graph = build_graph_from_dict(preset)
        components = graph.connected_components()
        enriched.append(
            {
                **preset,
                "originalWeight": graph.total_network_weight(),
                "isConnected": len(components) <= 1,
                "componentCount": len(components),
            }
        )
    return {"presets": enriched}


@app.post("/api/run")
def run_mst(payload: RunMSTRequest) -> dict[str, Any]:
    try:
        graph = build_graph_from_dict(payload.model_dump())
    except (ValueError, KeyError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if payload.algorithm == "prims":
        if payload.startNodeId is not None and payload.nodes and not graph.has_node(payload.startNodeId):
            raise HTTPException(
                status_code=400,
                detail=f"Start hub '{payload.startNodeId}' does not exist in the current grid.",
            )
        try:
            return run_prims_trace(graph, start_node_id=payload.startNodeId)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return run_kruskals_trace(graph)


@app.get("/api/remote/info")
def get_remote_info(request: Request, ip: str | None = None) -> dict[str, Any]:
    client_host = request.client.host if request.client else None
    if not is_local_client(client_host):
        return {
            "trusted": False,
            "pinRequired": True,
            "hostConnected": remote_hub.host_ws is not None,
            "remoteCount": len(remote_hub.remotes),
        }
    return _remote_info_payload(ip=ip)


@app.post("/api/remote/regenerate-pin")
async def regenerate_remote_pin(request: Request, ip: str | None = None) -> dict[str, Any]:
    client_host = request.client.host if request.client else None
    if not is_local_client(client_host):
        raise HTTPException(status_code=403, detail="Only the local host can rotate the remote PIN.")
    await remote_hub.regenerate_pin()
    return _remote_info_payload(ip=ip)


@app.websocket("/ws/remote")
async def remote_websocket(
    websocket: WebSocket,
    role: str = "remote",
    pin: str = "",
) -> None:
    client_host = websocket.client.host if websocket.client else None

    if role == "host":
        if not is_local_client(client_host):
            await websocket.close(code=4403)
            return
        await remote_hub.connect_host(websocket)
        try:
            while True:
                data = await websocket.receive_json()
                if isinstance(data, dict):
                    await remote_hub.handle_host_message(data)
        except (WebSocketDisconnect, RuntimeError, ValueError):
            await remote_hub.disconnect_host(websocket)
        return

    if pin != remote_hub.pin:
        await websocket.accept()
        await websocket.send_json(
            {"type": "auth_error", "detail": "Invalid 4-digit pairing PIN."}
        )
        await websocket.close(code=4401)
        return

    remote_id = await remote_hub.connect_remote(websocket)
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict):
                await remote_hub.handle_remote_message(remote_id, websocket, data)
    except (WebSocketDisconnect, RuntimeError, ValueError):
        await remote_hub.disconnect_remote(remote_id)


if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/{full_path:path}")
def serve_frontend(full_path: str) -> Any:
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API route not found")

    if FRONTEND_DIST.is_dir():
        dist_root = FRONTEND_DIST.resolve()
        requested = (FRONTEND_DIST / full_path).resolve()
        if full_path and requested.is_file() and requested.is_relative_to(dist_root):
            return FileResponse(requested)
        index_html = FRONTEND_DIST / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)

    return {
        "message": "GridSpan API is running. Build frontend/dist or run Vite dev server for the UI.",
        "docs": "/docs",
    }
