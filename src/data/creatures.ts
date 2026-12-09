// Bestiaire : 46 espèces et 9 boss, tous originaux.
import type { BiomeKey } from './biomes';
import { addRareDrop } from './items';

export type BodyPlan = 'quad' | 'biped' | 'bird' | 'insect' | 'blob' | 'serpent' | 'drone' | 'golem' | 'crab' | 'fish';
export type Behavior = 'passive' | 'skittish' | 'neutral' | 'hostile';
export type AttackKind = 'melee' | 'charge' | 'ranged' | 'explode' | 'leap';
export type Element = 'fire' | 'ice' | 'storm' | 'earth' | 'toxic' | 'void' | 'none';

export interface Drop { id: string; chance: number; min: number; max: number }

export interface CreatureDef {
  id: string;
  name: string;
  desc: string;
  biomes: (BiomeKey | 'void')[];
  body: BodyPlan;
  behavior: Behavior;
  attack: AttackKind;
  element: Element;
  level: number;
  size: number; // multiplicateur d'échelle (1 ≈ 1 m de haut)
  hp: number;
  dmg: number;
  speed: number;
  colors: [string, string, string]; // corps, secondaire, lumière
  drops: Drop[];
  rare: string;
  night?: boolean; // apparaît surtout la nuit
  flying?: boolean;
  aquatic?: boolean;
  pack?: [number, number];
  spawn: number; // poids d'apparition
}

const d = (id: string, chance = 1, min = 1, max = 1): Drop => ({ id, chance, min, max });

type Row = [
  id: string, name: string, biomes: CreatureDef['biomes'], body: BodyPlan, behavior: Behavior, attack: AttackKind, element: Element,
  level: number, size: number, colors: [string, string, string], drops: Drop[], rareName: string, desc: string, extra?: Partial<CreatureDef>,
];

const ROWS: Row[] = [
  // Vallée d'Aube
  ['bondillon', 'Bondillon', ['plains', 'forest'], 'quad', 'skittish', 'melee', 'none', 1, 0.55, ['#f2e3c8', '#c89a6a', '#ff9ec8'], [d('hide', 0.8), d('meat', 0.7)], 'Queue de Bondillon', 'Petit herbivore sautillant aux longues oreilles. Inoffensif.', { pack: [2, 4], spawn: 3 }],
  ['cornebuffle', 'Cornebuffle', ['plains'], 'quad', 'neutral', 'charge', 'none', 3, 1.5, ['#8a5a3a', '#e8d8b8', '#ffd23f'], [d('hide', 1, 1, 2), d('horn', 0.4), d('meat', 0.9, 1, 2)], 'Corne dorée', 'Gros ruminant paisible… sauf quand on le provoque.', { pack: [2, 3], spawn: 2 }],
  ['picoreur', 'Picoreur', ['plains', 'coast'], 'bird', 'passive', 'melee', 'none', 1, 0.5, ['#e8c878', '#d8343a', '#ffffff'], [d('feather', 0.9, 1, 2), d('meat', 0.4)], 'Plume arc-en-ciel', 'Oiseau coureur qui picore les graines.', { pack: [3, 5], spawn: 3 }],
  ['rouillard', 'Rouillard', ['plains', 'desert'], 'drone', 'hostile', 'ranged', 'storm', 2, 0.7, ['#9a7a5a', '#4a4e55', '#ff5f5f'], [d('scrap', 1, 1, 3), d('wire', 0.5), d('gear', 0.3)], 'Lentille rouillée', 'Vieux drone de surveillance devenu agressif.', { flying: true, spawn: 2 }],
  ['glouton', 'Glouton vert', ['plains', 'swamp'], 'blob', 'hostile', 'leap', 'none', 2, 0.7, ['#6fe08a', '#2f8a50', '#ffffff'], [d('slime', 1, 1, 3)], 'Cœur de gelée', 'Gelée affamée qui bondit sur tout ce qui bouge.', { pack: [2, 3], spawn: 3, night: true }],
  ['taupe', 'Taupe-foreuse', ['plains', 'crystal'], 'quad', 'neutral', 'melee', 'earth', 4, 0.6, ['#5a4a3a', '#c0c6cf', '#ffd23f'], [d('ironore', 0.6), d('copperore', 0.6), d('gear', 0.3)], 'Foret de taupe', 'Creuse des galeries en cherchant du minerai.', { spawn: 1 }],
  // Forêt d'Émeraude
  ['cerf', 'Cerf de mousse', ['forest'], 'quad', 'skittish', 'melee', 'none', 5, 1.4, ['#7a5a3a', '#5fae45', '#bfffb0'], [d('hide', 1, 1, 2), d('horn', 0.5), d('herb', 0.6)], 'Bois moussu', 'Majestueux cervidé couvert de mousse.', { pack: [1, 3], spawn: 2 }],
  ['sanglier', 'Sanglier-fer', ['forest', 'plains'], 'quad', 'hostile', 'charge', 'none', 7, 1.0, ['#5a4a3a', '#a8b0ba', '#ff6a20'], [d('hide', 1), d('fang', 0.6), d('scrap', 0.5, 1, 2), d('meat', 0.8)], 'Défense de fer', 'Sanglier aux défenses métalliques. Charge sans prévenir.', { spawn: 2 }],
  ['sylvain', 'Sylvain', ['forest'], 'biped', 'neutral', 'melee', 'earth', 9, 1.8, ['#6b4423', '#5fae45', '#bfffb0'], [d('wood', 1, 2, 5), d('resin', 0.6), d('ess_earth', 0.15)], 'Cœur de bois', 'Esprit-arbre qui protège la forêt.', { spawn: 1 }],
  ['araignee', 'Araignée des bois', ['forest', 'swamp'], 'insect', 'hostile', 'leap', 'toxic', 8, 0.9, ['#2a2a2a', '#6b5a3a', '#a6e84a'], [d('silk', 0.9, 1, 2), d('venom', 0.4), d('chitin', 0.6)], 'Crochet venimeux', 'Tisse des toiles entre les troncs. Morsure toxique.', { night: true, pack: [1, 3], spawn: 2 }],
  ['hibou', 'Hibou-lune', ['forest', 'snow'], 'bird', 'neutral', 'melee', 'none', 6, 0.7, ['#6b5a4a', '#e8d8b8', '#5ff3ff'], [d('feather', 1, 2, 3), d('glowingeye', 0.2)], 'Plume lunaire', 'Rapace nocturne aux yeux lumineux.', { night: true, flying: true, spawn: 1 }],
  ['loupecorce', 'Loup d’écorce', ['forest'], 'quad', 'hostile', 'melee', 'none', 10, 1.1, ['#4a3a2a', '#8a6a40', '#ffb53f'], [d('bark', 1, 1, 2), d('fang', 0.6), d('hide', 0.7)], 'Croc d’écorce', 'Chasse en meute à la tombée de la nuit.', { pack: [3, 5], night: true, spawn: 2 }],
  // Côte Corail
  ['crabe', 'Crabe-corail', ['coast'], 'crab', 'neutral', 'melee', 'none', 8, 0.8, ['#ff6f91', '#ff9f5a', '#ffffff'], [d('shell', 1, 1, 2), d('coral', 0.6), d('meat', 0.5)], 'Pince de corail', 'Crabe dont la carapace est un récif vivant.', { pack: [2, 4], spawn: 3 }],
  ['mouette', 'Mouette-volt', ['coast'], 'bird', 'hostile', 'ranged', 'storm', 9, 0.7, ['#f4f4f8', '#3fd0ff', '#ffe94f'], [d('feather', 1, 1, 2), d('sparkcore', 0.3)], 'Bec électrique', 'Oiseau marin qui crache de petites décharges.', { flying: true, pack: [2, 4], spawn: 2 }],
  ['tortue', 'Tortue-roc', ['coast', 'swamp'], 'quad', 'passive', 'melee', 'earth', 10, 1.6, ['#6b7a5a', '#9a958b', '#5fae9a'], [d('scale', 1, 1, 3), d('stone', 1, 2, 4), d('shell', 0.5)], 'Écaille ancestrale', 'Paisible géante qui porte un rocher sur le dos.', { spawn: 1 }],
  ['pinceacier', 'Pince-acier', ['coast'], 'crab', 'hostile', 'charge', 'none', 13, 1.3, ['#8fa8c0', '#3a4a5a', '#ff5f5f'], [d('scrap', 1, 2, 4), d('steel', 0.2), d('shell', 0.6)], 'Pince d’acier', 'Crabe mécanique aux pinces broyeuses.', { spawn: 2 }],
  ['lanterne', 'Poisson-lanterne', ['coast', 'swamp'], 'fish', 'passive', 'melee', 'none', 6, 0.6, ['#2a4a6a', '#ffd23f', '#5fffd0'], [d('meat', 0.6), d('glowingeye', 0.3), d('ink', 0.4)], 'Lanterne vivante', 'Petit poisson lumineux des eaux côtières.', { aquatic: true, pack: [3, 6], spawn: 3 }],
  // Marais de Brumevase
  ['crapaud', 'Crapaud-bulle', ['swamp'], 'quad', 'neutral', 'ranged', 'toxic', 12, 0.8, ['#6b8a3a', '#d8e88a', '#a6e84a'], [d('slime', 1, 1, 2), d('toxgland', 0.4)], 'Bulle de crapaud', 'Souffle des bulles toxiques quand on l’embête.', { pack: [2, 4], spawn: 3 }],
  ['serpent', 'Serpent des vases', ['swamp'], 'serpent', 'hostile', 'leap', 'toxic', 14, 1.2, ['#3a5a2a', '#d8c878', '#a6e84a'], [d('scale', 1, 1, 2), d('venom', 0.6), d('fang', 0.3)], 'Mue de serpent', 'Rôde sous la vase et frappe par surprise.', { spawn: 2 }],
  ['moustique', 'Moustique-drone', ['swamp'], 'insect', 'hostile', 'melee', 'none', 12, 0.5, ['#4a4e55', '#c0c6cf', '#ff5f5f'], [d('wire', 0.6), d('scrap', 0.6), d('chitin', 0.4)], 'Trompe de forage', 'Essaims bourdonnants et agaçants.', { flying: true, pack: [3, 6], spawn: 2, night: true }],
  ['champignard', 'Champignard', ['swamp', 'forest'], 'biped', 'neutral', 'explode', 'toxic', 13, 0.9, ['#9b3fd1', '#f2ead8', '#c9a4ff'], [d('spores', 1, 1, 3), d('shroomcap', 0.6)], 'Spore royale', 'Champignon ambulant qui éclate en nuage toxique.', { spawn: 2 }],
  ['heron', 'Héron gris', ['swamp', 'coast'], 'bird', 'skittish', 'melee', 'none', 11, 1.3, ['#9aa8b8', '#f4f4f8', '#ffd23f'], [d('feather', 1, 2, 4), d('meat', 0.5)], 'Aigrette argentée', 'Grand échassier qui pêche dans les eaux troubles.', { spawn: 2 }],
  // Désert de Cendrable
  ['scarabee', 'Scarabée-sable', ['desert'], 'insect', 'neutral', 'melee', 'earth', 15, 0.8, ['#d9a066', '#3fb59a', '#ffd23f'], [d('chitin', 1, 1, 2), d('sand', 0.6, 2, 4), d('goldcrystal', 0.05)], 'Élytre d’émeraude', 'Roule des boules de sable étincelantes.', { pack: [2, 4], spawn: 3 }],
  ['dromadrille', 'Dromadrille', ['desert'], 'quad', 'passive', 'melee', 'none', 16, 1.7, ['#c8945a', '#8a6a40', '#4dffe1'], [d('hide', 1, 2, 3), d('meat', 0.8, 1, 2), d('gear', 0.3)], 'Bosse mécanique', 'Bête de somme aux bosses-réservoirs. Placide.', { pack: [2, 3], spawn: 2 }],
  ['vautour', 'Vautour-ferraille', ['desert', 'volcano'], 'bird', 'hostile', 'leap', 'none', 18, 1.2, ['#4a4e55', '#9a7a5a', '#ff5f5f'], [d('scrap', 1, 1, 3), d('feather', 0.7), d('gear', 0.4)], 'Serre de ferraille', 'Plane au-dessus des voyageurs épuisés.', { flying: true, spawn: 2 }],
  ['scorpion', 'Scorpion-dard', ['desert'], 'insect', 'hostile', 'melee', 'toxic', 20, 1.1, ['#c86a2a', '#3a2a1a', '#ffd23f'], [d('chitin', 1, 1, 3), d('venom', 0.7)], 'Dard d’ambre', 'Son dard paralyse les circuits.', { night: true, spawn: 2 }],
  ['golemsable', 'Golem de sable', ['desert'], 'golem', 'neutral', 'melee', 'earth', 22, 2.4, ['#d9a066', '#9a6338', '#ffb53f'], [d('sandstone', 1, 3, 6), d('ess_earth', 0.3), d('goldcrystal', 0.1)], 'Noyau ensablé', 'Gardien de dunes qui s’éveille lors des tempêtes.', { spawn: 1 }],
  ['fennec', 'Fennec-éclair', ['desert', 'plains'], 'quad', 'skittish', 'melee', 'storm', 17, 0.6, ['#ecd28f', '#f4f4f8', '#ffe94f'], [d('hide', 0.8), d('sparkcore', 0.4)], 'Oreille d’éclair', 'Si rapide qu’il laisse une traînée d’étincelles.', { spawn: 2 }],
  // Canyon de Cristal
  ['prismouflon', 'Prismouflon', ['crystal'], 'quad', 'neutral', 'charge', 'none', 23, 1.4, ['#e8e0f8', '#b98aff', '#6fe7ff'], [d('hide', 1, 1, 2), d('crystal', 0.6, 1, 2), d('horn', 0.5)], 'Corne prismatique', 'Ses cornes cristallines réfractent la lumière.', { pack: [2, 4], spawn: 3 }],
  ['libellule', 'Libellule-prisme', ['crystal', 'swamp'], 'insect', 'passive', 'melee', 'none', 22, 0.5, ['#6fe7ff', '#c27bff', '#ffffff'], [d('crystal', 0.5), d('chitin', 0.4)], 'Aile de prisme', 'Ses ailes projettent des arcs-en-ciel.', { flying: true, pack: [2, 5], spawn: 3 }],
  ['gardienprisme', 'Gardien prismatique', ['crystal'], 'golem', 'hostile', 'ranged', 'storm', 27, 2.0, ['#b98aff', '#3a2a5a', '#6fe7ff'], [d('crystal', 1, 2, 4), d('prism', 0.08), d('lens', 0.3)], 'Œil de cristal', 'Construit ancien qui protège les gisements.', { spawn: 1 }],
  ['tisseuse', 'Tisseuse de cristal', ['crystal'], 'insect', 'hostile', 'ranged', 'none', 26, 1.3, ['#3a2a5a', '#b98aff', '#ff8ad8'], [d('silk', 1, 2, 3), d('crystal', 0.5)], 'Fil de cristal', 'Tisse des toiles de verre tranchantes.', { night: true, spawn: 2 }],
  ['gelquartz', 'Gélatine-quartz', ['crystal'], 'blob', 'hostile', 'leap', 'none', 24, 0.9, ['#d8c0ff', '#6fe7ff', '#ffffff'], [d('slime', 1, 1, 3), d('crystal', 0.4)], 'Quartz liquide', 'Gelée translucide remplie d’éclats de quartz.', { pack: [2, 4], spawn: 3 }],
  // Pics Givrés
  ['yak', 'Yak-givre', ['snow'], 'quad', 'passive', 'charge', 'ice', 28, 1.8, ['#e8e8f0', '#6a6f77', '#9fe3ff'], [d('hide', 1, 2, 4), d('horn', 0.4), d('meat', 0.9, 1, 3)], 'Toison de givre', 'Bête laineuse qui supporte les pires blizzards.', { pack: [2, 4], spawn: 3 }],
  ['pingouin', 'Pingouin-mécha', ['snow', 'coast'], 'biped', 'skittish', 'melee', 'none', 26, 0.6, ['#1e1f24', '#f4f4f8', '#ffb53f'], [d('scrap', 0.8, 1, 2), d('feather', 0.6)], 'Nageoire chromée', 'Glisse sur le ventre à toute vitesse.', { pack: [3, 6], spawn: 3 }],
  ['loupblizzard', 'Loup-blizzard', ['snow'], 'quad', 'hostile', 'melee', 'ice', 31, 1.2, ['#dff6ff', '#5f7a9a', '#5fc8ff'], [d('hide', 1), d('fang', 0.6), d('frostcore', 0.25)], 'Croc de glace', 'Surgit des bourrasques en meute silencieuse.', { pack: [3, 5], spawn: 2, night: true }],
  ['titanglace', 'Titan de glace', ['snow'], 'golem', 'neutral', 'melee', 'ice', 35, 2.8, ['#bfeaff', '#6fbde6', '#ffffff'], [d('ice', 1, 3, 6), d('frostshard', 0.5, 1, 2), d('frostcore', 0.4)], 'Cœur de glacier', 'Colosse de glace éternelle. Lent mais terrible.', { spawn: 1 }],
  ['chouette', 'Chouette des neiges', ['snow'], 'bird', 'neutral', 'ranged', 'ice', 29, 0.8, ['#f4f4f8', '#c8d0d8', '#5fc8ff'], [d('feather', 1, 2, 3), d('frostshard', 0.2)], 'Plume de blizzard', 'Lance des plumes gelées depuis les hauteurs.', { flying: true, spawn: 2 }],
  // Terres d'Ignis
  ['salamandre', 'Salamandre-braise', ['volcano'], 'serpent', 'hostile', 'ranged', 'fire', 35, 1.0, ['#3a1a10', '#ff6a20', '#ffd23f'], [d('scale', 1, 1, 2), d('embercore', 0.3), d('ess_fire', 0.15)], 'Queue ardente', 'Crache de petites boules de feu.', { pack: [2, 3], spawn: 3 }],
  ['golemmagma', 'Golem de magma', ['volcano'], 'golem', 'hostile', 'melee', 'fire', 40, 2.6, ['#2a1a1a', '#ff5a10', '#ffb53f'], [d('basalt', 1, 3, 5), d('magmashard', 0.5), d('embercore', 0.4)], 'Cœur de magma', 'Roche en fusion animée par une colère ancienne.', { spawn: 1 }],
  ['chauvesouris', 'Chauve-souris de cendre', ['volcano', 'crystal'], 'bird', 'hostile', 'leap', 'fire', 34, 0.6, ['#2a2a2a', '#5a3a3a', '#ff6a20'], [d('hide', 0.6), d('charcoal', 0.6)], 'Aile cendrée', 'Essaims tourbillonnants dans les fumerolles.', { flying: true, pack: [3, 6], night: true, spawn: 2 }],
  ['verlave', 'Ver de lave', ['volcano'], 'serpent', 'hostile', 'charge', 'fire', 38, 1.8, ['#5a2a1a', '#ff5a10', '#ffd23f'], [d('magmashard', 0.6, 1, 2), d('sulfur', 0.8, 1, 2), d('obsidian', 0.3)], 'Mandibule de lave', 'Nage dans la roche en fusion.', { spawn: 2 }],
  ['cracheur', 'Cracheur igné', ['volcano'], 'blob', 'neutral', 'explode', 'fire', 36, 1.0, ['#ff8a3a', '#3a1a10', '#ffd23f'], [d('sulfur', 1, 1, 3), d('ess_fire', 0.25)], 'Bulle de soufre', 'Explose violemment quand on s’en approche trop.', { spawn: 2 }],
  // Partout la nuit (Néant)
  ['ombre', 'Ombre du Néant', ['void', 'plains', 'forest', 'desert', 'snow', 'volcano', 'swamp', 'coast', 'crystal'], 'biped', 'hostile', 'melee', 'void', 0, 1.4, ['#1a0f2a', '#3a1a5a', '#c27bff'], [d('voidshard', 0.4), d('xpchip', 0.05)], 'Fumée du Néant', 'Silhouette d’énergie noire. Son niveau s’adapte à la région.', { night: true, spawn: 1 }],
  ['rodeur', 'Rôdeur du Néant', ['void', 'volcano', 'snow', 'crystal'], 'quad', 'hostile', 'leap', 'void', 0, 1.6, ['#120a1f', '#5a2a8a', '#ff4fd8'], [d('voidshard', 0.6, 1, 2)], 'Griffe du Néant', 'Prédateur du Néant qui bondit hors des ombres.', { night: true, spawn: 1 }],
];

const HP_PER_LVL = 14;
export const CREATURES: CreatureDef[] = ROWS.map(([id, name, biomes, body, behavior, attack, element, level, size, colors, drops, rareName, desc, extra]) => {
  const rare = 'rare_' + id;
  addRareDrop(rare, rareName, colors[2]);
  const bulky = body === 'golem' ? 1.8 : body === 'blob' || body === 'bird' || body === 'insect' ? 0.7 : 1;
  const lv = Math.max(1, level);
  return {
    id, name, desc, biomes, body, behavior, attack, element, level, size, colors, rare,
    hp: Math.round((24 + lv * HP_PER_LVL) * bulky * (0.6 + size * 0.4)),
    dmg: Math.round(5 + lv * 2.1 * (attack === 'explode' ? 2 : 1)),
    speed: (body === 'bird' ? 8 : body === 'golem' ? 3.2 : body === 'blob' ? 4.2 : 5.6) * (behavior === 'skittish' ? 1.35 : 1),
    drops: [...drops, d(rare, 0.03)],
    spawn: 1,
    ...extra,
  };
});
export const CREATURE: Record<string, CreatureDef> = Object.fromEntries(CREATURES.map((c) => [c.id, c]));

// ---------------------------------------------------------------- Boss
export interface BossAttack { id: string; name: string; kind: 'slam' | 'charge' | 'volley' | 'beam' | 'summon' | 'nova' | 'rain'; dmg: number; cooldown: number; telegraph: number; radius: number }
export interface BossDef extends Omit<CreatureDef, 'pack' | 'spawn' | 'night'> {
  title: string;
  arena: string; // identifiant du POI
  phases: number;
  attacks: BossAttack[];
  heart?: string;
  trophy: string;
  intro: string;
}

const atk = (id: string, name: string, kind: BossAttack['kind'], dmg: number, cooldown: number, telegraph: number, radius: number): BossAttack => ({ id, name, kind, dmg, cooldown, telegraph, radius });

type BRow = [id: string, name: string, title: string, biome: BiomeKey | 'void', arena: string, body: BodyPlan, element: Element, level: number, size: number, colors: [string, string, string], phases: number, attacks: BossAttack[], heart: string | undefined, intro: string, extraDrops: Drop[]];
const BROWS: BRow[] = [
  ['broyeur', 'Le Broyeur', 'Excavatrice déchaînée', 'plains', 'arena_plains', 'golem', 'none', 6, 3.2, ['#c8a030', '#3a3a3a', '#ff5f5f'], 2,
    [atk('slam', 'Écrasement', 'slam', 22, 4, 1.1, 5), atk('charge', 'Ruée de chenilles', 'charge', 28, 7, 1.2, 3), atk('volley', 'Gravats', 'volley', 12, 6, 0.8, 2)],
    undefined, 'Une ancienne machine minière, rendue folle par l’énergie du Néant.', [d('gear', 1, 4, 6), d('ironingot', 1, 3, 5), d('battery', 1)]],
  ['sylvaroth', 'Sylvaroth', 'Gardien corrompu de la forêt', 'forest', 'arena_forest', 'golem', 'earth', 12, 4, ['#4a3a2a', '#5fae45', '#c27bff'], 2,
    [atk('roots', 'Racines jaillissantes', 'rain', 26, 5, 1.2, 3), atk('slam', 'Coup de tronc', 'slam', 34, 4, 1, 6), atk('summon', 'Appel de la forêt', 'summon', 0, 14, 1.5, 0)],
    'heart_1', 'Le plus vieil arbre de Nova Cybel, empoisonné par le Néant.', [d('crystalwood', 1, 4, 8), d('ess_earth', 1, 2, 3)]],
  ['krakoral', 'Krakoral', 'Seigneur des récifs', 'coast', 'arena_coast', 'crab', 'storm', 16, 4, ['#ff6f91', '#3a4a5a', '#3fd0ff'], 2,
    [atk('pinch', 'Pince géante', 'slam', 36, 3.5, 0.9, 4.5), atk('bubble', 'Bulles électriques', 'volley', 18, 5, 0.8, 2), atk('wave', 'Raz-de-marée', 'nova', 30, 10, 1.6, 14)],
    'heart_2', 'Un crabe colossal dont la carapace abrite un récif entier.', [d('pearl', 1, 1, 3), d('coral', 1, 6, 10), d('ess_storm', 1, 2, 3)]],
  ['hydrax', 'Hydrax', 'Hydre des brumes', 'swamp', 'arena_swamp', 'serpent', 'toxic', 21, 4.5, ['#3a5a2a', '#a6e84a', '#c27bff'], 3,
    [atk('bite', 'Morsure triple', 'slam', 38, 3, 0.8, 4), atk('spit', 'Crachat acide', 'volley', 24, 4, 0.9, 3), atk('fog', 'Brume toxique', 'nova', 14, 12, 1.4, 16)],
    'heart_3', 'Une hydre à trois têtes qui règne sur le marais.', [d('venom', 1, 4, 6), d('toxgland', 1, 3, 4), d('scale', 1, 6, 10)]],
  ['scorpeon', 'Scorpéon', 'Empereur des sables', 'desert', 'arena_desert', 'insect', 'earth', 26, 4.2, ['#c86a2a', '#ffd23f', '#ff5f5f'], 2,
    [atk('sting', 'Dard perforant', 'beam', 48, 5, 1.1, 2.5), atk('burrow', 'Enfouissement', 'charge', 40, 9, 1.3, 5), atk('sand', 'Tempête de sable', 'rain', 20, 8, 1.2, 4)],
    'heart_4', 'Scorpion géant surgi des dunes à chaque éclipse.', [d('goldcrystal', 1, 2, 4), d('chitin', 1, 8, 12), d('ess_earth', 1, 2, 4)]],
  ['prismaraigne', 'Prismaraigne', 'Reine du canyon', 'crystal', 'arena_crystal', 'insect', 'storm', 31, 4, ['#3a2a5a', '#b98aff', '#6fe7ff'], 3,
    [atk('beam', 'Rayon prismatique', 'beam', 44, 6, 1.4, 2), atk('shards', 'Pluie d’éclats', 'rain', 28, 5, 1.1, 3.5), atk('brood', 'Couvée', 'summon', 0, 15, 1.5, 0)],
    'heart_5', 'Araignée colossale qui tisse le cristal en toiles mortelles.', [d('prism', 1, 1, 2), d('crystal', 1, 8, 12), d('lens', 1, 2, 3)]],
  ['glaciarque', 'Glaciarque', 'Monarque des Pics', 'snow', 'arena_snow', 'golem', 'ice', 37, 5, ['#dff6ff', '#5f7a9a', '#5fc8ff'], 3,
    [atk('slam', 'Poing glaciaire', 'slam', 55, 4, 1.1, 6), atk('spikes', 'Pics de glace', 'rain', 34, 6, 1.2, 3), atk('blizzard', 'Blizzard', 'nova', 26, 12, 1.6, 18)],
    'heart_6', 'Titan millénaire qui garde le sommet du monde.', [d('frostshard', 1, 4, 8), d('frostcore', 1, 2, 3), d('ess_ice', 1, 3, 4)]],
  ['magmorr', 'Magmorr', 'Cœur du volcan', 'volcano', 'arena_volcano', 'golem', 'fire', 43, 5.5, ['#2a1a1a', '#ff5a10', '#ffd23f'], 3,
    [atk('meteor', 'Pluie de météores', 'rain', 46, 6, 1.3, 4), atk('slam', 'Séisme de lave', 'nova', 40, 8, 1.4, 14), atk('breath', 'Souffle brûlant', 'beam', 52, 5, 1, 3)],
    'heart_7', 'La colère de la planète faite roche et feu.', [d('magmashard', 1, 4, 8), d('obsidian', 1, 4, 6), d('ess_fire', 1, 3, 4)]],
  ['vorax', 'Vorax', 'Dévoreur de lumière', 'void', 'citadel', 'biped', 'void', 50, 6, ['#120a1f', '#5a2a8a', '#ff4fd8'], 3,
    [atk('beam', 'Rayon du Néant', 'beam', 70, 5, 1.2, 2.5), atk('rain', 'Pluie d’ombres', 'rain', 50, 6, 1.2, 4), atk('nova', 'Effondrement', 'nova', 60, 11, 1.8, 20), atk('summon', 'Légion', 'summon', 0, 16, 1.5, 0)],
    undefined, 'L’entité qui a éteint Nova Cybel. Elle veut dévorer le Cœur.', [d('voidshard', 1, 10, 15), d('alloy', 1, 2, 3)]],
];

export const BOSSES: BossDef[] = BROWS.map(([id, name, title, biome, arena, body, element, level, size, colors, phases, attacks, heart, intro, extra]) => ({
  id, name, title, desc: intro, intro, biomes: [biome], arena, body, element, level, size, colors, phases, attacks, heart,
  behavior: 'hostile', attack: 'melee', rare: 'tr_' + id, trophy: 'tr_' + id,
  hp: Math.round(600 + level * level * 9), dmg: 10 + level * 2, speed: 5,
  drops: [d('tr_' + id), ...(heart ? [d(heart)] : []), d('xpchip', 1, 1, 2), d('noviumore', 1, 1, 3), ...extra],
}));
export const BOSS: Record<string, BossDef> = Object.fromEntries(BOSSES.map((b) => [b.id, b]));
