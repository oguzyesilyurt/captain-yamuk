import { clamp, type DPSim, type Env } from './sim';

export type EventKind = 'dpFail' | 'sensor' | 'windShift' | 'currentShift' | 'thruster' | 'reboot' | 'storm';

export interface ActiveEvent {
  kind: EventKind;
  /** fault: oyuncu müdahalesi gerekir; env: çevre değişimi */
  severity: 'fault' | 'env';
  title: string;
  text: string;
  /** Kalan süre (sn) — yoksa olay oyuncu eylemiyle biter */
  remaining: number | null;
  total: number;
  /** İsteğe bağlı eylem düğmesi (ör. yeniden başlat) */
  action: { label: string; run: () => void; busy: boolean } | null;
  /** 0..1 ilerleme (yeniden başlatma) */
  progress: number | null;
  done: boolean;
}

export interface EventHooks {
  onStart(e: ActiveEvent): void;
  onEnd(e: ActiveEvent, message: string): void;
}

const FAULTS: EventKind[] = ['dpFail', 'sensor', 'thruster', 'reboot'];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Taban hava durumu: vardiya başında rastgele, sakin-orta. */
export function baselineEnv(): Env {
  return {
    windDir: rand(0, Math.PI * 2),
    windSpeed: rand(7, 11),
    currentDir: rand(0, Math.PI * 2),
    currentSpeed: rand(0.18, 0.3),
    waves: rand(0.22, 0.34),
  };
}

/**
 * Rastgele olay yöneticisi. Torba yöntemi: her tur tüm olay türleri karıştırılır,
 * böylece bir vardiyada çeşitlilik garanti olur. Aynı anda tek arıza.
 */
export class EventDirector {
  readonly active: ActiveEvent[] = [];
  /** Vardiya boyunca yaşanan olay sayısı */
  count = 0;
  private bag: EventKind[] = [];
  private next: number;
  private base: Env;

  constructor(
    private sim: DPSim,
    private hooks: EventHooks,
    firstDelay = 16,
  ) {
    this.next = firstDelay;
    this.base = { ...sim.envTarget };
  }

  get faultActive(): boolean {
    return this.active.some((e) => e.severity === 'fault' && !e.done);
  }

  update(dt: number, shiftTime: number, shiftLength: number): void {
    for (const e of this.active) {
      if (e.done || e.remaining === null) continue;
      e.remaining -= dt;
      if (e.action?.busy) e.progress = clamp(1 - e.remaining / e.total, 0, 1);
      if (e.remaining <= 0) this.finish(e);
    }
    for (let i = this.active.length - 1; i >= 0; i--) if (this.active[i].done) this.active.splice(i, 1);

    this.next -= dt;
    // son 12 sn'de yeni olay yok: vardiya sakin bitsin
    if (this.next <= 0 && shiftTime < shiftLength - 12) {
      this.trigger(shiftTime / shiftLength);
    }
  }

  private trigger(progress: number): void {
    if (!this.bag.length) this.bag = shuffle(['dpFail', 'sensor', 'windShift', 'currentShift', 'thruster', 'reboot', 'storm']);
    // uygun olmayanı torbada ileri at
    const ok = (k: EventKind) =>
      !(FAULTS.includes(k) && this.faultActive) && !this.active.some((e) => e.kind === k && !e.done);
    const idx = this.bag.findIndex(ok);
    if (idx < 0) {
      this.next = 4; // sonra tekrar dene
      return;
    }
    const kind = this.bag.splice(idx, 1)[0];
    this.start(kind);
    // vardiya ilerledikçe olaylar sıklaşır
    this.next = rand(20, 30) - progress * 8;
  }

  /** Test/ayıklama için doğrudan da çağrılabilir. */
  start(kind: EventKind): void {
    const sim = this.sim;
    const t = sim.envTarget;
    let ev: ActiveEvent;
    const mk = (severity: ActiveEvent['severity'], title: string, text: string, remaining: number | null): ActiveEvent => ({
      kind, severity, title, text, remaining, total: remaining ?? 0, action: null, progress: null, done: false,
    });

    switch (kind) {
      case 'dpFail':
        sim.autoDown = true;
        ev = mk('fault', 'DP SİSTEMİ ARIZASI', 'Oto DP devre dışı! Manuel kontrole geç.', rand(32, 40));
        break;
      case 'sensor':
        sim.startSensorFault(rand(0, Math.PI * 2));
        ev = mk('fault', 'SENSÖR HATASI', 'Konum referansı kayıyor. Göstergelere değil gemiye bak!', rand(22, 28));
        break;
      case 'thruster':
        sim.efficiency = 0.45;
        ev = mk('fault', 'İTİCİ GÜCÜ DÜŞTÜ', 'İticiler %45 güçte. Rüzgâr galip gelebilir.', rand(24, 30));
        break;
      case 'reboot': {
        sim.autoDown = true;
        ev = mk('fault', 'YENİDEN BAŞLATMA GEREKLİ', 'DP bilgisayarı dondu. Yeniden başlat, o sırada manuel tut.', null);
        const e = ev;
        e.action = {
          label: 'Yeniden başlat',
          busy: false,
          run: () => {
            if (!e.action || e.action.busy) return;
            e.action.busy = true;
            e.progress = 0;
            e.remaining = 8;
            e.total = 8;
            e.text = 'Sistem açılıyor… Windows güncellemesi yok, merak etme.';
          },
        };
        break;
      }
      case 'windShift': {
        t.windDir += (Math.random() < 0.5 ? -1 : 1) * rand(1.2, 2.3);
        t.windSpeed = clamp(this.base.windSpeed + rand(3, 6), 6, 17);
        ev = mk('env', 'ANİ RÜZGÂR DEĞİŞİMİ', 'Rüzgâr döndü ve sertleşti.', 7);
        break;
      }
      case 'currentShift': {
        t.currentDir += (Math.random() < 0.5 ? -1 : 1) * rand(1.4, 2.6);
        t.currentSpeed = rand(0.3, 0.42);
        ev = mk('env', 'AKINTI DEĞİŞTİ', 'Akıntı yön değiştirdi, gemi sürükleniyor.', 7);
        break;
      }
      case 'storm':
        t.windSpeed = rand(17, 19);
        t.waves = rand(0.88, 1);
        t.windDir += rand(-0.6, 0.6);
        ev = mk('env', 'ŞİDDETLİ HAVA', 'Fırtına yaklaşıyor. Kemerler bağlansın, çaylar sabitlensin.', rand(32, 38));
        break;
    }
    this.count++;
    this.active.push(ev);
    this.hooks.onStart(ev);
  }

  private finish(e: ActiveEvent): void {
    const sim = this.sim;
    const t = sim.envTarget;
    let msg = '';
    switch (e.kind) {
      case 'dpFail':
        sim.autoDown = false;
        msg = 'DP sistemi geri geldi. Oto moda geçebilirsin.';
        break;
      case 'reboot':
        sim.autoDown = false;
        msg = 'DP bilgisayarı açıldı. Oto mod hazır.';
        break;
      case 'sensor':
        sim.sensorFault = false;
        msg = 'Konum referansı yeniden güvenilir.';
        break;
      case 'thruster':
        sim.efficiency = 1;
        msg = 'İticiler tam güçte.';
        break;
      case 'storm':
        t.windSpeed = this.base.windSpeed + rand(0, 2);
        t.waves = this.base.waves + rand(0, 0.08);
        msg = 'Fırtına geçti. Deniz sakinleşiyor.';
        break;
      default:
        msg = '';
    }
    e.done = true;
    this.hooks.onEnd(e, msg);
  }
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
