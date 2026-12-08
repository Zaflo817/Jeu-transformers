// Catalogue des objets de Nova Cybel (plus de 300).
export type ItemCat = 'resource' | 'material' | 'block' | 'furniture' | 'equipment' | 'consumable' | 'food' | 'seed' | 'quest' | 'trophy' | 'cosmetic';
export type Slot = 'head' | 'core' | 'arms' | 'legs' | 'module';
export type IconShape =
  | 'log' | 'ore' | 'gem' | 'ingot' | 'plank' | 'block' | 'orb' | 'leaf' | 'berry' | 'vial' | 'helm' | 'chest' | 'arm' | 'leg' | 'chip'
  | 'trophy' | 'shard' | 'feather' | 'claw' | 'gear' | 'seed' | 'mushroom' | 'coin' | 'dust' | 'rope' | 'cloth' | 'bone' | 'key' | 'shell'
  | 'bomb' | 'flame' | 'snow' | 'bolt' | 'rock' | 'heart' | 'hat' | 'box' | 'lamp' | 'bed' | 'table' | 'drop' | 'fruit' | 'stick' | 'eye';

export interface EquipStats { hp?: number; armor?: number; melee?: number; elemental?: number; energy?: number; speed?: number; harvest?: number; cold?: number; heat?: number; toxic?: number; loot?: number; regen?: number }

export interface ItemDef {
  id: string;
  name: string;
  cat: ItemCat;
  desc: string;
  stack: number;
  value: number;
  rarity: number; // 0 commun … 4 légendaire
  icon: { shape: IconShape; c1: string; c2: string };
  tier?: number;
  slot?: Slot;
  stats?: EquipStats;
  use?: { heal?: number; energy?: number; buff?: { stat: keyof EquipStats; amount: number; time: number }; plumo?: number; bomb?: number; recall?: boolean; xp?: number };
  block?: number; // index du matériau de construction
  furniture?: string;
  harvestTier?: number;
}

export const RARITY_NAMES = ['Commun', 'Peu commun', 'Rare', 'Épique', 'Légendaire'];
export const RARITY_COLORS = ['#c9d3dc', '#6fe08a', '#4fb4ff', '#c27bff', '#ffb53f'];

const items: ItemDef[] = [];
const index: Record<string, ItemDef> = Object.create(null);
const add = (d: Partial<ItemDef> & Pick<ItemDef, 'id' | 'name' | 'cat'>) => {
  if (index[d.id]) throw new Error('Objet en double : ' + d.id);
  const it: ItemDef = { desc: '', stack: 99, value: 2, rarity: 0, icon: { shape: 'box', c1: '#aaa', c2: '#666' }, ...d };
  items.push(it);
  index[it.id] = it;
};
const ic = (shape: IconShape, c1: string, c2 = '#333') => ({ shape, c1, c2 });

// ---------------------------------------------------------------- Ressources naturelles
const R: [string, string, IconShape, string, string, number, number, string][] = [
  ['wood', 'Bois', 'log', '#a0703f', '#6b4423', 1, 0, 'Matériau de base, obtenu en cassant des arbres.'],
  ['acorn', 'Gland', 'seed', '#b07a3a', '#5e3b18', 1, 0, 'Peut être planté. Plumo adore les grignoter.'],
  ['bark', 'Écorce', 'plank', '#d8d2c2', '#555', 1, 0, 'Écorce de bouleau souple.'],
  ['resin', 'Résine', 'drop', '#e8a53c', '#9a5a10', 2, 0, 'Sève collante de sapin. Sert de liant.'],
  ['frostresin', 'Résine givrée', 'drop', '#9fe3ff', '#3a8fb5', 6, 1, 'Résine qui ne gèle jamais.'],
  ['coconut', 'Noix de coco', 'fruit', '#7a5232', '#f2eadc', 3, 0, 'Se mange. Rafraîchissante.'],
  ['palmleaf', 'Palme', 'leaf', '#5fae45', '#2f6b25', 1, 0, 'Grande feuille fibreuse.'],
  ['charcoal', 'Charbon', 'rock', '#2c2c2c', '#555', 2, 0, 'Combustible pour la forge.'],
  ['cactusflesh', 'Pulpe de cactus', 'fruit', '#5fbf4a', '#2f7a25', 2, 0, 'Hydratante, un peu piquante.'],
  ['fiber', 'Fibre', 'rope', '#c8b878', '#7a6a38', 1, 0, 'Fibres végétales pour cordes et tissus.'],
  ['shroomcap', 'Chapeau de champignon', 'mushroom', '#9b3fd1', '#f2ead8', 3, 0, 'Chair épaisse de champignon géant.'],
  ['spores', 'Spores', 'dust', '#c9a4ff', '#7a4fb5', 4, 1, 'Poussière luminescente aux effets étranges.'],
  ['crystalwood', 'Bois de cristal', 'log', '#c8a8ff', '#6fe7ff', 8, 1, 'Bois translucide des arbres du canyon.'],
  ['crystal', 'Cristal', 'gem', '#9fe8ff', '#b46bff', 6, 1, 'Cristal résonant. Conduit l’énergie.'],
  ['vine', 'Liane', 'rope', '#5e7a2c', '#2e4a14', 2, 0, 'Liane solide des marais.'],
  ['emberwood', 'Bois de braise', 'log', '#3a2a25', '#ff6a20', 12, 2, 'Bois calciné qui garde la chaleur.'],
  ['petal', 'Pétale', 'leaf', '#ff9ec8', '#d6508e', 1, 0, 'Pétale parfumé, utilisé en teinture.'],
  ['cherry', 'Cerise d’Aube', 'berry', '#e0244a', '#5a8a2a', 3, 0, 'Douce et sucrée.'],
  ['stone', 'Pierre', 'rock', '#9a958b', '#5b5750', 1, 0, 'Pierre brute.'],
  ['flint', 'Silex', 'shard', '#6b6d70', '#2c2d30', 2, 0, 'Pierre tranchante.'],
  ['sandstone', 'Grès', 'rock', '#d9a066', '#9a6338', 2, 0, 'Pierre tendre du désert.'],
  ['sand', 'Sable', 'dust', '#ecd28f', '#b89a55', 1, 0, 'Sert à fabriquer le verre.'],
  ['ice', 'Glace', 'block', '#bfeaff', '#6fbde6', 2, 0, 'Bloc de glace éternelle.'],
  ['frostshard', 'Éclat de givre', 'shard', '#dff6ff', '#5fc8ff', 10, 2, 'Fragment glacé chargé d’énergie.'],
  ['basalt', 'Basalte', 'rock', '#3a3535', '#1c1a1a', 3, 0, 'Roche volcanique dense.'],
  ['obsidian', 'Obsidienne', 'shard', '#2a1f3a', '#8a5cff', 14, 2, 'Verre volcanique noir, très dur.'],
  ['sulfur', 'Soufre', 'dust', '#e8d84a', '#9a8a10', 4, 1, 'Explosif une fois raffiné.'],
  ['prism', 'Prisme pur', 'gem', '#ffffff', '#ff8ad8', 40, 3, 'Cristal parfait qui décompose la lumière.'],
  ['ironore', 'Minerai de fer', 'ore', '#a0684a', '#5b5750', 4, 0, 'À fondre dans une forge.'],
  ['copperore', 'Minerai de cuivre', 'ore', '#3fb59a', '#6e6a62', 3, 0, 'À fondre dans une forge.'],
  ['goldcrystal', 'Cristal doré', 'gem', '#ffd23f', '#ff9a1f', 25, 2, 'Rare et brillant. Certaines créatures en raffolent…'],
  ['noviumore', 'Minerai de Novium', 'ore', '#4dffe1', '#2c2838', 30, 3, 'La source d’énergie de Nova Cybel.'],
  ['stick', 'Bâton', 'stick', '#8a6a40', '#5a3a1a', 1, 0, 'Simple bâton.'],
  ['berries', 'Baies', 'berry', '#d8243a', '#3f7a2a', 2, 0, 'Se mangent. Plumo les adore.'],
  ['herb', 'Herbe médicinale', 'leaf', '#7fd36a', '#2f7a25', 3, 0, 'Utilisée dans les kits de soin.'],
  ['coral', 'Corail', 'shell', '#ff6f91', '#ff9f5a', 4, 0, 'Corail coloré de la côte.'],
  ['pearl', 'Perle', 'orb', '#f4f1ff', '#c9b8ff', 35, 3, 'Perle lustrée, très recherchée.'],
  ['mushroom', 'Champignon', 'mushroom', '#c58a4a', '#f2ead8', 2, 0, 'Comestible une fois cuit.'],
  ['glowcap', 'Champi-lueur', 'mushroom', '#5fffd0', '#2a5a50', 6, 1, 'Brille dans le noir.'],
  ['frostberry', 'Baie de givre', 'berry', '#4fb8ff', '#d8f0ff', 5, 1, 'Baie glacée revigorante.'],
];
for (const [id, name, shape, c1, c2, value, rarity, desc] of R) add({ id, name, cat: 'resource', icon: ic(shape, c1, c2), value, rarity, desc });

// ---------------------------------------------------------------- Butins de créatures
const D: [string, string, IconShape, string, string, number, number, string][] = [
  ['scrap', 'Ferraille', 'gear', '#8d939c', '#4a4e55', 2, 0, 'Pièces de robots sauvages.'],
  ['wire', 'Câble', 'rope', '#d87a3a', '#333', 3, 0, 'Câble de cuivre récupéré.'],
  ['gear', 'Engrenage', 'gear', '#c0c6cf', '#6a6f77', 4, 0, 'Engrenage de précision.'],
  ['hide', 'Cuir', 'cloth', '#a0703f', '#5b3a1a', 3, 0, 'Peau tannée de créature.'],
  ['feather', 'Plume', 'feather', '#f2f2f2', '#9ab0c8', 2, 0, 'Plume légère.'],
  ['scale', 'Écaille', 'shell', '#5fae9a', '#2f6b5a', 4, 0, 'Écaille résistante.'],
  ['chitin', 'Chitine', 'shell', '#6b5a3a', '#2c2418', 4, 0, 'Carapace d’insecte.'],
  ['venom', 'Venin', 'vial', '#8ae84a', '#2f6b10', 8, 1, 'Poison concentré.'],
  ['slime', 'Gelée', 'drop', '#7fe0a0', '#2f8a50', 2, 0, 'Gelée élastique.'],
  ['bone', 'Os', 'bone', '#efe6d2', '#9a8f78', 2, 0, 'Os solide.'],
  ['fang', 'Croc', 'claw', '#f2ecdc', '#8a7a5a', 5, 1, 'Croc acéré.'],
  ['horn', 'Corne', 'claw', '#d8c8a8', '#6b5a3a', 8, 1, 'Corne torsadée.'],
  ['silk', 'Soie', 'cloth', '#f4f4f8', '#b0b0c8', 5, 1, 'Soie ultra-résistante.'],
  ['glowingeye', 'Œil lumineux', 'eye', '#ffe85f', '#ff8a1f', 10, 1, 'Capteur optique encore actif.'],
  ['ess_fire', 'Essence de feu', 'flame', '#ff6a20', '#ffd23f', 15, 2, 'Énergie élémentaire brûlante.'],
  ['ess_ice', 'Essence de glace', 'snow', '#9fe3ff', '#ffffff', 15, 2, 'Énergie élémentaire glacée.'],
  ['ess_storm', 'Essence de foudre', 'bolt', '#ffe94f', '#8a5cff', 15, 2, 'Énergie élémentaire crépitante.'],
  ['ess_earth', 'Essence de terre', 'rock', '#a0703f', '#6fbf4a', 15, 2, 'Énergie élémentaire tellurique.'],
  ['sparkcore', 'Noyau d’étincelle', 'orb', '#9fe8ff', '#3fd0ff', 12, 1, 'Batterie naturelle d’une créature électrique.'],
  ['embercore', 'Noyau de braise', 'orb', '#ff8a3a', '#c0300a', 18, 2, 'Cœur brûlant d’une créature de lave.'],
  ['frostcore', 'Noyau de givre', 'orb', '#cff2ff', '#4fa8ff', 18, 2, 'Cœur glacé d’une créature des neiges.'],
  ['toxgland', 'Glande toxique', 'vial', '#a6e84a', '#5a2a7a', 9, 1, 'Organe toxique des marais.'],
  ['shell', 'Coquille', 'shell', '#ffd8c8', '#c88a7a', 3, 0, 'Coquille épaisse.'],
  ['ink', 'Encre', 'drop', '#2a2a4a', '#5f5fff', 4, 0, 'Encre profonde.'],
  ['magmashard', 'Éclat de magma', 'shard', '#ff5a10', '#3a1a10', 20, 2, 'Roche en fusion figée.'],
  ['voidshard', 'Éclat du Néant', 'shard', '#3a1a5a', '#c27bff', 30, 3, 'Fragment d’une énergie qui dévore la lumière.'],
  ['meat', 'Viande crue', 'fruit', '#d86a6a', '#8a2a2a', 2, 0, 'À cuire au feu de camp. Pour Plumo.'],
];
for (const [id, name, shape, c1, c2, value, rarity, desc] of D) add({ id, name, cat: 'resource', icon: ic(shape, c1, c2), value, rarity, desc });

// ---------------------------------------------------------------- Matériaux transformés
const M: [string, string, IconShape, string, string, number, number, string][] = [
  ['plank', 'Planche', 'plank', '#c8945a', '#8a5a2a', 2, 0, 'Bois scié.'],
  ['crystalplank', 'Planche de cristal', 'plank', '#d8c0ff', '#6fe7ff', 12, 1, 'Planche translucide.'],
  ['emberplank', 'Planche de braise', 'plank', '#4a2a20', '#ff6a20', 16, 2, 'Planche tiède au toucher.'],
  ['rope', 'Corde', 'rope', '#c8a868', '#7a5a28', 3, 0, 'Corde tressée.'],
  ['cloth', 'Tissu', 'cloth', '#e8e0c8', '#9a8a68', 4, 0, 'Tissu de fibres.'],
  ['glass', 'Verre', 'block', '#cfeaff', '#7ab8d8', 4, 0, 'Verre transparent.'],
  ['brick', 'Brique', 'block', '#b85a3a', '#6b2a1a', 3, 0, 'Brique cuite.'],
  ['copperingot', 'Lingot de cuivre', 'ingot', '#e08a4a', '#8a4a1a', 8, 0, 'Cuivre fondu.'],
  ['ironingot', 'Lingot de fer', 'ingot', '#c0c6cf', '#6a6f77', 10, 0, 'Fer fondu.'],
  ['steel', 'Acier', 'ingot', '#8fa8c0', '#3a4a5a', 20, 1, 'Fer renforcé au charbon.'],
  ['goldbar', 'Barre dorée', 'ingot', '#ffd23f', '#c08a10', 50, 2, 'Cristal doré raffiné.'],
  ['noviumbar', 'Barre de Novium', 'ingot', '#4dffe1', '#1a8a7a', 80, 3, 'Le métal le plus précieux de Nova Cybel.'],
  ['obsidianplate', 'Plaque d’obsidienne', 'shard', '#2a1f3a', '#8a5cff', 40, 2, 'Blindage volcanique.'],
  ['circuit', 'Circuit', 'chip', '#3fd06a', '#1a5a2a', 18, 1, 'Circuit imprimé.'],
  ['battery', 'Batterie', 'chip', '#ffd23f', '#3a3a3a', 25, 1, 'Stocke l’énergie.'],
  ['lens', 'Lentille', 'orb', '#cfeaff', '#4fb4ff', 22, 1, 'Lentille taillée dans le cristal.'],
  ['alloy', 'Alliage stellaire', 'ingot', '#c27bff', '#4dffe1', 150, 4, 'Alliage de Novium et de prisme.'],
  ['dye', 'Teinture', 'vial', '#ff5fa2', '#5fa2ff', 3, 0, 'Pour colorer les blocs.'],
];
for (const [id, name, shape, c1, c2, value, rarity, desc] of M) add({ id, name, cat: 'material', icon: ic(shape, c1, c2), value, rarity, desc });

// ---------------------------------------------------------------- Blocs de construction
export interface BuildMat { id: string; name: string; color: number; rough: number; metal: number; emissive: number; transparent?: boolean }
export const BUILD_MATS: BuildMat[] = [
  { id: 'b_wood', name: 'Bois', color: 0xb07a45, rough: 0.85, metal: 0, emissive: 0 },
  { id: 'b_plank', name: 'Parquet', color: 0xd09a5e, rough: 0.8, metal: 0, emissive: 0 },
  { id: 'b_stone', name: 'Pierre', color: 0x8f8a80, rough: 0.9, metal: 0, emissive: 0 },
  { id: 'b_brick', name: 'Brique', color: 0xb05a3a, rough: 0.85, metal: 0, emissive: 0 },
  { id: 'b_sandstone', name: 'Grès', color: 0xd9a066, rough: 0.9, metal: 0, emissive: 0 },
  { id: 'b_ice', name: 'Glace', color: 0xbfeaff, rough: 0.15, metal: 0, emissive: 0.05, transparent: true },
  { id: 'b_basalt', name: 'Basalte', color: 0x3a3535, rough: 0.8, metal: 0, emissive: 0 },
  { id: 'b_glass', name: 'Verre', color: 0xd8f0ff, rough: 0.05, metal: 0, emissive: 0, transparent: true },
  { id: 'b_metal', name: 'Métal', color: 0xa8b0ba, rough: 0.35, metal: 0.9, emissive: 0 },
  { id: 'b_crystal', name: 'Cristal', color: 0xb98aff, rough: 0.2, metal: 0, emissive: 0.6 },
  { id: 'b_novium', name: 'Novium lumineux', color: 0x4dffe1, rough: 0.3, metal: 0.2, emissive: 1.4 },
  { id: 'b_obsidian', name: 'Obsidienne', color: 0x2a1f3a, rough: 0.15, metal: 0.3, emissive: 0 },
  { id: 'b_red', name: 'Plastacier rouge', color: 0xd8343a, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_blue', name: 'Plastacier bleu', color: 0x2f6fd0, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_yellow', name: 'Plastacier jaune', color: 0xf2c230, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_green', name: 'Plastacier vert', color: 0x3fae4a, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_white', name: 'Plastacier blanc', color: 0xeeeeee, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_black', name: 'Plastacier noir', color: 0x1e1f24, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_pink', name: 'Plastacier rose', color: 0xff8ac8, rough: 0.45, metal: 0.1, emissive: 0 },
  { id: 'b_purple', name: 'Plastacier violet', color: 0x8a5cff, rough: 0.45, metal: 0.1, emissive: 0 },
];
BUILD_MATS.forEach((m, i) => add({ id: m.id, name: 'Bloc : ' + m.name, cat: 'block', block: i, icon: ic('block', '#' + m.color.toString(16).padStart(6, '0'), '#222'), value: 1 + (i > 8 ? 3 : 0), desc: 'Bloc de construction. En mode construction (B), choisis la forme.' }));

export const SHAPES = [
  { id: 'cube', name: 'Cube' }, { id: 'slab', name: 'Dalle' }, { id: 'slope', name: 'Pente' }, { id: 'pillar', name: 'Pilier' },
  { id: 'panel', name: 'Mur fin' }, { id: 'stairs', name: 'Escalier' }, { id: 'fence', name: 'Clôture' }, { id: 'arch', name: 'Arche' },
];

// ---------------------------------------------------------------- Mobilier
const F: [string, string, IconShape, string, string, number, string][] = [
  ['workbench', 'Établi', 'table', '#c8945a', '#5a3a1a', 10, 'Station de fabrication de base.'],
  ['forge', 'Forge', 'flame', '#5a5a5a', '#ff6a20', 30, 'Fond les minerais et forge l’équipement.'],
  ['techbench', 'Atelier technique', 'chip', '#3a4a5a', '#3fd0ff', 60, 'Fabrique circuits, modules et gadgets.'],
  ['altar', 'Autel élémentaire', 'orb', '#8a5cff', '#ffd23f', 120, 'Améliore et canalise l’élément.'],
  ['campfire', 'Feu de camp', 'flame', '#ff8a3a', '#6b4423', 4, 'Cuisine les aliments. Lumière la nuit.'],
  ['bed', 'Lit', 'bed', '#d8343a', '#e8e0c8', 15, 'Définit ton point de réapparition et permet de passer la nuit.'],
  ['chest', 'Coffre', 'box', '#a0703f', '#ffd23f', 8, 'Stocke 24 objets.'],
  ['bigchest', 'Grand coffre', 'box', '#6a6f77', '#3fd0ff', 30, 'Stocke 48 objets.'],
  ['lamp', 'Lampe', 'lamp', '#ffe85f', '#3a3a3a', 8, 'Éclaire les environs.'],
  ['torch', 'Torche', 'flame', '#ffb53f', '#6b4423', 2, 'Petite lumière.'],
  ['table', 'Table', 'table', '#c8945a', '#6b4423', 6, 'Une belle table.'],
  ['chair', 'Chaise', 'table', '#b07a45', '#6b4423', 4, 'Pour se reposer.'],
  ['bench', 'Banc', 'table', '#a0703f', '#5a3a1a', 5, 'Un banc de jardin.'],
  ['shelf', 'Étagère', 'box', '#b07a45', '#5a3a1a', 6, 'Décoration.'],
  ['flowerpot', 'Pot de fleurs', 'leaf', '#ff5f7e', '#b85a3a', 4, 'Décoration fleurie.'],
  ['banner', 'Bannière', 'cloth', '#3fd0ff', '#f2c230', 6, 'Aux couleurs de Bee.'],
  ['rug', 'Tapis', 'cloth', '#c27bff', '#f2c230', 6, 'Un tapis moelleux.'],
  ['door', 'Porte', 'plank', '#a0703f', '#ffd23f', 6, 'S’ouvre en interagissant.'],
  ['beacon', 'Balise de voyage', 'bolt', '#4dffe1', '#3a3a3a', 150, 'Point de voyage rapide personnel.'],
  ['plumostatue', 'Statue de Plumo', 'trophy', '#f2e3f7', '#ffb3d9', 80, 'Hommage à la meilleure autruche.'],
  ['musicbox', 'Boîte à musique', 'box', '#c27bff', '#ffd23f', 40, 'Joue une mélodie apaisante.'],
  ['sign', 'Panneau', 'plank', '#c8945a', '#333', 3, 'Pour indiquer le chemin.'],
  ['planter', 'Bac de culture', 'seed', '#6b4423', '#5fae45', 12, 'Plante des graines et récolte.'],
  ['turret', 'Tourelle de défense', 'gear', '#6a6f77', '#ff5f5f', 200, 'Attaque les créatures hostiles proches.'],
];
for (const [id, name, shape, c1, c2, value, desc] of F) add({ id, name, cat: 'furniture', furniture: id, icon: ic(shape, c1, c2), value, desc, stack: 20 });

// ---------------------------------------------------------------- Équipement par paliers
export const TIERS = [
  { key: 'rusty', name: 'rouillé', mat: 'scrap', col: '#9a7a5a', lvl: 1 },
  { key: 'copper', name: 'en cuivre', mat: 'copperingot', col: '#e08a4a', lvl: 4 },
  { key: 'iron', name: 'en fer', mat: 'ironingot', col: '#c0c6cf', lvl: 9 },
  { key: 'steel', name: 'en acier', mat: 'steel', col: '#8fa8c0', lvl: 15 },
  { key: 'crystal', name: 'de cristal', mat: 'crystal', col: '#b98aff', lvl: 22 },
  { key: 'obsidian', name: 'd’obsidienne', mat: 'obsidianplate', col: '#5a3a8a', lvl: 30 },
  { key: 'novium', name: 'en Novium', mat: 'noviumbar', col: '#4dffe1', lvl: 38 },
  { key: 'stellar', name: 'stellaire', mat: 'alloy', col: '#ffd23f', lvl: 45 },
];
const SLOTS: { slot: Slot; base: string; shape: IconShape; stat: (t: number) => EquipStats }[] = [
  { slot: 'head', base: 'Casque', shape: 'helm', stat: (t) => ({ hp: 10 + t * 14, armor: 0.01 + t * 0.008 }) },
  { slot: 'core', base: 'Plastron', shape: 'chest', stat: (t) => ({ hp: 20 + t * 24, armor: 0.02 + t * 0.014 }) },
  { slot: 'arms', base: 'Gantelets', shape: 'arm', stat: (t) => ({ melee: 3 + t * 5, harvest: 0.1 + t * 0.15 }) },
  { slot: 'legs', base: 'Jambières', shape: 'leg', stat: (t) => ({ hp: 8 + t * 10, speed: 0.02 + t * 0.012 }) },
];
TIERS.forEach((t, ti) => {
  for (const s of SLOTS) {
    add({ id: `${s.slot}_${t.key}`, name: `${s.base} ${t.name}`, cat: 'equipment', slot: s.slot, tier: ti, stats: s.stat(ti), stack: 1, value: 10 + ti * ti * 25, rarity: Math.min(4, Math.floor(ti / 2)), icon: ic(s.shape, t.col, '#222'), desc: `Équipement de palier ${ti + 1} (niveau conseillé ${t.lvl}).`, harvestTier: s.slot === 'arms' ? Math.min(4, ti) : undefined });
  }
});
// Catalyseurs élémentaires (module).
const ELEM = [['fire', 'feu', '#ff6a20'], ['ice', 'glace', '#9fe3ff'], ['storm', 'foudre', '#ffe94f'], ['earth', 'terre', '#a0703f']];
for (const [k, n, col] of ELEM) for (let t = 1; t <= 4; t++) add({ id: `cat_${k}_${t}`, name: `Catalyseur de ${n} ${['I', 'II', 'III', 'IV'][t - 1]}`, cat: 'equipment', slot: 'module', tier: t * 2, stats: { elemental: 6 * t, energy: 10 * t }, stack: 1, value: 60 * t * t, rarity: Math.min(4, t), icon: ic('orb', col, '#222'), desc: `Amplifie les pouvoirs de ${n}.` });
// Modules uniques.
const MOD: [string, string, EquipStats, number, string, string][] = [
  ['mod_heater', 'Réchauffeur', { cold: 1 }, 2, '#ff8a3a', 'Protège du froid des Pics Givrés.'],
  ['mod_cooler', 'Refroidisseur', { heat: 1 }, 2, '#9fe3ff', 'Protège de la chaleur des Terres d’Ignis.'],
  ['mod_filter', 'Filtre toxique', { toxic: 1 }, 1, '#a6e84a', 'Protège des gaz du Marais de Brumevase.'],
  ['mod_magnet', 'Aimant à butin', { loot: 0.25 }, 1, '#c0c6cf', 'Attire le butin et augmente les trouvailles.'],
  ['mod_battery', 'Batterie auxiliaire', { energy: 40 }, 1, '#ffd23f', 'Plus d’énergie pour tes pouvoirs.'],
  ['mod_turbo', 'Turbo', { speed: 0.12 }, 2, '#ff5f5f', 'Plus rapide, à pied comme sur roues.'],
  ['mod_regen', 'Nano-réparateurs', { regen: 2 }, 2, '#6fe08a', 'Répare lentement la carrosserie.'],
  ['mod_lens', 'Viseur prismatique', { elemental: 12 }, 2, '#b98aff', 'Concentre l’énergie des pouvoirs.'],
  ['mod_plating', 'Blindage ajouté', { armor: 0.06, hp: 40 }, 2, '#8fa8c0', 'Encaisse davantage de coups.'],
  ['mod_harvester', 'Foreuse', { harvest: 0.8 }, 1, '#e08a4a', 'Récolte nettement plus rapide.'],
  ['mod_allclimate', 'Module tout-climat', { cold: 1, heat: 1, toxic: 1 }, 3, '#4dffe1', 'Protection contre tous les climats.'],
  ['mod_plumo', 'Amulette de Plumo', { regen: 1, loot: 0.1 }, 2, '#ffb3d9', 'Un cadeau de Plumo. Porte-bonheur.'],
  ['mod_core', 'Cœur de Cybel', { hp: 120, elemental: 25, energy: 60, regen: 3 }, 4, '#ffffff', 'Le cœur reconstitué de la planète.'],
];
for (const [id, name, stats, rarity, col, desc] of MOD) add({ id, name, cat: 'equipment', slot: 'module', stats, stack: 1, value: 80 * (rarity + 1) ** 2, rarity, icon: ic('chip', col, '#222'), desc });

// ---------------------------------------------------------------- Consommables
const C: [string, string, IconShape, string, string, number, number, ItemDef['use'], string][] = [
  ['repair_s', 'Petit kit de réparation', 'vial', '#6fe08a', '#2a6a3a', 8, 0, { heal: 40 }, 'Répare 40 points.'],
  ['repair_m', 'Kit de réparation', 'vial', '#3fd06a', '#1a5a2a', 20, 1, { heal: 110 }, 'Répare 110 points.'],
  ['repair_l', 'Grand kit de réparation', 'vial', '#2fbf5a', '#0a4a1a', 45, 2, { heal: 260 }, 'Répare 260 points.'],
  ['repair_x', 'Nano-kit absolu', 'vial', '#ffffff', '#3fd06a', 120, 3, { heal: 9999 }, 'Répare entièrement.'],
  ['cell_s', 'Cellule d’énergie', 'bolt', '#3fd0ff', '#1a5a8a', 10, 0, { energy: 40 }, 'Rend 40 d’énergie.'],
  ['cell_m', 'Grande cellule d’énergie', 'bolt', '#1fb0ff', '#0a3a6a', 25, 1, { energy: 100 }, 'Rend 100 d’énergie.'],
  ['cell_x', 'Cellule de Novium', 'bolt', '#4dffe1', '#0a5a4a', 70, 2, { energy: 999 }, 'Recharge entièrement.'],
  ['oil_speed', 'Huile de vitesse', 'drop', '#ff5f5f', '#5a1a1a', 15, 1, { buff: { stat: 'speed', amount: 0.25, time: 120 } }, '+25 % de vitesse pendant 2 min.'],
  ['oil_force', 'Surcharge de force', 'drop', '#ff8a3a', '#5a2a0a', 18, 1, { buff: { stat: 'melee', amount: 20, time: 120 } }, '+20 dégâts de mêlée pendant 2 min.'],
  ['oil_armor', 'Vernis blindé', 'drop', '#8fa8c0', '#2a3a4a', 18, 1, { buff: { stat: 'armor', amount: 0.2, time: 120 } }, '-20 % de dégâts subis pendant 2 min.'],
  ['oil_power', 'Concentré élémentaire', 'drop', '#c27bff', '#3a1a5a', 22, 1, { buff: { stat: 'elemental', amount: 25, time: 120 } }, '+25 dégâts élémentaires pendant 2 min.'],
  ['oil_harvest', 'Lubrifiant de forage', 'drop', '#e08a4a', '#5a3a1a', 10, 0, { buff: { stat: 'harvest', amount: 1, time: 180 } }, 'Récolte deux fois plus vite pendant 3 min.'],
  ['oil_warm', 'Gel chauffant', 'drop', '#ff8a3a', '#ffd23f', 12, 0, { buff: { stat: 'cold', amount: 1, time: 240 } }, 'Protège du froid pendant 4 min.'],
  ['oil_cool', 'Gel réfrigérant', 'drop', '#9fe3ff', '#ffffff', 12, 0, { buff: { stat: 'heat', amount: 1, time: 240 } }, 'Protège de la chaleur pendant 4 min.'],
  ['oil_filter', 'Pastille filtrante', 'drop', '#a6e84a', '#ffffff', 10, 0, { buff: { stat: 'toxic', amount: 1, time: 240 } }, 'Protège des gaz toxiques pendant 4 min.'],
  ['bomb', 'Bombe', 'bomb', '#3a3a3a', '#ff5f5f', 12, 0, { bomb: 60 }, 'Explose et inflige 60 dégâts autour.'],
  ['bomb_ice', 'Bombe givrante', 'bomb', '#9fe3ff', '#3a3a3a', 20, 1, { bomb: 50 }, 'Explose et gèle les ennemis.'],
  ['bomb_mega', 'Méga-bombe', 'bomb', '#ff5f5f', '#ffd23f', 50, 2, { bomb: 220 }, 'Énorme explosion.'],
  ['recall', 'Téléporteur de rappel', 'bolt', '#c27bff', '#ffffff', 30, 1, { recall: true }, 'Te ramène à ton point de réapparition.'],
  ['xpchip', 'Puce de données', 'chip', '#ffd23f', '#3fd0ff', 40, 2, { xp: 250 }, 'Données anciennes : +250 XP.'],
];
for (const [id, name, shape, c1, c2, value, rarity, use, desc] of C) add({ id, name, cat: 'consumable', icon: ic(shape, c1, c2), value, rarity, use, desc, stack: 30 });

// ---------------------------------------------------------------- Nourriture (soigne un peu, nourrit Plumo)
const FO: [string, string, IconShape, string, number, number, string][] = [
  ['grilled_mush', 'Champignon grillé', 'mushroom', '#a0703f', 15, 10, 'Bien doré.'],
  ['berry_tart', 'Tarte aux baies', 'fruit', '#d8243a', 35, 25, 'La recette d’Aube.'],
  ['coco_milk', 'Lait de coco', 'vial', '#f2eadc', 20, 15, 'Doux et frais.'],
  ['cooked_meat', 'Grillade', 'fruit', '#8a4a2a', 40, 35, 'Plumo en raffole.'],
  ['frost_sorbet', 'Sorbet de givre', 'berry', '#4fb8ff', 50, 30, 'Glacé à souhait.'],
  ['cactus_salad', 'Salade de cactus', 'leaf', '#5fbf4a', 30, 20, 'Croquante.'],
  ['cherry_jam', 'Confiture de cerises', 'vial', '#e0244a', 45, 40, 'Délicieuse sur tout.'],
  ['glow_soup', 'Soupe lumineuse', 'vial', '#5fffd0', 70, 45, 'Fait briller les yeux.'],
  ['feast', 'Festin de Nova', 'fruit', '#ffd23f', 160, 100, 'Un repas digne d’un héros.'],
  ['plumo_snack', 'Friandise pour Plumo', 'seed', '#ffb3d9', 0, 80, 'Rend Plumo très heureuse.'],
];
for (const [id, name, shape, c1, heal, plumo, desc] of FO) add({ id, name, cat: 'food', icon: ic(shape, c1, '#222'), value: Math.round(heal / 3) + 3, use: { heal, plumo }, desc, stack: 30 });
// Aliments bruts mangeables.
for (const id of ['berries', 'cherry', 'coconut', 'cactusflesh', 'frostberry']) index[id].use = { heal: 10, plumo: 12 };

// ---------------------------------------------------------------- Graines et récoltes
const SE: [string, string, string][] = [['berry', 'baies', '#d8243a'], ['wheat', 'blé lumineux', '#ffd23f'], ['shroom', 'champignon', '#c58a4a'], ['glow', 'champi-lueur', '#5fffd0'], ['melon', 'melon solaire', '#ff9f43'], ['frost', 'baie de givre', '#4fb8ff']];
for (const [k, n, col] of SE) {
  add({ id: `seed_${k}`, name: `Graines de ${n}`, cat: 'seed', icon: ic('seed', col, '#6b4423'), value: 3, desc: `À planter dans un bac de culture.` });
  add({ id: `crop_${k}`, name: n[0].toUpperCase() + n.slice(1) + ' (récolte)', cat: 'food', icon: ic('fruit', col, '#2f7a25'), value: 6, use: { heal: 18, plumo: 15 }, desc: 'Récolte fraîche.' });
}

// ---------------------------------------------------------------- Objets de quête et trophées
const Q: [string, string, IconShape, string, string, string][] = [
  ['key_vault', 'Clé du Caveau', 'key', '#ffd23f', '#3a3a3a', 'Ouvre la salle scellée du Caveau de l’Éveil.'],
  ['orbis_core', 'Mémoire d’Orbis', 'chip', '#3fd0ff', '#ffffff', 'Une puce contenant des souvenirs.'],
  ['elem_seal', 'Sceau élémentaire', 'orb', '#ffffff', '#c27bff', 'Preuve de ta maîtrise élémentaire.'],
  ['heart_1', 'Fragment du Cœur — Sève', 'heart', '#6fe08a', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_2', 'Fragment du Cœur — Marée', 'heart', '#3fd0ff', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_3', 'Fragment du Cœur — Brume', 'heart', '#a6e84a', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_4', 'Fragment du Cœur — Dune', 'heart', '#ffd23f', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_5', 'Fragment du Cœur — Prisme', 'heart', '#c27bff', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_6', 'Fragment du Cœur — Givre', 'heart', '#dff6ff', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['heart_7', 'Fragment du Cœur — Braise', 'heart', '#ff6a20', '#ffffff', 'Fragment du Cœur de Cybel.'],
  ['citadel_key', 'Clé du Néant', 'key', '#3a1a5a', '#c27bff', 'Ouvre la barrière de la Citadelle.'],
  ['lost_gear', 'Engrenage perdu', 'gear', '#ffd23f', '#6a6f77', 'Appartient à quelqu’un d’Aube.'],
  ['letter', 'Lettre scellée', 'cloth', '#f2eadc', '#d8343a', 'Une lettre à livrer.'],
  ['relic', 'Relique ancienne', 'trophy', '#c0a060', '#5a4a2a', 'Vestige d’une civilisation disparue.'],
  ['ruin_key', 'Clé des ruines', 'key', '#9a958b', '#3fd0ff', 'Ouvre un coffre ancien dans les ruines.'],
];
for (const [id, name, shape, c1, c2, desc] of Q) add({ id, name, cat: 'quest', icon: ic(shape, c1, c2), value: 0, rarity: 2, desc, stack: 9 });
const TR: [string, string, string][] = [
  ['tr_broyeur', 'Trophée : Engrenage du Broyeur', '#c0c6cf'], ['tr_sylvaroth', 'Trophée : Couronne de Sylvaroth', '#6fe08a'], ['tr_krakoral', 'Trophée : Pince de Krakoral', '#ff6f91'],
  ['tr_hydrax', 'Trophée : Croc d’Hydrax', '#a6e84a'], ['tr_scorpeon', 'Trophée : Dard de Scorpéon', '#ffd23f'], ['tr_prismaraigne', 'Trophée : Œil de Prismaraigne', '#c27bff'],
  ['tr_glaciarque', 'Trophée : Couronne de Glaciarque', '#dff6ff'], ['tr_magmorr', 'Trophée : Cœur de Magmorr', '#ff6a20'], ['tr_vorax', 'Trophée : Noyau de Vorax', '#3a1a5a'],
];
for (const [id, name, col] of TR) add({ id, name, cat: 'trophy', icon: ic('trophy', col, '#222'), value: 500, rarity: 4, stack: 1, desc: 'Preuve d’une victoire légendaire. À exposer chez toi !' });

// Chapeaux de Plumo (cosmétiques).
const HATS: [string, string, string][] = [['hat_flower', 'Couronne de fleurs', '#ff9ec8'], ['hat_straw', 'Chapeau de paille', '#e8c878'], ['hat_crown', 'Petite couronne', '#ffd23f'], ['hat_beanie', 'Bonnet', '#d8343a'], ['hat_pirate', 'Tricorne', '#2a2a2a'], ['hat_crystal', 'Diadème de cristal', '#b98aff'], ['hat_helmet', 'Casque d’aviateur', '#a0703f'], ['hat_star', 'Étoile filante', '#4dffe1']];
HATS.forEach(([id, name, col]) => add({ id, name, cat: 'cosmetic', icon: ic('hat', col, '#222'), value: 40, rarity: 2, stack: 1, desc: 'Un chapeau pour Plumo !' }));
export const PLUMO_HATS = HATS.map(([id]) => id);

// Trophées de chasse rares (un par espèce, définis avec les créatures).
export function addRareDrop(id: string, name: string, col: string): void {
  if (index[id]) return;
  add({ id, name, cat: 'trophy', icon: ic('claw', col, '#222'), value: 30, rarity: 2, stack: 20, desc: 'Butin rare. Recherché par les collectionneurs.' });
}

export const ITEMS = items;
export const ITEM: Readonly<Record<string, ItemDef | undefined>> = index;
export const itemDef = (id: string): ItemDef => index[id] ?? index.scrap;
