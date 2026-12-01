"""FastAPI server for GridSpan — serving pure-Python MST traces and static UI."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from dsa.mst import run_kruskals_trace, run_prims_trace
from dsa.presets import PRESETS, build_graph_from_dict

from .schemas import RunMSTRequest

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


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
