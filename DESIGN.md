---
name: GridSpan
description: Daylight Mineral Light-Table & Signal Atlas design system for interactive telecom fiber-optic MST optimization
colors:
  carbon-fill: "#181A18"
  carbon-hover: "#2C302B"
  carbon-ink: "#FAF8F3"
  shell-base: "#EAE5DB"
  shell-dock: "#EFECE4"
  shell-rail: "#F5F2EA"
  surface-plate: "#FAF8F3"
  ink-primary: "#181A18"
  ink-muted: "#565952"
  hairline: "#D4CDC0"
  hairline-strong: "#B5AE9E"
  state-candidate: "#C76A08"
  state-mst: "#087F5B"
  state-reject: "#C92A2A"
  frontier-ochre: "#A16207"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Onest, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Onest, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.carbon-fill}"
    textColor: "{colors.carbon-ink}"
    rounded: "{rounded.sm}"
    padding: "7px 17px"
  button-primary-hover:
    backgroundColor: "{colors.carbon-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-plate}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "7px 13px"
  algo-tab-active:
    backgroundColor: "{colors.carbon-fill}"
    textColor: "{colors.carbon-ink}"
    rounded: "{rounded.sm}"
    padding: "5px 15px"
---

# Design System: GridSpan

## Overview

**Creative North Star: "Daylight Mineral Light-Table & Signal Atlas"**

GridSpan treats network cost optimization as a single unified daylight engineering light-table rather than a generic dark-blue dashboard framing a bright map. An eleven-step mineral neutral ramp connects the outer shell (`#EAE5DB`), top bar and playback dock (`#EFECE4`), right inspector rail (`#F5F2EA`), and pure-SVG drafting plate (`#FAF8F3`) through `1px` registration hairlines (`#D4CDC0`).

Interactive authority sits in reversed Obsidian Carbon plates (`#181A18`), while saturated color carries strict algorithmic meaning: Solar Amber (`#C76A08`) probes candidate edges and `decrease_key` relaxations, Ochre (`#A16207`) marks Prim's queued heap frontier, Viridian Emerald (`#087F5B`) commits Minimum Spanning Tree conduits, Signal Crimson (`#C92A2A`) flags rejected cycles or visited hubs, and Kruskal's Disjoint-Set clusters carry distinct high-contrast ring swatches across both map hubs and pinned inspector chips.

**Key Characteristics:**
- Unified warm mineral daylight surface across chrome, playback dock, inspector rail, and SVG canvas with zero generic dark-navy outer shell.
- Reversed Obsidian Carbon active controls (`Play`, segmented algorithm switch, Prim's `START` origin hub) with zero decorative gradients, eyebrow kickers, or side-stripe bars.
- Self-hosted offline `.woff2` fonts (`Bricolage Grotesque`, `Onest`, tabular `JetBrains Mono`) bundled directly by Vite.
- Speed-synchronized GSAP 3.15 choreography (`DrawSVGPlugin`, `MotionPathPlugin`, `MorphSVGPlugin`, `Flip`) honoring `prefers-reduced-motion`.

## Colors

The palette anchors all structural surfaces in warm stone-linen tones and high-contrast carbon ink, reserving saturated chromatic hues exclusively for algorithmic state and cluster membership.

### Primary
- **Obsidian Carbon** (`#181A18`): Reversed primary transport CTA (`Play` / `Pause` / `Replay`), active segmented algorithm switch capsule, active canvas tool button, and Prim's `START` hub indicator.
- **Graphite Hover** (`#2C302B`): Hover state for reversed carbon controls.

### Secondary
- **Viridian Emerald** (`#087F5B`): Committed MST fiber backbone conduits, resultant MST cost tile (`#065840` text over `#DDF5EC` tint), savings gauge, and completion markers.
- **Solar Amber** (`#C76A08`): Active candidate link under evaluation, optical signal probe pulse, and `decrease_key` route handoff (`#7D3B02` ink over `#FEF3DC` tint).

### Tertiary
- **Signal Crimson** (`#C92A2A`): Rejected cycle or already-visited links (`#961919` ink over `#FDEBEB` tint), micro-shake fault flash, and `×` prefix pills.
- **Frontier Ochre** (`#A16207`): Prim's queued Min-Heap frontier links and `k=X` priority badges (`#713F12` ink over `#FEF7DC` tint).

### Neutral
- **Shell Stone Base** (`#EAE5DB`): Application root ground and segmented track recesses.
- **Dock Linen** (`#EFECE4`): Top bar, playback dock, and pinned Disjoint-Set bar.
- **Inspector Ivory** (`#F5F2EA`): Right-side live data structure rail.
- **Drafting Plate** (`#FAF8F3`): Pure-SVG topology light-table canvas and secondary button fill.
- **Ink Muted** (`#565952`): Secondary captions, column headers, and canvas helper hint.
- **Registration Hairline** (`#D4CDC0`): `1px` structural dividers separating workspace zones.

**The Single-Semantic-Role Rule.** Obsidian Carbon governs controls; amber probes; ochre queues the frontier; emerald commits the MST; crimson rejects cycles. Structural chrome carries no decorative saturation.

## Typography

**Display Font:** `Bricolage Grotesque` (self-hosted `.woff2`, 700–800 weight for application title)
**Body Font:** `Onest` (400–700 weight, unitless 1.5 line-height for controls and captions)
**Label/Mono Font:** `JetBrains Mono` (`font-variant-numeric: tabular-nums`)

**Character:** Humanist geometric clarity (`Onest`) keeps controls and plain-English step explanations effortless to scan during live screen-share, while `JetBrains Mono` locks edge weights, node IDs, `_pos[]` indices, and `operationSummary` tokens onto crisp tabular baselines.

### Hierarchy
- **Display** (`800`, `clamp(1.15rem, 1.05rem + 0.32vw, 1.3rem)`, `1.15`): Product title (`GridSpan`) in top bar.
- **Title** (`700`, `0.875rem`, `1.4`): Inspector section headings (`Network Cost Summary`, `Indexed Binary Min-Heap`, `Disjoint Set Components`).
- **Body** (`400–600`, `0.875rem–1rem`, `1.38–1.5`): Plain-English step caption and control labels.
- **Tabular Data** (`600–700`, `0.72rem–1.4375rem`, `tabular-nums`): Cost totals, edge weight pills, timeline step badge, `operationSummary` chip, and DS rows.

**The No-Costume Mono Rule.** `JetBrains Mono` appears strictly on numeric measurements, node codes, array indices, and DS operation tokens; prose and control labels remain in `Onest`.

## Layout

Desktop (`>= 1024px`) fills `100dvh` as a two-row grid (`auto` top bar + `minmax(0, 1fr)` workspace split into a flexible left canvas/playback column and a `24.5rem` right inspector rail). In Kruskal's mode, `Disjoint Set Components` stays pinned at the top of the inspector while `Sorted Edges (MergeSort)` scrolls independently below. Below `1024px`, the layout stacks vertically (`TopBar -> GraphCanvas -> PlaybackBar -> InspectorPanel`) without horizontal overflow.

## Elevation & Depth

GridSpan is flat-by-default across all structural workspace zones, separating regions exclusively via `1px solid #D4CDC0` hairlines and stepped mineral tones (`#EAE5DB`, `#EFECE4`, `#F5F2EA`, `#FAF8F3`). Only floating overlays (`.canvas-toolbar`, `.canvas-legend`, `.studio-select-popover`, and `dialog.inline-editor-dialog`) carry soft ambient shadows (`0 6px 18px rgb(24 26 24 / 0.08)` to `0 18px 42px rgb(24 26 24 / 0.2)`).

**The Hairline Partition Rule.** Workspace zones divide via `1px` structural hairlines rather than nested drop-shadow cards.

## Shapes

Compact architectural radii (`6px` on buttons, inputs, weight pills, and cost cells; `10px` on toolbars, algorithm switch, and popovers; `999px` strictly on status tags, step badges, and timeline scrubber ticks).

## Components

### Buttons
- **Shape:** Compact rectangular radius (`6px`), minimum block-size `2.375rem` on primary transport controls.
- **Primary:** Reversed Obsidian Carbon (`#181A18`) fill with `#FAF8F3` label (`Play`, `Pause`, `Replay`).
- **Secondary:** `#FAF8F3` fill, `1px solid #B5AE9E` border, `#E1DCD0` hover state, `scale(0.97)` active press (`120ms cubic-bezier(0.22, 1, 0.36, 1)`).

### TopBar StudioSelect Popovers
- **Style:** Native `[popover="auto"]` top-layer listbox triggers (`Grid`, `Start Hub`) anchored cleanly to their button, displaying two-line preset metadata, keyboard arrow navigation, and `@starting-style` + `allow-discrete` entry/exit transitions.

### Semantic Event Timeline Scrubber
- **Style:** Native `<input type="range">` layered over a calibrated track holding proportional event tick marks (`accept` emerald, `decrease_key` amber, `reject` crimson, `component_jump` violet) with a synchronized fill bar.

### Graph Canvas & Algorithmic Overlays
- **Style:** Pure local SVG (`viewBox="0 0 1000 620"`) with curved quadratic Bezier conduits, collision-avoiding weight pills, Prim's dashed frontier links and `k=X` hub badges, Kruskal's deterministic DSU cluster rings, and bidirectional hover spotlighting from inspector rows.
- **Motion:** Speed-scaled GSAP 3.15 timelines (`computeStepMotionTiming(speed)`) coordinate candidate `MotionPathPlugin` probes, `decrease_key` route handoffs, directional `DrawSVGPlugin` MST draws, `reject` micro-shakes, and completion optical packet waves, collapsing spatial motion under `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- **Do** keep shell surfaces inside the unified daylight mineral ramp (`#EAE5DB` to `#FAF8F3`) and reserve saturated inks strictly for algorithmic states.
- **Do** keep color and stroke pattern dual-coded (solid double-sheath emerald for MST, dashed amber for candidate, dotted ochre for frontier, dashed crimson with `×` pill for rejected).
- **Do** keep `Disjoint Set Components` pinned above the scrollable `Sorted Edges` table in Kruskal's mode.
- **Do** scale GSAP step durations to playback `speed` and keep entrance choreography visible (`opacity: 1`) from frame 0.

### Don't:
- **Don't** reintroduce a dark-navy outer shell, generic blue SaaS chrome, Mapbox tiles, or external font/CDN requests.
- **Don't** add eyebrow kickers, gradient text, side-accent border bars, unicode emoji icon stand-ins, or `"sample"` text inside numeric percentage pills.
- **Don't** overload `Select` node click in Prim's to change the start hub without explicit `Set Start` mode, Shift+Click, or the popover's `Set as Prim's Start Hub` button.
