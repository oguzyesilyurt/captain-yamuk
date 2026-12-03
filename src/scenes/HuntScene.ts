import * as THREE from 'three';
import { Save, type SessionData } from '../core/save';
import { Audio } from '../game/audio';
import type { SceneContext } from '../core/scene';
import { ACHIEVEMENTS, unlockAchievement } from '../game/career';
import { AlignGame, type AlignResult } from '../ui/alignGame';
import '../ui/hunt.css';
import { Phone } from '../ui/phone';
import { DialogPanel } from '../ui/dialogPanel';
import { nextDialog } from '../game/dialogs';
import { GAME_MIN_PER_SEC, START_CLOCK, WATCH_MIN, WEATHER, blockLeft, fmtClock, fmtLeft, isWatch, norm, weatherAt } from '../game/shipLife';
import { cousinMessage } from '../game/cousins/cousins';
import { h, type UI } from '../ui/ui';
import { ROOM_TITLES, buildArea, type HuntArea, type HuntItem, type ItemKind, type RoomId } from '../world/hunt';
import { Cabin } from '../world/cabin';
import { glowTexture } from '../world/textures';
import { RoomScene, type Interactable } from './RoomScene';
import { CrewPatrol } from '../world/crew';
import { Beybaba } from '../world/beybaba';
import { vibrate } from '../platform/device';
import { openLog, openDrinks, openEquipment, rewardDaily } from '../ui/shiftActivities';

const RADAR_ACTIVE = 6;
const RADAR_COOLDOWN = 18;
/** Yamukluk dengesi: oda başına aynı anda en az/en çok yamuk ve en büyük açı. */
const MIN_CROOKED = 2;
const MAX_CROOKED = 4;
const MAX_DEG = 10;
/** Kamara tablosu düzeltildikten bu kadar sn sonra yine yamulur (running gag). */
const PAINTING_RECROOK: [number, number] = [4, 7];
const BASE_XP: Record<ItemKind, number> = { tablecloth: 20, painting: 15, tv: 15, rug: 15, chair: 12, books: 12, glasses: 12, photo: 10 };

const FIX_LINES = ['Dümdüz. Su terazisi alkışlıyor.', 'İşte kaptan dokunuşu!', 'Milimetrik. Kuzenler gururlu.', 'Bir yamuk daha tarihe karıştı.'];
const RECROOK_LINES: Record<ItemKind, string> = {
  painting: 'Bu tablo bana inat yapıyor!',
  tablecloth: 'Masa örtüsünü kim yine yamulttu?!',
  chair: 'Sandalyeyi kim çekti? Kimse mi? Tabii…',
  tv: 'Televizyon bile yalpaya uydu!',
  books: 'Kitaplar yine domino oynuyor.',
  photo: 'Kuzenlerle fotoğraf bile bana küsmüş.',
  rug: 'Halı kendi kendine mi yürüyor bu gemide?',
  glasses: 'Çay bardakları yine sıradan çıktı!',
};
/** Kamara tablosu her yamuluşta kaptan farklı bir şey söyler (sırayla, tekrarsız). */
const PAINTING_GRIPES = [
  'Daha yeni düzelttim! Daha yeni!',
  'Bu tablo bana kişisel olarak küs.',
  'Çivisini mi değiştirsem, gemiyi mi?',
  'Tamam, sen kazandın tablo. Şimdilik.',
  'Gemide bir tek bu çerçeve kendi kafasına göre.',
  'Beybaba görse “önce kendini düzelt” der.',
  'Bir dahakine yapıştırıcıyla gelirim.',
  'Ben düzeltiyorum, dalga yamultuyor. Adil değil.',
  'Bu tabloya su terazisi değil, avukat lazım.',
  'Kuzenler bunu duymasın.',
];

/** Düzeltme animasyonu türleri: nesne türüne göre. */
type FixAnim = 'twist' | 'wobble' | 'slide' | 'tap';
export const FIX_ANIMS: Record<ItemKind, FixAnim> = {
  painting: 'twist', photo: 'twist', tv: 'twist',
  chair: 'wobble', glasses: 'wobble',
  rug: 'slide', tablecloth: 'slide',
  books: 'tap',
};
const FIX_LEN: Record<FixAnim, number> = { twist: 0.9, wobble: 1.3, slide: 1.0, tap: 1.2 };
const smoothstep = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** Animasyonun n (0..1) anındaki açı (derece); a: başlangıç işareti/genliği. */
function fixAngle(kind: FixAnim, n: number, a: number): number {
  switch (kind) {
    case 'twist': // ters yöne fazla döndür, "tık" diye oturt
      return n < 0.55 ? -a * 1.4 * Math.sin((n / 0.55) * Math.PI) : -a * 0.18 * Math.sin(((n - 0.55) / 0.45) * Math.PI * 2) * (1 - n);
    case 'wobble': // yerine konur, sönümlü sallanır
      return a * 1.2 * Math.cos(n * Math.PI * 7) * Math.exp(-n * 4.5) * (1 - n);
    case 'slide': // yavaşça kayarak yerine gelir, ucunda küçük taşma
      return a * 1.3 * (1 - smoothstep(n / 0.8)) - a * 0.12 * Math.sin(Math.min(1, Math.max(0, (n - 0.7) / 0.3)) * Math.PI);
    case 'tap': { // üç hafif vuruş: her vuruşta biraz düzelir ve zıplar
      const k = Math.min(2, Math.floor(n * 3));
      const local = n * 3 - k;
      const level = a * 1.2 * (1 - (k + smoothstep(local / 0.35)) / 3);
      return level + a * 0.25 * Math.sin(Math.min(1, local / 0.35) * Math.PI) * (k < 3 ? 1 : 0);
    }
  }
}

/** Tohumlu rastgele (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashStr = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Beybaba'nın azarları: sırayla, tekrarsız. */
const SCOLDS = [
  'Kaptan! Nöbet köprüüstünde tutulur, yemek salonunda değil!',
  'Ben senin yaşındayken nöbette su terazisine bakardım, telefona değil.',
  'Gemi kayıyor, sen geziyorsun. Bu ne rahatlık?',
  'DP kendi kendine bakmıyor kaptan. Ben de bakmam, sen bakacaksın!',
  'Bir dahakine nöbet defterine adını ben yazarım, haberin olsun.',
  'Yamuk tablo düzeltmek nöbetten önemli değil! …Gerçi o da önemli.',
  'Kaptanım, bu gemide nöbet tutan biri var mı? Var: ben. Sen yoksun.',
  'Saklanma! Gördüm seni, şapkan dolabın arkasından çıkıyor.',
];
const NEGLECT_GRACE = 45; // sn: nöbette DP'ye uğramadan geçebilecek süre

const CLEAN_LINES = ['Tertemiz. Bu oda kusursuz… şimdilik.', 'Radar sessiz. Şüpheli derecede düz.', 'Burada yamuk yok. İnanması zor.'];

interface ItemState {
  /** Hedef açı (derece) */
  deg: number;
  /** Görünen açı ve hızı (yay) */
  shown: number;
  vel: number;
  crooked: boolean;
  /** Tekrar yamulma geri sayımı (sn); <0 ise yok */
  timer: number;
}

export interface InteriorProgress {
  sceneId: 'cabin' | 'hunt';
  seed?: number;
  clock?: number;
  leftAt?: number;
  /** DP'ye geçerken biriken sürüklenme */
  drift?: { m: number; deg: number };
  items: [string, ItemState][];
  visited: RoomId[];
}

/**
 * Ortak gemi içi: kabin, koridor, merdiven, köprüüstü, yemek, dinlenme ve güverte.
 * Yamuk nesneyi bul → hizalama mini oyunu → XP. Radar yamukları derece etiketiyle gösterir.
 * Düzeltilenlerin bir kısmı bir süre sonra kendiliğinden yeniden yamulur.
 */
export class HuntScene extends RoomScene {
  readonly id: 'hunt' | 'cabin';
  private transit: { to: RoomId; left: number } | null = null;
  private routes = h('p', { class: 'hn-routes' });
  private area!: HuntArea;
  private state = new Map<string, ItemState>();
  private trophies: { xp: number }[];
  private switching = false;
  private align: { game: AlignGame; item: HuntItem } | null = null;
  private pendingAlign = -1;
  private pendingItem: HuntItem | null = null;
  private reacts = 0;
  private fixesThisRun = 0;
  private visited = new Set<RoomId>();
  /** Devam eden düzeltme animasyonu (D3) */
  private fixAnim: { it: HuntItem; kind: FixAnim; t: number; len: number; a: number } | null = null;
  private gripeIdx = Math.floor(Math.random() * PAINTING_GRIPES.length);
  private restored = false;
  private crew: CrewPatrol | null = null;
  /** "Devam Et": ilk odaya girince uygulanacak konum */
  private resumeAt: { x: number; z: number; yaw: number } | null = null;
  private sessionTimer = 0;
  private sessionSeed = (Math.random() * 2 ** 32) >>> 0;
  private sessionClock = START_CLOCK;
  private wasWatch = true;
  // nöbet disiplini
  private beybaba: Beybaba | null = null;
  private bbCooldown = 0;
  private scoldIdx = Math.floor(Math.random() * SCOLDS.length);
  private scolding = false;
  private neglect = 0;
  /** Nöbette köprüüstü dışında kesintisiz geçen süre (sn) */
  private offBridge = 0;
  private driftWarned = 0;
  private tilt = 0;
  private cardDrift = h('p', { class: 'hn-drift', hidden: true });
  private cardClock = h('p', { class: 'hn-clock' });
  private clockKey = '';
  // telefon
  private phone: Phone;
  private viewShift = 0;
  private chatIn = 45 + Math.random() * 40;

  // radar
  private radarT = -1; // etkin süre sayacı
  private radarCd = 0;
  private radarBtn: HTMLButtonElement;
  private radarLbl = h('small', {}, 'RADAR');
  private sweep: HTMLElement | null = null;
  private tags = new Map<string, HTMLElement>();
  private glows: { item: HuntItem; sprite: THREE.Sprite }[] = [];
  private glowTex = glowTexture();
  private ring: THREE.Mesh;

  // HUD
  private cardTitle = h('h2', {});
  private cardRoom = h('p', {});
  private cardTotal = h('p', {});
  private fadeEl = h('div', { class: 'hn-fade' });
  private hudKey = '';

  constructor(ui: UI, private start: RoomId = 'cabin', sceneId: 'hunt' | 'cabin' = 'hunt') {
    super(ui, 'WASD / Oklar: yürü · Shift: koş · E: düzelt / kapı · Q: radar · R: tepki · Sürükle: kamera');
    this.id = sceneId;
    const got = Save.get().achievements;
    this.trophies = ACHIEVEMENTS.filter((a) => got[a.id]).map((a) => ({ xp: a.xp }));
    this.radarBtn = h('button', { class: 'hn-radar', 'aria-label': 'Yamukluk Radarı', onclick: () => this.radar() }, h('span', {}, '📡', this.radarLbl));
    this.phone = new Phone((open) => {
      this.captain.setPhone(open);
      this.hudEl.classList.toggle('phone-open', open);
      if (open) this.joyRelease();
    });
    this.hudEl.append(h('div', { class: 'hn-card' }, this.cardTitle, this.cardClock, this.cardDrift, this.cardRoom, this.cardTotal, this.routes), this.radarBtn, this.fadeEl, this.phone.button, this.phone.peekEl, this.phone.panel);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7fe0a8, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
  }

  override async init(ctx: SceneContext): Promise<void> {
    await super.init(ctx);
    this.scene.add(this.ring);
    this.wasWatch = isWatch(this.sessionClock);
    this.enter(this.start, null);
    if (this.resumeAt) {
      this.pos.set(this.resumeAt.x, this.resumeAt.z);
      this.yaw = this.resumeAt.yaw;
      this.resumeAt = null;
      this.saveSession();
    }
    if (!this.restored) Save.incStat(this.id === 'cabin' ? 'cabinVisits' : 'huntRuns');
    this.say('Gemide bir yerlerde yamukluk kokusu var. Radarı aç!', 3200);
    if (import.meta.env.DEV) {
      const hooks = window as unknown as Record<string, unknown>;
      hooks.__hunt = { scene: this, captain: this.captain };
      if (this.id === 'cabin') hooks.__cabin = { scene: this, captain: this.captain, cabin: this.room };
    }
  }

  // ---------------------------------------------------------------- gemi saati
  get clock(): number {
    return this.sessionClock;
  }

  get onWatch(): boolean {
    return isWatch(this.sessionClock);
  }

  /** Hızlandırılmış saat: 1 sn = 1 oyun dakikası. Nöbet/istirahat geçişlerinde kaptan haber verir. */
  private updateClock(dt: number): void {
    if (!this.switching) this.sessionClock = norm(this.sessionClock + dt * GAME_MIN_PER_SEC);
    const watch = isWatch(this.sessionClock);
    if (watch !== this.wasWatch) {
      this.wasWatch = watch;
      this.onWatchChange(watch);
    }
    this.swayAmp = WEATHER[weatherAt(this.sessionSeed, this.sessionClock)].sway;
    const left = blockLeft(this.sessionClock);
    const w = WEATHER[weatherAt(this.sessionSeed, this.sessionClock)];
    const key = `${fmtClock(this.sessionClock)}|${watch}|${w.label}`;
    if (key === this.clockKey) return;
    this.clockKey = key;
    this.hudEl.dataset.watch = watch ? 'watch' : 'rest';
    this.cardClock.replaceChildren(
      h('b', {}, fmtClock(this.sessionClock)),
      h('span', { class: `hn-watch ${watch ? 'on' : 'off'}` }, watch ? 'NÖBET' : 'İSTİRAHAT'),
      `${fmtLeft(left)} · ${w.icon} ${w.label}`,
    );
  }

  /** Nöbet başladı/bitti. */
  protected onWatchChange(watch: boolean): void {
    if (!watch) {
      if (this.driftM > 0.5) {
        this.neglect = 0;
        this.driftWarned = 0;
        this.say('Nöbet devredildi. Gemi biraz kaymış… kimse fark etmedi, umarım.', 3200);
        Audio.notify();
        this.refreshNear();
        return;
      }
      this.neglect = 0;
      this.driftWarned = 0;
    }
    this.say(watch ? 'Nöbet başladı! Köprüüstüne, DP beni bekler.' : 'Nöbet bitti. İstirahat: uyku, telefon, gezmek serbest.', 3200);
    Audio.notify();
    this.refreshNear();
  }

  // ---------------------------------------------------------------- sohbet
  private dialog: DialogPanel | null = null;

  private talkTo(name: string): void {
    if (this.dialog) return;
    const d = nextDialog(name);
    if (!d) {
      this.say(this.crew!.talk(name), 4200);
      return;
    }
    Save.incStat('crewChats');
    this.crew?.hold(name, true);
    this.joyRelease();
    this.vel.set(0, 0);
    this.dialog = new DialogPanel(d, (xp) => {
      this.dialog = null;
      this.hudEl.classList.remove('talking');
      this.crew?.hold(name, false);
      if (xp) this.say(`İyi sohbetti. +${xp} XP`, 1800);
      this.refreshNear();
    });
    this.hudEl.classList.add('talking');
    this.hudEl.append(this.dialog.el);
  }

  // ---------------------------------------------------------------- nöbet disiplini
  /** Nöbette köprüüstü dışındaki odalarda Beybaba devriye gezebilir. */
  private spawnBeybaba(id: RoomId): void {
    if (id === 'bridge') this.offBridge = 0;
    if (!this.onWatch || id === 'bridge' || id === 'stairs' || this.bbCooldown > 0 || this.offBridge < 60) return;
    if (import.meta.env.DEV && (window as unknown as { __noPatrol?: boolean }).__noPatrol) return;
    const chance = this.neglect > NEGLECT_GRACE ? 0.9 : 0.55;
    if (Math.random() >= chance) return;
    this.beybaba = new Beybaba(this.area.room, { x: this.pos.x, z: this.pos.y });
  }

  get driftM(): number {
    return Math.max(0, this.neglect - NEGLECT_GRACE) * 0.25;
  }

  get driftDeg(): number {
    return Math.max(0, this.neglect - NEGLECT_GRACE) * 0.1;
  }

  private updateDiscipline(dt: number, t: number): void {
    this.bbCooldown = Math.max(0, this.bbCooldown - dt);
    // DP ihmali: nöbette DP konsoluna uğranmadıkça gemi kayar, ekran yavaşça yamulur
    if (this.onWatch && !this.switching) {
      this.neglect += dt;
      if (this.area.id !== 'bridge') this.offBridge += dt;
    } else if (!this.onWatch) this.offBridge = 0;
    const m = this.driftM, deg = this.driftDeg;
    const tiltTarget = (-Math.min(7, deg * 0.6) * Math.PI) / 180 * Math.max(0.4, Save.settings.motion);
    this.tilt += (tiltTarget - this.tilt) * (1 - Math.exp(-dt * 0.8));
    this.extraRoll = this.tilt;
    this.cardDrift.hidden = m < 0.5;
    if (m >= 0.5) this.cardDrift.textContent = `⚠ DP ihmal: gemi ${Math.round(m)} m kaydı · ${Math.round(deg)}°`;
    const step = m >= 25 ? 2 : m >= 8 ? 1 : 0;
    if (step > this.driftWarned) {
      this.driftWarned = step;
      this.phone.incoming(cousinMessage('drift'));
      if (step === 1) this.say('İçimde bir his var… DP’ye bakmam lazım.', 2600);
    }
    // Beybaba
    const bb = this.beybaba;
    if (!bb) return;
    if (!this.onWatch) {
      bb.dispose();
      this.beybaba = null;
      return;
    }
    const ev = bb.update(dt, this.pos, t);
    if (ev === 'spotted' && !this.scolding) {
      this.say('Beybaba: Kaptan? Sen nöbette değil miydin?', 2200);
      if (!this.captain.busy) this.captain.play('surprised');
    } else if (ev === 'caught') this.caught(bb);
  }

  /** Yakalandı: azar, XP cezası, Kuzenler dalgası, köprüüstüne gönderilir. */
  private caught(bb: Beybaba): void {
    if (this.scolding) return;
    this.scolding = true;
    bb.frozen = true;
    this.vel.set(0, 0);
    this.phone.close();
    this.lookAt(bb.position.x, bb.position.z);
    this.captain.play('surprised');
    const line = SCOLDS[this.scoldIdx++ % SCOLDS.length];
    this.say(`Beybaba: ${line}`, 3800);
    const before = Save.get().progress.xp;
    const after = Save.addXp(-15);
    Save.incStat('beybabaCaught');
    Audio.comic();
    vibrate([60, 40, 60], Save.settings.vibration);
    this.ui.toast(before - after > 0 ? `Beybaba yakaladı! −${before - after} XP` : 'Beybaba yakaladı! Kesecek XP bile yokmuş.', undefined, true, 2600);
    window.setTimeout(() => this.phone.incoming(cousinMessage('caught')), 2600);
    window.setTimeout(() => {
      this.scolding = false;
      this.bbCooldown = 60;
      if (this.area.id === 'bridge') return;
      this.switching = true;
      this.fadeEl.classList.add('on');
      this.transit = { to: 'bridge', left: 0.6 };
    }, 3900);
  }

  /** İstirahatte yatakta uyunur: saat sonraki nöbetin başına atlar. */
  private sleep(): void {
    if (this.onWatch) {
      this.say('Nöbette uyumak mı? Beybaba duymasın!', 2600);
      return;
    }
    this.switching = true;
    this.fadeEl.classList.add('on');
    window.setTimeout(() => {
      this.sessionClock = norm(this.sessionClock + blockLeft(this.sessionClock));
      this.switching = false;
      this.fadeEl.classList.remove('on');
      Save.incStat('naps');
      this.say(`${fmtClock(this.sessionClock)}. Günaydın kaptan… yine nöbet.`, 2800);
    }, 900);
  }

  // ---------------------------------------------------------------- yamukluk dengesi
  /**
   * Odaya ilk girişte hangi nesnelerin yamuk olduğu oturum tohumuyla seçilir:
   * her yeni vardiyada farklı nesneler, devam edince aynıları. Oda başına 2-4 yamuk, en fazla 10°.
   */
  private planRoom(id: RoomId): void {
    const fresh = this.area.items.filter((it) => !this.state.has(it.key));
    if (!fresh.length) return;
    const r = rng(this.sessionSeed ^ hashStr(id));
    const order = [...fresh].sort(() => r() - 0.5);
    const already = this.area.items.filter((it) => this.state.get(it.key)?.crooked).length;
    const want = Math.min(order.length, Math.max(0, MIN_CROOKED + Math.floor(r() * (MAX_CROOKED - MIN_CROOKED + 1)) - already));
    order.forEach((it, i) => {
      const crooked = i < want;
      const deg = crooked ? (r() < 0.5 ? -1 : 1) * Math.min(MAX_DEG, it.maxDeg) * (0.55 + r() * 0.45) : 0;
      this.state.set(it.key, { deg, shown: deg, vel: 0, crooked, timer: -1 });
    });
  }

  /** Bir odadaki yamuk sayısı (anahtar öneki ile; oda yüklü olmasa da). */
  private crookedIn(room: string): number {
    let n = 0;
    for (const [k, st] of this.state) if (st.crooked && k.startsWith(`${room}/`)) n++;
    return n;
  }

  /** Düzeltmeden sonra: oda 2'nin altına inince bir süre sonra başka bir nesne yamulur. */
  private scheduleRecrook(room: string, fixedKey: string): void {
    if (fixedKey === 'cabin/painting') {
      const st = this.state.get(fixedKey)!;
      st.timer = PAINTING_RECROOK[0] + Math.random() * (PAINTING_RECROOK[1] - PAINTING_RECROOK[0]);
      return;
    }
    if (this.crookedIn(room) >= MIN_CROOKED) return;
    const keys = [...this.state.keys()].filter((k) => k.startsWith(`${room}/`) && k !== fixedKey && k !== 'cabin/painting' && !this.state.get(k)!.crooked && this.state.get(k)!.timer < 0);
    const k = keys[Math.floor(Math.random() * keys.length)];
    if (k) this.state.get(k)!.timer = 25 + Math.random() * 25;
  }

  // ---------------------------------------------------------------- odalar
  private enter(id: RoomId, from: RoomId | null): void {
    this.stopRadarVisuals();
    this.beybaba?.dispose();
    this.beybaba = null;
    this.crew?.dispose();
    this.area = buildArea(id, this.trophies, ACHIEVEMENTS.length);
    this.crew = new CrewPatrol(this.area.room,id);
    this.planRoom(id);
    for (const it of this.area.items) {
      const st = this.state.get(it.key)!;
      st.shown = st.deg;
      st.vel = 0;
      it.set((st.shown * Math.PI) / 180);
    }
    this.setRoom(this.area.room, this.area.spawn(from));
    if (id === 'bridge' && from === null) this.pos.set(.9, -.95);
    this.visited.add(id);
    this.hudKey = '';
    this.spawnBeybaba(id);
    if (!this.resumeAt) this.saveSession();
  }

  private goTo(to: RoomId): void {
    if (this.switching) return;
    this.switching = true;
    const door = this.area.doors.find((d) => d.to === to);
    if (!door) { this.switching = false; return; }
    this.room.openDoor(door.x, door.z);
    this.captain.play('interact');
    this.transit = { to, left: 0.85 };
  }

  private count(id: RoomId = this.area.id): number {
    let n = 0;
    for (const [k, st] of this.state) if (k.startsWith(id + '/') && st.crooked) n++;
    return n;
  }

  protected interactables(): Interactable[] {
    if (this.switching) return [];
    const list: Interactable[] = this.area.doors.map((d) => ({
      id: 'door:' + d.to,
      x: d.x,
      z: d.z,
      r: 0.75,
      look: { x: d.x, z: d.z },
      label: d.label,
      icon: '🚪',
      run: () => this.goTo(d.to),
    }));
    if (this.area.room instanceof Cabin) {
      const spots = this.area.room.spots;
      list.push({ id: 'shelf', ...spots.shelf, label: 'Kupalara bak', icon: '🏆', run: () => this.ui.openAchievements() });
      list.push({ id: 'bed', x: -1.2, z: 0.95, r: 0.85, look: { x: -2.2, z: 0.95 }, label: this.onWatch ? 'Yatak (nöbetteyken olmaz)' : 'Uyu: sonraki nöbete kadar', icon: '🛏️', run: () => this.sleep() });
      list.push({ id: 'computer', ...spots.computer, label: 'Vardiya bilgisayarı', icon: '🖥️', run: () => this.say('DP operasyonu köprüüstündeki konsoldan başlatılır. Koridordan merdiven holüne geç.', 4500) });
    }
    if (this.area.id === 'bridge') list.push({
      id: 'dp-console', x: .85, z: -1.4, r: .95,
      look: { x: .45, z: -2 }, label: 'DP Operasyonu', icon: '🕹️',
      run: () => this.ui.nav?.shift(),
    });
    if (this.area.id === 'bridge') list.push({
      id: 'helm', x: -1.95, z: -1.35, r: .9,
      look: { x: -1.95, z: -2 }, label: 'Seyir: gemiyi sür', icon: '🧭',
      run: () => this.ui.nav?.transit(),
    });
    if (this.area.id === 'bridge') list.push({ id: 'daily-log', x: 2.2, z: 1.55, r: .9, look: {x:2.1,z:.9}, label: 'Seyir defterini doldur', icon: '📖', run: () => openLog(this.ui) });
    if (this.area.id === 'mess') list.push({ id: 'daily-drink', x: -.9, z: -1.7, r: .85, look: {x:-.9,z:-2.7}, label: 'Çay / kahve al', icon: '☕', run: () => openDrinks(this.ui) });
    if (this.area.id === 'deck') list.push({ id: 'daily-equipment', x: 2.7, z: .8, r: .9, look: {x:3.6,z:.8}, label: 'Ekipmanı kontrol et', icon: '🛟', run: () => openEquipment(this.ui) });
    for (const p of this.crew?.people ?? []) {
      const {x,z} = p.model.group.position;
      list.push({ id: 'crew:' + p.name, x, z, r: .95, look: { x, z }, label: `Konuş: ${p.name}`, icon: '💬', run: () => this.talkTo(p.name) });
    }
    for (const it of this.area.items) {
      const st = this.state.get(it.key)!;
      if (!st.crooked) continue;
      const c = it.center.getWorldPosition(TMP);
      list.push({ id: it.key, x: it.x, z: it.z, r: it.r, look: { x: c.x, z: c.z }, label: `Düzelt: ${it.name}`, icon: '📐', run: () => this.startFix(it) });
    }
    return list;
  }

  protected override canMove(): boolean {
    return !this.align && this.pendingAlign < 0 && !this.switching && !this.phone.isOpen && !this.scolding && !this.dialog;
  }

  protected override onKey(code: string): boolean {
    if (code === 'KeyP' && !this.align && !this.dialog) {
      this.phone.toggle();
      return true;
    }
    if (code === 'Escape' && this.dialog) {
      this.dialog.close();
      return true;
    }
    if (code === 'Escape' && this.phone.isOpen) {
      this.phone.close();
      return true;
    }
    if (this.phone.isOpen) return false;
    if (code === 'KeyQ') {
      this.radar();
      return true;
    }
    return false;
  }

  protected override emoteLine(): string {
    const n = this.count();
    return n ? `Bu odada ${n} yamuk var, hissediyorum!` : 'Her şey düz ama ben yine de sinirliyim.';
  }

  // ---------------------------------------------------------------- hizalama
  private startFix(it: HuntItem): void {
    this.captain.play('interact');
    this.pendingAlign = 0.4;
    this.pendingItem = it;
    this.zoom = Math.min(this.zoom, 0.8);
  }

  private openAlign(it: HuntItem): void {
    const st = this.state.get(it.key)!;
    const game = new AlignGame(
      it.kind,
      it.name,
      st.deg,
      (deg) => {
        st.shown = deg;
        st.vel = 0;
        it.set((deg * Math.PI) / 180);
      },
      (r) => this.endAlign(it, r),
    );
    this.align = { game, item: it };
    this.hudEl.classList.add('aligning');
    this.hudEl.append(game.el);
  }

  private endAlign(it: HuntItem, r: AlignResult | null): void {
    this.align = null;
    this.hudEl.classList.remove('aligning');
    const st = this.state.get(it.key)!;
    if (!r) {
      // vazgeçti: bıraktığı yerde kalır (ama düz sayılmaz)
      st.deg = Math.sign(st.shown || 1) * Math.max(3, Math.abs(st.shown));
      this.say('Sonra hallederim… belki.', 1600);
      return;
    }
    st.deg = 0;
    st.vel = 0;
    st.crooked = false;
    st.timer = -1;
    this.scheduleRecrook(it.key.split('/')[0], it.key);
    // nesne türüne göre bitiş animasyonu
    const kind = FIX_ANIMS[it.kind];
    this.fixAnim = { it, kind, t: 0, len: FIX_LEN[kind], a: (Math.sign(st.shown) || 1) * 5 };
    const bonus = Math.max(0, Math.min(8, Math.round(10 - r.time)));
    const xp = BASE_XP[it.kind] + bonus;
    Save.addXp(xp);
    Audio.success();
    Save.incStat('huntFixes');
    rewardDaily(this.ui,'fix',it.key);
    if (it.key === 'cabin/painting') Save.incStat('paintingFixes');
    Save.incStat('huntXp', xp);
    this.fixesThisRun++;
    this.captain.play(kind === 'tap' ? 'interact' : 'cheer');
    const line = FIX_LINES[Math.floor(Math.random() * FIX_LINES.length)];
    this.say(`${line} +${xp} XP${bonus ? ' (hız bonusu!)' : ''}`, 2400);
    if (it.kind === 'tablecloth') {
      const def = unlockAchievement('tablecloth');
      if (def) this.ui.toast(`🏆 Başarı: ${def.title} (+${def.xp} XP)`, undefined, true, 3800);
    }
    if (this.count() === 0) window.setTimeout(() => this.say(`${ROOM_TITLES[this.area.id]} kusursuz! Şimdilik…`, 2400), 2500);
    this.hudKey = '';
  }

  // ---------------------------------------------------------------- radar
  private radar(): void {
    if (this.radarCd > 0 || this.align || this.switching || this.captain.busy) return;
    this.radarCd = RADAR_COOLDOWN;
    this.radarT = 0;
    Save.incStat('huntScans');
    this.captain.play('scan');
    this.vel.set(0, 0);
    this.ring.visible = true;
    this.sweep?.remove();
    this.sweep = h('div', { class: 'hn-sweep' });
    this.hudEl.prepend(this.sweep);
    this.radarBtn.classList.add('active');
  }

  private showMarks(): void {
    const crooked = this.area.items.filter((it) => this.state.get(it.key)!.crooked);
    if (!crooked.length) {
      this.say(CLEAN_LINES[Math.floor(Math.random() * CLEAN_LINES.length)], 2400);
      return;
    }
    this.say(`Radar ${crooked.length} yamukluk buldu!`, 2000);
    for (const it of crooked) {
      const sm = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff6a4a, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
      const sprite = new THREE.Sprite(sm);
      sprite.renderOrder = 10;
      this.scene.add(sprite);
      this.glows.push({ item: it, sprite });
      const tag = h('div', { class: 'hn-tag' }, it.name, h('b', {}));
      this.hudEl.append(tag);
      this.tags.set(it.key, tag);
    }
  }

  private stopRadarVisuals(): void {
    for (const g of this.glows) {
      this.scene.remove(g.sprite);
      g.sprite.material.dispose();
    }
    this.glows = [];
    for (const t of this.tags.values()) t.remove();
    this.tags.clear();
    this.sweep?.remove();
    this.sweep = null;
    this.ring.visible = false;
    this.radarT = -1;
    this.radarBtn.classList.remove('active');
  }

  private updateRadar(dt: number, t: number): void {
    if (this.radarCd > 0) this.radarCd = Math.max(0, this.radarCd - dt);
    const p = 1 - this.radarCd / RADAR_COOLDOWN;
    this.radarBtn.style.setProperty('--p', p.toFixed(3));
    this.radarBtn.disabled = this.radarCd > 0;
    this.radarLbl.textContent = this.radarCd > 0 ? `${Math.ceil(this.radarCd)} sn` : 'RADAR';
    if (this.radarT < 0) return;
    const prev = this.radarT;
    this.radarT += dt;
    if (prev < 0.55 && this.radarT >= 0.55) this.showMarks();
    // yayılan halka
    const k = Math.min(1, this.radarT / 1.3);
    const maxR = Math.hypot(this.room.w, this.room.d) + 0.5;
    this.ring.visible = k < 1;
    this.ring.position.set(this.pos.x, 0.03, this.pos.y);
    this.ring.scale.setScalar(0.2 + k * maxR);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    // işaretler
    const W = this.hudEl.clientWidth;
    const H = this.hudEl.clientHeight;
    const fadeOut = Math.min(1, (RADAR_ACTIVE - this.radarT) / 0.6);
    for (const g of this.glows) {
      const st = this.state.get(g.item.key)!;
      const c = g.item.center.getWorldPosition(TMP);
      g.sprite.position.copy(c);
      const pulse = 0.85 + Math.sin(t * 6) * 0.15;
      g.sprite.scale.setScalar((st.crooked ? 0.9 : 0.6) * pulse);
      g.sprite.material.color.set(st.crooked ? 0xff6a4a : 0x7fe0a8);
      g.sprite.material.opacity = Math.max(0, fadeOut);
      const tag = this.tags.get(g.item.key);
      if (!tag) continue;
      c.y += 0.32;
      c.project(this.camera);
      const vis = c.z < 1 && fadeOut > 0;
      tag.hidden = !vis;
      if (vis) tag.style.transform = `translate(${((c.x + 1) / 2) * W}px, ${((1 - c.y) / 2) * H}px) translate(-50%, -100%)`;
      tag.style.opacity = String(Math.max(0, fadeOut));
      tag.classList.toggle('ok', !st.crooked);
      (tag.lastChild as HTMLElement).textContent = st.crooked ? `${Math.abs(st.shown).toFixed(0)}°` : '0° ✓';
    }
    if (this.radarT >= RADAR_ACTIVE) this.stopRadarVisuals();
  }

  // ---------------------------------------------------------------- çerçeve
  protected override tick(dt: number, t: number): void {
    this.crew?.update(dt,this.pos,!this.canMove());
    this.updateClock(dt);
    this.updateDiscipline(dt, t);
    // telefon: kaptan bakarken kamera yaklaşır, sahne panelin solunda kalır
    const phoneOn = this.phone.isOpen;
    const target = phoneOn ? 0.2 : 0;
    this.viewShift += (target - this.viewShift) * (1 - Math.exp(-dt * 6));
    if (Math.abs(this.viewShift) < 1e-3 && !phoneOn) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      this.viewShift = 0;
    } else {
      const a = this.camera.aspect;
      this.camera.setViewOffset(1000 * a, 1000, 1000 * a * this.viewShift, 0, 1000 * a, 1000);
    }
    if (phoneOn && !this.align) this.zoom = Math.max(0.6, this.zoom - dt * 0.8);
    // Kuzenler ara sıra yazar (gemide gezerken)
    this.chatIn -= dt;
    if (this.chatIn <= 0 && !this.align && !this.switching) {
      this.chatIn = 70 + Math.random() * 60;
      this.phone.incoming(cousinMessage('any'));
    }
    // otomatik kayıt: kaldığı yerden devam
    this.sessionTimer += dt;
    if (this.sessionTimer >= 4 && !this.transit) this.saveSession();
    if (this.transit) {
      this.transit.left -= dt;
      if (this.transit.left < .25) this.fadeEl.classList.add('on');
      if (this.transit.left <= 0) {
        const to = this.transit.to, from = this.area.id;
        this.transit = null;
        this.enter(to, from);
        this.switching = false;
        this.fadeEl.classList.remove('on');
        this.say(ROOM_TITLES[to], 1800);
      }
    }
    if (this.pendingAlign >= 0) {
      this.pendingAlign -= dt;
      if (this.pendingAlign < 0 && this.pendingItem) {
        this.openAlign(this.pendingItem);
        this.pendingItem = null;
      }
    }
    this.align?.game.update(dt);
    if (!this.align && !this.phone.isOpen && this.zoom < 1) this.zoom = Math.min(1, this.zoom + dt * 0.25);

    // tekrar yamulma sayaçları (tüm gemi)
    for (const [key, st] of this.state) {
      if (st.timer < 0 || st.crooked) continue;
      st.timer -= dt;
      if (st.timer > 0) continue;
      const here = this.area.items.find((i) => i.key === key);
      // mini oyun açıkken o nesne bozulmaz; erteler
      if (here && (this.align || this.switching)) {
        st.timer = 4;
        continue;
      }
      // odada zaten çok yamuk varsa bekle
      if (this.crookedIn(key.split('/')[0]) >= MAX_CROOKED) {
        st.timer = 10;
        continue;
      }
      const sign = Math.random() < 0.5 ? -1 : 1;
      const max = Math.min(MAX_DEG, here?.maxDeg ?? MAX_DEG);
      st.deg = sign * max * (0.55 + Math.random() * 0.45);
      st.crooked = true;
      st.timer = -1;
      if (!here) {
        st.shown = st.deg;
        continue;
      }
      st.vel = sign * 140;
      this.reacts++;
      if (!this.captain.busy) {
        this.lookAt(here.center.getWorldPosition(TMP).x, TMP.z);
        this.captain.play(this.reacts % 2 ? 'surprised' : 'angry');
      }
      this.say(key === 'cabin/painting' ? PAINTING_GRIPES[this.gripeIdx++ % PAINTING_GRIPES.length] : RECROOK_LINES[here.kind], 2600);
      this.hudKey = '';
    }

    // yaylar (mini oyundaki nesne hariç)
    const fa = this.fixAnim;
    if (fa) {
      fa.t += dt;
      const n = fa.t / fa.len;
      const st = this.state.get(fa.it.key)!;
      if (n >= 1 || st.crooked || !this.area.items.includes(fa.it)) {
        this.fixAnim = null;
        if (!st.crooked) { st.shown = 0; st.vel = 0; }
      } else {
        // mini oyunun bıraktığı açıdan yumuşak giriş (zıplama yok)
        st.shown = fixAngle(fa.kind, n, fa.a) * smoothstep(n / 0.12);
        st.vel = 0;
        fa.it.set((st.shown * Math.PI) / 180);
      }
    }
    for (const it of this.area.items) {
      if (this.align?.item === it || this.fixAnim?.it === it) continue;
      const st = this.state.get(it.key)!;
      const acc = -40 * (st.shown - st.deg) - 5 * st.vel;
      st.vel += acc * dt;
      st.shown += st.vel * dt;
      it.set((st.shown * Math.PI) / 180);
    }

    this.updateRadar(dt, t);
    this.updateCard();
  }

  private updateCard(): void {
    const n = this.count();
    const total = Save.get().stats.huntFixes ?? 0;
    const key = `${this.area.id}|${n}|${total}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.cardTitle.textContent = this.area.title;
    this.routes.textContent = 'Bağlantılar: ' + this.area.doors.map(d => ROOM_TITLES[d.to]).join(' · ');
    this.hudEl.dataset.room = this.area.id;
    this.cardRoom.replaceChildren('Bu odada: ', h('b', { class: n ? '' : 'clean' }, n ? `${n} yamuk` : 'kusursuz ✓'));
    this.cardTotal.replaceChildren('Düzeltilen: ', h('b', {}, String(total)), this.fixesThisRun ? ` (bu tur ${this.fixesThisRun})` : '');
  }

  override onPause(): void {
    super.onPause();
  }

  captureProgress(): InteriorProgress {
    return { sceneId: this.id, seed: this.sessionSeed, clock: this.sessionClock, leftAt: Date.now(), drift: { m: this.driftM, deg: this.driftDeg }, items: [...this.state].map(([k, v]) => [k, { ...v }]), visited: [...this.visited] };
  }

  restoreProgress(progress: InteriorProgress): void {
    this.restored = true;
    this.state = new Map(progress.items.map(([k, v]) => [k, { ...v }]));
    this.visited = new Set(progress.visited);
    if (progress.seed !== undefined) this.sessionSeed = progress.seed;
    this.neglect = 0; // DP'ye bakıldı
    // DP/TikTuk'ta geçen süre de saate eklenir (1 sn = 1 dk, en fazla bir nöbet)
    if (progress.clock !== undefined) this.sessionClock = norm(progress.clock + Math.min(WATCH_MIN, (Date.now() - (progress.leftAt ?? Date.now())) / 1000) * GAME_MIN_PER_SEC);
  }

  /** Kaldığı yerden devam için oturum özeti. */
  sessionSnapshot(): SessionData {
    return {
      at: Date.now(),
      scene: this.id,
      room: this.area.id,
      x: this.pos.x,
      z: this.pos.y,
      yaw: this.yaw,
      items: [...this.state].map(([k, v]) => [k, { deg: v.deg, crooked: v.crooked, timer: v.timer }]),
      visited: [...this.visited],
      clock: this.sessionClock,
      seed: this.sessionSeed,
      neglect: this.neglect,
    };
  }

  saveSession(): void {
    this.sessionTimer = 0;
    if (!this.area) return;
    Save.setSession(this.sessionSnapshot());
  }

  /** Kayıtlı oturumdan başlat (init'ten önce çağrılır; başlangıç odası oturumun odası olmalı). */
  resumeSession(s: SessionData): void {
    this.restored = true;
    this.state = new Map(s.items.map(([k, v]) => [k, { deg: v.deg, shown: v.deg, vel: 0, crooked: v.crooked, timer: v.timer }]));
    this.visited = new Set(s.visited as RoomId[]);
    this.resumeAt = { x: s.x, z: s.z, yaw: s.yaw };
    this.sessionSeed = s.seed;
    this.sessionClock = s.clock;
    this.neglect = s.neglect ?? 0;
  }

  override dispose(): void {
    if (this.area && !this.switching) this.saveSession();
    this.phone.dispose();
    this.beybaba?.dispose();
    this.beybaba = null;
    this.crew?.dispose();
    this.crew = null;
    this.switching = false;
    this.transit = null;
    this.align?.game.dispose();
    this.align = null;
    this.stopRadarVisuals();
    this.glowTex.dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    super.dispose();
  }
}

const TMP = new THREE.Vector3();
