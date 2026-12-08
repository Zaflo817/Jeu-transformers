// Histoire principale (prologue + 3 actes) et quêtes secondaires des villages.
import { BIOMES, type BiomeKey } from './biomes';
import { CREATURES, BOSSES } from './creatures';
import { PROPS } from './props';
import { PLUMO_HATS } from './items';
import type { Stack } from './recipes';

export type StepType = 'talk' | 'goto' | 'kill' | 'boss' | 'collect' | 'craft' | 'deliver' | 'action' | 'build';
export type ActionTarget = 'transform' | 'adopt' | 'choose' | 'ability' | 'glide' | 'scan' | 'sleep' | 'harvest' | 'equip' | 'doublejump';

export interface QuestStep { type: StepType; target?: string; n?: number; text: string; npc?: string }
export interface QuestReward { xp: number; novium: number; items: Stack[]; unlock?: 'car' | 'plumo' | 'element' | 'doubleJump' | 'glider' | 'scanner' | 'travel' }
export interface QuestDef {
  id: string;
  name: string;
  kind: 'main' | 'side';
  act: number;
  giver: string;
  prereq: string[];
  level: number;
  desc: string;
  intro: string[];
  outro: string;
  steps: QuestStep[];
  reward: QuestReward;
}

const quests: QuestDef[] = [];
const it = (id: string, n = 1): Stack => ({ id, n });
const step = (type: StepType, target: string | undefined, text: string, n = 1, npc?: string): QuestStep => ({ type, target, n, text, npc });
const Q = (q: Omit<QuestDef, 'outro' | 'intro'> & { intro?: string[]; outro?: string }) => quests.push({ intro: [], outro: 'Bien joué !', ...q });

// ---------------------------------------------------------------- Prologue
Q({ id: 'm01', name: 'Réveil', kind: 'main', act: 0, giver: 'orbis', prereq: [], level: 1,
  desc: 'Bee s’éveille dans un caveau oublié. Une petite sphère flottante l’observe.',
  intro: ['… Système en ligne. Bonjour, Bee.', 'Je suis Orbis. Tu as dormi très, très longtemps.', 'Le monde dehors a changé. Viens, je vais te montrer.'],
  steps: [step('goto', 'vault', 'Sors du Caveau de l’Éveil'), step('collect', 'wood', 'Frappe un arbre pour récolter du bois', 5), step('collect', 'stone', 'Frappe un rocher pour récolter de la pierre', 5)],
  reward: { xp: 60, novium: 10, items: [it('repair_s', 3)] }, outro: 'Tes servomoteurs répondent bien. Allons au village.' });
Q({ id: 'm02', name: 'Le village d’Aube', kind: 'main', act: 0, giver: 'orbis', prereq: ['m01'], level: 1,
  desc: 'Un village de Novans se trouve au bord de la rivière.',
  intro: ['Des petits robots vivent non loin d’ici : les Novans.', 'Leur chef, Maïa, saura nous dire ce qui s’est passé.'],
  steps: [step('goto', 'village_plains', 'Rejoins le village d’Aube'), step('talk', 'plains_chief', 'Parle à Maïa, la cheffe')],
  reward: { xp: 80, novium: 25, items: [it('berries', 5)], unlock: 'travel' }, outro: 'Un robot de l’Ancien Temps ! Alors la légende était vraie…' });
Q({ id: 'm03', name: 'Un toit pour Bee', kind: 'main', act: 0, giver: 'plains_chief', prereq: ['m02'], level: 2,
  desc: 'Maïa te conseille de t’installer. Chaque arbre abattu donne du bois pour bâtir.',
  intro: ['Ici, chacun construit sa maison de ses propres mains.', 'Fabrique un établi, puis pose quelques blocs. (Touche B)'],
  steps: [step('craft', 'workbench', 'Fabrique un établi (I → Fabrication)'), step('craft', 'b_wood', 'Fabrique des blocs de bois à l’établi'), step('build', undefined, 'Pose 10 blocs en mode construction', 10), step('craft', 'bed', 'Fabrique un lit')],
  reward: { xp: 120, novium: 30, items: [it('chest'), it('torch', 6)] }, outro: 'Voilà un chez-toi ! Ton lit sera ton point de réapparition.' });
Q({ id: 'm04', name: 'L’autruche sauvage', kind: 'main', act: 0, giver: 'plains_res1', prereq: ['m02'], level: 2,
  desc: 'Une autruche géante rôde près du Nid. Grand-mère Plume connaît son secret.',
  intro: ['Tu as vu l’autruche près du Nid ? Elle s’appelle Plumo !', 'Grand-mère Plume dit qu’elle adore ce qui brille…'],
  steps: [step('talk', 'plumo_keeper', 'Parle à Grand-mère Plume au Nid'), step('collect', 'goldcrystal', 'Trouve un cristal doré (dans les filons dorés)'), step('action', 'adopt', 'Offre le cristal doré à Plumo (E)')],
  reward: { xp: 150, novium: 20, items: [it('plumo_snack', 3), it('hat_flower')], unlock: 'plumo' }, outro: 'Plumo t’a adopté ! Elle te suivra partout et ne peut pas mourir : si elle est assommée, elle revient vite.' });
Q({ id: 'm05', name: 'Rouages', kind: 'main', act: 0, giver: 'plains_smith', prereq: ['m02'], level: 3,
  desc: 'Rivette la forgeronne pense pouvoir réactiver un ancien module de Bee.',
  intro: ['Ton châssis… il contient un module de transformation !', 'Rapporte-moi des engrenages de ces drones rouillés et je le répare.'],
  steps: [step('kill', 'rouillard', 'Neutralise des Rouillards', 3), step('deliver', 'gear', 'Apporte 2 engrenages à Rivette', 2, 'plains_smith'), step('action', 'transform', 'Transforme-toi en voiture (T)')],
  reward: { xp: 180, novium: 40, items: [it('cell_s', 3)], unlock: 'car' }, outro: 'Vroum ! Tu peux maintenant parcourir le monde à toute allure.' });

// ---------------------------------------------------------------- Acte I
Q({ id: 'm06', name: 'Le Sanctuaire', kind: 'main', act: 1, giver: 'plains_chief', prereq: ['m03', 'm04', 'm05'], level: 3,
  desc: 'Au sud-ouest se dresse le Sanctuaire des Éléments.',
  intro: ['Les anciens robots tiraient leur force des éléments.', 'Va au Sanctuaire. La gardienne Sélène t’y attend.'],
  steps: [step('goto', 'sanctum', 'Rends-toi au Sanctuaire des Éléments'), step('talk', 'keeper', 'Parle à Sélène')],
  reward: { xp: 150, novium: 30, items: [] } });
Q({ id: 'm07', name: 'L’élément', kind: 'main', act: 1, giver: 'keeper', prereq: ['m06'], level: 4,
  desc: 'Choisis l’élément qui guidera Bee : Feu, Glace, Foudre ou Terre. Ce choix est définitif.',
  intro: ['Quatre autels, quatre forces.', 'Le Feu brûle, la Glace fige, la Foudre fuse, la Terre tient bon.', 'Choisis avec ton cœur. Ce choix sera définitif.'],
  steps: [step('action', 'choose', 'Active l’un des quatre autels')],
  reward: { xp: 200, novium: 0, items: [it('elem_seal'), it('cell_s', 5)], unlock: 'element' }, outro: 'L’élément t’a reconnu. Ton premier pouvoir est éveillé (touche 1).' });
Q({ id: 'm08', name: 'Maîtrise', kind: 'main', act: 1, giver: 'keeper', prereq: ['m07'], level: 4,
  desc: 'Entraîne-toi à utiliser ton pouvoir contre les créatures sauvages.',
  steps: [step('action', 'ability', 'Utilise ton pouvoir élémentaire', 5), step('kill', 'glouton', 'Repousse des Gloutons verts', 5)],
  reward: { xp: 220, novium: 40, items: [it('repair_s', 4)] } });
Q({ id: 'm09', name: 'La Fosse du Broyeur', kind: 'main', act: 1, giver: 'plains_chief', prereq: ['m08'], level: 6,
  desc: 'Une machine folle saccage les champs d’Aube depuis sa fosse.',
  intro: ['Le Broyeur ! Une vieille excavatrice devenue folle.', 'Elle détruit nos champs chaque nuit. Arrête-la, Bee !'],
  steps: [step('goto', 'arena_plains', 'Rends-toi à la Fosse du Broyeur'), step('boss', 'broyeur', 'Vaincs le Broyeur')],
  reward: { xp: 600, novium: 120, items: [it('head_copper'), it('repair_m', 2)], unlock: 'doubleJump' }, outro: 'Un module de propulsion récupéré sur le Broyeur ! Tu peux faire un double saut.' });
Q({ id: 'm10', name: 'Le Cœur de Cybel', kind: 'main', act: 1, giver: 'orbis', prereq: ['m09'], level: 7,
  desc: 'Orbis révèle enfin la vérité sur le sommeil de Bee.',
  intro: ['Bee… il est temps que tu saches.', 'Le Néant a brisé le Cœur de Cybel en sept fragments.', 'Sept gardiens, corrompus, les protègent désormais. Reconstitue le Cœur, ou ce monde s’éteindra.', 'Tiens, j’ai réparé ton planeur dorsal. Saute puis maintiens Espace.'],
  steps: [step('talk', 'orbis', 'Écoute Orbis'), step('action', 'glide', 'Plane depuis une hauteur')],
  reward: { xp: 250, novium: 60, items: [it('mod_battery')], unlock: 'glider' } });

// ---------------------------------------------------------------- Acte II : les sept fragments
const ACT2: { b: BiomeKey; boss: string; heart: string; task: QuestStep[]; title: string; plea: string; reward: Stack[] }[] = [
  { b: 'forest', boss: 'sylvaroth', heart: 'heart_1', title: 'La forêt malade', plea: 'Les arbres pourrissent de l’intérieur. Un mal ronge Sylvaroth, le gardien.', task: [step('kill', 'araignee', 'Chasse les araignées corrompues', 6), step('collect', 'herb', 'Récolte des herbes médicinales', 8)], reward: [it('arms_iron'), it('repair_m', 3)] },
  { b: 'coast', boss: 'krakoral', heart: 'heart_2', title: 'Marée noire', plea: 'Nos bateaux ne reviennent plus. Quelque chose d’énorme rôde dans la baie.', task: [step('kill', 'pinceacier', 'Repousse les Pince-acier', 4), step('collect', 'coral', 'Ramasse du corail pour les filets', 10)], reward: [it('legs_iron'), it('pearl')] },
  { b: 'swamp', boss: 'hydrax', heart: 'heart_3', title: 'Le souffle du marais', plea: 'La brume est devenue mortelle. Il te faudra un filtre pour avancer.', task: [step('craft', 'mod_filter', 'Fabrique un Filtre toxique (Atelier technique)'), step('action', 'equip', 'Équipe le filtre en module')], reward: [it('core_iron'), it('oil_filter', 4)] },
  { b: 'desert', boss: 'scorpeon', heart: 'heart_4', title: 'Les sables chantants', plea: 'L’oasis s’assèche. Le Scorpéon a enfoui la source sous les dunes.', task: [step('kill', 'scorpion', 'Élimine les Scorpions-dards', 6), step('collect', 'cactusflesh', 'Rapporte de la pulpe de cactus', 6)], reward: [it('head_steel'), it('oil_speed', 3)] },
  { b: 'crystal', boss: 'prismaraigne', heart: 'heart_5', title: 'Résonance', plea: 'Les cristaux hurlent la nuit. La Prismaraigne tisse sa toile au fond du canyon.', task: [step('kill', 'tisseuse', 'Détruis les Tisseuses de cristal', 5), step('craft', 'lens', 'Fabrique une lentille pour voir à travers ses illusions')], reward: [it('arms_crystal'), it('mod_lens')] },
  { b: 'snow', boss: 'glaciarque', heart: 'heart_6', title: 'L’hiver éternel', plea: 'Le froid gèle les circuits. Sans réchauffeur, tu ne tiendras pas une minute là-haut.', task: [step('craft', 'mod_heater', 'Fabrique un Réchauffeur'), step('kill', 'loupblizzard', 'Repousse la meute de Loups-blizzard', 6)], reward: [it('core_crystal'), it('repair_l', 2)] },
  { b: 'volcano', boss: 'magmorr', heart: 'heart_7', title: 'La montagne en colère', plea: 'La lave avance vers Braisecœur. Seul un refroidisseur te protégera de la fournaise.', task: [step('craft', 'mod_cooler', 'Fabrique un Refroidisseur'), step('kill', 'golemmagma', 'Brise les Golems de magma', 4)], reward: [it('core_obsidian'), it('cell_x')] },
];
let prev = 'm10';
ACT2.forEach((a, i) => {
  const bi = BIOMES.find((x) => x.key === a.b)!;
  const boss = BOSSES.find((x) => x.id === a.boss)!;
  const lvl = bi.levels[0];
  const base = `m${11 + i * 3}`;
  Q({ id: base, name: `Vers ${bi.village}`, kind: 'main', act: 2, giver: i === 0 ? 'orbis' : `${ACT2[i - 1].b}_chief`, prereq: [prev], level: lvl,
    desc: `Le prochain fragment du Cœur se trouve dans la région : ${bi.name}.`,
    intro: [`Le signal du fragment vient de la région ${bi.name}.`, `Le village de ${bi.village} pourra sûrement t’aider.`],
    steps: [step('goto', 'village_' + a.b, `Rejoins ${bi.village}`), step('talk', `${a.b}_chief`, 'Parle au chef du village')],
    reward: { xp: 150 + lvl * 30, novium: 40 + lvl * 5, items: [] } });
  Q({ id: `m${12 + i * 3}`, name: a.title, kind: 'main', act: 2, giver: `${a.b}_chief`, prereq: [base], level: lvl + 1,
    desc: a.plea, intro: [a.plea, 'Aide-nous, et nous t’aiderons à atteindre le gardien.'], steps: a.task,
    reward: { xp: 250 + lvl * 40, novium: 60 + lvl * 8, items: a.reward } });
  Q({ id: `m${13 + i * 3}`, name: boss.name, kind: 'main', act: 2, giver: `${a.b}_scout`, prereq: [`m${12 + i * 3}`], level: boss.level,
    desc: `${boss.title}. ${boss.intro}`, intro: [`L’antre de ${boss.name} est tout près.`, 'Observe ses attaques : le sol s’illumine avant chaque coup.'],
    steps: [step('talk', `${a.b}_scout`, 'Parle à l’éclaireuse'), step('goto', 'arena_' + a.b, `Entre dans l’antre de ${boss.name}`), step('boss', boss.id, `Libère ${boss.name}`)],
    reward: { xp: 900 + boss.level * 60, novium: 200 + boss.level * 10, items: [it('xpchip')] }, outro: `${boss.name} est libéré du Néant. Un fragment du Cœur brille dans ses débris !` });
  prev = `m${13 + i * 3}`;
});

// ---------------------------------------------------------------- Acte III
Q({ id: 'm32', name: 'La clé du Néant', kind: 'main', act: 3, giver: 'orbis', prereq: [prev], level: 45,
  desc: 'Les sept fragments réunis peuvent ouvrir la barrière de la Citadelle.',
  intro: ['Les sept fragments… ils résonnent ensemble !', 'À l’autel élémentaire, ils formeront la Clé du Néant.'],
  steps: [step('craft', 'altar', 'Fabrique un autel élémentaire'), step('craft', 'citadel_key', 'Forge la Clé du Néant à l’autel')],
  reward: { xp: 2000, novium: 300, items: [it('repair_x', 2)] } });
Q({ id: 'm33', name: 'La Citadelle', kind: 'main', act: 3, giver: 'orbis', prereq: ['m32'], level: 47,
  desc: 'La Citadelle du Néant se dresse au nord de la vallée.',
  steps: [step('goto', 'citadel', 'Approche de la Citadelle du Néant'), step('kill', 'ombre', 'Traverse les légions d’ombres', 12)],
  reward: { xp: 2500, novium: 400, items: [it('cell_x', 2)] } });
Q({ id: 'm34', name: 'Vorax', kind: 'main', act: 3, giver: 'orbis', prereq: ['m33'], level: 50,
  desc: 'Le Dévoreur de lumière t’attend au sommet.',
  intro: ['C’est lui. Celui qui a éteint ce monde.', 'Je suis avec toi, Bee. Plumo aussi.'],
  steps: [step('boss', 'vorax', 'Vaincs Vorax')],
  reward: { xp: 10000, novium: 2000, items: [it('alloy', 2)] }, outro: 'La lumière revient sur Nova Cybel…' });
Q({ id: 'm35', name: 'Un monde rallumé', kind: 'main', act: 3, giver: 'orbis', prereq: ['m34'], level: 50,
  desc: 'Le Cœur de Cybel peut enfin battre de nouveau.',
  intro: ['Tu as réussi, Bee. Le monde respire.', 'Le Cœur t’appartient désormais. Et le monde entier aussi : explore, construis, vis.'],
  steps: [step('craft', 'mod_core', 'Reconstitue le Cœur de Cybel'), step('talk', 'plains_chief', 'Annonce la nouvelle à Aube')],
  reward: { xp: 5000, novium: 5000, items: [it('hat_star'), it('plumostatue')] }, outro: 'FIN… et le début de tout le reste.' });

// ---------------------------------------------------------------- Quêtes secondaires générées
const VILLAGE_INTRO: Record<BiomeKey, string> = { plains: 'm02', forest: 'm11', coast: 'm14', swamp: 'm17', desert: 'm20', crystal: 'm23', snow: 'm26', volcano: 'm29' };
// Indexés comme BIOMES : plaines, forêt, désert, neige, volcan, marais, côte, cristal.
const FOODS = ['grilled_mush', 'cooked_meat', 'cactus_salad', 'frost_sorbet', 'berry_tart', 'glow_soup', 'coco_milk', 'cherry_jam'];
const CRAFTS = ['bench', 'table', 'chest', 'rug', 'door', 'flowerpot', 'banner', 'lamp'];

for (const b of BIOMES) {
  const [lmin, lmax] = b.levels;
  const lv = (k: number) => Math.round(lmin + ((lmax - lmin) * k) / 7);
  const locals = CREATURES.filter((c) => c.biomes.includes(b.key) && c.id !== 'ombre' && c.id !== 'rodeur');
  const hostiles = locals.filter((c) => c.behavior === 'hostile' || c.behavior === 'neutral');
  const res = [...new Set(b.props.flatMap(([pid]) => PROPS.find((p) => p.id === pid)?.drops.map((d) => d.id) ?? []))];
  const chief = `${b.key}_chief`, merch = `${b.key}_merchant`, smith = `${b.key}_smith`, r1 = `${b.key}_res1`, r2 = `${b.key}_res2`;
  const pre = [VILLAGE_INTRO[b.key]];
  const rw = (k: number, items: Stack[]) => ({ xp: 80 + lv(k) * 28, novium: 25 + lv(k) * 7, items });
  const h0 = hostiles[0] ?? locals[0], h1 = hostiles[1] ?? locals[1] ?? h0, p0 = locals[0];
  const r0 = res[0], rB = res[Math.min(2, res.length - 1)], rC = res[Math.min(4, res.length - 1)];
  const id = (n: number) => `s_${b.key}_${n}`;
  const tierGear = ['legs_rusty', 'head_copper', 'arms_copper', 'legs_iron', 'head_steel', 'arms_crystal', 'legs_obsidian', 'head_novium'][Math.min(7, Math.floor(lmin / 6))];

  Q({ id: id(1), name: 'Nuisibles', kind: 'side', act: 2, giver: chief, prereq: pre, level: lv(0), desc: `Les ${h0.name}s menacent les abords de ${b.village}.`, steps: [step('kill', h0.id, `Repousse des ${h0.name}s`, 6)], reward: rw(0, [it('repair_s', 3)]) });
  Q({ id: id(2), name: 'Provisions', kind: 'side', act: 2, giver: merch, prereq: pre, level: lv(1), desc: 'Le marchand manque de marchandises.', steps: [step('collect', r0, 'Récolte des ressources locales', 12), step('deliver', r0, 'Livre-les au marchand', 12, merch)], reward: rw(1, [it('cell_s', 3)]) });
  Q({ id: id(3), name: 'Commande spéciale', kind: 'side', act: 2, giver: smith, prereq: [id(2)], level: lv(2), desc: 'La forge a besoin de matériaux rares.', steps: [step('collect', rB, 'Rassemble des matériaux', 8), step('craft', CRAFTS[BIOMES.indexOf(b)], 'Fabrique l’objet commandé'), step('deliver', CRAFTS[BIOMES.indexOf(b)], 'Livre la commande', 1, smith)], reward: rw(2, [it(tierGear)]) });
  Q({ id: id(4), name: 'Petite faim', kind: 'side', act: 2, giver: r1, prereq: pre, level: lv(3), desc: 'Un habitant rêve d’un bon petit plat.', steps: [step('craft', FOODS[BIOMES.indexOf(b)], 'Cuisine un plat au feu de camp'), step('deliver', FOODS[BIOMES.indexOf(b)], 'Apporte-le', 1, r1)], reward: rw(3, [it('plumo_snack', 2)]) });
  Q({ id: id(5), name: 'Le trésor des ruines', kind: 'side', act: 2, giver: r2, prereq: [id(1)], level: lv(4), desc: 'Une vieille relique dormirait dans des ruines proches.', steps: [step('goto', 'ruin', 'Explore des ruines anciennes'), step('collect', 'relic', 'Trouve une relique'), step('deliver', 'relic', 'Rapporte-la', 1, r2)], reward: rw(4, [it('xpchip')]) });
  Q({ id: id(6), name: 'Chasse au trophée', kind: 'side', act: 2, giver: chief, prereq: [id(1)], level: lv(5), desc: `Le chef veut une preuve de bravoure.`, steps: [step('kill', h1.id, `Chasse des ${h1.name}s`, 10), step('collect', rC, 'Rapporte un butin précieux', 4)], reward: rw(5, [it('oil_force', 2), it(PLUMO_HATS[BIOMES.indexOf(b)])]) });
  Q({ id: id(7), name: 'Recensement', kind: 'side', act: 2, giver: r1, prereq: [id(4)], level: lv(6), desc: 'Un habitant étudie la faune locale.', steps: [step('action', 'scan', `Scanne la faune (Q)`, 3), step('kill', p0.id, `Observe de près un ${p0.name}`, 1)], reward: rw(6, [it('lens')]) });
  Q({ id: id(8), name: 'Un nouveau quartier', kind: 'side', act: 2, giver: chief, prereq: [id(3), id(6)], level: lv(7), desc: `${b.village} s’agrandit et compte sur tes talents de bâtisseur.`, steps: [step('build', undefined, 'Construis une maison (40 blocs)', 40), step('craft', 'lamp', 'Fabrique une lampe pour l’éclairer')], reward: rw(7, [it('beacon')]) });
}

export const QUESTS = quests;
export const QUEST: Record<string, QuestDef> = Object.fromEntries(quests.map((q) => [q.id, q]));
