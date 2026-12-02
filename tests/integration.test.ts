/** Cross-system tests for the merged build: Backpack + items + Electric Pulse + proximity + audio + input. */
import { AudioManager } from '../src/game/AudioManager';
import { GAME_CONFIG } from '../src/game/config';
import { toWorld } from '../src/game/constants';
import { GameEngine } from '../src/game/GameEngine';
import { input } from '../src/game/input';
import { buildEntries, entryInfo } from '../src/game/itemInfo';
import { computeProximity } from '../src/game/Proximity';
import { useGameStore } from '../src/game/store';

let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } else console.log('ok  ', msg); };
const store = () => useGameStore.getState();
store().setPhase('playing');
const LMB = GAME_CONFIG.controls.pulse;

const arena = () => {
  const e = new GameEngine(new AudioManager());
  e.time = 30;
  e.player.x = toWorld(10); e.player.z = toWorld(15); e.player.yaw = Math.PI / 2;
  e.ai.teleport(toWorld(14), toWorld(15), 'patrol');
  e.bag.add('pulse_device'); e.pulse.grant();
  return e;
};
const step = (e: GameEngine, sec: number, dt = 1 / 30) => { for (let t = 0; t < sec && !e.over; t += dt) e.update(dt); };
const click = (e: GameEngine) => { input.pressed.add(LMB); e.update(1 / 30); };

// ---- Backpack shows every collectible, one shared inventory ----
{
  const e = arena();
  e.bag.add('flashlight'); e.bag.add('battery'); e.bag.add('battery'); e.bag.add('energy_cell'); e.bag.add('key_storage'); e.bag.add('card_lab'); e.bag.add('note_guard');
  e.inv.add('fuse'); e.refreshHud();
  const entries = buildEntries(store().hud.inv, store().hud.bag);
  const ids = entries.map((x) => x.id);
  check(['flashlight', 'pulse_device', 'battery', 'energy_cell', 'key_storage', 'card_lab', 'fuse', 'note_guard'].every((id) => ids.includes(id)), 'Backpack lists new 3D items and original quest items together');
  check(entries.find((x) => x.id === 'battery')?.qty === 2 && store().hud.batteries === 2 && e.batteryCount === 2, 'battery quantity is the same in Backpack, HUD and engine');
  check(entries.find((x) => x.id === 'note_guard')?.text?.length! > 5, 'notes expose their text in the Backpack');
  check(ids.every((id) => entryInfo(id).name.length > 0 && entryInfo(id).description.length > 0), 'every Backpack entry has a name and description');
  check(store().hud.pulse.owned && store().hud.pulse.charges === 3 && store().hud.pulse.max === 3, 'HUD shows Electric Pulse charges (3/3)');
}

// ---- LMB rules ----
{
  const e = arena(); store().setBackpack(false);
  click(e);
  check(e.pulse.charges === 2 && e.ai.isDisabled, 'LMB fires the pulse: 1 charge used, Minh Du interrupted');
}
{
  const e = arena(); e.toggleBackpack(true);
  click(e);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'LMB while the Backpack is open: nothing happens, no charge');
  e.toggleBackpack(false); step(e, 0.2);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'the ignored click is not queued and does not fire after the Backpack closes');
  e.useItem('pulse_device');
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'USE on the device inside the Backpack never fires it');
}
{
  const e = arena(); store().setPhase('paused');
  click(e);
  check(e.pulse.charges === 3 && !e.ai.isDisabled, 'LMB while paused / in Settings does nothing');
  store().setPhase('playing'); step(e, 0.2);
  check(e.pulse.charges === 3, 'and is not queued for later');
}
{
  const e = arena(); e.ai.teleport(toWorld(30), toWorld(15), 'patrol');
  click(e);
  check(e.pulse.charges === 3 && e.pulse.cooldown === 0, 'unsuccessful activation (target out of range) consumes nothing and starts no cooldown');
  e.ai.teleport(toWorld(14), toWorld(15), 'patrol');
  click(e); const c = e.pulse.charges; click(e);
  check(c === 2 && e.pulse.charges === 2, 'second click during cooldown/stun is free');
  const e2 = new GameEngine(new AudioManager()); e2.time = 30; e2.ai.teleport(toWorld(14), toWorld(15), 'patrol');
  click(e2);
  check(!e2.pulse.owned && e2.pulse.charges === 0, 'cannot fire before the device is found');
}
{
  // touch button feeds the same configured input code
  const e = arena(); input.pressed.add(GAME_CONFIG.controls.pulse); e.update(1 / 30);
  check(e.pulse.charges === 2, 'touch Pulse button path (same input code) works');
  const e2 = arena(); input.pressed.add('KeyQ'); e2.update(1 / 30);
  check(e2.pulse.charges === 3, 'Q no longer activates the pulse');
}

// ---- Movement / jump / camera coexist with the pulse ----
{
  const e = arena();
  input.pressed.add('Space'); input.pressed.add(LMB); e.update(1 / 30);
  check(!e.player.grounded && e.pulse.charges === 2, 'jump and pulse in the same frame both work');
  step(e, 2); check(e.player.grounded && e.player.y === 0, 'player lands again');
}

// ---- Minh Du AI recovery + proximity ----
{
  const e = arena(); e.ai.teleport(toWorld(12), toWorld(15), 'chase');
  const before = { x: e.ai.x, z: e.ai.z };
  click(e);
  check(e.ai.state === 'disabled', 'pulse interrupts a chasing Minh Du');
  step(e, 1);
  check(Math.hypot(e.ai.x - before.x, e.ai.z - before.z) < 1e-6, 'Minh Du frozen while disabled');
  check(e.proximity.level === 0 && e.proximity.heartbeatBpm === computeProximity(99, false).heartbeatBpm, 'no proximity effects while he is paralysed, even when very close');
  step(e, GAME_CONFIG.pulse.duration + 0.5);
  check(!e.ai.isDisabled && e.ai.state === 'chase', 'AI wakes up in the state it was interrupted in (chase)');
  e.pulse.cooldown = 0; step(e, 1);
  check(e.proximity.level > 0 || e.over, 'proximity effects resume after he wakes');
  step(e, 120);
  check(e.over, 'recovered AI is fully functional again and catches an idle player');
}

// ---- charges / restart ----
{
  const e = arena(); const seen: number[] = [];
  GAME_CONFIG.pulse.allowFireWithoutTarget = false;
  (e as unknown as { die: () => void }).die = () => undefined; // keep the run alive; this test is only about charge accounting
  for (let i = 0; i < 4; i++) { e.ai.teleport(toWorld(14), toWorld(15), 'patrol'); click(e); seen.push(e.pulse.charges); step(e, GAME_CONFIG.pulse.duration + GAME_CONFIG.pulse.recoveryImmunity + GAME_CONFIG.pulse.cooldown + 0.2); }
  check(seen.join() === '2,1,0,0', `3 charges only (${seen.join(',')})`);
  const fresh = new GameEngine(new AudioManager());
  check(!fresh.pulse.owned && fresh.pulse.charges === 0 && fresh.bag.list().length === (GAME_CONFIG.flashlight.startsOwned ? 1 : 0) && fresh.world.items.length > 0, 'a restarted run starts clean (no device, empty Backpack, freshly spawned items)');
}

console.log(fail ? `\n${fail} FAILED` : '\nINTEGRATION TESTS PASSED');
if (fail) process.exit(1);
