import { GraphEdge, GraphNode } from "../types/mst";

export const VIEW_W = 1000;
export const VIEW_H = 620;

export interface CurvedEdgeGeometry {
  cx: number;
  cy: number;
  pathD: string;
  reversePathD: string;
  midPoint: { x: number; y: number };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function stableEdgeSignSeed(edgeId: string): number {
  let hash = 0;
  for (let i = 0; i < edgeId.length; i++) {
    hash = (hash * 31 + edgeId.charCodeAt(i)) | 0;
  }
  return hash % 2 === 0 ? 1 : -1;
}

export function evalQuadraticBezier(
  u: { x: number; y: number },
  ctrl: { x: number; y: number },
  v: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const oneMinusT = 1 - t;
  return {
    x: oneMinusT * oneMinusT * u.x + 2 * oneMinusT * t * ctrl.x + t * t * v.x,
    y: oneMinusT * oneMinusT * u.y + 2 * oneMinusT * t * ctrl.y + t * t * v.y,
  };
}

export function computeEdgeCurve(
  u: GraphNode,
  v: GraphNode,
  edge: GraphEdge,
): CurvedEdgeGeometry {
  const dx = v.x - u.x;
  const dy = v.y - u.y;
  const len = Math.hypot(dx, dy);

  if (len < 2) {
    const mid = { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 };
    return {
      cx: mid.x,
      cy: mid.y,
      pathD: `M ${u.x} ${u.y} L ${v.x} ${v.y}`,
      reversePathD: `M ${v.x} ${v.y} L ${u.x} ${u.y}`,
      midPoint: mid,
    };
  }

  // Canonical node orientation guarantees drag/edit symmetry without curve snapping
  const canonicalForward = u.id <= v.id;
  const a = canonicalForward ? u : v;
  const b = canonicalForward ? v : u;
  const adx = b.x - a.x;
  const ady = b.y - a.y;
  const nx = -ady / len;
  const ny = adx / len;

  const chordMidX = (u.x + v.x) / 2;
  const chordMidY = (u.y + v.y) / 2;
  const vx = chordMidX - VIEW_W / 2;
  const vy = chordMidY - VIEW_H / 2;
  const radialDot = vx * nx + vy * ny;

  const sign = Math.abs(radialDot) > 18
    ? (radialDot >= 0 ? 1 : -1)
    : stableEdgeSignSeed(edge.id);

  // Control-point offset is 2x the visual curve sagitta at t = 0.5
  const sagitta = clamp(len * 0.072, 7, 22);
  const ctrlOffset = sagitta * 2;
  const cx = clamp(Math.round((chordMidX + nx * ctrlOffset * sign) * 10) / 10, 36, VIEW_W - 36);
  const cy = clamp(Math.round((chordMidY + ny * ctrlOffset * sign) * 10) / 10, 42, VIEW_H - 42);

  const midPoint = evalQuadraticBezier(u, { x: cx, y: cy }, v, 0.5);

  return {
    cx,
    cy,
    pathD: `M ${u.x} ${u.y} Q ${cx} ${cy} ${v.x} ${v.y}`,
    reversePathD: `M ${v.x} ${v.y} Q ${cx} ${cy} ${u.x} ${u.y}`,
    midPoint,
  };
}

export function computeCurvedPillPositions(
  edges: GraphEdge[],
  nodes: GraphNode[],
  nodeMap: Map<string, GraphNode>,
  curves: Map<string, CurvedEdgeGeometry>,
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const placed: Array<{ x: number; y: number }> = [];
  const tCandidates = [0.5, 0.36, 0.64, 0.27, 0.73, 0.43, 0.57, 0.21, 0.79];

  for (const edge of edges) {
    const u = nodeMap.get(edge.u);
    const v = nodeMap.get(edge.v);
    if (!u || !v) continue;

    const curve = curves.get(edge.id);
    const ctrl = curve ? { x: curve.cx, y: curve.cy } : { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 };

    let bestPt = evalQuadraticBezier(u, ctrl, v, 0.5);
    let bestScore = -Infinity;

    for (const t of tCandidates) {
      const pt = evalQuadraticBezier(u, ctrl, v, t);

      let hitsPill = false;
      let minPillDist = 9999;
      for (const p of placed) {
        const dx = Math.abs(pt.x - p.x);
        const dy = Math.abs(pt.y - p.y);
        const d = Math.hypot(dx, dy);
        if (d < minPillDist) minPillDist = d;
        if (dx < 54 && dy < 35) {
          hitsPill = true;
        }
      }

      let hitsNode = false;
      let minNodeDist = 9999;
      for (const n of nodes) {
        const d = Math.hypot(pt.x - n.x, pt.y - n.y);
        if (d < minNodeDist) minNodeDist = d;
        if (d < 46) hitsNode = true;
      }

      if (!hitsPill && !hitsNode) {
        bestPt = pt;
        break;
      }

      const score = Math.min(minPillDist, minNodeDist) - Math.abs(t - 0.5) * 14;
      if (score > bestScore) {
        bestScore = score;
        bestPt = pt;
      }
    }

    placed.push(bestPt);
    positions.set(edge.id, bestPt);
  }

  return positions;
}
