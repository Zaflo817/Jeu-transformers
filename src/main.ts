// Banc d'essai temporaire du monde (remplacé par le vrai point d'entrée).
import * as THREE from 'three';
import { RenderPipeline } from './core/renderer';
import { loadSettings } from './core/settings';
import { World } from './world/world';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const rp = new RenderPipeline(canvas);
const settings = loadSettings();
const q = new URLSearchParams(location.search);
if (q.has('q')) settings.quality = Number(q.get('q')) as 0;
rp.applySettings(settings);
const world = new World(12345, rp.scene, rp.renderer, () => false);
world.applySettings(settings);
const px = Number(q.get('x') ?? 160), pz = Number(q.get('z') ?? 40);
const focus = new THREE.Vector3(px, world.gen.height(px, pz), pz);
world.sky.time = Number(q.get('t') ?? 0.36);
const cam = rp.camera;
const timer = new THREE.Timer();
timer.connect(document);
let ang = Number(q.get('a') ?? 0);
function frame(ts: number) {
  timer.update(ts);
  const dt = Math.min(0.05, timer.getDelta());
  ang += dt * 0.05;
  cam.position.set(focus.x + Math.cos(ang) * 22, focus.y + 9, focus.z + Math.sin(ang) * 22);
  cam.lookAt(focus.x, focus.y + 3, focus.z);
  world.update(dt, focus, cam, rp.renderer, settings.viewDistance);
  if (q.has('nopost')) rp.renderer.render(rp.scene, cam); else rp.render(dt);
  if (q.has('nofog')) rp.scene.fog = null;
  if (q.has('nosky')) world.sky.dome.visible = false;
  (window as unknown as { __stats: unknown }).__stats = { ...rp.stats(), load: world.loadProgress };
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
