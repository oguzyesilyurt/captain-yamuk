/**
 * Ortak kariyer: XP → seviye → rütbe, ve gerçek oyun olaylarıyla açılan başarılar.
 * Tüm modlar XP'yi Save.addXp ile ekler; seviye XP'den türetilir (ayrıca saklanmaz).
 */
import { Audio } from './audio';
import { Save } from '../core/save';

export const MAX_LEVEL = 50;

/** Seviye L'ye ulaşmak için gereken toplam XP (L=1 → 0). Bir vardiya ≈ 60–140 XP. */
export function xpForLevel(level: number): number {
  const n = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return 60 * n + 8 * n * n;
}

export const RANKS: readonly { level: number; title: string }[] = [
  { level: 1, title: 'Yamukluk Stajyeri' },
  { level: 5, title: 'Masa Örtüsü Zabiti' },
  { level: 10, title: 'TikTuk Navigasyon Uzmanı' },
  { level: 15, title: 'Yamukluk Başmühendisi' },
  { level: 20, title: 'DP Efsanesi' },
  { level: 30, title: 'Uluslararası Düzlük Bakanı' },
  { level: 50, title: 'Yamukların Efendisi' },
];

export interface LevelInfo {
  xp: number;
  level: number;
  rank: string;
  /** Bu seviyenin başlangıç XP'si ve bir sonrakinin (maks. seviyede null) */
  floor: number;
  next: number | null;
  /** 0..1 seviye içi ilerleme */
  progress: number;
  nextRank: { level: number; title: string } | null;
}

export function levelInfo(xp: number): LevelInfo {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  const floor = xpForLevel(level);
  const next = level < MAX_LEVEL ? xpForLevel(level + 1) : null;
  let rank = RANKS[0].title;
  for (const r of RANKS) if (level >= r.level) rank = r.title;
  return {
    xp,
    level,
    rank,
    floor,
    next,
    progress: next === null ? 1 : (xp - floor) / (next - floor),
    nextRank: RANKS.find((r) => r.level > level) ?? null,
  };
}

// ---------------------------------------------------------------- başarılar

export type AchievementId =
  | 'firstYamuk'
  | 'tablecloth'
  | 'straightAtLast'
  | 'bridgeAndBack'
  | 'transportPlanner'
  | 'dpGaveUp'
  | 'familyPride'
  | 'horizonPeace'
  | 'yamukPhd'
  | 'straightestCaptain';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  /** Açılınca gösterilen komik açıklama */
  text: string;
  /** Kilitliyken nasıl açılacağı */
  how: string;
  xp: number;
  /** Henüz oynanamayan moddan geliyorsa kilitli kalır ve böyle belirtilir */
  mode?: 'hunt' | 'tiktak';
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'firstYamuk', title: 'İlk Yamukluk', text: 'Kuzenler grubu ilk mesajını attı. Artık geri dönüş yok.', how: 'Bir vardiyada yamukluğu %25’e çıkar.', xp: 15 },
  { id: 'straightAtLast', title: 'Gemiyi Sonunda Düz Tuttun', text: 'İlk vardiyanı konum kaybetmeden bitirdin.', how: 'Bir DP vardiyasını tamamla.', xp: 40 },
  { id: 'dpGaveUp', title: 'DP Sistemi Bile Pes Etti', text: 'Bilgisayar çöktü, kaptan çökmedi.', how: 'DP arızası ya da yeniden başlatma boyunca gemiyi 12 m içinde tut.', xp: 50 },
  { id: 'horizonPeace', title: 'Ufuk Çizgisiyle Barıştık', text: 'Uluslararası krizden kusursuz kaptanlığa döndün.', how: 'Yamukluk %75’i geçtikten sonra aynı vardiyada %5’in altına indir.', xp: 40 },
  { id: 'familyPride', title: 'Kuzenlerin Gururu', text: 'Koca vardiya boyunca grupta tek mesaj yok. Şüpheli derecede sessiz.', how: 'Kuzenlerden hiç mesaj almadan bir vardiyayı tamamla.', xp: 60 },
  { id: 'straightestCaptain', title: 'Dünyanın En Düz Kaptanı', text: 'Su terazisi seni referans alıyor.', how: 'En az bir arıza yaşanan vardiyayı 92+ puanla bitir.', xp: 100 },
  { id: 'yamukPhd', title: 'Yamukluk Doktorası', text: 'Tez konusu: “Gemi neden hep yamuk görünür?”', how: '10 DP vardiyası tamamla.', xp: 120 },
  { id: 'tablecloth', title: 'Masa Örtüsü Operasyonu', text: 'Yemek salonundaki örtü nihayet düz.', how: 'Yamukluk Avı’nda bir masa örtüsünü düzelt.', xp: 30 },
  { id: 'bridgeAndBack', title: 'Köprüden Geçtim Geldim', text: 'Gittin, geçtin, evi gördün, döndün.', how: 'TikTuk Macerası’nda köprüden iki kez geç.', xp: 30 },
  { id: 'transportPlanner', title: 'Asrın Ulaşım Planlamacısı', text: 'Eve 300 metre kala “hizmet alanı dışı” dendi; iki köprü ücretiyle havalimanına geri döndün.', how: 'TikTuk ile eve gitmeyi dene, hizmet alanı sınırından dön ve aracı havalimanında iade et.', xp: 80 },
];

export const achievementDef = (id: AchievementId): AchievementDef => ACHIEVEMENTS.find((a) => a.id === id)!;

/**
 * Başarıyı açar ve ödül XP'sini ekler. Yeni açıldıysa tanımı döner, yoksa null.
 * Henüz oynanamayan modların başarıları bu yoldan zaten tetiklenmez.
 */
export function unlockAchievement(id: AchievementId): AchievementDef | null {
  if (!Save.unlock(id)) return null;
  const def = achievementDef(id);
  Save.addXp(def.xp);
  Audio.success();
  return def;
}
