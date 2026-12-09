// Plumo : l'autruche immortelle, compagne de Bee. Suit, combat (coups de patte), fouille, s'assomme puis revient.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { newCid, newStatus, type Combatant, type Hit } from '../../game/combat';
import type { GameCtx } from '../../game/ctx';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

type Seg = [THREE.BufferGeometry, number];
function seg(parts: Seg[]): THREE.BufferGeometry {
  const gs = parts.map(([g, c]) => {
    g.deleteAttribute('uv');
    const ng = g.index ? g.toNonIndexed() : g;
    const col = new THREE.Color(c);
    const n = ng.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ng.computeVertexNormals();
    return ng;
  });
  const out = mergeGeometries(gs, false)!;
  gs.forEach((g) => g.dispose());
  return out;
}
const T = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  return g;
};
const sph = (r: number, d = 2) => new THREE.IcosahedronGeometry(r, d);

const FEATHER = 0xf6eaf6, PINK = 0xffb3d9, DEEP = 0xe27fb5, BEAK = 0xffc94a, LEG = 0xf0a060, EYE = 0x1e1f24;

export interface PlumoRig {
  root: THREE.Group; body: THREE.Group; neck: THREE.Group; neck2: THREE.Group; head: THREE.Group;
  legL: THREE.Group; legR: THREE.Group; kneeL: THREE.Group; kneeR: THREE.Group; wingL: THREE.Group; wingR: THREE.Group; tail: THREE.Group; hat: THREE.Group;
  eyes: THREE.Mesh;
}

function buildPlumo(material: THREE.Material): PlumoRig {
  const root = new THREE.Group();
  const body = new THREE.Group(); body.position.y = 1.35; root.add(body);
  const mk = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, material); m.castShadow = true; return m; };
  body.add(mk(seg([
    [T(sph(0.5), 0, 0, 0, 1.05, 0.82, 1.3), FEATHER],
    [T(sph(0.35, 1), 0, 0.12, -0.35, 1.2, 0.9, 1), FEATHER],
    [T(sph(0.3, 1), 0, -0.22, 0.12, 1.05, 0.6, 1.1), PINK],
  ])));
  const tail = new THREE.Group(); tail.position.set(0, 0.15, -0.6); body.add(tail);
  tail.add(mk(seg([
    [T(sph(0.22, 1), 0, 0.15, -0.12, 1.1, 1.5, 0.8, -0.6), FEATHER],
    [T(sph(0.17, 1), 0.18, 0.1, -0.08, 0.8, 1.4, 0.7, -0.5, 0, -0.4), PINK],
    [T(sph(0.17, 1), -0.18, 0.1, -0.08, 0.8, 1.4, 0.7, -0.5, 0, 0.4), PINK],
    [T(sph(0.12, 1), 0, 0.42, -0.25, 0.7, 1.4, 0.6, -0.9), DEEP],
  ])));
  const wing = (sx: number) => {
    const w = new THREE.Group(); w.position.set(sx * 0.46, 0.08, 0.02); body.add(w);
    w.add(mk(seg([[T(sph(0.3, 1), sx * 0.08, -0.05, -0.1, 0.35, 0.75, 1.15, 0.2), FEATHER], [T(sph(0.2, 1), sx * 0.1, -0.2, -0.32, 0.3, 0.6, 0.9, 0.5), PINK]])));
    return w;
  };
  const wingL = wing(1), wingR = wing(-1);
  const neck = new THREE.Group(); neck.position.set(0, 0.28, 0.42); body.add(neck);
  neck.add(mk(seg([[T(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), 0, 0.25, 0), PINK]])));
  const neck2 = new THREE.Group(); neck2.position.y = 0.48; neck.add(neck2);
  neck2.add(mk(seg([[T(new THREE.CylinderGeometry(0.085, 0.1, 0.42, 8), 0, 0.21, 0), PINK], [T(sph(0.12, 1), 0, 0.02, 0, 1, 0.6, 1), FEATHER]])));
  const head = new THREE.Group(); head.position.y = 0.44; neck2.add(head);
  head.add(mk(seg([
    [T(sph(0.2), 0, 0.06, 0.04, 1, 0.95, 1.05), FEATHER],
    [T(new THREE.ConeGeometry(0.075, 0.26, 8), 0, 0.0, 0.3, 1.3, 1, 0.75, Math.PI / 2), BEAK],
    [T(sph(0.06, 1), 0, 0.2, -0.04, 1, 1.6, 0.6, -0.4), DEEP],
    [T(sph(0.05, 1), 0.06, 0.24, -0.08, 1, 1.4, 0.6, -0.7, 0, -0.3), PINK],
  ])));
  const eyes = mk(seg([[T(sph(0.045, 1), 0.13, 0.1, 0.13), EYE], [T(sph(0.045, 1), -0.13, 0.1, 0.13), EYE], [T(sph(0.016, 1), 0.145, 0.12, 0.165), 0xffffff], [T(sph(0.016, 1), -0.115, 0.12, 0.165), 0xffffff]]));
  head.add(eyes);
  const hat = new THREE.Group(); hat.position.set(0, 0.25, 0.0); head.add(hat);
  const leg = (sx: number) => {
    const l = new THREE.Group(); l.position.set(sx * 0.24, -0.15, 0.02); body.add(l);
    l.add(mk(seg([[T(sph(0.16, 1), 0, -0.12, 0, 1, 1.5, 1.1), FEATHER], [T(new THREE.CylinderGeometry(0.05, 0.045, 0.55, 7), 0, -0.48, 0.03), LEG]])));
    const k = new THREE.Group(); k.position.set(0, -0.74, 0.05); l.add(k);
    k.add(mk(seg([[T(new THREE.CylinderGeometry(0.045, 0.04, 0.48, 7), 0, -0.24, 0), LEG], [T(new THREE.BoxGeometry(0.16, 0.05, 0.26), 0, -0.47, 0.08), LEG], [T(new THREE.ConeGeometry(0.03, 0.1, 5), 0.05, -0.47, 0.24, 1, 1, 1, Math.PI / 2), LEG], [T(new THREE.ConeGeometry(0.03, 0.1, 5), -0.05, -0.47, 0.24, 1, 1, 1, Math.PI / 2), LEG]])));
    return [l, k] as const;
  };
  const [legL, kneeL] = leg(1), [legR, kneeR] = leg(-1);
  return { root, body, neck, neck2, head, legL, legR, kneeL, kneeR, wingL, wingR, tail, hat, eyes };
}

/** Chapeaux de Plumo (index = PLUMO_HATS). */
function buildHat(i: number, material: THREE.Material): THREE.Object3D | null {
  const H: (() => THREE.BufferGeometry)[] = [
    () => seg([...Array.from({ length: 7 }, (_, k) => [T(sph(0.05, 1), Math.cos(k * 0.9) * 0.16, 0, Math.sin(k * 0.9) * 0.16), [0xff6f91, 0xffd23f, 0x9fe3ff, 0xc27bff][k % 4]] as Seg), [T(new THREE.TorusGeometry(0.16, 0.02, 5, 14), 0, 0, 0, 1, 1, 1, Math.PI / 2), 0x5fae45]]),
    () => seg([[T(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 16), 0, 0, 0), 0xe8c878], [T(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 12), 0, 0.08, 0), 0xe8c878], [T(new THREE.CylinderGeometry(0.162, 0.162, 0.04, 12), 0, 0.03, 0), 0xd8343a]]),
    () => seg([[T(new THREE.CylinderGeometry(0.14, 0.12, 0.1, 8, 1, true), 0, 0.05, 0), 0xffd23f], ...[0, 1, 2, 3, 4].map((k) => [T(new THREE.ConeGeometry(0.035, 0.1, 4), Math.cos(k * 1.256) * 0.13, 0.13, Math.sin(k * 1.256) * 0.13), 0xffd23f] as Seg), [T(sph(0.03, 1), 0, 0.06, 0.13), 0xd8343a]]),
    () => seg([[T(sph(0.18, 1), 0, 0.02, 0, 1, 0.75, 1), 0xd8343a], [T(new THREE.TorusGeometry(0.15, 0.04, 5, 12), 0, -0.02, 0, 1, 1, 1, Math.PI / 2), 0xeeeeee], [T(sph(0.06, 1), 0, 0.17, 0), 0xffffff]]),
    () => seg([[T(new THREE.CylinderGeometry(0.3, 0.32, 0.05, 3), 0, 0, 0), 0x2a2a2a], [T(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 10), 0, 0.08, 0), 0x2a2a2a], [T(sph(0.035, 1), 0, 0.1, 0.15), 0xffffff]]),
    () => seg([[T(new THREE.TorusGeometry(0.15, 0.02, 5, 14), 0, 0, 0, 1, 1, 1, Math.PI / 2), 0xd8c0ff], [T(new THREE.OctahedronGeometry(0.07), 0, 0.06, 0.14, 0.8, 1.4, 0.8), 0xb98aff]]),
    () => seg([[T(sph(0.2, 1), 0, -0.02, -0.02, 1, 0.7, 1.05), 0xa0703f], [T(new THREE.TorusGeometry(0.06, 0.02, 5, 10), 0.08, 0.03, 0.16), 0x9fe3ff], [T(new THREE.TorusGeometry(0.06, 0.02, 5, 10), -0.08, 0.03, 0.16), 0x9fe3ff]]),
    () => seg([[T(new THREE.OctahedronGeometry(0.12), 0, 0.12, 0, 1, 1, 0.4), 0x4dffe1], [T(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 4), 0, 0.02, 0), 0x4dffe1]]),
  ];
  if (i < 0 || i >= H.length) return null;
  return new THREE.Mesh(H[i](), material);
}

type PState = 'wild' | 'follow' | 'attack' | 'dig' | 'ko' | 'happy';

export class Plumo implements Combatant {
  readonly cid = newCid();
  team: 'player' = 'player';
  readonly rig: PlumoRig;
  readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  radius = 0.55;
  height = 2.5;
  hp = 100;
  maxHp = 100;
  dead = false;
  element = 'none' as const;
  status = newStatus();
  state: PState = 'wild';
  level = 1;
  xp = 0;
  hatIndex = -1;
  adopted = false;
  koTimer = 0;
  private phase = 0;
  private speed = 0;
  private kickT = -1;
  private kicked = false;
  private cd = 0;
  private target: Combatant | null = null;
  private idleT = 0;
  private digT = 0;
  private stateT = 0;
  private hurt = 0;
  private blink = 0;
  private t = 0;
  home = new THREE.Vector3();
  /** Facteurs fournis par les compétences du joueur. */
  dmgMult = 1;
  digSkill = 0;
  onDig?: () => void;

  constructor(private ctx: GameCtx) {
    this.rig = buildPlumo(this.material);
  }

  setHat(i: number): void {
    this.hatIndex = i;
    this.rig.hat.clear();
    const h = buildHat(i, this.material);
    if (h) this.rig.hat.add(h);
  }

  get maxHpForLevel(): number { return 70 + this.level * 22; }

  adopt(): void {
    this.adopted = true;
    this.state = 'happy';
    this.stateT = 2;
    this.maxHp = this.hp = this.maxHpForLevel;
    this.ctx.combat.add(this);
    if (!this.ctx.creatures.targets.includes(this)) this.ctx.creatures.targets.push(this);
    this.hearts(20);
  }

  addXp(n: number): void {
    this.xp += n;
    while (this.xp >= 80 + this.level * 60) { this.xp -= 80 + this.level * 60; this.level++; this.maxHp = this.maxHpForLevel; this.hp = this.maxHp; this.ctx.bus.emit('toast', { text: `Plumo passe au niveau ${this.level} !`, kind: 'level' }); }
  }

  receive(h: Hit): number {
    if (this.state === 'ko' || !this.adopted) return 0;
    const n = Math.max(1, Math.round(h.amount * 0.8));
    this.hp -= n;
    this.hurt = 1;
    _v.subVectors(this.pos, h.from).setY(0).normalize();
    this.vel.addScaledVector(_v, (h.knock ?? 2) * 0.7);
    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'ko';
      this.koTimer = 16;
      this.ctx.combat.remove(this);
      this.dead = true;
      this.ctx.bus.emit('toast', { text: 'Plumo est assommée… elle se relèvera bientôt !', kind: 'warn' });
    }
    return n;
  }

  /** Nourrir / caresser : rend des PV, petit saut de joie. */
  feed(amount: number): void {
    if (this.state === 'ko') { this.koTimer = Math.max(1, this.koTimer - amount * 0.1); return; }
    this.hp = Math.min(this.maxHp, this.hp + amount);
    this.state = 'happy';
    this.stateT = 1.4;
    this.hearts(8);
  }

  private hearts(n: number): void {
    this.ctx.vfx.emit({ count: n, pos: _v.copy(this.pos).setY(this.pos.y + 2.6), spread: 0.4, dir: new THREE.Vector3(0, 1, 0), cone: 0.8, speed: [1, 2.5], life: [0.8, 1.3], size: [0.35, 0.15], color: 0xff6fa8, intensity: 2, gravity: -0.5 });
  }

  teleportNear(p: THREE.Vector3, yaw: number): void {
    this.pos.set(p.x - Math.sin(yaw) * 3 + Math.cos(yaw) * 1.5, 0, p.z - Math.cos(yaw) * 3 - Math.sin(yaw) * 1.5);
    this.pos.y = this.ctx.world.groundOrWater(this.pos.x, this.pos.z);
    this.vel.set(0, 0, 0);
  }

  update(dt: number, heroPos: THREE.Vector3, heroYaw: number, heroMoving: boolean, heroInCombat: boolean): void {
    this.t += dt;
    this.cd -= dt;
    this.stateT -= dt;
    this.hurt = Math.max(0, this.hurt - dt * 4);
    const ctx = this.ctx;
    let goal: THREE.Vector3 | null = null;
    let want = 0;

    if (!this.adopted) {
      // Plumo sauvage : se promène autour du nid et garde ses distances
      const d = this.pos.distanceTo(heroPos);
      if (d < 7) { goal = _w.copy(this.pos).multiplyScalar(2).sub(heroPos); want = 9; }
      else {
        this.idleT -= dt;
        if (this.idleT <= 0) { this.idleT = 3 + Math.random() * 4; this.home.set(this.home.x, 0, this.home.z); }
        const tx = this.home.x + Math.sin(this.t * 0.13) * 9, tz = this.home.z + Math.cos(this.t * 0.11) * 9;
        goal = _w.set(tx, 0, tz); want = 2.2;
      }
    } else if (this.state === 'ko') {
      this.koTimer -= dt;
      if ((this.t * 3 | 0) !== ((this.t - dt) * 3 | 0)) ctx.vfx.emit({ count: 2, pos: _v.copy(this.pos).setY(this.pos.y + 1.1), spread: 0.5, speed: [0.3, 0.6], life: [0.6, 0.9], size: [0.22, 0.06], color: 0xffe36a, intensity: 2.2, gravity: -0.3 });
      if (this.koTimer <= 0) {
        this.state = 'happy'; this.stateT = 1.2; this.dead = false; this.hp = this.maxHp;
        ctx.combat.add(this);
        this.hearts(14);
        ctx.bus.emit('toast', { text: 'Plumo est de retour !', kind: 'good' });
      }
    } else {
      const distHero = this.pos.distanceTo(heroPos);
      if (distHero > 70) this.teleportNear(heroPos, heroYaw);
      // combat : protège Bee
      if (!this.target || this.target.dead || this.target.pos.distanceTo(heroPos) > 20) this.target = null;
      if (!this.target && (heroInCombat || this.state === 'attack')) this.target = ctx.combat.nearest(heroPos, 14, 'enemy');
      if (this.target && this.state !== 'dig') this.state = 'attack';
      else if (this.state === 'attack') this.state = 'follow';
      if (this.state === 'happy' && this.stateT <= 0) this.state = 'follow';

      if (this.state === 'attack' && this.target) {
        goal = this.target.pos;
        const d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
        want = d > this.target.radius + 1.3 ? 12 : 0;
        if (d < this.target.radius + 1.6 && this.cd <= 0 && this.kickT < 0) { this.kickT = 0; this.kicked = false; }
      } else if (this.state === 'dig') {
        this.digT -= dt;
        if ((this.t * 6 | 0) !== ((this.t - dt) * 6 | 0)) ctx.vfx.dust(_v.copy(this.pos).addScaledVector(_w.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 0.9), 0x8a7a5a, 0.4);
        if (this.digT <= 0) { this.state = 'happy'; this.stateT = 1.2; this.onDig?.(); }
      } else if (this.state === 'follow' || this.state === 'happy') {
        // reste derrière Bee, légèrement décalée
        goal = _w.set(heroPos.x - Math.sin(heroYaw) * 3.2 + Math.cos(heroYaw) * 2, 0, heroPos.z - Math.cos(heroYaw) * 3.2 - Math.sin(heroYaw) * 2);
        const d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
        want = d > 1.5 ? Math.min(16, d * 2.2) : 0;
        // fouille de temps en temps quand Bee ne bouge pas
        if (!heroMoving && distHero < 8) this.idleT += dt; else this.idleT = 0;
        if (this.idleT > 9 - this.digSkill * 2 && this.state === 'follow') { this.idleT = -12; this.state = 'dig'; this.digT = 2.6; }
      }
    }

    // coup de patte
    if (this.kickT >= 0) {
      this.kickT += dt * 2.6;
      if (!this.kicked && this.kickT > 0.45 && this.target) {
        this.kicked = true;
        const dmg = (8 + this.level * 3.2) * this.dmgMult;
        ctx.deal(this.target, { amount: dmg, element: 'phys', source: 'plumo', from: this.pos.clone(), knock: 5, lift: 2, owner: ctx.localId });
        ctx.vfx.impact(_v.copy(this.target.pos).setY(this.target.pos.y + this.target.height * 0.4), 0xffb3d9, 0.7, { smoke: false });
      }
      if (this.kickT >= 1) { this.kickT = -1; this.cd = 1.1; }
    }

    // déplacement
    if (goal) {
      const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z;
      if (want > 0 && Math.hypot(dx, dz) > 0.1) {
        let da = Math.atan2(dx, dz) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
        this.yaw += da * Math.min(1, dt * 7);
      } else if (this.target && this.state === 'attack') {
        let da = Math.atan2(dx, dz) - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
        this.yaw += da * Math.min(1, dt * 8);
      }
    }
    if (this.state === 'ko' || this.state === 'dig') want = 0;
    this.speed = THREE.MathUtils.damp(this.speed, want, 5, dt);
    this.vel.x = THREE.MathUtils.damp(this.vel.x, Math.sin(this.yaw) * this.speed, 8, dt);
    this.vel.z = THREE.MathUtils.damp(this.vel.z, Math.cos(this.yaw) * this.speed, 8, dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const g = ctx.world.groundOrWater(this.pos.x, this.pos.z);
    this.vel.y -= 26 * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y < g) { this.pos.y = g; this.vel.y = 0; }
    if (this.state === 'happy' && this.pos.y <= g + 0.01 && (this.t * 2.5 | 0) !== ((this.t - dt) * 2.5 | 0)) this.vel.y = 5;
    ctx.world.collision.resolve(this.pos, this.radius, this.height, (x, z) => ctx.world.heightAt(x, z));
    this.animate(dt);
  }

  private animate(dt: number): void {
    const r = this.rig, sp = Math.hypot(this.vel.x, this.vel.z);
    this.phase += sp * dt * 1.25;
    const run = Math.min(1, sp / 10), walk = Math.min(1, sp / 2);
    const s = Math.sin(this.phase * 2), c = Math.cos(this.phase * 2);
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const ko = this.state === 'ko' ? 1 : 0;
    // corps : rebond, inclinaison en course
    r.body.position.y = 1.35 + Math.abs(c) * 0.1 * walk - ko * 0.9;
    r.body.rotation.x = run * 0.35 + ko * 0.2;
    r.body.rotation.z = ko * 1.35 + s * 0.04 * walk;
    // pattes
    r.legL.rotation.x = s * 0.9 * walk * (1 - ko) - ko * 1.2;
    r.legR.rotation.x = -s * 0.9 * walk * (1 - ko) - ko * 1.2;
    r.kneeL.rotation.x = Math.max(0, -c) * 1.3 * walk + ko * 1.5;
    r.kneeR.rotation.x = Math.max(0, c) * 1.3 * walk + ko * 1.5;
    // coup de patte : la patte droite fouette vers l'avant
    if (this.kickT >= 0) {
      const k = Math.sin(Math.min(1, this.kickT) * Math.PI);
      r.legR.rotation.x = -1.6 * k + 0.4 * (1 - k);
      r.kneeR.rotation.x = 0.2 * k;
      r.body.rotation.x -= 0.3 * k;
    }
    // cou et tête : mouvement de balancier typique des autruches
    const dig = this.state === 'dig' ? 1 : 0;
    r.neck.rotation.x = -run * 0.5 + c * 0.15 * walk + dig * (1.4 + Math.sin(this.t * 10) * 0.2) + ko * 0.6;
    r.neck2.rotation.x = -run * 0.3 + dig * 0.4 + Math.sin(this.t * 1.7) * 0.05;
    r.head.rotation.x = run * 0.7 - dig * 0.5 + Math.sin(this.t * 2.3) * 0.08;
    r.head.rotation.y = Math.sin(this.t * 0.7) * 0.35 * (1 - walk);
    r.wingL.rotation.z = -0.15 - run * 0.5 + (this.state === 'happy' ? Math.sin(this.t * 18) * 0.5 : 0);
    r.wingR.rotation.z = 0.15 + run * 0.5 - (this.state === 'happy' ? Math.sin(this.t * 18) * 0.5 : 0);
    r.tail.rotation.x = Math.sin(this.t * 3) * 0.1 - run * 0.3;
    r.tail.rotation.y = Math.sin(this.t * 2.2) * 0.2;
    // clignement et yeux fermés quand elle est assommée
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 2 + Math.random() * 3;
    r.eyes.scale.y = ko ? 0.15 : this.blink < 0 ? 0.15 : 1;
    this.material.emissive.setRGB(this.hurt * 0.8, this.hurt * 0.5, this.hurt * 0.5);
  }

  dispose(): void {
    this.ctx.combat.remove(this);
    const i = this.ctx.creatures.targets.indexOf(this);
    if (i >= 0) this.ctx.creatures.targets.splice(i, 1);
    this.rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
    this.material.dispose();
  }
}
