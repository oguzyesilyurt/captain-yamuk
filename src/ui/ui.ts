import { Audio } from '../game/audio';
import type { Engine } from '../core/engine';
import { QUALITY_LABELS, isTouchDevice, resolveQuality } from '../core/quality';
import { Save, type QualitySetting } from '../core/save';
import type { GameScene } from '../core/scene';
import { ACHIEVEMENTS, levelInfo } from '../game/career';
import { DailyChecklist } from './dailyChecklist';
import { interruptControls } from '../game/pointerTrack';
import { installFastTap } from './fastTap';
import { fullscreenSupported, isFullscreen, isIOS, isStandalone, setFullscreen } from '../platform/device';

type Attrs = Record<string, string | boolean | ((e: Event) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v);
    else if (typeof v === 'boolean') el.toggleAttribute(k, v);
    else el.setAttribute(k, v);
  }
  el.append(...children);
  return el;
}

function toggle(label: string, get: () => boolean, set: (v: boolean) => void): HTMLElement {
  const btn = h('button', { class: 'toggle', role: 'switch', 'aria-label': label });
  const sync = () => btn.setAttribute('aria-checked', String(get()));
  btn.addEventListener('click', () => {
    set(!get());
    sync();
  });
  sync();
  return h('div', { class: 'row' }, h('span', {}, label), btn);
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Paneli animasyonla gösterir/gizler. */
function showAnimated(el: HTMLElement): void {
  el.classList.remove('leaving');
  el.hidden = false;
}
function hideAnimated(el: HTMLElement, done?: () => void): void {
  if (el.hidden) return;
  if (reducedMotion()) {
    el.hidden = true;
    done?.();
    return;
  }
  el.classList.add('leaving');
  window.setTimeout(() => {
    if (!el.classList.contains('leaving')) return; // bu arada yeniden açıldı
    el.classList.remove('leaving');
    el.hidden = true;
    done?.();
  }, 240);
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} dk`;
  return `${Math.floor(m / 60)} sa ${m % 60} dk`;
}

export interface Navigation {
  menu(): void;
  /** Kayıtlı gemi içi oturumdan devam */
  continue(): void;
  shift(): void;
  /** Köprüüstünden gemiyi sürerek sonraki çalışma noktasına git */
  transit(): void;
  bridge(): void;
  cabin(): void;
  hunt(): void;
  tiktak(): void;
}

/** Oyun arayüzü kabuğu: paneller (ayarlar/istatistik), duraklatma, dikey uyarısı, FPS ve bildirimler. */
export class UI {
  /** Sahne geçişleri (main.ts tarafından atanır). */
  nav: Navigation | null = null;
  private veil = h('div', { class: 'veil', hidden: true }, h('div', { class: 'veil-spin' }), h('span', {}, 'Yükleniyor…'));
  private busy = false;
  readonly root = document.getElementById('ui')!;
  private fps = h('div', { class: 'fps', hidden: true });
  private hudTop: HTMLElement;
  private pauseOverlay: HTMLElement;
  private sheet: HTMLElement;
  private rotateOverlay: HTMLElement;
  private toastEl = h('div', { class: 'toast', hidden: true, role: 'status' });
  private toastTimer: number | undefined;
  private needsLandscape = false;
  private mode: 'game' | 'menu' = 'game';
  private sheetListeners = new Set<(open: boolean) => void>();
  private daily: DailyChecklist;

  constructor(private engine: Engine) {
    this.daily = new DailyChecklist(this.root);
    installFastTap(this.root);
    engine.onSecond(() => this.daily.refresh());
    const pauseBtn = h('button', { class: 'btn round ghost', 'aria-label': 'Duraklat', title: 'Duraklat (Esc)', onclick: () => this.showPause() });
    pauseBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="6.5" y="5" width="3.6" height="14" rx="1.4" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.4" fill="currentColor"/></svg>';
    this.hudTop = h('div', { class: 'hud-top-right' }, pauseBtn);
    this.root.append(this.fps, this.hudTop);

    this.pauseOverlay = h(
      'div',
      { class: 'overlay', hidden: true },
      h(
        'div',
        { class: 'panel glass' },
        h('h2', {}, 'Duraklatıldı'),
        h('p', {}, 'Kaptan çay molasında. Hazır olduğunda devam et.'),
        h('button', { class: 'btn primary', onclick: () => this.hidePause() }, 'Devam et'),
        h('button', { class: 'btn ghost', onclick: () => { this.hidePause(); this.openSettings(); } }, 'Ayarlar'),
        h('button', { class: 'btn ghost', onclick: () => { this.hidePause(); this.nav?.menu(); } }, 'Ana menüye dön'),
      ),
    );
    this.sheet = h('div', { class: 'overlay sheet', hidden: true });
    this.sheet.addEventListener('pointerdown', (e) => {
      if (e.target === this.sheet) this.closeSheet();
    });

    this.rotateOverlay = h(
      'div',
      { class: 'overlay rotate', hidden: true },
      h('div', { class: 'phone' }),
      h('h2', {}, 'Telefonu yan çevir'),
      h('p', { class: 'hint' }, 'Captain Yamuk yatay ekranda oynanır.'),
      ...(isIOS() ? [] : [h('p', { class: 'hint small' }, 'Dokun: tam ekran ve yatay kilit')]),
    );
    this.rotateOverlay.setAttribute('role', 'alertdialog');
    this.rotateOverlay.setAttribute('aria-label', 'Telefonu yan çevir');

    this.root.append(this.pauseOverlay, this.sheet, this.rotateOverlay, this.toastEl, this.veil);

    engine.onSecond((s) => {
      if (this.fps.hidden) return;
      this.fps.textContent =
        `${s.fps.toFixed(0)} FPS  ${resolveQuality(Save.settings.quality).level}\n` +
        `ölçek ${(s.scale * 100).toFixed(0)}%  pr ${s.pixelRatio.toFixed(2)}\n` +
        `çizim ${s.drawCalls}  üçgen ${s.triangles}`;
    });
    this.fps.hidden = !Save.settings.showFps;

    const portrait = window.matchMedia('(orientation: portrait)');
    portrait.addEventListener('change', () => this.updateRotate());
    window.addEventListener('resize', () => this.updateRotate());
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.busy) return;
      // açık telefonu sahne kapatır (Esc = telefonu kapat, duraklatma değil)
      if (this.root.querySelector('.ph-ov:not([hidden]), .dl-panel')) return;
      if (!this.sheet.hidden) this.closeSheet();
      else if (this.mode === 'menu') return;
      else if (this.pauseOverlay.hidden) this.showPause();
      else this.hidePause();
    });
  }

  /** Etkin sahneye göre arayüz modu. */
  setScene(s: GameScene): void {
    this.daily.setScene(s.id);
    this.mode = s.hud;
    this.hudTop.hidden = s.hud === 'menu';
    this.root.classList.toggle('ui-menu', s.hud === 'menu');
    this.needsLandscape = s.requiresLandscape;
    if (this.mode === 'menu') this.hidePause();
    this.updateRotate();
  }

  /** Sahne yüklenirken perde gösterir; aynı anda tek geçiş. */
  async transition(run: () => Promise<unknown>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    interruptControls();
    this.hideToast();
    this.closeSheet();
    showAnimated(this.veil);
    try {
      // perde görünür olsun diye bir kare bekle
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      await run();
    } catch (err) {
      console.error(err);
      this.toast('Sahne yüklenemedi. Sayfayı yenilemeyi dene.', undefined, true, 5000);
    } finally {
      this.busy = false;
      hideAnimated(this.veil);
    }
  }

  get sheetOpen(): boolean {
    return !this.sheet.hidden;
  }

  onSheet(l: (open: boolean) => void): () => void {
    this.sheetListeners.add(l);
    return () => this.sheetListeners.delete(l);
  }

  private updateRotate(): void {
    const portrait = window.innerHeight > window.innerWidth;
    const show = this.needsLandscape && portrait && isTouchDevice();
    if (show === !this.rotateOverlay.hidden) return;
    this.rotateOverlay.hidden = !show;
    if (show) this.engine.pause('orientation');
    else this.engine.resume('orientation');
  }

  /** Oyun modunda duraklatma menüsü; menüde yalnızca motoru durdurur (arka plan). */
  showPause(): void {
    if (this.mode === 'menu' || !this.sheet.hidden) return;
    interruptControls();
    showAnimated(this.pauseOverlay);
    this.engine.pause('user');
  }

  hidePause(): void {
    this.pauseOverlay.hidden = true;
    this.engine.resume('user');
  }

  /** Cam efektli panel açar. Oyun modunda motor duraklar; menüde sahne akmaya devam eder. */
  openSheet(title: string, body: Node[], onBack?: () => void): void {
    interruptControls();
    this.pauseOverlay.hidden = true;
    if (this.mode === 'game') this.engine.pause('user');
    const back = h('button', { class: 'btn round ghost back', 'aria-label': 'Geri', onclick: () => { this.closeSheet(); onBack?.(); } }, svgBack());
    const panel = h('div', { class: 'panel glass scrollable' }, h('header', { class: 'sheet-head' }, back, h('h2', {}, title)), ...body);
    this.sheet.replaceChildren(panel);
    const wasOpen = !this.sheet.hidden;
    showAnimated(this.sheet);
    if (!wasOpen) for (const l of this.sheetListeners) l(true);
  }

  closeSheet(): void {
    if (this.sheet.hidden || this.sheet.classList.contains('leaving')) return;
    for (const l of this.sheetListeners) l(false);
    hideAnimated(this.sheet, () => {
      if (this.mode === 'game') this.engine.resume('user');
    });
  }

  openSettings(): void {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Grafik kalitesi' });
    const levels: QualitySetting[] = ['auto', 'low', 'medium', 'high'];
    const syncSeg = () => {
      for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.q === Save.settings.quality));
    };
    for (const q of levels) {
      const b = h('button', { 'data-q': q }, QUALITY_LABELS[q]);
      b.addEventListener('click', () => {
        Save.setSetting('quality', q);
        this.engine.applyQuality(resolveQuality(q));
        syncSeg();
      });
      seg.append(b);
    }
    syncSeg();

    const body: Node[] = [
      h('div', { class: 'row' }, h('span', {}, 'Grafik kalitesi'), seg),
      h('p', { class: 'hint' }, 'Kenar yumuşatma (antialias) değişikliği bir sonraki açılışta uygulanır.'),
      toggle('FPS göstergesi', () => Save.settings.showFps, (v) => {
        Save.setSetting('showFps', v);
        this.fps.hidden = !v;
      }),
    ];
    for (const [key, label] of [['musicVolume', 'Müzik sesi'], ['sfxVolume', 'Efekt sesi']] as const) {
      const input = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(Save.settings[key]), 'aria-label': label });
      const value = h('output', {}, `${Math.round(Save.settings[key] * 100)}%`);
      input.addEventListener('input', () => { Save.setSetting(key, Number(input.value)); value.textContent = `${Math.round(Number(input.value) * 100)}%`; });
      body.push(h('label', { class: 'row volume-row' }, h('span', {}, label), input, value));
    }
    {
      const input = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(Save.settings.motion), 'aria-label': 'Hareket hassasiyeti' });
      const value = h('output', {}, `${Math.round(Save.settings.motion * 100)}%`);
      input.addEventListener('input', () => { Save.setSetting('motion', Number(input.value)); value.textContent = `${Math.round(Number(input.value) * 100)}%`; });
      body.push(h('label', { class: 'row volume-row' }, h('span', {}, 'Hareket hassasiyeti'), input, value));
      body.push(h('p', { class: 'hint' }, 'Gemi içindeki yalpa ve kamera sallantısı. %0: kapalı (baş dönmesine karşı).'));
    }
    if (fullscreenSupported()) body.push(toggle('Tam ekran', isFullscreen, (v) => void setFullscreen(v)));
    if (!Save.persistent) body.push(h('p', { class: 'hint' }, '⚠ Tarayıcı yerel kayda izin vermiyor; ilerleme kaydedilmeyecek.'));
    body.push(h('button', { class: 'btn primary', onclick: () => this.closeSheet() }, 'Tamam'));
    this.openSheet('Ayarlar', body);
  }

  /** Başarılar: açılanlar tarihli, kilitliler nasıl açılacağıyla; henüz oynanamayan modlar "Yakında". */
  openAchievements(): void {
    const got = Save.get().achievements;
    const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
    const fmt = (t: number) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
    const list = h(
      'div',
      { class: 'ach-grid' },
      ...ACHIEVEMENTS.map((a) => {
        const u = got[a.id];
        const soon = !u && a.mode;
        return h(
          'div',
          { class: `ach-card${u ? ' on' : ''}${soon ? ' soon' : ''}` },
          h('span', { class: 'ach-cup' }, u ? '🏆' : '🔒'),
          h(
            'div',
            {},
            h('b', {}, a.title),
            h('p', {}, u ? a.text : a.how),
            h('small', {}, u ? `${fmt(u.unlockedAt)} · +${a.xp} XP` : soon ? `Yakında · ${a.mode === 'tiktak' ? 'TikTak Macerası' : 'Yamukluk Avı'}` : `+${a.xp} XP`),
          ),
        );
      }),
    );
    this.openSheet('Başarılar', [
      careerBadge(),
      h('p', { class: 'hint' }, `${n} / ${ACHIEVEMENTS.length} başarı açıldı.`),
      list,
      h('button', { class: 'btn primary', onclick: () => this.closeSheet() }, 'Tamam'),
    ]);
  }

  /** Gerçek, yerelde tutulan istatistikler. */
  openStats(): void {
    const st = Save.get().stats;
    const stat = (label: string, value: string) => h('div', { class: 'stat' }, h('b', {}, value), h('span', {}, label));
    const created = new Date(Save.get().meta.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
    this.openSheet('İstatistikler', [
      careerBadge(),
      h(
        'div',
        { class: 'stats' },
        stat('Oturum', String(st.sessions ?? 0)),
        stat('Toplam oyun süresi', formatDuration(st.playTimeSec ?? 0)),
        stat('Başarı', `${ACHIEVEMENTS.filter((a) => Save.isUnlocked(a.id)).length} / ${ACHIEVEMENTS.length}`),
        stat('Kuzen mesajı', String(st.familyMsgs ?? 0)),
        stat('Vardiya', String(st.dpShifts ?? 0)),
        stat('Tamamlanan', String(st.dpCompleted ?? 0)),
        stat('En iyi vardiya', st.dpBestScore !== undefined ? String(st.dpBestScore) : '—'),
        stat('DP süresi', formatDuration(st.dpTimeSec ?? 0)),
        stat('Atlatılan olay', String(st.dpEvents ?? 0)),
        stat('Kabin ziyareti', String(st.cabinVisits ?? 0)),
        stat('Av oturumu', String(st.huntRuns ?? 0)),
        stat('Tablo düzeltme', String(st.paintingFixes ?? 0)),
        stat('Düzeltilen nesne', String(st.huntFixes ?? 0)),
        stat('Av XP', String(st.huntXp ?? 0)),
        stat('Radar taraması', String(st.huntScans ?? 0)),
        stat('Konum kaybı', String(st.dpFailed ?? 0)),
        stat('Transit seyri', String(st.transits ?? 0)),
        stat('Kurtarma', String(st.rescues ?? 0)),
        stat('Beybaba’ya yakalanma', String(st.beybabaCaught ?? 0)),
        stat('TikTak yolculuğu', `${st.tiktakDone ?? 0} / ${st.tiktakRuns ?? 0}`),
        stat('Boşa gidilen yol', `${((st.tiktakMeters ?? 0) / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`),
        stat('Gereksiz harcama', `${Math.round(st.tiktakSpent ?? 0).toLocaleString('tr-TR')} ₺`),
        stat('Köprü geçişi', String(st.tiktakTolls ?? 0)),
        stat('En hızlı TikTak', st.tiktakBestSec !== undefined ? `${Math.floor(st.tiktakBestSec / 60)}:${String(st.tiktakBestSec % 60).padStart(2, '0')}` : '—'),
      ),
      h('p', { class: 'hint' }, `İlk açılış: ${created}.`),
      h('button', { class: 'btn primary', onclick: () => this.closeSheet() }, 'Tamam'),
    ]);
  }

  /** Alt bildirim; aksiyon butonu isteğe bağlı. `autoHideMs` verilirse kendiliğinden kapanır. */
  toast(text: string, action?: { label: string; run: () => void }, dismissible = true, autoHideMs = 0): void {
    Audio.notify();
    const children: Node[] = [h('span', {}, text)];
    if (action) children.push(h('button', { class: 'btn primary', onclick: () => { this.hideToast(); action.run(); } }, action.label));
    if (dismissible) children.push(h('button', { class: 'btn ghost', 'aria-label': 'Kapat', onclick: () => this.hideToast() }, '✕'));
    this.toastEl.replaceChildren(...children);
    this.toastEl.classList.remove('leaving');
    this.toastEl.hidden = false;
    // animasyonu yeniden başlat
    this.toastEl.style.animation = 'none';
    void this.toastEl.offsetWidth;
    this.toastEl.style.animation = '';
    window.clearTimeout(this.toastTimer);
    if (autoHideMs > 0) this.toastTimer = window.setTimeout(() => this.hideToast(), autoHideMs);
  }

  hideToast(): void {
    window.clearTimeout(this.toastTimer);
    hideAnimated(this.toastEl);
  }

  /** iOS Safari'de "Ana Ekrana Ekle" yönlendirmesi (bir kez, kapatılabilir). */
  maybeShowIosInstallHint(): void {
    if (!isIOS() || isStandalone() || Save.get().meta.installHintDismissed) return;
    this.toast('Tam ekran oynamak için: Paylaş ⎋ → “Ana Ekrana Ekle”', {
      label: 'Tamam',
      run: () => Save.update((d) => (d.meta.installHintDismissed = true)),
    });
  }
}

/** Seviye, rütbe ve seviye içi XP çubuğu (gerçek kayıttan). */
export function careerBadge(): HTMLElement {
  const L = levelInfo(Save.get().progress.xp);
  const bar = h('i', {});
  bar.style.transform = `scaleX(${Math.max(0.02, L.progress)})`;
  return h(
    'div',
    { class: 'career' },
    h('span', { class: 'cr-lv' }, `Sv. ${L.level}`),
    h(
      'div',
      { class: 'cr-body' },
      h('b', {}, L.rank),
      h('div', { class: 'cr-bar' }, bar),
      h('small', {}, L.next === null ? `${L.xp} XP` : `${L.xp - L.floor} / ${L.next - L.floor} XP · toplam ${L.xp}`),
    ),
  );
}

function svgBack(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.innerHTML = '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
  return svg;
}
