// Caméra à la troisième personne : orbite, évitement du relief, secousses (trauma), FOV dynamique.
import * as THREE from 'three';

export class CameraRig {
  yaw = Math.PI;
  pitch = 0.32;
  distance = 7;
  targetDistance = 7;
  userDistance = 7;
  private shake = 0;
  private fovKick = 0;
  private smoothed = new THREE.Vector3();
  private initialized = false;
  private noiseT = 0;
  autoFollow = 0;
  baseFov = 70;
  shakeScale = 1;

  constructor(private camera: THREE.PerspectiveCamera) {}

  addTrauma(v: number): void { this.shake = Math.min(1, this.shake + v * this.shakeScale); }
  zoom(d: number): void { this.userDistance = THREE.MathUtils.clamp(this.userDistance + d * 0.8, 3, 14); }
  kickFov(v: number): void { this.fovKick = Math.max(this.fovKick, v); }

  look(dx: number, dy: number): void {
    this.yaw -= dx * 0.0032;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0028, -0.75, 1.25);
    if (dx !== 0 || dy !== 0) this.autoFollow = 1.2;
  }

  update(dt: number, target: THREE.Vector3, targetYaw: number, inCar: boolean, speed: number, ground: (x: number, z: number) => number): void {
    this.noiseT += dt;
    this.autoFollow = Math.max(0, this.autoFollow - dt);
    // En voiture, la caméra se replace derrière le véhicule.
    if (inCar && this.autoFollow <= 0 && speed > 3) {
      let d = targetYaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 2.5);
      this.pitch += (0.22 - this.pitch) * Math.min(1, dt * 1.5);
    }
    this.targetDistance = inCar ? 10 + Math.min(4, speed * 0.08) : this.userDistance;
    this.distance += (this.targetDistance - this.distance) * Math.min(1, dt * 4);
    const focusY = inCar ? 1.6 : 1.9;
    if (!this.initialized) { this.smoothed.copy(target); this.initialized = true; }
    this.smoothed.x += (target.x - this.smoothed.x) * Math.min(1, dt * 18);
    this.smoothed.z += (target.z - this.smoothed.z) * Math.min(1, dt * 18);
    this.smoothed.y += (target.y - this.smoothed.y) * Math.min(1, dt * 10);
    const fx = this.smoothed.x, fy = this.smoothed.y + focusY, fz = this.smoothed.z;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let dist = this.distance;
    // Recul limité si le relief bloque la vue.
    for (let i = 1; i <= 6; i++) {
      const t = (dist * i) / 6;
      const x = fx - Math.sin(this.yaw) * cp * t, z = fz - Math.cos(this.yaw) * cp * t, y = fy + sp * t;
      if (y < ground(x, z) + 0.6) { dist = Math.max(1.5, t - 0.8); break; }
    }
    let cx = fx - Math.sin(this.yaw) * cp * dist, cz = fz - Math.cos(this.yaw) * cp * dist, cy = fy + sp * dist;
    cy = Math.max(cy, ground(cx, cz) + 0.6);
    // Secousses (trauma²).
    const s = this.shake * this.shake;
    if (s > 0) {
      const n = this.noiseT * 30;
      cx += Math.sin(n * 1.3) * 0.35 * s; cy += Math.sin(n * 1.7 + 1) * 0.3 * s; cz += Math.sin(n * 1.1 + 2) * 0.35 * s;
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(fx, fy, fz);
    if (s > 0) this.camera.rotateZ(Math.sin(this.noiseT * 23) * 0.03 * s);
    this.fovKick = Math.max(0, this.fovKick - dt * 2);
    const fov = this.baseFov + (inCar ? Math.min(14, speed * 0.25) : 0) + this.fovKick * 10;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 5); this.camera.updateProjectionMatrix(); }
  }

  /** Direction horizontale de la caméra (angle de lacet utilisé pour le déplacement). */
  get moveYaw(): number { return this.yaw; }
}
