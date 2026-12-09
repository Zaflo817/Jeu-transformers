// Boss : arène, présentation, phases, attaques télégraphiées au sol (zones rouges lisibles), réinitialisation.
import * as THREE from 'three';
import { BOSSES, CREATURES, type BossAttack, type BossDef, type CreatureDef } from '../../data/creatures';
import { applyStatus, newCid, newStatus, speedFactor, tickStatus, type Combatant, type Hit, type StatusState } from '../../game/combat';
import type { GameCtx } from '../../game/ctx';
import { creatureGeometry } from '../creatures/models';
import { createCreatureDepthMaterial, createCreatureMaterial } from '../creatures/material';

const DANGER = 0xff3a2a;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const ORB = new THREE.IcosahedronGeometry(1, 2);
const BEAM = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);

type BState = 'dormant' | 'intro' | 'idle' | 'chase' | 'telegraph' | 'execute' | 'recover' | 'enrage' | 'dying' | 'dead';

export class Boss implements Combatant {
  readonly cid = newCid();
  team: 'enemy' = 'enemy';
  pos = new THREE.Vector3();
  yaw = 0;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  dead = false;
  element: BossDef['element'];
  status: StatusState = newStatus();
  state: BState = 'dormant';
  phase = 1;
  private timer = 0;
  private atk: BossAttack | null = null;
  private lastAtk = '';
  private cds: Record<string, number> = {};
  private target: Combatant | null = null;
  private aim = new THREE.Vector3();
  private chargeDir = new THREE.Vector3();
  private struck = false;
  private anim = { phase: 0, move: 0, atk: 0, hurt: 0 };
  private mesh: THREE.InstancedMesh;
  private attrA: THREE.InstancedBufferAttribute;
  private attrS: THREE.InstancedBufferAttribute;
  private mat: ReturnType<typeof createCreatureMaterial>;
  private beam: THREE.Group | null = null;
  private pending: { at: number; fn: () => void }[] = [];
  private t = 0;
  readonly center: THREE.Vector3;
  deadT = 0;

  constructor(readonly def: BossDef, private ctx: GameCtx, cx: number, cz: number, readonly arenaR = 42) {
    this.center = new THREE.Vector3(cx, ctx.world.heightAt(cx, cz), cz);
    this.pos.copy(this.center);
    this.maxHp = this.hp = def.hp;
    this.radius = def.size * (def.body === 'serpent' ? 0.4 : 0.55);
    this.height = def.size * (def.body === 'golem' ? 2.2 : def.body === 'biped' ? 1.9 : 1.2);
    this.element = def.element;
    const g = creatureGeometry(def as unknown as CreatureDef, true).clone();
    this.attrA = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    this.attrS = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
    g.setAttribute('aAnim', this.attrA); g.setAttribute('aState', this.attrS);
    this.mat = createCreatureMaterial(def.body);
    this.mesh = new THREE.InstancedMesh(g, this.mat, 1);
    this.mesh.customDepthMaterial = createCreatureDepthMaterial(this.mat.userData.uniforms);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    ctx.vfx.root.add(this.mesh);
    this.writeInstance();
  }

  get name(): string { return this.def.name; }
  get title(): string { return this.def.title; }

  receive(h: Hit): number {
    if (this.dead || this.state === 'dormant' || this.state === 'intro' || this.state === 'enrage') return 0;
    const n = Math.max(1, Math.round(h.amount));
    this.hp -= n;
    this.anim.hurt = 1;
    if (h.status && h.status !== 'stun') applyStatus(this.status, h.status, (h.statusTime ?? 2) * 0.35, 0);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.state = 'dying'; this.deadT = 0; this.onDeath(); }
    else this.checkPhase();
    return n;
  }

  private checkPhase(): void {
    const r = this.hp / this.maxHp;
    const next = this.def.phases >= 3 ? (r < 0.33 ? 3 : r < 0.66 ? 2 : 1) : r < 0.5 ? 2 : 1;
    if (next > this.phase) {
      this.phase = next;
      this.state = 'enrage';
      this.timer = 1.6;
      this.atk = null;
      this.ctx.bus.emit('bossPhase', { id: this.def.id, phase: next });
      this.ctx.bus.emit('toast', { text: `${this.def.name} entre en rage !`, kind: 'warn' });
      this.pending.length = 0;
    }
  }

  /** Accélération selon la phase. */
  private get pace(): number { return 1 + (this.phase - 1) * 0.22; }

  update(dt: number, targets: Combatant[]): void {
    const ctx = this.ctx;
    this.t += dt;
    this.mat.userData.uniforms.uTime.value = this.t;
    this.anim.hurt = Math.max(0, this.anim.hurt - dt * 5);
    for (const k in this.cds) this.cds[k] -= dt * this.pace;
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.t >= this.pending[i].at) { const p = this.pending[i]; this.pending.splice(i, 1); p.fn(); }
    const dot = tickStatus(this.status, dt, this.maxHp * 0.05);
    if (dot > 0 && !this.dead) { this.hp -= dot; if (this.hp <= 0) { this.hp = 1; } }

    // cible : joueur le plus proche dans l'arène
    let best: Combatant | null = null, bd = Infinity;
    for (const t of targets) { if (t.dead) continue; const d = t.pos.distanceTo(this.center); if (d < this.arenaR && d < bd) { bd = d; best = t; } }
    this.target = best;

    switch (this.state) {
      case 'dormant':
        this.anim.move = 0;
        if (best) { this.state = 'intro'; this.timer = 2.4; this.intro(); }
        break;
      case 'intro':
        this.timer -= dt;
        this.faceTarget(dt, 3);
        this.anim.atk = Math.sin(Math.min(1, (2.4 - this.timer) / 1.2) * Math.PI) * 0.6;
        if (this.timer <= 0) { this.state = 'idle'; this.timer = 0.6; }
        break;
      case 'dying':
        this.deadT += dt;
        if ((this.t * 8 | 0) !== ((this.t - dt) * 8 | 0)) ctx.vfx.impact(_v.set(this.pos.x + (Math.random() - 0.5) * this.radius * 3, this.pos.y + Math.random() * this.height, this.pos.z + (Math.random() - 0.5) * this.radius * 3), new THREE.Color(this.def.colors[2]).getHex(), 1.2);
        if (this.deadT > 2.6) { this.state = 'dead'; this.finalBurst(); }
        break;
      case 'dead': break;
      case 'enrage':
        this.timer -= dt;
        this.anim.atk = 0.5 + Math.sin(this.t * 20) * 0.1;
        if ((this.t * 10 | 0) !== ((this.t - dt) * 10 | 0)) ctx.vfx.emit({ count: 8, pos: _v.copy(this.pos).setY(this.pos.y + this.height * 0.6), spread: this.radius, speed: [3, 8], life: [0.3, 0.6], size: [0.4, 0.05], color: new THREE.Color(this.def.colors[2]), intensity: 3, stretch: 0.05 });
        if (this.timer <= 0) {
          // onde de rage qui repousse
          ctx.vfx.decal({ kind: 'ring', x: this.pos.x, z: this.pos.z, radius: 14, color: new THREE.Color(this.def.colors[2]).getHex(), life: 0.6 });
          for (const t of [...ctx.combat.inSphere(_v.copy(this.pos).setY(this.pos.y + 1), 9, 'player')]) ctx.deal(t, this.hit(0.4, 14, 5));
          ctx.rp.shockwave(_v, 1, 0.6);
          ctx.shake(0.5, 2);
          this.state = 'idle'; this.timer = 0.4;
        }
        break;
      default:
        if (!best) {
          // plus personne dans l'arène : le boss se régénère et revient au centre
          this.resetFight(dt);
          break;
        }
        this.fight(dt);
    }
    this.writeInstance();
  }

  private resetFight(dt: number): void {
    const d = Math.hypot(this.center.x - this.pos.x, this.center.z - this.pos.z);
    if (d > 2) { this.moveToward(this.center, 6, dt); }
    else { this.anim.move = 0; }
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25 * dt);
    if (this.hp >= this.maxHp && d <= 2 && this.state !== 'dormant') {
      this.state = 'dormant'; this.phase = 1;
      this.pending.length = 0;
      this.ctx.bus.emit('bossLeft', { id: this.def.id });
    }
  }

  private fight(dt: number): void {
    const t = this.target!;
    const ctx = this.ctx;
    const sf = speedFactor(this.status) || 0.25;
    switch (this.state) {
      case 'idle':
      case 'chase': {
        this.timer -= dt;
        const d = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
        if (d > this.radius + 5) this.moveToward(t.pos, (4.5 + this.phase) * sf, dt);
        else { this.anim.move = THREE.MathUtils.damp(this.anim.move, 0, 6, dt); this.faceTarget(dt, 4); }
        if (this.timer <= 0) this.pickAttack(d);
        break;
      }
      case 'telegraph':
        this.timer -= dt;
        this.anim.atk = Math.min(0.4, this.anim.atk + dt);
        if (this.atk!.kind !== 'charge') this.faceTarget(dt, 2);
        if (this.timer <= 0) this.execute();
        break;
      case 'execute': {
        this.timer -= dt;
        this.anim.atk = Math.min(1, this.anim.atk + dt * 3);
        if (this.atk?.kind === 'charge') {
          const sp = 26 * sf;
          this.pos.addScaledVector(this.chargeDir, sp * dt);
          this.pos.y = ctx.world.groundOrWater(this.pos.x, this.pos.z);
          this.anim.phase += sp * dt * 0.6;
          this.anim.move = 1;
          if ((this.t * 20 | 0) % 2 === 0) ctx.vfx.dust(this.pos, 0xa89878, 1.5);
          if (!this.struck) {
            const hits = ctx.combat.inSphere(_v.copy(this.pos).setY(this.pos.y + 1), this.radius + 1.2, 'player');
            if (hits.length) { this.struck = true; for (const h of [...hits]) ctx.deal(h, this.hit(this.atk.dmg / this.def.dmg, 16, 6)); ctx.shake(0.5, 2); }
          }
          // ne sort pas de l'arène
          if (this.pos.distanceTo(this.center) > this.arenaR - 4) this.timer = 0;
        }
        if (this.timer <= 0) { this.state = 'recover'; this.timer = (1.2 - this.phase * 0.2) + 0.3; this.removeBeam(); }
        break;
      }
      case 'recover':
        this.timer -= dt;
        this.anim.atk = Math.max(0, this.anim.atk - dt * 2);
        this.anim.move = THREE.MathUtils.damp(this.anim.move, 0, 6, dt);
        if (this.timer <= 0) { this.state = 'chase'; this.timer = 0.4 + Math.random() * 0.6 / this.pace; }
        break;
    }
  }

  private pickAttack(dist: number): void {
    const list = this.def.attacks.filter((a) => (this.cds[a.id] ?? 0) <= 0 && a.id !== this.lastAtk);
    if (!list.length) { this.timer = 0.3; return; }
    // préférence : attaques de contact si proche, à distance sinon
    let best = list[0], bs = -Infinity;
    for (const a of list) {
      const close = a.kind === 'slam' || a.kind === 'nova';
      const s = Math.random() + (close && dist < 10 ? 0.8 : 0) + (!close && dist >= 10 ? 0.6 : 0) + (a.kind === 'summon' && this.phase > 1 ? 0.4 : 0);
      if (s > bs) { bs = s; best = a; }
    }
    this.atk = best;
    this.lastAtk = best.id;
    this.cds[best.id] = best.cooldown;
    this.state = 'telegraph';
    this.timer = best.telegraph / Math.sqrt(this.pace);
    this.struck = false;
    this.telegraph(best);
  }

  private telegraph(a: BossAttack): void {
    const ctx = this.ctx, t = this.target!;
    const tl = this.timer;
    const col = new THREE.Color(this.def.colors[2]).getHex();
    ctx.bus.emit('sfx', { id: 'boss_warn', pos: this.pos });
    switch (a.kind) {
      case 'slam':
        this.aim.copy(t.pos);
        ctx.vfx.decal({ kind: 'circle', x: this.aim.x, z: this.aim.z, radius: a.radius, color: DANGER, life: tl + 0.15, fill: tl });
        break;
      case 'nova':
        this.aim.copy(this.pos);
        ctx.vfx.decal({ kind: 'circle', x: this.pos.x, z: this.pos.z, radius: a.radius, color: DANGER, life: tl + 0.15, fill: tl });
        ctx.vfx.emit({ count: 40, pos: _v.copy(this.pos).setY(this.pos.y + this.height * 0.5), speed: [a.radius * 0.6, a.radius], life: [tl * 0.8, tl], size: [0.35, 0.06], color: col, intensity: 2.5, inward: true });
        break;
      case 'charge': {
        const yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
        this.yaw = yaw;
        this.chargeDir.set(Math.sin(yaw), 0, Math.cos(yaw));
        ctx.vfx.decal({ kind: 'line', x: this.pos.x, z: this.pos.z, radius: this.radius + 1.2, length: 30, yaw, color: DANGER, life: tl + 0.2, fill: tl });
        break;
      }
      case 'beam': {
        const yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
        this.yaw = yaw;
        this.aim.set(Math.sin(yaw), 0, Math.cos(yaw));
        ctx.vfx.decal({ kind: 'line', x: this.pos.x, z: this.pos.z, radius: a.radius, length: 42, yaw, color: DANGER, life: tl + 0.7, fill: tl });
        break;
      }
      case 'volley': {
        const n = 5 + this.phase * 2;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + Math.random(), r = i === 0 ? 0 : 2 + Math.random() * 6;
          const x = t.pos.x + Math.cos(ang) * r, z = t.pos.z + Math.sin(ang) * r;
          this.launchOrb(x, z, a, tl + 0.2 + i * 0.06, col);
        }
        break;
      }
      case 'rain': {
        const n = 5 + this.phase * 2;
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2, r = i === 0 ? 0 : Math.random() * 10;
          const x = t.pos.x + Math.cos(ang) * r, z = t.pos.z + Math.sin(ang) * r;
          const delay = tl + i * 0.22;
          ctx.vfx.decal({ kind: 'circle', x, z, radius: a.radius, color: DANGER, life: delay + 0.1, fill: delay });
          this.pending.push({ at: this.t + delay, fn: () => this.rainImpact(x, z, a, col) });
        }
        break;
      }
      case 'summon':
        ctx.vfx.decal({ kind: 'sigil', x: this.pos.x, z: this.pos.z, radius: 6, color: col, life: tl + 0.4 });
        break;
    }
  }

  private execute(): void {
    const a = this.atk!, ctx = this.ctx;
    this.state = 'execute';
    this.timer = 0.5;
    const col = new THREE.Color(this.def.colors[2]).getHex();
    switch (a.kind) {
      case 'slam':
      case 'nova': {
        const p = _v.copy(this.aim); p.y = ctx.world.heightAt(p.x, p.z) + 0.3;
        if (a.kind === 'slam') { this.pos.lerp(_w.copy(this.aim).setY(this.pos.y), 0.5); this.pos.y = ctx.world.groundOrWater(this.pos.x, this.pos.z); }
        ctx.vfx.decal({ kind: 'ring', x: p.x, z: p.z, radius: a.radius * 1.3, color: col, life: 0.5 });
        ctx.vfx.decal({ kind: 'crack', x: p.x, z: p.z, radius: 1.5, length: a.radius * 1.6, yaw: Math.random() * 6, color: col, life: 3, fill: 0.2 });
        ctx.vfx.dust(p, 0xa89878, 2.5);
        ctx.vfx.impact(p, col, 2, { ring: false });
        for (const t of [...ctx.combat.inSphere(_w.copy(p).setY(p.y + 1), a.radius, 'player')]) ctx.deal(t, this.hit(a.dmg / this.def.dmg, 9, 5));
        ctx.rp.shockwave(p, 1, 0.5);
        ctx.shake(a.kind === 'nova' ? 0.6 : 0.45, 2);
        break;
      }
      case 'charge':
        this.timer = 30 / 26;
        ctx.cam.kickFov(4);
        break;
      case 'beam': {
        this.timer = 0.7;
        const g = new THREE.Group();
        const core = new THREE.Mesh(BEAM, ctx.vfx.glowMat(0xffffff, 3.5)); core.scale.set(a.radius * 0.25, a.radius * 0.25, 42);
        const shell = new THREE.Mesh(BEAM, ctx.vfx.glowMat(col, 1.6)); shell.scale.set(a.radius * 0.6, a.radius * 0.6, 42);
        g.add(core, shell);
        g.position.copy(this.pos).setY(this.pos.y + this.height * 0.55);
        g.lookAt(_w.copy(g.position).add(this.aim));
        ctx.vfx.root.add(g);
        this.beam = g;
        const start = _w.copy(this.pos);
        for (const t of [...ctx.combat.inLine(start, Math.atan2(this.aim.x, this.aim.z), 42, a.radius * 1.4, 'player')]) ctx.deal(t, this.hit(a.dmg / this.def.dmg, 10, 3));
        ctx.vfx.flashLight(g.position, col, 50, 0.7, 30);
        ctx.rp.shockwave(g.position, 0.6, 0.8);
        ctx.shake(0.4, 3);
        break;
      }
      case 'summon': {
        const pool = CREATURES.filter((c) => c.biomes.includes(this.def.biomes[0] as never) && c.behavior !== 'passive' && !c.aquatic);
        const n = 2 + this.phase;
        for (let i = 0; i < n && pool.length; i++) {
          const def = pool[i % pool.length];
          const ang = (i / n) * Math.PI * 2;
          const c = ctx.creatures.spawn(def, Math.max(1, this.def.level - 6), this.pos.x + Math.cos(ang) * 6, this.pos.z + Math.sin(ang) * 6, Math.random());
          if (c) { c.summoned = true; c.aggro = true; c.home.copy(this.center); ctx.vfx.emit({ count: 20, pos: c.pos, spread: 1, speed: [1, 3], life: [0.4, 0.8], size: [0.4, 0.05], color: col, intensity: 2.5, gravity: -2 }); }
        }
        break;
      }
      case 'volley':
      case 'rain':
        this.timer = 0.4;
        break;
    }
  }

  private launchOrb(x: number, z: number, a: BossAttack, flight: number, col: number): void {
    const ctx = this.ctx;
    const y = ctx.world.heightAt(x, z);
    ctx.vfx.decal({ kind: 'circle', x, z, radius: 2.2, color: DANGER, life: flight + 0.1, fill: flight });
    const from = new THREE.Vector3(this.pos.x, this.pos.y + this.height * 0.8, this.pos.z);
    const g = 20;
    const vel = new THREE.Vector3((x - from.x) / flight, (y - from.y + 0.5 * g * flight * flight) / flight, (z - from.z) / flight);
    const orb = new THREE.Mesh(ORB, ctx.vfx.glowMat(col, 3));
    orb.scale.setScalar(0.55);
    ctx.vfx.root.add(orb);
    ctx.projectiles.spawn({
      pos: from, vel, gravity: g, radius: 0.5, team: 'player', life: flight + 1, splash: 2.2, pierce: false, obj: orb, hit: this.hit(a.dmg / this.def.dmg, 5, 2), homing: null,
      onTick: (p) => ctx.vfx.emit({ count: 1, pos: p.pos, speed: [0.1, 0.4], life: [0.3, 0.5], size: [0.6, 0.08], color: col, intensity: 2.5 }),
      onImpact: (p) => { ctx.vfx.impact(p.pos, col, 1.1, { ring: true }); },
    });
  }

  private rainImpact(x: number, z: number, a: BossAttack, col: number): void {
    const ctx = this.ctx;
    if (this.dead) return;
    const y = ctx.world.heightAt(x, z);
    const p = new THREE.Vector3(x, y + 0.4, z);
    ctx.vfx.bolt(_w.set(x + 2, y + 30, z - 2), p, col, 0.18, 0.9);
    ctx.vfx.impact(p, col, 1.4, { ring: true });
    ctx.vfx.decal({ kind: 'scorch', x, z, radius: a.radius * 0.8, color: col, life: 4 });
    for (const t of [...ctx.combat.inSphere(_w.copy(p).setY(y + 1), a.radius, 'player')]) ctx.deal(t, this.hit(a.dmg / this.def.dmg, 6, 4));
    ctx.shake(0.15, 0);
  }

  private hit(mult: number, knock: number, lift: number): Hit {
    const el = this.def.element;
    return { amount: this.def.dmg * mult * (0.9 + this.phase * 0.1), element: el === 'none' ? 'phys' : el, source: 'enemy', from: this.pos.clone(), knock, lift, status: el === 'fire' || el === 'toxic' ? 'burn' : el === 'ice' ? 'slow' : el === 'storm' ? 'shock' : undefined, statusTime: 2 };
  }

  private moveToward(p: THREE.Vector3, speed: number, dt: number): void {
    const yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    let da = yaw - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += da * Math.min(1, dt * 3);
    this.pos.x += Math.sin(this.yaw) * speed * dt;
    this.pos.z += Math.cos(this.yaw) * speed * dt;
    // reste dans l'arène
    _v.subVectors(this.pos, this.center).setY(0);
    if (_v.length() > this.arenaR - 3) { _v.setLength(this.arenaR - 3); this.pos.x = this.center.x + _v.x; this.pos.z = this.center.z + _v.z; }
    this.pos.y = this.ctx.world.groundOrWater(this.pos.x, this.pos.z);
    this.anim.phase += speed * dt * 0.8 / Math.max(1, this.def.size * 0.5);
    this.anim.move = THREE.MathUtils.damp(this.anim.move, 1, 6, dt);
  }

  private faceTarget(dt: number, k: number): void {
    if (!this.target) return;
    const yaw = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
    let da = yaw - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
    this.yaw += da * Math.min(1, dt * k);
  }

  private intro(): void {
    const ctx = this.ctx;
    const col = new THREE.Color(this.def.colors[2]).getHex();
    ctx.bus.emit('bossStart', { id: this.def.id });
    ctx.vfx.decal({ kind: 'ring', x: this.pos.x, z: this.pos.z, radius: 20, color: col, life: 1 });
    ctx.vfx.emit({ count: 60, pos: _v.copy(this.pos).setY(this.pos.y + this.height * 0.5), speed: [4, 12], life: [0.5, 1], size: [0.5, 0.06], color: col, intensity: 3, drag: 2 });
    ctx.rp.shockwave(_v, 1.2, 0.6);
    ctx.shake(0.6, 3);
    ctx.bus.emit('sfx', { id: 'boss_roar', pos: this.pos });
  }

  private onDeath(): void {
    const ctx = this.ctx;
    this.pending.length = 0;
    this.removeBeam();
    ctx.hitstop(0.25);
    ctx.shake(0.8, 4);
    ctx.bus.emit('sfx', { id: 'boss_death', pos: this.pos });
  }

  private finalBurst(): void {
    const ctx = this.ctx;
    const col = new THREE.Color(this.def.colors[2]).getHex();
    const p = _v.copy(this.pos).setY(this.pos.y + this.height * 0.5);
    ctx.vfx.impact(p, col, 3, { ring: true });
    ctx.vfx.emit({ count: 120, pos: p, spread: this.radius, speed: [6, 20], life: [0.6, 1.4], size: [0.4, 0.05], color: 0xffffff, intensity: 3, drag: 2, stretch: 0.04 });
    ctx.vfx.emit({ count: 30, pos: p, spread: this.radius * 2, speed: [1, 4], life: [1.5, 2.6], size: [3, 7], color: 0x3a3438, drag: 1, gravity: -0.8 }, 'smoke');
    ctx.vfx.flashLight(p, col, 80, 1.2, 50);
    ctx.rp.shockwave(p, 1.5, 1);
    ctx.rp.flash(0xffffff, 0.5);
    this.mesh.visible = false;
    ctx.bus.emit('bossDefeated', { id: this.def.id });
  }

  private removeBeam(): void { if (this.beam) { this.ctx.vfx.root.remove(this.beam); this.beam = null; } }

  private writeInstance(): void {
    _q.setFromAxisAngle(UP, this.yaw);
    _s.setScalar(this.def.size);
    _m.compose(this.pos, _q, _s);
    this.mesh.setMatrixAt(0, _m);
    this.mesh.instanceMatrix.needsUpdate = true;
    const A = this.attrA.array as Float32Array, S = this.attrS.array as Float32Array;
    A[0] = this.anim.phase; A[1] = this.anim.move; A[2] = this.anim.atk; A[3] = this.anim.hurt;
    const st = this.status;
    S[0] = this.state === 'dying' || this.state === 'dead' ? Math.min(1, this.deadT * 0.6) : 0;
    S[1] = st.freeze > 0 ? 2 : st.burn > 0 ? 1 : st.shock > 0 ? 3 : st.slow > 0 ? 5 : 0;
    S[2] = 0.3; S[3] = 0;
    this.attrA.needsUpdate = true;
    this.attrS.needsUpdate = true;
  }

  dispose(): void {
    this.removeBeam();
    this.ctx.vfx.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
    (this.mesh.customDepthMaterial as THREE.Material).dispose();
    this.ctx.combat.remove(this);
  }
}

/** Gère l'apparition des boss près de leur arène. */
export class BossManager {
  readonly active = new Map<string, Boss>();
  constructor(private ctx: GameCtx, private isDefeated: (id: string) => boolean) {}

  /** Boss actuellement engagé (pour la barre de vie). */
  get engaged(): Boss | null {
    for (const b of this.active.values()) if (b.state !== 'dormant' && b.state !== 'dead') return b;
    return null;
  }

  update(dt: number, focus: THREE.Vector3, targets: Combatant[]): void {
    for (const def of BOSSES) {
      const poi = this.ctx.world.gen.pois.find((p) => p.id === def.arena);
      if (!poi) continue;
      const d = Math.hypot(poi.x - focus.x, poi.z - focus.z);
      let b = this.active.get(def.id);
      if (!b && d < 160 && !this.isDefeated(def.id)) {
        b = new Boss(def, this.ctx, poi.x, poi.z, def.id === 'vorax' ? 55 : 42);
        this.active.set(def.id, b);
        this.ctx.combat.add(b);
      }
      if (b && (d > 220 || (b.state === 'dead' && b.deadT > 0))) {
        if (d > 220 || b.state === 'dead') { if (b.state === 'dead' || d > 220) { b.dispose(); this.active.delete(def.id); continue; } }
      }
      b?.update(dt, targets);
    }
  }

  clear(): void { for (const b of this.active.values()) b.dispose(); this.active.clear(); }
}
