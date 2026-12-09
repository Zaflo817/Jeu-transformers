// Sauvegardes : mondes dans IndexedDB, profil du robot dans localStorage.
import type { RobotProfile } from '../game/profile';

export const WORLD_SAVE_VERSION = 2;

export interface ItemStack { id: string; n: number; d?: number }

/** Bloc construit : [x, y, z, forme, matériau, rotation(0-3)] (coordonnées en mètres, grille 1 m). */
export type BlockData = [number, number, number, number, number, number];

export interface QuestState { id: string; step: number; progress: number }

export interface PlayerSave {
  name: string;
  profile: RobotProfile;
  pos: [number, number, number];
  rotY: number;
  hp: number;
  energy: number;
  level: number;
  xp: number;
  skillPoints: number;
  novium: number;
  inv: (ItemStack | null)[];
  equip: Record<string, ItemStack | null>;
  element: string | null;
  skills: Record<string, number>;
  unlocked: string[];
  quests: { active: QuestState[]; done: string[]; tracked: string | null };
  discovered: string[];
  logs: string[];
  kills: Record<string, number>;
  plumo: { adopted: boolean; level: number; xp: number; hat: number };
  spawn: [number, number, number] | null;
  playTime: number;
}

export interface WorldMods {
  /** Arbres/roches cassés : clé "cx,cz,i" → jour + heure (en jours de jeu) de la casse. */
  broken: Record<string, number>;
  blocks: BlockData[];
  chests: Record<string, (ItemStack | null)[]>;
  bosses: string[];
  events: Record<string, number>;
}

export interface WorldSave {
  v: number;
  id: string;
  name: string;
  seed: number;
  created: number;
  played: number;
  playTime: number;
  difficulty: number;
  mods: WorldMods;
  players: Record<string, PlayerSave>;
  time: number;
}

export function emptyMods(): WorldMods {
  return { broken: {}, blocks: [], chests: {}, bosses: [], events: {} };
}

/** Lit une sauvegarde de monde ; renvoie null si elle est illisible ou incompatible. */
export function parseWorldSave(raw: string): WorldSave | null {
  let o: unknown;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  const w = o as Partial<WorldSave>;
  if (typeof w.id !== 'string' || typeof w.name !== 'string' || typeof w.seed !== 'number') return null;
  if (!w.mods || typeof w.mods !== 'object' || !Array.isArray(w.mods.blocks)) return null;
  if (!w.players || typeof w.players !== 'object') return null;
  const mods = { ...emptyMods(), ...w.mods };
  return {
    v: w.v ?? WORLD_SAVE_VERSION, id: w.id, name: w.name, seed: w.seed,
    created: w.created ?? Date.now(), played: w.played ?? Date.now(), playTime: w.playTime ?? 0,
    difficulty: w.difficulty ?? 1, mods, players: w.players, time: w.time ?? 0.3,
  };
}

const DB_NAME = 'nova-cybel';
const STORE = 'worlds';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    t.oncomplete = () => db.close();
  });
}

export interface WorldSummary { id: string; name: string; seed: number; played: number; playTime: number; level: number; broken?: boolean }

export const WorldStore = {
  async list(): Promise<WorldSummary[]> {
    try {
      const keys = (await tx('readonly', (s) => s.getAllKeys())) as string[];
      const out: WorldSummary[] = [];
      for (const k of keys) {
        const raw = (await tx('readonly', (s) => s.get(k))) as string | undefined;
        const w = raw ? parseWorldSave(raw) : null;
        if (!w) { out.push({ id: k, name: 'Sauvegarde illisible', seed: 0, played: 0, playTime: 0, level: 0, broken: true }); continue; }
        const lv = Math.max(1, ...Object.values(w.players).map((p) => p.level ?? 1));
        out.push({ id: w.id, name: w.name, seed: w.seed, played: w.played, playTime: w.playTime, level: lv });
      }
      return out.sort((a, b) => b.played - a.played);
    } catch {
      return [];
    }
  },
  async load(id: string): Promise<WorldSave | null> {
    try {
      const raw = (await tx('readonly', (s) => s.get(id))) as string | undefined;
      return raw ? parseWorldSave(raw) : null;
    } catch { return null; }
  },
  async save(w: WorldSave): Promise<void> {
    w.played = Date.now();
    await tx('readwrite', (s) => s.put(JSON.stringify(w), w.id));
  },
  async remove(id: string): Promise<void> {
    await tx('readwrite', (s) => s.delete(id));
  },
};

const PROFILE_KEY = 'nova-cybel:profile';
export function loadProfile(): RobotProfile | null {
  try { const raw = localStorage.getItem(PROFILE_KEY); return raw ? (JSON.parse(raw) as RobotProfile) : null; } catch { return null; }
}
export function saveProfile(p: RobotProfile): void {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* stockage plein ou privé */ }
}
