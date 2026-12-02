import { AudioManager } from './AudioManager';
import { createEngine, destroyEngine, getEngine } from './engineRef';
import { input } from './input';
import { releaseLock, requestLock } from './lock';
import { SaveManager, type Settings } from './SaveManager';
import { useGameStore } from './store';
import { loadFace } from './scene/textures';

export { releaseLock, requestLock };
export const audio = new AudioManager();
const store = () => useGameStore.getState();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const volumesOf = (s: Settings) => ({ master: s.volume, music: s.musicVolume, sfx: s.sfxVolume });

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch { return false; }
}

export async function startGame() {
  const s = store();
  if (!hasWebGL()) { s.toast("This browser or device doesn't support WebGL, so the 3D game can't run.", 'warn'); s.setPhase('menu'); return; }
  destroyEngine();
  s.setSummary(null); s.resetHud(); s.setJumpscare(false);
  s.setPhase('loading');
  try {
    const step = async (p: number, label: string, fn?: () => Promise<void> | void) => { store().setLoading(p, label); await nextFrame(); await fn?.(); };
    await step(0.1, "Looking for Minh Du's picture...", async () => { const f = await loadFace(); store().setFace(f.url); });
    await step(0.35, 'Starting audio...', async () => { audio.init(volumesOf(store().settings)); await audio.resume(); });
    await step(0.5, 'Loading sounds...', async () => { await audio.load(); audio.startAmbient(); });
    let engine = getEngine();
    await step(0.7, 'Building the abandoned school...', () => { engine = createEngine(audio); });
    await step(0.88, 'Placing items and releasing Minh Du...');
    await wait(300);
    store().setLoading(1, 'Good luck...');
    store().bumpRun();
    SaveManager.recordPlay(); store().refreshStats();
    input.reset();
    store().setPhase('playing');
    engine?.begin();
    requestLock();
  } catch (err) {
    console.error(err);
    store().toast('Could not start the game. Try reloading the page.', 'warn');
    store().setPhase('menu');
  }
}

export function pauseGame() {
  const s = store();
  if (s.phase !== 'playing') return;
  s.setPhase('paused'); void audio.suspend(); releaseLock(); input.reset();
}
export function resumeGame() {
  if (store().phase !== 'paused') return;
  input.reset(); store().setPhase('playing'); void audio.resume();
  if (!store().backpackOpen && !store().puzzle) requestLock();
}
export function toMenu() {
  destroyEngine(); audio.stopAll(); void audio.resume(); releaseLock(); input.reset();
  const s = store();
  s.resetHud(); s.setSummary(null); s.setJumpscare(false); s.setScreen('main'); s.setPhase('menu'); s.refreshStats();
}
