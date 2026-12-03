import { ICONS, type IconName } from './icons';
import { Save } from '../core/save';
import { ROOM_TITLES, isRoomId } from '../world/roomIds';
import { careerBadge, h, type UI } from './ui';

interface MenuItem {
  id: string;
  label: string;
  sub: string;
  icon: IconName;
  /** Yoksa öğe "Yakında" olarak kilitli gösterilir. */
  action?: () => void;
  primary?: boolean;
}

const LOCKED_LINES = [
  'Bu bölüm tersanede. Yakında denize iniyor.',
  'Kaptan bu kapıyı henüz açmadı. Yakında!',
  'Yapım aşamasında — masa örtüsü düzeltiliyor.',
];

function ago(at: number): string {
  const min = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (min < 1) return 'az önce';
  if (min < 60) return `${min} dk önce`;
  const hr = Math.round(min / 60);
  return hr < 24 ? `${hr} sa önce` : `${Math.round(hr / 24)} gün önce`;
}

function icon(name: IconName): HTMLElement {
  const s = h('span', { class: 'mi-icon' });
  s.innerHTML = ICONS[name];
  return s;
}

/** Ana menü DOM katmanı. Sahneyle birlikte takılır/sökülür. */
export class MainMenu {
  private el: HTMLElement | null = null;
  private offSheet: (() => void) | null = null;
  private lockedIdx = 0;

  constructor(private ui: UI) {}

  private items(): MenuItem[] {
    const ses = Save.get().session;
    const resume: MenuItem[] = ses && isRoomId(ses.room)
      ? [{ id: 'continue', label: 'Devam Et', sub: `${ROOM_TITLES[ses.room]} · ${ago(ses.at)}`, icon: 'shift', primary: true, action: () => this.ui.nav?.continue() }]
      : [];
    return [
      ...resume,
      { id: 'shift', label: 'Vardiyaya Başla', sub: resume.length ? 'Baştan, kabinden' : 'Kabinden köprüüstüne', icon: 'shift', primary: !resume.length, action: () => this.ui.nav?.cabin() },
      { id: 'tiktak', label: 'TikTak Macerası', sub: 'Köprüden geç, geri dön', icon: 'car', action: () => this.ui.nav?.tiktak() },
      { id: 'hunt', label: 'Yamukluk Avı', sub: 'Eğri ne varsa düzelt', icon: 'hunt', action: () => this.ui.nav?.hunt() },
      { id: 'cabin', label: 'Kaptanın Kabini', sub: 'Kişisel karargâh', icon: 'cabin', action: () => this.ui.nav?.cabin() },
      { id: 'achievements', label: 'Başarılar', sub: 'Kupa rafı', icon: 'trophy', action: () => this.ui.openAchievements() },
      { id: 'stats', label: 'İstatistikler', sub: 'Seyir defteri', icon: 'stats', action: () => this.ui.openStats() },
      { id: 'settings', label: 'Ayarlar', sub: 'Ses, grafik ve ekran', icon: 'settings', action: () => this.ui.openSettings() },
    ];
  }

  mount(): void {
    if (this.el) return;
    const title = h(
      'header',
      { class: 'menu-title' },
      h('div', { class: 'logo', role: 'heading', 'aria-level': '1', 'aria-label': 'Captain Yamuk' },
        h('span', { class: 'logo-top' }, 'CAPTAIN'),
        h('span', { class: 'logo-main' }, ...[...'YAMUK'].map((c, i) => h('i', { style: `--k:${i}` }, c))),
      ),
      h('p', { class: 'slogan' }, 'Gemiyi sabit tutmak kolay. Hayatı sabit tutmak zor.'),
      careerBadge(),
    );

    const list = h('nav', { class: 'menu-list', 'aria-label': 'Ana menü' });
    this.items().forEach((it, i) => {
      const locked = !it.action;
      const btn = h(
        'button',
        {
          class: `mi glass${it.primary ? ' primary' : ''}${locked ? ' locked' : ''}`,
          style: `--i:${i}`,
          'data-id': it.id,
          'aria-disabled': locked ? 'true' : 'false',
          'aria-label': locked ? `${it.label} — Yakında` : it.label,
        },
        icon(it.icon),
      );
      const badge = () => {
        const b = h('span', { class: 'mi-badge' }, h('span', { class: 'lk' }), 'Yakında');
        (b.firstChild as HTMLElement).innerHTML = ICONS.lock;
        return b;
      };
      const sub = h('small', {});
      if (locked && !it.primary) sub.append(badge());
      sub.append(it.sub);
      btn.append(h('span', { class: 'mi-text' }, h('b', {}, it.label), sub));
      if (locked) {
        if (it.primary) btn.append(badge());
      } else {
        const chev = h('span', { class: 'mi-chev' });
        chev.innerHTML = ICONS.chevron;
        btn.append(chev);
      }
      btn.addEventListener('click', () => {
        if (locked) {
          btn.classList.remove('wobble');
          void btn.offsetWidth;
          btn.classList.add('wobble');
          this.ui.toast(`${it.label}: ${LOCKED_LINES[this.lockedIdx++ % LOCKED_LINES.length]}`, undefined, true, 2600);
        } else {
          it.action!();
        }
      });
      list.append(btn);
    });

    const foot = h(
      'footer',
      { class: 'menu-foot' },
      'Bu oyun gerçek olaylardan esinlenmiştir. Yapım sırasında hiçbir masa örtüsü düz kalmamıştır.',
    );

    this.el = h('div', { class: 'menu' }, title, list, foot);
    this.ui.root.prepend(this.el);
    this.offSheet = this.ui.onSheet((open) => this.el?.classList.toggle('away', open));
  }

  unmount(): void {
    this.offSheet?.();
    this.offSheet = null;
    this.el?.remove();
    this.el = null;
  }
}
