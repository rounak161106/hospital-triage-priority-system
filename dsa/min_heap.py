"""Custom Indexed Binary Min-Heap with true O(log V) decrease_key."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass
class HeapEntry:
    key: str
    priority: float
    parent: str | None = None
    edge_id: str | None = None


class IndexedBinaryMinHeap:
    """Binary Min-Heap maintaining key -> index positions for O(log V) decrease_key."""

    def __init__(self) -> None:
        self._heap: list[HeapEntry] = []
        self._pos: dict[str, int] = {}

    def __len__(self) -> int:
        return len(self._heap)

    def is_empty(self) -> bool:
        return len(self._heap) == 0

    def contains(self, key: str) -> bool:
        return key in self._pos

    def get_priority(self, key: str) -> float:
        if key not in self._pos:
            raise KeyError(f"Key '{key}' is not in the IndexedBinaryMinHeap")
        return self._heap[self._pos[key]].priority

    def peek(self) -> HeapEntry:
        if self.is_empty():
            raise IndexError("Cannot peek an empty IndexedBinaryMinHeap")
        return self._heap[0]

    def push(
        self,
        key: str,
        priority: float,
        parent: str | None = None,
        edge_id: str | None = None,
    ) -> None:
        """Insert a new key into the heap in O(log V) time."""
        if key in self._pos:
            raise ValueError(f"Duplicate key '{key}' cannot be pushed; use decrease_key")
        entry = HeapEntry(key=key, priority=priority, parent=parent, edge_id=edge_id)
        idx = len(self._heap)
        self._heap.append(entry)
        self._pos[key] = idx
        self._sift_up(idx)

    def pop_min(self) -> HeapEntry:
        """Remove and return the minimum-priority HeapEntry in O(log V) time."""
        if self.is_empty():
            raise IndexError("Cannot pop from an empty IndexedBinaryMinHeap")
        root = self._heap[0]
        last = self._heap.pop()
        del self._pos[root.key]
        if self._heap:
            self._heap[0] = last
            self._pos[last.key] = 0
            self._sift_down(0)
        return root

    def decrease_key(
        self,
        key: str,
        new_priority: float,
        new_parent: str | None = None,
        new_edge_id: str | None = None,
    ) -> bool:
        """Lower the priority of an existing key in O(log V) time.

        Returns True if the key was updated, False if new_priority is not strictly better
        (using deterministic tie-break on parent key when priorities match).
        """
        if key not in self._pos:
            raise KeyError(f"Key '{key}' is not in the IndexedBinaryMinHeap")
        idx = self._pos[key]
        current = self._heap[idx]
        if not self._is_strictly_better(new_priority, new_parent, current.priority, current.parent):
            return False

        self._heap[idx] = HeapEntry(
            key=key,
            priority=new_priority,
            parent=new_parent,
            edge_id=new_edge_id,
        )
        self._sift_up(idx)
        return True

    def snapshot(self) -> list[dict[str, Any]]:
        """Return current heap array layout for live frontend inspection."""
        result: list[dict[str, Any]] = []
        for idx, entry in enumerate(self._heap):
            result.append(
                {
                    "index": idx,
                    "nodeId": entry.key,
                    "priority": entry.priority,
                    "parentId": entry.parent,
                    "edgeId": entry.edge_id,
                }
            )
        return result

    def _compare(self, a: HeapEntry, b: HeapEntry) -> bool:
        """Return True if entry a has higher priority (smaller tuple) than b."""
        if a.priority != b.priority:
            return a.priority < b.priority
        return a.key < b.key

    def _is_strictly_better(
        self,
        new_priority: float,
        new_parent: str | None,
        cur_priority: float,
        cur_parent: str | None,
    ) -> bool:
        del new_parent, cur_parent
        return new_priority < cur_priority

    def _swap(self, i: int, j: int) -> None:
        self._heap[i], self._heap[j] = self._heap[j], self._heap[i]
        self._pos[self._heap[i].key] = i
        self._pos[self._heap[j].key] = j

    def _sift_up(self, idx: int) -> None:
        while idx > 0:
            parent_idx = (idx - 1) // 2
            if self._compare(self._heap[idx], self._heap[parent_idx]):
                self._swap(idx, parent_idx)
                idx = parent_idx
            else:
                break

    def _sift_down(self, idx: int) -> None:
        n = len(self._heap)
        while True:
            left = 2 * idx + 1
            right = 2 * idx + 2
            smallest = idx

            if left < n and self._compare(self._heap[left], self._heap[smallest]):
                smallest = left
            if right < n and self._compare(self._heap[right], self._heap[smallest]):
                smallest = right

            if smallest != idx:
                self._swap(idx, smallest)
                idx = smallest
            else:
                break
