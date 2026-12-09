import { describe, it, expect } from 'vitest';
import { parseWorldSave, WORLD_SAVE_VERSION } from '../src/core/storage';

describe('parseWorldSave', () => {
  it('renvoie null pour un JSON invalide', () => {
    expect(parseWorldSave('{pas du json')).toBeNull();
  });
  it('renvoie null pour une mauvaise structure', () => {
    expect(parseWorldSave(JSON.stringify({ hello: 1 }))).toBeNull();
  });
  it('accepte une sauvegarde valide', () => {
    const w = { v: WORLD_SAVE_VERSION, id: 'a', name: 'Monde', seed: 12, created: 1, played: 0, playTime: 0, difficulty: 1, mods: { broken: {}, blocks: [], chests: {}, bosses: [], events: {} }, players: {}, time: 0.3 };
    expect(parseWorldSave(JSON.stringify(w))?.name).toBe('Monde');
  });
});
