import { Backpack } from './Backpack';
import { GAME_CONFIG } from './config';
import { clamp, EYE_STAND, toWorld } from './constants';
import { AudioManager } from './AudioManager';
import { EventManager } from './EventManager';
import { InventorySystem, ITEM_LABEL, type ItemId } from './InventorySystem';
import { input } from './input';
import { getItemDef, SPOT_VISUAL, type ModelKind } from './items';
import { ItemManager, type SpotItem } from './ItemManager';
import { MapManager, type Door, type Furniture } from './MapManager';
import { EXIT_Y, KINDS, PLAYER_START } from './mapData';
import { MinhDuAI } from './MinhDuAI';
import { PlayerController } from './PlayerController';
import { PulseSystem } from './PulseSystem';
import { SaveManager, type Settings } from './SaveManager';
import { useGameStore } from './store';
import { WorldItems } from './WorldItems';

export type TargetKind = 'door' | 'gate' | 'item' | 'hide' | 'board' | 'drawer' | 'bookdesk' | 'terminal' | 'fusebox';
export interface Target { kind: TargetKind; x: number; z: number; prompt: string; door?: Door; fur?: Furniture; spot?: string; item?: SpotItem; /** uid of a loose world item */ wid?: string }
export interface PickupFx { model: ModelKind; color: number; x: number; y: number; z: number }

const releaseLock = () => { if (typeof document !== 'undefined') document.exitPointerLock?.(); };

export const RIDDLES = [
  { q: 'Có 3 quả táo trên bàn. Bạn lấy đi 2 quả. Bạn đang có bao nhiêu quả táo?', a: ['1 quả', '2 quả', '3 quả', '5 quả'], ok: 1 },
  { q: 'Cái gì càng lấy đi càng lớn?', a: ['Cái bóng', 'Cái hố', 'Tiền lương', 'Bài tập về nhà'], ok: 1 },
  { q: 'Minh Đù đang đuổi theo bạn. Cách an toàn nhất là gì?', a: ['Đứng lại thương lượng', 'Ngồi xuống khóc', 'Trốn vào tủ khi hắn mất dấu', 'Hét thật to'], ok: 2 },
];

export class GameEngine {
  readonly map = new MapManager();
  readonly items = new ItemManager(this.map);
  readonly inv = new InventorySystem();
  readonly ai = new MinhDuAI();
  readonly player = new PlayerController(toWorld(PLAYER_START[0]), toWorld(PLAYER_START[1]), 0);
  readonly bag = new Backpack();
  readonly pulse = new PulseSystem();
  readonly world = new WorldItems(this.map, this.player.x, this.player.z, this.map.furniture.filter((f) => f.spot).map((f) => ({ x: f.wx, z: f.wz })));
  /** Pickup visual effects waiting to be played by the 3D scene. */
  pickupFx: PickupFx[] = [];
  private events = new EventManager();

  time = 0; chapter: 1 | 2 | 3 = 1;
  power = false; blackout = 0; hallDark = 0;
  gateOpen = false; over = false; won = false;
  stats = { detected: 0 };
  codes = { drawer: String(100 + Math.floor(Math.random() * 900)), gate: String(1000 + Math.floor(Math.random() * 9000)) };
  riddleIdx = Math.floor(Math.random() * RIDDLES.length);
  private notes: string[] = [];
  private queue: { t: number; fn: () => void }[] = [];
  private hudT = 0; private exploreT = 0; private heartT = 0; private caughtT = 0; private riddleLock = 0;
  private invKey = '';

  constructor(readonly audio: AudioManager) {
    this.ai.bind(this);
    this.map.markExplored(this.player.x, this.player.z, 4);
    if (GAME_CONFIG.flashlight.startsOwned) this.bag.add('flashlight');
  }

  get settings(): Settings { return useGameStore.getState().settings; }
  private get store() { return useGameStore.getState(); }
  say(text: string) { this.store.toast(text); }
  later(sec: number, fn: () => void) { this.queue.push({ t: this.time + sec, fn }); }

  begin() {
    input.reset();
    this.store.resetHud();
    this.banner('CHAPTER 1 – THE SCHOOL', 'Bạn tỉnh dậy trong một lớp học bỏ hoang. Có ai đó đang đi tuần...');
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
    const controls = this.store.puzzle === null;

    this.player.update(dt, this, controls);
    if (controls && input.consume('KeyE')) this.interact();
    if (controls) this.gadgetInput(); else input.consume(GAME_CONFIG.controls.pulse); // never queue a click while a puzzle is open
    this.pulse.update(dt);
    if (controls && input.consume('KeyM')) this.store.setSettings({ minimap: !this.settings.minimap });

    for (const d of this.map.doors) d.anim += ((d.open ? 1 : 0) - d.anim) * Math.min(1, dt * 6);
    this.ai.update(dt, this);
    if (this.over) return;
    this.events.update(dt, this);
    if (this.blackout > 0) { this.blackout -= dt; if (this.blackout <= 0) { this.say('Điện đã trở lại.'); this.audio.powerOn(); } }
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
    const p = this.player, ai = this.ai;
    this.audio.setListener(p.x, p.camY, p.z, p.yaw);
    const quiet = ai.state === 'idle' || ai.state === 'disabled';
    const close = quiet ? 0 : clamp(1 - ai.dist / 16, 0, 1);
    const a = Math.atan2(-(ai.x - p.x), -(ai.z - p.z)) - p.yaw;
    this.audio.proximity(close * close, -Math.sin(a));
    this.audio.tension(ai.state === 'chase' ? 1 : ai.hunted === 1 ? 0.5 : this.chapter === 3 ? 0.4 : 0.1);
    this.heartT -= dt;
    if (this.heartT <= 0 && (ai.state === 'chase' || (ai.dist < 8 && !quiet))) { this.audio.thump(); this.heartT = ai.state === 'chase' ? 0.55 : 0.9; }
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
    if (p.hidden) return { kind: 'hide', x: p.x, z: p.z, prompt: '[E] Ra khỏi chỗ trốn' };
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
      if (d.gate) consider({ kind: 'gate', x, z, door: d, prompt: this.gateOpen ? 'Cổng đã mở – CHẠY ĐI!' : '[E] Bảng điều khiển cổng thoát hiểm' }, 3.4);
      else consider({ kind: 'door', x, z, door: d, prompt: d.locked ? this.lockedPrompt(d) : d.open ? '[E] Đóng cửa' : '[E] Mở cửa' }, 2.6);
    }
    for (const f of this.map.furniture) {
      const base = { x: f.wx + (f.wall === 'e' ? 0.9 : f.wall === 'w' ? -0.9 : 0), z: f.wz + (f.wall === 'n' ? -0.9 : f.wall === 's' ? 0.9 : 0), fur: f };
      if (f.interact === 'hide') consider({ ...base, kind: 'hide', prompt: '[E] Trốn vào đây' }, 3.0);
      else if (f.interact === 'board') consider({ ...base, kind: 'board', prompt: '[E] Đọc bảng đen' }, 3.2);
      else if (f.interact === 'drawer' && !this.inv.has('idcard')) consider({ ...base, kind: 'drawer', prompt: '[E] Mở tủ hồ sơ' }, 3.0);
      else if (f.interact === 'bookdesk' && !this.inv.has('key1')) consider({ ...base, kind: 'bookdesk', prompt: '[E] Xem cuốn sách trên bàn thủ thư' }, 3.2);
      else if (f.interact === 'terminal' && !this.inv.has('code')) consider({ ...base, kind: 'terminal', prompt: '[E] Dùng máy tính' }, 3.0);
      else if (f.interact === 'fusebox' && !this.power) consider({ ...base, kind: 'fusebox', prompt: '[E] Hộp cầu chì' }, 3.0);
      if (f.spot) {
        const it = this.items.itemAt(f.spot);
        if (it) consider({ x: f.wx, z: f.wz, fur: f, kind: 'item', spot: f.spot, item: it, prompt: `[E] Nhặt ${it === 'battery' ? 'Pin' : ITEM_LABEL[it as ItemId]}` }, 3.0);
      }
    }
    for (const w of this.world.items) {
      if (!this.map.hasLOS(p.x, p.z, w.x, w.z)) continue;
      const name = getItemDef(w.type)?.name ?? w.type;
      consider({ kind: 'item', x: w.x, z: w.z, wid: w.uid, prompt: this.bag.canAdd(w.type) ? `[E] Nhặt ${name}` : `Ba lô đầy – không thể nhặt ${name}` }, 2.6);
    }
    return best;
  }

  private lockedPrompt(d: Door): string {
    if (!d.keyId) return '[E] Cửa bị khóa';
    const name = getItemDef(d.keyId)?.name ?? 'chìa khóa';
    return this.bag.has(d.keyId) ? `[E] Mở khóa bằng ${name}` : `[E] Cửa khóa – cần ${name}`;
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
          else { this.say(`Cửa bị khóa. Cần ${getItemDef(d.keyId)?.name ?? 'chìa khóa'}.`); this.audio.error(); return; }
        } else if (d.locked) {
          if (this.inv.has('idcard')) { d.locked = false; this.say('Bạn quẹt thẻ học sinh. Cửa đã mở khóa.'); this.audio.success(); }
          else { this.say('Cửa bị khóa. Cần thẻ học sinh.'); this.audio.error(); return; }
        }
        this.setDoor(d, !d.open, 'player');
        break;
      }
      case 'gate': if (this.gateOpen) this.say('Chạy ra ngoài đi!'); else this.openPuzzle('gate'); break;
      case 'item': this.pickUp(t); break;
      case 'hide': {
        if (this.ai.state === 'chase' && this.ai.sees && this.ai.dist < 16) { this.say('Không thể trốn – hắn đang nhìn thấy bạn!'); this.audio.error(); return; }
        p.enterHide(t.fur!, this); this.audio.door(); this.say('Bạn nín thở trong chỗ trốn. Nhấn E để ra.');
        break;
      }
      case 'board':
        this.addNote(`Mật khẩu tủ giáo viên: ${this.codes.drawer}`);
        this.openPuzzle('board');
        break;
      case 'drawer': this.openPuzzle('drawer'); break;
      case 'bookdesk': this.openPuzzle('riddle'); break;
      case 'terminal':
        if (!this.power || this.blackout > 0) { this.say('Máy tính không có điện.'); this.audio.error(); return; }
        if (!this.inv.has('idcard')) { this.say('Cần thẻ học sinh để đăng nhập.'); this.audio.error(); return; }
        this.openPuzzle('terminal');
        break;
      case 'fusebox':
        if (this.inv.held('fuse')) {
          this.inv.use('fuse'); this.power = true; this.audio.powerOn();
          this.say('Điện đã được khôi phục! Cả trường sáng đèn... và Minh Đù nghe thấy.');
          this.later(1.5, () => this.ai.investigate(t.x, t.z));
          this.updateChapter();
        } else { this.say('Hộp cầu chì bị trống. Cần tìm một cầu chì.'); this.audio.error(); }
        break;
    }
  }

  private unlockWithKey(keyId: string) {
    for (const d of this.map.doors) if (d.keyId === keyId) d.locked = false;
    this.bag.remove(keyId);
    this.say(`Đã dùng ${getItemDef(keyId)?.name ?? 'chìa khóa'}. Cửa đã mở khóa.`);
    this.audio.success(); this.pushHud(true);
  }

  private playPickup(model: ModelKind, color: number, x: number, y: number, z: number) {
    this.pickupFx.push({ model, color, x, y, z });
    if (this.pickupFx.length > 12) this.pickupFx.shift();
    this.audio.pickup(); this.player.bumpNoise(15);
  }

  /** Picks up a loose world item into the Backpack (or loads energy straight into the device). */
  private pickWorld(t: Target) {
    const w = this.world.at(t.wid!);
    const def = w && getItemDef(w.type);
    if (!w || !def) return;
    const fx = () => this.playPickup(def.model, def.color, w.x, w.y + 0.3, w.z);
    if (w.type === 'energy_cell' && this.pulse.addCharge()) {
      this.world.take(w.uid); fx();
      this.say(`Đã nhặt: ${def.name} – thiết bị ${this.pulse.charges}/${this.pulse.max}`); this.pushHud(true); return;
    }
    if (!this.bag.canAdd(w.type)) { this.say(`Ba lô đầy – không thể nhặt ${def.name}.`); this.audio.error(); return; }
    this.world.take(w.uid); this.bag.add(w.type); fx();
    if (w.type === 'pulse_device') this.pulse.grant();
    if (def.category === 'note') this.say(def.text?.() ?? def.name);
    else this.say(`Đã nhặt: ${def.name}`);
    this.pushHud(true);
  }

  // ---------------- flashlight / pulse helpers ----------------
  /** Puts a stored battery into the flashlight. */
  reloadFlashlight(): boolean {
    const p = this.player;
    if (!this.bag.has('battery') || p.battery >= 100) return false;
    this.bag.remove('battery');
    p.battery = Math.min(100, p.battery + GAME_CONFIG.flashlight.batteryRestore);
    this.audio.click(); this.pushHud(true);
    return true;
  }
  onFlashlightDead() {
    if (GAME_CONFIG.flashlight.autoSwapBattery && this.reloadFlashlight()) { this.player.flashlight = true; this.say('Đèn pin tắt – đã thay pin mới.'); return; }
    this.say('Đèn pin hết pin!'); this.audio.error();
  }
  usePulse() { if (this.pulse.activate(this)) this.pushHud(true); }
  private reloadKey() {
    if (this.pulse.owned && this.pulse.charges < this.pulse.max && this.bag.has('energy_cell')) {
      this.bag.remove('energy_cell'); this.pulse.addCharge(); this.audio.click();
      this.say(`Đã nạp Pin năng lượng: ${this.pulse.charges}/${this.pulse.max}`); this.pushHud(true); return;
    }
    if (this.bag.has('flashlight') && this.reloadFlashlight()) { this.say(`Đã thay pin đèn pin: ${Math.round(this.player.battery)}%`); return; }
    this.say('Không có gì để nạp.'); this.audio.error();
  }
  private gadgetInput() {
    const c = GAME_CONFIG.controls;
    // The click is always drained; it only fires the pulse when the Backpack panel is closed.
    if (input.consume(c.pulse) && !this.store.backpackOpen) this.usePulse();
    if (input.consume(c.reload)) this.reloadKey();
    if (input.consume(c.backpack)) this.store.toggleBackpack();
  }
  refreshHud() { this.pushHud(true); }

  private pickUp(t: Target) {
    if (t.wid) { this.pickWorld(t); return; }
    const spotItem = this.items.itemAt(t.spot!);
    if (spotItem === 'battery' && !this.bag.canAdd('battery')) { this.say('Ba lô đầy – không thể nhặt Pin.'); this.audio.error(); return; }
    const item = this.items.collect(t.spot!);
    if (!item) return;
    const v = SPOT_VISUAL[item];
    this.playPickup(v.model, v.color, t.x, (t.fur ? KINDS[t.fur.kind].h : 1) + 0.4, t.z);
    if (item === 'battery') { this.bag.add('battery'); this.say('Đã nhặt: Pin (nhấn R để thay vào đèn pin)'); this.pushHud(true); return; }
    this.inv.add(item);
    this.say(`Đã nhặt: ${ITEM_LABEL[item]}`);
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
      this.inv.add('idcard'); this.audio.success(); this.say('Ngăn kéo mở ra: bạn lấy được Thẻ học sinh!');
      this.closePuzzle(); this.updateChapter(); return true;
    }
    this.audio.error(); this.player.bumpNoise(45); this.say('Sai mật khẩu! Ngăn kéo kêu rầm rầm...');
    this.ai.hear(this, this.player.x, this.player.z, 45);
    return false;
  }
  answerRiddle(i: number): boolean {
    if (this.riddleLock > 0) return false;
    if (i === RIDDLES[this.riddleIdx].ok) {
      this.inv.add('key1'); this.audio.success(); this.say('Cuốn sách mở ra: một Mảnh chìa khóa rơi ra!');
      this.closePuzzle(); this.updateChapter(); return true;
    }
    this.riddleLock = 3; this.audio.error(); this.player.bumpNoise(55); this.say('Sai rồi! Tiếng động vang khắp thư viện...');
    this.ai.hear(this, this.player.x, this.player.z, 55);
    return false;
  }
  confirmTerminal() {
    this.inv.add('code'); this.addNote(`Mật mã cổng chính: ${this.codes.gate}`);
    this.audio.success(); this.say('Bạn đã ghi nhớ mật mã cổng chính.');
    this.closePuzzle(); this.updateChapter();
  }
  /** Returns an error message, or null on success. */
  tryGate(code: string): string | null {
    if (this.inv.keys() < 3) return `Thiếu mảnh chìa khóa (${this.inv.keys()}/3).`;
    if (!this.power) return 'Cổng điện tử chưa có nguồn. Hãy lắp cầu chì.';
    if (!this.inv.has('phone')) return 'Chưa có điện thoại để gọi cứu hộ.';
    if (code !== this.codes.gate) { this.audio.error(); this.player.bumpNoise(50); this.ai.hear(this, this.player.x, this.player.z, 50); return 'Sai mật mã!'; }
    this.gateOpen = true;
    const gate = this.map.doors.find((d) => d.gate)!;
    gate.locked = false; this.setDoor(gate, true, 'player');
    (['key1', 'key2', 'key3'] as ItemId[]).forEach((k) => this.inv.use(k));
    this.audio.ring(); this.audio.siren(true);
    this.later(14, () => this.audio.siren(false));
    this.say('Cuộc gọi cứu hộ đã được gửi! Cổng đang mở – CHẠY RA NGOÀI!');
    this.ai.alertTo(this.player.x, this.player.z);
    this.closePuzzle(); this.updateChapter();
    return null;
  }

  // ---------------- chapters / objective ----------------
  private updateChapter() {
    const next: 1 | 2 | 3 = this.inv.complete() ? 3 : this.inv.get('fuse') === 'used' ? 2 : 1;
    if (next > this.chapter) {
      this.chapter = next;
      if (next === 2) this.banner('CHAPTER 2 – HE\'S COMING', 'Điện đã có. Minh Đù không còn đi tuần nữa – hắn đang săn bạn.');
      if (next === 3) { this.banner('CHAPTER 3 – THE FINAL ESCAPE', 'Bạn đã có đủ đồ. Mở cổng chính ở Sảnh và chạy thoát!'); this.ai.aggro = true; }
    }
  }
  objective(): string {
    const i = this.inv;
    if (this.gateOpen) return 'CHẠY RA CỔNG THOÁT HIỂM!';
    if (i.get('fuse') !== 'used') return i.held('fuse') ? 'Lắp cầu chì vào hộp điện ở Sảnh chính.' : 'Tìm cầu chì điện để khôi phục nguồn.';
    if (!i.has('idcard')) return 'Tìm mật khẩu và mở tủ hồ sơ ở phòng giáo viên.';
    if (i.keys() < 3) return `Gom đủ 3 mảnh chìa khóa (${i.keys()}/3).`;
    if (!i.has('code')) return 'Dùng máy tính ở phòng máy để lấy mật mã cổng.';
    if (!i.has('phone')) return 'Tìm điện thoại trong phòng bảo vệ.';
    return 'Mở cổng chính ở Sảnh chính.';
  }

  // ---------------- HUD ----------------
  private pushHud(force: boolean) {
    const p = this.player;
    const snap = this.inv.snapshot();
    const key = JSON.stringify(snap) + this.notes.length + '|' + this.bag.signature();
    const t = this.store.puzzle ? null : this.findTarget();
    const patch: Parameters<typeof this.store.patchHud>[0] = {
      stamina: Math.round(p.stamina), battery: Math.round(p.battery), noise: Math.round(p.noise),
      flashlight: p.flashlight, hunted: this.ai.hunted, chapter: this.chapter, objective: this.objective(),
      prompt: t ? t.prompt : null, power: this.power && this.blackout <= 0, hidden: Boolean(p.hidden), crouch: p.crouching,
      room: this.map.roomName(this.map.roomAtWorld(p.x, p.z)), time: Math.floor(this.time),
      hasFlashlight: this.bag.has('flashlight'), aiDisabled: this.ai.isDisabled ? Math.ceil(this.ai.disabledT) : 0,
      pulse: { owned: this.pulse.owned, charges: this.pulse.charges, max: this.pulse.max, ready: this.pulse.ready, cd: this.pulse.cooldown, anim: this.pulse.useAnim, cells: this.bag.count('energy_cell') },
    };
    if (force || key !== this.invKey) { this.invKey = key; patch.inv = snap; patch.notes = [...this.notes]; patch.bag = this.bag.list(); }
    this.store.patchHud(patch);
  }

  // ---------------- end states ----------------
  die() {
    if (this.over) return;
    this.over = true; this.caughtT = 0;
    this.store.setPuzzle(null);
    this.audio.siren(false);
    this.player.flashlight = false;
    if (this.settings.jumpscare) { this.audio.jumpscare(); this.store.setJumpscare(true); }
    SaveManager.recordDeath();
  }
  private updateCaught(dt: number) {
    this.caughtT += dt;
    const p = this.player, ai = this.ai;
    p.hidden = null;
    p.turnToward(ai.x, ai.z, dt, 14);
    p.pitch += (0.12 - p.pitch) * Math.min(1, dt * 6);
    p.eye += (EYE_STAND - 0.1 - p.eye) * Math.min(1, dt * 4);
    const d = Math.hypot(ai.x - p.x, ai.z - p.z);
    if (d > 0.85) { const s = Math.min(5 * dt, d - 0.85) / d; ai.x += (p.x - ai.x) * s; ai.z += (p.z - ai.z) * s; }
    ai.yaw = Math.atan2(-(p.x - ai.x), -(p.z - ai.z));
    if (this.caughtT > (this.settings.jumpscare ? 1.6 : 0.7) && this.store.phase === 'playing') {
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
