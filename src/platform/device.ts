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

export async function setFullscreen(on: boolean): Promise<void> {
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

export function vibrate(pattern: number | number[], enabled: boolean): void {
  if (!enabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS: yok */
  }
}
