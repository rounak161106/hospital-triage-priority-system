"""Generate the CSM228 Continuous Assessment presentation (GridSpan_CSM228_Presentation.pptx).

Covers all 5 required sections:
1. Problem Statement
2. Objectives
3. Data Structures Used
4. Implementation
5. Working Methodology

Uses custom 300-DPI matplotlib engineering diagrams aligned with the
Architectural Utility Trench Survey visual palette and includes presenter
speaker notes on every slide.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

import matplotlib.patches as patches
import matplotlib.pyplot as plt
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_PPTX = ROOT_DIR / "GridSpan_CSM228_Presentation.pptx"

# Architectural Utility Trench Survey Palette
PAPER = "#F5F6F3"
PANEL = "#FFFFFF"
SUBTLE = "#ECEFEA"
INK = "#151C24"
MUTED = "#4C5866"
HAIRLINE = "#D2D8CE"
COBALT = "#1D4ED8"
COBALT_SOFT = "#E8EFFD"
EMERALD = "#0D7A5F"
EMERALD_SOFT = "#E2F4EE"
AMBER = "#D97706"
AMBER_SOFT = "#FEF3C7"
CRIMSON = "#C81E1E"
CRIMSON_SOFT = "#FDECEC"

C_PAPER = RGBColor(0xF5, 0xF6, 0xF3)
C_PANEL = RGBColor(0xFF, 0xFF, 0xFF)
C_SUBTLE = RGBColor(0xEC, 0xEF, 0xEA)
C_INK = RGBColor(0x15, 0x1C, 0x24)
C_MUTED = RGBColor(0x4C, 0x58, 0x66)
C_HAIR = RGBColor(0xD2, 0xD8, 0xCE)
C_COBALT = RGBColor(0x1D, 0x4E, 0xD8)
C_COBALT_SOFT = RGBColor(0xE8, 0xEF, 0xFD)
C_EMERALD = RGBColor(0x0D, 0x7A, 0x5F)
C_EMERALD_SOFT = RGBColor(0xE2, 0xF4, 0xEE)
C_AMBER = RGBColor(0xD9, 0x77, 0x06)
C_CRIMSON = RGBColor(0xC8, 0x1E, 0x1E)
C_WHITE = RGBColor(0xFF, 0xFF, 0xFF)

FONT_SANS = "Segoe UI"
FONT_MONO = "Consolas"


def _setup_plt() -> None:
    plt.rcParams.update(
        {
            "font.family": "sans-serif",
            "font.sans-serif": ["DejaVu Sans", "Segoe UI", "Arial"],
            "figure.facecolor": PANEL,
            "axes.facecolor": PAPER,
            "savefig.facecolor": PANEL,
            "savefig.dpi": 300,
        }
    )


def _draw_metro_diagram(out_path: Path, mode: str) -> None:
    """Render clean Metro Core Ring topology diagrams for Problem / Working Methodology slides."""
    fig, ax = plt.subplots(figsize=(6.4, 4.3))
    ax.set_xlim(60, 960)
    ax.set_ylim(580, 40)
    ax.set_aspect("equal")
    ax.axis("off")

    # Subtle survey grid
    for gx in range(100, 960, 50):
        ax.axvline(gx, color="#E5E9E0", linewidth=0.7, zorder=0)
    for gy in range(50, 580, 50):
        ax.axhline(gy, color="#E5E9E0", linewidth=0.7, zorder=0)

    nodes = {
        "A": (150, 305, "Central IX"),
        "B": (335, 115, "North"),
        "C": (405, 485, "Tech"),
        "D": (555, 280, "Civic Core"),
        "E": (730, 130, "East Relay"),
        "F": (735, 475, "Harbor"),
        "G": (880, 300, "Airport"),
    }
    edges = [
        ("A", "B", 10, True),
        ("A", "C", 11, False),
        ("A", "D", 13, False),
        ("B", "C", 9, False),
        ("B", "D", 4, True),
        ("B", "E", 5, False),
        ("C", "D", 8, True),
        ("C", "F", 12, False),
        ("D", "E", 3, True),
        ("D", "F", 7, False),
        ("E", "G", 6, True),
        ("F", "G", 4, True),
    ]

    for u, v, w, in_mst in edges:
        x1, y1, _ = nodes[u]
        x2, y2, _ = nodes[v]
        if mode == "mesh":
            color, lw, ls, alpha = "#7B8794", 2.2, "-", 0.85
            pill_bg, pill_edge, pill_txt = "#FFFFFF", "#9AA59A", INK
        elif mode == "mst":
            if in_mst:
                color, lw, ls, alpha = EMERALD, 4.4, "-", 1.0
                pill_bg, pill_edge, pill_txt = EMERALD, "#095B46", "#FFFFFF"
            else:
                color, lw, ls, alpha = "#CBD2D9", 1.5, "--", 0.28
                pill_bg, pill_edge, pill_txt = "#F8F9FA", "#D2D8CE", "#9AA5A1"
        elif mode == "prims_mid":
            # Matches Step 17/18 of run_prims_trace(MetroCoreRing, "A"):
            # Accepted: A-B (10), B-D (4), D-E (3); Rejected: A-D (13), B-E (5); Active: E-G (6)
            if (u, v) in {("A", "B"), ("B", "D"), ("D", "E")}:
                color, lw, ls, alpha = EMERALD, 4.2, "-", 1.0
                pill_bg, pill_edge, pill_txt = EMERALD, "#095B46", "#FFFFFF"
            elif (u, v) == ("E", "G"):
                color, lw, ls, alpha = AMBER, 3.6, "--", 1.0
                pill_bg, pill_edge, pill_txt = AMBER_SOFT, AMBER, "#92400E"
            elif (u, v) in {("A", "D"), ("B", "E")}:
                color, lw, ls, alpha = CRIMSON, 2.2, ":", 0.75
                pill_bg, pill_edge, pill_txt = CRIMSON_SOFT, CRIMSON, "#991B1B"
            else:
                color, lw, ls, alpha = "#8E9AA7", 2.0, "-", 0.65
                pill_bg, pill_edge, pill_txt = "#FFFFFF", "#9AA59A", INK
        else:  # kruskals_mid
            if (u, v) in {("D", "E"), ("B", "D"), ("F", "G")}:
                color, lw, ls, alpha = EMERALD, 4.2, "-", 1.0
                pill_bg, pill_edge, pill_txt = EMERALD, "#095B46", "#FFFFFF"
            elif (u, v) == ("B", "E"):
                color, lw, ls, alpha = CRIMSON, 3.2, "--", 0.95
                pill_bg, pill_edge, pill_txt = CRIMSON_SOFT, CRIMSON, "#991B1B"
            else:
                color, lw, ls, alpha = "#8E9AA7", 2.0, "-", 0.65
                pill_bg, pill_edge, pill_txt = "#FFFFFF", "#9AA59A", INK

        ax.plot([x1, x2], [y1, y2], color=color, linewidth=lw, linestyle=ls, alpha=alpha, zorder=2)

        t = 0.36 if (u, v) == ("B", "C") else (0.5 if (u, v) != ("A", "D") else 0.45)
        mx = x1 + (x2 - x1) * t
        my = y1 + (y2 - y1) * t
        label = f"x{w}" if ((mode in {"prims_mid", "kruskals_mid"}) and pill_bg == CRIMSON_SOFT) else str(w)
        ax.text(
            mx,
            my,
            label,
            ha="center",
            va="center",
            fontsize=9.5,
            fontweight="bold",
            color=pill_txt,
            alpha=1.0 if in_mst or mode != "mst" else 0.4,
            bbox={"boxstyle": "round,pad=0.28", "facecolor": pill_bg, "edgecolor": pill_edge, "linewidth": 1.1},
            zorder=4,
        )

    for nid, (nx, ny, name) in nodes.items():
        if mode == "prims_mid" and nid == "A":
            fc, ec, tc = COBALT, "#1E40AF", "#FFFFFF"
        elif mode == "mst" or (mode == "prims_mid" and nid in {"B", "D", "E"}) or (mode == "kruskals_mid" and nid in {"B", "D", "E", "F", "G"}):
            fc, ec, tc = EMERALD, "#095B46", "#FFFFFF"
        else:
            fc, ec, tc = "#FFFFFF", MUTED, INK

        circ = patches.Circle((nx, ny), radius=26, facecolor=fc, edgecolor=ec, linewidth=2.2, zorder=5)
        ax.add_patch(circ)
        ax.text(nx, ny, nid, ha="center", va="center", fontsize=11, fontweight="bold", color=tc, zorder=6)
        ax.text(nx, ny + 44, name, ha="center", va="center", fontsize=8.5, fontweight="bold", color=INK, zorder=6)

    plt.tight_layout(pad=0.15)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def _draw_indexed_heap_diagram(out_path: Path) -> None:
    """Diagram showing IndexedBinaryMinHeap tree + O(1) pos dictionary for O(log V) decrease_key."""
    fig, ax = plt.subplots(figsize=(6.2, 4.2))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 7)
    ax.axis("off")
    ax.add_patch(patches.FancyBboxPatch((0.1, 0.1), 9.8, 6.8, boxstyle="round,pad=0.1", facecolor=PAPER, edgecolor=HAIRLINE, linewidth=1.2))

    ax.text(0.5, 6.4, "IndexedBinaryMinHeap Array + pos[] Lookup", fontsize=11.5, fontweight="bold", color=INK)

    # Heap tree nodes
    tree_nodes = [
        (3.2, 5.1, "[0] D : key=4", EMERALD_SOFT, EMERALD),
        (1.6, 3.6, "[1] C : key=9", AMBER_SOFT, AMBER),
        (4.8, 3.6, "[2] E : key=5", COBALT_SOFT, COBALT),
        (0.9, 2.1, "[3] F : key=7", PANEL, HAIRLINE),
    ]
    edges = [((3.2, 5.1), (1.6, 3.6)), ((3.2, 5.1), (4.8, 3.6)), ((1.6, 3.6), (0.9, 2.1))]
    for (x1, y1), (x2, y2) in edges:
        ax.plot([x1, x2], [y1, y2], color=MUTED, linewidth=1.8, zorder=1)

    for x, y, lbl, bg, ec in tree_nodes:
        ax.text(
            x,
            y,
            lbl,
            ha="center",
            va="center",
            fontsize=9.2,
            fontweight="bold",
            color=INK,
            bbox={"boxstyle": "round,pad=0.45", "facecolor": bg, "edgecolor": ec, "linewidth": 1.6},
            zorder=3,
        )

    # pos[] index map box
    ax.text(6.6, 5.5, "_pos (O(1) lookup)", fontsize=10, fontweight="bold", color=COBALT)
    pos_rows = [
        ("'D'", "-> idx 0"),
        ("'C'", "-> idx 1"),
        ("'E'", "-> idx 2"),
        ("'F'", "-> idx 3"),
    ]
    for i, (k, v) in enumerate(pos_rows):
        y = 4.9 - i * 0.68
        ax.text(
            7.8,
            y,
            f"pos[{k}] {v}",
            ha="center",
            va="center",
            fontsize=9.2,
            family="monospace",
            color=INK,
            bbox={"boxstyle": "round,pad=0.35", "facecolor": PANEL, "edgecolor": HAIRLINE, "linewidth": 1.1},
        )

    ax.annotate(
        "decrease_key('C', 11->9)\nO(1) lookup + O(log V) sift_up",
        xy=(2.7, 3.6),
        xytext=(5.2, 1.35),
        fontsize=8.8,
        fontweight="bold",
        color="#92400E",
        bbox={"boxstyle": "round,pad=0.4", "facecolor": AMBER_SOFT, "edgecolor": AMBER, "linewidth": 1.2},
        arrowprops={"arrowstyle": "->", "color": AMBER, "lw": 1.8},
    )

    plt.tight_layout(pad=0.1)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def _draw_kruskal_ds_diagram(out_path: Path) -> None:
    """Diagram showing custom MergeSort feeding Path-Compressed Union-Find DisjointSet."""
    fig, ax = plt.subplots(figsize=(6.4, 4.2))
    ax.set_xlim(-0.1, 10.6)
    ax.set_ylim(0, 7.1)
    ax.axis("off")
    ax.add_patch(patches.FancyBboxPatch((0.05, 0.1), 10.4, 6.85, boxstyle="round,pad=0.1", facecolor=PAPER, edgecolor=HAIRLINE, linewidth=1.2))

    ax.text(0.35, 6.42, "1. MergeSort O(E log E)", fontsize=9.8, fontweight="bold", color=COBALT)
    rows = [
        ("D-E (3)", EMERALD_SOFT, EMERALD),
        ("B-D (4)", EMERALD_SOFT, EMERALD),
        ("F-G (4)", EMERALD_SOFT, EMERALD),
        ("B-E (5) x", CRIMSON_SOFT, CRIMSON),
        ("E-G (6)", PANEL, HAIRLINE),
    ]
    for idx, (txt, bg, ec) in enumerate(rows):
        y = 5.45 - idx * 0.95
        ax.text(
            1.7,
            y,
            txt,
            ha="center",
            va="center",
            fontsize=9.2,
            family="monospace",
            fontweight="bold",
            color=INK,
            bbox={"boxstyle": "round,pad=0.38", "facecolor": bg, "edgecolor": ec, "linewidth": 1.4},
        )

    ax.annotate("", xy=(3.85, 4.4), xytext=(2.95, 4.4), arrowprops={"arrowstyle": "->", "color": COBALT, "lw": 2.2})

    ax.text(4.1, 6.42, "2. DisjointSet (Rank + Path Comp.)", fontsize=9.8, fontweight="bold", color=EMERALD)

    # Set 1 root D
    ax.text(6.0, 5.0, "Root D (rank 1)", ha="center", va="center", fontsize=9.2, fontweight="bold", color="#FFFFFF",
            bbox={"boxstyle": "round,pad=0.4", "facecolor": EMERALD, "edgecolor": "#095B46"})
    ax.plot([6.0, 5.1], [4.65, 3.7], color=EMERALD, lw=1.8)
    ax.plot([6.0, 6.9], [4.65, 3.7], color=EMERALD, lw=1.8)
    ax.text(5.1, 3.45, "B", ha="center", va="center", fontsize=9.5, fontweight="bold",
            bbox={"boxstyle": "circle,pad=0.35", "facecolor": PANEL, "edgecolor": EMERALD, "lw": 1.6})
    ax.text(6.9, 3.45, "E", ha="center", va="center", fontsize=9.5, fontweight="bold",
            bbox={"boxstyle": "circle,pad=0.35", "facecolor": PANEL, "edgecolor": EMERALD, "lw": 1.6})

    # Set 2 root F
    ax.text(8.9, 5.0, "Root F", ha="center", va="center", fontsize=9.2, fontweight="bold", color="#FFFFFF",
            bbox={"boxstyle": "round,pad=0.4", "facecolor": COBALT, "edgecolor": "#1E40AF"})
    ax.plot([8.9, 8.9], [4.65, 3.7], color=COBALT, lw=1.8)
    ax.text(8.9, 3.45, "G", ha="center", va="center", fontsize=9.5, fontweight="bold",
            bbox={"boxstyle": "circle,pad=0.35", "facecolor": PANEL, "edgecolor": COBALT, "lw": 1.6})

    ax.text(
        7.0,
        1.55,
        "find(B) == find(E) == D\n-> Reject B-E (Cycle Prevented!)",
        ha="center",
        va="center",
        fontsize=9.2,
        fontweight="bold",
        color="#991B1B",
        bbox={"boxstyle": "round,pad=0.45", "facecolor": CRIMSON_SOFT, "edgecolor": CRIMSON, "linewidth": 1.3},
    )

    plt.tight_layout(pad=0.1)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def _draw_architecture_diagram(out_path: Path) -> None:
    """Clean 3-tier system architecture diagram."""
    fig, ax = plt.subplots(figsize=(11.4, 3.6))
    ax.set_xlim(0, 12)
    ax.set_ylim(0, 4.2)
    ax.axis("off")

    boxes = [
        (0.3, 0.7, 3.3, 2.8, COBALT_SOFT, COBALT, "1. Pure-Python DSA Engine (dsa/)",
         "• AdjacencyListGraph\n• IndexedBinaryMinHeap\n• DisjointSet (Rank + Compression)\n• Custom MergeSort + BFSQueue\n• Zero stdlib heapq/sort/networkx"),
        (4.35, 0.7, 3.3, 2.8, EMERALD_SOFT, EMERALD, "2. FastAPI Trace Server (backend/)",
         "• GET /api/presets (4 Grids)\n• POST /api/run (Prim/Kruskal)\n• Emits exact step snapshots\n• Static SPA hosting (run.py)\n• 19 Pytest + Ruff + Mypy checks"),
        (8.4, 0.7, 3.3, 2.8, PANEL, MUTED, "3. React + GSAP Canvas (frontend/)",
         "• Pure offline SVG City Grid\n• Clickable Prim's Start Hub\n• GSAP draw-in & end fade-out\n• Live Heap / DSU Inspector\n• Self-hosted local fonts"),
    ]

    for x, y, w, h, bg, ec, title, body in boxes:
        ax.add_patch(patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.12", facecolor=bg, edgecolor=ec, linewidth=1.8))
        ax.text(x + 0.18, y + h - 0.38, title, fontsize=10.2, fontweight="bold", color=INK, va="top")
        ax.text(x + 0.18, y + h - 0.92, body, fontsize=9.1, color=INK, va="top", linespacing=1.45)

    ax.annotate("", xy=(4.25, 2.1), xytext=(3.7, 2.1), arrowprops={"arrowstyle": "->", "color": COBALT, "lw": 2.4})
    ax.annotate("", xy=(8.3, 2.1), xytext=(7.75, 2.1), arrowprops={"arrowstyle": "->", "color": EMERALD, "lw": 2.4})

    plt.tight_layout(pad=0.1)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def _set_bg(slide, color: RGBColor) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def _add_header(slide, section_label: str, title: str, page_num: int) -> None:
    # Hairline top rule + subtle section pill
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.65), Inches(0.45), Inches(12.03), Inches(0.03))
    bar.fill.solid()
    bar.fill.fore_color.rgb = C_HAIR
    bar.line.fill.background()

    pill = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.65), Inches(0.58), Inches(3.85), Inches(0.32))
    pill.adjustments[0] = 0.25
    pill.shadow.inherit = False
    pill.fill.solid()
    pill.fill.fore_color.rgb = C_COBALT_SOFT
    pill.line.fill.background()
    tf_p = pill.text_frame
    tf_p.word_wrap = False
    tf_p.margin_left = Inches(0.14)
    tf_p.margin_right = Inches(0.14)
    tf_p.vertical_anchor = MSO_ANCHOR.MIDDLE
    p_p = tf_p.paragraphs[0]
    p_p.text = section_label
    p_p.font.name = FONT_SANS
    p_p.font.size = Pt(11)
    p_p.font.bold = True
    p_p.font.color.rgb = C_COBALT

    tb = slide.shapes.add_textbox(Inches(0.65), Inches(0.95), Inches(11.3), Inches(0.65))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_top = 0
    p = tf.paragraphs[0]
    p.text = title
    p.font.name = FONT_SANS
    p.font.size = Pt(26)
    p.font.bold = True
    p.font.color.rgb = C_INK

    # Footer
    ft = slide.shapes.add_textbox(Inches(0.65), Inches(7.05), Inches(12.03), Inches(0.3))
    tf_f = ft.text_frame
    p_f = tf_f.paragraphs[0]
    p_f.text = "CSM228 – Data Structures Continuous Assessment  |  GridSpan MST Optimizer"
    p_f.font.name = FONT_SANS
    p_f.font.size = Pt(10)
    p_f.font.color.rgb = C_MUTED

    pg = slide.shapes.add_textbox(Inches(11.8), Inches(7.05), Inches(0.88), Inches(0.3))
    tf_pg = pg.text_frame
    p_pg = tf_pg.paragraphs[0]
    p_pg.alignment = PP_ALIGN.RIGHT
    p_pg.text = f"{page_num} / 10"
    p_pg.font.name = FONT_MONO
    p_pg.font.size = Pt(10)
    p_pg.font.color.rgb = C_MUTED


def _add_card(slide, left: float, top: float, width: float, height: float, title: str, bullets: list[str],
              bg: RGBColor = C_PANEL, border: RGBColor = C_HAIR, title_color: RGBColor = C_INK) -> None:
    box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    box.adjustments[0] = 0.035
    box.shadow.inherit = False
    box.fill.solid()
    box.fill.fore_color.rgb = bg
    box.line.color.rgb = border
    box.line.width = Pt(1.25)

    tb = slide.shapes.add_textbox(Inches(left + 0.22), Inches(top + 0.16), Inches(width - 0.44), Inches(height - 0.28))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0

    p0 = tf.paragraphs[0]
    p0.text = title
    p0.font.name = FONT_SANS
    p0.font.size = Pt(15)
    p0.font.bold = True
    p0.font.color.rgb = title_color
    p0.space_after = Pt(8)

    for line in bullets:
        p = tf.add_paragraph()
        p.text = line
        p.font.name = FONT_SANS
        p.font.size = Pt(12.5)
        p.font.color.rgb = C_INK
        p.space_after = Pt(5)


def _set_notes(slide, notes_text: str) -> None:
    notes_slide = slide.notes_slide
    tf = notes_slide.notes_text_frame
    tf.text = notes_text


def build_presentation() -> None:
    _setup_plt()
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        img_mesh = tmp / "mesh.png"
        img_mst = tmp / "mst.png"
        img_prims_mid = tmp / "prims_mid.png"
        img_kruskals_mid = tmp / "kruskals_mid.png"
        img_heap = tmp / "heap.png"
        img_kruskal_ds = tmp / "kruskal_ds.png"
        img_arch = tmp / "arch.png"

        _draw_metro_diagram(img_mesh, "mesh")
        _draw_metro_diagram(img_mst, "mst")
        _draw_metro_diagram(img_prims_mid, "prims_mid")
        _draw_metro_diagram(img_kruskals_mid, "kruskals_mid")
        _draw_indexed_heap_diagram(img_heap)
        _draw_kruskal_ds_diagram(img_kruskal_ds)
        _draw_architecture_diagram(img_arch)

        # Slide 1: Title Slide
        s1 = prs.slides.add_slide(blank)
        _set_bg(s1, C_PAPER)
        band = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.32), Inches(7.5))
        band.fill.solid()
        band.fill.fore_color.rgb = C_COBALT
        band.line.fill.background()

        badge = s1.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.95), Inches(1.15), Inches(5.15), Inches(0.38))
        badge.adjustments[0] = 0.25
        badge.shadow.inherit = False
        badge.fill.solid()
        badge.fill.fore_color.rgb = C_COBALT_SOFT
        badge.line.fill.background()
        badge.text_frame.word_wrap = False
        badge.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
        bp = badge.text_frame.paragraphs[0]
        bp.text = "CSM228 – Data Structures  |  Continuous Assessment"
        bp.font.name = FONT_SANS
        bp.font.size = Pt(12)
        bp.font.bold = True
        bp.font.color.rgb = C_COBALT

        t_box = s1.shapes.add_textbox(Inches(0.95), Inches(1.7), Inches(6.15), Inches(2.6))
        t_tf = t_box.text_frame
        t_tf.word_wrap = True
        p = t_tf.paragraphs[0]
        p.text = "GridSpan: Fiber-Optic Network Cost Optimization"
        p.font.name = FONT_SANS
        p.font.size = Pt(34)
        p.font.bold = True
        p.font.color.rgb = C_INK
        p.space_after = Pt(12)

        p2 = t_tf.add_paragraph()
        p2.text = "Demonstrating Prim's and Kruskal's Minimum Spanning Tree Algorithms with Pure-Python Custom Data Structures"
        p2.font.name = FONT_SANS
        p2.font.size = Pt(15.5)
        p2.font.color.rgb = C_MUTED

        _add_card(
            s1, 0.95, 4.75, 6.2, 1.9,
            "Project Highlights",
            [
                "• Domain: Telecom & Fiber-Optic City Grid Trenching Optimization",
                "• Custom DS: Adjacency List, Indexed Binary Min-Heap, Disjoint Set, MergeSort, BFS Queue",
                "• Stack: Pure Python + FastAPI Trace Engine + React / TypeScript / GSAP SVG UI",
            ],
            bg=C_PANEL,
        )
        s1.shapes.add_picture(str(img_mst), Inches(7.4), Inches(1.45), width=Inches(5.3))
        _set_notes(
            s1,
            "Good morning/afternoon. Today I am presenting GridSpan for the CSM228 Data Structures Continuous Assessment. "
            "Rather than building an abstract graph toy, GridSpan solves a real civil-telecom problem: connecting regional city hubs "
            "with fiber-optic cable at minimum trenching cost using Prim's and Kruskal's Minimum Spanning Tree algorithms—powered "
            "completely by from-scratch Python data structures without library shortcuts."
        )

        # Slide 2: Problem Statement
        s2 = prs.slides.add_slide(blank)
        _set_bg(s2, C_PAPER)
        _add_header(s2, "1. Problem Statement", "Eliminating Redundant Fiber Trenching Cost in City Meshes", 2)

        _add_card(
            s2, 0.65, 1.75, 5.55, 2.45,
            "Real-World Telecom Challenge",
            [
                "• Telecom planners propose E candidate fiber trenches connecting V regional city hubs, each with a known trenching & cable CAPEX weight w(u, v).",
                "• Deploying every candidate corridor creates costly cycles and redundant loops.",
                "• Goal: Select exactly (V - 1) links per connected cluster so every hub can communicate at minimum total cost.",
            ],
        )
        _add_card(
            s2, 0.65, 4.4, 5.55, 2.25,
            "Formal Graph Formulation",
            [
                "• Input: Undirected weighted graph G = (V, E, w) with non-negative link costs.",
                "• Output: Minimum Spanning Tree T (or Minimum Spanning Forest if G is disconnected) minimizing sum w(e) over e in T.",
                "• Example (Metro Core Ring): 92 total mesh units -> 35 MST units (62.0% reduction).",
            ],
            bg=C_EMERALD_SOFT, border=C_EMERALD, title_color=C_EMERALD,
        )
        s2.shapes.add_picture(str(img_mesh), Inches(6.5), Inches(1.75), width=Inches(6.1))
        cap2 = s2.shapes.add_textbox(Inches(6.5), Inches(6.05), Inches(6.1), Inches(0.5))
        cp2 = cap2.text_frame.paragraphs[0]
        cp2.text = "Messy 12-link candidate mesh (Original Weight: 92) before MST pruning"
        cp2.alignment = PP_ALIGN.CENTER
        cp2.font.name = FONT_SANS
        cp2.font.size = Pt(11.5)
        cp2.font.color.rgb = C_MUTED
        _set_notes(
            s2,
            "Here is the problem statement. Suppose a telecom provider needs to link seven city hubs. Building all twelve candidate routes "
            "costs 92 units and wastes capital on redundant cycles. Formally, we model the city grid as an undirected weighted graph G=(V,E) "
            "and compute a Minimum Spanning Tree—or Minimum Spanning Forest if the grid contains isolated clusters—cutting cost from 92 down to 35."
        )

        # Slide 3: Objectives
        s3 = prs.slides.add_slide(blank)
        _set_bg(s3, C_PAPER)
        _add_header(s3, "2. Objectives", "Four Engineering Objectives Driving Design & Verification", 3)

        cards_s3 = [
            (0.65, 1.85, "Objective 1 — Zero-Shortcut Data Structures",
             ["• Implement AdjacencyListGraph, IndexedBinaryMinHeap, DisjointSet, MergeSort, and BFSQueue 100% from scratch in Python.",
              "• Prohibit stdlib heapq, networkx, collections.deque, and built-in .sort() / sorted()."], C_COBALT),
            (6.8, 1.85, "Objective 2 — Algorithmic Parity & Start Flexibility",
             ["• Prove identical optimal MST weights across Prim's and Kruskal's on arbitrary graphs.",
              "• Allow live selection of any starting hub in Prim's to demonstrate Cut-Property invariance."], C_EMERALD),
            (0.65, 4.35, "Objective 3 — Trace-Driven Visual Choreography",
             ["• Emit exact deterministic execution snapshots from FastAPI rather than faking UI states in JavaScript.",
              "• Smoothly highlight checked edges, flag cycle/visited rejections, and fade unused edges at completion."], C_AMBER),
            (6.8, 4.35, "Objective 4 — Disconnected Grid Resilience",
             ["• Detect disconnected regions in O(V + E) using custom BFSQueue before MST execution.",
              "• Compute Minimum Spanning Forests gracefully across multiple clusters without crashing."], C_INK),
        ]
        for x, y, title, lines, color in cards_s3:
            _add_card(s3, x, y, 5.85, 2.2, title, lines, title_color=color)

        _set_notes(
            s3,
            "Our project targets four concrete objectives. First, implement every supporting data structure from scratch in pure Python. "
            "Second, verify exact MST weight parity between Prim's and Kruskal's regardless of which starting node an evaluator selects for Prim's. "
            "Third, drive the frontend strictly from backend execution traces so every animation reflects real data structure operations. "
            "Fourth, handle disconnected topologies cleanly as a Minimum Spanning Forest via our custom BFSQueue."
        )

        # Slide 4: Data Structures Overview Table
        s4 = prs.slides.add_slide(blank)
        _set_bg(s4, C_PAPER)
        _add_header(s4, "3. Data Structures Used", "Complete Suite of Custom Python Structures & Complexities", 4)

        rows_data = [
            ["Data Structure", "Module", "Core Operations & Invariants", "Time Complexity", "Algorithm Role"],
            ["AdjacencyListGraph", "dsa/graph.py", "Nodes, edges, neighbor iteration, weight edits", "O(V + E) space", "Shared graph model"],
            ["IndexedBinaryMinHeap", "dsa/min_heap.py", "push, pop_min, O(log V) decrease_key via _pos[]", "O(log V) update", "Prim's greedy frontier"],
            ["DisjointSet (Union-Find)", "dsa/disjoint_set.py", "Two-pass Path Compression + Union by Rank", "O(alpha(V)) amort.", "Kruskal's cycle guard"],
            ["MergeSort", "dsa/sorting.py", "Top-down stable divide-and-conquer sort", "O(E log E)", "Kruskal's edge order"],
            ["BFSQueue", "dsa/queue.py", "Head-pointer FIFO buffer with compaction", "O(1) amort. ops", "Connectivity / MSF"],
        ]
        tbl_shape = s4.shapes.add_table(len(rows_data), 5, Inches(0.65), Inches(1.85), Inches(12.03), Inches(4.75))
        table = tbl_shape.table
        col_widths = [Inches(2.4), Inches(1.9), Inches(3.83), Inches(1.85), Inches(2.05)]
        for i, w in enumerate(col_widths):
            table.columns[i].width = w

        for r_idx, row in enumerate(rows_data):
            for c_idx, val in enumerate(row):
                cell = table.cell(r_idx, c_idx)
                cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                cell.fill.solid()
                if r_idx == 0:
                    cell.fill.fore_color.rgb = C_COBALT
                elif r_idx % 2 == 1:
                    cell.fill.fore_color.rgb = C_PANEL
                else:
                    cell.fill.fore_color.rgb = C_SUBTLE
                p = cell.text_frame.paragraphs[0]
                p.text = val
                p.font.name = FONT_MONO if c_idx in {1, 3} and r_idx > 0 else FONT_SANS
                p.font.size = Pt(12 if r_idx == 0 else 11.5)
                p.font.bold = r_idx == 0 or c_idx == 0
                p.font.color.rgb = C_WHITE if r_idx == 0 else C_INK

        _set_notes(
            s4,
            "This table summarizes all five custom data structures inside our dsa/ package. Notice that we do not import heapq, networkx, "
            "collections.deque, or use Python's built-in sort. Every single one of those operations is verified by an AST test in pytest."
        )

        # Slide 5: Prim's Data Structures Deep Dive
        s5 = prs.slides.add_slide(blank)
        _set_bg(s5, C_PAPER)
        _add_header(s5, "3. Data Structures Used (Prim's)", "IndexedBinaryMinHeap & AdjacencyListGraph Internals", 5)

        _add_card(
            s5, 0.65, 1.8, 5.55, 2.35,
            "Why Indexed Min-Heap vs. Lazy Heap?",
            [
                "• A standard heapq has no O(log V) decrease_key, forcing stale duplicate entries (size O(E)) in the queue.",
                "• Our IndexedBinaryMinHeap maintains _pos[node_id] -> array_index across every _swap().",
                "• Relaxing a shorter link updates priority in-place and sifts up in true O(log V) time.",
            ],
            title_color=C_COBALT,
        )
        _add_card(
            s5, 0.65, 4.35, 5.55, 2.3,
            "BFSQueue Component Discovery",
            [
                "• Before Prim's begins, AdjacencyListGraph.connected_components() runs BFS from the user-selected start hub.",
                "• Uses a head-indexed list queue (amortized O(1) dequeue) to isolate unreachable sub-grids cleanly.",
            ],
            bg=C_EMERALD_SOFT, border=C_EMERALD, title_color=C_EMERALD,
        )
        s5.shapes.add_picture(str(img_heap), Inches(6.45), Inches(1.8), width=Inches(6.2))
        _set_notes(
            s5,
            "In Prim's algorithm, the key data structure choice is an Indexed Binary Min-Heap. Unlike Python's heapq which forces lazy "
            "duplicate entries, our _pos dictionary tracks each hub's exact array index so decrease_key locates and promotes a hub in O(log V). "
            "Meanwhile, BFSQueue checks connectivity so disconnected clusters smoothly form a Minimum Spanning Forest."
        )

        # Slide 6: Kruskal's Data Structures Deep Dive
        s6 = prs.slides.add_slide(blank)
        _set_bg(s6, C_PAPER)
        _add_header(s6, "3. Data Structures Used (Kruskal's)", "Custom MergeSort & Path-Compressed DisjointSet", 6)

        _add_card(
            s6, 0.65, 1.8, 5.55, 2.25,
            "Stable Top-Down MergeSort",
            [
                "• Sorts all E edges by tuple key (weight, u, v, id) in deterministic O(E log E) worst-case time.",
                "• Stability guarantees reproducible tie-breaking without relying on Timsort (.sort()).",
            ],
            title_color=C_COBALT,
        )
        _add_card(
            s6, 0.65, 4.25, 5.55, 2.4,
            "Disjoint Set Union (Union-Find)",
            [
                "• Two-pass iterative find(x) applies Path Compression, flattening ancestor pointers directly to the root.",
                "• union(u, v) applies Union by Rank, attaching the shorter tree under the taller root.",
                "• Rejects candidate edge immediately if find(u) == find(v) in O(alpha(V)) amortized time.",
            ],
            bg=C_SUBTLE, border=C_HAIR, title_color=C_EMERALD,
        )
        s6.shapes.add_picture(str(img_kruskal_ds), Inches(6.45), Inches(1.8), width=Inches(6.2))
        _set_notes(
            s6,
            "For Kruskal's algorithm, we sort all candidate links globally using our recursive MergeSort in guaranteed O(E log E) worst-case time. "
            "Each link is then tested against DisjointSet: if find(u) equals find(v), adding that cable would create a redundant cycle, so we reject it. "
            "Otherwise, Union by Rank merges the two city clusters while Path Compression keeps trees nearly flat."
        )

        # Slide 7: Implementation & Architecture
        s7 = prs.slides.add_slide(blank)
        _set_bg(s7, C_PAPER)
        _add_header(s7, "4. Implementation", "End-to-End Architecture & Verification Pipeline", 7)

        s7.shapes.add_picture(str(img_arch), Inches(0.95), Inches(1.68), width=Inches(11.4))
        _add_card(
            s7, 0.65, 5.48, 5.85, 1.32,
            "Single-Command Local Reliability",
            ["• python run.py serves compiled Vite/GSAP static assets directly from FastAPI on 127.0.0.1:8000 — 100% offline-safe."],
        )
        _add_card(
            s7, 6.8, 5.48, 5.88, 1.32,
            "Automated Verification",
            ["• 19 Pytest unit & randomized MST parity tests, Ruff lint, Mypy strict types, TypeScript build, and Playwright checks."],
            bg=C_EMERALD_SOFT, border=C_EMERALD, title_color=C_EMERALD,
        )
        _set_notes(
            s7,
            "Architecturally, GridSpan cleanly separates data structure computation from presentation. The dsa/ package has zero third-party imports. "
            "FastAPI exposes /api/presets and /api/run, returning deterministic step-by-step snapshots consumed by our React and GSAP SVG frontend. "
            "Running python run.py starts everything offline in one command."
        )

        # Slide 8: Working Methodology — Prim's
        s8 = prs.slides.add_slide(blank)
        _set_bg(s8, C_PAPER)
        _add_header(s8, "5. Working Methodology (Prim's)", "Growing the Backbone from a Chosen Starting Hub", 8)

        _add_card(
            s8, 0.65, 1.8, 5.55, 4.8,
            "Step-by-Step Execution Flow",
            [
                "1. Initialize: Push user-chosen start hub (e.g. Hub A) into IndexedBinaryMinHeap with key = 0.",
                "2. Pop Minimum: Extract frontier hub u with lowest edge cost and lock its incoming edge into the MST.",
                "3. Relax Neighbors: For every neighbor v of u:",
                "   • If v is already visited -> Flag edge as skipped.",
                "   • If v not in heap -> push(v, w) as candidate.",
                "   • If w < key[v] -> Run O(log V) decrease_key(v, w).",
                "4. Reveal: Fade out all unused candidate edges at completion to isolate the optimal MST (92 -> 35).",
            ],
        )
        s8.shapes.add_picture(str(img_prims_mid), Inches(6.45), Inches(1.8), width=Inches(6.2))
        _set_notes(
            s8,
            "Here is Prim's working methodology on the Metro Core Ring preset. Starting at Hub A, Prim's grows a single connected tree outward. "
            "Whenever a newly visited hub reveals a cheaper corridor to an already-queued hub—like D-C (9 to 8) or D-E (5 to 3)—decrease_key promotes that hub in the Min-Heap, "
            "while superseded links like A-D (x13) and B-E (x5) are skipped as already visited. At the end, all unused edges smoothly fade out to reveal the exact 6-link MST costing 35 units."
        )

        # Slide 9: Working Methodology — Kruskal's
        s9 = prs.slides.add_slide(blank)
        _set_bg(s9, C_PAPER)
        _add_header(s9, "5. Working Methodology (Kruskal's)", "Global Cost Sorting & Cycle-Free Cluster Merging", 9)

        _add_card(
            s9, 0.65, 1.8, 5.55, 4.8,
            "Step-by-Step Execution Flow",
            [
                "1. Global Sort: MergeSort orders all 12 candidate links from cheapest (D-E: 3) to costliest (A-D: 13).",
                "2. Singleton Sets: DisjointSet starts with 7 isolated city hubs {A}, {B}, ..., {G}.",
                "3. Greedy Scan: Inspect next cheapest edge (u, v):",
                "   • If find(u) != find(v): Accept edge and run union(u, v).",
                "   • If find(u) == find(v): Flag crimson cycle (e.g. B-E cost 5) and discard.",
                "4. Early Stop & Reveal: Stop once V - 1 = 6 edges connect all hubs; fade unused corridors.",
            ],
        )
        s9.shapes.add_picture(str(img_kruskals_mid), Inches(6.45), Inches(1.8), width=Inches(6.2))
        _set_notes(
            s9,
            "In contrast, Kruskal's operates globally by edge cost rather than from a starting hub. After MergeSort orders the 12 links, "
            "edges D-E (3), B-D (4), and F-G (4) merge into components. When link B-E (cost 5) is checked, both B and E already share root D "
            "in the Disjoint Set, so Kruskal's flags a cycle and rejects it—eventually arriving at the exact same minimum cost of 35."
        )

        # Slide 10: Comparison & Live Demo Ready
        s10 = prs.slides.add_slide(blank)
        _set_bg(s10, C_PAPER)
        _add_header(s10, "5. Working Methodology & Comparison", "Prim's vs. Kruskal's Trade-Offs & Live Demonstration", 10)

        comp_rows = [
            ["Dimension", "Prim's Algorithm", "Kruskal's Algorithm"],
            ["Growth Strategy", "Single tree outward from chosen start hub", "Global forest merging cheapest links"],
            ["Core Data Structure", "AdjacencyListGraph + IndexedBinaryMinHeap", "MergeSort + DisjointSet (Rank + Compression)"],
            ["Time Complexity", "O((V + E) log V) — strong on dense grids", "O(E log E) — strong on sparse grids"],
            ["Cycle Prevention", "Visited set check before relaxation", "find(u) == find(v) in O(alpha(V))"],
            ["Metro Ring Result", "6 links, MST cost = 35 (62.0% saved)", "6 links, MST cost = 35 (62.0% saved)"],
        ]
        t_comp = s10.shapes.add_table(len(comp_rows), 3, Inches(0.65), Inches(1.8), Inches(12.03), Inches(3.25)).table
        t_comp.columns[0].width = Inches(2.5)
        t_comp.columns[1].width = Inches(4.76)
        t_comp.columns[2].width = Inches(4.77)

        for r_i, row in enumerate(comp_rows):
            for c_i, val in enumerate(row):
                cell = t_comp.cell(r_i, c_i)
                cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                cell.fill.solid()
                cell.fill.fore_color.rgb = C_COBALT if r_i == 0 else (C_PANEL if r_i % 2 == 1 else C_SUBTLE)
                p = cell.text_frame.paragraphs[0]
                p.text = val
                p.font.name = FONT_SANS
                p.font.size = Pt(12 if r_i == 0 else 11.5)
                p.font.bold = r_i == 0 or c_i == 0
                p.font.color.rgb = C_WHITE if r_i == 0 else C_INK

        _add_card(
            s10, 0.65, 5.28, 12.03, 1.45,
            "Live Demonstration Plan",
            [
                "1. Run Metro Core Ring with Prim's (Start Hub A -> switch live to Hub E) showing IndexedBinaryMinHeap decrease_key and identical cost 35.",
                "2. Switch to Kruskal's to show MergeSort edge order, DisjointSet merges, crimson cycle rejection, and end-fade MST reveal.",
                "3. Edit an edge weight or switch to Split Archipelago to demonstrate live re-tracing and Minimum Spanning Forest detection.",
            ],
            bg=C_EMERALD_SOFT, border=C_EMERALD, title_color=C_EMERALD,
        )
        _set_notes(
            s10,
            "To summarize: Prim's excels on denser meshes with O((V + E) log V) using an Indexed Min-Heap, while Kruskal's excels on sparse "
            "networks with O(E log E) sorting plus near-constant Union-Find cycle checks. Both guarantee the exact same optimal backbone cost. "
            "I am now ready to switch to the live GridSpan application and demonstrate both algorithms interactively."
        )

    prs.save(str(OUT_PPTX))
    print(f"Saved presentation to {OUT_PPTX}")


if __name__ == "__main__":
    build_presentation()
