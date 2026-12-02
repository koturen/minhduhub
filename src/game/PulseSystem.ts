import { GAME_CONFIG, keyLabel } from './config';
import type { GameEngine } from './GameEngine';

export interface PulseRing { t: number; x: number; z: number }
export const RING_LIFE = 0.9; // seconds the visual ring lives

export type PulseCheck = { ok: true } | { ok: false; reason: string };

/** Electric Pulse gadget: charges, cooldown and activation. The AI side lives in MinhDuAI.disable(). */
export class PulseSystem {
  owned = false;
  charges = 0;
  cooldown = 0;
  /** 1 -> 0 animation value for the held model and HUD flash after firing. */
  useAnim = 0;
  rings: PulseRing[] = [];

  get max() { return GAME_CONFIG.pulse.maxCharges; }
  get ready() { return this.owned && this.charges > 0 && this.cooldown <= 0; }

  /** Called when the device is picked up. */
  grant() {
    if (this.owned) return;
    this.owned = true;
    this.charges = Math.max(0, Math.min(this.max, GAME_CONFIG.pulse.startCharges));
  }
  /** Adds one charge. Never exceeds the maximum. Returns true if a charge was added. */
  addCharge(): boolean {
    if (!this.owned || this.charges >= this.max) return false;
    this.charges++;
    return true;
  }

  check(eng: GameEngine): PulseCheck {
    const c = GAME_CONFIG.pulse, ai = eng.ai, p = eng.player;
    if (eng.player.hidden) return { ok: false, reason: 'You cannot use the device while hiding.' };
    if (eng.over) return { ok: false, reason: '' };
    if (!this.owned) return { ok: false, reason: 'You do not have the Electric Pulse device yet.' };
    if (this.charges <= 0) return { ok: false, reason: `The device is out of energy. Find an energy cell and press ${keyLabel(GAME_CONFIG.controls.reload)}.` };
    if (this.cooldown > 0) return { ok: false, reason: 'The device is still recharging...' };
    if (ai.isDisabled) return { ok: false, reason: 'Minh Du is already disabled.' };
    if (ai.immuneT > 0) return { ok: false, reason: 'He is recovering – he cannot be paralysed again yet.' };
    const inRange = Math.hypot(ai.x - p.x, ai.z - p.z) <= c.range && (!c.requireLineOfSight || eng.map.hasLOS(p.x, p.z, ai.x, ai.z));
    if (!inRange && !c.allowFireWithoutTarget) return { ok: false, reason: 'Minh Du is out of range. No charge used.' };
    return { ok: true };
  }

  /** Fires the pulse. Consumes exactly one charge. Returns false (and consumes nothing) when refused. */
  activate(eng: GameEngine): boolean {
    const chk = this.check(eng);
    if (!chk.ok) { if (chk.reason) { eng.say(chk.reason, 'warn'); eng.audio.error(); } return false; }
    const c = GAME_CONFIG.pulse, ai = eng.ai, p = eng.player;
    this.charges -= 1;
    this.cooldown = c.cooldown;
    this.useAnim = 1;
    this.rings.push({ t: 0, x: p.x, z: p.z });
    if (this.rings.length > 4) this.rings.shift();
    eng.audio.pulse();
    const inRange = Math.hypot(ai.x - p.x, ai.z - p.z) <= c.range && (!c.requireLineOfSight || eng.map.hasLOS(p.x, p.z, ai.x, ai.z));
    if (inRange) {
      ai.disable(c.duration);
      eng.say(`⚡ The pulse hits Minh Du! He is frozen for ${c.duration}s. RUN!`);
    } else eng.say('⚡ The pulse goes off but hits nothing.');
    return true;
  }

  update(dt: number) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.useAnim > 0) this.useAnim = Math.max(0, this.useAnim - dt * 1.6);
    for (const r of this.rings) r.t += dt;
    if (this.rings.length) this.rings = this.rings.filter((r) => r.t < RING_LIFE);
  }
}
