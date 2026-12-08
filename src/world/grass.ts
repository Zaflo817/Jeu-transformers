// Herbe autour du joueur : touffes instanciées, teintées par région, animées par le vent.
import * as THREE from 'three';
import { hash2 } from '../core/noise';
import { BIOMES } from '../data/biomes';
import type { WorldGen } from './worldgen';

const GRASS_COLORS: Record<string, [number, number]> = {
  plains: [0x7fbf45, 1], forest: [0x4f9a38, 1], coast: [0xa6d36a, 0.8], swamp: [0x6b7c36, 0.9],
  desert: [0xc8b060, 0.12], crystal: [0xc19be0, 0.35], snow: [0xdbe7ee, 0.05], volcano: [0x5a5048, 0.05],
};

export class Grass {
  readonly mesh: THREE.InstancedMesh;
  private lastX = 1e9; private lastZ = 1e9;
  private uniforms = { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector3() } };
  radius = 46;
  density = 1;
  private max: number;

  constructor(private gen: WorldGen, private heightAt: (x: number, z: number) => number) {
    // Touffe : 4 brins effilés croisés.
    const pos: number[] = [], col: number[] = [];
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI + 0.3 * b, ox = Math.cos(a * 2.3) * 0.12, oz = Math.sin(a * 1.7) * 0.12;
      const w = 0.09, h = 0.55 + (b % 2) * 0.2, lean = 0.15 * (b % 3 - 1);
      const cx = Math.cos(a) * w, cz = Math.sin(a) * w;
      // Deux faces (au lieu de DoubleSide qui inverserait la normale « vers le haut » au dos).
      pos.push(ox - cx, 0, oz - cz, ox + cx, 0, oz + cz, ox + lean, h, oz + lean * 0.5);
      pos.push(ox + cx, 0, oz + cz, ox - cx, 0, oz - cz, ox + lean, h, oz + lean * 0.5);
      for (let r = 0; r < 2; r++) col.push(0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 1.1, 1.1, 1.1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    // Normales vers le haut : éclairage doux et homogène.
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const u = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = u.uTime; shader.uniforms.uPlayer = u.uPlayer;
      shader.vertexShader = 'uniform float uTime;\nuniform vec3 uPlayer;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(instanceMatrix[3].x, instanceMatrix[3].y, instanceMatrix[3].z);
        float hh = position.y;
        float ph = ip.x * 0.31 + ip.z * 0.27;
        transformed.x += sin(uTime * 2.1 + ph) * 0.12 * hh + sin(uTime * 0.7 + ip.x * 0.05) * 0.1 * hh;
        transformed.z += cos(uTime * 1.7 + ph) * 0.08 * hh;
        vec2 away = ip.xz - uPlayer.xz;
        float dd = length(away);
        if (dd < 1.6) { transformed.xz += normalize(away + vec2(1e-4)) * (1.6 - dd) * 0.5 * hh; transformed.y *= 0.6 + 0.4 * dd / 1.6; }
        float far = smoothstep(${(this.radius * 0.7).toFixed(1)}, ${this.radius.toFixed(1)}, length(ip.xz - cameraPosition.xz));
        transformed *= 1.0 - far;`);
    };
    mat.customProgramCacheKey = () => 'nc-grass';
    this.max = 9000;
    this.mesh = new THREE.InstancedMesh(g, mat, this.max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'grass';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  update(x: number, z: number, dt: number): void {
    this.uniforms.uTime.value += dt;
    this.uniforms.uPlayer.value.set(x, 0, z);
    if (this.density <= 0) { this.mesh.count = 0; return; }
    if (Math.hypot(x - this.lastX, z - this.lastZ) < 7) return;
    this.lastX = x; this.lastZ = z;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const cell = 1.15 / Math.sqrt(this.density);
    const R = this.radius;
    let k = 0;
    const i0 = Math.floor((x - R) / cell), i1 = Math.floor((x + R) / cell);
    const j0 = Math.floor((z - R) / cell), j1 = Math.floor((z + R) / cell);
    let lastBiome = -1, lastBx = 1e9, lastBz = 1e9, gc: [number, number] = [0, 0];
    for (let j = j0; j <= j1 && k < this.max; j++) for (let i = i0; i <= i1 && k < this.max; i++) {
      const px = (i + hash2(i, j, 71)) * cell, pz = (j + hash2(i, j, 73)) * cell;
      if ((px - x) ** 2 + (pz - z) ** 2 > R * R) continue;
      if (Math.abs(px - lastBx) > 24 || Math.abs(pz - lastBz) > 24) {
        lastBiome = this.gen.biomeAt(px, pz); lastBx = px; lastBz = pz;
        gc = GRASS_COLORS[BIOMES[lastBiome].key];
      }
      if (hash2(i, j, 79) > gc[1]) continue;
      const h = this.heightAt(px, pz);
      if (h < 0.6 || h > 360) continue;
      if (this.gen.nearFlat(px, pz, -20)) { if (hash2(i, j, 83) > 0.25) continue; }
      q.setFromAxisAngle(up, hash2(i, j, 89) * 6.28);
      const sc = 0.7 + hash2(i, j, 97) * 0.8;
      m.compose(v.set(px, h - 0.05, pz), q, s.set(sc, sc * (0.8 + hash2(i, j, 101) * 0.6), sc));
      this.mesh.setMatrixAt(k, m);
      c.setHex(gc[0]).multiplyScalar(0.85 + hash2(i, j, 103) * 0.3);
      this.mesh.setColorAt(k, c);
      k++;
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
