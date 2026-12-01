"""Trace-driven Prim's and Kruskal's MST / MSF algorithms using pure-Python custom DS."""

from __future__ import annotations

from typing import Any

from .disjoint_set import DisjointSet
from .graph import AdjacencyListGraph, Edge
from .min_heap import IndexedBinaryMinHeap
from .sorting import merge_sort


def _fmt_cost(value: float) -> str:
    if float(value).is_integer():
        return str(int(value))
    return f"{value:.2f}".rstrip("0").rstrip(".")


def _node_name(graph: AdjacencyListGraph, node_id: str) -> str:
    return graph.node(node_id).label


def run_prims_trace(
    graph: AdjacencyListGraph,
    start_node_id: str | None = None,
) -> dict[str, Any]:
    """Execute Prim's algorithm using AdjacencyListGraph + IndexedBinaryMinHeap + BFSQueue."""
    nodes = graph.nodes()
    original_weight = graph.total_network_weight()

    if not nodes:
        return {
            "algorithm": "prims",
            "startNodeId": None,
            "originalWeight": 0.0,
            "mstWeight": 0.0,
            "savings": 0.0,
            "savingsPct": 0.0,
            "isConnected": True,
            "componentCount": 0,
            "mstEdgeIds": [],
            "steps": [
                {
                    "index": 0,
                    "action": "complete",
                    "edgeId": None,
                    "nodeId": None,
                    "caption": "Empty grid: add at least two hubs and a candidate link to compute an MST.",
                    "acceptedEdgeIds": [],
                    "rejectedEdgeIds": [],
                    "activeEdgeId": None,
                    "mstWeightSoFar": 0.0,
                    "visitedNodeIds": [],
                    "heap": [],
                    "sortedEdges": [],
                    "components": [],
                    "operationSummary": "Idle (0 hubs)",
                }
            ],
        }

    chosen_start = start_node_id if start_node_id is not None else nodes[0].id
    if not graph.has_node(chosen_start):
        raise ValueError(f"Start node '{chosen_start}' does not exist in the graph")

    components = graph.connected_components(start_node_id=chosen_start)
    component_count = len(components)
    is_connected = component_count <= 1

    heap = IndexedBinaryMinHeap()
    visited: set[str] = set()
    visited_order: list[str] = []
    accepted_edge_ids: list[str] = []
    rejected_edge_ids: list[str] = []
    rejected_set: set[str] = set()
    mst_weight = 0.0
    steps: list[dict[str, Any]] = []

    def push_step(
        action: str,
        caption: str,
        operation_summary: str,
        edge_id: str | None = None,
        node_id: str | None = None,
        active_edge_id: str | None = None,
    ) -> None:
        steps.append(
            {
                "index": len(steps),
                "action": action,
                "edgeId": edge_id,
                "nodeId": node_id,
                "caption": caption,
                "acceptedEdgeIds": list(accepted_edge_ids),
                "rejectedEdgeIds": list(rejected_edge_ids),
                "activeEdgeId": active_edge_id,
                "mstWeightSoFar": round(mst_weight, 6),
                "visitedNodeIds": list(visited_order),
                "heap": heap.snapshot(),
                "sortedEdges": [],
                "components": [],
                "operationSummary": operation_summary,
            }
        )

    for comp_idx, comp_nodes in enumerate(components):
        seed_id = comp_nodes[0]
        heap.push(key=seed_id, priority=0.0, parent=None, edge_id=None)

        if comp_idx == 0:
            push_step(
                action="init",
                node_id=seed_id,
                caption=(
                    f"Start Prim's at Hub {seed_id} ({_node_name(graph, seed_id)}): "
                    f"push {seed_id} with cost 0 into IndexedBinaryMinHeap."
                ),
                operation_summary=f"push({seed_id}, 0)",
            )
        else:
            push_step(
                action="component_jump",
                node_id=seed_id,
                caption=(
                    f"Disconnected cluster detected via BFSQueue: jump to Hub {seed_id} "
                    f"({_node_name(graph, seed_id)}) to extend Minimum Spanning Forest."
                ),
                operation_summary=f"BFSQueue jump -> push({seed_id}, 0)",
            )

        while not heap.is_empty():
            min_entry = heap.pop_min()
            u = min_entry.key
            parent_id = min_entry.parent
            incoming_edge_id = min_entry.edge_id

            if incoming_edge_id is not None and parent_id is not None:
                push_step(
                    action="consider",
                    edge_id=incoming_edge_id,
                    node_id=u,
                    active_edge_id=incoming_edge_id,
                    caption=(
                        f"Pop min from heap: Hub {u} via {parent_id}–{u} "
                        f"(cost {_fmt_cost(min_entry.priority)})."
                    ),
                    operation_summary=f"pop_min() -> {u} (cost {_fmt_cost(min_entry.priority)})",
                )

                visited.add(u)
                visited_order.append(u)
                accepted_edge_ids.append(incoming_edge_id)
                mst_weight += min_entry.priority

                push_step(
                    action="accept",
                    edge_id=incoming_edge_id,
                    node_id=u,
                    active_edge_id=incoming_edge_id,
                    caption=(
                        f"Accept {parent_id}–{u} (cost {_fmt_cost(min_entry.priority)}): "
                        f"Hub {u} joins the fiber backbone (total {_fmt_cost(mst_weight)})."
                    ),
                    operation_summary=f"MST += {parent_id}–{u} ({_fmt_cost(min_entry.priority)})",
                )
            else:
                visited.add(u)
                visited_order.append(u)

            # Relax outgoing edges in deterministic adjacency order
            for neighbor in graph.neighbors(u):
                v = neighbor.node_id
                w = neighbor.weight
                eid = neighbor.edge_id

                if eid == incoming_edge_id:
                    continue

                if v in visited:
                    # Only log rejection if this edge wasn't already resolved from the opposite direction
                    if eid not in rejected_set and eid not in accepted_edge_ids:
                        rejected_set.add(eid)
                        rejected_edge_ids.append(eid)
                        push_step(
                            action="reject",
                            edge_id=eid,
                            node_id=v,
                            active_edge_id=eid,
                            caption=(
                                f"Skip {u}–{v} (cost {_fmt_cost(w)}): "
                                f"Hub {v} is already connected to the backbone."
                            ),
                            operation_summary=f"reject({u}–{v}): visited",
                        )
                    continue

                if not heap.contains(v):
                    heap.push(key=v, priority=w, parent=u, edge_id=eid)
                    push_step(
                        action="relax",
                        edge_id=eid,
                        node_id=v,
                        active_edge_id=eid,
                        caption=(
                            f"Check {u}–{v} (cost {_fmt_cost(w)}): "
                            f"push Hub {v} into Min-Heap with key {_fmt_cost(w)}."
                        ),
                        operation_summary=f"push({v}, {_fmt_cost(w)}) via {u}–{v}",
                    )
                else:
                    old_w = heap.get_priority(v)
                    if w < old_w:
                        heap.decrease_key(key=v, new_priority=w, new_parent=u, new_edge_id=eid)
                        push_step(
                            action="decrease_key",
                            edge_id=eid,
                            node_id=v,
                            active_edge_id=eid,
                            caption=(
                                f"Relax {u}–{v} (cost {_fmt_cost(w)} < {_fmt_cost(old_w)}): "
                                f"O(log V) decrease_key updates Hub {v} in Min-Heap."
                            ),
                            operation_summary=f"decrease_key({v}, {_fmt_cost(old_w)} -> {_fmt_cost(w)})",
                        )
                    else:
                        if eid not in rejected_set:
                            rejected_set.add(eid)
                            rejected_edge_ids.append(eid)
                        push_step(
                            action="reject",
                            edge_id=eid,
                            node_id=v,
                            active_edge_id=eid,
                            caption=(
                                f"Skip {u}–{v} (cost {_fmt_cost(w)} >= {_fmt_cost(old_w)}): "
                                f"Min-Heap already holds a cheaper route to Hub {v}."
                            ),
                            operation_summary=f"reject({u}–{v}): {_fmt_cost(w)} >= {_fmt_cost(old_w)}",
                        )

    savings = round(original_weight - mst_weight, 6)
    savings_pct = round((savings / original_weight) * 100.0, 1) if original_weight > 0 else 0.0
    structure_word = "Minimum Spanning Tree" if is_connected else f"Minimum Spanning Forest ({component_count} clusters)"

    push_step(
        action="complete",
        caption=(
            f"Prim's complete: {structure_word} built with {len(accepted_edge_ids)} links — "
            f"cost reduced from {_fmt_cost(original_weight)} to {_fmt_cost(mst_weight)} "
            f"(saved {_fmt_cost(savings)}, {savings_pct}%)."
        ),
        operation_summary=f"Complete: MST cost {_fmt_cost(mst_weight)}",
    )

    return {
        "algorithm": "prims",
        "startNodeId": chosen_start,
        "originalWeight": original_weight,
        "mstWeight": round(mst_weight, 6),
        "savings": savings,
        "savingsPct": savings_pct,
        "isConnected": is_connected,
        "componentCount": component_count,
        "mstEdgeIds": accepted_edge_ids,
        "steps": steps,
    }


def run_kruskals_trace(graph: AdjacencyListGraph) -> dict[str, Any]:
    """Execute Kruskal's algorithm using custom MergeSort + DisjointSet (Union-Find)."""
    nodes = graph.nodes()
    original_weight = graph.total_network_weight()

    if not nodes:
        return {
            "algorithm": "kruskals",
            "startNodeId": None,
            "originalWeight": 0.0,
            "mstWeight": 0.0,
            "savings": 0.0,
            "savingsPct": 0.0,
            "isConnected": True,
            "componentCount": 0,
            "mstEdgeIds": [],
            "steps": [
                {
                    "index": 0,
                    "action": "complete",
                    "edgeId": None,
                    "nodeId": None,
                    "caption": "Empty grid: add at least two hubs and a candidate link to compute an MST.",
                    "acceptedEdgeIds": [],
                    "rejectedEdgeIds": [],
                    "activeEdgeId": None,
                    "mstWeightSoFar": 0.0,
                    "visitedNodeIds": [],
                    "heap": [],
                    "sortedEdges": [],
                    "components": [],
                    "operationSummary": "Idle (0 hubs)",
                }
            ],
        }

    components = graph.connected_components()
    component_count = len(components)
    is_connected = component_count <= 1
    target_edges = len(nodes) - component_count

    sorted_edges: list[Edge] = merge_sort(
        graph.edges(),
        key=lambda e: (e.weight, e.u, e.v, e.id),
    )

    node_ids = [n.id for n in nodes]
    dsu = DisjointSet(node_ids)

    accepted_edge_ids: list[str] = []
    accepted_set: set[str] = set()
    rejected_edge_ids: list[str] = []
    rejected_set: set[str] = set()
    connected_nodes: set[str] = set()
    mst_weight = 0.0
    steps: list[dict[str, Any]] = []

    def build_sorted_snapshot(active_eid: str | None) -> list[dict[str, Any]]:
        rows: list[dict[str, Any]] = []
        for idx, edge in enumerate(sorted_edges):
            if edge.id in accepted_set:
                status = "accepted"
            elif edge.id in rejected_set:
                status = "rejected"
            elif edge.id == active_eid:
                status = "active"
            else:
                status = "pending"
            rows.append(
                {
                    "rank": idx + 1,
                    "edgeId": edge.id,
                    "u": edge.u,
                    "v": edge.v,
                    "weight": edge.weight,
                    "status": status,
                }
            )
        return rows

    def push_step(
        action: str,
        caption: str,
        operation_summary: str,
        edge_id: str | None = None,
        active_edge_id: str | None = None,
    ) -> None:
        steps.append(
            {
                "index": len(steps),
                "action": action,
                "edgeId": edge_id,
                "nodeId": None,
                "caption": caption,
                "acceptedEdgeIds": list(accepted_edge_ids),
                "rejectedEdgeIds": list(rejected_edge_ids),
                "activeEdgeId": active_edge_id,
                "mstWeightSoFar": round(mst_weight, 6),
                "visitedNodeIds": merge_sort(list(connected_nodes)),
                "heap": [],
                "sortedEdges": build_sorted_snapshot(active_edge_id),
                "components": dsu.snapshot(),
                "operationSummary": operation_summary,
            }
        )

    push_step(
        action="init",
        caption=(
            f"Sorted {len(sorted_edges)} candidate links with MergeSort; "
            f"initialized {len(nodes)} singleton sets in DisjointSet."
        ),
        operation_summary=f"MergeSort({len(sorted_edges)} edges) + Init {len(nodes)} sets",
    )

    for edge in sorted_edges:
        if len(accepted_edge_ids) == target_edges:
            break

        push_step(
            action="consider",
            edge_id=edge.id,
            active_edge_id=edge.id,
            caption=(
                f"Inspect {edge.u}–{edge.v} (cost {_fmt_cost(edge.weight)}): "
                f"compare find({edge.u}) and find({edge.v}) in DisjointSet."
            ),
            operation_summary=f"find({edge.u}) vs find({edge.v})",
        )

        root_u = dsu.find(edge.u)
        root_v = dsu.find(edge.v)

        if root_u != root_v:
            dsu.union(edge.u, edge.v)
            accepted_edge_ids.append(edge.id)
            accepted_set.add(edge.id)
            connected_nodes.add(edge.u)
            connected_nodes.add(edge.v)
            mst_weight += edge.weight

            push_step(
                action="accept",
                edge_id=edge.id,
                active_edge_id=edge.id,
                caption=(
                    f"Accept {edge.u}–{edge.v} (cost {_fmt_cost(edge.weight)}): "
                    f"merges sets via Union by Rank ({dsu.component_count} sets remain)."
                ),
                operation_summary=f"union({edge.u}, {edge.v}) -> {dsu.component_count} sets",
            )
        else:
            rejected_edge_ids.append(edge.id)
            rejected_set.add(edge.id)
            push_step(
                action="reject",
                edge_id=edge.id,
                active_edge_id=edge.id,
                caption=(
                    f"Reject {edge.u}–{edge.v} (cost {_fmt_cost(edge.weight)}): "
                    f"both hubs share root {root_u} — adding it would form a cycle."
                ),
                operation_summary=f"reject({edge.u}–{edge.v}): cycle in set {root_u}",
            )

    savings = round(original_weight - mst_weight, 6)
    savings_pct = round((savings / original_weight) * 100.0, 1) if original_weight > 0 else 0.0
    structure_word = "Minimum Spanning Tree" if is_connected else f"Minimum Spanning Forest ({component_count} clusters)"

    push_step(
        action="complete",
        caption=(
            f"Kruskal's complete: {structure_word} built with {len(accepted_edge_ids)} links — "
            f"cost reduced from {_fmt_cost(original_weight)} to {_fmt_cost(mst_weight)} "
            f"(saved {_fmt_cost(savings)}, {savings_pct}%)."
        ),
        operation_summary=f"Complete: MST cost {_fmt_cost(mst_weight)}",
    )

    return {
        "algorithm": "kruskals",
        "startNodeId": None,
        "originalWeight": original_weight,
        "mstWeight": round(mst_weight, 6),
        "savings": savings,
        "savingsPct": savings_pct,
        "isConnected": is_connected,
        "componentCount": component_count,
        "mstEdgeIds": accepted_edge_ids,
        "steps": steps,
    }
