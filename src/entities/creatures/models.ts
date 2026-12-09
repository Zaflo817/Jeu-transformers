// Modèles procéduraux des créatures. Chaque sommet porte la partie (aPart) et son pivot (aPivot) :
// l'animation est entièrement calculée dans le vertex shader (instanciée, 1 draw call par espèce).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BodyPlan, CreatureDef } from '../../data/creatures';

// Parties : 0 corps, 1 tête, 2 patte A, 3 patte B, 4 patte C, 5 patte D, 6 queue/rotor, 7 aile/bras G, 8 aile/bras D, 9 lumière
export const PART = { body: 0, head: 1, legA: 2, legB: 3, legC: 4, legD: 5, tail: 6, wingL: 7, wingR: 8, glow: 9 } as const;

interface Piece { g: THREE.BufferGeometry; c: THREE.Color; part: number; pivot: [number, number, number] }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function X(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  _q.setFromEuler(_e.set(rx, ry, rz));
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)));
  return g;
}
const S = (r = 0.5, d = 1) => new THREE.IcosahedronGeometry(r, d);
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const C = (rt: number, rb: number, h: number, s = 7) => new THREE.CylinderGeometry(rt, rb, h, s);
const K = (r: number, h: number, s = 6) => new THREE.ConeGeometry(r, h, s);
const O = (r: number) => new THREE.OctahedronGeometry(r, 0);


class Builder {
  pieces: Piece[] = [];
  constructor(public c1: THREE.Color, public c2: THREE.Color, public c3: THREE.Color) {}
  add(g: THREE.BufferGeometry, c: THREE.Color, part: number, pivot: [number, number, number] = [0, 0, 0]): void { this.pieces.push({ g, c, part, pivot }); }
  /** Patte : cylindre de la hanche (pivot) jusqu'au sol, avec pied. */
  leg(x: number, y: number, z: number, part: number, len: number, r: number, c = this.c1, foot = this.c2): void {
    this.add(X(C(r, r * 0.75, len), x, y - len / 2, z), c, part, [x, y, z]);
    this.add(X(S(r * 1.2, 0), x, y - len + r * 0.4, z + r * 0.4, 1, 0.6, 1.4), foot, part, [x, y, z]);
  }
  eyes(x: number, y: number, z: number, r = 0.06): void {
    for (const sx of [-1, 1]) this.add(X(S(r, 1), x * sx, y, z), this.c3, PART.glow, [0, y, z]);
  }
  build(): THREE.BufferGeometry {
    const geos: THREE.BufferGeometry[] = [];
    for (const p of this.pieces) {
      let g = p.g;
      g.deleteAttribute('uv');
      if (g.index) g = g.toNonIndexed();
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3), part = new Float32Array(n), piv = new Float32Array(n * 3);
      const pos = g.getAttribute('position');
      for (let i = 0; i < n; i++) {
        // occlusion ambiante cuite : dessous plus sombre
        const ao = 0.72 + 0.28 * Math.min(1, Math.max(0, pos.getY(i) / 1.2));
        col[i * 3] = p.c.r * ao; col[i * 3 + 1] = p.c.g * ao; col[i * 3 + 2] = p.c.b * ao;
        part[i] = p.part;
        piv[i * 3] = p.pivot[0]; piv[i * 3 + 1] = p.pivot[1]; piv[i * 3 + 2] = p.pivot[2];
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
      g.setAttribute('aPivot', new THREE.BufferAttribute(piv, 3));
      g.computeVertexNormals();
      geos.push(g);
    }
    const out = mergeGeometries(geos, false)!;
    for (const g of geos) g.dispose();
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }
}

/** Caractéristiques propres à certaines espèces. */
const FEATURES: Record<string, string[]> = {
  bondillon: ['ears'], cornebuffle: ['horns', 'hump'], picoreur: ['crest'], rouillard: ['antenna'], glouton: [], taupe: ['drill'],
  cerf: ['antlers', 'moss'], sanglier: ['tusks', 'plates'], sylvain: ['branches', 'moss'], araignee: [], hibou: ['tufts'], loupecorce: ['bark', 'ears'],
  crabe: ['coral'], mouette: ['crest'], tortue: ['shellrock'], pinceacier: ['plates'], lanterne: ['lure'],
  crapaud: ['sac'], serpent: [], moustique: ['proboscis', 'antenna'], champignard: ['cap'], heron: ['crest'],
  scarabee: ['horns1'], dromadrille: ['hump', 'tank'], vautour: ['crest'], scorpion: ['stinger'], golemsable: ['sand'], fennec: ['bigears'],
  prismouflon: ['crystalhorns'], libellule: [], gardienprisme: ['crystals'], tisseuse: ['crystals'], gelquartz: ['crystals'],
  yak: ['horns', 'fur'], pingouin: [], loupblizzard: ['ears', 'fur'], titanglace: ['crystals'], chouette: ['tufts'],
  salamandre: ['spikes'], golemmagma: ['spikes'], chauvesouris: ['bigears'], verlave: ['spikes'], cracheur: ['vents'],
  ombre: ['wisps'], rodeur: ['spikes', 'wisps'],
};

function quad(b: Builder, f: string[], long = 1): void {
  const { c1, c2 } = b;
  b.add(X(S(0.5, 1), 0, 0.82, 0, 0.62, 0.5, 0.95 * long), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.72, 0.05, 0.5, 0.36, 0.8 * long), c2, PART.body); // ventre
  const hz = 0.55 * long;
  b.add(X(S(0.3, 1), 0, 1.05, hz + 0.08, 0.95, 0.85, 1.15), c1, PART.head, [0, 0.95, hz - 0.1]);
  b.add(X(S(0.16, 1), 0, 0.96, hz + 0.32, 1, 0.8, 1.1), c2, PART.head, [0, 0.95, hz - 0.1]); // museau
  b.eyes(0.13, 1.12, hz + 0.26, 0.055);
  for (const [x, z, p] of [[-0.2, 0.32, PART.legA], [0.2, 0.32, PART.legB], [-0.2, -0.32, PART.legB], [0.2, -0.32, PART.legA]] as const) b.leg(x, 0.68, z * long, p, 0.66, 0.085);
  b.add(X(K(0.08, 0.45), 0, 0.92, -0.5 * long, 1, 1, 1, -2.2), c1, PART.tail, [0, 0.92, -0.45 * long]);
  feats(b, f, 1.05, hz + 0.08, 0.82);
}

function biped(b: Builder, f: string[]): void {
  const { c1, c2 } = b;
  b.add(X(S(0.5, 1), 0, 1.15, 0, 0.62, 0.72, 0.48), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 1.05, 0.1, 0.42, 0.5, 0.3), c2, PART.body);
  b.add(X(S(0.3, 1), 0, 1.72, 0.04), c1, PART.head, [0, 1.55, 0]);
  b.eyes(0.1, 1.76, 0.24, 0.05);
  b.leg(-0.17, 0.82, 0, PART.legA, 0.8, 0.09);
  b.leg(0.17, 0.82, 0, PART.legB, 0.8, 0.09);
  for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) {
    b.add(X(C(0.07, 0.06, 0.62), sx * 0.38, 1.12, 0, 1, 1, 1, 0, 0, sx * 0.15), c1, p, [sx * 0.36, 1.4, 0]);
    b.add(X(S(0.1, 0), sx * 0.42, 0.8, 0.02), c2, p, [sx * 0.36, 1.4, 0]);
  }
  feats(b, f, 1.72, 0.04, 1.15);
}

function bird(b: Builder, f: string[]): void {
  const { c1, c2, c3 } = b;
  b.add(X(S(0.5, 1), 0, 0.62, 0, 0.5, 0.48, 0.72), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.56, 0.08, 0.38, 0.36, 0.5), c2, PART.body);
  b.add(X(C(0.08, 0.1, 0.3), 0, 0.92, 0.24, 1, 1, 1, 0.4), c1, PART.head, [0, 0.8, 0.2]);
  b.add(X(S(0.17, 1), 0, 1.08, 0.32), c1, PART.head, [0, 0.8, 0.2]);
  b.add(X(K(0.06, 0.2, 4), 0, 1.06, 0.5, 1, 1, 1, Math.PI / 2), c3.clone().lerp(new THREE.Color(0xffb53f), 0.6), PART.head, [0, 0.8, 0.2]);
  b.eyes(0.09, 1.12, 0.42, 0.04);
  b.leg(-0.1, 0.42, 0, PART.legA, 0.42, 0.035, c2, c2);
  b.leg(0.1, 0.42, 0, PART.legB, 0.42, 0.035, c2, c2);
  for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) {
    b.add(X(B(0.7, 0.05, 0.42), sx * 0.52, 0.72, -0.02, 1, 1, 1, 0, 0, sx * -0.15), c1, p, [sx * 0.2, 0.72, 0]);
    b.add(X(B(0.5, 0.04, 0.3), sx * 0.75, 0.7, -0.12, 1, 1, 1, 0, 0, sx * -0.2), c2, p, [sx * 0.2, 0.72, 0]);
  }
  b.add(X(B(0.3, 0.04, 0.36), 0, 0.68, -0.48, 1, 1, 1, 0.3), c2, PART.tail, [0, 0.66, -0.32]);
  feats(b, f, 1.08, 0.32, 0.62);
}

function insect(b: Builder, f: string[], flying: boolean): void {
  const { c1, c2 } = b;
  b.add(X(S(0.5, 1), 0, 0.42, -0.35, 0.6, 0.38, 0.72), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.42, 0.12, 0.42, 0.3, 0.38), c2, PART.body);
  b.add(X(S(0.2, 1), 0, 0.42, 0.42, 1.1, 0.85, 1), c1, PART.head, [0, 0.42, 0.3]);
  b.eyes(0.12, 0.5, 0.56, 0.05);
  for (const sx of [-1, 1]) b.add(X(K(0.04, 0.22, 4), sx * 0.09, 0.34, 0.66, 1, 1, 1, Math.PI / 2, 0, sx * 0.3), c2, PART.head, [0, 0.42, 0.3]);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) {
    const z = 0.22 - i * 0.2, part = (i % 2 === 0) === (sx < 0) ? PART.legA : PART.legB;
    b.add(X(C(0.035, 0.03, 0.5), sx * 0.38, 0.48, z, 1, 1, 1, 0, 0, sx * 1.1), c1, part, [sx * 0.18, 0.42, z]);
    b.add(X(C(0.03, 0.02, 0.45), sx * 0.62, 0.22, z, 1, 1, 1, 0, 0, sx * -0.35), c1, part, [sx * 0.18, 0.42, z]);
  }
  if (flying) for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) {
    b.add(X(S(0.5, 0), sx * 0.45, 0.62, -0.1, 0.8, 0.04, 0.28), b.c3.clone().multiplyScalar(1.2), p, [sx * 0.1, 0.6, -0.05]);
    b.add(X(S(0.5, 0), sx * 0.4, 0.6, -0.35, 0.65, 0.04, 0.22), b.c3.clone().multiplyScalar(1.1), p, [sx * 0.1, 0.6, -0.05]);
  }
  feats(b, f, 0.5, 0.42, 0.42);
}

function blob(b: Builder, f: string[]): void {
  b.add(X(S(0.5, 2), 0, 0.45, 0, 1.15, 0.92, 1.15), b.c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.42, 0.06, 0.8, 0.6, 0.85), b.c2, PART.body);
  b.eyes(0.17, 0.62, 0.44, 0.08);
  feats(b, f, 0.85, 0, 0.45);
}

function serpent(b: Builder, f: string[]): void {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), r = 0.26 * (1 - t * 0.7);
    b.add(X(S(r, 1), 0, r * 0.9, -t * 2.4 + 0.2, 1, 0.85, 1.25), i % 2 ? b.c1 : b.c1.clone().multiplyScalar(0.85), PART.body);
  }
  b.add(X(S(0.26, 1), 0, 0.3, 0.55, 1.05, 0.75, 1.4), b.c1, PART.head, [0, 0.25, 0.35]);
  b.add(X(S(0.2, 1), 0, 0.22, 0.62, 0.9, 0.5, 1.2), b.c2, PART.head, [0, 0.25, 0.35]);
  b.eyes(0.14, 0.42, 0.72, 0.045);
  feats(b, f, 0.5, 0.0, 0.3);
}

function drone(b: Builder, f: string[]): void {
  const { c1, c2, c3 } = b;
  b.add(X(S(0.45, 1), 0, 1.2, 0, 1, 0.75, 1.1), c1, PART.body);
  b.add(X(C(0.5, 0.5, 0.12, 10), 0, 1.2, 0), c2, PART.body);
  b.add(X(S(0.16, 1), 0, 1.18, 0.4), c3, PART.glow, [0, 1.2, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.add(X(C(0.03, 0.03, 0.5), sx * 0.42, 1.32, sz * 0.42, 1, 1, 1, sz * 0.8, 0, -sx * 0.8), c2, PART.body);
    b.add(X(C(0.24, 0.24, 0.02, 10), sx * 0.6, 1.5, sz * 0.6), c2.clone().multiplyScalar(1.4), PART.tail, [sx * 0.6, 1.5, sz * 0.6]);
  }
  feats(b, f, 1.45, 0, 1.2);
}

function golem(b: Builder, f: string[]): void {
  const { c1, c2, c3 } = b;
  b.add(X(O(0.6), 0, 1.45, 0, 1.15, 1, 0.85), c1, PART.body);
  b.add(X(O(0.4), 0, 1.0, 0, 1, 0.8, 0.85), c2, PART.body);
  b.add(X(O(0.18), 0, 1.45, 0.46), c3, PART.glow, [0, 1.45, 0]);
  b.add(X(O(0.3), 0, 2.08, 0.1, 1, 0.85, 1), c1, PART.head, [0, 1.9, 0]);
  b.eyes(0.1, 2.1, 0.34, 0.05);
  for (const [sx, p] of [[-1, PART.legA], [1, PART.legB]] as const) {
    b.add(X(O(0.24), sx * 0.3, 0.55, 0, 1, 1.6, 1), c2, p, [sx * 0.3, 0.95, 0]);
    b.add(X(B(0.4, 0.18, 0.5), sx * 0.3, 0.1, 0.05), c1, p, [sx * 0.3, 0.95, 0]);
  }
  for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) {
    b.add(X(O(0.24), sx * 0.82, 1.5, 0, 1, 1.1, 1), c1, p, [sx * 0.7, 1.75, 0]);
    b.add(X(O(0.22), sx * 0.88, 1.05, 0.06, 1, 1.4, 1), c2, p, [sx * 0.7, 1.75, 0]);
    b.add(X(O(0.26), sx * 0.9, 0.66, 0.1), c1, p, [sx * 0.7, 1.75, 0]);
  }
  feats(b, f, 2.08, 0.1, 1.45);
}

function crab(b: Builder, f: string[]): void {
  const { c1, c2 } = b;
  b.add(X(S(0.5, 1), 0, 0.5, 0, 1.15, 0.5, 0.85), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.42, 0, 1.0, 0.3, 0.75), c2, PART.body);
  for (const sx of [-1, 1]) b.add(X(C(0.025, 0.025, 0.22), sx * 0.12, 0.78, 0.3), c2, PART.head, [0, 0.6, 0.3]);
  b.eyes(0.12, 0.9, 0.3, 0.05);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) {
    const z = 0.18 - i * 0.18, part = (i % 2 === 0) === (sx < 0) ? PART.legA : PART.legB;
    b.add(X(C(0.04, 0.03, 0.55), sx * 0.75, 0.36, z, 1, 1, 1, 0, 0, sx * 1.0), c1, part, [sx * 0.5, 0.45, z]);
  }
  for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) {
    b.add(X(C(0.06, 0.05, 0.4), sx * 0.5, 0.52, 0.45, 1, 1, 1, 1.2, 0, 0), c1, p, [sx * 0.45, 0.5, 0.3]);
    b.add(X(S(0.2, 1), sx * 0.52, 0.56, 0.75, 1, 0.7, 1.4), c1.clone().multiplyScalar(1.1), p, [sx * 0.45, 0.5, 0.3]);
    b.add(X(K(0.08, 0.25, 5), sx * 0.58, 0.6, 0.95, 1, 1, 1, Math.PI / 2), c2, p, [sx * 0.45, 0.5, 0.3]);
  }
  feats(b, f, 0.75, 0, 0.5);
}

function fish(b: Builder, f: string[]): void {
  b.add(X(S(0.5, 1), 0, 0.5, 0, 0.42, 0.55, 1), b.c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.42, 0.06, 0.3, 0.35, 0.8), b.c2, PART.body);
  b.add(X(B(0.04, 0.5, 0.35), 0, 0.5, -0.6, 1, 1, 1, 0.2), b.c2, PART.tail, [0, 0.5, -0.4]);
  b.add(X(B(0.04, 0.25, 0.3), 0, 0.82, -0.05), b.c2, PART.body);
  b.eyes(0.17, 0.6, 0.3, 0.05);
  feats(b, f, 0.8, 0.3, 0.5);
}

/** Ajoute les attributs spécifiques (cornes, oreilles…) près de la tête (hy, hz) ou du dos (by). */
function feats(b: Builder, f: string[], hy: number, hz: number, by: number): void {
  const { c1, c2, c3 } = b;
  const horn = new THREE.Color(0xe8dcc0), cry = c3.clone().multiplyScalar(1.2);
  const H = PART.head, piv: [number, number, number] = [0, hy - 0.1, hz - 0.15];
  for (const k of f) {
    if (k === 'ears' || k === 'bigears') for (const sx of [-1, 1]) b.add(X(K(0.07, k === 'bigears' ? 0.42 : 0.3, 4), sx * 0.14, hy + 0.2, hz - 0.05, 1, 1, 0.5, 0, 0, sx * -0.3), c1, H, piv);
    if (k === 'horns' || k === 'horns1') for (const sx of k === 'horns1' ? [0] : [-1, 1]) b.add(X(K(0.06, 0.34, 5), sx * 0.2, hy + 0.12, hz, 1, 1, 1, 0.4, 0, sx * -0.9), horn, H, piv);
    if (k === 'antlers') for (const sx of [-1, 1]) { b.add(X(C(0.025, 0.035, 0.45), sx * 0.15, hy + 0.3, hz - 0.05, 1, 1, 1, -0.2, 0, sx * -0.4), horn, H, piv); b.add(X(C(0.02, 0.025, 0.22), sx * 0.3, hy + 0.42, hz + 0.05, 1, 1, 1, 0.6, 0, sx * -0.9), horn, H, piv); }
    if (k === 'crystalhorns') for (const sx of [-1, 1]) b.add(X(O(0.12), sx * 0.2, hy + 0.2, hz - 0.05, 0.6, 1.8, 0.6, 0, 0, sx * -0.5), cry, PART.glow, piv);
    if (k === 'tusks') for (const sx of [-1, 1]) b.add(X(K(0.04, 0.22, 4), sx * 0.12, hy - 0.12, hz + 0.3, 1, 1, 1, -1.2), horn, H, piv);
    if (k === 'crest' || k === 'tufts') b.add(X(K(0.06, 0.2, 4), 0, hy + 0.16, hz - 0.04, 1, 1, 1, -0.4), c3, H, piv);
    if (k === 'antenna') for (const sx of [-1, 1]) b.add(X(C(0.012, 0.012, 0.35), sx * 0.1, hy + 0.2, hz - 0.05, 1, 1, 1, -0.3, 0, sx * -0.3), c2, H, piv);
    if (k === 'hump') b.add(X(S(0.3, 1), 0, by + 0.32, -0.05, 1, 0.8, 1.2), c1, PART.body);
    if (k === 'tank') b.add(X(C(0.12, 0.12, 0.5, 8), 0, by + 0.42, -0.1, 1, 1, 1, Math.PI / 2), c3, PART.glow);
    if (k === 'plates' || k === 'bark') for (let i = 0; i < 3; i++) b.add(X(B(0.32, 0.08, 0.22), 0, by + 0.25, 0.25 - i * 0.28, 1, 1, 1, 0.15), k === 'bark' ? new THREE.Color(0x6b4423) : new THREE.Color(0x9aa3ae), PART.body);
    if (k === 'moss' || k === 'fur') b.add(X(S(0.42, 1), 0, by + 0.12, -0.05, 1, 0.55, 1.2), k === 'moss' ? new THREE.Color(0x4f8f3a) : c1.clone().lerp(new THREE.Color(0xffffff), 0.35), PART.body);
    if (k === 'shellrock') b.add(X(new THREE.DodecahedronGeometry(0.55, 0), 0, by + 0.35, 0, 1.2, 0.8, 1.3), new THREE.Color(0x8f8a80), PART.body);
    if (k === 'coral') for (let i = 0; i < 3; i++) b.add(X(K(0.06, 0.3, 5), (i - 1) * 0.25, by + 0.28, -0.1, 1, 1, 1, 0, 0, (i - 1) * 0.4), c3, PART.body);
    if (k === 'spikes' || k === 'crystals') for (let i = 0; i < 4; i++) b.add(X(k === 'crystals' ? O(0.14) : K(0.07, 0.28, 4), Math.sin(i * 2.1) * 0.15, by + 0.3, 0.2 - i * 0.18, k === 'crystals' ? 0.7 : 1, k === 'crystals' ? 1.8 : 1, k === 'crystals' ? 0.7 : 1, -0.3), k === 'crystals' ? cry : c3, k === 'crystals' ? PART.glow : PART.body);
    if (k === 'branches') for (const sx of [-1, 1]) b.add(X(C(0.03, 0.05, 0.55), sx * 0.2, hy + 0.35, hz - 0.1, 1, 1, 1, 0, 0, sx * -0.5), new THREE.Color(0x6b4423), H, piv);
    if (k === 'cap') b.add(X(S(0.45, 1), 0, hy + 0.12, 0, 1.2, 0.45, 1.2), c1.clone().multiplyScalar(1.1), H, piv);
    if (k === 'stinger') { b.add(X(C(0.06, 0.08, 0.6), 0, by + 0.45, -0.75, 1, 1, 1, -0.6), c1, PART.tail, [0, by, -0.6]); b.add(X(K(0.07, 0.25, 5), 0, by + 0.78, -0.62, 1, 1, 1, 2.4), c3, PART.tail, [0, by, -0.6]); }
    if (k === 'drill') b.add(X(K(0.1, 0.32, 6), 0, hy - 0.05, hz + 0.38, 1, 1, 1, Math.PI / 2), new THREE.Color(0xc0c6cf), H, piv);
    if (k === 'lure') { b.add(X(C(0.01, 0.01, 0.4), 0, hy + 0.12, hz + 0.1, 1, 1, 1, 0.8), c2, H, piv); b.add(X(S(0.07, 1), 0, hy + 0.25, hz + 0.32), c3, PART.glow, piv); }
    if (k === 'sac') b.add(X(S(0.18, 1), 0, hy - 0.2, hz + 0.18, 1.1, 0.8, 0.8), c3.clone().lerp(new THREE.Color(0xffffff), 0.3), H, piv);
    if (k === 'proboscis') b.add(X(C(0.01, 0.02, 0.35), 0, hy - 0.05, hz + 0.3, 1, 1, 1, Math.PI / 2 + 0.3), c2, H, piv);
    if (k === 'vents') for (let i = 0; i < 3; i++) b.add(X(C(0.06, 0.08, 0.14), Math.cos(i * 2.1) * 0.25, by + 0.32, Math.sin(i * 2.1) * 0.25), c3, PART.glow);
    if (k === 'sand') b.add(X(S(0.5, 0), 0, by + 0.25, -0.15, 1.3, 0.4, 1), c2, PART.body);
    if (k === 'wisps') for (let i = 0; i < 3; i++) b.add(X(K(0.08, 0.4, 4), (i - 1) * 0.2, by + 0.35, -0.2, 1, 1, 1, -0.5, 0, (i - 1) * 0.4), c3, PART.glow);
  }
}

const PLANS: Record<BodyPlan, (b: Builder, f: string[], def: CreatureDef) => void> = {
  quad: (b, f, d) => quad(b, f, d.id === 'dromadrille' || d.id === 'cornebuffle' || d.id === 'yak' ? 1.2 : d.id === 'bondillon' || d.id === 'fennec' ? 0.85 : 1),
  biped: (b, f, d) => (d.id === 'pingouin' ? penguin(b) : biped(b, f)),
  bird: (b, f) => bird(b, f),
  insect: (b, f, d) => insect(b, f, !!d.flying),
  blob: (b, f) => blob(b, f),
  serpent: (b, f) => serpent(b, f),
  drone: (b, f) => drone(b, f),
  golem: (b, f) => golem(b, f),
  crab: (b, f) => crab(b, f),
  fish: (b, f) => fish(b, f),
};

function penguin(b: Builder): void {
  const { c1, c2 } = b;
  b.add(X(S(0.5, 1), 0, 0.62, 0, 0.62, 0.75, 0.55), c1, PART.body);
  b.add(X(S(0.5, 1), 0, 0.6, 0.1, 0.48, 0.62, 0.4), c2, PART.body);
  b.add(X(S(0.25, 1), 0, 1.12, 0.02), c1, PART.head, [0, 1.0, 0]);
  b.add(X(K(0.06, 0.18, 4), 0, 1.08, 0.3, 1, 1, 1, Math.PI / 2), new THREE.Color(0xffb53f), PART.head, [0, 1.0, 0]);
  b.eyes(0.09, 1.16, 0.2, 0.04);
  b.leg(-0.12, 0.2, 0.05, PART.legA, 0.2, 0.06, new THREE.Color(0xffb53f), new THREE.Color(0xffb53f));
  b.leg(0.12, 0.2, 0.05, PART.legB, 0.2, 0.06, new THREE.Color(0xffb53f), new THREE.Color(0xffb53f));
  for (const [sx, p] of [[-1, PART.wingL], [1, PART.wingR]] as const) b.add(X(B(0.06, 0.42, 0.2), sx * 0.33, 0.68, 0, 1, 1, 1, 0, 0, sx * 0.2), c1, p, [sx * 0.3, 0.85, 0]);
}

const cache = new Map<string, THREE.BufferGeometry>();

/** Géométrie (mise en cache) d'une espèce ; `boss` ajoute des attributs plus imposants. */
export function creatureGeometry(def: CreatureDef, boss = false): THREE.BufferGeometry {
  const key = def.id + (boss ? ':boss' : '');
  let g = cache.get(key);
  if (g) return g;
  const b = new Builder(new THREE.Color(def.colors[0]), new THREE.Color(def.colors[1]), new THREE.Color(def.colors[2]));
  const f = [...(FEATURES[def.id] ?? [])];
  if (boss) f.push(def.element === 'fire' || def.element === 'void' ? 'spikes' : def.element === 'ice' || def.element === 'storm' ? 'crystals' : 'plates');
  PLANS[def.body](b, f, def);
  g = b.build();
  cache.set(key, g);
  return g;
}

export function disposeCreatureGeometries(): void {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}
