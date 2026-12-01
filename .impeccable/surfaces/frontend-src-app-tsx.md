---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

# Surface Brief: Telecom Fiber-Optic Grid MST Optimizer (`frontend/src/App.tsx`)

- **Mode:** Operate
- **Audience & Job:** CSM228 Data Structures student presenting live over online screen-share; course evaluator inspecting Prim's vs. Kruskal's execution, changing Prim's starting hub, editing graph weights/nodes, and verifying live DS state against Python implementation.
- **Constraints:** Minimalist single-page layout (zero complex dashboards, CAPEX ledgers, or sever/mandatory workflows); 100% local/offline-safe pure SVG graph canvas (no Mapbox tiles or external APIs); easy starting-node selection for Prim's algorithm; exact 5 UI areas only.

## Direction contract

THESIS: Every step of Prim's and Kruskal's is shown as a civil-survey fiber trenching pass that turns a tangled city-hub candidate mesh into one unmistakable minimum-cost backbone, refusing the generic dark-slate neon-glow node visualizer.

OWN-WORLD: Architectural Utility Trench Survey — crisp daylight survey paper (`#F5F6F3`) with faint `1px` drafting ticks (`#DDE2D9`), deep carbon slate ink (`#151C24`), deep cobalt primary shell accent (`#1D4ED8`) and active control indicator, warm amber (`#D97706`) for candidate edge evaluation, emerald conduit (`#0D7A5F`) for MST-accepted links, crisp crimson (`#C81E1E`) with dashed reject flash for cycle/visited pruning, and `Schibsted Grotesk` paired with tabular `Chivo Mono` strictly for edge weights, node IDs, and DS indices.

STORY: The viewer switches between Prim's and Kruskal's at top left, selects a city-hub preset or clicks to add/edit hubs and cable weights or pick Prim's starting hub directly on the canvas, hits Play (or steps manually) while reading the single-line plain-English explanation and watching the live Min-Heap or Sorted Edges + Union-Find components mutate in sync, and finally watches all unused candidate routes smoothly fade away so the optimal Minimum Spanning Tree and Original-vs-MST cost savings emerge clearly.

FIRST VIEWPORT: Full-height single-screen workspace (`100dvh` on desktop, scrolling cleanly on narrow screens): compact `56px` top bar holding product title (`GridSpan`), Prim's/Kruskal's segmented switch, preset selector, and canvas edit/start-node hint; dominant centered pure-SVG Graph Canvas (`~68%` width) over subtle survey gridlines with anchored bottom playback bar (`Play/Pause`, `Step Back`, `Step Forward`, `Speed`, `Reset`) and 1-line plain-English caption bar directly beneath/above it; compact `320px–360px` right inspector rail divided by `1px` hairlines showing only Original Weight vs. Resultant MST Weight summary and the active DS live state (`IndexedBinaryMinHeap` for Prim's; `MergeSort` edge queue + `DisjointSet` components for Kruskal's).

FORM: Candidate 4 of 7 grounded directions (Architectural Utility Trench Survey), raised with hairline structural dividers (`design-annual-s-plate-section`), weight-encoded edge hierarchy (`notation-diagram-systems-star-atlas`), unambiguous state stamping (`vernacular-ephemera-jet-age-ticket-wallet`), subtle canvas-only survey grid (`crouwel-grid-specimen`), and tabular DS column alignment (`signals-instruments-split-flap-concourse`). seed:4afc2b6f2b57d28a.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
