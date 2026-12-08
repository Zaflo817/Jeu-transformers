// Éléments du décor : arbres, roches, minerais, plantes. Les modèles 3D sont dans world/propModels.ts.

export type PropKind = 'tree' | 'rock' | 'ore' | 'plant' | 'deco';

export interface Drop { id: string; min: number; max: number; chance?: number }

export interface PropDef {
  id: string;
  name: string;
  kind: PropKind;
  /** Rayon de collision (0 = traversable). */
  radius: number;
  /** Hauteur de collision. */
  height: number;
  /** Points de structure (0 = indestructible). */
  hp: number;
  drops: Drop[];
  scale: [number, number];
  /** Pente maximale (1 - normale.y) pour être placé. */
  maxSlope: number;
  /** Placé près de l'eau uniquement (roseaux), ou sous l'eau (corail). */
  water?: 'shore' | 'under';
  /** Distance d'affichage relative (1 = portée des props). */
  range: number;
  /** Projette une ombre. */
  shadow: boolean;
  /** Niveau de récolte requis (0 = mains nues). */
  tier: number;
  /** Repousse après N jours de jeu. */
  regrow: number;
}

const P = (d: Partial<PropDef> & Pick<PropDef, 'id' | 'name' | 'kind'>): PropDef => ({
  radius: 0, height: 0, hp: 0, drops: [], scale: [0.85, 1.25], maxSlope: 0.3, range: 1, shadow: true, tier: 0, regrow: 3, ...d,
});

export const PROPS: PropDef[] = [
  // --- Arbres
  P({ id: 'oak', name: 'Chêne', kind: 'tree', radius: 0.7, height: 8, hp: 60, drops: [{ id: 'wood', min: 3, max: 5 }, { id: 'acorn', min: 0, max: 2, chance: 0.5 }], scale: [0.85, 1.4] , range: 1.6 }),
  P({ id: 'birch', name: 'Bouleau', kind: 'tree', radius: 0.45, height: 9, hp: 45, drops: [{ id: 'wood', min: 2, max: 4 }, { id: 'bark', min: 1, max: 2, chance: 0.6 }], range: 1.6 }),
  P({ id: 'pine', name: 'Sapin', kind: 'tree', radius: 0.55, height: 11, hp: 55, drops: [{ id: 'wood', min: 3, max: 5 }, { id: 'resin', min: 1, max: 2, chance: 0.7 }], scale: [0.9, 1.5], range: 1.6 }),
  P({ id: 'snowpine', name: 'Sapin enneigé', kind: 'tree', radius: 0.55, height: 11, hp: 70, drops: [{ id: 'wood', min: 3, max: 5 }, { id: 'frostresin', min: 1, max: 2, chance: 0.6 }], scale: [0.9, 1.6], range: 1.6 }),
  P({ id: 'palm', name: 'Palmier', kind: 'tree', radius: 0.4, height: 9, hp: 40, drops: [{ id: 'wood', min: 2, max: 3 }, { id: 'coconut', min: 1, max: 3, chance: 0.8 }, { id: 'palmleaf', min: 1, max: 2 }], range: 1.5 }),
  P({ id: 'deadtree', name: 'Arbre mort', kind: 'tree', radius: 0.45, height: 6, hp: 30, drops: [{ id: 'wood', min: 1, max: 3 }, { id: 'charcoal', min: 0, max: 1, chance: 0.4 }], range: 1.4 }),
  P({ id: 'cactus', name: 'Cactus géant', kind: 'tree', radius: 0.5, height: 5, hp: 35, drops: [{ id: 'cactusflesh', min: 1, max: 3 }, { id: 'fiber', min: 1, max: 2 }], range: 1.4 }),
  P({ id: 'giantshroom', name: 'Champignon géant', kind: 'tree', radius: 0.8, height: 7, hp: 40, drops: [{ id: 'shroomcap', min: 2, max: 4 }, { id: 'spores', min: 1, max: 3, chance: 0.7 }], scale: [0.8, 1.6], range: 1.5 }),
  P({ id: 'crystaltree', name: 'Arbre de cristal', kind: 'tree', radius: 0.6, height: 8, hp: 90, tier: 2, drops: [{ id: 'crystalwood', min: 2, max: 4 }, { id: 'crystal', min: 1, max: 3 }], range: 1.6 }),
  P({ id: 'willow', name: 'Saule des marais', kind: 'tree', radius: 0.7, height: 9, hp: 60, drops: [{ id: 'wood', min: 3, max: 5 }, { id: 'vine', min: 1, max: 3, chance: 0.8 }], scale: [0.9, 1.5], range: 1.6 }),
  P({ id: 'ashtree', name: 'Arbre calciné', kind: 'tree', radius: 0.5, height: 7, hp: 80, tier: 3, drops: [{ id: 'emberwood', min: 2, max: 3 }, { id: 'charcoal', min: 1, max: 3 }], range: 1.4 }),
  P({ id: 'cherry', name: 'Cerisier d’Aube', kind: 'tree', radius: 0.6, height: 7, hp: 50, drops: [{ id: 'wood', min: 2, max: 4 }, { id: 'petal', min: 2, max: 5 }, { id: 'cherry', min: 1, max: 3, chance: 0.6 }], range: 1.6 }),
  // --- Roches
  P({ id: 'boulder', name: 'Rocher', kind: 'rock', radius: 2.0, height: 3.2, hp: 120, drops: [{ id: 'stone', min: 4, max: 8 }, { id: 'flint', min: 0, max: 2, chance: 0.5 }], scale: [0.7, 1.8], maxSlope: 0.6, range: 1.5, regrow: 6 }),
  P({ id: 'rock', name: 'Pierre', kind: 'rock', radius: 0.7, height: 1, hp: 40, drops: [{ id: 'stone', min: 1, max: 3 }, { id: 'flint', min: 0, max: 1, chance: 0.3 }], maxSlope: 0.6, range: 0.8 }),
  P({ id: 'sandrock', name: 'Roche de grès', kind: 'rock', radius: 1.6, height: 2.6, hp: 100, drops: [{ id: 'sandstone', min: 3, max: 6 }, { id: 'sand', min: 1, max: 3 }], scale: [0.7, 2], maxSlope: 0.6, range: 1.4, regrow: 6 }),
  P({ id: 'icerock', name: 'Bloc de glace', kind: 'rock', radius: 1.4, height: 2.4, hp: 90, tier: 3, drops: [{ id: 'ice', min: 3, max: 6 }, { id: 'frostshard', min: 0, max: 2, chance: 0.5 }], scale: [0.7, 1.8], maxSlope: 0.6, range: 1.4, regrow: 6 }),
  P({ id: 'basalt', name: 'Colonne de basalte', kind: 'rock', radius: 1.3, height: 4, hp: 140, tier: 3, drops: [{ id: 'basalt', min: 3, max: 6 }, { id: 'obsidian', min: 0, max: 2, chance: 0.5 }, { id: 'sulfur', min: 0, max: 2, chance: 0.4 }], scale: [0.7, 1.7], maxSlope: 0.7, range: 1.4, regrow: 6 }),
  P({ id: 'crystalcluster', name: 'Amas de cristaux', kind: 'ore', radius: 1.1, height: 2.6, hp: 80, tier: 2, drops: [{ id: 'crystal', min: 3, max: 6 }, { id: 'prism', min: 0, max: 1, chance: 0.25 }], maxSlope: 0.6, range: 1.4, regrow: 8 }),
  // --- Minerais
  P({ id: 'iron', name: 'Filon de fer', kind: 'ore', radius: 1.0, height: 1.6, hp: 90, tier: 1, drops: [{ id: 'ironore', min: 2, max: 4 }, { id: 'stone', min: 1, max: 2 }], maxSlope: 0.6, range: 1.2, regrow: 8 }),
  P({ id: 'copper', name: 'Filon de cuivre', kind: 'ore', radius: 1.0, height: 1.6, hp: 70, tier: 0, drops: [{ id: 'copperore', min: 2, max: 4 }, { id: 'stone', min: 1, max: 2 }], maxSlope: 0.6, range: 1.2, regrow: 8 }),
  P({ id: 'goldnode', name: 'Veine de cristal doré', kind: 'ore', radius: 0.9, height: 1.8, hp: 100, tier: 1, drops: [{ id: 'goldcrystal', min: 1, max: 2 }, { id: 'stone', min: 1, max: 2 }], maxSlope: 0.7, range: 1.4, regrow: 12 }),
  P({ id: 'novium', name: 'Gisement de Novium', kind: 'ore', radius: 1.1, height: 2.2, hp: 160, tier: 4, drops: [{ id: 'noviumore', min: 2, max: 3 }, { id: 'crystal', min: 0, max: 2, chance: 0.4 }], maxSlope: 0.7, range: 1.5, regrow: 14 }),
  // --- Plantes
  P({ id: 'bush', name: 'Buisson', kind: 'plant', radius: 0, hp: 10, drops: [{ id: 'fiber', min: 1, max: 2 }, { id: 'stick', min: 0, max: 2, chance: 0.6 }], range: 0.7, shadow: false, regrow: 1 }),
  P({ id: 'berrybush', name: 'Buisson à baies', kind: 'plant', radius: 0, hp: 10, drops: [{ id: 'berries', min: 2, max: 4 }, { id: 'fiber', min: 0, max: 1 }], range: 0.7, shadow: false, regrow: 1 }),
  P({ id: 'fern', name: 'Fougère', kind: 'plant', radius: 0, hp: 5, drops: [{ id: 'fiber', min: 1, max: 1 }], range: 0.5, shadow: false, maxSlope: 0.4, regrow: 1 }),
  P({ id: 'flowers', name: 'Fleurs', kind: 'plant', radius: 0, hp: 3, drops: [{ id: 'petal', min: 1, max: 2 }, { id: 'herb', min: 0, max: 1, chance: 0.3 }], range: 0.45, shadow: false, regrow: 1 }),
  P({ id: 'reeds', name: 'Roseaux', kind: 'plant', radius: 0, hp: 5, drops: [{ id: 'fiber', min: 1, max: 3 }], range: 0.5, shadow: false, water: 'shore', regrow: 1 }),
  P({ id: 'dryshrub', name: 'Broussaille', kind: 'plant', radius: 0, hp: 5, drops: [{ id: 'stick', min: 1, max: 2 }, { id: 'fiber', min: 0, max: 1 }], range: 0.6, shadow: false, regrow: 1 }),
  P({ id: 'coral', name: 'Corail', kind: 'plant', radius: 0, hp: 15, drops: [{ id: 'coral', min: 1, max: 3 }, { id: 'pearl', min: 0, max: 1, chance: 0.1 }], range: 0.8, shadow: false, water: 'under', maxSlope: 0.5, regrow: 4 }),
  P({ id: 'mushroom', name: 'Champignons', kind: 'plant', radius: 0, hp: 3, drops: [{ id: 'mushroom', min: 1, max: 2 }, { id: 'glowcap', min: 0, max: 1, chance: 0.2 }], range: 0.45, shadow: false, regrow: 1 }),
  P({ id: 'snowbush', name: 'Buisson givré', kind: 'plant', radius: 0, hp: 8, drops: [{ id: 'frostberry', min: 1, max: 3 }, { id: 'fiber', min: 0, max: 1 }], range: 0.7, shadow: false, regrow: 1 }),
  P({ id: 'icespikes', name: 'Pics de glace', kind: 'rock', radius: 0.9, height: 2.5, hp: 50, tier: 2, drops: [{ id: 'ice', min: 2, max: 4 }, { id: 'frostshard', min: 1, max: 2, chance: 0.5 }], maxSlope: 0.6, range: 1.2, regrow: 4 }),
  P({ id: 'lavavent', name: 'Évent de lave', kind: 'deco', radius: 1.2, height: 1.2, hp: 0, drops: [], maxSlope: 0.4, range: 1.3 }),
];

export const PROP_INDEX: Record<string, number> = Object.fromEntries(PROPS.map((p, i) => [p.id, i]));
