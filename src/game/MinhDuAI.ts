import { AI_R, angleDiff, pick, rand, toCell, toWorld } from './constants';
import { GAME_CONFIG } from './config';
import { AI_START, WAYPOINTS } from './mapData';
import type { GameEngine } from './GameEngine';

export type AIState = 'idle' | 'patrol' | 'suspicious' | 'chase' | 'search' | 'stare' | 'disabled';
type Pt = [number, number];

export class MinhDuAI {
  x: number; z: number; yaw = 0;
  state: AIState = 'idle';
  meter = 0; dist = 999; sees = false;
  aggro = false; // set during the final escape
  private path: Pt[] = []; private pi = 0;
  private wait = 0; private stateT = 0; private repathT = 0; private lostT = 0;
  private lastSeen: Pt = [0, 0]; private searchPts: Pt[] = [];
  private recent: number[] = [];
  private stepAcc = 0;
  private stuckT = 0; private stuckX = 0; private stuckZ = 0; private stuckCount = 0;
  private hideT = 0; private hideRolled = false;
  // Electric Pulse: while disabled every other field is frozen, so he resumes exactly where he stopped.
  disabledT = 0; immuneT = 0;
  private prevState: AIState = 'patrol';
  private pendingAlert: Pt | null = null;

  constructor() { this.x = toWorld(AI_START[0]); this.z = toWorld(AI_START[1]); this.stuckX = this.x; this.stuckZ = this.z; }

  get isDisabled() { return this.state === 'disabled'; }
  /** Temporarily suspends all behaviour. Re-disabling while disabled or immune is ignored (no stacking, no permanent lock). */
  disable(seconds: number): boolean {
    if (this.isDisabled || this.immuneT > 0 || seconds <= 0) return false;
    this.prevState = this.state; this.state = 'disabled'; this.disabledT = seconds; this.sees = false;
    return true;
  }
  private wake(eng: GameEngine) {
    this.disabledT = 0; this.state = this.prevState; this.immuneT = GAME_CONFIG.pulse.recoveryImmunity;
    this.stuckX = this.x; this.stuckZ = this.z; this.stuckT = 0;
    eng.audio.pulseEnd();
    if (this.pendingAlert) { const [ax, az] = this.pendingAlert; this.pendingAlert = null; this.alertTo(ax, az); }
    eng.say('Minh Du moves again...');
  }

  get hunted(): 0 | 1 | 2 { if (this.state === 'disabled') return 0; return this.state === 'chase' ? 2 : this.state === 'suspicious' || this.meter > 0.3 ? 1 : 0; }

  private chaseSpeed(ch: number) { return ([3.5, 3.9, 4.3][ch - 1] ?? 3.5) * (this.aggro ? 1.05 : 1); }

  /** Called for noises that are not the player's footsteps (doors, slams...). */
  hear(eng: GameEngine, x: number, z: number, level: number) {
    if (this.state === 'chase' || this.state === 'disabled') return;
    const d = Math.hypot(x - this.x, z - this.z);
    if (level * 0.25 > d * (eng.map.hasLOS(this.x, this.z, x, z) ? 1 : 1.5)) this.investigate(x, z);
  }

  investigate(x: number, z: number) {
    if (this.state === 'chase' || this.state === 'idle' || this.state === 'disabled' || !this.eng) return;
    this.lastSeen = [x, z];
    this.state = 'suspicious'; this.stateT = 0; this.path = []; this.wait = 0;
    this.repath(x, z);
  }

  alertTo(x: number, z: number) {
    this.aggro = true;
    if (this.state === 'disabled') { this.pendingAlert = [x, z]; return; } // applied when he wakes
    this.lastSeen = [x, z];
    this.state = 'search'; this.stateT = 0; this.searchPts = [[x, z]]; this.path = []; this.wait = 0;
    this.repath(x, z);
  }

  teleport(x: number, z: number, state: AIState) {
    this.x = x; this.z = z; if (this.state === 'disabled') this.prevState = state; else this.state = state; this.stateT = 0; this.path = []; this.wait = 0; this.stuckX = x; this.stuckZ = z;
  }

  private repath(tx: number, tz: number) {
    const map = this.eng!.map;
    const p = map.findPath(this.x, this.z, tx, tz);
    this.path = p ?? []; this.pi = 0;
    return p !== null;
  }
  private eng: GameEngine | null = null;
  bind(eng: GameEngine) { this.eng = eng; }

  update(dt: number, eng: GameEngine) {
    this.eng = eng;
    const prevX = this.x, prevZ = this.z;
    const p = eng.player, map = eng.map;
    const dx = p.x - this.x, dz = p.z - this.z;
    this.dist = Math.hypot(dx, dz);
    if (this.immuneT > 0) this.immuneT = Math.max(0, this.immuneT - dt);
    if (this.state === 'disabled') {
      // frozen: no perception, movement, timers or catching
      this.sees = false;
      this.disabledT -= dt;
      if (this.disabledT <= 0) this.wake(eng);
      return;
    }
    this.stateT += dt;

    // ---- perception ----
    const range = 13 + (p.flashlight ? 6 : 0);
    let sees = false;
    if (!p.hidden && this.dist < range && map.hasLOS(this.x, this.z, p.x, p.z)) {
      const facing = Math.abs(angleDiff(this.yaw, Math.atan2(-dx, -dz)));
      sees = this.state === 'chase' || this.dist < 3.2 || facing < 1.15;
    }
    this.sees = sees;
    if (sees) {
      const vis = 1 - this.dist / range;
      let rate = (0.5 + 1.6 * vis) * (p.crouching ? 0.55 : 1) * (p.running ? 1.3 : 1) * (p.flashlight ? 1.35 : 1);
      if (this.dist < 3.2) rate = 4;
      this.meter = Math.min(1.2, this.meter + rate * dt);
      this.lastSeen = [p.x, p.z];
    } else this.meter = Math.max(0, this.meter - 0.35 * dt);

    if (this.state !== 'chase' && this.state !== 'idle') {
      // hearing
      const radius = p.noise * 0.22;
      const eff = this.dist * (map.hasLOS(this.x, this.z, p.x, p.z) ? 1 : 1.6);
      if (!p.hidden && p.noise > 5 && eff < radius && this.state !== 'suspicious') this.investigate(p.x + rand(-1.5, 1.5), p.z + rand(-1.5, 1.5));
      if (this.meter >= 1) this.startChase(eng);
      else if (this.meter >= 0.4 && (this.state === 'patrol' || this.state === 'stare')) this.investigate(p.x, p.z);
    }

    // ---- behaviour ----
    switch (this.state) {
      case 'idle':
        if (eng.time > 25) this.state = 'patrol';
        else this.faceTowards(this.x + Math.sin(eng.time * 0.4), this.z, dt);
        break;
      case 'patrol': this.doPatrol(dt, eng); break;
      case 'suspicious': this.doSuspicious(dt, eng); break;
      case 'search': this.doSearch(dt, eng); break;
      case 'stare':
        this.faceTowards(p.x, p.z, dt);
        if (this.stateT > 2.2) { this.state = 'patrol'; this.path = []; }
        break;
      case 'chase': this.doChase(dt, eng); break;
    }

    this.footsteps(dt, eng, Math.hypot(this.x - prevX, this.z - prevZ));
    this.checkStuck(dt, eng);

    // ---- catch ----
    if (!p.hidden && this.dist < 1.15 && map.hasLOS(this.x, this.z, p.x, p.z) && this.state !== 'idle' && this.state !== 'stare') eng.die();
  }

  private startChase(eng: GameEngine) {
    if (this.state !== 'chase') { eng.stats.detected++; eng.audio.stinger(); eng.say('He spotted you! RUN!'); }
    this.state = 'chase'; this.lostT = 0; this.repathT = 0; this.path = [];
  }

  private faceTowards(tx: number, tz: number, dt: number) {
    const want = Math.atan2(-(tx - this.x), -(tz - this.z));
    this.yaw += angleDiff(this.yaw, want) * Math.min(1, dt * 6);
  }

  private doPatrol(dt: number, eng: GameEngine) {
    if (this.wait > 0) { this.wait -= dt; this.yaw += Math.sin(eng.time * 1.4) * dt * 0.8; return; }
    if (this.pi >= this.path.length) {
      const choices = WAYPOINTS.map((_w, i) => i).filter((i) => !this.recent.includes(i));
      let i = pick(choices);
      // later chapters: he increasingly patrols toward wherever the player is
      if (Math.random() < [0.15, 0.4, 0.55][eng.chapter - 1]) {
        let bd = Infinity;
        for (const c of choices) { const d = Math.hypot(toWorld(WAYPOINTS[c][0]) - eng.player.x, toWorld(WAYPOINTS[c][1]) - eng.player.z); if (d < bd) { bd = d; i = c; } }
      }
      this.recent.push(i); if (this.recent.length > 5) this.recent.shift();
      const [cx, cy] = WAYPOINTS[i];
      if (!this.repath(toWorld(cx), toWorld(cy))) { this.wait = 1; }
      return;
    }
    if (this.follow(dt, 1.9)) this.wait = rand(1, 3);
  }

  private doSuspicious(dt: number, eng: GameEngine) {
    if (this.wait > 0) {
      this.wait -= dt;
      this.yaw += Math.sin(eng.time * 3) * dt * 1.5;
      if (this.wait <= 0) this.beginSearch(this.lastSeen);
      return;
    }
    if (this.pi >= this.path.length) { this.wait = 1.8; return; }
    if (this.follow(dt, 2.4)) this.wait = 1.8;
    if (this.stateT > 20) this.beginSearch(this.lastSeen);
  }

  private beginSearch(at: Pt) {
    this.state = 'search'; this.stateT = 0; this.wait = 0; this.path = []; this.hideT = 0; this.hideRolled = false;
    const map = this.eng!.map;
    this.searchPts = [at];
    for (let i = 0; i < 3; i++) this.searchPts.push(map.randomFreeNear(toCell(at[0]), toCell(at[1]), 5));
  }

  private doSearch(dt: number, eng: GameEngine) {
    const p = eng.player;
    if (p.hidden && this.dist < 2.5 && !this.hideRolled) {
      this.hideT += dt;
      this.faceTowards(p.x, p.z, dt);
      if (this.hideT > 2) { this.hideRolled = true; if (Math.random() < 0.5) { eng.say('The locker door flies open!'); eng.die(); return; } }
    }
    if (this.wait > 0) { this.wait -= dt; this.yaw += Math.sin(eng.time * 2) * dt; return; }
    if (this.pi >= this.path.length) {
      const next = this.searchPts.shift();
      if (!next || this.stateT > 16) { this.state = 'patrol'; this.path = []; this.meter = 0; this.aggro = this.aggro && !eng.gateOpen ? this.aggro : false; return; }
      if (!this.repath(next[0], next[1])) this.wait = 0.5;
      return;
    }
    if (this.follow(dt, 2.3)) this.wait = 1.2;
  }

  private doChase(dt: number, eng: GameEngine) {
    const p = eng.player;
    if (this.sees) this.lostT = 0; else this.lostT += dt;
    this.repathT -= dt;
    if (this.repathT <= 0) {
      this.repathT = 0.3;
      const tgt: Pt = this.sees ? [p.x, p.z] : this.lastSeen;
      this.repath(tgt[0], tgt[1]);
    }
    const arrived = this.pi >= this.path.length ? true : this.follow(dt, this.chaseSpeed(eng.chapter));
    if (this.sees && this.dist < 3) this.faceTowards(p.x, p.z, dt);
    if (this.lostT > 3 || (!this.sees && arrived && this.lostT > 0.5)) { this.beginSearch(this.lastSeen); this.meter = 0.3; eng.say('He lost track of you...'); }
  }

  /** Walk along the current path. Returns true when the end is reached. */
  private follow(dt: number, speed: number): boolean {
    const eng = this.eng!, map = eng.map;
    if (this.pi >= this.path.length) return true;
    const [tx, tz] = this.path[this.pi];
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.3) { this.pi++; return this.pi >= this.path.length; }
    const ux = dx / d, uz = dz / d;
    // open doors in front of us
    const door = map.doorAtCell(toCell(this.x + ux * 1.3), toCell(this.z + uz * 1.3));
    if (door && !door.open && door.aiPass) eng.setDoor(door, true, 'ai');
    const step = Math.min(speed * dt, d);
    [this.x, this.z] = map.move(this.x, this.z, ux * step, uz * step, AI_R, true);
    const want = Math.atan2(-ux, -uz);
    this.yaw += angleDiff(this.yaw, want) * Math.min(1, dt * 9);
    return false;
  }

  private footsteps(_dt: number, eng: GameEngine, moved: number) {
    if (moved < 0.001) return;
    this.stepAcc += moved;
    if (this.stepAcc > (this.state === 'chase' ? 1.5 : 2.0) && this.dist < 35) { this.stepAcc = 0; eng.audio.monsterStep(this.x, this.z); }
  }

  /** Never stay frozen: re-path, then nudge, then re-pick a waypoint. */
  private checkStuck(dt: number, eng: GameEngine) {
    const wantsToMove = this.path.length > this.pi && this.wait <= 0 && this.state !== 'idle' && this.state !== 'stare';
    this.stuckT += dt;
    if (this.stuckT < 1.2) return;
    const moved = Math.hypot(this.x - this.stuckX, this.z - this.stuckZ);
    this.stuckX = this.x; this.stuckZ = this.z; this.stuckT = 0;
    if (!wantsToMove || moved > 0.25) { this.stuckCount = 0; return; }
    this.stuckCount++;
    const goal = this.path[this.path.length - 1];
    if (this.stuckCount === 1 && goal) this.repath(goal[0], goal[1]);
    else if (this.stuckCount === 2) {
      const f = eng.map.nearestFree(toCell(this.x), toCell(this.z));
      if (f) { this.x = toWorld(f[0]); this.z = toWorld(f[1]); }
    } else { this.stuckCount = 0; this.path = []; this.wait = 0; if (this.state !== 'chase') this.state = 'patrol'; }
  }
}
