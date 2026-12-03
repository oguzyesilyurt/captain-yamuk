import { Save, type ChatEntry } from '../core/save';
import { cousinMessage, GROUP_NAME, type CousinLine } from '../game/cousins/cousins';
import { FEED, FEED_APP, GALLERY } from '../game/cousins/feed';
import { mediaEl } from '../game/cousins/media';
import { Audio } from '../game/audio';
import { vibrate } from '../platform/device';
import { cousinBody } from './cousinBubble';
import { ICONS } from './icons';
import { h } from './ui';
import './phone.css';

type Tab = 'chat' | 'feed' | 'gallery';
const ME = 'Kaptan';
const QUICK = ['👍', 'Gemi dümdüz!', 'Nöbetteyim, sonra yazarım.'];

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
const hhmm = (t: number) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (t: number) => (sameDay(t, Date.now()) ? 'Bugün' : sameDay(t, Date.now() - 864e5) ? 'Dün' : new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }));

export function unreadCount(): number {
  const d = Save.get();
  return d.chat.filter((c) => c.at > d.meta.chatSeen && c.from !== ME).length;
}

/**
 * Kaptanın telefonu: Kuzenler sohbeti (geçmiş + hızlı cevap), uydurma sosyal akış ve
 * yamuk fotoğraf galerisi. Açıkken kaptan telefona bakar (sahne `onToggle` ile yapar).
 */
export class Phone {
  readonly button: HTMLButtonElement;
  readonly peekEl = h('div', { class: 'ph-peek', hidden: true, role: 'status' });
  readonly panel: HTMLElement;
  private badge = h('span', { class: 'ph-badge', hidden: true });
  private body = h('div', { class: 'ph-body scrollable' });
  private foot = h('div', { class: 'ph-foot' });
  private title = h('b', {});
  private clock = h('span', { class: 'ph-clock' });
  private tabs: Record<Tab, HTMLButtonElement>;
  private tab: Tab = 'chat';
  private timers = new Set<number>();
  private peekTimer = 0;
  private replying = false;

  constructor(private onToggle: (open: boolean) => void) {
    const ico = h('span', { class: 'ph-ico' });
    ico.innerHTML = ICONS.phone;
    this.button = h('button', { class: 'ph-btn btn round ghost', 'aria-label': 'Telefon', title: 'Telefon (P)', onclick: () => this.toggle() }, ico, this.badge);
    const tab = (id: Tab, label: string, ico: string) =>
      h('button', { class: 'ph-tab', role: 'tab', 'aria-label': label, onclick: () => this.show(id) }, h('span', {}, ico), h('small', {}, label));
    this.tabs = { chat: tab('chat', GROUP_NAME, '💬'), feed: tab('feed', FEED_APP, '🌊'), gallery: tab('gallery', 'Galeri', '🖼️') };
    this.panel = h(
      'div',
      { class: 'ph-ov', hidden: true, role: 'dialog', 'aria-label': 'Kaptanın telefonu' },
      h(
        'div',
        { class: 'ph-device' },
        h('div', { class: 'ph-status' }, this.clock, h('span', { class: 'ph-notch' }), h('span', {}, '▂▄▆ 🔋')),
        h('div', { class: 'ph-head' }, this.title, h('button', { class: 'ph-close', 'aria-label': 'Telefonu kapat', onclick: () => this.close() }, '✕')),
        this.body,
        this.foot,
        h('nav', { class: 'ph-tabs', role: 'tablist' }, this.tabs.chat, this.tabs.feed, this.tabs.gallery),
      ),
    );
    this.refreshBadge();
  }

  get isOpen(): boolean {
    return !this.panel.hidden;
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(tab: Tab = this.tab): void {
    if (this.isOpen) return this.show(tab);
    this.panel.hidden = false;
    this.hidePeek();
    this.onToggle(true);
    this.show(unreadCount() > 0 ? 'chat' : tab);
  }

  close(): void {
    if (!this.isOpen) return;
    this.panel.hidden = true;
    this.onToggle(false);
  }

  /** Yeni Kuzenler mesajı geldi: telefon kapalıysa küçük önizleme + rozet. */
  incoming(line: CousinLine): void {
    this.refreshBadge();
    if (this.isOpen) {
      if (this.tab === 'chat') this.renderChat(true);
      return;
    }
    vibrate(30, Save.settings.vibration);
    Audio.notify();
    this.peekEl.replaceChildren(...cousinBody(line, { px: line.media?.startsWith('st:') ? 36 : 40 }));
    this.peekEl.hidden = false;
    window.clearTimeout(this.peekTimer);
    this.peekTimer = window.setTimeout(() => this.hidePeek(), 4200);
  }

  refreshBadge(): void {
    const n = unreadCount();
    this.badge.hidden = n === 0;
    this.badge.textContent = n > 9 ? '9+' : String(n);
    this.button.setAttribute('aria-label', n ? `Telefon, ${n} okunmamış mesaj` : 'Telefon');
  }

  private hidePeek(): void {
    window.clearTimeout(this.peekTimer);
    this.peekEl.hidden = true;
  }

  private show(tab: Tab): void {
    this.tab = tab;
    for (const [id, b] of Object.entries(this.tabs)) b.setAttribute('aria-selected', String(id === tab));
    this.clock.textContent = hhmm(Date.now());
    this.foot.replaceChildren();
    this.body.scrollTop = 0;
    if (tab === 'chat') this.renderChat(false);
    else if (tab === 'feed') this.renderFeed();
    else this.renderGallery();
  }

  // ---------------------------------------------------------------- sohbet
  private renderChat(keepScroll: boolean): void {
    this.title.textContent = `${GROUP_NAME} · 8 kişi`;
    const chat = Save.get().chat.slice(-80);
    const list = h('div', { class: 'ph-chat' });
    let prev = 0;
    if (!chat.length) list.append(h('p', { class: 'ph-empty' }, 'Henüz mesaj yok. Gemi düz gidiyor olmalı… ya da kuzenler uyuyor.'));
    for (const c of chat) {
      if (!prev || !sameDay(prev, c.at)) list.append(h('div', { class: 'ph-day' }, dayLabel(c.at)));
      prev = c.at;
      list.append(this.bubble(c));
    }
    const atBottom = this.body.scrollHeight - this.body.scrollTop - this.body.clientHeight < 40;
    this.body.replaceChildren(list);
    if (!keepScroll || atBottom) {
      this.body.scrollTop = this.body.scrollHeight;
      // görseller/animasyon yerleşince bir kez daha en alta
      requestAnimationFrame(() => (this.body.scrollTop = this.body.scrollHeight));
    }
    Save.update((d) => { d.meta.chatSeen = Date.now(); });
    this.refreshBadge();
    if (!this.foot.childElementCount) {
      this.foot.append(
        ...QUICK.map((q) => h('button', { class: 'ph-quick', 'data-tap': 'click', onclick: () => this.reply(q) }, q)),
      );
    }
    this.foot.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = this.replying));
  }

  private bubble(c: ChatEntry): HTMLElement {
    const mine = c.from === ME;
    const el = h('div', { class: `ph-msg${mine ? ' me' : ''}` });
    if (mine) el.append(h('p', {}, c.text));
    else el.append(...cousinBody(c, { group: false, px: c.media?.startsWith('st:') ? 72 : 120 }));
    el.append(h('time', {}, hhmm(c.at)));
    return el;
  }

  /** Hızlı cevap: kaptan yazar, kısa süre sonra bir kuzen karşılık verir. */
  private reply(text: string): void {
    if (this.replying) return;
    this.replying = true;
    Save.pushChat({ at: Date.now(), from: ME, text });
    this.renderChat(false);
    this.later(() => {
      this.replying = false;
      const line = cousinMessage('any');
      Audio.notify();
      if (this.isOpen && this.tab === 'chat') this.renderChat(true);
      else this.incoming(line);
    }, 1400);
  }

  // ---------------------------------------------------------------- akış
  private renderFeed(): void {
    this.title.textContent = FEED_APP;
    const liked = new Set(Save.get().meta.feedLikes);
    const list = h('div', { class: 'ph-feed' });
    for (const p of FEED) {
      const on = liked.has(p.id);
      const count = h('span', {}, String(p.likes + (on ? 1 : 0)));
      const like = h('button', { class: `ph-like${on ? ' on' : ''}`, 'data-tap': 'click', 'aria-pressed': String(on), 'aria-label': `${p.user} gönderisini beğen` }, h('i', {}, '♥'), count);
      like.addEventListener('click', () => {
        const now = !like.classList.contains('on');
        like.classList.toggle('on', now);
        like.setAttribute('aria-pressed', String(now));
        count.textContent = String(p.likes + (now ? 1 : 0));
        Save.update((d) => {
          d.meta.feedLikes = now ? [...new Set([...d.meta.feedLikes, p.id])] : d.meta.feedLikes.filter((x) => x !== p.id);
        });
      });
      const media = p.media ? mediaEl(p.media, p.media.startsWith('st:') ? 110 : 200, p.text) : null;
      list.append(
        h(
          'article',
          { class: 'ph-post' },
          h('header', {}, h('span', { class: 'cz-av', style: `background:${p.color}` }, p.user[0]), h('b', {}, p.user), h('small', {}, `${p.handle} · ${p.ago}`)),
          h('p', {}, p.text),
          ...(media ? [media] : []),
          h('footer', {}, like),
        ),
      );
    }
    this.body.replaceChildren(list);
  }

  // ---------------------------------------------------------------- galeri
  private renderGallery(): void {
    this.title.textContent = 'Galeri · Yamuklar';
    const fromChat = new Set(Save.get().chat.map((c) => c.media).filter((m): m is string => !!m && m.startsWith('img:')));
    const grid = h('div', { class: 'ph-grid' });
    for (const g of GALLERY) {
      const img = mediaEl(g.media, 92, g.caption);
      if (!img) continue;
      const b = h('button', { class: 'ph-shot', 'data-tap': 'click', 'aria-label': g.caption, onclick: () => this.viewPhoto(g.media, g.caption) }, img);
      if (fromChat.has(g.media)) b.append(h('small', {}, GROUP_NAME));
      grid.append(b);
    }
    this.body.replaceChildren(grid);
  }

  private viewPhoto(media: string, caption: string): void {
    const img = mediaEl(media, 220, caption);
    const back = h('button', { class: 'btn ghost ph-back', 'data-tap': 'click', onclick: () => this.show('gallery') }, '‹ Galeri');
    this.body.replaceChildren(h('figure', { class: 'ph-view' }, ...(img ? [img] : []), h('figcaption', {}, caption)), back);
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  dispose(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
    window.clearTimeout(this.peekTimer);
    this.panel.remove();
    this.peekEl.remove();
    this.button.remove();
  }
}
