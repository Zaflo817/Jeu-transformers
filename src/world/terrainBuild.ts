// Construction des données de terrain / décor / carte (fonctions pures, utilisées par le worker).
import { WorldGen, CHUNK_SIZE } from './worldgen';
import { BIOMES } from '../data/biomes';
import { PROPS, PROP_INDEX } from '../data/props';
import { hash2, smoothstep } from '../core/noise';

export const NODE_SEGMENTS = 64;

export type WorkerRequest =
  | { type: 'init'; seed: number }
  | { type: 'terrain'; id: number; x0: number; z0: number; size: number }
  | { type: 'props'; id: number; cx: number; cz: number }
  | { type: 'map'; id: number; size: number };

export interface TerrainResult { type: 'terrain'; id: number; positions: Float32Array; normals: Int8Array; colors: Uint8Array; minY: number; maxY: number }
/** Décor : 7 flottants par instance [type, x, y, z, rotY, échelle, index local]. */
export interface PropsResult { type: 'props'; id: number; data: Float32Array }
export interface MapResult { type: 'map'; id: number; size: number; heights: Float32Array; colors: Uint8Array; biomes: Uint8Array }
export type WorkerResult = TerrainResult | PropsResult | MapResult;

/** Nœud de terrain : (N+1)² sommets + jupe de 4(N+1) sommets. Positions locales au coin (x0, z0). */
export function buildTerrain(g: WorldGen, x0: number, z0: number, size: number, id: number): TerrainResult {
  const N = NODE_SEGMENTS, V = N + 1, step = size / N;
  const H = new Float32Array((V + 2) * (V + 2));
  for (let j = -1; j <= V; j++) for (let i = -1; i <= V; i++) H[(j + 1) * (V + 2) + (i + 1)] = g.height(x0 + i * step, z0 + j * step);
  const hAt = (i: number, j: number) => H[(j + 1) * (V + 2) + (i + 1)];
  const total = V * V + 4 * V;
  const positions = new Float32Array(total * 3);
  const normals = new Int8Array(total * 3);
  const colors = new Uint8Array(total * 3);
  let minY = Infinity, maxY = -Infinity;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, h = hAt(i, j);
    positions[k * 3] = i * step; positions[k * 3 + 1] = h; positions[k * 3 + 2] = j * step;
    const nx = hAt(i - 1, j) - hAt(i + 1, j), nz = hAt(i, j - 1) - hAt(i, j + 1), ny = 2 * step;
    const l = Math.hypot(nx, ny, nz);
    normals[k * 3] = (nx / l) * 127; normals[k * 3 + 1] = (ny / l) * 127; normals[k * 3 + 2] = (nz / l) * 127;
    const s = g.sample(x0 + i * step, z0 + j * step, 1 - ny / l, h);
    colors[k * 3] = s.color[0] * 255; colors[k * 3 + 1] = s.color[1] * 255; colors[k * 3 + 2] = s.color[2] * 255;
    if (h < minY) minY = h;
    if (h > maxY) maxY = h;
  }
  // Jupe anti-fissures (haut, droite, bas, gauche).
  const drop = 6 + step * 1.5;
  const edges: [number, number][][] = [[], [], [], []];
  for (let t = 0; t < V; t++) { edges[0].push([t, 0]); edges[1].push([N, t]); edges[2].push([N - t, N]); edges[3].push([0, N - t]); }
  let k = V * V;
  for (const e of edges) for (const [i, j] of e) {
    const src = j * V + i;
    positions[k * 3] = positions[src * 3]; positions[k * 3 + 1] = positions[src * 3 + 1] - drop; positions[k * 3 + 2] = positions[src * 3 + 2];
    normals[k * 3] = normals[src * 3]; normals[k * 3 + 1] = normals[src * 3 + 1]; normals[k * 3 + 2] = normals[src * 3 + 2];
    colors[k * 3] = colors[src * 3]; colors[k * 3 + 1] = colors[src * 3 + 1]; colors[k * 3 + 2] = colors[src * 3 + 2];
    k++;
  }
  return { type: 'terrain', id, positions, normals, colors, minY: minY - drop, maxY };
}

/** Indices partagés par tous les nœuds (grille + jupes double face). */
export function buildTerrainIndex(): Uint32Array {
  const N = NODE_SEGMENTS, V = N + 1;
  const idx: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const edgeIdx = (e: number, t: number) => {
    const [i, j] = e === 0 ? [t, 0] : e === 1 ? [N, t] : e === 2 ? [N - t, N] : [0, N - t];
    return j * V + i;
  };
  for (let e = 0; e < 4; e++) for (let t = 0; t < N; t++) {
    const g0 = edgeIdx(e, t), g1 = edgeIdx(e, t + 1);
    const s0 = V * V + e * V + t, s1 = s0 + 1;
    idx.push(g0, s0, g1, g1, s0, s1, g0, g1, s0, g1, s1, s0);
  }
  return new Uint32Array(idx);
}

const CELL = 4;
const propTables = BIOMES.map((b) => b.props.map(([id, d]) => [PROP_INDEX[id], (d * CELL * CELL) / 1000] as [number, number]));

export function buildProps(g: WorldGen, cx: number, cz: number, id: number): PropsResult {
  const out: number[] = [];
  const n = CHUNK_SIZE / CELL;
  const seed = g.seed;
  let local = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = cx * n + i, gz = cz * n + j;
    const r1 = hash2(gx, gz, seed);
    if (r1 > 0.6) { local++; continue; } // densité max ≈ 0.6 objet / cellule
    const x = gx * CELL + hash2(gx, gz, seed + 11) * CELL, z = gz * CELL + hash2(gx, gz, seed + 13) * CELL;
    const biome = g.biomeAt(x, z);
    const table = propTables[biome];
    // Bosquets et clairières.
    const clump = 0.25 + 1.5 * smoothstep(-0.35, 0.55, g.detail(x / 260, z / 260));
    let acc = 0, chosen = -1;
    for (const [pi, p] of table) {
      const def = PROPS[pi];
      acc += def.kind === 'tree' ? p * clump : p;
      if (r1 < acc) { chosen = pi; break; }
    }
    const li = local++;
    if (chosen < 0) continue;
    const def = PROPS[chosen];
    const h = g.height(x, z);
    if (def.water === 'under') { if (h > -1 || h < -14) continue; }
    else if (def.water === 'shore') { if (h < -0.3 || h > 2.5) continue; }
    else if (h < 0.8) continue;
    const e = 1.2;
    const sx = g.height(x + e, z) - g.height(x - e, z), sz = g.height(x, z + e) - g.height(x, z - e);
    const slope = 1 - (2 * e) / Math.hypot(sx, 2 * e, sz);
    if (slope > def.maxSlope) continue;
    if (g.nearFlat(x, z, def.kind === 'plant' ? -30 : 4)) continue;
    if (def.water !== 'shore' && def.water !== 'under' && g.riverMask(x, z) > 0.3) continue;
    const rot = hash2(gx, gz, seed + 17) * Math.PI * 2;
    const sc = def.scale[0] + (def.scale[1] - def.scale[0]) * hash2(gx, gz, seed + 19);
    out.push(chosen, x, h, z, rot, sc, li);
  }
  return { type: 'props', id, data: new Float32Array(out) };
}

export function buildMap(g: WorldGen, size: number, id: number): MapResult {
  const half = 4500;
  const heights = new Float32Array(size * size);
  const colors = new Uint8Array(size * size * 4);
  const biomes = new Uint8Array(size * size);
  const step = (half * 2) / size;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) heights[j * size + i] = g.height(-half + (i + 0.5) * step, -half + (j + 0.5) * step);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, h = heights[k];
    const hx = heights[j * size + Math.min(size - 1, i + 1)] - heights[j * size + Math.max(0, i - 1)];
    const hz = heights[Math.min(size - 1, j + 1) * size + i] - heights[Math.max(0, j - 1) * size + i];
    const ny = (2 * step) / Math.hypot(hx, 2 * step, hz);
    const s = g.sample(-half + (i + 0.5) * step, -half + (j + 0.5) * step, 1 - ny, h);
    biomes[k] = s.biome;
    let [r, gg, b] = s.color;
    if (h < 0) { const d = Math.min(1, -h / 30); r = 0.12 + 0.1 * (1 - d); gg = 0.35 + 0.2 * (1 - d); b = 0.55 + 0.15 * (1 - d); }
    const light = Math.max(0.55, Math.min(1.25, 0.95 + (hx - hz) * 0.02)) * (0.85 + Math.min(0.35, Math.max(0, h) / 1200));
    colors[k * 4] = Math.min(255, r * light * 255); colors[k * 4 + 1] = Math.min(255, gg * light * 255); colors[k * 4 + 2] = Math.min(255, b * light * 255); colors[k * 4 + 3] = 255;
  }
  return { type: 'map', id, size, heights, colors, biomes };
}
