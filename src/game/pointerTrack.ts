/**
 * Tek parmaklı dokunmatik kontrol izleyicisi (joystick, dümen kaydırıcısı...).
 *
 * Takılma kaynakları ve önlemleri:
 * - pointerup kontrol dışında biterse (capture başarısız / iOS): pencere düzeyinde
 *   pointerup/pointercancel dinlenir.
 * - Olay hiç gelmezse (overlay açıldı, sekme değişti): blur, visibilitychange,
 *   lostpointercapture ve dışarıdan `release()` ile sıfırlanır.
 * - Kayıp bir pointerId yüzünden kontrol kilitlenmesin: yeni bir dokunuş eskisini devralır.
 * - Ek güvence: hareket gelmezken `buttons === 0` olan pointermove (fare) bırakma sayılır.
 */
/** Duraklatma, panel veya sahne geçişinde tüm dokunmatik kontrolleri bırakır. */
export const INTERRUPT = 'cy-interrupt';
export function interruptControls(): void {
  window.dispatchEvent(new Event(INTERRUPT));
}

export interface TrackHandlers {
  start(e: PointerEvent): void;
  move(e: PointerEvent): void;
  end(): void;
}

export class PointerTrack {
  private id: number | null = null;
  private off: (() => void)[] = [];

  constructor(private el: HTMLElement, private h: TrackHandlers) {
    const on = <T extends Event>(t: EventTarget, type: string, fn: (e: T) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on<PointerEvent>(el, 'pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      // Kayıp/eski parmak varsa yenisi devralır: kontrol asla kilitli kalmaz.
      if (this.id !== null && this.id !== e.pointerId) this.release();
      this.id = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* pencere dinleyicileri yedekte */ }
      el.classList.add('active');
      h.start(e);
    });
    const moveFn = (e: PointerEvent) => {
      if (e.pointerId !== this.id) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) { this.release(); return; }
      h.move(e);
    };
    on<PointerEvent>(el, 'pointermove', moveFn);
    on<PointerEvent>(window, 'pointermove', (e) => { if (!el.hasPointerCapture?.(e.pointerId)) moveFn(e); });
    const endFn = (e: PointerEvent) => { if (e.pointerId === this.id) this.release(); };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on<PointerEvent>(el, type, endFn);
    for (const type of ['pointerup', 'pointercancel']) on<PointerEvent>(window, type, endFn, { capture: true });
    on(window, 'blur', () => this.release());
    // Duraklatma/panel açılınca UI bu olayı yayar: basılı kalan kontrol bırakılır.
    on(window, INTERRUPT, () => this.release());
    on(document, 'visibilitychange', () => { if (document.hidden) this.release(); });
  }

  get active(): boolean {
    return this.id !== null;
  }

  get pointerId(): number | null {
    return this.id;
  }

  release(): void {
    const id = this.id;
    this.id = null;
    if (id !== null) {
      try { if (this.el.hasPointerCapture?.(id)) this.el.releasePointerCapture(id); } catch { /* yok say */ }
    }
    this.el.classList.remove('active');
    this.h.end();
  }

  dispose(): void {
    for (const f of this.off) f();
    this.off = [];
  }
}
