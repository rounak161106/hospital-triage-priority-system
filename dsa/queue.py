"""Custom FIFO Queue implemented from scratch without collections.deque."""

from __future__ import annotations

from typing import Generic, TypeVar

T = TypeVar("T")


class BFSQueue(Generic[T]):
    """FIFO queue using an internal buffer and head pointer for O(1) amortized operations."""

    def __init__(self) -> None:
        self._items: list[T] = []
        self._head: int = 0

    def enqueue(self, item: T) -> None:
        """Append an item to the back of the queue in O(1) amortized time."""
        self._items.append(item)

    def dequeue(self) -> T:
        """Remove and return the front item in O(1) amortized time."""
        if self.is_empty():
            raise IndexError("Cannot dequeue from an empty BFSQueue")
        item = self._items[self._head]
        self._head += 1
        # Compact underlying storage once consumed prefix exceeds half the list
        if self._head > 32 and self._head * 2 >= len(self._items):
            self._items = self._items[self._head :]
            self._head = 0
        return item

    def peek(self) -> T:
        """Return the front item without removing it."""
        if self.is_empty():
            raise IndexError("Cannot peek an empty BFSQueue")
        return self._items[self._head]

    def is_empty(self) -> bool:
        """Return True if the queue has no remaining items."""
        return self._head >= len(self._items)

    def __len__(self) -> int:
        return len(self._items) - self._head
