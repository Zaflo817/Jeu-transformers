// Modèles 3D procéduraux du décor (un mesh fusionné par type, + version lointaine simplifiée).
import * as THREE from 'three';
import { part, merge, cyl, cone, ico, dodeca, sph, box, octa, bakeAO, shade, type Part } from './geo';

export interface PropModel { near: THREE.BufferGeometry; far: THREE.BufferGeometry | null; sway: number; emissive: number; flat: boolean }

type Builder = (lo: boolean) => Part[];

const BARK = 0x5a3d26, BARK_D = 0x3e2a1b;

function canopy(parts: Part[], lo: boolean, cols: number[], cx: number, cy: number, cz: number, r: number, n: number, seed: number) {
  for (let i = 0; i < (lo ? Math.min(2, n) : n); i++) {
    const a = (i / n) * Math.PI * 2 + seed, d = i === 0 ? 0 : r * 0.55;
    const rr = r * (i === 0 ? 1 : 0.72 + 0.1 * Math.sin(i * 7 + seed));
    parts.push(part(ico(rr, lo ? 0 : 1), shade(cols[i % cols.length], 0.92 + 0.12 * Math.sin(i * 3.1)), { x: cx + Math.cos(a) * d, y: cy + (i === 0 ? 0.3 : -0.2 + 0.4 * Math.sin(i)), z: cz + Math.sin(a) * d, sy: 0.82 }, lo ? 0 : r * 0.18, seed + i));
  }
}

const B: Record<string, Builder> = {
  oak: (lo) => {
    const p: Part[] = [part(cyl(0.24, 0.42, 3.6, lo ? 5 : 8), BARK)];
    if (!lo) {
      p.push(part(cyl(0.08, 0.15, 1.8, 5), BARK, { x: 0.3, y: 2.6, rz: -0.8 }));
      p.push(part(cyl(0.08, 0.15, 1.6, 5), BARK, { x: -0.2, y: 2.8, z: 0.2, rz: 0.7, rx: 0.3 }));
      for (let i = 0; i < 4; i++) p.push(part(cyl(0.06, 0.2, 0.6, 5), BARK_D, { x: Math.cos(i * 1.6) * 0.35, z: Math.sin(i * 1.6) * 0.35, rz: Math.cos(i * 1.6) * 0.6, rx: -Math.sin(i * 1.6) * 0.6 }));
    }
    canopy(p, lo, [0x4f8f2f, 0x5c9e35, 0x447f28], 0, 4.9, 0, 2.2, 6, 1);
    return p;
  },
  cherry: (lo) => {
    const p: Part[] = [part(cyl(0.2, 0.36, 3.2, lo ? 5 : 8), 0x4a2f24, { rz: 0.06 })];
    if (!lo) p.push(part(cyl(0.07, 0.14, 1.7, 5), 0x4a2f24, { x: 0.4, y: 2.3, rz: -0.9 }));
    canopy(p, lo, [0xf3a6c8, 0xf7bcd6, 0xe98cb6], 0, 4.3, 0, 2.0, 6, 3);
    return p;
  },
  birch: (lo) => {
    const p: Part[] = [part(cyl(0.18, 0.26, 5.5, lo ? 5 : 8), 0xe8e4da)];
    if (!lo) for (let i = 0; i < 6; i++) p.push(part(box(0.3, 0.06, 0.3), 0x2b2b2b, { y: 0.6 + i * 0.8, ry: i, s: 1 }));
    canopy(p, lo, [0x9cc94a, 0xb3d45a, 0x86b83e], 0, 6.2, 0, 1.6, 5, 2);
    return p;
  },
  pine: (lo) => {
    const p: Part[] = [part(cyl(0.2, 0.35, 3, lo ? 5 : 7), BARK_D)];
    const tiers = lo ? 2 : 4;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      p.push(part(cone(2.4 * (1 - t * 0.6), 3.6 * (1 - t * 0.3), lo ? 6 : 9), shade(0x2f5e2e, 0.9 + t * 0.2), { y: 2 + i * (lo ? 3.6 : 1.9) }, lo ? 0 : 0.15, i + 7));
    }
    return p;
  },
  snowpine: (lo) => {
    const p: Part[] = [part(cyl(0.2, 0.35, 3, lo ? 5 : 7), BARK_D)];
    const tiers = lo ? 2 : 4;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y = 2 + i * (lo ? 3.6 : 1.9);
      p.push(part(cone(2.4 * (1 - t * 0.6), 3.6 * (1 - t * 0.3), lo ? 6 : 9), shade(0x2c4f3a, 0.9 + t * 0.2), { y }, lo ? 0 : 0.12, i + 3));
      if (!lo) p.push(part(cone(2.0 * (1 - t * 0.6), 2.2 * (1 - t * 0.3), 9), 0xf2f7fb, { y: y + 1.3 * (1 - t * 0.3) }, 0.1, i + 9));
    }
    return p;
  },
  palm: (lo) => {
    const p: Part[] = [];
    const seg = lo ? 3 : 6;
    let x = 0, y = 0;
    for (let i = 0; i < seg; i++) {
      const h = 7.5 / seg;
      p.push(part(cyl(0.2 - i * 0.012, 0.24 - i * 0.012, h, lo ? 5 : 7), i % 2 ? 0x8a6a45 : 0x7a5c3a, { x, y, rz: -0.06 * i }));
      x += Math.sin(0.06 * i) * h; y += Math.cos(0.06 * i) * h;
    }
    const leaves = lo ? 4 : 8;
    for (let i = 0; i < leaves; i++) {
      const a = (i / leaves) * Math.PI * 2;
      const leaf = part(box(0.9, 0.06, 3.6), shade(0x4d9a3a, 0.9 + 0.15 * Math.sin(i * 2)), { x: x + Math.cos(a) * 1.5, y: y - 0.2, z: Math.sin(a) * 1.5, ry: -a + Math.PI / 2, rx: 0, rz: 0 });
      // inclinaison vers le bas
      leaf.rotateX(0); p.push(leaf);
      const tip = part(cone(0.45, 1.8, 4), shade(0x3f8a32, 1), { x: x + Math.cos(a) * 3.4, y: y - 0.9, z: Math.sin(a) * 3.4, rx: Math.sin(a) * 1.9, rz: -Math.cos(a) * 1.9 });
      p.push(tip);
    }
    if (!lo) for (let i = 0; i < 3; i++) p.push(part(sph(0.22, 6, 5), 0x6b4a2a, { x: x + Math.cos(i * 2.1) * 0.35, y: y - 0.45, z: Math.sin(i * 2.1) * 0.35 }));
    return p;
  },
  deadtree: (lo) => {
    const p: Part[] = [part(cyl(0.16, 0.32, 4.2, lo ? 4 : 6), 0x6e6255, { rz: 0.08 })];
    const br = lo ? 2 : 5;
    for (let i = 0; i < br; i++) p.push(part(cyl(0.04, 0.11, 1.8 + (i % 2), 4), 0x5e5348, { x: Math.cos(i * 2.4) * 0.3, y: 2 + i * 0.45, z: Math.sin(i * 2.4) * 0.3, rz: Math.cos(i * 2.4) * 0.9, rx: -Math.sin(i * 2.4) * 0.9 }));
    return p;
  },
  ashtree: (lo) => {
    const p: Part[] = [part(cyl(0.18, 0.34, 4.6, lo ? 4 : 6), 0x1c1817)];
    if (!lo) for (let i = 0; i < 5; i++) p.push(part(box(0.06, 0.5, 0.06), 0xff5a10, { x: Math.cos(i * 1.3) * 0.3, y: 0.6 + i * 0.7, z: Math.sin(i * 1.3) * 0.3, rz: 0.4 * Math.sin(i) }));
    for (let i = 0; i < (lo ? 2 : 6); i++) p.push(part(cyl(0.03, 0.1, 1.6, 4), 0x231d1b, { x: Math.cos(i * 2.2) * 0.25, y: 2.4 + i * 0.35, z: Math.sin(i * 2.2) * 0.25, rz: Math.cos(i * 2.2) * 1.0, rx: -Math.sin(i * 2.2) * 1.0 }));
    return p;
  },
  cactus: (lo) => {
    const s = lo ? 6 : 10;
    const p: Part[] = [part(cyl(0.42, 0.48, 4.2, s), 0x3f8f3a), part(sph(0.42, s, 5), 0x3f8f3a, { y: 4.2, sy: 0.6 })];
    p.push(part(cyl(0.22, 0.26, 1.0, s), 0x3a8535, { x: 0.65, y: 1.7, rz: Math.PI / 2 }), part(cyl(0.22, 0.24, 1.4, s), 0x3a8535, { x: 1.05, y: 1.7 }));
    p.push(part(cyl(0.2, 0.24, 0.8, s), 0x3a8535, { x: -0.55, y: 2.4, rz: -Math.PI / 2 }), part(cyl(0.2, 0.22, 1.1, s), 0x3a8535, { x: -0.92, y: 2.4 }));
    if (!lo) p.push(part(sph(0.18, 6, 5), 0xff5fa2, { y: 4.45 }), part(sph(0.12, 6, 5), 0xffd23f, { x: 1.05, y: 3.15 }));
    return p;
  },
  giantshroom: (lo) => {
    const p: Part[] = [part(cyl(0.35, 0.55, 4.2, lo ? 6 : 10), 0xe9e0cf)];
    const cap = new THREE.SphereGeometry(2.3, lo ? 8 : 14, lo ? 4 : 7, 0, Math.PI * 2, 0, Math.PI / 2);
    p.push(part(cap, 0x9b3fd1, { y: 3.9, sy: 0.65 }));
    p.push(part(cyl(2.2, 2.2, 0.12, lo ? 8 : 14), 0xd8c8e8, { y: 3.85 }));
    if (!lo) for (let i = 0; i < 9; i++) { const a = i * 2.39, r = 0.4 + (i % 3) * 0.55; p.push(part(sph(0.2, 6, 4), 0xfff4d6, { x: Math.cos(a) * r, y: 3.9 + 1.45 * Math.sqrt(Math.max(0, 1 - (r / 2.3) ** 2)) * 0.95, z: Math.sin(a) * r, sy: 0.5 })); }
    return p;
  },
  crystaltree: (lo) => {
    const p: Part[] = [part(cyl(0.18, 0.45, 4.5, 6), 0x5a3e7a)];
    const n = lo ? 3 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.39, y = 3.6 + (i % 4) * 0.8, l = 1.4 + (i % 3) * 0.5;
      const col = i % 3 === 0 ? 0x6fe7ff : i % 3 === 1 ? 0xc86bff : 0xff8ad8;
      p.push(part(octa(0.5), col, { x: Math.cos(a) * 0.9, y, z: Math.sin(a) * 0.9, sy: l * 1.6, rz: Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }));
    }
    p.push(part(octa(0.8), 0x9ff4ff, { y: 6.6, sy: 2.4 }));
    return p;
  },
  willow: (lo) => {
    const p: Part[] = [part(cyl(0.3, 0.6, 3.4, lo ? 5 : 8), 0x4a3c2a, { rz: 0.1 })];
    canopy(p, lo, [0x5e7a2c, 0x6b8a35, 0x52702a], 0.3, 4.8, 0, 2.4, 5, 5);
    const strands = lo ? 4 : 12;
    for (let i = 0; i < strands; i++) { const a = (i / strands) * Math.PI * 2; p.push(part(cone(0.35, 2.8, 4), 0x617f30, { x: 0.3 + Math.cos(a) * 2.2, y: 4.6, z: Math.sin(a) * 2.2, rx: Math.PI })); }
    return p;
  },
  boulder: (lo) => [part(dodeca(1.6, lo ? 0 : 1), 0x8a8478, { sy: 0.75 }, lo ? 0 : 0.5, 3), ...(lo ? [] : [part(dodeca(0.7, 0), 0x7a756b, { x: 1.4, y: -0.1, z: 0.4 }, 0.25, 4), part(ico(1.62, 1), 0x6f8a3a, { y: 0.45, sy: 0.25, s: 0.9 }, 0.3, 5)])],
  rock: (lo) => [part(dodeca(0.55, 0), 0x8f8a80, { sy: 0.6, y: 0.1 }, lo ? 0 : 0.18, 6)],
  sandrock: (lo) => {
    const p: Part[] = [];
    for (let i = 0; i < (lo ? 2 : 4); i++) p.push(part(dodeca(1.5 - i * 0.28, 0), i % 2 ? 0xc98a55 : 0xb9774a, { y: i * 0.75, sy: 0.42, ry: i }, 0.25, i + 10));
    return p;
  },
  icerock: (lo) => [part(ico(1.3, 0), 0x9fd8f2, { sy: 0.9 }, lo ? 0 : 0.4, 12), ...(lo ? [] : [part(octa(0.6), 0xd2f3ff, { x: 0.9, y: 0.6, sy: 1.8, rz: -0.4 })])],
  basalt: (lo) => {
    const p: Part[] = [];
    const n = lo ? 3 : 7;
    for (let i = 0; i < n; i++) { const a = i * 2.1, r = i === 0 ? 0 : 0.7; p.push(part(cyl(0.45, 0.45, 2 + ((i * 7) % 5) * 0.6, 6), i % 2 ? 0x2a2626 : 0x342e2d, { x: Math.cos(a) * r, z: Math.sin(a) * r })); }
    return p;
  },
  crystalcluster: (lo) => {
    const p: Part[] = [part(dodeca(0.8, 0), 0x4b3a5e, { sy: 0.5 })];
    const n = lo ? 3 : 7;
    for (let i = 0; i < n; i++) { const a = i * 2.39; const col = i % 2 ? 0xb46bff : 0x5fe0ff; p.push(part(cyl(0.22, 0.22, 1.2 + (i % 3) * 0.5, 6), col, { x: Math.cos(a) * 0.45, y: 0.2, z: Math.sin(a) * 0.45, rz: Math.cos(a) * 0.45, rx: -Math.sin(a) * 0.45 }), part(cone(0.22, 0.5, 6), col, { x: Math.cos(a) * 0.45 + Math.cos(a) * 0.45 * (1.4 + (i % 3) * 0.5) * 0.43, y: 0.2 + (1.2 + (i % 3) * 0.5) * 0.9, z: Math.sin(a) * 0.45 + Math.sin(a) * 0.45 * (1.4 + (i % 3) * 0.5) * 0.43, rz: Math.cos(a) * 0.45, rx: -Math.sin(a) * 0.45 })); }
    return p;
  },
  iron: (lo) => oreRock(lo, 0x8a5a3c, 0x6b6560),
  copper: (lo) => oreRock(lo, 0x3fb59a, 0x6e6a62),
  goldnode: (lo) => oreRock(lo, 0xffcc33, 0x5e5850, true),
  novium: (lo) => oreRock(lo, 0x4dffe1, 0x2c2838, true),
  bush: (lo) => { const p: Part[] = []; canopy(p, lo, [0x4f8a2e, 0x5b9a35], 0, 0.6, 0, 0.8, 3, 9); return p; },
  berrybush: (lo) => {
    const p: Part[] = []; canopy(p, lo, [0x3f7a2a, 0x4a8a30], 0, 0.6, 0, 0.8, 3, 11);
    if (!lo) for (let i = 0; i < 10; i++) p.push(part(sph(0.08, 5, 4), 0xd8243a, { x: Math.cos(i * 2.4) * 0.7, y: 0.5 + (i % 3) * 0.25, z: Math.sin(i * 2.4) * 0.7 }));
    return p;
  },
  fern: () => { const p: Part[] = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; p.push(part(box(0.22, 0.03, 1.2), shade(0x3d7f2d, 0.9 + (i % 3) * 0.1), { x: Math.cos(a) * 0.5, y: 0.35, z: Math.sin(a) * 0.5, ry: -a + Math.PI / 2, rx: 0.5 })); } return p; },
  flowers: () => { const p: Part[] = []; const cols = [0xff5f7e, 0xffd23f, 0xf4f1ff, 0xa66bff, 0xff9f43]; for (let i = 0; i < 7; i++) { const a = i * 2.39, r = 0.2 + (i % 3) * 0.25; p.push(part(cyl(0.015, 0.02, 0.45, 3), 0x3f8a2a, { x: Math.cos(a) * r, z: Math.sin(a) * r }), part(ico(0.09, 0), cols[i % cols.length], { x: Math.cos(a) * r, y: 0.47, z: Math.sin(a) * r, sy: 0.5 })); } return p; },
  reeds: () => { const p: Part[] = []; for (let i = 0; i < 9; i++) { const a = i * 2.39, r = 0.1 + (i % 4) * 0.12; p.push(part(cyl(0.02, 0.03, 1.6 + (i % 3) * 0.3, 3), 0x7a8f3a, { x: Math.cos(a) * r, z: Math.sin(a) * r, rz: Math.cos(a) * 0.1 })); if (i % 3 === 0) p.push(part(cyl(0.05, 0.05, 0.3, 5), 0x5a3a22, { x: Math.cos(a) * r, y: 1.5, z: Math.sin(a) * r })); } return p; },
  dryshrub: () => { const p: Part[] = []; for (let i = 0; i < 8; i++) { const a = i * 2.39; p.push(part(cyl(0.01, 0.03, 0.9, 3), 0x8a6a40, { rz: Math.cos(a) * 0.7, rx: Math.sin(a) * 0.7 })); } return p; },
  coral: () => { const p: Part[] = []; const cols = [0xff6f91, 0xff9f5a, 0xc86bff]; for (let i = 0; i < 6; i++) { const a = i * 2.39; p.push(part(cyl(0.05, 0.1, 1 + (i % 3) * 0.4, 5), cols[i % 3], { x: Math.cos(a) * 0.25, z: Math.sin(a) * 0.25, rz: Math.cos(a) * 0.5, rx: -Math.sin(a) * 0.5 }), part(sph(0.12, 6, 4), cols[(i + 1) % 3], { x: Math.cos(a) * 0.7, y: 1 + (i % 3) * 0.35, z: Math.sin(a) * 0.7 })); } return p; },
  mushroom: () => { const p: Part[] = []; for (let i = 0; i < 4; i++) { const a = i * 2.2, r = i ? 0.3 : 0; const cap = new THREE.SphereGeometry(0.18 + (i % 2) * 0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); p.push(part(cyl(0.03, 0.04, 0.25, 5), 0xf2ead8, { x: Math.cos(a) * r, z: Math.sin(a) * r }), part(cap, i % 2 ? 0xd8342c : 0xc58a4a, { x: Math.cos(a) * r, y: 0.24, z: Math.sin(a) * r, sy: 0.7 })); } return p; },
  snowbush: (lo) => { const p: Part[] = []; canopy(p, lo, [0xcfe6f0, 0xb9d6e6], 0, 0.55, 0, 0.75, 3, 13); if (!lo) for (let i = 0; i < 8; i++) p.push(part(sph(0.07, 5, 4), 0x4fb8ff, { x: Math.cos(i * 2.4) * 0.65, y: 0.5 + (i % 3) * 0.2, z: Math.sin(i * 2.4) * 0.65 })); return p; },
  icespikes: (lo) => { const p: Part[] = []; for (let i = 0; i < (lo ? 3 : 6); i++) { const a = i * 2.39, r = i ? 0.6 : 0; p.push(part(cone(0.35, 2.6 - (i % 3) * 0.6, 5), i % 2 ? 0xbfeaff : 0x8fd3f5, { x: Math.cos(a) * r, z: Math.sin(a) * r, rz: Math.cos(a) * 0.25, rx: -Math.sin(a) * 0.25 })); } return p; },
  lavavent: () => {
    const p: Part[] = [];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; p.push(part(dodeca(0.55, 0), 0x241f1e, { x: Math.cos(a) * 1.1, z: Math.sin(a) * 1.1, sy: 0.8 }, 0.2, i)); }
    p.push(part(cyl(0.8, 0.9, 0.3, 10), 0xff6a10, { y: 0.1 }));
    return p;
  },
};

function oreRock(lo: boolean, ore: number, rock: number, crystals = false): Part[] {
  const p: Part[] = [part(dodeca(1.0, lo ? 0 : 1), rock, { sy: 0.7 }, lo ? 0 : 0.3, 21)];
  const n = lo ? 3 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39, y = 0.3 + (i % 3) * 0.2;
    if (crystals) p.push(part(octa(0.22), ore, { x: Math.cos(a) * 0.75, y: y + 0.2, z: Math.sin(a) * 0.75, sy: 2.2, rz: Math.cos(a) * 0.6, rx: -Math.sin(a) * 0.6 }));
    else p.push(part(dodeca(0.22, 0), ore, { x: Math.cos(a) * 0.82, y, z: Math.sin(a) * 0.82 }));
  }
  return p;
}

const SWAY: Record<string, number> = { oak: 0.02, cherry: 0.02, birch: 0.025, pine: 0.012, snowpine: 0.01, palm: 0.03, willow: 0.03, giantshroom: 0.006, bush: 0.06, berrybush: 0.06, fern: 0.12, flowers: 0.15, reeds: 0.12, dryshrub: 0.08, coral: 0.05, snowbush: 0.05, deadtree: 0.006, ashtree: 0.004 };
const EMISSIVE: Record<string, number> = { crystaltree: 0.9, crystalcluster: 1.1, goldnode: 0.6, novium: 1.4, lavavent: 2.5, ashtree: 1.2, icespikes: 0.15 };
const FLAT = new Set(['boulder', 'rock', 'sandrock', 'icerock', 'basalt', 'crystalcluster', 'iron', 'copper', 'goldnode', 'novium', 'crystaltree', 'icespikes', 'lavavent', 'cactus']);
const NO_FAR = new Set(['fern', 'flowers', 'reeds', 'dryshrub', 'mushroom', 'rock', 'coral']);

export function buildPropModel(id: string): PropModel {
  const builder = B[id];
  const flat = FLAT.has(id);
  const mk = (lo: boolean) => {
    const parts = builder(lo);
    const g = merge(parts, flat);
    const bb = g.boundingBox!;
    if (!flat) bakeAO(g, bb.min.y, bb.max.y, 0.6);
    return g;
  };
  return { near: mk(false), far: NO_FAR.has(id) ? null : mk(true), sway: SWAY[id] ?? 0, emissive: EMISSIVE[id] ?? 0, flat };
}
