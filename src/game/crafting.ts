// Fabrication : vérification et exécution atomiques.
import type { Recipe, Station } from '../data/recipes';
import type { Inventory } from './inventory';

export function canCraft(inv: Inventory, r: Recipe, times = 1): boolean {
  return inv.has(r.inputs, times);
}

/** Combien de fois la recette peut être fabriquée avec l'inventaire actuel. */
export function maxCraftable(inv: Inventory, r: Recipe): number {
  let m = Infinity;
  for (const i of r.inputs) m = Math.min(m, Math.floor(inv.count(i.id) / i.n));
  return m === Infinity ? 0 : m;
}

/** Fabrique `times` fois ; tout ou rien, y compris la place pour le résultat. */
export function craft(inv: Inventory, r: Recipe, times = 1): boolean {
  if (times < 1 || !canCraft(inv, r, times)) return false;
  const sim = inv.clone();
  for (const i of r.inputs) sim.remove(i.id, i.n * times);
  if (sim.add(r.out.id, r.out.n * times) > 0) return false;
  inv.slots = sim.slots;
  inv.version++;
  return true;
}

/** Postes disponibles autour du joueur (« hand » toujours). */
export function stationsNear(nearby: Iterable<string>): Set<Station> {
  const s = new Set<Station>(['hand']);
  for (const f of nearby) if (f === 'workbench' || f === 'forge' || f === 'campfire' || f === 'altar') s.add(f);
  else if (f === 'techbench') s.add('tech');
  return s;
}
