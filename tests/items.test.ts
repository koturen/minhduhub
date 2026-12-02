import { AudioManager } from '../src/game/AudioManager';
import { GAME_CONFIG, PULSE_DURATION } from '../src/game/config';
import { PLAYER_R, toWorld } from '../src/game/constants';
import { GameEngine } from '../src/game/GameEngine';
import { input } from '../src/game/input';
import { ItemManager } from '../src/game/ItemManager';
import { getItemDef } from '../src/game/items';
import { MapManager } from '../src/game/MapManager';
import { KINDS, PLAYER_START } from '../src/game/mapData';
import { useGameStore } from '../src/game/store';
import { WorldItems } from '../src/game/WorldItems';

let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } else console.log('ok  ', msg); };
useGameStore.getState().setPhase('playing');
// The shipped config spawns no loose energy cells (chance 0); these tests exercise them, so enable them for the whole run.
GAME_CONFIG.spawn.table.energy_cell.chance = 1;

const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PX = toWorld(PLAYER_START[0]), PZ = toWorld(PLAYER_START[1]);
const newEngine = () => { const e = new GameEngine(new AudioManager()); e.time = 30; e.ai.teleport(toWorld(2), toWorld(15), 'idle'); return e; };
const step = (e: GameEngine, sec: number, dt = 1 / 30) => { for (let t = 0; t < sec && !e.over; t += dt) e.update(dt); };
const toasts = () => useGameStore.getState().toasts.map((t) => t.text).join(' | ');

/** Put the player next to (x,z), looking at it, with a clear line of sight. Returns false if no such spot. */
function standNear(e: GameEngine, x: number, z: number, accept: (t: NonNullable<ReturnType<GameEngine['findTarget']>>) => boolean, needLos = true): boolean {
  for (const r of [1.0, 1.4, 1.9]) for (let a = 0; a < 24; a++) {
    const px = x + Math.cos((a / 24) * Math.PI * 2) * r, pz = z + Math.sin((a / 24) * Math.PI * 2) * r;
    if (e.map.circleHits(px, pz, PLAYER_R, false) || (needLos && !e.map.hasLOS(px, pz, x, z))) continue;
    e.player.x = px; e.player.z = pz; e.player.yaw = Math.atan2(-(x - px), -(z - pz));
    const t = e.findTarget();
    if (t && accept(t)) return true;
  }
  return false;
}
const collectWorld = (e: GameEngine, uid: string): boolean => {
  const w = e.world.at(uid)!;
  if (!standNear(e, w.x, w.z, (t) => t.wid === uid)) return false;
  e.interact();
  return !e.world.at(uid);
};

// ---------- 1. Spawn validity over 300 random layouts ----------
{
  const map = new MapManager();
  const occupiedFor = () => new ItemManager(map).placed && map.furniture.filter((f) => f.spot).map((f) => ({ x: f.wx, z: f.wz }));
  const sigs = new Set<string>();
  let bad = '';
  const cfg = GAME_CONFIG.spawn;
  for (let seed = 1; seed <= 300 && !bad; seed++) {
    const w = new WorldItems(map, PX, PZ, occupiedFor(), mulberry(seed));
    sigs.add(w.items.map((i) => `${i.type}@${i.x.toFixed(1)},${i.z.toFixed(1)}`).join(';'));
    const uids = new Set(w.items.map((i) => i.uid));
    if (uids.size !== w.items.length) bad = `seed ${seed}: duplicate uid`;
    for (const t of cfg.guaranteed) if (w.items.filter((i) => i.type === t).length !== 1) bad = `seed ${seed}: guaranteed ${t} count`;
    for (const t of ['flashlight', 'pulse_device', 'key_storage', 'card_lab', 'note_guard', 'note_diary', 'note_pulse']) if (w.items.filter((i) => i.type === t).length > 1) bad = `seed ${seed}: duplicate unique ${t}`;
    const ec = w.items.filter((i) => i.type === 'energy_cell').length, bc = w.items.filter((i) => i.type === 'battery').length;
    if (ec < 2 || ec > 3 || bc < 1 || bc > 2) bad = `seed ${seed}: counts energy ${ec} battery ${bc}`;
    for (const it of w.items) {
      const cx = Math.floor(it.x / 2), cz = Math.floor(it.z / 2), i = map.idx(cx, cz);
      if (!map.inBounds(cx, cz) || !map.floor[i]) bad = `seed ${seed}: ${it.type} off floor`;
      if (Math.hypot(it.x - PX, it.z - PZ) < 1.5) bad = `seed ${seed}: ${it.type} on player`;
      if (map.doorAtCell(cx, cz)) bad = `seed ${seed}: ${it.type} in doorway`;
      if (it.onSurface) {
        const f = map.furniture.find((q) => q.x === cx && q.y === cz);
        if (!f || it.y < KINDS[f.kind].h || f.interact || f.spot || KINDS[f.kind].tall) bad = `seed ${seed}: ${it.type} bad surface`;
        const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => w.full[map.idx(cx + dx, cz + dy)] === 1);
        if (!nb) bad = `seed ${seed}: ${it.type} surface unreachable`;
      } else {
        if (map.solidFurn[i] || map.circleHits(it.x, it.z, 0.2, false)) bad = `seed ${seed}: ${it.type} inside solid`;
        if (!w.full[i]) bad = `seed ${seed}: ${it.type} unreachable`;
      }
      const critical = cfg.guaranteed.includes(it.type);
      if (critical) {
        const isKey = it.type === 'key_storage' || it.type === 'card_lab';
        const region = isKey ? w.open : w.safe;
        const ok = it.onSurface
          ? [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => region[map.idx(cx + dx, cz + dy)] === 1)
          : region[i] === 1;
        if (!ok) bad = `seed ${seed}: ${it.type} (quest) not obtainable`;
      }
      if (it.type === 'pulse_device' && it.room !== 'lab') bad = `seed ${seed}: pulse_device outside the lab (${it.room})`;
      if (it.type === 'card_lab' && it.room === 'lab') bad = `seed ${seed}: lab card inside the lab`;
    }
    for (let a = 0; a < w.items.length; a++) for (let b = a + 1; b < w.items.length; b++)
      if (Math.hypot(w.items[a].x - w.items[b].x, w.items[a].z - w.items[b].z) < 0.8) bad = `seed ${seed}: items overlap`;
    for (const o of occupiedFor()) for (const it of w.items) if (Math.hypot(it.x - o.x, it.z - o.z) < 0.8) bad = `seed ${seed}: item overlaps a furniture-spot item`;
  }
  check(bad === '', `300 random layouts: valid, unique, spaced, reachable, quest items never behind locks${bad ? ' – ' + bad : ''}`);
  check(sigs.size > 250, `layouts differ between playthroughs (${sigs.size}/300 distinct)`);
  const w1 = new WorldItems(map, PX, PZ, [], mulberry(5)), w2 = new WorldItems(map, PX, PZ, [], mulberry(5));
  check(JSON.stringify(w1.items) === JSON.stringify(w2.items), 'same seed -> same layout (deterministic for debugging)');
}

// ---------- 2. Pickups, Backpack, HUD ----------
{
  const e = newEngine();
  check(e.world.items.length >= 7, `engine spawns loose items (${e.world.items.length})`);
  const need = e.world.items.map((i) => i.uid);
  let all = true;
  for (const uid of need) { const type = e.world.at(uid)!.type; if (type === 'energy_cell' && !e.pulse.owned) { /* stored in bag until device found */ } if (!collectWorld(e, uid)) { all = false; console.log('   could not collect', uid); } }
  check(all && e.world.items.length === 0, 'every spawned item can be reached and collected with E');
  check(e.bag.has('flashlight') && e.bag.has('pulse_device') && e.bag.has('key_storage') && e.bag.has('card_lab'), 'Backpack holds flashlight, device, key and card');
  const hud = useGameStore.getState().hud;
  check(hud.bag.some((b) => b.id === 'key_storage') && hud.hasFlashlight && hud.pulse.owned, 'HUD/Backpack state updated immediately after pickup');
  check(/Picked up|Manual|Diary|Guard/.test(toasts()), 'pickup shows a message');
  check(e.pickupFx.length > 0, 'pickup visual effect queued for the 3D scene');
  check(e.pulse.owned && e.pulse.charges <= e.pulse.max, 'picking up the device grants it');
  check(getItemDef('key_storage')!.name.length > 0 && getItemDef('card_lab')!.description.length > 0, 'items have name + description');
}
{ // capacity
  const e = newEngine();
  e.bag.capacity = 2;
  const types = ['flashlight', 'key_storage', 'card_lab'];
  for (const t of types) { const w = e.world.items.find((i) => i.type === t)!; collectWorld(e, w.uid); }
  const left = e.world.items.find((i) => types.includes(i.type));
  check(e.bag.slotsUsed() === 2 && Boolean(left), 'full Backpack refuses the extra pickup and the item stays in the world');
  if (left) { standNear(e, left.x, left.z, (t) => t.wid === left.uid); check(/full/.test(e.findTarget()?.prompt ?? ''), 'prompt says the Backpack is full'); }
}
{ // furniture-spot battery goes to the Backpack (feature is off by default, so enable it here)
  GAME_CONFIG.spawn.spotBatteries = 3;
  const e = newEngine();
  GAME_CONFIG.spawn.spotBatteries = 0;
  const spot = [...e.items.placed.entries()].find(([, it]) => it === 'battery')!;
  const f = e.map.furniture.find((x) => x.spot === spot[0])!;
  check(standNear(e, f.wx, f.wz, (t) => t.spot === spot[0], false), 'can target furniture-spot battery');
  e.interact();
  check(e.bag.count('battery') === 1 && !e.items.itemAt(spot[0]), 'spot battery is stored in the Backpack');
}

// ---------- 3. Keys and doors ----------
{
  const e = newEngine();
  const dst = e.map.doors.find((d) => d.id === 'd-st')!, dbs = e.map.doors.find((d) => d.id === 'd-bathst')!, lab = e.map.doors.find((d) => d.id === 'd-l')!;
  check(dst.locked && dst.keyId === 'key_storage' && dbs.keyId === 'key_storage' && lab.keyId === 'card_lab', 'configured doors are key-locked');
  const at = (d: typeof dst) => {
    const side: [number, number][] = d.orient === 'h' ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    for (const [dx, dy] of side) {
      if (e.map.solidPlayer(d.x + dx, d.y + dy)) continue;
      e.player.x = toWorld(d.x + dx); e.player.z = toWorld(d.y + dy);
      e.player.yaw = Math.atan2(-(toWorld(d.x) - e.player.x), -(toWorld(d.y) - e.player.z));
      if (e.findTarget()?.door === d) return true;
    }
    return false;
  };
  e.inv.add('idcard');
  check(at(dst), 'can target the storage door');
  e.interact(); check(dst.locked && !dst.open, 'locked storage door stays shut without the key (ID card does not work)');
  e.bag.add('card_lab'); e.interact(); check(dst.locked, 'wrong card does not unlock it');
  e.bag.add('key_storage'); e.interact();
  check(!dst.locked && !dbs.locked && dst.open && !e.bag.has('key_storage'), 'matching key unlocks both storage doors and is used up');
  check(lab.locked, 'other locks are untouched');
  check(at(lab), 'can target lab door'); e.interact(); check(!lab.locked && lab.open, 'access card unlocks the lab door');
  const sec = e.map.doors.find((d) => d.id === 'd-sec')!;
  check(sec.locked && !sec.keyId, 'security door still uses the original ID-card rule');
}

// ---------- 4. Flashlight ----------
{
  const e = newEngine();
  e.player.toggleFlashlight(e); check(!e.player.flashlight, 'cannot switch on a flashlight you do not own');
  e.bag.add('flashlight'); e.player.toggleFlashlight(e); check(e.player.flashlight, 'F toggles the flashlight on once owned');
  const b0 = e.player.battery; step(e, 5);
  check(Math.abs((b0 - e.player.battery) - GAME_CONFIG.flashlight.drainPerSecond * 5) < 0.3, 'battery drains at the configured rate');
  GAME_CONFIG.flashlight.drainPerSecond = 20; e.player.battery = 10; e.bag.add('battery');
  step(e, 1);
  check(e.player.flashlight && e.player.battery > 30 && e.bag.count('battery') === 0, 'dead flashlight auto-swaps a stored battery');
  GAME_CONFIG.flashlight.drainPerSecond = 20; e.player.battery = 5; step(e, 1);
  check(!e.player.flashlight && e.player.battery === 0, 'without batteries the light goes out');
  GAME_CONFIG.flashlight.drainPerSecond = 1.15;
  e.bag.add('battery'); input.pressed.add(GAME_CONFIG.controls.reload); e.update(1 / 30);
  check(e.player.battery > 40 && e.bag.count('battery') === 0, 'R loads a battery manually');
}

// ---------- 5. Electric Pulse ----------
const arena = () => { const e = newEngine(); e.player.x = toWorld(10); e.player.z = toWorld(15); e.player.yaw = Math.PI / 2; e.ai.teleport(toWorld(14), toWorld(15), 'patrol'); return e; };
{
  const e = arena();
  check(!e.pulse.activate(e) && e.pulse.charges === 0, 'cannot fire without owning the device');
  e.bag.add('pulse_device'); e.pulse.grant();
  check(e.pulse.charges === 3 && e.pulse.max === 3 && GAME_CONFIG.pulse.duration === PULSE_DURATION, `device starts with 3 charges (max 3), PULSE_DURATION = ${PULSE_DURATION}`);
  check(!e.pulse.addCharge() && e.pulse.charges === 3, 'charges can never exceed the maximum');
  useGameStore.getState().resetHud();
  const pos = [e.ai.x, e.ai.z]; const prev = e.ai.state;
  e.usePulse();
  check(e.pulse.charges === 2, 'activation consumes exactly 1 charge');
  check(useGameStore.getState().hud.pulse.charges === 2, 'HUD shows the new charge count immediately');
  check(e.ai.state === 'disabled' && e.ai.hunted === 0, 'Minh Du is Temporarily Disabled');
  check(e.pulse.rings.length === 1, 'circular pulse effect created');
  // spam while disabled: refused, free, no extension
  let spam = 0; for (let i = 0; i < 50; i++) { step(e, 0.1); if (e.pulse.activate(e)) spam++; }
  check(spam === 0 && e.pulse.charges === 2, 'repeat activations while disabled are refused and cost nothing');
  check(e.ai.x === pos[0] && e.ai.z === pos[1] && !e.over, 'frozen in place and cannot catch the player (even next to him)');
  e.ai.x = e.player.x + 0.5; e.ai.z = e.player.z; step(e, 3); check(!e.over, 'disabled Minh Du adjacent to the player does not kill');
  e.ai.x = pos[0]; e.ai.z = pos[1];
  const left = e.ai.disabledT;
  check(left > PULSE_DURATION - 8.5 - 0.5 && left < PULSE_DURATION - 8 + 0.5, `timer counts down from ${PULSE_DURATION}s (${left.toFixed(1)}s left after ~8s)`);
  let t = 8.1; while (e.ai.isDisabled && t < 60) { step(e, 0.1); t += 0.1; }
  check(Math.abs(t - PULSE_DURATION) < 0.8, `AI wakes after the configured duration (${t.toFixed(1)}s)`);
  check(e.ai.state === prev && e.ai.x === pos[0] && e.ai.z === pos[1], 'position and AI state preserved across the pause');
  e.pulse.cooldown = 0; check(!e.pulse.activate(e) && e.pulse.charges === 2, 'recovery immunity blocks an instant re-lock');
  step(e, GAME_CONFIG.pulse.recoveryImmunity + 0.2);
  const mv = [e.ai.x, e.ai.z]; step(e, 3);
  check(Math.hypot(e.ai.x - mv[0], e.ai.z - mv[1]) > 0.2 || e.ai.state !== prev, 'normal AI behaviour resumes afterwards');
}
{ // left mouse button input
  check(GAME_CONFIG.controls.pulse === 'Mouse0', 'pulse is bound to the left mouse button by default');
  const e = arena(); e.bag.add('pulse_device'); e.pulse.grant();
  const st = useGameStore;
  input.pressed.add('KeyQ'); e.update(1 / 30);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'Q no longer fires the pulse');
  input.pressed.clear();
  // Backpack open: click is ignored AND not queued for later
  st.setState({ backpackOpen: true });
  input.pressed.add('Mouse0'); e.update(1 / 30);
  st.setState({ backpackOpen: false });
  step(e, 0.2);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'click while the Backpack is open does nothing (and is not queued)');
  // puzzle open: not queued either
  st.setState({ puzzle: { kind: 'terminal' } as never });
  input.pressed.add('Mouse0'); e.update(1 / 30);
  st.setState({ puzzle: null });
  step(e, 0.2);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'click while a puzzle is open does nothing (and is not queued)');
  // failed activation (out of range) costs nothing
  const far = [toWorld(30), toWorld(15)]; const pos = [e.ai.x, e.ai.z];
  e.ai.teleport(far[0], far[1], 'patrol');
  input.pressed.add('Mouse0'); e.update(1 / 30);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'click with no target in range costs no charge');
  e.ai.teleport(pos[0], pos[1], 'patrol');
  input.pressed.add('Mouse0'); e.update(1 / 30);
  check(e.pulse.charges === 2 && e.ai.isDisabled, 'LMB fires: exactly 1 charge, Minh Du disabled');
  input.pressed.add('Mouse0'); e.update(1 / 30);
  check(e.pulse.charges === 2, 'click during cooldown/stun is refused for free (held click cannot drain charges)');
  input.pressed.clear();
}
{ // out of range / empty / config duration / chase / alert
  const e = arena(); e.bag.add('pulse_device'); e.pulse.grant();
  e.ai.teleport(toWorld(30), toWorld(15), 'patrol');
  check(!e.pulse.activate(e) && e.pulse.charges === 3, 'out of range: refused, no charge spent');
  e.ai.teleport(toWorld(14), toWorld(15), 'chase');
  GAME_CONFIG.pulse.duration = 4;
  e.usePulse(); step(e, 3.8); check(e.ai.isDisabled, 'custom duration (4s) still running at 3.8s');
  e.ai.alertTo(e.player.x, e.player.z); // final-escape alert while disabled must not be lost
  step(e, 0.5); check(!e.ai.isDisabled && (e.ai.state === 'search' || e.ai.state === 'chase'), 'duration is configurable; alert received while disabled applies on waking');
  GAME_CONFIG.pulse.duration = PULSE_DURATION;
}
{ // exactly one charge per activation, 0 charges blocks
  const e = arena(); e.bag.add('pulse_device'); e.pulse.grant();
  GAME_CONFIG.pulse.allowFireWithoutTarget = true; e.ai.teleport(toWorld(35), toWorld(25), 'patrol');
  const seen: number[] = [];
  for (let i = 0; i < 4; i++) { e.pulse.activate(e); seen.push(e.pulse.charges); step(e, GAME_CONFIG.pulse.cooldown + 0.1); }
  GAME_CONFIG.pulse.allowFireWithoutTarget = false;
  check(seen.join() === '2,1,0,0', `3 shots 3->2->1->0 then blocked (${seen.join(',')})`);
  e.bag.add('energy_cell'); e.bag.add('energy_cell');
  input.pressed.add(GAME_CONFIG.controls.reload); e.update(1 / 30);
  check(e.pulse.charges === 1 && e.bag.count('energy_cell') === 1, 'R loads one energy cell (+1 charge)');
  e.pulse.charges = 3; input.pressed.add(GAME_CONFIG.controls.reload); e.update(1 / 30);
  check(e.pulse.charges === 3 && e.bag.count('energy_cell') === 1, 'full device does not take more energy');
}
{ // energy pickup behaviour
  const e = newEngine(); e.bag.add('pulse_device'); e.pulse.grant(); e.pulse.charges = 1;
  const w = e.world.items.find((i) => i.type === 'energy_cell')!;
  collectWorld(e, w.uid);
  check(e.pulse.charges === 2 && e.bag.count('energy_cell') === 0 && useGameStore.getState().hud.pulse.charges === 2, 'collecting energy charges the device and updates the HUD immediately');
  e.pulse.charges = 3; const w2 = e.world.items.find((i) => i.type === 'energy_cell')!;
  collectWorld(e, w2.uid); check(e.pulse.charges === 3 && e.bag.count('energy_cell') === 1, 'energy picked up at full charge is stored in the Backpack');
}
{ // never permanently locked: pulse as often as allowed for 10 minutes
  const e = arena(); e.bag.add('pulse_device'); e.pulse.grant();
  (e as unknown as { die: () => void }).die = () => undefined; // keep the run going so the whole 10 minutes is exercised
  let run = 0, maxRun = 0, wakes = 0, wasDis = false;
  for (let tt = 0; tt < 600 && !e.over; tt += 1 / 30) {
    e.pulse.charges = 3; e.pulse.activate(e); e.update(1 / 30);
    if (e.ai.isDisabled) run += 1 / 30; else { if (wasDis) wakes++; run = 0; }
    wasDis = e.ai.isDisabled; maxRun = Math.max(maxRun, run);
  }
  check(maxRun <= PULSE_DURATION + 0.2 && wakes >= 5, `endless pulsing never extends a lock (longest ${maxRun.toFixed(1)}s, ${wakes} wakes)`);
}

console.log(fail ? `${fail} FAILURES` : 'ALL ITEM + PULSE TESTS PASSED');
process.exit(fail ? 1 : 0);
