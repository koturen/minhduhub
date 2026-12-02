import { computeProximity } from '../src/game/Proximity';
import { PROXIMITY } from '../src/game/gameConfig';
let fail = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { console.log('FAIL', msg); fail++; } else console.log('ok  ', msg); };
const D = PROXIMITY.distances;

const far = computeProximity(D.approaching + 5);
check(far.tier === 'far' && far.vignette === 0 && far.noise === 0 && far.shake === 0 && far.audioNear === 0 && far.heartbeatBpm === 0, 'far: no effects');
const app = computeProximity((D.approaching + D.close) / 2);
check(app.tier === 'approaching' && app.vignette > 0 && app.vignette < 0.3 && app.noise === 0 && app.shake === 0, 'approaching: slight vignette only');
const close = computeProximity((D.close + D.extreme) / 2);
check(close.tier === 'close' && close.vignette > app.vignette && close.noise > 0 && close.audioNear > 0 && close.shake === 0, 'close: stronger vignette + noise + near audio');
const ext = computeProximity(D.extreme - 2);
check(ext.tier === 'extreme' && ext.shake > 0 && ext.glitch > close.glitch && ext.vignette > close.vignette, 'extreme: shake + glitch + strongest vignette');
// monotonic: every channel never decreases as distance shrinks
const keys = ['vignette', 'tint', 'noise', 'glitch', 'shake', 'audioApproaching', 'audioNear', 'audioRate'] as const;
let mono = true, prev = computeProximity(40);
for (let d = 40; d >= 0; d -= 0.1) {
  const s = computeProximity(d);
  for (const k of keys) if (s[k] + 1e-9 < prev[k]) mono = false;
  if (s.level + 1e-9 < prev.level) mono = false;
  prev = s;
}
check(mono, 'all effects increase monotonically as distance shrinks');
// continuity: no jumps bigger than a small step between neighbouring distances
let smooth = true; prev = computeProximity(40);
for (let d = 40; d >= 0; d -= 0.02) { const s = computeProximity(d); for (const k of keys) if (Math.abs(s[k] - prev[k]) > 0.05) smooth = false; prev = s; }
check(smooth, 'effects change smoothly (no sudden jumps)');
check(computeProximity(3, false).tier === 'far', 'inactive Minh Du produces no effects');
check(computeProximity(0).vignette <= 1 && computeProximity(0).shake <= 1, 'values stay within 0..1');
console.log(fail ? `${fail} FAILURES` : 'PROXIMITY TESTS PASSED');
process.exit(fail ? 1 : 0);
