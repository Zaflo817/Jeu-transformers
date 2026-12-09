// Création / normalisation de l'état d'un joueur.
import type { PlayerSave } from '../core/storage';
import { sanitizeProfile, type RobotProfile } from './profile';
import { INV_SIZE } from './inventory';

export function newPlayerSave(profile: RobotProfile, name = 'Bee'): PlayerSave {
  return {
    name, profile, pos: [-240, 0, 268], rotY: Math.PI, hp: 100, energy: 60,
    level: 1, xp: 0, skillPoints: 0, novium: 0,
    inv: new Array(INV_SIZE).fill(null), equip: { head: null, core: null, arms: null, legs: null, module: null },
    element: null, skills: {}, unlocked: [],
    quests: { active: [], done: [], tracked: null }, discovered: [], logs: [], kills: {},
    plumo: { adopted: false, level: 1, xp: 0, hat: -1 }, spawn: null, playTime: 0,
  };
}

/** Complète une sauvegarde éventuellement ancienne ou partielle. */
export function normalizePlayerSave(p: Partial<PlayerSave> | undefined, fallbackProfile: RobotProfile): PlayerSave {
  const d = newPlayerSave(sanitizeProfile(p?.profile ?? fallbackProfile), p?.name ?? 'Bee');
  if (!p) return d;
  return {
    ...d, ...p,
    profile: sanitizeProfile(p.profile ?? fallbackProfile),
    equip: { ...d.equip, ...(p.equip ?? {}) },
    quests: { ...d.quests, ...(p.quests ?? {}) },
    plumo: { ...d.plumo, ...(p.plumo ?? {}) },
    inv: Array.isArray(p.inv) ? p.inv : d.inv,
  };
}
