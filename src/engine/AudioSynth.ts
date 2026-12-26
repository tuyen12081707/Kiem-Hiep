import type { MusicMode } from '../core/types';
import type { Settings } from './SaveStore';

export type Sfx =
  | 'slash' | 'slashHeavy' | 'parry' | 'block' | 'hit' | 'hitHeavy' | 'hurt' | 'wave' | 'dash' | 'dodge' | 'summon' | 'swordFall' | 'thunder' | 'step'
  | 'jump' | 'land' | 'pickup' | 'upgrade' | 'breakthrough' | 'ui' | 'danger' | 'roar' | 'death' | 'bow' | 'stealth' | 'execute' | 'guardBreak' | 'drink'
  | 'portal' | 'gong' | 'slam' | 'deny';

/** Tiếng thu thật, giấy phép CC0, nguồn ghi ở assets/sounds/NGUON.md. Chưa tải xong thì dùng tiếng tổng hợp. */
const FILES = import.meta.glob('../assets/sounds/*.mp3', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
type Take = { buf: AudioBuffer; from: number };
/** Tên bộ tiếng, độ to, và phần tiếng tổng hợp giữ lại làm nền. */
const REAL: Partial<Record<Sfx, { set: string; gain: number; under: number; rate?: number }>> = {
  slash: { set: 'swing', gain: 0.62, under: 0.35 }, slashHeavy: { set: 'swingbig', gain: 0.8, under: 0.5 },
  parry: { set: 'clash', gain: 1, under: 0.45 }, block: { set: 'block', gain: 0.75, under: 0.35 },
  hit: { set: 'hit', gain: 0.8, under: 0.6 }, hitHeavy: { set: 'hitbig', gain: 1, under: 0.7 }, hurt: { set: 'hit', gain: 0.6, under: 0.6, rate: 0.8 },
  execute: { set: 'swingbig', gain: 0.9, under: 0.8, rate: 0.85 }, guardBreak: { set: 'clash', gain: 0.9, under: 0.7, rate: 0.72 }, slam: { set: 'slam', gain: 0.8, under: 0.8 },
};

interface Score {
  bpm: number;
  /** Các bậc ngũ cung tính bằng nửa cung so với chủ âm. */
  scale: number[];
  root: number;
  pluck: number; flute: number; drum: number; drone: number; saw: number;
  phrase: number;
}
const GONG = [0, 2, 4, 7, 9], YU = [0, 3, 5, 7, 10], INSEN = [0, 1, 5, 7, 8];
const SCORES: Record<Exclude<MusicMode, 'silent'>, Score> = {
  title: { bpm: 58, scale: GONG, root: 50, pluck: 0.5, flute: 0.55, drum: 0, drone: 0.5, saw: 0, phrase: 32 },
  explore: { bpm: 66, scale: GONG, root: 50, pluck: 0.42, flute: 0.4, drum: 0, drone: 0.4, saw: 0, phrase: 32 },
  combat: { bpm: 112, scale: YU, root: 50, pluck: 0.72, flute: 0.22, drum: 0.75, drone: 0.4, saw: 0.15, phrase: 16 },
  boss: { bpm: 132, scale: YU, root: 48, pluck: 0.82, flute: 0.25, drum: 1, drone: 0.55, saw: 0.4, phrase: 16 },
  boss2: { bpm: 152, scale: INSEN, root: 48, pluck: 0.9, flute: 0.3, drum: 1.2, drone: 0.7, saw: 0.6, phrase: 16 },
  victory: { bpm: 76, scale: GONG, root: 55, pluck: 0.7, flute: 0.7, drum: 0.2, drone: 0.5, saw: 0, phrase: 32 },
};
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Bộ tổng hợp âm thanh cổ phong: đàn tranh (Karplus-Strong), sáo, trống trận, gió và toàn bộ hiệu ứng, không dùng file nào. */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private wet!: GainNode;
  private noise!: AudioBuffer;
  private windGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private droneNodes: { osc: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private readonly plucks = new Map<number, AudioBuffer>();
  private readonly lastPlayed = new Map<Sfx, number>();
  private mode: MusicMode = 'silent';
  private score: Score | null = null;
  private step = 0;
  private nextTime = 0;
  private degree = 5;
  private motif: number[] = [];
  private timer = 0;
  private vol = { master: 0.8, music: 0.6, sfx: 0.9 };
  private ducked = false;
  readonly analyserData = new Float32Array(2048);
  private analyser!: AnalyserNode;

  /** Phải gọi từ một thao tác của người dùng (click/phím) theo chính sách autoplay của trình duyệt. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume(); return; }
    let ctx: AudioContext;
    try { ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    this.master = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);
    this.music.connect(this.master);
    this.sfx.connect(this.master);
    this.noise = this.makeNoise(ctx, 2);
    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(ctx, 2.8);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    this.wet.connect(conv).connect(this.master);
    this.startWind(ctx);
    this.startDrone(ctx);
    this.applyVolume();
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 40);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend(); else void ctx.resume();
    });
    const m = this.mode;
    this.mode = 'silent';
    this.setMode(m);
    void this.loadReal();
  }
  private readonly takes = new Map<string, Take[]>();
  private loading = false;
  private lastTake = -1;
  /** Tải tiếng thật sau màn hình chính, lỗi mạng thì vẫn còn tiếng tổng hợp. */
  async loadReal(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.loading) return;
    this.loading = true;
    await Promise.all(Object.entries(FILES).map(async ([path, url]) => {
      try {
        const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()), d = buf.getChannelData(0), set = path.slice(path.lastIndexOf('/') + 1).split('_')[0];
        // MP3 chèn một đoạn lặng ở đầu: bỏ qua để tiếng khớp với hình
        let i = 0;
        while (i < d.length && Math.abs(d[i]) < 0.02) i++;
        this.takes.set(set, [...(this.takes.get(set) ?? []), { buf, from: Math.max(0, i / buf.sampleRate - 0.003) }]);
      } catch { /* thiếu một tiếng thì dùng tiếng tổng hợp */ }
    }));
  }
  /** Đang có bao nhiêu tiếng thật, để kiểm thử. */
  get real(): number { return [...this.takes.values()].reduce((n, l) => n + l.length, 0); }
  private sample(name: Sfx, vol: number): number {
    const r = REAL[name], list = r && this.takes.get(r.set), ctx = this.ctx;
    if (!r || !list?.length || !ctx) return vol;
    let i = Math.floor(Math.random() * list.length);
    if (i === this.lastTake && list.length > 1) i = (i + 1) % list.length;
    this.lastTake = i;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = list[i].buf; src.playbackRate.value = (r.rate ?? 1) * (0.94 + Math.random() * 0.12); g.gain.value = r.gain * vol;
    src.connect(g).connect(this.sfx);
    src.start(0, list[i].from);
    return vol * r.under;
  }
  dispose(): void { window.clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; }
  get running(): boolean { return this.ctx?.state === 'running'; }
  get currentMode(): MusicMode { return this.mode; }
  /** Mức RMS đầu ra, dùng để kiểm thử tự động. */
  level(): number {
    if (!this.ctx) return 0;
    this.analyser.getFloatTimeDomainData(this.analyserData);
    let s = 0;
    for (const v of this.analyserData) s += v * v;
    return Math.sqrt(s / this.analyserData.length);
  }

  setVolumes(s: Pick<Settings, 'master' | 'music' | 'sfx'>): void { this.vol = { master: s.master, music: s.music, sfx: s.sfx }; this.applyVolume(); }
  /** Hạ nhạc khi tạm dừng hoặc mở bảng tu luyện. */
  duck(on: boolean): void { this.ducked = on; this.applyVolume(); }
  private applyVolume(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.62 * (this.ducked ? 0.35 : 1), t, 0.15);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
  }

  setMode(m: MusicMode): void {
    if (m === this.mode) return;
    this.mode = m;
    this.score = m === 'silent' ? null : SCORES[m];
    this.step = 0;
    this.motif = [];
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.nextTime = Math.max(this.nextTime, t + 0.06);
    if (this.droneNodes) {
      const s = this.score;
      this.droneNodes.gain.gain.setTargetAtTime(s ? s.drone * 0.085 : 0, t, 0.8);
      this.droneNodes.filter.frequency.setTargetAtTime(m === 'boss2' ? 620 : m === 'boss' ? 420 : 260, t, 0.8);
      if (s) this.droneNodes.osc.forEach((o, i) => o.frequency.setTargetAtTime(hz(s.root - 12 + [0, 7, 12][i]) * (1 + i * 0.0016), t, 0.25));
    }
  }
  setWind(strength: number): void {
    if (this.ctx) this.windGain.gain.setTargetAtTime(strength * 0.075, this.ctx.currentTime, 1.2);
  }

  // ───────────── Nguồn âm cơ bản ─────────────
  private makeNoise(ctx: BaseAudioContext, sec: number): AudioBuffer {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  private makeImpulse(ctx: BaseAudioContext, sec: number): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.6 * t);
        d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1) * 0.5;
      }
    }
    return b;
  }
  private startWind(ctx: AudioContext): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 1.1;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    for (const [f, d] of [[0.07, 210], [0.19, 110]]) {
      const lfo = ctx.createOscillator(), g = ctx.createGain();
      lfo.frequency.value = f; g.gain.value = d;
      lfo.connect(g).connect(this.windFilter.frequency);
      lfo.start();
    }
    src.connect(this.windFilter).connect(this.windGain).connect(this.sfx);
    src.start();
  }
  private startDrone(ctx: AudioContext): void {
    const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    gain.gain.value = 0;
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const osc = [0, 1, 2].map(() => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 73; o.connect(filter); o.start(); return o; });
    filter.connect(gain).connect(this.music);
    this.droneNodes = { osc, gain, filter };
  }
  /** Dây đàn tranh bằng thuật toán Karplus-Strong. */
  private pluckBuffer(midi: number): AudioBuffer {
    let b = this.plucks.get(midi);
    if (b || !this.ctx) return b as AudioBuffer;
    const sr = this.ctx.sampleRate, f = hz(midi), period = sr / f, n = Math.floor(sr * 2.4), N = Math.floor(period), frac = period - N;
    b = this.ctx.createBuffer(1, n, sr);
    const d = b.getChannelData(0), ring = new Float32Array(N + 1);
    let lp = 0;
    for (let i = 0; i <= N; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.62; ring[i] = lp; }
    const decay = 0.9965 - Math.max(0, midi - 60) * 0.00005;
    let p = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[p], c = ring[(p + 1) % (N + 1)], cur = a + (c - a) * (1 - frac);
      ring[p] = (cur * 0.62 + prev * 0.38) * decay;
      prev = cur;
      p = (p + 1) % (N + 1);
      d[i] = cur * Math.min(1, (n - i) / 3000);
    }
    this.plucks.set(midi, b);
    return b;
  }
  private pluck(t: number, midi: number, vel: number, bend = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    s.buffer = this.pluckBuffer(midi);
    if (bend) { s.playbackRate.setValueAtTime(2 ** (-bend / 12), t); s.playbackRate.linearRampToValueAtTime(1, t + 0.13); }
    g.gain.value = vel * 0.75;
    pan.pan.value = Math.max(-0.6, Math.min(0.6, (midi - 66) / 26));
    s.connect(g).connect(pan).connect(this.music);
    pan.connect(this.wet);
    s.start(t);
  }
  private flute(t: number, midi: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = hz(midi), g = ctx.createGain(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
    o.type = 'sine'; o2.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.965, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    o2.frequency.value = f * 2; g2.gain.value = 0.13;
    vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.011, t + dur * 0.6);
    vib.connect(vg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * 0.17, t + 0.09); g.gain.setValueAtTime(vel * 0.16, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    const br = ctx.createBufferSource(), bf = ctx.createBiquadFilter(), bg = ctx.createGain();
    br.buffer = this.noise; br.loop = true; bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 2; bg.gain.value = 0.16;
    br.connect(bf).connect(bg).connect(g);
    o.connect(g); o2.connect(g2).connect(g);
    g.connect(this.music); g.connect(this.wet);
    for (const n of [o, o2, vib, br]) { n.start(t); n.stop(t + dur + 0.05); }
  }
  private drum(t: number, vel: number, pitch: number, dest: AudioNode = this.music): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(pitch * 2.1, t); o.frequency.exponentialRampToValueAtTime(pitch, t + 0.07);
    g.gain.setValueAtTime(vel * 0.75, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g).connect(dest); g.connect(this.wet);
    o.start(t); o.stop(t + 0.45);
    this.burst(t, 0.05, 900, 0.8, vel * 0.22, dest);
  }
  private clack(t: number, vel: number): void { this.tone(t, 'triangle', 1500, 1150, 0.045, vel * 0.2, this.music); this.burst(t, 0.03, 3200, 2, vel * 0.16, this.music); }
  private burst(t: number, dur: number, freq: number, q: number, vel: number, dest: AudioNode, sweepTo?: number, type: BiquadFilterType = 'bandpass', attack = 0.002): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02);
  }
  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, vel: number, dest: AudioNode, attack = 0.003): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + attack); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }
  /** Kim loại: các họa âm lệch, kiểu chuông và kiếm. */
  private metal(t: number, base: number, dur: number, vel: number, partials = [1, 1.47, 2.09, 2.76, 3.89, 5.21]): void {
    partials.forEach((p, i) => { this.tone(t, 'sine', base * p, base * p * 0.995, dur / (1 + i * 0.35), (vel * 0.2) / (1 + i * 0.45), this.sfx, 0.001); });
    this.tone(t, 'sine', base * 1.47, base * 1.47, dur * 0.9, vel * 0.07, this.wet);
  }

  // ───────────── Nhạc nền sinh theo thuật toán ─────────────
  private schedule(): void {
    const ctx = this.ctx, s = this.score;
    if (!ctx || ctx.state !== 'running') return;
    // Tab vừa ngủ dậy: bỏ phần đã trễ thay vì dồn hết nốt vào một lúc.
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    if (!s) { this.nextTime = ctx.currentTime + 0.05; return; }
    const dur = 60 / s.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.16) {
      this.playStep(this.nextTime, s, dur);
      this.nextTime += dur;
      this.step++;
    }
  }
  private note(s: Score, degree: number, octave = 0): number {
    const n = s.scale.length, o = Math.floor(degree / n);
    return s.root + 12 + s.scale[((degree % n) + n) % n] + 12 * (o + octave);
  }
  private playStep(t: number, s: Score, dur: number): void {
    const i = this.step % 16, bar = Math.floor(this.step / 16), hot = s.drum > 0.5;
    if (this.step % (s.phrase * 2) === 0 || !this.motif.length) {
      // Mô-típ mới: bước đi liền bậc, thỉnh thoảng nhảy, luôn quay về chủ âm
      this.motif = [];
      for (let k = 0; k < 16; k++) {
        const p = hot ? (k % 2 === 0 ? 0.8 : 0.38) : k % 4 === 0 ? 0.85 : k % 2 === 0 ? 0.32 : 0.06;
        if (Math.random() < p) {
          const jump = Math.random() < 0.2 ? 3 : 1;
          this.degree = Math.max(0, Math.min(11, this.degree + (Math.random() < 0.5 ? -jump : jump)));
          this.motif.push(k === 0 ? (Math.random() < 0.6 ? 5 : 0) : this.degree);
        } else this.motif.push(-1);
      }
    }
    const h = t + (hot ? 0 : Math.random() * 0.018), d = this.motif[i];
    if (d >= 0) {
      const v = s.pluck * (i % 4 === 0 ? 1 : 0.7) * (0.8 + Math.random() * 0.2);
      this.pluck(h, this.note(s, d), v, Math.random() < 0.14 ? 2 : 0);
      if (i === 0) { this.pluck(h + 0.012, this.note(s, d - 5), v * 0.7); this.pluck(h + 0.024, this.note(s, 0, -1), v * 0.8); }
      if (!hot && Math.random() < 0.07) for (let k = 1; k < 5; k++) this.pluck(h + k * 0.055, this.note(s, d + k), v * 0.4);
    }
    if (hot) {
      if (i % 4 === 0) this.pluck(t, this.note(s, 0, -1), s.pluck * 0.75);
      const pat = s.bpm > 145 ? [1, 0, 0.35, 0.7, 0, 0.4, 0.9, 0.35, 1, 0, 0.5, 0.7, 0.4, 0.8, 0.6, 0.9] : s.bpm > 125 ? [1, 0, 0, 0.6, 0, 0, 0.9, 0, 0.7, 0, 0.5, 0, 0.9, 0, 0.5, 0.6] : [1, 0, 0, 0, 0, 0, 0.6, 0, 0.85, 0, 0, 0.45, 0, 0, 0.5, 0];
      if (pat[i]) this.drum(t, pat[i] * s.drum * 0.62, i % 8 === 0 ? 52 : 74);
      if (i % 4 === 2) this.clack(t, s.drum);
      if (bar % 4 === 3 && i > 11) this.drum(t, s.drum * (0.3 + (i - 11) * 0.12), 96);
      if (bar % 8 === 0 && i === 0) this.metal(t, 92, 2.6, s.drum * 0.5);
    } else if (s.drum > 0 && i === 0 && bar % 2 === 0) this.drum(t, s.drum, 58);
    if (s.flute > 0 && this.step % 8 === 0 && Math.random() < s.flute * (hot ? 0.6 : 0.75)) this.flute(t, this.note(s, 5 + Math.floor(Math.random() * 6), hot ? 1 : 0), dur * (hot ? 6 : 7 + Math.random() * 8), hot ? 0.55 : 0.8);
    if (s.saw > 0 && i % 8 === 0 && this.ctx) {
      const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(this.note(s, i === 0 ? (bar % 4 === 2 ? 3 : 0) : bar % 2 ? 4 : 1, -1));
      f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur * 7); f.Q.value = 5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(s.saw * 0.13, t + 0.03); g.gain.linearRampToValueAtTime(0, t + dur * 7.6);
      o.connect(f).connect(g).connect(this.music);
      o.start(t); o.stop(t + dur * 8);
    }
  }

  // ───────────── Hiệu ứng ─────────────
  /** vol 0..1 theo khoảng cách; variant đổi cao độ cho từng thức kiếm. */
  play(name: Sfx, vol = 1, variant = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || vol < 0.02) return;
    const now = ctx.currentTime, gap = name === 'step' ? 0.08 : 0.028;
    if (now - (this.lastPlayed.get(name) ?? -1) < gap) return;
    this.lastPlayed.set(name, now);
    vol = this.sample(name, vol);
    const t = now + 0.001, out = this.sfx, r = 0.94 + Math.random() * 0.12;
    switch (name) {
      case 'slash': this.burst(t, 0.17, 1500 * r + variant * 350, 1.4, 0.5 * vol, out, 5200 * r, 'bandpass', 0.035); this.tone(t + 0.02, 'sine', 2600 * r, 3500, 0.13, 0.025 * vol, out, 0.03); break;
      case 'slashHeavy': this.burst(t, 0.28, 700 * r, 1.1, 0.75 * vol, out, 4200, 'bandpass', 0.06); this.tone(t, 'triangle', 150, 60, 0.22, 0.24 * vol, out, 0.04); break;
      case 'parry': this.metal(t, 1180 * r, 1.15, 1.15 * vol); this.metal(t + 0.004, 1905 * r, 0.7, 0.6 * vol); this.burst(t, 0.06, 6500, 1, 0.65 * vol, out); this.tone(t, 'sine', 240, 90, 0.12, 0.4 * vol, out); break;
      case 'block': this.metal(t, 540 * r, 0.24, 0.55 * vol); this.burst(t, 0.07, 1900, 1, 0.4 * vol, out); this.tone(t, 'sine', 170, 80, 0.1, 0.35 * vol, out); break;
      case 'hit': this.burst(t, 0.1, 1300 * r, 0.8, 0.6 * vol, out, 320, 'lowpass'); this.tone(t, 'sine', 210 * r, 62, 0.13, 0.55 * vol, out); this.burst(t, 0.05, 5200, 1.5, 0.22 * vol, out); break;
      case 'hitHeavy': this.burst(t, 0.2, 1500, 0.8, 0.8 * vol, out, 160, 'lowpass'); this.tone(t, 'sine', 170, 40, 0.28, 0.85 * vol, out); this.metal(t, 700, 0.3, 0.25 * vol); break;
      case 'hurt': this.tone(t, 'sawtooth', 190 * r, 95, 0.16, 0.12 * vol, out); this.burst(t, 0.13, 900, 0.8, 0.5 * vol, out, 200, 'lowpass'); break;
      case 'wave': this.burst(t, 0.55, 480, 2.2, 0.9 * vol, out, 4800, 'bandpass', 0.05); this.tone(t, 'sawtooth', 220, 880, 0.35, 0.09 * vol, this.wet, 0.03); this.tone(t, 'sine', 660, 1320, 0.45, 0.13 * vol, out, 0.03); break;
      case 'dash': this.burst(t, 0.3, 3400, 1.2, 0.5 * vol, out, 500, 'bandpass', 0.02); this.tone(t, 'sine', 900, 260, 0.26, 0.1 * vol, this.wet); break;
      case 'dodge': this.burst(t, 0.2, 900, 1, 0.36 * vol, out, 2300, 'bandpass', 0.04); break;
      case 'summon': [0, 1, 2, 3, 4, 5].forEach((k) => this.metal(t + k * 0.085, hz(74 + GONG[k % 5] + (k > 4 ? 12 : 0)), 0.9, 0.36 * vol, [1, 2.01, 3.03])); this.burst(t, 0.95, 300, 1.4, 0.4 * vol, out, 3800, 'bandpass', 0.5); break;
      case 'swordFall': this.burst(t, 0.12, 6000 * r, 1.4, 0.3 * vol, out, 1500); this.metal(t + 0.02, 880 * r, 0.34, 0.4 * vol); this.tone(t + 0.02, 'sine', 130, 45, 0.24, 0.5 * vol, out); break;
      case 'thunder': this.burst(t, 0.09, 3800, 0.6, 0.7 * vol, out); this.burst(t + 0.03, 2.8, 420, 0.5, 1.15 * vol, out, 60, 'lowpass', 0.05); this.burst(t + 0.35, 1.8, 240, 0.5, 0.7 * vol, out, 50, 'lowpass', 0.3); break;
      case 'step': this.burst(t, 0.07, (variant ? 900 : 520) * r, 0.9, 0.13 * vol, out, 220, 'lowpass'); break;
      case 'jump': this.burst(t, 0.22, 600, 1, 0.26 * vol, out, 1900, 'bandpass', 0.03); break;
      case 'land': this.burst(t, 0.12, 380, 0.7, 0.4 * vol, out, 110, 'lowpass'); this.tone(t, 'sine', 110, 52, 0.1, 0.3 * vol, out); break;
      case 'pickup': { const m = 81 + GONG[variant % 5]; this.tone(t, 'sine', hz(m), hz(m), 0.32, 0.12 * vol, out); this.tone(t + 0.05, 'sine', hz(m + 7), hz(m + 7), 0.35, 0.08 * vol, this.wet); break; }
      case 'upgrade': [0, 2, 4].forEach((k) => { const m = 69 + GONG[k]; this.tone(t + k * 0.05, 'triangle', hz(m), hz(m), 0.6, 0.16 * vol, out); this.tone(t + k * 0.05, 'sine', hz(m + 12), hz(m + 12), 0.8, 0.09 * vol, this.wet); }); break;
      case 'breakthrough': GONG.concat([12, 14, 16]).forEach((k, i) => { this.tone(t + i * 0.075, 'triangle', hz(62 + k), hz(62 + k), 1.2, 0.18 * vol, out); this.metal(t + i * 0.075, hz(74 + k), 1.3, 0.2 * vol, [1, 2.01]); }); this.tone(t, 'sine', 55, 110, 1.2, 0.5 * vol, out, 0.4); this.metal(t + 0.6, 98, 3.4, 1 * vol); break;
      case 'ui': this.tone(t, 'triangle', 880, 700, 0.07, 0.11 * vol, out); this.burst(t, 0.03, 2600, 2, 0.1 * vol, out); break;
      case 'deny': this.tone(t, 'triangle', 190, 140, 0.16, 0.2 * vol, out); break;
      case 'danger': this.tone(t, 'sawtooth', 587, 587, 0.42, 0.13 * vol, out); this.tone(t, 'sawtooth', 622, 622, 0.42, 0.13 * vol, out); this.metal(t, 415, 1, 0.8 * vol); this.tone(t, 'sine', 82, 50, 0.5, 0.6 * vol, out); break;
      case 'roar': this.tone(t, 'sawtooth', 120, 44, 1.5, 0.4 * vol, out, 0.12); this.tone(t, 'sawtooth', 127, 47, 1.5, 0.35 * vol, this.wet, 0.12); this.burst(t, 1.6, 900, 0.8, 0.7 * vol, out, 160, 'lowpass', 0.15); break;
      case 'death': this.burst(t, 0.8, 1300, 0.9, 0.45 * vol, out, 160, 'bandpass', 0.02); this.tone(t, 'triangle', 220, 55, 0.7, 0.24 * vol, out); break;
      case 'bow': this.tone(t, 'triangle', 330 * r, 110, 0.13, 0.3 * vol, out); this.burst(t, 0.16, 2500, 1.5, 0.35 * vol, out, 5600); break;
      case 'stealth': this.tone(t, 'sine', 1400, 420, 0.55, 0.07 * vol, this.wet, 0.1); this.burst(t, 0.5, 2600, 3, 0.16 * vol, out, 700, 'bandpass', 0.15); break;
      case 'execute': this.burst(t, 0.35, 5200, 1, 0.8 * vol, out, 340); this.metal(t, 460, 1.7, 1 * vol); this.tone(t, 'sine', 130, 32, 0.65, 1 * vol, out); break;
      case 'guardBreak': this.metal(t, 320, 0.9, 1 * vol, [1, 1.31, 1.83, 2.61]); this.burst(t, 0.3, 2400, 0.7, 0.75 * vol, out, 260, 'lowpass'); break;
      case 'drink': [0, 1, 2].forEach((k) => this.tone(t + k * 0.13, 'sine', 330 + k * 60, 560 + k * 60, 0.09, 0.15 * vol, out)); this.tone(t + 0.45, 'sine', hz(81), hz(81), 0.7, 0.09 * vol, this.wet); break;
      case 'portal': this.burst(t, 1.7, 220, 2, 0.6 * vol, out, 3000, 'bandpass', 0.8); [0, 4, 7, 12].forEach((k, i) => this.tone(t + i * 0.11, 'sine', hz(62 + k), hz(62 + k), 1.7, 0.11 * vol, this.wet, 0.2)); break;
      case 'gong': this.metal(t, 86, 4.2, 1.5 * vol, [1, 1.52, 2.04, 2.71, 3.4, 4.6]); this.tone(t, 'sine', 65, 50, 1.6, 0.6 * vol, out); break;
      case 'slam': this.tone(t, 'sine', 125, 27, 0.75, 1 * vol, out); this.burst(t, 0.65, 900, 0.6, 1 * vol, out, 70, 'lowpass'); break;
    }
  }
}
