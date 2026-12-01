# GridSpan — CSM228 Viva Q&A & Live Demo Script

## 1. 3-Minute Live Screen-Share Demo Script

1. **Launch & Problem Framing (30s):**
   - Run `python run.py` and show `http://127.0.0.1:8000` (runs 100% locally offline).
   - Point out **Metro Core Ring** (`92` total candidate mesh cost across 7 city hubs and 12 fiber links). Explain that laying every proposed trench wastes capital on redundant cycles.
2. **Prim's Algorithm + Live Min-Heap (60s):**
   - Ensure top switch is on **Prim's** with Start Hub **`A` (Central IX)** (indicated by the blue `START` ring).
   - Click **Play** (or **Forward** step-by-step) and point out:
     - Amber candidate links being relaxed (`Check A–B`, `push B`).
     - **`decrease_key`** event (`Relax B–C (cost 9 < 11): O(log V) decrease_key updates Hub C in Min-Heap`) updating the right-hand **Indexed Binary Min-Heap** table in place.
     - Smooth end-of-algorithm fade-out of unused links, leaving the **35-unit MST** (**62% savings**).
   - **Evaluator Challenge Demo:** Click directly on **Hub `E` (East Relay)** on the canvas (or change **Start Hub** dropdown) -> press **Play** again to prove Prim's discovers links in a different order yet reaches the **exact same optimal MST weight (`35`)**.
3. **Kruskal's Algorithm + Cycle Detection (45s):**
   - Click **Kruskal's** at the top switch.
   - Show the right panel switching to **Disjoint Set Components** and **Sorted Edges (`MergeSort`)**.
   - Step through **B–E (cost 5)** -> point out the crimson dashed flash and caption (`Reject B–E: both hubs share root D — adding it would form a cycle`), then jump/play to completion (`35` cost, `62%` saved).
4. **Live Topology Manipulation & Disconnected Forest (45s):**
   - Click **cost pill `3` (`D–E`)** and change it to `15` -> watch the MST automatically recompute via Python FastAPI.
   - Switch Grid dropdown to **Split Archipelago** -> show the `BFSQueue` notice (`Minimum Spanning Forest across 2 components`).

---

## 2. Anticipated CSM228 Viva Questions & Crisp Answers

### Data Structures Internals
1. **Q: Why did you build an `IndexedBinaryMinHeap` instead of using Python's `heapq`?**
   - **A:** Python's `heapq` does not maintain a `key -> array_index` lookup map, so it cannot perform `decrease_key` in $O(\log V)$ time—it forces lazy deletion with duplicate entries in the heap (growing space/time toward $O(E \log E)$). Our `IndexedBinaryMinHeap` maintains `_pos: dict[str, int]` updated on every `_swap(i, j)`, letting `decrease_key` locate a hub in $O(1)$ and sift up in true $O(\log V)$.
2. **Q: How does your `DisjointSet` achieve near-constant $O(\alpha(V))$ operations?**
   - **A:** It combines two optimizations: **Union by Rank** (always attaching the shorter tree under the taller root to bound height to $O(\log V)$) and iterative two-pass **Path Compression** inside `find()`, which rewires every visited node directly to the component root.
3. **Q: Why implement `MergeSort` instead of `QuickSort` or `.sort()`?**
   - **A:** `MergeSort` guarantees $O(E \log E)$ worst-case time complexity (unlike QuickSort's $O(E^2)$ worst case) and is **stable**, ensuring deterministic edge ordering when multiple links share identical weights.
4. **Q: Why build a custom `BFSQueue` with a `_head` pointer instead of `list.pop(0)`?**
   - **A:** `list.pop(0)` shifts every remaining element in $O(n)$ time, turning BFS into $O(V^2)$. Advancing an integer `_head` index gives $O(1)$ amortized dequeue, with periodic slice compaction when consumed space exceeds half the buffer.
5. **Q: How is the graph stored in memory (`AdjacencyListGraph`)?**
   - **A:** As a dictionary mapping each node ID to a list of `Neighbor(node_id, weight, edge_id)` objects, using $O(V + E)$ space—ideal for sparse and medium telecom city grids compared to an $O(V^2)$ adjacency matrix.

### Algorithms & Proofs
6. **Q: Why do Prim's and Kruskal's always produce the same total MST weight?**
   - **A:** By the **Cut Property** of graphs: for any partition $(S, V \setminus S)$ of vertices, the unique minimum-weight edge crossing the cut belongs to every MST. When edge weights are tied, the resulting tree topologies may differ, but the **total weight is always identical**.
7. **Q: When would you pick Prim's over Kruskal's in production?**
   - **A:** **Prim's** ($O((V + E)\log V)$ with a binary heap, or $O(E + V \log V)$ with a Fibonacci heap) outperforms Kruskal's on **dense graphs** ($E \approx V^2$) or when growing from a specific central exchange hub. **Kruskal's** ($O(E \log E)$) is cleaner and faster on **sparse graphs** ($E \approx V$) or when edges arrive pre-sorted.
8. **Q: Does changing Prim's starting hub change the final MST cost?**
   - **A:** No! As demonstrated live on the canvas, starting at Hub `A` vs. Hub `E` changes the traversal order and heap states, but the final optimal backbone weight remains identical (`35` on Metro Core Ring).
9. **Q: What happens if the telecom network has isolated clusters (disconnected graph)?**
   - **A:** A single spanning tree does not exist. Our `AdjacencyListGraph.connected_components()` uses `BFSQueue` to detect all $k$ components in $O(V + E)$ time, and both Prim's (`component_jump`) and Kruskal's (`target_edges = V - k`) compute the optimal **Minimum Spanning Forest** with matching total weights.
10. **Q: Can Prim's or Kruskal's handle zero or negative weights? What about self-loops?**
    - **A:** Mathematically both Cut and Cycle properties hold for any real edge weights (including zero or negative). In GridSpan, telecom trenching costs must be finite and non-negative (`>= 0` in Python DS, `> 0` in UI editor), and self-loops (`u == v`) or duplicate `(u, v)` edges are explicitly rejected with `ValueError` / HTTP 400.
11. **Q: What is the difference between an MST and Dijkstra's Shortest Path Tree (SPT)?**
    - **A:** Dijkstra minimizes the cumulative distance from a single source to each node individually. Prim's MST minimizes the **total sum of all cable weights** across the entire spanning backbone—even if a two-hop route has slightly higher latency to one node.
12. **Q: How does the frontend ensure animations never diverge from Python DS logic?**
    - **A:** The frontend computes zero MST logic itself. Every click sends the graph payload to FastAPI `POST /api/run`, which runs the pure-Python `dsa/` modules and returns an ordered trace of snapshots (`heap`, `sortedEdges`, `components`, `acceptedEdgeIds`, `rejectedEdgeIds`), which GSAP animates step by step.
