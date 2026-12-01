import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GAME_CONFIG } from '../config';
import type { GameEngine } from '../GameEngine';
import { RING_LIFE } from '../PulseSystem';
import { buildPulseDevice } from './models';

const BLUE = 0x3da5ff;
const CYAN = 0x9fe8ff;
const POOL = 4;

/** Expanding circular electric pulse (floor ring + translucent shell + flash light). */
export function PulseRings({ engine }: { engine: GameEngine }) {
  const rings = useRef<(THREE.Group | null)[]>([]);
  const flash = useRef<THREE.PointLight>(null);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), []);
  const shellGeo = useMemo(() => new THREE.SphereGeometry(1, 28, 14), []);
  useEffect(() => () => { ringGeo.dispose(); shellGeo.dispose(); }, [ringGeo, shellGeo]);

  useFrame(() => {
    const live = engine.pulse.rings, R = GAME_CONFIG.pulse.range;
    for (let i = 0; i < POOL; i++) {
      const g = rings.current[i], r = live[i];
      if (!g) continue;
      if (!r) { g.visible = false; continue; }
      const k = Math.min(1, r.t / RING_LIFE), e = 1 - (1 - k) * (1 - k);
      g.visible = true;
      g.position.set(r.x, 0, r.z);
      g.scale.setScalar(Math.max(0.05, e * R));
      g.children.forEach((c, ci) => { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (ci === 0 ? 0.95 : ci === 1 ? 0.55 : 0.14) * (1 - k); });
    }
    const newest = live[live.length - 1];
    if (flash.current) {
      if (newest) { flash.current.position.set(newest.x, 1.4, newest.z); flash.current.intensity = Math.max(0, 1 - newest.t / 0.45) * 90; }
      else flash.current.intensity = 0;
    }
  });

  const mat = (c: number) => <meshBasicMaterial color={c} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />;
  return (
    <>
      {Array.from({ length: POOL }, (_, i) => (
        <group key={i} ref={(g) => { rings.current[i] = g; }} visible={false}>
          <mesh geometry={ringGeo} position={[0, 0.06, 0]}>{mat(CYAN)}</mesh>
          <mesh geometry={ringGeo} position={[0, 1.1, 0]} scale={[0.96, 1, 0.96]}>{mat(BLUE)}</mesh>
          <mesh geometry={shellGeo} scale={[1, 0.6, 1]}>{mat(BLUE)}</mesh>
        </group>
      ))}
      <pointLight ref={flash} color={BLUE} intensity={0} distance={GAME_CONFIG.pulse.range * 1.5} decay={2} />
    </>
  );
}

/** First-person Electric Pulse device: glows when ready, recoils and spins its emitter when fired. */
export function HeldPulseDevice({ engine }: { engine: GameEngine }) {
  const { camera } = useThree();
  const model = useMemo(() => buildPulseDevice(BLUE, true), []);
  const root = useMemo(() => {
    const g = new THREE.Group();
    g.add(model);
    model.rotation.y = Math.PI / 2 + 0.28; // emitter points forward (-Z)
    g.position.set(0.27, -0.23, -0.5);
    g.visible = false;
    return g;
  }, [model]);
  const light = useMemo(() => new THREE.PointLight(BLUE, 0, 2.2, 2), []);

  useEffect(() => {
    root.add(light);
    light.position.set(0.1, 0.05, -0.1);
    camera.add(root);
    return () => { camera.remove(root); root.remove(light); light.dispose(); };
  }, [camera, root, light]);

  useFrame(({ clock }) => {
    const p = engine.pulse, t = clock.elapsedTime;
    root.visible = p.owned && !engine.player.hidden;
    if (!root.visible) { light.intensity = 0; return; }
    const a = p.useAnim;                                   // 1 -> 0 after firing
    const ready = p.ready;
    const idle = ready ? 0.65 + 0.35 * Math.sin(t * 5) : 0.15;
    const walk = engine.player.moving ? Math.sin(engine.player.bob) * 0.008 : 0;
    root.position.set(0.27, -0.23 + Math.sin(t * 1.3) * 0.004 + walk, -0.5 + a * 0.1);
    root.rotation.set(-a * 0.35, 0, a * 0.12);
    const col = new THREE.Color(ready || a > 0 ? CYAN : 0x1a3050).multiplyScalar(0.35 + 0.65 * Math.min(1, idle + a));
    for (const n of ['emitter', 'core']) {
      const m = model.getObjectByName(n) as THREE.Mesh | undefined;
      if (m) { (m.material as THREE.MeshBasicMaterial).color.copy(col); if (n === 'core') m.scale.setScalar(1 + a * 1.6); else m.rotation.z = t * (ready ? 2 : 0) + a * 12; }
    }
    for (let i = 0; i < 3; i++) {
      const m = model.getObjectByName(`pip${i}`) as THREE.Mesh | undefined;
      if (m) (m.material as THREE.MeshBasicMaterial).color.setHex(i < p.charges ? (a > 0 ? 0xffffff : CYAN) : 0x23272e);
    }
    light.intensity = (ready ? 0.5 + 0.25 * Math.sin(t * 5) : 0.04) + a * 4;
  });
  return null;
}
