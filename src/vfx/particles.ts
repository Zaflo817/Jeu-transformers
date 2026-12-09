// Particules GPU : la trajectoire (balistique + traînée) est évaluée dans le vertex shader
// à partir de l'âge → zéro travail CPU par particule, déterministe, 1 draw call par famille.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise';

export type ParticleKind = 'glint' | 'ember' | 'smoke' | 'shard';

export interface EmitOptions {
  count: number;
  pos: THREE.Vector3;
  /** Rayon de la zone d'apparition. */
  spread?: number;
  /** Direction moyenne (normalisée) ; absente = sphérique. */
  dir?: THREE.Vector3;
  /** Demi-angle du cône autour de dir (radians). */
  cone?: number;
  speed?: [number, number];
  life?: [number, number];
  size?: [number, number]; // taille début → fin
  color: THREE.Color | number;
  /** Multiplicateur HDR (> 1 = fleurit au bloom). */
  intensity?: number;
  gravity?: number;
  drag?: number;
  /** Étirement selon la vitesse (étincelles). */
  stretch?: number;
  /** Aspiration : les particules partent de l'extérieur et convergent vers pos. */
  inward?: boolean;
  /** Vitesse ajoutée à toutes les particules (hérite du mouvement de l'émetteur). */
  inherit?: THREE.Vector3;
  delay?: number;
}

const VERT = /* glsl */ `
  attribute vec4 aP0;   // origine xyz, naissance
  attribute vec4 aVel;  // vitesse xyz, durée de vie
  attribute vec4 aCol;  // rgb HDR, alpha
  attribute vec4 aPar;  // taille0, taille1, gravité, traînée
  attribute vec4 aPar2; // rotation, étirement, aléa, -
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vCol;
  varying float vT;
  varying float vRnd;
  void main() {
    float age = uTime - aP0.w;
    float life = aVel.w;
    if (age < 0.0 || age > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float t = age / life;
    float drag = aPar.w;
    float k = drag > 0.001 ? (1.0 - exp(-drag * age)) / drag : age;
    vec3 p = aP0.xyz + aVel.xyz * k;
    p.y -= 0.5 * aPar.z * age * age;
    vec3 v = aVel.xyz * (drag > 0.001 ? exp(-drag * age) : 1.0);
    v.y -= aPar.z * age;
    float size = mix(aPar.x, aPar.y, t);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vec2 corner = position.xy;
    float rot = aPar2.x * age + aPar2.z * 6.2831;
    float cs = cos(rot), sn = sin(rot);
    vec2 q = vec2(corner.x * cs - corner.y * sn, corner.x * sn + corner.y * cs) * size;
    if (aPar2.y > 0.0) {
      vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz;
      float sp = length(vv.xy);
      if (sp > 0.01) {
        vec2 d = vv.xy / sp;
        vec2 nrm = vec2(-d.y, d.x);
        q = d * corner.y * size * (1.0 + sp * aPar2.y) + nrm * corner.x * size * 0.45;
      }
    }
    mv.xy += q;
    gl_Position = projectionMatrix * mv;
    vUv = corner + 0.5;
    vCol = aCol;
    vT = t;
    vRnd = aPar2.z;
  }
`;

const FRAG_ADD = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec4 vCol;
  varying float vT;
  void main() {
    float m = texture2D(uMap, vUv).r;
    float fade = smoothstep(0.0, 0.06, vT) * (1.0 - smoothstep(0.55, 1.0, vT));
    // refroidissement : le cœur chaud vire au sombre en fin de vie
    vec3 col = vCol.rgb * mix(1.0, 0.35, smoothstep(0.3, 1.0, vT));
    float a = m * fade * vCol.a;
    if (a < 0.003) discard;
    gl_FragColor = vec4(col * a, a);
  }
`;

const FRAG_SMOKE = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uLight;
  varying vec2 vUv;
  varying vec4 vCol;
  varying float vT;
  varying float vRnd;
  void main() {
    vec4 tx = texture2D(uMap, vUv);
    float erosion = smoothstep(vT * 0.85, vT * 0.85 + 0.25, tx.g * 0.6 + tx.b * 0.4 + vRnd * 0.1);
    float a = tx.a * erosion * smoothstep(0.0, 0.12, vT) * (1.0 - smoothstep(0.6, 1.0, vT)) * vCol.a;
    if (a < 0.004) discard;
    vec3 col = vCol.rgb * (0.45 + 0.75 * tx.r) * uLight;
    gl_FragColor = vec4(col, a);
  }
`;

class ParticlePool {
  readonly mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private attrs: THREE.InstancedBufferAttribute[];
  private arrays: Float32Array[];
  private cursor = 0;
  private dirtyLo = Infinity;
  private dirtyHi = -1;
  private wrapped = false;
  readonly material: THREE.ShaderMaterial;

  constructor(readonly capacity: number, map: THREE.Texture, additive: boolean) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const names = ['aP0', 'aVel', 'aCol', 'aPar', 'aPar2'];
    this.arrays = names.map(() => new Float32Array(capacity * 4));
    // naissance très ancienne → toutes invisibles au départ
    for (let i = 0; i < capacity; i++) { this.arrays[0][i * 4 + 3] = -1e6; this.arrays[1][i * 4 + 3] = 0.001; }
    this.attrs = names.map((n, i) => {
      const a = new THREE.InstancedBufferAttribute(this.arrays[i], 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, a);
      return a;
    });
    geo.instanceCount = capacity;
    this.geo = geo;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: map }, uLight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: VERT,
      fragmentShader: additive ? FRAG_ADD : FRAG_SMOKE,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
      ...(additive ? { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation } : {}),
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 20 : 10;
  }

  write(birth: number, px: number, py: number, pz: number, vx: number, vy: number, vz: number, life: number,
    r: number, g: number, b: number, a: number, s0: number, s1: number, grav: number, drag: number, spin: number, stretch: number, rnd: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.capacity;
    if (this.cursor === 0) this.wrapped = true;
    const o = i * 4;
    const [p0, ve, co, pa, p2] = this.arrays;
    p0[o] = px; p0[o + 1] = py; p0[o + 2] = pz; p0[o + 3] = birth;
    ve[o] = vx; ve[o + 1] = vy; ve[o + 2] = vz; ve[o + 3] = life;
    co[o] = r; co[o + 1] = g; co[o + 2] = b; co[o + 3] = a;
    pa[o] = s0; pa[o + 1] = s1; pa[o + 2] = grav; pa[o + 3] = drag;
    p2[o] = spin; p2[o + 1] = stretch; p2[o + 2] = rnd; p2[o + 3] = 0;
    if (i < this.dirtyLo) this.dirtyLo = i;
    if (i > this.dirtyHi) this.dirtyHi = i;
  }

  /** Envoie au GPU uniquement la plage modifiée pendant l'image. */
  flush(time: number): void {
    this.material.uniforms.uTime.value = time;
    if (this.dirtyHi < 0) return;
    const lo = this.wrapped ? 0 : this.dirtyLo, hi = this.wrapped ? this.capacity - 1 : this.dirtyHi;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(lo * 4, (hi - lo + 1) * 4);
      a.needsUpdate = true;
    }
    this.dirtyLo = Infinity; this.dirtyHi = -1; this.wrapped = false;
  }

  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.arrays[0][i * 4 + 3] = -1e6;
    this.wrapped = true; this.dirtyHi = this.capacity - 1;
  }

  dispose(): void { this.geo.dispose(); this.material.dispose(); }
}

const tmpDir = new THREE.Vector3();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpCol = new THREE.Color();

export class Particles {
  readonly group = new THREE.Group();
  private glow: ParticlePool;
  private smoke: ParticlePool;
  private rng = mulberry32(1234);
  time = 0;
  /** Facteur global (qualité / mobile). */
  density = 1;

  constructor(glint: THREE.Texture, puff: THREE.Texture, mobile: boolean) {
    this.glow = new ParticlePool(mobile ? 1536 : 4096, glint, true);
    this.smoke = new ParticlePool(mobile ? 384 : 1024, puff, false);
    this.group.add(this.smoke.mesh, this.glow.mesh);
  }

  seed(n: number): void { this.rng = mulberry32(n); }

  emit(o: EmitOptions, kind: ParticleKind = 'glint'): void {
    const pool = kind === 'smoke' ? this.smoke : this.glow;
    const n = Math.max(1, Math.round(o.count * this.density));
    const rnd = this.rng;
    const col = typeof o.color === 'number' ? tmpCol.setHex(o.color) : o.color;
    const I = o.intensity ?? 1;
    const [smin, smax] = o.speed ?? [1, 3];
    const [lmin, lmax] = o.life ?? [0.5, 1];
    const [s0, s1] = o.size ?? [0.3, 0.05];
    const spread = o.spread ?? 0;
    const cone = o.cone ?? Math.PI;
    const birth = this.time + (o.delay ?? 0);
    for (let i = 0; i < n; i++) {
      // direction dans un cône (ou sphère)
      if (o.dir && cone < Math.PI) {
        const ca = Math.cos(cone);
        const z = ca + (1 - ca) * rnd();
        const phi = rnd() * Math.PI * 2;
        const sr = Math.sqrt(Math.max(0, 1 - z * z));
        tmpA.set(sr * Math.cos(phi), sr * Math.sin(phi), z);
        // base orthonormée autour de dir
        const d = o.dir;
        tmpB.set(Math.abs(d.y) < 0.95 ? 0 : 1, Math.abs(d.y) < 0.95 ? 1 : 0, 0).cross(d).normalize();
        const u = tmpB, w = tmpDir.crossVectors(d, u);
        tmpA.set(u.x * tmpA.x + w.x * tmpA.y + d.x * tmpA.z, u.y * tmpA.x + w.y * tmpA.y + d.y * tmpA.z, u.z * tmpA.x + w.z * tmpA.y + d.z * tmpA.z);
      } else {
        const z = rnd() * 2 - 1, phi = rnd() * Math.PI * 2, sr = Math.sqrt(1 - z * z);
        tmpA.set(sr * Math.cos(phi), z, sr * Math.sin(phi));
      }
      const sp = smin + (smax - smin) * rnd();
      const life = lmin + (lmax - lmin) * rnd();
      let px = o.pos.x, py = o.pos.y, pz = o.pos.z;
      let vx = tmpA.x * sp, vy = tmpA.y * sp, vz = tmpA.z * sp;
      if (spread > 0) {
        const r = spread * Math.cbrt(rnd());
        const z = rnd() * 2 - 1, phi = rnd() * Math.PI * 2, sr = Math.sqrt(1 - z * z);
        px += sr * Math.cos(phi) * r; py += z * r * 0.5; pz += sr * Math.sin(phi) * r;
      }
      if (o.inward) {
        // part à distance sp*life et converge exactement vers le centre en fin de vie
        px = o.pos.x + tmpA.x * sp; py = o.pos.y + tmpA.y * sp; pz = o.pos.z + tmpA.z * sp;
        vx = -tmpA.x * sp / life; vy = -tmpA.y * sp / life; vz = -tmpA.z * sp / life;
      }
      if (o.inherit) { vx += o.inherit.x; vy += o.inherit.y; vz += o.inherit.z; }
      const jitter = 0.85 + rnd() * 0.3;
      pool.write(birth + (kind === 'smoke' ? rnd() * 0.05 : 0), px, py, pz, vx, vy, vz, life,
        col.r * I * jitter, col.g * I * jitter, col.b * I * jitter, 1,
        s0 * jitter, s1 * jitter, o.gravity ?? 0, o.drag ?? 0, (rnd() - 0.5) * (kind === 'smoke' ? 1.2 : 4), o.stretch ?? 0, rnd());
    }
  }

  /** Lumière ambiante appliquée à la fumée (nuit plus sombre). */
  setLight(c: THREE.Color): void { (this.smoke.material.uniforms.uLight.value as THREE.Color).copy(c); }

  update(dt: number): void {
    this.time += dt;
    this.glow.flush(this.time);
    this.smoke.flush(this.time);
  }

  clear(): void { this.glow.clear(); this.smoke.clear(); }
  dispose(): void { this.glow.dispose(); this.smoke.dispose(); }
}
