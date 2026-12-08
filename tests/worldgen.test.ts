import { describe, it, expect } from 'vitest';
import { WorldGen, WORLD_HALF } from '../src/world/worldgen';
import { BIOMES } from '../src/data/biomes';

describe('WorldGen', () => {
  const g = new WorldGen(12345);

  it('est déterministe', () => {
    const g2 = new WorldGen(12345);
    for (let i = 0; i < 40; i++) {
      const x = (i * 211) % 8000 - 4000, z = (i * 337) % 8000 - 4000;
      expect(g2.height(x, z)).toBe(g.height(x, z));
    }
  });

  it('le bord de la carte est sous la mer', () => {
    for (const [x, z] of [[WORLD_HALF, 0], [-WORLD_HALF, 0], [0, WORLD_HALF], [0, -WORLD_HALF], [WORLD_HALF, WORLD_HALF]]) {
      expect(g.height(x, z)).toBeLessThan(-5);
    }
  });

  it('les points de départ sont au-dessus de l’eau', () => {
    for (const p of g.pois.filter((p) => p.flatten > 0)) expect(g.height(p.x, p.z)).toBeGreaterThan(1);
  });

  it('les 8 biomes existent sur la carte', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
      const x = -4000 + (i / 63) * 8000, z = -4000 + (j / 63) * 8000;
      if (g.height(x, z) > 0) seen.add(g.biomeAt(x, z));
    }
    expect(seen.size).toBe(BIOMES.length);
  });

  it('les montagnes enneigées sont hautes et le marais est bas', () => {
    const snow = g.regions.find((r) => BIOMES[r.biome].key === 'snow')!;
    const swamp = g.regions.find((r) => BIOMES[r.biome].key === 'swamp')!;
    let maxSnow = 0, avgSwamp = 0;
    for (let i = 0; i < 100; i++) {
      const a = i * 2.4, r = 150 + (i % 10) * 60;
      maxSnow = Math.max(maxSnow, g.height(snow.x + Math.cos(a) * r, snow.z + Math.sin(a) * r));
      avgSwamp += g.height(swamp.x + Math.cos(a) * r, swamp.z + Math.sin(a) * r) / 100;
    }
    expect(maxSnow).toBeGreaterThan(180);
    expect(avgSwamp).toBeLessThan(15);
  });

  it('sample renvoie une couleur valide', () => {
    const s = g.sample(100, 100);
    for (const c of s.color) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
  });
});
