import '../ui/controls.css';
import { h } from '../ui/ui';

/**
 * Sanal joystick: kendi pointerId'sini yakalar (çoklu dokunmada diğer kontrollerle çakışmaz).
 * value: x sağ, y ileri (yukarı), büyüklük ≤ 1.
 */
export class Joystick {
  readonly el: HTMLElement;
  readonly value = { x: 0, y: 0 };
  private knob = h('div', { class: 'joy-knob' });
  private id: number | null = null;
  private cleanup: (() => void)[] = [];

  constructor(label: string, extraClass = '') {
    this.el = h('div', { class: `joy ${extraClass}`.trim(), 'aria-label': label }, h('div', { class: 'joy-ring' }), this.knob);
    const el = this.el;
    const setFrom = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const R = r.width * 0.36;
      let dx = (e.clientX - (r.left + r.width / 2)) / R;
      let dy = (e.clientY - (r.top + r.height / 2)) / R;
      const m = Math.hypot(dx, dy);
      if (m > 1) {
        dx /= m;
        dy /= m;
      }
      this.value.x = dx;
      this.value.y = -dy;
      this.knob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.id) this.release();
    };
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener);
      this.cleanup.push(() => el.removeEventListener(type, fn as EventListener));
    };
    on('pointerdown', (e) => {
      if (this.id !== null) return;
      e.preventDefault();
      this.id = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      setFrom(e);
    });
    on('pointermove', (e) => {
      if (e.pointerId === this.id) setFrom(e);
    });
    on('pointerup', end);
    on('pointercancel', end);
    on('lostpointercapture', end);
  }

  get active(): boolean {
    return this.id !== null;
  }

  release(): void {
    this.id = null;
    this.value.x = this.value.y = 0;
    this.knob.style.transform = '';
    this.el.classList.remove('active');
  }

  dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    this.el.remove();
  }
}
