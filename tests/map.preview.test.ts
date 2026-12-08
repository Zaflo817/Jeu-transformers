import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { WorldGen } from '../src/world/worldgen';
it.skipIf(!process.env.MAP)('map', () => {
  const g = new WorldGen(12345); const N = 360; const buf: number[] = [];
  const t0 = performance.now();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -4500 + (i + 0.5) / N * 9000, z = -4500 + (j + 0.5) / N * 9000;
    const s = g.sample(x, z);
    let [r, gg, b] = s.color;
    if (s.h < 0) { const d = Math.min(1, -s.h / 30); r = 0.15 * (1 - d) + 0.05; gg = 0.45 * (1 - d) + 0.2; b = 0.7 - d * 0.2; }
    const shade = 0.75 + Math.min(0.5, s.h / 900);
    buf.push(r * shade * 255, gg * shade * 255, b * shade * 255);
  }
  for (const p of g.pois) { const i = Math.round((p.x + 4500) / 9000 * N), j = Math.round((p.z + 4500) / 9000 * N);
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) { const k = ((j + a) * N + i + c) * 3; if (k >= 0 && k < buf.length) { const col = p.kind === 'village' ? [255,255,255] : p.kind === 'arena' ? [255,0,0] : p.kind==='fragment'?[0,255,255]:[255,0,255]; buf[k]=col[0];buf[k+1]=col[1];buf[k+2]=col[2]; } } }
  console.log('ms', performance.now() - t0, 'per sample us', (performance.now() - t0) / (N * N) * 1000);
  writeFileSync('/tmp/claude-0/s/123985104895/scratchpad/map.ppm', Buffer.concat([Buffer.from(`P6 ${N} ${N} 255\n`), Buffer.from(buf.map((v) => Math.max(0, Math.min(255, v | 0))))]));
});
