// Le héros local : état de combat de Bee (PV, énergie, combo, altérations, dangers, mort/réapparition).
import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import { BIOMES } from '../data/biomes';
import type { Player } from '../entities/bee/player';
import { applyStatus, computeDamage, newCid, newStatus, speedFactor, tickStatus, type Combatant, type DamageElement, type Hit, type StatusState } from './combat';
import type { GameCtx } from './ctx';
import type { HeroStats } from './stats';

interface ComboStep { dur: number; hit: number; mult: number; half: number; knock: number; lift: number; aoe: number }
const COMBO: ComboStep[] = [
  { dur: 0.36, hit: 0.42, mult: 1, half: 0.85, knock: 3, lift: 0.5, aoe: 0 },
  { dur: 0.4, hit: 0.45, mult: 1.15, half: 0.95, knock: 4, lift: 0.8, aoe: 0 },
  { dur: 0.62, hit: 0.55, mult: 1.75, half: 3.2, knock: 8, lift: 5, aoe: 2.8 },
];

const _v = new THREE.Vector3(), _hand = new THREE.Vector3();

export class Hero implements Combatant {
  readonly cid = newCid();
  team: 'player' = 'player';
  radius = 0.5;
  height = 2.3;
  hp = 100;
  maxHp = 100;
  dead = false;
  element: DamageElement = 'none';
  energy = 60;
  status: StatusState = newStatus();
  stats!: HeroStats;
  /** Réduction de dégâts temporaire (Peau de pierre…). */
  shield = 0;
  shieldTime = 0;
  invuln = 0;
  respawnTimer = 0;
  sinceHurt = 99;
  combo = -1;
  comboT = 0;
  comboQueued = false;
  comboStruck = false;
  hazardTime = 0;
  hazardWarned = '';
  private hurtPulse = 0;
  private rng = mulberry32(99);
  /** Point de réapparition. */
  spawn = new THREE.Vector3();

  constructor(private ctx: GameCtx, readonly player: Player) {}

  get pos(): THREE.Vector3 { return this.player.pos; }
  set pos(_v: THREE.Vector3) { /* la position appartient au contrôleur */ }

  setStats(s: HeroStats, refill = false): void {
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.stats = s;
    this.maxHp = s.maxHp;
    this.hp = refill ? s.maxHp : Math.max(1, Math.round(hpRatio * s.maxHp));
    if (refill) this.energy = s.maxEnergy;
    this.energy = Math.min(this.energy, s.maxEnergy);
    this.radius = 0.45 * s.scale;
    this.height = 2.3 * s.scale;
  }

  /** Vitesse de déplacement actuelle (altérations). */
  get moveFactor(): number { return speedFactor(this.status); }
  get frozen(): boolean { return this.status.freeze > 0 || this.status.stun > 0 || this.dead; }

  receive(h: Hit): number {
    if (this.dead || this.invuln > 0) return 0;
    const armor = Math.min(0.85, this.stats.armor + this.shield);
    const amount = computeDamage(h.amount, h.element, this.element, armor, false);
    this.hp -= amount;
    this.sinceHurt = 0;
    this.hurtPulse = Math.min(1, this.hurtPulse + 0.35 + (amount / this.maxHp) * 2);
    this.player.anim.hurt = 1;
    if (h.status) {
      const resist = (h.status === 'burn' && this.stats.heat) || ((h.status === 'freeze' || h.status === 'slow') && this.stats.cold) ? 0.7 : 0;
      applyStatus(this.status, h.status, (h.statusTime ?? 2) * 0.6, resist);
    }
    // recul (léger en voiture)
    _v.subVectors(this.pos, h.from).setY(0);
    if (_v.lengthSq() > 1e-4) _v.normalize();
    const k = (h.knock ?? 2) * (this.player.mode === 'car' ? 0.4 : 1) / this.stats.scale;
    this.player.vel.addScaledVector(_v, k);
    if ((h.lift ?? 0) > 0 && this.player.grounded) this.player.vel.y += h.lift! * 0.6;
    this.ctx.shake(0.22 + Math.min(0.5, amount / this.maxHp), 0.6);
    this.ctx.bus.emit('playerHurt', { amount, element: h.element });
    this.ctx.bus.emit('damageNumber', { pos: _v.copy(this.pos).setY(this.pos.y + this.height), amount, kind: 'take', element: h.element });
    if (this.hp <= 0) this.die();
    return amount;
  }

  private die(): void {
    this.hp = 0;
    this.dead = true;
    this.player.anim.dead = true;
    this.respawnTimer = 4.5;
    this.combo = -1;
    this.ctx.bus.emit('playerDied', {});
    this.ctx.vfx.impact(_v.copy(this.pos).setY(this.pos.y + 1.2), 0xffd23f, 1.8, { ring: true });
  }

  respawn(): void {
    this.dead = false;
    this.player.anim.dead = false;
    this.player.anim.hurt = 0;
    this.hp = Math.round(this.maxHp * 0.6);
    this.energy = this.stats.maxEnergy * 0.5;
    this.status = newStatus();
    this.invuln = 3;
    this.player.setTransform('robot');
    this.player.teleport(this.spawn.x, this.spawn.z);
    this.ctx.vfx.emit({ count: 40, pos: _v.copy(this.pos).setY(this.pos.y + 1), spread: 1, speed: [1, 4], life: [0.6, 1.2], size: [0.4, 0.05], color: 0x3fd0ff, intensity: 3, gravity: -3 });
    this.ctx.bus.emit('playerRespawned', {});
  }

  heal(n: number): void {
    if (this.dead) return;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    if (this.hp > before + 0.5) this.ctx.bus.emit('damageNumber', { pos: _v.copy(this.pos).setY(this.pos.y + this.height), amount: Math.round(this.hp - before), kind: 'heal' });
  }

  spendEnergy(n: number): boolean {
    if (this.energy < n) return false;
    this.energy -= n;
    return true;
  }

  /** Lance / enchaîne le combo de mêlée. */
  attack(): void {
    if (this.dead || this.frozen || this.player.mode !== 'robot') return;
    if (this.combo < 0) this.startStep(0);
    else if (this.comboT > 0.35) this.comboQueued = true;
  }

  private startStep(i: number): void {
    this.combo = i;
    this.comboT = 0;
    this.comboQueued = false;
    this.comboStruck = false;
    this.player.anim.attack = i;
    this.player.anim.attackT = 0;
    this.ctx.bus.emit('sfx', { id: 'swing', pos: this.pos, pitch: 1 + i * 0.08 });
  }

  update(dt: number): void {
    const s = this.stats;
    this.invuln = Math.max(0, this.invuln - dt);
    this.sinceHurt += dt;
    this.hurtPulse = Math.max(0, this.hurtPulse - dt * 1.6);
    if (this.shieldTime > 0) { this.shieldTime -= dt; if (this.shieldTime <= 0) this.shield = 0; }
    // halo rouge : coups reçus + PV bas
    const low = this.hp / this.maxHp < 0.3 ? 0.35 + Math.sin(this.ctx.time * 5) * 0.1 : 0;
    this.ctx.rp.grading.damage = Math.max(this.hurtPulse * 0.8, low);

    if (this.dead) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.respawn();
      return;
    }
    // altérations
    const dot = tickStatus(this.status, dt, this.maxHp * 0.5);
    if (dot > 0) { this.hp -= dot; if (this.hp <= 0) this.die(); }
    if (this.status.burn > 0 && (this.ctx.time * 10 | 0) % 2 === 0) this.ctx.vfx.emit({ count: 1, pos: _v.copy(this.pos).setY(this.pos.y + 1.2), spread: 0.4, speed: [0.5, 1.5], life: [0.4, 0.7], size: [0.35, 0.05], color: 0xff6a20, intensity: 2.5, gravity: -3 });

    // régénération
    this.energy = Math.min(s.maxEnergy, this.energy + s.energyRegen * dt - this.player.energyCost);
    if (this.energy < 0) this.energy = 0;
    if (this.sinceHurt > 6) this.heal((s.regen + this.maxHp * 0.006) * dt);
    else if (s.regen > 0) this.hp = Math.min(this.maxHp, this.hp + s.regen * 0.3 * dt);

    this.updateCombo(dt);
    this.updateHazard(dt);
  }

  private updateCombo(dt: number): void {
    if (this.combo < 0) return;
    const step = COMBO[this.combo];
    const dur = step.dur / this.stats.attackSpeed;
    this.comboT += dt / dur;
    this.player.anim.attackT = Math.min(1, this.comboT);
    if (!this.comboStruck && this.comboT >= step.hit) {
      this.comboStruck = true;
      this.strike(step);
    }
    if (this.comboT >= 1) {
      if (this.comboQueued && this.combo < 2) this.startStep(this.combo + 1);
      else { this.combo = -1; this.player.anim.attack = -1; }
    }
  }

  private strike(step: ComboStep): void {
    const ctx = this.ctx, p = this.player, s = this.stats;
    const reach = s.reach + (step.aoe ? 0.6 : 0);
    const origin = _v.copy(p.pos).setY(p.pos.y + this.height * 0.45);
    const targets = step.aoe > 0 ? ctx.combat.inSphere(_v.copy(p.pos).addScaledVector(new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), 1.2).setY(p.pos.y + 0.5), step.aoe, 'enemy') : ctx.combat.inCone(origin, p.yaw, reach, step.half, 'enemy');
    const list = [...targets];
    p.rig.handR.getWorldPosition(_hand);
    if (step.aoe > 0) {
      p.front(1.4, _v);
      _v.y = ctx.world.heightAt(_v.x, _v.z) + 0.2;
      ctx.vfx.decal({ kind: 'ring', x: _v.x, z: _v.z, radius: step.aoe + 1, color: 0xffd23f, life: 0.4 });
      ctx.vfx.dust(_v, 0xb8a888, 1.6);
      ctx.vfx.emit({ count: 14, pos: _v, speed: [3, 7], dir: new THREE.Vector3(0, 1, 0), cone: 1.2, life: [0.4, 0.8], size: [0.18, 0.08], color: 0x8a7a5a, gravity: 18 }, 'glint');
      ctx.shake(0.3, 1.2);
    }
    for (const t of list) {
      const crit = this.rng() < s.crit;
      const mult = step.mult * (this.combo === 2 ? 1 + s.comboBonus : 1);
      const h: Hit = { amount: s.melee * mult * (0.9 + this.rng() * 0.2), element: 'phys', source: 'melee', from: p.pos.clone(), knock: step.knock, lift: step.lift, crit, owner: ctx.localId };
      // l'élément choisi imprègne légèrement les coups (10 % de chance d'altération)
      if (this.element !== 'none' && this.rng() < 0.1) { h.status = this.element === 'fire' ? 'burn' : this.element === 'ice' ? 'slow' : this.element === 'storm' ? 'shock' : 'stun'; h.statusTime = 1.5; }
      if (crit) h.amount *= 1.75;
      ctx.deal(t, h);
      _v.copy(t.pos).setY(t.pos.y + t.height * 0.6).lerp(_hand, 0.4);
      ctx.vfx.impact(_v, crit ? 0xffe36a : 0xfff2d0, crit ? 1.4 : 0.9);
    }
    if (list.length) {
      ctx.hitstop(step.aoe ? 0.1 : list.length > 2 ? 0.075 : 0.055);
      ctx.shake(step.aoe ? 0.32 : 0.16, 0.5);
      ctx.bus.emit('sfx', { id: step.aoe ? 'slam' : 'hit', pos: p.pos });
    }
    ctx.bus.emit('meleeSwing', { pos: p.pos.clone(), yaw: p.yaw, reach, power: s.melee * step.mult, hitCreature: list.length > 0 });
  }

  private updateHazard(dt: number): void {
    const b = BIOMES[this.ctx.world.biome];
    const hz = b.hazard;
    const protectedFrom = !hz || (hz === 'cold' && this.stats.cold) || (hz === 'heat' && this.stats.heat) || (hz === 'toxic' && this.stats.toxic);
    if (protectedFrom) { this.hazardTime = Math.max(0, this.hazardTime - dt * 2); this.hazardWarned = ''; return; }
    this.hazardTime += dt;
    if (this.hazardWarned !== hz) {
      this.hazardWarned = hz!;
      const msg = hz === 'cold' ? 'Le froid gèle tes circuits ! Équipe un Réchauffeur.' : hz === 'heat' ? 'La chaleur fait fondre ta carrosserie ! Équipe un Refroidisseur.' : 'Gaz toxiques ! Équipe un Filtre toxique.';
      this.ctx.bus.emit('toast', { text: msg, kind: 'warn' });
    }
    if (this.hazardTime > 3) {
      this.hp -= this.maxHp * 0.02 * dt;
      this.sinceHurt = 0;
      if (hz === 'cold') this.status.slow = Math.max(this.status.slow, 0.5);
      if ((this.ctx.time * 4 | 0) !== ((this.ctx.time - dt) * 4 | 0)) {
        const col = hz === 'cold' ? 0xdff6ff : hz === 'heat' ? 0xff6a20 : 0xa6e84a;
        this.ctx.vfx.emit({ count: 3, pos: _v.copy(this.pos).setY(this.pos.y + 1.2), spread: 0.6, speed: [0.3, 1], life: [0.6, 1], size: [0.3, 0.05], color: col, intensity: 1.8, gravity: hz === 'cold' ? 1 : -2 });
      }
      if (this.hp <= 0) this.die();
    }
  }
}

