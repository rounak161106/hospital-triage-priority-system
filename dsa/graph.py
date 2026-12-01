"""Custom Adjacency List Graph implemented from scratch using BFSQueue for connectivity."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from .queue import BFSQueue


@dataclass(frozen=True)
class Node:
    id: str
    label: str
    x: float
    y: float


@dataclass(frozen=True)
class Edge:
    id: str
    u: str
    v: str
    weight: float


@dataclass(frozen=True)
class Neighbor:
    node_id: str
    weight: float
    edge_id: str


class AdjacencyListGraph:
    """Undirected weighted graph backed by an explicit adjacency list."""

    def __init__(self) -> None:
        self._nodes: dict[str, Node] = {}
        self._node_order: list[str] = []
        self._edges: dict[str, Edge] = {}
        self._edge_order: list[str] = []
        self._adj: dict[str, list[Neighbor]] = {}
        self._pair_to_edge_id: dict[tuple[str, str], str] = {}

    def add_node(self, node_id: str, label: str | None = None, x: float = 0.0, y: float = 0.0) -> Node:
        clean_id = node_id.strip()
        if not clean_id:
            raise ValueError("Node id cannot be empty")
        if clean_id in self._nodes:
            raise ValueError(f"Duplicate node id '{clean_id}'")
        if not (math.isfinite(x) and math.isfinite(y)):
            raise ValueError("Node coordinates must be finite numbers")

        node = Node(id=clean_id, label=(label or clean_id).strip() or clean_id, x=float(x), y=float(y))
        self._nodes[clean_id] = node
        self._node_order.append(clean_id)
        self._adj[clean_id] = []
        return node

    def add_edge(self, edge_id: str, u: str, v: str, weight: float) -> Edge:
        clean_edge_id = edge_id.strip()
        if not clean_edge_id:
            raise ValueError("Edge id cannot be empty")
        if clean_edge_id in self._edges:
            raise ValueError(f"Duplicate edge id '{clean_edge_id}'")
        if u not in self._nodes or v not in self._nodes:
            raise KeyError(f"Both endpoints '{u}' and '{v}' must exist before adding edge '{clean_edge_id}'")
        if u == v:
            raise ValueError(f"Self-loop on node '{u}' is not permitted")
        if not math.isfinite(weight) or weight < 0:
            raise ValueError("Edge weight must be a finite non-negative number")

        pair = self._canonical_pair(u, v)
        if pair in self._pair_to_edge_id:
            raise ValueError(f"Edge between '{u}' and '{v}' already exists")

        edge = Edge(id=clean_edge_id, u=u, v=v, weight=float(weight))
        self._edges[clean_edge_id] = edge
        self._edge_order.append(clean_edge_id)
        self._pair_to_edge_id[pair] = clean_edge_id
        self._adj[u].append(Neighbor(node_id=v, weight=edge.weight, edge_id=clean_edge_id))
        self._adj[v].append(Neighbor(node_id=u, weight=edge.weight, edge_id=clean_edge_id))
        return edge

    def update_edge_weight(self, edge_id: str, new_weight: float) -> Edge:
        if edge_id not in self._edges:
            raise KeyError(f"Edge '{edge_id}' does not exist")
        if not math.isfinite(new_weight) or new_weight < 0:
            raise ValueError("Edge weight must be a finite non-negative number")

        old = self._edges[edge_id]
        updated = Edge(id=old.id, u=old.u, v=old.v, weight=float(new_weight))
        self._edges[edge_id] = updated

        self._adj[old.u] = [
            Neighbor(node_id=n.node_id, weight=updated.weight, edge_id=n.edge_id)
            if n.edge_id == edge_id
            else n
            for n in self._adj[old.u]
        ]
        self._adj[old.v] = [
            Neighbor(node_id=n.node_id, weight=updated.weight, edge_id=n.edge_id)
            if n.edge_id == edge_id
            else n
            for n in self._adj[old.v]
        ]
        return updated

    def remove_edge(self, edge_id: str) -> None:
        if edge_id not in self._edges:
            raise KeyError(f"Edge '{edge_id}' does not exist")
        edge = self._edges.pop(edge_id)
        self._edge_order = [eid for eid in self._edge_order if eid != edge_id]
        pair = self._canonical_pair(edge.u, edge.v)
        self._pair_to_edge_id.pop(pair, None)
        self._adj[edge.u] = [n for n in self._adj[edge.u] if n.edge_id != edge_id]
        self._adj[edge.v] = [n for n in self._adj[edge.v] if n.edge_id != edge_id]

    def remove_node(self, node_id: str) -> None:
        if node_id not in self._nodes:
            raise KeyError(f"Node '{node_id}' does not exist")
        incident = [n.edge_id for n in self._adj[node_id]]
        for eid in incident:
            self.remove_edge(eid)
        del self._adj[node_id]
        del self._nodes[node_id]
        self._node_order = [nid for nid in self._node_order if nid != node_id]

    def has_node(self, node_id: str) -> bool:
        return node_id in self._nodes

    def node(self, node_id: str) -> Node:
        return self._nodes[node_id]

    def edge(self, edge_id: str) -> Edge:
        return self._edges[edge_id]

    def nodes(self) -> list[Node]:
        return [self._nodes[nid] for nid in self._node_order]

    def edges(self) -> list[Edge]:
        return [self._edges[eid] for eid in self._edge_order]

    def neighbors(self, node_id: str) -> list[Neighbor]:
        if node_id not in self._adj:
            raise KeyError(f"Node '{node_id}' does not exist")
        return list(self._adj[node_id])

    def node_count(self) -> int:
        return len(self._node_order)

    def edge_count(self) -> int:
        return len(self._edge_order)

    def total_network_weight(self) -> float:
        total = 0.0
        for eid in self._edge_order:
            total += self._edges[eid].weight
        return round(total, 6)

    def connected_components(self, start_node_id: str | None = None) -> list[list[str]]:
        """Discover connected components using custom BFSQueue in O(V + E)."""
        if not self._node_order:
            return []

        visited: set[str] = set()
        components: list[list[str]] = []

        roots = list(self._node_order)
        if start_node_id is not None:
            if start_node_id not in self._nodes:
                raise KeyError(f"Start node '{start_node_id}' does not exist")
            roots = [start_node_id] + [nid for nid in self._node_order if nid != start_node_id]

        for seed in roots:
            if seed in visited:
                continue
            queue: BFSQueue[str] = BFSQueue()
            queue.enqueue(seed)
            visited.add(seed)
            component: list[str] = []

            while not queue.is_empty():
                current = queue.dequeue()
                component.append(current)
                for neighbor in self._adj[current]:
                    if neighbor.node_id not in visited:
                        visited.add(neighbor.node_id)
                        queue.enqueue(neighbor.node_id)

            components.append(component)

        return components

    def is_connected(self) -> bool:
        if len(self._node_order) <= 1:
            return True
        return len(self.connected_components()) == 1

    def to_dict(self) -> dict[str, Any]:
        return {
            "nodes": [
                {"id": n.id, "label": n.label, "x": n.x, "y": n.y}
                for n in self.nodes()
            ],
            "edges": [
                {"id": e.id, "u": e.u, "v": e.v, "weight": e.weight}
                for e in self.edges()
            ],
        }

    @staticmethod
    def _canonical_pair(u: str, v: str) -> tuple[str, str]:
        return (u, v) if u <= v else (v, u)
