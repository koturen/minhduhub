import { AudioManager } from './AudioManager';
import { createEngine, destroyEngine, getEngine } from './engineRef';
import { input } from './input';
import { SaveManager } from './SaveManager';
import { useGameStore } from './store';
import { loadFace } from './scene/textures';

export const audio = new AudioManager();
const store = () => useGameStore.getState();
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch { return false; }
}

export function requestLock() {
  if (store().isTouch) return;
  const c = document.querySelector<HTMLCanvasElement>('.game-root canvas');
  try { const r = c?.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => undefined); } catch { /* user can click to retry */ }
}
export function releaseLock() { if (document.pointerLockElement) document.exitPointerLock(); }

export async function startGame() {
  const s = store();
  if (!hasWebGL()) { s.toast('Trình duyệt hoặc thiết bị này không hỗ trợ WebGL nên không chạy được game 3D.'); s.setPhase('menu'); return; }
  destroyEngine();
  s.setSummary(null); s.resetHud(); s.setJumpscare(false);
  s.setPhase('loading');
  try {
    const step = async (p: number, label: string, fn?: () => Promise<void> | void) => { store().setLoading(p, label); await nextFrame(); await fn?.(); };
    await step(0.1, 'Đang tìm khuôn mặt Minh Đù...', async () => { const f = await loadFace(); store().setFace(f.url); });
    await step(0.4, 'Khởi tạo âm thanh...', async () => { audio.init(store().settings.volume); await audio.resume(); });
    let engine = getEngine();
    await step(0.65, 'Dựng ngôi trường bỏ hoang...', () => { engine = createEngine(audio); });
    await step(0.85, 'Đặt vật phẩm và thả Minh Đù...');
    await wait(350);
    store().setLoading(1, 'Chúc may mắn...');
    store().bumpRun();
    SaveManager.recordPlay(); store().refreshStats();
    input.reset();
    store().setPhase('playing');
    engine?.begin();
    requestLock();
  } catch (err) {
    console.error(err);
    store().toast('Không thể khởi động game. Hãy thử tải lại trang.');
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
  input.reset(); store().setPhase('playing'); void audio.resume(); requestLock();
}
export function toMenu() {
  destroyEngine(); audio.stopAll(); void audio.resume(); releaseLock(); input.reset();
  const s = store();
  s.resetHud(); s.setSummary(null); s.setJumpscare(false); s.setScreen('main'); s.setPhase('menu'); s.refreshStats();
}
