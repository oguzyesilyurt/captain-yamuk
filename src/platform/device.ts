/** Tam ekran, yön kilidi, titreşim — desteklenmeyen platformlarda (iOS) sessizce no-op. */

type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

export const isStandalone = (): boolean =>
  window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isIOS = (): boolean =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function fullscreenSupported(): boolean {
  const el = document.documentElement as FsEl;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen) && document.fullscreenEnabled !== false;
}

export function isFullscreen(): boolean {
  const d = document as FsDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}

/** Kullanıcı tam ekrandan bilerek çıktıysa (Ayarlar) otomatik tekrar açılmaz. */
let fsOptOut = false;

export async function setFullscreen(on: boolean): Promise<void> {
  fsOptOut = !on;
  try {
    if (on && !isFullscreen()) {
      const el = document.documentElement as FsEl;
      await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
      await lockLandscape();
    } else if (!on && isFullscreen()) {
      const d = document as FsDoc;
      await (d.exitFullscreen?.() ?? d.webkitExitFullscreen?.());
    }
  } catch {
    /* kullanıcı jesti yok veya desteklenmiyor */
  }
}

/** Yatay yön kilidi — yalnızca Android/Chrome tam ekranda çalışır. */
export async function lockLandscape(): Promise<void> {
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.('landscape');
  } catch {
    /* iOS desteklemez; dikey uyarısı devreye girer */
  }
}

export const isAndroidLike = (): boolean => !isIOS() && navigator.maxTouchPoints > 0;

/**
 * Yatay ekran zorunluluğu (Android/Chrome): dokunmatik cihazda her kullanıcı jestinde,
 * tam ekran değilse tam ekran + yatay yön kilidi istenir (tarayıcı jest olmadan izin
 * vermez). Ana ekrana eklenmiş uygulamada yalnızca yön kilidi denenir. iOS'ta API yok:
 * dikey uyarı katmanı devreye girer.
 */
export function installLandscapeLock(): () => void {
  if (!isAndroidLike()) return () => {};
  const tryLock = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    if (isStandalone()) { void lockLandscape(); return; }
    if (fsOptOut || isFullscreen() || !fullscreenSupported()) return;
    // senkron çağrı: kullanıcı jesti henüz geçerli
    void setFullscreen(true).then(() => { fsOptOut = false; });
  };
  window.addEventListener('pointerdown', tryLock, true);
  return () => window.removeEventListener('pointerdown', tryLock, true);
}

export function vibrate(pattern: number | number[], enabled: boolean): void {
  if (!enabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS: yok */
  }
}
