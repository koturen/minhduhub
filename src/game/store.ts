import { create } from 'zustand';
import { DEFAULT_SETTINGS, loadSave, SaveManager, type Settings, type Stats } from './SaveManager';
import type { ItemId, ItemState } from './InventorySystem';
import type { BagEntry } from './Backpack';

export type Phase = 'menu' | 'loading' | 'playing' | 'paused' | 'gameover' | 'win';
export type Screen = 'main' | 'howto' | 'settings' | 'credits';
export type PuzzleKind = 'board' | 'drawer' | 'riddle' | 'terminal' | 'gate';
export interface Puzzle { kind: PuzzleKind }
export interface Toast { id: number; text: string }
export interface Summary { time: number; items: number; detected: number; best: boolean }

export interface HudState {
  stamina: number; battery: number; noise: number; flashlight: boolean;
  hunted: 0 | 1 | 2; chapter: 1 | 2 | 3; objective: string; prompt: string | null;
  power: boolean; hidden: boolean; crouch: boolean; room: string; time: number;
  inv: Record<ItemId, ItemState>; notes: string[];
  /** Extra Backpack stacks (flashlight, keys, batteries, notes, device...). */
  bag: BagEntry[]; hasFlashlight: boolean;
  /** Seconds of Electric-Pulse paralysis left on Minh Đù (0 = not disabled). */
  aiDisabled: number;
  pulse: { owned: boolean; charges: number; max: number; ready: boolean; cd: number; anim: number; cells: number };
}
const emptyInv: HudState['inv'] = { key1: 'missing', key2: 'missing', key3: 'missing', fuse: 'missing', idcard: 'missing', code: 'missing', phone: 'missing' };
export const initialHud = (): HudState => ({
  stamina: 100, battery: 100, noise: 0, flashlight: false, hunted: 0, chapter: 1, objective: '', prompt: null,
  power: false, hidden: false, crouch: false, room: '', time: 0, inv: { ...emptyInv }, notes: [],
  bag: [], hasFlashlight: false, aiDisabled: 0, pulse: { owned: false, charges: 0, max: 3, ready: false, cd: 0, anim: 0, cells: 0 },
});

interface GameStore {
  phase: Phase; screen: Screen; settings: Settings; stats: Stats; hud: HudState;
  toasts: Toast[]; puzzle: Puzzle | null; jumpscare: boolean; banner: { title: string; sub: string } | null;
  summary: Summary | null; faceUrl: string | null; runId: number; isTouch: boolean; locked: boolean;
  loading: { p: number; label: string }; backpackOpen: boolean;
  toggleBackpack: () => void;
  setPhase: (p: Phase) => void; setScreen: (s: Screen) => void;
  setSettings: (patch: Partial<Settings>) => void; refreshStats: () => void;
  patchHud: (p: Partial<HudState>) => void; resetHud: () => void;
  toast: (text: string) => void; dropToast: (id: number) => void;
  setPuzzle: (p: Puzzle | null) => void; setJumpscare: (v: boolean) => void;
  setBanner: (b: { title: string; sub: string } | null) => void;
  setSummary: (s: Summary | null) => void; setFace: (u: string) => void;
  bumpRun: () => void; setLocked: (v: boolean) => void; setLoading: (p: number, label: string) => void;
}

let toastId = 1;
const save = loadSave();

export const useGameStore = create<GameStore>((set, get) => ({
  phase: 'menu', screen: 'main', settings: save.settings ?? DEFAULT_SETTINGS, stats: save.stats, hud: initialHud(),
  toasts: [], puzzle: null, jumpscare: false, banner: null, summary: null, faceUrl: null, runId: 0,
  isTouch: typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0) && !window.matchMedia('(pointer: fine)').matches,
  locked: false, loading: { p: 0, label: '' }, backpackOpen: false,
  toggleBackpack: () => set((s) => ({ backpackOpen: !s.backpackOpen })),
  setPhase: (phase) => set({ phase }),
  setScreen: (screen) => set({ screen }),
  setSettings: (patch) => { const settings = { ...get().settings, ...patch }; SaveManager.saveSettings(settings); set({ settings }); },
  refreshStats: () => set({ stats: SaveManager.stats() }),
  patchHud: (p) => set((s) => ({ hud: { ...s.hud, ...p } })),
  resetHud: () => set({ hud: initialHud(), toasts: [], puzzle: null, jumpscare: false, banner: null, backpackOpen: false }),
  toast: (text) => { const id = toastId++; set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text }] })); setTimeout(() => get().dropToast(id), 4200); },
  dropToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setPuzzle: (puzzle) => set({ puzzle }),
  setJumpscare: (jumpscare) => set({ jumpscare }),
  setBanner: (banner) => set({ banner }),
  setSummary: (summary) => set({ summary }),
  setFace: (faceUrl) => set({ faceUrl }),
  bumpRun: () => set((s) => ({ runId: s.runId + 1 })),
  setLocked: (locked) => set({ locked }),
  setLoading: (p, label) => set({ loading: { p, label } }),
}));
