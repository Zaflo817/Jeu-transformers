// Worker de génération : reçoit des requêtes et renvoie des tableaux transférables.
import { WorldGen } from './worldgen';
import { buildTerrain, buildProps, buildMap, type WorkerRequest } from './terrainBuild';

let gen: WorldGen | null = null;
const ctx = self as unknown as { postMessage(msg: unknown, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null };

ctx.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') { gen = new WorldGen(m.seed); return; }
  if (!gen) return;
  if (m.type === 'terrain') {
    const r = buildTerrain(gen, m.x0, m.z0, m.size, m.id);
    ctx.postMessage(r, [r.positions.buffer, r.normals.buffer, r.colors.buffer]);
  } else if (m.type === 'props') {
    const r = buildProps(gen, m.cx, m.cz, m.id);
    ctx.postMessage(r, [r.data.buffer]);
  } else if (m.type === 'map') {
    const r = buildMap(gen, m.size, m.id);
    ctx.postMessage(r, [r.heights.buffer, r.colors.buffer, r.biomes.buffer]);
  }
};

