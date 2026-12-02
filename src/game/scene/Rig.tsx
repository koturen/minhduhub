import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { GameEngine } from '../GameEngine';
import { useGameStore } from '../store';
import type { Quality } from '../SaveManager';
import { SHAKE } from '../gameConfig';
import { GAME_CONFIG } from '../config';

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
    if (import.meta.env.DEV) (window as unknown as { __camera?: THREE.Camera }).__camera = camera; // debugging aid, dev builds only
    return () => { camera.remove(spot); camera.remove(target); };
  }, [camera, scene, spot, target]);

  useFrame(({ clock }, rawDt) => {
    const st = useGameStore.getState();
    if (st.phase === 'playing') engine.update(rawDt);
    const p = engine.player;
    camera.rotation.order = 'YXZ';
    // Camera shake is driven by the real distance to Minh Du (extreme tier only) and can be switched off in Settings.
    const px = engine.proximity;
    const shake = st.settings.cameraShake && !engine.over ? px.shake : 0;
    const tt = clock.elapsedTime * SHAKE.frequency;
    const nx = shake ? (Math.sin(tt * 1.7) + Math.sin(tt * 2.9 + 1.3)) * 0.5 * shake : 0;
    const ny = shake ? (Math.sin(tt * 2.3 + 0.4) + Math.sin(tt * 3.7)) * 0.5 * shake : 0;
    camera.position.set(p.x + nx * SHAKE.maxPosition, p.camY + ny * SHAKE.maxPosition, p.z);
    camera.rotation.set(p.pitch + ny * SHAKE.maxRotation, p.yaw + nx * SHAKE.maxRotation, nx * SHAKE.maxRotation * 1.5);

    const t = clock.elapsedTime;
    const lowBat = p.battery < GAME_CONFIG.flashlight.lowBatteryThreshold;
    const flick = lowBat ? (Math.sin(t * 31) > -0.3 ? 1 : 0.15) : 1;
    spot.intensity = p.flashlight ? GAME_CONFIG.flashlight.intensity * flick : 0;

    // Colour shift toward dark red as he approaches (part of the "screen effects" setting).
    const tint = st.settings.screenEffects ? px.tint : 0;
    if (scene.fog) scene.fog.color.setRGB(0.016 + 0.2 * tint, 0.016, 0.016);
    if (scene.background instanceof THREE.Color) scene.background.setRGB(0.012 + 0.16 * tint, 0.012, 0.012);
    if (ambient.current) ambient.current.color.setRGB(0.72 + 0.28 * tint, 0.72 - 0.42 * tint, 0.82 - 0.55 * tint);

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
