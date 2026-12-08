// Les Novans : petits robots habitants de Nova Cybel.
import { BIOMES, type BiomeKey } from './biomes';

export type NpcRole = 'chief' | 'merchant' | 'smith' | 'resident' | 'scout' | 'guide' | 'keeper';

export interface NpcDef {
  id: string;
  name: string;
  role: NpcRole;
  home: string; // id de POI
  biome: BiomeKey | 'any';
  colors: [string, string, string];
  shape: 0 | 1 | 2 | 3; // silhouette (rond, haut, trapu, antennes)
  greet: string[];
  shop?: string; // id de boutique
}

const ROLE_NAMES: Record<NpcRole, string> = { chief: 'Chef', merchant: 'Marchand', smith: 'Forgeronne', resident: 'Habitant', scout: 'Éclaireuse', guide: 'Guide', keeper: 'Gardienne' };
export const roleLabel = (r: NpcRole) => ROLE_NAMES[r];

const NAMES: Record<BiomeKey, [string, string, string, string, string]> = {
  plains: ['Maïa', 'Boulon', 'Rivette', 'Tic', 'Pistache'],
  forest: ['Aubépine', 'Noisette', 'Ferrin', 'Mousse', 'Lichen'],
  desert: ['Sirocco', 'Datte', 'Mirabelle', 'Sablon', 'Oasis'],
  snow: ['Névé', 'Flocon', 'Givrine', 'Brrr', 'Igloo'],
  volcano: ['Pyros', 'Tison', 'Fournaise', 'Cendre', 'Étincelle'],
  swamp: ['Grenouille', 'Vasco', 'Brume', 'Roseau', 'Glouglou'],
  coast: ['Capitaine Ancre', 'Coquille', 'Marée', 'Embrun', 'Mousaillon'],
  crystal: ['Quartz', 'Prisma', 'Facette', 'Géode', 'Lumen'],
};
const GREET: Record<NpcRole, string[]> = {
  chief: ['Bienvenue, voyageur. Notre village a bien besoin d’aide.', 'Le Néant gagne du terrain chaque nuit…'],
  merchant: ['Des affaires en or, rien que pour toi !', 'Tout s’achète, tout se vend. Même les boulons.'],
  smith: ['Apporte-moi du minerai et je forgerai des merveilles.', 'Ta carrosserie a vu des jours meilleurs !'],
  resident: ['Bonjour ! Tu ne serais pas le robot jaune dont tout le monde parle ?', 'Fais attention la nuit, les ombres rôdent.', 'Tu as vu l’autruche géante ? Elle est trop mignonne !'],
  scout: ['Les terres plus loin sont dangereuses. Prépare-toi bien.', 'J’ai repéré un antre de gardien pas loin d’ici.'],
  guide: ['Je suis Orbis. Je veille sur toi depuis ton réveil.', 'Le Cœur de Cybel doit être reconstitué.'],
  keeper: ['Les quatre éléments t’attendent. Un seul choisira de te suivre.', 'Le Sanctuaire garde la mémoire des anciens.'],
};

const PALETTES: Record<BiomeKey, [string, string, string]> = {
  plains: ['#f2e3c8', '#6fae45', '#3fd0ff'], forest: ['#a0703f', '#5fae45', '#bfffb0'], desert: ['#ecd28f', '#c86a2a', '#ffd23f'],
  snow: ['#e8f4ff', '#5f7a9a', '#5fc8ff'], volcano: ['#5a3a3a', '#ff6a20', '#ffd23f'], swamp: ['#7a8a5a', '#3a5a2a', '#a6e84a'],
  coast: ['#f4f1ff', '#2f6fd0', '#ff6f91'], crystal: ['#e8e0f8', '#8a5cff', '#6fe7ff'],
};

const list: NpcDef[] = [];
const roles: NpcRole[] = ['chief', 'merchant', 'smith', 'resident', 'resident'];
for (const b of BIOMES) {
  NAMES[b.key].forEach((name, i) => {
    const role = roles[i];
    const pal = PALETTES[b.key];
    list.push({
      id: `${b.key}_${role === 'resident' ? 'res' + (i - 2) : role}`,
      name, role, home: 'village_' + b.key, biome: b.key,
      colors: i % 2 ? [pal[1], pal[0], pal[2]] : pal,
      shape: (i % 4) as 0 | 1 | 2 | 3,
      greet: GREET[role],
      shop: role === 'merchant' ? 'shop_' + b.key : role === 'smith' ? 'smith_' + b.key : undefined,
    });
  });
  if (b.key !== 'plains') list.push({ id: `${b.key}_scout`, name: 'Éclaireuse ' + b.village.split(' ').pop(), role: 'scout', home: 'camp_' + b.key, biome: b.key, colors: PALETTES[b.key], shape: 1, greet: GREET.scout });
}
list.push({ id: 'orbis', name: 'Orbis', role: 'guide', home: 'vault', biome: 'any', colors: ['#f4f4f8', '#3fd0ff', '#5ff3ff'], shape: 0, greet: GREET.guide });
list.push({ id: 'keeper', name: 'Sélène', role: 'keeper', home: 'sanctum', biome: 'plains', colors: ['#e8e0f8', '#c27bff', '#ffd23f'], shape: 1, greet: GREET.keeper });
list.push({ id: 'plumo_keeper', name: 'Grand-mère Plume', role: 'resident', home: 'nest', biome: 'plains', colors: ['#f2e3f7', '#ffb3d9', '#ffd23f'], shape: 2, greet: ['Cette autruche n’a confiance en personne… sauf peut-être un robot avec un cristal doré.'] });

export const NPCS = list;
export const NPC: Record<string, NpcDef> = Object.fromEntries(list.map((n) => [n.id, n]));
