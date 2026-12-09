// Pouvoirs élémentaires (4 éléments × 4 capacités) et compétences passives.
export type ElementKey = 'fire' | 'ice' | 'storm' | 'earth';
export type AbilityShape = 'projectile' | 'dash' | 'nova' | 'wall' | 'chain' | 'blink' | 'aura' | 'rain' | 'buff' | 'summon';

export interface AbilityDef {
  id: string;
  element: ElementKey;
  slot: 0 | 1 | 2 | 3;
  name: string;
  desc: string;
  shape: AbilityShape;
  unlock: number; // niveau requis
  cost: number; // énergie
  cooldown: number; // s
  power: number; // multiplicateur de la stat « elemental »
  radius: number;
  range: number;
  duration?: number;
  status?: 'burn' | 'freeze' | 'shock' | 'stun' | 'slow';
}

export const ELEMENTS: Record<ElementKey, { name: string; color: string; glow: string; desc: string; passive: string }> = {
  fire: { name: 'Feu', color: '#ff6a20', glow: '#ffd23f', desc: 'Dégâts massifs et brûlures. Pour les esprits fougueux.', passive: 'Immunisé à la chaleur des Terres d’Ignis ; les attaques ont 10 % de chances d’enflammer.' },
  ice: { name: 'Glace', color: '#5fc8ff', glow: '#dff6ff', desc: 'Contrôle et ralentissement. Pour les stratèges.', passive: 'Immunisé au froid des Pics Givrés ; les ennemis ralentis subissent +15 % de dégâts.' },
  storm: { name: 'Foudre', color: '#ffe94f', glow: '#c27bff', desc: 'Vitesse et réactions en chaîne. Pour les rapides.', passive: '+10 % de vitesse ; l’énergie se recharge 25 % plus vite.' },
  earth: { name: 'Terre', color: '#a0703f', glow: '#6fe08a', desc: 'Robustesse et puissance brute. Pour les tanks.', passive: '+15 % de résistance ; récolte de roches et minerais accélérée.' },
};

const A = (element: ElementKey, slot: 0 | 1 | 2 | 3, id: string, name: string, shape: AbilityShape, cost: number, cooldown: number, power: number, radius: number, range: number, desc: string, extra: Partial<AbilityDef> = {}): AbilityDef => ({
  id, element, slot, name, shape, cost, cooldown, power, radius, range, desc, unlock: [1, 5, 12, 20][slot], ...extra,
});

export const ABILITIES: AbilityDef[] = [
  A('fire', 0, 'fireball', 'Boule de feu', 'projectile', 12, 0.9, 1.2, 2.2, 45, 'Lance une boule de feu qui explose à l’impact.', { status: 'burn' }),
  A('fire', 1, 'flamedash', 'Ruée ardente', 'dash', 20, 5, 0.9, 2.5, 14, 'Fonce en avant en laissant une traînée de flammes.', { status: 'burn' }),
  A('fire', 2, 'inferno', 'Nova infernale', 'nova', 35, 10, 2.0, 9, 0, 'Explosion de flammes tout autour de Bee.', { status: 'burn' }),
  A('fire', 3, 'meteor', 'Météore', 'rain', 60, 24, 4.5, 8, 40, 'Fait tomber un météore géant sur la zone visée.', { status: 'burn' }),

  A('ice', 0, 'frostshard', 'Éclat de givre', 'projectile', 10, 0.7, 1.0, 1.2, 50, 'Projectile glacé perforant qui ralentit.', { status: 'slow' }),
  A('ice', 1, 'icewall', 'Mur de glace', 'wall', 25, 9, 0.6, 6, 8, 'Érige un mur de glace qui bloque et repousse.', { duration: 8, status: 'slow' }),
  A('ice', 2, 'frostnova', 'Nova glaciale', 'nova', 35, 11, 1.4, 10, 0, 'Gèle sur place les ennemis autour de Bee.', { status: 'freeze', duration: 2.5 }),
  A('ice', 3, 'blizzard', 'Blizzard', 'aura', 55, 26, 0.7, 12, 0, 'Une tempête de neige qui ravage la zone autour de Bee.', { duration: 8, status: 'slow' }),

  A('storm', 0, 'bolt', 'Éclair', 'chain', 12, 0.8, 1.0, 1, 32, 'Un éclair qui rebondit sur 3 ennemis.', { status: 'shock' }),
  A('storm', 1, 'blinkbolt', 'Saut éclair', 'blink', 18, 4, 0.8, 4, 18, 'Téléporte Bee en avant dans un coup de tonnerre.', { status: 'stun' }),
  A('storm', 2, 'staticfield', 'Champ statique', 'aura', 32, 12, 0.5, 8, 0, 'Électrise les ennemis proches pendant quelques secondes.', { duration: 6, status: 'shock' }),
  A('storm', 3, 'tempest', 'Tempête', 'rain', 60, 25, 0.9, 14, 30, 'Invoque un orage : la foudre frappe sans relâche.', { duration: 6, status: 'shock' }),

  A('earth', 0, 'boulder', 'Rocher', 'projectile', 12, 1.1, 1.4, 2, 35, 'Lance un rocher qui assomme.', { status: 'stun' }),
  A('earth', 1, 'stoneskin', 'Peau de pierre', 'buff', 22, 14, 0, 0, 0, 'Réduit de 50 % les dégâts subis pendant 8 secondes.', { duration: 8 }),
  A('earth', 2, 'quake', 'Séisme', 'nova', 38, 11, 1.8, 11, 0, 'Frappe le sol : les ennemis sont projetés en l’air.', { status: 'stun' }),
  A('earth', 3, 'titan', 'Titan de pierre', 'summon', 65, 40, 1.5, 4, 0, 'Invoque un golem de pierre qui combat à tes côtés.', { duration: 25 }),
];
export const ABILITY: Record<string, AbilityDef> = Object.fromEntries(ABILITIES.map((a) => [a.id, a]));

// Compétences passives (1 point par niveau).
export interface SkillDef { id: string; name: string; desc: string; max: number; branch: 'combat' | 'survie' | 'technique' | 'plumo'; stat: string; per: number; req?: string }
export const SKILLS: SkillDef[] = [
  { id: 'sk_melee', name: 'Poings d’acier', desc: '+6 % de dégâts de mêlée par rang.', max: 5, branch: 'combat', stat: 'melee%', per: 0.06 },
  { id: 'sk_combo', name: 'Enchaînement', desc: 'Le 3e coup du combo inflige +15 % par rang.', max: 3, branch: 'combat', stat: 'combo', per: 0.15, req: 'sk_melee' },
  { id: 'sk_elem', name: 'Canalisation', desc: '+6 % de dégâts élémentaires par rang.', max: 5, branch: 'combat', stat: 'elemental%', per: 0.06 },
  { id: 'sk_cdr', name: 'Surcadence', desc: '-5 % de temps de recharge par rang.', max: 4, branch: 'combat', stat: 'cdr', per: 0.05, req: 'sk_elem' },
  { id: 'sk_crit', name: 'Point faible', desc: '+4 % de chances de coup critique par rang.', max: 5, branch: 'combat', stat: 'crit', per: 0.04 },
  { id: 'sk_hp', name: 'Châssis renforcé', desc: '+8 % de PV max par rang.', max: 5, branch: 'survie', stat: 'hp%', per: 0.08 },
  { id: 'sk_armor', name: 'Plaques épaisses', desc: '+3 % de réduction de dégâts par rang.', max: 5, branch: 'survie', stat: 'armor', per: 0.03 },
  { id: 'sk_regen', name: 'Auto-réparation', desc: 'Répare 1 PV/s par rang hors combat.', max: 3, branch: 'survie', stat: 'regen', per: 1, req: 'sk_hp' },
  { id: 'sk_dodge', name: 'Esquive', desc: 'Débloque la roulade (Maj + direction) puis réduit son coût.', max: 3, branch: 'survie', stat: 'dodge', per: 1 },
  { id: 'sk_energy', name: 'Batterie élargie', desc: '+10 % d’énergie max par rang.', max: 5, branch: 'technique', stat: 'energy%', per: 0.1 },
  { id: 'sk_harvest', name: 'Récolte efficace', desc: '+20 % de vitesse de récolte et 10 % de butin en plus par rang.', max: 5, branch: 'technique', stat: 'harvest', per: 0.2 },
  { id: 'sk_car', name: 'Moteur gonflé', desc: '+6 % de vitesse en voiture par rang.', max: 5, branch: 'technique', stat: 'car', per: 0.06 },
  { id: 'sk_scan', name: 'Scanner amélioré', desc: 'Le scanner détecte plus loin et révèle les créatures.', max: 3, branch: 'technique', stat: 'scan', per: 1 },
  { id: 'sk_trade', name: 'Négociateur', desc: '-6 % sur les prix des marchands par rang.', max: 3, branch: 'technique', stat: 'trade', per: 0.06 },
  { id: 'sk_plumo_atk', name: 'Plumo féroce', desc: '+15 % de dégâts de Plumo par rang.', max: 5, branch: 'plumo', stat: 'plumoDmg', per: 0.15 },
  { id: 'sk_plumo_dig', name: 'Plumo fouineuse', desc: 'Plumo déterre des trésors plus souvent.', max: 3, branch: 'plumo', stat: 'plumoDig', per: 1 },
  { id: 'sk_plumo_ride', name: 'Monture', desc: 'Tu peux monter sur Plumo (C). Rangs suivants : plus rapide.', max: 3, branch: 'plumo', stat: 'plumoRide', per: 1 },
  { id: 'sk_plumo_heal', name: 'Câlin de Plumo', desc: 'Plumo te répare un peu quand tu es en danger.', max: 3, branch: 'plumo', stat: 'plumoHeal', per: 1, req: 'sk_plumo_atk' },
];
export const SKILL: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
