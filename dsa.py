# dsa.py — Custom Data Structures built from scratch (No heapq)

class MinHeap:
    """Array-based Min-Heap ordered by priority (1 = Critical, 2 = Urgent, 3 = Normal)."""

    def __init__(self):
        self.heap = []

    def _parent(self, i): return (i - 1) // 2
    def _left(self, i): return 2 * i + 1
    def _right(self, i): return 2 * i + 2

    def _swap(self, i, j):
        self.heap[i], self.heap[j] = self.heap[j], self.heap[i]

    def _is_higher_priority(self, a, b):
        # 1. Primary Rule: Lower number = Higher priority (1 Critical > 2 Urgent > 3 Normal)
        # 2. Secondary Rule (Tie-Breaker): Smaller ID = Earlier arrival (First-Come, First-Served)
        if a["priority"] != b["priority"]:
            return a["priority"] < b["priority"]
        return a.get("id", 0) < b.get("id", 0)

    def insert(self, patient):
        # Time Complexity: O(log n) - appends at end and bubbles up to restore heap order
        self.heap.append(patient)
        curr = len(self.heap) - 1
        while curr > 0 and self._is_higher_priority(self.heap[curr], self.heap[self._parent(curr)]):
            self._swap(curr, self._parent(curr))
            curr = self._parent(curr)

    def extract_min(self):
        # Time Complexity: O(log n) - removes root and bubbles down the last element
        if not self.heap:
            return None
        if len(self.heap) == 1:
            return self.heap.pop()

        root = self.heap[0]
        self.heap[0] = self.heap.pop()
        self._heapify_down(0)
        return root

    def _heapify_down(self, i):
        # Time Complexity: O(log n) - checks children and swaps with highest-priority child
        smallest = i
        left = self._left(i)
        right = self._right(i)

        if left < len(self.heap) and self._is_higher_priority(self.heap[left], self.heap[smallest]):
            smallest = left
        if right < len(self.heap) and self._is_higher_priority(self.heap[right], self.heap[smallest]):
            smallest = right

        if smallest != i:
            self._swap(i, smallest)
            self._heapify_down(smallest)

    def remove(self, patient_id):
        # Time Complexity: O(n) - searches patient by ID and reheapifies (used for undo)
        idx = next((i for i, p in enumerate(self.heap) if p["id"] == patient_id), -1)
        if idx == -1:
            return None
        if idx == len(self.heap) - 1:
            return self.heap.pop()

        removed = self.heap[idx]
        self.heap[idx] = self.heap.pop()
        parent = self._parent(idx)
        if idx > 0 and self._is_higher_priority(self.heap[idx], self.heap[parent]):
            curr = idx
            while curr > 0 and self._is_higher_priority(self.heap[curr], self.heap[self._parent(curr)]):
                self._swap(curr, self._parent(curr))
                curr = self._parent(curr)
        else:
            self._heapify_down(idx)
        return removed

    def get_all(self):
        # Time Complexity: O(n log n) - extracts copy elements in sorted priority order
        copy = MinHeap()
        copy.heap = [dict(p) for p in self.heap]
        sorted_list = []
        while copy.heap:
            sorted_list.append(copy.extract_min())
        return sorted_list


class UndoStack:
    """Simple LIFO Stack to record recently added patients for O(1) undo."""

    def __init__(self):
        self.stack = []

    def push(self, patient):
        # Time Complexity: O(1) - pushes patient onto top of stack
        self.stack.append(patient)

    def pop(self):
        # Time Complexity: O(1) - pops and returns top patient
        return self.stack.pop() if self.stack else None
