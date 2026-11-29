import { MapManager } from '../src/game/MapManager';
import { PLAYER_START, WAYPOINTS, EXIT_Y, AI_START, ALL_SPOTS } from '../src/game/mapData';
import { toWorld, PLAYER_R } from '../src/game/constants';

const m = new MapManager();
// open all doors for reachability
m.doors.forEach((d) => { d.open = true; });
const W = m.w;
const seen = new Uint8Array(W * m.h);
const q: number[] = [m.idx(PLAYER_START[0], PLAYER_START[1])];
seen[q[0]] = 1;
while (q.length) {
  const c = q.shift()!; const cx = c % W, cy = Math.floor(c / W);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = cx + dx, ny = cy + dy;
    if (m.solidPlayer(nx, ny)) continue;
    const ni = m.idx(nx, ny);
    if (!seen[ni]) { seen[ni] = 1; q.push(ni); }
  }
}
const reach = (x: number, y: number) => seen[m.idx(x, y)] === 1;
let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } };

check(reach(...(AI_START as [number, number])), 'AI start reachable');
for (const [x, y] of WAYPOINTS) check(reach(x, y), `waypoint ${x},${y}`);
check(reach(38, 29), 'gate approach');
check(reach(38, EXIT_Y), 'exit zone reachable through open gate');
// every interactable furniture must have a reachable neighbour cell
for (const f of m.furniture) {
  if (!f.interact && !f.spot) continue;
  const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reach(f.x + dx, f.y + dy) || reach(f.x, f.y));
  check(n, `furniture ${f.id} approachable`);
}
for (const s of ALL_SPOTS) check(m.furniture.some((f) => f.spot === s), `spot ${s} exists`);
// closed doors: everything except security/gate-side reachable? check security only via locked door
m.doors.forEach((d) => { d.open = false; });
const nonSolidFloor = (x: number, y: number) => m.floor[m.idx(x, y)] === 1 && !m.solidFurn[m.idx(x, y)];
check(nonSolidFloor(PLAYER_START[0], PLAYER_START[1]), 'start is free');

// A* between all waypoint pairs
let paths = 0;
for (const a of WAYPOINTS) for (const b of WAYPOINTS) {
  const p = m.findPath(toWorld(a[0]), toWorld(a[1]), toWorld(b[0]), toWorld(b[1]));
  check(p !== null, `path ${a}->${b}`);
  if (p) paths++;
}
// collision: random walkers cannot enter solid cells
let violations = 0;
for (let n = 0; n < 200; n++) {
  let x = toWorld(PLAYER_START[0]), z = toWorld(PLAYER_START[1]);
  for (let i = 0; i < 400; i++) {
    const a = Math.random() * Math.PI * 2;
    [x, z] = m.move(x, z, Math.cos(a) * 0.2, Math.sin(a) * 0.2, PLAYER_R);
    if (m.solidPlayer(Math.floor(x / 2), Math.floor(z / 2))) violations++;
  }
}
check(violations === 0, `walls crossed ${violations}`);
console.log(fail === 0 ? `ALL OK (paths ${paths})` : `${fail} failures`);
process.exit(fail ? 1 : 0);
