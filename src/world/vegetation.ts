// Décor instancié : un InstancedMesh par type (proche + lointain), collisions, récolte.
import * as THREE from 'three';
import { PROPS } from '../data/props';
import { buildPropModel, type PropModel } from './propModels';
import type { WorkerPool } from './workers';
import type { PropsResult } from './terrainBuild';
import type { CollisionWorld } from './collision';
import { CHUNK_SIZE } from './worldgen';

export interface PropRef {
  key: string; // "cx,cz,li"
  type: number;
  x: number; y: number; z: number;
  rot: number;
  scale: number;
  hp: number;
  collider: number;
}

interface PChunk { cx: number; cz: number; refs: PropRef[]; pending: boolean; loaded: boolean }

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class Vegetation {
  readonly group = new THREE.Group();
  private models: PropModel[] = [];
  private mats: THREE.MeshStandardMaterial[] = [];
  private near: (THREE.InstancedMesh | null)[] = [];
  private far: (THREE.InstancedMesh | null)[] = [];
  private chunks = new Map<string, PChunk>();
  private dirty = true;
  private lastX = 1e9; private lastZ = 1e9;
  range = 420;
  nearRange = 140;
  shadows = true;
  time = 0;
  private uniforms = { uTime: { value: 0 } };

  constructor(private pool: WorkerPool, private collision: CollisionWorld, private isBroken: (key: string) => boolean) {
    this.group.name = 'vegetation';
    PROPS.forEach((p, i) => {
      const model = buildPropModel(p.id);
      this.models.push(model);
      this.mats.push(this.makeMaterial(model, i));
      this.near.push(null);
      this.far.push(null);
    });
  }

  private makeMaterial(model: PropModel, i: number): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: model.flat ? 0.78 : 0.88, metalness: 0, flatShading: model.flat });
    const sway = model.sway, emi = model.emissive;
    const u = this.uniforms;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = u.uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17;
        #else
          float ph = 0.0;
        #endif
        float hh = max(position.y, 0.0);
        float gust = 0.6 + 0.4 * sin(uTime * 0.35 + ph * 0.2);
        transformed.x += sin(uTime * 1.6 + ph) * ${sway.toFixed(4)} * hh * gust;
        transformed.z += cos(uTime * 1.25 + ph * 1.3) * ${(sway * 0.7).toFixed(4)} * hh * gust;`,
      );
      if (emi > 0) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float sat = max(vColor.r, max(vColor.g, vColor.b)) - min(vColor.r, min(vColor.g, vColor.b));
           totalEmissiveRadiance += vColor.rgb * smoothstep(0.25, 0.6, sat) * ${emi.toFixed(3)} * (0.85 + 0.15 * sin(uTime * 2.0));`,
        ).replace('void main() {', 'uniform float uTime;\nvoid main() {');
      }
    };
    m.customProgramCacheKey = () => 'nc-prop-' + i;
    return m;
  }

  private ensureMesh(list: (THREE.InstancedMesh | null)[], i: number, geo: THREE.BufferGeometry, count: number, far: boolean): THREE.InstancedMesh {
    let im = list[i];
    if (!im || im.instanceMatrix.count < count) {
      if (im) { this.group.remove(im); im.dispose(); }
      const cap = Math.max(64, Math.ceil(count * 1.5));
      im = new THREE.InstancedMesh(geo, this.mats[i], cap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      im.castShadow = !far && this.shadows && PROPS[i].shadow;
      im.receiveShadow = !far;
      im.name = (far ? 'far:' : 'near:') + PROPS[i].id;
      list[i] = im;
      this.group.add(im);
    }
    return im;
  }

  update(x: number, z: number, dt: number): void {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    const pcx = Math.floor(x / CHUNK_SIZE), pcz = Math.floor(z / CHUNK_SIZE);
    const r = Math.ceil(this.range / CHUNK_SIZE);
    const want = new Set<string>();
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const cx = pcx + i, cz = pcz + j;
      const ccx = (cx + 0.5) * CHUNK_SIZE, ccz = (cz + 0.5) * CHUNK_SIZE;
      if (Math.hypot(ccx - x, ccz - z) > this.range + CHUNK_SIZE * 0.7) continue;
      const k = cx + ',' + cz;
      want.add(k);
      if (!this.chunks.has(k)) this.request(cx, cz, k);
    }
    for (const [k, c] of this.chunks) {
      if (!want.has(k) && !c.pending) {
        for (const ref of c.refs) if (ref.collider) this.collision.remove(ref.collider);
        this.chunks.delete(k);
        this.dirty = true;
      }
    }
    if (this.dirty || Math.hypot(x - this.lastX, z - this.lastZ) > 24) this.rebuild(x, z);
  }

  private request(cx: number, cz: number, k: string): void {
    const c: PChunk = { cx, cz, refs: [], pending: true, loaded: false };
    this.chunks.set(k, c);
    this.pool.request<PropsResult>({ type: 'props', cx, cz }).then((r) => {
      c.pending = false;
      if (this.chunks.get(k) !== c) return;
      const d = r.data;
      for (let o = 0; o < d.length; o += 7) {
        const type = d[o], li = d[o + 6];
        const key = cx + ',' + cz + ',' + li;
        if (this.isBroken(key)) continue;
        const def = PROPS[type];
        const ref: PropRef = { key, type, x: d[o + 1], y: d[o + 2], z: d[o + 3], rot: d[o + 4], scale: d[o + 5], hp: def.hp, collider: 0 };
        ref.collider = this.collision.addCircle(ref.x, ref.z, def.radius * ref.scale, ref.y - 1, ref.y + def.height * ref.scale, def.radius > 0, ref);
        c.refs.push(ref);
      }
      c.loaded = true;
      this.dirty = true;
    });
  }

  private counts = new Int32Array(PROPS.length);
  private fcounts = new Int32Array(PROPS.length);

  private rebuild(x: number, z: number): void {
    this.dirty = false;
    this.lastX = x; this.lastZ = z;
    const n = this.counts.fill(0), f = this.fcounts.fill(0);
    const near2 = this.nearRange * this.nearRange;
    // Comptage.
    for (const c of this.chunks.values()) for (const ref of c.refs) {
      const m = this.models[ref.type];
      const d2 = (ref.x - x) ** 2 + (ref.z - z) ** 2;
      const lim = this.range * PROPS[ref.type].range * 0.65;
      if (d2 > lim * lim) continue;
      if (d2 < near2 || !m.far) n[ref.type]++; else f[ref.type]++;
    }
    for (let i = 0; i < PROPS.length; i++) {
      if (n[i]) this.ensureMesh(this.near, i, this.models[i].near, n[i], false);
      if (f[i] && this.models[i].far) this.ensureMesh(this.far, i, this.models[i].far!, f[i], true);
    }
    n.fill(0); f.fill(0);
    for (const c of this.chunks.values()) for (const ref of c.refs) {
      const m = this.models[ref.type];
      const d2 = (ref.x - x) ** 2 + (ref.z - z) ** 2;
      const lim = this.range * PROPS[ref.type].range * 0.65;
      if (d2 > lim * lim) continue;
      _q.setFromAxisAngle(_up, ref.rot);
      _v.set(ref.x, ref.y - 0.15, ref.z);
      _s.setScalar(ref.scale);
      _m.compose(_v, _q, _s);
      if (d2 < near2 || !m.far) this.near[ref.type]!.setMatrixAt(n[ref.type]++, _m);
      else this.far[ref.type]!.setMatrixAt(f[ref.type]++, _m);
    }
    for (let i = 0; i < PROPS.length; i++) {
      const a = this.near[i], b = this.far[i];
      if (a) { a.count = n[i]; a.instanceMatrix.needsUpdate = true; a.visible = n[i] > 0; }
      if (b) { b.count = f[i]; b.instanceMatrix.needsUpdate = true; b.visible = f[i] > 0; }
    }
  }

  /** Retire un élément du décor (cassé / récolté). */
  remove(ref: PropRef): void {
    const [cx, cz] = ref.key.split(',');
    const c = this.chunks.get(cx + ',' + cz);
    if (c) {
      const i = c.refs.indexOf(ref);
      if (i >= 0) { c.refs[i] = c.refs[c.refs.length - 1]; c.refs.pop(); }
    }
    if (ref.collider) this.collision.remove(ref.collider);
    ref.collider = 0;
    this.dirty = true;
  }

  /** Recharge un chunk (après repousse ou modification réseau). */
  reloadAt(key: string): void {
    const [cx, cz] = key.split(',');
    const k = cx + ',' + cz;
    const c = this.chunks.get(k);
    if (!c || c.pending) return;
    for (const ref of c.refs) if (ref.collider) this.collision.remove(ref.collider);
    this.chunks.delete(k);
  }

  /** Géométrie du modèle (pour l'animation de chute d'un arbre). */
  modelOf(type: number): THREE.BufferGeometry { return this.models[type].near; }
  materialOf(type: number): THREE.Material { return this.mats[type]; }

  get loadedChunks(): number { let n = 0; for (const c of this.chunks.values()) if (c.loaded) n++; return n; }
  get totalChunks(): number { return this.chunks.size; }

  setShadows(on: boolean): void {
    this.shadows = on;
    this.near.forEach((m, i) => { if (m) m.castShadow = on && PROPS[i].shadow; });
  }
}
