import { h } from '../../ui/ui';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Sürüş kontrolleri.
 * Dokunmatik: solda analog direksiyon kaydırıcısı, sağda GAZ ve FREN pedalları (her biri kendi pointer'ı).
 * Klavye: W/↑ gaz, S/↓ fren-geri, A/D ←/→ direksiyon, Boşluk fren, H korna.
 */
export class DriveControls {
  /** -1..1, + sağa */
  steer = 0;
  throttle = 0;
  brake = 0;
  enabled = false;
  onHorn: (() => void) | null = null;
  readonly el: HTMLElement;

  private keys = new Set<string>();
  private kbSteer = 0;
  private touchSteer = 0;
  private steerId: number | null = null;
  private gas = 0;
  private stop = 0;
  private knob: HTMLElement;
  private steerEl: HTMLElement;
  private cleanup: (() => void)[] = [];

  constructor() {
    this.knob = h('div', { class: 'tk-steer-knob' }, wheelSvg());
    this.steerEl = h('div', { class: 'tk-steer', 'aria-label': 'Direksiyon' }, h('div', { class: 'tk-steer-track' }), this.knob);
    const gasEl = h('div', { class: 'tk-pedal gas', 'aria-label': 'Gaz' }, h('span', {}, 'GAZ'));
    const brakeEl = h('div', { class: 'tk-pedal brake', 'aria-label': 'Fren / Geri' }, h('span', {}, 'FREN'));
    const horn = h('button', { class: 'tk-horn', 'aria-label': 'Korna' }, '📯');
    horn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.enabled) this.onHorn?.();
    });
    this.el = h('div', { class: 'tk-controls' }, this.steerEl, h('div', { class: 'tk-pedals' }, horn, brakeEl, gasEl));
    this.bindSteer();
    this.bindPedal(gasEl, (v) => (this.gas = v));
    this.bindPedal(brakeEl, (v) => (this.stop = v));
    this.bindKeys();
  }

  private on<K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void): void {
    el.addEventListener(type, fn as EventListener);
    this.cleanup.push(() => el.removeEventListener(type, fn as EventListener));
  }

  private bindSteer(): void {
    const el = this.steerEl;
    const set = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const half = r.width / 2 - r.height / 2;
      const dx = clamp((e.clientX - (r.left + r.width / 2)) / Math.max(10, half), -1, 1);
      this.touchSteer = Math.abs(dx) < 0.06 ? 0 : dx;
      this.knob.style.transform = `translateX(${dx * half}px) rotate(${dx * 90}deg)`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.steerId) return;
      this.steerId = null;
      this.touchSteer = 0;
      this.knob.style.transform = '';
      el.classList.remove('active');
    };
    this.on(el, 'pointerdown', (e) => {
      if (this.steerId !== null) return;
      e.preventDefault();
      this.steerId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      set(e);
    });
    this.on(el, 'pointermove', (e) => {
      if (e.pointerId === this.steerId) set(e);
    });
    this.on(el, 'pointerup', end);
    this.on(el, 'pointercancel', end);
    this.on(el, 'lostpointercapture', end);
  }

  /** Pedal: basılı = 1; yukarı kaydırınca hafif (0.5) — analog his. */
  private bindPedal(el: HTMLElement, setV: (v: number) => void): void {
    let id: number | null = null;
    const set = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const k = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
      setV(0.55 + 0.45 * Math.min(1, (1 - k) * 1.6));
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      setV(0);
      el.classList.remove('active');
    };
    this.on(el, 'pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('active');
      set(e);
    });
    this.on(el, 'pointermove', (e) => {
      if (e.pointerId === id) set(e);
    });
    this.on(el, 'pointerup', end);
    this.on(el, 'pointercancel', end);
    this.on(el, 'lostpointercapture', end);
  }

  private bindKeys(): void {
    const map = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
    this.on(window, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyH' && !e.repeat) {
        if (this.enabled) this.onHorn?.();
        return;
      }
      if (!map.has(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
    });
    this.on(window, 'keyup', (e) => this.keys.delete(e.code));
    this.on(window, 'blur', () => this.reset());
  }

  update(dt: number): void {
    const k = this.keys;
    const on = (...c: string[]) => c.some((x) => k.has(x));
    const t = (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0);
    // klavye direksiyonu: yumuşak dönüş, merkeze daha hızlı dönüş
    const rate = t === 0 || Math.sign(t) !== Math.sign(this.kbSteer) ? 7 : 3.2;
    this.kbSteer += clamp(t - this.kbSteer, -rate * dt, rate * dt);
    if (!this.enabled) {
      this.steer = this.throttle = this.brake = 0;
      return;
    }
    this.steer = clamp(this.touchSteer + this.kbSteer, -1, 1);
    this.throttle = Math.max(this.gas, on('KeyW', 'ArrowUp') ? 1 : 0);
    this.brake = Math.max(this.stop, on('KeyS', 'ArrowDown', 'Space') ? 1 : 0);
  }

  reset(): void {
    this.keys.clear();
    this.kbSteer = this.touchSteer = this.gas = this.stop = 0;
    this.steerId = null;
    this.knob.style.transform = '';
    for (const e of this.el.querySelectorAll('.active')) e.classList.remove('active');
  }

  dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    this.el.remove();
  }
}

function wheelSvg(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.innerHTML =
    '<circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" stroke-width="5"/>' +
    '<circle cx="24" cy="24" r="5" fill="currentColor"/>' +
    '<path d="M6 22h13M29 22h13M24 29v13" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>';
  return svg;
}

/**
 * Arcade araç fiziği (bisiklet modeli): heading h, dünya yönü (cos h, sin h) xz düzleminde.
 * h artışı = sağa dönüş (üstten bakışta saat yönü).
 */
export class CarPhysics {
  x = 0;
  z = 0;
  h = 0;
  /** ileri hız (m/s), geri vites negatif */
  v = 0;
  /** tekerlek açısı (rad) */
  steerAngle = 0;
  /** gerçekleşen boyuna ivme ve yanal ivme (görsel süspansiyon için) */
  accel = 0;
  latAcc = 0;
  yawRate = 0;
  /** 0..1: lastik zorlanması (ses) */
  skid = 0;
  readonly vmax = 37;
  readonly vrev = -7;

  step(dt: number, steer: number, throttle: number, brake: number): void {
    const v0 = this.v;
    let a = 0;
    if (throttle > 0) {
      if (this.v < -0.3) a += 14 * throttle; // geri giderken gaz: önce dur
      else a += 7.8 * throttle * (1 - (this.v / this.vmax) ** 2);
    }
    if (brake > 0) {
      if (this.v > 0.4) a -= 17 * brake;
      else if (throttle === 0) a -= 4.5 * brake * (this.v > this.vrev ? 1 : 0);
    }
    // sürtünme + hava direnci
    a -= 0.0032 * this.v * Math.abs(this.v) + 0.22 * Math.sign(this.v);
    this.v += a * dt;
    if (throttle === 0 && Math.abs(this.v) < 0.25 && brake === 0) this.v = 0;
    if (brake > 0 && v0 > 0 && this.v < 0 && throttle === 0) this.v = 0; // frenle dur, sonra geri
    this.v = clamp(this.v, this.vrev, this.vmax);
    this.accel = (this.v - v0) / Math.max(dt, 1e-4);

    const sp = Math.abs(this.v);
    const maxSteer = 0.58 - 0.44 * clamp(sp / 32, 0, 1);
    const target = steer * maxSteer;
    this.steerAngle += clamp(target - this.steerAngle, -3 * dt, 3 * dt);
    let yaw = (this.v * Math.tan(this.steerAngle)) / 2.6;
    const lim = 8.5 / Math.max(sp, 1);
    this.skid = clamp((Math.abs(yaw) - lim * 0.75) / (lim * 0.4), 0, 1) * clamp(sp / 12, 0, 1);
    this.skid = Math.max(this.skid, brake > 0 && this.v > 14 ? 0.5 * brake : 0);
    yaw = clamp(yaw, -lim, lim);
    this.yawRate = yaw;
    this.h += yaw * dt;
    this.x += Math.cos(this.h) * this.v * dt;
    this.z += Math.sin(this.h) * this.v * dt;
    this.latAcc = this.v * yaw;
  }
}
