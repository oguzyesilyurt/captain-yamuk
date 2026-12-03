/**
 * Gemi hayatı: hızlandırılmış saat, 4 saat nöbet / 4 saat istirahat, vardiyaya göre hava.
 * Saat gün başından dakika olarak tutulur; 1 gerçek saniye = 1 oyun dakikası (4 sa = 4 dk).
 */
export const GAME_MIN_PER_SEC = 1;
export const WATCH_MIN = 240;
/** Yeni vardiya 08:00'de, nöbetle başlar. */
export const START_CLOCK = 8 * 60;

/** 00-04, 08-12, 16-20 nöbet; 04-08, 12-16, 20-24 istirahat. */
export const isWatch = (min: number): boolean => Math.floor(norm(min) / WATCH_MIN) % 2 === 0;
export const norm = (min: number): number => ((min % 1440) + 1440) % 1440;
/** Bulunulan nöbet/istirahat bloğunun bitmesine kalan dakika */
export const blockLeft = (min: number): number => WATCH_MIN - (norm(min) % WATCH_MIN);
/** Blok kimliği (gün içinde 0..5); hava ve olaylar bloğa göre değişir. */
export const blockOf = (min: number): number => Math.floor(norm(min) / WATCH_MIN);

export const fmtClock = (min: number): string => {
  const m = Math.floor(norm(min));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export const fmtLeft = (min: number): string => {
  const m = Math.ceil(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

export type Weather = 'calm' | 'breeze' | 'rough';
export const WEATHER: Record<Weather, { label: string; icon: string; sway: number }> = {
  calm: { label: 'Sakin', icon: '☀️', sway: 0.55 },
  breeze: { label: 'Esintili', icon: '🌤️', sway: 1.3 },
  rough: { label: 'Fırtınalı', icon: '🌧️', sway: 2.7 },
};

/** Oturum tohumu ve bloktan belirlenen hava (her 4 saatte değişebilir). */
export function weatherAt(seed: number, min: number): Weather {
  let x = (seed ^ Math.imul(blockOf(min) + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  const r = x / 4294967296;
  return r < 0.5 ? 'calm' : r < 0.8 ? 'breeze' : 'rough';
}

/** Geminin yalpa açısı (derece): iki dalga periyodunun toplamı. */
export function swayDeg(t: number, amp: number): { roll: number; pitch: number } {
  return {
    roll: amp * (Math.sin((t * Math.PI * 2) / 7.5) + 0.35 * Math.sin((t * Math.PI * 2) / 3.1 + 1.3)),
    pitch: amp * 0.35 * Math.sin((t * Math.PI * 2) / 5.3 + 0.6),
  };
}
