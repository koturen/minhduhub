import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { GameEngine } from '../GameEngine';
import { ALL_SPOTS, KINDS } from '../mapData';
import { getFace } from './textures';

const ITEM_COLOR: Record<string, number> = { key2: 0xffd24a, key3: 0xffd24a, fuse: 0xff8a3c, phone: 0x66ddff, battery: 0x5cff7a };

export function Items({ engine }: { engine: GameEngine }) {
  const spots = useMemo(() => ALL_SPOTS.map((id) => engine.map.furniture.find((f) => f.spot === id)!).filter(Boolean), [engine]);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  useFrame(({ clock }) => {
    spots.forEach((f, i) => {
      const item = engine.items.itemAt(f.spot!);
      const m = refs.current[i];
      if (!m) return;
      m.visible = Boolean(item);
      if (item) {
        m.position.y = KINDS[f.kind].h + 0.22 + Math.sin(clock.elapsedTime * 2 + i) * 0.05;
        m.rotation.y = clock.elapsedTime * 1.5;
        mats.current[i]?.color.setHex(ITEM_COLOR[item] ?? 0xffffff);
        m.scale.setScalar(item === 'battery' ? 0.8 : 1);
      }
    });
  });
  return (
    <>
      {spots.map((f, i) => (
        <mesh key={f.id} ref={(m) => { refs.current[i] = m; }} position={[f.wx, 1.2, f.wz]}>
          <octahedronGeometry args={[0.16]} />
          <meshBasicMaterial ref={(m) => { mats.current[i] = m; }} />
        </mesh>
      ))}
    </>
  );
}

/** Minh Đù is the whole supplied image drawn as a camera-facing sprite (no separate 3D body). */
export function MinhDu({ engine }: { engine: GameEngine }) {
  const root = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const face = getFace();
  const aspect = Math.min(2, Math.max(0.3, face?.aspect ?? 0.5));
  const H = Math.min(2.15, 2.4 / aspect);
  const W = H * aspect;
  const prev = useRef({ x: engine.ai.x, z: engine.ai.z });

  useFrame(({ clock }) => {
    const ai = engine.ai;
    const r = root.current, m = sprite.current;
    if (!r || !m) return;
    r.position.set(ai.x, 0, ai.z);
    const moved = Math.hypot(ai.x - prev.current.x, ai.z - prev.current.z);
    prev.current = { x: ai.x, z: ai.z };
    const t = clock.elapsedTime;
    const chase = ai.state === 'chase';
    const walking = moved > 0.001;
    m.rotation.y = Math.atan2(camera.position.x - ai.x, camera.position.z - ai.z);
    m.position.y = H / 2 + (walking ? Math.abs(Math.sin(t * (chase ? 12 : 6))) * 0.07 : 0);
    m.rotation.z = Math.sin(t * (chase ? 10 : 3)) * (chase ? 0.06 : 0.025);
    m.scale.setScalar(chase ? 1 + Math.sin(t * 22) * 0.018 : 1);
  });

  return (
    <group ref={root}>
      <mesh ref={sprite} position={[0, H / 2, 0]}>
        <planeGeometry args={[W, H]} />
        <meshLambertMaterial map={face?.texture} emissiveMap={face?.texture} emissive={0x331414} side={THREE.DoubleSide} transparent alphaTest={0.05} />
      </mesh>
    </group>
  );
}
