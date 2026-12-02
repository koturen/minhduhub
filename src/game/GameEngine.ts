import { Backpack } from './Backpack';
import { GAME_CONFIG } from './config';
import { clamp, EYE_STAND, toWorld } from './constants';
import { AudioManager } from './AudioManager';
import { EventManager } from './EventManager';
import { InventorySystem, ITEM_LABEL, type ItemId } from './InventorySystem';
import { input } from './input';
import { entryInfo, type EntryId, type QuestEntryId } from './itemInfo';
import { getItemDef, SPOT_VISUAL, type ModelKind } from './items';
import { ItemManager, type SpotItem } from './ItemManager';
import { releaseLock, requestLock } from './lock';
import { MapManager, type Door, type Furniture } from './MapManager';
import { EXIT_Y, KINDS, PLAYER_START } from './mapData';
import { MinhDuAI } from './MinhDuAI';
import { PlayerController } from './PlayerController';
import { PulseSystem } from './PulseSystem';
import { computeProximity, FAR_STATE, type ProximityState } from './Proximity';
import { SaveManager, type Settings } from './SaveManager';
import { useGameStore, type ToastKind } from './store';
import { WorldItems } from './WorldItems';

export type TargetKind = 'door' | 'gate' | 'item' | 'hide' | 'board' | 'drawer' | 'bookdesk' | 'terminal' | 'fusebox';
export interface Target { kind: TargetKind; x: number; z: number; prompt: string; door?: Door; fur?: Furniture; spot?: string; item?: SpotItem; /** uid of a loose world item */ wid?: string }
export interface PickupFx { model: ModelKind; color: number; x: number; y: number; z: number }

export const RIDDLES = [
  { q: 'There are 3 apples on the table. You take away 2. How many apples do you have?', a: ['1 apple', '2 apples', '3 apples', '5 apples'], ok: 1 },
  { q: 'What gets bigger the more you take away from it?', a: ['A shadow', 'A hole', 'A paycheck', 'Homework'], ok: 1 },
  { q: 'Minh Du is chasing you. What is the safest move?', a: ['Stop and negotiate', 'Sit down and cry', 'Hide once he loses sight of you', 'Scream as loud as you can'], ok: 2 },
];

export class GameEngine {
  readonly map = new MapManager();
  readonly items = new ItemManager(this.map);
  readonly inv = new InventorySystem();
  readonly ai = new MinhDuAI();
  readonly player = new PlayerController(toWorld(PLAYER_START[0]), toWorld(PLAYER_START[1]), 0);
  private events = new EventManager();
  /** Backpack stacks for the collectible items (flashlight, batteries, energy cells, device, keys, cards, notes). Quest items stay in `inv`. */
  readonly bag = new Backpack();
  readonly pulse = new PulseSystem();
  /** Randomly placed loose items (see WorldItems / config.spawn). */
  readonly world = new WorldItems(this.map, this.player.x, this.player.z, this.map.furniture.filter((f) => f.spot).map((f) => ({ x: f.wx, z: f.wz })));
  /** Pickup visual effects waiting to be played by the 3D scene. */
  pickupFx: PickupFx[] = [];

  time = 0; chapter: 1 | 2 | 3 = 1;
  power = false; blackout = 0; hallDark = 0;
  gateOpen = false; over = false; won = false;
  /** Live distance-based effect intensities (read by audio, camera and the screen-effects overlay). */
  proximity: ProximityState = FAR_STATE;
  stats = { detected: 0 };
  codes = { drawer: String(100 + Math.floor(Math.random() * 900)), gate: String(1000 + Math.floor(Math.random() * 9000)) };
  riddleIdx = Math.floor(Math.random() * RIDDLES.length);
  private notes: string[] = [];
  private queue: { t: number; fn: () => void }[] = [];
  private hudT = 0; private exploreT = 0; private heartT = 0; private caughtT = 0; private riddleLock = 0;
  private invKey = '';

  constructor(readonly audio: AudioManager) {
    this.ai.bind(this);
    if (GAME_CONFIG.flashlight.startsOwned) this.bag.add('flashlight');
    this.map.markExplored(this.player.x, this.player.z, 4);
  }

  /** Spare flashlight batteries (the Backpack 'battery' stack). */
  get batteryCount() { return this.bag.count('battery'); }
  set batteryCount(n: number) { this.bag.setCount('battery', n); }

  get settings(): Settings { return useGameStore.getState().settings; }
  private get store() { return useGameStore.getState(); }
  say(text: string, kind: ToastKind = 'info', icon?: string) { this.store.toast(text, kind, icon); }
  private warn(text: string) { this.store.toast(text, 'warn'); this.audio.error(); }
  later(sec: number, fn: () => void) { this.queue.push({ t: this.time + sec, fn }); }

  begin() {
    input.reset();
    this.audio.resetCues();
    this.store.resetHud();
    this.banner('CHAPTER 1 – THE SCHOOL', 'You wake up in an abandoned classroom. Something is patrolling the halls...');
    this.audio.tension(0.1);
    this.pushHud(true);
  }
  private banner(title: string, sub: string) {
    this.store.setBanner({ title, sub });
    this.later(4.5, () => this.store.setBanner(null));
  }

  // ---------------- main loop ----------------
  update(rawDt: number) {
    const dt = Math.min(rawDt, 0.05);
    if (this.over) { this.updateCaught(dt); return; }
    this.time += dt;
    const st = this.store;
    const controls = st.puzzle === null && !st.backpackOpen;

    // UI hotkeys (work whenever no puzzle dialog is open)
    if (st.puzzle === null) { if (input.consume('KeyB') || input.consume('Tab')) this.toggleBackpack(); }
    else { input.pressed.delete('KeyB'); input.pressed.delete('Tab'); }
    // Reload works with the Backpack open too (the panel says so), but never while a puzzle dialog is open.
    if (st.puzzle === null) { if (input.consume(GAME_CONFIG.controls.reload)) this.reloadKey(); } else input.pressed.delete(GAME_CONFIG.controls.reload);
    if (input.consume('KeyH')) st.setShowControls(!st.showControls);

    this.player.update(dt, this, controls);
    if (controls && input.consume('KeyE')) this.interact();
    this.gadgetInput(controls);
    this.pulse.update(dt);
    if (controls && input.consume('KeyM')) st.setSettings({ minimap: !this.settings.minimap });

    for (const d of this.map.doors) d.anim += ((d.open ? 1 : 0) - d.anim) * Math.min(1, dt * 6);
    this.ai.update(dt, this);
    if (this.over) return;
    this.proximity = computeProximity(this.ai.dist, this.ai.state !== 'idle' && !this.ai.isDisabled); // a paralysed Minh Du produces no proximity effects
    this.events.update(dt, this);
    if (this.blackout > 0) { this.blackout -= dt; if (this.blackout <= 0) { this.say('Power is back.'); this.audio.powerOn(); } }
    if (this.hallDark > 0) this.hallDark -= dt;

    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].t <= this.time) { const q = this.queue.splice(i, 1)[0]; q.fn(); }
    if (this.riddleLock > 0) this.riddleLock -= dt;

    this.exploreT += dt;
    if (this.exploreT > 0.3) { this.exploreT = 0; this.map.markExplored(this.player.x, this.player.z, 3); }

    this.updateAudio(dt);
    if (this.gateOpen && this.player.z > EXIT_Y * 2) { this.win(); return; }

    this.hudT += dt;
    if (this.hudT >= 0.1) { this.hudT = 0; this.pushHud(false); }
  }

  private updateAudio(dt: number) {
    const p = this.player, ai = this.ai, px = this.proximity;
    this.audio.setListener(p.x, p.camY, p.z, p.yaw);
    const a = Math.atan2(-(ai.x - p.x), -(ai.z - p.z)) - p.yaw;
    this.audio.updateProximity(px, -Math.sin(a));
    this.audio.tension(ai.state === 'chase' ? 1 : ai.hunted === 1 ? 0.5 : this.chapter === 3 ? 0.4 : 0.1);
    this.heartT -= dt;
    if (this.heartT <= 0 && px.heartbeatBpm > 0) { this.audio.thump(clamp(px.level / 3 + 0.15, 0, 1)); this.heartT = 60 / px.heartbeatBpm; }
  }

  // ---------------- backpack ----------------
  toggleBackpack(open = !this.store.backpackOpen) {
    if (open === this.store.backpackOpen || this.over) return;
    this.store.setBackpack(open);
    this.audio.click();
    if (open) { releaseLock(); input.moveX = 0; input.moveY = 0; input.touchRun = false; this.pushHud(true); }
    else requestLock();
  }

  /** Quick-use of a spare battery on the flashlight (button / R). Explains why when it cannot be used. */
  useBattery() {
    if (this.batteryCount <= 0) return this.warn('No spare batteries.');
    if (this.player.battery >= 99) return this.warn('The flashlight is already fully charged.');
    this.bag.remove('battery');
    this.player.battery = Math.min(100, this.player.battery + GAME_CONFIG.flashlight.batteryRestore);
    this.audio.recharge();
    this.say(`Flashlight recharged (+${GAME_CONFIG.flashlight.batteryRestore}%).`, 'pickup', 'battery');
    this.pushHud(true);
  }

  /** Silent battery swap used by the auto-swap and by the flashlight toggle. Returns true if a battery was used. */
  reloadFlashlight(): boolean {
    const p = this.player;
    if (!this.bag.has('battery') || p.battery >= 100) return false;
    this.bag.remove('battery');
    p.battery = Math.min(100, p.battery + GAME_CONFIG.flashlight.batteryRestore);
    this.audio.recharge(); this.pushHud(true);
    return true;
  }
  onFlashlightDead() {
    if (GAME_CONFIG.flashlight.autoSwapBattery && this.reloadFlashlight()) { this.player.flashlight = true; this.say('The flashlight died – a spare battery was swapped in.', 'pickup', 'battery'); return; }
    this.warn('Flashlight is out of power! Find a battery.');
  }

  /** Loads an energy cell into the Electric Pulse device. Returns false (with a notice) if that is not possible. */
  loadEnergyCell(): boolean {
    if (!this.pulse.owned) { this.warn('You need the Electric Pulse device first.'); return false; }
    if (this.pulse.charges >= this.pulse.max) { this.warn('The device is already fully charged.'); return false; }
    if (!this.bag.has('energy_cell')) { this.warn('No spare energy cells.'); return false; }
    this.bag.remove('energy_cell'); this.pulse.addCharge();
    this.audio.recharge();
    this.say(`Energy cell loaded: ${this.pulse.charges}/${this.pulse.max} charges.`, 'pickup', 'energy_cell');
    this.pushHud(true);
    return true;
  }
  /** R key: top up the Electric Pulse device from a spare energy cell if it needs one, otherwise recharge the flashlight. */
  private reloadKey() {
    if (this.pulse.owned && this.pulse.charges < this.pulse.max && this.bag.has('energy_cell')) { this.loadEnergyCell(); return; }
    this.useBattery();
  }

  /** Fires the Electric Pulse (LMB / touch button). Only ever called while playing with no menu open; failures cost nothing. */
  usePulse() { if (this.pulse.activate(this)) this.pushHud(true); }
  /** Reads the pulse control. The click is always drained so it can never be queued up and fire later when a menu closes. */
  private gadgetInput(controls: boolean) {
    const fired = input.consume(GAME_CONFIG.controls.pulse);
    if (fired && controls && this.store.phase === 'playing') this.usePulse();
  }
  refreshHud() { this.pushHud(true); }

  /** "Use" from the backpack: works when the item has something to act on in front of you; otherwise explains why not. */
  useItem(id: EntryId) {
    if (id === 'battery') { this.useBattery(); return; }
    if (id === 'energy_cell') { this.loadEnergyCell(); return; }
    if (id === 'flashlight') { this.player.toggleFlashlight(this); this.pushHud(true); return; }
    if (id === 'pulse_device') { this.warn(entryInfo(id).needs); return; } // never fires from a menu
    const def = getItemDef(id);
    if (def?.category === 'note') return;
    if (def && (def.category === 'key' || def.category === 'card')) {
      const t = this.findTarget();
      if (t?.kind === 'door' && t.door?.keyId === id && t.door.locked) { this.toggleBackpack(false); this.interact(); return; }
      this.warn(entryInfo(id).needs); return;
    }
    const relevant: Record<Exclude<QuestEntryId, 'battery'>, (t: Target) => boolean> = {
      fuse: (t) => t.kind === 'fusebox',
      keyfrag: (t) => t.kind === 'gate',
      phone: (t) => t.kind === 'gate',
      code: (t) => t.kind === 'gate',
      idcard: (t) => t.kind === 'terminal' || (t.kind === 'door' && Boolean(t.door?.locked) && !t.door?.keyId),
    };
    const q = id as Exclude<QuestEntryId, 'battery'>;
    if (!relevant[q]) return;
    const used = id === 'fuse' ? this.inv.get('fuse') === 'used' : false;
    if (used) return this.warn('You already installed the fuse.');
    const t = this.findTarget();
    if (t && relevant[q](t)) { this.toggleBackpack(false); this.interact(); return; }
    this.warn(entryInfo(id).needs);
  }

  // ---------------- doors / noise ----------------
  setDoor(door: Door, open: boolean, by: 'player' | 'ai' | 'event') {
    if (door.open === open) return;
    const cx = toWorld(door.x), cz = toWorld(door.y);
    if (!open && (Math.hypot(this.player.x - cx, this.player.z - cz) < 1.7 || Math.hypot(this.ai.x - cx, this.ai.z - cz) < 1.7)) return;
    door.open = open;
    if (by === 'event') { this.audio.slam(cx, cz); this.ai.hear(this, cx, cz, 75); }
    else if (by === 'player') { this.audio.door(); this.player.bumpNoise(30); this.ai.hear(this, cx, cz, 35); }
    else if (Math.hypot(this.player.x - cx, this.player.z - cz) < 25) this.audio.door(cx, cz);
  }
  nearestClosableDoor(range: number): Door | null {
    let best: Door | null = null, bd = range;
    for (const d of this.map.doors) {
      if (!d.open || d.gate) continue;
      const dist = Math.hypot(toWorld(d.x) - this.player.x, toWorld(d.y) - this.player.z);
      if (dist < bd && dist > 2 && Math.hypot(toWorld(d.x) - this.ai.x, toWorld(d.y) - this.ai.z) > 2) { bd = dist; best = d; }
    }
    return best;
  }

  // ---------------- interaction ----------------
  findTarget(): Target | null {
    const p = this.player;
    if (p.hidden) return { kind: 'hide', x: p.x, z: p.z, prompt: '[E] Leave hiding spot' };
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best: Target | null = null, bestScore = -Infinity;
    const consider = (t: Target, range: number) => {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d > range) return;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < 0.4 && d > 1.4) return;
      const score = dot * 1.5 - d * 0.5;
      if (score > bestScore) { bestScore = score; best = t; }
    };
    for (const d of this.map.doors) {
      const x = toWorld(d.x), z = toWorld(d.y);
      if (d.gate) consider({ kind: 'gate', x, z, door: d, prompt: this.gateOpen ? 'The gate is open – RUN!' : '[E] Exit gate panel' }, 3.4);
      else consider({ kind: 'door', x, z, door: d, prompt: d.locked ? this.lockedPrompt(d) : d.open ? '[E] Close door' : '[E] Open door' }, 2.6);
    }
    for (const f of this.map.furniture) {
      const base = { x: f.wx + (f.wall === 'e' ? 0.9 : f.wall === 'w' ? -0.9 : 0), z: f.wz + (f.wall === 'n' ? -0.9 : f.wall === 's' ? 0.9 : 0), fur: f };
      if (f.interact === 'hide') consider({ ...base, kind: 'hide', prompt: '[E] Hide here' }, 3.0);
      else if (f.interact === 'board') consider({ ...base, kind: 'board', prompt: '[E] Read blackboard' }, 3.2);
      else if (f.interact === 'drawer' && !this.inv.has('idcard')) consider({ ...base, kind: 'drawer', prompt: '[E] Open filing cabinet' }, 3.0);
      else if (f.interact === 'bookdesk' && !this.inv.has('key1')) consider({ ...base, kind: 'bookdesk', prompt: '[E] Examine the old book' }, 3.2);
      else if (f.interact === 'terminal' && !this.inv.has('code')) consider({ ...base, kind: 'terminal', prompt: '[E] Use computer' }, 3.0);
      else if (f.interact === 'fusebox' && !this.power) consider({ ...base, kind: 'fusebox', prompt: '[E] Fuse box' }, 3.0);
      if (f.spot) {
        const it = this.items.itemAt(f.spot);
        if (it) consider({ x: f.wx, z: f.wz, fur: f, kind: 'item', spot: f.spot, item: it, prompt: `[E] Pick up ${it === 'battery' ? 'Battery' : ITEM_LABEL[it as ItemId]}` }, 3.0);
      }
    }
    for (const w of this.world.items) {
      if (!this.map.hasLOS(p.x, p.z, w.x, w.z)) continue;
      const name = getItemDef(w.type)?.name ?? w.type;
      consider({ kind: 'item', x: w.x, z: w.z, wid: w.uid, prompt: this.bag.canAdd(w.type) ? `[E] Pick up ${name}` : `Backpack full – can't pick up ${name}` }, 2.6);
    }
    return best;
  }

  private lockedPrompt(d: Door): string {
    if (!d.keyId) return '[E] Locked door';
    const name = getItemDef(d.keyId)?.name ?? 'key';
    return this.bag.has(d.keyId) ? `[E] Unlock with ${name}` : `[E] Locked – needs ${name}`;
  }

  interact() {
    const p = this.player;
    if (p.hidden) { if (p.exitHide(this)) this.audio.door(); return; }
    const t = this.findTarget();
    if (!t) return;
    switch (t.kind) {
      case 'door': {
        const d = t.door!;
        if (d.locked && d.keyId) {
          if (this.bag.has(d.keyId)) this.unlockWithKey(d.keyId);
          else { this.warn(`The door is locked. You need the ${getItemDef(d.keyId)?.name ?? 'key'}.`); return; }
        } else if (d.locked) {
          if (this.inv.has('idcard')) { d.locked = false; this.say('You swipe the ID card. The door unlocks.'); this.audio.success(); }
          else { this.warn('The door is locked. You need a student ID card.'); return; }
        }
        this.setDoor(d, !d.open, 'player');
        break;
      }
      case 'gate': if (this.gateOpen) this.say('Run for the exit!'); else this.openPuzzle('gate'); break;
      case 'item': this.pickUp(t); break;
      case 'hide': {
        if (this.ai.state === 'chase' && this.ai.sees && this.ai.dist < 16) { this.warn("You can't hide – he is watching you!"); return; }
        p.enterHide(t.fur!, this); this.audio.door(); this.say('You hold your breath. Press E to come out.');
        break;
      }
      case 'board':
        this.addNote(`Filing cabinet code: ${this.codes.drawer}`);
        this.openPuzzle('board');
        break;
      case 'drawer': this.openPuzzle('drawer'); break;
      case 'bookdesk': this.openPuzzle('riddle'); break;
      case 'terminal':
        if (!this.power || this.blackout > 0) { this.warn('The computer has no power.'); return; }
        if (!this.inv.has('idcard')) { this.warn('You need a student ID card to log in.'); return; }
        this.openPuzzle('terminal');
        break;
      case 'fusebox':
        if (this.inv.held('fuse')) {
          this.inv.use('fuse'); this.power = true; this.audio.powerOn();
          this.say('Power restored! The lights come on... and Minh Du heard it.');
          this.later(1.5, () => this.ai.investigate(t.x, t.z));
          this.updateChapter();
        } else this.warn('The fuse box is missing a fuse. Find one first.');
        break;
    }
  }

  private unlockWithKey(keyId: string) {
    for (const d of this.map.doors) if (d.keyId === keyId) d.locked = false;
    this.bag.remove(keyId);
    this.say(`Used the ${getItemDef(keyId)?.name ?? 'key'}. The door unlocks.`, 'info');
    this.audio.success(); this.pushHud(true);
  }

  private playPickup(model: ModelKind, color: number, x: number, y: number, z: number) {
    this.pickupFx.push({ model, color, x, y, z });
    if (this.pickupFx.length > 12) this.pickupFx.shift();
  }

  /** Picks up a loose world item into the Backpack (or loads an energy cell straight into the device). */
  private pickWorld(t: Target) {
    const w = this.world.at(t.wid!);
    const def = w && getItemDef(w.type);
    if (!w || !def) return;
    const fx = () => this.playPickup(def.model, def.color, w.x, w.y + 0.3, w.z);
    if (w.type === 'energy_cell' && this.pulse.addCharge()) {
      this.world.take(w.uid); fx(); this.audio.pickup(); this.player.bumpNoise(15);
      this.say(`Picked up: ${def.name} – device ${this.pulse.charges}/${this.pulse.max}`, 'pickup', w.type); this.pushHud(true); return;
    }
    if (!this.bag.canAdd(w.type)) { this.warn(`Backpack full – can't pick up ${def.name}.`); return; }
    this.world.take(w.uid); this.bag.add(w.type); fx();
    this.audio.pickup(); this.player.bumpNoise(15);
    if (w.type === 'pulse_device') this.pulse.grant();
    if (def.category === 'note') this.say(def.text?.() ?? def.name, 'pickup', w.type);
    else this.say(`Picked up: ${def.name}`, 'pickup', w.type);
    this.pushHud(true);
  }

  private pickUp(t: Target) {
    if (t.wid) { this.pickWorld(t); return; }
    const spot = t.spot!;
    const peek = this.items.itemAt(spot);
    if (!peek) return;
    if (peek === 'battery' && !this.bag.canAdd('battery')) { this.warn(`You can't carry more than ${GAME_CONFIG.backpack.maxBatteries} batteries.`); return; }
    const item = this.items.collect(spot)!;
    const v = SPOT_VISUAL[item];
    this.playPickup(v.model, v.color, t.x, (t.fur ? KINDS[t.fur.kind].h : 1) + 0.4, t.z);
    this.audio.pickup(); this.player.bumpNoise(15);
    if (item === 'battery') { this.bag.add('battery'); this.say('Picked up: Battery', 'pickup', 'battery'); this.pushHud(true); return; }
    this.inv.add(item);
    this.say(`Picked up: ${ITEM_LABEL[item]}`, 'pickup', item.startsWith('key') ? 'keyfrag' : item);
    this.updateChapter();
  }

  private addNote(n: string) { if (!this.notes.includes(n)) { this.notes.push(n); this.audio.pickup(); } }

  private openPuzzle(kind: 'board' | 'drawer' | 'riddle' | 'terminal' | 'gate') {
    this.store.setPuzzle({ kind });
    releaseLock();
  }
  closePuzzle() { this.store.setPuzzle(null); }

  // ---------------- puzzle callbacks ----------------
  submitDrawer(code: string): boolean {
    if (code === this.codes.drawer) {
      this.inv.add('idcard'); this.audio.success(); this.say('The drawer opens: you found a Student ID Card!', 'pickup', 'idcard');
      this.closePuzzle(); this.updateChapter(); return true;
    }
    this.audio.error(); this.player.bumpNoise(45); this.say('Wrong code! The drawer rattles loudly...', 'warn');
    this.ai.hear(this, this.player.x, this.player.z, 45);
    return false;
  }
  answerRiddle(i: number): boolean {
    if (this.riddleLock > 0) return false;
    if (i === RIDDLES[this.riddleIdx].ok) {
      this.inv.add('key1'); this.audio.success(); this.say('The book opens: a Key Fragment falls out!', 'pickup', 'keyfrag');
      this.closePuzzle(); this.updateChapter(); return true;
    }
    this.riddleLock = 3; this.audio.error(); this.player.bumpNoise(55); this.say('Wrong answer! The noise echoes through the library...', 'warn');
    this.ai.hear(this, this.player.x, this.player.z, 55);
    return false;
  }
  confirmTerminal() {
    this.inv.add('code'); this.addNote(`Exit gate code: ${this.codes.gate}`);
    this.audio.success(); this.say('You memorised the exit gate code.', 'pickup', 'code');
    this.closePuzzle(); this.updateChapter();
  }
  /** Returns an error message, or null on success. */
  tryGate(code: string): string | null {
    if (this.inv.keys() < 3) return `Missing key fragments (${this.inv.keys()}/3).`;
    if (!this.power) return 'The electronic gate has no power. Install the fuse first.';
    if (!this.inv.has('phone')) return 'You need a phone to call for rescue.';
    if (code !== this.codes.gate) { this.audio.error(); this.player.bumpNoise(50); this.ai.hear(this, this.player.x, this.player.z, 50); return 'Wrong code!'; }
    this.gateOpen = true;
    const gate = this.map.doors.find((d) => d.gate)!;
    gate.locked = false; this.setDoor(gate, true, 'player');
    (['key1', 'key2', 'key3'] as ItemId[]).forEach((k) => this.inv.use(k));
    this.audio.ring(); this.audio.siren(true);
    this.later(14, () => this.audio.siren(false));
    this.say('Rescue call sent! The gate is opening – RUN!');
    this.ai.alertTo(this.player.x, this.player.z);
    this.closePuzzle(); this.updateChapter();
    return null;
  }

  // ---------------- chapters / objective ----------------
  private updateChapter() {
    const next: 1 | 2 | 3 = this.inv.complete() ? 3 : this.inv.get('fuse') === 'used' ? 2 : 1;
    if (next > this.chapter) {
      this.chapter = next;
      if (next === 2) this.banner("CHAPTER 2 – HE'S COMING", 'The power is on. Minh Du is no longer patrolling. He is hunting you.');
      if (next === 3) { this.banner('CHAPTER 3 – THE FINAL ESCAPE', 'You have everything. Open the main gate in the lobby and run!'); this.ai.aggro = true; }
    }
  }
  objective(): string {
    const i = this.inv;
    if (this.gateOpen) return 'RUN TO THE EXIT GATE!';
    if (i.get('fuse') !== 'used') return i.held('fuse') ? 'Install the fuse in the fuse box (Main Lobby).' : 'Find a power fuse to restore the electricity.';
    if (!i.has('idcard')) return "Find the code and open the filing cabinet in the Teachers' Room.";
    if (i.keys() < 3) return `Collect all 3 key fragments (${i.keys()}/3).`;
    if (!i.has('code')) return 'Use the Computer Lab terminal to get the gate code.';
    if (!i.has('phone')) return 'Find a phone in the Security Room.';
    return 'Open the main gate in the Main Lobby.';
  }

  // ---------------- HUD ----------------
  private pushHud(force: boolean) {
    const p = this.player;
    const snap = this.inv.snapshot();
    const key = JSON.stringify(snap) + this.notes.length + '|' + this.bag.signature();
    const t = this.store.puzzle || this.store.backpackOpen ? null : this.findTarget();
    const patch: Parameters<typeof this.store.patchHud>[0] = {
      stamina: Math.round(p.stamina), battery: Math.round(p.battery), noise: Math.round(p.noise),
      flashlight: p.flashlight, hunted: this.ai.hunted, chapter: this.chapter, objective: this.objective(),
      prompt: t ? t.prompt : null, power: this.power && this.blackout <= 0, hidden: Boolean(p.hidden), crouch: p.crouching,
      room: this.map.roomName(this.map.roomAtWorld(p.x, p.z)), time: Math.floor(this.time),
      bpm: Math.round(this.proximity.heartbeatBpm / 5) * 5,
      hasFlashlight: this.bag.has('flashlight'), aiDisabled: this.ai.isDisabled ? Math.ceil(this.ai.disabledT) : 0,
      pulse: { owned: this.pulse.owned, charges: this.pulse.charges, max: this.pulse.max, ready: this.pulse.ready, cd: this.pulse.cooldown, anim: this.pulse.useAnim, cells: this.bag.count('energy_cell') },
    };
    if (force || key !== this.invKey) {
      this.invKey = key; patch.inv = snap; patch.notes = [...this.notes];
      patch.batteries = this.batteryCount; patch.bag = this.bag.list(); patch.gateCode = this.inv.has('code') ? this.codes.gate : null;
    }
    this.store.patchHud(patch);
  }

  // ---------------- end states ----------------
  die() {
    if (this.over) return;
    this.over = true; this.caughtT = 0;
    this.store.setPuzzle(null);
    if (this.store.backpackOpen) this.store.setBackpack(false);
    this.audio.siren(false);
    this.player.flashlight = false;
    if (this.settings.jumpscare) { this.audio.playCue('jumpscare'); this.store.setJumpscare(true); }
    SaveManager.recordDeath();
  }
  private updateCaught(dt: number) {
    this.caughtT += dt;
    const p = this.player, ai = this.ai;
    p.hidden = null;
    p.turnToward(ai.x, ai.z, dt, 14);
    p.pitch += (0.12 - p.pitch) * Math.min(1, dt * 6);
    p.eye += (EYE_STAND - 0.1 - p.eye) * Math.min(1, dt * 4);
    p.y = Math.max(0, p.y - dt * 4);
    const d = Math.hypot(ai.x - p.x, ai.z - p.z);
    if (d > 0.85) { const s = Math.min(5 * dt, d - 0.85) / d; ai.x += (p.x - ai.x) * s; ai.z += (p.z - ai.z) * s; }
    ai.yaw = Math.atan2(-(p.x - ai.x), -(p.z - ai.z));
    if (this.caughtT > (this.settings.jumpscare ? 4.6 : 0.7) && this.store.phase === 'playing') {
      this.store.setJumpscare(false);
      this.store.setPhase('gameover');
      releaseLock();
      this.audio.stopAll();
    }
  }
  private win() {
    if (this.won) return;
    this.won = true; this.over = true;
    const best = SaveManager.recordWin(Math.floor(this.time));
    this.store.setSummary({ time: Math.floor(this.time), items: this.inv.count(), detected: this.stats.detected, best });
    this.store.setPhase('win');
    releaseLock();
    this.audio.siren(false); this.audio.stopAll(); this.audio.success();
  }
  get caughtProgress() { return this.caughtT; }

  dispose() { this.audio.stopAll(); this.queue = []; }
}
