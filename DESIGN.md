---
name: GridSpan
description: Architectural Utility Trench Survey visual system for interactive telecom fiber-optic MST optimization
colors:
  brand-cobalt: "#1D4ED8"
  brand-cobalt-hover: "#1E40AF"
  brand-cobalt-soft: "#E8EFFD"
  surface-paper: "#F5F6F3"
  surface-panel: "#FFFFFF"
  surface-subtle: "#ECEFEA"
  ink-primary: "#151C24"
  ink-secondary: "#4C5866"
  line-hairline: "#D2D8CE"
  state-candidate: "#D97706"
  state-mst: "#0D7A5F"
  state-reject: "#C81E1E"
typography:
  display:
    fontFamily: "Schibsted Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Schibsted Grotesk, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Chivo Mono, ui-monospace, SFMono-Regular, monospace"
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
    backgroundColor: "{colors.brand-cobalt}"
    textColor: "{colors.surface-panel}"
    rounded: "{rounded.sm}"
    padding: "8px 17px"
  button-primary-hover:
    backgroundColor: "{colors.brand-cobalt-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-panel}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.sm}"
    padding: "8px 13px"
  algo-tab-active:
    backgroundColor: "{colors.brand-cobalt}"
    textColor: "{colors.surface-panel}"
    rounded: "{rounded.sm}"
    padding: "6px 14px"
---

# Design System: GridSpan

## Overview

**Creative North Star: "Architectural Utility Trench Survey"**

GridSpan treats network cost optimization as a clean daylight civil-engineering conduit plan rather than a dark neon node graph. A warm survey-paper canvas (`#F5F6F3`) anchored by hairline structural borders (`#D2D8CE`) holds the interactive SVG topology map center stage, while a compact inspector rail and playback dock surface only live data structure mutations and cost savings.

Color carries strict semantic authority across every pixel: cobalt blue marks active shell controls and Prim's chosen starting hub, warm amber marks candidate edges under inspection, emerald green marks committed Minimum Spanning Tree links, and crimson marks cycle or visited-node rejections.

**Key Characteristics:**
- Daylight engineering drafting paper with subtle SVG survey gridlines restricted solely to the graph canvas.
- Zero generic dark-mode glow, gradient text, eyebrow kickers, or shadowed card stacks.
- Self-hosted variable fonts (`Schibsted Grotesk` and tabular `Chivo Mono`) bundled offline inside Vite assets.
- Dual-coded graph edge semantics (color + stroke dash/thickness + badge prefix) for color-blind accessibility.

## Colors

The palette balances warm architectural paper against high-contrast carbon ink and distinct state colors that never collide across candidate, accepted, and rejected edges.

### Primary
- **Cobalt Signal** (`#1D4ED8`): Owns primary CTA (`Play` / `Replay`), active algorithm toggle (`Prim's` / `Kruskal's`), and Prim's `START` hub indicator ring.
- **Cobalt Deep** (`#1E40AF`): Hover state for primary buttons and border stroke around Prim's start hub.

### Secondary
- **Emerald Conduit** (`#0D7A5F`): Committed MST fiber backbone lines, visited hubs, and resultant MST cost highlight (`#095B46` text over `#E2F4EE` tint).
- **Amber Probe** (`#D97706`): Candidate edge actively being relaxed or popped (`#92400E` text over `#FEF3C7` tint).

### Tertiary
- **Crimson Reject** (`#C81E1E`): Briefly flashes rejected links that form cycles or revisit connected hubs (`#991B1B` text over `#FDECEC` tint).

### Neutral
- **Survey Paper** (`#F5F6F3`): Primary workspace background and SVG canvas ground.
- **Drafting White** (`#FFFFFF`): Top bar, playback dock, inspector rail, and cost pills.
- **Carbon Slate** (`#151C24`): Primary headings, body copy, and node identifiers.
- **Survey Muted** (`#4C5866`): Secondary captions, table headers, and idle node strokes.
- **Structural Hairline** (`#D2D8CE`): 1px structural dividers separating workspace zones.

**The Single-Semantic-Role Rule.** Cobalt controls the interface; amber probes; emerald commits; crimson rejects. No decorative gradients or off-palette accents appear anywhere in the interface.

## Typography

**Display Font:** `Schibsted Grotesk` (self-hosted `.woff2`, 700 weight for headings)
**Body Font:** `Schibsted Grotesk` (400–600 weight, unitless 1.5 line-height)
**Label/Mono Font:** `Chivo Mono` (self-hosted `.woff2`, `font-variant-numeric: tabular-nums`)

**Character:** Nordic/Swiss humanist grotesk clarity for UI controls and plain-English step captions, paired with `Chivo Mono` strictly for edge weights, node IDs, heap indices, and cost figures so numbers never jitter during live playback.

### Hierarchy
- **Display** (`700`, `clamp(1.125rem, 1.02rem + 0.35vw, 1.25rem)`, `1.2`): Product title (`GridSpan`) in top bar.
- **Title** (`700`, `0.875rem`, `1.4`): Inspector section headings (`Network Cost Summary`, `Indexed Binary Min-Heap`).
- **Body** (`400–500`, `0.9rem–1rem`, `1.4–1.5`): Single-line step explanation caption and helper hints.
- **Tabular Data** (`600–700`, `0.75rem–1.5rem`, `tabular-nums`): Cost summary totals, graph weights, and live DS tables.

**The No-Costume Mono Rule.** `Chivo Mono` is reserved strictly for numeric measurements, node codes, and array indices; all prose, labels, and buttons remain in `Schibsted Grotesk`.

## Layout

Desktop (`>= 1024px`) locks to `100dvh` as a two-row grid (`auto` top bar + `minmax(0, 1fr)` workspace split into a flexible left canvas/playback column and a `22.5rem` right inspector rail). Tablet and mobile (`< 1024px`) reflow vertically (`TopBar -> GraphCanvas -> PlaybackBar -> InspectorPanel`) without horizontal overflow.

## Elevation & Depth

GridSpan is flat-by-default. Structural hierarchy uses `1px solid #D2D8CE` hairline dividers and subtle background shifts (`#F5F6F3` vs `#FFFFFF`) rather than drop shadows. Only floating canvas overlays (`.canvas-toolbar` and `.inline-editor-popover`) carry a restrained soft shadow (`0 10px 28px rgb(21 28 36 / 0.14)`).

**The Hairline Partition Rule.** Regions divide cleanly via 1px structural rules instead of nested shadowed cards.

## Shapes

Compact architectural radii (`6px` on buttons, inputs, and cost pills; `10px–12px` on toolbars and popovers; `999px` strictly on small status tags and step badges).

## Components

### Buttons
- **Shape:** Subtle rectangular radius (`6px`), minimum touch/target block-size `2.5rem` (`40px`) on primary transport controls.
- **Primary:** Solid `#1D4ED8` fill with `#FFFFFF` label (`Play`, `Pause`, `Replay`).
- **Secondary:** `#FFFFFF` fill, `1px solid #D2D8CE` border, subtle `#ECEFEA` hover state, `scale(0.97)` press feedback (`120ms cubic-bezier(0.23, 1, 0.32, 1)`).

### Segmented Algorithm Switch
- **Style:** `#ECEFEA` pill track (`10px` radius) housing `Prim's` and `Kruskal's` toggle buttons with `aria-pressed`.

### Graph Canvas & Weight Pills
- **Style:** Pure local SVG (`viewBox="0 0 1000 620"`) with automatic collision-free midpoint placement for edge cost pills (`38x25` rounded pills, `#FFFFFF` idle -> `#FEF3C7` candidate -> `#0D7A5F` MST -> `#FDECEC` rejected).
- **Motion:** GSAP animates candidate dash offsets, emerald `strokeDashoffset` MST draw-in, crimson reject micro-shake, and completion fade-out (`opacity: 0.08`) of all unused edges, honoring `prefers-reduced-motion`.

## Do's and Don'ts

### Do:
- **Do** keep color and stroke style paired (solid thick emerald for MST, dashed amber for candidate, dotted crimson with `×` prefix for rejected).
- **Do** maintain `tabular-nums` on every weight pill, cost card, and heap row.
- **Do** clear inline GSAP `strokeDasharray`/`strokeDashoffset` properties before step transitions so rapid stepping never leaves partial lines.

### Don't:
- **Don't** introduce Mapbox tiles, external CDNs, or external font requests.
- **Don't** add eyebrow kickers, gradient text, side-accent border bars, or extra dashboard telemetry panels.
- **Don't** animate layout dimensions (`width`/`height`) where transforms or SVG stroke properties apply.
