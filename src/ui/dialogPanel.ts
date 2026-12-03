import { Save } from '../core/save';
import type { Choice, Dialog } from '../game/dialogs';
import { h } from './ui';

/**
 * Mürettebat sohbet paneli: konuşan kişi, sırayla ilerleyen satırlar, 2-3 cevap seçeneği.
 * Kapanınca `onClose` çağrılır.
 */
export class DialogPanel {
  readonly el: HTMLElement;
  private who = h('b', { class: 'dl-who' });
  private text = h('p', { class: 'dl-text', 'aria-live': 'polite' });
  private actions = h('div', { class: 'dl-actions' });
  private queue: { who: string; text: string }[] = [];
  private pending: Choice[] | null = null;

  constructor(private d: Dialog, private onClose: (xp: number) => void) {
    this.el = h('div', { class: 'dl-panel', role: 'dialog', 'aria-label': `${d.npc} ile sohbet` }, h('div', { class: 'dl-head' }, h('span', { class: 'dl-av' }, d.npc[0]), this.who), this.text, this.actions);
    this.play(d.lines.map((t) => ({ who: d.npc, text: t })), d.choices);
  }

  private earned = 0;

  private play(lines: { who: string; text: string }[], next: Choice[] | null): void {
    this.queue = [...lines];
    this.pending = next;
    this.step();
  }

  private step(): void {
    const line = this.queue.shift();
    if (line) {
      this.who.textContent = line.who;
      this.text.textContent = line.text;
      this.text.classList.remove('in');
      void this.text.offsetWidth;
      this.text.classList.add('in');
      this.actions.replaceChildren(h('button', { class: 'btn ghost dl-next', 'data-tap': 'click', onclick: () => this.step() }, this.queue.length || this.pending?.length ? 'Devam ▸' : 'Tamam'));
      if (!this.queue.length && this.pending?.length) this.showChoices(this.pending);
      return;
    }
    this.close();
  }

  private showChoices(choices: Choice[]): void {
    this.actions.replaceChildren(
      ...choices.map((c) =>
        h('button', { class: 'btn dl-choice', 'data-tap': 'click', onclick: () => this.choose(c) }, c.text),
      ),
    );
  }

  private choose(c: Choice): void {
    if (c.xp) {
      this.earned += c.xp;
      Save.addXp(c.xp);
    }
    this.play([{ who: 'Kaptan', text: c.text }, ...c.reply.map((t) => ({ who: this.d.npc, text: t }))], c.next ?? null);
  }

  close(): void {
    this.el.remove();
    this.onClose(this.earned);
  }
}
