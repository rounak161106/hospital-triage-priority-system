import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlgorithmId,
  CanvasMode,
  GraphEdge,
  GraphNode,
  HoverFocus,
  PresetGrid,
  RunTraceResponse,
  TraceStep,
} from "../types/mst";
import {
  RemoteCommandAction,
  RemoteInfoResponse,
  RemoteStateSync,
  RemoteTopologySync,
} from "../types/remote";

export interface UseRemoteHostOptions {
  presets: PresetGrid[];
  selectedPresetId: string;
  algorithm: AlgorithmId;
  startNodeId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  trace: RunTraceResponse | null;
  traceVersion: number;
  currentStep: TraceStep | null;
  stepIndex: number;
  isPlaying: boolean;
  speed: number;
  mode: CanvasMode;
  hasCustomLayout: boolean;
  hoveredFocus: HoverFocus | null;
  errorMsg: string | null;
  finaleOpen: boolean;
  finalePulseNonce: number;
  onRemoteCommand: (action: RemoteCommandAction, payload: Record<string, unknown>) => void;
}

export interface UseRemoteHostResult {
  isLocalHostOrigin: boolean;
  remoteInfo: RemoteInfoResponse | null;
  hostWsConnected: boolean;
  remoteCount: number;
  selectedIp: string | null;
  isLoadingInfo: boolean;
  infoError: string | null;
  refreshInfo: (ipOverride?: string) => Promise<void>;
  regeneratePin: () => Promise<void>;
}

function isLoopbackHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
}

export function useRemoteHost(options: UseRemoteHostOptions): UseRemoteHostResult {
  const {
    presets,
    selectedPresetId,
    algorithm,
    startNodeId,
    nodes,
    edges,
    trace,
    traceVersion,
    currentStep,
    stepIndex,
    isPlaying,
    speed,
    mode,
    hasCustomLayout,
    hoveredFocus,
    errorMsg,
    finaleOpen,
    finalePulseNonce,
    onRemoteCommand,
  } = options;
  const isLocal = isLoopbackHost();
  const [remoteInfo, setRemoteInfo] = useState<RemoteInfoResponse | null>(null);
  const [selectedIp, setSelectedIp] = useState<string | null>(null);
  const [hostWsConnected, setHostWsConnected] = useState(false);
  const [remoteCount, setRemoteCount] = useState(0);
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const commandHandlerRef = useRef(onRemoteCommand);
  commandHandlerRef.current = onRemoteCommand;

  const latestTopologyRef = useRef<RemoteTopologySync | null>(null);
  const latestStateRef = useRef<RemoteStateSync | null>(null);

  const buildTopologyPayload = useCallback((): RemoteTopologySync => {
    return {
      type: "topology_sync",
      traceVersion,
      presets: presets.map((p) => ({
        id: p.id,
        name: p.name,
        subtitle: p.subtitle,
        defaultStartNodeId: p.defaultStartNodeId,
        originalWeight: p.originalWeight,
        isConnected: p.isConnected,
        componentCount: p.componentCount,
      })),
      selectedPresetId,
      algorithm: trace?.algorithm ?? algorithm,
      startNodeId: trace?.startNodeId ?? startNodeId,
      nodes,
      edges,
      originalWeight: trace?.originalWeight ?? 0,
      mstWeight: trace?.mstWeight ?? 0,
      savings: trace?.savings ?? 0,
      savingsPct: trace?.savingsPct ?? 0,
      isConnected: trace?.isConnected ?? true,
      componentCount: trace?.componentCount ?? 1,
      steps: (trace?.steps ?? []).map((s) => ({
        index: s.index,
        action: s.action,
        edgeId: s.edgeId,
        nodeId: s.nodeId,
        activeEdgeId: s.activeEdgeId,
        operationSummary: s.operationSummary,
        caption: s.caption,
        mstWeightSoFar: s.mstWeightSoFar,
        acceptedEdgeIds: s.acceptedEdgeIds,
        rejectedEdgeIds: s.rejectedEdgeIds,
      })),
    };
  }, [
    presets,
    selectedPresetId,
    algorithm,
    startNodeId,
    nodes,
    edges,
    trace,
    traceVersion,
  ]);

  const buildStatePayload = useCallback((): RemoteStateSync => {
    return {
      type: "state_sync",
      traceVersion,
      stepIndex,
      isPlaying,
      speed,
      algorithm,
      selectedPresetId,
      startNodeId,
      mode,
      hasCustomLayout,
      hoveredFocus,
      heap: currentStep?.heap ?? [],
      components: currentStep?.components ?? [],
      sortedEdges: currentStep?.sortedEdges ?? [],
      errorMsg,
      finaleOpen,
      finalePulseNonce,
    };
  }, [
    traceVersion,
    stepIndex,
    isPlaying,
    speed,
    algorithm,
    selectedPresetId,
    startNodeId,
    mode,
    hasCustomLayout,
    hoveredFocus,
    currentStep,
    errorMsg,
    finaleOpen,
    finalePulseNonce,
  ]);

  latestTopologyRef.current = buildTopologyPayload();
  latestStateRef.current = buildStatePayload();

  const refreshInfo = useCallback(
    async (ipOverride?: string) => {
      if (!isLocal) return;
      setIsLoadingInfo(true);
      try {
        const ipParam = ipOverride ?? selectedIp;
        const query = ipParam ? `?ip=${encodeURIComponent(ipParam)}` : "";
        const res = await fetch(`/api/remote/info${query}`);
        if (!res.ok) {
          throw new Error(`Failed to fetch remote pairing info (${res.status})`);
        }
        const data = (await res.json()) as RemoteInfoResponse;
        setRemoteInfo(data);
        if (data.selectedIp) {
          setSelectedIp(data.selectedIp);
        }
        setRemoteCount(data.remoteCount ?? 0);
        setInfoError(null);
      } catch (err) {
        setInfoError(err instanceof Error ? err.message : "Could not load remote info.");
      } finally {
        setIsLoadingInfo(false);
      }
    },
    [isLocal, selectedIp],
  );

  const regeneratePin = useCallback(async () => {
    if (!isLocal) return;
    setIsLoadingInfo(true);
    try {
      const query = selectedIp ? `?ip=${encodeURIComponent(selectedIp)}` : "";
      const res = await fetch(`/api/remote/regenerate-pin${query}`, { method: "POST" });
      if (!res.ok) {
        throw new Error(`Failed to regenerate PIN (${res.status})`);
      }
      const data = (await res.json()) as RemoteInfoResponse;
      setRemoteInfo(data);
      setRemoteCount(data.remoteCount ?? 0);
      setInfoError(null);
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : "Could not regenerate PIN.");
    } finally {
      setIsLoadingInfo(false);
    }
  }, [isLocal, selectedIp]);

  useEffect(() => {
    if (!isLocal) return;
    void refreshInfo();
  }, [isLocal, refreshInfo]);

  // Persistent host WebSocket relay connection with auto-reconnect
  useEffect(() => {
    if (!isLocal) return;
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let attempt = 0;

    function connect() {
      if (cancelled) return;
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${wsProto}//${window.location.host}/ws/remote?role=host`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        attempt = 0;
        setHostWsConnected(true);
        if (latestTopologyRef.current) {
          ws.send(JSON.stringify(latestTopologyRef.current));
        }
        if (latestStateRef.current) {
          ws.send(JSON.stringify(latestStateRef.current));
        }
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping", ts: Date.now() }));
          }
        }, 12000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          const msgType = msg.type;
          if (msgType === "host_ready" || msgType === "remote_count") {
            const count = Number(msg.remoteCount ?? 0);
            setRemoteCount(Number.isFinite(count) ? count : 0);
            if (msgType === "remote_count" && count > 0 && ws.readyState === WebSocket.OPEN) {
              if (latestTopologyRef.current) {
                ws.send(JSON.stringify(latestTopologyRef.current));
              }
              if (latestStateRef.current) {
                ws.send(JSON.stringify(latestStateRef.current));
              }
            }
            return;
          }
          if (msgType === "cmd" && typeof msg.action === "string") {
            const action = msg.action as RemoteCommandAction;
            const payload = (msg.payload && typeof msg.payload === "object"
              ? msg.payload
              : {}) as Record<string, unknown>;
            commandHandlerRef.current(action, payload);
            if (ws.readyState === WebSocket.OPEN && typeof msg.cmdId === "string") {
              ws.send(
                JSON.stringify({
                  type: "ack",
                  targetRemoteId: msg.remoteId,
                  cmdId: msg.cmdId,
                }),
              );
            }
          }
        } catch {
          // Ignore malformed relay messages
        }
      };

      ws.onclose = () => {
        if (heartbeatTimer !== null) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setHostWsConnected(false);
        if (!cancelled) {
          const delay = Math.min(4000, 350 * Math.pow(1.6, attempt));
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
      if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [isLocal]);

  // Push topology snapshots whenever trace/presets/topology updates
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (latestTopologyRef.current) {
      ws.send(JSON.stringify(latestTopologyRef.current));
    }
  }, [buildTopologyPayload]);

  // Push ultra-compact state frames on step/play/speed/hover changes
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (latestStateRef.current) {
      ws.send(JSON.stringify(latestStateRef.current));
    }
  }, [buildStatePayload]);

  return {
    isLocalHostOrigin: isLocal,
    remoteInfo,
    hostWsConnected,
    remoteCount,
    selectedIp,
    isLoadingInfo,
    infoError,
    refreshInfo,
    regeneratePin,
  };
}
