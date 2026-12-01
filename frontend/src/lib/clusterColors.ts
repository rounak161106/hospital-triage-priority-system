import { DsuGroup } from "../types/mst";

export interface ClusterSwatch {
  fill: string;
  stroke: string;
  ring: string;
  soft: string;
  ink: string;
}

// Distinct, high-contrast architectural inks avoiding Amber (#C76A08),
// Viridian Emerald (#087F5B), and Signal Crimson (#C92A2A) state collisions.
export const DSU_CLUSTER_PALETTE: ClusterSwatch[] = [
  { fill: "#0E7490", stroke: "#155E75", ring: "#67E8F9", soft: "#E0F7FA", ink: "#0E5266" }, // Lagoon Teal
  { fill: "#6D28D9", stroke: "#4C1D95", ring: "#C4B5FD", soft: "#F3E8FF", ink: "#4C1D95" }, // Royal Plum
  { fill: "#BE185D", stroke: "#831843", ring: "#F9A8D4", soft: "#FCE7F3", ink: "#831843" }, // Rose Magenta
  { fill: "#4338CA", stroke: "#312E81", ring: "#A5B4FC", soft: "#EEF2FF", ink: "#312E81" }, // Deep Indigo
  { fill: "#4D7C0F", stroke: "#365314", ring: "#BEF264", soft: "#ECFCCB", ink: "#365314" }, // Olive Moss
  { fill: "#A21CAF", stroke: "#701A75", ring: "#F0ABFC", soft: "#FAE8FF", ink: "#701A75" }, // Mulberry
  { fill: "#78350F", stroke: "#451A03", ring: "#FCD34D", soft: "#FEF3C7", ink: "#5C280B" }, // Umber Bronze
  { fill: "#334155", stroke: "#0F172A", ring: "#94A3B8", soft: "#E2E8F0", ink: "#1E293B" }, // Steel Slate
];

function hashRoot(root: string): number {
  let h = 0;
  for (let i = 0; i < root.length; i++) {
    h = (h * 33 + root.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Deterministically assigns distinct cluster swatches to multi-node DSU sets
 * based on each set's representative root while avoiding collisions among
 * concurrently merged sets.
 */
export function buildDsuClusterColorMap(components: DsuGroup[]): Map<string, ClusterSwatch> {
  const map = new Map<string, ClusterSwatch>();
  const multiNodeGroups = components.filter((g) => g.members.length > 1);
  const usedIndices = new Set<number>();

  for (const group of multiNodeGroups) {
    let idx = hashRoot(group.root) % DSU_CLUSTER_PALETTE.length;
    let attempts = 0;
    while (usedIndices.has(idx) && attempts < DSU_CLUSTER_PALETTE.length) {
      idx = (idx + 1) % DSU_CLUSTER_PALETTE.length;
      attempts++;
    }
    usedIndices.add(idx);
    map.set(group.root, DSU_CLUSTER_PALETTE[idx]);
  }

  return map;
}

export function formatWeight(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, "");
}
