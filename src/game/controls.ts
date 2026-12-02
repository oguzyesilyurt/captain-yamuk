import { h } from '../ui/ui';
import { Joystick } from './joystick';

/**
 * DP kontrolleri:
 * - Sol sanal joystick: konumsal hareket (kamera yönüne göre)
 * - Sağ dümen kaydırıcısı: heading (iskele/sancak)
 * - Klavye: WASD / ok tuşları + Q/E
 * Her kontrol kendi pointerId'sini yakalar → iki başparmak aynı anda çalışır.
 */
export class DPControls {
  /** -1..1 — x: sağ, y: ileri (kamera göre) */
  readonly move = { x: 0, y: 0 };
  /** -1..1 — pozitif: iskeleye (sola) dön */
  turn = 0;
  readonly el: HTMLElement;
  enabled = true;

  private keys = new Set<string>();
  private stick = new Joystick('Konum joystick');
  private rudder = 0;
  private rudderId: number | null = null;
  private kb = { x: 0, y: 0, t: 0 };
  private turnEl: HTMLElement;
  private turnKnob: HTMLElement;
  private cleanup: (() => void)[] = [];

  constructor() {
    this.turnKnob = h('div', { class: 'turn-knob' }, svgArrows());
    this.turnEl = h(
      'div',
      { class: 'turn', 'aria-label': 'Heading kontrolü' },
      h('span', { class: 'turn-lbl l' }, 'İSKELE'),
      h('span', { class: 'turn-lbl r' }, 'SANCAK'),
      h('div', { class: 'turn-track' }),
      this.turnKnob,
    );
    this.el = h('div', { class: 'dp-controls' }, this.stick.el, this.turnEl);

    this.bindRudder();
    this.bindKeys();
  }

  private listen<K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void): void {
    el.addEventListener(type, fn as EventListener);
    this.cleanup.push(() => el.removeEventListener(type, fn as EventListener));
  }

  private bindRudder(): void {
    const el = this.turnEl;
    const setFrom = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const half = r.width / 2 - r.height / 2;
      let dx = (e.clientX - (r.left + r.width / 2)) / Math.max(10, half);
      dx = Math.max(-1, Math.min(1, dx));
      // küçük ölü bölge
      const v = Math.abs(dx) < 0.08 ? 0 : dx;
      this.rudder = -v;
      this.turnKnob.style.transform = `translateX(${dx * half}px)`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.rudderId) return;
      this.rudderId = null;
      this.rudder = 0;
      this.turnKnob.style.transform = '';
      el.classList.remove('active');
    };
    this.listen(el, 'pointerdown', (e) => {
      if (this.rudderId !== null) return;
      e.preventDefault();
      this.rudderId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      setFrom(e);
    });
    this.listen(el, 'pointermove', (e) => {
      if (e.pointerId === this.rudderId) setFrom(e);
    });
    this.listen(el, 'pointerup', end);
    this.listen(el, 'pointercancel', end);
    this.listen(el, 'lostpointercapture', end);
  }

  private bindKeys(): void {
    const map = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    this.listen(window, 'keydown', (e) => {
      if (!map.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      this.keys.add(e.code);
    });
    this.listen(window, 'keyup', (e) => this.keys.delete(e.code));
    this.listen(window, 'blur', () => this.reset());
  }

  /** Tuş girişini yumuşatır ve kaynakları birleştirir. */
  update(dt: number): void {
    const k = this.keys;
    const on = (...c: string[]) => c.some((x) => k.has(x));
    const tx = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0);
    const ty = (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0);
    const tt = (on('KeyQ') ? 1 : 0) - (on('KeyE') ? 1 : 0);
    const a = 1 - Math.exp(-dt * 8);
    this.kb.x += (tx - this.kb.x) * a;
    this.kb.y += (ty - this.kb.y) * a;
    this.kb.t += (tt - this.kb.t) * a;

    let mx = this.stick.value.x + this.kb.x;
    let my = this.stick.value.y + this.kb.y;
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    this.move.x = this.enabled ? mx : 0;
    this.move.y = this.enabled ? my : 0;
    this.turn = this.enabled ? Math.max(-1, Math.min(1, this.rudder + this.kb.t)) : 0;
  }

  get touching(): boolean {
    return this.stick.active || this.rudderId !== null;
  }

  reset(): void {
    this.keys.clear();
    this.kb.x = this.kb.y = this.kb.t = 0;
    this.stick.release();
    this.rudder = 0;
    this.rudderId = null;
    this.turnKnob.style.transform = '';
    this.turnEl.classList.remove('active');
  }

  dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    this.stick.dispose();
    this.el.remove();
  }
}

function svgArrows(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.innerHTML =
    '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
  return svg;
}
