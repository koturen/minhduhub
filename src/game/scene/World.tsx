import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CELL, MAP_H, MAP_W, WALL_H, toWorld } from '../constants';
import type { GameEngine } from '../GameEngine';
import type { Door, Furniture } from '../MapManager';
import { KINDS } from '../mapData';
import { makeFloorTexture, makeWallTexture } from './textures';

export default function World({ engine }: { engine: GameEngine }) {
  const map = engine.map;
  const { wallTex, floorTex } = useMemo(() => ({ wallTex: makeWallTexture(), floorTex: makeFloorTexture() }), []);
  const { walls, floors } = useMemo(() => {
    const walls: { x: number; z: number; color: number }[] = [];
    const floors: { x: number; z: number; color: number }[] = [];
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const i = map.idx(x, y);
      if (map.floor[i]) { floors.push({ x: toWorld(x), z: toWorld(y), color: map.rooms.find((r) => r.id === map.roomOf[i])?.floor ?? 0x444444 }); continue; }
      let color = -1;
      for (let dy = -1; dy <= 1 && color < 0; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (map.inBounds(nx, ny) && map.floor[map.idx(nx, ny)]) { const r = map.rooms.find((rr) => rr.id === map.roomOf[map.idx(nx, ny)]); color = r?.wall ?? 0x777777; break; }
      }
      if (color >= 0) walls.push({ x: toWorld(x), z: toWorld(y), color });
    }
    return { walls, floors };
  }, [map]);

  const wallRef = useRef<THREE.InstancedMesh>(null);
  const floorRef = useRef<THREE.InstancedMesh>(null);
  const floorGeo = useMemo(() => new THREE.PlaneGeometry(CELL, CELL).rotateX(-Math.PI / 2), []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    walls.forEach((w, i) => { m.setPosition(w.x, WALL_H / 2, w.z); wallRef.current?.setMatrixAt(i, m); wallRef.current?.setColorAt(i, c.setHex(w.color)); });
    floors.forEach((f, i) => { m.setPosition(f.x, 0, f.z); floorRef.current?.setMatrixAt(i, m); floorRef.current?.setColorAt(i, c.setHex(f.color)); });
    for (const r of [wallRef, floorRef]) { if (r.current) { r.current.instanceMatrix.needsUpdate = true; if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true; } }
  }, [walls, floors]);

  return (
    <group>
      <instancedMesh ref={wallRef} args={[undefined, undefined, walls.length]} frustumCulled={false}>
        <boxGeometry args={[CELL, WALL_H, CELL]} />
        <meshLambertMaterial map={wallTex} />
      </instancedMesh>
      <instancedMesh ref={floorRef} args={[floorGeo, undefined, floors.length]} frustumCulled={false}>
        <meshLambertMaterial map={floorTex} />
      </instancedMesh>
      <mesh position={[MAP_W, WALL_H, MAP_H]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[MAP_W * CELL, MAP_H * CELL]} />
        <meshLambertMaterial color={0x2b2b2b} />
      </mesh>
      <Lamps engine={engine} />
      {map.furniture.map((f) => <FurnitureView key={f.id} f={f} engine={engine} />)}
      {map.doors.map((d) => <DoorView key={d.id} door={d} engine={engine} />)}
      <ExitSign engine={engine} />
    </group>
  );
}

function Lamps({ engine }: { engine: GameEngine }) {
  const hallRef = useRef<THREE.InstancedMesh>(null);
  const roomRef = useRef<THREE.InstancedMesh>(null);
  const hall = useMemo(() => engine.map.lamps.filter((l) => l.hall), [engine]);
  const rooms = useMemo(() => engine.map.lamps.filter((l) => !l.hall), [engine]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    hall.forEach((l, i) => { m.setPosition(l.wx, WALL_H - 0.04, l.wz); hallRef.current?.setMatrixAt(i, m); });
    rooms.forEach((l, i) => { m.setPosition(l.wx, WALL_H - 0.04, l.wz); roomRef.current?.setMatrixAt(i, m); });
    for (const r of [hallRef, roomRef]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [hall, rooms]);
  const hallMat = useRef<THREE.MeshBasicMaterial>(null);
  const roomMat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const on = engine.power && engine.blackout <= 0;
    const flick = engine.hallDark > 0 ? (Math.sin(clock.elapsedTime * 40) > 0.2 && engine.hallDark > 8 ? 1 : 0) : 1;
    hallMat.current?.color.setHex(on && flick ? 0xfff0d0 : !engine.power ? 0x3a0808 : 0x1a1a1a);
    roomMat.current?.color.setHex(on ? 0xfff0d0 : 0x1a1a1a);
  });
  return (
    <>
      <instancedMesh ref={hallRef} args={[undefined, undefined, hall.length]} frustumCulled={false}><boxGeometry args={[1.4, 0.06, 0.45]} /><meshBasicMaterial ref={hallMat} /></instancedMesh>
      <instancedMesh ref={roomRef} args={[undefined, undefined, rooms.length]} frustumCulled={false}><boxGeometry args={[1.2, 0.06, 0.45]} /><meshBasicMaterial ref={roomMat} /></instancedMesh>
    </>
  );
}

function FurnitureView({ f, engine }: { f: Furniture; engine: GameEngine }) {
  const def = KINDS[f.kind];
  const screen = useRef<THREE.MeshBasicMaterial>(null);
  const led = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const on = engine.power && engine.blackout <= 0;
    screen.current?.color.setHex(on ? (f.interact === 'terminal' ? 0x4cff9a : 0x2a6a8a) : 0x060606);
    if (led.current) led.current.color.setHex(engine.power ? 0x33ff66 : Math.sin(clock.elapsedTime * 3) > 0 ? 0xff2222 : 0x330000);
  });
  const col = def.color;
  if (f.kind === 'board') {
    const off = f.wall === 'n' ? [0, 1.7, -0.95] : f.wall === 's' ? [0, 1.7, 0.95] : [0, 1.7, 0];
    return (<mesh position={[f.wx + off[0], off[1], f.wz + off[2]]}><boxGeometry args={[2.6, 1.3, 0.06]} /><meshLambertMaterial color={0x1f3a2c} emissive={0x0a1a10} /></mesh>);
  }
  if (f.kind === 'fusebox') {
    return (
      <group position={[f.wx + (f.wall === 'e' ? 0.9 : 0), 1.4, f.wz]}>
        <mesh><boxGeometry args={[0.2, 1.0, 0.8]} /><meshLambertMaterial color={0x555a60} /></mesh>
        <mesh position={[-0.12, 0.3, 0]}><boxGeometry args={[0.04, 0.12, 0.12]} /><meshBasicMaterial ref={led} /></mesh>
      </group>
    );
  }
  if (f.kind === 'desk' || f.kind === 'table') {
    return (
      <group position={[f.wx, 0, f.wz]}>
        <mesh position={[0, def.h - 0.04, 0]}><boxGeometry args={[def.w, 0.08, def.d]} /><meshLambertMaterial color={col} /></mesh>
        <mesh position={[0, (def.h - 0.08) / 2, 0]}><boxGeometry args={[def.w - 0.2, def.h - 0.08, def.d - 0.2]} /><meshLambertMaterial color={0x2a1c12} /></mesh>
      </group>
    );
  }
  return (
    <group position={[f.wx, 0, f.wz]}>
      <mesh position={[0, def.h / 2, 0]}><boxGeometry args={[def.w, def.h, def.d]} /><meshLambertMaterial color={col} /></mesh>
      {f.kind === 'computer' && (
        <mesh position={[0, def.h + 0.3, -0.2]}><boxGeometry args={[0.8, 0.5, 0.06]} /><meshBasicMaterial ref={screen} /></mesh>
      )}
      {f.kind === 'locker' && <mesh position={[0, 1.2, 0.51]}><boxGeometry args={[0.6, 0.05, 0.02]} /><meshBasicMaterial color={0x111111} /></mesh>}
    </group>
  );
}

function DoorView({ door, engine }: { door: Door; engine: GameEngine }) {
  const hinge = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (hinge.current) hinge.current.rotation.y = -door.anim * 1.5;
    if (lamp.current) lamp.current.color.setHex(door.gate && !engine.gateOpen ? (Math.sin(clock.elapsedTime * 4) > 0 ? 0xff1a1a : 0x550000) : 0x22ff66);
  });
  const x = toWorld(door.x), z = toWorld(door.y);
  const rot = door.orient === 'h' ? 0 : Math.PI / 2;
  const color = door.gate ? 0x4a4f58 : door.locked ? 0x5a2a2a : 0x6b4428;
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <mesh position={[0, WALL_H - 0.35, 0]}><boxGeometry args={[CELL, 0.7, 0.35]} /><meshLambertMaterial color={0x3a3a3a} /></mesh>
      <group ref={hinge} position={[-0.95, 0, 0]}>
        <mesh position={[0.95, 1.2, 0]}><boxGeometry args={[1.9, 2.4, door.gate ? 0.2 : 0.12]} /><meshLambertMaterial color={color} /></mesh>
        {door.gate && <mesh position={[1.7, 1.4, 0.12]}><boxGeometry args={[0.12, 0.12, 0.05]} /><meshBasicMaterial ref={lamp} /></mesh>}
      </group>
    </group>
  );
}

function ExitSign({ engine }: { engine: GameEngine }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => { mat.current?.color.setHex(engine.gateOpen ? (Math.sin(clock.elapsedTime * 6) > 0 ? 0x33ff77 : 0x1a8844) : 0x061a0c); });
  return (<mesh position={[toWorld(38), 2.7, toWorld(30) - 0.4]}><boxGeometry args={[1.4, 0.4, 0.05]} /><meshBasicMaterial ref={mat} /></mesh>);
}
