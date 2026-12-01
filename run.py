"""Single-command local production launcher for GridSpan."""

from __future__ import annotations

import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

import uvicorn

ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR / "frontend"
DIST_INDEX = FRONTEND_DIR / "dist" / "index.html"


def ensure_frontend_built() -> None:
    if DIST_INDEX.is_file():
        return
    print("Building frontend bundle into frontend/dist ...")
    npm_cmd = "npm.cmd" if sys.platform.startswith("win") else "npm"
    subprocess.run([npm_cmd, "run", "build"], cwd=FRONTEND_DIR, check=True)


def open_browser_later(url: str) -> None:
    time.sleep(1.1)
    webbrowser.open(url)


def main() -> None:
    ensure_frontend_built()
    host = "127.0.0.1"
    port = 8000
    url = f"http://{host}:{port}"
    print(f"Starting GridSpan at {url}")
    if "--no-browser" not in sys.argv:
        threading.Thread(target=open_browser_later, args=(url,), daemon=True).start()
    uvicorn.run("backend.main:app", host=host, port=port, log_level="info")


if __name__ == "__main__":
    main()
