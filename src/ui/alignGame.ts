import type { ItemKind } from '../world/hunt';
import { h } from './ui';

/** Hizalama sonucu */
export interface AlignResult {
  time: number;
}

const OK_DEG = 1.3; // bu açının altında "düz" sayılır
const HOLD = 0.6; // bu kadar süre düz tutulmalı
const WOBBLE = 0.6; // geminin yalpası (±°)
const BTN_SPEED = 14; // ◀ ▶ basılı tutunca °/sn

/**
 * Hizalama mini oyunu: nesnenin silüeti, kılavuz çizgisi ve su terazisi.
 * Sürükle / ◀ ▶ / A-D ile açıyı sıfırla; gemi hafifçe yalpaladığından tam 0 tutmak gerekir.
 * Sahne `update(dt)` çağırır; açı her karede `onAngle` ile 3B nesneye de uygulanır.
 */
export class AlignGame {
  readonly el: HTMLElement;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private bubble: HTMLElement;
  private degEl: HTMLElement;
  private holdEl: HTMLElement;
  private deg: number;
  private t = 0;
  private held = 0;
  private dir = 0;
  private keys = new Set<string>();
  private drag: { id: number; x: number } | null = null;
  private done = false;
  private off: (() => void)[] = [];

  constructor(
    private kind: ItemKind,
    name: string,
    startDeg: number,
    private onAngle: (deg: number) => void,
    private onEnd: (r: AlignResult | null) => void,
  ) {
    this.deg = startDeg;
    this.cv = h('canvas', { class: 'al-cv', width: '360', height: '200', 'aria-label': `${name} silüeti` });
    this.g = this.cv.getContext('2d')!;
    this.bubble = h('i', { class: 'al-bubble' });
    this.degEl = h('b', { class: 'al-deg' });
    this.holdEl = h('i', { class: 'al-hold-fill' });
    const hold = (d: number) => {
      const b = h('button', { class: 'btn round al-btn', 'aria-label': d < 0 ? 'Sola çevir' : 'Sağa çevir' }, d < 0 ? '◀' : '▶');
      const start = (e: PointerEvent) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.deg += d * 0.4; // tek dokunuş: ince ayar
        this.dir = d;
      };
      const stop = () => (this.dir = 0);
      b.addEventListener('pointerdown', start);
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointercancel', stop);
      return b;
    };
    this.el = h(
      'div',
      { class: 'al-wrap', role: 'dialog', 'aria-label': `${name} hizalama` },
      h(
        'div',
        { class: 'al-card glass' },
        h('header', { class: 'al-head' }, h('span', {}, `Hizala: ${name}`), this.degEl, h('button', { class: 'btn round ghost al-x', 'aria-label': 'Vazgeç', onclick: () => this.finish(null) }, '✕')),
        this.cv,
        h('div', { class: 'al-level', 'aria-hidden': 'true' }, h('i', { class: 'al-mark' }), this.bubble),
        h('div', { class: 'al-row' }, hold(-1), h('div', { class: 'al-hold' }, this.holdEl, h('span', {}, 'Düz tut')), hold(1)),
        h('p', { class: 'al-tip' }, 'Sürükle veya ◀ ▶ (A / D). Gemi yalpalıyor, sabit tut!'),
      ),
    );
    // sürükleme
    const c = this.cv;
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      t.addEventListener(type, fn as EventListener);
      this.off.push(() => t.removeEventListener(type, fn as EventListener));
    };
    on(c, 'pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX };
    });
    on(c, 'pointermove', (e) => {
      if (!this.drag || this.drag.id !== e.pointerId) return;
      const dx = e.clientX - this.drag.x;
      this.drag.x = e.clientX;
      this.deg += (dx / c.clientWidth) * 40;
    });
    const up = () => (this.drag = null);
    on(c, 'pointerup', up);
    on(c, 'pointercancel', up);
    on(window, 'keydown', (e) => {
      const k = (e as KeyboardEvent).code;
      if (k === 'Escape') this.finish(null);
      else if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(k)) {
        e.preventDefault();
        e.stopPropagation();
        if (!(e as KeyboardEvent).repeat) this.deg += k === 'KeyA' || k === 'ArrowLeft' ? -0.4 : 0.4;
        this.keys.add(k);
      }
    });
    on(window, 'keyup', (e) => this.keys.delete((e as KeyboardEvent).code));
    this.render();
  }

  /** Ekrandaki (yalpa dahil) açı, derece */
  get angle(): number {
    return this.deg + Math.sin(this.t * 1.35) * WOBBLE + Math.sin(this.t * 3.1) * WOBBLE * 0.25;
  }

  update(dt: number): void {
    if (this.done) return;
    this.t += dt;
    const k = this.keys;
    const kd = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    this.deg += (this.dir + kd) * BTN_SPEED * dt * (Math.abs(this.deg) < 4 ? 0.35 : 1);
    this.deg = Math.max(-45, Math.min(45, this.deg));
    const a = this.angle;
    this.onAngle(a);
    if (Math.abs(a) < OK_DEG) this.held += dt;
    else this.held = Math.max(0, this.held - dt * 2);
    if (this.held >= HOLD) {
      this.finish({ time: this.t });
      return;
    }
    this.render();
  }

  private render(): void {
    const a = this.angle;
    const ok = Math.abs(a) < OK_DEG;
    this.degEl.textContent = `${a >= 0 ? '' : '−'}${Math.abs(a).toFixed(1)}°`;
    this.degEl.classList.toggle('ok', ok);
    this.bubble.style.transform = `translateX(${Math.max(-1, Math.min(1, a / 12)) * 100}px)`;
    this.bubble.classList.toggle('ok', ok);
    this.holdEl.style.transform = `scaleX(${Math.min(1, this.held / HOLD)})`;
    drawSilhouette(this.g, this.kind, (a * Math.PI) / 180, ok);
  }

  private finish(r: AlignResult | null): void {
    if (this.done) return;
    this.done = true;
    for (const f of this.off) f();
    this.el.classList.add('leaving');
    window.setTimeout(() => this.el.remove(), 260);
    this.onEnd(r);
  }

  dispose(): void {
    if (!this.done) {
      this.done = true;
      for (const f of this.off) f();
    }
    this.el.remove();
  }
}

// ---------------------------------------------------------------- silüet çizimi

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, hh, r);
}

function drawSilhouette(g: CanvasRenderingContext2D, kind: ItemKind, a: number, ok: boolean): void {
  const W = g.canvas.width;
  const H = g.canvas.height;
  g.clearRect(0, 0, W, H);
  const fill = ok ? '#7fe0a8' : '#ffd08a';
  const dark = ok ? '#2f7a55' : '#8a5a2a';
  // kılavuz çizgi (sabit)
  g.save();
  g.setLineDash([8, 7]);
  g.lineWidth = 2;
  g.strokeStyle = ok ? 'rgba(127,224,168,0.9)' : 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.moveTo(14, H / 2);
  g.lineTo(W - 14, H / 2);
  g.moveTo(W / 2, 12);
  g.lineTo(W / 2, H - 12);
  g.stroke();
  g.restore();

  g.save();
  g.translate(W / 2, H / 2);
  const wall = kind === 'painting' || kind === 'tv' || kind === 'books';
  // duvar nesneleri ön görünüş (saat yönünün tersi pozitif); zemin nesneleri üstten
  g.rotate(wall ? -a : -a);
  g.fillStyle = fill;
  g.strokeStyle = dark;
  g.lineWidth = 3;
  switch (kind) {
    case 'painting':
    case 'photo': {
      const [w, hh] = kind === 'painting' ? [170, 120] : [96, 120];
      rr(g, -w / 2, -hh / 2, w, hh, 10);
      g.fill();
      g.stroke();
      g.fillStyle = dark;
      g.globalAlpha = 0.35;
      rr(g, -w / 2 + 14, -hh / 2 + 14, w - 28, hh - 28, 4);
      g.fill();
      g.globalAlpha = 1;
      break;
    }
    case 'tv':
      rr(g, -100, -58, 200, 116, 12);
      g.fill();
      g.stroke();
      g.fillStyle = dark;
      rr(g, -88, -46, 176, 92, 6);
      g.fill();
      break;
    case 'tablecloth':
    case 'rug':
      g.globalAlpha = 0.35;
      rr(g, -120, -60, 240, 120, 6);
      g.fillStyle = '#ffffff';
      g.fill(); // masa/zemin izi
      g.globalAlpha = 1;
      g.fillStyle = fill;
      rr(g, -135, -72, 270, 144, kind === 'rug' ? 4 : 18);
      g.fill();
      g.stroke();
      g.strokeStyle = dark;
      g.lineWidth = 2;
      g.setLineDash([6, 6]);
      rr(g, -122, -59, 244, 118, 10);
      g.stroke();
      break;
    case 'chair':
      rr(g, -52, -40, 104, 92, 14);
      g.fill();
      g.stroke();
      g.fillStyle = dark;
      rr(g, -56, -62, 112, 20, 8);
      g.fill();
      break;
    case 'books':
      for (let i = 0; i < 7; i++) {
        const x = -105 + i * 30;
        g.save();
        g.translate(x, 55);
        g.fillStyle = i % 2 ? fill : '#f6b8a0';
        rr(g, 0, -100 - (i % 3) * 8, 26, 100 + (i % 3) * 8, 4);
        g.fill();
        g.stroke();
        g.restore();
      }
      break;
    case 'glasses':
      rr(g, -140, -26, 280, 52, 26);
      g.globalAlpha = 0.5;
      g.fill();
      g.globalAlpha = 1;
      g.stroke();
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(-96 + i * 64, 0, 17, 0, Math.PI * 2);
        g.fillStyle = '#b5482c';
        g.fill();
        g.stroke();
      }
      break;
  }
  g.restore();
}
