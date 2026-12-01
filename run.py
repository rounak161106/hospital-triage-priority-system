"""Single-command local production launcher for GridSpan (with same-Wi-Fi Remote support)."""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

import uvicorn

from backend.remote import discover_lan_ips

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


def _parse_port() -> int:
    for idx, arg in enumerate(sys.argv[1:], start=1):
        if arg == "--port" and idx + 1 < len(sys.argv):
            try:
                port = int(sys.argv[idx + 1])
                if 1 <= port <= 65535:
                    return port
            except ValueError:
                pass
    return 8000


def main() -> None:
    ensure_frontend_built()
    port = _parse_port()
    os.environ["GRIDSPAN_PORT"] = str(port)

    local_only = "--localhost" in sys.argv
    bind_host = "127.0.0.1" if local_only else "0.0.0.0"
    local_url = f"http://127.0.0.1:{port}"
    lan_ips = discover_lan_ips()
    primary_ip = lan_ips[0]

    print(f"Starting GridSpan at {local_url}")
    if not local_only:
        print(f"Wi-Fi Presenter Remote ready at http://{primary_ip}:{port}/remote")
        print("Open 'Remote' in the top bar for the instant-pair QR code and 4-digit PIN.")
    if "--no-browser" not in sys.argv:
        threading.Thread(target=open_browser_later, args=(local_url,), daemon=True).start()
    uvicorn.run("backend.main:app", host=bind_host, port=port, log_level="info")


if __name__ == "__main__":
    main()
