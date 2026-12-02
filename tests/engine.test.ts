import { AudioManager } from '../src/game/AudioManager';
import { GameEngine } from '../src/game/GameEngine';
import { useGameStore } from '../src/game/store';
import { input } from '../src/game/input';
import { toWorld, toCell } from '../src/game/constants';

let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } else console.log('ok  ', msg); };
useGameStore.getState().setPhase('playing');

// ---------- 1. AI hunts a stationary player, never leaves walkable space, never freezes ----------
{
  const e = new GameEngine(new AudioManager());
  e.begin();
  const seenStates = new Set<string>();
  let maxFrozen = 0, frozen = 0, lastX = e.ai.x, lastZ = e.ai.z, inWall = 0;
  let caughtAt = -1;
  for (let t = 0; t < 2400 && !e.over; t += 1 / 30) {
    e.update(1 / 30);
    seenStates.add(e.ai.state);
    const moved = Math.hypot(e.ai.x - lastX, e.ai.z - lastZ);
    if (moved < 0.002 && e.ai.state !== 'idle' && e.ai.state !== 'stare') frozen += 1 / 30; else frozen = 0;
    maxFrozen = Math.max(maxFrozen, frozen);
    lastX = e.ai.x; lastZ = e.ai.z;
    if (e.map.solidAI(toCell(e.ai.x), toCell(e.ai.z))) inWall++;
    if (e.over && caughtAt < 0) caughtAt = e.time;
  }
  console.log('   states seen:', [...seenStates].join(','), '| caught at', caughtAt.toFixed(1), 's | longest freeze', maxFrozen.toFixed(1), 's');
  check(inWall === 0, 'AI never inside solid cell');
  check(maxFrozen < 6, 'AI never frozen > 6s outside idle/wait');
  check(caughtAt > 0, 'AI finds and catches a stationary player within 40 min');
  check(seenStates.has('patrol') && seenStates.has('chase'), 'AI uses patrol and chase');
}

// ---------- 2. Full puzzle chain through the real interaction API ----------
{
  const e = new GameEngine(new AudioManager());
  e.ai.teleport(toWorld(2), toWorld(15), 'idle'); // park far away; time stays < 25s so it stays idle
  const near = (cx: number, cy: number, tx: number, ty: number) => {
    e.player.x = toWorld(cx); e.player.z = toWorld(cy);
    e.player.yaw = Math.atan2(-(toWorld(tx) - e.player.x), -(toWorld(ty) - e.player.z));
  };
  const press = () => { e.interact(); };
  const fur = (id: string) => e.map.furniture.find((f) => f.id === id)!;

  e.codes.drawer = '123'; e.codes.gate = '4567';
  // board -> drawer -> idcard
  near(6, 4, 6, 3); press(); check(useGameStore.getState().puzzle?.kind === 'board', 'whiteboard opens clue');
  e.closePuzzle();
  near(29, 4, 29, 3); press(); check(useGameStore.getState().puzzle?.kind === 'drawer', 'drawer puzzle opens');
  check(!e.submitDrawer('000'), 'wrong drawer code rejected');
  check(e.submitDrawer('123') && e.inv.has('idcard'), 'right drawer code gives ID card');
  // library riddle -> key1
  near(4, 19, 3, 19); press(); check(useGameStore.getState().puzzle?.kind === 'riddle', 'riddle opens');
  const { RIDDLES } = await import('../src/game/GameEngine');
  const ok = RIDDLES[e.riddleIdx].ok;
  check(e.answerRiddle((ok + 1) % 4) === false, 'wrong riddle answer rejected');
  (e as unknown as { riddleLock: number }).riddleLock = 0;
  check(e.answerRiddle(ok) && e.inv.has('key1'), 'right riddle answer gives key piece 1');
  // security door locked until ID card, then phone
  const sec = e.map.doors.find((d) => d.id === 'd-sec')!;
  near(30, 16, 30, 17); press(); check(sec.open && !sec.locked, 'ID card unlocks + opens security door');
  // loose items
  for (const [item, cell] of [...e.items.placed.entries()]) {
    const f = e.map.furniture.find((x) => x.spot === item)!;
    const ncell = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [f.x + dx, f.y + dy]).find(([x, y]) => !e.map.solidPlayer(x, y))!;
    // open all doors so geometry is irrelevant here
    near(ncell[0], ncell[1], f.x, f.y); press();
    void cell;
  }
  check(e.inv.has('key2') && e.inv.has('key3') && e.inv.has('fuse') && e.inv.has('phone'), 'collected key2, key3, fuse, phone from spots');
  check(e.chapter === 1, 'still chapter 1 before power');
  // terminal needs power
  near(38, 5, 38, 4); press(); check(useGameStore.getState().puzzle === null, 'terminal refuses without power');
  // fusebox
  near(40, 24, 41, 24); press(); check(e.power && e.chapter === 2, 'fuse box restores power -> chapter 2');
  near(38, 5, 38, 4); press(); check(useGameStore.getState().puzzle?.kind === 'terminal', 'terminal works with power + card');
  e.confirmTerminal(); check(e.inv.has('code') && e.chapter === 3, 'code collected -> chapter 3');
  // gate
  near(38, 29, 38, 30); press(); check(useGameStore.getState().puzzle?.kind === 'gate', 'gate panel opens');
  check(e.tryGate('0000') !== null, 'wrong gate code rejected');
  check(e.tryGate('4567') === null && e.gateOpen, 'right gate code opens gate');
  // run out
  e.player.x = toWorld(38); e.player.z = toWorld(29);
  const gate = e.map.doors.find((d) => d.gate)!;
  check(gate.open, 'gate door open');
  input.keys.add('KeyW'); e.player.yaw = Math.PI; // facing +z (south)
  e.ai.teleport(toWorld(2), toWorld(15), 'idle');
  for (let i = 0; i < 400 && !e.won; i++) { e.time = 0; e.update(1 / 30); e.ai.teleport(toWorld(2), toWorld(15), 'idle'); }
  input.keys.clear();
  check(e.won && useGameStore.getState().phase === 'win', 'running through the gate wins the game');
  void fur;
}

// ---------- 3. Hiding mechanics ----------
{
  useGameStore.getState().setPhase('playing');
  const e = new GameEngine(new AudioManager());
  const locker = e.map.furniture.find((f) => f.id === 'locker-2-12')!;
  e.player.x = toWorld(3); e.player.z = toWorld(12); e.player.yaw = Math.atan2(-(locker.wx - e.player.x), -(locker.wz - e.player.z));
  e.interact();
  check(e.player.hidden !== null, 'player can hide in locker');
  e.interact();
  check(e.player.hidden === null && !e.map.solidPlayer(toCell(e.player.x), toCell(e.player.z)), 'player exits locker onto free cell');
}
console.log(fail ? `${fail} FAILURES` : 'ALL ENGINE TESTS PASSED');
process.exit(fail ? 1 : 0);
