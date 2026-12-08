// Banc d'essai temporaire (remplacé par le vrai point d'entrée).
import * as THREE from 'three';
import { RenderPipeline } from './core/renderer';
import { loadSettings } from './core/settings';
import { World } from './world/world';
import { Input } from './core/input';
import { Player } from './entities/bee/player';
import { CameraRig } from './game/cameraRig';
import { defaultProfile, deriveStats } from './game/profile';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const rp = new RenderPipeline(canvas);
const settings = loadSettings();
const q = new URLSearchParams(location.search);
if (q.has('q')) settings.quality = Number(q.get('q')) as 0;
rp.applySettings(settings);
const world = new World(12345, rp.scene, rp.renderer, () => false);
world.applySettings(settings);
const input = new Input(canvas);
const profile = defaultProfile();
const player = new Player(profile, world);
rp.scene.add(player.rig.root);
player.teleport(Number(q.get('x') ?? 160), Number(q.get('z') ?? 40));
const camRig = new CameraRig(rp.camera);
camRig.yaw = Number(q.get('a') ?? 2.5);
world.sky.time = Number(q.get('t') ?? 0.36);
const st = deriveStats(profile, 1);
const timer = new THREE.Timer();
timer.connect(document);
const auto = q.get('auto');
let tt = 0;
if (q.get('mode') === 'car') { player.setTransform('car'); }
function frame(ts: number) {
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  tt += dt;
  input.poll();
  const l = input.takeLook();
  camRig.look(l.x, l.y);
  const mv = auto ? { x: Math.sin(tt * 0.5) * 0.3, y: 1 } : input.move;
  if (input.consume('transform')) player.setTransform(player.mode === 'car' ? 'robot' : 'car');
  if (q.has('pose')) { player.anim.attack = Number(q.get('pose')); player.anim.attackT = 0.45; }
  player.update(dt, { x: mv.x, y: mv.y, camYaw: camRig.moveYaw, jump: input.consume('jump'), jumpHeld: input.isHeld('jump'), sprint: input.isHeld('sprint'), boost: input.isHeld('boost'), faceCamera: false }, st, { car: true, doubleJump: true, glider: true }, 100, false);
  camRig.update(dt, player.pos, player.yaw, player.mode === 'car', player.speed, (x, z) => world.groundOrWater(x, z));
  world.update(dt, player.pos, rp.camera, rp.renderer, settings.viewDistance);
  rp.render(dt);
  input.endFrame();
  (window as unknown as { __p: unknown }).__p = player;
  (window as unknown as { __stats: unknown }).__stats = { ...rp.stats(), load: world.loadProgress, pos: player.pos.toArray().map((v) => +v.toFixed(1)) };
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
