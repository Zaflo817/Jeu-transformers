// Session de jeu : possède le monde et tous les systèmes, ordonne la mise à jour, route le combat.
// Les menus / le HUD / le réseau se branchent dessus via `bus` et les champs publics.
import * as THREE from 'three';
import { EventBus } from '../core/events';
import type { Input } from '../core/input';
import { mulberry32 } from '../core/noise';
import type { RenderPipeline } from '../core/renderer';
import type { Settings } from '../core/settings';
import type { PlayerSave, WorldMods } from '../core/storage';
import { CREATURE, type CreatureDef, type Drop } from '../data/creatures';
import { BOSS } from '../data/creatures';
import { itemDef } from '../data/items';
import { Player } from '../entities/bee/player';
import { BossManager } from '../entities/bosses/boss';
import { Creature, CreatureManager, type CreatureHooks } from '../entities/creatures/creatures';
import { Plumo } from '../entities/plumo/plumo';
import { Vfx } from '../vfx/vfx';
import { World } from '../world/world';
import { AbilityCaster } from './abilities';
import { CameraRig } from './cameraRig';
import { CombatWorld, elementFactor, Projectiles, type Combatant, type DamageElement, type Hit } from './combat';
import type { GameCtx, GameEvents } from './ctx';
import { Hero } from './hero';
import { Inventory } from './inventory';
import { addXp, killXp } from './progression';
import { computeStats, type Buff } from './stats';

export interface SessionInit {
  seed: number;
  save: PlayerSave;
  mods: WorldMods;
  settings: Settings;
  mobile: boolean;
  localId: string;
  /** Heure du jour au chargement (0..1). */
  time?: number;
}

const _v = new THREE.Vector3(), _dir = new THREE.Vector3(), _o = new THREE.Vector3();

export class Game implements GameCtx {
  readonly bus = new EventBus<GameEvents>();
  readonly world: World;
  readonly cam: CameraRig;
  readonly vfx: Vfx;
  readonly combat = new CombatWorld();
  readonly projectiles: Projectiles;
  readonly creatures: CreatureManager;
  readonly bosses: BossManager;
  readonly player: Player;
  readonly hero: Hero;
  readonly caster: AbilityCaster;
  readonly plumo: Plumo;
  readonly inv: Inventory;
  readonly save: PlayerSave;
  readonly mods: WorldMods;
  readonly localId: string;
  mobile: boolean;
  settings: Settings;
  buffs: Buff[] = [];
  time = 0;
  /** Pause du monde (menus en solo). */
  paused = false;
  private stopT = 0;
  private lastAttackT = 99;
  private rng = mulberry32(7);
  private unsub: (() => void)[] = [];

  constructor(readonly rp: RenderPipeline, readonly input: Input, init: SessionInit) {
    this.save = init.save;
    this.mods = init.mods;
    this.settings = init.settings;
    this.mobile = init.mobile;
    this.localId = init.localId;
    const scene = rp.scene;

    this.world = new World(init.seed, scene, rp.renderer, (k) => k in this.mods.broken);
    this.world.applySettings(init.settings);
    if (init.time !== undefined) this.world.sky.time = init.time;
    this.cam = new CameraRig(rp.camera);
    this.cam.shakeScale = init.settings.shake;
    this.vfx = new Vfx((x, z) => this.world.heightAt(x, z), rp.camera, init.mobile);
    scene.add(this.vfx.root);
    this.projectiles = new Projectiles(this.combat, (x, z) => this.world.heightAt(x, z), (c, h) => { this.deal(c, h); });

    const hooks: CreatureHooks = {
      hitPlayer: (t, h) => { this.deal(t, h); },
      onDamaged: (c, amount, h) => { if (amount > 0) this.bus.emit('damageNumber', { pos: _v.copy(c.pos).setY(c.pos.y + c.height), amount, kind: 'deal', element: h.element }); },
      onKilled: (c, h) => this.onCreatureKilled(c, h),
    };
    this.creatures = new CreatureManager(this.world, this.combat, this.projectiles, this.vfx, hooks, init.mobile);
    scene.add(this.creatures.group);

    this.player = new Player(this.save.profile, this.world);
    scene.add(this.player.rig.root);
    this.hero = new Hero(this, this.player);
    this.hero.element = (this.save.element ?? 'none') as DamageElement;
    this.combat.add(this.hero);
    this.creatures.targets.push(this.hero);
    this.caster = new AbilityCaster(this, this.hero);
    this.inv = Inventory.from(this.save.inv, this.save.inv.length || undefined);

    this.plumo = new Plumo(this);
    scene.add(this.plumo.rig.root);
    const nest = this.world.gen.pois.find((p) => p.kind === 'nest');
    if (nest) { this.plumo.home.set(nest.x, 0, nest.z); this.plumo.teleportNear(this.plumo.home, 0); }
    this.plumo.level = this.save.plumo.level;
    this.plumo.xp = this.save.plumo.xp;
    if (this.save.plumo.hat >= 0) this.plumo.setHat(this.save.plumo.hat);

    this.bosses = new BossManager(this, (id) => this.mods.bosses.includes(id));

    // position de départ
    const [x, , z] = this.save.pos;
    this.player.teleport(x, z);
    this.player.yaw = this.save.rotY;
    this.cam.yaw = this.save.rotY + Math.PI;
    if (this.save.spawn) this.hero.spawn.set(...this.save.spawn); else this.hero.spawn.copy(this.player.pos);
    this.recomputeStats(this.save.hp <= 0);
    if (this.save.hp > 0) this.hero.hp = Math.min(this.hero.maxHp, this.save.hp);
    this.hero.energy = Math.min(this.hero.stats.maxEnergy, this.save.energy);
    if (this.save.plumo.adopted) { this.plumo.adopt(); this.plumo.teleportNear(this.player.pos, this.player.yaw); }

    this.unsub.push(this.bus.on('bossDefeated', ({ id }) => this.onBossDefeated(id)));
  }

  // ------------------------------------------------------------------ GameCtx
  deal(target: Combatant, h: Hit): number {
    if (target.dead) return 0;
    if (target.team === 'enemy') h.amount *= elementFactor(h.element, target.element);
    const got = target.receive(h);
    if (got <= 0) return 0;
    if (target.team === 'enemy') {
      this.bus.emit('damageNumber', { pos: _v.copy(target.pos).setY(target.pos.y + target.height), amount: got, crit: h.crit, kind: 'deal', element: h.element });
      if (target instanceof Creature) {
        this.bus.emit('creatureHit', { c: target, amount: got, owner: h.owner });
        if (target.dead) this.onCreatureKilled(target, h);
      }
    } else if (target === this.plumo) {
      this.bus.emit('damageNumber', { pos: _v.copy(target.pos).setY(target.pos.y + 2.4), amount: got, kind: 'take', element: h.element });
    }
    return got;
  }

  hitstop(t: number): void { this.stopT = Math.max(this.stopT, t); }

  shake(trauma: number, fov = 0): void {
    this.cam.addTrauma(trauma);
    if (fov > 0) this.cam.kickFov(fov);
  }

  // ------------------------------------------------------------------ progression
  get level(): number { return this.save.level; }

  recomputeStats(refill = false): void {
    const s = computeStats(this.save.profile, this.save.level, this.save.equip, this.save.skills, this.save.element, this.buffs);
    this.hero.setStats(s, refill);
    this.plumo.dmgMult = s.plumoDmg;
    this.plumo.digSkill = s.plumoDig;
  }

  gainXp(n: number): void {
    const gained = addXp(this.save, n);
    if (gained > 0) {
      this.recomputeStats(true);
      this.bus.emit('levelUp', { level: this.save.level });
      this.bus.emit('toast', { text: `Niveau ${this.save.level} ! +${gained} point${gained > 1 ? 's' : ''} de compétence`, kind: 'level' });
      const p = _v.copy(this.player.pos).setY(this.player.pos.y + 1);
      this.vfx.emit({ count: 60, pos: p, spread: 0.8, dir: new THREE.Vector3(0, 1, 0), cone: 0.5, speed: [3, 9], life: [0.6, 1.2], size: [0.4, 0.05], color: 0xffd23f, intensity: 3, drag: 1.5, stretch: 0.05 });
      this.vfx.decal({ kind: 'ring', x: p.x, z: p.z, radius: 4, color: 0xffd23f, life: 0.8 });
      this.bus.emit('sfx', { id: 'levelup' });
    }
  }

  /** Ajoute au sac (renvoie le reste qui n'a pas pu rentrer). */
  give(id: string, n: number): number {
    const left = this.inv.add(id, n);
    const got = n - left;
    if (got > 0) this.bus.emit('loot', { id, n: got });
    if (left > 0) this.bus.emit('toast', { text: `Sac plein : ${itemDef(id).name} perdu`, kind: 'warn' });
    return left;
  }

  private rollDrops(drops: readonly Drop[], lootBonus: number, at: THREE.Vector3): void {
    for (const d of drops) {
      if (this.rng() > d.chance * (1 + lootBonus)) continue;
      const n = d.min + Math.floor(this.rng() * (d.max - d.min + 1));
      if (n > 0) this.give(d.id, n);
    }
    // éclats de butin aspirés vers Bee
    this.vfx.emit({ count: 10, pos: _o.copy(at).setY(at.y + 0.8), spread: 0.6, speed: [2, 4], life: [0.5, 0.8], size: [0.25, 0.05], color: 0x8ef0ff, intensity: 2.5, gravity: -2 });
  }

  private onCreatureKilled(c: Creature, h: Hit): void {
    const def: CreatureDef = c.def;
    this.bus.emit('creatureKilled', { c, owner: h.owner });
    if (c.summoned) return;
    const mine = h.owner === this.localId || h.source === 'plumo' || h.source === 'summon' || h.owner === undefined;
    if (!mine) return;
    this.save.kills[def.id] = (this.save.kills[def.id] ?? 0) + 1;
    this.gainXp(killXp(c.level, this.save.level));
    if (this.plumo.adopted) this.plumo.addXp(Math.round(killXp(c.level, this.plumo.level) * 0.5));
    this.save.novium += Math.round(1 + c.level * 0.6 * this.rng());
    this.rollDrops(def.drops, this.hero.stats.loot, c.pos);
  }

  private onBossDefeated(id: string): void {
    const def = BOSS[id];
    if (!def) return;
    if (!this.mods.bosses.includes(id)) this.mods.bosses.push(id);
    this.gainXp(killXp(def.level, this.save.level, true));
    this.save.novium += 150 + def.level * 20;
    // la table de butin du boss contient déjà le trophée et le cœur (garantis)
    this.rollDrops(def.drops, this.hero.stats.loot, this.player.pos);
    this.bus.emit('toast', { text: `${def.name} est vaincu !`, kind: 'quest' });
    this.bus.emit('action', { kind: 'boss', target: id });
  }

  // ------------------------------------------------------------------ boucle
  /** Lit les intentions de l'entrée locale (appelé chaque image avant update). */
  private handleInput(): void {
    const input = this.input, p = this.player;
    if (input.consume('transform')) {
      if (!this.save.unlocked.includes('car')) this.bus.emit('toast', { text: 'Mode voiture pas encore débloqué', kind: 'info' });
      else if (this.hero.combo < 0 && p.setTransform(p.mode === 'car' ? 'robot' : 'car')) {
        this.vfx.emit({ count: 30, pos: _v.copy(p.pos).setY(p.pos.y + 0.8), spread: 1, speed: [2, 5], life: [0.3, 0.6], size: [0.3, 0.05], color: 0xffd23f, intensity: 2.5 });
        this.bus.emit('sfx', { id: 'transform', pos: p.pos });
        this.bus.emit('action', { kind: 'action', target: 'transform' });
      }
    }
    if (input.consume('attack') || (this.mobile && input.isHeld('attack') && this.hero.combo < 0)) { this.hero.attack(); this.lastAttackT = 0; }
    for (let i = 0; i < 4; i++) {
      if (!input.consume(`ability${i + 1}` as 'ability1')) continue;
      const err = this.caster.cast(i, this.save.level, this.aim());
      if (err) this.bus.emit('toast', { text: err, kind: 'warn' });
      else this.lastAttackT = 0;
    }
  }

  private aimInfo = { yaw: 0, pitch: 0, origin: new THREE.Vector3(), dir: new THREE.Vector3() };
  /** Visée : direction de la caméra depuis la poitrine de Bee. */
  aim(): { yaw: number; pitch: number; origin: THREE.Vector3; dir: THREE.Vector3 } {
    const a = this.aimInfo;
    this.rp.camera.getWorldDirection(_dir);
    a.dir.copy(_dir);
    a.yaw = Math.atan2(_dir.x, _dir.z);
    a.pitch = Math.asin(THREE.MathUtils.clamp(_dir.y, -1, 1));
    a.origin.copy(this.player.pos).setY(this.player.pos.y + this.hero.height * 0.6);
    return a;
  }

  update(rawDt: number): void {
    const input = this.input;
    // gel de l'action : le monde ralentit, la caméra continue
    const simDt = this.paused ? 0 : this.stopT > 0 ? rawDt * 0.06 : rawDt;
    this.stopT = Math.max(0, this.stopT - rawDt);
    this.time += simDt;
    this.lastAttackT += simDt;
    this.save.playTime += rawDt;

    const l = input.takeLook();
    this.cam.look(l.x, l.y);
    if (input.zoom) { this.cam.zoom(input.zoom); input.zoom = 0; }
    if (!this.paused) this.handleInput();

    for (let i = this.buffs.length - 1; i >= 0; i--) { this.buffs[i].time -= simDt; if (this.buffs[i].time <= 0) { this.buffs.splice(i, 1); this.recomputeStats(); } }

    const hero = this.hero, p = this.player;
    const frozen = hero.frozen || this.paused;
    const mv = frozen || hero.dead ? { x: 0, y: 0 } : input.move;
    const k = hero.moveFactor * (hero.combo >= 0 ? 0.35 : 1);
    p.update(simDt, {
      x: mv.x * k, y: mv.y * k, camYaw: this.cam.moveYaw,
      jump: !frozen && input.consume('jump'), jumpHeld: input.isHeld('jump'), sprint: input.isHeld('sprint'), boost: input.isHeld('boost'),
      faceCamera: hero.combo >= 0 && !this.mobile,
    }, hero.stats, { car: this.save.unlocked.includes('car'), doubleJump: this.save.unlocked.includes('doubleJump'), glider: this.save.unlocked.includes('glider') }, hero.energy, frozen);
    hero.update(simDt);
    this.caster.update(simDt);

    const inCombat = this.lastAttackT < 5 || hero.sinceHurt < 5;
    this.plumo.update(simDt, p.pos, p.yaw, p.speed > 0.5, inCombat);

    this.creatures.night = this.world.sky.night;
    this.creatures.update(simDt, p.pos, this.rp.camera.position);
    this.bosses.update(simDt, p.pos, this.creatures.targets);
    this.projectiles.update(simDt);
    this.vfx.update(simDt);

    this.cam.update(rawDt, p.pos, p.yaw, p.mode === 'car', p.speed, (x, z) => this.world.groundOrWater(x, z));
    this.world.update(simDt, p.pos, this.rp.camera, this.rp.renderer, this.settings.viewDistance);

    // état sauvegardable
    this.save.pos[0] = p.pos.x; this.save.pos[1] = p.pos.y; this.save.pos[2] = p.pos.z;
    this.save.rotY = p.yaw;
    this.save.hp = hero.hp; this.save.energy = hero.energy;
    this.save.plumo.level = this.plumo.level; this.save.plumo.xp = this.plumo.xp;
  }

  /** Sauvegarde le sac dans l'état joueur. */
  syncSave(): PlayerSave {
    this.save.inv = this.inv.serialize();
    return this.save;
  }

  dispose(): void {
    for (const u of this.unsub) u();
    this.bus.clear();
    this.bosses.clear();
    this.caster.dispose();
    this.plumo.dispose();
    this.creatures.dispose();
    this.projectiles.clear();
    this.vfx.dispose();
    this.rp.scene.remove(this.vfx.root, this.creatures.group, this.player.rig.root, this.plumo.rig.root);
    this.world.dispose?.();
  }
}

/** Créature au hasard pour les tests / l'aperçu. */
export function creatureById(id: string): CreatureDef | undefined { return CREATURE[id]; }
