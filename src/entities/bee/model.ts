// Modèle procédural de Bee (robot éclaireur original) + mode véhicule (petit rallye).
// Un seul matériau : couleur, rugosité, métal et émission sont portés par les sommets.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RobotProfile } from '../../game/profile';

export interface RobotRig {
  root: THREE.Group;
  robot: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; elbowL: THREE.Group; elbowR: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; kneeL: THREE.Group; kneeR: THREE.Group;
  thrusters: THREE.Group;
  glider: THREE.Group;
  car: THREE.Group;
  wheels: THREE.Object3D[];
  handR: THREE.Object3D;
  handL: THREE.Object3D;
  material: THREE.MeshPhysicalMaterial;
  glowUniform: { value: number };
  hitUniform: { value: number };
  meshes: THREE.Mesh[];
}

type Role = 'paint' | 'paint2' | 'metal' | 'dark' | 'glass' | 'glow' | 'rubber' | 'eye';

interface P { g: THREE.BufferGeometry; role: Role }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

function xf(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
  g.applyMatrix4(_m);
  return g;
}
const rbox = (w: number, h: number, d: number, r = 0.06, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cylY = (rt: number, rb: number, h: number, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);

function build(parts: P[], colors: Record<Role, THREE.Color>): THREE.BufferGeometry {
  const RME: Record<Role, [number, number, number]> = {
    paint: [0.32, 0.15, 0], paint2: [0.4, 0.2, 0], metal: [0.3, 0.9, 0], dark: [0.55, 0.6, 0], glass: [0.05, 0.1, 0.25],
    glow: [0.4, 0, 2.6], rubber: [0.9, 0, 0], eye: [0.3, 0, 4.0],
  };
  const geos: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    let g = p.g;
    g.deleteAttribute('uv');
    if (g.index) g = g.toNonIndexed();
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3), rme = new Float32Array(n * 3);
    const c = colors[p.role], r = RME[p.role];
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); rme.set(r, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('rme', new THREE.BufferAttribute(rme, 3));
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false)!;
  merged.computeBoundingSphere();
  for (const g of geos) g.dispose();
  return merged;
}

export function createRobotMaterial(): { material: THREE.MeshPhysicalMaterial; glow: { value: number }; hit: { value: number } } {
  const glow = { value: 1 }, hit = { value: 0 };
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.0 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = glow; shader.uniforms.uHit = hit;
    shader.vertexShader = 'attribute vec3 rme;\nvarying vec3 vRme;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRme = rme;');
    shader.fragmentShader = 'varying vec3 vRme;\nuniform float uGlow, uHit;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRme.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRme.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance = vColor.rgb * vRme.z * uGlow + vec3(1.0, 0.35, 0.25) * uHit * 1.5;`);
  };
  m.customProgramCacheKey = () => 'nc-robot-v1';
  return { material: m, glow, hit };
}

export function buildRobot(profile: RobotProfile): RobotRig {
  const C = (hex: string) => new THREE.Color(hex);
  const colors: Record<Role, THREE.Color> = {
    paint: C(profile.primary), paint2: C(profile.secondary), metal: new THREE.Color(0x8d939c), dark: new THREE.Color(0x24272d),
    glass: new THREE.Color(0x0c1520), glow: C(profile.accent), rubber: new THREE.Color(0x111113), eye: C(profile.eyes),
  };
  const { material, glow, hit } = createRobotMaterial();
  const meshes: THREE.Mesh[] = [];
  const mk = (parts: P[], parent: THREE.Object3D, name: string) => {
    const mesh = new THREE.Mesh(build(parts, colors), material);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = name;
    parent.add(mesh); meshes.push(mesh);
    return mesh;
  };
  const style = profile.style; // 0 éclaireur, 1 colosse, 2 svelte
  const bulk = style === 1 ? 1.18 : style === 2 ? 0.88 : 1;
  const lean = style === 2 ? 1.06 : 1;

  const root = new THREE.Group(); root.name = 'bee';
  const robot = new THREE.Group(); root.add(robot);
  const body = new THREE.Group(); robot.add(body);

  // --- Bassin
  mk([
    { g: rbox(0.62 * bulk, 0.26, 0.4, 0.07), role: 'paint2' },
    { g: xf(rbox(0.5 * bulk, 0.12, 0.42, 0.04), 0, -0.14, 0), role: 'dark' },
    { g: xf(cylY(0.06, 0.06, 0.66 * bulk, 10), 0, -0.04, 0, 0, 0, Math.PI / 2), role: 'metal' },
  ], body, 'pelvis').position.set(0, 1.02 * lean, 0);

  // --- Torse
  const torso = new THREE.Group(); torso.position.set(0, 1.12 * lean, 0); body.add(torso);
  const chest: P[] = [
    { g: xf(rbox(0.5 * bulk, 0.3, 0.34, 0.06), 0, 0.12, 0), role: 'dark' }, // abdomen
    { g: xf(rbox(0.92 * bulk, 0.5, 0.56, 0.12, 3), 0, 0.5, 0), role: 'paint' }, // poitrine
    { g: xf(rbox(0.6 * bulk, 0.28, 0.08, 0.04), 0, 0.56, 0.27, -0.12), role: 'paint2' }, // plastron
    { g: xf(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20), 0, 0.5, 0.31, Math.PI / 2), role: 'glow' }, // cœur
    { g: xf(new THREE.TorusGeometry(0.13, 0.025, 6, 20), 0, 0.5, 0.31), role: 'metal' },
    { g: xf(rbox(0.3, 0.06, 0.06, 0.02), -0.25 * bulk, 0.36, 0.28), role: 'glow' },
    { g: xf(rbox(0.3, 0.06, 0.06, 0.02), 0.25 * bulk, 0.36, 0.28), role: 'glow' },
    { g: xf(rbox(0.24, 0.12, 0.2, 0.04), 0, 0.82, 0), role: 'metal' }, // col
    // Phares de rallye intégrés au torse (indice de la transformation).
    { g: xf(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14), -0.33 * bulk, 0.62, 0.29, Math.PI / 2), role: 'eye' },
    { g: xf(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 14), 0.33 * bulk, 0.62, 0.29, Math.PI / 2), role: 'eye' },
    // Dos : aileron + réacteurs.
    { g: xf(rbox(0.8 * bulk, 0.06, 0.24, 0.02), 0, 0.82, -0.36, 0.3), role: 'paint2' },
    { g: xf(rbox(0.05, 0.2, 0.2, 0.02), -0.34 * bulk, 0.72, -0.34), role: 'paint2' },
    { g: xf(rbox(0.05, 0.2, 0.2, 0.02), 0.34 * bulk, 0.72, -0.34), role: 'paint2' },
  ];
  mk(chest, torso, 'chest');
  const thrusters = new THREE.Group(); thrusters.position.set(0, 0.45, -0.32); torso.add(thrusters);
  mk([
    { g: xf(cylY(0.09, 0.12, 0.34, 12), -0.18, 0, 0, 0.25), role: 'metal' },
    { g: xf(cylY(0.09, 0.12, 0.34, 12), 0.18, 0, 0, 0.25), role: 'metal' },
    { g: xf(cylY(0.075, 0.075, 0.02, 12), -0.18, -0.17, -0.04, 0.25), role: 'glow' },
    { g: xf(cylY(0.075, 0.075, 0.02, 12), 0.18, -0.17, -0.04, 0.25), role: 'glow' },
  ], thrusters, 'thrusters');

  // Planeur (ailes repliables, visibles en vol plané).
  const glider = new THREE.Group(); glider.position.set(0, 0.6, -0.36); torso.add(glider); glider.visible = false;
  const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0); wingShape.lineTo(1.6, 0.15); wingShape.lineTo(1.5, -0.25); wingShape.lineTo(0.2, -0.35); wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.04, bevelEnabled: false });
  const wl = wingGeo.clone(); xf(wl, 0.1, 0, 0, 0, 0, 0);
  const wr = wingGeo.clone(); xf(wr, -0.1, 0, 0.04, 0, Math.PI, 0);
  mk([{ g: wl, role: 'paint' }, { g: wr, role: 'paint' }, { g: xf(rbox(1.4, 0.03, 0.05, 0.01), 0.9, 0.05, 0.05), role: 'glow' }, { g: xf(rbox(1.4, 0.03, 0.05, 0.01), -0.9, 0.05, 0.05), role: 'glow' }], glider, 'glider');

  // --- Tête
  const head = new THREE.Group(); head.position.set(0, 0.88, 0.02); torso.add(head);
  mk([
    { g: xf(rbox(0.44, 0.38, 0.42, 0.12, 3), 0, 0.2, 0), role: 'paint' },
    { g: xf(rbox(0.38, 0.14, 0.06, 0.04), 0, 0.22, 0.2), role: 'glass' }, // visière
    { g: xf(rbox(0.12, 0.05, 0.03, 0.015), -0.09, 0.22, 0.235), role: 'eye' },
    { g: xf(rbox(0.12, 0.05, 0.03, 0.015), 0.09, 0.22, 0.235), role: 'eye' },
    { g: xf(rbox(0.2, 0.06, 0.05, 0.02), 0, 0.07, 0.2), role: 'paint2' }, // mentonnière
    { g: xf(rbox(0.06, 0.2, 0.24, 0.025), -0.25, 0.2, -0.02), role: 'paint2' }, // oreilles
    { g: xf(rbox(0.06, 0.2, 0.24, 0.025), 0.25, 0.2, -0.02), role: 'paint2' },
    { g: xf(cylY(0.015, 0.02, 0.34, 6), -0.15, 0.5, -0.05, -0.25, 0, 0.25), role: 'metal' }, // antennes
    { g: xf(cylY(0.015, 0.02, 0.34, 6), 0.15, 0.5, -0.05, -0.25, 0, -0.25), role: 'metal' },
    { g: xf(new THREE.SphereGeometry(0.04, 8, 6), -0.2, 0.66, -0.1), role: 'glow' },
    { g: xf(new THREE.SphereGeometry(0.04, 8, 6), 0.2, 0.66, -0.1), role: 'glow' },
    { g: xf(rbox(0.1, 0.06, 0.3, 0.02), 0, 0.41, -0.02), role: 'paint2' }, // crête
  ], head, 'head');

  // --- Bras
  const arm = (side: number) => {
    const sh = new THREE.Group(); sh.position.set(0.56 * bulk * side, 0.62, 0); torso.add(sh);
    mk([
      { g: xf(rbox(0.34 * bulk, 0.28, 0.4, 0.09, 3), 0.05 * side, 0.02, 0), role: 'paint' }, // épaulière
      { g: xf(rbox(0.06, 0.1, 0.3, 0.02), 0.22 * side * bulk, 0.04, 0), role: 'paint2' },
      { g: xf(cylY(0.09 * bulk, 0.08 * bulk, 0.42, 10), 0, -0.26, 0), role: 'metal' }, // bras
    ], sh, 'upperArm');
    const el = new THREE.Group(); el.position.set(0, -0.48, 0); sh.add(el);
    mk([
      { g: new THREE.SphereGeometry(0.1 * bulk, 10, 8), role: 'dark' },
      { g: xf(rbox(0.22 * bulk, 0.4, 0.24 * bulk, 0.06), 0, -0.22, 0.01), role: 'paint' }, // avant-bras
      { g: xf(rbox(0.06, 0.24, 0.06, 0.02), 0.11 * side * bulk, -0.22, 0.06), role: 'glow' },
      { g: xf(rbox(0.2 * bulk, 0.18, 0.2, 0.05), 0, -0.5, 0.02), role: 'dark' }, // poing
      { g: xf(rbox(0.2 * bulk, 0.05, 0.08, 0.02), 0, -0.48, 0.12), role: 'metal' },
    ], el, 'forearm');
    const hand = new THREE.Object3D(); hand.position.set(0, -0.55, 0.05); el.add(hand);
    return { sh, el, hand };
  };
  const L = arm(-1), R = arm(1);

  // --- Jambes (roues sur les mollets : héritage du mode véhicule)
  const wheels: THREE.Object3D[] = [];
  const leg = (side: number) => {
    const hip = new THREE.Group(); hip.position.set(0.21 * bulk * side, 1.0 * lean, 0); body.add(hip);
    mk([
      { g: new THREE.SphereGeometry(0.11, 10, 8), role: 'dark' },
      { g: xf(rbox(0.26 * bulk, 0.46 * lean, 0.3, 0.07), 0, -0.25 * lean, 0), role: 'paint2' },
      { g: xf(rbox(0.2 * bulk, 0.2, 0.06, 0.03), 0, -0.22 * lean, 0.16), role: 'paint' },
    ], hip, 'thigh');
    const kn = new THREE.Group(); kn.position.set(0, -0.5 * lean, 0); hip.add(kn);
    mk([
      { g: new THREE.SphereGeometry(0.1, 10, 8), role: 'metal' },
      { g: xf(rbox(0.3 * bulk, 0.46 * lean, 0.34, 0.08), 0, -0.24 * lean, 0), role: 'paint' },
      { g: xf(cylY(0.13, 0.13, 0.1, 16), 0.19 * side * bulk, -0.2 * lean, -0.04, 0, 0, Math.PI / 2), role: 'rubber' },
      { g: xf(cylY(0.06, 0.06, 0.11, 10), 0.19 * side * bulk, -0.2 * lean, -0.04, 0, 0, Math.PI / 2), role: 'metal' },
      { g: xf(rbox(0.28 * bulk, 0.12, 0.44, 0.05), 0, -0.5 * lean, 0.06), role: 'dark' }, // pied
      { g: xf(rbox(0.26 * bulk, 0.04, 0.1, 0.02), 0, -0.47 * lean, 0.27), role: 'glow' },
    ], kn, 'shin');
    return { hip, kn };
  };
  const LL = leg(-1), LR = leg(1);

  // --- Véhicule (caché en mode robot)
  const car = new THREE.Group(); car.visible = false; root.add(car);
  const carParts: P[] = [
    { g: xf(rbox(1.75, 0.5, 3.7, 0.2, 3), 0, 0.62, 0), role: 'paint' }, // caisse
    { g: xf(rbox(1.5, 0.45, 1.8, 0.22, 3), 0, 1.05, -0.25), role: 'paint' }, // habitacle
    { g: xf(rbox(1.52, 0.32, 1.6, 0.14), 0, 1.07, -0.22), role: 'glass' },
    { g: xf(rbox(1.8, 0.2, 0.5, 0.06), 0, 0.45, 1.75), role: 'paint2' }, // pare-chocs
    { g: xf(rbox(1.8, 0.2, 0.4, 0.06), 0, 0.45, -1.78), role: 'paint2' },
    { g: xf(rbox(1.0, 0.18, 0.06, 0.03), 0, 0.62, 1.86), role: 'dark' }, // calandre
    { g: xf(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16), -0.6, 0.66, 1.86, Math.PI / 2), role: 'eye' },
    { g: xf(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16), 0.6, 0.66, 1.86, Math.PI / 2), role: 'eye' },
    { g: xf(rbox(0.3, 0.1, 0.04, 0.02), -0.62, 0.68, -1.86), role: 'glow' },
    { g: xf(rbox(0.3, 0.1, 0.04, 0.02), 0.62, 0.68, -1.86), role: 'glow' },
    { g: xf(rbox(1.7, 0.06, 0.36, 0.02), 0, 1.38, -1.55, 0.12), role: 'paint2' }, // aileron
    { g: xf(rbox(0.06, 0.3, 0.2, 0.02), -0.7, 1.22, -1.55), role: 'paint2' },
    { g: xf(rbox(0.06, 0.3, 0.2, 0.02), 0.7, 1.22, -1.55), role: 'paint2' },
    { g: xf(rbox(0.12, 0.5, 0.05, 0.02), 0, 0.88, 1.2, -1.2), role: 'paint2' }, // bande de capot
    { g: xf(cylY(0.08, 0.1, 0.3, 10), -0.4, 0.35, -1.95, Math.PI / 2), role: 'metal' }, // échappements
    { g: xf(cylY(0.08, 0.1, 0.3, 10), 0.4, 0.35, -1.95, Math.PI / 2), role: 'metal' },
  ];
  mk(carParts, car, 'carBody');
  const wheelGeo: P[] = [
    { g: xf(cylY(0.38, 0.38, 0.32, 20), 0, 0, 0, 0, 0, Math.PI / 2), role: 'rubber' },
    { g: xf(cylY(0.22, 0.22, 0.34, 12), 0, 0, 0, 0, 0, Math.PI / 2), role: 'metal' },
    { g: xf(rbox(0.36, 0.06, 0.06, 0.01), 0, 0, 0), role: 'glow' },
  ];
  const wheelMesh = build(wheelGeo, colors);
  for (const [x, z] of [[-0.88, 1.2], [0.88, 1.2], [-0.88, -1.2], [0.88, -1.2]]) {
    const w = new THREE.Mesh(wheelMesh, material); w.position.set(x, 0.38, z); w.castShadow = true; car.add(w); wheels.push(w); meshes.push(w);
  }

  const s = 0.82 + profile.stats.size * 0.036;
  root.scale.setScalar(s);

  return {
    root, robot, body, torso, head, armL: L.sh, armR: R.sh, elbowL: L.el, elbowR: R.el, legL: LL.hip, legR: LR.hip, kneeL: LL.kn, kneeR: LR.kn,
    thrusters, glider, car, wheels, handR: R.hand, handL: L.hand, material, glowUniform: glow, hitUniform: hit, meshes,
  };
}

export function disposeRig(rig: RobotRig): void {
  const seen = new Set<THREE.BufferGeometry>();
  rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); } });
  rig.material.dispose();
}
