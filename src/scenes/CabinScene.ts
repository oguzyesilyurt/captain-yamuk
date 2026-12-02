import { Save } from '../core/save';
import type { SceneContext } from '../core/scene';
import { ACHIEVEMENTS } from '../game/career';
import type { UI } from '../ui/ui';
import { Cabin } from '../world/cabin';
import { RoomScene, type Interactable } from './RoomScene';

const FIX_LINES = ['İşte bu! Kusursuz.', 'Dümdüz. Su terazisi kıskanır.', 'Tamam, artık kimse bir şey diyemez.'];
const SLIP_LINES = [
  'Bu tablo bana inat yapıyor!',
  'Ben düzelttim, gemi yamulttu.',
  'Dünya mı dönüyor, tablo mu?',
  'Masa örtüsünü de bu tablo mu serdi?',
  'Aile grubuna haber vermeyin.',
  'O kadar sistem var, bir tabloyu düz tutamadık.',
];

/** Kaptanın kabini: kupalar, bilgisayar (vardiya) ve birkaç saniyede tekrar yamulan inatçı tablo. */
export class CabinScene extends RoomScene {
  readonly id = 'cabin';
  private cabin: Cabin;
  private items: Interactable[];

  // tablo
  private tilt = 0.16;
  private tiltVel = 0;
  private tiltTarget = 0.16;
  private paintState: 'crooked' | 'fixing' | 'straight' = 'crooked';
  private straightFor = 0;
  private slips = 0;
  private pendingFix = -1;

  constructor(ui: UI) {
    super(ui, 'WASD / Oklar: yürü · Shift: koş · E: etkileşim · R: tepki · Sürükle: kamera · Tekerlek: yakınlaştır');
    const got = Save.get().achievements;
    const trophies = ACHIEVEMENTS.filter((a) => got[a.id]).map((a) => ({ xp: a.xp }));
    this.cabin = new Cabin(trophies, ACHIEVEMENTS.length);
    const s = this.cabin.spots;
    this.items = [
      { id: 'painting', ...s.painting, label: 'Tabloyu düzelt', run: () => this.fixPainting() },
      {
        id: 'shelf',
        ...s.shelf,
        label: 'Kupalara bak',
        icon: '🏆',
        run: () => {
          this.captain.play('interact');
          window.setTimeout(() => this.ui.openAchievements(), 450);
        },
      },
      {
        id: 'computer',
        ...s.computer,
        label: 'Vardiyaya başla',
        icon: '🖥️',
        run: () => {
          this.captain.play('interact');
          window.setTimeout(() => this.ui.nav?.shift(), 500);
        },
      },
    ];
  }

  override async init(ctx: SceneContext): Promise<void> {
    await super.init(ctx);
    this.setRoom(this.cabin, { x: 0.4, z: 0.9, yaw: Math.PI * 0.85 });
    Save.incStat('cabinVisits');
    this.say('Kabinime hoş geldin. Şu tabloya bir bakayım…', 3200);
    if (import.meta.env.DEV) (window as unknown as { __cabin?: unknown }).__cabin = { scene: this, captain: this.captain, cabin: this.cabin };
  }

  protected interactables(): Interactable[] {
    return this.items;
  }

  protected override emoteLine(): string {
    return SLIP_LINES[Math.floor(Math.random() * SLIP_LINES.length)];
  }

  private fixPainting(): void {
    if (this.paintState !== 'crooked') {
      this.say('Zaten düz… şimdilik.', 1800);
      return;
    }
    this.captain.play('interact');
    this.paintState = 'fixing';
    this.pendingFix = 0.45; // el tabloya değdiğinde düzelir
  }

  protected override tick(dt: number): void {
    if (this.pendingFix >= 0) {
      this.pendingFix -= dt;
      if (this.pendingFix < 0) {
        this.tiltTarget = 0;
        this.paintState = 'straight';
        this.straightFor = 3 + Math.random() * 2; // birkaç saniye dayanır
        Save.incStat('paintingFixes');
        this.say(FIX_LINES[Math.floor(Math.random() * FIX_LINES.length)], 2000);
      }
    }
    if (this.paintState === 'straight') {
      this.straightFor -= dt;
      if (this.straightFor <= 0) {
        // geri yamulur — her seferinde farklı yöne ve biraz daha fazla
        this.slips++;
        const sign = Math.random() < 0.5 ? -1 : 1;
        this.tiltTarget = sign * Math.min(0.32, 0.17 + this.slips * 0.025);
        this.tiltVel += sign * 1.2;
        this.paintState = 'crooked';
        if (!this.captain.busy) this.captain.play(this.slips % 2 ? 'surprised' : 'angry');
        this.say(SLIP_LINES[(this.slips - 1) % SLIP_LINES.length], 2600);
      }
    }
    // sönümlü yay: düzelirken/yamulurken sallanır
    const a = -38 * (this.tilt - this.tiltTarget) - 4.5 * this.tiltVel;
    this.tiltVel += a * dt;
    this.tilt += this.tiltVel * dt;
    this.cabin.painting.rotation.z = this.tilt;
  }
}
