import { describe, it, expect } from 'vitest';
import { Inventory } from '../src/game/inventory';
import { canCraft, craft } from '../src/game/crafting';
import { RECIPES } from '../src/data/recipes';
import { xpForLevel, addXp, MAX_LEVEL } from '../src/game/progression';

describe('inventaire', () => {
  it('empile jusqu’à la limite puis remplit de nouveaux emplacements', () => {
    const inv = new Inventory(4);
    expect(inv.add('wood', 150)).toBe(0); // pile de 99
    expect(inv.count('wood')).toBe(150);
    expect(inv.slots.filter(Boolean).length).toBe(2);
  });
  it('un inventaire plein renvoie le reste', () => {
    const inv = new Inventory(2);
    expect(inv.add('wood', 99 * 2 + 5)).toBe(5);
    expect(inv.add('stone', 3)).toBe(3);
    expect(inv.isFull()).toBe(true);
  });
  it('retire en plusieurs piles et libère les emplacements vides', () => {
    const inv = new Inventory(4);
    inv.add('wood', 120);
    expect(inv.remove('wood', 110)).toBe(true);
    expect(inv.count('wood')).toBe(10);
    expect(inv.remove('wood', 11)).toBe(false);
    expect(inv.count('wood')).toBe(10);
  });
  it('les objets non empilables occupent un emplacement chacun', () => {
    const inv = new Inventory(5);
    inv.add('head_iron', 3);
    expect(inv.slots.filter(Boolean).length).toBe(3);
  });
  it('déplace et échange des emplacements, fusionne les piles identiques', () => {
    const inv = new Inventory(4);
    inv.slots[0] = { id: 'wood', n: 50 };
    inv.slots[1] = { id: 'wood', n: 70 };
    inv.move(0, 1);
    expect(inv.slots[1]).toEqual({ id: 'wood', n: 99 });
    expect(inv.slots[0]).toEqual({ id: 'wood', n: 21 });
    inv.slots[2] = { id: 'stone', n: 1 };
    inv.move(2, 0);
    expect(inv.slots[0]?.id).toBe('stone');
    expect(inv.slots[2]?.id).toBe('wood');
  });
  it('ignore les identifiants inconnus d’une vieille sauvegarde', () => {
    const inv = Inventory.from([{ id: 'objet_disparu', n: 3 }, { id: 'wood', n: 2 }, null], 4);
    expect(inv.count('wood')).toBe(2);
    expect(inv.slots.some((s) => s?.id === 'objet_disparu')).toBe(false);
  });
});

describe('fabrication', () => {
  const plank = RECIPES.find((r) => r.out.id === 'plank')!;
  it('consomme les ingrédients et produit le résultat', () => {
    const inv = new Inventory(8);
    inv.add('wood', 3);
    expect(canCraft(inv, plank, 1)).toBe(true);
    expect(craft(inv, plank, 1)).toBe(true);
    expect(inv.count('wood')).toBe(2);
    expect(inv.count('plank')).toBe(2);
  });
  it('refuse sans ingrédients et ne consomme rien', () => {
    const inv = new Inventory(8);
    expect(craft(inv, plank, 1)).toBe(false);
  });
  it('refuse si le résultat ne rentre pas, sans rien consommer', () => {
    const inv = new Inventory(1);
    inv.add('wood', 50);
    const stick = RECIPES.find((r) => r.out.id === 'stick')!;
    // le bois occupe l'unique emplacement : il reste du bois après, donc pas de place
    expect(craft(inv, stick, 1)).toBe(false);
    expect(inv.count('wood')).toBe(50);
  });
});

describe('progression', () => {
  it('courbe croissante et passage de niveaux multiples', () => {
    expect(xpForLevel(2)).toBeGreaterThan(xpForLevel(1));
    const st = { level: 1, xp: 0, skillPoints: 0 };
    const gained = addXp(st, xpForLevel(1) + xpForLevel(2) + 5);
    expect(gained).toBe(2);
    expect(st.level).toBe(3);
    expect(st.xp).toBe(5);
    expect(st.skillPoints).toBe(2);
  });
  it('plafonne au niveau maximum', () => {
    const st = { level: MAX_LEVEL, xp: 0, skillPoints: 0 };
    expect(addXp(st, 1e9)).toBe(0);
    expect(st.level).toBe(MAX_LEVEL);
  });
});
