import { describe, it, expect } from 'vitest';
import { createNoise2D, mulberry32, hash2, fbm } from '../src/core/noise';

describe('noise', () => {
  it('est déterministe pour une même graine', () => {
    const a = createNoise2D(42), b = createNoise2D(42);
    for (let i = 0; i < 50; i++) expect(a(i * 0.37, i * -1.3)).toBe(b(i * 0.37, i * -1.3));
  });
  it('diffère pour des graines différentes', () => {
    const a = createNoise2D(1), b = createNoise2D(2);
    let diff = 0;
    for (let i = 0; i < 50; i++) diff += Math.abs(a(i * 0.37, i * 0.11) - b(i * 0.37, i * 0.11));
    expect(diff).toBeGreaterThan(1);
  });
  it('reste dans [-1, 1]', () => {
    const n = createNoise2D(7);
    for (let i = 0; i < 5000; i++) {
      const v = n(Math.sin(i) * 1000, Math.cos(i * 1.7) * 1000);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it('fbm reste borné', () => {
    const n = createNoise2D(3);
    for (let i = 0; i < 1000; i++) expect(Math.abs(fbm(n, i * 3.1, i * 0.7, 5))).toBeLessThanOrEqual(1);
  });
  it('hash2 est dans [0, 1) et déterministe', () => {
    for (let i = 0; i < 1000; i++) {
      const h = hash2(i, -i * 3, 99);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hash2(i, -i * 3, 99)).toBe(h);
    }
  });
  it('mulberry32 est reproductible', () => {
    const r1 = mulberry32(5), r2 = mulberry32(5);
    for (let i = 0; i < 20; i++) expect(r1()).toBe(r2());
  });
});
