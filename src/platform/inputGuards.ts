/**
 * Tarayıcı kaydırması, çekip-yenileme, pinch/çift dokunma yakınlaştırması ve
 * masaüstü Ctrl+tekerlek / Ctrl+± yakınlaştırmasını engeller.
 * `.scrollable` sınıflı paneller içinde tek parmak kaydırmaya izin verilir.
 */
export function installInputGuards(): void {
  const opts: AddEventListenerOptions = { passive: false };
  const inScrollable = (t: EventTarget | null) => t instanceof Element && t.closest('.scrollable') !== null;

  // iOS Safari pinch (user-scalable=no'yu yok sayar)
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(ev, (e) => e.preventDefault(), opts);
  }

  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 || !inScrollable(e.target)) e.preventDefault();
    },
    opts,
  );

  // Çift dokunma yakınlaştırması (eski iOS sürümleri)
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = performance.now();
      if (now - lastTouchEnd < 300 && e.target instanceof HTMLCanvasElement) e.preventDefault();
      lastTouchEnd = now;
    },
    opts,
  );
  document.addEventListener('dblclick', (e) => e.preventDefault(), opts);

  // Masaüstü yakınlaştırma
  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) e.preventDefault();
    },
    opts,
  );
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key)) e.preventDefault();
  });

  document.addEventListener('contextmenu', (e) => {
    if (e.target instanceof HTMLCanvasElement) e.preventDefault();
  });
}
