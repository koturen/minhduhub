import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import type { GameEngine } from '../GameEngine';
import { useGameStore } from '../store';
import World from './World';
import Rig, { FOG } from './Rig';
import { Items, MinhDu } from './Dynamic';
import { HeldPulseDevice, PulseRings } from './GadgetFx';
import { loadModelOverrides } from './models';

const DPR = { low: 0.65, medium: 1, high: Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio, 1.5) } as const;

export default function GameCanvas({ engine }: { engine: GameEngine }) {
  const quality = useGameStore((s) => s.settings.quality);
  useEffect(() => { void loadModelOverrides(); }, []);
  return (
    <Canvas
      dpr={DPR[quality]}
      gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      camera={{ fov: 72, near: 0.05, far: 70 }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      <color attach="background" args={['#030303']} />
      <fogExp2 attach="fog" args={[0x040404, FOG[quality]]} />
      <Rig engine={engine} quality={quality} />
      <World engine={engine} />
      <Items engine={engine} />
      <MinhDu engine={engine} />
      <PulseRings engine={engine} />
      <HeldPulseDevice engine={engine} />
    </Canvas>
  );
}
