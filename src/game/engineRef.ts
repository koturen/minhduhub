import type { AudioManager } from './AudioManager';
import { GameEngine } from './GameEngine';

let current: GameEngine | null = null;
export const getEngine = () => current;
export function createEngine(audio: AudioManager): GameEngine {
  current?.dispose();
  current = new GameEngine(audio);
  if (import.meta.env.DEV) (window as unknown as { __engine?: GameEngine }).__engine = current; // debugging aid, dev builds only
  return current;
}
export function destroyEngine() { current?.dispose(); current = null; }
