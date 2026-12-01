export type AlgorithmId = "prims" | "kruskals";

export type CanvasMode = "select" | "set-start" | "add-node" | "connect";

export interface HoverFocus {
  edgeIds: string[];
  nodeIds: string[];
}

export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  u: string;
  v: string;
  weight: number;
}

export interface PresetGrid {
  id: string;
  name: string;
  subtitle: string;
  defaultStartNodeId: string;
  originalWeight: number;
  isConnected: boolean;
  componentCount: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface HeapRow {
  index: number;
  nodeId: string;
  priority: number;
  parentId: string | null;
  edgeId: string | null;
}

export interface SortedEdgeRow {
  rank: number;
  edgeId: string;
  u: string;
  v: string;
  weight: number;
  status: "accepted" | "rejected" | "active" | "pending";
}

export interface DsuGroup {
  root: string;
  rank: number;
  members: string[];
}

export type StepAction =
  | "init"
  | "component_jump"
  | "consider"
  | "relax"
  | "decrease_key"
  | "accept"
  | "reject"
  | "complete";

export interface TraceStep {
  index: number;
  action: StepAction;
  edgeId: string | null;
  nodeId: string | null;
  caption: string;
  acceptedEdgeIds: string[];
  rejectedEdgeIds: string[];
  activeEdgeId: string | null;
  mstWeightSoFar: number;
  visitedNodeIds: string[];
  heap: HeapRow[];
  sortedEdges: SortedEdgeRow[];
  components: DsuGroup[];
  operationSummary: string;
}

export interface RunTraceResponse {
  algorithm: AlgorithmId;
  startNodeId: string | null;
  originalWeight: number;
  mstWeight: number;
  savings: number;
  savingsPct: number;
  isConnected: boolean;
  componentCount: number;
  mstEdgeIds: string[];
  steps: TraceStep[];
}
