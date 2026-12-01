"""Curated Telecom & Fiber-Optic City Grid network presets (100% local coordinates)."""

from __future__ import annotations

from typing import Any

from .graph import AdjacencyListGraph

PRESETS: list[dict[str, Any]] = [
    {
        "id": "metro-core-ring",
        "name": "Metro Core Ring",
        "subtitle": "7 city hubs, 12 candidate fiber links",
        "defaultStartNodeId": "A",
        "nodes": [
            {"id": "A", "label": "Central IX", "x": 150, "y": 305},
            {"id": "B", "label": "North Station", "x": 335, "y": 115},
            {"id": "C", "label": "Tech District", "x": 405, "y": 485},
            {"id": "D", "label": "Civic Core", "x": 555, "y": 280},
            {"id": "E", "label": "East Relay", "x": 730, "y": 130},
            {"id": "F", "label": "Harbor Yard", "x": 735, "y": 475},
            {"id": "G", "label": "Airport Node", "x": 880, "y": 300},
        ],
        "edges": [
            {"id": "e1", "u": "A", "v": "B", "weight": 10},
            {"id": "e2", "u": "A", "v": "C", "weight": 11},
            {"id": "e3", "u": "A", "v": "D", "weight": 13},
            {"id": "e4", "u": "B", "v": "C", "weight": 9},
            {"id": "e5", "u": "B", "v": "D", "weight": 4},
            {"id": "e6", "u": "B", "v": "E", "weight": 5},
            {"id": "e7", "u": "C", "v": "D", "weight": 8},
            {"id": "e8", "u": "C", "v": "F", "weight": 12},
            {"id": "e9", "u": "D", "v": "E", "weight": 3},
            {"id": "e10", "u": "D", "v": "F", "weight": 7},
            {"id": "e11", "u": "E", "v": "G", "weight": 6},
            {"id": "e12", "u": "F", "v": "G", "weight": 4},
        ],
    },
    {
        "id": "regional-fiber-mesh",
        "name": "Regional Fiber Mesh",
        "subtitle": "9 regional cities, 17 redundant trench options",
        "defaultStartNodeId": "A",
        "nodes": [
            {"id": "A", "label": "West Gate", "x": 125, "y": 225},
            {"id": "B", "label": "Valley Sub", "x": 165, "y": 445},
            {"id": "C", "label": "North Ridge", "x": 355, "y": 105},
            {"id": "D", "label": "Metro Hub", "x": 395, "y": 310},
            {"id": "E", "label": "South Park", "x": 420, "y": 510},
            {"id": "F", "label": "River Crossing", "x": 620, "y": 195},
            {"id": "G", "label": "Port Terminal", "x": 640, "y": 440},
            {"id": "H", "label": "East Exchange", "x": 855, "y": 165},
            {"id": "I", "label": "Coastal Relay", "x": 865, "y": 395},
        ],
        "edges": [
            {"id": "r1", "u": "A", "v": "B", "weight": 9},
            {"id": "r2", "u": "A", "v": "C", "weight": 6},
            {"id": "r3", "u": "A", "v": "D", "weight": 8},
            {"id": "r4", "u": "B", "v": "D", "weight": 5},
            {"id": "r5", "u": "B", "v": "E", "weight": 11},
            {"id": "r6", "u": "C", "v": "D", "weight": 7},
            {"id": "r7", "u": "C", "v": "F", "weight": 10},
            {"id": "r8", "u": "C", "v": "H", "weight": 16},
            {"id": "r9", "u": "D", "v": "E", "weight": 4},
            {"id": "r10", "u": "D", "v": "F", "weight": 6},
            {"id": "r11", "u": "D", "v": "G", "weight": 12},
            {"id": "r12", "u": "E", "v": "G", "weight": 7},
            {"id": "r13", "u": "F", "v": "G", "weight": 8},
            {"id": "r14", "u": "F", "v": "H", "weight": 5},
            {"id": "r15", "u": "F", "v": "I", "weight": 14},
            {"id": "r16", "u": "G", "v": "I", "weight": 6},
            {"id": "r17", "u": "H", "v": "I", "weight": 9},
        ],
    },
    {
        "id": "dense-cross-grid",
        "name": "Dense Cross-Grid",
        "subtitle": "6 hubs, 11 links — ideal for testing Prim's start-hub parity",
        "defaultStartNodeId": "A",
        "nodes": [
            {"id": "A", "label": "Alpha IX", "x": 195, "y": 175},
            {"id": "B", "label": "Beta Node", "x": 500, "y": 115},
            {"id": "C", "label": "Gamma Hub", "x": 805, "y": 175},
            {"id": "D", "label": "Delta Core", "x": 195, "y": 445},
            {"id": "E", "label": "Epsilon Yard", "x": 500, "y": 505},
            {"id": "F", "label": "Zeta Relay", "x": 805, "y": 445},
        ],
        "edges": [
            {"id": "d1", "u": "A", "v": "B", "weight": 6},
            {"id": "d2", "u": "A", "v": "D", "weight": 3},
            {"id": "d3", "u": "A", "v": "E", "weight": 9},
            {"id": "d4", "u": "B", "v": "C", "weight": 5},
            {"id": "d5", "u": "B", "v": "D", "weight": 7},
            {"id": "d6", "u": "B", "v": "E", "weight": 4},
            {"id": "d7", "u": "B", "v": "F", "weight": 11},
            {"id": "d8", "u": "C", "v": "E", "weight": 8},
            {"id": "d9", "u": "C", "v": "F", "weight": 2},
            {"id": "d10", "u": "D", "v": "E", "weight": 6},
            {"id": "d11", "u": "E", "v": "F", "weight": 5},
        ],
    },
    {
        "id": "split-archipelago",
        "name": "Split Archipelago",
        "subtitle": "8 hubs in 2 disconnected zones — demonstrates BFSQueue MSF",
        "defaultStartNodeId": "A",
        "nodes": [
            {"id": "A", "label": "West Pier", "x": 145, "y": 180},
            {"id": "B", "label": "Bay North", "x": 355, "y": 145},
            {"id": "C", "label": "Bay South", "x": 175, "y": 430},
            {"id": "D", "label": "West Relay", "x": 385, "y": 410},
            {"id": "E", "label": "East Pier", "x": 625, "y": 165},
            {"id": "F", "label": "Atoll Hub", "x": 845, "y": 185},
            {"id": "G", "label": "Reef Core", "x": 655, "y": 440},
            {"id": "H", "label": "Outer Relay", "x": 865, "y": 425},
        ],
        "edges": [
            {"id": "s1", "u": "A", "v": "B", "weight": 4},
            {"id": "s2", "u": "A", "v": "C", "weight": 7},
            {"id": "s3", "u": "A", "v": "D", "weight": 9},
            {"id": "s4", "u": "B", "v": "D", "weight": 5},
            {"id": "s5", "u": "C", "v": "D", "weight": 3},
            {"id": "s6", "u": "E", "v": "F", "weight": 6},
            {"id": "s7", "u": "E", "v": "G", "weight": 4},
            {"id": "s8", "u": "E", "v": "H", "weight": 10},
            {"id": "s9", "u": "F", "v": "H", "weight": 5},
            {"id": "s10", "u": "G", "v": "H", "weight": 8},
        ],
    },
    {
        "id": "tangled-mega-web",
        "name": "Tangled Mega-Web",
        "subtitle": "14 hubs, 36 criss-crossing candidate links — stress-tests MST pruning",
        "defaultStartNodeId": "A",
        "nodes": [
            {"id": "A", "label": "West Gate", "x": 100, "y": 245},
            {"id": "B", "label": "Harbor West", "x": 140, "y": 435},
            {"id": "C", "label": "South Bay", "x": 295, "y": 495},
            {"id": "D", "label": "North Ridge", "x": 245, "y": 130},
            {"id": "E", "label": "Midtown IX", "x": 300, "y": 310},
            {"id": "F", "label": "Summit Core", "x": 435, "y": 135},
            {"id": "G", "label": "Civic Yard", "x": 455, "y": 445},
            {"id": "H", "label": "Metro Nexus", "x": 545, "y": 255},
            {"id": "I", "label": "Port Central", "x": 635, "y": 495},
            {"id": "J", "label": "Tech Park", "x": 665, "y": 128},
            {"id": "K", "label": "East Relay", "x": 730, "y": 350},
            {"id": "L", "label": "North Terminal", "x": 865, "y": 165},
            {"id": "M", "label": "Airport Hub", "x": 900, "y": 325},
            {"id": "N", "label": "Coastal Edge", "x": 835, "y": 490},
        ],
        "edges": [
            {"id": "t1", "u": "B", "v": "C", "weight": 11},
            {"id": "t2", "u": "K", "v": "M", "weight": 2},
            {"id": "t3", "u": "K", "v": "N", "weight": 11},
            {"id": "t4", "u": "A", "v": "D", "weight": 4},
            {"id": "t5", "u": "G", "v": "I", "weight": 4},
            {"id": "t6", "u": "D", "v": "F", "weight": 7},
            {"id": "t7", "u": "A", "v": "B", "weight": 3},
            {"id": "t8", "u": "B", "v": "E", "weight": 5},
            {"id": "t9", "u": "J", "v": "L", "weight": 14},
            {"id": "t10", "u": "E", "v": "G", "weight": 9},
            {"id": "t11", "u": "H", "v": "K", "weight": 6},
            {"id": "t12", "u": "F", "v": "J", "weight": 16},
            {"id": "t13", "u": "E", "v": "H", "weight": 5},
            {"id": "t14", "u": "E", "v": "K", "weight": 8},
            {"id": "t15", "u": "I", "v": "K", "weight": 13},
            {"id": "t16", "u": "E", "v": "F", "weight": 20},
            {"id": "t17", "u": "D", "v": "N", "weight": 46},
            {"id": "t18", "u": "J", "v": "M", "weight": 24},
            {"id": "t19", "u": "A", "v": "G", "weight": 12},
            {"id": "t20", "u": "C", "v": "E", "weight": 14},
            {"id": "t21", "u": "E", "v": "N", "weight": 42},
            {"id": "t22", "u": "H", "v": "L", "weight": 33},
            {"id": "t23", "u": "I", "v": "M", "weight": 10},
            {"id": "t24", "u": "E", "v": "J", "weight": 34},
            {"id": "t25", "u": "A", "v": "H", "weight": 39},
            {"id": "t26", "u": "C", "v": "F", "weight": 14},
            {"id": "t27", "u": "F", "v": "M", "weight": 36},
            {"id": "t28", "u": "I", "v": "J", "weight": 28},
            {"id": "t29", "u": "C", "v": "H", "weight": 14},
            {"id": "t30", "u": "L", "v": "N", "weight": 28},
            {"id": "t31", "u": "F", "v": "G", "weight": 12},
            {"id": "t32", "u": "H", "v": "I", "weight": 22},
            {"id": "t33", "u": "A", "v": "C", "weight": 25},
            {"id": "t34", "u": "D", "v": "G", "weight": 13},
            {"id": "t35", "u": "D", "v": "I", "weight": 44},
            {"id": "t36", "u": "G", "v": "L", "weight": 43},
        ],
    },
]


def build_graph_from_dict(data: dict[str, Any]) -> AdjacencyListGraph:
    graph = AdjacencyListGraph()
    for n in data.get("nodes", []):
        graph.add_node(
            node_id=str(n["id"]),
            label=str(n.get("label") or n["id"]),
            x=float(n.get("x", 0.0)),
            y=float(n.get("y", 0.0)),
        )
    for e in data.get("edges", []):
        graph.add_edge(
            edge_id=str(e["id"]),
            u=str(e["u"]),
            v=str(e["v"]),
            weight=float(e["weight"]),
        )
    return graph


def get_preset_by_id(preset_id: str) -> dict[str, Any] | None:
    for preset in PRESETS:
        if preset["id"] == preset_id:
            return preset
    return None
