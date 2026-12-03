import { Audio } from '../audio';
import { cousinMessage, type CousinLine } from '../cousins/cousins';

/**
 * Kuzenler grubu bildirimleri: yamukluk eşikleri yukarı doğru geçildiğinde komik mesaj üretir.
 * Eşik altına belirgin şekilde inilince (histerezis) aynı eşik yeniden tetiklenebilir.
 */

export type FamilyLevel = 25 | 50 | 75 | 100;
const LEVELS: FamilyLevel[] = [25, 50, 75, 100];
const REARM = 10; // eşik altına bu kadar inince yeniden kurulur
const COOLDOWN = 6; // sn: mesajlar arası en az süre

export interface FamilyMessage extends CousinLine {
  level: FamilyLevel;
}
const TOPIC = { 25: 'dp1', 50: 'dp2', 75: 'dp3', 100: 'dp4' } as const;

export class FamilyChat {
  /** Bu vardiyada gelen mesaj sayısı */
  count = 0;
  private armed = new Set<FamilyLevel>(LEVELS);
  private cooldown = 0;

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
    return { level: hit, ...cousinMessage(TOPIC[hit]) };
  }
}
