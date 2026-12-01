import {
  AlgorithmId,
  CanvasMode,
  DsuGroup,
  GraphEdge,
  GraphNode,
  HeapRow,
  HoverFocus,
  SortedEdgeRow,
  StepAction,
} from "./mst";

export interface RemoteInfoResponse {
  trusted: boolean;
  pinRequired: boolean;
  pin?: string;
  lanIps?: string[];
  selectedIp?: string;
  port?: number;
  remoteUrl?: string;
  qrSvg?: string;
  hostConnected: boolean;
  remoteCount: number;
}

export interface RemotePresetSummary {
  id: string;
  name: string;
  subtitle: string;
  defaultStartNodeId: string;
  originalWeight: number;
  isConnected: boolean;
  componentCount: number;
}

export interface RemoteStepBrief {
  index: number;
  action: StepAction;
  edgeId: string | null;
  nodeId: string | null;
  activeEdgeId: string | null;
  operationSummary: string;
  caption: string;
  mstWeightSoFar: number;
  acceptedEdgeIds: string[];
  rejectedEdgeIds: string[];
}

export interface RemoteTopologySync {
  type: "topology_sync";
  traceVersion: number;
  presets: RemotePresetSummary[];
  selectedPresetId: string;
  algorithm: AlgorithmId;
  startNodeId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  originalWeight: number;
  mstWeight: number;
  savings: number;
  savingsPct: number;
  isConnected: boolean;
  componentCount: number;
  steps: RemoteStepBrief[];
}

export interface RemoteStateSync {
  type: "state_sync";
  traceVersion: number;
  stepIndex: number;
  isPlaying: boolean;
  speed: number;
  algorithm: AlgorithmId;
  selectedPresetId: string;
  startNodeId: string;
  mode: CanvasMode;
  hasCustomLayout: boolean;
  hoveredFocus: HoverFocus | null;
  heap: HeapRow[];
  components: DsuGroup[];
  sortedEdges: SortedEdgeRow[];
  errorMsg: string | null;
  finaleOpen: boolean;
  finalePulseNonce: number;
}

export type RemoteCommandAction =
  | "toggle_play"
  | "play"
  | "pause"
  | "step_back"
  | "step_forward"
  | "reset"
  | "jump_end"
  | "scrub"
  | "set_speed"
  | "set_algorithm"
  | "set_preset"
  | "set_start_node"
  | "set_canvas_mode"
  | "restore_layout"
  | "hover_focus"
  | "add_hub"
  | "rename_hub"
  | "delete_hub"
  | "upsert_edge"
  | "update_edge_weight"
  | "delete_edge"
  | "open_finale"
  | "close_finale"
  | "replay_finale"
  | "pulse_finale";

export interface RemoteCommandEnvelope {
  type: "cmd";
  remoteId?: string;
  cmdId?: string;
  action: RemoteCommandAction;
  payload: Record<string, unknown>;
}
