// Bee contrôlé par le joueur local : déplacements robot / véhicule, physique simple, état d'animation.
import * as THREE from 'three';
import { buildRobot, disposeRig, type RobotRig } from './model';
import { RobotAnimator, newAnimState, type AnimState } from './animator';
import type { RobotProfile, DerivedStats } from '../../game/profile';
import type { World } from '../../world/world';

export type Mode = 'robot' | 'car';

export interface MoveIntent {
  x: number; y: number; // déplacement local (droite / avant)
  camYaw: number;
  jump: boolean; jumpHeld: boolean; sprint: boolean; boost: boolean;
  faceCamera: boolean;
}

export interface Abilities { car: boolean; doubleJump: boolean; glider: boolean; }

const GRAVITY = 26;
const WORLD_LIMIT = 4380;
const _n = new THREE.Vector3();
const _fwd = new THREE.Vector3();

export class Player {
  rig: RobotRig;
  readonly animator = new RobotAnimator();
  readonly anim: AnimState = newAnimState();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  mode: Mode = 'robot';
  carBlend = 0;
  carSpeed = 0;
  private carPitch = 0; private carRoll = 0;
  private jumpsLeft = 1;
  private coyote = 0;
  swimming = false;
  gliding = false;
  radius = 0.45;
  height = 2.3;
  lastGroundY = 0;
  airTime = 0;
  /** Vitesse horizontale réelle (m/s). */
  speed = 0;
  /** Événements de la dernière mise à jour (consommés par le jeu : sons, VFX). */
  events: { jumped?: boolean; doubleJumped?: boolean; landed?: number; crashed?: number; transformed?: Mode; splash?: boolean; footstep?: boolean } = {};
  private stepPhase = 0;
  energyCost = 0; // énergie consommée cette image (boost, double saut)

  constructor(profile: RobotProfile, private world: World) {
    this.rig = buildRobot(profile);
  }

  rebuild(profile: RobotProfile, scene: THREE.Object3D): void {
    const old = this.rig;
    scene.remove(old.root);
    disposeRig(old);
    this.rig = buildRobot(profile);
    scene.add(this.rig.root);
  }

  setTransform(target: Mode): boolean {
    if (this.mode === target) return false;
    if (target === 'car' && this.swimming) return false;
    this.mode = target;
    this.events.transformed = target;
    if (target === 'car') this.carSpeed = Math.hypot(this.vel.x, this.vel.z) * 0.8;
    return true;
  }

  update(dt: number, it: MoveIntent, st: DerivedStats, ab: Abilities, energy: number, frozen: boolean): void {
    this.events = {};
    this.energyCost = 0;
    const w = this.world;
    const targetBlend = this.mode === 'car' ? 1 : 0;
    this.carBlend += Math.sign(targetBlend - this.carBlend) * Math.min(Math.abs(targetBlend - this.carBlend), dt / 0.55);
    const transforming = this.carBlend > 0.02 && this.carBlend < 0.98;

    const terrainH = w.heightAt(this.pos.x, this.pos.z);
    const deepWater = terrainH < -1.3;
    if (this.mode === 'car' && deepWater && this.pos.y < 0.4) this.setTransform('robot');

    if (frozen || this.anim.dead) { it = { ...it, x: 0, y: 0, jump: false, jumpHeld: false, boost: false }; }

    if (this.mode === 'car' && !transforming) this.updateCar(dt, it, st, energy);
    else this.updateRobot(dt, transforming ? { ...it, x: 0, y: 0, jump: false } : it, st, ab, energy, deepWater);

    // Bornes du monde.
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -WORLD_LIMIT, WORLD_LIMIT);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -WORLD_LIMIT, WORLD_LIMIT);
    if (this.pos.y < terrainH - 3) this.pos.y = terrainH + 0.5; // filet de sécurité anti-chute sous le sol

    // Animation.
    const a = this.anim;
    a.speed = this.mode === 'car' ? Math.abs(this.carSpeed) : this.speed;
    a.maxSpeed = st.moveSpeed * 1.45;
    a.grounded = this.grounded || this.swimming;
    a.vy = this.vel.y;
    a.swimming = this.swimming;
    a.gliding = this.gliding;
    a.carBlend = this.carBlend;
    a.steer = it.x;
    a.boosting = it.boost && this.mode === 'car';
    this.rig.root.userData.reverse = this.carSpeed < 0;
    a.hurt = Math.max(0, a.hurt - dt * 2.2);
    this.animator.update(dt, this.rig, a);
    this.rig.root.position.copy(this.pos);
    if (this.mode === 'car' || this.carBlend > 0.5) this.rig.root.rotation.set(this.carPitch, this.yaw, this.carRoll, 'YXZ');
    else this.rig.root.rotation.set(0, this.yaw, 0);
    this.rig.root.scale.setScalar(st.scale);
  }

  private updateRobot(dt: number, it: MoveIntent, st: DerivedStats, ab: Abilities, energy: number, deepWater: boolean): void {
    const w = this.world;
    this.carPitch *= 0.8; this.carRoll *= 0.8;
    const sin = Math.sin(it.camYaw), cos = Math.cos(it.camYaw);
    // Avant caméra = -Z local de la caméra → direction monde.
    let dx = it.x * cos - it.y * sin;
    let dz = -it.x * sin - it.y * cos;
    dx = -dx; dz = -dz;
    const mag = Math.min(1, Math.hypot(it.x, it.y));
    let maxSp = st.moveSpeed * (it.sprint ? 1.5 : 1) * mag;
    if (this.swimming) maxSp *= 0.55;
    if (this.gliding) maxSp = Math.max(maxSp, st.moveSpeed * 1.6);
    const accel = this.grounded ? 16 : this.swimming ? 6 : 4.5;
    const tvx = mag > 0.01 ? (dx / (Math.hypot(dx, dz) || 1)) * maxSp : 0;
    const tvz = mag > 0.01 ? (dz / (Math.hypot(dx, dz) || 1)) * maxSp : 0;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (tvx - this.vel.x) * k;
    this.vel.z += (tvz - this.vel.z) * k;

    // Orientation.
    if (it.faceCamera) this.turnTo(it.camYaw, dt, 18);
    else if (mag > 0.05) this.turnTo(Math.atan2(dx, dz), dt, this.grounded ? 12 : 5);

    // Saut, coyote time, double saut propulsé, vol plané.
    this.coyote = this.grounded ? 0.12 : Math.max(0, this.coyote - dt);
    if (it.jump) {
      if (this.grounded || this.coyote > 0 || this.swimming) {
        this.vel.y = this.swimming ? 8 : 9.6;
        this.grounded = false; this.coyote = 0;
        this.jumpsLeft = ab.doubleJump ? 1 : 0;
        this.events.jumped = true;
      } else if (this.jumpsLeft > 0 && energy >= 12) {
        this.vel.y = 10.5; this.jumpsLeft--; this.energyCost += 12;
        this.events.doubleJumped = true;
      }
    }
    this.gliding = !this.grounded && !this.swimming && ab.glider && it.jumpHeld && this.vel.y < -1;
    if (this.gliding) {
      this.vel.y = Math.max(this.vel.y - GRAVITY * 0.12 * dt, -3.2);
      // Le planeur avance toujours un peu.
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.vel.x += fx * 6 * dt; this.vel.z += fz * 6 * dt;
    } else if (!this.swimming) {
      this.vel.y -= GRAVITY * dt;
    }

    // Intégration + collisions.
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    const res = w.collision.resolve(this.pos, this.radius * st.scale, this.height * st.scale, (x, z) => w.heightAt(x, z));
    let ground = res.groundY;

    // Nage.
    const surface = -0.95 * st.scale;
    this.swimming = deepWater && this.pos.y <= surface + 0.3 && ground < surface - 0.4;
    if (this.swimming) {
      if (!this.wasSwimming) this.events.splash = true;
      this.pos.y += (surface - this.pos.y) * Math.min(1, dt * 6);
      if (this.vel.y < 0) this.vel.y *= 0.8;
      this.vel.y *= 0.9;
      this.grounded = false; this.jumpsLeft = 0; this.airTime = 0;
      ground = -999;
    }
    this.wasSwimming = this.swimming;

    // Sol (avec accroche en descente).
    if (!this.swimming) {
      if (this.pos.y <= ground || (this.grounded && this.vel.y <= 0 && this.pos.y - ground < 0.55)) {
        if (!this.grounded && this.airTime > 0.25) this.events.landed = -this.vel.y;
        this.pos.y = ground;
        if (this.vel.y < 0) this.vel.y = 0;
        this.grounded = true; this.airTime = 0;
        this.jumpsLeft = ab.doubleJump ? 1 : 0;
        // Pentes trop raides : glissade.
        w.terrain.normalAt(this.pos.x, this.pos.z, _n);
        if (_n.y < 0.62 && ground <= w.heightAt(this.pos.x, this.pos.z) + 0.05) {
          this.vel.x += _n.x * 30 * dt; this.vel.z += _n.z * 30 * dt;
        }
      } else {
        this.grounded = false;
        this.airTime += dt;
      }
    }
    this.lastGroundY = ground;
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && this.speed > 1.5) {
      const before = Math.floor(this.stepPhase);
      this.stepPhase += this.speed * dt * 0.37;
      if (Math.floor(this.stepPhase) !== before) this.events.footstep = true;
    }
  }
  private wasSwimming = false;

  private updateCar(dt: number, it: MoveIntent, st: DerivedStats, energy: number): void {
    const w = this.world;
    const speedK = 0.85 + (st.moveSpeed - 6) * 0.06;
    const boosting = it.boost && energy > 1 && it.y > 0;
    if (boosting) this.energyCost += 14 * dt;
    const max = (boosting ? 48 : 33) * speedK;
    const throttle = it.y;
    if (throttle > 0) this.carSpeed += (this.carSpeed < 0 ? 40 : boosting ? 30 : 17) * throttle * dt;
    else if (throttle < 0) this.carSpeed += (this.carSpeed > 0 ? 38 : 12) * throttle * dt;
    else this.carSpeed -= Math.sign(this.carSpeed) * Math.min(Math.abs(this.carSpeed), 6 * dt);
    if (it.jump && this.grounded) this.carSpeed -= Math.sign(this.carSpeed) * Math.min(Math.abs(this.carSpeed), 45 * dt); // frein à main
    this.carSpeed = THREE.MathUtils.clamp(this.carSpeed, -12, max);
    if (!boosting && this.carSpeed > 33 * speedK) this.carSpeed -= 20 * dt;
    // Direction.
    const turn = it.x * (1.9 - Math.min(1, Math.abs(this.carSpeed) / 40) * 0.8) * Math.min(1, Math.abs(this.carSpeed) / 4) * Math.sign(this.carSpeed || 1);
    if (this.grounded) this.yaw -= turn * dt * (it.jump ? 1.6 : 1);
    _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // Adhérence : la vitesse latérale se résorbe (dérapage léger).
    const grip = this.grounded ? (it.jump ? 2.5 : 9) : 0.5;
    const tvx = _fwd.x * this.carSpeed, tvz = _fwd.z * this.carSpeed;
    const k = 1 - Math.exp(-grip * dt);
    this.vel.x += (tvx - this.vel.x) * k;
    this.vel.z += (tvz - this.vel.z) * k;
    this.vel.y -= GRAVITY * dt;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vel.y * dt;
    const before = Math.hypot(this.vel.x, this.vel.z);
    const res = w.collision.resolve(this.pos, 1.25 * st.scale, 1.5, (x, z) => w.heightAt(x, z));
    if (res.hit && before > 9) {
      this.events.crashed = before;
      this.carSpeed *= -0.25;
      this.vel.x *= -0.3; this.vel.z *= -0.3;
    }
    const ground = res.groundY;
    // Terrain sous les 4 coins → tangage / roulis.
    const fx = _fwd.x * 1.4, fz = _fwd.z * 1.4, rx = _fwd.z * 0.9, rz = -_fwd.x * 0.9;
    const hF = w.groundOrWater(this.pos.x + fx, this.pos.z + fz), hB = w.groundOrWater(this.pos.x - fx, this.pos.z - fz);
    const hR = w.groundOrWater(this.pos.x + rx, this.pos.z + rz), hL = w.groundOrWater(this.pos.x - rx, this.pos.z - rz);
    const g2 = Math.max(ground, (hF + hB) / 2 - 0.15);
    if (this.pos.y <= g2 + 0.05) {
      if (!this.grounded && this.airTime > 0.3) this.events.landed = -this.vel.y;
      this.pos.y = g2; if (this.vel.y < 0) this.vel.y = 0; this.grounded = true; this.airTime = 0;
      const tp = -Math.atan2(hF - hB, 2.8), tr = Math.atan2(hR - hL, 1.8);
      this.carPitch += (tp - this.carPitch) * Math.min(1, dt * 10);
      this.carRoll += (tr - this.carRoll) * Math.min(1, dt * 10);
      // Rampe : décollage si le sol s'abaisse plus vite que la voiture.
    } else {
      this.grounded = false; this.airTime += dt;
      this.carPitch += (-this.vel.y * 0.02 - this.carPitch) * Math.min(1, dt * 2);
    }
    this.speed = Math.abs(this.carSpeed);
  }

  private turnTo(target: number, dt: number, rate: number): void {
    let d = target - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * (1 - Math.exp(-rate * dt));
  }

  /** Position du point d'impact devant le robot. */
  front(dist: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.pos.x + Math.sin(this.yaw) * dist, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * dist);
  }

  teleport(x: number, z: number, y?: number): void {
    this.pos.set(x, y ?? this.world.heightAt(x, z) + 0.2, z);
    this.vel.set(0, 0, 0);
  }
}
