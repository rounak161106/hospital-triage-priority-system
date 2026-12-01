"""Automated unit & invariant tests for pure-Python DSA structures and MST algorithms."""

from __future__ import annotations

import ast
import math
import random
from pathlib import Path

import pytest

from dsa import (
    PRESETS,
    AdjacencyListGraph,
    BFSQueue,
    DisjointSet,
    IndexedBinaryMinHeap,
    merge_sort,
    run_kruskals_trace,
    run_prims_trace,
)
from dsa.presets import build_graph_from_dict


def test_no_stdlib_sorting_or_heapq_or_networkx_in_dsa() -> None:
    """Guarantee all dsa/ modules stay 100% dependency-free and shortcut-free."""
    dsa_dir = Path(__file__).resolve().parent.parent / "dsa"
    forbidden_modules = {"heapq", "networkx", "queue"}
    for py_file in dsa_dir.glob("*.py"):
        source = py_file.read_text(encoding="utf-8")
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    assert alias.name.split(".")[0] not in forbidden_modules, py_file.name
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                assert node.module.split(".")[0] not in forbidden_modules, py_file.name
                if node.module == "collections":
                    for alias in node.names:
                        assert alias.name != "deque", py_file.name
            elif isinstance(node, ast.Call):
                if isinstance(node.func, ast.Name) and node.func.id == "sorted":
                    pytest.fail(f"Built-in sorted() used in {py_file.name}")
                if isinstance(node.func, ast.Attribute) and node.func.attr == "sort":
                    pytest.fail(f"List .sort() used in {py_file.name}")


def test_bfs_queue_fifo_and_compaction() -> None:
    q: BFSQueue[int] = BFSQueue()
    assert q.is_empty()
    assert len(q) == 0

    with pytest.raises(IndexError):
        q.dequeue()
    with pytest.raises(IndexError):
        q.peek()

    for i in range(100):
        q.enqueue(i)
    assert len(q) == 100
    assert q.peek() == 0

    out = [q.dequeue() for _ in range(80)]
    assert out == list(range(80))
    assert len(q) == 20
    assert q.peek() == 80

    for i in range(100, 120):
        q.enqueue(i)
    rest = [q.dequeue() for _ in range(40)]
    assert rest == list(range(80, 120))
    assert q.is_empty()


def test_merge_sort_edge_cases_and_stability() -> None:
    assert merge_sort([]) == []
    assert merge_sort([42]) == [42]
    assert merge_sort([5, 4, 3, 2, 1]) == [1, 2, 3, 4, 5]

    items = [("a", 3), ("b", 1), ("c", 3), ("d", 1), ("e", 2)]
    sorted_items = merge_sort(items, key=lambda x: x[1])
    assert sorted_items == [("b", 1), ("d", 1), ("e", 2), ("a", 3), ("c", 3)]


def test_indexed_binary_min_heap_invariants_and_decrease_key() -> None:
    heap = IndexedBinaryMinHeap()
    assert heap.is_empty()

    with pytest.raises(IndexError):
        heap.pop_min()

    heap.push("B", 10, parent="A", edge_id="e1")
    heap.push("C", 15, parent="A", edge_id="e2")
    heap.push("D", 12, parent="A", edge_id="e3")
    heap.push("E", 20, parent="A", edge_id="e4")

    assert heap.peek().key == "B"
    assert heap.contains("E")
    assert not heap.contains("Z")

    # Non-improving decrease_key returns False and leaves priority intact
    assert not heap.decrease_key("D", 12, new_parent="B", new_edge_id="e9")
    assert not heap.decrease_key("D", 18, new_parent="B", new_edge_id="e9")
    assert heap.get_priority("D") == 12

    # True decrease_key brings E to top in O(log V)
    assert heap.decrease_key("E", 3, new_parent="B", new_edge_id="e5")
    assert heap.peek().key == "E"
    assert heap.peek().priority == 3
    assert heap.peek().parent == "B"

    with pytest.raises(ValueError):
        heap.push("E", 1)

    popped = [heap.pop_min().key for _ in range(len(heap))]
    assert popped == ["E", "B", "D", "C"]
    assert heap.is_empty()


def test_indexed_heap_randomized_invariant() -> None:
    rng = random.Random(2026)
    heap = IndexedBinaryMinHeap()
    reference: dict[str, float] = {}

    for i in range(40):
        k = f"N{i:02d}"
        w = float(rng.randint(50, 500))
        heap.push(k, w)
        reference[k] = w

    for _ in range(60):
        k = f"N{rng.randint(0, 39):02d}"
        if k in reference:
            new_w = float(rng.randint(1, 500))
            updated = heap.decrease_key(k, new_w)
            assert updated == (new_w < reference[k])
            if updated:
                reference[k] = new_w

    extracted: list[float] = []
    while not heap.is_empty():
        top = heap.pop_min()
        assert top.priority == reference.pop(top.key)
        extracted.append(top.priority)

    assert extracted == merge_sort(extracted)
    assert len(reference) == 0


def test_disjoint_set_path_compression_and_union_by_rank() -> None:
    dsu = DisjointSet(["A", "B", "C", "D", "E"])
    assert dsu.component_count == 5

    assert dsu.union("A", "B")
    assert dsu.union("C", "D")
    assert dsu.union("B", "C")
    assert dsu.component_count == 2
    assert dsu.connected("A", "D")
    assert not dsu.connected("A", "E")

    # Cycle detection returns False
    assert not dsu.union("A", "D")
    assert dsu.component_count == 2

    # Path compression flattens nodes directly to root
    root = dsu.find("D")
    assert dsu._parent["D"] == root


def test_graph_validation_and_mutation() -> None:
    g = AdjacencyListGraph()
    g.add_node("A", "Hub A", 10, 20)
    g.add_node("B", "Hub B", 50, 60)

    with pytest.raises(ValueError):
        g.add_edge("self", "A", "A", 5)
    with pytest.raises(ValueError):
        g.add_edge("neg", "A", "B", -1)
    with pytest.raises(ValueError):
        g.add_edge("nan", "A", "B", math.nan)

    g.add_edge("e1", "A", "B", 7)
    with pytest.raises(ValueError):
        g.add_edge("e2", "B", "A", 9)

    g.update_edge_weight("e1", 4)
    assert g.total_network_weight() == 4.0

    g.remove_node("B")
    assert g.node_count() == 1
    assert g.edge_count() == 0


def test_all_presets_prims_kruskals_parity_and_start_node_invariance() -> None:
    for preset in PRESETS:
        graph = build_graph_from_dict(preset)
        kruskal = run_kruskals_trace(graph)
        assert kruskal["steps"][-1]["action"] == "complete"

        for node in graph.nodes():
            prim = run_prims_trace(graph, start_node_id=node.id)
            assert prim["steps"][-1]["action"] == "complete"
            assert prim["mstWeight"] == pytest.approx(kruskal["mstWeight"])
            assert len(prim["mstEdgeIds"]) == len(kruskal["mstEdgeIds"])
            assert prim["isConnected"] == kruskal["isConnected"]
            assert prim["componentCount"] == kruskal["componentCount"]


def test_metro_core_ring_triggers_decrease_key_and_cycle_rejection() -> None:
    metro = build_graph_from_dict(PRESETS[0])
    prim = run_prims_trace(metro, start_node_id="A")
    kruskal = run_kruskals_trace(metro)

    prim_actions = {s["action"] for s in prim["steps"]}
    kruskal_actions = {s["action"] for s in kruskal["steps"]}

    assert "decrease_key" in prim_actions
    assert "reject" in prim_actions
    assert "reject" in kruskal_actions
    assert prim["mstWeight"] == 35.0
    assert kruskal["mstWeight"] == 35.0


def test_split_archipelago_minimum_spanning_forest() -> None:
    archipelago = build_graph_from_dict(PRESETS[3])
    prim = run_prims_trace(archipelago, start_node_id="E")
    kruskal = run_kruskals_trace(archipelago)

    assert not prim["isConnected"]
    assert prim["componentCount"] == 2
    assert any(s["action"] == "component_jump" for s in prim["steps"])
    assert prim["mstWeight"] == kruskal["mstWeight"] == 27.0
    assert len(prim["mstEdgeIds"]) == len(kruskal["mstEdgeIds"]) == 6


def test_tangled_mega_web_prunes_dense_mesh_efficiently() -> None:
    preset_ids = [p["id"] for p in PRESETS]
    assert len(preset_ids) == len(set(preset_ids)) == 5

    tangled_dict = PRESETS[4]
    assert tangled_dict["id"] == "tangled-mega-web"
    for node in tangled_dict["nodes"]:
        assert 80 <= node["x"] <= 920
        assert 110 <= node["y"] <= 510

    tangled = build_graph_from_dict(tangled_dict)
    assert tangled.node_count() == 14
    assert tangled.edge_count() == 36
    assert tangled.total_network_weight() == 671.0

    prim = run_prims_trace(tangled, start_node_id="A")
    kruskal = run_kruskals_trace(tangled)

    assert prim["isConnected"]
    assert prim["componentCount"] == 1
    assert prim["mstWeight"] == kruskal["mstWeight"] == 97.0
    assert len(prim["mstEdgeIds"]) == len(kruskal["mstEdgeIds"]) == 13
    assert set(prim["mstEdgeIds"]) == set(kruskal["mstEdgeIds"])
    assert prim["savingsPct"] > 85.0
    assert sum(1 for s in prim["steps"] if s["action"] == "decrease_key") >= 10
    assert sum(1 for s in prim["steps"] if s["action"] == "reject") == 23
    assert sum(1 for s in kruskal["steps"] if s["action"] == "reject") >= 8

    final_prim = prim["steps"][-1]
    assert len(final_prim["acceptedEdgeIds"]) == 13
    assert len(final_prim["rejectedEdgeIds"]) == 23


def test_empty_and_single_node_graphs() -> None:
    empty = AdjacencyListGraph()
    assert run_prims_trace(empty)["mstWeight"] == 0.0
    assert run_kruskals_trace(empty)["mstWeight"] == 0.0

    single = AdjacencyListGraph()
    single.add_node("A", "Solo Hub", 100, 100)
    p_single = run_prims_trace(single, start_node_id="A")
    k_single = run_kruskals_trace(single)
    assert p_single["mstWeight"] == 0.0
    assert k_single["mstWeight"] == 0.0
    assert p_single["isConnected"]
    assert k_single["isConnected"]


def test_randomized_graphs_mst_parity() -> None:
    rng = random.Random(991)
    for trial in range(25):
        g = AdjacencyListGraph()
        n_nodes = rng.randint(3, 12)
        for i in range(n_nodes):
            g.add_node(f"H{i}", f"Hub {i}", i * 50, (i % 3) * 80)

        edge_counter = 0
        for i in range(n_nodes):
            for j in range(i + 1, n_nodes):
                if rng.random() < (0.45 if trial % 4 != 0 else 0.22):
                    edge_counter += 1
                    g.add_edge(f"E{edge_counter}", f"H{i}", f"H{j}", float(rng.randint(1, 40)))

        start = f"H{rng.randrange(n_nodes)}"
        prim = run_prims_trace(g, start_node_id=start)
        kruskal = run_kruskals_trace(g)
        assert prim["mstWeight"] == pytest.approx(kruskal["mstWeight"])
        assert len(prim["mstEdgeIds"]) == len(kruskal["mstEdgeIds"])

        # Every edge in Prim's must be partitioned cleanly into accepted or rejected
        final_prim = prim["steps"][-1]
        p_acc = set(final_prim["acceptedEdgeIds"])
        p_rej = set(final_prim["rejectedEdgeIds"])
        assert len(p_acc) == len(final_prim["acceptedEdgeIds"])
        assert len(p_rej) == len(final_prim["rejectedEdgeIds"])
        assert p_acc.isdisjoint(p_rej)
        assert len(p_acc) + len(p_rej) == g.edge_count()


def test_zero_weight_edges_and_isolated_node_msf() -> None:
    g = AdjacencyListGraph()
    g.add_node("A", "Hub A", 10, 10)
    g.add_node("B", "Hub B", 50, 10)
    g.add_node("C", "Hub C", 90, 10)
    g.add_node("Z", "Solo Hub", 200, 200)
    g.add_edge("e1", "A", "B", 0.0)
    g.add_edge("e2", "B", "C", 5.0)
    g.add_edge("e3", "A", "C", 8.0)

    prim = run_prims_trace(g, start_node_id="Z")
    kruskal = run_kruskals_trace(g)
    assert not prim["isConnected"]
    assert prim["componentCount"] == kruskal["componentCount"] == 2
    assert prim["mstWeight"] == kruskal["mstWeight"] == 5.0
    assert len(prim["mstEdgeIds"]) == len(kruskal["mstEdgeIds"]) == 2
