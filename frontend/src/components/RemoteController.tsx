import type { CSSProperties, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildDsuClusterColorMap, formatWeight } from "../lib/clusterColors";
import { AlgorithmId, CanvasMode, HoverFocus } from "../types/mst";
import {
  RemoteCommandAction,
  RemoteStateSync,
  RemoteTopologySync,
} from "../types/remote";
import {
  FinaleIcon,
  GridBrandIcon,
  JumpEndIcon,
  PlayPauseMorphIcon,
  ResetIcon,
  StateCheckIcon,
  StateCrossIcon,
  StatePulseIcon,
  StepBackIcon,
  StepForwardIcon,
  WifiIcon,
} from "./Icons";

type RemoteTab = "present" | "spotlight" | "edit";

const REMOTE_PIN_KEY = "gridspan.remote.pin.v1";

function readInitialPin(): string {
  if (typeof window === "undefined") return "";
  const urlPin = new URLSearchParams(window.location.search).get("pin");
  if (urlPin && /^\d{4}$/.test(urlPin.trim())) {
    const clean = urlPin.trim();
    try {
      window.sessionStorage.setItem(REMOTE_PIN_KEY, clean);
    } catch {
      // Ignore storage failures
    }
    return clean;
  }
  try {
    const saved = window.sessionStorage.getItem(REMOTE_PIN_KEY);
    if (saved && /^\d{4}$/.test(saved)) return saved;
  } catch {
    // Ignore storage failures
  }
  return "";
}

export function RemoteController() {
  const [pin, setPin] = useState<string>(() => readInitialPin());
  const [pinDraft, setPinDraft] = useState<string>(() => readInitialPin());
  const [authError, setAuthError] = useState<string | null>(null);

  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">(
    () => (readInitialPin() ? "connecting" : "disconnected"),
  );
  const [hostConnected, setHostConnected] = useState<boolean>(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [hapticsOn, setHapticsOn] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<RemoteTab>("present");

  const [topology, setTopology] = useState<RemoteTopologySync | null>(null);
  const [liveState, setLiveState] = useState<RemoteStateSync | null>(null);

  // Optimistic local UI state for instantaneous zero-lag mobile touch response
  const [optStepIndex, setOptStepIndex] = useState<number>(0);
  const [optPlaying, setOptPlaying] = useState<boolean>(false);
  const [optSpeed, setOptSpeed] = useState<number>(1);
  const optimisticGuardRef = useRef<number>(0);

  // Edit Grid tab state
  const [selectedEditEdgeId, setSelectedEditEdgeId] = useState<string>("");
  const [editWeightInput, setEditWeightInput] = useState<string>("5");
  const [linkFromId, setLinkFromId] = useState<string>("");
  const [linkToId, setLinkToId] = useState<string>("");
  const [linkWeightInput, setLinkWeightInput] = useState<string>("6");
  const [newHubLabel, setNewHubLabel] = useState<string>("");
  const [selectedHubId, setSelectedHubId] = useState<string>("");
  const [hubLabelInput, setHubLabelInput] = useState<string>("");
  const [editFeedback, setEditFeedback] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingCmdTimesRef = useRef<Map<string, number>>(new Map());
  const scrubTimerRef = useRef<number | null>(null);
  const pendingScrubIdxRef = useRef<number | null>(null);
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);
  const lastTraceVersionRef = useRef<number>(-1);

  useEffect(() => {
    document.title = "GridSpan Remote — Wi-Fi Presenter";
  }, []);

  // Keep screen awake during live presentation where Screen Wake Lock API is supported
  useEffect(() => {
    let active = true;
    async function requestWakeLock() {
      if (!active || !("wakeLock" in navigator) || document.visibilityState !== "visible") {
        return;
      }
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (!active) {
          await sentinel.release();
          return;
        }
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener("release", () => {
          setWakeLockActive(false);
        });
      } catch {
        setWakeLockActive(false);
      }
    }

    void requestWakeLock();
    const onVisChange = () => {
      if (document.visibilityState === "visible") {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisChange);
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release();
        wakeLockSentinelRef.current = null;
      }
    };
  }, []);

  const triggerHaptic = useCallback(
    (pattern: number | number[] = 10) => {
      if (!hapticsOn || typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
        return;
      }
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore browser vibration policies
      }
    },
    [hapticsOn],
  );

  // Persistent auto-reconnecting WebSocket to FastAPI relay
  useEffect(() => {
    if (!pin || !/^\d{4}$/.test(pin)) {
      setWsStatus("disconnected");
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;

    function connect() {
      if (cancelled) return;
      setWsStatus("connecting");
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${wsProto}//${window.location.host}/ws/remote?role=remote&pin=${encodeURIComponent(pin)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        attempt = 0;
        setAuthError(null);
        setWsStatus("connected");
        ws.send(JSON.stringify({ type: "ping", ts: performance.now() }));
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping", ts: performance.now() }));
          }
        }, 5000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          const msgType = msg.type;
          if (msgType === "auth_error") {
            setAuthError(String(msg.detail ?? "Invalid 4-digit pairing PIN."));
            setPin("");
            setWsStatus("disconnected");
            try {
              window.sessionStorage.removeItem(REMOTE_PIN_KEY);
            } catch {
              // Ignore
            }
            return;
          }
          if (msgType === "remote_ready" || msgType === "host_status") {
            setHostConnected(Boolean(msg.hostConnected));
            return;
          }
          if (msgType === "pong") {
            setHostConnected(Boolean(msg.hostConnected ?? true));
            const sentTs = Number(msg.ts);
            if (Number.isFinite(sentTs)) {
              setLatencyMs(Math.max(1, Math.round(performance.now() - sentTs)));
            }
            return;
          }
          if (msgType === "ack") {
            const cmdId = typeof msg.cmdId === "string" ? msg.cmdId : "";
            const started = pendingCmdTimesRef.current.get(cmdId);
            if (started !== undefined) {
              pendingCmdTimesRef.current.delete(cmdId);
              setLatencyMs(Math.max(1, Math.round(performance.now() - started)));
            }
            return;
          }
          if (msgType === "topology_sync") {
            const topo = msg as unknown as RemoteTopologySync;
            setTopology(topo);
            setHostConnected(true);
            if (topo.traceVersion !== lastTraceVersionRef.current) {
              lastTraceVersionRef.current = topo.traceVersion;
              setOptStepIndex(0);
              setOptPlaying(false);
            }
            return;
          }
          if (msgType === "state_sync") {
            const state = msg as unknown as RemoteStateSync;
            setLiveState(state);
            setHostConnected(true);
            if (performance.now() > optimisticGuardRef.current) {
              setOptStepIndex(state.stepIndex);
              setOptPlaying(state.isPlaying);
              setOptSpeed(state.speed);
            }
          }
        } catch {
          // Ignore malformed relay packets
        }
      };

      ws.onclose = (ev) => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setWsStatus("disconnected");
        if (!cancelled && ev.code !== 4401 && ev.code !== 4402) {
          const delay = Math.min(3500, 250 * Math.pow(1.6, attempt));
          attempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [pin]);

  const sendCmd = useCallback(
    (action: RemoteCommandAction, payload: Record<string, unknown> = {}) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      const cmdId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      pendingCmdTimesRef.current.set(cmdId, performance.now());
      if (pendingCmdTimesRef.current.size > 30) {
        const firstKey = pendingCmdTimesRef.current.keys().next().value;
        if (firstKey) pendingCmdTimesRef.current.delete(firstKey);
      }
      ws.send(JSON.stringify({ type: "cmd", cmdId, action, payload }));
      return true;
    },
    [],
  );

  // Derived synchronized data
  const nodes = useMemo(() => topology?.nodes ?? [], [topology?.nodes]);
  const edges = useMemo(() => topology?.edges ?? [], [topology?.edges]);
  const presets = useMemo(() => topology?.presets ?? [], [topology?.presets]);
  const steps = useMemo(() => topology?.steps ?? [], [topology?.steps]);
  const totalSteps = steps.length;

  const activeStepIdx = Math.min(optStepIndex, Math.max(0, totalSteps - 1));
  const currentStep = totalSteps > 0 ? steps[activeStepIdx] : null;
  const activeAlgorithm: AlgorithmId = liveState?.algorithm ?? topology?.algorithm ?? "prims";
  const activePresetId = liveState?.selectedPresetId ?? topology?.selectedPresetId ?? "";
  const activeStartNodeId = liveState?.startNodeId ?? topology?.startNodeId ?? "";
  const activeMode: CanvasMode = liveState?.mode ?? "select";
  const hasCustomLayout = liveState?.hasCustomLayout ?? false;
  const hoveredFocus: HoverFocus | null = liveState?.hoveredFocus ?? null;

  const dsuColorMap = useMemo(
    () => buildDsuClusterColorMap(liveState?.components ?? []),
    [liveState?.components],
  );

  // Keep Edit Grid selectors initialized cleanly when nodes/edges change
  useEffect(() => {
    if (edges.length > 0 && !edges.some((e) => e.id === selectedEditEdgeId)) {
      const first = edges[0];
      setSelectedEditEdgeId(first.id);
      setEditWeightInput(formatWeight(first.weight));
    }
  }, [edges, selectedEditEdgeId]);

  useEffect(() => {
    if (nodes.length >= 2) {
      if (!nodes.some((n) => n.id === linkFromId)) {
        setLinkFromId(nodes[0].id);
      }
      if (!nodes.some((n) => n.id === linkToId) || linkToId === linkFromId) {
        const alt = nodes.find((n) => n.id !== (linkFromId || nodes[0].id)) ?? nodes[1];
        setLinkToId(alt.id);
      }
    }
    if (nodes.length > 0 && !nodes.some((n) => n.id === selectedHubId)) {
      setSelectedHubId(nodes[0].id);
      setHubLabelInput(nodes[0].label);
    }
  }, [nodes, linkFromId, linkToId, selectedHubId]);

  // Transport handlers with optimistic feedback + zero-delay dispatch
  function handleTogglePlay() {
    if (totalSteps === 0) return;
    optimisticGuardRef.current = performance.now() + 140;
    if (!optPlaying && activeStepIdx >= totalSteps - 1) {
      setOptStepIndex(0);
    }
    setOptPlaying((p) => !p);
    triggerHaptic(14);
    sendCmd("toggle_play");
  }

  function handleStepBack() {
    if (activeStepIdx <= 0) return;
    optimisticGuardRef.current = performance.now() + 120;
    setOptPlaying(false);
    setOptStepIndex((idx) => Math.max(0, idx - 1));
    triggerHaptic(8);
    sendCmd("step_back");
  }

  function handleStepForward() {
    if (activeStepIdx >= totalSteps - 1) return;
    optimisticGuardRef.current = performance.now() + 120;
    setOptPlaying(false);
    setOptStepIndex((idx) => Math.min(Math.max(0, totalSteps - 1), idx + 1));
    triggerHaptic(8);
    sendCmd("step_forward");
  }

  function handleReset() {
    optimisticGuardRef.current = performance.now() + 140;
    setOptPlaying(false);
    setOptStepIndex(0);
    triggerHaptic(12);
    sendCmd("reset");
  }

  function handleJumpEnd() {
    if (totalSteps === 0) return;
    optimisticGuardRef.current = performance.now() + 140;
    setOptPlaying(false);
    setOptStepIndex(totalSteps - 1);
    triggerHaptic([12, 30, 12]);
    sendCmd("jump_end");
  }

  function handleScrub(nextIdx: number) {
    const clamped = Math.max(0, Math.min(Math.max(0, totalSteps - 1), nextIdx));
    optimisticGuardRef.current = performance.now() + 180;
    setOptPlaying(false);
    setOptStepIndex(clamped);
    pendingScrubIdxRef.current = clamped;

    if (scrubTimerRef.current === null) {
      scrubTimerRef.current = window.setTimeout(() => {
        scrubTimerRef.current = null;
        if (pendingScrubIdxRef.current !== null) {
          sendCmd("scrub", { stepIndex: pendingScrubIdxRef.current });
          pendingScrubIdxRef.current = null;
        }
      }, 24);
    }
  }

  function handleSpeedChange(nextSpeed: number) {
    const clamped = Math.max(0.5, Math.min(2.5, Math.round(nextSpeed * 4) / 4));
    optimisticGuardRef.current = performance.now() + 140;
    setOptSpeed(clamped);
    triggerHaptic(8);
    sendCmd("set_speed", { speed: clamped });
  }

  function handlePinSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = pinDraft.replace(/\D/g, "").slice(0, 4);
    if (cleaned.length !== 4) {
      setAuthError("Enter the 4-digit PIN shown on the laptop screen.");
      return;
    }
    try {
      window.sessionStorage.setItem(REMOTE_PIN_KEY, cleaned);
    } catch {
      // Ignore
    }
    setAuthError(null);
    setPin(cleaned);
  }

  function handleDisconnect() {
    try {
      window.sessionStorage.removeItem(REMOTE_PIN_KEY);
    } catch {
      // Ignore
    }
    wsRef.current?.close();
    setPin("");
    setPinDraft("");
    setTopology(null);
    setLiveState(null);
  }

  // Spotlight helper (toggles spotlight cleanly on tap)
  function toggleSpotlight(focus: HoverFocus) {
    const sameEdge =
      hoveredFocus &&
      focus.edgeIds.length === hoveredFocus.edgeIds.length &&
      focus.edgeIds.every((id, i) => id === hoveredFocus.edgeIds[i]) &&
      focus.nodeIds.length === hoveredFocus.nodeIds.length &&
      focus.nodeIds.every((id, i) => id === hoveredFocus.nodeIds[i]);
    triggerHaptic(8);
    sendCmd("hover_focus", { focus: sameEdge ? null : focus });
  }

  // Edit handlers
  function handleApplyEdgeWeight() {
    const parsed = Number(editWeightInput);
    if (!selectedEditEdgeId || !Number.isFinite(parsed) || parsed <= 0) {
      setEditFeedback("Enter a positive cost (> 0).");
      return;
    }
    triggerHaptic(12);
    sendCmd("update_edge_weight", { edgeId: selectedEditEdgeId, weight: parsed });
    setEditFeedback("Updated conduit cost.");
  }

  function handleRemoveEdge() {
    if (!selectedEditEdgeId) return;
    triggerHaptic(14);
    sendCmd("delete_edge", { edgeId: selectedEditEdgeId });
    setEditFeedback("Removed conduit link.");
  }

  function handleUpsertLink() {
    const parsed = Number(linkWeightInput);
    if (!linkFromId || !linkToId || linkFromId === linkToId) {
      setEditFeedback("Choose two distinct hubs to link.");
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setEditFeedback("Link cost must be greater than 0.");
      return;
    }
    triggerHaptic(12);
    sendCmd("upsert_edge", { u: linkFromId, v: linkToId, weight: parsed });
    setEditFeedback(`Applied link ${linkFromId}–${linkToId} (cost ${formatWeight(parsed)}).`);
  }

  function handleAddHubFromRemote() {
    triggerHaptic(12);
    sendCmd("add_hub", { label: newHubLabel.trim() });
    setNewHubLabel("");
    setEditFeedback("Added new hub to grid.");
  }

  function handleRenameHubFromRemote() {
    const trimmed = hubLabelInput.trim();
    if (!selectedHubId || !trimmed) {
      setEditFeedback("Hub name cannot be empty.");
      return;
    }
    triggerHaptic(12);
    sendCmd("rename_hub", { nodeId: selectedHubId, label: trimmed });
    setEditFeedback(`Renamed Hub ${selectedHubId}.`);
  }

  function handleDeleteHubFromRemote() {
    if (!selectedHubId || nodes.length <= 2) return;
    triggerHaptic(16);
    sendCmd("delete_hub", { nodeId: selectedHubId });
    setEditFeedback(`Deleted Hub ${selectedHubId}.`);
  }

  // Computed telemetry for Mirror Card
  const isComplete = currentStep?.action === "complete";
  const atStart = activeStepIdx <= 0;
  const atEnd = totalSteps === 0 || activeStepIdx >= totalSteps - 1;
  const isReplay = !optPlaying && atEnd && totalSteps > 0;
  const displayedMst = isComplete
    ? (topology?.mstWeight ?? 0)
    : (currentStep?.mstWeightSoFar ?? 0);
  const maxStepIndex = Math.max(1, totalSteps - 1);
  const fillWidth = totalSteps > 1
    ? `calc(0.5rem + (100% - 1rem) * ${activeStepIdx / maxStepIndex})`
    : "0%";
  const speedProgress = `${((optSpeed - 0.5) / 2.0) * 100}%`;

  const selectedEdgeObj = edges.find((e) => e.id === selectedEditEdgeId) ?? null;

  let captionStateClass = "";
  if (currentStep) {
    if (currentStep.action === "complete" || currentStep.action === "accept") {
      captionStateClass = "is-complete";
    } else if (currentStep.action === "reject") {
      captionStateClass = "is-reject";
    } else if (
      currentStep.action === "consider" ||
      currentStep.action === "relax" ||
      currentStep.action === "decrease_key"
    ) {
      captionStateClass = "is-active";
    }
  }

  // Pairing Gate when no valid 4-digit PIN is active
  if (!pin) {
    return (
      <div className="remote-shell remote-shell--pair">
        <header className="remote-topbar">
          <div className="remote-brand">
            <span className="brand-mark">
              <GridBrandIcon />
            </span>
            <div>
              <h1 className="remote-title" translate="no">
                GridSpan Remote
              </h1>
              <p className="remote-subtitle">Same-Wi-Fi Live Presenter Console</p>
            </div>
          </div>
        </header>

        <main className="remote-pair-gate">
          <form className="remote-pin-form" onSubmit={handlePinSubmit}>
            <div className="remote-pin-icon" aria-hidden="true">
              <WifiIcon />
            </div>
            <h2 className="remote-gate-heading">Pair with Presenter Laptop</h2>
            <p className="remote-gate-copy">
              Click <strong>Remote</strong> in the top bar on your laptop and enter the 4-digit PIN,
              or scan its QR code with your phone camera.
            </p>

            <label className="visually-hidden" htmlFor="remote-pin-input">
              4-digit pairing PIN
            </label>
            <input
              id="remote-pin-input"
              className="remote-pin-input tabular"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="one-time-code"
              placeholder="0000"
              value={pinDraft}
              autoFocus
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                setPinDraft(digits);
                if (digits.length === 4) {
                  try {
                    window.sessionStorage.setItem(REMOTE_PIN_KEY, digits);
                  } catch {
                    // Ignore
                  }
                  setAuthError(null);
                  setPin(digits);
                }
              }}
            />

            {authError ? <p className="remote-gate-error">{authError}</p> : null}

            <button type="submit" className="remote-hero-btn">
              Connect Now
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="remote-shell">
      <header className="remote-topbar">
        <div className="remote-brand">
          <span className="brand-mark">
            <GridBrandIcon />
          </span>
          <div>
            <h1 className="remote-title" translate="no">
              GridSpan Remote
            </h1>
            <p className="remote-subtitle">
              {topology
                ? `${activeAlgorithm === "prims" ? "Prim's" : "Kruskal's"} · ${
                    presets.find((p) => p.id === activePresetId)?.name ?? "Custom Grid"
                  }`
                : "Syncing with laptop…"}
            </p>
          </div>
        </div>

        <div className="remote-top-badges">
          <span
            className={`remote-link-pill tabular ${
              wsStatus === "connected" && hostConnected
                ? "is-live"
                : wsStatus === "connecting"
                  ? "is-warn"
                  : "is-off"
            }`}
          >
            <span className="remote-conn-dot" aria-hidden="true" />
            {wsStatus === "connected" && hostConnected
              ? `Live${latencyMs !== null ? ` · ${latencyMs}ms` : ""}`
              : wsStatus === "connected"
                ? "Host offline"
                : wsStatus === "connecting"
                  ? "Linking…"
                  : "Reconnecting"}
          </span>

          {wakeLockActive ? (
            <span className="remote-mini-badge" title="Screen Wake Lock active">
              Awake
            </span>
          ) : null}

          <button
            type="button"
            className={`remote-mini-btn${hapticsOn ? " is-on" : ""}`}
            onClick={() => setHapticsOn((v) => !v)}
            aria-pressed={hapticsOn}
            title="Toggle tactile vibration feedback"
          >
            Vibe
          </button>

          <button
            type="button"
            className="remote-mini-btn"
            onClick={handleDisconnect}
            title="Change PIN or disconnect"
          >
            PIN
          </button>
        </div>
      </header>

      {/* Live Mirror Telemetry Card */}
      <section className={`remote-mirror-card ${captionStateClass}`} aria-label="Live laptop screen state">
        <div className="remote-mirror-metrics">
          <div className="remote-metric">
            <span className="remote-metric-label">Original</span>
            <strong className="remote-metric-val tabular">
              {formatWeight(topology?.originalWeight ?? 0)}
            </strong>
          </div>
          <div className="remote-metric remote-metric--mst">
            <span className="remote-metric-label">
              {isComplete ? "Final MST" : "MST Live"}
            </span>
            <strong className="remote-metric-val tabular">{formatWeight(displayedMst)}</strong>
          </div>
          <div className="remote-metric">
            <span className="remote-metric-label">Savings</span>
            <strong className="remote-metric-val tabular">
              {topology ? `${topology.savingsPct}%` : "0%"}
            </strong>
          </div>
          <div className="remote-metric">
            <span className="remote-metric-label">Step</span>
            <strong className="remote-metric-val tabular">
              {totalSteps > 0 ? `${activeStepIdx + 1}/${totalSteps}` : "0/0"}
            </strong>
          </div>
        </div>

        <div className="remote-caption-box" role="status" aria-live="polite">
          {currentStep?.operationSummary ? (
            <code className="caption-op-chip tabular" translate="no">
              {currentStep.operationSummary}
            </code>
          ) : null}
          <p className="remote-caption-text">
            {currentStep
              ? currentStep.caption
              : "Waiting for GridSpan trace on your presenter laptop…"}
          </p>
        </div>

        {liveState?.errorMsg ? (
          <p className="remote-gate-error">{liveState.errorMsg}</p>
        ) : null}
      </section>

      {liveState?.finaleOpen ? (
        <section className="remote-finale-card" aria-label="3D Finale stage controls">
          <div className="remote-finale-head">
            <span className="remote-finale-badge">
              <FinaleIcon />
              <span>Finale Stage Live</span>
            </span>
          </div>
          <p className="remote-finale-copy">
            3D Living Fiber Spine is active on the main screen. Pulse ripples or replay the sequence from here.
          </p>
          <div className="remote-finale-actions">
            <button
              type="button"
              className="remote-finale-pulse-btn"
              onClick={() => {
                triggerHaptic([14, 24, 14]);
                sendCmd("pulse_finale");
              }}
            >
              <FinaleIcon />
              <span>Pulse 3D Spine</span>
            </button>
            <button
              type="button"
              className="remote-finale-replay-btn"
              onClick={() => {
                triggerHaptic(12);
                sendCmd("replay_finale");
              }}
            >
              <ResetIcon />
              <span>Replay Finale</span>
            </button>
            <button
              type="button"
              className="remote-finale-back-btn"
              onClick={() => {
                triggerHaptic(10);
                sendCmd("close_finale");
              }}
            >
              <span>Back to Grid</span>
            </button>
          </div>
        </section>
      ) : null}

      {/* Segmented Control Tabs */}
      <nav className="remote-tabs" role="tablist" aria-label="Remote control sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "present"}
          className={`remote-tab-btn${activeTab === "present" ? " is-active" : ""}`}
          onClick={() => {
            triggerHaptic(6);
            setActiveTab("present");
          }}
        >
          Present
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "spotlight"}
          className={`remote-tab-btn${activeTab === "spotlight" ? " is-active" : ""}`}
          onClick={() => {
            triggerHaptic(6);
            setActiveTab("spotlight");
          }}
        >
          Spotlight &amp; DS
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "edit"}
          className={`remote-tab-btn${activeTab === "edit" ? " is-active" : ""}`}
          onClick={() => {
            triggerHaptic(6);
            setActiveTab("edit");
          }}
        >
          Edit Grid
        </button>
      </nav>

      <main className="remote-body">
        {activeTab === "present" ? (
          <div className="remote-stack">
            {/* Primary Ergonomic Transport Deck */}
            <section className="remote-card" aria-label="Playback transport">
              <div className="remote-transport-grid">
                <button
                  type="button"
                  className="remote-hero-btn remote-transport-play"
                  onClick={handleTogglePlay}
                  disabled={totalSteps === 0}
                >
                  {isReplay ? <ResetIcon /> : <PlayPauseMorphIcon isPlaying={optPlaying} />}
                  <span>{optPlaying ? "Pause" : atEnd ? "Replay" : "Play"}</span>
                </button>

                <button
                  type="button"
                  className="remote-pad-btn"
                  onClick={handleStepBack}
                  disabled={atStart}
                >
                  <StepBackIcon />
                  <span>Back</span>
                </button>

                <button
                  type="button"
                  className="remote-pad-btn"
                  onClick={handleStepForward}
                  disabled={atEnd}
                >
                  <span>Forward</span>
                  <StepForwardIcon />
                </button>

                <button
                  type="button"
                  className="remote-pad-btn"
                  onClick={handleReset}
                  disabled={totalSteps === 0 || (atStart && !optPlaying)}
                >
                  <ResetIcon />
                  <span>Reset</span>
                </button>

                <button
                  type="button"
                  className="remote-pad-btn"
                  onClick={handleJumpEnd}
                  disabled={totalSteps === 0 || atEnd}
                >
                  <JumpEndIcon />
                  <span>End MST</span>
                </button>
              </div>

              {/* Touch Timeline Scrubber */}
              <div className="remote-scrubber-wrap">
                <div className="remote-section-row">
                  <span className="remote-card-label">Step Scrubber</span>
                  <span className="remote-mono-hint tabular">
                    {totalSteps > 0 ? `${activeStepIdx + 1} / ${totalSteps}` : "0 / 0"}
                  </span>
                </div>
                <div className="timeline-scrubber timeline-scrubber--touch">
                  <div className="timeline-track" aria-hidden="true">
                    <div
                      className={`timeline-fill${
                        currentStep?.action === "complete" ? " timeline-fill--complete" : ""
                      }`}
                      style={{ width: fillWidth }}
                    />
                    {totalSteps > 1 ? (
                      <div className="timeline-ticks">
                        {steps.map((s) => {
                          if (
                            s.action !== "accept" &&
                            s.action !== "decrease_key" &&
                            s.action !== "reject" &&
                            s.action !== "component_jump" &&
                            s.action !== "complete"
                          ) {
                            return null;
                          }
                          const pct = (s.index / maxStepIndex) * 100;
                          return (
                            <span
                              key={s.index}
                              className={`timeline-tick timeline-tick--${s.action}`}
                              style={{ left: `${pct}%` }}
                            />
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                  <input
                    className="timeline-range"
                    type="range"
                    min={0}
                    max={Math.max(0, totalSteps - 1)}
                    step={1}
                    value={totalSteps > 0 ? activeStepIdx : 0}
                    disabled={totalSteps <= 1}
                    aria-label="Remote algorithm timeline scrubber"
                    onChange={(e) => handleScrub(Number(e.target.value))}
                  />
                </div>
              </div>

              {/* Speed Presets + Fine Slider */}
              <div className="remote-speed-block">
                <div className="remote-section-row">
                  <span className="remote-card-label">Playback Speed</span>
                  <span className="remote-mono-hint tabular">
                    {optSpeed.toFixed(2).replace(/\.00$/, "")}x
                  </span>
                </div>
                <div className="remote-chip-row">
                  {[0.5, 0.75, 1, 1.5, 2, 2.5].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className={`remote-chip-btn tabular${optSpeed === sp ? " is-active" : ""}`}
                      onClick={() => handleSpeedChange(sp)}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
                <input
                  className="speed-slider remote-speed-slider"
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.25}
                  value={optSpeed}
                  style={{ "--slider-progress": speedProgress } as CSSProperties}
                  aria-label="Remote playback speed"
                  onChange={(e) => handleSpeedChange(Number(e.target.value))}
                />
              </div>
            </section>

            {/* Algorithm Switch */}
            <section className="remote-card" aria-label="Algorithm selector">
              <span className="remote-card-label">Algorithm</span>
              <div className="remote-algo-pair" role="group" aria-label="Select MST algorithm">
                <button
                  type="button"
                  className={`remote-seg-btn${activeAlgorithm === "prims" ? " is-active" : ""}`}
                  aria-pressed={activeAlgorithm === "prims"}
                  onClick={() => {
                    triggerHaptic(12);
                    sendCmd("set_algorithm", { algorithm: "prims" });
                  }}
                >
                  Prim&apos;s (Min-Heap)
                </button>
                <button
                  type="button"
                  className={`remote-seg-btn${activeAlgorithm === "kruskals" ? " is-active" : ""}`}
                  aria-pressed={activeAlgorithm === "kruskals"}
                  onClick={() => {
                    triggerHaptic(12);
                    sendCmd("set_algorithm", { algorithm: "kruskals" });
                  }}
                >
                  Kruskal&apos;s (Union-Find)
                </button>
              </div>
            </section>

            {/* Start Hub Picker (Prim's) */}
            {activeAlgorithm === "prims" && nodes.length > 0 ? (
              <section className="remote-card" aria-label="Prim's start hub">
                <div className="remote-section-row">
                  <span className="remote-card-label">Prim&apos;s Start Hub</span>
                  <span className="remote-mono-hint tabular">Active: {activeStartNodeId}</span>
                </div>
                <div className="remote-hub-grid">
                  {nodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className={`remote-hub-btn${node.id === activeStartNodeId ? " is-active" : ""}`}
                      onClick={() => {
                        triggerHaptic(12);
                        sendCmd("set_start_node", { nodeId: node.id });
                      }}
                    >
                      <strong className="tabular">{node.id}</strong>
                      <span>{node.label}</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Swipeable City Grid Presets */}
            <section className="remote-card" aria-label="City grid presets">
              <div className="remote-section-row">
                <span className="remote-card-label">City Grid Preset</span>
                {activePresetId === "custom" ? (
                  <span className="ds-tag">Custom Edited</span>
                ) : null}
              </div>
              <div className="remote-preset-scroller" role="region" aria-label="Preset topologies" tabIndex={0}>
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`remote-preset-card${
                      preset.id === activePresetId ? " is-active" : ""
                    }`}
                    onClick={() => {
                      triggerHaptic(12);
                      sendCmd("set_preset", { presetId: preset.id });
                    }}
                  >
                    <strong>{preset.name}</strong>
                    <span>{preset.subtitle}</span>
                    <em className="tabular">
                      {preset.isConnected ? "Connected" : `${preset.componentCount} clusters`} ·
                      Base {formatWeight(preset.originalWeight)}
                    </em>
                  </button>
                ))}
              </div>
            </section>

            {/* Closing 3D Finale Presentation Trigger */}
            <section className="remote-card" aria-label="Closing presentation">
              <div className="remote-section-row">
                <span className="remote-card-label">Closing Presentation</span>
                <span className="remote-mono-hint">3D Spine</span>
              </div>
              <button
                type="button"
                className="remote-end-btn"
                onClick={() => {
                  triggerHaptic([16, 20, 16]);
                  sendCmd(liveState?.finaleOpen ? "close_finale" : "open_finale");
                }}
              >
                <FinaleIcon />
                <span>
                  {liveState?.finaleOpen
                    ? "Exit 3D Finale · Return to Grid"
                    : "End Demo · Launch 3D Finale"}
                </span>
              </button>
            </section>
          </div>
        ) : activeTab === "spotlight" ? (
          <div className="remote-stack">
            <section className="remote-card">
              <div className="remote-section-row">
                <span className="remote-card-label">Canvas Laser Spotlight</span>
                {hoveredFocus ? (
                  <button
                    type="button"
                    className="btn-compact"
                    onClick={() => {
                      triggerHaptic(8);
                      sendCmd("hover_focus", { focus: null });
                    }}
                  >
                    Clear Spotlight
                  </button>
                ) : (
                  <span className="remote-mono-hint">Tap item to highlight on screen</span>
                )}
              </div>

              {activeAlgorithm === "prims" ? (
                <div className="remote-ds-block">
                  <p className="remote-subhead">
                    Indexed Binary Min-Heap ({liveState?.heap.length ?? 0} queued)
                  </p>
                  {liveState && liveState.heap.length > 0 ? (
                    <div className="remote-heap-list">
                      {liveState.heap.map((entry) => {
                        const isSpot = hoveredFocus?.nodeIds.includes(entry.nodeId) ?? false;
                        return (
                          <button
                            key={entry.nodeId}
                            type="button"
                            className={`remote-ds-row-btn tabular${isSpot ? " is-spot" : ""}`}
                            onClick={() =>
                              toggleSpotlight({
                                edgeIds: entry.edgeId ? [entry.edgeId] : [],
                                nodeIds: entry.parentId
                                  ? [entry.parentId, entry.nodeId]
                                  : [entry.nodeId],
                              })
                            }
                          >
                            <span className="remote-ds-idx">[{entry.index}]</span>
                            <strong>Hub {entry.nodeId}</strong>
                            <span>key {formatWeight(entry.priority)}</span>
                            <span className="remote-ds-via">
                              {entry.parentId ? `${entry.parentId} → ${entry.nodeId}` : "start"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="empty-ds-note">Min-Heap is empty at this step.</p>
                  )}
                </div>
              ) : (
                <div className="remote-ds-block">
                  <p className="remote-subhead">
                    Disjoint Set Components ({liveState?.components.length ?? 0} sets)
                  </p>
                  <div className="dsu-groups">
                    {(liveState?.components ?? []).map((group) => {
                      const swatch = dsuColorMap.get(group.root);
                      const isMerged = group.members.length > 1 && swatch !== undefined;
                      const isSpot = group.members.some((m) => hoveredFocus?.nodeIds.includes(m));
                      return (
                        <button
                          key={group.root}
                          type="button"
                          className={`dsu-group-pill tabular${isSpot ? " dsu-group-pill--hovered" : ""}`}
                          style={
                            isMerged
                              ? {
                                  backgroundColor: swatch.soft,
                                  borderColor: swatch.stroke,
                                  color: swatch.ink,
                                }
                              : undefined
                          }
                          onClick={() => toggleSpotlight({ edgeIds: [], nodeIds: group.members })}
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

                  <p className="remote-subhead">Sorted Edges (MergeSort)</p>
                  <div className="remote-edge-list">
                    {(liveState?.sortedEdges ?? []).map((row) => {
                      const isSpot = hoveredFocus?.edgeIds.includes(row.edgeId) ?? false;
                      return (
                        <button
                          key={row.edgeId}
                          type="button"
                          className={`remote-ds-row-btn tabular status-${row.status}${
                            isSpot ? " is-spot" : ""
                          }`}
                          onClick={() =>
                            toggleSpotlight({ edgeIds: [row.edgeId], nodeIds: [row.u, row.v] })
                          }
                        >
                          <span className="remote-ds-idx">#{row.rank}</span>
                          <strong>
                            {row.u} – {row.v}
                          </strong>
                          <span>cost {formatWeight(row.weight)}</span>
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
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Hub Spotlight Pad */}
            <section className="remote-card">
              <span className="remote-card-label">All Hubs (Tap to Spotlight)</span>
              <div className="remote-hub-grid">
                {nodes.map((node) => {
                  const isSpot = hoveredFocus?.nodeIds.includes(node.id) ?? false;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      className={`remote-hub-btn${isSpot ? " is-active" : ""}`}
                      onClick={() => toggleSpotlight({ edgeIds: [], nodeIds: [node.id] })}
                    >
                      <strong className="tabular">{node.id}</strong>
                      <span>{node.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div className="remote-stack">
            {/* Laptop Canvas Tool Mode */}
            <section className="remote-card">
              <div className="remote-section-row">
                <span className="remote-card-label">Laptop Canvas Tool</span>
                {hasCustomLayout ? (
                  <button
                    type="button"
                    className="btn-compact"
                    onClick={() => {
                      triggerHaptic(12);
                      sendCmd("restore_layout");
                      setEditFeedback("Restored preset hub coordinates.");
                    }}
                  >
                    Reset Layout
                  </button>
                ) : null}
              </div>
              <div className="remote-chip-row">
                {(
                  [
                    ["select", "Select"],
                    ...(activeAlgorithm === "prims" ? [["set-start", "Set Start"]] : []),
                    ["add-node", "Add Hub"],
                    ["connect", "Link Hubs"],
                  ] as Array<[CanvasMode, string]>
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    className={`remote-chip-btn${activeMode === m ? " is-active" : ""}`}
                    onClick={() => {
                      triggerHaptic(8);
                      sendCmd("set_canvas_mode", { mode: m });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {editFeedback ? <p className="remote-feedback-note">{editFeedback}</p> : null}
            </section>

            {/* Edit Existing Edge Cost */}
            <section className="remote-card">
              <span className="remote-card-label">Edit Existing Conduit Weight</span>
              {edges.length > 0 ? (
                <div className="remote-form-grid">
                  <label className="remote-field">
                    <span>Link</span>
                    <select
                      className="remote-select tabular"
                      value={selectedEditEdgeId}
                      onChange={(e) => {
                        const eid = e.target.value;
                        setSelectedEditEdgeId(eid);
                        const found = edges.find((ed) => ed.id === eid);
                        if (found) setEditWeightInput(formatWeight(found.weight));
                      }}
                    >
                      {edges.map((ed) => (
                        <option key={ed.id} value={ed.id}>
                          {ed.u} – {ed.v} (cost {formatWeight(ed.weight)})
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="remote-stepper-row">
                    <button
                      type="button"
                      className="remote-pad-btn"
                      onClick={() => {
                        const cur = Number(editWeightInput) || (selectedEdgeObj?.weight ?? 2);
                        const next = Math.max(1, cur - 1);
                        setEditWeightInput(String(next));
                        if (selectedEditEdgeId) {
                          triggerHaptic(10);
                          sendCmd("update_edge_weight", {
                            edgeId: selectedEditEdgeId,
                            weight: next,
                          });
                        }
                      }}
                    >
                      −1
                    </button>

                    <input
                      className="remote-num-input tabular"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      step="any"
                      aria-label="Conduit weight"
                      value={editWeightInput}
                      onChange={(e) => setEditWeightInput(e.target.value)}
                    />

                    <button
                      type="button"
                      className="remote-pad-btn"
                      onClick={() => {
                        const cur = Number(editWeightInput) || (selectedEdgeObj?.weight ?? 1);
                        const next = cur + 1;
                        setEditWeightInput(String(next));
                        if (selectedEditEdgeId) {
                          triggerHaptic(10);
                          sendCmd("update_edge_weight", {
                            edgeId: selectedEditEdgeId,
                            weight: next,
                          });
                        }
                      }}
                    >
                      +1
                    </button>
                  </div>

                  <div className="remote-action-pair">
                    <button
                      type="button"
                      className="remote-hero-btn"
                      onClick={handleApplyEdgeWeight}
                    >
                      Apply Cost
                    </button>
                    <button
                      type="button"
                      className="remote-danger-btn"
                      onClick={handleRemoveEdge}
                    >
                      Remove Link
                    </button>
                  </div>
                </div>
              ) : (
                <p className="empty-ds-note">No conduits on the grid yet.</p>
              )}
            </section>

            {/* Add / Update Link */}
            <section className="remote-card">
              <span className="remote-card-label">Add / Update Link Between Hubs</span>
              {nodes.length >= 2 ? (
                <div className="remote-form-grid">
                  <div className="remote-pair-inputs">
                    <label className="remote-field">
                      <span>From</span>
                      <select
                        className="remote-select tabular"
                        value={linkFromId}
                        onChange={(e) => setLinkFromId(e.target.value)}
                      >
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.id} — {n.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="remote-field">
                      <span>To</span>
                      <select
                        className="remote-select tabular"
                        value={linkToId}
                        onChange={(e) => setLinkToId(e.target.value)}
                      >
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.id} — {n.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="remote-action-pair">
                    <input
                      className="remote-num-input tabular"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      step="any"
                      aria-label="New link cost"
                      value={linkWeightInput}
                      onChange={(e) => setLinkWeightInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className="remote-hero-btn"
                      onClick={handleUpsertLink}
                    >
                      Add / Update Link
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Hub Management */}
            <section className="remote-card">
              <span className="remote-card-label">Manage Telecom Hubs</span>
              <div className="remote-form-grid">
                <div className="remote-action-pair">
                  <input
                    className="remote-text-input"
                    type="text"
                    placeholder="Optional hub name…"
                    value={newHubLabel}
                    onChange={(e) => setNewHubLabel(e.target.value)}
                  />
                  <button
                    type="button"
                    className="remote-pad-btn"
                    onClick={handleAddHubFromRemote}
                  >
                    + Add Hub
                  </button>
                </div>

                {nodes.length > 0 ? (
                  <>
                    <label className="remote-field">
                      <span>Select Hub</span>
                      <select
                        className="remote-select tabular"
                        value={selectedHubId}
                        onChange={(e) => {
                          const nid = e.target.value;
                          setSelectedHubId(nid);
                          const found = nodes.find((n) => n.id === nid);
                          if (found) setHubLabelInput(found.label);
                        }}
                      >
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.id} — {n.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="remote-action-pair">
                      <input
                        className="remote-text-input"
                        type="text"
                        aria-label="Selected hub name"
                        value={hubLabelInput}
                        onChange={(e) => setHubLabelInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="remote-pad-btn"
                        onClick={handleRenameHubFromRemote}
                      >
                        Rename
                      </button>
                      {nodes.length > 2 ? (
                        <button
                          type="button"
                          className="remote-danger-btn"
                          onClick={handleDeleteHubFromRemote}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
