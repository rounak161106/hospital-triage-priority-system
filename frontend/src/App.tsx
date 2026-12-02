import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { GraphCanvas } from "./components/GraphCanvas";
import { InspectorPanel } from "./components/InspectorPanel";
import { PlaybackBar } from "./components/PlaybackBar";
import { RemotePairDialog } from "./components/RemotePairDialog";
import { TopBar } from "./components/TopBar";
import { prefersReducedMotion } from "./lib/gsapSetup";
import { useRemoteHost } from "./lib/useRemoteHost";

let finaleChunkReady = false;
const loadFinaleOverlay = () =>
  import("./components/FinaleOverlay").then((mod) => {
    finaleChunkReady = true;
    return mod;
  });
const preloadFinaleOverlay = () => {
  void loadFinaleOverlay();
};
const FinaleOverlay = lazy(loadFinaleOverlay);
import {
  AlgorithmId,
  CanvasMode,
  GraphEdge,
  GraphNode,
  HoverFocus,
  PresetGrid,
  RunTraceResponse,
} from "./types/mst";
import { RemoteCommandAction } from "./types/remote";

const PREFS_STORAGE_KEY = "gridspan.preferences.v1";

interface SavedPreferences {
  presetId?: string;
  algorithm?: AlgorithmId;
  startNodeId?: string;
  speed?: number;
}

function readSavedPreferences(): SavedPreferences {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedPreferences;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeSavedPreferences(next: SavedPreferences): void {
  if (typeof window === "undefined") return;
  try {
    const prev = readSavedPreferences();
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ ...prev, ...next }));
  } catch {
    // Ignore storage quota or private-browsing restrictions
  }
}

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

function findOpenHubCoordinates(existingNodes: GraphNode[]): { x: number; y: number } {
  let best = { x: 500, y: 310 };
  let bestMinDist = -1;
  for (let gx = 160; gx <= 840; gx += 136) {
    for (let gy = 130; gy <= 490; gy += 120) {
      let minDist = Infinity;
      for (const n of existingNodes) {
        const d = Math.hypot(n.x - gx, n.y - gy);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = { x: gx, y: gy };
      }
    }
  }
  return best;
}

export function App() {
  const initialPrefs = useMemo(() => readSavedPreferences(), []);
  const [presets, setPresets] = useState<PresetGrid[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    () => initialPrefs.presetId || "metro-core-ring",
  );
  const [algorithm, setAlgorithm] = useState<AlgorithmId>(() =>
    initialPrefs.algorithm === "kruskals" ? "kruskals" : "prims",
  );
  const [startNodeId, setStartNodeId] = useState<string>(
    () => initialPrefs.startNodeId || "A",
  );
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [mode, setMode] = useState<CanvasMode>("select");

  const [trace, setTrace] = useState<RunTraceResponse | null>(null);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<number>(() => {
    const raw = initialPrefs.speed;
    if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0.5 && raw <= 2.5) {
      return raw;
    }
    return 1;
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [presetMotionNonce, setPresetMotionNonce] = useState<number>(0);
  const [hoveredFocus, setHoveredFocus] = useState<HoverFocus | null>(null);
  const [traceVersion, setTraceVersion] = useState<number>(0);
  const [isRemoteOpen, setIsRemoteOpen] = useState<boolean>(false);
  const [isFinaleOpen, setIsFinaleOpen] = useState<boolean>(false);
  const [isFinaleMounted, setIsFinaleMounted] = useState<boolean>(false);
  const [finaleReplayNonce, setFinaleReplayNonce] = useState<number>(0);
  const [finalePulseNonce, setFinalePulseNonce] = useState<number>(0);

  const nodesRef = useRef<GraphNode[]>(nodes);
  const edgesRef = useRef<GraphEdge[]>(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const captureInspectorFlipRef = useRef<(() => void) | null>(null);
  const prevTraceAlgoRef = useRef<AlgorithmId | null>(null);
  const activeViewTransitionRef = useRef<ViewTransition | null>(null);

  const registerFlipCapture = useCallback((fn: (() => void) | null) => {
    captureInspectorFlipRef.current = fn;
  }, []);

  // Preload FinaleOverlay + Three.js bundle when browser is idle so End Demo opens instantaneously
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(() => {
        void loadFinaleOverlay();
      }, { timeout: 2500 });
      return () => window.cancelIdleCallback(idleId);
    }
    const timerId = globalThis.setTimeout(() => {
      void loadFinaleOverlay();
    }, 1200);
    return () => globalThis.clearTimeout(timerId);
  }, []);

  // Load presets on initial mount and restore the user's last selected preset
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
        const saved = readSavedPreferences();
        const restored =
          (saved.presetId ? data.presets.find((p) => p.id === saved.presetId) : undefined) ??
          data.presets[0];
        const validStart =
          saved.startNodeId && restored.nodes.some((n) => n.id === saved.startNodeId)
            ? saved.startNodeId
            : restored.defaultStartNodeId;

        setSelectedPresetId(restored.id);
        setNodes(restored.nodes);
        setEdges(restored.edges);
        setStartNodeId(validStart);
        setPresetMotionNonce((n) => n + 1);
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
    if (activeNodes.length === 0) {
      setTrace(null);
      return;
    }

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
        const algoSwitched =
          prevTraceAlgoRef.current !== null && prevTraceAlgoRef.current !== data.algorithm;
        prevTraceAlgoRef.current = data.algorithm;

        const commitTrace = () => {
          setTrace(data);
          setTraceVersion((v) => v + 1);
          setStepIndex(0);
          setIsPlaying(false);
          setHoveredFocus(null);
          setErrorMsg(null);
        };

        if (
          algoSwitched &&
          document.visibilityState === "visible" &&
          typeof document.startViewTransition === "function" &&
          !prefersReducedMotion()
        ) {
          try {
            activeViewTransitionRef.current?.skipTransition?.();
            const vt = document.startViewTransition(() => {
              flushSync(commitTrace);
            });
            activeViewTransitionRef.current = vt;
            void vt.ready?.catch(() => {});
            void vt.updateCallbackDone?.catch(() => {});
            void vt.finished
              ?.catch(() => {})
              .finally(() => {
                if (activeViewTransitionRef.current === vt) {
                  activeViewTransitionRef.current = null;
                }
              });
            return;
          } catch {
            // Fall through to normal synchronous state update
          }
        }
        commitTrace();
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to compute MST trace.");
      }
    }

    void computeTrace();
    return () => controller.abort();
  }, [topologySignature, algorithm, startNodeId]);

  const totalSteps = trace?.steps.length ?? 0;
  const clampedStepIdx = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentStep = trace && totalSteps > 0 ? trace.steps[clampedStepIdx] : null;
  const prevStep = trace && clampedStepIdx > 0 ? trace.steps[clampedStepIdx - 1] : null;
  const displayedAlgorithm = trace?.algorithm ?? algorithm;

  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedPresetId) ?? null,
    [presets, selectedPresetId],
  );

  const hasCustomLayout = useMemo(() => {
    if (!activePreset) return false;
    const presetCoordMap = new Map(activePreset.nodes.map((n) => [n.id, n]));
    return nodes.some((n) => {
      const origin = presetCoordMap.get(n.id);
      return origin ? origin.x !== n.x || origin.y !== n.y : false;
    });
  }, [activePreset, nodes]);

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
          ? 860
          : step?.action === "decrease_key"
            ? 940
            : 700;
    const delayMs = Math.max(210, Math.round(baseDelay / speed));

    const timer = window.setTimeout(() => {
      captureInspectorFlipRef.current?.();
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
      captureInspectorFlipRef.current?.();
      setStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, stepIndex, totalSteps]);

  // Keyboard shortcuts for Space (play/pause) & Left/Right arrows outside form fields
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target;
      if (
        target instanceof Element &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA" ||
          target.closest("dialog") ||
          target.closest('[role="dialog"]') ||
          target.closest("[popover]"))
      ) {
        return;
      }
      if (e.key === " ") {
        if (target instanceof Element && (target.tagName === "BUTTON" || target.getAttribute("role") === "button")) {
          return;
        }
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        captureInspectorFlipRef.current?.();
        setStepIndex((prev) => Math.min(prev + 1, Math.max(0, totalSteps - 1)));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        captureInspectorFlipRef.current?.();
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
      setHoveredFocus(null);
      setPresetMotionNonce((n) => n + 1);
      writeSavedPreferences({ presetId: found.id, startNodeId: found.defaultStartNodeId });
    },
    [presets],
  );

  const handleRestoreLayout = useCallback(() => {
    if (!activePreset) return;
    const presetCoordMap = new Map(activePreset.nodes.map((n) => [n.id, n]));
    setNodes((prev) =>
      prev.map((n) => {
        const origin = presetCoordMap.get(n.id);
        return origin ? { ...n, x: origin.x, y: origin.y } : n;
      }),
    );
  }, [activePreset]);

  const handleStepBack = useCallback(() => {
    setIsPlaying(false);
    captureInspectorFlipRef.current?.();
    setStepIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleStepForward = useCallback(() => {
    setIsPlaying(false);
    captureInspectorFlipRef.current?.();
    setStepIndex((prev) => Math.min(Math.max(0, totalSteps - 1), prev + 1));
  }, [totalSteps]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    captureInspectorFlipRef.current?.();
    setStepIndex(0);
  }, []);

  const handleScrubStep = useCallback(
    (nextIdx: number) => {
      setIsPlaying(false);
      captureInspectorFlipRef.current?.();
      setStepIndex(Math.max(0, Math.min(Math.max(0, totalSteps - 1), nextIdx)));
    },
    [totalSteps],
  );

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

  const handleOpenFinale = useCallback(() => {
    setIsPlaying(false);
    setIsRemoteOpen(false);
    setIsFinaleMounted(true);
    setIsFinaleOpen(true);
  }, []);

  const handleCloseFinale = useCallback(() => {
    if (!finaleChunkReady) {
      setIsFinaleMounted(false);
    }
    setIsFinaleOpen(false);
  }, []);

  const handleFinaleExited = useCallback(() => {
    setIsFinaleMounted(false);
  }, []);

  const handleRemoteCommand = useCallback(
    (action: RemoteCommandAction, payload: Record<string, unknown>) => {
      switch (action) {
        case "toggle_play":
          handleTogglePlay();
          break;
        case "play":
          if (totalSteps === 0) break;
          if (clampedStepIdx >= totalSteps - 1) {
            captureInspectorFlipRef.current?.();
            setStepIndex(0);
          }
          setIsPlaying(true);
          break;
        case "pause":
          setIsPlaying(false);
          break;
        case "step_back":
          handleStepBack();
          break;
        case "step_forward":
          handleStepForward();
          break;
        case "reset":
          handleReset();
          break;
        case "jump_end":
          if (totalSteps === 0) break;
          setIsPlaying(false);
          captureInspectorFlipRef.current?.();
          setStepIndex(Math.max(0, totalSteps - 1));
          break;
        case "scrub": {
          const next = Number(payload.stepIndex);
          if (Number.isFinite(next)) {
            handleScrubStep(Math.round(next));
          }
          break;
        }
        case "set_speed": {
          const raw = Number(payload.speed);
          if (Number.isFinite(raw)) {
            const clamped = Math.max(0.5, Math.min(2.5, Math.round(raw * 4) / 4));
            setSpeed(clamped);
            writeSavedPreferences({ speed: clamped });
          }
          break;
        }
        case "set_algorithm": {
          const algo = payload.algorithm;
          if (algo === "prims" || algo === "kruskals") {
            setAlgorithm(algo);
            setIsPlaying(false);
            setStepIndex(0);
            setHoveredFocus(null);
            writeSavedPreferences({ algorithm: algo });
          }
          break;
        }
        case "set_preset": {
          const presetId = String(payload.presetId ?? "");
          if (presetId) handlePresetChange(presetId);
          break;
        }
        case "set_start_node": {
          const nid = String(payload.nodeId ?? "");
          if (nid && nodesRef.current.some((n) => n.id === nid)) {
            setStartNodeId(nid);
            setIsPlaying(false);
            setStepIndex(0);
            writeSavedPreferences({ startNodeId: nid });
          }
          break;
        }
        case "set_canvas_mode": {
          const nextMode = payload.mode;
          if (
            nextMode === "select" ||
            nextMode === "set-start" ||
            nextMode === "add-node" ||
            nextMode === "connect"
          ) {
            if (nextMode === "set-start" && algorithm !== "prims") break;
            setMode(nextMode);
          }
          break;
        }
        case "restore_layout":
          handleRestoreLayout();
          break;
        case "hover_focus": {
          const focus = payload.focus as HoverFocus | null | undefined;
          if (!focus) {
            setHoveredFocus(null);
          } else if (Array.isArray(focus.edgeIds) && Array.isArray(focus.nodeIds)) {
            setHoveredFocus({
              edgeIds: focus.edgeIds.map(String),
              nodeIds: focus.nodeIds.map(String),
            });
          }
          break;
        }
        case "add_hub": {
          const rawX = Number(payload.x);
          const rawY = Number(payload.y);
          const coords =
            Number.isFinite(rawX) && Number.isFinite(rawY)
              ? { x: Math.round(rawX), y: Math.round(rawY) }
              : findOpenHubCoordinates(nodesRef.current);
          const customLabel = typeof payload.label === "string" ? payload.label.trim() : "";
          setSelectedPresetId("custom");
          setNodes((prev) => {
            const id = nextNodeId(prev);
            return [...prev, { id, label: customLabel || `Hub ${id}`, x: coords.x, y: coords.y }];
          });
          break;
        }
        case "rename_hub": {
          const nodeId = String(payload.nodeId ?? "");
          const label = typeof payload.label === "string" ? payload.label.trim() : "";
          if (nodeId && label && nodesRef.current.some((n) => n.id === nodeId)) {
            handleRenameNode(nodeId, label);
          }
          break;
        }
        case "delete_hub": {
          const nodeId = String(payload.nodeId ?? "");
          if (
            nodeId &&
            nodesRef.current.length > 2 &&
            nodesRef.current.some((n) => n.id === nodeId)
          ) {
            handleDeleteNode(nodeId);
          }
          break;
        }
        case "upsert_edge": {
          const u = String(payload.u ?? "");
          const v = String(payload.v ?? "");
          const weight = Number(payload.weight);
          if (
            u &&
            v &&
            u !== v &&
            Number.isFinite(weight) &&
            weight > 0 &&
            nodesRef.current.some((n) => n.id === u) &&
            nodesRef.current.some((n) => n.id === v)
          ) {
            handleUpsertEdge(u, v, weight);
          }
          break;
        }
        case "update_edge_weight": {
          const edgeId = String(payload.edgeId ?? "");
          const weight = Number(payload.weight);
          if (
            edgeId &&
            Number.isFinite(weight) &&
            weight > 0 &&
            edgesRef.current.some((e) => e.id === edgeId)
          ) {
            handleUpdateEdgeWeight(edgeId, weight);
          }
          break;
        }
        case "delete_edge": {
          const edgeId = String(payload.edgeId ?? "");
          if (edgeId && edgesRef.current.some((e) => e.id === edgeId)) {
            handleDeleteEdge(edgeId);
          }
          break;
        }
        case "open_finale":
          handleOpenFinale();
          break;
        case "close_finale":
          handleCloseFinale();
          break;
        case "replay_finale":
          setIsFinaleMounted(true);
          setIsFinaleOpen(true);
          setFinaleReplayNonce((prev) => prev + 1);
          break;
        case "pulse_finale":
          setFinalePulseNonce((prev) => prev + 1);
          break;
      }
    },
    [
      algorithm,
      clampedStepIdx,
      handleCloseFinale,
      handleDeleteEdge,
      handleDeleteNode,
      handleOpenFinale,
      handlePresetChange,
      handleRenameNode,
      handleReset,
      handleRestoreLayout,
      handleScrubStep,
      handleStepBack,
      handleStepForward,
      handleTogglePlay,
      handleUpdateEdgeWeight,
      handleUpsertEdge,
      totalSteps,
    ],
  );

  const remoteHost = useRemoteHost({
    presets,
    selectedPresetId,
    algorithm: displayedAlgorithm,
    startNodeId,
    nodes,
    edges,
    trace,
    traceVersion,
    currentStep,
    stepIndex: clampedStepIdx,
    isPlaying,
    speed,
    mode,
    hasCustomLayout,
    hoveredFocus,
    errorMsg,
    finaleOpen: isFinaleOpen,
    finalePulseNonce,
    onRemoteCommand: handleRemoteCommand,
  });

  return (
    <div className={`app-shell${isFinaleOpen ? " is-finale-active" : ""}`}>
      <a href="#main-workspace" className="skip-link visually-hidden">
        Skip to graph workspace
      </a>

      <TopBar
        algorithm={algorithm}
        onAlgorithmChange={(algo) => {
          setAlgorithm(algo);
          setIsPlaying(false);
          setStepIndex(0);
          setHoveredFocus(null);
          writeSavedPreferences({ algorithm: algo });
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
          writeSavedPreferences({ startNodeId: nid });
        }}
        showRemoteButton={remoteHost.isLocalHostOrigin}
        remoteCount={remoteHost.remoteCount}
        onOpenRemoteDialog={() => {
          setIsRemoteOpen(true);
          void remoteHost.refreshInfo();
        }}
        onPreloadFinale={preloadFinaleOverlay}
        onOpenFinale={handleOpenFinale}
      />

      <RemotePairDialog
        open={isRemoteOpen}
        onClose={() => setIsRemoteOpen(false)}
        remoteInfo={remoteHost.remoteInfo}
        remoteCount={remoteHost.remoteCount}
        hostWsConnected={remoteHost.hostWsConnected}
        selectedIp={remoteHost.selectedIp}
        isLoading={remoteHost.isLoadingInfo}
        errorMsg={remoteHost.infoError}
        onSelectIp={(ip) => {
          void remoteHost.refreshInfo(ip);
        }}
        onRefresh={() => {
          void remoteHost.refreshInfo();
        }}
        onRegeneratePin={() => {
          void remoteHost.regeneratePin();
        }}
      />

      {errorMsg ? (
        <div className="error-banner" role="alert">
          {errorMsg}
        </div>
      ) : null}

      <div className="workspace-grid">
        <main id="main-workspace" className="canvas-column" tabIndex={-1}>
          <GraphCanvas
            nodes={nodes}
            edges={edges}
            algorithm={algorithm}
            startNodeId={startNodeId}
            isConnectedGraph={trace?.isConnected ?? true}
            currentStep={currentStep}
            prevStep={prevStep}
            speed={speed}
            presetMotionNonce={presetMotionNonce}
            hasCustomLayout={hasCustomLayout}
            mode={mode}
            hoveredFocus={hoveredFocus}
            onHoverFocus={setHoveredFocus}
            onModeChange={setMode}
            onSelectStartNode={(nid) => {
              setStartNodeId(nid);
              setIsPlaying(false);
              setStepIndex(0);
              writeSavedPreferences({ startNodeId: nid });
            }}
            onAddNode={handleAddNode}
            onMoveNode={handleMoveNode}
            onRenameNode={handleRenameNode}
            onDeleteNode={handleDeleteNode}
            onUpsertEdge={handleUpsertEdge}
            onUpdateEdgeWeight={handleUpdateEdgeWeight}
            onDeleteEdge={handleDeleteEdge}
            onRestoreLayout={handleRestoreLayout}
          />

          <PlaybackBar
            steps={trace?.steps ?? []}
            currentStep={currentStep}
            totalSteps={totalSteps}
            stepIndex={clampedStepIdx}
            isPlaying={isPlaying}
            speed={speed}
            onTogglePlay={handleTogglePlay}
            onStepBack={handleStepBack}
            onStepForward={handleStepForward}
            onReset={handleReset}
            onSpeedChange={(nextSpeed) => {
              setSpeed(nextSpeed);
              writeSavedPreferences({ speed: nextSpeed });
            }}
            onScrubStep={handleScrubStep}
          />
        </main>

        <InspectorPanel
          algorithm={displayedAlgorithm}
          nodes={nodes}
          trace={trace}
          currentStep={currentStep}
          speed={speed}
          hoveredFocus={hoveredFocus}
          onHoverFocus={setHoveredFocus}
          registerFlipCapture={registerFlipCapture}
        />
      </div>

      <Suspense fallback={isFinaleMounted ? <div className="finale-suspense-veil" aria-hidden="true" /> : null}>
        {isFinaleMounted ? (
          <FinaleOverlay
            open={isFinaleOpen}
            nodes={nodes}
            edges={edges}
            mstEdgeIds={trace?.mstEdgeIds ?? []}
            algorithm={displayedAlgorithm}
            startNodeId={startNodeId}
            originalWeight={trace?.originalWeight ?? edges.reduce((acc, edge) => acc + edge.weight, 0)}
            mstWeight={trace?.mstWeight ?? 0}
            savingsPct={trace?.savingsPct ?? 0}
            isConnected={trace?.isConnected ?? true}
            componentCount={trace?.componentCount ?? 1}
            presetName={activePreset?.name ?? "Custom Grid"}
            externalReplayNonce={finaleReplayNonce}
            externalPulseNonce={finalePulseNonce}
            onRequestClose={handleCloseFinale}
            onExited={handleFinaleExited}
          />
        ) : null}
      </Suspense>
    </div>
  );
}

export default App;
