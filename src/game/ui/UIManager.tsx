import { useEffect } from 'react';
import GameCanvas from '../scene/GameCanvas';
import { loadFace } from '../scene/textures';
import { getEngine, destroyEngine } from '../engineRef';
import { audio, pauseGame, resumeGame } from '../gameFlow';
import { attachInput, detachInput } from '../input';
import { useGameStore } from '../store';
import Backpack from './Backpack';
import HUD from './HUD';
import ProximityFX from './ProximityFX';
import { GameOver, Jumpscare, WinScreen } from './Overlays';
import { Loading, MainMenu, PauseMenu } from './Menus';
import PuzzleModal from './Puzzles';
import TouchControls from './TouchControls';

/** Chooses which screen to show and wires global input / pointer-lock / visibility handling. */
export default function UIManager() {
  const phase = useGameStore((s) => s.phase);
  const runId = useGameStore((s) => s.runId);
  const jumpscare = useGameStore((s) => s.jumpscare);
  const touch = useGameStore((s) => s.isTouch);
  const toasts = useGameStore((s) => s.toasts);
  const engine = getEngine();

  useEffect(() => {
    attachInput();
    void loadFace().then((f) => useGameStore.getState().setFace(f.url));
    let wasLocked = false;
    const onLock = () => {
      const s = useGameStore.getState();
      const locked = Boolean(document.pointerLockElement);
      s.setLocked(locked);
      if (!locked && wasLocked && s.phase === 'playing' && !s.puzzle && !s.backpackOpen) pauseGame();
      wasLocked = locked;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      const s = useGameStore.getState();
      if (s.phase === 'playing' && s.puzzle) { getEngine()?.closePuzzle(); return; }
      if (s.phase === 'playing' && s.backpackOpen) { getEngine()?.toggleBackpack(false); return; }
      if (s.phase === 'playing' && !document.pointerLockElement) pauseGame();
      else if (s.phase === 'paused') resumeGame();
    };
    const onVis = () => { if (document.hidden) pauseGame(); };
    document.addEventListener('pointerlockchange', onLock);
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      detachInput();
      destroyEngine();
      void audio.dispose();
      if (document.pointerLockElement) document.exitPointerLock();
      useGameStore.getState().setPhase('menu');
    };
  }, []);

  const inGame = engine && (phase === 'playing' || phase === 'paused' || phase === 'gameover' || phase === 'win');
  return (
    <div className="game-root">
      {inGame && <GameCanvas key={runId} engine={engine} />}
      {phase === 'menu' && <MainMenu />}
      {phase === 'menu' && toasts.length > 0 && <p role="alert" className="absolute inset-x-0 bottom-6 z-40 mx-auto w-fit max-w-[90%] border border-red-800 bg-black px-3 py-2 text-sm">{toasts[toasts.length - 1].text}</p>}
      {phase === 'loading' && <Loading />}
      {phase === 'playing' && <><ProximityFX /><HUD /><Backpack /><PuzzleModal />{touch && <TouchControls />}</>}
      {phase === 'paused' && <PauseMenu />}
      {jumpscare && <Jumpscare />}
      {phase === 'gameover' && <GameOver />}
      {phase === 'win' && <WinScreen />}
      <div className="scanlines opacity-60" />
    </div>
  );
}
