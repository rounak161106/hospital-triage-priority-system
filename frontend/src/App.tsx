import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GraphCanvas } from "./components/GraphCanvas";
import { InspectorPanel } from "./components/InspectorPanel";
import { PlaybackBar } from "./components/PlaybackBar";
import { TopBar } from "./components/TopBar";
import {
  AlgorithmId,
  CanvasMode,
  GraphEdge,
  GraphNode,
  PresetGrid,
  RunTraceResponse,
} from "./types/mst";

function nextNodeId(nodes: GraphNode[]): string {
  const existing = new Set(nodes.map((n) => n.id));
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!existing.has(letter)) return letter;
  }
  let idx = 1;
  while (existing.has(`H${idx}`)) {
    idx++;
  }
  return `H${idx}`;
}

export function App() {
  const [presets, setPresets] = useState<PresetGrid[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("metro-core-ring");
  const [algorithm, setAlgorithm] = useState<AlgorithmId>("prims");
  const [startNodeId, setStartNodeId] = useState<string>("A");
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [mode, setMode] = useState<CanvasMode>("select");

  const [trace, setTrace] = useState<RunTraceResponse | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nodesRef = useRef<GraphNode[]>(nodes);
  const edgesRef = useRef<GraphEdge[]>(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  // Load presets on initial mount
  useEffect(() => {
    let cancelled = false;
    async function loadPresets() {
      try {
        const res = await fetch("/api/presets");
        if (!res.ok) {
          throw new Error(`Failed to fetch presets (${res.status})`);
        }
        const data = (await res.json()) as { presets: PresetGrid[] };
        if (cancelled || data.presets.length === 0) return;

        setPresets(data.presets);
        const first = data.presets[0];
        setSelectedPresetId(first.id);
        setNodes(first.nodes);
        setEdges(first.edges);
        setStartNodeId(first.defaultStartNodeId);
        setErrorMsg(null);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Could not load network presets.");
        }
      }
    }
    void loadPresets();
    return () => {
      cancelled = true;
    };
  }, []);

  // Recompute trace strictly when algorithm, start hub, or graph structure/weights change
  // (ignoring pure x/y coordinate drags so dragging hubs never interrupts playback).
  const topologySignature = useMemo(() => {
    const nodeIds = nodes.map((n) => `${n.id}:${n.label}`).join("|");
    const edgeSpecs = edges.map((e) => `${e.id}:${e.u}-${e.v}:${e.weight}`).join("|");
    return `${algorithm}::${algorithm === "prims" ? startNodeId : ""}::${nodeIds}::${edgeSpecs}`;
  }, [algorithm, startNodeId, nodes, edges]);

  useEffect(() => {
    const activeNodes = nodesRef.current;
    const activeEdges = edgesRef.current;
    if (activeNodes.length === 0) return;

    const validStart = activeNodes.some((n) => n.id === startNodeId)
      ? startNodeId
      : activeNodes[0].id;
    if (validStart !== startNodeId) {
      setStartNodeId(validStart);
      return;
    }

    const controller = new AbortController();
    async function computeTrace() {
      try {
        const res = await fetch("/api/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            algorithm,
            startNodeId: algorithm === "prims" ? validStart : null,
            nodes: activeNodes,
            edges: activeEdges,
          }),
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as { detail?: string };
          throw new Error(errBody.detail ?? `Trace request failed (${res.status})`);
        }
        const data = (await res.json()) as RunTraceResponse;
        setTrace(data);
        setStepIndex(0);
        setIsPlaying(false);
        setErrorMsg(null);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to compute MST trace.");
      }
    }

    void computeTrace();
    return () => controller.abort();
  }, [topologySignature, algorithm, startNodeId]);

  const totalSteps = trace?.steps.length ?? 0;
  const currentStep = trace && totalSteps > 0 ? trace.steps[Math.min(stepIndex, totalSteps - 1)] : null;

  // Deterministic playback timer
  useEffect(() => {
    if (!isPlaying || !trace || totalSteps === 0) return;
    if (stepIndex >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }

    const step = trace.steps[stepIndex];
    const baseDelay =
      step?.action === "reject"
        ? 920
        : step?.action === "accept"
          ? 840
          : step?.action === "decrease_key"
            ? 900
            : 680;
    const delayMs = Math.max(180, Math.round(baseDelay / speed));

    const timer = window.setTimeout(() => {
      setStepIndex((prev) => {
        const next = prev + 1;
        if (next >= totalSteps - 1) {
          setIsPlaying(false);
          return totalSteps - 1;
        }
        return next;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, totalSteps, speed, trace]);

  const handleTogglePlay = useCallback(() => {
    if (totalSteps === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (stepIndex >= totalSteps - 1) {
      setStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, stepIndex, totalSteps]);

  // Keyboard shortcuts for Space (play/pause) & Left/Right arrows outside form fields
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      if (e.key === " ") {
        if (target && (target.tagName === "BUTTON" || target.getAttribute("role") === "button")) {
          return;
        }
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((prev) => Math.min(prev + 1, Math.max(0, totalSteps - 1)));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        setStepIndex((prev) => Math.max(prev - 1, 0));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [totalSteps, handleTogglePlay]);

  const handlePresetChange = useCallback(
    (presetId: string) => {
      const found = presets.find((p) => p.id === presetId);
      if (!found) return;
      setSelectedPresetId(found.id);
      setNodes(found.nodes);
      setEdges(found.edges);
      setStartNodeId(found.defaultStartNodeId);
      setIsPlaying(false);
      setStepIndex(0);
    },
    [presets],
  );

  const handleStepBack = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleStepForward = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(Math.max(0, totalSteps - 1), prev + 1));
  }, [totalSteps]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const handleAddNode = useCallback((x: number, y: number) => {
    setSelectedPresetId("custom");
    setNodes((prev) => {
      const id = nextNodeId(prev);
      return [...prev, { id, label: `Hub ${id}`, x, y }];
    });
  }, []);

  const handleMoveNode = useCallback((nodeId: string, x: number, y: number) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
    );
  }, []);

  const handleRenameNode = useCallback((nodeId: string, newLabel: string) => {
    setSelectedPresetId("custom");
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, label: newLabel } : n)),
    );
  }, []);

  const handleDeleteNode = useCallback((nodeId: string) => {
    setSelectedPresetId("custom");
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.u !== nodeId && e.v !== nodeId));
  }, []);

  const handleUpsertEdge = useCallback((u: string, v: string, weight: number) => {
    setSelectedPresetId("custom");
    setEdges((prev) => {
      const existing = prev.find(
        (e) => (e.u === u && e.v === v) || (e.u === v && e.v === u),
      );
      if (existing) {
        return prev.map((e) => (e.id === existing.id ? { ...e, weight } : e));
      }
      const edgeId = `c_${u}_${v}_${Date.now()}`;
      return [...prev, { id: edgeId, u, v, weight }];
    });
  }, []);

  const handleUpdateEdgeWeight = useCallback((edgeId: string, weight: number) => {
    setSelectedPresetId("custom");
    setEdges((prev) =>
      prev.map((e) => (e.id === edgeId ? { ...e, weight } : e)),
    );
  }, []);

  const handleDeleteEdge = useCallback((edgeId: string) => {
    setSelectedPresetId("custom");
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
  }, []);

  return (
    <div className="app-shell">
      <TopBar
        algorithm={algorithm}
        onAlgorithmChange={(algo) => {
          setAlgorithm(algo);
          setIsPlaying(false);
          setStepIndex(0);
        }}
        presets={presets}
        selectedPresetId={selectedPresetId}
        onPresetChange={handlePresetChange}
        nodes={nodes}
        startNodeId={startNodeId}
        onStartNodeChange={(nid) => {
          setStartNodeId(nid);
          setIsPlaying(false);
          setStepIndex(0);
        }}
      />

      {errorMsg ? (
        <div className="error-banner" role="alert">
          {errorMsg}
        </div>
      ) : null}

      <main className="workspace-grid">
        <div className="canvas-column">
          <GraphCanvas
            nodes={nodes}
            edges={edges}
            algorithm={algorithm}
            startNodeId={startNodeId}
            currentStep={currentStep}
            mode={mode}
            onModeChange={setMode}
            onSelectStartNode={(nid) => {
              setStartNodeId(nid);
              setIsPlaying(false);
              setStepIndex(0);
            }}
            onAddNode={handleAddNode}
            onMoveNode={handleMoveNode}
            onRenameNode={handleRenameNode}
            onDeleteNode={handleDeleteNode}
            onUpsertEdge={handleUpsertEdge}
            onUpdateEdgeWeight={handleUpdateEdgeWeight}
            onDeleteEdge={handleDeleteEdge}
          />

          <PlaybackBar
            currentStep={currentStep}
            totalSteps={totalSteps}
            stepIndex={stepIndex}
            isPlaying={isPlaying}
            speed={speed}
            onTogglePlay={handleTogglePlay}
            onStepBack={handleStepBack}
            onStepForward={handleStepForward}
            onReset={handleReset}
            onSpeedChange={setSpeed}
          />
        </div>

        <InspectorPanel
          algorithm={algorithm}
          isSamplePreset={selectedPresetId !== "custom"}
          trace={trace}
          currentStep={currentStep}
        />
      </main>
    </div>
  );
}

export default App;
