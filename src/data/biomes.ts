// Les 8 régions de Nova Cybel. L'ordre définit l'identifiant numérique du biome.

export type BiomeKey = 'plains' | 'forest' | 'desert' | 'snow' | 'volcano' | 'swamp' | 'coast' | 'crystal';
export type Weather = 'clear' | 'rain' | 'snow' | 'sand' | 'ash' | 'mist' | 'sparkle';

export interface Biome {
  key: BiomeKey;
  name: string;
  village: string;
  /** Angle (degrés, 0 = nord) de la région sur la carte ; null = centre. */
  angle: number | null;
  levels: [number, number];
  ground: [number, number, number][]; // couleurs du sol (variations)
  rock: [number, number, number];
  fog: number;
  weather: Weather[];
  /** Végétation et décor : [id de prop, densité pour 1 000 m²]. */
  props: [string, number][];
  hazard?: 'cold' | 'heat' | 'toxic';
  music: number; // humeur musicale 0..7
}

const c = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

export const BIOMES: Biome[] = [
  {
    key: 'plains', name: "Vallée d'Aube", village: 'Aube', angle: null, levels: [1, 6],
    ground: [c(0x6fae3f), c(0x8cbf4a), c(0x5b9a39), c(0x9cc45a)], rock: c(0x8a8478), fog: 0xbfd9ee,
    weather: ['clear', 'clear', 'clear', 'rain'], music: 0,
    props: [['oak', 1.1], ['birch', 0.6], ['cherry', 0.12], ['boulder', 0.25], ['rock', 0.5], ['bush', 1.4], ['berrybush', 0.35], ['flowers', 3], ['fern', 0.6], ['iron', 0.05], ['copper', 0.08], ['goldnode', 0.012], ['mushroom', 0.2]],
  },
  {
    key: 'forest', name: "Forêt d'Émeraude", village: 'Sylvebourg', angle: 309, levels: [5, 12],
    ground: [c(0x3f7d32), c(0x4c8a36), c(0x356b2b), c(0x5a8f3a)], rock: c(0x6f6d63), fog: 0x9fc6a8,
    weather: ['clear', 'mist', 'rain', 'clear'], music: 1,
    props: [['oak', 3.2], ['pine', 2.2], ['birch', 1.2], ['giantshroom', 0.18], ['boulder', 0.3], ['rock', 0.4], ['bush', 2], ['berrybush', 0.5], ['fern', 4], ['mushroom', 1.2], ['flowers', 1], ['iron', 0.07], ['copper', 0.06], ['goldnode', 0.015]],
  },
  {
    key: 'desert', name: 'Désert de Cendrable', village: 'Oasis de Miraj', angle: 103, levels: [15, 24],
    ground: [c(0xe2c07a), c(0xd9a95e), c(0xe8cc8c), c(0xcf9d55)], rock: c(0xb9774a), fog: 0xf0d9a8,
    weather: ['clear', 'clear', 'sand'], music: 2,
    props: [['cactus', 0.5], ['palm', 0.08], ['sandrock', 0.6], ['dryshrub', 1], ['deadtree', 0.15], ['copper', 0.12], ['goldnode', 0.03], ['iron', 0.06], ['novium', 0.01]],
  },
  {
    key: 'snow', name: 'Pics Givrés', village: 'Frimas', angle: 0, levels: [28, 36],
    ground: [c(0xeef3f7), c(0xdfe8ef), c(0xf6f9fb), c(0xc9d6e0)], rock: c(0x6f7680), fog: 0xdbe6f0,
    weather: ['snow', 'snow', 'clear'], hazard: 'cold', music: 3,
    props: [['snowpine', 1.6], ['pine', 0.4], ['icerock', 0.5], ['boulder', 0.3], ['icespikes', 0.25], ['snowbush', 0.6], ['iron', 0.1], ['novium', 0.025], ['goldnode', 0.02]],
  },
  {
    key: 'volcano', name: "Terres d'Ignis", village: 'Braisecœur', angle: 154, levels: [34, 42],
    ground: [c(0x3a3230), c(0x2f2a2a), c(0x4a3a33), c(0x55453c)], rock: c(0x241f1f), fog: 0x5a4a44,
    weather: ['ash', 'ash', 'clear'], hazard: 'heat', music: 4,
    props: [['ashtree', 0.5], ['basalt', 0.8], ['lavavent', 0.12], ['deadtree', 0.3], ['iron', 0.08], ['novium', 0.05], ['goldnode', 0.03]],
  },
  {
    key: 'swamp', name: 'Marais de Brumevase', village: 'Vaseroc', angle: 257, levels: [12, 20],
    ground: [c(0x4d5e30), c(0x56663a), c(0x4a3f2a), c(0x5f6d3a)], rock: c(0x4d4a3f), fog: 0x8a9a78,
    weather: ['mist', 'rain', 'mist'], hazard: 'toxic', music: 5,
    props: [['willow', 1.4], ['deadtree', 0.5], ['reeds', 4], ['mushroom', 1.5], ['giantshroom', 0.3], ['bush', 0.8], ['fern', 1.5], ['rock', 0.2], ['copper', 0.05], ['goldnode', 0.015]],
  },
  {
    key: 'coast', name: 'Côte Corail', village: 'Port-Écume', angle: 206, levels: [8, 15],
    ground: [c(0x9ccc65), c(0xb5d67a), c(0x8bbf55), c(0xc4dc8a)], rock: c(0xa09a8a), fog: 0xbfe6f5,
    weather: ['clear', 'clear', 'rain'], music: 6,
    props: [['palm', 1.6], ['bush', 1], ['flowers', 1.2], ['coral', 0.8], ['rock', 0.4], ['boulder', 0.15], ['reeds', 0.5], ['copper', 0.06], ['goldnode', 0.015]],
  },
  {
    key: 'crystal', name: 'Canyon de Cristal', village: 'Prismaville', angle: 51, levels: [22, 30],
    ground: [c(0xa07ab8), c(0x8e6aa8), c(0xb88fc8), c(0x7f5f9a)], rock: c(0x6a4e7e), fog: 0xd8c4f0,
    weather: ['sparkle', 'clear'], music: 7,
    props: [['crystaltree', 0.6], ['crystalcluster', 0.7], ['boulder', 0.3], ['dryshrub', 0.4], ['novium', 0.04], ['goldnode', 0.03], ['iron', 0.05]],
  },
];

export const BIOME_INDEX: Record<BiomeKey, number> = Object.fromEntries(BIOMES.map((b, i) => [b.key, i])) as Record<BiomeKey, number>;
