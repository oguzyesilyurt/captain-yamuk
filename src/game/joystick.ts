import '../ui/controls.css';
import { h } from '../ui/ui';
import { PointerTrack } from './pointerTrack';

/**
 * Sanal joystick: kendi pointerId'sini izler (çoklu dokunmada diğer kontrollerle çakışmaz).
 * value: x sağ, y ileri (yukarı), büyüklük ≤ 1. Bırakma kaçırılsa bile kilitlenmez (PointerTrack).
 */
export class Joystick {
  readonly el: HTMLElement;
  readonly value = { x: 0, y: 0 };
  private knob = h('div', { class: 'joy-knob' });
  private track: PointerTrack;
  /** İlk dokunuşta bir kez çağrılır (eğitim ipucunu kapatmak için). */
  onUse: (() => void) | null = null;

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
      // küçük ölü bölge: parmak merkezde dururken sürüklenme olmasın
      const dead = m < 0.12 ? 0 : 1;
      this.value.x = dx * dead;
      this.value.y = -dy * dead;
      this.knob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    };
    this.track = new PointerTrack(el, {
      start: (e) => { setFrom(e); this.onUse?.(); },
      move: setFrom,
      end: () => {
        this.value.x = this.value.y = 0;
        this.knob.style.transform = '';
      },
    });
  }

  get active(): boolean {
    return this.track.active;
  }

  release(): void {
    this.track.release();
  }

  dispose(): void {
    this.track.dispose();
    this.el.remove();
  }
}
