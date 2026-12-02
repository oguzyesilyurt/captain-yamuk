/**
 * Anında tepki veren butonlar.
 *
 * - Her buton pointerdown anında `.pressed` alır: basılma animasyonu beklemeden görünür
 *   (iOS'ta :active dokunuşta geç/hiç tetiklenmeyebilir).
 * - Kaydırılabilir panellerin dışındaki butonlar (HUD, menü, duraklatma, raporun eylem
 *   çubuğu...) eylemini pointerdown'da çalıştırır; ardından gelen tarayıcı click'i bastırılır.
 * - Kaydırılabilir panelin içindeki butonlar click ile çalışır: parmak paneli kaydırırken
 *   yanlışlıkla seçim yapılmasın. touch-action: manipulation sayesinde click gecikmesizdir.
 * - Klavye (Enter/Space) click'leri hiç etkilenmez.
 */
const SUPPRESS_MS = 600;

export function installFastTap(root: HTMLElement): () => void {
  let fired: { btn: HTMLElement; at: number } | null = null;
  let pressed: HTMLElement | null = null;

  const unpress = () => {
    pressed?.classList.remove('pressed');
    pressed = null;
  };

  const fast = (btn: HTMLButtonElement) => {
    if (btn.dataset.tap === 'click') return false;
    const sc = btn.closest('.scrollable');
    // yapışık eylem çubuğu kaydırılmaz: hızlı olabilir
    if (sc && !btn.closest('.tk-btns,.dp-actions') && !(btn.parentElement === sc && getComputedStyle(btn).position === 'sticky')) return false;
    return true;
  };

  const down = (e: PointerEvent) => {
    if (e.button > 0) return;
    const btn = (e.target as Element | null)?.closest?.('button');
    if (!(btn instanceof HTMLButtonElement) || btn.disabled || !root.contains(btn)) return;
    unpress();
    pressed = btn;
    btn.classList.add('pressed');
    if (!fast(btn)) return;
    fired = { btn, at: performance.now() };
    btn.click();
  };

  const click = (e: MouseEvent) => {
    // detail 0: klavye veya programatik click → dokunma
    if (!fired || e.detail === 0) return;
    if (performance.now() - fired.at > SUPPRESS_MS) { fired = null; return; }
    // pointerdown'da zaten çalıştı: bu click (ve hayalet click) yutulur
    e.preventDefault();
    e.stopImmediatePropagation();
    fired = null;
  };

  root.addEventListener('pointerdown', down, true);
  window.addEventListener('click', click, true);
  for (const t of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(t, unpress, true);
  return () => {
    root.removeEventListener('pointerdown', down, true);
    window.removeEventListener('click', click, true);
    for (const t of ['pointerup', 'pointercancel', 'blur']) window.removeEventListener(t, unpress, true);
  };
}
