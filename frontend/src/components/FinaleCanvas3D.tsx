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
  replayNonce: number;
  pulseNonce: number;
}

interface Node3D {
  node: GraphNode;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  orderRank: number;
}

const VIEW_W = 1000;
const VIEW_H = 620;

function mapSvgToWorld(x: number, y: number, z: number): THREE.Vector3 {
  const wx = ((x - VIEW_W / 2) / VIEW_W) * 12.8;
  const wy = -((y - VIEW_H / 2) / VIEW_H) * 7.8;
  return new THREE.Vector3(wx, wy, z);
}

/** Computes each node's 3D orbital crown position well outside the central typography sanctuary (r >= 4.25). */
function computeOrbitalCrownPos(index: number, total: number, isStart: boolean): THREE.Vector3 {
  const safeTotal = Math.max(1, total);
  const angle = (index / safeTotal) * Math.PI * 2 - Math.PI * 0.5;
  const radius = isStart ? 4.25 : 4.3 + (index % 2) * 0.25;
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  const z = Math.sin(angle * 2.0 + index * 0.6) * 0.65;
  return new THREE.Vector3(x, y, z);
}

function computeWaveOrder(
  nodes: GraphNode[],
  edges: GraphEdge[],
  mstSet: Set<string>,
  algorithm: AlgorithmId,
  startNodeId: string,
): { nodeRanks: Map<string, number>; dfsRanks: Map<string, number>; edgeRanks: Map<string, number> } {
  const nodeRanks = new Map<string, number>();
  const dfsRanks = new Map<string, number>();
  const edgeRanks = new Map<string, number>();

  const adj = new Map<string, Array<{ to: string; eid: string }>>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    if (!mstSet.has(e.id)) continue;
    adj.get(e.u)?.push({ to: e.v, eid: e.id });
    adj.get(e.v)?.push({ to: e.u, eid: e.id });
  }

  // DFS pre-order places connected tree branches adjacently around the outer crown.
  const seed = nodes.some((n) => n.id === startNodeId) ? startNodeId : nodes[0]?.id;
  const visitedDfs = new Set<string>();
  const visitDfs = (uid: string) => {
    visitedDfs.add(uid);
    dfsRanks.set(uid, dfsRanks.size);
    for (const nb of adj.get(uid) ?? []) {
      if (!visitedDfs.has(nb.to)) {
        visitDfs(nb.to);
      }
    }
  };
  if (seed) visitDfs(seed);
  for (const n of nodes) {
    if (!visitedDfs.has(n.id)) visitDfs(n.id);
  }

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
    return { nodeRanks, dfsRanks, edgeRanks };
  }

  const mstEdges = edges
    .filter((e) => mstSet.has(e.id))
    .slice()
    .sort((a, b) => a.weight - b.weight);
  mstEdges.forEach((e, idx) => {
    edgeRanks.set(e.id, idx);
    if (!nodeRanks.has(e.u)) nodeRanks.set(e.u, idx * 0.4);
    if (!nodeRanks.has(e.v)) nodeRanks.set(e.v, idx * 0.4 + 0.25);
  });
  for (const n of nodes) {
    if (!nodeRanks.has(n.id)) nodeRanks.set(n.id, nodeRanks.size);
  }
  return { nodeRanks, dfsRanks, edgeRanks };
}

/**
 * Software 2D fallback executing an identical autonomous morph from the live
 * MST graph into a revolving optical constellation halo when WebGL is absent.
 */
function mountCanvas2DFallback(
  container: HTMLDivElement,
  nodes: GraphNode[],
  edges: GraphEdge[],
  mstSet: Set<string>,
  algorithm: AlgorithmId,
  startNodeId: string,
  reduceMotion: boolean,
): { triggerPulse: () => void; replay: () => void; cleanup: () => void } {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.innerHTML = "";
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  let rafId = 0;
  let pulseStrength = 0;
  let startTime = performance.now();

  const mstEdges = edges.filter((e) => mstSet.has(e.id));
  const nodeEntries = nodes.map((n, idx) => ({
    node: n,
    idx,
    isStart: algorithm === "prims" && n.id === startNodeId,
  }));
  const nodeById = new Map(nodeEntries.map((item) => [item.node.id, item]));

  const particles = Array.from({ length: 140 }, (_, i) => ({
    angle: (i / 140) * Math.PI * 2,
    ring: 0.26 + ((i * 37) % 100) / 100 * 0.26,
    speed: 0.14 + (i % 5) * 0.04,
    r: 1.1 + (i % 3) * 0.85,
    amber: i % 4 === 0,
  }));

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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const elapsed = reduceMotion ? 3.5 : (now - startTime) / 1000;
    const morphRaw = reduceMotion ? 1 : Math.max(0, Math.min(1, (elapsed - 0.38) / 1.15));
    const morph = morphRaw * morphRaw * (3 - 2 * morphRaw);
    const rot = reduceMotion ? 0 : Math.max(0, elapsed - 0.5) * 0.18;
    pulseStrength = Math.max(0, pulseStrength - 0.02);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#090D0B";
    ctx.fillRect(0, 0, w, h);

    // Atmospheric emerald-amber core bloom
    const minDim = Math.min(w, h);
    const bgGlow = ctx.createRadialGradient(w * 0.5, h * 0.5, minDim * 0.04, w * 0.5, h * 0.5, minDim * 0.62);
    bgGlow.addColorStop(0, `rgba(16, 185, 129, ${0.18 + pulseStrength * 0.14})`);
    bgGlow.addColorStop(0.55, "rgba(8, 127, 91, 0.06)");
    bgGlow.addColorStop(1, "rgba(9, 13, 11, 0)");
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, w, h);

    const sc = Math.min((w * 0.78) / VIEW_W, (h * 0.72) / VIEW_H);
    const ox = (w - VIEW_W * sc) * 0.5;
    const oy = (h - VIEW_H * sc) * 0.5;

    const getPos = (item: { node: GraphNode; idx: number; isStart: boolean }) => {
      const mx = ox + item.node.x * sc;
      const my = oy + item.node.y * sc;
      const a = (item.idx / Math.max(1, nodes.length)) * Math.PI * 2 + rot;
      const rad = minDim * (item.isStart ? 0.31 : 0.36 + (item.idx % 3) * 0.035);
      const tx = w * 0.5 + Math.cos(a) * rad * 1.18;
      const ty = h * 0.5 + Math.sin(a) * rad * 0.78;
      return {
        x: mx + (tx - mx) * morph,
        y: my + (ty - my) * morph,
      };
    };

    mstEdges.forEach((e, idx) => {
      const a = nodeById.get(e.u);
      const b = nodeById.get(e.v);
      if (!a || !b) return;
      const pa = getPos(a);
      const pb = getPos(b);
      const cx = (pa.x + pb.x) * 0.5 + Math.sin(idx + rot) * 26 * morph;
      const cy = (pa.y + pb.y) * 0.5 - 32;

      ctx.strokeStyle = `rgba(16, 185, 129, ${0.22 + pulseStrength * 0.25})`;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(cx, cy, pb.x, pb.y);
      ctx.stroke();

      ctx.strokeStyle = pulseStrength > 0.2 ? "#FBBF24" : "#34D399";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.quadraticCurveTo(cx, cy, pb.x, pb.y);
      ctx.stroke();

      const t = (elapsed * 0.65 + idx * 0.14) % 1;
      const inv = 1 - t;
      const sx = inv * inv * pa.x + 2 * inv * t * cx + t * t * pb.x;
      const sy = inv * inv * pa.y + 2 * inv * t * cy + t * t * pb.y;
      ctx.fillStyle = "#FDE68A";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2 + pulseStrength * 2, 0, Math.PI * 2);
      ctx.fill();
    });

    for (const item of nodeEntries) {
      const pt = getPos(item);
      ctx.fillStyle = item.isStart ? "#F59E0B" : "#34D399";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, item.isStart ? 5.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of particles) {
      const a = p.angle + elapsed * p.speed;
      const px = w * 0.5 + Math.cos(a) * minDim * p.ring * 1.25;
      const py = h * 0.5 + Math.sin(a) * minDim * p.ring * 0.85;
      ctx.fillStyle = p.amber ? "rgba(251, 191, 36, 0.58)" : "rgba(52, 211, 153, 0.5)";
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(drawFrame);
    }
  };

  window.addEventListener("resize", resize);
  if (reduceMotion) {
    drawFrame(performance.now());
  } else {
    rafId = window.requestAnimationFrame(drawFrame);
  }

  return {
    triggerPulse: () => {
      pulseStrength = 1;
    },
    replay: () => {
      startTime = performance.now();
    },
    cleanup: () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      container.innerHTML = "";
    },
  };
}

/**
 * Autonomous Three.js 3D optical morph stage: opens aligned to the demonstrated
 * flat MST graph, ignites fiber edges in algorithmic order, dissolves unused mesh
 * cables into orbiting gold/emerald filaments, and smoothly vertex-morphs every
 * MST conduit and hub into a revolving celestial 3D optical fiber crown.
 */
export function FinaleCanvas3D({
  nodes,
  edges,
  mstEdgeIds,
  algorithm,
  startNodeId,
  reduceMotion,
  replayNonce,
  pulseNonce,
}: FinaleCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const sceneDriversRef = useRef<{
    replay: () => void;
    triggerPulse: (intensity?: number) => void;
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
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d0b);
    scene.fog = new THREE.FogExp2(0x090d0b, 0.022);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 90);
    camera.position.set(0, 0, 13.5);
    camera.lookAt(0, 0, 0);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    // Generate clean additive halo sprite texture offline
    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = 64;
    spriteCanvas.height = 64;
    const sCtx = spriteCanvas.getContext("2d");
    if (sCtx) {
      const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
      grad.addColorStop(0, "rgba(255, 255, 255, 1)");
      grad.addColorStop(0.35, "rgba(255, 255, 255, 0.5)");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 64, 64);
    }
    const glowTexture = new THREE.CanvasTexture(spriteCanvas);
    textures.push(glowTexture);

    // Subtle deep mineral depth haze backdrop (no distracting square checkerboard grid!)
    const auraGeo = new THREE.PlaneGeometry(34, 24, 1, 1);
    geometries.push(auraGeo);
    const auraBackdropMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uPulse;
        varying vec2 vUv;
        void main() {
          vec2 c = (vUv - 0.5) * vec2(1.55, 1.0);
          float d = length(c);
          float breathe = 0.88 + 0.12 * sin(uTime * 0.9);
          float coreHalo = exp(-d * d * 4.2) * breathe;
          float outerMist = exp(-d * 1.9) * 0.45;
          vec3 emerald = vec3(0.05, 0.48, 0.34);
          vec3 amber = vec3(0.95, 0.60, 0.12);
          vec3 col = emerald * (coreHalo * 0.68 + outerMist * 0.32) + amber * (uPulse * coreHalo * 0.6);
          float alpha = clamp(coreHalo * 0.48 + outerMist * 0.22, 0.0, 0.85);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    materials.push(auraBackdropMat);
    const auraPlane = new THREE.Mesh(auraGeo, auraBackdropMat);
    auraPlane.position.set(0, 0, -4.5);
    scene.add(auraPlane);

    scene.add(new THREE.HemisphereLight(0xfaf8f3, 0x0f241c, 1.4));
    const keyLight = new THREE.DirectionalLight(0xfaf8f3, 1.7);
    keyLight.position.set(4, 6, 11);
    scene.add(keyLight);

    // Master network group: morphs in lockstep from flat map to revolving 3D optical crown
    const networkGroup = new THREE.Group();
    scene.add(networkGroup);

    const mstSet = new Set(mstEdgeIds);
    const { nodeRanks, dfsRanks, edgeRanks } = computeWaveOrder(
      nodes,
      edges,
      mstSet,
      algorithm,
      startNodeId,
    );

    const sortedNodes = nodes
      .slice()
      .sort((a, b) => (dfsRanks.get(a.id) ?? 0) - (dfsRanks.get(b.id) ?? 0));

    const node3dMap = new Map<string, Node3D>();
    sortedNodes.forEach((node, idx) => {
      const rank = nodeRanks.get(node.id) ?? 0;
      const isStart = algorithm === "prims" && node.id === startNodeId;
      const startPos = mapSvgToWorld(node.x, node.y, 0.05);
      const targetPos = computeOrbitalCrownPos(idx, sortedNodes.length, isStart);
      node3dMap.set(node.id, {
        node,
        startPos,
        targetPos,
        orderRank: rank,
      });
    });

    // 1. Dissolving candidate mesh wires + 800-particle helical constellation vortex
    const unusedEdges = edges.filter((e) => !mstSet.has(e.id));
    const unusedLinePositions: number[] = [];
    const sparkPositions: number[] = [];
    const sparkOrbits: number[] = [];
    const sparkSeeds: number[] = [];

    for (const edge of unusedEdges) {
      const a = node3dMap.get(edge.u);
      const b = node3dMap.get(edge.v);
      if (!a || !b) continue;
      const pts = new THREE.LineCurve3(a.startPos, b.startPos).getPoints(10);
      for (let i = 0; i < pts.length - 1; i++) {
        unusedLinePositions.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      }
      for (let s = 0; s < 14; s++) {
        const t = (s + 0.5) / 14;
        const px = a.startPos.x + (b.startPos.x - a.startPos.x) * t;
        const py = a.startPos.y + (b.startPos.y - a.startPos.y) * t;
        const pz = a.startPos.z + (b.startPos.z - a.startPos.z) * t;
        sparkPositions.push(px, py, pz);
        const orbitAngle = Math.atan2(py, px) + s * 0.4;
        const orbitR = 3.2 + (s % 5) * 0.65;
        sparkOrbits.push(
          Math.cos(orbitAngle) * orbitR * 1.25,
          Math.sin(orbitAngle) * orbitR * 0.9,
          Math.sin(orbitAngle * 2.0) * 1.35,
        );
        sparkSeeds.push(s * 0.43 + t);
      }
    }

    // Add outer floating orbital stardust particles
    for (let i = 0; i < 240; i++) {
      const ang = (i / 240) * Math.PI * 2;
      const rStart = 1.8 + ((i * 53) % 100) / 100 * 5.0;
      sparkPositions.push(
        Math.cos(ang) * rStart * 1.35,
        Math.sin(ang) * rStart * 0.85,
        (((i * 29) % 100) / 100 - 0.5) * 2.4,
      );
      const rEnd = 3.4 + ((i * 71) % 100) / 100 * 3.1;
      sparkOrbits.push(
        Math.cos(ang + 0.9) * rEnd * 1.35,
        Math.sin(ang + 0.9) * rEnd * 0.92,
        Math.cos(ang * 2.0) * 1.45,
      );
      sparkSeeds.push(i * 0.31);
    }

    const unusedLineMat = new THREE.LineBasicMaterial({
      color: 0x8fa399,
      transparent: true,
      opacity: reduceMotion ? 0.0 : 0.28,
    });
    materials.push(unusedLineMat);
    if (unusedLinePositions.length > 0) {
      const unusedGeo = new THREE.BufferGeometry();
      unusedGeo.setAttribute("position", new THREE.Float32BufferAttribute(unusedLinePositions, 3));
      geometries.push(unusedGeo);
      networkGroup.add(new THREE.LineSegments(unusedGeo, unusedLineMat));
    }

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(sparkPositions, 3));
    sparkGeo.setAttribute("aTargetPos", new THREE.Float32BufferAttribute(sparkOrbits, 3));
    sparkGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(sparkSeeds, 1));
    geometries.push(sparkGeo);

    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: reduceMotion ? 1.0 : 0.0 },
        uPixelRatio: { value: dpr },
        uPulse: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aTargetPos;
        attribute float aSeed;
        uniform float uTime;
        uniform float uMorph;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vSeed;

        void main() {
          vSeed = aSeed;
          float m = smoothstep(0.0, 1.0, uMorph);
          vec3 p = mix(position, aTargetPos, m);
          float swirl = uTime * (0.22 + fract(aSeed) * 0.24) * m;
          float c = cos(swirl);
          float s = sin(swirl);
          vec3 orbited = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z + sin(uTime + aSeed * 5.0) * 0.25 * m);
          vec4 mvPosition = modelViewMatrix * vec4(orbited, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = (26.0 + 16.0 * sin(aSeed * 6.0)) * uPixelRatio / max(1.0, -mvPosition.z);
          vAlpha = mix(0.18, 0.88, m) * (0.58 + 0.42 * sin(uTime * 2.2 + aSeed * 8.0));
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uPulse;
        varying float vAlpha;
        varying float vSeed;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 1.8);
          vec3 emerald = vec3(0.24, 0.96, 0.70);
          vec3 amber = vec3(0.99, 0.72, 0.22);
          vec3 col = mix(emerald, amber, step(0.66, fract(vSeed * 3.17))) * (1.0 + uPulse * 0.8);
          gl_FragColor = vec4(col, soft * vAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    materials.push(sparkMat);
    networkGroup.add(new THREE.Points(sparkGeo, sparkMat));

    // 2. Vertex-Morphing Dual-Layer MST Conduits (Map Topology -> 3D Orbital Fiber Crown)
    const tubeVertexShader = /* glsl */ `
      attribute vec3 aTargetPos;
      attribute vec3 aTargetNormal;
      uniform float uMorph;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        vUv = uv;
        float m = smoothstep(0.0, 1.0, uMorph);
        vec3 basePos = mix(position, aTargetPos, m);
        float arcLift = sin(m * 3.14159265) * 1.1;
        float swirlAngle = m * (1.0 - m) * 1.35;
        float c = cos(swirlAngle);
        float s = sin(swirlAngle);
        vec3 pos = vec3(
          basePos.x * c - basePos.y * s,
          basePos.x * s + basePos.y * c,
          basePos.z + arcLift
        );
        vec3 n = normalize(mix(normal, aTargetNormal, m));
        vNormalView = normalize(normalMatrix * n);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `;

    const coreFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uDrawProgress;
      uniform float uPulse;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        if (vUv.x > uDrawProgress) discard;
        float fresnel = pow(1.0 - abs(vNormalView.z), 1.35);
        float travel = fract(vUv.x * 1.4 - uTime * 0.92 + uSeed);
        float soliton = smoothstep(0.18, 0.0, abs(travel - 0.5));
        float tip = smoothstep(0.16, 0.0, uDrawProgress - vUv.x) * step(uDrawProgress, 0.995);

        vec3 emeraldBase = vec3(0.02, 0.36, 0.25);
        vec3 emeraldBright = vec3(0.08, 0.78, 0.54);
        vec3 amberSurge = vec3(0.98, 0.66, 0.12);

        vec3 col = mix(emeraldBase, emeraldBright, 0.38 + fresnel * 0.48);
        col += emeraldBright * soliton * 0.65;
        col += amberSurge * (tip * 1.15 + soliton * 0.45 + uPulse * (0.55 + soliton * 0.75));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    const auraFragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uDrawProgress;
      uniform float uPulse;
      uniform float uSeed;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        if (vUv.x > uDrawProgress) discard;
        float centerSoft = pow(abs(vNormalView.z), 1.85);
        float travel = fract(vUv.x * 1.4 - uTime * 0.92 + uSeed);
        float soliton = smoothstep(0.22, 0.0, abs(travel - 0.5));
        vec3 emeraldGlow = vec3(0.08, 0.78, 0.54);
        vec3 amberGlow = vec3(0.98, 0.64, 0.14);
        vec3 col = mix(emeraldGlow, amberGlow, soliton * 0.5 + min(1.0, uPulse * 0.6));
        float alpha = centerSoft * (0.26 + soliton * 0.30 + uPulse * 0.28);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;

    const tubeAnimEntries: Array<{ mats: THREE.ShaderMaterial[]; rank: number }> = [];
    const conduitMaterials: THREE.ShaderMaterial[] = [];
    const mstEdges = edges.filter((e) => mstSet.has(e.id));
    const maxEdgeRank = Math.max(1, mstEdges.length - 1);

    for (const edge of mstEdges) {
      const a = node3dMap.get(edge.u);
      const b = node3dMap.get(edge.v);
      if (!a || !b) continue;

      const midStart = a.startPos.clone().add(b.startPos).multiplyScalar(0.5);
      midStart.z += 0.25;
      const startCurve = new THREE.QuadraticBezierCurve3(a.startPos, midStart, b.startPos);

      // Route every morphed MST Bezier control point outside r = 4.75 so center typography has wide clear aperture.
      const chordDir = b.targetPos.clone().sub(a.targetPos);
      const midEnd = a.targetPos.clone().add(b.targetPos).multiplyScalar(0.5);
      const radial2D = new THREE.Vector2(midEnd.x, midEnd.y);
      const chordDist = Math.hypot(chordDir.x, chordDir.y);
      if (radial2D.length() < 2.4) {
        const perp = new THREE.Vector2(-chordDir.y, chordDir.x);
        if (perp.lengthSq() < 0.01) perp.set(0, 1);
        perp.normalize();
        const sign = (edgeRanks.get(edge.id) ?? 0) % 2 === 0 ? 1 : -1;
        radial2D.copy(perp).multiplyScalar(6.7 * sign);
      } else {
        const pushOut = Math.max(4.78, radial2D.length() * 1.15 + chordDist * 0.34);
        radial2D.normalize().multiplyScalar(pushOut);
      }
      midEnd.set(
        radial2D.x,
        radial2D.y,
        ((edgeRanks.get(edge.id) ?? 0) % 2 === 0 ? 0.72 : -0.72),
      );
      const endCurve = new THREE.QuadraticBezierCurve3(a.targetPos, midEnd, b.targetPos);

      const coreGeo = new THREE.TubeGeometry(startCurve, 44, 0.044, 10, false);
      const coreEndGeo = new THREE.TubeGeometry(endCurve, 44, 0.046, 10, false);
      coreGeo.setAttribute("aTargetPos", coreEndGeo.attributes.position);
      coreGeo.setAttribute("aTargetNormal", coreEndGeo.attributes.normal);
      coreEndGeo.dispose();

      const auraTubeGeo = new THREE.TubeGeometry(startCurve, 36, 0.135, 8, false);
      const auraEndGeo = new THREE.TubeGeometry(endCurve, 36, 0.14, 8, false);
      auraTubeGeo.setAttribute("aTargetPos", auraEndGeo.attributes.position);
      auraTubeGeo.setAttribute("aTargetNormal", auraEndGeo.attributes.normal);
      auraEndGeo.dispose();

      geometries.push(coreGeo, auraTubeGeo);

      const rank = edgeRanks.get(edge.id) ?? 0;
      const seedVal = (rank / Math.max(1, maxEdgeRank)) * 3.14159;
      const initDraw = reduceMotion ? 1.0 : 0.0;
      const initMorph = reduceMotion ? 1.0 : 0.0;

      const coreMat = new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: true,
        uniforms: {
          uTime: { value: 0 },
          uDrawProgress: { value: initDraw },
          uMorph: { value: initMorph },
          uPulse: { value: 0.0 },
          uSeed: { value: seedVal },
        },
        vertexShader: tubeVertexShader,
        fragmentShader: coreFragmentShader,
      });
      const auraMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uDrawProgress: { value: initDraw },
          uMorph: { value: initMorph },
          uPulse: { value: 0.0 },
          uSeed: { value: seedVal },
        },
        vertexShader: tubeVertexShader,
        fragmentShader: auraFragmentShader,
      });
      materials.push(coreMat, auraMat);
      conduitMaterials.push(coreMat, auraMat);

      networkGroup.add(new THREE.Mesh(coreGeo, coreMat));
      networkGroup.add(new THREE.Mesh(auraTubeGeo, auraMat));
      tubeAnimEntries.push({ mats: [coreMat, auraMat], rank });
    }

    // 3. Dedicated outer orbital golden/emerald fiber ring rails (emerge as crown forms)
    const railGroup = new THREE.Group();
    const railGeoA = new THREE.TorusGeometry(4.62, 0.016, 10, 96);
    const railGeoB = new THREE.TorusGeometry(4.96, 0.013, 10, 96);
    geometries.push(railGeoA, railGeoB);
    const railMatA = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: reduceMotion ? 0.28 : 0.0,
    });
    const railMatB = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: reduceMotion ? 0.22 : 0.0,
    });
    materials.push(railMatA, railMatB);
    const railA = new THREE.Mesh(railGeoA, railMatA);
    const railB = new THREE.Mesh(railGeoB, railMatB);
    railA.rotation.set(0.35, -0.25, 0);
    railB.rotation.set(-0.42, 0.3, 0);
    railGroup.add(railA);
    railGroup.add(railB);
    scene.add(railGroup);

    // 4. 3D Optical Hub Beacons morphing in lockstep with tube vertices inside networkGroup
    const hubCoreGeo = new THREE.SphereGeometry(0.155, 22, 16);
    const hubRingGeo = new THREE.TorusGeometry(0.28, 0.026, 12, 32);
    geometries.push(hubCoreGeo, hubRingGeo);

    const hubMeshes: Array<{
      group: THREE.Group;
      ring: THREE.Mesh;
      halo: THREE.Sprite;
      startPos: THREE.Vector3;
      targetPos: THREE.Vector3;
      rank: number;
      isStart: boolean;
    }> = [];

    for (const item of node3dMap.values()) {
      const isStart = algorithm === "prims" && item.node.id === startNodeId;
      const hubGroup = new THREE.Group();
      hubGroup.position.copy(reduceMotion ? item.targetPos : item.startPos);

      const coreMat = new THREE.MeshStandardMaterial({
        color: isStart ? 0xfef3c7 : 0xd1fae5,
        emissive: isStart ? 0xf59e0b : 0x10b981,
        emissiveIntensity: isStart ? 1.15 : 0.85,
        roughness: 0.22,
        metalness: 0.25,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: isStart ? 0xfbbf24 : 0x34d399,
      });
      const haloMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: isStart ? 0xf59e0b : 0x34d399,
        transparent: true,
        opacity: isStart ? 0.82 : 0.60,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      materials.push(coreMat, ringMat, haloMat);

      const core = new THREE.Mesh(hubCoreGeo, coreMat);
      const ring = new THREE.Mesh(hubRingGeo, ringMat);
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(isStart ? 1.45 : 1.05, isStart ? 1.45 : 1.05, 1);

      hubGroup.add(halo);
      hubGroup.add(core);
      hubGroup.add(ring);
      networkGroup.add(hubGroup);
      hubMeshes.push({
        group: hubGroup,
        ring,
        halo,
        startPos: item.startPos,
        targetPos: item.targetPos,
        rank: item.orderRank,
        isStart,
      });
    }

    renderer.compile(scene, camera);

    // 5. Autonomous 3-Stage Motion Choreography driven by GSAP
    let active3dTl: gsap.core.Timeline | null = null;
    const morphDriver = { value: reduceMotion ? 1.0 : 0.0 };
    const pulseObj = { value: 0.0 };

    const syncMorphToScene = (rawVal: number) => {
      const m = rawVal * rawVal * (3 - 2 * rawVal);
      sparkMat.uniforms.uMorph.value = rawVal;
      for (const mat of conduitMaterials) {
        mat.uniforms.uMorph.value = rawVal;
      }
      for (const h of hubMeshes) {
        h.group.position.lerpVectors(h.startPos, h.targetPos, m);
      }
      networkGroup.rotation.x = -0.14 * m;
      networkGroup.rotation.y = 0.12 * m;
    };

    const run3dEntrance = () => {
      active3dTl?.kill();
      if (reduceMotion) {
        unusedLineMat.opacity = 0.0;
        morphDriver.value = 1.0;
        syncMorphToScene(1.0);
        for (const t of tubeAnimEntries) {
          for (const m of t.mats) m.uniforms.uDrawProgress.value = 1.0;
        }
        railMatA.opacity = 0.28;
        railMatB.opacity = 0.22;
        renderer.render(scene, camera);
        return;
      }

      unusedLineMat.opacity = 0.28;
      morphDriver.value = 0.0;
      syncMorphToScene(0.0);
      railMatA.opacity = 0.0;
      railMatB.opacity = 0.0;
      for (const t of tubeAnimEntries) {
        for (const m of t.mats) m.uniforms.uDrawProgress.value = 0.0;
      }

      const tl = gsap.timeline();
      active3dTl = tl;

      // Act I (0.0s -> 0.65s): MST cables blaze rapidly across original flat grid topology
      for (const t of tubeAnimEntries) {
        const delay = 0.05 + (t.rank / Math.max(1, maxEdgeRank)) * 0.42;
        const drawTargets = t.mats.map((m) => m.uniforms.uDrawProgress);
        tl.to(drawTargets, { value: 1.0, duration: 0.42, ease: "power2.out" }, delay);
      }

      // Unused mesh fades out while particles lift into vortex
      tl.to(unusedLineMat, { opacity: 0.0, duration: 0.55, ease: "power2.in" }, 0.35);

      // Act II (0.45s -> 1.75s): Entire topology lifts and braids seamlessly into the 3D Optical Crown
      tl.to(
        morphDriver,
        {
          value: 1.0,
          duration: 1.32,
          ease: "power3.inOut",
          onUpdate: () => syncMorphToScene(morphDriver.value),
        },
        0.45,
      );

      tl.to(railMatA, { opacity: 0.30, duration: 0.85, ease: "power2.out" }, 1.05);
      tl.to(railMatB, { opacity: 0.22, duration: 0.85, ease: "power2.out" }, 1.15);
    };

    const triggerPulse = (intensity = 1.7) => {
      if (reduceMotion) return;
      gsap.fromTo(
        pulseObj,
        { value: intensity },
        {
          value: 0,
          duration: 1.4,
          ease: "power3.out",
          overwrite: "auto",
          onUpdate: () => {
            auraBackdropMat.uniforms.uPulse.value = pulseObj.value;
            sparkMat.uniforms.uPulse.value = pulseObj.value;
            for (const entry of tubeAnimEntries) {
              for (const m of entry.mats) {
                m.uniforms.uPulse.value = pulseObj.value;
              }
            }
          },
        },
      );
    };

    sceneDriversRef.current = { replay: run3dEntrance, triggerPulse };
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
      );
      sceneDriversRef.current = fallback;
      fallbackCleanup = fallback.cleanup;
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const onResize = () => {
      const nw = Math.max(container.clientWidth, window.innerWidth, 320);
      const nh = Math.max(container.clientHeight, window.innerHeight, 320);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      if (reduceMotion) {
        renderer.render(scene, camera);
      }
    };
    window.addEventListener("resize", onResize);

    const timer = new THREE.Timer();
    timer.connect(document);

    if (reduceMotion) {
      renderer.render(scene, camera);
    } else {
      const animate = () => {
        timer.update();
        const elapsed = timer.getElapsed();

        auraBackdropMat.uniforms.uTime.value = elapsed;
        sparkMat.uniforms.uTime.value = elapsed;
        for (const mat of conduitMaterials) {
          mat.uniforms.uTime.value = elapsed;
        }

        // Autonomous continuous crown orbital motion keeping XY center zone unobstructed
        const morphSettled = morphDriver.value;
        networkGroup.rotation.z = elapsed * 0.14 * morphSettled;
        networkGroup.rotation.y = 0.12 * morphSettled + Math.sin(elapsed * 0.35) * 0.1 * morphSettled;

        railA.rotation.z = -elapsed * 0.18;
        railB.rotation.z = elapsed * 0.12;
        railB.rotation.x = -0.22 + Math.sin(elapsed * 0.28) * 0.06;

        camera.position.z = 13.5 + Math.sin(elapsed * 0.32) * 0.28;
        camera.lookAt(0, 0, 0);

        for (const h of hubMeshes) {
          h.ring.rotation.z = elapsed * (h.isStart ? 0.95 : 0.45);
          const ringScale = 1 + Math.sin(elapsed * 2.2 + h.rank) * 0.05 + pulseObj.value * 0.14;
          h.ring.scale.setScalar(ringScale);
          const baseHalo = h.isStart ? 1.45 : 1.05;
          h.halo.scale.setScalar(baseHalo + pulseObj.value * 0.35);
        }

        renderer.render(scene, camera);
      };

      renderer.setAnimationLoop(animate);
    }

    return () => {
      gsap.ticker.lagSmoothing(500, 33);
      renderer.setAnimationLoop(null);
      sceneDriversRef.current = null;
      active3dTl?.kill();
      gsap.killTweensOf(pulseObj);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      fallbackCleanup?.();

      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      renderer.dispose();
      container.innerHTML = "";
    };
  }, [nodes, edges, mstEdgeIds, algorithm, startNodeId, reduceMotion]);

  useEffect(() => {
    if (replayNonce > 0) {
      sceneDriversRef.current?.replay();
    }
  }, [replayNonce]);

  useEffect(() => {
    if (pulseNonce > 0) {
      sceneDriversRef.current?.triggerPulse(1.85);
    }
  }, [pulseNonce]);

  return <div ref={containerRef} className="finale-canvas-host" aria-hidden="true" />;
}
