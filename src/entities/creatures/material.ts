// Matériau des créatures : MeshStandardMaterial + animation par parties dans le vertex shader.
// Attributs d'instance : aAnim (phase, déplacement, attaque, coup reçu), aState (mort, altération, graine, vol).
import * as THREE from 'three';
import type { BodyPlan } from '../../data/creatures';

export const PLAN_ID: Record<BodyPlan, number> = { quad: 0, biped: 1, bird: 2, insect: 3, blob: 4, serpent: 5, drone: 6, golem: 7, crab: 8, fish: 9 };

const HEAD = /* glsl */ `
  attribute float aPart;
  attribute vec3 aPivot;
  attribute vec4 aAnim;
  attribute vec4 aState;
  uniform float uTime;
  uniform float uPlan;
  varying float vGlow;
  varying float vHurt;
  varying float vStatus;
  varying float vDead;
  // rotation de Rodrigues autour d'un axe passant par un pivot
  void rotAround(inout vec3 p, inout vec3 n, vec3 piv, vec3 ax, float a) {
    float c = cos(a), s = sin(a);
    vec3 q = p - piv;
    q = q * c + cross(ax, q) * s + ax * dot(ax, q) * (1.0 - c);
    p = q + piv;
    n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1.0 - c);
  }
`;

const BODY = /* glsl */ `
  vec3 tp = transformed;
  vec3 tn = objectNormal;
  float part = aPart;
  float ph = aAnim.x, mv = aAnim.y, atk = aAnim.z;
  float frozen = step(1.5, aState.y) * step(aState.y, 2.5);
  float tt = (uTime + aState.z * 17.0) * (1.0 - frozen * 0.98);
  float fly = aState.w;
  float plan = uPlan;
  float lunge = sin(clamp(atk, 0.0, 1.0) * 3.14159);
  // pattes : marche alternée
  if (part > 1.5 && part < 5.5) {
    float off = (part < 2.5 || part > 4.5) ? 0.0 : 3.14159;
    float amp = plan > 7.5 && plan < 8.5 ? 0.45 : (plan > 2.5 && plan < 3.5 ? 0.5 : 0.75);
    float a = sin(ph + off) * amp * mv * (1.0 - fly);
    if (plan > 1.5 && plan < 2.5) a += fly * 0.9; // oiseau en vol : pattes repliées
    if (plan > 7.5 && plan < 8.5) rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), a); // crabe : de côté
    else rotAround(tp, tn, aPivot, vec3(1.0, 0.0, 0.0), a);
  }
  // ailes / bras
  if (part > 6.5 && part < 8.5) {
    float sd = part < 7.5 ? 1.0 : -1.0;
    if (plan > 1.5 && plan < 3.5) {
      float rate = plan > 2.5 ? 42.0 : 11.0;
      float flap = sin(tt * rate) * mix(0.12, 0.95, fly) + mix(0.0, 0.15, fly) + lunge * 0.6;
      rotAround(tp, tn, aPivot, vec3(0.0, 0.0, 1.0), flap * sd);
    } else if (plan > 7.5) {
      rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), sd * (lunge * 0.7 - 0.1 + sin(tt * 2.0) * 0.05));
      rotAround(tp, tn, aPivot, vec3(1.0, 0.0, 0.0), -lunge * 0.4);
    } else {
      float swing = sin(ph + (part < 7.5 ? 3.14159 : 0.0)) * 0.6 * mv;
      rotAround(tp, tn, aPivot, vec3(1.0, 0.0, 0.0), swing - lunge * 2.3);
      rotAround(tp, tn, aPivot, vec3(0.0, 0.0, 1.0), sd * (0.08 + sin(tt * 1.7) * 0.04));
    }
  }
  // queue / rotor
  if (part > 5.5 && part < 6.5) {
    if (plan > 5.5 && plan < 6.5) rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), tt * 32.0);
    else if (plan > 8.5) rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), sin(tt * 9.0) * 0.5);
    else rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), sin(tt * 3.0 + ph * 0.5) * 0.35);
  }
  // tête : respiration, regard, morsure
  if (part > 0.5 && part < 1.5) {
    rotAround(tp, tn, aPivot, vec3(1.0, 0.0, 0.0), sin(tt * 1.3) * 0.07 + lunge * 0.55);
    rotAround(tp, tn, aPivot, vec3(0.0, 1.0, 0.0), sin(tt * 0.6 + aState.z * 9.0) * 0.18 * (1.0 - mv));
  }
  // corps entier selon le plan
  if (plan > 3.5 && plan < 4.5) { // gelée : écrasement / étirement
    float sq = 1.0 + sin(ph) * 0.14 * mv + sin(tt * 2.2) * 0.04 + lunge * 0.35;
    tp.y *= sq; tp.xz *= inversesqrt(max(0.2, sq));
  } else if (plan > 4.5 && plan < 5.5) { // serpent : ondulation
    float w = sin(tp.z * 2.6 - ph * 1.2) * (0.12 + mv * 0.16) * smoothstep(0.6, -2.2, tp.z);
    tp.x += w;
    tp.z += lunge * 0.6 * smoothstep(-0.5, 0.6, tp.z);
    tp.y += lunge * 0.35 * smoothstep(0.0, 0.6, tp.z);
  } else if (plan > 8.5) { // poisson
    tp.x += sin(tp.z * 3.0 - tt * 7.0) * 0.07 * smoothstep(0.4, -0.6, tp.z);
  } else {
    tp.y += abs(sin(ph)) * 0.06 * mv;
    tp.z += lunge * 0.3;
    if (plan > 5.5 && plan < 6.5) tp.y += sin(tt * 2.0) * 0.08; // drone : flottement
    if (plan > 1.5 && plan < 2.5) tp.y += fly * sin(tt * 5.5) * 0.05;
  }
  // mort : bascule sur le côté et s'enfonce
  float dead = aState.x;
  if (dead > 0.0) {
    rotAround(tp, tn, vec3(0.0), vec3(0.0, 0.0, 1.0), dead * 1.45);
    tp.y -= dead * dead * 0.35;
  }
  transformed = tp;
  objectNormal = tn;
  vGlow = step(8.5, part);
  vHurt = aAnim.w;
  vStatus = aState.y;
  vDead = dead;
`;

export function createCreatureMaterial(plan: BodyPlan): THREE.MeshStandardMaterial & { userData: { uniforms: Record<string, THREE.IUniform> } } {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, flatShading: true }) as THREE.MeshStandardMaterial & { userData: { uniforms: Record<string, THREE.IUniform> } };
  const uniforms = { uTime: { value: 0 }, uPlan: { value: PLAN_ID[plan] } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    // flatShading : la normale est dérivée de la position animée dans le fragment shader.
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BODY);
    sh.fragmentShader = 'varying float vGlow; varying float vHurt; varying float vStatus; varying float vDead;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.6;
      totalEmissiveRadiance += vec3(1.0, 0.95, 0.9) * vHurt * 1.6;
      if (vStatus > 0.5 && vStatus < 1.5) totalEmissiveRadiance += vec3(1.2, 0.35, 0.05) * (0.45 + 0.35 * sin(vHurt + gl_FragCoord.y * 0.05));
      if (vStatus > 1.5 && vStatus < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.65, 0.85, 1.0), 0.65); totalEmissiveRadiance += vec3(0.1, 0.3, 0.6); }
      if (vStatus > 2.5 && vStatus < 3.5) totalEmissiveRadiance += vec3(0.9, 0.85, 0.2) * step(0.5, fract(gl_FragCoord.x * 0.02 + gl_FragCoord.y * 0.03));
      if (vStatus > 4.5) diffuseColor.rgb *= 0.75;
      diffuseColor.rgb *= 1.0 - vDead * 0.55;`,
    );
  };
  mat.customProgramCacheKey = () => 'nc-creature-v1';
  return mat;
}

/** Matériau d'ombre qui suit l'animation (sinon l'ombre resterait figée). */
export function createCreatureDepthMaterial(uniforms: Record<string, THREE.IUniform>): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 objectNormal = vec3(0.0, 1.0, 0.0);\n' + BODY);
  };
  m.customProgramCacheKey = () => 'nc-creature-depth-v1';
  return m;
}
