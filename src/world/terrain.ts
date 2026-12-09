// Terrain streamé : quadtree de nœuds (2048 → 128 m), 64 segments par nœud, générés dans les workers.
import * as THREE from 'three';
import { buildTerrainIndex, type TerrainResult } from './terrainBuild';
import type { WorkerPool } from './workers';
import type { WorldGen } from './worldgen';

const ROOT = 2048;
const MIN = 128;
const SPLIT = 1.05;

interface TNode {
  key: string;
  size: number;
  ix: number;
  iz: number;
  mesh: THREE.Mesh | null;
  pending: boolean;
  lastUsed: number;
}

const NOISE_GLSL = `
float tHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x), f.y); }
`;

export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.0 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vTW;\nvarying vec3 vTN;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normal;',
    );
    shader.fragmentShader = 'varying vec3 vTW;\nvarying vec3 vTN;\n' + NOISE_GLSL + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0001)), vec3(2.2)); // couleurs du worker en sRGB
       float tn1 = tNoise(vTW.xz * 0.45), tn2 = tNoise(vTW.xz * 2.3), tn3 = tNoise(vTW.xz * 0.06);
       float tSlope = 1.0 - clamp(vTN.y, 0.0, 1.0);
       float strata = tNoise(vec2(vTW.y * 1.7, (vTW.x + vTW.z) * 0.08));
       diffuseColor.rgb *= 0.8 + 0.2 * tn1 + 0.14 * tn2 + 0.12 * (tn3 - 0.5);
       diffuseColor.rgb *= mix(1.0, 0.78 + 0.35 * strata, smoothstep(0.2, 0.45, tSlope));
       // Sable mouillé au bord de l'eau.
       diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(-0.2, 0.9, vTW.y));`,
    );
  };
  m.customProgramCacheKey = () => 'nc-terrain-v1';
  return m;
}

export class Terrain {
  readonly group = new THREE.Group();
  readonly material = createTerrainMaterial();
  private index = new THREE.BufferAttribute(buildTerrainIndex(), 1);
  private nodes = new Map<string, TNode>();
  private visible = new Set<TNode>();
  private queue: TNode[] = [];
  private inflight = 0;
  private frame = 0;
  viewDistance = 1600;
  castShadows = true;
  /** Nombre de nœuds visibles prêts (pour l'écran de chargement). */
  readyCount = 0;
  desiredCount = 0;

  constructor(private pool: WorkerPool, private gen: WorldGen) {
    this.group.name = 'terrain';
  }

  private getNode(size: number, ix: number, iz: number): TNode {
    const key = size + ':' + ix + ':' + iz;
    let n = this.nodes.get(key);
    if (!n) { n = { key, size, ix, iz, mesh: null, pending: false, lastUsed: 0 }; this.nodes.set(key, n); }
    return n;
  }

  private distToNode(n: TNode, x: number, z: number): number {
    const x0 = n.ix * n.size, z0 = n.iz * n.size;
    const dx = Math.max(x0 - x, 0, x - (x0 + n.size)), dz = Math.max(z0 - z, 0, z - (z0 + n.size));
    return Math.hypot(dx, dz);
  }

  update(x: number, z: number, y = 0): void {
    this.frame++;
    const desired: TNode[] = [];
    const lift = Math.max(0, y - 120) * 0.6; // en altitude, on voit loin : moins de détail utile
    const visit = (size: number, ix: number, iz: number) => {
      const n = this.getNode(size, ix, iz);
      const d = this.distToNode(n, x, z);
      if (d > this.viewDistance) return;
      if (size > MIN && d + lift < size * SPLIT) {
        const h = size / 2;
        visit(h, ix * 2, iz * 2); visit(h, ix * 2 + 1, iz * 2); visit(h, ix * 2, iz * 2 + 1); visit(h, ix * 2 + 1, iz * 2 + 1);
      } else desired.push(n);
    };
    const r0 = Math.floor(-5120 / ROOT), r1 = Math.floor(5119 / ROOT);
    for (let i = r0; i <= r1; i++) for (let j = r0; j <= r1; j++) visit(ROOT, i, j);

    // Demandes de génération (les plus proches d'abord).
    for (const n of desired) {
      n.lastUsed = this.frame;
      if (!n.mesh && !n.pending) { n.pending = true; this.queue.push(n); }
    }
    if (this.queue.length) {
      this.queue.sort((a, b) => this.distToNode(a, x, z) / a.size - this.distToNode(b, x, z) / b.size);
      while (this.queue.length && this.inflight < this.pool.size * 3) this.dispatch(this.queue.shift()!);
    }

    // Visibilité avec repli sur un ancêtre prêt pour éviter les trous.
    const show = new Set<TNode>();
    const fallback = new Set<TNode>();
    let ready = 0;
    for (const n of desired) {
      if (n.mesh) { ready++; continue; }
      let s = n.size * 2, ix = Math.floor(n.ix / 2), iz = Math.floor(n.iz / 2), found: TNode | null = null;
      while (s <= ROOT) {
        const a = this.nodes.get(s + ':' + ix + ':' + iz);
        if (a?.mesh) { found = a; break; }
        s *= 2; ix = Math.floor(ix / 2); iz = Math.floor(iz / 2);
      }
      if (found) { fallback.add(found); found.lastUsed = this.frame; }
      else {
        const h = n.size / 2;
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const c = this.nodes.get(h + ':' + (n.ix * 2 + a) + ':' + (n.iz * 2 + b));
          if (c?.mesh) { show.add(c); c.lastUsed = this.frame; }
        }
      }
    }
    this.readyCount = ready;
    this.desiredCount = desired.length;
    for (const n of desired) {
      if (!n.mesh) continue;
      let s = n.size * 2, ix = Math.floor(n.ix / 2), iz = Math.floor(n.iz / 2), covered = false;
      while (s <= ROOT) {
        const a = this.nodes.get(s + ':' + ix + ':' + iz);
        if (a && fallback.has(a)) { covered = true; break; }
        s *= 2; ix = Math.floor(ix / 2); iz = Math.floor(iz / 2);
      }
      if (!covered) show.add(n);
    }
    for (const f of fallback) show.add(f);
    for (const n of this.visible) if (!show.has(n) && n.mesh) n.mesh.visible = false;
    for (const n of show) if (n.mesh) n.mesh.visible = true;
    this.visible = show;

    // Libération des nœuds inutilisés.
    if (this.frame % 120 === 0 && this.nodes.size > 260) {
      for (const [k, n] of this.nodes) {
        if (this.frame - n.lastUsed > 600 && !n.pending && !show.has(n)) {
          if (n.mesh) { this.group.remove(n.mesh); n.mesh.geometry.dispose(); }
          this.nodes.delete(k);
        }
      }
    }
  }

  private dispatch(n: TNode): void {
    this.inflight++;
    const x0 = n.ix * n.size, z0 = n.iz * n.size;
    this.pool.request<TerrainResult>({ type: 'terrain', x0, z0, size: n.size }).then((r) => {
      this.inflight--;
      n.pending = false;
      if (!this.nodes.has(n.key)) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(r.positions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(r.normals, 3, true));
      g.setAttribute('color', new THREE.BufferAttribute(r.colors, 3, true));
      g.setIndex(this.index);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(0, r.minY, 0), new THREE.Vector3(n.size, r.maxY, n.size));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, this.material);
      mesh.position.set(x0, 0, z0);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.receiveShadow = true;
      mesh.castShadow = this.castShadows && n.size <= 256;
      mesh.visible = false;
      mesh.name = 'terrain:' + n.key;
      n.mesh = mesh;
      this.group.add(mesh);
    });
  }

  /** Hauteur exacte du maillage le plus fin (interpolation identique à la triangulation, pas de 2 m). */
  heightAt(x: number, z: number): number {
    const step = MIN / 64;
    const gx = x / step, gz = z / step;
    const i = Math.floor(gx), j = Math.floor(gz);
    const fx = gx - i, fz = gz - j;
    const ha = this.h(i, j), hb = this.h(i + 1, j), hc = this.h(i, j + 1);
    if (fx + fz <= 1) return ha + (hb - ha) * fx + (hc - ha) * fz;
    const hd = this.h(i + 1, j + 1);
    return hd + (hc - hd) * (1 - fx) + (hb - hd) * (1 - fz);
  }

  // Cache des hauteurs de la grille de 2 m (table à adressage direct).
  private cKeys = new Int32Array(1 << 16).fill(0x7fffffff);
  private cKeys2 = new Int32Array(1 << 16);
  private cVals = new Float32Array(1 << 16);
  private h(i: number, j: number): number {
    const slot = ((i * 73856093) ^ (j * 19349663)) & 0xffff;
    if (this.cKeys[slot] === i && this.cKeys2[slot] === j) return this.cVals[slot];
    const v = this.gen.height(i * 2, j * 2);
    this.cKeys[slot] = i; this.cKeys2[slot] = j; this.cVals[slot] = v;
    return v;
  }

  /** Normale approchée du terrain. */
  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const e = 1;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return out.set(-hx, 2 * e, -hz).normalize();
  }

  get loadedRatio(): number { return this.desiredCount ? this.readyCount / this.desiredCount : 0; }

  dispose(): void {
    for (const n of this.nodes.values()) n.mesh?.geometry.dispose();
    this.nodes.clear();
    this.material.dispose();
  }
}
