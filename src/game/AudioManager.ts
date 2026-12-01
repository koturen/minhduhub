// All sound is synthesised with the Web Audio API, so no external audio assets are needed.
type Wave = OscillatorType;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private droneGain: GainNode | null = null;
  private proxGain: GainNode | null = null;
  private proxPan: StereoPannerNode | null = null;
  private sirenNodes: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  volume = 0.8;

  init(volume: number) {
    this.volume = volume;
    if (this.ctx) { this.setVolume(volume); return; }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    } catch { this.ctx = null; return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = volume;
    this.master.connect(ctx.destination);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbient();
  }
  async resume() { try { await this.ctx?.resume(); } catch { /* ignore */ } }
  async suspend() { try { await this.ctx?.suspend(); } catch { /* ignore */ } }
  setVolume(v: number) { this.volume = v; if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  private tone(freq: number, dur: number, type: Wave = 'sine', gain = 0.2, delay = 0, slideTo?: number, dest?: AudioNode) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(dur: number, filter: BiquadFilterType, freq: number, gain: number, delay = 0, slideTo?: number, dest?: AudioNode, q = 1) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = filter; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.015, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest ?? this.master);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private panner(x: number, z: number): PannerNode | undefined {
    if (!this.ctx || !this.master) return undefined;
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
    p.refDistance = 2; p.rolloffFactor = 1.3; p.maxDistance = 60;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = 1.2; p.positionZ.value = z; } else p.setPosition(x, 1.2, z);
    p.connect(this.master);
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

  private startAmbient() {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0.05; this.droneGain.connect(this.master);
    for (const f of [47, 50.5]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(this.droneGain); o.start(); }
    const n = ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const ng = ctx.createGain(); ng.gain.value = 0.05;
    n.connect(lp); lp.connect(ng); ng.connect(this.master); n.start();
    // proximity hum (rises as Minh Đù gets close)
    const po = ctx.createOscillator(); po.type = 'sawtooth'; po.frequency.value = 58;
    const pf = ctx.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 240;
    this.proxGain = ctx.createGain(); this.proxGain.gain.value = 0;
    this.proxPan = ctx.createStereoPanner();
    po.connect(pf); pf.connect(this.proxGain); this.proxGain.connect(this.proxPan); this.proxPan.connect(this.master); po.start();
  }
  tension(level: number) { if (this.ctx && this.droneGain) this.droneGain.gain.setTargetAtTime(0.04 + level * 0.09, this.ctx.currentTime, 0.5); }
  proximity(level: number, pan: number) {
    if (!this.ctx || !this.proxGain || !this.proxPan) return;
    this.proxGain.gain.setTargetAtTime(level * 0.16, this.ctx.currentTime, 0.1);
    this.proxPan.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), this.ctx.currentTime, 0.1);
  }

  footstep(kind: 'walk' | 'run' | 'crouch') {
    const g = kind === 'run' ? 0.26 : kind === 'walk' ? 0.14 : 0.05;
    this.noise(0.09, 'lowpass', kind === 'run' ? 600 : 420, g);
  }
  monsterStep(x: number, z: number) {
    const p = this.panner(x, z);
    this.noise(0.18, 'lowpass', 220, 0.9, 0, undefined, p);
    this.tone(62, 0.16, 'sine', 0.6, 0, 40, p);
  }
  pickup() { this.tone(660, 0.12, 'triangle', 0.18); this.tone(990, 0.2, 'triangle', 0.18, 0.1); }
  /** Electric pulse discharge. */
  pulse() {
    this.noise(0.6, 'highpass', 1500, 0.35, 0, 7000);
    this.tone(1400, 0.5, 'sawtooth', 0.16, 0, 90);
    this.tone(70, 0.6, 'sine', 0.55, 0, 28);
    this.tone(2200, 0.12, 'square', 0.06, 0.05, 600);
  }
  pulseEnd() { this.tone(300, 0.5, 'sawtooth', 0.1, 0, 700); }
  click() { this.tone(1100, 0.04, 'square', 0.06); }
  error() { this.tone(150, 0.25, 'square', 0.12); this.tone(110, 0.25, 'square', 0.12, 0.12); }
  success() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.18, i * 0.12)); }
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
    if (!this.ctx || !this.master) return;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 2.5; bp.connect(this.master);
    const base = 150 + Math.random() * 40;
    for (let i = 0; i < 7; i++) this.tone(base + (i % 2) * 25, 0.13, 'sawtooth', 0.35, i * 0.19, base * 0.7, bp);
    this.tone(base * 0.5, 1.4, 'sawtooth', 0.12, 0, base * 0.35, bp);
  }
  thump() { this.tone(56, 0.14, 'sine', 0.55, 0, 40); this.tone(50, 0.14, 'sine', 0.4, 0.2, 36); }
  stinger() { this.tone(180, 0.7, 'sawtooth', 0.22, 0, 90); this.noise(0.5, 'highpass', 900, 0.25); }
  jumpscare() {
    this.noise(1.3, 'highpass', 700, 1);
    [220, 233, 440, 466].forEach((f) => this.tone(f, 1.2, 'sawtooth', 0.35, 0, f * 1.5));
    this.tone(40, 1.2, 'sine', 0.9, 0, 28);
  }
  ring() { for (let i = 0; i < 3; i++) { this.tone(1400, 0.12, 'sine', 0.12, i * 0.3); this.tone(1700, 0.12, 'sine', 0.12, i * 0.3 + 0.14); } }
  siren(on: boolean) {
    if (!this.ctx || !this.master) return;
    if (!on) {
      if (this.sirenNodes) { try { this.sirenNodes.osc.stop(); this.sirenNodes.lfo.stop(); } catch { /* already stopped */ } this.sirenNodes = null; }
      return;
    }
    if (this.sirenNodes) return;
    const osc = this.ctx.createOscillator(); osc.type = 'square'; osc.frequency.value = 760;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.9;
    const lg = this.ctx.createGain(); lg.gain.value = 170; lfo.connect(lg); lg.connect(osc.frequency);
    const gain = this.ctx.createGain(); gain.gain.value = 0.07;
    osc.connect(gain); gain.connect(this.master); osc.start(); lfo.start();
    this.sirenNodes = { osc, lfo, gain };
  }
  stopAll() {
    this.siren(false);
    this.proximity(0, 0);
    this.tension(0);
  }
  async dispose() { this.siren(false); try { await this.ctx?.close(); } catch { /* ignore */ } this.ctx = null; this.master = null; this.droneGain = null; this.proxGain = null; this.proxPan = null; }
}
