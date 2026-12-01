import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlgorithmId, CanvasMode, GraphEdge, GraphNode, TraceStep } from "../types/mst";
import { AddNodeIcon, ConnectLinkIcon, PointerIcon } from "./Icons";

gsap.registerPlugin(useGSAP);

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  algorithm: AlgorithmId;
  startNodeId: string;
  currentStep: TraceStep | null;
  mode: CanvasMode;
  onModeChange: (mode: CanvasMode) => void;
  onSelectStartNode: (nodeId: string) => void;
  onAddNode: (x: number, y: number) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onRenameNode: (nodeId: string, newLabel: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpsertEdge: (u: string, v: string, weight: number) => void;
  onUpdateEdgeWeight: (edgeId: string, weight: number) => void;
  onDeleteEdge: (edgeId: string) => void;
}

type EditorState =
  | { kind: "edge"; edgeId: string; u: string; v: string; x: number; y: number; weightInput: string }
  | { kind: "new-edge"; u: string; v: string; x: number; y: number; weightInput: string }
  | { kind: "node"; nodeId: string; x: number; y: number; labelInput: string }
  | null;

const VIEW_W = 1000;
const VIEW_H = 620;

function formatWeight(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, "");
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getSvgViewportMetrics(svg: SVGSVGElement): {
  rect: DOMRect;
  scale: number;
  offsetX: number;
  offsetY: number;
} {
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { rect, scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const offsetX = (rect.width - VIEW_W * scale) / 2;
  const offsetY = (rect.height - VIEW_H * scale) / 2;
  return { rect, scale, offsetX, offsetY };
}

export function GraphCanvas({
  nodes,
  edges,
  algorithm,
  startNodeId,
  currentStep,
  mode,
  onModeChange,
  onSelectStartNode,
  onAddNode,
  onMoveNode,
  onRenameNode,
  onDeleteNode,
  onUpsertEdge,
  onUpdateEdgeWeight,
  onDeleteEdge,
}: GraphCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const prevStepRef = useRef<number>(-1);
  const gridPatternId = useId();
  const majorGridPatternId = useId();

  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [stageMetrics, setStageMetrics] = useState<{
    width: number;
    height: number;
    svgLeft: number;
    svgTop: number;
    svgWidth: number;
    svgHeight: number;
  }>({ width: 0, height: 0, svgLeft: 0, svgTop: 0, svgWidth: 0, svgHeight: 0 });

  useEffect(() => {
    const stageEl = stageRef.current;
    const svgEl = svgRef.current;
    if (!stageEl || !svgEl || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const stageRect = stageEl.getBoundingClientRect();
      const svgRect = svgEl.getBoundingClientRect();
      const next = {
        width: stageRect.width,
        height: stageRect.height,
        svgLeft: svgRect.left - stageRect.left,
        svgTop: svgRect.top - stageRect.top,
        svgWidth: svgRect.width,
        svgHeight: svgRect.height,
      };
      setStageMetrics((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.svgLeft === next.svgLeft &&
        prev.svgTop === next.svgTop &&
        prev.svgWidth === next.svgWidth &&
        prev.svgHeight === next.svgHeight
          ? prev
          : next,
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stageEl);
    ro.observe(svgEl);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setEditor(null);
    setConnectSourceId(null);
    setEditorError(null);
  }, [algorithm]);

  useEffect(() => {
    if (!editor) return;
    if (editor.kind === "node" && !nodes.some((n) => n.id === editor.nodeId)) {
      setEditor(null);
    } else if (editor.kind === "edge" && !edges.some((e) => e.id === editor.edgeId)) {
      setEditor(null);
    }
  }, [editor, nodes, edges]);

  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (editor) {
        setEditor(null);
        setEditorError(null);
      } else if (connectSourceId) {
        setConnectSourceId(null);
      } else if (mode !== "select") {
        onModeChange("select");
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [editor, connectSourceId, mode, onModeChange]);

  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const node of nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [nodes]);

  // Compute collision-free label positions along each edge so crossing routes never overlap pills
  const pillPositions = useMemo(() => {
    const positions = new Map<string, { x: number; y: number }>();
    const placed: Array<{ x: number; y: number }> = [];
    const tCandidates = [0.5, 0.36, 0.64, 0.28, 0.72, 0.42, 0.58];

    for (const edge of edges) {
      const u = nodeMap.get(edge.u);
      const v = nodeMap.get(edge.v);
      if (!u || !v) continue;

      let bestPt = { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 };
      let bestScore = -Infinity;

      for (const t of tCandidates) {
        const cx = u.x + (v.x - u.x) * t;
        const cy = u.y + (v.y - u.y) * t;

        let hitsPill = false;
        let minPillDist = 9999;
        for (const p of placed) {
          const dx = Math.abs(cx - p.x);
          const dy = Math.abs(cy - p.y);
          const d = Math.hypot(dx, dy);
          if (d < minPillDist) minPillDist = d;
          if (dx < 46 && dy < 30) {
            hitsPill = true;
          }
        }

        let hitsNode = false;
        let minNodeDist = 9999;
        for (const n of nodes) {
          const d = Math.hypot(cx - n.x, cy - n.y);
          if (d < minNodeDist) minNodeDist = d;
          if (d < 42) hitsNode = true;
        }

        if (!hitsPill && !hitsNode) {
          bestPt = { x: cx, y: cy };
          break;
        }

        const score = Math.min(minPillDist, minNodeDist) - Math.abs(t - 0.5) * 12;
        if (score > bestScore) {
          bestScore = score;
          bestPt = { x: cx, y: cy };
        }
      }

      placed.push(bestPt);
      positions.set(edge.id, bestPt);
    }

    return positions;
  }, [edges, nodes, nodeMap]);

  const acceptedSet = useMemo(
    () => new Set(currentStep?.acceptedEdgeIds ?? []),
    [currentStep?.acceptedEdgeIds],
  );
  const rejectedSet = useMemo(
    () => new Set(currentStep?.rejectedEdgeIds ?? []),
    [currentStep?.rejectedEdgeIds],
  );
  const visitedSet = useMemo(
    () => new Set(currentStep?.visitedNodeIds ?? []),
    [currentStep?.visitedNodeIds],
  );

  const isComplete = currentStep?.action === "complete";
  const activeEdgeId = currentStep?.activeEdgeId ?? null;

  // GSAP step choreography scoped strictly to the canvas container
  useGSAP(
    () => {
      if (!svgRef.current || !currentStep) {
        prevStepRef.current = -1;
        return;
      }

      const prevIdx = prevStepRef.current;
      const currIdx = currentStep.index;
      prevStepRef.current = currIdx;

      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          fullMotion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          const allEdgeGroups = gsap.utils.toArray<SVGGElement>(".edge-group", svgRef.current);

          // Kill prior transient animations and clear inline SVG dash properties so fast scrubbing never freezes partial lines
          gsap.killTweensOf(".edge-group, .edge-active-line, .edge-mst-line, .edge-weight-pill, .node-halo, .node-group-inner");
          gsap.set(".edge-mst-line", { clearProps: "strokeDasharray,strokeDashoffset" });

          if (currIdx < prevIdx || currIdx === 0) {
            gsap.set(allEdgeGroups, { clearProps: "opacity,x,y,scale" });
            gsap.set(".edge-mst-line, .edge-active-line, .edge-weight-pill, .node-halo, .node-group-inner", {
              clearProps: "all",
            });
          }

          if (currentStep.action === "complete") {
            const unusedGroups = gsap.utils.toArray<SVGGElement>(".edge-group--unused", svgRef.current);
            const mstLines = gsap.utils.toArray<SVGLineElement>(".edge-group--mst .edge-mst-line", svgRef.current);

            if (reduceMotion) {
              gsap.set(unusedGroups, { opacity: 0.08 });
            } else {
              gsap.fromTo(
                unusedGroups,
                { opacity: 0.55 },
                {
                  opacity: 0.08,
                  duration: 0.55,
                  stagger: { amount: 0.16, from: "start" },
                  ease: "power3.out",
                  overwrite: "auto",
                },
              );
              gsap.fromTo(
                mstLines,
                { strokeWidth: 4.5 },
                { strokeWidth: 5.5, duration: 0.4, ease: "power2.out", overwrite: "auto" },
              );
            }
            return;
          }

          // Ensure non-complete steps restore base group opacity cleanly if stepped back from completion
          gsap.set(allEdgeGroups, { clearProps: "opacity" });

          if (reduceMotion) {
            return;
          }

          if (
            (currentStep.action === "consider" ||
              currentStep.action === "relax" ||
              currentStep.action === "decrease_key") &&
            currentStep.activeEdgeId
          ) {
            const activeLine = svgRef.current?.querySelector<SVGLineElement>(
              `[data-edge-active="${currentStep.activeEdgeId}"]`,
            );
            const activePill = svgRef.current?.querySelector<SVGGElement>(
              `[data-pill-id="${currentStep.activeEdgeId}"]`,
            );
            if (activeLine) {
              gsap.fromTo(
                activeLine,
                { strokeDashoffset: 32 },
                { strokeDashoffset: 0, duration: 0.7, repeat: -1, ease: "none" },
              );
            }
            if (activePill) {
              gsap.fromTo(
                activePill,
                { scale: 1 },
                { scale: 1.12, duration: 0.22, transformOrigin: "center center", ease: "power2.out" },
              );
            }
            if (currentStep.action === "decrease_key" && currentStep.nodeId) {
              const halo = svgRef.current?.querySelector<SVGCircleElement>(
                `[data-node-halo="${currentStep.nodeId}"]`,
              );
              if (halo) {
                gsap.fromTo(
                  halo,
                  { scale: 0.9, opacity: 0.95 },
                  { scale: 1.38, opacity: 0, duration: 0.5, transformOrigin: "center center", ease: "power2.out" },
                );
              }
            }
          }

          if (currentStep.action === "accept" && currentStep.edgeId && currIdx > prevIdx) {
            const mstLine = svgRef.current?.querySelector<SVGLineElement>(
              `[data-edge-mst="${currentStep.edgeId}"]`,
            );
            if (mstLine) {
              const len = mstLine.getTotalLength();
              gsap.fromTo(
                mstLine,
                { strokeDasharray: len, strokeDashoffset: len },
                {
                  strokeDasharray: len,
                  strokeDashoffset: 0,
                  duration: 0.34,
                  ease: "power3.out",
                  clearProps: "strokeDasharray,strokeDashoffset",
                },
              );
            }
            if (currentStep.nodeId) {
              const nodeInner = svgRef.current?.querySelector<SVGGElement>(
                `[data-node-inner="${currentStep.nodeId}"]`,
              );
              if (nodeInner) {
                gsap.fromTo(
                  nodeInner,
                  { scale: 1.16 },
                  { scale: 1, duration: 0.32, transformOrigin: "center center", ease: "back.out(1.7)" },
                );
              }
            }
          }

          if (currentStep.action === "reject" && currentStep.edgeId && currIdx > prevIdx) {
            const rejectPill = svgRef.current?.querySelector<SVGGElement>(
              `[data-pill-id="${currentStep.edgeId}"]`,
            );
            const rejectLine = svgRef.current?.querySelector<SVGLineElement>(
              `[data-edge-reject="${currentStep.edgeId}"]`,
            );
            if (rejectPill) {
              gsap.fromTo(
                rejectPill,
                { x: -4 },
                { x: 0, duration: 0.28, ease: "elastic.out(1.2, 0.3)", clearProps: "x" },
              );
            }
            if (rejectLine) {
              gsap.fromTo(
                rejectLine,
                { opacity: 1, strokeWidth: 4.5 },
                { opacity: 0.52, strokeWidth: 2.5, duration: 0.34, ease: "power2.out", clearProps: "strokeWidth,opacity" },
              );
            }
          }
        },
        stageRef,
      );

      return () => mm.revert();
    },
    {
      scope: stageRef,
      dependencies: [currentStep?.index, currentStep?.action, currentStep?.edgeId, currentStep?.activeEdgeId],
    },
  );

  function clientToSvg(clientX: number, clientY: number): { x: number; y: number } {
    const svg = svgRef.current;
    if (!svg) return { x: 500, y: 310 };
    const { rect, scale, offsetX, offsetY } = getSvgViewportMetrics(svg);
    const relX = (clientX - rect.left - offsetX) / scale;
    const relY = (clientY - rect.top - offsetY) / scale;
    return {
      x: Math.round(clamp(relX, 46, VIEW_W - 46)),
      y: Math.round(clamp(relY, 54, VIEW_H - 54)),
    };
  }

  function getPopoverPlacement(svgX: number, svgY: number): {
    left: string;
    top: string;
    placeBelow: boolean;
  } {
    if (stageMetrics.width <= 0 || stageMetrics.height <= 0 || stageMetrics.svgWidth <= 0 || stageMetrics.svgHeight <= 0) {
      const pctX = clamp((svgX / VIEW_W) * 100, 18, 82);
      const placeBelow = svgY < 210;
      const pctY = clamp((svgY / VIEW_H) * 100, 14, 88);
      return { left: `${pctX}%`, top: `${pctY}%`, placeBelow };
    }
    const scale = Math.min(stageMetrics.svgWidth / VIEW_W, stageMetrics.svgHeight / VIEW_H);
    const offsetX = (stageMetrics.svgWidth - VIEW_W * scale) / 2;
    const offsetY = (stageMetrics.svgHeight - VIEW_H * scale) / 2;
    const pxX = stageMetrics.svgLeft + offsetX + svgX * scale;
    const pxY = stageMetrics.svgTop + offsetY + svgY * scale;
    const halfW = Math.min(132, stageMetrics.width * 0.42);
    const clampedX = clamp(pxX, halfW + 8, Math.max(halfW + 8, stageMetrics.width - halfW - 8));
    const placeBelow = pxY < Math.min(195, stageMetrics.height * 0.55);
    const minBelowTop = Math.max(14, stageMetrics.svgTop + 8);
    const clampedY = placeBelow
      ? clamp(pxY + 26, minBelowTop, Math.max(minBelowTop, stageMetrics.height - 150))
      : clamp(pxY - 22, Math.min(150, stageMetrics.height - 14), Math.max(150, stageMetrics.height - 14));
    return {
      left: `${Math.round(clampedX)}px`,
      top: `${Math.round(clampedY)}px`,
      placeBelow,
    };
  }

  function handleCanvasClick(event: ReactMouseEvent<SVGSVGElement>) {
    if (mode === "add-node") {
      const target = event.target as HTMLElement;
      if (target.closest(".graph-node-group")) {
        return;
      }
      const coords = clientToSvg(event.clientX, event.clientY);
      onAddNode(coords.x, coords.y);
      setEditor(null);
      return;
    }

    if (
      event.target === svgRef.current ||
      (event.target instanceof Element && event.target.getAttribute("data-grid-bg") === "true")
    ) {
      setEditor(null);
      setConnectSourceId(null);
    }
  }

  function handleNodePointerDown(node: GraphNode, event: ReactPointerEvent<SVGGElement>) {
    if (mode !== "select" || event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      nodeId: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      moved: false,
    };
  }

  function handleNodePointerMove(event: ReactPointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    if (!drag || mode !== "select") return;
    const dist = Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY);
    if (dist > 5) {
      drag.moved = true;
      const coords = clientToSvg(event.clientX, event.clientY);
      onMoveNode(drag.nodeId, coords.x, coords.y);
    }
  }

  function handleNodePointerCancel(event: ReactPointerEvent<SVGGElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  }

  function openLinkConnectEditor(sourceNode: GraphNode, targetNode: GraphNode) {
    const midX = (sourceNode.x + targetNode.x) / 2;
    const midY = (sourceNode.y + targetNode.y) / 2;
    const existingEdge = edges.find(
      (e) =>
        (e.u === sourceNode.id && e.v === targetNode.id) ||
        (e.u === targetNode.id && e.v === sourceNode.id),
    );
    setEditorError(null);
    if (existingEdge) {
      setEditor({
        kind: "edge",
        edgeId: existingEdge.id,
        u: existingEdge.u,
        v: existingEdge.v,
        x: midX,
        y: midY,
        weightInput: formatWeight(existingEdge.weight),
      });
    } else {
      setEditor({
        kind: "new-edge",
        u: sourceNode.id,
        v: targetNode.id,
        x: midX,
        y: midY,
        weightInput: "5",
      });
    }
  }

  function handleNodePointerUp(node: GraphNode, event: ReactPointerEvent<SVGGElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && drag.moved) {
      return;
    }

    if (mode === "connect") {
      event.stopPropagation();
      if (!connectSourceId) {
        setConnectSourceId(node.id);
        setEditor(null);
        return;
      }
      if (connectSourceId === node.id) {
        setConnectSourceId(null);
        return;
      }
      const sourceNode = nodeMap.get(connectSourceId);
      if (sourceNode) {
        openLinkConnectEditor(sourceNode, node);
      }
      setConnectSourceId(null);
      return;
    }

    if (mode === "select") {
      event.stopPropagation();
      if (algorithm === "prims" && node.id !== startNodeId) {
        onSelectStartNode(node.id);
        setEditor(null);
      } else {
        setEditorError(null);
        setEditor({
          kind: "node",
          nodeId: node.id,
          x: node.x,
          y: node.y,
          labelInput: node.label,
        });
      }
    }
  }

  function handleNodeKeyDown(node: GraphNode, event: ReactKeyboardEvent<SVGGElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (mode === "connect") {
        if (!connectSourceId) {
          setConnectSourceId(node.id);
        } else if (connectSourceId !== node.id) {
          const sourceNode = nodeMap.get(connectSourceId);
          if (sourceNode) {
            openLinkConnectEditor(sourceNode, node);
          }
          setConnectSourceId(null);
        }
        return;
      }

      if (algorithm === "prims" && node.id !== startNodeId) {
        onSelectStartNode(node.id);
      } else {
        setEditorError(null);
        setEditor({
          kind: "node",
          nodeId: node.id,
          x: node.x,
          y: node.y,
          labelInput: node.label,
        });
      }
    }
  }

  function openEdgeEditor(edge: GraphEdge, midX: number, midY: number) {
    setEditorError(null);
    setEditor({
      kind: "edge",
      edgeId: edge.id,
      u: edge.u,
      v: edge.v,
      x: midX,
      y: midY,
      weightInput: formatWeight(edge.weight),
    });
  }

  function submitEditor() {
    if (!editor) return;
    if (editor.kind === "edge" || editor.kind === "new-edge") {
      const parsed = Number(editor.weightInput);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setEditorError("Enter a positive cost (greater than 0).");
        return;
      }
      if (editor.kind === "edge") {
        onUpdateEdgeWeight(editor.edgeId, parsed);
      } else {
        onUpsertEdge(editor.u, editor.v, parsed);
      }
      setEditor(null);
      setEditorError(null);
      return;
    }

    if (editor.kind === "node") {
      const trimmed = editor.labelInput.trim();
      if (!trimmed) {
        setEditorError("Hub label cannot be empty.");
        return;
      }
      onRenameNode(editor.nodeId, trimmed);
      setEditor(null);
      setEditorError(null);
    }
  }

  const canvasHint =
    mode === "add-node"
      ? "Click anywhere on the grid to place a new telecom hub (Esc to cancel)."
      : mode === "connect"
        ? connectSourceId
          ? `Select destination hub to connect from ${connectSourceId} (Esc to cancel).`
          : "Click two hubs sequentially to add or update a fiber link."
        : algorithm === "prims"
          ? "Click hub to set Start (click Start again to edit) · Drag to move · Click weight to edit."
          : "Drag hubs to arrange · Click a hub or edge weight to edit.";

  const popoverPlacement = editor ? getPopoverPlacement(editor.x, editor.y) : null;

  return (
    <div className="canvas-stage" ref={stageRef}>
      <div className="canvas-top-overlays">
        <div className="canvas-toolbar" role="toolbar" aria-label="Grid editing tools">
          <button
            type="button"
            className="tool-btn"
            aria-pressed={mode === "select"}
            onClick={() => {
              onModeChange("select");
              setConnectSourceId(null);
            }}
          >
            <PointerIcon />
            <span>{algorithm === "prims" ? "Select / Start" : "Select"}</span>
          </button>

          <button
            type="button"
            className="tool-btn"
            aria-pressed={mode === "add-node"}
            onClick={() => {
              onModeChange("add-node");
              setConnectSourceId(null);
              setEditor(null);
            }}
          >
            <AddNodeIcon />
            <span>Add Hub</span>
          </button>

          <button
            type="button"
            className="tool-btn"
            aria-pressed={mode === "connect"}
            onClick={() => {
              onModeChange("connect");
              setConnectSourceId(null);
              setEditor(null);
            }}
          >
            <ConnectLinkIcon />
            <span>Link Hubs</span>
          </button>
        </div>

        <div className="canvas-legend" aria-label="Edge state legend">
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--candidate" aria-hidden="true" />
            <span>Candidate</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--mst" aria-hidden="true" />
            <span>MST Link</span>
          </span>
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--reject" aria-hidden="true" />
            <span>Rejected</span>
          </span>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="graph-svg"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Interactive telecom fiber-optic city grid graph"
        onClick={handleCanvasClick}
      >
        <defs>
          <pattern id={gridPatternId} width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M 25 0 L 0 0 0 25" fill="none" stroke="var(--grid-minor)" strokeWidth="1" />
          </pattern>
          <pattern id={majorGridPatternId} width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill={`url(#${gridPatternId})`} />
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--grid-major)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect
          width={VIEW_W}
          height={VIEW_H}
          fill={`url(#${majorGridPatternId})`}
          data-grid-bg="true"
        />

        {/* Edges Layer */}
        <g
          aria-label="Candidate and MST fiber links"
          style={{ pointerEvents: mode === "select" ? "auto" : "none" }}
        >
          {edges.map((edge) => {
            const u = nodeMap.get(edge.u);
            const v = nodeMap.get(edge.v);
            if (!u || !v) return null;

            const isAccepted = acceptedSet.has(edge.id);
            const isRejected = rejectedSet.has(edge.id) && !isAccepted;
            const isRejectedNow = isRejected && currentStep?.action === "reject" && currentStep?.edgeId === edge.id;
            const isActive = activeEdgeId === edge.id && !isComplete && !isRejectedNow && currentStep?.action !== "accept";
            const isUnusedAtEnd = isComplete && !isAccepted;

            const pillPos = pillPositions.get(edge.id) ?? {
              x: (u.x + v.x) / 2,
              y: (u.y + v.y) / 2,
            };
            const midX = pillPos.x;
            const midY = pillPos.y;

            const groupClass = [
              "edge-group",
              isAccepted ? "edge-group--mst" : "",
              isUnusedAtEnd ? "edge-group--unused" : "",
            ]
              .filter(Boolean)
              .join(" ");

            let pillFill = "#FFFFFF";
            let pillStroke = "#9AA59A";
            let pillTextColor = "#151C24";
            if (isActive) {
              pillFill = "#FEF3C7";
              pillStroke = "#D97706";
              pillTextColor = "#92400E";
            } else if (isAccepted) {
              pillFill = "#0D7A5F";
              pillStroke = "#095B46";
              pillTextColor = "#FFFFFF";
            } else if (isRejected) {
              pillFill = "#FDECEC";
              pillStroke = "#C81E1E";
              pillTextColor = "#991B1B";
            }

            const pillLabel =
              isRejected && !isComplete
                ? `×${formatWeight(edge.weight)}`
                : formatWeight(edge.weight);
            const pillWidth = Math.max(38, Math.ceil(pillLabel.length * 8.4 + 14));

            return (
              <g
                key={edge.id}
                className={groupClass}
                data-interactive-element="true"
                opacity={isUnusedAtEnd ? 0.08 : 1}
              >
                {/* Invisible wider hit area for clicking edge */}
                <line
                  className="graph-edge-hit"
                  x1={u.x}
                  y1={u.y}
                  x2={v.x}
                  y2={v.y}
                  stroke="transparent"
                  strokeWidth={18}
                  onClick={(e) => {
                    if (mode !== "select") return;
                    e.stopPropagation();
                    openEdgeEditor(edge, midX, midY);
                  }}
                />

                {/* Base idle or rejected edge */}
                {!isAccepted && !isActive ? (
                  <line
                    data-edge-reject={isRejected ? edge.id : undefined}
                    x1={u.x}
                    y1={u.y}
                    x2={v.x}
                    y2={v.y}
                    stroke={isRejected ? "var(--state-reject-stroke)" : "var(--edge-idle)"}
                    strokeWidth={isRejected ? 2.5 : 2.25}
                    strokeDasharray={isRejected ? "6 5" : undefined}
                    strokeOpacity={isRejected ? 0.58 : 0.72}
                    strokeLinecap="round"
                  />
                ) : null}

                {/* Accepted MST conduit line */}
                {isAccepted ? (
                  <line
                    className="edge-mst-line"
                    data-edge-mst={edge.id}
                    x1={u.x}
                    y1={u.y}
                    x2={v.x}
                    y2={v.y}
                    stroke="var(--state-mst-stroke)"
                    strokeWidth={isComplete ? 5.5 : 4.5}
                    strokeLinecap="round"
                  />
                ) : null}

                {/* Active candidate check pulse */}
                {isActive ? (
                  <line
                    className="edge-active-line"
                    data-edge-active={edge.id}
                    x1={u.x}
                    y1={u.y}
                    x2={v.x}
                    y2={v.y}
                    stroke="var(--state-candidate-stroke)"
                    strokeWidth={4}
                    strokeDasharray="10 6"
                    strokeLinecap="round"
                  />
                ) : null}

                {/* Clickable midpoint cost pill */}
                <g
                  className="edge-weight-pill"
                  data-pill-id={edge.id}
                  tabIndex={mode === "select" ? 0 : -1}
                  role="button"
                  aria-label={`Link ${edge.u} to ${edge.v}, cost ${formatWeight(edge.weight)}. Press Enter to edit.`}
                  onClick={(e) => {
                    if (mode !== "select") return;
                    e.stopPropagation();
                    openEdgeEditor(edge, midX, midY);
                  }}
                  onKeyDown={(e) => {
                    if (mode !== "select") return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openEdgeEditor(edge, midX, midY);
                    }
                  }}
                >
                  <rect
                    x={midX - pillWidth / 2}
                    y={midY - 12.5}
                    width={pillWidth}
                    height={25}
                    rx={6}
                    fill={pillFill}
                    stroke={pillStroke}
                    strokeWidth={isActive || isAccepted ? 1.75 : 1.25}
                  />
                  <text
                    x={midX}
                    y={midY + 4.5}
                    textAnchor="middle"
                    fill={pillTextColor}
                    fontSize="13"
                    fontWeight="700"
                    className="tabular"
                  >
                    {pillLabel}
                  </text>
                </g>
              </g>
            );
          })}
        </g>

        {/* Nodes / Hubs Layer */}
        <g aria-label="Telecom city hubs">
          {nodes.map((node) => {
            const isStart = algorithm === "prims" && node.id === startNodeId;
            const isVisited = visitedSet.has(node.id);
            const isConnectSource = connectSourceId === node.id;

            let circleFill = "#FFFFFF";
            let circleStroke = "#4C5866";
            let textColor = "#151C24";

            if (isStart) {
              circleFill = "#1D4ED8";
              circleStroke = "#1E40AF";
              textColor = "#FFFFFF";
            } else if (isVisited) {
              circleFill = "#0D7A5F";
              circleStroke = "#095B46";
              textColor = "#FFFFFF";
            }

            if (isConnectSource) {
              circleStroke = "#D97706";
            }

            return (
              <g
                key={node.id}
                className="graph-node-group"
                data-interactive-element="true"
                data-node-id={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                tabIndex={0}
                role="button"
                aria-label={`Hub ${node.id}, ${node.label}${isStart ? " (Prim's start hub)" : ""}`}
                onPointerDown={(e) => handleNodePointerDown(node, e)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={(e) => handleNodePointerUp(node, e)}
                onPointerCancel={handleNodePointerCancel}
                onKeyDown={(e) => handleNodeKeyDown(node, e)}
              >
                <g className="node-group-inner" data-node-inner={node.id}>
                  {/* Halo for Prim's decrease_key pulse */}
                  <circle
                    className="node-halo"
                    data-node-halo={node.id}
                    r={28}
                    fill="none"
                    stroke="var(--state-candidate-stroke)"
                    strokeWidth={3}
                    opacity={0}
                  />

                  {/* Concentric indicator ring for Prim's start node or connect-mode source */}
                  {isStart || isConnectSource ? (
                    <circle
                      r={27}
                      fill="none"
                      stroke={isConnectSource ? "var(--state-candidate-stroke)" : "var(--brand-cobalt)"}
                      strokeWidth={2}
                      strokeDasharray={isStart ? "4 3" : undefined}
                    />
                  ) : null}

                  <circle
                    className="node-circle"
                    r={22}
                    fill={circleFill}
                    stroke={circleStroke}
                    strokeWidth={2.5}
                  />

                  <text
                    y={5.5}
                    textAnchor="middle"
                    fill={textColor}
                    fontSize="15.5"
                    fontWeight="700"
                    className="tabular"
                  >
                    {node.id}
                  </text>
                </g>

                {/* Hub city name tag */}
                <text
                  y={40}
                  textAnchor="middle"
                  fill="var(--ink-primary)"
                  fontSize="12.5"
                  fontWeight="600"
                  paintOrder="stroke"
                  stroke="var(--surface-paper)"
                  strokeWidth={4}
                >
                  {node.label}
                </text>

                {isStart ? (
                  <g transform="translate(0, -34)">
                    <rect
                      x={-22}
                      y={-9}
                      width={44}
                      height={16}
                      rx={8}
                      fill="var(--brand-cobalt)"
                    />
                    <text
                      y={2.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      START
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      <div className="canvas-hint-chip">{canvasHint}</div>

      {editor && popoverPlacement ? (
        <div
          className={`inline-editor-popover${popoverPlacement.placeBelow ? " inline-editor-popover--below" : ""}`}
          style={{ left: popoverPlacement.left, top: popoverPlacement.top }}
          role="dialog"
          aria-label={
            editor.kind === "node"
              ? `Edit Hub ${editor.nodeId}`
              : `Edit Link ${editor.u} to ${editor.v}`
          }
        >
          {editor.kind === "node" ? (
            <>
              <p className="popover-title">Hub {editor.nodeId}</p>
              <label className="visually-hidden" htmlFor="hub-label-input">
                Hub Name
              </label>
              <input
                id="hub-label-input"
                className="popover-input"
                type="text"
                value={editor.labelInput}
                autoFocus
                onChange={(e) => setEditor({ ...editor, labelInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitEditor();
                  if (e.key === "Escape") setEditor(null);
                }}
              />
              {editorError ? <p className="popover-error">{editorError}</p> : null}
              <div className="popover-actions">
                <div className="popover-row">
                  <button type="button" className="btn-compact btn-compact--primary" onClick={submitEditor}>
                    Save
                  </button>
                  <button type="button" className="btn-compact" onClick={() => setEditor(null)}>
                    Close
                  </button>
                </div>
                {nodes.length > 2 ? (
                  <button
                    type="button"
                    className="btn-compact btn-compact--danger"
                    onClick={() => {
                      onDeleteNode(editor.nodeId);
                      setEditor(null);
                    }}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className="popover-title">
                {editor.kind === "new-edge" ? "Add Link" : "Edit Link"} {editor.u} – {editor.v}
              </p>
              <label className="visually-hidden" htmlFor="edge-weight-input">
                Link Cost
              </label>
              <input
                id="edge-weight-input"
                className="popover-input tabular"
                type="number"
                min={1}
                step="any"
                value={editor.weightInput}
                autoFocus
                onChange={(e) => setEditor({ ...editor, weightInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitEditor();
                  if (e.key === "Escape") setEditor(null);
                }}
              />
              {editorError ? <p className="popover-error">{editorError}</p> : null}
              <div className="popover-actions">
                <div className="popover-row">
                  <button type="button" className="btn-compact btn-compact--primary" onClick={submitEditor}>
                    Apply
                  </button>
                  <button type="button" className="btn-compact" onClick={() => setEditor(null)}>
                    Cancel
                  </button>
                </div>
                {editor.kind === "edge" ? (
                  <button
                    type="button"
                    className="btn-compact btn-compact--danger"
                    onClick={() => {
                      onDeleteEdge(editor.edgeId);
                      setEditor(null);
                    }}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
