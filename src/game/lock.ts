import { useGameStore } from './store';

/** Pointer-lock helpers (kept out of gameFlow so the engine can use them without a circular import). */
export function requestLock() {
  if (typeof document === 'undefined' || useGameStore.getState().isTouch) return;
  const c = document.querySelector<HTMLCanvasElement>('.game-root canvas');
  try { const r = c?.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => undefined); } catch { /* the player can click to retry */ }
}
export function releaseLock() {
  if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
}
