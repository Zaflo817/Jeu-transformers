import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { CombatWorld, Projectiles, computeDamage, elementFactor, applyStatus, newStatus, tickStatus, speedFactor, newCid, type Combatant, type Hit } from '../src/game/combat';

function dummy(x: number, z: number, team: 'player' | 'enemy' = 'enemy'): Combatant & { got: number } {
  return {
    cid: newCid(), team, pos: new THREE.Vector3(x, 0, z), radius: 0.5, height: 1.5, hp: 100, maxHp: 100, dead: false, element: 'none', got: 0,
    receive(h: Hit) { this.got += h.amount; this.hp -= h.amount; if (this.hp <= 0) this.dead = true; return h.amount; },
  };
}
const hit = (amount: number): Hit => ({ amount, element: 'phys', source: 'melee', from: new THREE.Vector3() });

describe('combat', () => {
  it('faiblesses élémentaires et armure', () => {
    expect(elementFactor('fire', 'ice')).toBeGreaterThan(1);
    expect(elementFactor('fire', 'fire')).toBeLessThan(1);
    expect(computeDamage(100, 'phys', 'none', 0.5, false)).toBe(50);
    expect(computeDamage(100, 'phys', 'none', 5, false)).toBe(25); // armure plafonnée à 75 %
    expect(computeDamage(0.1, 'phys', 'none', 0, false)).toBe(1);
  });
  it('cône : devant oui, derrière non', () => {
    const w = new CombatWorld();
    const front = dummy(0, 2), back = dummy(0, -2);
    w.add(front); w.add(back);
    const got = w.inCone(new THREE.Vector3(0, 0.5, 0), 0, 3, 0.8, 'enemy');
    expect(got).toContain(front);
    expect(got).not.toContain(back);
  });
  it('couloir et équipe filtrée', () => {
    const w = new CombatWorld();
    const a = dummy(0.3, 6), b = dummy(3, 6), ally = dummy(0, 4, 'player');
    w.add(a); w.add(b); w.add(ally);
    const got = w.inLine(new THREE.Vector3(), 0, 10, 2, 'enemy');
    expect(got).toEqual([a]);
  });
  it('un projectile rapide ne traverse pas sa cible', () => {
    const w = new CombatWorld();
    const t = dummy(0, 10);
    w.add(t);
    const pr = new Projectiles(w, () => -100, (c, h) => c.receive(h));
    pr.spawn({ pos: new THREE.Vector3(0, 0.8, 0), vel: new THREE.Vector3(0, 0, 200), gravity: 0, radius: 0.2, team: 'enemy', life: 2, hit: hit(10), splash: 0, pierce: false });
    pr.update(0.1);
    expect(t.got).toBe(10);
    expect(pr.list.length).toBe(0);
  });
  it('explosion de zone à l’impact au sol', () => {
    const w = new CombatWorld();
    const near = dummy(1, 0), far = dummy(8, 0);
    w.add(near); w.add(far);
    const pr = new Projectiles(w, () => 0, (c, h) => c.receive(h));
    pr.spawn({ pos: new THREE.Vector3(0, 0.5, 0), vel: new THREE.Vector3(0, -10, 0), gravity: 0, radius: 0.2, team: 'enemy', life: 2, hit: hit(20), splash: 3, pierce: false });
    pr.update(0.1);
    expect(near.got).toBe(20);
    expect(far.got).toBe(0);
  });
  it('altérations : le gel immobilise puis expire, la brûlure inflige des dégâts', () => {
    const s = newStatus();
    applyStatus(s, 'freeze', 1);
    expect(speedFactor(s)).toBe(0);
    let dmg = 0;
    applyStatus(s, 'burn', 2); // fait fondre le gel
    expect(s.freeze).toBe(0);
    for (let i = 0; i < 30; i++) dmg += tickStatus(s, 0.1, 100);
    expect(dmg).toBeGreaterThan(0);
    expect(s.burn).toBeLessThanOrEqual(0);
    expect(speedFactor(s)).toBe(1);
  });
});

import { computeStats } from '../src/game/stats';
import { defaultProfile } from '../src/game/profile';
describe('caractéristiques', () => {
  it('l’équipement, les compétences et l’élément s’additionnent', () => {
    const p = defaultProfile();
    const base = computeStats(p, 1, {}, {}, null);
    const geared = computeStats(p, 1, { head: { id: 'head_iron', n: 1 }, module: { id: 'mod_heater', n: 1 } }, { sk_hp: 2 }, 'earth');
    expect(geared.maxHp).toBeGreaterThan(base.maxHp);
    expect(geared.armor).toBeGreaterThan(base.armor);
    expect(geared.cold).toBe(true);
    expect(base.cold).toBe(false);
    expect(computeStats(p, 1, {}, {}, 'fire').heat).toBe(true);
  });
  it('ignore un objet inconnu dans l’équipement', () => {
    const s = computeStats(defaultProfile(), 1, { head: { id: 'disparu', n: 1 } }, {}, null);
    expect(Number.isFinite(s.maxHp)).toBe(true);
  });
});
