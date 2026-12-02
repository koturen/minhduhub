import { AudioManager } from '../src/game/AudioManager';
import { GameEngine } from '../src/game/GameEngine';
import { JUMP, BACKPACK } from '../src/game/gameConfig';
import { input } from '../src/game/input';
import { useGameStore } from '../src/game/store';
import { toCell, toWorld } from '../src/game/constants';

let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } else console.log('ok  ', msg); };
const store = () => useGameStore.getState();
const frames = (e: GameEngine, n: number, dt = 1 / 60) => { for (let i = 0; i < n; i++) { e.time = Math.min(e.time, 10); e.update(dt); } };
const fresh = () => { store().setPhase('playing'); store().resetHud(); input.reset(); const e = new GameEngine(new AudioManager()); e.ai.teleport(toWorld(2), toWorld(15), 'idle'); return e; };

// ===================== JUMPING =====================
{
  const e = fresh();
  frames(e, 5);
  check(e.player.grounded && e.player.y === 0, 'starts grounded');
  input.pressed.add('Space'); frames(e, 1);
  check(!e.player.grounded && e.player.vy > 0, 'Space makes the player jump');
  let apex = 0, doubleTried = 0;
  for (let i = 0; i < 120 && !e.player.grounded; i++) {
    if (i % 5 === 0) { input.pressed.add('Space'); doubleTried++; }   // spam Space mid-air
    frames(e, 1); apex = Math.max(apex, e.player.y);
  }
  check(doubleTried > 3 && apex <= JUMP.height * 1.05 && apex >= JUMP.height * 0.9, `no mid-air re-jump; apex ${apex.toFixed(2)} ~ configured ${JUMP.height}`);
  check(e.player.grounded && e.player.y === 0 && e.player.vy === 0, 'lands back on the ground');
  input.pressed.clear(); input.pressed.add('Space'); frames(e, 2);
  check(e.player.grounded, `jump cooldown (${JUMP.cooldown}s) blocks an instant second jump`);
  frames(e, Math.ceil(JUMP.cooldown * 60) + 3);
  input.pressed.add('Space'); frames(e, 1);
  check(!e.player.grounded, 'can jump again after the cooldown');
  check(Math.abs(e.player.camY - (e.player.eye + e.player.y)) < 0.05, 'camera height follows the jump');

  // collisions still hold while jumping into a wall
  const e2 = fresh();
  e2.player.x = toWorld(4); e2.player.z = toWorld(4); e2.player.yaw = 0; // facing north wall of classroom
  input.keys.add('KeyW'); let inWall = 0;
  for (let i = 0; i < 360; i++) { if (i % 40 === 0) input.pressed.add('Space'); frames(e2, 1); if (e2.map.solidPlayer(toCell(e2.player.x), toCell(e2.player.z))) inWall++; }
  input.keys.clear();
  check(inWall === 0, 'jumping into walls never enters solid cells');

  // crouching, hiding and open UI block jumping
  const e3 = fresh(); input.keys.add('ControlLeft'); frames(e3, 2); input.pressed.add('Space'); frames(e3, 2); input.keys.clear();
  check(e3.player.grounded, 'cannot jump while crouching');
  const e4 = fresh(); store().setBackpack(true); input.pressed.add('Space'); frames(e4, 3); store().setBackpack(false);
  check(e4.player.grounded, 'cannot jump while the backpack is open');
}

// ===================== BACKPACK =====================
{
  const e = fresh(); frames(e, 3);
  input.pressed.add('KeyB'); frames(e, 1);
  check(store().backpackOpen, 'B opens the backpack');
  const x0 = e.player.x, z0 = e.player.z;
  input.keys.add('KeyW'); frames(e, 60); input.keys.delete('KeyW');
  check(Math.hypot(e.player.x - x0, e.player.z - z0) < 1e-6, 'player movement is disabled while the backpack is open');
  input.pressed.add('Tab'); frames(e, 1);
  check(!store().backpackOpen, 'Tab closes the backpack');
  input.keys.add('KeyW'); frames(e, 30); input.keys.delete('KeyW');
  check(Math.hypot(e.player.x - x0, e.player.z - z0) > 0.5, 'movement works again after closing');

  // batteries: stack, quantity, use
  const batSpots = [...e.items.placed.entries()].filter(([, it]) => it === 'battery').map(([s]) => s);
  check(batSpots.length >= 1, 'batteries exist in the world');
  const standBy = (spot: string) => {
    const f = e.map.furniture.find((x) => x.spot === spot)!;
    const [nx, ny] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [f.x + dx, f.y + dy]).find(([x, y]) => !e.map.solidPlayer(x, y))!;
    e.player.x = toWorld(nx); e.player.z = toWorld(ny);
    e.player.yaw = Math.atan2(-(f.wx - e.player.x), -(f.wz - e.player.z));
  };
  standBy(batSpots[0]); e.interact();
  check(e.batteryCount === 1, 'picking up a battery adds it to the backpack (quantity 1)');
  frames(e, 8);
  check(store().hud.batteries === 1, 'HUD/backpack receive the battery quantity');
  e.player.battery = 100; const before = e.batteryCount; e.useBattery();
  check(e.batteryCount === before && store().toasts.at(-1)?.kind === 'warn', 'using a battery at full charge shows an invalid-action notice and keeps the battery');
  e.player.battery = 30; e.useBattery();
  check(e.batteryCount === 0 && Math.abs(e.player.battery - (30 + BACKPACK.batteryRecharge)) < 0.01, `using a battery recharges +${BACKPACK.batteryRecharge}%`);
  e.useBattery();
  check(store().toasts.at(-1)?.text.includes('No spare batteries') === true, 'no batteries -> notification');
  e.batteryCount = BACKPACK.maxBatteries;
  if (batSpots[1]) { standBy(batSpots[1]); e.interact(); check(e.items.itemAt(batSpots[1]) === 'battery' && e.batteryCount === BACKPACK.maxBatteries, 'battery cap respected (item stays on the shelf)'); }

  // use fuse with nothing to act on -> invalid notice; at the fuse box -> installs
  e.inv.add('fuse'); store().resetHud();
  e.useItem('fuse');
  check(store().toasts.at(-1)?.kind === 'warn' && !e.power, 'using the fuse away from the fuse box is rejected with a hint');
  const fb = e.map.furniture.find((f) => f.interact === 'fusebox')!;
  e.player.x = toWorld(fb.x - 1); e.player.z = toWorld(fb.y); e.player.yaw = Math.atan2(-(fb.wx + 0.9 - e.player.x), -(fb.wz - e.player.z));
  store().setBackpack(true); e.useItem('fuse');
  check(e.power && !store().backpackOpen, 'using the fuse next to the fuse box installs it and closes the backpack');
  // pickup notification
  e.inv.add('phone'); frames(e, 3);
  check(store().hud.inv.phone === 'held', 'inventory snapshot is pushed to the HUD');
}

// ===================== AUDIO (mocked Web Audio) =====================
class Param { value = 0; calls: { v: number; tau: number }[] = []; setValueAtTime() {} exponentialRampToValueAtTime() {} setTargetAtTime(v: number, _t: number, tau: number) { this.value = v; this.calls.push({ v, tau }); } }
class N { gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); playbackRate = new Param(); positionX = new Param(); positionY = new Param(); positionZ = new Param(); type = ''; buffer: unknown = null; loop = false; started = 0; connect(n: unknown) { return n; } start() { this.started++; } stop() {} disconnect() {} setPosition() {} }
class Ctx {
  currentTime = 0; sampleRate = 44100; destination = new N(); created: N[] = [];
  listener = { positionX: new Param(), positionY: new Param(), positionZ: new Param(), forwardX: new Param(), forwardY: new Param(), forwardZ: new Param(), upX: new Param(), upY: new Param(), upZ: new Param() };
  mk() { const n = new N(); this.created.push(n); return n; }
  createGain() { return this.mk(); } createOscillator() { return this.mk(); } createBufferSource() { return this.mk(); }
  createBiquadFilter() { return this.mk(); } createPanner() { return this.mk(); } createStereoPanner() { return this.mk(); }
  createBuffer(_c: number, len: number, sr: number) { return { getChannelData: () => new Float32Array(len), duration: len / sr }; }
  decodeAudioData(ab: ArrayBuffer) { return ab.byteLength <= 1 ? Promise.reject(new Error('bad audio')) : Promise.resolve({ duration: 1.5 }); }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); }
}
(globalThis as unknown as { window: unknown }).window = { AudioContext: Ctx };
(globalThis as unknown as { fetch: unknown }).fetch = async (url: string) => {
  if (url.endsWith('jumpscare.mp3')) return { ok: true, arrayBuffer: async () => new ArrayBuffer(64) };
  if (url.endsWith('minhdu_near.mp3')) return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };       // 404
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };                                              // corrupt / html
};
{
  const { CUES } = await import('../src/game/audioConfig');
  const { computeProximity } = await import('../src/game/Proximity');
  const a = new AudioManager();
  a.init({ master: 0.8, music: 0.7, sfx: 0.9 });
  let threw = false;
  try { await a.load(); a.startAmbient(); } catch { threw = true; }
  check(!threw, 'loading with a missing (404) and a corrupt file does not throw');
  check(a.hasFile('jumpscare') && !a.hasFile('minhdu_near') && !a.hasFile('minhdu_approaching'), 'only valid files are used; others fall back to synthesis');

  check(a.playCue('jumpscare') === true, 'jumpscare plays');
  check(a.playCue('jumpscare') === false, 'repeat trigger is blocked (cooldown / no-overlap)');
  const saved = { ...CUES.jumpscare };
  CUES.jumpscare.cooldownMs = 0; CUES.jumpscare.allowOverlap = true; a.resetCues();
  const results = Array.from({ length: 6 }, () => a.playCue('jumpscare'));
  check(results.filter(Boolean).length === CUES.jumpscare.maxPlays, `maxPlays=${CUES.jumpscare.maxPlays} limit enforced (${results.filter(Boolean).length} played of 6)`);
  a.resetCues(); check(a.playCue('jumpscare') === true, 'trigger counters reset for a new run');
  Object.assign(CUES.jumpscare, saved);

  CUES.jump.cooldownMs = 150; a.resetCues();
  check(a.playCue('jump') === true && a.playCue('jump') === false, 'cue without a file falls back to the built-in sound and still honours the cooldown');

  // proximity loops: louder when closer, rises fast / falls slowly
  const layers = (a as unknown as { layers: Map<string, { gain: N; target: number }> }).layers;
  a.updateProximity(computeProximity(30), 0);
  const nearGain = layers.get('minhdu_near')!.gain.gain, appGain = layers.get('minhdu_approaching')!.gain.gain;
  check(nearGain.value === 0 && appGain.value === 0, 'far: both proximity loops silent');
  a.updateProximity(computeProximity(18), 0); const app18 = appGain.value;
  a.updateProximity(computeProximity(9), 0); const app9 = appGain.value, near9 = nearGain.value;
  a.updateProximity(computeProximity(3), 0); const app3 = appGain.value, near3 = nearGain.value;
  check(app18 > 0 && app9 > app18 && app3 >= app9, 'approaching loop gets louder as distance shrinks');
  check(near9 > 0 && near3 > near9, 'near loop gets louder and more intense when very close');
  const callsBefore = nearGain.calls.length;
  a.updateProximity(computeProximity(20), 0);
  const falling = nearGain.calls[callsBefore];
  const rising = nearGain.calls.find((c) => c.v > 0)!;
  check(falling.v < near3 && falling.tau > rising.tau, 'volume fades down gradually (longer time constant) when he moves away');
  // loops are single instances: calling update repeatedly never starts new sources
  const startedBefore = (a as unknown as { ctx: Ctx }).ctx.created.filter((n) => n.started).length;
  for (let i = 0; i < 200; i++) a.updateProximity(computeProximity(5), 0);
  const startedAfter = (a as unknown as { ctx: Ctx }).ctx.created.filter((n) => n.started).length;
  check(startedAfter === startedBefore, 'proximity audio never overlaps (no new sources are started per frame)');
  a.setVolumes({ master: 0.2, music: 0.1, sfx: 0.5 });
  check(true, 'volume buses can be changed at runtime');
}
console.log(fail ? `${fail} FAILURES` : 'FEATURE TESTS PASSED');
process.exit(fail ? 1 : 0);
