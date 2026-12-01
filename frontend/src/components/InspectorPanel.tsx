import { useEffect, useMemo, useRef } from "react";
import { buildDsuClusterColorMap, formatWeight } from "../lib/clusterColors";
import {
  computeStepMotionTiming,
  Flip,
  gsap,
  useGSAP,
  usePrefersReducedMotion,
} from "../lib/gsapSetup";
import {
  AlgorithmId,
  GraphNode,
  HoverFocus,
  RunTraceResponse,
  TraceStep,
} from "../types/mst";
import { StateCheckIcon, StateCrossIcon, StatePulseIcon } from "./Icons";

interface InspectorPanelProps {
  algorithm: AlgorithmId;
  nodes: GraphNode[];
  trace: RunTraceResponse | null;
  currentStep: TraceStep | null;
  speed: number;
  hoveredFocus: HoverFocus | null;
  onHoverFocus: (focus: HoverFocus | null) => void;
  registerFlipCapture: (fn: (() => void) | null) => void;
}

interface HeapTreeNodePos {
  x: number;
  y: number;
  index: number;
  priority: number;
}

export function InspectorPanel({
  algorithm,
  nodes,
  trace,
  currentStep,
  speed,
  hoveredFocus,
  onHoverFocus,
  registerFlipCapture,
}: InspectorPanelProps) {
  const railRef = useRef<HTMLElement>(null);
  const dsScrollRef = useRef<HTMLDivElement>(null);
  const heapSvgRef = useRef<SVGSVGElement>(null);
  const mstCellRef = useRef<HTMLDivElement | null>(null);
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);
  const mstValueRef = useRef<HTMLSpanElement | null>(null);
  const counterStateRef = useRef<{ value: number }>({ value: 0 });
  const pendingFlipStateRef = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const prevHeapPosRef = useRef<Map<string, HeapTreeNodePos>>(new Map());
  const heapTlRef = useRef<gsap.core.Timeline | null>(null);
  const prevCompleteRef = useRef<boolean>(false);
  const reduceMotion = usePrefersReducedMotion();

  useEffect(() => {
    registerFlipCapture(() => {
      if (!railRef.current || reduceMotion) return;
      const targets = railRef.current.querySelectorAll(".ds-flip-item");
      if (targets.length === 0) {
        pendingFlipStateRef.current = null;
        return;
      }
      pendingFlipStateRef.current = Flip.getState(targets, { simple: true });
    });
    return () => registerFlipCapture(null);
  }, [registerFlipCapture, reduceMotion]);

  const isComplete = currentStep?.action === "complete";
  const originalWeight = trace?.originalWeight ?? 0;
  const displayedMstWeight = isComplete
    ? (trace?.mstWeight ?? 0)
    : (currentStep?.mstWeightSoFar ?? 0);
  const finalMstWeight = trace?.mstWeight ?? 0;
  const finalSavings = trace?.savings ?? 0;
  const finalSavingsPct = trace?.savingsPct ?? 0;

  const totalMstEdges = trace?.mstEdgeIds.length ?? 0;
  const acceptedSoFar = currentStep?.acceptedEdgeIds.length ?? 0;
  const liveProgressRatio = isComplete
    ? 1
    : totalMstEdges > 0
      ? acceptedSoFar / totalMstEdges
      : 0;
  const gaugeScale = Math.max(
    0,
    Math.min(1, (finalSavingsPct / 100) * liveProgressRatio),
  );

  // Speed-synced GSAP numeric interpolation for live MST weight readout + completion accent
  useGSAP(
    () => {
      const el = mstValueRef.current;
      if (!el) return;
      const justCompleted = isComplete && !prevCompleteRef.current;
      prevCompleteRef.current = isComplete;

      if (reduceMotion) {
        counterStateRef.current.value = displayedMstWeight;
        el.textContent = formatWeight(displayedMstWeight);
        return;
      }
      const timing = computeStepMotionTiming(speed);
      gsap.to(counterStateRef.current, {
        value: displayedMstWeight,
        duration: Math.max(0.14, 0.28 * timing.scale),
        ease: "power2.out",
        overwrite: "auto",
        onUpdate: () => {
          if (mstValueRef.current) {
            mstValueRef.current.textContent = formatWeight(counterStateRef.current.value);
          }
        },
        onComplete: () => {
          counterStateRef.current.value = displayedMstWeight;
          if (mstValueRef.current) {
            mstValueRef.current.textContent = formatWeight(displayedMstWeight);
          }
        },
      });

      if (justCompleted && mstCellRef.current) {
        gsap.fromTo(
          mstCellRef.current,
          { scale: 1.03 },
          {
            scale: 1,
            duration: Math.max(0.18, 0.26 * timing.scale),
            ease: "back.out(1.6)",
            clearProps: "transform",
          },
        );
      }
    },
    { scope: railRef, dependencies: [displayedMstWeight, isComplete, speed, reduceMotion] },
  );

  // GSAP Flip transitions for DisjointSet merges
  useGSAP(
    () => {
      const state = pendingFlipStateRef.current;
      pendingFlipStateRef.current = null;
      if (!state || reduceMotion || !railRef.current) return;
      const targets = railRef.current.querySelectorAll(".ds-flip-item");
      if (targets.length === 0) return;

      const timing = computeStepMotionTiming(speed);
      gsap.killTweensOf(targets);
      Flip.from(state, {
        targets,
        duration: timing.flipDuration,
        ease: "power3.out",
        simple: true,
        prune: true,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { opacity: 0, scale: 0.94 },
            {
              opacity: 1,
              scale: 1,
              duration: Math.max(0.12, 0.18 * timing.scale),
              ease: "power2.out",
              overwrite: "auto",
              clearProps: "transform",
            },
          ),
      });
    },
    { scope: railRef, dependencies: [currentStep?.index, algorithm, speed, reduceMotion] },
  );

  useEffect(() => {
    if (currentStep?.index === 0 || !currentStep) {
      if (dsScrollRef.current) {
        dsScrollRef.current.scrollTop = 0;
      }
      return;
    }
    if (!activeRowRef.current) return;
    activeRowRef.current.scrollIntoView({
      block: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [currentStep?.index, algorithm, trace, currentStep, reduceMotion]);

  const dsuColorMap = useMemo(
    () => buildDsuClusterColorMap(currentStep?.components ?? []),
    [currentStep?.components],
  );

  const visitedSet = useMemo(
    () => new Set(currentStep?.visitedNodeIds ?? []),
    [currentStep?.visitedNodeIds],
  );

  const heapPosById = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of currentStep?.heap ?? []) {
      map.set(entry.nodeId, entry.index);
    }
    return map;
  }, [currentStep?.heap]);

  // Responsive, overflow-free Binary Heap Tree layout across all levels
  const heapTreeLayout = useMemo(() => {
    const heap = currentStep?.heap ?? [];
    if (heap.length === 0) return null;

    const levels = Math.floor(Math.log2(heap.length)) + 1;
    const leafSlots = Math.pow(2, Math.max(0, levels - 1));
    // Up to 4 levels (15 nodes) fit 1:1 inside 344px SVG width without horizontal overflow;
    // 5+ levels expand viewBox proportionally and scale cleanly via width="100%".
    const svgW = levels <= 4 ? 344 : Math.max(344, leafSlots * 38);
    const nodeW = levels >= 4 ? 38 : 48;
    const nodeH = levels >= 4 ? 28 : 31;
    const rowGap = levels >= 4 ? 46 : 52;
    const topPad = 21;
    const botPad = 21;
    const svgH = topPad + (levels - 1) * rowGap + botPad;

    const coords = heap.map((entry) => {
      const level = Math.floor(Math.log2(entry.index + 1));
      const posInLevel = entry.index - (Math.pow(2, level) - 1);
      const nodesInLevel = Math.pow(2, level);
      const x = Number((((posInLevel + 0.5) / nodesInLevel) * svgW).toFixed(2));
      const y = topPad + level * rowGap;
      return { entry, x, y };
    });

    const links: Array<{
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      key: string;
      parentId: string;
      childId: string;
    }> = [];
    for (let i = 1; i < coords.length; i++) {
      const parentIdx = Math.floor((i - 1) / 2);
      links.push({
        key: `${coords[parentIdx].entry.nodeId}-${coords[i].entry.nodeId}`,
        parentId: coords[parentIdx].entry.nodeId,
        childId: coords[i].entry.nodeId,
        x1: coords[parentIdx].x,
        y1: coords[parentIdx].y,
        x2: coords[i].x,
        y2: coords[i].y,
      });
    }

    return { svgW, svgH, nodeW, nodeH, levels, coords, links };
  }, [currentStep?.heap]);

  // GSAP Binary Heap Tree & _pos[] Motion (glides nodes AND locked connector lines smoothly)
  useGSAP(
    () => {
      if (algorithm !== "prims" || !heapTreeLayout || !heapSvgRef.current) {
        prevHeapPosRef.current = new Map();
        return;
      }

      heapTlRef.current?.kill();
      const prevMap = prevHeapPosRef.current;
      const nextMap = new Map<string, HeapTreeNodePos>();
      for (const item of heapTreeLayout.coords) {
        nextMap.set(item.entry.nodeId, {
          x: item.x,
          y: item.y,
          index: item.entry.index,
          priority: item.entry.priority,
        });
      }
      prevHeapPosRef.current = nextMap;

      const timing = computeStepMotionTiming(speed);
      const glideDuration = Math.max(0.18, timing.flipDuration * 1.18);
      const tl = gsap.timeline();
      heapTlRef.current = tl;

      const isStepForwardOrChange = prevMap.size > 0;
      const updatedNodeId =
        currentStep &&
        (currentStep.action === "decrease_key" ||
          currentStep.action === "relax" ||
          currentStep.action === "init" ||
          currentStep.action === "component_jump")
          ? currentStep.nodeId
          : null;

      for (const item of heapTreeLayout.coords) {
        const nodeId = item.entry.nodeId;
        const nodeEl = heapSvgRef.current.querySelector<SVGGElement>(`[data-heap-node="${nodeId}"]`);
        const innerEl = heapSvgRef.current.querySelector<SVGGElement>(`[data-heap-inner="${nodeId}"]`);
        const haloEl = heapSvgRef.current.querySelector<SVGCircleElement>(`[data-heap-halo="${nodeId}"]`);
        if (!nodeEl) continue;

        const prev = prevMap.get(nodeId);

        if (reduceMotion) {
          gsap.set(nodeEl, { x: item.x, y: item.y });
          if (innerEl) gsap.set(innerEl, { scale: 1, opacity: 1 });
          if (haloEl) gsap.set(haloEl, { opacity: 0, scale: 1 });
          continue;
        }

        if (prev && isStepForwardOrChange && (Math.abs(prev.x - item.x) > 0.5 || Math.abs(prev.y - item.y) > 0.5)) {
          tl.fromTo(
            nodeEl,
            { x: prev.x, y: prev.y },
            {
              x: item.x,
              y: item.y,
              duration: glideDuration,
              ease: "power3.out",
              overwrite: "auto",
            },
            0,
          );
        } else {
          gsap.set(nodeEl, { x: item.x, y: item.y });
        }

        // Brand-new heap entry pop
        if (!prev && isStepForwardOrChange && innerEl) {
          tl.fromTo(
            innerEl,
            { scale: 0.86, opacity: 0.72 },
            {
              scale: 1,
              opacity: 1,
              duration: Math.max(0.16, timing.pulseDuration * 0.72),
              transformOrigin: "center center",
              ease: "back.out(1.7)",
              clearProps: "transform,opacity",
            },
            0.03,
          );
        }

        // Key update / decrease_key ripple inside the heap tree + _pos[] badge
        if (updatedNodeId === nodeId) {
          if (innerEl) {
            tl.fromTo(
              innerEl,
              { scale: 1.2 },
              {
                scale: 1,
                duration: Math.max(0.16, timing.pulseDuration * 0.88),
                transformOrigin: "center center",
                ease: "back.out(1.8)",
                clearProps: "transform",
              },
              0.04,
            );
          }
          if (haloEl) {
            tl.fromTo(
              haloEl,
              { scale: 0.85, opacity: 0.9 },
              {
                scale: 1.48,
                opacity: 0,
                duration: Math.max(0.2, timing.pulseDuration),
                transformOrigin: "center center",
                ease: "power2.out",
              },
              0.02,
            );
          }
          const posCell = railRef.current?.querySelector<HTMLElement>(`[data-pos-cell="${nodeId}"]`);
          if (posCell) {
            tl.fromTo(
              posCell,
              { scale: 1.14 },
              {
                scale: 1,
                duration: Math.max(0.15, timing.pulseDuration * 0.75),
                ease: "back.out(1.6)",
                clearProps: "transform",
              },
              0.04,
            );
          }
        }
      }

      // Lock tree branch lines to gliding node positions
      if (!reduceMotion && isStepForwardOrChange) {
        for (const ln of heapTreeLayout.links) {
          const lineEl = heapSvgRef.current.querySelector<SVGLineElement>(`[data-heap-link="${ln.key}"]`);
          if (!lineEl) continue;
          const prevP = prevMap.get(ln.parentId);
          const prevC = prevMap.get(ln.childId);
          if (prevP && prevC) {
            const moved =
              Math.abs(prevP.x - ln.x1) > 0.5 ||
              Math.abs(prevP.y - ln.y1) > 0.5 ||
              Math.abs(prevC.x - ln.x2) > 0.5 ||
              Math.abs(prevC.y - ln.y2) > 0.5;
            if (moved) {
              tl.fromTo(
                lineEl,
                { attr: { x1: prevP.x, y1: prevP.y, x2: prevC.x, y2: prevC.y } },
                {
                  attr: { x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2 },
                  duration: glideDuration,
                  ease: "power3.out",
                },
                0,
              );
            }
          } else {
            tl.fromTo(
              lineEl,
              { opacity: 0.25 },
              { opacity: 1, duration: Math.max(0.14, glideDuration * 0.8), ease: "power2.out" },
              0.02,
            );
          }
        }
      }
    },
    {
      scope: railRef,
      dependencies: [
        algorithm,
        trace,
        currentStep?.index,
        currentStep?.action,
        currentStep?.nodeId,
        speed,
        reduceMotion,
      ],
    },
  );

  const hoveredEdgeSet = useMemo(
    () => new Set(hoveredFocus?.edgeIds ?? []),
    [hoveredFocus?.edgeIds],
  );
  const hoveredNodeSet = useMemo(
    () => new Set(hoveredFocus?.nodeIds ?? []),
    [hoveredFocus?.nodeIds],
  );

  return (
    <aside
      ref={railRef}
      className="inspector-rail"
      aria-label="Live data structure state and cost summary"
    >
      <section className="cost-summary" aria-label="Network cost optimization summary">
        <h2 className="section-heading">
          <span>Network Cost Summary</span>
          <span
            className={`ds-tag tabular ${
              trace ? (trace.isConnected ? "ds-tag--connected" : "ds-tag--forest") : ""
            }`}
          >
            {trace ? (trace.isConnected ? "Connected" : `${trace.componentCount} Clusters`) : "Ready"}
          </span>
        </h2>

        <div className="cost-pair">
          <div className="cost-cell">
            <span className="cost-cell-label">Original Weight</span>
            <span className="cost-cell-value tabular">{formatWeight(originalWeight)}</span>
          </div>

          <div ref={mstCellRef} className="cost-cell cost-cell--mst">
            <span className="cost-cell-label">
              {isComplete ? "Resultant MST Weight" : "MST Weight (Live)"}
            </span>
            <span ref={mstValueRef} className="cost-cell-value tabular">
              {formatWeight(displayedMstWeight)}
            </span>
          </div>
        </div>

        <div className="savings-block">
          <div className="savings-line">
            <span>{isComplete ? "Total Cable Saved" : "Target Optimal MST"}</span>
            <span className="savings-pill tabular">
              {isComplete
                ? `${formatWeight(finalSavings)} (${finalSavingsPct}% saved)`
                : `${formatWeight(finalMstWeight)} (${finalSavingsPct}% saved)`}
            </span>
          </div>
          <div className="savings-gauge-track" aria-hidden="true">
            <div
              className="savings-gauge-fill"
              style={{ transform: `scaleX(${gaugeScale})` }}
            />
          </div>
        </div>

        {trace && !trace.isConnected ? (
          <p className="forest-note">
            Disconnected grid detected by BFSQueue — computing Minimum Spanning Forest across{" "}
            {trace.componentCount} components.
          </p>
        ) : null}
      </section>

      <section className="ds-live-section" aria-label="Live algorithm data structure state">
        {algorithm === "prims" ? (
          <div className="ds-scroll-area" ref={dsScrollRef}>
            <h2 className="section-heading">
              <span>Indexed Binary Min-Heap</span>
              <span className="ds-tag tabular">
                {currentStep ? `${currentStep.heap.length} queued` : "0 queued"}
              </span>
            </h2>

            {currentStep && currentStep.heap.length > 0 && heapTreeLayout ? (
              <div className="heap-tree-panel">
                <div className="heap-tree-scroll">
                  <svg
                    ref={heapSvgRef}
                    className="heap-tree-svg"
                    viewBox={`0 0 ${heapTreeLayout.svgW} ${heapTreeLayout.svgH}`}
                    preserveAspectRatio="xMidYMid meet"
                    role="img"
                    aria-label="Binary Min-Heap tree layout"
                  >
                    {heapTreeLayout.links.map((ln) => (
                      <line
                        key={ln.key}
                        data-heap-link={ln.key}
                        className="heap-tree-link"
                        x1={ln.x1}
                        y1={ln.y1}
                        x2={ln.x2}
                        y2={ln.y2}
                        stroke="var(--zone-5-hairline-strong)"
                        strokeWidth={1.5}
                      />
                    ))}
                    {heapTreeLayout.coords.map(({ entry }) => {
                      const isMin = entry.index === 0;
                      const isUpdated =
                        (currentStep.action === "decrease_key" || currentStep.action === "relax") &&
                        currentStep.nodeId === entry.nodeId;
                      const isHovered =
                        hoveredNodeSet.has(entry.nodeId) ||
                        (entry.edgeId !== null && hoveredEdgeSet.has(entry.edgeId));
                      let fill = "#FAF8F3";
                      let stroke = "#565952";
                      let ink = "#181A18";
                      if (isUpdated) {
                        fill = "#FEF3DC";
                        stroke = "#C76A08";
                        ink = "#7D3B02";
                      } else if (isMin) {
                        fill = "#DDF5EC";
                        stroke = "#087F5B";
                        ink = "#065840";
                      }
                      const focusNodes = entry.parentId
                        ? [entry.parentId, entry.nodeId]
                        : [entry.nodeId];
                      const focusEdges = entry.edgeId ? [entry.edgeId] : [];
                      const w = heapTreeLayout.nodeW;
                      const h = heapTreeLayout.nodeH;
                      const fontSizeMain = heapTreeLayout.levels >= 4 ? "10" : "11";
                      const fontSizeIdx = heapTreeLayout.levels >= 4 ? "8.2" : "9";

                      return (
                        <g
                          key={entry.nodeId}
                          data-heap-node={entry.nodeId}
                          className="heap-tree-node"
                          tabIndex={0}
                          role="button"
                          aria-label={`Heap index ${entry.index}: Hub ${entry.nodeId}, key ${formatWeight(entry.priority)}${
                            entry.parentId ? `, via ${entry.parentId} to ${entry.nodeId}` : ""
                          }`}
                          onMouseEnter={() => onHoverFocus({ edgeIds: focusEdges, nodeIds: focusNodes })}
                          onMouseLeave={() => onHoverFocus(null)}
                          onFocus={() => onHoverFocus({ edgeIds: focusEdges, nodeIds: focusNodes })}
                          onBlur={() => onHoverFocus(null)}
                        >
                          <circle
                            className="heap-node-pulse"
                            data-heap-halo={entry.nodeId}
                            r={w * 0.56}
                            fill="none"
                            stroke={isUpdated ? "var(--state-candidate-stroke)" : "var(--state-mst-stroke)"}
                            strokeWidth={2.2}
                            opacity={0}
                          />
                          <g className="heap-tree-node-inner" data-heap-inner={entry.nodeId}>
                            <rect
                              x={-w / 2}
                              y={-h / 2}
                              width={w}
                              height={h}
                              rx={6}
                              fill={fill}
                              stroke={isHovered ? "#181A18" : stroke}
                              strokeWidth={isHovered ? 2.4 : 1.5}
                            />
                            <text
                              y={-1}
                              textAnchor="middle"
                              fill={ink}
                              fontSize={fontSizeMain}
                              fontWeight="700"
                              className="tabular"
                            >
                              {entry.nodeId}:{formatWeight(entry.priority)}
                            </text>
                            <text
                              y={heapTreeLayout.levels >= 4 ? 9.5 : 10.5}
                              textAnchor="middle"
                              fill="var(--zone-2-ink-muted)"
                              fontSize={fontSizeIdx}
                              fontWeight="600"
                              className="tabular"
                            >
                              [{entry.index}]
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {currentStep.heap[0]?.parentId ? (
                  <p className="heap-min-via tabular">
                    Next min: <strong>{currentStep.heap[0].nodeId}</strong> via{" "}
                    {currentStep.heap[0].parentId} → {currentStep.heap[0].nodeId} (key{" "}
                    {formatWeight(currentStep.heap[0].priority)})
                  </p>
                ) : null}

                <div className="pos-map-block">
                  <p className="pos-map-title tabular">_pos[] Index Lookup Map (O(1) key → heap idx)</p>
                  <div className="pos-map-grid">
                    {nodes.map((node) => {
                      const posIdx = heapPosById.get(node.id);
                      const heapEntry = currentStep.heap.find((h) => h.nodeId === node.id);
                      const isUpdated =
                        (currentStep.action === "decrease_key" || currentStep.action === "relax") &&
                        currentStep.nodeId === node.id;
                      const isHovered = hoveredNodeSet.has(node.id);
                      const statusText =
                        posIdx !== undefined
                          ? `[${posIdx}]`
                          : visitedSet.has(node.id)
                            ? "MST"
                            : "—";
                      const focusNodes = heapEntry?.parentId
                        ? [heapEntry.parentId, node.id]
                        : [node.id];
                      const focusEdges = heapEntry?.edgeId ? [heapEntry.edgeId] : [];
                      return (
                        <button
                          key={node.id}
                          type="button"
                          data-pos-cell={node.id}
                          className={`pos-cell tabular${isUpdated ? " pos-cell--active" : ""}${
                            isHovered ? " pos-cell--hovered" : ""
                          }`}
                          onMouseEnter={() => onHoverFocus({ edgeIds: focusEdges, nodeIds: focusNodes })}
                          onMouseLeave={() => onHoverFocus(null)}
                          onFocus={() => onHoverFocus({ edgeIds: focusEdges, nodeIds: focusNodes })}
                          onBlur={() => onHoverFocus(null)}
                        >
                          <span className="pos-cell-key">{node.id}:</span>
                          <span className="pos-cell-idx">{statusText}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="empty-ds-note">
                {isComplete
                  ? "Min-Heap empty — all reachable hubs have joined the Minimum Spanning Tree."
                  : "Press Play or Step Forward to inspect frontier keys and O(log V) decrease_key updates."}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Pinned Disjoint Set Components bar — stays visible while scrolling Sorted Edges */}
            <div className="dsu-pinned-block">
              <h2 className="section-heading">
                <span>Disjoint Set Components</span>
                <span className="ds-tag tabular">
                  {currentStep ? `${currentStep.components.length} sets` : "0 sets"}
                </span>
              </h2>

              {currentStep && currentStep.components.length > 0 ? (
                <div className="dsu-groups">
                  {currentStep.components.map((group) => {
                    const swatch = dsuColorMap.get(group.root);
                    const isMerged = group.members.length > 1 && swatch !== undefined;
                    const isHovered = group.members.some((m) => hoveredNodeSet.has(m));
                    return (
                      <button
                        key={group.root}
                        type="button"
                        data-flip-id={`dsu-${group.root}`}
                        className={`dsu-group-pill ds-flip-item tabular${
                          isMerged ? " dsu-group-pill--merged" : ""
                        }${isHovered ? " dsu-group-pill--hovered" : ""}`}
                        style={
                          isMerged
                            ? {
                                backgroundColor: swatch.soft,
                                borderColor: swatch.stroke,
                                color: swatch.ink,
                              }
                            : undefined
                        }
                        onMouseEnter={() => onHoverFocus({ edgeIds: [], nodeIds: group.members })}
                        onMouseLeave={() => onHoverFocus(null)}
                        onFocus={() => onHoverFocus({ edgeIds: [], nodeIds: group.members })}
                        onBlur={() => onHoverFocus(null)}
                      >
                        <span
                          className="dsu-root-badge"
                          style={isMerged ? { backgroundColor: swatch.fill } : undefined}
                        >
                          R:{group.root}
                        </span>
                        <span>{"{" + group.members.join(", ") + "}"}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="empty-ds-note">Disjoint sets appear here once Kruskal&apos;s starts.</p>
              )}
            </div>

            <div className="ds-scroll-area" ref={dsScrollRef}>
              <h2 className="section-heading">
                <span>Sorted Edges (MergeSort)</span>
                <span className="ds-tag tabular">
                  {currentStep ? `${currentStep.sortedEdges.length} links` : "0 links"}
                </span>
              </h2>

              {currentStep && currentStep.sortedEdges.length > 0 ? (
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Link</th>
                      <th scope="col">Cost</th>
                      <th scope="col">State</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentStep.sortedEdges.map((row) => {
                      const isHovered = hoveredEdgeSet.has(row.edgeId);
                      const rowClass = [
                        row.status === "active"
                          ? "ds-row--active"
                          : row.status === "accepted"
                            ? "ds-row--accepted"
                            : row.status === "rejected"
                              ? "ds-row--rejected"
                              : "",
                        isHovered ? "ds-row--hovered" : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      const isFocusRow = row.status === "active" || currentStep?.edgeId === row.edgeId;

                      return (
                        <tr
                          key={row.edgeId}
                          ref={isFocusRow ? activeRowRef : undefined}
                          className={rowClass}
                          onMouseEnter={() =>
                            onHoverFocus({ edgeIds: [row.edgeId], nodeIds: [row.u, row.v] })
                          }
                          onMouseLeave={() => onHoverFocus(null)}
                        >
                          <td className="tabular">{row.rank}</td>
                          <td className="tabular">
                            {row.u} – {row.v}
                          </td>
                          <td className="tabular">{formatWeight(row.weight)}</td>
                          <td>
                            <span className={`state-chip state-chip--${row.status}`}>
                              {row.status === "accepted" ? (
                                <>
                                  <StateCheckIcon />
                                  <span>MST</span>
                                </>
                              ) : row.status === "rejected" ? (
                                <>
                                  <StateCrossIcon />
                                  <span>Cycle</span>
                                </>
                              ) : row.status === "active" ? (
                                <>
                                  <StatePulseIcon />
                                  <span>Check</span>
                                </>
                              ) : (
                                <span>Queue</span>
                              )}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}
            </div>
          </>
        )}
      </section>
    </aside>
  );
}
