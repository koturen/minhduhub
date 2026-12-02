export type Quality = 'low' | 'medium' | 'high';
export interface Settings {
  quality: Quality;
  /** Master volume. (Kept under the old key name so existing saved settings still load.) */
  volume: number; musicVolume: number; sfxVolume: number;
  sensitivity: number; brightness: number;
  jumpscare: boolean; minimap: boolean;
  cameraShake: boolean; screenEffects: boolean; heartbeat: boolean;
}
export interface Stats { plays: number; wins: number; deaths: number; bestTime: number | null }

const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium', volume: 0.8, musicVolume: 0.7, sfxVolume: 0.9, sensitivity: 1, brightness: 1,
  jumpscare: true, minimap: true, cameraShake: !reducedMotion, screenEffects: true, heartbeat: true,
};
const KEY = 'minhduhub:escape:v1';

interface Save { settings: Settings; stats: Stats }
const blank = (): Save => ({ settings: { ...DEFAULT_SETTINGS }, stats: { plays: 0, wins: 0, deaths: 0, bestTime: null } });

export function loadSave(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    const b = blank();
    return { settings: { ...b.settings, ...(raw?.settings ?? {}) }, stats: { ...b.stats, ...(raw?.stats ?? {}) } };
  } catch { return blank(); }
}
function write(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage may be unavailable */ } }

export const SaveManager = {
  settings: () => loadSave().settings,
  stats: () => loadSave().stats,
  saveSettings(settings: Settings) { const s = loadSave(); write({ ...s, settings }); },
  recordPlay() { const s = loadSave(); s.stats.plays++; write(s); },
  recordDeath() { const s = loadSave(); s.stats.deaths++; write(s); },
  /** Returns true when the time is a new personal best. */
  recordWin(time: number): boolean {
    const s = loadSave();
    s.stats.wins++;
    const best = s.stats.bestTime === null || time < s.stats.bestTime;
    if (best) s.stats.bestTime = time;
    write(s);
    return best;
  },
};
