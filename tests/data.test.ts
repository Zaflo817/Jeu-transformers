import { describe, it, expect } from 'vitest';
import { ITEMS, ITEM } from '../src/data/items';
import { RECIPES } from '../src/data/recipes';
import { CREATURES, BOSSES } from '../src/data/creatures';
import { PROPS } from '../src/data/props';
import { QUESTS } from '../src/data/quests';
import { ABILITIES } from '../src/data/abilities';
import { NPCS } from '../src/data/npcs';

describe('données du jeu', () => {
  it('au moins 300 objets aux identifiants uniques', () => {
    expect(ITEMS.length).toBeGreaterThanOrEqual(300);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  });
  it('chaque butin du décor existe', () => {
    for (const p of PROPS) for (const d of p.drops) expect(ITEM[d.id], `${p.id} → ${d.id}`).toBeDefined();
  });
  it('chaque recette référence des objets existants', () => {
    for (const r of RECIPES) {
      expect(ITEM[r.out.id], `sortie ${r.id}`).toBeDefined();
      for (const i of r.inputs) expect(ITEM[i.id], `${r.id} ← ${i.id}`).toBeDefined();
    }
  });
  it('au moins 36 espèces de créatures et 9 boss, butins valides', () => {
    expect(CREATURES.length).toBeGreaterThanOrEqual(36);
    expect(BOSSES.length).toBe(9);
    for (const c of [...CREATURES, ...BOSSES]) for (const d of c.drops) expect(ITEM[d.id], `${c.id} → ${d.id}`).toBeDefined();
  });
  it('les quêtes référencent des objets, créatures et PNJ existants', () => {
    const species = new Set([...CREATURES, ...BOSSES].map((c) => c.id));
    const npcs = new Set(NPCS.map((n) => n.id));
    expect(QUESTS.length).toBeGreaterThanOrEqual(90);
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
    const ids = new Set(QUESTS.map((q) => q.id));
    for (const q of QUESTS) {
      expect(npcs.has(q.giver), `${q.id} donneur ${q.giver}`).toBe(true);
      for (const p of q.prereq) expect(ids.has(p), `${q.id} prérequis ${p}`).toBe(true);
      for (const s of q.steps) {
        if (s.type === 'kill' || s.type === 'boss') expect(species.has(s.target!), `${q.id} cible ${s.target}`).toBe(true);
        if (s.type === 'collect' || s.type === 'craft' || s.type === 'deliver') expect(ITEM[s.target!], `${q.id} objet ${s.target}`).toBeDefined();
        if (s.type === 'talk') expect(npcs.has(s.target!), `${q.id} parler ${s.target}`).toBe(true);
      }
      for (const it of q.reward.items) expect(ITEM[it.id], `${q.id} récompense ${it.id}`).toBeDefined();
    }
  });
  it('4 éléments × 4 capacités', () => {
    for (const el of ['fire', 'ice', 'storm', 'earth']) expect(ABILITIES.filter((a) => a.element === el).length).toBe(4);
  });
});
