// Expérience, niveaux et points de compétence.
export const MAX_LEVEL = 60;

/** XP nécessaire pour passer du niveau l au niveau l+1. */
export function xpForLevel(l: number): number {
  return Math.round(80 + 45 * Math.pow(l, 1.6));
}

export interface LevelState { level: number; xp: number; skillPoints: number }

/** Ajoute de l'XP ; renvoie le nombre de niveaux gagnés. */
export function addXp(st: LevelState, amount: number): number {
  if (st.level >= MAX_LEVEL) return 0;
  st.xp += Math.max(0, Math.round(amount));
  let gained = 0;
  while (st.level < MAX_LEVEL && st.xp >= xpForLevel(st.level)) {
    st.xp -= xpForLevel(st.level);
    st.level++;
    st.skillPoints++;
    gained++;
  }
  if (st.level >= MAX_LEVEL) st.xp = 0;
  return gained;
}

/** XP d'une créature vaincue, atténuée si elle est bien plus faible que le joueur. */
export function killXp(creatureLevel: number, playerLevel: number, boss = false): number {
  const base = 12 + creatureLevel * 7;
  const gap = playerLevel - creatureLevel;
  const f = gap > 5 ? Math.max(0.1, 1 - (gap - 5) * 0.15) : 1 + Math.max(0, -gap) * 0.05;
  return Math.round(base * f * (boss ? 25 : 1));
}
