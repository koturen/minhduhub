import { angleDiff, clamp, EYE_CROUCH, EYE_STAND, PLAYER_R, toCell, toWorld } from './constants';
import { GAME_CONFIG, JUMP } from './config';
import { input } from './input';
import type { Furniture } from './MapManager';
import type { GameEngine } from './GameEngine';

export class PlayerController {
  x = 0; z = 0; yaw = 0; pitch = 0;
  eye = EYE_STAND; bob = 0;
  /** Height of the feet above the floor (0 = standing on the ground). */
  y = 0; vy = 0; grounded = true;
  private jumpCd = 0; private velX = 0; private velZ = 0;
  stamina = 100; exhausted = false; private staminaDelay = 0;
  noise = 0; flashlight = false; battery = GAME_CONFIG.flashlight.startBattery;
  crouching = false; running = false; moving = false;
  hidden: Furniture | null = null;
  private stepAcc = 0;

  constructor(x: number, z: number, yaw: number) { this.x = x; this.z = z; this.yaw = yaw; }

  bumpNoise(v: number) { this.noise = Math.max(this.noise, v); }

  /** Ground height under the player. Floors are flat; this is the single place to extend if surfaces are added. */
  groundHeight(_x: number, _z: number): number { return 0; }

  update(dt: number, eng: GameEngine, controls: boolean) {
    const sens = eng.settings.sensitivity;
    if (controls) {
      this.yaw -= input.lookX * 0.0022 * sens;
      this.pitch = clamp(this.pitch - input.lookY * 0.0022 * sens, -1.25, 1.25);
    }
    input.lookX = 0; input.lookY = 0;

    if (controls && input.consume('KeyF')) this.toggleFlashlight(eng);
    if (this.flashlight) {
      this.battery = Math.max(0, this.battery - GAME_CONFIG.flashlight.drainPerSecond * dt);
      if (this.battery <= 0) { this.flashlight = false; eng.onFlashlightDead(); }
    }
    const wantJump = controls && input.consume('Space');
    if (!controls) input.pressed.delete('Space');

    if (this.hidden) {
      this.noise = Math.max(0, this.noise - 60 * dt);
      this.eye += (0.9 - this.eye) * Math.min(1, dt * 8);
      this.moving = false; this.running = false; this.y = 0; this.vy = 0; this.grounded = true;
      return;
    }

    // ---- movement intent ----
    let mx = (input.keys.has('KeyD') || input.keys.has('ArrowRight') ? 1 : 0) - (input.keys.has('KeyA') || input.keys.has('ArrowLeft') ? 1 : 0);
    let my = (input.keys.has('KeyW') || input.keys.has('ArrowUp') ? 1 : 0) - (input.keys.has('KeyS') || input.keys.has('ArrowDown') ? 1 : 0);
    mx += input.moveX; my += input.moveY;
    if (!controls) { mx = 0; my = 0; }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    this.moving = len > 0.08;

    this.crouching = controls && (input.keys.has('ControlLeft') || input.keys.has('ControlRight') || input.keys.has('KeyC') || input.touchCrouch);
    const wantRun = controls && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.touchRun);
    this.running = wantRun && this.moving && !this.crouching && !this.exhausted && this.stamina > 0;

    // ---- vertical: jump, gravity, ground detection ----
    this.jumpCd = Math.max(0, this.jumpCd - dt);
    const floor = this.groundHeight(this.x, this.z);
    this.grounded = this.y <= floor + 1e-4 && this.vy <= 0;
    if (wantJump && this.grounded && this.jumpCd <= 0 && !this.crouching) {
      this.vy = Math.sqrt(2 * JUMP.gravity * JUMP.height);
      this.grounded = false;
      this.bumpNoise(JUMP.takeoffNoise);
      if (JUMP.sound) eng.audio.playCue('jump');
    }
    if (!this.grounded) {
      this.vy -= JUMP.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= floor) {
        const impact = clamp(-this.vy / Math.sqrt(2 * JUMP.gravity * JUMP.height), 0, 1);
        this.y = floor; this.vy = 0; this.grounded = true; this.jumpCd = JUMP.cooldown;
        this.bumpNoise(JUMP.landNoise * impact);
        if (JUMP.sound) eng.audio.land(impact);
      }
    }

    // ---- horizontal movement (same collision as before; airborne steering uses airControl) ----
    const speed = this.running ? 4.6 : this.crouching ? 1.35 : 2.7;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const tx = (-sy * my + cy * mx) * speed, tz = (-cy * my - sy * mx) * speed;
    if (this.grounded || JUMP.airControl >= 1) { this.velX = tx; this.velZ = tz; }
    else { const k = clamp(JUMP.airControl * dt * 12, 0, 1); this.velX += (tx - this.velX) * k; this.velZ += (tz - this.velZ) * k; }
    const hasVel = Math.hypot(this.velX, this.velZ) > 0.01;
    if (hasVel) [this.x, this.z] = eng.map.move(this.x, this.z, this.velX * dt, this.velZ * dt, PLAYER_R);
    if (this.moving && this.grounded) {
      this.bob += dt * speed * 2.1;
      this.stepAcc += speed * dt;
      const stride = this.running ? 1.6 : this.crouching ? 2.4 : 1.9;
      if (this.stepAcc > stride) { this.stepAcc = 0; eng.audio.footstep(this.running ? 'run' : this.crouching ? 'crouch' : 'walk'); }
    }

    // ---- stamina ----
    if (this.running) { this.stamina = Math.max(0, this.stamina - 22 * dt); this.staminaDelay = 1.2; if (this.stamina <= 0) { this.exhausted = true; eng.say('Out of breath!', 'warn'); this.bumpNoise(45); } }
    else { this.staminaDelay -= dt; if (this.staminaDelay <= 0) this.stamina = Math.min(100, this.stamina + (this.crouching || !this.moving ? 16 : 10) * dt); }
    if (this.exhausted && this.stamina > 25) this.exhausted = false;

    // ---- noise ----
    const target = !this.moving || !this.grounded ? 0 : this.running ? 72 : this.crouching ? 8 : 28;
    this.noise = target > this.noise ? target : Math.max(target, this.noise - 45 * dt);

    const eyeTarget = this.crouching ? EYE_CROUCH : EYE_STAND;
    this.eye += (eyeTarget - this.eye) * Math.min(1, dt * 9);
  }

  toggleFlashlight(eng: GameEngine) {
    if (!eng.bag.has('flashlight')) { eng.say('You do not have a flashlight yet. Search the school for one.', 'warn'); eng.audio.error(); return; }
    if (!this.flashlight && this.battery <= 0 && !eng.reloadFlashlight()) { eng.say('The flashlight is out of power. Find a battery.', 'warn'); eng.audio.error(); return; }
    this.flashlight = !this.flashlight; eng.audio.click();
  }

  /** Camera height: eye height + jump height + walking bob (only while grounded). */
  get camY() { return this.eye + this.y + (this.moving && this.grounded && !this.hidden ? Math.sin(this.bob) * 0.035 : 0); }

  enterHide(f: Furniture, eng: GameEngine) {
    this.hidden = f; this.x = f.wx; this.z = f.wz; this.noise = 0; this.velX = 0; this.velZ = 0;
    const dirs: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    const open = dirs.find(([dx, dz]) => !eng.map.solidPlayer(f.x + dx, f.y + dz));
    if (open) this.yaw = Math.atan2(-open[0], -open[1]);
  }
  exitHide(eng: GameEngine): boolean {
    const f = this.hidden;
    if (!f) return false;
    const dirs: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (const [dx, dz] of dirs) {
      const cx = f.x + dx, cy = f.y + dz;
      if (!eng.map.solidPlayer(cx, cy)) { this.x = toWorld(cx); this.z = toWorld(cy); this.hidden = null; return true; }
    }
    return false;
  }
  turnToward(tx: number, tz: number, dt: number, rate = 8) {
    const want = Math.atan2(-(tx - this.x), -(tz - this.z));
    this.yaw += angleDiff(this.yaw, want) * Math.min(1, dt * rate);
  }
  get cell(): [number, number] { return [toCell(this.x), toCell(this.z)]; }
}
