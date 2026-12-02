import { CUES, type CueId } from './audioConfig';
import type { ProximityState } from './Proximity';

type Wave = OscillatorType;
export interface Volumes { master: number; music: number; sfx: number }

interface Layer { gain: GainNode; src?: AudioBufferSourceNode; osc?: OscillatorNode[]; pan?: StereoPannerNode; target: number }
interface CueState { plays: number; last: number; busyUntil: number }

/**
 * Audio graph:  sources -> (sfx | music bus) -> master -> speakers.
 * Cues listed in audioConfig.ts load real files when present and fall back to built-in synthesis when not,
 * so a missing / broken file never crashes the game.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private droneGain: GainNode | null = null;
  private buffers = new Map<CueId, AudioBuffer>();
  private cueState = new Map<CueId, CueState>();
  private layers = new Map<CueId, Layer>();
  private sirenNodes: { osc: OscillatorNode; lfo: OscillatorNode } | null = null;
  private loading: Promise<void> | null = null;
  volumes: Volumes = { master: 0.8, music: 0.7, sfx: 0.9 };

  init(v: Volumes) {
    this.volumes = v;
    if (this.ctx) { this.setVolumes(v); return; }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    } catch { this.ctx = null; return; }
    const ctx = this.ctx;
    this.master = ctx.createGain(); this.master.gain.value = v.master; this.master.connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = v.sfx; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = v.music; this.music.connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Loads every configured audio file. Missing / undecodable files are skipped silently (synth fallback is used). */
  load(): Promise<void> {
    if (this.loading) return this.loading;
    const ctx = this.ctx;
    this.loading = (async () => {
      if (ctx) {
        await Promise.allSettled((Object.keys(CUES) as CueId[]).map(async (id) => {
          const file = CUES[id].file;
          if (!file) return;
          try {
            const res = await fetch(file);
            if (!res.ok) return;
            const buf = await ctx.decodeAudioData(await res.arrayBuffer());
            this.buffers.set(id, buf);
          } catch { /* fall back to synthesis */ }
        }));
        this.startLayers();
      }
    })();
    return this.loading;
  }
  hasFile(id: CueId) { return this.buffers.has(id); }

  async resume() { try { await this.ctx?.resume(); } catch { /* ignore */ } }
  async suspend() { try { await this.ctx?.suspend(); } catch { /* ignore */ } }
  setVolumes(v: Volumes) {
    this.volumes = v;
    if (!this.ctx || !this.master || !this.sfx || !this.music) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(v.sfx, t, 0.05);
    this.music.gain.setTargetAtTime(v.music, t, 0.05);
  }

  // ---------- low-level synthesis helpers ----------
  private tone(freq: number, dur: number, type: Wave = 'sine', gain = 0.2, delay = 0, slideTo?: number, dest?: AudioNode) {
    if (!this.ctx || !this.sfx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(dur: number, filter: BiquadFilterType, freq: number, gain: number, delay = 0, slideTo?: number, dest?: AudioNode, q = 1) {
    if (!this.ctx || !this.sfx || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.015, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest ?? this.sfx);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private panner(x: number, z: number): PannerNode | undefined {
    if (!this.ctx || !this.sfx) return undefined;
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = 2; p.rolloffFactor = 1.3; p.maxDistance = 60;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = 1.2; p.positionZ.value = z; } else p.setPosition(x, 1.2, z);
    p.connect(this.sfx);
    return p;
  }

  setListener(x: number, y: number, z: number, yaw: number) {
    if (!this.ctx) return;
    const l = this.ctx.listener; const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }

  // ---------- cue system (configurable files, trigger limits, fallbacks) ----------
  resetCues() { this.cueState.clear(); }

  /** Plays a one-shot cue honouring volume, delay, offset, cooldown, max plays and overlap rules. */
  playCue(id: CueId, volumeScale = 1): boolean {
    const cfg = CUES[id];
    if (!cfg || !this.ctx) return false;
    const now = performance.now();
    const st = this.cueState.get(id) ?? { plays: 0, last: -Infinity, busyUntil: 0 };
    if (cfg.maxPlays !== undefined && st.plays >= cfg.maxPlays) return false;
    if (cfg.cooldownMs !== undefined && now - st.last < cfg.cooldownMs) return false;
    if (cfg.allowOverlap === false && now < st.busyUntil) return false;
    const buf = this.buffers.get(id);
    let durMs = 800;
    if (buf) {
      const bus = cfg.group === 'music' ? this.music : this.sfx;
      if (!bus) return false;
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const rate = cfg.playbackRate ?? 1; src.playbackRate.value = rate;
      const g = this.ctx.createGain(); g.gain.value = cfg.volume * volumeScale;
      src.connect(g); g.connect(bus);
      const offset = Math.min(cfg.startOffsetSec ?? 0, Math.max(0, buf.duration - 0.05));
      const dur = Math.min(buf.duration - offset, cfg.maxDurationSec ?? Infinity);
      src.start(this.ctx.currentTime + (cfg.delayMs ?? 0) / 1000, offset, dur);
      durMs = (dur / rate) * 1000;
    } else {
      this.synthFallback(id, volumeScale * cfg.volume);
    }
    this.cueState.set(id, { plays: st.plays + 1, last: now, busyUntil: now + (cfg.delayMs ?? 0) + durMs });
    return true;
  }
  private synthFallback(id: CueId, vol: number) {
    if (id === 'jumpscare') this.jumpscareSynth(vol);
    else if (id === 'jump') this.jumpSynth(vol);
  }

  // ---------- looping layers driven by Minh Du's distance ----------
  private startLayers() {
    if (!this.ctx || !this.sfx || !this.noiseBuf || this.layers.size) return;
    const ctx = this.ctx;
    (['minhdu_approaching', 'minhdu_near'] as CueId[]).forEach((id) => {
      const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(this.sfx!);
      const buf = this.buffers.get(id);
      const layer: Layer = { gain, target: 0 };
      if (buf) {
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); src.start();
        layer.src = src;
      } else if (id === 'minhdu_approaching') {
        const pan = ctx.createStereoPanner(); pan.connect(gain); layer.pan = pan;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.connect(pan);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58; o.connect(lp); o.start();
        layer.osc = [o];
      } else {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 82;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
        const trem = ctx.createGain(); trem.gain.value = 0.5;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5; const lg = ctx.createGain(); lg.gain.value = 0.5;
        lfo.connect(lg); lg.connect(trem.gain);
        o.connect(lp); lp.connect(trem); trem.connect(gain); o.start(); lfo.start();
        layer.osc = [o, lfo];
      }
      this.layers.set(id, layer);
    });
  }

  /** Called every frame. Fades each loop in as Minh Du approaches and out (slowly) as he leaves. */
  updateProximity(p: ProximityState, pan: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (id: CueId, mult: number) => {
      const l = this.layers.get(id);
      if (!l) return;
      const target = CUES[id].volume * mult;
      l.gain.gain.setTargetAtTime(target, t, target > l.target ? 0.3 : 1.0); // quick rise, gradual fall
      l.target = target;
      l.src?.playbackRate.setTargetAtTime(p.audioRate, t, 0.3);
      l.osc?.[0]?.frequency.setTargetAtTime((id === 'minhdu_near' ? 82 : 58) * p.audioRate, t, 0.3);
      l.pan?.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), t, 0.1);
    };
    set('minhdu_approaching', p.audioApproaching);
    set('minhdu_near', p.audioNear);
  }

  // ---------- ambience / tension (music bus) ----------
  startAmbient() {
    if (!this.ctx || !this.music || !this.noiseBuf || this.droneGain) return;
    const ctx = this.ctx;
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0.05; this.droneGain.connect(this.music);
    const buf = this.buffers.get('ambient');
    if (buf) {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const g = ctx.createGain(); g.gain.value = CUES.ambient.volume; s.connect(g); g.connect(this.music); s.start();
    }
    for (const f of [47, 50.5]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(this.droneGain); o.start(); }
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const ng = ctx.createGain(); ng.gain.value = 0.05;
    n.connect(lp); lp.connect(ng); ng.connect(this.music); n.start();
  }
  tension(level: number) { if (this.ctx && this.droneGain) this.droneGain.gain.setTargetAtTime(0.04 + level * 0.09, this.ctx.currentTime, 0.5); }

  // ---------- built-in sound effects ----------
  footstep(kind: 'walk' | 'run' | 'crouch') {
    const g = kind === 'run' ? 0.26 : kind === 'walk' ? 0.14 : 0.05;
    this.noise(0.09, 'lowpass', kind === 'run' ? 600 : 420, g);
  }
  monsterStep(x: number, z: number) {
    const p = this.panner(x, z);
    this.noise(0.18, 'lowpass', 220, 0.9, 0, undefined, p);
    this.tone(62, 0.16, 'sine', 0.6, 0, 40, p);
  }
  private jumpSynth(vol: number) { this.noise(0.14, 'bandpass', 500, 0.1 * vol, 0, 1400, undefined, 2); this.tone(210, 0.16, 'sine', 0.08 * vol, 0, 320); }
  land(strength: number) { this.noise(0.14, 'lowpass', 300, 0.16 + 0.22 * strength); this.tone(70, 0.14, 'sine', 0.2 * strength, 0, 45); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.18); this.tone(990, 0.2, 'triangle', 0.18, 0.1); }
  /** Electric Pulse discharge. */
  pulse() {
    this.noise(0.6, 'highpass', 1500, 0.35, 0, 7000);
    this.tone(1400, 0.5, 'sawtooth', 0.16, 0, 90);
    this.tone(70, 0.6, 'sine', 0.55, 0, 28);
    this.tone(2200, 0.12, 'square', 0.06, 0.05, 600);
  }
  /** Minh Du wakes up after being paralysed. */
  pulseEnd() { this.tone(300, 0.5, 'sawtooth', 0.1, 0, 700); }
  click() { this.tone(1100, 0.04, 'square', 0.06); }
  open() { this.tone(300, 0.1, 'sine', 0.1, 0, 520); this.tone(520, 0.12, 'sine', 0.08, 0.06, 760); }
  close() { this.tone(520, 0.1, 'sine', 0.08, 0, 300); }
  error() { this.tone(150, 0.25, 'square', 0.12); this.tone(110, 0.25, 'square', 0.12, 0.12); }
  success() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.18, i * 0.12)); }
  recharge() { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.12, i * 0.07)); }
  door(x?: number, z?: number) {
    const p = x === undefined || z === undefined ? undefined : this.panner(x, z);
    this.noise(0.55, 'bandpass', 420, 0.22, 0, 120, p, 3);
    this.tone(90, 0.5, 'sawtooth', 0.04, 0, 150, p);
  }
  slam(x: number, z: number) {
    const p = this.panner(x, z);
    this.noise(0.3, 'lowpass', 320, 1, 0, undefined, p);
    this.tone(48, 0.35, 'sine', 0.8, 0, 30, p);
  }
  powerOn() { this.tone(50, 1.4, 'sawtooth', 0.1, 0, 220); this.noise(0.9, 'highpass', 1200, 0.1, 0.2); this.tone(880, 0.2, 'sine', 0.1, 1.2); }
  powerOff() { this.tone(220, 0.9, 'sawtooth', 0.1, 0, 40); }
  laugh() {
    if (!this.ctx || !this.sfx) return;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2.5; bp.connect(this.sfx);
    const base = 150 + Math.random() * 40;
    for (let i = 0; i < 7; i++) this.tone(base + (i % 2) * 25, 0.13, 'sawtooth', 0.35, i * 0.19, base * 0.7, bp);
    this.tone(base * 0.5, 1.4, 'sawtooth', 0.12, 0, base * 0.35, bp);
  }
  /** Heartbeat thump; strength 0..1 scales loudness with Minh Du's proximity. */
  thump(strength = 0.6) { this.tone(56, 0.14, 'sine', 0.2 + 0.4 * strength, 0, 40); this.tone(50, 0.14, 'sine', 0.15 + 0.3 * strength, 0.2, 36); }
  stinger() { this.tone(180, 0.7, 'sawtooth', 0.22, 0, 90); this.noise(0.5, 'highpass', 900, 0.25); }
  private jumpscareSynth(vol: number) {
    this.noise(1.3, 'highpass', 700, vol);
    [220, 233, 440, 466].forEach((f) => this.tone(f, 1.2, 'sawtooth', 0.35 * vol, 0, f * 1.5));
    this.tone(40, 1.2, 'sine', 0.9 * vol, 0, 28);
  }
  ring() { for (let i = 0; i < 3; i++) { this.tone(1400, 0.12, 'sine', 0.12, i * 0.3); this.tone(1700, 0.12, 'sine', 0.12, i * 0.3 + 0.14); } }
  siren(on: boolean) {
    if (!this.ctx || !this.sfx) return;
    if (!on) {
      if (this.sirenNodes) { try { this.sirenNodes.osc.stop(); this.sirenNodes.lfo.stop(); } catch { /* already stopped */ } this.sirenNodes = null; }
      return;
    }
    if (this.sirenNodes) return;
    const osc = this.ctx.createOscillator(); osc.type = 'square'; osc.frequency.value = 760;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.9;
    const lg = this.ctx.createGain(); lg.gain.value = 170; lfo.connect(lg); lg.connect(osc.frequency);
    const gain = this.ctx.createGain(); gain.gain.value = 0.07;
    osc.connect(gain); gain.connect(this.sfx); osc.start(); lfo.start();
    this.sirenNodes = { osc, lfo };
  }
  stopAll() {
    this.siren(false);
    this.updateProximity({ audioApproaching: 0, audioNear: 0, audioRate: 1 } as ProximityState, 0);
    this.tension(0);
  }
  async dispose() {
    this.siren(false);
    try { await this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = this.master = this.sfx = this.music = this.droneGain = null;
    this.layers.clear(); this.buffers.clear(); this.cueState.clear(); this.loading = null;
  }
}
