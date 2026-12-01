import type {
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { buildDsuClusterColorMap, ClusterSwatch, formatWeight } from "../lib/clusterColors";
import {
  CurvedEdgeGeometry,
  VIEW_H,
  VIEW_W,
  computeCurvedPillPositions,
  computeEdgeCurve,
} from "../lib/geometry";
import {
  closeDialogWithTransition,
  computeStepMotionTiming,
  gsap,
  resetSvgTransformProps,
  useGSAP,
  usePrefersReducedMotion,
} from "../lib/gsapSetup";
import {
  AlgorithmId,
  CanvasMode,
  GraphEdge,
  GraphNode,
  HeapRow,
  HoverFocus,
  TraceStep,
} from "../types/mst";
import {
  AddNodeIcon,
  ConnectLinkIcon,
  LayoutResetIcon,
  PointerIcon,
  SetStartIcon,
} from "./Icons";

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  algorithm: AlgorithmId;
  startNodeId: string;
  isConnectedGraph: boolean;
  currentStep: TraceStep | null;
  prevStep: TraceStep | null;
  speed: number;
  presetMotionNonce: number;
  hasCustomLayout: boolean;
  mode: CanvasMode;
  hoveredFocus: HoverFocus | null;
  onHoverFocus: (focus: HoverFocus | null) => void;
  onModeChange: (mode: CanvasMode) => void;
  onSelectStartNode: (nodeId: string) => void;
  onAddNode: (x: number, y: number) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onRenameNode: (nodeId: string, newLabel: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onUpsertEdge: (u: string, v: string, weight: number) => void;
  onUpdateEdgeWeight: (edgeId: string, weight: number) => void;
  onDeleteEdge: (edgeId: string) => void;
  onRestoreLayout: () => void;
}

type EditorState =
  | { kind: "edge"; edgeId: string; u: string; v: string; x: number; y: number; weightInput: string }
  | { kind: "new-edge"; u: string; v: string; x: number; y: number; weightInput: string }
  | { kind: "node"; nodeId: string; x: number; y: number; labelInput: string }
  | null;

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
  isConnectedGraph,
  currentStep,
  prevStep,
  speed,
  presetMotionNonce,
  hasCustomLayout,
  mode,
  hoveredFocus,
  onHoverFocus,
  onModeChange,
  onSelectStartNode,
  onAddNode,
  onMoveNode,
  onRenameNode,
  onDeleteNode,
  onUpsertEdge,
  onUpdateEdgeWeight,
  onDeleteEdge,
  onRestoreLayout,
}: GraphCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const editorInputRef = useRef<HTMLInputElement>(null);
  const connectPreviewRef = useRef<SVGPathElement>(null);
  const prevStepIdxRef = useRef<number>(-1);
  const suppressClickNodeIdRef = useRef<string | null>(null);
  const stepTlRef = useRef<gsap.core.Timeline | null>(null);
  const packetTlRef = useRef<gsap.core.Timeline | null>(null);
  const entranceTlRef = useRef<gsap.core.Timeline | null>(null);

  const gridPatternId = useId();
  const majorGridPatternId = useId();
  const vellumGradId = useId();
  const editorTitleId = useId();
  const reduceMotion = usePrefersReducedMotion();

  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [svgViewportRect, setSvgViewportRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    viewportW: number;
    viewportH: number;
  }>({ left: 0, top: 0, width: 0, height: 0, viewportW: 1440, viewportH: 900 });

  const updateViewportMetrics = useCallback(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setSvgViewportRect((prev) =>
      prev.left === rect.left &&
      prev.top === rect.top &&
      prev.width === rect.width &&
      prev.height === rect.height &&
      prev.viewportW === vw &&
      prev.viewportH === vh
        ? prev
        : {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            viewportW: vw,
            viewportH: vh,
          },
    );
  }, []);

  useEffect(() => {
    const stageEl = stageRef.current;
    const svgEl = svgRef.current;
    if (!stageEl || !svgEl || typeof ResizeObserver === "undefined") return;
    updateViewportMetrics();
    const ro = new ResizeObserver(updateViewportMetrics);
    ro.observe(stageEl);
    ro.observe(svgEl);
    window.addEventListener("resize", updateViewportMetrics);
    window.addEventListener("scroll", updateViewportMetrics, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateViewportMetrics);
      window.removeEventListener("scroll", updateViewportMetrics, true);
    };
  }, [updateViewportMetrics]);

  // Open/close native <dialog> editor smoothly in top layer
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (editor) {
      updateViewportMetrics();
      if (!dialog.open) {
        dialog.removeAttribute("data-closing");
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        editorInputRef.current?.focus();
        editorInputRef.current?.select();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editor, updateViewportMetrics]);

  const dismissEditor = useCallback(async () => {
    const dialog = dialogRef.current;
    if (dialog?.open) {
      await closeDialogWithTransition(dialog);
    }
    setEditor(null);
    setEditorError(null);
  }, []);

  // Light-dismiss fallback for browsers lacking <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!dialog.open) return;
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!dialog.open) return;
      if (pressedOutside && isOutside(e)) {
        void dismissEditor();
      }
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [dismissEditor]);

  useEffect(() => {
    setEditor(null);
    setConnectSourceId(null);
    setEditorError(null);
    if (algorithm === "kruskals" && mode === "set-start") {
      onModeChange("select");
    }
  }, [algorithm, mode, onModeChange]);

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
      if (e.key !== "Escape" || editor) return;
      if (connectSourceId) {
        setConnectSourceId(null);
      } else if (mode !== "select") {
        onModeChange("select");
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [editor, connectSourceId, mode, onModeChange]);

  // Reset direct-DOM connect preview path when connectSourceId clears
  useEffect(() => {
    if (!connectPreviewRef.current) return;
    if (mode !== "connect" || !connectSourceId) {
      connectPreviewRef.current.setAttribute("opacity", "0");
      connectPreviewRef.current.setAttribute("d", "");
    }
  }, [mode, connectSourceId]);

  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    captured: boolean;
  } | null>(null);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    for (const node of nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [nodes]);

  const edgeMap = useMemo(() => {
    const map = new Map<string, GraphEdge>();
    for (const edge of edges) {
      map.set(edge.id, edge);
    }
    return map;
  }, [edges]);

  const edgeCurves = useMemo(() => {
    const map = new Map<string, CurvedEdgeGeometry>();
    for (const edge of edges) {
      const u = nodeMap.get(edge.u);
      const v = nodeMap.get(edge.v);
      if (!u || !v) continue;
      map.set(edge.id, computeEdgeCurve(u, v, edge));
    }
    return map;
  }, [edges, nodeMap]);

  const pillPositions = useMemo(
    () => computeCurvedPillPositions(edges, nodes, nodeMap, edgeCurves),
    [edges, nodes, nodeMap, edgeCurves],
  );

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

  // Prim's queued frontier edges + heap priority map
  const heapByNode = useMemo(() => {
    const map = new Map<string, HeapRow>();
    for (const row of currentStep?.heap ?? []) {
      map.set(row.nodeId, row);
    }
    return map;
  }, [currentStep?.heap]);

  const frontierEdgeSet = useMemo(() => {
    const set = new Set<string>();
    if (algorithm !== "prims") return set;
    for (const row of currentStep?.heap ?? []) {
      if (row.edgeId) set.add(row.edgeId);
    }
    return set;
  }, [algorithm, currentStep?.heap]);

  // Superseded frontier edge during Prim's decrease_key handoff
  const replacedFrontierEdgeId = useMemo(() => {
    if (algorithm !== "prims" || currentStep?.action !== "decrease_key" || !currentStep.nodeId) {
      return null;
    }
    const prevRow = prevStep?.heap.find((h) => h.nodeId === currentStep.nodeId);
    if (!prevRow?.edgeId || prevRow.edgeId === currentStep.edgeId) return null;
    return prevRow.edgeId;
  }, [algorithm, currentStep, prevStep]);

  // Kruskal's Disjoint-Set cluster colors per node
  const nodeClusterMap = useMemo(() => {
    const map = new Map<string, { root: string; swatch: ClusterSwatch }>();
    if (algorithm !== "kruskals" || !currentStep?.components) return map;
    const colorMap = buildDsuClusterColorMap(currentStep.components);
    for (const group of currentStep.components) {
      const swatch = colorMap.get(group.root);
      if (!swatch) continue;
      for (const memberId of group.members) {
        map.set(memberId, { root: group.root, swatch });
      }
    }
    return map;
  }, [algorithm, currentStep?.components]);

  const hoveredEdgeSet = useMemo(
    () => new Set(hoveredFocus?.edgeIds ?? []),
    [hoveredFocus?.edgeIds],
  );
  const hoveredNodeSet = useMemo(
    () => new Set(hoveredFocus?.nodeIds ?? []),
    [hoveredFocus?.nodeIds],
  );

  const isComplete = currentStep?.action === "complete";
  const activeEdgeId = currentStep?.activeEdgeId ?? null;

  // Pause GSAP global timeline gracefully when browser tab is hidden
  useEffect(() => {
    function handleVisibility() {
      if (document.hidden) {
        gsap.globalTimeline.pause();
      } else {
        gsap.globalTimeline.resume();
      }
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // GSAP Lifecycle 1: Ambient surveyor reticle rotation for Prim's start hub
  useGSAP(
    () => {
      if (reduceMotion || algorithm !== "prims" || !svgRef.current) return;
      const reticle = svgRef.current.querySelector<SVGCircleElement>(".start-reticle");
      if (!reticle) return;
      gsap.to(reticle, {
        rotation: 360,
        duration: 24,
        repeat: -1,
        ease: "none",
        transformOrigin: "center center",
      });
    },
    { scope: stageRef, dependencies: [algorithm, startNodeId, reduceMotion], revertOnUpdate: true },
  );

  // GSAP Lifecycle 2: Preset drafting entrance choreography (isolated wrapper targets, uninterrupted by Step 0)
  useGSAP(
    () => {
      if (!svgRef.current || nodes.length === 0 || presetMotionNonce === 0) return;
      entranceTlRef.current?.kill();

      const idleEdges = gsap.utils.toArray<SVGPathElement>(".edge-base-line", svgRef.current);
      const nodeEntries = gsap.utils.toArray<SVGGElement>(".node-entrance-wrap", svgRef.current);
      const pillEntries = gsap.utils.toArray<SVGGElement>(".pill-entrance-wrap", svgRef.current);

      if (reduceMotion) {
        resetSvgTransformProps([...nodeEntries, ...pillEntries], svgRef.current);
        gsap.set(idleEdges, { clearProps: "opacity,strokeDasharray,strokeDashoffset" });
        return;
      }

      const tl = gsap.timeline({
        onComplete: () => {
          resetSvgTransformProps([...nodeEntries, ...pillEntries], svgRef.current);
        },
      });
      entranceTlRef.current = tl;

      if (idleEdges.length > 0) {
        tl.fromTo(
          idleEdges,
          { drawSVG: "50% 50%", opacity: 0.45 },
          {
            drawSVG: "0% 100%",
            opacity: 0.85,
            duration: 0.42,
            stagger: { amount: 0.16, from: "start" },
            ease: "power3.out",
            clearProps: "strokeDasharray,strokeDashoffset,opacity",
          },
          0,
        );
      }

      if (nodeEntries.length > 0) {
        tl.fromTo(
          nodeEntries,
          { scale: 0.91, opacity: 0.72 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.34,
            stagger: { amount: 0.16, from: "center" },
            ease: "back.out(1.6)",
            transformOrigin: "center center",
            clearProps: "transform,opacity",
          },
          0.03,
        );
      }

      if (pillEntries.length > 0) {
        tl.fromTo(
          pillEntries,
          { scale: 0.93, opacity: 0.78 },
          {
            scale: 1,
            opacity: 1,
            duration: 0.26,
            stagger: { amount: 0.12, from: "start" },
            ease: "power2.out",
            transformOrigin: "center center",
            clearProps: "transform,opacity",
          },
          0.1,
        );
      }
    },
    { scope: stageRef, dependencies: [presetMotionNonce, reduceMotion] },
  );

  // GSAP Lifecycle 3: Speed-synced step choreography timeline (clean SVG transform resets, no per-step matchMedia teardown)
  useGSAP(
    () => {
      if (!svgRef.current || !currentStep) {
        prevStepIdxRef.current = -1;
        return;
      }

      const prevIdx = prevStepIdxRef.current;
      const currIdx = currentStep.index;
      prevStepIdxRef.current = currIdx;

      stepTlRef.current?.kill();
      packetTlRef.current?.kill();

      const timing = computeStepMotionTiming(speed);
      const isStepForward = currIdx > prevIdx;
      const isInitialStepZero = prevIdx === -1 && currIdx === 0;

      // Clear transient animation layers cleanly without touching outer translate(...) or entrance wrappers
      gsap.killTweensOf(
        ".edge-group, .edge-pill-group, .edge-active-line, .edge-replaced-line, .edge-mst-trench, .edge-mst-line, .edge-mst-core, .node-halo, .node-accept-halo, .node-reject-halo, .signal-pulse-bead, .mst-packet-bead",
      );
      resetSvgTransformProps(
        ".edge-weight-pill-inner, .node-group-inner, .node-key-badge",
        svgRef.current,
      );
      gsap.set(".edge-mst-trench, .edge-mst-line, .edge-mst-core", {
        clearProps: "strokeDasharray,strokeDashoffset,opacity",
      });
      gsap.set(".signal-pulse-bead, .mst-packet-bead", {
        autoAlpha: 0,
        clearProps: "x,y",
      });
      gsap.set(".node-halo, .node-accept-halo, .node-reject-halo", {
        opacity: 0,
        scale: 1,
        clearProps: "transform",
      });
      if (currIdx === 0) {
        gsap.set(".edge-group, .edge-pill-group", { clearProps: "opacity" });
      }

      // Completion state: fade unused links out, intensify MST backbone & stream non-flashing optical packets
      if (currentStep.action === "complete") {
        const unusedGroups = gsap.utils.toArray<SVGGElement>(
          ".edge-group--unused, .edge-pill-group--unused",
          svgRef.current,
        );
        const mstLines = gsap.utils.toArray<SVGPathElement>(
          ".edge-group--mst .edge-mst-line",
          svgRef.current,
        );
        const mstCores = gsap.utils.toArray<SVGPathElement>(
          ".edge-group--mst .edge-mst-core",
          svgRef.current,
        );
        const visitedInners = gsap.utils.toArray<SVGGElement>(
          ".node-group-inner--visited",
          svgRef.current,
        );

        if (reduceMotion) {
          gsap.set(unusedGroups, { opacity: 0.1 });
          return;
        }

        const tl = gsap.timeline();
        stepTlRef.current = tl;

        if (unusedGroups.length > 0) {
          tl.fromTo(
            unusedGroups,
            { opacity: 0.65 },
            {
              opacity: 0.1,
              duration: timing.completeDuration,
              stagger: { amount: Math.min(0.18, 0.16 * timing.scale), from: "edges" },
              ease: "power3.out",
              overwrite: "auto",
            },
            0,
          );
        }

        if (mstLines.length > 0) {
          tl.fromTo(
            mstLines,
            { strokeWidth: 5 },
            { strokeWidth: 6.2, duration: 0.34 * timing.scale, ease: "power2.out", overwrite: "auto" },
            0.04,
          );
        }

        if (mstCores.length > 0) {
          tl.fromTo(
            mstCores,
            { opacity: 0.7 },
            { opacity: 0.98, duration: 0.34 * timing.scale, ease: "power2.out", overwrite: "auto" },
            0.04,
          );
        }

        if (visitedInners.length > 0 && isStepForward) {
          tl.fromTo(
            visitedInners,
            { scale: 1.09 },
            {
              scale: 1,
              duration: Math.max(0.2, 0.28 * timing.scale),
              stagger: { amount: 0.16, from: "start" },
              transformOrigin: "center center",
              ease: "back.out(1.6)",
              clearProps: "transform",
            },
            0.06,
          );
        }

        const packetTl = gsap.timeline({ delay: Math.min(0.24, 0.22 * timing.scale) });
        packetTlRef.current = packetTl;
        const packetBeads = gsap.utils.toArray<SVGGElement>(".mst-packet-bead", svgRef.current);
        packetBeads.forEach((bead, idx) => {
          const edgeId = bead.getAttribute("data-mst-packet");
          if (!edgeId) return;
          const pathEl = svgRef.current?.querySelector<SVGPathElement>(`[data-edge-mst="${edgeId}"]`);
          if (!pathEl) return;

          const startOffset = (idx % 6) * 0.15;
          const travelDur = 1.15;
          const beadLoop = gsap.timeline({ repeat: -1, repeatDelay: 0.72 });
          beadLoop
            .set(bead, { autoAlpha: 0, motionPath: { path: pathEl, start: 0, end: 0 } }, 0)
            .to(
              bead,
              {
                duration: travelDur,
                ease: "power1.inOut",
                motionPath: { path: pathEl, start: 0, end: 1 },
              },
              0,
            )
            .to(bead, { autoAlpha: 0.98, duration: 0.16, ease: "power2.out" }, 0)
            .to(bead, { autoAlpha: 0, duration: 0.2, ease: "power2.in" }, travelDur - 0.2);

          packetTl.add(beadLoop, startOffset);
        });
        return;
      }

      gsap.set(".edge-group, .edge-pill-group", { clearProps: "opacity" });
      if (reduceMotion) return;

      const tl = gsap.timeline();
      stepTlRef.current = tl;

      // Init / BFSQueue component jump ripple on seed hub
      if (
        (currentStep.action === "init" || currentStep.action === "component_jump") &&
        currentStep.nodeId
      ) {
        const nodeInner = svgRef.current.querySelector<SVGGElement>(
          `[data-node-inner="${currentStep.nodeId}"]`,
        );
        const halo = svgRef.current.querySelector<SVGCircleElement>(
          `[data-node-accept-halo="${currentStep.nodeId}"]`,
        );
        const startDelay = isInitialStepZero ? 0.16 : 0;
        if (nodeInner && !isInitialStepZero) {
          tl.fromTo(
            nodeInner,
            { scale: 1.14 },
            {
              scale: 1,
              duration: timing.pulseDuration,
              transformOrigin: "center center",
              ease: "back.out(1.6)",
              clearProps: "transform",
            },
            startDelay,
          );
        }
        if (halo) {
          tl.fromTo(
            halo,
            { scale: 0.9, opacity: 0.9 },
            {
              scale: 1.56,
              opacity: 0,
              duration: timing.pulseDuration * 1.18,
              transformOrigin: "center center",
              ease: "power2.out",
            },
            startDelay,
          );
        }
      }

      // Candidate evaluation / relax / decrease_key probe choreography
      if (
        (currentStep.action === "consider" ||
          currentStep.action === "relax" ||
          currentStep.action === "decrease_key") &&
        currentStep.activeEdgeId
      ) {
        const activeLine = svgRef.current.querySelector<SVGPathElement>(
          `[data-edge-active="${currentStep.activeEdgeId}"]`,
        );
        const activePillInner = svgRef.current.querySelector<SVGGElement>(
          `[data-pill-inner="${currentStep.activeEdgeId}"]`,
        );
        const pulseBead = svgRef.current.querySelector<SVGGElement>(".signal-pulse-bead");
        const activeEdge = edgeMap.get(currentStep.activeEdgeId);
        const reverseDirection = Boolean(
          currentStep.nodeId && activeEdge && currentStep.nodeId === activeEdge.u,
        );

        if (activeLine) {
          tl.fromTo(
            activeLine,
            { strokeDashoffset: reverseDirection ? -34 : 34 },
            {
              strokeDashoffset: 0,
              duration: Math.max(0.32, timing.probeDuration),
              repeat: -1,
              ease: "none",
            },
            0,
          );
          if (pulseBead) {
            tl.set(pulseBead, { autoAlpha: 1 }, 0);
            tl.to(
              pulseBead,
              {
                duration: timing.probeDuration,
                repeat: -1,
                ease: "power1.inOut",
                motionPath: {
                  path: activeLine,
                  start: reverseDirection ? 1 : 0,
                  end: reverseDirection ? 0 : 1,
                },
              },
              0,
            );
          }
        }

        if (activePillInner && activeEdge) {
          const pillPt = pillPositions.get(activeEdge.id) ?? edgeCurves.get(activeEdge.id)?.midPoint;
          tl.fromTo(
            activePillInner,
            { scale: 1 },
            {
              scale: 1.12,
              duration: Math.max(0.12, 0.2 * timing.scale),
              ...(pillPt ? { svgOrigin: `${pillPt.x} ${pillPt.y}` } : { transformOrigin: "center center" }),
              ease: "back.out(1.8)",
            },
            0,
          );
        }

        // Spotlight halo on candidate target hub(s)
        const probeTargetNodes =
          algorithm === "prims" && currentStep.nodeId
            ? [currentStep.nodeId]
            : activeEdge
              ? [activeEdge.u, activeEdge.v]
              : [];

        probeTargetNodes.forEach((nid) => {
          const halo = svgRef.current?.querySelector<SVGCircleElement>(`[data-node-halo="${nid}"]`);
          if (halo) {
            tl.fromTo(
              halo,
              { scale: 0.92, opacity: currentStep.action === "decrease_key" ? 0.95 : 0.7 },
              {
                scale: currentStep.action === "decrease_key" ? 1.6 : 1.38,
                opacity: 0,
                duration: timing.pulseDuration * 1.15,
                transformOrigin: "center center",
                ease: "power2.out",
              },
              0.03,
            );
          }
        });

        // Unmistakable decrease_key route handoff + target key badge pop cleanly ABOVE hub
        if (currentStep.action === "decrease_key") {
          if (replacedFrontierEdgeId) {
            const oldLine = svgRef.current.querySelector<SVGPathElement>(
              `[data-edge-replaced="${replacedFrontierEdgeId}"]`,
            );
            if (oldLine) {
              tl.fromTo(
                oldLine,
                { opacity: 0.9, strokeWidth: 4 },
                { opacity: 0.26, strokeWidth: 2, duration: timing.pulseDuration, ease: "power2.out" },
                0,
              );
            }
          }

          if (currentStep.nodeId) {
            const keyBadge = svgRef.current.querySelector<SVGGElement>(
              `[data-key-badge="${currentStep.nodeId}"]`,
            );
            if (keyBadge) {
              tl.fromTo(
                keyBadge,
                { scale: 1.24 },
                {
                  scale: 1,
                  duration: timing.pulseDuration,
                  svgOrigin: "0 0",
                  ease: "back.out(1.8)",
                  onComplete: () => resetSvgTransformProps(keyBadge),
                },
                0.04,
              );
            }
          }
        }
      }

      // Accept MST link forge (continuous track + layered DrawSVG + hub join shockwave)
      if (currentStep.action === "accept" && currentStep.edgeId && isStepForward) {
        const mstTrench = svgRef.current.querySelector<SVGPathElement>(
          `[data-edge-trench="${currentStep.edgeId}"]`,
        );
        const mstLine = svgRef.current.querySelector<SVGPathElement>(
          `[data-edge-mst="${currentStep.edgeId}"]`,
        );
        const mstCore = svgRef.current.querySelector<SVGPathElement>(
          `[data-edge-core="${currentStep.edgeId}"]`,
        );
        const edgeObj = edgeMap.get(currentStep.edgeId);
        const reverseDraw = Boolean(
          algorithm === "prims" && currentStep.nodeId && edgeObj && currentStep.nodeId === edgeObj.u,
        );
        const startSegment = reverseDraw ? "100% 100%" : "0% 0%";

        if (mstTrench) {
          tl.fromTo(
            mstTrench,
            { drawSVG: startSegment, opacity: 0.55 },
            {
              drawSVG: "0% 100%",
              opacity: 0.9,
              duration: timing.drawDuration,
              ease: "power3.out",
              clearProps: "strokeDasharray,strokeDashoffset,opacity",
            },
            0,
          );
        }
        if (mstLine) {
          tl.fromTo(
            mstLine,
            { drawSVG: startSegment },
            {
              drawSVG: "0% 100%",
              duration: timing.drawDuration,
              ease: "power3.out",
              clearProps: "strokeDasharray,strokeDashoffset",
            },
            0.015,
          );
        }
        if (mstCore) {
          tl.fromTo(
            mstCore,
            { drawSVG: startSegment },
            {
              drawSVG: "0% 100%",
              duration: Math.max(0.11, timing.drawDuration * 0.88),
              ease: "power2.out",
              clearProps: "strokeDasharray,strokeDashoffset",
            },
            0.04,
          );
        }

        const impactNodeIds =
          algorithm === "prims" && currentStep.nodeId
            ? [currentStep.nodeId]
            : edgeObj
              ? [edgeObj.u, edgeObj.v]
              : [];

        const impactOffset = Math.max(0.08, timing.drawDuration * 0.65);
        impactNodeIds.forEach((nid) => {
          const nodeInner = svgRef.current?.querySelector<SVGGElement>(`[data-node-inner="${nid}"]`);
          const acceptHalo = svgRef.current?.querySelector<SVGCircleElement>(
            `[data-node-accept-halo="${nid}"]`,
          );
          if (nodeInner) {
            tl.fromTo(
              nodeInner,
              { scale: 1.16 },
              {
                scale: 1,
                duration: Math.max(0.15, timing.pulseDuration * 0.8),
                transformOrigin: "center center",
                ease: "back.out(1.7)",
                clearProps: "transform",
              },
              impactOffset,
            );
          }
          if (acceptHalo) {
            tl.fromTo(
              acceptHalo,
              { scale: 0.9, opacity: 0.92 },
              {
                scale: 1.56,
                opacity: 0,
                duration: timing.pulseDuration,
                transformOrigin: "center center",
                ease: "power2.out",
              },
              impactOffset,
            );
          }
        });
      }

      // Reject fault flash & 4-beat damped micro-shake
      if (currentStep.action === "reject" && currentStep.edgeId && isStepForward) {
        const rejectPillInner = svgRef.current.querySelector<SVGGElement>(
          `[data-pill-inner="${currentStep.edgeId}"]`,
        );
        const rejectLine = svgRef.current.querySelector<SVGPathElement>(
          `[data-edge-reject="${currentStep.edgeId}"]`,
        );
        const edgeObj = edgeMap.get(currentStep.edgeId);

        if (rejectPillInner) {
          tl.to(
            rejectPillInner,
            {
              keyframes: [
                { x: -5, duration: timing.rejectDuration * 0.22 },
                { x: 5, duration: timing.rejectDuration * 0.24 },
                { x: -3, duration: timing.rejectDuration * 0.24 },
                { x: 2, duration: timing.rejectDuration * 0.16 },
                { x: 0, duration: timing.rejectDuration * 0.14 },
              ],
              ease: "power2.out",
              onComplete: () => resetSvgTransformProps(rejectPillInner),
            },
            0,
          );
        }
        if (rejectLine) {
          tl.fromTo(
            rejectLine,
            { opacity: 1, strokeWidth: 5 },
            {
              opacity: 0.68,
              strokeWidth: 2.6,
              duration: timing.rejectDuration,
              ease: "power2.out",
              clearProps: "strokeWidth,opacity",
            },
            0,
          );
        }

        const faultNodeIds =
          algorithm === "prims" && currentStep.nodeId
            ? [currentStep.nodeId]
            : edgeObj
              ? [edgeObj.u, edgeObj.v]
              : [];

        faultNodeIds.forEach((nid) => {
          const rejectHalo = svgRef.current?.querySelector<SVGCircleElement>(
            `[data-node-reject-halo="${nid}"]`,
          );
          if (rejectHalo) {
            tl.fromTo(
              rejectHalo,
              { scale: 0.92, opacity: 0.88 },
              {
                scale: 1.44,
                opacity: 0,
                duration: timing.rejectDuration * 1.15,
                transformOrigin: "center center",
                ease: "power2.out",
              },
              0,
            );
          }
        });
      }
    },
    {
      scope: stageRef,
      dependencies: [
        currentStep?.index,
        currentStep?.action,
        currentStep?.edgeId,
        currentStep?.activeEdgeId,
        algorithm,
        speed,
        reduceMotion,
        replacedFrontierEdgeId,
      ],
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

  function getDialogViewportPlacement(svgX: number, svgY: number): {
    left: string;
    top: string;
    placeBelow: boolean;
    useModalCenter: boolean;
  } {
    if (svgViewportRect.viewportW < 640) {
      return { left: "50%", top: "50%", placeBelow: false, useModalCenter: true };
    }
    if (svgViewportRect.width <= 0 || svgViewportRect.height <= 0) {
      return { left: "50%", top: "45%", placeBelow: false, useModalCenter: false };
    }
    const scale = Math.min(svgViewportRect.width / VIEW_W, svgViewportRect.height / VIEW_H);
    const offsetX = (svgViewportRect.width - VIEW_W * scale) / 2;
    const offsetY = (svgViewportRect.height - VIEW_H * scale) / 2;
    const clientX = svgViewportRect.left + offsetX + svgX * scale;
    const clientY = svgViewportRect.top + offsetY + svgY * scale;

    const halfW = 158;
    const clampedX = clamp(
      clientX,
      halfW + 12,
      Math.max(halfW + 12, svgViewportRect.viewportW - halfW - 12),
    );
    const placeBelow = clientY < 265;
    const clampedY = placeBelow
      ? clamp(clientY + 30, 72, Math.max(72, svgViewportRect.viewportH - 220))
      : clamp(clientY - 26, 225, Math.max(225, svgViewportRect.viewportH - 16));

    return {
      left: `${Math.round(clampedX)}px`,
      top: `${Math.round(clampedY)}px`,
      placeBelow,
      useModalCenter: false,
    };
  }

  function handleCanvasPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (mode !== "connect" || !connectSourceId || !connectPreviewRef.current) return;
    const sourceNode = nodeMap.get(connectSourceId);
    if (!sourceNode) return;
    const targetPt = clientToSvg(event.clientX, event.clientY);
    const midX = (sourceNode.x + targetPt.x) / 2;
    const midY = (sourceNode.y + targetPt.y) / 2;
    connectPreviewRef.current.setAttribute(
      "d",
      `M ${sourceNode.x} ${sourceNode.y} Q ${midX} ${midY} ${targetPt.x} ${targetPt.y}`,
    );
    connectPreviewRef.current.setAttribute("opacity", "0.85");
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
    let captured = false;
    try {
      if (typeof event.pointerId === "number" && event.currentTarget.setPointerCapture) {
        event.currentTarget.setPointerCapture(event.pointerId);
        captured = true;
      }
    } catch {
      // Synthetic pointer events without active pointerId do not need capture
    }
    dragRef.current = {
      nodeId: node.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      moved: false,
      captured,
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
    try {
      if (
        dragRef.current?.captured &&
        typeof event.pointerId === "number" &&
        event.currentTarget.hasPointerCapture?.(event.pointerId)
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if capture was not held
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
      const pill = pillPositions.get(existingEdge.id);
      setEditor({
        kind: "edge",
        edgeId: existingEdge.id,
        u: existingEdge.u,
        v: existingEdge.v,
        x: pill?.x ?? midX,
        y: pill?.y ?? midY,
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

  function openNodeEditor(node: GraphNode) {
    setEditorError(null);
    setEditor({
      kind: "node",
      nodeId: node.id,
      x: node.x,
      y: node.y,
      labelInput: node.label,
    });
  }

  function handleNodePointerUp(node: GraphNode, event: ReactPointerEvent<SVGGElement>) {
    const drag = dragRef.current;
    try {
      if (
        drag?.captured &&
        typeof event.pointerId === "number" &&
        event.currentTarget.hasPointerCapture?.(event.pointerId)
      ) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if capture was not held
    }
    dragRef.current = null;
    if (drag?.moved) {
      suppressClickNodeIdRef.current = node.id;
      window.setTimeout(() => {
        if (suppressClickNodeIdRef.current === node.id) {
          suppressClickNodeIdRef.current = null;
        }
      }, 60);
    }
  }

  function handleNodeClick(node: GraphNode, event: ReactMouseEvent<SVGGElement>) {
    event.stopPropagation();
    if (suppressClickNodeIdRef.current === node.id) {
      suppressClickNodeIdRef.current = null;
      return;
    }

    if (mode === "set-start") {
      onSelectStartNode(node.id);
      setEditor(null);
      return;
    }

    if (mode === "connect") {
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
      if (algorithm === "prims" && (event.altKey || event.shiftKey)) {
        onSelectStartNode(node.id);
        setEditor(null);
      } else {
        openNodeEditor(node);
      }
    }
  }

  function handleNodeKeyDown(node: GraphNode, event: ReactKeyboardEvent<SVGGElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (mode === "set-start") {
        onSelectStartNode(node.id);
        return;
      }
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

      openNodeEditor(node);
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

  function submitEditor(e?: FormEvent) {
    e?.preventDefault();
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
      void dismissEditor();
      return;
    }

    if (editor.kind === "node") {
      const trimmed = editor.labelInput.trim();
      if (!trimmed) {
        setEditorError("Hub label cannot be empty.");
        return;
      }
      onRenameNode(editor.nodeId, trimmed);
      void dismissEditor();
    }
  }

  const canvasHint =
    mode === "set-start"
      ? "Click any hub to set it as Prim's starting root (Esc to return to Select)."
      : mode === "add-node"
        ? "Click anywhere on the survey plate to place a new telecom hub (Esc to cancel)."
        : mode === "connect"
          ? connectSourceId
            ? `Source ${connectSourceId} locked — click a destination hub to add or edit its link cost (Esc to cancel).`
            : "Select two hubs sequentially to lay or update a fiber conduit."
          : algorithm === "prims"
            ? "Click hub to edit or set Start · Shift+Click to quick-set Start · Drag to move · Click weight to edit."
            : "Drag hubs to arrange · Click a hub or conduit weight to edit · Hover DS rows to spotlight.";

  const dialogPlacement = editor ? getDialogViewportPlacement(editor.x, editor.y) : null;
  const acceptedEdgeIds = currentStep?.acceptedEdgeIds ?? [];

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
            <span>Select</span>
          </button>

          {algorithm === "prims" ? (
            <button
              type="button"
              className="tool-btn"
              aria-pressed={mode === "set-start"}
              onClick={() => {
                onModeChange("set-start");
                setConnectSourceId(null);
                setEditor(null);
              }}
            >
              <SetStartIcon />
              <span>Set Start</span>
            </button>
          ) : null}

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

          {hasCustomLayout ? (
            <>
              <span className="tool-divider" aria-hidden="true" />
              <button
                type="button"
                className="tool-btn tool-btn--restore"
                onClick={onRestoreLayout}
              >
                <LayoutResetIcon />
                <span>Reset Layout</span>
              </button>
            </>
          ) : null}
        </div>

        <div className="canvas-legend" aria-label="Edge state legend">
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--candidate" aria-hidden="true" />
            <span>Candidate</span>
          </span>
          {algorithm === "prims" ? (
            <span className="legend-item">
              <span className="legend-swatch legend-swatch--frontier" aria-hidden="true" />
              <span>Heap Frontier</span>
            </span>
          ) : null}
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
        onPointerMove={handleCanvasPointerMove}
        onClick={handleCanvasClick}
      >
        <defs>
          <radialGradient id={vellumGradId} cx="50%" cy="48%" r="65%">
            <stop offset="0%" stopColor="var(--zone-11-plate)" />
            <stop offset="100%" stopColor="var(--plate-edge)" />
          </radialGradient>

          <pattern id={gridPatternId} width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M 25 0 L 0 0 0 25" fill="none" stroke="var(--plate-grid-minor)" strokeWidth="0.85" />
          </pattern>

          <pattern id={majorGridPatternId} width="100" height="100" patternUnits="userSpaceOnUse">
            <rect width="100" height="100" fill={`url(#${gridPatternId})`} />
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--plate-grid-major)" strokeWidth="1" />
            <path d="M -3.5 0 H 3.5 M 0 -3.5 V 3.5" fill="none" stroke="var(--plate-crosshair)" strokeWidth="1.25" />
          </pattern>
        </defs>

        {/* Unified Light-Table Drafting Plate */}
        <rect width={VIEW_W} height={VIEW_H} fill={`url(#${vellumGradId})`} data-grid-bg="true" />
        <rect
          width={VIEW_W}
          height={VIEW_H}
          fill={`url(#${majorGridPatternId})`}
          opacity={0.78}
          data-grid-bg="true"
        />

        {/* Survey Perimeter Frame & Coordinate Graduations */}
        <g aria-hidden="true" style={{ pointerEvents: "none" }}>
          <rect
            x={14}
            y={14}
            width={VIEW_W - 28}
            height={VIEW_H - 28}
            rx={6}
            fill="none"
            stroke="var(--zone-6-hairline)"
            strokeWidth={1.25}
          />
          {[200, 400, 600, 800].map((tickX) => (
            <g key={`tx-${tickX}`}>
              <line x1={tickX} y1={14} x2={tickX} y2={20} stroke="var(--zone-5-hairline-strong)" strokeWidth={1.25} />
              <line x1={tickX} y1={VIEW_H - 14} x2={tickX} y2={VIEW_H - 20} stroke="var(--zone-5-hairline-strong)" strokeWidth={1.25} />
              {tickX >= 600 ? (
                <text
                  x={tickX}
                  y={VIEW_H - 24}
                  textAnchor="middle"
                  fill="var(--zone-3-ink-subtle)"
                  fontSize="9.5"
                  fontWeight="600"
                  opacity={0.78}
                  className="tabular"
                >
                  {tickX}E
                </text>
              ) : null}
            </g>
          ))}
          {[150, 310, 470].map((tickY) => (
            <g key={`ty-${tickY}`}>
              <line x1={14} y1={tickY} x2={20} y2={tickY} stroke="var(--zone-5-hairline-strong)" strokeWidth={1.25} />
              <line x1={VIEW_W - 14} y1={tickY} x2={VIEW_W - 20} y2={tickY} stroke="var(--zone-5-hairline-strong)" strokeWidth={1.25} />
              <text
                x={VIEW_W - 24}
                y={tickY + 3}
                textAnchor="end"
                fill="var(--zone-3-ink-subtle)"
                fontSize="9.5"
                fontWeight="600"
                opacity={0.78}
                className="tabular"
              >
                {tickY}N
              </text>
            </g>
          ))}
        </g>

        {/* Curved Conduits Layer */}
        <g
          aria-label="Candidate and MST fiber conduits"
          style={{ pointerEvents: mode === "select" ? "auto" : "none" }}
        >
          {edges.map((edge) => {
            const u = nodeMap.get(edge.u);
            const v = nodeMap.get(edge.v);
            const curve = edgeCurves.get(edge.id);
            if (!u || !v || !curve) return null;

            const isAccepted = acceptedSet.has(edge.id);
            const isRejected = rejectedSet.has(edge.id) && !isAccepted;
            const isRejectedNow =
              isRejected && currentStep?.action === "reject" && currentStep?.edgeId === edge.id;
            const isActive =
              activeEdgeId === edge.id &&
              !isComplete &&
              !isRejectedNow &&
              currentStep?.action !== "accept";
            const isFrontier =
              !isAccepted && !isActive && !isRejected && !isComplete && frontierEdgeSet.has(edge.id);
            const isReplaced = replacedFrontierEdgeId === edge.id;
            const isInternalSuperseded =
              !isAccepted &&
              !isActive &&
              !isRejected &&
              !isFrontier &&
              !isComplete &&
              visitedSet.has(edge.u) &&
              visitedSet.has(edge.v);
            const isUnusedAtEnd = isComplete && !isAccepted;
            const isSpotlighted = hoveredEdgeSet.has(edge.id);

            const pillPos = pillPositions.get(edge.id) ?? curve.midPoint;
            const midX = pillPos.x;
            const midY = pillPos.y;

            const groupClass = [
              "edge-group",
              isAccepted ? "edge-group--mst" : "",
              isUnusedAtEnd ? "edge-group--unused" : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <g
                key={edge.id}
                className={groupClass}
                data-interactive-element="true"
                opacity={isUnusedAtEnd ? 0.1 : 1}
                onMouseEnter={() => onHoverFocus({ edgeIds: [edge.id], nodeIds: [edge.u, edge.v] })}
                onMouseLeave={() => onHoverFocus(null)}
              >
                {/* Invisible wider hit path for clicking/hovering edge */}
                <path
                  className="graph-edge-hit"
                  d={curve.pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={20}
                  onClick={(e) => {
                    if (mode !== "select") return;
                    e.stopPropagation();
                    openEdgeEditor(edge, midX, midY);
                  }}
                />

                {/* Bidirectional hover spotlight underline */}
                {isSpotlighted ? (
                  <path
                    d={curve.pathD}
                    fill="none"
                    stroke="var(--spotlight-ring)"
                    strokeWidth={12}
                    strokeLinecap="round"
                    opacity={0.22}
                  />
                ) : null}

                {/* Subtle underlying physical track beneath drawing MST links */}
                {isAccepted && !isComplete ? (
                  <path
                    d={curve.pathD}
                    fill="none"
                    stroke="var(--zone-5-hairline-strong)"
                    strokeWidth={1.8}
                    opacity={0.45}
                    strokeLinecap="round"
                  />
                ) : null}

                {/* Base idle, frontier, replaced, or rejected curved conduit */}
                {!isAccepted && !isActive ? (
                  <path
                    className={
                      isReplaced
                        ? "edge-replaced-line"
                        : isRejected
                          ? undefined
                          : "edge-base-line"
                    }
                    data-edge-reject={isRejected ? edge.id : undefined}
                    data-edge-replaced={isReplaced ? edge.id : undefined}
                    d={curve.pathD}
                    fill="none"
                    stroke={
                      isRejected
                        ? "var(--state-reject-stroke)"
                        : isReplaced || isFrontier
                          ? "var(--frontier-stroke)"
                          : "var(--zone-4-edge-idle)"
                    }
                    strokeWidth={isRejected || isReplaced ? 2.6 : isFrontier ? 2.65 : 2.15}
                    strokeDasharray={
                      isRejected
                        ? "6 5"
                        : isFrontier || isReplaced
                          ? "5 4"
                          : undefined
                    }
                    strokeOpacity={
                      isRejected
                        ? 0.68
                        : isFrontier
                          ? 0.82
                          : isInternalSuperseded
                            ? 0.36
                            : 0.78
                    }
                    strokeLinecap="round"
                  />
                ) : null}

                {/* Accepted MST layered conduit */}
                {isAccepted ? (
                  <>
                    <path
                      className="edge-mst-trench"
                      data-edge-trench={edge.id}
                      d={curve.pathD}
                      fill="none"
                      stroke="var(--state-mst-trench)"
                      strokeWidth={11}
                      strokeLinecap="round"
                      opacity={0.9}
                    />
                    <path
                      className="edge-mst-line"
                      data-edge-mst={edge.id}
                      d={curve.pathD}
                      fill="none"
                      stroke="var(--state-mst-stroke)"
                      strokeWidth={isComplete ? 6 : 5}
                      strokeLinecap="round"
                    />
                    <path
                      className="edge-mst-core"
                      data-edge-core={edge.id}
                      d={curve.pathD}
                      fill="none"
                      stroke="var(--state-mst-core)"
                      strokeWidth={isComplete ? 2.1 : 1.7}
                      strokeLinecap="round"
                      opacity={0.94}
                    />
                  </>
                ) : null}

                {/* Active candidate evaluation trace */}
                {isActive ? (
                  <>
                    <path
                      d={curve.pathD}
                      fill="none"
                      stroke="var(--state-candidate-trench)"
                      strokeWidth={11.5}
                      strokeLinecap="round"
                      opacity={0.95}
                    />
                    <path
                      className="edge-active-line"
                      data-edge-active={edge.id}
                      d={curve.pathD}
                      fill="none"
                      stroke="var(--state-candidate-stroke)"
                      strokeWidth={3.85}
                      strokeDasharray="10 7"
                      strokeLinecap="round"
                    />
                  </>
                ) : null}
              </g>
            );
          })}
        </g>

        {/* Optical Signal Pulses & Connect-Mode Preview Guide */}
        <g aria-hidden="true" style={{ pointerEvents: "none" }}>
          <path
            ref={connectPreviewRef}
            fill="none"
            stroke="var(--state-candidate-stroke)"
            strokeWidth={2.5}
            strokeDasharray="7 5"
            strokeLinecap="round"
            opacity={0}
          />

          <g className="signal-pulse-bead" opacity={0}>
            <circle cx={0} cy={0} r={9.5} fill="var(--state-candidate-trench)" opacity={0.88} />
            <circle
              cx={0}
              cy={0}
              r={4.5}
              fill="var(--state-candidate-stroke)"
              stroke="#FFFFFF"
              strokeWidth={1.6}
            />
          </g>

          {isComplete
            ? acceptedEdgeIds.map((edgeId) => (
                <g key={`pkt-${edgeId}`} className="mst-packet-bead" data-mst-packet={edgeId} opacity={0}>
                  <circle cx={0} cy={0} r={6.8} fill="var(--state-mst-core)" opacity={0.55} />
                  <circle cx={0} cy={0} r={3.2} fill="#FFFFFF" stroke="var(--state-mst-deep)" strokeWidth={1.1} />
                </g>
              ))
            : null}
        </g>

        {/* Cost Pills Layer */}
        <g
          aria-label="Conduit weight badges"
          style={{ pointerEvents: mode === "select" ? "auto" : "none" }}
        >
          {edges.map((edge) => {
            const u = nodeMap.get(edge.u);
            const v = nodeMap.get(edge.v);
            const curve = edgeCurves.get(edge.id);
            if (!u || !v || !curve) return null;

            const isAccepted = acceptedSet.has(edge.id);
            const isRejected = rejectedSet.has(edge.id) && !isAccepted;
            const isRejectedNow =
              isRejected && currentStep?.action === "reject" && currentStep?.edgeId === edge.id;
            const isActive =
              activeEdgeId === edge.id &&
              !isComplete &&
              !isRejectedNow &&
              currentStep?.action !== "accept";
            const isFrontier =
              !isAccepted && !isActive && !isRejected && !isComplete && frontierEdgeSet.has(edge.id);
            const isUnusedAtEnd = isComplete && !isAccepted;
            const isSpotlighted = hoveredEdgeSet.has(edge.id);

            const pillPos = pillPositions.get(edge.id) ?? curve.midPoint;
            const midX = pillPos.x;
            const midY = pillPos.y;

            const pillGroupClass = [
              "edge-pill-group",
              isUnusedAtEnd ? "edge-pill-group--unused" : "",
            ]
              .filter(Boolean)
              .join(" ");

            let pillFill = "#FAF8F3";
            let pillStroke = "#898D83";
            let pillTextColor = "#181A18";
            if (isActive) {
              pillFill = "#FEF3DC";
              pillStroke = "#C76A08";
              pillTextColor = "#7D3B02";
            } else if (isAccepted) {
              pillFill = "#087F5B";
              pillStroke = "#05583F";
              pillTextColor = "#FFFFFF";
            } else if (isRejected) {
              pillFill = "#FDEBEB";
              pillStroke = "#C92A2A";
              pillTextColor = "#961919";
            } else if (isFrontier) {
              pillFill = "#FEF7DC";
              pillStroke = "#A16207";
              pillTextColor = "#713F12";
            }

            const pillLabel =
              isRejected && !isComplete
                ? `×${formatWeight(edge.weight)}`
                : formatWeight(edge.weight);
            const pillWidth = Math.max(38, Math.ceil(pillLabel.length * 8.6 + 15));

            return (
              <g
                key={`pill-${edge.id}`}
                className={pillGroupClass}
                opacity={isUnusedAtEnd ? 0.14 : 1}
              >
                <g className="pill-entrance-wrap">
                  <g
                    className="edge-weight-pill"
                    data-pill-id={edge.id}
                    tabIndex={mode === "select" ? 0 : -1}
                    role="button"
                    aria-label={`Link ${edge.u} to ${edge.v}, cost ${formatWeight(edge.weight)}. Press Enter to edit.`}
                    onMouseEnter={() => onHoverFocus({ edgeIds: [edge.id], nodeIds: [edge.u, edge.v] })}
                    onMouseLeave={() => onHoverFocus(null)}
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
                    <g className="edge-weight-pill-inner" data-pill-inner={edge.id}>
                      <rect
                        x={midX - pillWidth / 2}
                        y={midY - 12.5}
                        width={pillWidth}
                        height={25}
                        rx={6}
                        fill={pillFill}
                        stroke={isSpotlighted ? "var(--spotlight-ring)" : pillStroke}
                        strokeWidth={isSpotlighted ? 2.5 : isActive || isAccepted ? 1.75 : 1.25}
                      />
                      <text
                        x={midX}
                        y={midY + 4.5}
                        textAnchor="middle"
                        fill={pillTextColor}
                        fontSize="12.5"
                        fontWeight="700"
                        className="tabular"
                      >
                        {pillLabel}
                      </text>
                    </g>
                  </g>
                </g>
              </g>
            );
          })}
        </g>

        {/* Telecom Exchange Hubs Layer */}
        <g aria-label="Telecom city hubs">
          {nodes.map((node) => {
            const isStart = algorithm === "prims" && node.id === startNodeId;
            const isVisited = visitedSet.has(node.id);
            const isConnectSource = connectSourceId === node.id;
            const isSpotlighted = hoveredNodeSet.has(node.id);
            const heapEntry = algorithm === "prims" ? heapByNode.get(node.id) : undefined;
            const dsuCluster = algorithm === "kruskals" ? nodeClusterMap.get(node.id) : undefined;
            const isKeyUpdatedNow =
              algorithm === "prims" &&
              (currentStep?.action === "decrease_key" || currentStep?.action === "relax") &&
              currentStep?.nodeId === node.id;

            let circleFill = "#FAF8F3";
            let circleStroke = "#2F332E";
            let innerRingStroke = "#D4CDC0";
            let textColor = "#181A18";
            let clusterHaloColor: string | null = null;

            if (algorithm === "prims") {
              if (isStart) {
                circleFill = isVisited ? "#087F5B" : "#181A18";
                circleStroke = "#181A18";
                innerRingStroke = isVisited ? "#6EE7B7" : "#9CA39B";
                textColor = "#FFFFFF";
              } else if (isVisited) {
                circleFill = "#087F5B";
                circleStroke = "#05583F";
                innerRingStroke = "#6EE7B7";
                textColor = "#FFFFFF";
              } else if (heapEntry) {
                circleFill = isKeyUpdatedNow ? "#FEF3DC" : "#FEF7DC";
                circleStroke = isKeyUpdatedNow ? "#C76A08" : "#A16207";
                innerRingStroke = "#E5A95D";
                textColor = "#713F12";
              }
            } else {
              if (isComplete && isConnectedGraph && isVisited) {
                circleFill = "#087F5B";
                circleStroke = "#05583F";
                innerRingStroke = "#6EE7B7";
                textColor = "#FFFFFF";
              } else if (dsuCluster) {
                circleFill = dsuCluster.swatch.fill;
                circleStroke = dsuCluster.swatch.stroke;
                innerRingStroke = dsuCluster.swatch.ring;
                clusterHaloColor = dsuCluster.swatch.ring;
                textColor = "#FFFFFF";
              }
            }

            if (isConnectSource) {
              circleStroke = "#C76A08";
            }

            const keyBadgeText = heapEntry ? `k=${formatWeight(heapEntry.priority)}` : null;
            const keyBadgeW = keyBadgeText ? Math.max(34, Math.ceil(keyBadgeText.length * 6.8 + 12)) : 0;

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
                onMouseEnter={() => onHoverFocus({ edgeIds: [], nodeIds: [node.id] })}
                onMouseLeave={() => onHoverFocus(null)}
                onPointerDown={(e) => handleNodePointerDown(node, e)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={(e) => handleNodePointerUp(node, e)}
                onPointerCancel={handleNodePointerCancel}
                onClick={(e) => handleNodeClick(node, e)}
                onKeyDown={(e) => handleNodeKeyDown(node, e)}
              >
                <g className="node-entrance-wrap">
                  <g
                    className={`node-group-inner${isVisited ? " node-group-inner--visited" : ""}`}
                    data-node-inner={node.id}
                  >
                    {/* Bidirectional hover spotlight ring */}
                    {isSpotlighted ? (
                      <circle
                        r={29}
                        fill="none"
                        stroke="var(--spotlight-ring)"
                        strokeWidth={2.5}
                        strokeDasharray="4 3"
                      />
                    ) : null}

                    {/* Kruskal's DSU cluster outer identification ring */}
                    {clusterHaloColor && !(isComplete && isConnectedGraph) ? (
                      <circle
                        r={26.5}
                        fill="none"
                        stroke={clusterHaloColor}
                        strokeWidth={3.2}
                        opacity={0.95}
                      />
                    ) : null}

                    {/* Halo for Prim's candidate / decrease_key pulse */}
                    <circle
                      className="node-halo"
                      data-node-halo={node.id}
                      r={28}
                      fill="none"
                      stroke="var(--state-candidate-stroke)"
                      strokeWidth={3.2}
                      opacity={0}
                    />

                    {/* Halo for MST hub join */}
                    <circle
                      className="node-accept-halo"
                      data-node-accept-halo={node.id}
                      r={27.5}
                      fill="none"
                      stroke="var(--state-mst-stroke)"
                      strokeWidth={3.2}
                      opacity={0}
                    />

                    {/* Halo for cycle / reject fault flash */}
                    <circle
                      className="node-reject-halo"
                      data-node-reject-halo={node.id}
                      r={27.5}
                      fill="none"
                      stroke="var(--state-reject-stroke)"
                      strokeWidth={3}
                      opacity={0}
                    />

                    {/* Precision compass reticle for Prim's start hub or connect-mode source */}
                    {isStart || isConnectSource ? (
                      <circle
                        className={isStart ? "start-reticle" : "connect-source-ring"}
                        r={28.5}
                        fill="none"
                        stroke={isConnectSource ? "var(--state-candidate-stroke)" : "var(--origin-fill)"}
                        strokeWidth={isConnectSource ? 2.6 : 2}
                        strokeDasharray={isStart && !isConnectSource ? "4 3" : undefined}
                      />
                    ) : null}

                    <circle
                      className="node-circle"
                      r={22}
                      fill={circleFill}
                      stroke={circleStroke}
                      strokeWidth={2.4}
                    />

                    <circle
                      r={17.5}
                      fill="none"
                      stroke={innerRingStroke}
                      strokeWidth={1.1}
                      opacity={isStart || isVisited || Boolean(dsuCluster) ? 0.62 : 0.88}
                    />

                    <text
                      y={5.5}
                      textAnchor="middle"
                      fill={textColor}
                      fontSize="15"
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
                    fill="var(--zone-0-ink)"
                    fontSize="12.5"
                    fontWeight="600"
                    paintOrder="stroke"
                    stroke="var(--zone-11-plate)"
                    strokeWidth={4.5}
                  >
                    {node.label}
                  </text>

                  {isStart ? (
                    <g transform="translate(0, -35)">
                      <rect
                        x={-23}
                        y={-9}
                        width={46}
                        height={16}
                        rx={8}
                        fill="var(--origin-fill)"
                      />
                      <text
                        y={2.5}
                        textAnchor="middle"
                        fill="#FAF8F3"
                        fontSize="9.5"
                        fontWeight="700"
                        className="tabular"
                      >
                        START
                      </text>
                    </g>
                  ) : keyBadgeText ? (
                    <g transform="translate(0, -34)">
                      <g className="node-key-badge" data-key-badge={node.id}>
                        <rect
                          x={-keyBadgeW / 2}
                          y={-8.5}
                          width={keyBadgeW}
                          height={16}
                          rx={5}
                          fill={isKeyUpdatedNow ? "#FEF3DC" : "#FEF7DC"}
                          stroke={isKeyUpdatedNow ? "#C76A08" : "#A16207"}
                          strokeWidth={1.2}
                        />
                        <text
                          y={2.5}
                          textAnchor="middle"
                          fill={isKeyUpdatedNow ? "#7D3B02" : "#713F12"}
                          fontSize="9.5"
                          fontWeight="700"
                          className="tabular"
                        >
                          {keyBadgeText}
                        </text>
                      </g>
                    </g>
                  ) : null}
                </g>
              </g>
            );
          })}
        </g>
      </svg>

      <div className="canvas-hint-chip">{canvasHint}</div>

      <dialog
        ref={dialogRef}
        className={`inline-editor-dialog${dialogPlacement?.placeBelow ? " inline-editor-dialog--below" : ""}`}
        style={
          dialogPlacement && !dialogPlacement.useModalCenter
            ? { left: dialogPlacement.left, top: dialogPlacement.top }
            : undefined
        }
        closedby="any"
        aria-labelledby={editorTitleId}
        onCancel={(e) => {
          e.preventDefault();
          void dismissEditor();
        }}
        onClose={() => {
          setEditor(null);
          setEditorError(null);
        }}
      >
        {editor ? (
          <form className="popover-form" onSubmit={submitEditor} noValidate>
            {editor.kind === "node" ? (
              <>
                <div className="popover-head">
                  <h2 id={editorTitleId} className="popover-title">
                    Hub {editor.nodeId}
                  </h2>
                  {algorithm === "prims" && editor.nodeId === startNodeId ? (
                    <span className="popover-badge tabular">Start Hub</span>
                  ) : null}
                </div>

                <label className="visually-hidden" htmlFor="hub-label-input">
                  Hub Name
                </label>
                <input
                  ref={editorInputRef}
                  id="hub-label-input"
                  name="hubLabel"
                  className="popover-input"
                  type="text"
                  autoComplete="off"
                  placeholder="City hub name…"
                  value={editor.labelInput}
                  onChange={(e) => setEditor({ ...editor, labelInput: e.target.value })}
                />
                {editorError ? <p className="popover-error">{editorError}</p> : null}

                {algorithm === "prims" && editor.nodeId !== startNodeId ? (
                  <button
                    type="button"
                    className="btn-compact popover-start-btn"
                    onClick={() => {
                      const targetId = editor.nodeId;
                      void dismissEditor().then(() => onSelectStartNode(targetId));
                    }}
                  >
                    <SetStartIcon />
                    <span>Set as Prim&apos;s Start Hub</span>
                  </button>
                ) : null}

                <div className="popover-actions">
                  <div className="popover-row">
                    <button type="submit" className="btn-compact btn-compact--primary">
                      Save Hub
                    </button>
                    <button type="button" className="btn-compact" onClick={() => void dismissEditor()}>
                      Close
                    </button>
                  </div>
                  {nodes.length > 2 ? (
                    <button
                      type="button"
                      className="btn-compact btn-compact--danger"
                      onClick={() => {
                        const targetId = editor.nodeId;
                        void dismissEditor().then(() => onDeleteNode(targetId));
                      }}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <div className="popover-head">
                  <h2 id={editorTitleId} className="popover-title">
                    {editor.kind === "new-edge" ? "Add Link" : "Edit Link"} {editor.u} – {editor.v}
                  </h2>
                </div>
                <label className="visually-hidden" htmlFor="edge-weight-input">
                  Link Cost
                </label>
                <input
                  ref={editorInputRef}
                  id="edge-weight-input"
                  name="edgeWeight"
                  className="popover-input tabular"
                  type="number"
                  inputMode="decimal"
                  min={1}
                  step="any"
                  autoComplete="off"
                  placeholder="Positive cost…"
                  value={editor.weightInput}
                  onChange={(e) => setEditor({ ...editor, weightInput: e.target.value })}
                />
                {editorError ? <p className="popover-error">{editorError}</p> : null}
                <div className="popover-actions">
                  <div className="popover-row">
                    <button type="submit" className="btn-compact btn-compact--primary">
                      Apply Cost
                    </button>
                    <button type="button" className="btn-compact" onClick={() => void dismissEditor()}>
                      Cancel
                    </button>
                  </div>
                  {editor.kind === "edge" ? (
                    <button
                      type="button"
                      className="btn-compact btn-compact--danger"
                      onClick={() => {
                        const edgeId = editor.edgeId;
                        void dismissEditor().then(() => onDeleteEdge(edgeId));
                      }}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </form>
        ) : null}
      </dialog>
    </div>
  );
}
