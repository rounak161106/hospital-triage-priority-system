"""Custom Disjoint Set Union (Union-Find) with Path Compression & Union by Rank."""

from __future__ import annotations

from typing import Any

from .sorting import merge_sort


class DisjointSet:
    """Disjoint-Set forest supporting O(alpha(V)) amortized find and union."""

    def __init__(self, keys: list[str]) -> None:
        self._order: list[str] = list(keys)
        self._parent: dict[str, str] = {k: k for k in keys}
        self._rank: dict[str, int] = {k: 0 for k in keys}
        self._components: int = len(keys)

    @property
    def component_count(self) -> int:
        return self._components

    def find(self, key: str) -> str:
        """Find representative root with iterative two-pass Path Compression."""
        if key not in self._parent:
            raise KeyError(f"Key '{key}' does not exist in DisjointSet")

        root = key
        while self._parent[root] != root:
            root = self._parent[root]

        # Path compression: point every visited node directly to root
        curr = key
        while curr != root:
            nxt = self._parent[curr]
            self._parent[curr] = root
            curr = nxt

        return root

    def union(self, a: str, b: str) -> bool:
        """Merge components containing a and b via Union by Rank.

        Returns True if a merge occurred, False if already in the same set (cycle).
        """
        root_a = self.find(a)
        root_b = self.find(b)
        if root_a == root_b:
            return False

        rank_a = self._rank[root_a]
        rank_b = self._rank[root_b]

        if rank_a < rank_b:
            self._parent[root_a] = root_b
        elif rank_a > rank_b:
            self._parent[root_b] = root_a
        else:
            # Deterministic root choice when ranks match: lexicographically smaller key
            if root_a <= root_b:
                self._parent[root_b] = root_a
                self._rank[root_a] += 1
            else:
                self._parent[root_a] = root_b
                self._rank[root_b] += 1

        self._components -= 1
        return True

    def connected(self, a: str, b: str) -> bool:
        return self.find(a) == self.find(b)

    def snapshot(self) -> list[dict[str, Any]]:
        """Return deterministic list of current disjoint component groups."""
        groups: dict[str, list[str]] = {}
        for key in self._order:
            root = self.find(key)
            if root not in groups:
                groups[root] = []
            groups[root].append(key)

        roots = merge_sort(list(groups.keys()))
        result: list[dict[str, Any]] = []
        for root in roots:
            members = merge_sort(groups[root])
            result.append(
                {
                    "root": root,
                    "rank": self._rank[root],
                    "members": members,
                }
            )
        return result
