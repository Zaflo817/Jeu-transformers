// Assemble le monde : génération, workers, terrain, décor, herbe, eau, ciel, collisions.
import * as THREE from 'three';
import { WorldGen } from './worldgen';
import { WorkerPool } from './workers';
import { Terrain } from './terrain';
import { Vegetation } from './vegetation';
import { Grass } from './grass';
import { Water } from './water';
import { Sky } from './sky';
import { CollisionWorld } from './collision';
import { QUALITY_PRESETS, type Settings } from '../core/settings';
import type { MapResult } from './terrainBuild';
import { BIOMES } from '../data/biomes';

export class World {
  readonly gen: WorldGen;
  readonly pool: WorkerPool;
  readonly collision = new CollisionWorld();
  readonly terrain: Terrain;
  readonly vegetation: Vegetation;
  readonly grass: Grass;
  readonly water = new Water();
  readonly sky: Sky;
  readonly root = new THREE.Group();
  map: MapResult | null = null;
  readonly mapReady: Promise<MapResult>;
  biome = 0;
  private biomeTimer = 0;

  constructor(seed: number, private scene: THREE.Scene, renderer: THREE.WebGLRenderer, isBroken: (key: string) => boolean) {
    this.gen = new WorldGen(seed);
    this.pool = new WorkerPool(seed);
    this.terrain = new Terrain(this.pool, this.gen);
    this.vegetation = new Vegetation(this.pool, this.collision, isBroken);
    this.grass = new Grass(this.gen, (x, z) => this.terrain.heightAt(x, z));
    this.sky = new Sky(scene, renderer);
    this.root.add(this.terrain.group, this.vegetation.group, this.grass.mesh, this.water.mesh);
    scene.add(this.root);
    this.mapReady = this.pool.request<MapResult>({ type: 'map', size: 512 }).then((m) => {
      this.map = m;
      this.water.setHeightMap(m.heights, m.size);
      return m;
    });
  }

  applySettings(s: Settings): void {
    const q = QUALITY_PRESETS[s.quality];
    this.terrain.viewDistance = s.viewDistance;
    this.vegetation.range = q.propRange;
    this.vegetation.nearRange = Math.min(160, q.propRange * 0.4);
    this.vegetation.setShadows(q.shadows > 0);
    this.terrain.castShadows = q.shadows > 0;
    this.grass.density = q.grass;
    this.sky.setShadowQuality(q.shadows);
  }

  heightAt(x: number, z: number): number { return this.terrain.heightAt(x, z); }

  /** Sol effectif (terrain ou eau) pour les créatures qui ne nagent pas. */
  groundOrWater(x: number, z: number): number { return Math.max(this.terrain.heightAt(x, z), 0); }

  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera, renderer: THREE.WebGLRenderer, viewDistance: number, timeScale = 1): void {
    this.terrain.update(camera.position.x, camera.position.z, camera.position.y);
    this.vegetation.update(focus.x, focus.z, dt);
    this.grass.update(focus.x, focus.z, dt);
    this.sky.update(dt, focus, camera, renderer, viewDistance, timeScale);
    this.water.update(dt, camera, viewDistance, this.sky.night);
    this.biomeTimer -= dt;
    if (this.biomeTimer <= 0) {
      this.biomeTimer = 0.5;
      this.biome = this.gen.biomeAt(focus.x, focus.z);
      this.sky.setBiomeFog(BIOMES[this.biome].fog);
    }
  }

  get loadProgress(): number {
    const t = this.terrain.loadedRatio;
    const v = this.vegetation.totalChunks ? this.vegetation.loadedChunks / this.vegetation.totalChunks : 0;
    return Math.min(1, t * 0.6 + v * 0.3 + (this.map ? 0.1 : 0));
  }

  dispose(): void {
    this.scene.remove(this.root);
    this.terrain.dispose();
    this.pool.dispose();
    this.sky.dispose();
  }
}
