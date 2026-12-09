// Point d'entrée provisoire : démarre directement une session solo (les menus arrivent avec l'UI).
// Paramètres de test : ?x&z (position) &a (caméra) &t (heure) &q (qualité) &el (élément) &lvl (niveau)
//   &plumo=1 (adoptée) &sp=<créature>[,n] (fait apparaître) &boss=<id> (téléporte à l'arène) &auto=1 (marche seule)
import * as THREE from 'three';
import { Input } from './core/input';
import { RenderPipeline } from './core/renderer';
import { isTouch, loadSettings } from './core/settings';
import { emptyMods } from './core/storage';
import { BOSS, CREATURE } from './data/creatures';
import { Game } from './game/game';
import { defaultProfile } from './game/profile';
import { newPlayerSave } from './game/save';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const rp = new RenderPipeline(canvas);
const settings = loadSettings();
const q = new URLSearchParams(location.search);
if (q.has('q')) settings.quality = Number(q.get('q')) as 0;
rp.applySettings(settings);
const input = new Input(canvas);

const save = newPlayerSave(defaultProfile());
save.unlocked.push('car', 'doubleJump', 'glider');
if (q.has('x')) save.pos = [Number(q.get('x')), 0, Number(q.get('z') ?? 0)];
if (q.has('lvl')) save.level = Number(q.get('lvl'));
if (q.has('el')) save.element = q.get('el');
if (q.get('plumo') === '1') save.plumo.adopted = true;
const bossId = q.get('boss');
const mods = emptyMods();

const game = new Game(rp, input, { seed: 12345, save, mods, settings, mobile: isTouch, localId: 'local', time: Number(q.get('t') ?? 0.36) });
if (q.has('a')) game.cam.yaw = Number(q.get('a'));
if (bossId && BOSS[bossId]) {
  const poi = game.world.gen.pois.find((p) => p.id === BOSS[bossId].arena);
  if (poi) { game.player.teleport(poi.x + 30, poi.z); game.hero.spawn.copy(game.player.pos); }
}
const sp = q.get('sp');
let spawned = false;

game.bus.on('toast', (t) => console.info('[toast]', t.text));

const timer = new THREE.Timer();
timer.connect(document);
const auto = q.get('auto');
let tt = 0;
function frame(ts: number): void {
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  tt += dt;
  input.poll();
  if (auto) { input.move.x = Math.sin(tt * 0.5) * 0.3; input.move.y = 1; }
  if (sp && !spawned && game.world.loadProgress > 0.99) {
    spawned = true;
    const [id, n] = sp.split(',');
    const def = CREATURE[id];
    if (def) for (let i = 0; i < Number(n ?? 1); i++) game.creatures.spawn(def, Math.max(1, def.level), game.player.pos.x + 8 + i * 2, game.player.pos.z + 6, i * 0.37);
  }
  game.update(dt);
  rp.render(dt);
  input.endFrame();
  const w = window as unknown as Record<string, unknown>;
  w.__game = game;
  w.__stats = { ...rp.stats(), load: game.world.loadProgress, pos: game.player.pos.toArray().map((v) => +v.toFixed(1)), hp: Math.round(game.hero.hp), creatures: game.creatures.list.length, boss: game.bosses.engaged?.state ?? null };
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
