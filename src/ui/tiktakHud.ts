import type { AchievementDef, LevelInfo } from '../game/career';
import { h } from './ui';

export interface TkState {
  rent: number;
  toll: number;
  damage: number;
  time: number;
  dist: number;
  mock: number;
  speedKmh: number;
  gear: string;
  progress: number;
  objective: string;
}

export interface TkMark {
  f: number;
  icon: string;
  label: string;
}

export interface TkReport {
  distance: number;
  time: number;
  rent: number;
  toll: number;
  tollCount: number;
  damage: number;
  bumps: number;
  mock: number;
  xp: number;
  plannerNew: boolean;
  achievements: AchievementDef[];
  before: LevelInfo;
  after: LevelInfo;
  bestTime: boolean;
}

export const fmtTL = (v: number): string => `${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
const fmtTime = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const fmtKm = (m: number) => `${(m / 1000).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;

const MOCK_LABELS: [number, string][] = [
  [0, 'Henüz kimse fark etmedi'],
  [20, 'Grupta ilk “?” atıldı'],
  [40, 'Kahkaha emojileri geliyor'],
  [60, 'Ekran görüntüsü alındı'],
  [80, 'Aile toplantısı gündemi'],
  [99.5, 'Torunlara anlatılacak'],
];
const mockLabel = (v: number) => {
  let l = MOCK_LABELS[0][1];
  for (const [t, s] of MOCK_LABELS) if (v >= t) l = s;
  return l;
};

function setText(el: HTMLElement, v: string): void {
  if (el.textContent !== v) el.textContent = v;
}

const VERDICTS = [
  'Varılan yer: başladığın yer. Navigasyon gururla “Hedefe ulaştınız” dedi.',
  'Kilometre başına mutluluk: tanımsız. Manzara güzeldi ama.',
  'Köprüyü iki kez ödedin, karşı yakada tek bir çay bile içmedin.',
  'Ekonomistler bu yolculuğu ders kitaplarına ekledi: “Fırsat maliyeti”.',
];

/** TikTak Macerası arayüzü. Sayaçlar yalnızca değişince DOM'a yazılır. */
export class TikTakHud {
  readonly el: HTMLElement;
  private rent = h('b', {});
  private toll = h('b', {});
  private time = h('b', {});
  private dist = h('b', {});
  private waste = h('b', { class: 'tk-waste' });
  private mockBar = h('i', {});
  private mockPct = h('b', { class: 'tk-mpct' });
  private mockLbl = h('span', { class: 'tk-mlbl' });
  private speed = h('b', {});
  private gear = h('span', { class: 'tk-gear' });
  private objective = h('div', { class: 'tk-obj' });
  private routeFill = h('i', { class: 'tk-route-fill' });
  private routeCar = h('span', { class: 'tk-route-car' }, '🚗');
  private routeEl: HTMLElement;
  private family = h('div', { class: 'tk-family', 'aria-live': 'polite' });
  private noticeEl = h('div', { class: 'tk-notice', hidden: true, role: 'status' });
  private cine = h('div', { class: 'tk-cine', hidden: true });
  private cineTitle = h('b', {});
  private cineSub = h('span', {});
  private overlay: HTMLElement | null = null;
  private timers = new Set<number>();
  private noticeTimer = 0;
  private lastWaste = -1;

  constructor(
    private parent: HTMLElement,
    controls: HTMLElement,
    marks: TkMark[],
  ) {
    const row = (lbl: string, val: HTMLElement) => h('div', { class: 'tk-row' }, h('span', { class: 'tk-lbl' }, lbl), val);
    const card = h(
      'div',
      { class: 'tk-card' },
      row('KİRALAMA', this.rent),
      row('KÖPRÜ', this.toll),
      row('SÜRE', this.time),
      row('MESAFE', this.dist),
      h('div', { class: 'tk-waste-box' }, h('span', { class: 'tk-lbl' }, 'GEREKSİZ HARCAMA'), this.waste, h('small', {}, 'fayda: 0,00 ₺')),
      h(
        'div',
        { class: 'tk-mock' },
        h('div', { class: 'tk-row' }, h('span', { class: 'tk-lbl' }, 'AİLENİN DALGA SEVİYESİ'), this.mockPct),
        h('div', { class: 'tk-mbar' }, this.mockBar),
        this.mockLbl,
      ),
    );
    this.routeEl = h('div', { class: 'tk-route' }, h('div', { class: 'tk-route-track' }, this.routeFill), this.routeCar);
    for (const m of marks) {
      const el = h('span', { class: 'tk-mark', title: m.label }, m.icon);
      el.style.left = `${m.f * 100}%`;
      this.routeEl.append(el);
    }
    this.cine.append(h('div', { class: 'tk-bar top' }), h('div', { class: 'tk-bar bot' }), h('div', { class: 'tk-cine-title' }, this.cineTitle, this.cineSub));
    this.el = h(
      'div',
      { class: 'tk-hud' },
      this.cine,
      card,
      h('div', { class: 'tk-top' }, this.routeEl, this.objective),
      this.family,
      h('div', { class: 'tk-speedo' }, this.speed, h('small', {}, 'km/sa'), this.gear),
      this.noticeEl,
      controls,
    );
    parent.append(this.el);
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  update(s: TkState): void {
    setText(this.rent, fmtTL(s.rent));
    setText(this.toll, fmtTL(s.toll));
    setText(this.time, fmtTime(s.time));
    setText(this.dist, fmtKm(s.dist));
    const waste = s.rent + s.toll + s.damage;
    setText(this.waste, fmtTL(waste));
    if (Math.floor(waste / 50) !== Math.floor(this.lastWaste / 50) && this.lastWaste >= 0) {
      this.waste.classList.remove('bump');
      void this.waste.offsetWidth;
      this.waste.classList.add('bump');
    }
    this.lastWaste = waste;
    this.mockBar.style.transform = `scaleX(${Math.max(0.02, s.mock / 100)})`;
    setText(this.mockPct, `%${Math.round(s.mock)}`);
    setText(this.mockLbl, mockLabel(s.mock));
    setText(this.speed, String(Math.round(Math.abs(s.speedKmh))));
    setText(this.gear, s.gear);
    setText(this.objective, s.objective);
    const p = Math.max(0, Math.min(1, s.progress));
    this.routeFill.style.transform = `scaleX(${p})`;
    this.routeCar.style.left = `${p * 100}%`;
  }

  notice(text: string, kind: 'ok' | 'warn' | 'cash' = 'ok', ms = 2200): void {
    const n = this.noticeEl;
    n.textContent = text;
    n.dataset.k = kind;
    n.hidden = false;
    n.style.animation = 'none';
    void n.offsetWidth;
    n.style.animation = '';
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => (n.hidden = true), ms);
  }

  familyMessage(sender: string, text: string, hot = false): void {
    const el = h(
      'div',
      { class: `tk-msg${hot ? ' hot' : ''}` },
      h('div', { class: 'tk-msg-head' }, h('span', { class: 'tk-av' }, sender[0]), h('b', {}, 'Aile Grubu'), h('span', {}, `· ${sender}`)),
      h('p', {}, text),
    );
    this.family.prepend(el);
    while (this.family.children.length > 2) this.family.lastElementChild!.remove();
    this.later(() => {
      el.classList.add('leaving');
      this.later(() => el.remove(), 300);
    }, 5500);
  }

  cinematic(on: boolean, title = '', sub = ''): void {
    if (on) {
      this.cineTitle.textContent = title;
      this.cineSub.textContent = sub;
      this.cine.hidden = false;
      this.cine.classList.remove('out');
      this.el.classList.add('cine-on');
    } else if (!this.cine.hidden) {
      this.cine.classList.add('out');
      this.el.classList.remove('cine-on');
      this.later(() => {
        if (this.cine.classList.contains('out')) this.cine.hidden = true;
      }, 600);
    }
  }

  private openOverlay(panel: HTMLElement): void {
    this.closeOverlay();
    this.overlay = h('div', { class: 'overlay tk-overlay' }, panel);
    this.parent.append(this.overlay);
  }

  closeOverlay(): void {
    this.overlay?.remove();
    this.overlay = null;
  }

  showBriefing(touch: boolean, onStart: () => void): void {
    const li = (b: string, t: string) => h('li', {}, h('b', {}, b), ' ', t);
    const panel = h(
      'div',
      { class: 'panel glass scrollable tk-brief' },
      h('h2', {}, 'TikTak Macerası'),
      h('p', {}, 'Havalimanına indin. Bir TikTak kirala, otoyola çık, asma köprüden geç… ve geri dön. Neden? Çünkü yapabilirsin.'),
      h(
        'ul',
        { class: 'tk-list' },
        touch ? li('Sol:', 'direksiyon — sürükle.') : li('A / D, ← / →:', 'direksiyon.'),
        touch ? li('Sağ:', 'GAZ ve FREN (durunca geri vites).') : li('W / ↑:', 'gaz.  S / ↓ / Boşluk: fren, durunca geri.'),
        li('Korna:', touch ? '📯 düğmesi.' : 'H.'),
        li('Görev:', 'güzergâhı tamamla, aracı otoparktaki İADE alanına bırak.'),
        li('Sayaçlar:', 'kira, köprü ve her şey canlı işler. Ücretler mizahidir.'),
      ),
      h('button', { class: 'btn primary', onclick: () => { this.closeOverlay(); onStart(); } }, 'Kontağı çevir'),
    );
    this.openOverlay(panel);
  }

  showReport(r: TkReport, onRetry: () => void, onMenu: () => void): void {
    const stat = (label: string, value: string, cls = '') => h('div', { class: `stat ${cls}`.trim() }, h('b', {}, value), h('span', {}, label));
    const total = r.rent + r.toll + r.damage;
    const { before, after } = r;
    const fill = h('i', {});
    const leveled = after.level > before.level;
    fill.style.transform = `scaleX(${leveled ? 0 : Math.max(0.02, before.progress)})`;
    requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.transform = `scaleX(${Math.max(0.02, after.progress)})`)));
    const gained = after.xp - before.xp;
    const badge = h(
      'div',
      { class: `tk-badge${r.plannerNew ? ' new' : ''}` },
      h('span', { class: 'tk-cup' }, '🏆'),
      h('div', {}, h('small', {}, r.plannerNew ? 'YENİ BAŞARI' : 'BAŞARI (zaten sende)'), h('b', {}, 'Asrın Ulaşım Planlamacısı'), h('p', {}, 'Hiçbir yere varmadan yolculuğunu başarıyla tamamladın.')),
    );
    const others = r.achievements.filter((a) => a.id !== 'transportPlanner');
    const panel = h(
      'div',
      { class: 'panel glass scrollable tk-report' },
      h('h2', {}, 'Yolculuk Tamamlandı'),
      badge,
      ...others.map((d) => h('div', { class: 'ach-chip' }, h('span', {}, '🏆'), h('b', {}, d.title), h('small', {}, d.text))),
      h('p', { class: 'tk-verdict' }, VERDICTS[Math.floor(Math.random() * VERDICTS.length)]),
      h(
        'div',
        { class: 'stats' },
        stat('Gidilen mesafe', fmtKm(r.distance)),
        stat('Süre', fmtTime(r.time) + (r.bestTime ? ' ★' : '')),
        stat('Varılan yer', 'Başladığın yer'),
        stat('Kiralama', fmtTL(r.rent)),
        stat(`Köprü (${r.tollCount}×)`, fmtTL(r.toll)),
        stat(r.bumps ? `Kaporta (${r.bumps} sürtme)` : 'Kaporta', fmtTL(r.damage)),
        stat('Harcanan para', fmtTL(total), 'hot'),
        stat('Elde edilen fayda', '0,00 ₺', 'zero'),
        stat('Aile dalgası', `%${Math.round(r.mock)}`),
      ),
      h(
        'div',
        { class: 'tk-rank' },
        h('div', { class: 'rk-head' }, h('span', { class: 'rk-lv' }, `Sv. ${after.level}`), h('b', {}, after.rank), h('span', { class: 'rk-xp' }, `+${gained} XP`)),
        h('div', { class: 'rk-bar' }, fill),
        h('small', {}, after.next === null ? `${after.xp} XP` : `${after.xp - after.floor} / ${after.next - after.floor} XP · yolculuk +${r.xp}`),
      ),
      h('div', { class: 'tk-btns' }, h('button', { class: 'btn primary', onclick: onRetry }, 'Yine kirala'), h('button', { class: 'btn ghost', onclick: onMenu }, 'Ana menü')),
    );
    this.openOverlay(panel);
  }

  dispose(): void {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear();
    window.clearTimeout(this.noticeTimer);
    this.closeOverlay();
    this.el.remove();
  }
}
