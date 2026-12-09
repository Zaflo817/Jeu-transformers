// Pouvoirs élémentaires de Bee : gameplay + VFX en couches (anticipation → alerte → impact → effet → retombée).
import * as THREE from 'three';
import { ABILITIES, ELEMENTS, type AbilityDef, type ElementKey } from '../data/abilities';
import { CREATURE } from '../data/creatures';
import { createDebrisChunkGeometry, createShardGeometry } from '../vfx/kit/VfxGeometry';
import { mulberry32 } from '../core/noise';
import { newCid, newStatus, type Combatant, type Hit, type Status } from './combat';
import type { GameCtx } from './ctx';
import type { Hero } from './hero';
import { creatureGeometry } from '../entities/creatures/models';
import { createCreatureMaterial } from '../entities/creatures/material';

/** Palette 3 valeurs par élément : sombre (contour), moyen (corps), chaud (cœur HDR). */
const PAL: Record<ElementKey, { dark: number; mid: number; hot: number }> = {
  fire: { dark: 0x5a1a08, mid: 0xff6a20, hot: 0xffd23f },
  ice: { dark: 0x1a4a7a, mid: 0x5fc8ff, hot: 0xe8faff },
  storm: { dark: 0x3a1a6a, mid: 0xc27bff, hot: 0xfff27a },
  earth: { dark: 0x3a2a1a, mid: 0xb08050, hot: 0x8af07a },
};
const WINDUP: Record<AbilityDef['shape'], number> = { projectile: 0.14, dash: 0.08, nova: 0.34, wall: 0.2, chain: 0.12, blink: 0.1, aura: 0.28, rain: 0.42, buff: 0.22, summon: 0.55 };

const SHARD = createShardGeometry();
const CHUNK = createDebrisChunkGeometry();
const ORB = new THREE.IcosahedronGeometry(1, 2);
const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _hand = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion();

interface Aura { id: string; time: number; tick: number; data: Record<string, number>; center: THREE.Vector3 }

export interface AimInfo { yaw: number; pitch: number; origin: THREE.Vector3; dir: THREE.Vector3 }

export class AbilityCaster {
  readonly cooldowns: Record<string, number> = {};
  private casting: { def: AbilityDef; t: number; windup: number; target: THREE.Vector3; targetC: Combatant | null; yaw: number } | null = null;
  private auras: Aura[] = [];
  private dash: { dir: THREE.Vector3; t: number; hit: Set<Combatant>; trail: number } | null = null;
  private rng = mulberry32(4242);
  titan: TitanAlly | null = null;

  constructor(private ctx: GameCtx, private hero: Hero) {}

  get element(): ElementKey | null { return this.hero.element === 'none' ? null : (this.hero.element as ElementKey); }

  /** Capacités débloquées de l'élément courant (indexées par emplacement). */
  slots(level: number): (AbilityDef | null)[] {
    const el = this.element;
    return [0, 1, 2, 3].map((i) => {
      const a = el ? ABILITIES.find((x) => x.element === el && x.slot === i) : undefined;
      return a && level >= a.unlock ? a : null;
    });
  }

  cooldownRatio(a: AbilityDef): number {
    const cd = this.cooldowns[a.id] ?? 0;
    return cd > 0 ? cd / (a.cooldown * (1 - this.hero.stats.cdr)) : 0;
  }

  /** Tente de lancer l'emplacement `slot` ; renvoie un message d'échec ou null. */
  cast(slot: number, level: number, aim: AimInfo): string | null {
    const a = this.slots(level)[slot];
    if (!a) return this.element ? 'Pouvoir pas encore débloqué' : 'Choisis d’abord un élément au Sanctuaire';
    if (this.hero.dead || this.hero.frozen) return 'Impossible maintenant';
    if (this.casting || this.dash) return null;
    if ((this.cooldowns[a.id] ?? 0) > 0) return 'Pas encore rechargé';
    if (this.hero.player.mode !== 'robot') return 'Repasse en robot (T)';
    if (!this.hero.spendEnergy(a.cost)) return 'Énergie insuffisante';
    this.cooldowns[a.id] = a.cooldown * (1 - this.hero.stats.cdr);
    const { point, target } = this.resolveAim(a, aim);
    this.casting = { def: a, t: 0, windup: WINDUP[a.shape], target: point, targetC: target, yaw: aim.yaw };
    // Bee se tourne vers la cible
    this.hero.player.yaw = Math.atan2(point.x - this.hero.pos.x, point.z - this.hero.pos.z) || aim.yaw;
    if (a.shape === 'rain') this.ctx.vfx.decal({ kind: 'circle', x: point.x, z: point.z, radius: a.radius, color: PAL[a.element].mid, life: WINDUP.rain + 0.55, fill: WINDUP.rain + 0.5, intensity: 0.8 });
    if (a.shape === 'nova' || a.shape === 'aura' || a.shape === 'summon') this.ctx.vfx.decal({ kind: 'sigil', x: this.hero.pos.x, z: this.hero.pos.z, radius: Math.min(a.radius || 4, 5), color: PAL[a.element].mid, life: WINDUP[a.shape] + 0.4 });
    this.ctx.bus.emit('abilityCast', { id: a.id, element: a.element });
    this.ctx.bus.emit('sfx', { id: 'cast_' + a.element, pos: this.hero.pos });
    return null;
  }

  private resolveAim(a: AbilityDef, aim: AimInfo): { point: THREE.Vector3; target: Combatant | null } {
    const p = this.hero.pos;
    const range = a.range || 20;
    // cible : l'ennemi le mieux aligné avec la visée, sinon un point au sol
    let best: Combatant | null = null, bs = -Infinity;
    for (const c of this.ctx.combat.list) {
      if (c.dead || c.team !== 'enemy') continue;
      const dx = c.pos.x - p.x, dz = c.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > range + 2 || d < 0.5) continue;
      let da = Math.atan2(dx, dz) - aim.yaw;
      da = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      if (da > 0.55) continue;
      const score = -da * 2 - d / range;
      if (score > bs) { bs = score; best = c; }
    }
    if (best) return { point: best.pos.clone(), target: best };
    const dist = a.shape === 'rain' ? Math.min(range, 18) : range * 0.6;
    const point = new THREE.Vector3(p.x + Math.sin(aim.yaw) * dist, 0, p.z + Math.cos(aim.yaw) * dist);
    point.y = this.ctx.world.heightAt(point.x, point.z);
    return { point, target: null };
  }

  private dmg(a: AbilityDef, mult = 1): Hit {
    const s = this.hero.stats;
    const crit = this.rng() < s.crit;
    const st: Status | undefined = a.status === 'freeze' || a.status === 'burn' || a.status === 'shock' || a.status === 'stun' || a.status === 'slow' ? a.status : undefined;
    return { amount: s.elemental * a.power * mult * (0.9 + this.rng() * 0.2) * (crit ? 1.75 : 1), element: a.element, source: 'ability', from: this.hero.pos.clone(), status: st, statusTime: a.duration && a.status === 'freeze' ? a.duration : 2.5, crit, knock: 3, owner: this.ctx.localId };
  }

  private hitArea(center: THREE.Vector3, r: number, h: Hit, set?: Set<Combatant>): number {
    let n = 0;
    for (const c of [...this.ctx.combat.inSphere(center, r, 'enemy')]) {
      if (set) { if (set.has(c)) continue; set.add(c); }
      this.ctx.deal(c, { ...h, from: center.clone() });
      n++;
    }
    return n;
  }

  update(dt: number): void {
    for (const k in this.cooldowns) if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    const anim = this.hero.player.anim;
    if (this.casting) {
      const c = this.casting;
      c.t += dt;
      anim.cast = Math.min(1, c.t / Math.max(0.05, c.windup) * 1.2);
      this.anticipate(c.def, c.t / c.windup);
      if (c.t >= c.windup) { this.casting = null; this.release(c.def, c.target, c.targetC); }
    } else anim.cast = Math.max(0, anim.cast - dt * 4);
    if (this.dash) this.updateDash(dt);
    for (let i = this.auras.length - 1; i >= 0; i--) {
      const a = this.auras[i];
      a.time -= dt;
      a.tick -= dt;
      this.updateAura(a, dt);
      if (a.time <= 0) { this.auras.splice(i, 1); }
    }
    if (this.titan) { if (!this.titan.update(dt)) { this.titan.dispose(); this.titan = null; } }
  }

  /** Anticipation : l'énergie est aspirée vers la main de Bee. */
  private anticipate(a: AbilityDef, k: number): void {
    const pal = PAL[a.element];
    this.hero.player.rig.handR.getWorldPosition(_hand);
    this.ctx.vfx.emit({ count: 2, pos: _hand, speed: [0.9, 1.6], life: [0.16, 0.22], size: [0.16, 0.05], color: pal.mid, intensity: 3, inward: true });
    if (k > 0.5) this.ctx.vfx.emit({ count: 1, pos: _hand, speed: [0, 0.05], life: [0.06, 0.08], size: [0.5 + k * 0.4, 0.3], color: pal.hot, intensity: 2.6 });
  }

  private release(a: AbilityDef, target: THREE.Vector3, targetC: Combatant | null): void {
    const ctx = this.ctx, hero = this.hero, pal = PAL[a.element];
    hero.player.rig.handR.getWorldPosition(_hand);
    const from = _hand.clone();
    ctx.vfx.flashLight(from, pal.mid, 10, 0.18, 8);
    switch (a.id) {
      // ---------------------------------------------------------------- FEU
      case 'fireball': {
        const g = new THREE.Group();
        const core = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.hot, 4)); core.scale.setScalar(0.3);
        const shell = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.mid, 1.4)); shell.scale.setScalar(0.55);
        g.add(core, shell); g.position.copy(from); ctx.vfx.root.add(g);
        const aimP = targetC ? _w.copy(targetC.pos).setY(targetC.pos.y + targetC.height * 0.5) : _w.copy(target).setY(target.y + 0.5);
        const vel = aimP.sub(from).normalize().multiplyScalar(36);
        vel.y += 1.2;
        let f = 0;
        ctx.projectiles.spawn({
          pos: from.clone(), vel, gravity: 2, radius: 0.45, team: 'enemy', life: 2.5, splash: 2.8, pierce: false, obj: g, hit: this.dmg(a), homing: targetC,
          onTick: (p) => {
            f++;
            shell.rotation.x += 0.3; shell.scale.setScalar(0.5 + Math.sin(f * 0.7) * 0.06);
            ctx.vfx.emit({ count: 2, pos: p.pos, spread: 0.2, speed: [0.2, 1], life: [0.25, 0.45], size: [0.45, 0.06], color: pal.mid, intensity: 2.6, gravity: -2 });
            if (f % 3 === 0) ctx.vfx.emit({ count: 1, pos: p.pos, speed: [0.1, 0.5], life: [0.6, 0.9], size: [0.5, 1.3], color: 0x3a3030, drag: 1, gravity: -1 }, 'smoke');
          },
          onImpact: (p) => this.fireBurst(p.pos, 1.6, 2.8),
        });
        break;
      }
      case 'flamedash': {
        const dir = new THREE.Vector3(Math.sin(hero.player.yaw), 0, Math.cos(hero.player.yaw));
        this.dash = { dir, t: 0.3, hit: new Set(), trail: 0 };
        ctx.vfx.decal({ kind: 'scorch', x: hero.pos.x, z: hero.pos.z, radius: 1.8, color: pal.mid, life: 5 });
        ctx.cam.kickFov(6);
        break;
      }
      case 'inferno': {
        const c = hero.pos.clone();
        ctx.vfx.decal({ kind: 'ring', x: c.x, z: c.z, radius: a.radius + 1, color: pal.mid, life: 0.6 });
        ctx.vfx.decal({ kind: 'scorch', x: c.x, z: c.z, radius: a.radius * 0.8, color: pal.mid, life: 7 });
        // colonnes de flammes en anneaux successifs (délai selon la distance)
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * Math.PI * 2, r = 2 + (i % 3) * 2.6;
          _v.set(c.x + Math.cos(ang) * r, 0, c.z + Math.sin(ang) * r);
          _v.y = ctx.world.heightAt(_v.x, _v.z) + 0.2;
          ctx.vfx.emit({ count: 6, pos: _v, spread: 0.5, dir: UP, cone: 0.35, speed: [4, 9], life: [0.35, 0.7], size: [0.9, 0.1], color: i % 2 ? pal.mid : pal.hot, intensity: 3, drag: 1.5, delay: r / 22 }, 'glint');
        }
        ctx.vfx.emit({ count: 50, pos: _v.copy(c).setY(c.y + 0.6), dir: UP, cone: 1.45, speed: [8, 16], life: [0.3, 0.6], size: [0.3, 0.05], color: pal.hot, intensity: 3.5, drag: 2, gravity: 6, stretch: 0.05 });
        ctx.vfx.emit({ count: 14, pos: _v, spread: 3, speed: [1, 3], life: [1, 1.8], size: [1.5, 3.5], color: 0x40302a, drag: 1, gravity: -0.8 }, 'smoke');
        this.hitArea(_v.copy(c).setY(c.y + 1), a.radius, { ...this.dmg(a), knock: 7, lift: 3 });
        ctx.vfx.flashLight(_v, pal.mid, 40, 0.5, 20);
        ctx.rp.shockwave(_v, 0.8, 0.4);
        ctx.shake(0.4, 2);
        ctx.hitstop(0.06);
        break;
      }
      case 'meteor': {
        const t = target.clone(); t.y = ctx.world.heightAt(t.x, t.z);
        const g = new THREE.Group();
        const rock = new THREE.Mesh(CHUNK, ctx.vfx.mats.rock); rock.scale.setScalar(2.6);
        const core = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.hot, 3)); core.scale.setScalar(1.3);
        const shell = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.mid, 1.2)); shell.scale.setScalar(2.4);
        g.add(rock, core, shell);
        const start = new THREE.Vector3(t.x - 10, t.y + 48, t.z - 6);
        g.position.copy(start);
        ctx.vfx.actor(g, 0.5, (act) => {
          const k = Math.min(1, act.age / 0.5);
          g.position.lerpVectors(start, t, k * k);
          rock.rotation.x += 0.2; rock.rotation.z += 0.13;
          ctx.vfx.emit({ count: 6, pos: g.position, spread: 1.2, speed: [0.5, 2], life: [0.3, 0.6], size: [1.4, 0.2], color: pal.mid, intensity: 3 });
          ctx.vfx.emit({ count: 2, pos: g.position, spread: 1, speed: [0.2, 1], life: [0.8, 1.4], size: [1.5, 3.5], color: 0x302828, drag: 1 }, 'smoke');
        }, () => {
          this.fireBurst(_v.copy(t).setY(t.y + 0.5), 3, a.radius);
          ctx.vfx.decal({ kind: 'crack', x: t.x, z: t.z, radius: 2, length: 14, yaw: 0.7, color: pal.mid, life: 6, fill: 0.15 });
          ctx.vfx.decal({ kind: 'crack', x: t.x, z: t.z, radius: 2, length: 12, yaw: 2.8, color: pal.mid, life: 6, fill: 0.15 });
          ctx.vfx.decal({ kind: 'crack', x: t.x, z: t.z, radius: 2, length: 11, yaw: 4.6, color: pal.mid, life: 6, fill: 0.15 });
          for (let i = 0; i < 14; i++) this.debris(_v.copy(t).setY(t.y + 0.6), 0x4a3a30, 10, i);
          this.hitArea(_v.copy(t).setY(t.y + 1), a.radius, { ...this.dmg(a), knock: 12, lift: 8 });
          ctx.rp.shockwave(_v, 1.4, 1);
          ctx.shake(0.75, 4);
          ctx.hitstop(0.12);
        });
        break;
      }
      // ---------------------------------------------------------------- GLACE
      case 'frostshard': {
        for (const off of [-0.12, 0, 0.12]) {
          const aimP = targetC ? _w.copy(targetC.pos).setY(targetC.pos.y + targetC.height * 0.5) : _w.copy(target).setY(target.y + 0.8);
          const base = aimP.sub(from).normalize();
          const vel = base.clone().applyAxisAngle(UP, off).multiplyScalar(46);
          const m = new THREE.Mesh(SHARD, ctx.vfx.mats.ice);
          m.scale.set(0.55, 1.5, 0.55);
          m.position.copy(from);
          m.quaternion.setFromUnitVectors(UP, _v.copy(vel).normalize());
          const glow = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.hot, 2)); glow.scale.setScalar(0.18); m.add(glow);
          ctx.vfx.root.add(m);
          ctx.projectiles.spawn({
            pos: from.clone(), vel, gravity: 0, radius: 0.3, team: 'enemy', life: 1.2, splash: 0, pierce: true, obj: m, hit: this.dmg(a, off === 0 ? 1 : 0.7), homing: null,
            onTick: (p) => ctx.vfx.emit({ count: 1, pos: p.pos, speed: [0.1, 0.4], life: [0.3, 0.5], size: [0.25, 0.04], color: pal.hot, intensity: 2.2, gravity: 1 }),
            onImpact: (p) => { ctx.vfx.impact(p.pos, pal.mid, 0.8, { smoke: false }); ctx.vfx.decal({ kind: 'frost', x: p.pos.x, z: p.pos.z, radius: 1.6, color: pal.mid, life: 3 }); },
          });
        }
        break;
      }
      case 'icewall': {
        const yaw = hero.player.yaw;
        const cx = hero.pos.x + Math.sin(yaw) * 6.5, cz = hero.pos.z + Math.cos(yaw) * 6.5;
        const px = Math.cos(yaw), pz = -Math.sin(yaw);
        ctx.vfx.decal({ kind: 'frost', x: cx, z: cz, radius: 7, color: pal.mid, life: a.duration! + 1 });
        const ids: number[] = [];
        const spires: THREE.Mesh[] = [];
        for (let i = 0; i < 9; i++) {
          const o = (i - 4) * 1.45;
          const x = cx + px * o, z = cz + pz * o, y = ctx.world.heightAt(x, z);
          const m = new THREE.Mesh(SHARD, ctx.vfx.mats.ice);
          const h = 3.2 + ((i * 7) % 5) * 0.35;
          m.scale.set(1.5, h, 1.5);
          m.position.set(x, y - h, z);
          m.rotation.set((i % 3 - 1) * 0.12, i * 0.9, (i % 2 - 0.5) * 0.15);
          m.userData.y = y; m.userData.h = h;
          spires.push(m);
          ids.push(ctx.world.collision.addCircle(x, z, 0.8, y - 1, y + h, true, null));
        }
        const g = new THREE.Group(); spires.forEach((m) => g.add(m));
        const d = a.duration!;
        ctx.vfx.actor(g, d, (act) => {
          const rise = Math.min(1, act.age / 0.18), sink = Math.max(0, (act.age - d + 0.6) / 0.6);
          for (const m of spires) m.position.y = m.userData.y - m.userData.h * 0.45 * (1 - rise) + 0 - sink * m.userData.h * 0.9 - m.userData.h * 0.05;
        }, () => {
          for (const id of ids) ctx.world.collision.remove(id);
          for (const m of spires) ctx.vfx.emit({ count: 6, pos: _v.set(m.position.x, m.userData.y + 1, m.position.z), spread: 0.8, speed: [1, 4], life: [0.4, 0.8], size: [0.25, 0.05], color: pal.hot, intensity: 2, gravity: 12 });
        });
        for (let i = 0; i < 9; i++) ctx.vfx.emit({ count: 6, pos: _v.set(cx + px * (i - 4) * 1.45, ctx.world.heightAt(cx + px * (i - 4) * 1.45, cz + pz * (i - 4) * 1.45) + 0.5, cz + pz * (i - 4) * 1.45), dir: UP, cone: 0.6, speed: [3, 7], life: [0.3, 0.6], size: [0.25, 0.05], color: pal.hot, intensity: 2.5, gravity: 14 });
        for (const c of [...ctx.combat.inLine(_v.set(cx - px * 7, 0, cz - pz * 7), Math.atan2(px, pz), 14, 3, 'enemy')]) ctx.deal(c, { ...this.dmg(a), knock: 9, lift: 2, from: hero.pos.clone() });
        ctx.shake(0.2, 0.5);
        break;
      }
      case 'frostnova': {
        const c = hero.pos.clone();
        ctx.vfx.decal({ kind: 'frost', x: c.x, z: c.z, radius: a.radius + 1, color: pal.mid, life: 4.5 });
        ctx.vfx.decal({ kind: 'ring', x: c.x, z: c.z, radius: a.radius + 1.5, color: pal.hot, life: 0.55 });
        const spikes: THREE.Mesh[] = [];
        const g = new THREE.Group();
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + 0.2, r = 3 + (i % 3) * 2.4;
          const x = c.x + Math.cos(ang) * r, z = c.z + Math.sin(ang) * r, y = ctx.world.heightAt(x, z);
          const m = new THREE.Mesh(SHARD, ctx.vfx.mats.ice);
          m.position.set(x, y, z); m.rotation.set(Math.cos(ang) * 0.5, ang, Math.sin(ang) * 0.5);
          m.userData.y = y; m.userData.d = r / 24;
          spikes.push(m); g.add(m);
        }
        ctx.vfx.actor(g, 2.2, (act) => {
          for (const m of spikes) {
            const k = Math.max(0, act.age - m.userData.d);
            const s = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 1.4) / 0.6);
            m.scale.set(0.9 * s + 0.001, 2.4 * s + 0.001, 0.9 * s + 0.001);
          }
        });
        ctx.vfx.emit({ count: 60, pos: _v.copy(c).setY(c.y + 0.4), dir: UP, cone: 1.5, speed: [8, 18], life: [0.3, 0.6], size: [0.22, 0.04], color: pal.hot, intensity: 3, drag: 3, stretch: 0.06 });
        ctx.vfx.emit({ count: 10, pos: _v, spread: 4, speed: [0.5, 2], life: [1, 1.6], size: [2, 4], color: 0xdff0ff, drag: 1.5 }, 'smoke');
        this.hitArea(_v.copy(c).setY(c.y + 1), a.radius, { ...this.dmg(a), knock: 2 });
        ctx.vfx.flashLight(_v, pal.mid, 30, 0.5, 20);
        ctx.rp.shockwave(_v, 0.7, 0.3);
        ctx.shake(0.3, 1.5);
        break;
      }
      case 'blizzard': this.auras.push({ id: a.id, time: a.duration!, tick: 0, data: { decal: 0 }, center: hero.pos.clone() }); break;
      // ---------------------------------------------------------------- FOUDRE
      case 'bolt': {
        let src = from.clone();
        const hitSet = new Set<Combatant>();
        let cur: Combatant | null = targetC;
        if (!cur) {
          ctx.vfx.bolt(src, target, pal.hot, 0.22, 0.4);
          ctx.vfx.impact(target, pal.mid, 0.8);
          break;
        }
        for (let i = 0; i < 4 && cur; i++) {
          hitSet.add(cur);
          const tp = cur.pos.clone().setY(cur.pos.y + cur.height * 0.55);
          ctx.vfx.bolt(src, tp, i === 0 ? pal.hot : pal.mid, 0.26 + i * 0.04, 0.45 - i * 0.07);
          ctx.vfx.impact(tp, pal.mid, 0.9, { smoke: false });
          ctx.deal(cur, { ...this.dmg(a, 1 - i * 0.15), knock: 1.5 });
          src = tp;
          cur = ctx.combat.nearest(tp, 9, 'enemy', hitSet);
        }
        ctx.vfx.flashLight(from, pal.hot, 22, 0.2, 14);
        ctx.hitstop(0.04);
        ctx.shake(0.15, 0.5);
        break;
      }
      case 'blinkbolt': {
        const yaw = hero.player.yaw;
        const start = hero.pos.clone().setY(hero.pos.y + 1.2);
        let dist = a.range;
        // ne pas atterrir dans l'eau profonde
        for (; dist > 3; dist -= 2) if (ctx.world.heightAt(hero.pos.x + Math.sin(yaw) * dist, hero.pos.z + Math.cos(yaw) * dist) > -1) break;
        const ex = hero.pos.x + Math.sin(yaw) * dist, ez = hero.pos.z + Math.cos(yaw) * dist;
        ctx.vfx.emit({ count: 30, pos: start, spread: 0.7, speed: [0.5, 2], life: [0.3, 0.6], size: [0.35, 0.05], color: pal.mid, intensity: 3 });
        hero.player.teleport(ex, ez);
        const end = hero.pos.clone().setY(hero.pos.y + 1.2);
        ctx.vfx.bolt(start, end, pal.hot, 0.3, 0.7);
        ctx.vfx.bolt(start, end, pal.mid, 0.25, 0.35);
        ctx.vfx.decal({ kind: 'ring', x: ex, z: ez, radius: a.radius + 1, color: pal.hot, life: 0.45 });
        ctx.vfx.impact(end, pal.hot, 1.2, { smoke: false });
        this.hitArea(end, a.radius, { ...this.dmg(a), knock: 5, lift: 2 });
        ctx.cam.kickFov(10);
        ctx.shake(0.2, 0);
        break;
      }
      case 'staticfield': this.auras.push({ id: a.id, time: a.duration!, tick: 0, data: { decal: 0, arc: 0 }, center: hero.pos.clone() }); break;
      case 'tempest': this.auras.push({ id: a.id, time: a.duration!, tick: 0, data: { decal: 0 }, center: target.clone() }); break;
      // ---------------------------------------------------------------- TERRE
      case 'boulder': {
        const m = new THREE.Mesh(CHUNK, ctx.vfx.mats.rock); m.scale.setScalar(1.1); m.position.copy(from);
        m.castShadow = true;
        ctx.vfx.root.add(m);
        const aimP = targetC ? _w.copy(targetC.pos) : _w.copy(target);
        const d = Math.hypot(aimP.x - from.x, aimP.z - from.z);
        const tFlight = Math.max(0.35, d / 30);
        const vel = new THREE.Vector3((aimP.x - from.x) / tFlight, (aimP.y + 0.6 - from.y + 0.5 * 16 * tFlight * tFlight) / tFlight, (aimP.z - from.z) / tFlight);
        ctx.projectiles.spawn({
          pos: from.clone(), vel, gravity: 16, radius: 0.6, team: 'enemy', life: 3, splash: 2.4, pierce: false, obj: m, hit: { ...this.dmg(a), knock: 6, lift: 3, statusTime: 1.2 }, homing: null,
          onTick: (p) => { m.rotation.x += 0.25; m.rotation.y += 0.1; if ((this.rng() * 3 | 0) === 0) ctx.vfx.emit({ count: 1, pos: p.pos, speed: [0.1, 0.5], life: [0.4, 0.7], size: [0.4, 1], color: 0x8a7a6a, drag: 1 }, 'smoke'); },
          onImpact: (p) => this.rockBurst(p.pos, 1.2),
        });
        break;
      }
      case 'stoneskin': {
        hero.shield = 0.5; hero.shieldTime = a.duration!;
        const g = new THREE.Group();
        const plates: THREE.Mesh[] = [];
        for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(CHUNK, ctx.vfx.mats.rock); m.scale.setScalar(0.45); plates.push(m); g.add(m); }
        const gl = new THREE.Mesh(ORB, ctx.vfx.glowMat(pal.hot, 0.5)); gl.scale.set(1.2, 1.5, 1.2); g.add(gl);
        ctx.vfx.actor(g, a.duration!, (act) => {
          g.position.copy(hero.pos);
          const s = Math.min(1, act.age * 5) * Math.min(1, (a.duration! - act.age) * 3);
          plates.forEach((m, i) => {
            const ang = act.age * 1.6 + (i / 7) * Math.PI * 2;
            m.position.set(Math.cos(ang) * 1.1 * hero.stats.scale, 0.5 + (i % 3) * 0.6 + Math.sin(act.age * 2 + i) * 0.1, Math.sin(ang) * 1.1 * hero.stats.scale);
            m.rotation.set(act.age + i, act.age * 0.7, i);
            m.scale.setScalar(0.45 * s + 0.001);
          });
          gl.position.y = 1.2; gl.scale.set(1.2 * s, 1.5 * s, 1.2 * s);
          return !hero.dead;
        }, () => { hero.shield = 0; ctx.vfx.dust(hero.pos, 0x8a7a6a, 1.2); });
        ctx.vfx.dust(hero.pos, 0x8a7a6a, 1.5);
        ctx.vfx.emit({ count: 20, pos: _v.copy(hero.pos).setY(hero.pos.y + 1), speed: [1.4, 2.2], life: [0.3, 0.4], size: [0.3, 0.06], color: pal.hot, intensity: 2.4, inward: true });
        break;
      }
      case 'quake': {
        const c = hero.pos.clone();
        const yaw = hero.player.yaw;
        for (let i = 0; i < 3; i++) ctx.vfx.decal({ kind: 'crack', x: c.x, z: c.z, radius: 2.2, length: a.radius + 3, yaw: yaw + i * 2.094, color: 0xff9a3a, life: 4, fill: 0.25 });
        ctx.vfx.decal({ kind: 'ring', x: c.x, z: c.z, radius: a.radius + 2, color: pal.mid, life: 0.6 });
        const g = new THREE.Group(); const slabs: THREE.Mesh[] = [];
        for (let i = 0; i < 15; i++) {
          const branch = i % 3, along = 2 + Math.floor(i / 3) * 2.2;
          const ang = yaw + branch * 2.094;
          const x = c.x + Math.sin(ang) * along, z = c.z + Math.cos(ang) * along, y = ctx.world.heightAt(x, z);
          const m = new THREE.Mesh(CHUNK, ctx.vfx.mats.rock);
          m.position.set(x, y, z); m.rotation.set(0.4 * Math.sin(i), i, 0.4 * Math.cos(i)); m.userData.y = y; m.userData.d = along / 30;
          slabs.push(m); g.add(m);
        }
        ctx.vfx.actor(g, 2, (act) => {
          for (const m of slabs) {
            const k = Math.max(0, act.age - m.userData.d);
            const s = k < 0.1 ? k / 0.1 : Math.max(0, 1 - (k - 1.2) / 0.6);
            m.scale.set(1.4 * s + 0.001, 2.2 * s + 0.001, 1.2 * s + 0.001);
            m.position.y = m.userData.y + (k < 0.1 ? -1 + k * 10 : 0) * 0.3;
          }
        });
        ctx.vfx.dust(c, 0x9a8a70, 3);
        ctx.vfx.emit({ count: 40, pos: _v.copy(c).setY(c.y + 0.3), dir: UP, cone: 1.3, speed: [4, 11], life: [0.5, 1], size: [0.22, 0.1], color: 0x6a5a48, gravity: 22 });
        this.hitArea(_v.copy(c).setY(c.y + 1), a.radius, { ...this.dmg(a), knock: 4, lift: 9, statusTime: 1.2 });
        ctx.rp.shockwave(_v, 1, 0.5);
        ctx.shake(0.6, 2);
        ctx.hitstop(0.08);
        break;
      }
      case 'titan': {
        this.titan?.dispose();
        const p = new THREE.Vector3(hero.pos.x + Math.sin(hero.player.yaw) * 3, 0, hero.pos.z + Math.cos(hero.player.yaw) * 3);
        p.y = ctx.world.heightAt(p.x, p.z);
        this.titan = new TitanAlly(ctx, hero, p, a, this.hero.stats.elemental * a.power);
        for (let i = 0; i < 3; i++) ctx.vfx.decal({ kind: 'crack', x: p.x, z: p.z, radius: 2, length: 8, yaw: i * 2.1, color: pal.hot, life: 3, fill: 0.3 });
        ctx.vfx.dust(p, 0x8a7a6a, 3);
        ctx.shake(0.35, 1);
        break;
      }
    }
  }

  private fireBurst(p: THREE.Vector3, power: number, r: number): void {
    const ctx = this.ctx, pal = PAL.fire;
    ctx.vfx.impact(p, pal.mid, power, { ring: true });
    ctx.vfx.emit({ count: 14 * power, pos: p, dir: UP, cone: 0.9, speed: [3, 7 * power], life: [0.4, 0.8], size: [0.7, 0.08], color: pal.hot, intensity: 3, drag: 1.4, gravity: -1 });
    ctx.vfx.emit({ count: 5 * power, pos: p, spread: 0.6, speed: [0.5, 2], life: [1, 1.8], size: [1, 2.6 * power], color: 0x2a2220, drag: 1.2, gravity: -1.2 }, 'smoke');
    ctx.vfx.decal({ kind: 'scorch', x: p.x, z: p.z, radius: r, color: pal.mid, life: 6 + power * 2 });
    ctx.vfx.flashLight(p, 0xff7a2a, 25 * power, 0.45, 12 + r * 2);
    if (power > 1.2) ctx.shake(0.2 * power, power);
  }

  private rockBurst(p: THREE.Vector3, power: number): void {
    const ctx = this.ctx;
    ctx.vfx.decal({ kind: 'ring', x: p.x, z: p.z, radius: 3, color: 0xd8b080, life: 0.45 });
    ctx.vfx.dust(p, 0x9a8a70, 1.6 * power);
    for (let i = 0; i < 6; i++) this.debris(p, 0x6a5a48, 6, i);
    ctx.vfx.emit({ count: 20, pos: p, dir: UP, cone: 1.2, speed: [3, 8], life: [0.4, 0.8], size: [0.2, 0.08], color: 0x8a7a5a, gravity: 20 });
    ctx.shake(0.25 * power, 0.5);
  }

  /** Débris solides (petits blocs de roche balistiques). */
  private debris(p: THREE.Vector3, _color: number, speed: number, i: number): void {
    const ctx = this.ctx;
    const m = new THREE.Mesh(CHUNK, ctx.vfx.mats.rock);
    m.scale.setScalar(0.25 + (i % 3) * 0.12);
    const ang = i * 2.4 + this.rng(), up = 0.5 + this.rng() * 0.8;
    const vel = new THREE.Vector3(Math.cos(ang) * speed * (1 - up * 0.4), speed * up, Math.sin(ang) * speed * (1 - up * 0.4));
    m.position.copy(p);
    ctx.vfx.actor(m, 1.6, (act, dt) => {
      vel.y -= 24 * dt;
      m.position.addScaledVector(vel, dt);
      m.rotation.x += dt * 8; m.rotation.z += dt * 6;
      const g = ctx.world.heightAt(m.position.x, m.position.z);
      if (m.position.y < g) { m.position.y = g; vel.multiplyScalar(0.3); vel.y = Math.abs(vel.y) * 0.4; }
      if (act.age > 1.2) m.scale.multiplyScalar(0.85);
    });
  }

  private updateDash(dt: number): void {
    const d = this.dash!, ctx = this.ctx, hero = this.hero;
    const step = Math.min(dt, d.t);
    d.t -= dt;
    hero.pos.addScaledVector(d.dir, 40 * step);
    ctx.world.collision.resolve(hero.pos, hero.radius, hero.height, (x, z) => ctx.world.heightAt(x, z));
    hero.pos.y = Math.max(hero.pos.y, ctx.world.groundOrWater(hero.pos.x, hero.pos.z));
    hero.player.vel.set(d.dir.x * 8, 0, d.dir.z * 8);
    const pal = PAL.fire;
    ctx.vfx.emit({ count: 6, pos: _v.copy(hero.pos).setY(hero.pos.y + 0.6), spread: 0.5, speed: [0.5, 2.5], life: [0.4, 0.8], size: [0.8, 0.1], color: pal.mid, intensity: 3, gravity: -3 });
    d.trail += dt;
    if (d.trail > 0.08) { d.trail = 0; ctx.vfx.decal({ kind: 'scorch', x: hero.pos.x, z: hero.pos.z, radius: 1.4, color: pal.mid, life: 5 }); }
    const a = ABILITIES.find((x) => x.id === 'flamedash')!;
    this.hitArea(_v.copy(hero.pos).setY(hero.pos.y + 1), a.radius, { ...this.dmg(a), knock: 6, lift: 3 }, d.hit);
    if (d.t <= 0) { this.dash = null; this.fireBurst(_v.copy(hero.pos).setY(hero.pos.y + 0.5), 0.9, 2); }
  }

  private updateAura(au: Aura, dt: number): void {
    const ctx = this.ctx, hero = this.hero;
    const a = ABILITIES.find((x) => x.id === au.id)!;
    const pal = PAL[a.element];
    if (au.id === 'blizzard' || au.id === 'staticfield') au.center.copy(hero.pos);
    const c = au.center;
    au.data.decal -= dt;
    if (au.id === 'blizzard') {
      if (au.data.decal <= 0) { au.data.decal = 1.5; ctx.vfx.decal({ kind: 'frost', x: c.x, z: c.z, radius: a.radius, color: pal.mid, life: 1.7 }); }
      // tourbillon de neige : vitesse tangentielle
      for (let i = 0; i < 6; i++) {
        const ang = this.rng() * Math.PI * 2, r = 2 + this.rng() * a.radius;
        _v.set(c.x + Math.cos(ang) * r, c.y + 1 + this.rng() * 5, c.z + Math.sin(ang) * r);
        _w.set(-Math.sin(ang) * 9, -2, Math.cos(ang) * 9);
        ctx.vfx.emit({ count: 1, pos: _v, speed: [0, 0.3], inherit: _w, life: [0.6, 1.1], size: [0.22, 0.12], color: pal.hot, intensity: 1.6 });
      }
      if (this.rng() < 0.3) ctx.vfx.emit({ count: 1, pos: _v.copy(c).setY(c.y + 2), spread: a.radius * 0.8, speed: [0.5, 1.5], life: [1.2, 1.8], size: [2.5, 5], color: 0xe8f4ff, drag: 1 }, 'smoke');
      if (au.tick <= 0) { au.tick = 0.5; this.hitArea(_v.copy(c).setY(c.y + 1), a.radius, { ...this.dmg(a), knock: 0.5 }); }
    } else if (au.id === 'staticfield') {
      if (au.data.decal <= 0) { au.data.decal = 0.9; ctx.vfx.decal({ kind: 'sigil', x: c.x, z: c.z, radius: a.radius, color: pal.mid, life: 1, intensity: 0.6 }); }
      au.data.arc -= dt;
      if (au.data.arc <= 0) {
        au.data.arc = 0.12;
        const ang = this.rng() * Math.PI * 2, r = 1 + this.rng() * 2;
        _v.copy(c).setY(c.y + 1.2);
        _w.set(c.x + Math.cos(ang) * r, c.y + 0.3 + this.rng() * 2, c.z + Math.sin(ang) * r);
        ctx.vfx.bolt(_v, _w, pal.mid, 0.1, 0.12);
      }
      if (au.tick <= 0) {
        au.tick = 0.35;
        const list = ctx.combat.inSphere(_v.copy(c).setY(c.y + 1), a.radius, 'enemy');
        if (list.length) {
          const t = list[Math.floor(this.rng() * list.length)];
          const tp = t.pos.clone().setY(t.pos.y + t.height * 0.5);
          ctx.vfx.bolt(_v.copy(c).setY(c.y + 1.4), tp, pal.hot, 0.18, 0.3);
          ctx.vfx.impact(tp, pal.mid, 0.6, { smoke: false, light: false });
          ctx.deal(t, { ...this.dmg(a), knock: 1 });
        }
      }
    } else if (au.id === 'tempest') {
      if (au.data.decal <= 0) { au.data.decal = 1.4; ctx.vfx.decal({ kind: 'circle', x: c.x, z: c.z, radius: a.radius, color: pal.mid, life: 1.5, intensity: 0.4 }); }
      if (this.rng() < 0.5) ctx.vfx.emit({ count: 1, pos: _v.copy(c).setY(c.y + 22), spread: a.radius, speed: [0.5, 2], life: [1.2, 1.8], size: [6, 9], color: 0x2a2a3a, drag: 0.5 }, 'smoke');
      if (au.tick <= 0) {
        au.tick = 0.24;
        const list = ctx.combat.inSphere(_v.copy(c).setY(c.y + 1), a.radius, 'enemy');
        const pt = new THREE.Vector3();
        if (list.length && this.rng() < 0.75) { const t = list[Math.floor(this.rng() * list.length)]; pt.copy(t.pos); }
        else { const ang = this.rng() * Math.PI * 2, r = this.rng() * a.radius; pt.set(c.x + Math.cos(ang) * r, 0, c.z + Math.sin(ang) * r); pt.y = ctx.world.heightAt(pt.x, pt.z); }
        _w.set(pt.x + (this.rng() - 0.5) * 6, pt.y + 26, pt.z + (this.rng() - 0.5) * 6);
        ctx.vfx.bolt(_w, pt, pal.hot, 0.22, 0.8);
        ctx.vfx.impact(_v.copy(pt).setY(pt.y + 0.3), pal.mid, 1, { ring: true, smoke: false });
        ctx.vfx.decal({ kind: 'scorch', x: pt.x, z: pt.z, radius: 1.2, color: pal.mid, life: 3 });
        this.hitArea(_v.copy(pt).setY(pt.y + 1), 2.6, { ...this.dmg(a), knock: 3, lift: 2 });
        ctx.shake(0.12, 0);
        ctx.bus.emit('sfx', { id: 'thunder', pos: pt, vol: 0.6 });
      }
    }
  }

  dispose(): void { this.titan?.dispose(); this.titan = null; this.auras.length = 0; this.dash = null; this.casting = null; }
}

/** Titan de pierre invoqué : allié qui suit Bee et frappe le sol. */
class TitanAlly implements Combatant {
  readonly cid = newCid();
  team: 'player' = 'player';
  pos: THREE.Vector3;
  radius = 1.2;
  height = 4.2;
  hp: number;
  maxHp: number;
  dead = false;
  element = 'earth' as const;
  private mesh: THREE.InstancedMesh;
  private attr: { anim: THREE.InstancedBufferAttribute; state: THREE.InstancedBufferAttribute };
  private mat: ReturnType<typeof createCreatureMaterial>;
  private life: number;
  private age = 0;
  private yaw = 0;
  private phase = 0;
  private atk = 0;
  private cd = 0;
  private struck = false;
  status = newStatus();

  constructor(private ctx: GameCtx, private hero: Hero, p: THREE.Vector3, a: AbilityDef, private dmg: number) {
    this.pos = p.clone();
    this.life = a.duration ?? 25;
    this.maxHp = this.hp = Math.round(hero.maxHp * 1.5);
    const def = { ...CREATURE.golemsable, id: 'titan_ally', colors: ['#8a7a68', '#5a4a3a', ELEMENTS.earth.glow] as [string, string, string] };
    const g = creatureGeometry(def, true).clone();
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), state = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    g.setAttribute('aAnim', anim); g.setAttribute('aState', state);
    this.attr = { anim, state };
    this.mat = createCreatureMaterial('golem');
    this.mesh = new THREE.InstancedMesh(g, this.mat, 1);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    ctx.vfx.root.add(this.mesh);
    ctx.combat.add(this);
    ctx.creatures.targets.push(this);
  }

  receive(h: Hit): number {
    const n = Math.max(1, Math.round(h.amount * 0.6));
    this.hp -= n;
    if (this.hp <= 0) this.dead = true;
    return n;
  }

  update(dt: number): boolean {
    const ctx = this.ctx;
    this.age += dt;
    this.mat.userData.uniforms.uTime.value += dt;
    if (this.dead || this.age > this.life) return false;
    this.cd -= dt;
    const enemy = ctx.combat.nearest(this.pos, 16, 'enemy');
    const goal = enemy ? enemy.pos : this.hero.pos;
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, d = Math.hypot(dx, dz);
    let want = 0;
    if (this.atk > 0) {
      this.atk += dt * 1.6;
      if (!this.struck && this.atk > 0.55) {
        this.struck = true;
        _v.set(this.pos.x + Math.sin(this.yaw) * 2.2, 0, this.pos.z + Math.cos(this.yaw) * 2.2);
        _v.y = ctx.world.heightAt(_v.x, _v.z);
        ctx.vfx.decal({ kind: 'ring', x: _v.x, z: _v.z, radius: 4, color: 0x8af07a, life: 0.45 });
        ctx.vfx.dust(_v, 0x9a8a70, 2);
        for (const c of [...ctx.combat.inSphere(_v.setY(_v.y + 1), 3.2, 'enemy')]) ctx.deal(c, { amount: this.dmg, element: 'earth', source: 'summon', from: this.pos.clone(), knock: 7, lift: 5, status: 'stun', statusTime: 0.8, owner: ctx.localId });
        ctx.shake(0.2, 0.5);
      }
      if (this.atk >= 1) { this.atk = 0; this.cd = 1.6; }
    } else if (enemy && d < 3.4 && this.cd <= 0) { this.atk = 0.01; this.struck = false; }
    else want = d > (enemy ? 2.6 : 4) ? Math.min(7, d * 1.5) : 0;
    const ty = Math.atan2(dx, dz);
    let da = ty - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += da * Math.min(1, dt * 4);
    this.pos.x += Math.sin(this.yaw) * want * dt;
    this.pos.z += Math.cos(this.yaw) * want * dt;
    this.pos.y = ctx.world.groundOrWater(this.pos.x, this.pos.z);
    this.phase += want * dt * 1.2;
    const grow = Math.min(1, this.age / 0.6) * Math.min(1, (this.life - this.age) / 0.5);
    _m4.compose(_v.copy(this.pos).setY(this.pos.y - (1 - grow) * 3), _q4.setFromAxisAngle(UP, this.yaw), _w.setScalar(2.1));
    this.mesh.setMatrixAt(0, _m4);
    this.mesh.instanceMatrix.needsUpdate = true;
    const A = this.attr.anim.array as Float32Array;
    A[0] = this.phase; A[1] = Math.min(1, want / 4); A[2] = this.atk; A[3] = 0;
    this.attr.anim.needsUpdate = true;
    return true;
  }

  dispose(): void {
    this.ctx.vfx.emit({ count: 30, pos: _v.copy(this.pos).setY(this.pos.y + 2), spread: 1.5, speed: [1, 4], life: [0.5, 1], size: [0.3, 0.06], color: 0x8af07a, intensity: 2, gravity: 8 });
    this.ctx.vfx.dust(this.pos, 0x8a7a6a, 2);
    this.ctx.vfx.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.ctx.combat.remove(this);
    const i = this.ctx.creatures.targets.indexOf(this);
    if (i >= 0) this.ctx.creatures.targets.splice(i, 1);
    this.dead = true;
  }
}

export { PAL as ELEMENT_PALETTE };
