"""Custom stable Merge Sort implemented from scratch (no .sort() or sorted())."""

from __future__ import annotations

from typing import Callable, TypeVar

T = TypeVar("T")
K = TypeVar("K")


def merge_sort(items: list[T], key: Callable[[T], object] | None = None) -> list[T]:
    """Return a new sorted list using O(N log N) stable top-down Merge Sort."""
    length = len(items)
    if length <= 1:
        return list(items)

    mid = length // 2
    left = merge_sort(items[:mid], key=key)
    right = merge_sort(items[mid:], key=key)
    return _merge(left, right, key=key)


def _merge(
    left: list[T],
    right: list[T],
    key: Callable[[T], object] | None,
) -> list[T]:
    merged: list[T] = []
    i = 0
    j = 0
    len_left = len(left)
    len_right = len(right)

    while i < len_left and j < len_right:
        left_val = key(left[i]) if key is not None else left[i]
        right_val = key(right[j]) if key is not None else right[j]
        # <= preserves stability when keys are equal
        if left_val <= right_val:  # type: ignore[operator]
            merged.append(left[i])
            i += 1
        else:
            merged.append(right[j])
            j += 1

    while i < len_left:
        merged.append(left[i])
        i += 1

    while j < len_right:
        merged.append(right[j])
        j += 1

    return merged
