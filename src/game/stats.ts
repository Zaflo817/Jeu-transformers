// Caractéristiques finales du héros : curseurs + niveau + équipement + compétences + élément + bonus temporaires.
import { ITEM, type EquipStats } from '../data/items';
import { SKILL } from '../data/abilities';
import type { ItemStack } from '../core/storage';
import { deriveStats, type DerivedStats, type RobotProfile } from './profile';

export interface HeroStats extends DerivedStats {
  crit: number;
  cdr: number;
  regen: number;
  cold: boolean;
  heat: boolean;
  toxic: boolean;
  loot: number;
  carSpeed: number;
  energyRegen: number;
  comboBonus: number;
  trade: number;
  plumoDmg: number;
  plumoDig: number;
  plumoRide: number;
  plumoHeal: number;
  scan: number;
  dodge: number;
}

export interface Buff { stat: keyof EquipStats; amount: number; time: number }

export function computeStats(profile: RobotProfile, level: number, equip: Record<string, ItemStack | null>, skills: Record<string, number>, element: string | null, buffs: readonly Buff[] = []): HeroStats {
  const d = deriveStats(profile, level);
  const eq: Required<EquipStats> = { hp: 0, armor: 0, melee: 0, elemental: 0, energy: 0, speed: 0, harvest: 0, cold: 0, heat: 0, toxic: 0, loot: 0, regen: 0 };
  for (const s of Object.values(equip)) {
    const st = s ? ITEM[s.id]?.stats : undefined;
    if (st) for (const k of Object.keys(st) as (keyof EquipStats)[]) eq[k] += st[k] ?? 0;
  }
  for (const b of buffs) eq[b.stat] += b.amount;
  const sk = (id: string) => (skills[id] ?? 0) * (SKILL[id]?.per ?? 0);
  const out: HeroStats = {
    ...d,
    maxHp: Math.round((d.maxHp + eq.hp) * (1 + sk('sk_hp'))),
    armor: Math.min(0.75, d.armor + eq.armor + sk('sk_armor') + (element === 'earth' ? 0.15 : 0)),
    melee: (d.melee + eq.melee) * (1 + sk('sk_melee')),
    elemental: (d.elemental + eq.elemental) * (1 + sk('sk_elem')),
    maxEnergy: Math.round((d.maxEnergy + eq.energy) * (1 + sk('sk_energy'))),
    moveSpeed: d.moveSpeed * (1 + eq.speed + (element === 'storm' ? 0.1 : 0)),
    harvest: d.harvest * (1 + eq.harvest + sk('sk_harvest')) * (element === 'earth' ? 1.25 : 1),
    crit: 0.05 + sk('sk_crit'),
    cdr: Math.min(0.4, sk('sk_cdr')),
    regen: eq.regen + sk('sk_regen'),
    cold: eq.cold > 0 || element === 'ice',
    heat: eq.heat > 0 || element === 'fire',
    toxic: eq.toxic > 0,
    loot: eq.loot + (skills.sk_harvest ?? 0) * 0.1,
    carSpeed: 1 + sk('sk_car') + eq.speed * 0.5,
    energyRegen: 7 * (element === 'storm' ? 1.25 : 1),
    comboBonus: sk('sk_combo'),
    trade: sk('sk_trade'),
    plumoDmg: 1 + sk('sk_plumo_atk'),
    plumoDig: skills.sk_plumo_dig ?? 0,
    plumoRide: skills.sk_plumo_ride ?? 0,
    plumoHeal: skills.sk_plumo_heal ?? 0,
    scan: skills.sk_scan ?? 0,
    dodge: skills.sk_dodge ?? 0,
  };
  return out;
}
