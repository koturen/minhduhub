import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { GameEngine } from '../GameEngine';
import { getItemDef, SPOT_VISUAL, type ModelKind } from '../items';
import { ALL_SPOTS, KINDS } from '../mapData';
import { buildHalo, buildModel, modelVersion, ringGeo } from './models';
import { getFace } from './textures';

interface View { obj: THREE.Group; sig: string; baseY: number; phase: number }
interface Burst { obj: THREE.Group; ring: THREE.Mesh; t: number }
const BURST_LIFE = 0.5;

/** Draws every collectible: furniture-spot items (ItemManager) and loose world items (WorldItems), plus pickup bursts. */
export function Items({ engine }: { engine: GameEngine }) {
  const root = useRef<THREE.Group>(null);
  const views = useRef(new Map<string, View>());
  const bursts = useRef<Burst[]>([]);
  const version = useRef(-1);
  const spots = useMemo(() => ALL_SPOTS.map((id) => engine.map.furniture.find((f) => f.spot === id)!).filter(Boolean), [engine]);

  useEffect(() => () => {
    const r = root.current;
    views.current.forEach((v) => r?.remove(v.obj));
    views.current.clear();
    bursts.current.forEach((b) => { r?.remove(b.obj); (b.ring.material as THREE.Material).dispose(); });
    bursts.current = [];
  }, []);

  useFrame(({ clock }, dt) => {
    const r = root.current;
    if (!r) return;
    const t = clock.elapsedTime;
    if (version.current !== modelVersion) { views.current.forEach((v) => r.remove(v.obj)); views.current.clear(); version.current = modelVersion; }
    const live = new Set<string>();
    const ensure = (key: string, sig: string, model: ModelKind, color: number, x: number, y: number, z: number, phase: number) => {
      live.add(key);
      let v = views.current.get(key);
      if (v && v.sig !== sig) { r.remove(v.obj); views.current.delete(key); v = undefined; }
      if (!v) {
        const obj = buildModel(model, color);
        const h = buildHalo(color);
        if (h) { h.position.y = 0.02; obj.add(h); }
        obj.position.set(x, y, z);
        r.add(obj);
        v = { obj, sig, baseY: y, phase };
        views.current.set(key, v);
      }
    };
    spots.forEach((f, i) => {
      const item = engine.items.itemAt(f.spot!);
      if (!item) return;
      const vis = SPOT_VISUAL[item];
      ensure(`s:${f.spot}`, item, vis.model, vis.color, f.wx, KINDS[f.kind].h + 0.22, f.wz, i);
    });
    engine.world.items.forEach((w, i) => {
      const def = getItemDef(w.type);
      if (!def) return;
      ensure(`w:${w.uid}`, w.type, def.model, def.color, w.x, w.y + (w.onSurface ? 0.2 : 0.34), w.z, i * 1.7);
    });
    views.current.forEach((v, key) => {
      if (!live.has(key)) { r.remove(v.obj); views.current.delete(key); return; }
      v.obj.position.y = v.baseY + Math.sin(t * 2 + v.phase) * 0.04;
      v.obj.rotation.y = t * 1.4 + v.phase;
    });

    // pickup bursts: the model rises and shrinks inside an expanding ring
    for (const fx of engine.pickupFx.splice(0)) {
      const obj = buildModel(fx.model, fx.color);
      obj.position.set(fx.x, fx.y, fx.z);
      const ring = new THREE.Mesh(ringGeo(), new THREE.MeshBasicMaterial({ color: fx.color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.set(fx.x, fx.y - 0.25, fx.z);
      r.add(obj); r.add(ring);
      bursts.current.push({ obj, ring, t: 0 });
    }
    bursts.current = bursts.current.filter((b) => {
      b.t += Math.min(dt, 0.05);
      const k = b.t / BURST_LIFE;
      if (k >= 1) { r.remove(b.obj); r.remove(b.ring); (b.ring.material as THREE.Material).dispose(); return false; }
      b.obj.position.y += dt * 1.3;
      b.obj.rotation.y += dt * 9;
      b.obj.scale.setScalar(Math.max(0.01, 1 - k * k));
      b.ring.scale.setScalar(1 + k * 6);
      (b.ring.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      return true;
    });
  });
  return <group ref={root} />;
}

/** Minh Đù is the whole supplied image drawn as a camera-facing sprite (no separate 3D body). */
export function MinhDu({ engine }: { engine: GameEngine }) {
  const root = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshLambertMaterial>(null);
  const arcs = useRef<THREE.Group>(null);
  const zap = useRef<THREE.PointLight>(null);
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
    const off = ai.state === 'disabled';
    m.rotation.y = Math.atan2(camera.position.x - ai.x, camera.position.z - ai.z);
    if (off) {
      // electric paralysis: stiff, slumped, jittering and crackling blue
      m.position.set((Math.random() - 0.5) * 0.05, H / 2 - 0.08, (Math.random() - 0.5) * 0.05);
      m.rotation.z = 0.14 + (Math.random() - 0.5) * 0.05;
      m.scale.setScalar(1 + (Math.random() - 0.5) * 0.03);
    } else {
      m.position.set(0, H / 2 + (walking ? Math.abs(Math.sin(t * (chase ? 12 : 6))) * 0.07 : 0), 0);
      m.rotation.z = Math.sin(t * (chase ? 10 : 3)) * (chase ? 0.06 : 0.025);
      m.scale.setScalar(chase ? 1 + Math.sin(t * 22) * 0.018 : 1);
    }
    if (mat.current) {
      mat.current.emissive.setHex(off ? 0x1f6bff : 0x331414);
      mat.current.emissiveIntensity = off ? 0.8 + Math.random() * 0.8 : 1;
    }
    if (zap.current) zap.current.intensity = off ? 6 + Math.random() * 10 : 0;
    const a = arcs.current;
    if (a) {
      a.visible = off;
      if (off) a.children.forEach((c) => {
        c.position.set((Math.random() - 0.5) * W, 0.2 + Math.random() * (H - 0.3), (Math.random() - 0.5) * 0.3);
        c.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        c.scale.set(1, 0.4 + Math.random() * 1.2, 1);
      });
    }
  });

  return (
    <group ref={root}>
      <mesh ref={sprite} position={[0, H / 2, 0]}>
        <planeGeometry args={[W, H]} />
        <meshLambertMaterial ref={mat} map={face?.texture} emissiveMap={face?.texture} emissive={0x331414} side={THREE.DoubleSide} transparent alphaTest={0.05} />
      </mesh>
      <group ref={arcs} visible={false}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i}><boxGeometry args={[0.02, 0.5, 0.02]} /><meshBasicMaterial color={0x7fd0ff} /></mesh>
        ))}
      </group>
      <pointLight ref={zap} color={0x4aa8ff} intensity={0} distance={7} decay={2} position={[0, 1.2, 0]} />
    </group>
  );
}
