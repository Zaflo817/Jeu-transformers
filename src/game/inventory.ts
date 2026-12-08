// Inventaire à emplacements (les 8 premiers forment la barre rapide).
import type { ItemStack } from '../core/storage';
import { ITEM } from '../data/items';
import type { Stack } from '../data/recipes';

export const INV_SIZE = 40;
export const HOTBAR = 8;

export class Inventory {
  slots: (ItemStack | null)[];
  /** Incrémenté à chaque modification : l'UI ne se redessine que si la version change. */
  version = 0;

  constructor(size = INV_SIZE) {
    this.slots = new Array<ItemStack | null>(size).fill(null);
  }

  static from(raw: readonly (ItemStack | null)[] | undefined, size = INV_SIZE): Inventory {
    const inv = new Inventory(size);
    if (!raw) return inv;
    for (let i = 0; i < Math.min(raw.length, size); i++) {
      const s = raw[i];
      if (s && ITEM[s.id] && s.n > 0) inv.slots[i] = { id: s.id, n: Math.min(Math.floor(s.n), ITEM[s.id]!.stack), ...(s.d != null ? { d: s.d } : {}) };
    }
    return inv;
  }

  clone(): Inventory {
    const c = new Inventory(this.slots.length);
    c.slots = this.slots.map((s) => (s ? { ...s } : null));
    return c;
  }

  serialize(): (ItemStack | null)[] {
    return this.slots.map((s) => (s ? { ...s } : null));
  }

  /** Ajoute des objets ; renvoie la quantité qui n'a pas trouvé de place. */
  add(id: string, n: number, d?: number): number {
    const def = ITEM[id];
    if (!def || n <= 0) return n;
    const max = def.stack;
    if (max > 1) {
      for (const s of this.slots) {
        if (n <= 0) break;
        if (s && s.id === id && s.n < max) {
          const k = Math.min(max - s.n, n);
          s.n += k;
          n -= k;
        }
      }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (this.slots[i]) continue;
      const k = Math.min(max, n);
      this.slots[i] = d != null ? { id, n: k, d } : { id, n: k };
      n -= k;
    }
    this.version++;
    return n;
  }

  count(id: string): number {
    let c = 0;
    for (const s of this.slots) if (s && s.id === id) c += s.n;
    return c;
  }

  has(stacks: readonly Stack[], times = 1): boolean {
    return stacks.every((s) => this.count(s.id) >= s.n * times);
  }

  /** Retire n objets (en commençant par la fin pour préserver la barre rapide) ; tout ou rien. */
  remove(id: string, n: number): boolean {
    if (this.count(id) < n) return false;
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (!s || s.id !== id) continue;
      const k = Math.min(s.n, n);
      s.n -= k;
      n -= k;
      if (s.n <= 0) this.slots[i] = null;
    }
    this.version++;
    return true;
  }

  removeAt(i: number, n = 1): ItemStack | null {
    const s = this.slots[i];
    if (!s) return null;
    const k = Math.min(n, s.n);
    s.n -= k;
    if (s.n <= 0) this.slots[i] = null;
    this.version++;
    return { id: s.id, n: k, ...(s.d != null ? { d: s.d } : {}) };
  }

  /** Déplace from → to : fusionne si même objet empilable, sinon échange. */
  move(from: number, to: number): void {
    if (from === to) return;
    const a = this.slots[from], b = this.slots[to];
    if (!a) return;
    const max = ITEM[a.id]?.stack ?? 1;
    if (b && b.id === a.id && max > 1) {
      const k = Math.min(max - b.n, a.n);
      b.n += k;
      a.n -= k;
      if (a.n <= 0) this.slots[from] = null;
    } else {
      this.slots[from] = b;
      this.slots[to] = a;
    }
    this.version++;
  }

  /** Coupe une pile en deux dans le premier emplacement libre. */
  split(i: number): void {
    const s = this.slots[i];
    if (!s || s.n < 2) return;
    const j = this.slots.indexOf(null);
    if (j < 0) return;
    const half = Math.floor(s.n / 2);
    s.n -= half;
    this.slots[j] = { id: s.id, n: half };
    this.version++;
  }

  isFull(): boolean {
    return !this.slots.includes(null);
  }

  /** Trie par catégorie puis par nom, hors barre rapide. */
  sort(): void {
    const head = this.slots.slice(0, HOTBAR);
    const rest = this.slots.slice(HOTBAR).filter((s): s is ItemStack => !!s);
    const tmp = new Inventory(this.slots.length - HOTBAR);
    for (const s of rest) tmp.add(s.id, s.n, s.d);
    const items = tmp.slots.filter((s): s is ItemStack => !!s);
    items.sort((x, y) => {
      const a = ITEM[x.id]!, b = ITEM[y.id]!;
      return a.cat === b.cat ? a.name.localeCompare(b.name, 'fr') : a.cat.localeCompare(b.cat);
    });
    this.slots = [...head, ...items, ...new Array<ItemStack | null>(this.slots.length - HOTBAR - items.length).fill(null)];
    this.version++;
  }
}
