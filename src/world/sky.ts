// Ciel dynamique : cycle jour/nuit, soleil, deux lunes, étoiles, nuages ; lumières et brouillard associés.
import * as THREE from 'three';

const SKY_VERT = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uTop, uHorizon, uSunColor, uSunDir, uMoonDir, uMoon2Dir, uFog;
uniform float uNight, uTime, uCloud, uFogMix;
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir + vec3(1e-5));
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(max(0.0001, max(h, 0.0)), 0.55));
  col = mix(col, uHorizon * 0.6, smoothstep(0.0, -0.3, h));
  // Soleil + halo.
  float sd = clamp(dot(d, normalize(uSunDir + vec3(1e-5))), 0.0, 1.0);
  col += uSunColor * (smoothstep(0.9993, 0.9997, sd) * 6.0 + pow(max(0.0001, sd), 12.0) * 0.35 + pow(max(0.0001, sd), 3.0) * 0.12);
  // Étoiles.
  if (uNight > 0.01 && h > 0.0) {
    vec2 sp = d.xz / (d.y + 0.3) * 160.0;
    float st = step(0.985, h21(floor(sp))) * (0.6 + 0.4 * sin(uTime * 3.0 + h21(floor(sp) + 3.1) * 40.0));
    col += vec3(st) * uNight * smoothstep(0.0, 0.25, h) * 1.4;
    // Voie lactée.
    float band = exp(-pow(max(0.0001, abs(d.x * 0.7 + d.z * 0.5 - 0.1)), 2.0) * 9.0);
    col += vec3(0.35, 0.3, 0.55) * band * fbm(sp * 0.05) * uNight * 0.6;
  }
  // Lunes (une bleutée, une rosée).
  float md = clamp(dot(d, normalize(uMoonDir + vec3(1e-5))), 0.0, 1.0);
  float m2 = clamp(dot(d, normalize(uMoon2Dir + vec3(1e-5))), 0.0, 1.0);
  col += vec3(0.75, 0.85, 1.0) * (smoothstep(0.9985, 0.999, md) * 2.2 + pow(max(0.0001, md), 60.0) * 0.25) * (0.35 + uNight);
  col += vec3(1.0, 0.7, 0.85) * (smoothstep(0.9994, 0.9996, m2) * 1.8 + pow(max(0.0001, m2), 90.0) * 0.18) * (0.35 + uNight);
  // Nuages.
  if (h > 0.0) {
    vec2 cp = d.xz / (d.y + 0.12) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
    float c = fbm(cp);
    float cov = smoothstep(0.62 - uCloud * 0.3, 0.95, c) * smoothstep(0.0, 0.18, h);
    vec3 cc = mix(vec3(1.0), uSunColor, 0.25) * (1.0 - uNight * 0.85) + uHorizon * 0.25;
    cc *= 0.75 + 0.35 * fbm(cp * 2.0 + 4.0);
    col = mix(col, cc, cov * 0.85);
  }
  col = mix(col, uFog, uFogMix * (1.0 - smoothstep(0.0, 0.28, h)));
  gl_FragColor = vec4(col, 1.0);
}`;

const lerpColor = (a: THREE.Color, b: THREE.Color, t: number, out: THREE.Color) => out.copy(a).lerp(b, t);

const KEYS = [
  // t, top, horizon, sun color, sun intensity, ambient
  { t: 0.0, top: 0x050812, hor: 0x0e1628, sun: 0x8899cc, si: 0.0, amb: 0.22 },
  { t: 0.22, top: 0x0b1530, hor: 0x283a66, sun: 0xff9a5a, si: 0.1, amb: 0.3 },
  { t: 0.27, top: 0x3a5c9a, hor: 0xf3a86b, sun: 0xffb46b, si: 1.4, amb: 0.5 },
  { t: 0.35, top: 0x3d78c9, hor: 0xbcd8ef, sun: 0xfff1d6, si: 2.6, amb: 0.75 },
  { t: 0.5, top: 0x2f6fd0, hor: 0xc8e2f6, sun: 0xfffaf0, si: 3.0, amb: 0.85 },
  { t: 0.65, top: 0x3d74c4, hor: 0xc6dcef, sun: 0xfff0d6, si: 2.6, amb: 0.75 },
  { t: 0.73, top: 0x3a4f8a, hor: 0xff9a5c, sun: 0xff8a45, si: 1.3, amb: 0.5 },
  { t: 0.78, top: 0x111a38, hor: 0x3b3260, sun: 0xff6a3a, si: 0.1, amb: 0.3 },
  { t: 1.0, top: 0x050812, hor: 0x0e1628, sun: 0x8899cc, si: 0.0, amb: 0.22 },
];
const KC = KEYS.map((k) => ({ ...k, topC: new THREE.Color(k.top), horC: new THREE.Color(k.hor), sunC: new THREE.Color(k.sun) }));

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  readonly hemi = new THREE.HemisphereLight(0xbfd9ff, 0x4a4030, 0.8);
  readonly uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3() }, uMoon2Dir: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0.3 }, uFogMix: { value: 0.6 },
  };
  /** Heure du jour dans [0, 1) ; 0.5 = midi. */
  time = 0.3;
  day = 0;
  /** Durée d'une journée en secondes réelles. */
  dayLength = 1440;
  readonly fog: THREE.Fog;
  readonly fogColor = new THREE.Color();
  night = 0;
  sunHeight = 0;
  private biomeFog = new THREE.Color(0xbfd9ee);
  private targetFog = new THREE.Color(0xbfd9ee);
  private weatherDim = 0;
  private envScene = new THREE.Scene();
  private envDome: THREE.Mesh;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envTimer = 0;
  shadowExtent = 70;

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    const mat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.dome.scale.setScalar(2500);
    scene.add(this.dome);
    this.envDome = new THREE.Mesh(this.dome.geometry, mat);
    this.envDome.scale.setScalar(100);
    this.envScene.add(this.envDome);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(100, 16), new THREE.MeshBasicMaterial({ color: 0x3a4030 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -5;
    this.envScene.add(ground);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.fog = new THREE.Fog(0xbfd9ee, 200, 1500);
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target, this.hemi);
  }

  setShadowQuality(size: number): void {
    this.sun.castShadow = size > 0;
    if (size > 0) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.shadowExtent = size >= 4096 ? 110 : size >= 2048 ? 80 : 55;
      const c = this.sun.shadow.camera;
      c.left = -this.shadowExtent; c.right = this.shadowExtent; c.top = this.shadowExtent; c.bottom = -this.shadowExtent;
      c.near = 1; c.far = 900;
      c.updateProjectionMatrix();
    }
  }

  setBiomeFog(hex: number): void { this.targetFog.setHex(hex); }
  setWeatherDim(v: number): void { this.weatherDim = v; }

  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera, renderer: THREE.WebGLRenderer, viewDistance: number, timeScale = 1): void {
    this.time += (dt / this.dayLength) * timeScale;
    if (this.time >= 1) { this.time -= 1; this.day++; }
    this.uniforms.uTime.value += dt;
    const t = this.time;
    let k = 0;
    while (k < KC.length - 2 && KC[k + 1].t <= t) k++;
    const a = KC[k], b = KC[k + 1];
    const f = (t - a.t) / (b.t - a.t);
    const u = this.uniforms;
    lerpColor(a.topC, b.topC, f, u.uTop.value);
    lerpColor(a.horC, b.horC, f, u.uHorizon.value);
    lerpColor(a.sunC, b.sunC, f, u.uSunColor.value);
    const si = a.si + (b.si - a.si) * f;
    const amb = a.amb + (b.amb - a.amb) * f;
    // Soleil : lever à t = 0.25, coucher à 0.75.
    const ang = (t - 0.25) * Math.PI * 2;
    const sd = u.uSunDir.value.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.35).normalize();
    u.uMoonDir.value.set(-Math.cos(ang) * 0.7, -Math.sin(ang) * 0.9 + 0.15, -0.45).normalize();
    u.uMoon2Dir.value.set(-Math.cos(ang * 0.83 + 1.2) * 0.8, -Math.sin(ang * 0.83 + 1.2) * 0.8 + 0.25, 0.5).normalize();
    this.sunHeight = sd.y;
    this.night = THREE.MathUtils.clamp(1 - (sd.y + 0.12) / 0.3, 0, 1);
    u.uNight.value = this.night;

    // Brouillard : horizon + teinte de la région.
    this.biomeFog.lerp(this.targetFog, Math.min(1, dt * 0.5));
    this.fogColor.copy(u.uHorizon.value).lerp(this.biomeFog, 0.45 * (1 - this.night * 0.7));
    this.fogColor.lerp(new THREE.Color(0x8a9098), this.weatherDim * 0.4);
    u.uFog.value.copy(this.fogColor);
    this.fog.color.copy(this.fogColor);
    this.fog.far = viewDistance * (1 - this.weatherDim * 0.55);
    this.fog.near = this.fog.far * 0.18;
    u.uCloud.value = 0.3 + this.weatherDim * 0.7;

    // Lumière principale : soleil le jour, lune la nuit.
    const dim = 1 - this.weatherDim * 0.45;
    if (sd.y > -0.05) {
      this.sun.color.copy(u.uSunColor.value);
      this.sun.intensity = si * dim;
      this.sun.position.copy(sd).multiplyScalar(400);
    } else {
      this.sun.color.setHex(0x9fb6ff);
      this.sun.intensity = 0.45 * dim;
      this.sun.position.copy(u.uMoonDir.value).multiplyScalar(400);
      if (this.sun.position.y < 40) this.sun.position.y = 40;
    }
    // Ombres stables : caméra d'ombre alignée sur les texels.
    const texel = (this.shadowExtent * 2) / (this.sun.shadow.mapSize.x || 1024);
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.add(this.sun.target.position);
    this.sun.target.updateMatrixWorld();
    this.hemi.intensity = amb * 1.1 * dim;
    this.hemi.color.copy(u.uTop.value).lerp(new THREE.Color(1, 1, 1), 0.5);
    this.hemi.groundColor.setHex(0x3d3527).multiplyScalar(0.6 + amb * 0.6);
    this.dome.position.copy(camera.position);

    // Carte d'environnement (reflets du ciel) régénérée périodiquement.
    this.envTimer -= dt;
    if (this.envTimer <= 0 && this.pmrem) {
      this.envTimer = 6;
      this.envTarget?.dispose();
      this.envTarget = this.pmrem.fromScene(this.envScene, 0.02);
      this.scene.environment = this.envTarget.texture;
      this.scene.environmentIntensity = 0.35 + amb * 0.6;
    }
  }

  /** Lumière ambiante relative (0 nuit noire → 1 plein jour), utile pour l'audio et les PNJ. */
  get daylight(): number { return 1 - this.night; }

  dispose(): void {
    this.envTarget?.dispose();
    this.pmrem?.dispose();
  }
}
