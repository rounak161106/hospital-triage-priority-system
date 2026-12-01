# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Python FastAPI backend (pure dependency-free Python data structures in `dsa/`) + React + TypeScript + Vite + GSAP frontend, served as a single production command for zero-friction local demonstration.

## Users

Primary user: Undergraduate computer science student (CSM228 – Data Structures) presenting an individual online Continuous Assessment (CA) project over live screen-share.
Secondary user / audience: Course evaluator (Aryan Kumar) assessing Project Demonstration (10 marks), Project Presentation (10 marks), and Viva (10 marks).

## Product Purpose

Demonstrate how Prim's and Kruskal's Minimum Spanning Tree (MST) algorithms solve real-world Telecom & Fiber-Optic City Grid Network Cost Optimization — transforming a messy weighted candidate network into an optimal minimum-cost spanning backbone while exposing live, step-by-step execution of pure, from-scratch Python data structures.

## Positioning

Unlike generic dark-themed MST toys or black-box visualizers that use library shortcuts (`heapq`, `networkx`, `.sort()`), every visual step is strictly trace-driven by custom, from-scratch Python data structures (`AdjacencyListGraph`, `IndexedBinaryMinHeap` with true $O(\log V)$ `decrease_key`, `DisjointSet` with Path Compression + Union by Rank, custom `MergeSort`, and `BFSQueue` for Minimum Spanning Forest verification) and renders on a 100% local, offline-safe interactive graph canvas.

## Operating Context

- Evaluated live over online video screen-share on a student laptop with strict reliability requirements (single-command local startup, zero external API keys or tile-server dependencies).
- Evaluator may ask the presenter to switch algorithms (Prim's vs. Kruskal's), pick different starting nodes for Prim's algorithm, add/edit nodes or edge weights, scrub step-by-step through edge decisions, or explain Python DS internals during the viva.
- Accompanied by a 5-section native PowerPoint deck (`.pptx` with speaker notes) and a Viva Q&A & Live Demo Script guide.

## Capabilities and Constraints

- Minimalist, uncluttered, strictly single-page UI — no complex dashboards, no CAPEX ledgers, no Sever/Mandatory link simulations, and no scattered data panels.
- Centered interactive pure SVG/Canvas Graph Canvas (100% local/offline-safe — no Mapbox tiles or external API keys) with 3–4 telecom grid presets plus click-to-add/edit nodes and edge weights, and easy click/pick starting node selection for Prim's algorithm.
- Top algorithm switch between Prim's and Kruskal's.
- Smooth GSAP step-by-step animation: highlighting candidate edge under evaluation, animating accepted edges into the MST, briefly flagging rejected edges (cycle formation / already visited), and fading out all unused edges at completion so the MST cleanly emerges.
- Playback controls (`Play`, `Pause`, `Step Back`, `Step Forward`, `Speed`, `Reset`) paired with a single 1-line plain-English caption explaining each step.
- One compact side panel showing ONLY live DS state for the active algorithm (`IndexedBinaryMinHeap` for Prim's; `MergeSort`-ordered Edges + `DisjointSet` components for Kruskal's) and Original Weight vs. Resultant MST Weight.
- Inferred operational detail (from approved plan, not explicitly stated word-for-word by user): support disconnected topologies gracefully via Minimum Spanning Forest detection (`BFSQueue`) and keyboard accessibility for playback controls and canvas interactions.

## Evidence on Hand

- Confirmed CA assessment rubric (30 marks total: Demo 10, Presentation 10, Viva 10), 5 required presentation sections (Problem Statement, Objectives, Data Structures Used, Implementation, Working Methodology), and telecom fiber-optic city grid domain.
- No pre-existing visual assets or customer testimonials (synthetic telecom city-hub topology presets will be authored cleanly for demonstration and labeled as illustrative sample grids).

## Product Principles

1. **Trace fidelity over visual invention:** Every animated step reflects an exact trace emitted by the from-scratch Python DS engine.
2. **Clarity at screen-share distance:** One glance separates candidate, accepted, rejected, and faded-out unused edges alongside live DS state.
3. **Uncluttered single-page focus:** Resist every urge to add extra telemetry cards, ledgers, or side quests beyond the five essential UI components.
4. **Live-demo manipulability:** Switching presets, adding/editing nodes/weights, and picking any Prim's starting hub must be effortless mid-viva.
5. **100% offline-safe reliability:** Pure local assets, self-hosted fonts, and pure SVG graph rendering with zero third-party network dependencies during demo.

## Accessibility & Inclusion

- Visible keyboard focus indicators, 4.5:1+ text contrast, 3:1+ UI component contrast, dual-coding (color + line pattern/icon/label, never color alone) for edge states, and `prefers-reduced-motion` support across GSAP/CSS motion.
