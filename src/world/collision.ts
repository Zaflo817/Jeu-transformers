// Collisions du monde : grille spatiale de cylindres (arbres, roches) et de boîtes alignées (blocs, bâtiments).
// Le corps du joueur / des créatures est un cylindre vertical (rayon, hauteur).

export interface Collider {
  id: number;
  box: boolean;
  x: number; z: number;
  r: number; // cylindre : rayon ; boîte : inutilisé
  hx: number; hz: number; // boîte : demi-tailles
  y0: number; y1: number;
  blocking: boolean;
  ref: unknown;
  stamp: number;
}

export interface Body { x: number; y: number; z: number }

const CELL = 8;
const STEP = 0.6; // hauteur de marche franchissable

export class CollisionWorld {
  private cells = new Map<number, Collider[]>();
  private byId = new Map<number, Collider>();
  private nextId = 1;
  private stamp = 0;
  private tmp: Collider[] = [];

  private key(ix: number, iz: number) { return (ix + 32768) * 65536 + (iz + 32768); }

  private insert(c: Collider) {
    const ex = c.box ? c.hx : c.r, ez = c.box ? c.hz : c.r;
    const x0 = Math.floor((c.x - ex) / CELL), x1 = Math.floor((c.x + ex) / CELL);
    const z0 = Math.floor((c.z - ez) / CELL), z1 = Math.floor((c.z + ez) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = this.key(i, j);
      let a = this.cells.get(k);
      if (!a) this.cells.set(k, (a = []));
      a.push(c);
    }
    this.byId.set(c.id, c);
    return c.id;
  }

  addCircle(x: number, z: number, r: number, y0: number, y1: number, blocking: boolean, ref: unknown = null): number {
    return this.insert({ id: this.nextId++, box: false, x, z, r, hx: 0, hz: 0, y0, y1, blocking, ref, stamp: 0 });
  }

  /** Boîte centrée en (x, y, z) de demi-tailles (hx, hy, hz). */
  addBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, blocking: boolean, ref: unknown = null): number {
    return this.insert({ id: this.nextId++, box: true, x, z, r: 0, hx, hz, y0: y - hy, y1: y + hy, blocking, ref, stamp: 0 });
  }

  remove(id: number): void {
    const c = this.byId.get(id);
    if (!c) return;
    this.byId.delete(id);
    const ex = c.box ? c.hx : c.r, ez = c.box ? c.hz : c.r;
    const x0 = Math.floor((c.x - ex) / CELL), x1 = Math.floor((c.x + ex) / CELL);
    const z0 = Math.floor((c.z - ez) / CELL), z1 = Math.floor((c.z + ez) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.cells.get(this.key(i, j));
      if (!a) continue;
      const k = a.indexOf(c);
      if (k >= 0) { a[k] = a[a.length - 1]; a.pop(); }
    }
  }

  get(id: number): Collider | undefined { return this.byId.get(id); }
  get size(): number { return this.byId.size; }

  /** Collisionneurs dont l'emprise touche le disque (x, z, r). Le tableau renvoyé est réutilisé. */
  query(x: number, z: number, r: number): Collider[] {
    const out = this.tmp; out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.cells.get(this.key(i, j));
      if (!a) continue;
      for (const c of a) {
        if (c.stamp === s) continue;
        c.stamp = s;
        if (c.box) {
          const dx = Math.max(Math.abs(x - c.x) - c.hx, 0), dz = Math.max(Math.abs(z - c.z) - c.hz, 0);
          if (dx * dx + dz * dz <= r * r) out.push(c);
        } else {
          const rr = r + c.r;
          if ((x - c.x) ** 2 + (z - c.z) ** 2 <= rr * rr) out.push(c);
        }
      }
    }
    return out;
  }

  /**
   * Résout la position d'un corps cylindrique : repousse hors des obstacles, calcule le sol
   * (terrain ou dessus d'un bloc). Modifie body.x/z ; ne modifie pas body.y.
   */
  resolve(body: Body, radius: number, height: number, terrain: (x: number, z: number) => number): { grounded: boolean; groundY: number; hit: boolean } {
    let hit = false;
    let groundY = terrain(body.x, body.z);
    for (let iter = 0; iter < 2; iter++) {
      const list = this.query(body.x, body.z, radius + 0.05);
      for (const c of list) {
        if (!c.blocking) continue;
        if (body.y + height <= c.y0 || body.y >= c.y1 + 0.001) {
          if (c.box && body.y >= c.y1 - 0.001) groundY = Math.max(groundY, c.y1);
          continue;
        }
        if (c.box) {
          // Petite marche : on monte dessus.
          if (c.y1 - body.y <= STEP && iter === 0) { groundY = Math.max(groundY, c.y1); continue; }
          const px = Math.max(c.x - c.hx, Math.min(body.x, c.x + c.hx));
          const pz = Math.max(c.z - c.hz, Math.min(body.z, c.z + c.hz));
          let dx = body.x - px, dz = body.z - pz;
          const d = Math.hypot(dx, dz);
          if (d >= radius) continue;
          if (d < 1e-6) {
            // Centre à l'intérieur : sortir par le côté le plus proche.
            const ox = c.hx - Math.abs(body.x - c.x), oz = c.hz - Math.abs(body.z - c.z);
            if (ox < oz) body.x = c.x + Math.sign(body.x - c.x || 1) * (c.hx + radius);
            else body.z = c.z + Math.sign(body.z - c.z || 1) * (c.hz + radius);
          } else {
            dx /= d; dz /= d;
            body.x = px + dx * radius; body.z = pz + dz * radius;
          }
          hit = true;
        } else {
          if (c.y1 - body.y <= STEP * 0.6 && c.r > 1.2) { groundY = Math.max(groundY, c.y1); continue; }
          let dx = body.x - c.x, dz = body.z - c.z;
          const min = radius + c.r;
          const d2 = dx * dx + dz * dz;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 1e-6;
          if (d2 < 1e-12) { dx = 1; dz = 0; }
          body.x = c.x + (dx / d) * min; body.z = c.z + (dz / d) * min;
          hit = true;
        }
      }
    }
    groundY = Math.max(groundY, terrain(body.x, body.z));
    return { grounded: body.y <= groundY + 0.05, groundY, hit };
  }
}
