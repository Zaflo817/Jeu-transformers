import { describe, it, expect } from 'vitest';
import { CollisionWorld } from '../src/world/collision';

describe('CollisionWorld', () => {
  it('un cylindre repousse un corps qui le pénètre', () => {
    const w = new CollisionWorld();
    w.addCircle(0, 0, 1, 0, 8, true);
    const b = { x: 0.5, y: 0, z: 0 };
    w.resolve(b, 0.5, 2, () => 0);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThanOrEqual(1.5 - 1e-6);
  });
  it('un corps peut se tenir sur une boîte', () => {
    const w = new CollisionWorld();
    w.addBox(0, 1, 0, 1, 1, 1, true); // centre (0,1,0), demi-tailles 1 → dessus à y=2
    const b = { x: 0.2, y: 1.8, z: 0.1 };
    const r = w.resolve(b, 0.4, 2, () => 0);
    expect(r.groundY).toBeCloseTo(2);
  });
  it('une boîte bloque latéralement un corps au sol', () => {
    const w = new CollisionWorld();
    w.addBox(0, 1, 0, 1, 1, 1, true);
    const b = { x: 1.2, y: 0, z: 0 };
    w.resolve(b, 0.4, 2, () => 0);
    expect(b.x).toBeGreaterThanOrEqual(1.4 - 1e-6);
  });
  it('remove retire le collisionneur', () => {
    const w = new CollisionWorld();
    const id = w.addCircle(0, 0, 1, 0, 8, true);
    w.remove(id);
    const b = { x: 0.5, y: 0, z: 0 };
    w.resolve(b, 0.5, 2, () => 0);
    expect(b.x).toBe(0.5);
  });
  it('les objets non bloquants sont trouvés par une requête mais ne bloquent pas', () => {
    const w = new CollisionWorld();
    w.addCircle(3, 3, 0.5, 0, 1, false, 'buisson');
    expect(w.query(3, 3, 1).map((c) => c.ref)).toContain('buisson');
    const b = { x: 3, y: 0, z: 3 };
    w.resolve(b, 0.5, 2, () => 0);
    expect(b.x).toBe(3);
  });
});
