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
  /** Yalpa/kamera hareketi hassasiyeti 0..1 (0: kapalı) */
  motion: number;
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

/** Gemi içi oturum: "Devam Et" bu kayıttan aynı yere döner. */
export interface SessionItem {
  deg: number;
  crooked: boolean;
  timer: number;
}
export interface SessionData {
  /** Son kayıt zamanı (ms) */
  at: number;
  scene: 'hunt' | 'cabin';
  room: string;
  x: number;
  z: number;
  yaw: number;
  items: [string, SessionItem][];
  visited: string[];
  /** Hızlandırılmış oyun saati: gün başından dakika (E3). */
  clock: number;
  /** Rastgele yamukluk tohumu (D1). */
  seed: number;
  /** Nöbette DP'nin ihmal edildiği süre (sn, E5) */
  neglect?: number;
}
/** Kuzenler sohbet geçmişi (telefon ve DP mesajları). */
export interface ChatEntry {
  at: number;
  from: string;
  text: string;
  /** sticker / görsel mesaj kimliği */
  media?: string;
}
const CHAT_MAX = 120;

export interface SaveData {
  v: number;
  settings: Settings;
  progress: { xp: number };
  achievements: Record<string, Achievement>;
  /** Sayısal istatistikler: oturum sayısı, oyun süresi (sn) vb. */
  stats: Record<string, number>;
  daily: DailyData;
  session: SessionData | null;
  chat: ChatEntry[];
  meta: { createdAt: number; installHintDismissed: boolean; dailyCollapsed: boolean; dpTutorial: boolean; chatRecent: string[]; chatSeen: number; feedLikes: string[]; dialogsSeen: string[] };
}

const KEY = 'captain-yamuk:save';
const VERSION = 1;

function defaults(): SaveData {
  return {
    v: VERSION,
    settings: { quality: 'auto', showFps: false, musicVolume: 0.7, sfxVolume: 0.9, vibration: true, motion: 0.6 },
    progress: { xp: 0 },
    achievements: {},
    stats: {},
    daily: freshDaily(),
    session: null,
    chat: [],
    meta: { createdAt: Date.now(), installHintDismissed: false, dailyCollapsed: false, dpTutorial: false, chatRecent: [], chatSeen: 0, feedLikes: [], dialogsSeen: [] },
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
  for (const k of ['musicVolume', 'sfxVolume', 'motion'] as const) {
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
    if (typeof raw.meta.chatSeen === 'number' && Number.isFinite(raw.meta.chatSeen)) d.meta.chatSeen = raw.meta.chatSeen;
    if (Array.isArray(raw.meta.dialogsSeen)) d.meta.dialogsSeen = raw.meta.dialogsSeen.filter((x): x is string => typeof x === 'string' && x.length < 30).slice(-60);
    if (Array.isArray(raw.meta.feedLikes)) d.meta.feedLikes = raw.meta.feedLikes.filter((x): x is string => typeof x === 'string' && x.length < 12).slice(0, 50);
    if (Array.isArray(raw.meta.chatRecent)) d.meta.chatRecent = raw.meta.chatRecent.filter((x): x is string => typeof x === 'string' && x.length < 40).slice(-60);
  }
  d.session = sanitizeSession(raw.session);
  if (Array.isArray(raw.chat)) {
    d.chat = raw.chat
      .filter((c): c is Record<string, unknown> => isObj(c) && typeof c.from === 'string' && typeof c.text === 'string' && fin(c.at))
      .slice(-CHAT_MAX)
      .map((c) => ({ at: c.at as number, from: (c.from as string).slice(0, 24), text: (c.text as string).slice(0, 280), ...(typeof c.media === 'string' ? { media: c.media.slice(0, 40) } : {}) }));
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

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function sanitizeSession(raw: unknown): SessionData | null {
  if (!isObj(raw)) return null;
  if ((raw.scene !== 'hunt' && raw.scene !== 'cabin') || typeof raw.room !== 'string' || !/^[a-z-]{2,20}$/.test(raw.room)) return null;
  if (![raw.at, raw.x, raw.z, raw.yaw].every(fin)) return null;
  const items: [string, SessionItem][] = [];
  if (Array.isArray(raw.items)) for (const e of raw.items.slice(0, 200)) {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || e[0].length > 60 || !isObj(e[1])) continue;
    const v = e[1];
    if (!fin(v.deg) || typeof v.crooked !== 'boolean' || !fin(v.timer)) continue;
    items.push([e[0], { deg: Math.max(-30, Math.min(30, v.deg)), crooked: v.crooked, timer: v.timer }]);
  }
  const visited = Array.isArray(raw.visited) ? raw.visited.filter((r): r is string => typeof r === 'string' && /^[a-z-]{2,20}$/.test(r)).slice(0, 20) : [];
  return {
    at: raw.at as number,
    scene: raw.scene,
    room: raw.room,
    x: Math.max(-50, Math.min(50, raw.x as number)),
    z: Math.max(-50, Math.min(50, raw.z as number)),
    yaw: raw.yaw as number,
    items,
    visited,
    clock: fin(raw.clock) ? ((raw.clock % 1440) + 1440) % 1440 : 8 * 60,
    seed: fin(raw.seed) ? Math.floor(raw.seed) >>> 0 : 1,
    neglect: fin(raw.neglect) ? Math.max(0, Math.min(3600, raw.neglect)) : 0,
  };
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
  /** Gemi içi oturumu yazar (otomatik kayıt). */
  setSession(s: SessionData | null): void {
    this.update((d) => { d.session = s; });
  }

  /** Sohbet geçmişine mesaj ekler; en eski mesajlar atılır. */
  pushChat(e: ChatEntry): void {
    this.update((d) => {
      d.chat.push(e);
      if (d.chat.length > CHAT_MAX) d.chat.splice(0, d.chat.length - CHAT_MAX);
    });
  }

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
