// Recettes de fabrication, par poste.
import { BUILD_MATS, TIERS } from './items';

export type Station = 'hand' | 'workbench' | 'forge' | 'tech' | 'altar' | 'campfire';
export const STATION_NAMES: Record<Station, string> = { hand: 'Fabrication rapide', workbench: 'Établi', forge: 'Forge', tech: 'Atelier technique', altar: 'Autel élémentaire', campfire: 'Feu de camp' };

export interface Stack { id: string; n: number }
export interface Recipe { id: string; station: Station; out: Stack; inputs: Stack[]; level?: number }

const recipes: Recipe[] = [];
const s = (id: string, n = 1): Stack => ({ id, n });
const r = (station: Station, out: Stack, inputs: Stack[], level?: number) => recipes.push({ id: out.id + (recipes.some((x) => x.out.id === out.id) ? '_' + recipes.length : ''), station, out, inputs, level });

// --- À la main
r('hand', s('plank', 2), [s('wood')]);
r('hand', s('stick', 4), [s('wood')]);
r('hand', s('rope'), [s('fiber', 3)]);
r('hand', s('rope'), [s('vine', 2)]);
r('hand', s('cloth'), [s('fiber', 4)]);
r('hand', s('cloth', 2), [s('silk', 2)]);
r('hand', s('torch', 4), [s('stick', 2), s('resin')]);
r('hand', s('torch', 4), [s('stick', 2), s('charcoal')]);
r('hand', s('campfire'), [s('stone', 6), s('wood', 4)]);
r('hand', s('workbench'), [s('plank', 8), s('stone', 4)]);
r('hand', s('repair_s'), [s('herb', 2), s('scrap', 2)]);
r('hand', s('dye', 2), [s('petal', 3)]);
r('hand', s('dye', 2), [s('berries', 3)]);

// --- Établi : matériaux, blocs, mobilier, consommables simples
r('workbench', s('glass', 2), [s('sand', 4), s('charcoal')]);
r('workbench', s('brick', 4), [s('stone', 4), s('sand', 2)]);
r('workbench', s('crystalplank', 2), [s('crystalwood')]);
r('workbench', s('emberplank', 2), [s('emberwood')]);
const blockIn: Record<string, Stack[]> = {
  b_wood: [s('wood', 2)], b_plank: [s('plank', 3)], b_stone: [s('stone', 3)], b_brick: [s('brick', 3)], b_sandstone: [s('sandstone', 3)],
  b_ice: [s('ice', 3)], b_basalt: [s('basalt', 3)], b_glass: [s('glass', 2)], b_metal: [s('ironingot'), s('scrap', 2)], b_crystal: [s('crystal', 2)],
  b_novium: [s('noviumore'), s('glass', 2)], b_obsidian: [s('obsidian', 2)],
};
for (const m of BUILD_MATS) r('workbench', s(m.id, 6), blockIn[m.id] ?? [s('stone', 3), s('dye')]);
const furn: [string, Stack[], number?][] = [
  ['forge', [s('stone', 20), s('ironore', 6), s('charcoal', 4)], 3],
  ['techbench', [s('ironingot', 8), s('copperingot', 6), s('glass', 4), s('wire', 6)], 10],
  ['altar', [s('crystal', 10), s('goldbar', 2), s('elem_seal')], 14],
  ['bed', [s('plank', 8), s('cloth', 4)]], ['chest', [s('plank', 10), s('ironore', 1)]], ['bigchest', [s('plank', 12), s('ironingot', 4)], 8],
  ['lamp', [s('glass', 2), s('copperingot', 2), s('glowcap')]], ['table', [s('plank', 6)]], ['chair', [s('plank', 4)]], ['bench', [s('plank', 5), s('stick', 2)]],
  ['shelf', [s('plank', 6), s('stick', 2)]], ['flowerpot', [s('brick', 2), s('petal', 3)]], ['banner', [s('cloth', 3), s('dye', 2), s('stick')]],
  ['rug', [s('cloth', 4), s('dye', 2)]], ['door', [s('plank', 6), s('ironingot')]], ['sign', [s('plank', 2), s('stick')]], ['planter', [s('plank', 6), s('stone', 4), s('fiber', 4)]],
  ['plumostatue', [s('stone', 30), s('goldbar', 2), s('feather', 10)], 20], ['musicbox', [s('plank', 4), s('gear', 4), s('crystal', 2)], 12],
];
for (const [id, inputs, level] of furn) r('workbench', s(id), inputs, level);
r('workbench', s('bomb', 2), [s('sulfur', 2), s('charcoal', 2), s('cloth')], 8);
r('workbench', s('oil_harvest'), [s('resin', 2), s('slime', 2)]);
r('workbench', s('oil_warm', 2), [s('resin', 2), s('ess_fire')]);
r('workbench', s('oil_cool', 2), [s('frostresin'), s('ice', 2)]);
r('workbench', s('oil_filter', 2), [s('herb', 3), s('charcoal')]);
r('workbench', s('plumo_snack', 2), [s('berries', 4), s('acorn', 2)]);
for (const [k, from] of [['berry', 'berries'], ['wheat', 'fiber'], ['shroom', 'mushroom'], ['glow', 'glowcap'], ['melon', 'cactusflesh'], ['frost', 'frostberry']] as const) r('workbench', s('seed_' + k, 3), [s(from, 2)]);
for (const h of ['hat_flower', 'hat_straw', 'hat_crown', 'hat_beanie', 'hat_pirate', 'hat_crystal', 'hat_helmet', 'hat_star']) {
  const extra: Record<string, Stack[]> = {
    hat_flower: [s('petal', 6), s('fiber', 2)], hat_straw: [s('fiber', 8)], hat_crown: [s('goldbar', 1), s('crystal', 1)], hat_beanie: [s('cloth', 3), s('dye')],
    hat_pirate: [s('hide', 3), s('dye', 2)], hat_crystal: [s('crystal', 4), s('prism')], hat_helmet: [s('hide', 4), s('glass')], hat_star: [s('noviumbar'), s('feather', 4)],
  };
  r('workbench', s(h), extra[h], 4);
}

// --- Forge : métallurgie et équipement
r('forge', s('copperingot'), [s('copperore', 2), s('charcoal')]);
r('forge', s('ironingot'), [s('ironore', 2), s('charcoal')]);
r('forge', s('steel'), [s('ironingot', 2), s('charcoal', 2)], 12);
r('forge', s('goldbar'), [s('goldcrystal', 2), s('charcoal', 2)], 10);
r('forge', s('noviumbar'), [s('noviumore', 3), s('embercore')], 30);
r('forge', s('obsidianplate'), [s('obsidian', 3), s('magmashard')], 26);
r('forge', s('charcoal', 3), [s('wood', 4)]);
r('forge', s('glass', 4), [s('sand', 4)]);
const SLOT_COST: Record<string, number> = { head: 4, core: 7, arms: 4, legs: 5 };
const TIER_EXTRA: Stack[][] = [[s('wire', 2)], [s('hide', 2)], [s('hide', 2), s('gear', 2)], [s('gear', 3), s('charcoal', 4)], [s('lens'), s('crystalplank', 2)], [s('embercore'), s('steel', 2)], [s('battery', 2), s('circuit', 2)], [s('prism'), s('noviumbar', 2)]];
TIERS.forEach((t, ti) => {
  for (const slot of ['head', 'core', 'arms', 'legs']) r(ti === 0 ? 'workbench' : 'forge', s(`${slot}_${t.key}`), [s(t.mat, SLOT_COST[slot] + ti), ...TIER_EXTRA[ti]], t.lvl);
});

// --- Atelier technique : électronique, modules, consommables avancés
r('tech', s('circuit'), [s('copperingot'), s('wire', 2), s('glass')], 10);
r('tech', s('battery'), [s('copperingot', 2), s('sparkcore'), s('scrap', 2)], 10);
r('tech', s('lens'), [s('crystal', 2), s('glass')], 12);
r('tech', s('repair_m'), [s('repair_s', 2), s('circuit')], 10);
r('tech', s('repair_l'), [s('repair_m', 2), s('battery')], 20);
r('tech', s('repair_x'), [s('repair_l', 2), s('noviumbar')], 35);
r('tech', s('cell_s', 2), [s('sparkcore'), s('copperingot')], 10);
r('tech', s('cell_m'), [s('cell_s', 2), s('battery')], 18);
r('tech', s('cell_x'), [s('cell_m', 2), s('noviumore', 2)], 32);
r('tech', s('oil_speed'), [s('slime', 2), s('sparkcore')], 12);
r('tech', s('oil_force'), [s('embercore'), s('steel')], 16);
r('tech', s('oil_armor'), [s('steel'), s('resin', 3)], 16);
r('tech', s('oil_power'), [s('crystal', 2), s('battery')], 18);
r('tech', s('bomb_ice', 2), [s('bomb', 2), s('frostcore')], 20);
r('tech', s('bomb_mega'), [s('bomb', 4), s('magmashard', 2)], 30);
r('tech', s('recall', 2), [s('circuit'), s('crystal', 2)], 12);
r('tech', s('beacon'), [s('noviumbar', 2), s('circuit', 4), s('lens', 2)], 24);
r('tech', s('turret'), [s('steel', 6), s('circuit', 4), s('battery', 2)], 22);
const MODS: [string, Stack[], number][] = [
  ['mod_heater', [s('embercore'), s('copperingot', 4), s('circuit')], 20], ['mod_cooler', [s('frostcore'), s('copperingot', 4), s('circuit')], 28],
  ['mod_filter', [s('toxgland', 2), s('cloth', 4), s('circuit')], 10], ['mod_magnet', [s('ironingot', 6), s('battery')], 12],
  ['mod_battery', [s('battery', 3), s('circuit', 2)], 14], ['mod_turbo', [s('steel', 4), s('sparkcore', 3), s('circuit', 2)], 18],
  ['mod_regen', [s('herb', 10), s('circuit', 3), s('crystal', 3)], 20], ['mod_lens', [s('lens', 3), s('prism')], 26],
  ['mod_plating', [s('steel', 8), s('obsidianplate', 2)], 28], ['mod_harvester', [s('steel', 4), s('gear', 6)], 14],
  ['mod_allclimate', [s('mod_heater'), s('mod_cooler'), s('mod_filter'), s('noviumbar', 2)], 38], ['mod_plumo', [s('feather', 20), s('goldbar', 2), s('pearl')], 16],
];
for (const [id, inputs, level] of MODS) r('tech', s(id), inputs, level);

// --- Autel élémentaire
const ESS: Record<string, string> = { fire: 'ess_fire', ice: 'ess_ice', storm: 'ess_storm', earth: 'ess_earth' };
for (const el of Object.keys(ESS)) for (let t = 1; t <= 4; t++) {
  const prev = t > 1 ? [s(`cat_${el}_${t - 1}`)] : [s('crystal', 4)];
  r('altar', s(`cat_${el}_${t}`), [...prev, s(ESS[el], t * 3), ...(t >= 3 ? [s(t === 3 ? 'prism' : 'noviumbar', t - 2)] : [])], 8 + t * 8);
}
r('altar', s('alloy'), [s('noviumbar', 2), s('prism'), s('voidshard', 3)], 42);
r('altar', s('xpchip'), [s('relic'), s('crystal', 2)], 10);
r('altar', s('citadel_key'), [s('heart_1'), s('heart_2'), s('heart_3'), s('heart_4'), s('heart_5'), s('heart_6'), s('heart_7')], 45);
r('altar', s('mod_core'), [s('tr_vorax'), s('alloy', 3)], 50);

// --- Feu de camp : cuisine
r('campfire', s('grilled_mush'), [s('mushroom', 2)]);
r('campfire', s('berry_tart'), [s('berries', 4), s('crop_wheat', 2)]);
r('campfire', s('coco_milk'), [s('coconut')]);
r('campfire', s('cooked_meat'), [s('meat')]);
r('campfire', s('frost_sorbet'), [s('frostberry', 3), s('ice')]);
r('campfire', s('cactus_salad'), [s('cactusflesh', 2), s('herb')]);
r('campfire', s('cherry_jam', 2), [s('cherry', 5), s('crop_melon')]);
r('campfire', s('glow_soup'), [s('glowcap', 2), s('crop_shroom', 2), s('coco_milk')]);
r('campfire', s('feast'), [s('cooked_meat', 2), s('berry_tart'), s('glow_soup'), s('crop_melon', 2)]);
r('campfire', s('plumo_snack', 3), [s('crop_wheat', 3), s('berries', 2)]);

export const RECIPES = recipes;
export const recipesFor = (station: Station) => recipes.filter((x) => x.station === station);
