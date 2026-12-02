import { Save, freshDaily, type DailyTaskId } from '../core/save';

export const DAILY_TASKS = [
  { id: 'dp', label: 'Köprüüstünde DP nöbeti', target: 1, xp: 60 },
  { id: 'log', label: 'Seyir defterini doldur', target: 1, xp: 20 },
  { id: 'drink', label: 'Yemek salonunda çay / kahve', target: 1, xp: 10 },
  { id: 'fix', label: '3 farklı yamuk nesneyi düzelt', target: 3, xp: 35 },
  { id: 'equipment', label: 'Güvertede ekipmanı kontrol et', target: 1, xp: 25 },
] as const;

/** Takvim günü sabit oyun saat diliminde; açık kalan oyun da gece yarısında yenilenir. */
export function dailyKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year', 'month', 'day'].map(k => parts.find(p => p.type === k)!.value).join('-');
}

export const Daily = {
  current() {
    const day = dailyKey();
    if (Save.get().daily.day !== day) Save.update(d => { d.daily = freshDaily(day); });
    return Save.get().daily;
  },

  /** Gerçek oyun olayından çağrılır. Ödül ve ilerleme tek kayıt değişikliğinde saklanır. */
  credit(id: DailyTaskId, objectId?: string): number {
    const current = this.current();
    const task = DAILY_TASKS.find(t => t.id === id)!;
    if (current.rewarded.includes(id) || (id === 'fix' && (!objectId || current.fixedIds.includes(objectId)))) return 0;
    let earned = 0;
    Save.update(d => {
      if (id === 'fix') d.daily.fixedIds.push(objectId!);
      d.daily.counts[id] = Math.min(task.target, d.daily.counts[id] + 1);
      if (d.daily.counts[id] >= task.target) {
        d.daily.rewarded.push(id);
        d.progress.xp += task.xp;
        d.stats.dailyCompleted = (d.stats.dailyCompleted ?? 0) + 1;
        d.stats.dailyXp = (d.stats.dailyXp ?? 0) + task.xp;
        earned = task.xp;
      }
    });
    Save.flush();
    return earned;
  },
};
