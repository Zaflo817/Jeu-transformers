// Animation procédurale du robot : locomotion, saut, combos, sorts, vol plané, nage, transformation.
import * as THREE from 'three';
import type { RobotRig } from './model';

export interface AnimState {
  speed: number;
  maxSpeed: number;
  grounded: boolean;
  vy: number;
  swimming: boolean;
  gliding: boolean;
  attack: number; // -1 = aucun, sinon étape du combo (0..2)
  attackT: number; // 0..1
  cast: number; // 0..1 (bras tendu)
  harvest: number; // 0..1
  hurt: number; // 0..1
  dead: boolean;
  carBlend: number; // 0 robot → 1 véhicule
  steer: number; // -1..1
  boosting: boolean;
  building: number;
  wave: number;
}

export function newAnimState(): AnimState {
  return { speed: 0, maxSpeed: 8, grounded: true, vy: 0, swimming: false, gliding: false, attack: -1, attackT: 0, cast: 0, harvest: 0, hurt: 0, dead: false, carBlend: 0, steer: 0, boosting: false, building: 0, wave: 0 };
}

const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t: number) => t * t * (3 - 2 * t);

export class RobotAnimator {
  private phase = 0;
  private t = 0;
  private blink = 0;
  private landSquash = 0;
  private wasGrounded = true;
  private deathT = 0;
  // Valeurs lissées des articulations.
  private j = { hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, shL: 0, shR: 0, shLz: 0, shRz: 0, elL: 0, elR: 0, torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0, bob: 0 };

  update(dt: number, rig: RobotRig, s: AnimState): void {
    this.t += dt;
    const j = this.j;
    const run = Math.min(1, s.speed / Math.max(1, s.maxSpeed));
    // Phase de marche proportionnelle à la distance (pas de glisse des pieds).
    this.phase += s.speed * dt * (s.grounded ? 1.15 : 0.3);
    const ph = this.phase;
    const sw = Math.sin(ph), cw = Math.cos(ph);

    let hipL = 0, hipR = 0, kneeL = 0, kneeR = 0, shL = 0, shR = 0, shLz = 0.12, shRz = -0.12, elL = -0.25, elR = -0.25;
    let torsoX = 0, torsoY = 0, torsoZ = 0, headX = 0, headY = 0, bob = 0;

    if (s.swimming) {
      const p = this.t * 3;
      shL = -2.6 + Math.sin(p) * 0.9; shR = -2.6 + Math.sin(p + Math.PI) * 0.9; elL = elR = -0.3;
      hipL = Math.sin(p * 1.5) * 0.5; hipR = -hipL; kneeL = kneeR = 0.4; torsoX = 0.9; bob = -0.6;
    } else if (s.gliding) {
      shLz = 1.45; shRz = -1.45; shL = shR = -0.2; elL = elR = 0; hipL = 0.25; hipR = 0.35; kneeL = kneeR = 0.4; torsoX = 0.55;
    } else if (!s.grounded) {
      const up = s.vy > 0 ? 1 : 0;
      hipL = -0.9 + up * 0.3; hipR = 0.25; kneeL = 1.2; kneeR = 0.55;
      shL = -0.6 - up * 1.2; shR = 0.5 - up * 1.5; shLz = 0.45; shRz = -0.45; elL = elR = -0.8;
      torsoX = s.vy < 0 ? 0.08 : -0.08;
    } else {
      // Locomotion : marche → course.
      const amp = 0.45 + run * 0.55;
      hipL = sw * amp; hipR = -sw * amp;
      kneeL = Math.max(0, -cw) * (0.5 + run * 1.0) + 0.05; kneeR = Math.max(0, cw) * (0.5 + run * 1.0) + 0.05;
      shL = -sw * (0.35 + run * 0.6); shR = sw * (0.35 + run * 0.6);
      elL = -0.3 - run * 0.9; elR = -0.3 - run * 0.9;
      torsoX = run * 0.22; torsoY = sw * 0.12 * run;
      bob = (Math.abs(cw) - 0.5) * 0.07 * (0.4 + run);
      // Respiration au repos.
      const idle = 1 - Math.min(1, s.speed / 1.5);
      bob += Math.sin(this.t * 2.2) * 0.012 * idle;
      shLz += Math.sin(this.t * 2.2) * 0.03 * idle; shRz -= Math.sin(this.t * 2.2) * 0.03 * idle;
      headY = Math.sin(this.t * 0.37) * 0.35 * idle; headX = Math.sin(this.t * 0.23) * 0.08 * idle;
    }

    // Combos de corps à corps.
    if (s.attack >= 0) {
      const a = s.attackT;
      const wind = a < 0.3 ? ease(a / 0.3) : 1 - ease(Math.min(1, (a - 0.3) / 0.7));
      const strike = a < 0.3 ? -0.3 * ease(a / 0.3) : ease(Math.min(1, (a - 0.3) / 0.25)) * (1 - ease(Math.max(0, (a - 0.6) / 0.4)));
      if (s.attack === 0) { // direct du droit
        shR = -1.55 * strike + 0.6 * wind * (a < 0.3 ? 1 : 0); elR = -0.1 - 1.4 * (1 - strike); torsoY = -0.45 * strike + 0.3 * wind; shRz = -0.2;
      } else if (s.attack === 1) { // crochet du gauche
        shL = -1.5 * strike; shLz = 0.6 * strike + 0.12; elL = -0.6 * (1 - strike) - 0.2; torsoY = 0.5 * strike - 0.3 * wind;
      } else { // frappe au sol à deux mains
        const up = a < 0.4 ? ease(a / 0.4) : 1 - ease(Math.min(1, (a - 0.4) / 0.2));
        shL = shR = -2.9 * up - 0.4 * (1 - up) * (a > 0.4 ? 1 : 0); elL = elR = -0.4;
        torsoX = 0.6 * (a > 0.4 ? ease(Math.min(1, (a - 0.4) / 0.15)) : -0.3 * up);
        kneeL = kneeR = 0.6 * (a > 0.45 ? 1 : 0); hipL = hipR = -0.5 * (a > 0.45 ? 1 : 0);
      }
    }
    if (s.harvest > 0) {
      const h = Math.sin(s.harvest * Math.PI);
      shR = -2.2 * h + 0.3; elR = -0.5; torsoY = -0.3 * h; shL = -0.5 * h;
    }
    if (s.cast > 0) {
      shR = damp(shR, -1.55, 30, 1) * s.cast + shR * (1 - s.cast); elR = -0.05 * s.cast + elR * (1 - s.cast);
      shL = -1.3 * s.cast + shL * (1 - s.cast); elL = -0.3;
      torsoY = -0.15 * s.cast;
    }
    if (s.building > 0) { shR = -1.2; elR = -0.6; headX = 0.3; }
    if (s.wave > 0) { shRz = -2.6 * Math.min(1, s.wave * 3); elR = -0.5 + Math.sin(this.t * 12) * 0.5; }
    if (s.hurt > 0) { torsoX -= 0.35 * s.hurt; headX -= 0.3 * s.hurt; }

    // Atterrissage : écrasement bref.
    if (s.grounded && !this.wasGrounded) this.landSquash = Math.min(1, Math.abs(s.vy) / 14 + 0.3);
    this.wasGrounded = s.grounded;
    this.landSquash = Math.max(0, this.landSquash - dt * 4);
    bob -= this.landSquash * 0.18;
    kneeL += this.landSquash * 0.7; kneeR += this.landSquash * 0.7; hipL -= this.landSquash * 0.35; hipR -= this.landSquash * 0.35;

    // Lissage.
    const k = s.attack >= 0 ? 40 : 14;
    j.hipL = damp(j.hipL, hipL, k, dt); j.hipR = damp(j.hipR, hipR, k, dt);
    j.kneeL = damp(j.kneeL, kneeL, k, dt); j.kneeR = damp(j.kneeR, kneeR, k, dt);
    j.shL = damp(j.shL, shL, k, dt); j.shR = damp(j.shR, shR, k, dt);
    j.shLz = damp(j.shLz, shLz, k, dt); j.shRz = damp(j.shRz, shRz, k, dt);
    j.elL = damp(j.elL, elL, k, dt); j.elR = damp(j.elR, elR, k, dt);
    j.torsoX = damp(j.torsoX, torsoX, 10, dt); j.torsoY = damp(j.torsoY, torsoY, k, dt); j.torsoZ = damp(j.torsoZ, torsoZ, 10, dt);
    j.headX = damp(j.headX, headX, 6, dt); j.headY = damp(j.headY, headY, 4, dt); j.bob = damp(j.bob, bob, 18, dt);

    rig.legL.rotation.set(j.hipL, 0, 0); rig.legR.rotation.set(j.hipR, 0, 0);
    rig.kneeL.rotation.set(j.kneeL, 0, 0); rig.kneeR.rotation.set(j.kneeR, 0, 0);
    rig.armL.rotation.set(j.shL, 0, j.shLz); rig.armR.rotation.set(j.shR, 0, j.shRz);
    rig.elbowL.rotation.set(j.elL, 0, 0); rig.elbowR.rotation.set(j.elR, 0, 0);
    rig.torso.rotation.set(j.torsoX * 0.6, j.torsoY, j.torsoZ);
    rig.head.rotation.set(j.headX - j.torsoX * 0.4, j.headY - j.torsoY * 0.5, 0);
    rig.body.position.y = j.bob;
    rig.body.rotation.x = j.torsoX * 0.4;
    rig.glider.visible = s.gliding;
    if (s.gliding) rig.glider.scale.set(1, 1, 1);

    // Clignement des yeux (émission).
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + Math.random() * 3;
    rig.glowUniform.value = this.blink < 0 ? 0.25 : 1 + (s.boosting ? 0.6 : 0);
    rig.hitUniform.value = s.hurt > 0.6 ? (s.hurt - 0.6) * 2.5 : 0;

    // Mort : effondrement.
    if (s.dead) {
      this.deathT = Math.min(1, this.deathT + dt * 1.5);
      rig.robot.rotation.x = -ease(this.deathT) * 1.4;
      rig.robot.position.y = -ease(this.deathT) * 0.5;
    } else if (this.deathT > 0) {
      this.deathT = 0; rig.robot.rotation.x = 0; rig.robot.position.y = 0;
    }

    // Transformation robot ↔ véhicule.
    const b = s.carBlend;
    if (b <= 0.001) {
      rig.robot.visible = true; rig.car.visible = false; rig.robot.scale.setScalar(1);
    } else if (b >= 0.999) {
      rig.robot.visible = false; rig.car.visible = true; rig.car.scale.setScalar(1);
    } else {
      const r = Math.min(1, b / 0.55), c = Math.max(0, (b - 0.45) / 0.55);
      rig.robot.visible = r < 1;
      rig.robot.scale.set(1 - 0.55 * ease(r), 1 - 0.7 * ease(r), 1 - 0.3 * ease(r));
      rig.legL.rotation.x = -1.6 * ease(r); rig.legR.rotation.x = -1.6 * ease(r);
      rig.kneeL.rotation.x = 2.4 * ease(r); rig.kneeR.rotation.x = 2.4 * ease(r);
      rig.armL.rotation.z = 0.2; rig.armR.rotation.z = -0.2; rig.armL.rotation.x = rig.armR.rotation.x = -0.4 * ease(r);
      rig.torso.rotation.x = 1.2 * ease(r);
      rig.car.visible = c > 0;
      const over = c < 1 ? Math.sin(c * Math.PI) * 0.12 : 0;
      rig.car.scale.set(0.35 + 0.65 * ease(c) + over, 0.2 + 0.8 * ease(c) + over, 0.3 + 0.7 * ease(c) + over);
    }
    if (rig.car.visible) {
      for (let i = 0; i < rig.wheels.length; i++) {
        const w = rig.wheels[i];
        w.rotation.order = 'YXZ';
        w.rotation.x += s.speed * dt / 0.38 * (rig.root.userData.reverse ? -1 : 1);
        w.rotation.y = i < 2 ? s.steer * 0.45 : 0;
      }
    }
  }
}

/** Utilitaire : direction monde de la main droite (pour lancer des sorts). */
export function handWorldPos(rig: RobotRig, out: THREE.Vector3): THREE.Vector3 {
  return rig.handR.getWorldPosition(out);
}
