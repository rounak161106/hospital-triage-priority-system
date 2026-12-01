# GridSpan — Telecom Fiber-Optic MST Optimizer

**CSM228 – Data Structures Continuous Assessment Project**

GridSpan demonstrates how **Prim's** and **Kruskal's** Minimum Spanning Tree (MST) algorithms solve real-world **Telecom & Fiber-Optic City Grid Cost Optimization**, transforming a cluttered candidate trenching mesh into an optimal minimum-cost backbone.

Every algorithm trace is powered by **100% dependency-free, from-scratch Python data structures** in `dsa/` (no `heapq`, `networkx`, `collections.deque`, or built-in `.sort()` / `sorted()`).

---

## Quick Start (Single-Command Local Launch)

```bash
pip install -r requirements.txt
python run.py
```

Open `http://127.0.0.1:8000` (opened automatically unless `--no-browser` is passed).

> `run.py` automatically builds `frontend/dist` if it does not yet exist and serves both the FastAPI trace engine and the compiled React + GSAP frontend from one offline-safe origin.

---

## Implemented Data Structures (`dsa/`)

| Structure | File | Complexity | Role |
|---|---|---|---|
| `AdjacencyListGraph` | [`dsa/graph.py`](dsa/graph.py) | $O(V + E)$ space | Undirected weighted city-hub graph + weight/node editing |
| `IndexedBinaryMinHeap` | [`dsa/min_heap.py`](dsa/min_heap.py) | $O(\log V)$ `push`, `pop_min`, `decrease_key` | Prim's greedy frontier with `_pos[]` index lookup |
| `DisjointSet` | [`dsa/disjoint_set.py`](dsa/disjoint_set.py) | $O(\alpha(V))$ amortized `find` / `union` | Kruskal's cycle detection (Path Compression + Union by Rank) |
| `merge_sort` | [`dsa/sorting.py`](dsa/sorting.py) | $O(E \log E)$ worst-case, stable | Global candidate link ordering for Kruskal's |
| `BFSQueue` | [`dsa/queue.py`](dsa/queue.py) | $O(1)$ amortized `enqueue` / `dequeue` | Connected component discovery & Minimum Spanning Forest support |

---

## Features

- **100% Local Pure-SVG Graph Canvas:** Survey drafting grid with 4 telecom presets (`Metro Core Ring`, `Regional Fiber Mesh`, `Dense Cross-Grid`, `Split Archipelago`) plus live `Add Hub`, `Link Hubs`, drag-to-reposition, and inline edge-weight editing.
- **Prim's Start-Hub Selection:** Switch Prim's starting hub directly by clicking any hub on the canvas or choosing from the **Start Hub** dropdown.
- **GSAP Step Choreography:** Highlights candidate links being evaluated, draws accepted MST conduits in emerald, flashes rejected cycle/visited links in crimson, and smoothly fades out all unused edges at completion.
- **Playback & Single-Line Explanation:** `Play`, `Pause`, `Back`, `Forward`, `Reset`, and `Speed` slider paired with a plain-English caption for every step.
- **Focused Live DS Inspector:** Displays `Original Weight` vs. `Resultant MST Weight` alongside the active structure (`IndexedBinaryMinHeap` for Prim's; `DisjointSet` components + `MergeSort` sorted edges for Kruskal's).

---

## Deliverables & Verification

- **Automated Tests & Checks:**
  ```bash
  python -m pytest -v
  python -m ruff check dsa backend tests
  python -m mypy dsa backend tests --ignore-missing-imports
  cd frontend && npm run build && npm run lint
  ```
- **Presentation Generator:** `python scripts/generate_presentation.py` builds `GridSpan_CSM228_Presentation.pptx` covering Problem Statement, Objectives, Data Structures Used, Implementation, and Working Methodology with speaker notes.
- **Viva Preparation:** See [`VIVA_AND_DEMO_GUIDE.md`](VIVA_AND_DEMO_GUIDE.md).
