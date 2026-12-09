// Eau : océan, lacs et rivières au niveau 0. Vagues dans le vertex shader, profondeur lue dans la
// carte de hauteurs du monde (DataTexture) pour la couleur, la transparence et l'écume.
import * as THREE from 'three';

export class Water {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: null as THREE.Texture | null },
    uHasHeight: { value: 0 },
    uDeep: { value: new THREE.Color(0x0b3d63) },
    uShallow: { value: new THREE.Color(0x2bb3b8) },
    uNight: { value: 0 },
  };

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, 160, 160);
    g.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshStandardMaterial({ color: 0x1e6f9a, roughness: 0.06, metalness: 0.0, transparent: true, depthWrite: false });
    const u = this.uniforms;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = `uniform float uTime;\nvarying vec3 vWW;\n` + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 wp0 = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float fade = 1.0 - smoothstep(150.0, 600.0, length(wp0.xz - cameraPosition.xz));
          float w1 = sin(wp0.x * 0.05 + uTime * 0.9) * 0.35 + sin(wp0.z * 0.07 - uTime * 1.1) * 0.25 + sin((wp0.x + wp0.z) * 0.13 + uTime * 1.7) * 0.12;
          transformed.y += w1 * fade;
          vWW = wp0;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          {
            vec3 wq = (modelMatrix * vec4(position, 1.0)).xyz;
            float dx = cos(wq.x * 0.05 + uTime * 0.9) * 0.0175 + cos((wq.x + wq.z) * 0.13 + uTime * 1.7) * 0.0156;
            float dz = -cos(wq.z * 0.07 - uTime * 1.1) * 0.0175 + cos((wq.x + wq.z) * 0.13 + uTime * 1.7) * 0.0156;
            objectNormal = normalize(vec3(-dx, 1.0, -dz));
          }`);
      shader.fragmentShader = `uniform float uTime, uHasHeight, uNight;\nuniform sampler2D uHeight;\nuniform vec3 uDeep, uShallow;\nvarying vec3 vWW;\n
        float wh(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
        float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y); }
        ` + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float terr = -30.0;
          if (uHasHeight > 0.5) terr = texture2D(uHeight, (vWW.xz + 4500.0) / 9000.0).r;
          float depth = max(0.0, -terr);
          float shore = 1.0 - smoothstep(0.0, 3.5, depth);
          vec3 wcol = mix(uDeep, uShallow, smoothstep(14.0, 0.5, depth));
          diffuseColor.rgb = wcol * (1.0 - uNight * 0.6);
          float ripple = wn(vWW.xz * 0.6 + uTime * 0.4) * wn(vWW.xz * 0.9 - uTime * 0.3);
          float foam = smoothstep(0.55, 1.0, shore + ripple * 0.6) * shore;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.97, 1.0), foam * 0.75);
          diffuseColor.a = mix(0.92, 0.55, shore) + foam * 0.3;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            vec2 q = vWW.xz;
            float e = 0.2;
            float n0 = wn(q * 0.35 + uTime * 0.25) + wn(q * 0.9 - uTime * 0.35) * 0.5;
            float nx = wn((q + vec2(e, 0.0)) * 0.35 + uTime * 0.25) + wn((q + vec2(e, 0.0)) * 0.9 - uTime * 0.35) * 0.5;
            float nz = wn((q + vec2(0.0, e)) * 0.35 + uTime * 0.25) + wn((q + vec2(0.0, e)) * 0.9 - uTime * 0.35) * 0.5;
            vec3 pn = normalize(vec3((n0 - nx) * 1.6, 1.0, (n0 - nz) * 1.6));
            normal = normalize(normal + (viewMatrix * vec4(pn - vec3(0.0, 1.0, 0.0), 0.0)).xyz * 0.6);
          }`);
    };
    this.material.customProgramCacheKey = () => 'nc-water-v1';
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'water';
  }

  setHeightMap(heights: Float32Array, size: number): void {
    // Demi-flottants : le filtrage linéaire est garanti en WebGL2 (contrairement aux flottants 32 bits).
    const half = new Uint16Array(heights.length);
    for (let i = 0; i < heights.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.max(-60, Math.min(60, heights[i])));
    const tex = new THREE.DataTexture(half, size, size, THREE.RedFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.uniforms.uHeight.value = tex;
    this.uniforms.uHasHeight.value = 1;
  }

  update(dt: number, camera: THREE.Camera, viewDistance: number, night: number): void {
    this.uniforms.uTime.value += dt;
    this.uniforms.uNight.value = night;
    const size = viewDistance * 2.2;
    const snap = size / 160;
    this.mesh.scale.set(size, 1, size);
    this.mesh.position.set(Math.round(camera.position.x / snap) * snap, 0, Math.round(camera.position.z / snap) * snap);
  }

  /** Hauteur approximative de la surface (vagues) pour la flottaison. */
  surfaceAt(x: number, z: number): number {
    const t = this.uniforms.uTime.value;
    return Math.sin(x * 0.05 + t * 0.9) * 0.35 + Math.sin(z * 0.07 - t * 1.1) * 0.25 + Math.sin((x + z) * 0.13 + t * 1.7) * 0.12;
  }
}
