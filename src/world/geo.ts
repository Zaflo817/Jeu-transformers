// Kit de géométrie procédurale : pièces colorées par sommet, transformées puis fusionnées en un seul mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Part = THREE.BufferGeometry;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export interface Xf { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number; s?: number }

/** Prépare une géométrie : non indexée → indexée homogène, couleur par sommet, transformée. */
export function part(g: THREE.BufferGeometry, color: number | THREE.Color, xf: Xf = {}, jitter = 0, seed = 1): Part {
  let geo = g.index ? g : g;
  geo.deleteAttribute('uv');
  if (!geo.index) {
    const n = geo.getAttribute('position').count;
    const idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  _e.set(xf.rx ?? 0, xf.ry ?? 0, xf.rz ?? 0);
  _q.setFromEuler(_e);
  const s = xf.s ?? 1;
  _s.set((xf.sx ?? 1) * s, (xf.sy ?? 1) * s, (xf.sz ?? 1) * s);
  _p.set(xf.x ?? 0, xf.y ?? 0, xf.z ?? 0);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  if (jitter > 0) jitterVerts(geo, jitter, seed);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  if (typeof color === 'number') _c.setHex(color); else _c.copy(color);
  for (let i = 0; i < pos.count; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Déplace les sommets de façon cohérente (sommets confondus bougent ensemble). */
export function jitterVerts(geo: THREE.BufferGeometry, amount: number, seed: number): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 4.1) * 43758.5453;
    const h2 = Math.sin(x * 93.989 + y * 67.345 + z * 12.345 + seed * 1.7) * 24634.6345;
    const h3 = Math.sin(x * 43.332 + y * 13.135 + z * 91.123 + seed * 2.9) * 56445.2345;
    pos.setXYZ(i, x + (h - Math.floor(h) - 0.5) * amount, y + (h2 - Math.floor(h2) - 0.5) * amount, z + (h3 - Math.floor(h3) - 0.5) * amount);
  }
}

/** Assombrit les sommets bas (occlusion ambiante cuite) et éclaircit le haut. */
export function bakeAO(geo: THREE.BufferGeometry, y0: number, y1: number, dark = 0.55): void {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    const k = dark + (1 - dark) * t;
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
}

export function merge(parts: Part[], flat = false): THREE.BufferGeometry {
  let g = mergeGeometries(parts, false)!;
  if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  else g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  for (const p of parts) p.dispose();
  return g;
}

/** Fusion qui garde les normales d'origine (pour pièces arrondies). */
export function mergeKeepNormals(parts: Part[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false)!;
  g.computeBoundingSphere();
  g.computeBoundingBox();
  for (const p of parts) p.dispose();
  return g;
}

// Raccourcis de formes.
export const cyl = (rt: number, rb: number, h: number, seg = 8, hseg = 1) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg, hseg); g.translate(0, h / 2, 0); return g; };
export const cone = (r: number, h: number, seg = 8) => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return g; };
export const ico = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const dodeca = (r: number, d = 0) => new THREE.DodecahedronGeometry(r, d);
export const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const octa = (r: number) => new THREE.OctahedronGeometry(r, 0);
export const torus = (r: number, t: number, rs = 6, ts = 12) => new THREE.TorusGeometry(r, t, rs, ts);

/** Teinte légère d'une couleur (variation). */
export function shade(hex: number, k: number): THREE.Color {
  return new THREE.Color(hex).multiplyScalar(k);
}
