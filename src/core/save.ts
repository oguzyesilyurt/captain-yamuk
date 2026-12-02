/**
 * Yerel kayıt sistemi (localStorage). Ayarlar, XP, başarılar ve istatistikler tek JSON'da tutulur.
 * localStorage erişilemezse (ör. bazı gizli sekmeler) bellekte çalışmaya devam eder.
 */
export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  quality: QualitySetting;
  showFps: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  vibration: boolean;
}

export interface Achievement {
  unlockedAt: number; // epoch ms
}

export type DailyTaskId = 'dp' | 'log' | 'drink' | 'fix' | 'equipment';
export interface DailyData {
  day: string;
  counts: Record<DailyTaskId, number>;
  rewarded: DailyTaskId[];
  fixedIds: string[];
}

export function freshDaily(day = ''): DailyData {
  return { day, counts: { dp: 0, log: 0, drink: 0, fix: 0, equipment: 0 }, rewarded: [], fixedIds: [] };
}

export interface SaveData {
  v: number;
  settings: Settings;
  progress: { xp: number };
  achievements: Record<string, Achievement>;
  /** Sayısal istatistikler: oturum sayısı, oyun süresi (sn) vb. */
  stats: Record<string, number>;
  daily: DailyData;
  meta: { createdAt: number; installHintDismissed: boolean; dailyCollapsed: boolean; dpTutorial: boolean };
}

const KEY = 'captain-yamuk:save';
const VERSION = 1;

function defaults(): SaveData {
  return {
    v: VERSION,
    settings: { quality: 'auto', showFps: false, musicVolume: 0.7, sfxVolume: 0.9, vibration: true },
    progress: { xp: 0 },
    achievements: {},
    stats: {},
    daily: freshDaily(),
    meta: { createdAt: Date.now(), installHintDismissed: false, dailyCollapsed: false, dpTutorial: false },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Bilinmeyen/bozuk alanları atarak kaydı varsayılanlarla birleştirir (tip güvenli). */
function sanitize(raw: unknown): SaveData {
  const d = defaults();
  if (!isObj(raw)) return d;
  // İleride: if (raw.v < VERSION) migrate(raw)
  const s = isObj(raw.settings) ? raw.settings : {};
  if (s.quality === 'auto' || s.quality === 'low' || s.quality === 'medium' || s.quality === 'high') d.settings.quality = s.quality;
  if (typeof s.showFps === 'boolean') d.settings.showFps = s.showFps;
  if (typeof s.vibration === 'boolean') d.settings.vibration = s.vibration;
  for (const k of ['musicVolume', 'sfxVolume'] as const) {
    const v = s[k];
    if (typeof v === 'number' && Number.isFinite(v)) d.settings[k] = Math.min(1, Math.max(0, v));
  }
  if (isObj(raw.progress) && typeof raw.progress.xp === 'number' && Number.isFinite(raw.progress.xp)) {
    d.progress.xp = Math.max(0, Math.floor(raw.progress.xp));
  }
  if (isObj(raw.achievements)) {
    for (const [id, a] of Object.entries(raw.achievements)) {
      if (isObj(a) && typeof a.unlockedAt === 'number' && Number.isFinite(a.unlockedAt) && a.unlockedAt > 0) d.achievements[id] = { unlockedAt: a.unlockedAt };
    }
  }
  if (isObj(raw.stats)) {
    for (const [k, v] of Object.entries(raw.stats)) if (typeof v === 'number' && Number.isFinite(v)) d.stats[k] = v;
  }
  if (isObj(raw.meta)) {
    if (typeof raw.meta.createdAt === 'number') d.meta.createdAt = raw.meta.createdAt;
    if (typeof raw.meta.installHintDismissed === 'boolean') d.meta.installHintDismissed = raw.meta.installHintDismissed;
    if (typeof raw.meta.dailyCollapsed === 'boolean') d.meta.dailyCollapsed = raw.meta.dailyCollapsed;
    if (typeof raw.meta.dpTutorial === 'boolean') d.meta.dpTutorial = raw.meta.dpTutorial;
  }
  if (isObj(raw.daily) && typeof raw.daily.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.daily.day)) {
    d.daily.day = raw.daily.day;
    if (isObj(raw.daily.counts)) for (const id of ['dp', 'log', 'drink', 'fix', 'equipment'] as const) {
      const n = raw.daily.counts[id];
      if (typeof n === 'number' && Number.isFinite(n)) d.daily.counts[id] = Math.max(0, Math.min(id === 'fix' ? 3 : 1, Math.floor(n)));
    }
    if (Array.isArray(raw.daily.fixedIds)) d.daily.fixedIds = [...new Set(raw.daily.fixedIds.filter((s): s is string => typeof s === 'string' && s.length < 100))].slice(0, 3);
    d.daily.counts.fix = d.daily.fixedIds.length;
    const rewards = raw.daily.rewarded;
    if (Array.isArray(rewards)) d.daily.rewarded = (['dp', 'log', 'drink', 'fix', 'equipment'] as const).filter(id => rewards.includes(id) && d.daily.counts[id] >= (id === 'fix' ? 3 : 1));
  }
  return d;
}

function storage(): Storage | null {
  try {
    const t = '__cy_test__';
    localStorage.setItem(t, t);
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    return null;
  }
}

type Listener = (data: Readonly<SaveData>) => void;

class SaveStore {
  private data: SaveData;
  private store = storage();
  private timer: number | undefined;
  private listeners = new Set<Listener>();

  constructor() {
    let raw: unknown = null;
    try {
      const txt = this.store?.getItem(KEY);
      raw = txt ? JSON.parse(txt) : null;
    } catch {
      raw = null; // bozuk kayıt → varsayılanlar
    }
    this.data = sanitize(raw);
  }

  /** localStorage kalıcı mı (false ise ilerleme sekme kapanınca kaybolur). */
  get persistent(): boolean {
    return this.store !== null;
  }

  get(): Readonly<SaveData> {
    return this.data;
  }

  get settings(): Readonly<Settings> {
    return this.data.settings;
  }

  /** Kaydı değiştir; yazma 500 ms sonra toplu yapılır. */
  update(fn: (d: SaveData) => void): void {
    fn(this.data);
    this.schedule();
    for (const l of this.listeners) l(this.data);
  }

  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.update((d) => {
      d.settings[key] = value;
    });
  }

  addXp(amount: number): number {
    this.update((d) => {
      d.progress.xp = Math.max(0, d.progress.xp + Math.floor(amount));
    });
    return this.data.progress.xp;
  }

  /** Başarıyı açar. Yeni açıldıysa true döner. */
  unlock(id: string): boolean {
    if (this.data.achievements[id]) return false;
    this.update((d) => {
      d.achievements[id] = { unlockedAt: Date.now() };
    });
    return true;
  }

  isUnlocked(id: string): boolean {
    return id in this.data.achievements;
  }

  incStat(key: string, by = 1): void {
    this.update((d) => {
      d.stats[key] = (d.stats[key] ?? 0) + by;
    });
  }

  maxStat(key: string, value: number): void {
    if ((this.data.stats[key] ?? -Infinity) >= value) return;
    this.update((d) => {
      d.stats[key] = value;
    });
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  reset(): void {
    this.data = defaults();
    this.flush();
    for (const l of this.listeners) l(this.data);
  }

  flush(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    try {
      this.store?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Kota dolu vb. — oyun devam eder.
    }
  }

  private schedule(): void {
    if (this.timer !== undefined) return;
    this.timer = window.setTimeout(() => this.flush(), 500);
  }
}

export const Save = new SaveStore();
