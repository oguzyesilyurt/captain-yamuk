import { Save } from '../core/save';

/** Özgün Web Audio sentezi; dosya, örnek ses veya harici müzik içermez. */
class GameAudio {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private sea!: GainNode;
  private engine!: GainNode;
  private scene = 'menu';
  private timer: number | undefined;
  private beat = 0;
  private paused = false;

  install(): void {
    // Context oluşturma/resume doğrudan güvenilir kullanıcı hareketinin içinde kalır.
    const unlock = (e: Event) => {
      if (e.isTrusted) this.start();
    };
    document.addEventListener('pointerdown', unlock, { capture: true });
    document.addEventListener('keydown', unlock, { capture: true });
    Save.subscribe(() => this.volumes());
  }

  private start(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      const c = this.ctx;
      this.sfx = c.createGain();
      this.music = c.createGain();
      this.sfx.connect(c.destination);
      this.music.connect(c.destination);
      this.sea = c.createGain();
      this.engine = c.createGain();
      this.sea.gain.value = this.engine.gain.value = 0;
      this.sea.connect(this.sfx);
      this.engine.connect(this.sfx);
      const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const data = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) data[i] = last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      const source = c.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.connect(this.sea);
      source.start();
      for (const hz of [47, 70.5]) {
        const o = c.createOscillator();
        o.frequency.value = hz;
        o.connect(this.engine);
        o.start();
      }
      this.volumes();
      this.ambience();
      this.tick();
      this.timer = window.setInterval(() => this.tick(), 450);
    }
    if (!this.paused && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  private volumes(): void {
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(Save.settings.sfxVolume, this.ctx.currentTime, 0.04);
    this.music.gain.setTargetAtTime(Save.settings.musicVolume, this.ctx.currentTime, 0.04);
  }

  setScene(id: string): void {
    this.scene = id;
    this.beat = 0;
    this.ambience();
  }

  private ambience(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sea.gain.setTargetAtTime(this.scene === 'tiktak' ? 0 : 0.32, t, 0.5);
    this.engine.gain.setTargetAtTime(this.scene === 'dp' ? 0.025 : this.scene === 'menu' ? 0.009 : 0, t, 0.5);
  }

  setPaused(value: boolean): void {
    this.paused = value;
    if (value) void this.ctx?.suspend().catch(() => {});
    else if (this.ctx) void this.ctx.resume().catch(() => {});
  }

  private tone(hz: number, duration: number, volume: number, music = false, delay = 0, endHz?: number): void {
    const c = this.ctx;
    if (!c || this.paused) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz, t);
    if (endHz) o.frequency.exponentialRampToValueAtTime(endHz, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g).connect(music ? this.music : this.sfx);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    o.start(t);
    o.stop(t + duration + 0.03);
  }

  private tick(): void {
    if (!this.ctx || this.paused) return;
    if (this.scene === 'menu') {
      // Özgün, sekiz notalı sakin liman motifi.
      const notes = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 392];
      this.tone(notes[this.beat % notes.length], 0.8, 0.055, true);
      if (this.beat % 4 === 0) this.tone(this.beat % 8 === 0 ? 130.81 : 146.83, 1.7, 0.04, true);
    }
    this.beat++;
  }

  notify(): void { this.tone(760, 0.12, 0.08); this.tone(1050, 0.18, 0.06, false, 0.13); }
  alarm(): void { this.tone(880, 0.2, 0.12); this.tone(660, 0.25, 0.1, false, 0.24); }
  comic(): void { this.tone(420, 0.4, 0.12, false, 0, 110); }
  success(): void { [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => this.tone(hz, 0.4, 0.1, false, i * 0.12)); }

  dispose(): void {
    window.clearInterval(this.timer);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export const Audio = new GameAudio();
