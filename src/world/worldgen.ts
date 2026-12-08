// Génération déterministe du monde de Nova Cybel. Ce module est partagé par le thread principal
// (collisions, IA, carte) et le worker de chunks (géométrie, décor). Aucune dépendance à three.js.
import { createNoise2D, fbm, ridged, smoothstep, lerp, mulberry32, type Noise2D } from '../core/noise';
import { BIOMES, BIOME_INDEX, type BiomeKey } from '../data/biomes';

export const WORLD_HALF = 4500; // monde de 9 × 9 km = 81 km²
export const SEA_LEVEL = 0;
export const CHUNK_SIZE = 128;

export interface Region { biome: number; x: number; z: number; name: string }

export type PoiKind = 'vault' | 'village' | 'nest' | 'sanctum' | 'arena' | 'ruin' | 'citadel' | 'fragment' | 'camp' | 'tower';
export interface Poi {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  z: number;
  biome: number;
  flatten: number; // rayon d'aplanissement (0 = aucun)
  h: number; // hauteur cible (après génération)
}

export interface Sample { h: number; biome: number; color: [number, number, number]; slope: number }

const BLEND = 230; // largeur de transition entre régions (m)
const BIOME_COUNT = BIOMES.length;

export class WorldGen {
  readonly seed: number;
  readonly regions: Region[] = [];
  readonly pois: Poi[] = [];
  readonly volcano: { x: number; z: number };
  private nA: Noise2D; private nB: Noise2D; private nC: Noise2D; private nD: Noise2D;
  private nWarpX: Noise2D; private nWarpZ: Noise2D; private nRiver: Noise2D; private nEdge: Noise2D;
  private weights = new Float32Array(BIOME_COUNT);
  private flat: Poi[] = [];

  constructor(seed: number) {
    this.seed = seed >>> 0;
    const s = this.seed;
    this.nA = createNoise2D(s + 1); this.nB = createNoise2D(s + 2); this.nC = createNoise2D(s + 3); this.nD = createNoise2D(s + 4);
    this.nWarpX = createNoise2D(s + 5); this.nWarpZ = createNoise2D(s + 6); this.nRiver = createNoise2D(s + 7); this.nEdge = createNoise2D(s + 8);
    const rnd = mulberry32(s ^ 0x5eed);

    // Régions : centre + 7 régions en couronne (angles fixes pour que l'histoire garde ses repères).
    for (let i = 0; i < BIOME_COUNT; i++) {
      const b = BIOMES[i];
      if (b.angle === null) { this.regions.push({ biome: i, x: 0, z: 0, name: b.name }); continue; }
      const a = ((b.angle + (rnd() - 0.5) * 10) * Math.PI) / 180;
      const r = 2550 + (rnd() - 0.5) * 300;
      this.regions.push({ biome: i, x: Math.sin(a) * r, z: -Math.cos(a) * r, name: b.name });
    }
    const vr = this.regionOf('volcano');
    this.volcano = { x: vr.x * 1.08, z: vr.z * 1.08 };
    this.placePois(rnd);
  }

  regionOf(key: BiomeKey): Region { return this.regions[BIOME_INDEX[key]]; }

  private placePois(rnd: () => number): void {
    const add = (id: string, kind: PoiKind, name: string, x: number, z: number, flatten: number) => {
      const biome = this.biomeAtRaw(x, z);
      this.pois.push({ id, kind, name, x, z, biome, flatten, h: 0 });
    };
    // Vallée centrale : lieux du prologue et de l'acte I.
    add('vault', 'vault', "Caveau de l'Éveil", -240, 260, 40);
    add('village_plains', 'village', 'Aube', 160, -60, 95);
    add('nest', 'nest', 'Nid de Plumo', 430, 280, 22);
    add('sanctum', 'sanctum', 'Sanctuaire des Éléments', -520, -560, 45);
    add('arena_plains', 'arena', "Fosse du Broyeur", 780, -760, 60);
    add('citadel', 'citadel', 'Citadelle du Néant', 80, -1250, 120);

    for (let i = 0; i < BIOME_COUNT; i++) {
      const r = this.regions[i], b = BIOMES[i];
      if (b.angle === null) continue;
      const len = Math.hypot(r.x, r.z), ux = r.x / len, uz = r.z / len;
      const px = -uz, pz = ux;
      const vx = r.x * 0.78 + px * 180, vz = r.z * 0.78 + pz * 180;
      add('village_' + b.key, 'village', b.village, vx, vz, 95);
      const ax = b.key === 'volcano' ? this.volcano.x - ux * 520 : r.x * 1.18 - px * 260;
      const az = b.key === 'volcano' ? this.volcano.z - uz * 520 : r.z * 1.18 - pz * 260;
      add('arena_' + b.key, 'arena', 'Antre du gardien', ax, az, 70);
      add('camp_' + b.key, 'camp', 'Camp d’éclaireurs', r.x * 0.95 + px * 520, r.z * 0.95 + pz * 520, 26);
    }
    // Ruines, tours et fragments de mémoire répartis dans tout le monde.
    let ruin = 0, frag = 0, tower = 0;
    for (let i = 0; i < 400 && (ruin < 32 || frag < 60 || tower < 12); i++) {
      const x = (rnd() * 2 - 1) * 3500, z = (rnd() * 2 - 1) * 3500;
      const h = this.rawHeight(x, z);
      if (h < 4) continue;
      if (this.pois.some((p) => Math.hypot(p.x - x, p.z - z) < 260)) continue;
      if (tower < 12 && i % 5 === 0) { add('tower_' + tower, 'tower', 'Tour-relais', x, z, 18); tower++; continue; }
      if (ruin < 32 && i % 2 === 0) { add('ruin_' + ruin, 'ruin', 'Ruines anciennes', x, z, 34); ruin++; continue; }
      if (frag < 60) { add('frag_' + frag, 'fragment', 'Fragment de mémoire', x, z, 0); frag++; }
    }
    // Hauteurs cibles d'aplanissement (calculées sur le relief brut).
    for (const p of this.pois) {
      p.h = Math.max(3.5, this.rawHeight(p.x, p.z));
      if (p.kind === 'citadel') p.h = Math.max(p.h, 40);
    }
    this.flat = this.pois.filter((p) => p.flatten > 0);
  }

  /** Poids des régions (somme = 1) dans this.weights ; renvoie l'index dominant. */
  private computeWeights(x: number, z: number): number {
    const wx = x + 320 * fbm(this.nWarpX, x / 1500, z / 1500, 3);
    const wz = z + 320 * fbm(this.nWarpZ, x / 1500, z / 1500, 3);
    let dmin = Infinity, best = 0;
    const d = this.weights;
    for (let i = 0; i < BIOME_COUNT; i++) {
      const r = this.regions[i];
      let dist = Math.hypot(wx - r.x, wz - r.z);
      if (BIOMES[i].angle === null) dist *= 1.55; // région centrale plus petite
      d[i] = dist;
      if (dist < dmin) { dmin = dist; best = i; }
    }
    let sum = 0;
    for (let i = 0; i < BIOME_COUNT; i++) {
      const w = (d[i] - dmin) > BLEND * 5 ? 0 : Math.exp(-(d[i] - dmin) / BLEND);
      d[i] = w; sum += w;
    }
    for (let i = 0; i < BIOME_COUNT; i++) d[i] /= sum;
    return best;
  }

  private biomeHeight(i: number, x: number, z: number): number {
    const { nA, nB, nC } = this;
    switch (BIOMES[i].key) {
      case 'plains':
        return 13 + 11 * fbm(nA, x / 650, z / 650, 4) + 3.5 * fbm(nB, x / 110, z / 110, 3);
      case 'forest':
        return 28 + 30 * fbm(nA, x / 520, z / 520, 5) + 5 * fbm(nB, x / 80, z / 80, 2);
      case 'desert': {
        const dune = 1 - Math.abs(Math.sin((x * 0.75 + z * 0.35) / 42 + 3.2 * nB(x / 340, z / 340)));
        const mesa = smoothstep(0.42, 0.5, nC(x / 820, z / 820)) * 48;
        return 20 + 12 * fbm(nA, x / 760, z / 760, 3) + 10 * dune * dune + mesa;
      }
      case 'snow': {
        const r = ridged(nA, x / 1350, z / 1350, 6);
        return 70 + 560 * Math.pow(r, 1.6) + 28 * fbm(nB, x / 200, z / 200, 3);
      }
      case 'volcano': {
        const d = Math.hypot(x - this.volcano.x, z - this.volcano.z);
        const cone = 600 * Math.pow(Math.max(0, 1 - d / 1150), 1.7);
        const crater = d < 150 ? (150 - d) * 1.4 : 0;
        return 32 + 26 * fbm(nA, x / 420, z / 420, 4) + cone - crater + 8 * Math.abs(nB(x / 60, z / 60));
      }
      case 'swamp':
        return 2.4 + 3.6 * fbm(nA, x / 260, z / 260, 4) - 2.2 * smoothstep(0.25, 0.6, nB(x / 140, z / 140));
      case 'coast':
        return 7 + 13 * fbm(nA, x / 480, z / 480, 4) + 3 * fbm(nB, x / 90, z / 90, 2);
      case 'crystal': {
        const t = 75 + 120 * fbm(nA, x / 820, z / 820, 4);
        const terr = Math.floor(t / 24) * 24 + smoothstep(0.75, 1, (t / 24) % 1) * 24;
        const canyon = 95 * (1 - smoothstep(0.0, 0.09, Math.abs(fbm(nB, x / 1150, z / 1150, 2))));
        return terr - canyon + 4 * nC(x / 50, z / 50);
      }
    }
  }

  /** Hauteur avant aplanissement des lieux. */
  rawHeight(x: number, z: number): number {
    this.computeWeights(x, z);
    const w = this.weights;
    let h = 0, riverF = 0;
    for (let i = 0; i < BIOME_COUNT; i++) {
      if (w[i] < 0.004) continue;
      h += w[i] * this.biomeHeight(i, x, z);
      const k = BIOMES[i].key;
      riverF += w[i] * (k === 'plains' || k === 'forest' || k === 'swamp' ? 1 : k === 'coast' ? 0.8 : 0);
    }
    // Rivières sinueuses dans les régions basses.
    if (riverF > 0.01) {
      const rv = Math.abs(fbm(this.nRiver, x / 1700, z / 1700, 3));
      const bed = 1 - smoothstep(0.012, 0.03, rv);
      const bank = 1 - smoothstep(0.03, 0.085, rv);
      h = lerp(h, Math.min(h, 4 + h * 0.3), bank * riverF);
      h = lerp(h, Math.min(h, -2.6), bed * riverF);
    }
    // Océan en bordure de carte.
    const ax = Math.abs(x), az = Math.abs(z);
    const r = Math.sqrt(Math.sqrt(ax * ax * ax * ax + az * az * az * az));
    const f = smoothstep(3500, 4250, r + 180 * this.nEdge(x / 700, z / 700));
    if (f > 0) h = lerp(h, -42, f);
    return h;
  }

  /** Hauteur finale du terrain (m). */
  height(x: number, z: number): number {
    let h = this.rawHeight(x, z);
    for (let i = 0; i < this.flat.length; i++) {
      const p = this.flat[i];
      const dx = x - p.x, dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > p.flatten * p.flatten) continue;
      const m = 1 - smoothstep(p.flatten * 0.55, p.flatten, Math.sqrt(d2));
      h = lerp(h, p.h, m);
    }
    return h;
  }

  private biomeAtRaw(x: number, z: number): number { return this.computeWeights(x, z); }

  biomeAt(x: number, z: number): number { return this.computeWeights(x, z); }

  /** Échantillon complet (hauteur, biome, couleur du sol). `slope` = 1 - normale.y si connue. */
  sample(x: number, z: number, slopeIn = -1, hIn = NaN): Sample {
    const h = Number.isNaN(hIn) ? this.height(x, z) : hIn;
    let slope = slopeIn;
    if (slope < 0) {
      const e = 1.5;
      const hx = this.height(x + e, z) - this.height(x - e, z);
      const hz = this.height(x, z + e) - this.height(x, z - e);
      const ny = 2 * e / Math.hypot(hx, 2 * e, hz);
      slope = 1 - ny;
    }
    const best = this.computeWeights(x, z);
    const w = this.weights;
    const v = 0.5 + 0.5 * this.nD(x / 38, z / 38);
    const v2 = 0.5 + 0.5 * this.nC(x / 9, z / 9);
    let r = 0, g = 0, b = 0, rr = 0, rg = 0, rb = 0;
    for (let i = 0; i < BIOME_COUNT; i++) {
      if (w[i] < 0.004) continue;
      const gr = BIOMES[i].ground;
      const ci = Math.floor(v * gr.length * 0.999), cj = (ci + 1) % gr.length;
      const t = (v * gr.length) % 1;
      r += w[i] * lerp(gr[ci][0], gr[cj][0], t);
      g += w[i] * lerp(gr[ci][1], gr[cj][1], t);
      b += w[i] * lerp(gr[ci][2], gr[cj][2], t);
      const rk = BIOMES[i].rock;
      rr += w[i] * rk[0]; rg += w[i] * rk[1]; rb += w[i] * rk[2];
    }
    const key = BIOMES[best].key;
    // Strates colorées du canyon.
    if (key === 'crystal') {
      const band = 0.5 + 0.5 * Math.sin(h * 0.35);
      rr = lerp(rr, 0.85, band * 0.25); rg = lerp(rg, 0.55, band * 0.2); rb = lerp(rb, 0.75, band * 0.3);
    }
    // Fissures de lave luisantes.
    if (key === 'volcano') {
      const crack = 1 - smoothstep(0.0, 0.05, Math.abs(this.nB(x / 70, z / 70)));
      r = lerp(r, 0.9, crack * 0.6); g = lerp(g, 0.25, crack * 0.6); b = lerp(b, 0.05, crack * 0.6);
    }
    // Herbe plus sombre en touffes.
    const grain = 0.9 + 0.2 * v2;
    r *= grain; g *= grain; b *= grain;
    // Roche sur les pentes.
    const rockT = smoothstep(0.18, 0.34, slope);
    r = lerp(r, rr * (0.85 + 0.3 * v2), rockT); g = lerp(g, rg * (0.85 + 0.3 * v2), rockT); b = lerp(b, rb * (0.85 + 0.3 * v2), rockT);
    // Plages.
    if (key !== 'swamp' && key !== 'volcano') {
      const beach = 1 - smoothstep(1.2, 3.2, h);
      r = lerp(r, 0.93, beach * (1 - rockT)); g = lerp(g, 0.85, beach * (1 - rockT)); b = lerp(b, 0.62, beach * (1 - rockT));
    }
    // Neiges éternelles en altitude.
    const snow = key === 'volcano' || key === 'desert' ? 0 : smoothstep(330, 380, h + 30 * v) * (1 - rockT * 0.7);
    r = lerp(r, 0.95, snow); g = lerp(g, 0.97, snow); b = lerp(b, 1.0, snow);
    // Fonds marins.
    if (h < 0) { const d = smoothstep(0, -30, h); r = lerp(r, 0.55, d * 0.6); g = lerp(g, 0.6, d * 0.4); b = lerp(b, 0.5, d * 0.3); }
    const cl = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
    return { h, biome: best, color: [cl(r), cl(g), cl(b)], slope };
  }

  /** Distance au lieu aplani le plus proche (pour éviter d'y planter des arbres). */
  nearFlat(x: number, z: number, margin = 0): boolean {
    for (const p of this.flat) {
      const r = p.flatten + margin;
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < r * r) return true;
    }
    return false;
  }

  /** Masque rivière (0..1) pour éviter d'y placer du décor. */
  riverMask(x: number, z: number): number {
    return 1 - smoothstep(0.02, 0.05, Math.abs(fbm(this.nRiver, x / 1700, z / 1700, 3)));
  }

  /** Bruit utilitaire exposé (variation du décor). */
  detail(x: number, z: number): number { return this.nD(x, z); }
}
