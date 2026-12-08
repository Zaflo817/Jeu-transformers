// Réglages joueur persistants (qualité graphique, audio, contrôles).
export type Quality = 0 | 1 | 2 | 3; // Basse, Moyenne, Haute, Ultra
export const QUALITY_NAMES = ['Basse', 'Moyenne', 'Haute', 'Ultra'];

export interface Settings {
  quality: Quality;
  viewDistance: number; // mètres
  fov: number;
  sensitivity: number;
  invertY: boolean;
  master: number;
  music: number;
  sfx: number;
  touchScale: number;
  showFps: boolean;
  shake: number;
  autoQuality: boolean;
}

export const isTouch = typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

export interface QualityPreset { pixelRatio: number; shadows: number; bloom: boolean; grass: number; view: number; propRange: number; ao: boolean }
export const QUALITY_PRESETS: QualityPreset[] = [
  { pixelRatio: 0.75, shadows: 0, bloom: false, grass: 0, view: 700, propRange: 220, ao: false },
  { pixelRatio: 1, shadows: 1024, bloom: true, grass: 0.5, view: 1100, propRange: 320, ao: false },
  { pixelRatio: 1.5, shadows: 2048, bloom: true, grass: 1, view: 1600, propRange: 420, ao: false },
  { pixelRatio: 2, shadows: 4096, bloom: true, grass: 1.6, view: 2200, propRange: 560, ao: true },
];

const KEY = 'nova-cybel:settings';
export function defaultSettings(): Settings {
  const q: Quality = isTouch ? 0 : 2;
  return { quality: q, viewDistance: QUALITY_PRESETS[q].view, fov: 70, sensitivity: 1, invertY: false, master: 0.8, music: 0.55, sfx: 0.8, touchScale: 1, showFps: false, shake: 1, autoQuality: true };
}
export function loadSettings(): Settings {
  const d = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = { ...d, ...JSON.parse(raw) } as Settings;
    s.quality = Math.max(0, Math.min(3, s.quality | 0)) as Quality;
    return s;
  } catch { return d; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
