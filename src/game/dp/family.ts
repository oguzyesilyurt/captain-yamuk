import { Audio } from '../audio';

/**
 * Aile grubu bildirimleri: yamukluk eşikleri yukarı doğru geçildiğinde komik mesaj üretir.
 * Eşik altına belirgin şekilde inilince (histerezis) aynı eşik yeniden tetiklenebilir.
 */

/** Gönderen adları genel tutuldu; kişiselleştirme için buradan değiştirilebilir. */
const SENDERS = ['Eşin', 'Kızın', 'Oğlun', 'Annen', 'Kayınço', 'Kuzen'];

/** SPEC §7 mesajları, eşiğin ağırlığına göre dağıtılmış. */
const POOLS: Record<FamilyLevel, string[]> = {
  25: ['Kaptan, gemi yine yamuk.', 'Kaptanım, dünya mı dönüyor yoksa gemi mi yamuk?'],
  50: ['Ufuk çizgisi senden şikâyetçi.', 'Masa örtüsünü de sen mi serdin?'],
  75: ['Gemiyi düzeltmeden fotoğraf atma.', 'O kadar sistem var, bir gemiyi düz tutamadın.'],
  100: ['Köprüden geçip geri dönsen daha az zarar verirdin.'],
};

export type FamilyLevel = 25 | 50 | 75 | 100;
const LEVELS: FamilyLevel[] = [25, 50, 75, 100];
const REARM = 10; // eşik altına bu kadar inince yeniden kurulur
const COOLDOWN = 6; // sn: mesajlar arası en az süre

export interface FamilyMessage {
  level: FamilyLevel;
  sender: string;
  text: string;
}

export class FamilyChat {
  /** Bu vardiyada gelen mesaj sayısı */
  count = 0;
  private armed = new Set<FamilyLevel>(LEVELS);
  private cooldown = 0;
  private used = new Set<string>();
  private lastSender = '';

  /** Yamukluk (0..100) ile her karede çağrılır; yeni mesaj varsa döner. */
  update(dt: number, yamukluk: number): FamilyMessage | null {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const lv of LEVELS) if (!this.armed.has(lv) && yamukluk < lv - REARM) this.armed.add(lv);

    // geçilen en yüksek kurulu eşik
    let hit: FamilyLevel | null = null;
    for (const lv of LEVELS) if (this.armed.has(lv) && yamukluk >= (lv === 100 ? 99.5 : lv)) hit = lv;
    if (hit === null || this.cooldown > 0) return null; // bekleme sürerken eşik kurulu kalır
    for (const lv of LEVELS) if (lv <= hit) this.armed.delete(lv);
    this.cooldown = COOLDOWN;
    this.count++;
    Audio.notify();
    return { level: hit, sender: this.pickSender(), text: this.pickText(hit) };
  }

  private pickText(lv: FamilyLevel): string {
    const all = LEVELS.flatMap((l) => POOLS[l]);
    let options = POOLS[lv].filter((m) => !this.used.has(m));
    // kendi havuzu bittiyse ağır olanlardan (yoksa herhangi birinden) kullanılmamış seç
    if (!options.length) options = all.filter((m) => !this.used.has(m));
    if (!options.length) {
      this.used.clear();
      options = POOLS[lv];
    }
    const t = options[Math.floor(Math.random() * options.length)];
    this.used.add(t);
    return t;
  }

  private pickSender(): string {
    const opts = SENDERS.filter((s) => s !== this.lastSender);
    this.lastSender = opts[Math.floor(Math.random() * opts.length)];
    return this.lastSender;
  }
}
