import { Save } from '../core/save';
import { Daily, DAILY_TASKS } from '../game/daily';
import { h } from './ui';
import './daily.css';

/** Tek bir panel bütün gemi/DP sahneleri boyunca kalır; kapatınca küçük düğmeye dönüşür. */
export class DailyChecklist {
  readonly el = h('section', { class: 'daily-checklist', hidden: true, 'aria-label': 'Günlük vardiya görevleri' });
  private key = '';
  /** DP'de yalnızca salt-okunur ilerleme çipi: alarmlar, gemi ve kontroller açık kalır. */
  private compact = false;
  constructor(root: HTMLElement) {
    root.append(this.el);
    Save.subscribe(() => this.refresh());
    this.refresh();
  }
  setScene(id: string): void {
    this.el.hidden = !['cabin', 'hunt', 'dp'].includes(id);
    this.el.dataset.scene = id;
    this.compact = id === 'dp';
    this.refresh();
  }
  refresh(): void {
    const day = Daily.current();
    const collapsed = Save.get().meta.dailyCollapsed;
    const key = JSON.stringify([day, collapsed, this.compact]);
    if (key === this.key) return;
    this.key = key;
    const done = day.rewarded.length;
    this.el.classList.toggle('compact', this.compact);
    if (this.compact) {
      this.el.classList.remove('collapsed');
      this.el.replaceChildren(h('div', { class: 'daily-chip', role: 'status' }, 'Vardiya ', h('b', {}, `${done}/5`)));
      return;
    }
    const toggle = h('button', {
      class: 'daily-toggle', 'aria-label': collapsed ? 'Vardiya görevlerini aç' : 'Vardiya görevlerini kapat',
      'aria-expanded': String(!collapsed),
      onclick: () => Save.update(d => { d.meta.dailyCollapsed = !d.meta.dailyCollapsed; }),
    }, `Vardiya ${done}/5`, h('span', {}, collapsed ? '＋' : '×'));
    const list = h('ul', { hidden: collapsed });
    for (const task of DAILY_TASKS) {
      const n = day.counts[task.id];
      list.append(h('li', { 'data-task': task.id, class: n >= task.target ? 'done' : '' },
        h('span', {}, n >= task.target ? '✓' : `${n}/${task.target}`),
        h('span', {}, task.label), h('small', {}, `+${task.xp} XP`)));
    }
    this.el.classList.toggle('collapsed', collapsed);
    this.el.replaceChildren(toggle, list, h('small', { class: 'daily-date', hidden: collapsed }, `${day.day} · Her gün yenilenir`));
  }
}
