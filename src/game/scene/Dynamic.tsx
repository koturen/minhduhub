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

export function MinhDu({ engine }: { engine: GameEngine }) {
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Mesh>(null);
  const armL = useRef<THREE.Mesh>(null);
  const armR = useRef<THREE.Mesh>(null);
  const legs = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const face = getFace();
  const headW = face ? Math.min(1.25, Math.max(0.65, face.aspect)) * 0.95 : 0.8;
  const px = useRef({ x: engine.ai.x, z: engine.ai.z });

  useFrame(({ clock }) => {
    const ai = engine.ai;
    if (!root.current) return;
    root.current.position.set(ai.x, 0, ai.z);
    root.current.rotation.y = ai.yaw + Math.PI;
    const moved = Math.hypot(ai.x - px.current.x, ai.z - px.current.z);
    px.current = { x: ai.x, z: ai.z };
    const t = clock.elapsedTime;
    const swing = moved > 0.001 ? Math.sin(t * (ai.state === 'chase' ? 14 : 7)) * 0.5 : 0;
    const chase = ai.state === 'chase';
    if (armL.current) armL.current.rotation.x = (chase ? -1.2 : 0) + swing;
    if (armR.current) armR.current.rotation.x = (chase ? -1.2 : 0) - swing;
    if (legs.current) legs.current.scale.y = 1 - Math.abs(swing) * 0.06;
    if (head.current) {
      head.current.rotation.y = Math.atan2(camera.position.x - ai.x, camera.position.z - ai.z) - root.current.rotation.y;
      head.current.rotation.z = Math.sin(t * 1.3) * 0.05 + (chase ? Math.sin(t * 30) * 0.03 : 0);
    }
  });
  const suit = <meshLambertMaterial color={0x150b0c} emissive={0x1a0000} />;
  return (
    <group ref={root}>
      <mesh ref={legs} position={[0, 0.45, 0]}><boxGeometry args={[0.5, 0.9, 0.3]} />{suit}</mesh>
      <mesh position={[0, 1.2, 0]}><boxGeometry args={[0.72, 0.95, 0.38]} />{suit}</mesh>
      <mesh ref={armL} position={[-0.46, 1.5, 0]} geometry={useMemo(() => new THREE.BoxGeometry(0.17, 0.95, 0.2).translate(0, -0.42, 0), [])}>{suit}</mesh>
      <mesh ref={armR} position={[0.46, 1.5, 0]} geometry={useMemo(() => new THREE.BoxGeometry(0.17, 0.95, 0.2).translate(0, -0.42, 0), [])}>{suit}</mesh>
      <mesh position={[0, 1.75, 0]}><boxGeometry args={[0.16, 0.2, 0.16]} />{suit}</mesh>
      <mesh ref={head} position={[0, 2.08, 0]}>
        <planeGeometry args={[headW * 1.15, 1.15]} />
        <meshLambertMaterial map={face?.texture} emissiveMap={face?.texture} emissive={0x331414} side={THREE.DoubleSide} transparent alphaTest={0.05} />
      </mesh>
    </group>
  );
}
