import { Save } from '../../core/save';

const GEARS = [0, 9, 17, 25, 32, 40];

/**
 * Prosedürel araç sesleri (WebAudio): motor (vitesli devir), yol uğultusu, lastik sürtmesi,
 * gişe bip + kasa sesi, korna, çarpma, köprü girişi dramatik akoru ve bitiş fanfarı.
 * İlk kullanıcı etkileşiminde start() çağrılmalı (mobil autoplay kısıtı).
 */
export class CarAudio {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private osc: OscillatorNode[] = [];
  private engFilter!: BiquadFilterNode;
  private engGain!: GainNode;
  private roadGain!: GainNode;
  private skidGain!: GainNode;
  private noise!: AudioBuffer;
  private sources: AudioScheduledSourceNode[] = [];
  gear = 1;
  private offSettings: (() => void) | null = null;

  start(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    let ctx: AudioContext;
    try {
      ctx = new AC();
    } catch {
      return;
    }
    this.ctx = ctx;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = Save.settings.sfxVolume;
    this.sfx.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = Save.settings.musicVolume;
    this.music.connect(ctx.destination);
    this.offSettings = Save.subscribe(() => {
      this.sfx.gain.setTargetAtTime(Save.settings.sfxVolume, ctx.currentTime, 0.04);
      this.music.gain.setTargetAtTime(Save.settings.musicVolume, ctx.currentTime, 0.04);
    });

    // motor: testere + yarım frekans kare → alçak geçiren
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.Q.value = 3;
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter.connect(this.engGain).connect(this.sfx);
    const types: OscillatorType[] = ['sawtooth', 'square', 'sine'];
    const levels = [0.5, 0.35, 0.6];
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.type = types[i];
      const g = ctx.createGain();
      g.gain.value = levels[i];
      o.connect(g).connect(this.engFilter);
      o.start();
      this.osc.push(o);
      this.sources.push(o);
    }

    // gürültü tamponu (yol + lastik)
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      d[i] = last;
    }
    const loop = (freq: number, q: number, type: BiquadFilterType) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.sfx);
      src.start();
      this.sources.push(src);
      return g;
    };
    this.roadGain = loop(420, 0.7, 'lowpass');
    this.skidGain = loop(2400, 5, 'bandpass');
  }

  /** v: m/s, throttle 0..1, skid 0..1 */
  update(v: number, throttle: number, skid: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const sp = Math.abs(v);
    let g = 1;
    while (g < GEARS.length - 2 && sp > GEARS[g]) g++;
    this.gear = g;
    const lo = GEARS[g - 1];
    const hi = GEARS[g];
    const rpm = Math.min(1.05, 0.22 + 0.78 * ((sp - lo) / (hi - lo)));
    const f = 34 + rpm * 118 + throttle * 6;
    const t = ctx.currentTime;
    this.osc[0].frequency.setTargetAtTime(f, t, 0.05);
    this.osc[1].frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.osc[2].frequency.setTargetAtTime(f * 0.25, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(260 + rpm * 900 + throttle * 700, t, 0.06);
    this.engGain.gain.setTargetAtTime(0.06 + throttle * 0.07 + rpm * 0.03, t, 0.08);
    this.roadGain.gain.setTargetAtTime(Math.min(1, sp / 34) * 0.32, t, 0.1);
    this.skidGain.gain.setTargetAtTime(skid * 0.22, t, 0.05);
  }

  private tone(type: OscillatorType, freq: number, start: number, dur: number, vol: number, dest: AudioNode, endFreq?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(dest);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  /** Gişe: HGS bip-bip + kasa "çın". */
  toll(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone('sine', 1480, t, 0.1, 0.25, this.sfx);
    this.tone('sine', 1480, t + 0.16, 0.1, 0.25, this.sfx);
    this.tone('triangle', 2093, t + 0.42, 0.5, 0.2, this.sfx);
    this.tone('triangle', 2637, t + 0.5, 0.6, 0.16, this.sfx);
  }

  honk(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1800;
    f.connect(this.sfx);
    this.tone('square', 392, t, 0.42, 0.14, f);
    this.tone('square', 494, t, 0.42, 0.12, f);
  }

  bump(strength: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9 * Math.max(0.3, strength), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + 0.4);
    this.tone('sine', 120, t, 0.3, 0.5 * strength + 0.1, this.sfx, 50);
  }

  /** Köprü: büyük akor + timpani — dramatik giriş. */
  sting(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(2600, t + 1.2);
    f.frequency.exponentialRampToValueAtTime(700, t + 4);
    f.connect(this.music);
    // Re minör → Re majör
    for (const [hz, d] of [[73.4, 0], [110, 0], [146.8, 0], [174.6, 0], [220, 0], [185, 1.5], [293.7, 1.5], [440, 1.5]] as [number, number][]) {
      this.tone('sawtooth', hz, t + d, d ? 3 : 1.7, d ? 0.07 : 0.09, f);
      this.tone('sawtooth', hz * 1.006, t + d, d ? 3 : 1.7, 0.05, f);
    }
    for (const d of [0, 0.25, 1.5]) this.tone('sine', 98, t + d, 0.8, 0.6, this.music, 45);
  }

  fanfare(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.3, 659.3, 784, 1046.5].forEach((hz, i) => this.tone('triangle', hz, t + i * 0.14, i === 3 ? 1.0 : 0.25, 0.22, this.music));
    this.tone('triangle', 784, t + 0.56, 1.0, 0.14, this.music);
  }

  /** Sonuç ekranı: motoru sustur. */
  idleOff(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engGain.gain.setTargetAtTime(0, t, 0.3);
    this.roadGain.gain.setTargetAtTime(0, t, 0.2);
    this.skidGain.gain.setTargetAtTime(0, t, 0.1);
  }

  suspend(): void {
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.suspend().catch(() => {});
  }

  resume(): void {
    // Menüye geçiş, bekleyen resume() tamamlanmadan context'i kapatabilir.
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => {});
  }

  dispose(): void {
    this.offSettings?.();
    this.offSettings = null;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* zaten durmuş */
      }
    }
    this.sources = [];
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
