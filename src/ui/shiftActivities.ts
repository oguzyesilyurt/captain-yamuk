import { Save, type DailyTaskId } from '../core/save';
import { Audio } from '../game/audio';
import { Daily, DAILY_TASKS } from '../game/daily';
import { h, type UI } from './ui';

export function rewardDaily(ui: UI, id: DailyTaskId, objectId?: string): number {
  const xp = Daily.credit(id, objectId);
  if (xp > 0) {
    Audio.success();
    ui.toast(`✓ ${DAILY_TASKS.find(t => t.id === id)!.label} · +${xp} XP`, undefined, false, 3500);
  }
  return xp;
}

function checks(ui: UI, title: string, labels: string[], submit: string, id: DailyTaskId): void {
  const inputs: HTMLInputElement[] = [];
  const button = h('button', { class: 'btn primary', disabled: true, onclick: () => {
    if (!inputs.every(input => input.checked)) return;
    rewardDaily(ui,id);
    ui.closeSheet();
  } }, submit);
  const rows = labels.map(label => {
    const input = h('input', { type: 'checkbox', onchange: () => { button.disabled = !inputs.every(i => i.checked); } });
    inputs.push(input);
    return h('label', { class: 'task-check' }, input, h('span', {}, label));
  });
  ui.openSheet(title, [h('p', { class: 'hint' }, Daily.current().rewarded.includes(id) ? 'Bugünkü görev tamamlandı.' : 'Kontrolleri tamamlayıp kaydı onayla.'), ...rows, button]);
}

export function openLog(ui: UI): void {
  checks(ui, 'Seyir Defteri', ['Konum ve DP ekranını kontrol ettim', 'Ön camdan deniz gözlemini kaydettim'], 'Kaydı imzala', 'log');
}

export function openEquipment(ui: UI): void {
  checks(ui, 'Güverte Ekipman Kontrolü', ['Halatlar ve bağlantılar sağlam', 'Can simidi yerinde', 'Yangın dolabı erişilebilir'], 'Kontrolü tamamla', 'equipment');
}

export function openDrinks(ui: UI): void {
  const take = (name: string) => {
    Save.incStat('drinksTaken');
    const xp = rewardDaily(ui,'drink');
    ui.closeSheet();
    ui.toast(`${name} hazır kaptanım. Fincan düz tutulacak!${xp ? ` +${xp} XP` : ''}`, undefined, false, 2500);
  };
  ui.openSheet('Çay / Kahve Molası', [h('p', {}, 'Sıcak bir mola. Nuri masa örtüsünün sorumluluğunu kabul etmiyor.'),
    h('button', { class: 'btn primary', onclick: () => take('Çay') }, 'Çay al'),
    h('button', { class: 'btn ghost', onclick: () => take('Kahve') }, 'Kahve al')]);
}
