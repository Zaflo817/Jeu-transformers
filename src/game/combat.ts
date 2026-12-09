// Noyau du combat : combattants, zones d'effet, projectiles, altérations d'état, calcul des dégâts.
import * as THREE from 'three';
import type { Element } from '../data/creatures';

export type Team = 'player' | 'enemy';
export type Status = 'burn' | 'freeze' | 'shock' | 'stun' | 'slow';
export type DamageElement = Element | 'phys';
export type HitSource = 'melee' | 'ability' | 'plumo' | 'enemy' | 'bomb' | 'env' | 'summon';

export interface Hit {
  amount: number;
  element: DamageElement;
  source: HitSource;
  from: THREE.Vector3;
  status?: Status;
  statusTime?: number;
  knock?: number; // force de recul horizontal
  lift?: number; // projection verticale
  crit?: boolean;
  owner?: string; // identifiant du joueur auteur (multijoueur, butin, quêtes)
}

export interface Combatant {
  readonly cid: number;
  team: Team;
  pos: THREE.Vector3;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  element: DamageElement;
  /** Applique un coup déjà calculé ; renvoie les dégâts réellement infligés. */
  receive(h: Hit): number;
}

/** Table des faiblesses : attaquant → défenseur → multiplicateur. */
const WEAK: Partial<Record<DamageElement, Partial<Record<DamageElement, number>>>> = {
  fire: { ice: 1.5, earth: 0.9, fire: 0.5, toxic: 1.25 },
  ice: { fire: 1.5, storm: 0.9, ice: 0.5, earth: 1.1 },
  storm: { earth: 0.6, ice: 1.25, storm: 0.5, none: 1.1 },
  earth: { storm: 1.5, fire: 1.1, earth: 0.5 },
  void: { void: 0.3 },
};
export function elementFactor(atk: DamageElement, def: DamageElement): number {
  return WEAK[atk]?.[def] ?? 1;
}

/** Dégâts finaux : armure (0..0.75), faiblesse, critique ; au moins 1. */
export function computeDamage(base: number, atk: DamageElement, def: DamageElement, armor: number, crit: boolean): number {
  const a = Math.min(0.75, Math.max(0, armor));
  return Math.max(1, Math.round(base * elementFactor(atk, def) * (1 - a) * (crit ? 1.75 : 1)));
}

export interface StatusState { burn: number; freeze: number; shock: number; stun: number; slow: number; tick: number }
export const newStatus = (): StatusState => ({ burn: 0, freeze: 0, shock: 0, stun: 0, slow: 0, tick: 0 });

/** Fait avancer les altérations ; renvoie les dégâts sur la durée de cette image. */
export function tickStatus(s: StatusState, dt: number, maxHp: number): number {
  let dmg = 0;
  s.tick += dt;
  const pulse = s.tick >= 0.5;
  if (pulse) s.tick -= 0.5;
  if (s.burn > 0) { s.burn -= dt; if (pulse) dmg += Math.max(1, maxHp * 0.012); }
  if (s.shock > 0) { s.shock -= dt; if (pulse) dmg += Math.max(1, maxHp * 0.006); }
  if (s.freeze > 0) s.freeze -= dt;
  if (s.stun > 0) s.stun -= dt;
  if (s.slow > 0) s.slow -= dt;
  return dmg;
}

/** Applique une altération (le gel fait fondre la brûlure et inversement). */
export function applyStatus(s: StatusState, st: Status, time: number, resist = 0): void {
  const t = time * (1 - resist);
  if (st === 'burn') { s.burn = Math.max(s.burn, t); s.freeze = 0; }
  else if (st === 'freeze') { s.freeze = Math.max(s.freeze, t); s.burn = 0; }
  else if (st === 'shock') { s.shock = Math.max(s.shock, t); s.stun = Math.max(s.stun, 0.25 * (1 - resist)); }
  else s[st] = Math.max(s[st], t);
}

export const speedFactor = (s: StatusState): number => (s.freeze > 0 || s.stun > 0 ? 0 : s.slow > 0 ? 0.5 : 1);

// ------------------------------------------------------------------ Registre et requêtes spatiales
let nextCid = 1;
export const newCid = (): number => nextCid++;

const _d = new THREE.Vector3();

export class CombatWorld {
  readonly list: Combatant[] = [];
  private result: Combatant[] = [];

  add(c: Combatant): void { if (!this.list.includes(c)) this.list.push(c); }
  remove(c: Combatant): void { const i = this.list.indexOf(c); if (i >= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); } }

  /** Combattants vivants de l'équipe visée dont le cylindre touche la sphère. Tableau réutilisé. */
  inSphere(p: THREE.Vector3, r: number, team: Team): Combatant[] {
    const out = this.result; out.length = 0;
    for (const c of this.list) {
      if (c.dead || c.team !== team) continue;
      const dx = c.pos.x - p.x, dz = c.pos.z - p.z, rr = r + c.radius;
      if (dx * dx + dz * dz > rr * rr) continue;
      if (p.y < c.pos.y - r || p.y > c.pos.y + c.height + r) continue;
      out.push(c);
    }
    return out;
  }

  /** Cône horizontal : origine, direction (yaw), portée, demi-angle. */
  inCone(p: THREE.Vector3, yaw: number, range: number, half: number, team: Team): Combatant[] {
    const out = this.result; out.length = 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const c of this.list) {
      if (c.dead || c.team !== team) continue;
      _d.set(c.pos.x - p.x, 0, c.pos.z - p.z);
      const dist = _d.length();
      if (dist > range + c.radius) continue;
      if (Math.abs(c.pos.y + c.height * 0.5 - p.y) > c.height * 0.5 + 2.5) continue;
      if (dist > c.radius) {
        const cos = (_d.x * fx + _d.z * fz) / dist;
        const angPad = Math.atan2(c.radius, dist);
        if (Math.acos(Math.min(1, Math.max(-1, cos))) > half + angPad) continue;
      }
      out.push(c);
    }
    return out;
  }

  /** Couloir rectiligne de largeur w depuis p dans la direction yaw. */
  inLine(p: THREE.Vector3, yaw: number, length: number, w: number, team: Team): Combatant[] {
    const out = this.result; out.length = 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const c of this.list) {
      if (c.dead || c.team !== team) continue;
      const dx = c.pos.x - p.x, dz = c.pos.z - p.z;
      const along = dx * fx + dz * fz;
      if (along < -c.radius || along > length + c.radius) continue;
      const across = Math.abs(dx * fz - dz * fx);
      if (across > w * 0.5 + c.radius) continue;
      out.push(c);
    }
    return out;
  }

  nearest(p: THREE.Vector3, r: number, team: Team, exclude?: Set<Combatant>): Combatant | null {
    let best: Combatant | null = null, bd = r * r;
    for (const c of this.list) {
      if (c.dead || c.team !== team || exclude?.has(c)) continue;
      const d = c.pos.distanceToSquared(p);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
}

// ------------------------------------------------------------------ Projectiles
export interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  radius: number;
  team: Team; // équipe visée
  life: number;
  hit: Hit;
  /** Rayon d'explosion à l'impact (0 = cible unique). */
  splash: number;
  pierce: boolean;
  hitSet: Set<Combatant>;
  /** Visuel optionnel, déplacé automatiquement. */
  obj?: THREE.Object3D;
  onTick?: (p: Projectile, dt: number) => void;
  onImpact?: (p: Projectile, target: Combatant | null) => void;
  homing?: Combatant | null;
  dead: boolean;
}

export class Projectiles {
  readonly list: Projectile[] = [];
  constructor(private combat: CombatWorld, private ground: (x: number, z: number) => number, private deal: (c: Combatant, h: Hit) => void) {}

  spawn(p: Omit<Projectile, 'hitSet' | 'dead'>): Projectile {
    const pr: Projectile = { ...p, hitSet: new Set(), dead: false };
    this.list.push(pr);
    return pr;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (!p.dead) this.step(p, dt);
      if (p.dead) {
        if (p.obj) p.obj.removeFromParent();
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
      }
    }
  }

  private step(p: Projectile, dt: number): void {
    p.life -= dt;
    if (p.homing && !p.homing.dead) {
      _d.copy(p.homing.pos).setY(p.homing.pos.y + p.homing.height * 0.5).sub(p.pos).normalize().multiplyScalar(p.vel.length());
      p.vel.lerp(_d, Math.min(1, dt * 3));
    }
    p.vel.y -= p.gravity * dt;
    // sous-pas pour ne pas traverser les cibles rapides
    const steps = Math.max(1, Math.ceil((p.vel.length() * dt) / Math.max(0.3, p.radius)));
    const h = dt / steps;
    for (let s = 0; s < steps && !p.dead; s++) {
      p.pos.addScaledVector(p.vel, h);
      const targets = this.combat.inSphere(p.pos, p.radius, p.team);
      for (const t of targets) {
        if (p.hitSet.has(t)) continue;
        p.hitSet.add(t);
        if (p.splash > 0) { this.explode(p, t); return; }
        this.deal(t, p.hit);
        p.onImpact?.(p, t);
        if (!p.pierce) { p.dead = true; return; }
      }
      if (p.pos.y < this.ground(p.pos.x, p.pos.z) + 0.1) { this.explode(p, null); return; }
    }
    if (p.obj) p.obj.position.copy(p.pos);
    p.onTick?.(p, dt);
    if (p.life <= 0) { if (p.splash > 0) this.explode(p, null); else p.dead = true; }
  }

  private explode(p: Projectile, direct: Combatant | null): void {
    p.dead = true;
    if (p.splash > 0) {
      const list = [...this.combat.inSphere(p.pos, p.splash, p.team)];
      for (const t of list) this.deal(t, p.hit);
    } else if (direct) this.deal(direct, p.hit);
    p.onImpact?.(p, direct);
  }

  clear(): void { for (const p of this.list) p.obj?.removeFromParent(); this.list.length = 0; }
}
