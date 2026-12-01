import * as THREE from 'three';
import { GAME_CONFIG } from '../config';
import type { ModelKind } from '../items';

/**
 * Procedural low-poly placeholder models (no external assets, no textures).
 * Geometries/materials are cached and shared, so every world item costs only a few draw calls.
 * Optional .glb files from GAME_CONFIG.modelOverrides replace a kind when they load; failures are silent.
 */

const geos = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geos.get(key);
  if (!g) { g = make(); geos.set(key, g); }
  return g;
}
const mats = new Map<string, THREE.Material>();
/** Slightly self-lit so items stay readable in the dark school. */
function lit(color: number, glow = 0.5): THREE.Material {
  const k = `l${color}:${glow}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow }); mats.set(k, m); }
  return m;
}
function basic(color: number): THREE.Material {
  const k = `b${color}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); mats.set(k, m); }
  return m;
}
function glass(color: number, opacity: number): THREE.Material {
  const k = `g${color}:${opacity}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }); mats.set(k, m); }
  return m;
}

type V3 = [number, number, number];
function part(g: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], name?: string): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(p[0], p[1], p[2]);
  mesh.rotation.set(r[0], r[1], r[2]);
  if (name) mesh.name = name;
  return mesh;
}
const box = (w: number, h: number, d: number) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt: number, rb: number, h: number, seg = 10) => geo(`cyl${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const tor = (r: number, t: number) => geo(`tor${r},${t}`, () => new THREE.TorusGeometry(r, t, 6, 16));
const sph = (r: number) => geo(`sph${r}`, () => new THREE.SphereGeometry(r, 10, 8));
const HP = Math.PI / 2;

function flashlight(color: number) {
  const g = new THREE.Group();
  g.add(part(cyl(0.035, 0.035, 0.2), lit(0x59616e), [0, 0, 0], [0, 0, HP]));
  g.add(part(cyl(0.06, 0.038, 0.07), lit(0x3b414b), [0.135, 0, 0], [0, 0, -HP]));
  g.add(part(cyl(0.052, 0.052, 0.008), basic(color), [0.173, 0, 0], [0, 0, HP]));
  g.add(part(cyl(0.039, 0.039, 0.03), lit(0x3b414b), [-0.11, 0, 0], [0, 0, HP]));
  g.add(part(box(0.03, 0.012, 0.02), lit(0xc0392b, 0.8), [-0.01, 0.037, 0]));
  return g;
}
function key(color: number) {
  const g = new THREE.Group();
  g.add(part(tor(0.05, 0.016), lit(color, 0.7), [-0.1, 0, 0]));
  g.add(part(box(0.2, 0.022, 0.022), lit(color, 0.7), [0.02, 0, 0]));
  g.add(part(box(0.025, 0.05, 0.02), lit(color, 0.7), [0.1, -0.03, 0]));
  g.add(part(box(0.025, 0.035, 0.02), lit(color, 0.7), [0.06, -0.025, 0]));
  return g;
}
function card(color: number) {
  const g = new THREE.Group();
  g.add(part(box(0.22, 0.14, 0.01), lit(0xdfe3ea, 0.5)));
  g.add(part(box(0.22, 0.03, 0.012), basic(color), [0, 0.035, 0]));
  g.add(part(box(0.035, 0.028, 0.012), lit(0xd4af37, 0.8), [-0.07, -0.012, 0]));
  g.add(part(box(0.05, 0.06, 0.012), lit(0x8892a0, 0.4), [0.065, -0.02, 0]));
  return g;
}
function battery(color: number) {
  const g = new THREE.Group();
  g.add(part(cyl(0.04, 0.04, 0.15), lit(0x2e7d3a, 0.5)));
  g.add(part(cyl(0.0415, 0.0415, 0.05), basic(color), [0, 0.01, 0]));
  g.add(part(cyl(0.016, 0.016, 0.02), lit(0xc7ccd4, 0.6), [0, 0.085, 0]));
  return g;
}
function energy(color: number) {
  const g = new THREE.Group();
  g.add(part(cyl(0.045, 0.045, 0.16), glass(color, 0.3)));
  g.add(part(cyl(0.028, 0.028, 0.13), basic(color)));
  g.add(part(cyl(0.05, 0.05, 0.02), lit(0x2a2f38, 0.5), [0, 0.09, 0]));
  g.add(part(cyl(0.05, 0.05, 0.02), lit(0x2a2f38, 0.5), [0, -0.09, 0]));
  g.add(part(tor(0.049, 0.006), basic(0xbfe6ff), [0, 0, 0], [HP, 0, 0]));
  return g;
}
function note(color: number) {
  const g = new THREE.Group();
  g.add(part(box(0.2, 0.28, 0.006), lit(color, 0.55), [0, 0, 0], [0, 0, 0.12]));
  for (let i = 0; i < 4; i++) g.add(part(box(0.14, 0.008, 0.002), basic(0x3b3b3b), [0, 0.08 - i * 0.05, 0.005], [0, 0, 0.12]));
  return g;
}
function fuse(color: number) {
  const g = new THREE.Group();
  g.add(part(cyl(0.03, 0.03, 0.14), glass(color, 0.55)));
  g.add(part(box(0.006, 0.12, 0.006), basic(0xffe2a8)));
  g.add(part(cyl(0.034, 0.034, 0.025), lit(0xc7ccd4, 0.6), [0, 0.08, 0]));
  g.add(part(cyl(0.034, 0.034, 0.025), lit(0xc7ccd4, 0.6), [0, -0.08, 0]));
  return g;
}
function phone(color: number) {
  const g = new THREE.Group();
  g.add(part(box(0.075, 0.15, 0.012), lit(0x20242b, 0.5)));
  g.add(part(box(0.064, 0.125, 0.013), basic(color), [0, 0.003, 0]));
  return g;
}

/**
 * Futuristic handheld Electric Pulse device. The emitter points along +X.
 * `instance` = own (non-shared) materials so the held version can recolour its glow, pips and core per frame.
 * Named parts: emitter, core, pip0..pip2 (charge lights).
 */
export function buildPulseDevice(color: number, instance = false): THREE.Group {
  const g = new THREE.Group();
  const glow = (c: number) => (instance ? new THREE.MeshBasicMaterial({ color: c }) : basic(c));
  g.add(part(box(0.2, 0.11, 0.07), lit(0x2a2f38, 0.55)));                      // body
  g.add(part(box(0.1, 0.012, 0.072), lit(0x4a5260, 0.6), [-0.02, 0.058, 0]));  // top plate
  g.add(part(box(0.06, 0.1, 0.05), lit(0x20242b, 0.5), [-0.045, -0.09, 0], [0, 0, 0.18])); // grip
  g.add(part(cyl(0.05, 0.036, 0.06), lit(0x3a414d, 0.6), [0.125, 0, 0], [0, 0, -HP]));      // barrel
  g.add(part(tor(0.05, 0.009), glow(color), [0.158, 0, 0], [0, HP, 0], 'emitter'));          // emitter ring
  g.add(part(sph(0.028), glow(color), [0.115, 0, 0], [0, 0, 0], 'core'));                    // core
  for (let i = 0; i < 3; i++) g.add(part(box(0.028, 0.008, 0.03), glow(color), [-0.065 + i * 0.04, 0.068, 0], [0, 0, 0], `pip${i}`));
  g.add(part(cyl(0.005, 0.005, 0.06), lit(0x9aa3b2, 0.6), [0.03, 0.09, 0.02]));              // antenna
  g.add(part(cyl(0.005, 0.005, 0.045), lit(0x9aa3b2, 0.6), [0.05, 0.08, -0.02]));
  return g;
}

// ---------------------------------------------------------------- optional .glb overrides
const overrides = new Map<string, THREE.Object3D>();
/** Bumps whenever an override finishes loading so views can rebuild. */
export let modelVersion = 0;

export async function loadModelOverrides(): Promise<void> {
  const entries = Object.entries(GAME_CONFIG.modelOverrides);
  if (!entries.length) return;
  try {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    for (const [kind, url] of entries) {
      try {
        const gltf = await loader.loadAsync(url);
        const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
        const m = Math.max(size.x, size.y, size.z);
        if (m > 0) gltf.scene.scale.multiplyScalar(0.3 / m); // normalise to ~0.3 world units
        overrides.set(kind, gltf.scene);
        modelVersion++;
      } catch { /* missing or invalid model: keep the placeholder */ }
    }
  } catch { /* loader unavailable: keep placeholders */ }
}

export function buildModel(kind: ModelKind, color: number): THREE.Group {
  const o = overrides.get(kind);
  if (o) { const g = new THREE.Group(); g.add(o.clone(true)); return g; }
  switch (kind) {
    case 'flashlight': return flashlight(color);
    case 'key': return key(color);
    case 'card': return card(color);
    case 'battery': return battery(color);
    case 'energy': return energy(color);
    case 'note': return note(color);
    case 'pulse': return buildPulseDevice(color);
    case 'fuse': return fuse(color);
    case 'phone': return phone(color);
    default: return key(color);
  }
}

// ---------------------------------------------------------------- glow halo + pickup ring
let haloTex: THREE.Texture | null = null;
function halo(): THREE.Texture | null {
  if (haloTex || typeof document === 'undefined') return haloTex;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.4, 'rgba(255,255,255,0.25)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    haloTex = new THREE.CanvasTexture(c);
  } catch { haloTex = null; } // texture unavailable: items simply have no halo
  return haloTex;
}
const haloMats = new Map<number, THREE.SpriteMaterial>();
export function buildHalo(color: number, size = 0.7): THREE.Sprite | null {
  const map = halo();
  if (!map) return null;
  let m = haloMats.get(color);
  if (!m) { m = new THREE.SpriteMaterial({ map, color, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }); haloMats.set(color, m); }
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}
export const ringGeo = () => geo('pickupRing', () => new THREE.RingGeometry(0.12, 0.16, 24).rotateX(-HP));
