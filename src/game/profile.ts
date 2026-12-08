// Profil de personnalisation du robot : couleurs + curseurs de caractéristiques à budget de points.

export type StatKey = 'size' | 'resistance' | 'strength' | 'power' | 'speed';

export interface RobotProfile {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  eyes: string;
  style: number; // 0 = Éclaireur, 1 = Colosse, 2 = Svelte (variantes de silhouette)
  stats: Record<StatKey, number>;
}

export const STAT_KEYS: StatKey[] = ['size', 'resistance', 'strength', 'power', 'speed'];
export const STAT_LABELS: Record<StatKey, { name: string; desc: string }> = {
  size: { name: 'Taille', desc: 'Plus grand : plus de portée et de vie, mais plus lent et plus visible.' },
  resistance: { name: 'Résistance', desc: 'Points de vie et réduction des dégâts.' },
  strength: { name: 'Force', desc: 'Dégâts au corps à corps, récolte plus rapide, recul infligé.' },
  power: { name: 'Puissance', desc: 'Dégâts élémentaires et énergie maximale.' },
  speed: { name: 'Vitesse', desc: 'Vitesse de course, de conduite et d’attaque.' },
};
export const STAT_MIN = 1;
export const STAT_MAX = 10;
export const STAT_BUDGET = 30;

export function defaultProfile(): RobotProfile {
  return {
    name: 'Bee',
    primary: '#f2c230',
    secondary: '#24262c',
    accent: '#3fd0ff',
    eyes: '#5ff3ff',
    style: 0,
    stats: { size: 6, resistance: 6, strength: 6, power: 6, speed: 6 },
  };
}

export function statTotal(s: Record<StatKey, number>): number {
  return STAT_KEYS.reduce((a, k) => a + s[k], 0);
}

/** Corrige un profil (valeurs hors bornes, budget dépassé) pour qu'il soit toujours valide. */
export function sanitizeProfile(p: Partial<RobotProfile> | null | undefined): RobotProfile {
  const d = defaultProfile();
  const out: RobotProfile = { ...d, ...(p ?? {}), stats: { ...d.stats, ...(p?.stats ?? {}) } };
  out.name = String(out.name || 'Bee').slice(0, 16);
  for (const k of STAT_KEYS) out.stats[k] = Math.round(Math.min(STAT_MAX, Math.max(STAT_MIN, Number(out.stats[k]) || STAT_MIN)));
  while (statTotal(out.stats) > STAT_BUDGET) {
    const k = STAT_KEYS.reduce((a, b) => (out.stats[a] >= out.stats[b] ? a : b));
    out.stats[k]--;
  }
  out.style = [0, 1, 2].includes(out.style) ? out.style : 0;
  return out;
}

export interface DerivedStats {
  scale: number;
  maxHp: number;
  armor: number;
  melee: number;
  elemental: number;
  maxEnergy: number;
  moveSpeed: number;
  attackSpeed: number;
  harvest: number;
  reach: number;
}

/** Caractéristiques dérivées des curseurs + niveau (les bonus d'équipement s'ajoutent ailleurs). */
export function deriveStats(p: RobotProfile, level: number): DerivedStats {
  const s = p.stats;
  const lv = level - 1;
  const scale = 0.82 + s.size * 0.036; // 0.86 .. 1.18
  return {
    scale,
    maxHp: Math.round(80 + s.resistance * 12 + s.size * 5 + lv * 14),
    armor: s.resistance * 0.018, // réduction de dégâts (0..18 %)
    melee: 8 + s.strength * 2.2 + lv * 1.6,
    elemental: 10 + s.power * 2.6 + lv * 2,
    maxEnergy: Math.round(60 + s.power * 8 + lv * 3),
    moveSpeed: (6.2 + s.speed * 0.34) * (1.08 - (scale - 1) * 0.5),
    attackSpeed: 0.85 + s.speed * 0.03,
    harvest: 1 + s.strength * 0.12,
    reach: 2.2 * scale,
  };
}
