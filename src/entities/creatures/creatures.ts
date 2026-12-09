// Créatures : apparition procédurale, IA à états, attaques télégraphiées, rendu instancié par espèce.
import * as THREE from 'three';
import { CREATURES, type CreatureDef } from '../../data/creatures';
import { BIOMES } from '../../data/biomes';
import { hash2 } from '../../core/noise';
import type { World } from '../../world/world';
import type { Vfx } from '../../vfx/vfx';
import { CombatWorld, Projectiles, applyStatus, newCid, newStatus, speedFactor, tickStatus, type Combatant, type Hit, type StatusState } from '../../game/combat';
import { creatureGeometry } from './models';
import { createCreatureDepthMaterial, createCreatureMaterial } from './material';

type State = 'idle' | 'wander' | 'chase' | 'flee' | 'windup' | 'strike' | 'charge' | 'leap' | 'recover' | 'return' | 'dying';
const STATUS_ID = { none: 0, burn: 1, freeze: 2, shock: 3, slow: 5 };

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export interface CreatureHooks {
  /** Applique un coup d'une créature à un joueur (armure, effets côté jeu). */
  hitPlayer: (target: Combatant, h: Hit, by: Creature) => void;
  onDamaged: (c: Creature, amount: number, h: Hit) => void;
  onKilled: (c: Creature, h: Hit) => void;
}

export class Creature implements Combatant {
  readonly cid = newCid();
  team: 'enemy' = 'enemy';
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  home = new THREE.Vector3();
  yaw = 0;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  dead = false;
  element: CreatureDef['element'];
  dmg: number;
  status: StatusState = newStatus();
  state: State = 'idle';
  timer = 0;
  cooldown = 0;
  target: Combatant | null = null;
  aggro = false;
  phase = 0;
  move = 0;
  atk = 0;
  hurt = 0;
  deadT = 0;
  seed: number;
  fly = 0;
  cell = '';
  lastHit: Hit | null = null;
  /** Point visé pour la charge / le saut. */
  aim = new THREE.Vector3();
  leapFrom = new THREE.Vector3();
  struck = false;
  lod = 0;
  /** Identifiant stable en multijoueur. */
  netId = '';
  summoned = false;

  constructor(readonly def: CreatureDef, readonly level: number, x: number, y: number, z: number, seed: number) {
    const k = 1 + Math.max(0, level - Math.max(1, def.level)) * 0.09;
    this.maxHp = this.hp = Math.round(def.hp * k);
    this.dmg = Math.round(def.dmg * (1 + Math.max(0, level - Math.max(1, def.level)) * 0.07));
    this.radius = Math.max(0.35, def.size * (def.body === 'serpent' ? 0.32 : def.body === 'golem' ? 0.6 : 0.45));
    this.height = def.size * (def.body === 'golem' ? 2.2 : def.body === 'biped' ? 1.9 : def.body === 'drone' ? 1.6 : 1.1);
    this.element = def.element;
    this.pos.set(x, y, z);
    this.home.set(x, y, z);
    this.seed = seed;
    this.yaw = seed * Math.PI * 2;
    this.fly = def.flying ? 1 : 0;
  }

  receive(h: Hit): number {
    if (this.dead) return 0;
    const amount = Math.max(1, Math.round(h.amount));
    this.hp -= amount;
    this.lastHit = h;
    this.hurt = 1;
    if (h.status) applyStatus(this.status, h.status, h.statusTime ?? 2, this.def.element === h.element ? 0.7 : 0);
    // recul
    const kb = (h.knock ?? 2) / Math.max(0.6, this.def.size);
    _v.subVectors(this.pos, h.from).setY(0);
    if (_v.lengthSq() > 1e-4) _v.normalize();
    this.vel.addScaledVector(_v, kb);
    this.vel.y += (h.lift ?? 0) / Math.max(0.6, this.def.size);
    if (this.def.behavior === 'neutral' || this.def.behavior === 'hostile') this.aggro = true;
    // les petites créatures sont interrompues par les gros coups
    if ((this.state === 'windup') && amount > this.maxHp * 0.18 && this.def.size < 1.6) { this.state = 'recover'; this.timer = 0.35; }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.state = 'dying'; this.deadT = 0; }
    return amount;
  }
}

class SpeciesBatch {
  mesh: THREE.InstancedMesh;
  anim: THREE.InstancedBufferAttribute;
  stateAttr: THREE.InstancedBufferAttribute;
  members: Creature[] = [];
  material: ReturnType<typeof createCreatureMaterial>;
  constructor(def: CreatureDef, readonly cap: number, boss = false) {
    const g = creatureGeometry(def, boss).clone();
    this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.stateAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    this.anim.setUsage(THREE.DynamicDrawUsage);
    this.stateAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aAnim', this.anim);
    g.setAttribute('aState', this.stateAttr);
    this.material = createCreatureMaterial(def.body);
    this.mesh = new THREE.InstancedMesh(g, this.material, cap);
    this.mesh.customDepthMaterial = createCreatureDepthMaterial(this.material.userData.uniforms);
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // les instances sont dispersées
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    (this.mesh.customDepthMaterial as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

const SPAWN_CELL = 40;
const SPAWN_R = 105;
const DESPAWN_R = 150;

export class CreatureManager {
  readonly group = new THREE.Group();
  readonly list: Creature[] = [];
  private batches = new Map<string, SpeciesBatch>();
  private cellsUsed = new Map<string, number>(); // cellule → temps de réapparition
  private spawnTimer = 0;
  private time = 0;
  private frame = 0;
  max: number;
  /** Cibles possibles (joueurs, Plumo, invocations). */
  targets: Combatant[] = [];
  /** Désactive l'apparition automatique (client multijoueur). */
  autoSpawn = true;
  night = 0;
  day = 0;

  constructor(private world: World, private combat: CombatWorld, private projectiles: Projectiles, private vfx: Vfx, private hooks: CreatureHooks, mobile: boolean) {
    this.max = mobile ? 18 : 34;
  }

  private batch(def: CreatureDef): SpeciesBatch {
    let b = this.batches.get(def.id);
    if (!b) {
      b = new SpeciesBatch(def, def.pack ? 16 : 10);
      this.batches.set(def.id, b);
      this.group.add(b.mesh);
    }
    return b;
  }

  spawn(def: CreatureDef, level: number, x: number, z: number, seed: number, cell = ''): Creature | null {
    const b = this.batch(def);
    if (b.members.length >= b.cap) return null;
    const g = this.world.heightAt(x, z);
    const y = def.aquatic ? Math.min(-0.6, g + 0.6) : Math.max(g, def.flying ? 0 : g);
    const c = new Creature(def, level, x, y + (def.flying ? 4 : 0), z, seed);
    c.cell = cell;
    c.netId = def.id + ':' + Math.round(x) + ':' + Math.round(z) + ':' + Math.floor(seed * 1e6);
    this.list.push(c);
    b.members.push(c);
    this.combat.add(c);
    // apparition : petite colonne de poussière / étincelles du Néant
    if (def.element === 'void') this.vfx.emit({ count: 24, pos: c.pos, spread: 0.8, speed: [0.5, 2], life: [0.5, 1], size: [0.4, 0.05], color: 0xc27bff, intensity: 2.5, gravity: -2 });
    return c;
  }

  remove(c: Creature): void {
    const i = this.list.indexOf(c);
    if (i >= 0) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
    const b = this.batches.get(c.def.id);
    if (b) { const j = b.members.indexOf(c); if (j >= 0) b.members.splice(j, 1); }
    this.combat.remove(c);
    if (c.cell && !c.summoned) this.cellsUsed.set(c.cell, this.time + (c.dead ? 240 : 30));
  }

  clear(): void {
    for (const c of [...this.list]) this.remove(c);
    this.cellsUsed.clear();
  }

  /** Niveau d'une créature selon la région (les ombres du Néant s'adaptent). */
  levelFor(def: CreatureDef, biome: number, seed: number): number {
    const [lo, hi] = BIOMES[biome].levels;
    const base = def.level > 0 ? THREE.MathUtils.clamp(def.level, lo - 2, hi + 2) : Math.round((lo + hi) / 2) + 2;
    return Math.max(1, base + Math.floor(seed * 3) - 1);
  }

  private trySpawn(focus: THREE.Vector3): void {
    const gen = this.world.gen;
    const cx0 = Math.floor((focus.x - SPAWN_R) / SPAWN_CELL), cx1 = Math.floor((focus.x + SPAWN_R) / SPAWN_CELL);
    const cz0 = Math.floor((focus.z - SPAWN_R) / SPAWN_CELL), cz1 = Math.floor((focus.z + SPAWN_R) / SPAWN_CELL);
    const epoch = Math.floor(this.day * 4);
    for (let cz = cz0; cz <= cz1 && this.list.length < this.max; cz++) for (let cx = cx0; cx <= cx1 && this.list.length < this.max; cx++) {
      const key = cx + ',' + cz;
      const until = this.cellsUsed.get(key);
      if (until !== undefined && until > this.time) continue;
      if (this.list.some((c) => c.cell === key)) continue;
      const x = (cx + 0.2 + hash2(cx, cz, 11 + epoch) * 0.6) * SPAWN_CELL, z = (cz + 0.2 + hash2(cx, cz, 23 + epoch) * 0.6) * SPAWN_CELL;
      const d = Math.hypot(x - focus.x, z - focus.z);
      if (d < 38 || d > SPAWN_R) continue;
      // une cellule tirée sans créature reste vide un moment
      this.cellsUsed.set(key, this.time + 60);
      if (hash2(cx, cz, 37 + epoch) > 0.42 + this.night * 0.15) continue;
      const biome = gen.biomeAt(x, z);
      const bkey = BIOMES[biome].key;
      const h = this.world.heightAt(x, z);
      const nearVillage = gen.pois.some((p) => (p.kind === 'village' || p.kind === 'vault' || p.kind === 'sanctum' || p.kind === 'arena' || p.kind === 'nest') && Math.hypot(p.x - x, p.z - z) < (p.kind === 'village' ? 130 : 70));
      const inWater = h < -1.2;
      const cands = CREATURES.filter((c) => {
        if (!c.biomes.includes(bkey)) return false;
        if (!!c.aquatic !== inWater) return false;
        if (c.element === 'void' && this.night < 0.5) return false;
        if (nearVillage && (c.behavior === 'hostile' || c.element === 'void')) return false;
        return true;
      });
      if (!cands.length) continue;
      let tot = 0;
      for (const c of cands) tot += c.spawn * (c.night ? (this.night > 0.5 ? 2.2 : 0.35) : 1);
      let r = hash2(cx, cz, 53 + epoch) * tot, def = cands[0];
      for (const c of cands) { r -= c.spawn * (c.night ? (this.night > 0.5 ? 2.2 : 0.35) : 1); if (r <= 0) { def = c; break; } }
      const lvl = this.levelFor(def, biome, hash2(cx, cz, 71));
      const [pmin, pmax] = def.pack ?? [1, 1];
      const n = pmin + Math.floor(hash2(cx, cz, 89 + epoch) * (pmax - pmin + 1));
      for (let i = 0; i < n && this.list.length < this.max; i++) {
        const a = i * 2.4, rr = i === 0 ? 0 : 2.5 + i * 0.8;
        const s = hash2(cx * 7 + i, cz * 3 - i, 97 + epoch);
        this.spawn(def, lvl, x + Math.cos(a) * rr, z + Math.sin(a) * rr, s, key);
      }
      this.cellsUsed.set(key, this.time + 1e9); // occupée jusqu'à la disparition
    }
  }

  update(dt: number, focus: THREE.Vector3, camPos: THREE.Vector3): void {
    this.time += dt;
    this.frame++;
    if (this.autoSpawn) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) { this.spawnTimer = 0.7; this.trySpawn(focus); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      const dist = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z);
      if (dist > DESPAWN_R && !c.aggro && this.autoSpawn) { this.remove(c); continue; }
      c.lod = dist < 70 ? 0 : 1;
      // IA à mi-fréquence au loin
      const step = c.lod === 0 || (this.frame + c.cid) % 2 === 0;
      if (step) this.think(c, c.lod ? dt * 2 : dt);
      if (c.state === 'dying') {
        c.deadT += dt;
        if (c.deadT > 1.1) {
          this.vfx.emit({ count: 18, pos: _v.copy(c.pos).setY(c.pos.y + c.height * 0.4), spread: c.radius, speed: [0.5, 2.5], life: [0.5, 1.1], size: [0.35, 0.04], color: new THREE.Color(c.def.colors[2]), intensity: 2.2, gravity: -1.5 });
          this.remove(c);
        }
      }
    }
    this.render(camPos);
  }

  /** Cible la plus proche parmi les joueurs / alliés. */
  private pickTarget(c: Creature, range: number): Combatant | null {
    let best: Combatant | null = null, bd = range * range;
    for (const t of this.targets) {
      if (t.dead) continue;
      const d = t.pos.distanceToSquared(c.pos);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  private think(c: Creature, dt: number): void {
    const def = c.def;
    const sf = speedFactor(c.status);
    const dot = tickStatus(c.status, dt, c.maxHp);
    if (dot > 0 && !c.dead) {
      const h: Hit = { amount: dot, element: c.status.burn > 0 ? 'fire' : 'storm', source: 'env', from: c.pos, knock: 0, owner: c.lastHit?.owner };
      const got = c.receive(h);
      this.hooks.onDamaged(c, got, h);
      if (c.dead) this.hooks.onKilled(c, c.lastHit ?? h);
    }
    c.hurt = Math.max(0, c.hurt - dt * 5);
    c.cooldown -= dt;
    c.timer -= dt;
    const ground = def.aquatic ? Math.min(-0.6, this.world.heightAt(c.pos.x, c.pos.z) + 0.6) : this.world.groundOrWater(c.pos.x, c.pos.z);
    let want = 0; // vitesse souhaitée
    let dir = c.yaw;

    if (c.state === 'dying') { c.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); this.integrate(c, dt, ground, 0, c.yaw); return; }

    // perception
    if (!c.target || c.target.dead || c.target.pos.distanceTo(c.pos) > 45) { c.target = null; if (c.state === 'chase') c.state = 'return'; }
    const sense = def.behavior === 'hostile' ? (this.night > 0.5 ? 22 : 17) : def.behavior === 'skittish' ? 11 : 0;
    if (!c.target && (sense > 0 || c.aggro)) {
      const t = this.pickTarget(c, c.aggro ? 30 : sense);
      if (t) {
        c.target = t;
        if (def.behavior === 'hostile' || c.aggro) { if (c.state === 'idle' || c.state === 'wander' || c.state === 'return') c.state = 'chase'; }
        else c.state = 'flee';
      }
    }
    if ((def.behavior === 'passive' || def.behavior === 'skittish') && c.lastHit && c.state !== 'flee') { c.state = 'flee'; c.timer = 4; c.target = this.pickTarget(c, 30); }

    const t = c.target;
    const tx = t ? t.pos.x - c.pos.x : 0, tz = t ? t.pos.z - c.pos.z : 0;
    const tdist = Math.hypot(tx, tz);
    const tyaw = Math.atan2(tx, tz);
    const reach = c.radius + 1.1 + def.size * 0.35;

    switch (c.state) {
      case 'idle':
        if (c.timer <= 0) { c.state = 'wander'; c.timer = 2 + c.seed * 4; c.yaw += (hash2(c.cid, Math.floor(this.time), 3) - 0.5) * 2.5; }
        break;
      case 'wander': {
        want = def.speed * 0.32; dir = c.yaw;
        if (c.pos.distanceTo(c.home) > 18) dir = Math.atan2(c.home.x - c.pos.x, c.home.z - c.pos.z);
        if (c.timer <= 0) { c.state = 'idle'; c.timer = 1.5 + c.seed * 3; }
        break;
      }
      case 'flee':
        if (t) { want = def.speed * 1.25; dir = tyaw + Math.PI; }
        if (!t || tdist > 26 || c.timer <= -6) { c.state = 'wander'; c.timer = 2; c.lastHit = null; }
        break;
      case 'return':
        want = def.speed * 0.7; dir = Math.atan2(c.home.x - c.pos.x, c.home.z - c.pos.z);
        if (c.pos.distanceTo(c.home) < 4) { c.state = 'idle'; c.timer = 1; c.aggro = false; c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.5); }
        break;
      case 'chase': {
        if (!t) { c.state = 'return'; break; }
        if (c.pos.distanceTo(c.home) > 70 && !c.summoned) { c.state = 'return'; c.target = null; c.aggro = false; break; }
        dir = tyaw;
        const k = def.attack;
        if (k === 'ranged') {
          want = tdist < 8 ? -def.speed * 0.6 : tdist > 15 ? def.speed : 0;
          if (tdist < 20 && c.cooldown <= 0) this.beginWindup(c, 0.6);
        } else if (k === 'charge' && tdist > 6 && tdist < 15 && c.cooldown <= 0) {
          this.beginWindup(c, 0.85);
          c.aim.set(Math.sin(tyaw), 0, Math.cos(tyaw));
          this.vfx.decal({ kind: 'line', x: c.pos.x, z: c.pos.z, radius: c.radius + 0.8, length: 17, yaw: tyaw, color: 0xff3a2a, life: 0.95, fill: 0.85 });
        } else if (k === 'leap' && tdist > 3.5 && tdist < 10 && c.cooldown <= 0) {
          this.beginWindup(c, 0.4);
          c.aim.set(t.pos.x, 0, t.pos.z);
        } else if (k === 'explode' && tdist < 2.8 && c.cooldown <= 0) {
          this.beginWindup(c, 1.1);
          this.vfx.decal({ kind: 'circle', x: c.pos.x, z: c.pos.z, radius: 4, color: 0xff3a2a, life: 1.15, fill: 1.1 });
        } else if (tdist < reach && c.cooldown <= 0) {
          this.beginWindup(c, 0.45 + def.size * 0.08);
          if (def.size >= 1.6) this.vfx.decal({ kind: 'cone', x: c.pos.x, z: c.pos.z, radius: reach + 1.2, yaw: tyaw, angle: 0.8, color: 0xff3a2a, life: c.timer + 0.1, fill: c.timer });
        } else want = tdist > reach * 0.8 ? def.speed : 0;
        break;
      }
      case 'windup': {
        dir = t && def.attack !== 'charge' && def.attack !== 'leap' ? tyaw : c.yaw;
        c.atk = Math.min(0.35, c.atk + dt * 0.6); // ramassé, prêt à frapper
        if (def.attack === 'explode') { c.hurt = (Math.sin(this.time * 30) > 0 ? 0.5 : 0); }
        if (def.attack === 'ranged' && this.frame % 3 === 0) {
          _v.set(c.pos.x + Math.sin(c.yaw) * c.radius, c.pos.y + c.height * 0.75, c.pos.z + Math.cos(c.yaw) * c.radius);
          this.vfx.emit({ count: 2, pos: _v, speed: [1.2, 1.8], life: [0.3, 0.35], size: [0.2, 0.05], color: new THREE.Color(def.colors[2]), intensity: 2.5, inward: true });
        }
        if (c.timer <= 0) this.release(c);
        break;
      }
      case 'strike':
        c.atk = Math.min(1, c.atk + dt * 4);
        if (!c.struck && c.atk > 0.5) {
          c.struck = true;
          const hits = this.combat.inCone(_v.copy(c.pos).setY(c.pos.y + c.height * 0.5), c.yaw, reach + 0.7, 0.95, 'player');
          for (const h of [...hits]) this.hooks.hitPlayer(h, this.hitOf(c, 1, 4), c);
        }
        if (c.atk >= 1) { c.state = 'recover'; c.timer = 0.5; }
        break;
      case 'charge': {
        want = def.speed * 3.2; dir = Math.atan2(c.aim.x, c.aim.z);
        c.atk = 0.5;
        if (this.frame % 2 === 0) this.vfx.dust(c.pos, 0xb8a888, 0.6);
        if (!c.struck) {
          const hits = this.combat.inSphere(_v.copy(c.pos).setY(c.pos.y + c.height * 0.5), c.radius + 0.6, 'player');
          if (hits.length) { c.struck = true; for (const h of [...hits]) this.hooks.hitPlayer(h, this.hitOf(c, 1.4, 11, 4), c); }
        }
        if (c.timer <= 0) { c.state = 'recover'; c.timer = 0.9; c.vel.multiplyScalar(0.3); }
        break;
      }
      case 'leap': {
        const k = 1 - c.timer / 0.6;
        c.pos.x = c.leapFrom.x + (c.aim.x - c.leapFrom.x) * k;
        c.pos.z = c.leapFrom.z + (c.aim.z - c.leapFrom.z) * k;
        c.pos.y = THREE.MathUtils.lerp(c.leapFrom.y, ground, k) + Math.sin(k * Math.PI) * 3.2;
        c.atk = 0.3 + k * 0.6;
        if (c.timer <= 0) {
          const hits = this.combat.inSphere(_v.copy(c.pos).setY(ground + 0.5), 2.2, 'player');
          for (const h of [...hits]) this.hooks.hitPlayer(h, this.hitOf(c, 1.2, 6, 3), c);
          this.vfx.dust(c.pos, 0xb8a888, 1.5);
          c.state = 'recover'; c.timer = 0.6;
        }
        this.updateBatchYaw(c, dt, Math.atan2(c.aim.x - c.leapFrom.x, c.aim.z - c.leapFrom.z));
        return;
      }
      case 'recover':
        c.atk = Math.max(0, c.atk - dt * 3);
        if (c.timer <= 0) { c.state = t ? 'chase' : 'idle'; c.atk = 0; }
        break;
    }
    if (c.state !== 'windup' && c.state !== 'strike' && c.state !== 'charge' && c.state !== 'recover') c.atk = Math.max(0, c.atk - dt * 3);
    this.integrate(c, dt, ground, want * sf, dir);
  }

  private beginWindup(c: Creature, time: number): void {
    c.state = 'windup';
    c.timer = time;
    c.struck = false;
  }

  private release(c: Creature): void {
    const def = c.def, t = c.target;
    c.struck = false;
    switch (def.attack) {
      case 'melee': c.state = 'strike'; c.atk = 0.35; c.cooldown = 1.2 + c.seed * 0.4; break;
      case 'charge': c.state = 'charge'; c.timer = 0.6; c.cooldown = 3.5; break;
      case 'leap': {
        c.state = 'leap'; c.timer = 0.6; c.cooldown = 2.8;
        c.leapFrom.copy(c.pos);
        this.vfx.decal({ kind: 'circle', x: c.aim.x, z: c.aim.z, radius: 2.2, color: 0xff3a2a, life: 0.65, fill: 0.6 });
        break;
      }
      case 'explode': {
        const p = _w.copy(c.pos).setY(c.pos.y + 0.6);
        const hits = this.combat.inSphere(p, 4, 'player');
        for (const h of [...hits]) this.hooks.hitPlayer(h, this.hitOf(c, 2, 10, 5), c);
        const col = new THREE.Color(def.colors[2]);
        this.vfx.impact(p, col.getHex(), 2.4, { ring: true });
        this.vfx.emit({ count: 14, pos: p, spread: 1, speed: [1, 3], life: [1, 1.8], size: [1.2, 3.2], color: def.element === 'toxic' ? 0x8ac84a : 0x6a5a50, drag: 1.2, gravity: -0.4 }, 'smoke');
        const h: Hit = { amount: c.hp, element: 'phys', source: 'env', from: c.pos };
        c.receive(h);
        this.hooks.onKilled(c, c.lastHit && c.lastHit !== h ? c.lastHit : h);
        break;
      }
      case 'ranged': {
        c.state = 'recover'; c.timer = 0.4; c.cooldown = 1.8 + c.seed;
        if (!t) break;
        const from = new THREE.Vector3(c.pos.x + Math.sin(c.yaw) * c.radius, c.pos.y + c.height * 0.75, c.pos.z + Math.cos(c.yaw) * c.radius);
        const speed = 17;
        const tt = from.distanceTo(t.pos) / speed;
        const aimP = _w.copy(t.pos).setY(t.pos.y + t.height * 0.5);
        const vel = aimP.sub(from).multiplyScalar(1 / Math.max(0.05, tt)).clampLength(0, speed);
        const col = new THREE.Color(def.colors[2]).getHex();
        const orb = new THREE.Mesh(ORB_GEO, this.vfx.glowMat(col, 3));
        orb.scale.setScalar(0.32 + def.size * 0.1);
        orb.position.copy(from);
        this.vfx.root.add(orb);
        this.projectiles.spawn({
          pos: from, vel: vel.clone(), gravity: 0, radius: 0.35, team: 'player', life: 3, splash: 0, pierce: false, obj: orb,
          hit: this.hitOf(c, 1, 3), homing: null,
          onTick: (p) => { if ((this.frame & 1) === 0) this.vfx.emit({ count: 1, pos: p.pos, speed: [0.1, 0.4], life: [0.25, 0.4], size: [0.35, 0.05], color: col, intensity: 2.2 }); },
          onImpact: (p) => this.vfx.impact(p.pos, col, 0.8),
        });
        break;
      }
    }
  }

  hitOf(c: Creature, mult: number, knock: number, lift = 1): Hit {
    const el = c.def.element;
    const status = el === 'fire' ? 'burn' : el === 'ice' ? 'slow' : el === 'storm' ? 'shock' : el === 'toxic' ? 'burn' : undefined;
    return { amount: c.dmg * mult, element: el === 'none' ? 'phys' : el, source: 'enemy', from: c.pos.clone(), knock, lift, status: c.seed > 0.6 ? status : undefined, statusTime: 2 };
  }

  private integrate(c: Creature, dt: number, ground: number, want: number, dir: number): void {
    const def = c.def;
    this.updateBatchYaw(c, dt, dir);
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const accel = def.body === 'golem' ? 6 : 12;
    const tvx = fx * want, tvz = fz * want;
    c.vel.x += (tvx - c.vel.x) * Math.min(1, dt * accel);
    c.vel.z += (tvz - c.vel.z) * Math.min(1, dt * accel);
    // pente trop raide : on glisse et on tourne
    c.pos.x += c.vel.x * dt;
    c.pos.z += c.vel.z * dt;
    if (def.flying && c.state !== 'dying') {
      const targetY = ground + (c.state === 'strike' || c.state === 'windup' ? 1.2 : 3.5 + Math.sin(this.time * 0.7 + c.seed * 9) * 1.2);
      c.pos.y += (targetY - c.pos.y) * Math.min(1, dt * 2.5);
      c.vel.y = 0;
      c.fly = THREE.MathUtils.damp(c.fly, c.pos.y - ground > 1 ? 1 : 0, 4, dt);
    } else {
      c.vel.y -= 26 * dt;
      c.pos.y += c.vel.y * dt;
      if (c.pos.y <= ground) { c.pos.y = ground; c.vel.y = 0; }
    }
    if (c.lod === 0 && !def.flying) {
      const r = this.world.collision.resolve(c.pos, c.radius, c.height, (x, z) => this.world.heightAt(x, z));
      if (r.hit && c.state === 'wander') c.yaw += 1.2;
    }
    const sp = Math.hypot(c.vel.x, c.vel.z);
    c.phase += sp * dt * (def.body === 'golem' ? 2.2 : def.body === 'insect' || def.body === 'crab' ? 5.5 : 3.6) / Math.max(0.5, def.size);
    c.move = THREE.MathUtils.damp(c.move, Math.min(1, sp / Math.max(1, def.speed * 0.5)), 8, dt);
  }

  private updateBatchYaw(c: Creature, dt: number, target: number): void {
    let d = target - c.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = c.state === 'charge' ? 1.5 : c.def.body === 'golem' ? 3 : 7;
    c.yaw += d * Math.min(1, dt * turn);
  }

  private render(camPos: THREE.Vector3): void {
    const t = this.time;
    for (const b of this.batches.values()) {
      b.material.userData.uniforms.uTime.value = t;
      let n = 0;
      const A = b.anim.array as Float32Array, S = b.stateAttr.array as Float32Array;
      for (const c of b.members) {
        // pas de rendu des créatures lointaines hors du champ (au-delà de 140 m)
        if (c.pos.distanceToSquared(camPos) > 140 * 140) continue;
        const ground = this.world.heightAt(c.pos.x, c.pos.z);
        // inclinaison selon la pente pour les quadrupèdes
        _q.setFromAxisAngle(_up, c.yaw);
        if (!c.def.flying && (c.def.body === 'quad' || c.def.body === 'crab' || c.def.body === 'insect' || c.def.body === 'serpent')) {
          this.world.terrain.normalAt(c.pos.x, c.pos.z, _w);
          { _q2.setFromUnitVectors(_up, _w.lerp(_up, 0.5).normalize()); _q.premultiply(_q2); }
        }
        _s.setScalar(c.def.size);
        _v.copy(c.pos);
        if (c.def.flying && c.state === 'dying') _v.y = Math.max(ground, c.pos.y - c.deadT * c.deadT * 8);
        _m.compose(_v, _q, _s);
        b.mesh.setMatrixAt(n, _m);
        const st = c.status;
        const sid = st.freeze > 0 ? STATUS_ID.freeze : st.burn > 0 ? STATUS_ID.burn : st.shock > 0 ? STATUS_ID.shock : st.slow > 0 ? STATUS_ID.slow : 0;
        A[n * 4] = c.phase; A[n * 4 + 1] = c.move; A[n * 4 + 2] = c.atk; A[n * 4 + 3] = c.hurt;
        S[n * 4] = c.state === 'dying' ? Math.min(1, c.deadT * 1.6) : 0; S[n * 4 + 1] = sid; S[n * 4 + 2] = c.seed; S[n * 4 + 3] = c.fly;
        n++;
      }
      b.mesh.count = n;
      b.mesh.instanceMatrix.needsUpdate = true;
      b.anim.needsUpdate = true;
      b.stateAttr.needsUpdate = true;
      b.mesh.visible = n > 0;
    }
  }

  setShadows(on: boolean): void { for (const b of this.batches.values()) b.mesh.castShadow = on; }

  dispose(): void {
    this.clear();
    for (const b of this.batches.values()) b.dispose();
    this.batches.clear();
  }
}

const ORB_GEO = new THREE.IcosahedronGeometry(1, 1);
