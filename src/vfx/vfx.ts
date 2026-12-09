// Directeur VFX : ressources partagées (textures, particules, décals au sol, éclairs, lumières, acteurs).
import * as THREE from 'three';
import { Particles, type EmitOptions, type ParticleKind } from './particles';
import { createSmokePuffTexture, createStarGlintTexture, createVfxNoiseAtlas } from './kit/ProceduralVfxTextures';
import { createLightningStrip, createRibbonTrail, type DynamicLightningStrip, type DynamicRibbonTrail } from './kit/VfxGeometry';

export type DecalKind = 'circle' | 'cone' | 'line' | 'ring' | 'scorch' | 'frost' | 'sigil' | 'crack';
const DECAL_ID: Record<DecalKind, number> = { circle: 0, cone: 1, line: 2, ring: 3, scorch: 4, frost: 5, sigil: 6, crack: 7 };

export interface DecalOptions {
  kind: DecalKind;
  x: number; z: number;
  radius: number; // demi-largeur (ou rayon)
  length?: number; // pour line : longueur totale
  yaw?: number; // orientation (+Z local = avant)
  angle?: number; // demi-angle du cône
  color: number;
  life: number; // durée totale
  /** Durée de remplissage (alerte) ; 0 = pas de remplissage. */
  fill?: number;
  intensity?: number;
}

const DECAL_VERT = /* glsl */ `
  attribute vec2 aLocal;
  varying vec2 vP;
  varying vec3 vW;
  void main() {
    vP = aLocal;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const DECAL_FRAG = /* glsl */ `
  uniform float uKind, uT, uFill, uAngle, uTime, uInt, uAspect;
  uniform vec3 uColor;
  uniform sampler2D uNoise;
  varying vec2 vP;
  varying vec3 vW;
  float n2(vec2 p) { return texture2D(uNoise, p).r; }
  void main() {
    vec2 p = vP;
    float r = length(p);
    float a = 0.0;
    vec3 col = uColor;
    float fade = 1.0 - smoothstep(0.82, 1.0, uT);
    float appear = smoothstep(0.0, 0.08, uT);
    if (uKind < 0.5) {               // cercle d'alerte
      float rim = smoothstep(0.9, 0.97, r) * (1.0 - smoothstep(0.985, 1.0, r));
      float inner = step(r, uFill) * (1.0 - step(1.0, r)) * 0.32;
      float edge = smoothstep(uFill - 0.04, uFill, r) * (1.0 - smoothstep(uFill, uFill + 0.01, r)) * step(r, 1.0);
      float stripes = step(0.5, fract((p.x + p.y) * 4.0 - uTime * 1.5)) * 0.08 * step(r, 1.0);
      a = rim * 1.0 + inner + edge * 0.9 + stripes;
    } else if (uKind < 1.5) {        // cône
      float ang = abs(atan(p.x, p.y));
      float inside = step(ang, uAngle) * step(r, 1.0);
      float side = (1.0 - smoothstep(0.0, 0.035, abs(ang - uAngle) * r)) * step(r, 1.0);
      float arc = smoothstep(0.93, 0.98, r) * (1.0 - step(1.0, r)) * step(ang, uAngle);
      a = inside * (step(r, uFill) * 0.32 + 0.06) + (side + arc) * 0.95;
    } else if (uKind < 2.5) {        // ligne / couloir
      float along = p.y * 0.5 + 0.5;
      float inside = step(abs(p.x), 1.0) * step(abs(p.y), 1.0);
      float sideRim = smoothstep(0.86, 0.96, abs(p.x)) * inside;
      float chevron = step(0.55, fract(along * 6.0 - abs(p.x) * 0.6 - uTime * 2.0)) * 0.12 * inside;
      a = sideRim + inside * (step(along, uFill) * 0.3 + 0.05) + chevron;
    } else if (uKind < 3.5) {        // onde de choc qui s'étend
      float R = mix(0.15, 1.0, 1.0 - pow(max(0.0001, 1.0 - uT), 3.0));
      float w = mix(0.22, 0.05, uT);
      float ring = 1.0 - smoothstep(0.0, w, abs(r - R));
      float nz = n2(vW.xz * 0.08 + uTime * 0.05);
      a = ring * (0.65 + nz * 0.7) * (1.0 - uT);
      col *= 1.0 + ring * 1.5;
      fade = 1.0;
    } else if (uKind < 4.5) {        // brûlure qui refroidit
      float nz = n2(vW.xz * 0.12);
      float m = smoothstep(1.0, 0.35, r + (nz - 0.5) * 0.5);
      float hot = smoothstep(0.35, 0.0, uT) * smoothstep(0.7, 0.1, r + nz * 0.3);
      gl_FragColor = vec4(mix(vec3(0.02, 0.015, 0.01), col * 3.0, hot), m * 0.78 * fade);
      if (gl_FragColor.a < 0.01) discard;
      return;
    } else if (uKind < 5.5) {        // plaque de givre
      float nz = n2(vW.xz * 0.15);
      float m = smoothstep(1.0, 0.5, r + (nz - 0.5) * 0.6) * appear;
      float crack = smoothstep(0.92, 1.0, texture2D(uNoise, vW.xz * 0.1).a);
      gl_FragColor = vec4(mix(vec3(0.75, 0.9, 1.0), vec3(1.6, 2.0, 2.4), crack), m * 0.7 * fade);
      if (gl_FragColor.a < 0.01) discard;
      return;
    } else if (uKind < 6.5) {        // cercle runique du lanceur
      float ang = atan(p.y, p.x) + uTime * 0.8;
      float ring1 = 1.0 - smoothstep(0.0, 0.03, abs(r - 0.92));
      float ring2 = 1.0 - smoothstep(0.0, 0.02, abs(r - 0.7));
      float ticks = step(0.8, fract(ang * 12.0 / 6.2831)) * step(0.72, r) * step(r, 0.9);
      float star = 1.0 - smoothstep(0.0, 0.03, abs(r - (0.42 + 0.16 * cos(ang * 5.0 - uTime * 1.6))));
      a = ring1 + ring2 * 0.8 + ticks * 0.8 + star * step(r, 0.7) * 0.6;
      col *= 1.4;
    } else {                         // faille en zigzag (séisme)
      float along = p.y * 0.5 + 0.5;
      float zig = abs(p.x - (sin(along * 23.0) * 0.25 + sin(along * 51.0) * 0.12));
      float reveal = step(along, uFill);
      float core = 1.0 - smoothstep(0.0, 0.08, zig);
      float glow = 1.0 - smoothstep(0.0, 0.45, zig);
      a = (core + glow * 0.35) * reveal * step(abs(p.y), 1.0);
      col *= 1.0 + core * 2.0;
    }
    a *= fade * appear * uInt;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col * a, a);
  }
`;

class Decal {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  local: Float32Array;
  age = 0;
  life = 0;
  fill = 0;
  active = false;
  constructor(noise: THREE.Texture, readonly seg: number) {
    const n = (seg + 1) * (seg + 1);
    this.pos = new Float32Array(n * 3);
    this.local = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aLocal', new THREE.BufferAttribute(this.local, 2));
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uKind: { value: 0 }, uT: { value: 0 }, uFill: { value: 1 }, uAngle: { value: 0.6 }, uTime: { value: 0 }, uInt: { value: 1 }, uAspect: { value: 1 }, uColor: { value: new THREE.Color() }, uNoise: { value: noise } },
      vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }
}

class Light {
  light = new THREE.PointLight(0xffffff, 0, 22, 2);
  age = 0; life = 0; peak = 0;
}

export interface Actor {
  obj: THREE.Object3D;
  age: number;
  life: number;
  update: (a: Actor, dt: number) => boolean | void; // renvoie false pour se terminer
  onEnd?: (a: Actor) => void;
  data: Record<string, number>;
}

const tmpV = new THREE.Vector3();

export class Vfx {
  readonly root = new THREE.Group();
  readonly particles: Particles;
  readonly noise: THREE.DataTexture;
  private glint: THREE.DataTexture;
  private puff: THREE.DataTexture;
  private decals: Decal[] = [];
  private lights: Light[] = [];
  private bolts: { strip: DynamicLightningStrip; mat: THREE.ShaderMaterial; a: THREE.Vector3; b: THREE.Vector3; age: number; life: number; seed: number; width: number; active: boolean }[] = [];
  private actors: Actor[] = [];
  readonly trails: DynamicRibbonTrail[] = [];
  time = 0;
  reducedMotion = false;
  private boltSeed = 7;
  /** Matériaux partagés pour les acteurs. */
  readonly mats: Record<string, THREE.Material> = {};

  constructor(private heightAt: (x: number, z: number) => number, private camera: THREE.Camera, mobile: boolean) {
    this.noise = createVfxNoiseAtlas(mobile ? 192 : 256);
    this.glint = createStarGlintTexture(128);
    this.puff = createSmokePuffTexture(mobile ? 128 : 192);
    this.particles = new Particles(this.glint, this.puff, mobile);
    this.root.add(this.particles.group);
    for (let i = 0; i < (mobile ? 10 : 18); i++) { const d = new Decal(this.noise, 18); this.decals.push(d); this.root.add(d.mesh); }
    for (let i = 0; i < (mobile ? 1 : 3); i++) { const l = new Light(); l.light.visible = false; this.lights.push(l); this.root.add(l.light); }
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uAlpha: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; void main(){ float c = 1.0 - abs(vUv.y * 2.0 - 1.0); float core = pow(max(0.0001, c), 3.0); vec3 col = mix(uColor, vec3(1.0), core * 0.7) * (0.6 + core * 3.0); gl_FragColor = vec4(col * uAlpha * c, uAlpha * c); }',
        transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      });
      const strip = createLightningStrip(18, mat);
      strip.mesh.visible = false;
      strip.mesh.renderOrder = 22;
      this.root.add(strip.mesh);
      this.bolts.push({ strip, mat, a: new THREE.Vector3(), b: new THREE.Vector3(), age: 0, life: 0, seed: 0, width: 0.3, active: false });
    }
    // Matériaux d'acteurs : noyau HDR, coque additive, roche, glace.
    this.mats.core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(3), toneMapped: true });
    this.mats.rock = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.95, flatShading: true });
    this.mats.ice = new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, roughness: 0.08, metalness: 0, transmission: 0, transparent: true, opacity: 0.82, emissive: 0x3fa8ff, emissiveIntensity: 0.35, flatShading: true });
    this.mats.crystal = new THREE.MeshStandardMaterial({ color: 0xd8c0ff, roughness: 0.2, emissive: 0x9a5cff, emissiveIntensity: 0.8, flatShading: true });
  }

  /** Matériau additif HDR coloré, mis en cache par couleur. */
  glowMat(color: number, intensity = 2.5): THREE.MeshBasicMaterial {
    const k = 'g' + color + ':' + intensity;
    let m = this.mats[k] as THREE.MeshBasicMaterial | undefined;
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      this.mats[k] = m;
    }
    return m;
  }

  emit(o: EmitOptions, kind: ParticleKind = 'glint'): void { this.particles.emit(o, kind); }

  decal(o: DecalOptions): Decal | null {
    const d = this.decals.find((x) => !x.active) ?? this.decals.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    if (!d) return null;
    const hx = o.radius, hz = o.kind === 'line' ? (o.length ?? 10) / 2 : o.radius;
    const yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
    // centre : pour une ligne, le décal part de (x,z) vers l'avant
    const cx = o.kind === 'line' ? o.x + s * hz : o.x, cz = o.kind === 'line' ? o.z + c * hz : o.z;
    const cy = this.heightAt(cx, cz);
    const n = d.seg;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1;
      const lx = u * hx, lz = v * hz;
      const wx = cx + lx * c + lz * s, wz = cz - lx * s + lz * c;
      const k = j * (n + 1) + i;
      d.pos[k * 3] = wx - cx; d.pos[k * 3 + 1] = this.heightAt(wx, wz) - cy + 0.12; d.pos[k * 3 + 2] = wz - cz;
      d.local[k * 2] = u; d.local[k * 2 + 1] = v;
    }
    d.geo.attributes.position.needsUpdate = true;
    d.geo.attributes.aLocal.needsUpdate = true;
    d.mesh.position.set(cx, cy, cz);
    const u = d.mat.uniforms;
    u.uKind.value = DECAL_ID[o.kind];
    (u.uColor.value as THREE.Color).setHex(o.color);
    u.uAngle.value = o.angle ?? 0.6;
    u.uInt.value = o.intensity ?? 1;
    u.uFill.value = o.fill ? 0 : 1;
    d.fill = o.fill ?? 0;
    d.age = 0; d.life = o.life; d.active = true; d.mesh.visible = true;
    return d;
  }

  flashLight(pos: THREE.Vector3, color: number, intensity: number, life = 0.35, distance = 22): void {
    if (!this.lights.length) return;
    const l = this.lights.find((x) => x.age >= x.life) ?? this.lights.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    l.light.position.copy(pos);
    l.light.color.setHex(color);
    l.light.distance = distance;
    l.peak = intensity; l.age = 0; l.life = life; l.light.visible = true;
  }

  bolt(a: THREE.Vector3, b: THREE.Vector3, color: number, life = 0.25, width = 0.35): void {
    const s = this.bolts.find((x) => !x.active) ?? this.bolts[0];
    s.a.copy(a); s.b.copy(b); s.age = 0; s.life = life; s.width = width; s.active = true; s.seed = this.boltSeed = (this.boltSeed * 1664525 + 1013904223) | 0;
    (s.mat.uniforms.uColor.value as THREE.Color).setHex(color);
  }

  trail(points = 18, color = 0xffffff, intensity = 2): DynamicRibbonTrail {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color).multiplyScalar(intensity) }, uAlpha: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; void main(){ float a = (1.0 - vUv.x) * (1.0 - abs(vUv.y * 2.0 - 1.0)) * uAlpha; if (a < 0.003) discard; gl_FragColor = vec4(uColor * a, a); }',
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    const t = createRibbonTrail(points, mat);
    t.mesh.renderOrder = 21;
    this.root.add(t.mesh);
    this.trails.push(t);
    return t;
  }

  actor(obj: THREE.Object3D, life: number, update: Actor['update'], onEnd?: Actor['onEnd']): Actor {
    const a: Actor = { obj, age: 0, life, update, onEnd, data: {} };
    this.root.add(obj);
    this.actors.push(a);
    return a;
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    for (const d of this.decals) {
      if (!d.active) continue;
      d.age += dt;
      const u = d.mat.uniforms;
      u.uT.value = Math.min(1, d.age / d.life);
      u.uTime.value = this.time;
      if (d.fill > 0) u.uFill.value = Math.min(1, d.age / d.fill);
      if (d.age >= d.life) { d.active = false; d.mesh.visible = false; }
    }
    for (const l of this.lights) {
      if (l.age >= l.life) { if (l.light.visible) { l.light.visible = false; l.light.intensity = 0; } continue; }
      l.age += dt;
      const t = l.age / l.life;
      // attaque instantanée, décroissance asymétrique
      l.light.intensity = l.peak * Math.pow(Math.max(0, 1 - t), 2.2);
    }
    for (const b of this.bolts) {
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) { b.active = false; b.strip.mesh.visible = false; continue; }
      const step = Math.floor(this.time * 24);
      b.strip.update(b.a, b.b, { cameraPos: this.camera.position, seed: b.seed + step, jitter: b.a.distanceTo(b.b) * 0.06 + 0.2, widthStart: b.width, widthEnd: b.width * 0.4 });
      b.mat.uniforms.uAlpha.value = 1 - Math.pow(b.age / b.life, 2);
    }
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      a.age += dt;
      const keep = a.update(a, dt);
      if (keep === false || a.age >= a.life) {
        a.onEnd?.(a);
        this.root.remove(a.obj);
        this.actors[i] = this.actors[this.actors.length - 1];
        this.actors.pop();
      }
    }
  }

  /** Impact générique en couches : étincelles étirées, éclats, fumée, onde, lumière. */
  impact(pos: THREE.Vector3, color: number, power = 1, opts: { smoke?: boolean; ring?: boolean; light?: boolean } = {}): void {
    const p = Math.min(3, power);
    this.emit({ count: 10 + 10 * p, pos, speed: [4, 10 * p + 4], life: [0.18, 0.42], size: [0.22, 0.04], color, intensity: 3.2, gravity: 9, drag: 2.5, stretch: 0.06 });
    this.emit({ count: 3 + 2 * p, pos, speed: [0.2, 0.8], life: [0.08, 0.14], size: [1.4 * p, 2.2 * p], color: 0xffffff, intensity: 2.2 });
    if (opts.smoke !== false && p > 0.6) this.emit({ count: 3 + 3 * p, pos, spread: 0.4, speed: [0.5, 2], life: [0.6, 1.2], size: [0.8 * p, 2.4 * p], color: 0x9a8f86, drag: 1.5, gravity: -0.6 }, 'smoke');
    if (opts.ring && p > 0.8) this.decal({ kind: 'ring', x: pos.x, z: pos.z, radius: 2.5 * p, color, life: 0.45 });
    if (opts.light !== false && p > 0.7) this.flashLight(pos, color, 18 * p, 0.25, 10 + 6 * p);
  }

  /** Poussière soulevée (pas, atterrissage, dérapage). */
  dust(pos: THREE.Vector3, color: number, amount = 1): void {
    tmpV.set(0, 1, 0);
    this.emit({ count: 4 * amount, pos, spread: 0.5, dir: tmpV, cone: 1.2, speed: [0.6, 2.2], life: [0.6, 1.1], size: [0.5, 1.6 * amount], color, drag: 2, gravity: -0.3 }, 'smoke');
  }

  clear(): void {
    this.particles.clear();
    for (const d of this.decals) { d.active = false; d.mesh.visible = false; }
    for (const b of this.bolts) { b.active = false; b.strip.mesh.visible = false; }
    for (const l of this.lights) { l.age = l.life; l.light.intensity = 0; l.light.visible = false; }
    for (const a of this.actors) { a.onEnd?.(a); this.root.remove(a.obj); }
    this.actors.length = 0;
  }

  dispose(): void {
    this.clear();
    this.particles.dispose();
    this.noise.dispose(); this.glint.dispose(); this.puff.dispose();
    for (const d of this.decals) { d.geo.dispose(); d.mat.dispose(); }
    for (const b of this.bolts) { b.strip.dispose(); b.mat.dispose(); }
    for (const t of this.trails) t.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
