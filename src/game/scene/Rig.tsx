import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GAME_CONFIG } from '../config';
import type { GameEngine } from '../GameEngine';
import { useGameStore } from '../store';
import type { Quality } from '../SaveManager';

const LAMPS: Record<Quality, number> = { low: 2, medium: 3, high: 5 };
export const FOG: Record<Quality, number> = { low: 0.075, medium: 0.058, high: 0.048 };

/** Camera control, per-frame engine update, flashlight, ambient and the pooled lamp lights. */
export default function Rig({ engine, quality }: { engine: GameEngine; quality: Quality }) {
  const { camera, scene } = useThree();
  const ambient = useRef<THREE.AmbientLight>(null);
  const spot = useMemo(() => new THREE.SpotLight(0xfff2d6, 0, GAME_CONFIG.flashlight.distance, GAME_CONFIG.flashlight.angle, GAME_CONFIG.flashlight.penumbra, GAME_CONFIG.flashlight.decay), []);
  const target = useMemo(() => new THREE.Object3D(), []);
  const pool = useRef<(THREE.PointLight | null)[]>([]);
  const count = LAMPS[quality];

  useEffect(() => {
    target.position.set(0, 0, -6);
    camera.add(spot); camera.add(target); spot.target = target;
    scene.add(camera);
    return () => { camera.remove(spot); camera.remove(target); };
  }, [camera, scene, spot, target]);

  useFrame(({ clock }, rawDt) => {
    const st = useGameStore.getState();
    if (st.phase === 'playing') engine.update(rawDt);
    const p = engine.player;
    camera.rotation.order = 'YXZ';
    const close = engine.ai.state === 'idle' ? 0 : Math.max(0, 1 - engine.ai.dist / 10);
    camera.position.set(p.x, p.camY, p.z);
    camera.rotation.set(p.pitch, p.yaw, Math.sin(clock.elapsedTime * 38) * 0.012 * close * close);

    const t = clock.elapsedTime;
    const lowBat = p.battery < GAME_CONFIG.flashlight.lowBatteryThreshold;
    const flick = lowBat ? (Math.sin(t * 31) > -0.3 ? 1 : 0.15) : 1;
    spot.intensity = p.flashlight ? GAME_CONFIG.flashlight.intensity * flick : 0;

    const powered = engine.power && engine.blackout <= 0;
    const b = st.settings.brightness;
    if (ambient.current) ambient.current.intensity = (powered ? 1.5 : engine.power ? 0.6 : 0.95) * b;

    // pooled lamp lights follow the nearest lamps
    const near = engine.map.lamps
      .map((l) => ({ l, d: (l.wx - p.x) ** 2 + (l.wz - p.z) ** 2 }))
      .sort((a, c) => a.d - c.d)
      .slice(0, count);
    near.forEach(({ l }, i) => {
      const pl = pool.current[i];
      if (!pl) return;
      pl.position.set(l.wx, 2.8, l.wz);
      const hallOut = l.hall && engine.hallDark > 0 && !(Math.sin(t * 40 + l.wx) > 0.3 && engine.hallDark > 8);
      if (powered && !hallOut) { pl.color.setHex(0xffe9c4); pl.intensity = 18 * b; }
      else if (!engine.power && l.hall) { pl.color.setHex(0xff2a2a); pl.intensity = 1.8 * b; }
      else pl.intensity = 0;
    });
  });

  return (
    <>
      <ambientLight ref={ambient} color={0xb8b8d0} intensity={0.55} />
      {Array.from({ length: count }, (_, i) => (
        <pointLight key={i} ref={(el) => { pool.current[i] = el; }} distance={16} decay={2} intensity={0} />
      ))}
    </>
  );
}
