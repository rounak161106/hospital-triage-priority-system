import { useEffect, useRef } from "react";
import * as THREE from "three";
import { gsap } from "../lib/gsapSetup";
import type { AlgorithmId, GraphEdge, GraphNode } from "../types/mst";

export interface FinaleCanvas3DProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  mstEdgeIds: string[];
  algorithm: AlgorithmId;
  startNodeId: string;
  reduceMotion: boolean;
  paused: boolean;
  replayNonce: number;
  pulseNonce: number;
  onCanvasPulse?: () => void;
}

interface BoardNode3D {
  node: GraphNode;
  boardPos: THREE.Vector3;
  orderRank: number;
  isStart: boolean;
}

const BOARD_W = 11.4;
const BOARD_D = 7.0;
const CAMERA_FOV_DEG = 38;
const TAN_HALF_FOV_Y = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV_DEG * 0.5));

/**
 * Normalizes raw graph SVG coordinates onto the architectural drafting board XZ plane,
 * preserving exact relative topology and geographic orientation.
 */
function computeBoardTransform(nodes: GraphNode[]): {
  toBoard: (x: number, y: number) => THREE.Vector3;
  boardW: number;
  boardD: number;
} {
  if (nodes.length === 0) {
    return {
      toBoard: () => new THREE.Vector3(0, 0, 0),
      boardW: BOARD_W,
      boardD: BOARD_D,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }

  const spanX = Math.max(180, maxX - minX);
  const spanY = Math.max(120, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const usableW = BOARD_W - 2.2;
  const usableD = BOARD_D - 1.6;
  const scale = Math.min(usableW / spanX, usableD / spanY);

  return {
    toBoard: (x: number, y: number) =>
      new THREE.Vector3((x - cx) * scale, 0, (y - cy) * scale),
    boardW: BOARD_W,
    boardD: BOARD_D,
  };
}

/**
 * Computes overhead and settled isometric camera framing so the entire architectural
 * drafting board fits cleanly in the middle stage between the header and telemetry dock.
 */
function computeBoardCameraPose(aspect: number): {
  overheadDist: number;
  isoDist: number;
  lookAtZ: number;
  lookAtY: number;
} {
  const safeAspect = Math.max(0.4, aspect);
  const tanHalfFovX = TAN_HALF_FOV_Y * safeAspect;

  // Board bounding radius in tilted isometric view (roughly 11.4 x 7.0 slab rotated slightly)
  const reqHalfW = 6.5;
  const reqHalfH = safeAspect < 1 ? 5.6 : 4.45;
  const distV = reqHalfH / TAN_HALF_FOV_Y;
  const distH = reqHalfW / tanHalfFovX;
  const isoDist = Math.min(34.0, Math.max(13.8, distV, distH));
  const overheadDist = Math.min(32.0, Math.max(12.2, (BOARD_D * 0.68) / TAN_HALF_FOV_Y, (BOARD_W * 0.62) / tanHalfFovX));

  // Shift look target slightly toward +Z so the board centers cleanly in the open window
  // between the top editorial header and the bottom telemetry strip / dock.
  const lookAtZ = safeAspect < 1 ? 0.58 : 0.36;
  const lookAtY = safeAspect < 1 ? 0.05 : 0.08;

  return { overheadDist, isoDist, lookAtZ, lookAtY };
}

function computeWaveOrder(
  nodes: GraphNode[],
  edges: GraphEdge[],
  mstSet: Set<string>,
  algorithm: AlgorithmId,
  startNodeId: string,
): { nodeRanks: Map<string, number>; edgeRanks: Map<string, number> } {
  const nodeRanks = new Map<string, number>();
  const edgeRanks = new Map<string, number>();

  const adj = new Map<string, Array<{ to: string; eid: string }>>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    if (!mstSet.has(e.id)) continue;
    adj.get(e.u)?.push({ to: e.v, eid: e.id });
    adj.get(e.v)?.push({ to: e.u, eid: e.id });
  }

  const seed = nodes.some((n) => n.id === startNodeId) ? startNodeId : nodes[0]?.id;

  if (algorithm === "prims") {
    const queue: string[] = [];
    if (seed) {
      queue.push(seed);
      nodeRanks.set(seed, 0);
    }
    let nextEdgeRank = 0;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curRank = nodeRanks.get(cur) ?? 0;
      for (const nb of adj.get(cur) ?? []) {
        if (!edgeRanks.has(nb.eid)) {
          edgeRanks.set(nb.eid, nextEdgeRank++);
        }
        if (!nodeRanks.has(nb.to)) {
          nodeRanks.set(nb.to, curRank + 1);
          queue.push(nb.to);
        }
      }
    }
    for (const n of nodes) {
      if (!nodeRanks.has(n.id)) nodeRanks.set(n.id, nodeRanks.size);
    }
    return { nodeRanks, edgeRanks };
  }

  const mstEdges = edges
    .filter((e) => mstSet.has(e.id))
    .slice()
    .sort((a, b) => a.weight - b.weight);
  mstEdges.forEach((e, idx) => {
    edgeRanks.set(e.id, idx);
    if (!nodeRanks.has(e.u)) nodeRanks.set(e.u, idx * 0.45);
    if (!nodeRanks.has(e.v)) nodeRanks.set(e.v, idx * 0.45 + 0.25);
  });
  for (const n of nodes) {
    if (!nodeRanks.has(n.id)) nodeRanks.set(n.id, nodeRanks.size);
  }
  return { nodeRanks, edgeRanks };
}

/**
 * 2D Isometric Architectural Relief Fallback:
 * projects the exact solved topology onto a Daylight Mineral drafting plate with
 * ground grid, pruning candidate cables, elevated emerald MST bridges, machined
 * hub pylons, and concentric signal ripples when WebGL is unavailable.
 */
function mountCanvas2DFallback(
  container: HTMLDivElement,
  nodes: GraphNode[],
  edges: GraphEdge[],
  mstSet: Set<string>,
  algorithm: AlgorithmId,
  startNodeId: string,
  reduceMotion: boolean,
  initialPaused: boolean,
): {
  triggerPulse: () => void;
  replay: () => void;
  setPaused: (nextPaused: boolean) => void;
  cleanup: () => void;
} {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.replaceChildren(canvas);

  const ctx = canvas.getContext("2d");
  let rafId = 0;
  let pulseStrength = 0;
  let waveProgress = 0;
  let paused = initialPaused;
  let sceneElapsed = reduceMotion ? 2.6 : 0;
  let lastNow = performance.now();

  const { toBoard } = computeBoardTransform(nodes);
  const { edgeRanks, nodeRanks } = computeWaveOrder(nodes, edges, mstSet, algorithm, startNodeId);

  const nodeEntries = nodes.map((n) => ({
    node: n,
    board: toBoard(n.x, n.y),
    rank: nodeRanks.get(n.id) ?? 0,
    isStart: algorithm === "prims" && n.id === startNodeId,
  }));
  const nodeMap = new Map(nodeEntries.map((item) => [item.node.id, item]));
  const startEntry = nodeEntries.find((item) => item.isStart);
  const waveOrigin = startEntry ? { x: startEntry.board.x, z: startEntry.board.z } : { x: 0, z: 0 };

  const mstEdges = edges.filter((e) => mstSet.has(e.id));
  const unusedEdges = edges.filter((e) => !mstSet.has(e.id));
  const maxEdgeRank = Math.max(1, mstEdges.length - 1);

  const resize = () => {
    const w = Math.max(container.clientWidth, window.innerWidth, 320);
    const h = Math.max(container.clientHeight, window.innerHeight, 320);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };
  resize();

  const drawFrame = (now: number) => {
    if (!ctx) return;
    const rawDt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;

    if (!reduceMotion && !paused && !document.hidden) {
      sceneElapsed += rawDt;
    }
    if (pulseStrength > 0) {
      pulseStrength = Math.max(0, pulseStrength - rawDt * 1.15);
    }
    if (waveProgress > 0) {
      waveProgress += rawDt * 1.05;
      if (waveProgress >= 1.25) waveProgress = 0;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const elapsed = reduceMotion ? 2.6 : sceneElapsed;

    const tiltRaw = reduceMotion ? 1 : Math.max(0, Math.min(1, (elapsed - 0.12) / 1.15));
    const tilt = tiltRaw * tiltRaw * (3 - 2 * tiltRaw);
    const pruneAlpha = reduceMotion ? 0 : Math.max(0, 1 - Math.max(0, elapsed - 0.25) / 0.72);
    const liftT = reduceMotion ? 1 : Math.max(0, Math.min(1, (elapsed - 0.35) / 0.95));
    const lift = liftT * liftT * (3 - 2 * liftT);

    const yaw = reduceMotion ? 0.18 : 0.18 * tilt + Math.sin(elapsed * 0.35) * 0.04 * tilt;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const foreshorten = 1 - tilt * 0.42;
    const boardScale = Math.min((w * 0.84) / BOARD_W, (h * 0.56) / BOARD_D);
    const cxScreen = w * 0.5;
    const cyScreen = h * (w < h ? 0.49 : 0.51);

    const project = (bx: number, by: number, bz: number) => {
      const rx = bx * cy - bz * sy;
      const rz = bx * sy + bz * cy;
      return {
        x: cxScreen + rx * boardScale,
        y: cyScreen + rz * boardScale * foreshorten - by * boardScale * (0.35 + tilt * 0.65),
      };
    };

    ctx.save();
    ctx.scale(dpr, dpr);

    // Daylight Mineral Light-Table canvas background
    const bgGrad = ctx.createRadialGradient(cxScreen, cyScreen, 20, cxScreen, cyScreen, Math.max(w, h) * 0.72);
    bgGrad.addColorStop(0, "#FAF8F3");
    bgGrad.addColorStop(0.65, "#EFECE4");
    bgGrad.addColorStop(1, "#EAE5DB");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Tilted Architectural Drafting Slab
    const hw = BOARD_W * 0.5;
    const hd = BOARD_D * 0.5;
    const c1 = project(-hw, 0, -hd);
    const c2 = project(hw, 0, -hd);
    const c3 = project(hw, 0, hd);
    const c4 = project(-hw, 0, hd);

    // Slab soft shadow + bevel edge
    ctx.fillStyle = "rgba(24, 26, 24, 0.08)";
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y + 12 * tilt);
    ctx.lineTo(c2.x, c2.y + 12 * tilt);
    ctx.lineTo(c3.x, c3.y + 14 * tilt);
    ctx.lineTo(c4.x, c4.y + 14 * tilt);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FAF8F3";
    ctx.strokeStyle = "#B5AE9E";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Precision architectural drafting grid clipped inside slab
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.closePath();
    ctx.clip();

    ctx.strokeStyle = "#E6E0D3";
    ctx.lineWidth = 1;
    for (let gx = -5; gx <= 5; gx++) {
      const p0 = project(gx, 0, -hd);
      const p1 = project(gx, 0, hd);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    for (let gz = -3; gz <= 3; gz++) {
      const p0 = project(-hw, 0, gz);
      const p1 = project(hw, 0, gz);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    // Concentric radar shockwave on board floor
    if (waveProgress > 0) {
      const maxR = Math.hypot(BOARD_W, BOARD_D) * 0.72;
      const rWorld = waveProgress * maxR;
      const alpha = Math.max(0, (1 - waveProgress / 1.25) * 0.55);
      ctx.strokeStyle = `rgba(8, 127, 91, ${alpha})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let s = 0; s <= 48; s++) {
        const ang = (s / 48) * Math.PI * 2;
        const pt = project(waveOrigin.x + Math.cos(ang) * rWorld, 0.01, waveOrigin.z + Math.sin(ang) * rWorld);
        if (s === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Unused candidate edges retracting onto floor
    if (pruneAlpha > 0.01) {
      ctx.strokeStyle = `rgba(201, 42, 42, ${pruneAlpha * 0.42})`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      for (const e of unusedEdges) {
        const a = nodeMap.get(e.u);
        const b = nodeMap.get(e.v);
        if (!a || !b) continue;
        const pa = project(a.board.x, 0.02, a.board.z);
        const pb = project(b.board.x, 0.02, b.board.z);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Elevated MST conduits + ground shadow traces
    mstEdges.forEach((e, idx) => {
      const a = nodeMap.get(e.u);
      const b = nodeMap.get(e.v);
      if (!a || !b) return;

      const rank = edgeRanks.get(e.id) ?? idx;
      const drawDelay = 0.06 + (rank / maxEdgeRank) * 0.45;
      const drawProg = reduceMotion ? 1 : Math.max(0, Math.min(1, (elapsed - drawDelay) / 0.45));
      if (drawProg <= 0.01) return;

      const span = Math.hypot(a.board.x - b.board.x, a.board.z - b.board.z);
      const peakH = (0.34 + Math.min(0.45, span * 0.065)) * lift;
      const endH = 0.24 * lift;

      const ptsShadow: Array<{ x: number; y: number }> = [];
      const ptsBridge: Array<{ x: number; y: number }> = [];
      const STEPS = 18;
      for (let s = 0; s <= STEPS; s++) {
        const t = (s / STEPS) * drawProg;
        const bx = a.board.x + (b.board.x - a.board.x) * t;
        const bz = a.board.z + (b.board.z - a.board.z) * t;
        const arch = endH + Math.sin(t * Math.PI) * peakH;
        ptsShadow.push(project(bx, 0.01, bz));
        ptsBridge.push(project(bx, arch, bz));
      }

      // Ground trench shadow
      ctx.strokeStyle = "rgba(8, 127, 91, 0.18)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ptsShadow.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Elevated Viridian Emerald fiber conduit
      ctx.strokeStyle = pulseStrength > 0.25 ? "#0B9E72" : "#087F5B";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ptsBridge.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Traveling optical signal dot along elevated conduit
      if (drawProg > 0.45) {
        const pulseT = (elapsed * 0.55 + idx * 0.17) % 1;
        const bx = a.board.x + (b.board.x - a.board.x) * pulseT;
        const bz = a.board.z + (b.board.z - a.board.z) * pulseT;
        const arch = endH + Math.sin(pulseT * Math.PI) * peakH;
        const sp = project(bx, arch, bz);
        ctx.fillStyle = pulseStrength > 0.2 ? "#F59E0B" : "#C76A08";
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.6 + pulseStrength * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Depth-sorted architectural hub pylons
    const sortedHubs = nodeEntries
      .slice()
      .sort((a, b) => {
        const za = a.board.x * sy + a.board.z * cy;
        const zb = b.board.x * sy + b.board.z * cy;
        return za - zb;
      });

    for (const item of sortedHubs) {
      const base = project(item.board.x, 0.01, item.board.z);
      const topH = (item.isStart ? 0.52 : 0.34) * lift;
      const top = project(item.board.x, topH, item.board.z);

      // Contact shadow ellipse
      ctx.fillStyle = "rgba(24, 26, 24, 0.14)";
      ctx.beginPath();
      ctx.ellipse(base.x, base.y, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pylon column
      ctx.strokeStyle = item.isStart ? "#181A18" : "#D4CDC0";
      ctx.lineWidth = item.isStart ? 10 : 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();

      // Top cap disc
      ctx.fillStyle = item.isStart ? "#C76A08" : "#087F5B";
      ctx.beginPath();
      ctx.arc(top.x, top.y, item.isStart ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#FAF8F3";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(top.x, top.y, item.isStart ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    const pulseOngoing = pulseStrength > 0.005 || waveProgress > 0;
    const shouldContinue = !document.hidden && ((!reduceMotion && !paused) || pulseOngoing);
    if (shouldContinue) {
      rafId = window.requestAnimationFrame(drawFrame);
    } else {
      rafId = 0;
    }
  };

  const ensureLoopRunning = () => {
    if (rafId !== 0 || document.hidden) return;
    lastNow = performance.now();
    rafId = window.requestAnimationFrame(drawFrame);
  };

  window.addEventListener("resize", resize);
  const onVis = () => {
    if (!document.hidden && ((!reduceMotion && !paused) || pulseStrength > 0.005 || waveProgress > 0)) {
      ensureLoopRunning();
    }
  };
  document.addEventListener("visibilitychange", onVis);

  if (reduceMotion || paused) {
    drawFrame(performance.now());
  } else {
    ensureLoopRunning();
  }

  return {
    triggerPulse: () => {
      if (reduceMotion) return;
      pulseStrength = 1;
      waveProgress = 0.02;
      ensureLoopRunning();
    },
    replay: () => {
      sceneElapsed = 0;
      paused = false;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      ensureLoopRunning();
    },
    setPaused: (nextPaused: boolean) => {
      if (paused === nextPaused) return;
      paused = nextPaused;
      if (!paused && !reduceMotion) {
        ensureLoopRunning();
      }
    },
    cleanup: () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      container.replaceChildren();
    },
  };
}

/**
 * Daylight Mineral Isometric 3D Topology Relief:
 * starts top-down aligned to the solved graph, smoothly tilts into an architectural
 * 3D drafting board perspective, retracts rejected candidate edges onto the mineral slab,
 * extrudes machined hub pylons (with Solar Amber START beacon) and elevated Viridian
 * Emerald MST fiber bridges in algorithmic order, and streams optical signal packets.
 */
export function FinaleCanvas3D({
  nodes,
  edges,
  mstEdgeIds,
  algorithm,
  startNodeId,
  reduceMotion,
  paused,
  replayNonce,
  pulseNonce,
  onCanvasPulse,
}: FinaleCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;

  const sceneDriversRef = useRef<{
    replay: () => void;
    triggerPulse: (intensity?: number) => void;
    setPaused: (nextPaused: boolean) => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    gsap.ticker.lagSmoothing(0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
        alpha: false,
      });
    } catch {
      const fallback = mountCanvas2DFallback(
        container,
        nodes,
        edges,
        new Set(mstEdgeIds),
        algorithm,
        startNodeId,
        reduceMotion,
        pausedRef.current,
      );
      sceneDriversRef.current = fallback;
      return () => {
        gsap.ticker.lagSmoothing(500, 33);
        sceneDriversRef.current = null;
        fallback.cleanup();
      };
    }

    const width = Math.max(container.clientWidth, window.innerWidth, 320);
    const height = Math.max(container.clientHeight, window.innerHeight, 320);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeae5db);
    scene.fog = new THREE.Fog(0xeae5db, 28, 56);

    const initialAspect = width / height;
    const camPose = computeBoardCameraPose(initialAspect);
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, initialAspect, 0.1, 100);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // Soft baked radial shadow sprite texture for board & pylons (Daylight ambient occlusion)
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext("2d");
    if (sCtx) {
      const grad = sCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, "rgba(24, 26, 24, 0.28)");
      grad.addColorStop(0.55, "rgba(24, 26, 24, 0.10)");
      grad.addColorStop(1, "rgba(24, 26, 24, 0)");
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 128, 128);
    }
    const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
    textures.push(contactShadowTex);

    // Architectural studio lighting (warm daylight sun + subtle mineral fill + emerald bounce)
    scene.add(new THREE.HemisphereLight(0xfaf8f3, 0xd4cdc0, 1.55));
    const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.45);
    keyLight.position.set(7.5, 13.0, 9.5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xd9efe6, 0.48);
    fillLight.position.set(-8.0, 6.0, -7.0);
    scene.add(fillLight);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const mstSet = new Set(mstEdgeIds);
    const { nodeRanks, edgeRanks } = computeWaveOrder(
      nodes,
      edges,
      mstSet,
      algorithm,
      startNodeId,
    );
    const { toBoard, boardW, boardD } = computeBoardTransform(nodes);

    const boardNodes = new Map<string, BoardNode3D>();
    for (const node of nodes) {
      boardNodes.set(node.id, {
        node,
        boardPos: toBoard(node.x, node.y),
        orderRank: nodeRanks.get(node.id) ?? 0,
        isStart: algorithm === "prims" && node.id === startNodeId,
      });
    }

    const startNodeEntry = Array.from(boardNodes.values()).find((n) => n.isStart);
    const pulseOrigin = startNodeEntry
      ? new THREE.Vector2(startNodeEntry.boardPos.x, startNodeEntry.boardPos.z)
      : new THREE.Vector2(0, 0);

    // 1. Architectural Mineral Drafting Board Slab + Precision Grid & Shockwave Shader
    const boardDropGeo = new THREE.PlaneGeometry(boardW + 1.1, boardD + 1.1);
    boardDropGeo.rotateX(-Math.PI * 0.5);
    geometries.push(boardDropGeo);
    const boardDropMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    materials.push(boardDropMat);
    const boardDropMesh = new THREE.Mesh(boardDropGeo, boardDropMat);
    boardDropMesh.position.set(0.18, -0.24, 0.22);
    boardGroup.add(boardDropMesh);

    const slabGeo = new THREE.BoxGeometry(boardW, 0.16, boardD);
    geometries.push(slabGeo);
    const slabSideMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c4,
      roughness: 0.88,
      metalness: 0.04,
    });
    const slabBottomMat = new THREE.MeshStandardMaterial({
      color: 0xcbc3b3,
      roughness: 0.92,
      metalness: 0.02,
    });
    const slabTopMat = new THREE.ShaderMaterial({
      uniforms: {
        uBoardSize: { value: new THREE.Vector2(boardW, boardD) },
        uWaveOrigin: { value: pulseOrigin },
        uWaveProgress: { value: 0 },
        uWaveStrength: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vLocalPos;
        void main() {
          vUv = uv;
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec2 uBoardSize;
        uniform vec2 uWaveOrigin;
        uniform float uWaveProgress;
        uniform float uWaveStrength;
        uniform float uPulse;
        varying vec2 vUv;
        varying vec3 vLocalPos;

        void main() {
          vec2 worldXZ = vec2(vLocalPos.x, vLocalPos.z);

          // Warm vellum drafting plate base (#FAF8F3) with subtle edge warmth
          vec3 plateBase = vec3(0.980, 0.972, 0.953);
          vec3 plateEdge = vec3(0.937, 0.918, 0.878);
          float edgeDist = max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0);
          vec3 col = mix(plateBase, plateEdge, smoothstep(0.62, 1.0, edgeDist));

          // Minor (0.5 unit) and major (1.5 unit) architectural grid lines
          vec2 minorCell = abs(fract(worldXZ * 2.0 - 0.5) - 0.5) / max(vec2(0.001), fwidth(worldXZ * 2.0));
          float minorLine = 1.0 - min(min(minorCell.x, minorCell.y), 1.0);

          vec2 majorCell = abs(fract(worldXZ * 0.6667 - 0.5) - 0.5) / max(vec2(0.001), fwidth(worldXZ * 0.6667));
          float majorLine = 1.0 - min(min(majorCell.x, majorCell.y), 1.0);

          vec3 minorCol = vec3(0.898, 0.878, 0.827);
          vec3 majorCol = vec3(0.824, 0.796, 0.737);
          col = mix(col, minorCol, minorLine * 0.55);
          col = mix(col, majorCol, majorLine * 0.75);

          // Crisp outer registration border hairline + corner L-brackets inside slab margin
          vec2 borderInset = abs(worldXZ) - (uBoardSize * 0.5 - vec2(0.24));
          float borderLine = 1.0 - smoothstep(0.0, 0.032, abs(max(borderInset.x, borderInset.y)));
          col = mix(col, vec3(0.710, 0.682, 0.620), borderLine * 0.85);

          vec2 cornerDist = abs(abs(worldXZ) - (uBoardSize * 0.5 - vec2(0.42)));
          float cornerMark = (1.0 - smoothstep(0.0, 0.025, min(cornerDist.x, cornerDist.y)))
            * (1.0 - step(0.18, max(cornerDist.x, cornerDist.y)));
          col = mix(col, vec3(0.550, 0.525, 0.470), cornerMark * 0.72);

          // Concentric Viridian Emerald + Solar Amber radar pulse across drafting plate
          float dOrigin = length(worldXZ - uWaveOrigin);
          float maxRad = length(uBoardSize) * 0.78;
          float waveR = uWaveProgress * maxRad;
          float ringDist = abs(dOrigin - waveR);
          float ring = exp(-pow(ringDist * 3.8, 2.0)) * uWaveStrength;
          float originGlow = exp(-dOrigin * dOrigin * 1.4) * uPulse * 0.18;

          vec3 emerald = vec3(0.031, 0.498, 0.357);
          vec3 amber = vec3(0.780, 0.416, 0.031);
          col = mix(col, emerald, min(0.45, ring * 0.48 + originGlow));
          col = mix(col, amber, min(0.32, ring * 0.25));

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    materials.push(slabSideMat, slabBottomMat, slabTopMat);

    // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
    const slabMesh = new THREE.Mesh(slabGeo, [
      slabSideMat,
      slabSideMat,
      slabTopMat,
      slabBottomMat,
      slabSideMat,
      slabSideMat,
    ]);
    slabMesh.position.set(0, -0.08, 0);
    boardGroup.add(slabMesh);

    // 2. Rejected / Unused Candidate Cables on the Drafting Floor (Retract/Prune during Act 2)
    const unusedEdges = edges.filter((e) => !mstSet.has(e.id));
    const unusedEntries: Array<{
      line: THREE.Line;
      mat: THREE.LineDashedMaterial;
      start: THREE.Vector3;
      end: THREE.Vector3;
      delay: number;
    }> = [];

    unusedEdges.forEach((edge, idx) => {
      const a = boardNodes.get(edge.u);
      const b = boardNodes.get(edge.v);
      if (!a || !b) return;

      const pA = new THREE.Vector3(a.boardPos.x, 0.02, a.boardPos.z);
      const pB = new THREE.Vector3(b.boardPos.x, 0.02, b.boardPos.z);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
      geometries.push(lineGeo);

      const lineMat = new THREE.LineDashedMaterial({
        color: 0xc92a2a,
        dashSize: 0.16,
        gapSize: 0.12,
        transparent: true,
        opacity: reduceMotion ? 0.0 : 0.42,
      });
      materials.push(lineMat);

      const line = new THREE.Line(lineGeo, lineMat);
      line.computeLineDistances();
      line.visible = !reduceMotion;
      boardGroup.add(line);

      unusedEntries.push({
        line,
        mat: lineMat,
        start: pA,
        end: pB,
        delay: 0.16 + (idx / Math.max(1, unusedEdges.length)) * 0.42,
      });
    });

    // 3. Elevated Taut Viridian Emerald MST Fiber Conduits + Floor Shadow Traces
    const mstEdges = edges.filter((e) => mstSet.has(e.id));
    const maxEdgeRank = Math.max(1, mstEdges.length - 1);

    const conduitVertexShader = /* glsl */ `
      uniform float uLift;
      attribute vec3 aBasePos;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        vUv = uv;
        float lift = smoothstep(0.0, 1.0, uLift);
        vec3 pos = mix(aBasePos, position, lift);
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `;

    const conduitFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uDrawProgress;
      uniform float uPulse;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        if (vUv.x > uDrawProgress) discard;

        float fresnel = pow(max(0.0001, 1.0 - min(1.0, abs(vNormalView.z))), 1.6);
        float topSpec = max(0.0, vNormalView.y * 0.55 + vNormalView.z * 0.45);
        float travel = fract(vUv.x * 1.15 - uTime * 0.68 + uSeed);
        float soliton = smoothstep(0.14, 0.0, abs(travel - 0.5));
        float tip = smoothstep(0.14, 0.0, uDrawProgress - vUv.x) * step(uDrawProgress, 0.995);

        vec3 emeraldDeep = vec3(0.020, 0.345, 0.247);
        vec3 emeraldMain = vec3(0.031, 0.498, 0.357);
        vec3 emeraldBright = vec3(0.180, 0.780, 0.560);
        vec3 amberPulse = vec3(0.960, 0.620, 0.110);

        vec3 col = mix(emeraldDeep, emeraldMain, 0.45 + topSpec * 0.55);
        col = mix(col, emeraldBright, fresnel * 0.42 + soliton * 0.65);
        col += amberPulse * (tip * 0.75 + uPulse * (0.28 + soliton * 0.55));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    interface EdgeConduitEntry {
      curve: THREE.CatmullRomCurve3;
      conduitMat: THREE.ShaderMaterial;
      shadowMat: THREE.MeshBasicMaterial;
      rank: number;
      seed: number;
    }

    const conduitEntries: EdgeConduitEntry[] = [];

    for (const edge of mstEdges) {
      const a = boardNodes.get(edge.u);
      const b = boardNodes.get(edge.v);
      if (!a || !b) continue;

      const rank = edgeRanks.get(edge.id) ?? 0;
      const span = a.boardPos.distanceTo(b.boardPos);
      const peakLift = 0.24 + Math.min(0.42, span * 0.055);
      const endH = 0.24;

      // Ground floor shadow path directly underneath conduit
      const floorStart = new THREE.Vector3(a.boardPos.x, 0.015, a.boardPos.z);
      const floorMid = new THREE.Vector3(
        (a.boardPos.x + b.boardPos.x) * 0.5,
        0.015,
        (a.boardPos.z + b.boardPos.z) * 0.5,
      );
      const floorEnd = new THREE.Vector3(b.boardPos.x, 0.015, b.boardPos.z);
      const floorCurve = new THREE.CatmullRomCurve3([floorStart, floorMid, floorEnd]);

      // Elevated architectural bridge curve between hub pylon sockets
      const elevStart = new THREE.Vector3(a.boardPos.x, endH, a.boardPos.z);
      const elevMid = new THREE.Vector3(
        (a.boardPos.x + b.boardPos.x) * 0.5,
        endH + peakLift,
        (a.boardPos.z + b.boardPos.z) * 0.5,
      );
      const elevEnd = new THREE.Vector3(b.boardPos.x, endH, b.boardPos.z);
      const elevCurve = new THREE.CatmullRomCurve3([elevStart, elevMid, elevEnd]);

      const tubeGeo = new THREE.TubeGeometry(elevCurve, 36, 0.036, 10, false);
      const flatTubeGeo = new THREE.TubeGeometry(floorCurve, 36, 0.034, 10, false);
      tubeGeo.setAttribute("aBasePos", flatTubeGeo.attributes.position);
      flatTubeGeo.dispose();

      // Floor trench shadow ribbon
      const shadowGeo = new THREE.TubeGeometry(floorCurve, 24, 0.052, 6, false);
      shadowGeo.scale(1, 0.08, 1);
      geometries.push(tubeGeo, shadowGeo);

      const seedVal = (rank / Math.max(1, maxEdgeRank)) * 2.5;
      const conduitMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDrawProgress: { value: reduceMotion ? 1.0 : 0.0 },
          uLift: { value: reduceMotion ? 1.0 : 0.0 },
          uPulse: { value: 0.0 },
          uSeed: { value: seedVal },
        },
        vertexShader: conduitVertexShader,
        fragmentShader: conduitFragmentShader,
      });

      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x087f5b,
        transparent: true,
        opacity: reduceMotion ? 0.16 : 0.0,
        depthWrite: false,
      });
      materials.push(conduitMat, shadowMat);

      const tubeMesh = new THREE.Mesh(tubeGeo, conduitMat);
      tubeMesh.frustumCulled = false;
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.y = 0.012;
      boardGroup.add(shadowMesh, tubeMesh);

      conduitEntries.push({
        curve: elevCurve,
        conduitMat,
        shadowMat,
        rank,
        seed: seedVal,
      });
    }

    // 4. Traveling Optical Signal Packets along the Elevated MST Bridges (InstancedMesh)
    const PACKETS_PER_EDGE = 2;
    const totalPackets = conduitEntries.length * PACKETS_PER_EDGE;
    let packetInstanced: THREE.InstancedMesh | null = null;
    if (totalPackets > 0) {
      const packetGeo = new THREE.SphereGeometry(0.072, 12, 10);
      const packetMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      geometries.push(packetGeo);
      materials.push(packetMat);

      packetInstanced = new THREE.InstancedMesh(packetGeo, packetMat, totalPackets);
      packetInstanced.frustumCulled = false;
      const amberCol = new THREE.Color(0xc76a08);
      const emeraldCol = new THREE.Color(0x10b981);
      for (let i = 0; i < totalPackets; i++) {
        packetInstanced.setColorAt(i, i % 2 === 0 ? amberCol : emeraldCol);
      }
      if (packetInstanced.instanceColor) {
        packetInstanced.instanceColor.needsUpdate = true;
      }
      boardGroup.add(packetInstanced);
    }

    // 5. Machined Architectural Hub Pylons on the Drafting Board
    const shadowDiscGeo = new THREE.PlaneGeometry(0.68, 0.68);
    shadowDiscGeo.rotateX(-Math.PI * 0.5);
    const bodyGeo = new THREE.CylinderGeometry(0.11, 0.135, 1.0, 20);
    bodyGeo.translate(0, 0.5, 0);
    const capGeo = new THREE.CylinderGeometry(0.125, 0.125, 0.055, 20);
    const beaconGeo = new THREE.SphereGeometry(0.072, 16, 12);
    const collarGeo = new THREE.TorusGeometry(0.20, 0.014, 10, 32);
    collarGeo.rotateX(Math.PI * 0.5);
    geometries.push(shadowDiscGeo, bodyGeo, capGeo, beaconGeo, collarGeo);

    const pylonShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const ivoryBodyMat = new THREE.MeshStandardMaterial({
      color: 0xf5f2ea,
      roughness: 0.42,
      metalness: 0.08,
    });
    const carbonBodyMat = new THREE.MeshStandardMaterial({
      color: 0x181a18,
      roughness: 0.36,
      metalness: 0.22,
    });
    const emeraldCapMat = new THREE.MeshStandardMaterial({
      color: 0x087f5b,
      roughness: 0.28,
      metalness: 0.15,
    });
    const amberCapMat = new THREE.MeshStandardMaterial({
      color: 0xc76a08,
      roughness: 0.25,
      metalness: 0.18,
    });
    const emeraldBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x087f5b,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const amberBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xc76a08,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const startCollarMat = new THREE.MeshBasicMaterial({
      color: 0xc76a08,
      transparent: true,
      opacity: 0.85,
    });
    materials.push(
      pylonShadowMat,
      ivoryBodyMat,
      carbonBodyMat,
      emeraldCapMat,
      amberCapMat,
      emeraldBeaconMat,
      amberBeaconMat,
      startCollarMat,
    );

    const pylonEntries: Array<{
      group: THREE.Group;
      body: THREE.Mesh;
      cap: THREE.Mesh;
      beacon: THREE.Mesh;
      collar: THREE.Mesh | null;
      baseHeight: number;
      rank: number;
      isStart: boolean;
    }> = [];

    for (const item of boardNodes.values()) {
      const group = new THREE.Group();
      group.position.set(item.boardPos.x, 0, item.boardPos.z);

      const disc = new THREE.Mesh(shadowDiscGeo, pylonShadowMat);
      disc.position.y = 0.011;
      group.add(disc);

      const baseHeight = item.isStart ? 0.46 : 0.28 + (item.orderRank % 3) * 0.04;
      const body = new THREE.Mesh(bodyGeo, item.isStart ? carbonBodyMat : ivoryBodyMat);
      const cap = new THREE.Mesh(capGeo, item.isStart ? amberCapMat : emeraldCapMat);
      const beacon = new THREE.Mesh(beaconGeo, item.isStart ? amberBeaconMat : emeraldBeaconMat);

      let collar: THREE.Mesh | null = null;
      if (item.isStart) {
        collar = new THREE.Mesh(collarGeo, startCollarMat);
        collar.position.y = 0.025;
        group.add(collar);
      }

      group.add(body, cap, beacon);
      boardGroup.add(group);

      pylonEntries.push({
        group,
        body,
        cap,
        beacon,
        collar,
        baseHeight,
        rank: item.orderRank,
        isStart: item.isStart,
      });
    }

    renderer.compile(scene, camera);

    // 6. Synchronized Isometric Tilt, Mesh Pruning, Pylon Extrusion & Pause-Safe Timekeeper
    let active3dTl: gsap.core.Timeline | null = null;
    const tiltDriver = { value: reduceMotion ? 1.0 : 0.0 };
    const liftDriver = { value: reduceMotion ? 1.0 : 0.0 };
    const distScaleDriver = { value: reduceMotion ? 1.0 : 1.0 };
    const pulseObj = { value: 0.0 };
    const waveObj = { progress: 0.0, strength: 0.0 };
    const targetPoseRef = { ...camPose };

    let sceneElapsed = reduceMotion ? 2.6 : 0;

    const _ptPacket = new THREE.Vector3();
    const _packetDummy = new THREE.Object3D();

    const syncLiftToGeometry = (rawLift: number) => {
      const l = rawLift * rawLift * (3 - 2 * rawLift);
      for (const entry of conduitEntries) {
        entry.conduitMat.uniforms.uLift.value = l;
      }
      for (const p of pylonEntries) {
        const h = Math.max(0.03, p.baseHeight * l);
        p.body.scale.set(1, h, 1);
        p.cap.position.y = h + 0.025;
        p.beacon.position.y = h + 0.085;
      }
    };

    const syncSceneState = (elapsed: number, pointerSmoothed: { x: number; y: number }) => {
      for (const entry of conduitEntries) {
        entry.conduitMat.uniforms.uTime.value = elapsed;
      }

      const t = tiltDriver.value;
      const tSmooth = t * t * (3 - 2 * t);
      const liftVal = liftDriver.value;
      const liftSmooth = liftVal * liftVal * (3 - 2 * liftVal);

      // Smoothly interpolate camera from overhead 2D top-down to architectural isometric relief
      const overheadY = targetPoseRef.overheadDist;
      const isoElevAngle = 0.72; // ~41 deg architectural pitch above horizon
      const isoYawAngle = 0.24 + Math.sin(elapsed * 0.22) * 0.055 + pointerSmoothed.x * 0.09;
      const horizDist = Math.cos(isoElevAngle) * targetPoseRef.isoDist * distScaleDriver.value;
      const isoY = Math.sin(isoElevAngle) * targetPoseRef.isoDist * distScaleDriver.value;
      const isoX = Math.sin(isoYawAngle) * horizDist;
      const isoZ = Math.cos(isoYawAngle) * horizDist;

      camera.position.set(
        THREE.MathUtils.lerp(0, isoX, tSmooth),
        THREE.MathUtils.lerp(overheadY, isoY - pointerSmoothed.y * 0.55, tSmooth),
        THREE.MathUtils.lerp(0.02, isoZ, tSmooth),
      );

      const targetZ = THREE.MathUtils.lerp(0, targetPoseRef.lookAtZ, tSmooth);
      const targetY = THREE.MathUtils.lerp(0, targetPoseRef.lookAtY, tSmooth);
      camera.lookAt(0, targetY, targetZ);

      for (const p of pylonEntries) {
        if (p.collar) {
          const collarScale = 1 + Math.sin(elapsed * 2.2) * 0.06 + pulseObj.value * 0.22;
          p.collar.scale.setScalar(collarScale);
        }
        const bob = Math.sin(elapsed * 1.8 + p.rank * 0.7) * 0.012 * liftSmooth;
        const h = Math.max(0.03, p.baseHeight * liftSmooth);
        p.beacon.position.y = h + 0.085 + bob;
      }

      if (packetInstanced) {
        let idx = 0;
        for (const entry of conduitEntries) {
          const drawP = entry.conduitMat.uniforms.uDrawProgress.value as number;
          for (let k = 0; k < PACKETS_PER_EDGE; k++) {
            if (drawP < 0.45) {
              _packetDummy.scale.setScalar(0.0001);
              _packetDummy.position.set(0, -10, 0);
            } else {
              const dir = k === 0 ? 1 : -1;
              const rawT = (elapsed * (k === 0 ? 0.36 : 0.26) * dir + entry.seed * 0.22 + k * 0.5) % 1;
              const u = rawT < 0 ? rawT + 1 : rawT;
              entry.curve.getPoint(u, _ptPacket);
              // Blend Y cleanly with current lift factor so packets track the bridge as it rises
              _packetDummy.position.set(
                _ptPacket.x,
                THREE.MathUtils.lerp(0.02, _ptPacket.y, liftSmooth),
                _ptPacket.z,
              );
              const sc = (0.72 + pulseObj.value * 0.34) * Math.min(1, (drawP - 0.45) * 2.5);
              _packetDummy.scale.setScalar(sc);
            }
            _packetDummy.updateMatrix();
            packetInstanced.setMatrixAt(idx++, _packetDummy.matrix);
          }
        }
        packetInstanced.instanceMatrix.needsUpdate = true;
      }
    };

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmoothed = { x: 0, y: 0 };

    const triggerPulse = (intensity = 1.45) => {
      if (reduceMotion) return;
      gsap.fromTo(
        pulseObj,
        { value: intensity },
        {
          value: 0,
          duration: 1.3,
          ease: "power3.out",
          overwrite: "auto",
          onUpdate: () => {
            slabTopMat.uniforms.uPulse.value = pulseObj.value;
            for (const entry of conduitEntries) {
              entry.conduitMat.uniforms.uPulse.value = pulseObj.value;
            }
            if (pausedRef.current && !reduceMotion) {
              syncSceneState(sceneElapsed, pointerSmoothed);
              renderer.render(scene, camera);
            }
          },
        },
      );
      gsap.fromTo(
        waveObj,
        { progress: 0.02, strength: 1.0 },
        {
          progress: 1.25,
          strength: 0.0,
          duration: 1.4,
          ease: "power2.out",
          overwrite: "auto",
          onUpdate: () => {
            slabTopMat.uniforms.uWaveProgress.value = waveObj.progress;
            slabTopMat.uniforms.uWaveStrength.value = waveObj.strength;
            if (pausedRef.current && !reduceMotion) {
              syncSceneState(sceneElapsed, pointerSmoothed);
              renderer.render(scene, camera);
            }
          },
        },
      );
    };

    const run3dEntrance = () => {
      active3dTl?.kill();
      if (reduceMotion) {
        tiltDriver.value = 1.0;
        liftDriver.value = 1.0;
        syncLiftToGeometry(1.0);
        for (const u of unusedEntries) {
          u.line.visible = false;
          u.mat.opacity = 0;
        }
        for (const entry of conduitEntries) {
          entry.conduitMat.uniforms.uDrawProgress.value = 1.0;
          entry.shadowMat.opacity = 0.16;
        }
        syncSceneState(sceneElapsed, pointerSmoothed);
        renderer.render(scene, camera);
        return;
      }

      sceneElapsed = 0;
      tiltDriver.value = 0.0;
      liftDriver.value = 0.02;
      syncLiftToGeometry(0.02);

      for (const u of unusedEntries) {
        u.line.visible = true;
        u.mat.opacity = 0.42;
      }
      for (const entry of conduitEntries) {
        entry.conduitMat.uniforms.uDrawProgress.value = 0.0;
        entry.shadowMat.opacity = 0.0;
      }

      const tl = gsap.timeline();
      active3dTl = tl;

      // Act 1: Draw MST conduits along the board in exact algorithmic wave order
      for (const entry of conduitEntries) {
        const delay = 0.06 + (entry.rank / Math.max(1, maxEdgeRank)) * 0.44;
        tl.to(entry.conduitMat.uniforms.uDrawProgress, { value: 1.0, duration: 0.42, ease: "power2.out" }, delay);
        tl.to(entry.shadowMat, { opacity: 0.16, duration: 0.42, ease: "power2.out" }, delay + 0.05);
      }

      // Act 2: Prune rejected candidate edges cleanly while tilting into isometric 3D relief
      for (const u of unusedEntries) {
        tl.to(
          u.mat,
          {
            opacity: 0,
            duration: 0.55,
            ease: "power2.inOut",
            onComplete: () => {
              u.line.visible = false;
            },
          },
          u.delay,
        );
      }

      tl.to(tiltDriver, { value: 1.0, duration: 1.28, ease: "power3.inOut" }, 0.14);
      tl.to(
        liftDriver,
        {
          value: 1.0,
          duration: 1.05,
          ease: "power3.out",
          onUpdate: () => syncLiftToGeometry(liftDriver.value),
        },
        0.34,
      );

      tl.call(() => triggerPulse(1.05), [], 1.15);
    };

    const canTrackPointer =
      !reduceMotion &&
      typeof window !== "undefined" &&
      window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

    const onPointerMove = (e: PointerEvent) => {
      if (!canTrackPointer || pausedRef.current) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };
    const onPointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };
    if (canTrackPointer) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave);
    }

    const timer = new THREE.Timer();
    timer.connect(document);

    const updateFrame = () => {
      timer.update();
      const dt = Math.min(0.05, Math.max(0, timer.getDelta()));
      sceneElapsed += dt;

      pointerSmoothed.x = THREE.MathUtils.damp(pointerSmoothed.x, pointerTarget.x, 4.2, dt);
      pointerSmoothed.y = THREE.MathUtils.damp(pointerSmoothed.y, pointerTarget.y, 4.2, dt);

      syncSceneState(sceneElapsed, pointerSmoothed);
      renderer.render(scene, camera);
    };

    const syncLoopState = () => {
      if (reduceMotion || pausedRef.current || document.hidden) {
        renderer.setAnimationLoop(null);
      } else {
        timer.reset();
        renderer.setAnimationLoop(updateFrame);
      }
    };

    sceneDriversRef.current = {
      replay: () => {
        pausedRef.current = false;
        timer.reset();
        run3dEntrance();
        syncLoopState();
      },
      triggerPulse: (intensity?: number) => {
        triggerPulse(intensity);
      },
      setPaused: (nextPaused: boolean) => {
        if (pausedRef.current === nextPaused) return;
        pausedRef.current = nextPaused;
        if (active3dTl) {
          if (nextPaused) {
            active3dTl.pause();
          } else {
            active3dTl.resume();
          }
        }
        syncLoopState();
      },
    };

    run3dEntrance();

    let fallbackCleanup: (() => void) | null = null;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      renderer.setAnimationLoop(null);
      const fallback = mountCanvas2DFallback(
        container,
        nodes,
        edges,
        mstSet,
        algorithm,
        startNodeId,
        reduceMotion,
        pausedRef.current,
      );
      sceneDriversRef.current = fallback;
      fallbackCleanup = fallback.cleanup;
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const onResize = () => {
      const nw = Math.max(container.clientWidth, window.innerWidth, 320);
      const nh = Math.max(container.clientHeight, window.innerHeight, 320);
      const nextAspect = nw / nh;
      const nextPose = computeBoardCameraPose(nextAspect);
      targetPoseRef.overheadDist = nextPose.overheadDist;
      targetPoseRef.isoDist = nextPose.isoDist;
      targetPoseRef.lookAtZ = nextPose.lookAtZ;
      targetPoseRef.lookAtY = nextPose.lookAtY;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      if (reduceMotion || pausedRef.current) {
        syncSceneState(sceneElapsed, pointerSmoothed);
        renderer.render(scene, camera);
      }
    };
    window.addEventListener("resize", onResize);

    const onVisibilityChange = () => {
      if (active3dTl && !pausedRef.current) {
        if (document.hidden) {
          active3dTl.pause();
        } else {
          active3dTl.resume();
        }
      }
      syncLoopState();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (reduceMotion) {
      syncSceneState(sceneElapsed, pointerSmoothed);
      renderer.render(scene, camera);
    } else {
      syncLoopState();
    }

    return () => {
      gsap.ticker.lagSmoothing(500, 33);
      renderer.setAnimationLoop(null);
      sceneDriversRef.current = null;
      active3dTl?.kill();
      gsap.killTweensOf(pulseObj);
      gsap.killTweensOf(waveObj);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (canTrackPointer) {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerleave", onPointerLeave);
      }
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      fallbackCleanup?.();

      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      renderer.dispose();
      container.replaceChildren();
    };
  }, [nodes, edges, mstEdgeIds, algorithm, startNodeId, reduceMotion]);

  useEffect(() => {
    sceneDriversRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (replayNonce > 0) {
      sceneDriversRef.current?.replay();
    }
  }, [replayNonce]);

  useEffect(() => {
    if (pulseNonce > 0) {
      sceneDriversRef.current?.triggerPulse(1.45);
    }
  }, [pulseNonce]);

  return (
    <div
      ref={containerRef}
      className="finale-canvas-host"
      aria-hidden="true"
      onClick={() => {
        if (reduceMotion) return;
        sceneDriversRef.current?.triggerPulse(1.35);
        onCanvasPulse?.();
      }}
    />
  );
}
