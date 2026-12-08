// Pipeline de rendu : WebGLRenderer + post-process HDR (bloom sélectif, étalonnage, vignette, flash d'impact).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY_PRESETS, isTouch, type Settings } from './settings';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.32 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uDamage: { value: 0 },
    uSat: { value: 1.08 },
    uTime: { value: 0 },
    uUnderwater: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVignette, uFlash, uDamage, uSat, uTime, uUnderwater; uniform vec3 uFlashColor; varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      if (uUnderwater > 0.0) uv += vec2(sin(uv.y * 30.0 + uTime * 2.0), cos(uv.x * 25.0 + uTime * 1.7)) * 0.003 * uUnderwater;
      vec4 c = texture2D(tDiffuse, uv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = mix(c.rgb, c.rgb * vec3(0.45, 0.75, 1.0) + vec3(0.0, 0.05, 0.12), uUnderwater * 0.8);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= mix(1.0, smoothstep(0.85, 0.3, d), uVignette);
      c.rgb = mix(c.rgb, vec3(0.8, 0.05, 0.05), uDamage * smoothstep(0.25, 0.75, d) * 0.7);
      c.rgb = mix(c.rgb, uFlashColor, uFlash);
      gl_FragColor = c;
    }`,
};

export class RenderPipeline {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private grade: ShaderPass | null = null;
  private renderPass: RenderPass | null = null;
  private quality = 2;
  private scale = 1;
  /** Paramètres d'étalonnage, recopiés dans la passe à chaque image. */
  readonly grading = { vignette: 0.32, flash: 0, flashColor: new THREE.Color(1, 1, 1), damage: 0, sat: 1.08, time: 0, underwater: 0 };
  lost = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // statistiques cumulées sur toutes les passes
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.25, 3000);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.applySettings(this.lastSettings!); });
    addEventListener('resize', () => this.resize());
    screen.orientation?.addEventListener?.('change', () => setTimeout(() => this.resize(), 120));
  }

  private lastSettings: Settings | null = null;

  applySettings(s: Settings): void {
    this.lastSettings = s;
    this.quality = s.quality;
    const q = QUALITY_PRESETS[s.quality];
    const dprCap = isTouch ? Math.min(q.pixelRatio, 1.5) : q.pixelRatio;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, dprCap) * this.scale);
    this.renderer.shadowMap.enabled = q.shadows > 0;
    this.camera.fov = s.fov;
    this.camera.far = s.viewDistance * 1.1 + 200;
    this.camera.updateProjectionMatrix();
    this.buildComposer(q.bloom);
    this.resize();
  }

  /** Échelle de résolution dynamique (qualité auto). */
  setResolutionScale(k: number): void {
    if (Math.abs(k - this.scale) < 0.01) return;
    this.scale = k;
    if (this.lastSettings) {
      const q = QUALITY_PRESETS[this.lastSettings.quality];
      const dprCap = isTouch ? Math.min(q.pixelRatio, 1.5) : q.pixelRatio;
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, dprCap) * this.scale);
      this.resize();
    }
  }
  get resolutionScale() { return this.scale; }

  private buildComposer(bloom: boolean): void {
    this.composer?.dispose();
    this.composer = null; this.bloom = null; this.grade = null;
    const w = innerWidth, h = innerHeight;
    const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: isTouch || this.quality < 2 ? 0 : 4 });
    const composer = new EffectComposer(this.renderer, target);
    this.renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(this.renderPass);
    if (bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.45, 0.32, 1.02);
      composer.addPass(this.bloom);
    }
    composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    this.composer = composer;
  }

  resize(): void {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
    this.bloom?.resolution.set(w / 2, h / 2);
  }

  render(dt: number): void {
    if (this.lost) return;
    this.renderer.info.reset();
    const g = this.grading;
    g.time += dt;
    if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 4);
    if (this.grade) {
      const u = this.grade.uniforms as typeof GradeShader.uniforms;
      u.uTime.value = g.time; u.uFlash.value = g.flash; u.uFlashColor.value.copy(g.flashColor); u.uDamage.value = g.damage;
      u.uVignette.value = g.vignette; u.uSat.value = g.sat; u.uUnderwater.value = g.underwater;
    }
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  flash(color: number, strength = 0.5): void {
    this.grading.flashColor.setHex(color);
    this.grading.flash = Math.max(this.grading.flash, strength);
  }

  stats() {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  }
}
