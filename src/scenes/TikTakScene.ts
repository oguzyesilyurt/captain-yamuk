import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { Save } from '../core/save';
import { GameScene, type SceneContext } from '../core/scene';
import { levelInfo, unlockAchievement, type AchievementDef, type AchievementId, type LevelInfo } from '../game/career';
import { CarAudio } from '../game/tiktak/audio';
import { CarPhysics, DriveControls } from '../game/tiktak/drive';
import { Traffic, type PlayerState } from '../game/tiktak/traffic';
import { vibrate } from '../platform/device';
import '../ui/tiktak.css';
import { TikTakHud, fmtTL, type TkMark } from '../ui/tiktakHud';
import type { UI } from '../ui/ui';
import { mat } from '../world/geo';
import { Sea } from '../world/sea';
import { createSky, dayAtmosphere, type Atmosphere } from '../world/sky';
import { PlayerCar, trafficGeometry } from '../world/tiktak/car';
import { TikTakWorld, type VehicleSet } from '../world/tiktak/map';
import { BRIDGE_HALF, LOT, ROAD_HW, START, TOLL_X, deckY, inLot, type Projection } from '../world/tiktak/route';

// Mizahi oyun içi ücretler (gerçek tarife değildir)
const RENT_OPEN = 89.9;
const RENT_PER_MIN = 6.9;
const RENT_PER_KM = 3.45;
const TOLL_FEE = 147.5;
const BUMP_FEE = 75;
const RETURN_BOX = { x0: -486, x1: -472, z0: -3.4, z1: 3.4 };

const SENDERS = ['Eşin', 'Kızın', 'Oğlun', 'Annen', 'Kayınço', 'Kuzen'];
const MOCK_POOL: Record<number, string[]> = {
  20: ['Kaptan araba mı kiralamış? Nereye gidiyor?', 'Konum attın, haritada otoyol görünüyor. Hayırdır?'],
  40: ['Köprüye mi gidiyorsun? Neden?', 'Karşıya geçince ne yapacaksın, merak ettik.'],
  60: ['Kira sayacını ekran görüntüsü aldım. 😂', 'Bu yolculuğun bir amacı var, değil mi?'],
  80: ['Bu yolculuğu aile grubuna sabitledik. 📌', 'Köprü + kira = bir haftalık çay parası.'],
  100: ['Asrın ulaşım planı. Torunlara anlatılacak.', 'Gemiyi düz tutamadın, bari yolu düz tut dedik… o da dönüş oldu.'],
};

type State = 'brief' | 'run' | 'end';

interface Milestone {
  s: number;
  done: boolean;
  run: () => void;
}

interface Cine {
  t: number;
  dur: number;
  kind: 'out' | 'back';
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** TikTak Macerası: havalimanından kiralık araçla köprüye gidip geri dönme. */
export class TikTakScene extends GameScene {
  readonly id = 'tiktak';
  override readonly requiresLandscape = true;
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.5, 3200);

  private atm: Atmosphere = dayAtmosphere();
  private sea = new Sea(this.atm, false);
  private sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  private hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5a6a3a, 1.0);
  private world!: TikTakWorld;
  private traffic!: Traffic;
  private car = new PlayerCar();
  private phys = new CarPhysics();
  private controls = new DriveControls();
  private audio = new CarAudio();
  private view!: TikTakHud;
  private touch = isTouchDevice();
  private state: State = 'brief';

  // ilerleme
  private proj: Projection = { i: 0, s: 0, lat: 0, tx: 1, tz: 0 };
  private hint = -1;
  private lastS = 0;
  private total = 0;
  private onRoad = false;
  private milestones: Milestone[] = [];
  private objective = 'Otoparktan çık, otoyola katıl';
  private finalLeg = false;
  private returnMarker!: THREE.Mesh;

  // sayaçlar
  private time = 0;
  private dist = 0;
  private toll = 0;
  private tollCount = 0;
  private damage = 0;
  private bumps = 0;
  private bumpCd = 0;
  private mock = 0;
  private mockArmed = new Set([20, 40, 60, 80, 100]);
  private famCd = 0;
  private lastSender = '';
  private wrongWay = 0;
  private scrapeCd = 0;
  private unlocked: AchievementDef[] = [];
  private careerStart: LevelInfo = levelInfo(Save.get().progress.xp);

  // kamera
  private camYaw = START.heading;
  private camPos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private zoom = 1;
  private cine: Cine | null = null;
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private playerSet: VehicleSet = { count: 1, x: new Float32Array(1), z: new Float32Array(1) };
  private hudTimer = 0;
  private cleanup: (() => void)[] = [];

  constructor(private ui: UI) {
    super();
  }

  override async init(ctx: SceneContext): Promise<void> {
    const q = ctx.quality.level === 'high' ? 2 : ctx.quality.level === 'medium' ? 1 : 0;
    this.scene.add(createSky(this.atm, q > 0));
    const envScene = new THREE.Scene();
    const envSky = createSky(this.atm, false);
    envScene.add(envSky);
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0, 0.1, 2000).texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();
    this.scene.fog = new THREE.Fog(this.atm.uniforms.uHorizon.value.clone().lerp(new THREE.Color('#bcd3e6'), 0.4), 320, 1300);

    this.scene.add(this.hemi);
    const sc = this.sun.shadow.camera;
    sc.left = -38;
    sc.right = 38;
    sc.top = 38;
    sc.bottom = -38;
    sc.near = 5;
    sc.far = 260;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    this.sea.setSpecular(0.45);
    this.sea.setAmplitude(0.7);
    this.scene.add(this.sea.mesh);

    this.world = new TikTakWorld(q as 0 | 1 | 2);
    this.scene.add(this.world.group);
    this.traffic = new Traffic(this.world.track, [12, 20, 28][q]);
    for (const m of this.traffic.meshes) this.scene.add(m);
    this.scene.add(this.parkedCars());
    this.scene.add(this.car.root);

    // iade alanı işareti
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.2, 48),
      new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set((RETURN_BOX.x0 + RETURN_BOX.x1) / 2, deckY(-480) + 0.12, 0);
    ring.visible = false;
    this.returnMarker = ring;
    this.scene.add(ring);

    this.phys.x = START.x;
    this.phys.z = START.z;
    this.phys.h = START.heading;
    this.buildMilestones();
    this.syncCar(0);

    const track = this.world.track;
    const L = track.length;
    const f = (s: number) => s / L;
    const marks: TkMark[] = [
      { f: 0, icon: '🅿', label: 'Kiralama' },
      { f: f(this.sAt('toll1')), icon: '🎫', label: 'Gişe' },
      { f: f(this.sAt('bridge1mid')), icon: '🌉', label: 'Köprü' },
      { f: f(this.sAt('uturn')), icon: '↩', label: 'Dönüş' },
      { f: f(this.sAt('bridge2mid')), icon: '🌉', label: 'Köprü (yine)' },
      { f: f(this.sAt('toll2')), icon: '🎫', label: 'Gişe (yine)' },
      { f: 1, icon: '🏁', label: 'İade' },
    ];
    this.view = new TikTakHud(this.ui.root, this.controls.el, marks);
    if (!this.touch) this.view.el.classList.add('desk');
    this.controls.onHorn = () => this.honk();
    this.view.showBriefing(this.touch, () => this.begin());
    this.pushHud();
    this.bindWheel();
    this.snapCamera();
    if (import.meta.env.DEV) (window as unknown as { __tk?: unknown }).__tk = { scene: this, phys: this.phys, world: this.world };
  }

  // ------------------------------------------------------------ kurulum
  private sMap = new Map<string, number>();
  private sAt(k: string): number {
    return this.sMap.get(k) ?? 0;
  }

  private buildMilestones(): void {
    const t = this.world.track;
    const S = this.sMap;
    S.set('toll1', t.findS((x, z) => z > 0 && x > TOLL_X));
    S.set('bridge1in', t.findS((x, z) => z > 0 && x > -BRIDGE_HALF, S.get('toll1')));
    S.set('bridge1mid', t.findS((x, z) => z > 0 && x > 0, S.get('bridge1in')));
    S.set('bridge1out', t.findS((x, z) => z > 0 && x > BRIDGE_HALF, S.get('bridge1in')));
    S.set('uturn', t.findS((x) => x > 305, S.get('bridge1out')));
    S.set('bridge2in', t.findS((x, z) => z < 0 && x < BRIDGE_HALF, S.get('uturn')));
    S.set('bridge2mid', t.findS((x, z) => z < 0 && x < 0, S.get('bridge2in')));
    S.set('bridge2out', t.findS((x, z) => z < 0 && x < -BRIDGE_HALF, S.get('bridge2in')));
    S.set('toll2', t.findS((x, z) => z < 0 && x < TOLL_X, S.get('bridge2out')));
    const L = t.length;
    const ms = (s: number, run: () => void) => this.milestones.push({ s, done: false, run });
    ms(25, () => this.setObjective('Gişeye ilerle — HGS hazır, cüzdan değil'));
    ms(this.sAt('toll1'), () => this.payToll('HGS’den para çekildi bildirimi bana geldi kaptan.'));
    ms(this.sAt('bridge1in') - 40, () => {
      this.startCine('out');
      this.setObjective('Karşı yakaya geç');
      this.addMock(10);
    });
    ms(this.sAt('bridge1out'), () => {
      this.setObjective('Dönüş yoluna gir');
      this.view.notice('Karşı yakaya ulaştın! Şimdi… geri dön.', 'ok', 2600);
      this.family('Karşıya geçtin. Eee? Şimdi ne olacak?', false);
    });
    ms(this.sAt('uturn'), () => {
      this.setObjective('Geri dön: yine köprü');
      this.view.notice('Dönüş yolu! Görev %50 tamamlandı… sanırım.', 'ok', 2600);
      this.family('Dur tahmin edeyim: geri dönüyorsun.', true);
      this.addMock(12);
    });
    ms(this.sAt('bridge2in') - 30, () => {
      this.startCine('back');
      this.addMock(8);
    });
    ms(this.sAt('bridge2out'), () => {
      this.setObjective('Gişe (evet, yine)');
      this.achieve('bridgeAndBack');
    });
    ms(this.sAt('toll2'), () => {
      this.payToll('İkinci köprü ücreti de geldi. Tebrikler kaptan.');
      this.setObjective('Havalimanına dön');
    });
    ms(L - 40, () => {
      this.finalLeg = true;
      this.returnMarker.visible = true;
      this.setObjective('Aracı otoparktaki İADE alanına bırak');
      this.view.notice('Neredeyse bitti: aracı İADE alanına bırak.', 'ok', 2400);
    });
  }

  private parkedCars(): THREE.InstancedMesh {
    const spots: [number, number, number][] = [];
    for (const zs of [-1, 1]) {
      for (let k = 0; k < 10; k++) {
        const x = -496.5 + k * 3;
        if ((k * 7 + (zs > 0 ? 3 : 0)) % 4 === 0) continue; // boş park yerleri
        spots.push([x, zs * (LOT.z1 - 2.9), zs > 0 ? -Math.PI / 2 : Math.PI / 2]);
      }
    }
    const mesh = new THREE.InstancedMesh(trafficGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 }), spots.length);
    const cols = ['#f2a33a', '#f2a33a', '#f4f1ea', '#2b6cb3', '#f2a33a', '#c9ced5'].map((c) => new THREE.Color(c));
    spots.forEach(([x, z, r], i) => {
      mesh.setMatrixAt(i, mat(x, deckY(x) + 0.04, z, 0, r, 0));
      mesh.setColorAt(i, cols[i % cols.length]);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  private bindWheel(): void {
    const c = document.getElementById('game');
    if (!c) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.zoom = Math.min(1.6, Math.max(0.65, this.zoom * Math.exp(e.deltaY * 0.0011)));
    };
    c.addEventListener('wheel', wheel, { passive: false });
    this.cleanup.push(() => c.removeEventListener('wheel', wheel));
  }

  // ------------------------------------------------------------ akış
  private begin(): void {
    this.careerStart = levelInfo(Save.get().progress.xp);
    this.audio.start();
    this.state = 'run';
    this.controls.enabled = true;
    Save.incStat('tiktakRuns');
    this.view.notice(`Araç kiralandı: açılış ${fmtTL(RENT_OPEN)} · sayaç çalışıyor`, 'cash', 2600);
  }

  private setObjective(s: string): void {
    this.objective = s;
  }

  private payToll(msg: string): void {
    this.toll += TOLL_FEE;
    this.tollCount++;
    this.audio.toll();
    vibrate(30, Save.settings.vibration);
    this.view.notice(`HGS: −${fmtTL(TOLL_FEE)} · köprü geçişi`, 'cash', 2400);
    this.family(msg, this.tollCount > 1);
    this.addMock(12);
    this.setObjective(this.tollCount === 1 ? 'Asma köprüye doğru' : 'Havalimanına dön');
  }

  private startCine(kind: 'out' | 'back'): void {
    this.cine = { t: 0, dur: kind === 'out' ? 7 : 4.6, kind };
    if (kind === 'out') this.view.cinematic(true, 'ASMA KÖPRÜ', 'Karşı yakaya hiçbir sebep olmadan geçiliyor');
    else this.view.cinematic(true, 'YİNE KÖPRÜ', 'Aynı manzara · ikinci ücret');
    this.audio.sting();
  }

  private achieve(id: AchievementId): AchievementDef | null {
    const def = unlockAchievement(id);
    if (!def) return null;
    this.unlocked.push(def);
    if (this.state === 'run') this.view.notice(`🏆 ${def.title} (+${def.xp} XP)`, 'cash', 3200);
    return def;
  }

  private addMock(v: number): void {
    this.mock = Math.min(100, this.mock + v);
  }

  private family(text: string, hot: boolean): void {
    const opts = SENDERS.filter((s) => s !== this.lastSender);
    this.lastSender = opts[Math.floor(Math.random() * opts.length)];
    this.view.familyMessage(this.lastSender, text, hot);
    Save.pushChat({ at: Date.now(), from: this.lastSender, text });
    this.famCd = 4;
    Save.incStat('familyMsgs');
  }

  private honk(): void {
    this.audio.honk();
    this.addMock(1);
  }

  private finish(): void {
    if (this.state !== 'run') return;
    this.state = 'end';
    this.controls.enabled = false;
    this.controls.reset();
    this.audio.idleOff();
    this.audio.fanfare();
    this.cine = null;
    this.view.cinematic(false);
    const rent = this.rent();
    const spent = rent + this.toll + this.damage;
    const def = this.achieve('transportPlanner');
    const xp = 50 + (this.bumps === 0 ? 20 : 0) + (this.time < 150 ? 20 : 0);
    Save.addXp(xp);
    Save.incStat('tiktakDone');
    Save.incStat('tiktakMeters', Math.round(this.dist));
    Save.incStat('tiktakSpent', Math.round(spent));
    Save.incStat('tiktakTolls', this.tollCount);
    const prevBest = Save.get().stats.tiktakBestSec;
    const best = prevBest === undefined || this.time < prevBest;
    if (best) Save.update((d) => (d.stats.tiktakBestSec = Math.round(this.time)));
    Save.flush();
    vibrate([60, 40, 60], Save.settings.vibration);
    this.view.showReport(
      {
        distance: this.dist,
        time: this.time,
        rent,
        toll: this.toll,
        tollCount: this.tollCount,
        damage: this.damage,
        bumps: this.bumps,
        mock: this.mock,
        xp,
        plannerNew: !!def,
        achievements: this.unlocked,
        before: this.careerStart,
        after: levelInfo(Save.get().progress.xp),
        bestTime: best && prevBest !== undefined,
      },
      () => this.ui.nav?.tiktak(),
      () => this.ui.nav?.menu(),
    );
  }

  private rent(): number {
    if (this.state === 'brief') return 0;
    return RENT_OPEN + (this.time / 60) * RENT_PER_MIN + (this.dist / 1000) * RENT_PER_KM;
  }

  // ------------------------------------------------------------ çerçeve
  private lodTimer = 0;
  private ps: PlayerState = { s: 0, lat: 0, v: 0, x: 0, z: 0, h: 0, onRoad: true };

  update(dt: number, t: number): void {
    this.atm.uniforms.uTime.value = t;
    const p = this.phys;
    this.controls.update(dt);

    if (this.state === 'run') {
      this.time += dt;
      const px = p.x;
      const pz = p.z;
      p.step(dt, this.controls.steer, this.controls.throttle, this.controls.brake);
      this.constrain(px, pz, dt);
      this.dist += Math.hypot(p.x - px, p.z - pz);
      this.progress();
      this.events(dt);
    } else if (this.state === 'end') {
      // sonuç ekranında araç yavaşça durur
      p.step(dt, 0, 0, 1);
    }

    // trafik + çarpışma
    // karede nesne oluşturmamak için tek oyuncu durumu nesnesi yeniden kullanılır
    const ps = this.ps;
    ps.s = this.proj.s; ps.lat = this.proj.lat; ps.v = p.v; ps.x = p.x; ps.z = p.z; ps.h = p.h; ps.onRoad = this.onRoad;
    const hit = this.traffic.update(dt, t, this.state === 'brief' ? null : ps);
    if (hit && this.state === 'run') this.onHit(hit.strength, hit.x, hit.z, hit.v);

    this.syncCar(dt);
    this.playerSet.x[0] = p.x;
    this.playerSet.z[0] = p.z;
    this.world.update(dt, t, this.sea, [this.traffic, this.playerSet]);
    // ağaç/ev LOD seçimi: kamera birkaç metre hareket etmeden yeniden hesaplanmaz
    this.lodTimer -= dt;
    if (this.lodTimer <= 0) {
      this.lodTimer = 0.25;
      this.world.scenery.lod(this.camera.position);
    }
    this.returnMarker.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
    this.updateCamera(dt);
    if (this.state !== 'end') this.audio.update(p.v, this.controls.throttle, Math.max(p.skid, this.scrapeCd > 0.2 ? 0.6 : 0));

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.pushHud();
    }
  }

  /** Yol/otopark sınırları: yanal taşmada duvara yasla, büyük taşmada geri al. */
  private constrain(px: number, pz: number, dt: number): void {
    const p = this.phys;
    const tr = this.world.track;
    this.scrapeCd = Math.max(0, this.scrapeCd - dt);
    if (inLot(p.x, p.z)) {
      tr.project(p.x, p.z, -1, this.proj);
      this.hint = this.proj.i;
      this.onRoad = p.x > LOT.x1 - 7 && Math.abs(this.proj.lat) < ROAD_HW;
      const minX = LOT.x0 + 1.2;
      if (p.x < minX) {
        p.x = minX;
        this.wallHit(Math.abs(p.v) * Math.abs(Math.cos(p.h)));
      }
      const edge = LOT.z1 - 1.1;
      if (Math.abs(p.z) > edge && p.x < -462) {
        p.z = Math.sign(p.z) * edge;
        this.wallHit(Math.abs(p.v) * Math.abs(Math.sin(p.h)));
      }
      return;
    }
    tr.project(p.x, p.z, this.hint, this.proj);
    this.hint = this.proj.i;
    this.onRoad = true;
    const maxLat = ROAD_HW - 0.95;
    const over = Math.abs(this.proj.lat) - maxLat;
    if (over <= 0) return;
    if (over > 3) {
      // otoparktan çapraz çıkış gibi uç durumlar: geri al
      p.x = px;
      p.z = pz;
      p.v *= -0.2;
      this.wallHit(6);
      return;
    }
    const s = Math.sign(this.proj.lat);
    const rx = -this.proj.tz * s;
    const rz = this.proj.tx * s;
    p.x -= rx * over;
    p.z -= rz * over;
    // duvara doğru hız bileşeni → çarpma şiddeti
    const into = (Math.cos(p.h) * rx + Math.sin(p.h) * rz) * p.v;
    if (into > 0) {
      this.wallHit(into);
      // burnu yol yönüne hafifçe çevir (sürtünerek kayma)
      const along = Math.atan2(this.proj.tz, this.proj.tx) + (p.v < 0 ? Math.PI : 0);
      p.h += wrapAngle(along - p.h) * Math.min(1, dt * 6);
    }
  }

  private wallHit(into: number): void {
    const p = this.phys;
    if (into > 7) {
      p.v *= 0.55;
      if (this.scrapeCd <= 0) {
        this.car.jolt(Math.min(1, into / 14));
        this.audio.bump(Math.min(1, into / 14));
        vibrate(35, Save.settings.vibration);
        this.addMock(2);
      }
    } else p.v *= 0.985;
    this.scrapeCd = 0.35;
  }

  private onHit(strength: number, x: number, z: number, v: number): void {
    const p = this.phys;
    p.x = x;
    p.z = z;
    p.v = v;
    if (this.bumpCd > 0) return;
    this.bumpCd = 1.4;
    this.bumps++;
    this.damage += BUMP_FEE;
    this.car.jolt(0.4 + strength * 0.6);
    this.audio.bump(0.4 + strength * 0.6);
    this.audio.honk();
    vibrate([50, 30, 50], Save.settings.vibration);
    this.view.notice(`Kaporta: −${fmtTL(BUMP_FEE)}`, 'warn', 1800);
    this.addMock(5);
    if (this.bumps === 1 || this.famCd <= 0) this.family(this.bumps === 1 ? 'Kaportaya da mı para vereceğiz?' : 'Trafikte de mi yamuk kaptan?', true);
  }

  private progress(): void {
    const L = this.world.track.length;
    if (!this.onRoad && inLot(this.phys.x, this.phys.z)) {
      // otoparkta ilerleme sayılmaz (yalnızca çıkış/iade)
      this.lastS = this.proj.s;
    }
    let ds = this.proj.s - this.lastS;
    if (ds > L / 2) ds -= L;
    if (ds < -L / 2) ds += L;
    this.lastS = this.proj.s;
    if (this.onRoad && Math.abs(ds) < 25) this.total += ds;
    for (const m of this.milestones) {
      if (!m.done && this.total >= m.s) {
        m.done = true;
        m.run();
      }
    }
  }

  private events(dt: number): void {
    const p = this.phys;
    this.bumpCd = Math.max(0, this.bumpCd - dt);
    this.famCd = Math.max(0, this.famCd - dt);
    this.addMock(dt * 0.22);
    // aile eşikleri
    for (const lv of [20, 40, 60, 80, 100]) {
      if (this.mockArmed.has(lv) && this.mock >= (lv === 100 ? 99.5 : lv) && this.famCd <= 0) {
        this.mockArmed.delete(lv);
        const pool = MOCK_POOL[lv];
        this.family(pool[Math.floor(Math.random() * pool.length)], lv >= 60);
        break;
      }
    }
    // ters yön
    if (this.onRoad && p.v > 4 && Math.cos(p.h) * this.proj.tx + Math.sin(p.h) * this.proj.tz < -0.4) {
      this.wrongWay += dt;
      if (this.wrongWay > 1.2) {
        this.wrongWay = -4;
        this.view.notice('Ters yön! (Zaten her şey ters.)', 'warn', 2000);
        this.addMock(3);
      }
    } else if (this.wrongWay > 0) this.wrongWay = 0;
    else this.wrongWay = Math.min(0, this.wrongWay + dt);
    // iade
    if (this.finalLeg && Math.abs(p.v) < 1.2 && p.x > RETURN_BOX.x0 && p.x < RETURN_BOX.x1 && p.z > RETURN_BOX.z0 && p.z < RETURN_BOX.z1) this.finish();
  }

  private syncCar(dt: number): void {
    const p = this.phys;
    const root = this.car.root;
    root.position.set(p.x, deckY(p.x) + 0.05, p.z);
    root.rotation.y = -p.h;
    const braking = this.controls.brake > 0 && p.v > 0.3;
    const rough = Math.abs(p.x) < BRIDGE_HALF ? 0.25 : 0;
    if (dt > 0) this.car.update(dt, p.v, p.steerAngle, p.accel, p.latAcc, braking || this.state === 'end', p.v < -0.2, rough);
  }

  private pushHud(): void {
    const L = this.world.track.length;
    this.view.update({
      rent: this.rent(),
      toll: this.toll,
      damage: this.damage,
      time: this.time,
      dist: this.dist,
      mock: this.mock,
      speedKmh: this.phys.v * 3.6,
      gear: this.phys.v < -0.2 ? 'R' : Math.abs(this.phys.v) < 0.2 ? 'N' : `D${this.audio.gear}`,
      progress: Math.max(0, this.total) / L,
      objective: this.objective,
    });
  }

  // ------------------------------------------------------------ kamera
  private chasePose(outPos: THREE.Vector3, outLook: THREE.Vector3, dt: number): void {
    const p = this.phys;
    // yön: aracın başı, düşük hızda/geri giderken yavaş
    const target = p.h;
    const rate = 1.4 + Math.min(1.2, Math.abs(p.v) / 20);
    this.camYaw += wrapAngle(target - this.camYaw) * (1 - Math.exp(-dt * rate));
    const a = this.camYaw + Math.PI - 0.34; // arka-sol çapraz
    const el = 0.6;
    const d = 23 * this.zoom;
    const y = deckY(p.x);
    outPos.set(p.x + Math.cos(a) * Math.cos(el) * d, y + Math.sin(el) * d + 0.5, p.z + Math.sin(a) * Math.cos(el) * d);
    const ahead = 4 + Math.max(0, p.v) * 0.42;
    outLook.set(p.x + Math.cos(this.camYaw) * ahead, y + 1.0, p.z + Math.sin(this.camYaw) * ahead);
  }

  private snapCamera(): void {
    this.chasePose(this.camPos, this.look, 0);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.look);
  }

  private updateCamera(dt: number): void {
    const p = this.phys;
    const cam = this.camera;
    this.chasePose(this.tmp, this.tmp2, dt);
    const k = 1 - Math.exp(-dt * 7);
    this.camPos.lerp(this.tmp, k);
    this.look.lerp(this.tmp2, 1 - Math.exp(-dt * 9));
    const chaseFov = 46 + Math.min(9, Math.max(0, p.v) * 0.26);
    let fov = chaseFov;

    if (this.cine) {
      const c = this.cine;
      c.t += dt;
      const w = smooth(0, 0.7, c.t) * (1 - smooth(c.dur - 0.9, c.dur, c.t));
      const fx = Math.cos(p.h);
      const fz = Math.sin(p.h);
      const rx = -fz;
      const rz = fx;
      const y = deckY(p.x);
      const cp = new THREE.Vector3();
      const cl = new THREE.Vector3();
      const split = c.kind === 'out' ? 3.4 : 0;
      if (c.t < split) {
        // alçak yan takip: araç kameraya doğru gelir, kuleler arkada
        const u = c.t / split;
        cp.set(p.x + fx * (16 - 9 * u) + rx * 9.5, y + 1.8 + u * 1.2, p.z + fz * (16 - 9 * u) + rz * 9.5);
        cl.set(p.x + fx * 2, y + 1.2, p.z + fz * 2);
        fov = 50;
      } else {
        // vinç: yükselerek kuleyi ve halatları göster
        const u = (c.t - split) / (c.dur - split);
        cp.set(p.x - fx * 12 + rx * (26 - 6 * u), y + 9 + u * 12, p.z - fz * 12 + rz * (26 - 6 * u));
        cl.set(p.x + fx * 40, y + 10 + u * 6, p.z + fz * 40);
        fov = 54;
      }
      cam.position.lerpVectors(this.camPos, cp, w);
      this.tmp.lerpVectors(this.look, cl, w);
      cam.lookAt(this.tmp);
      cam.fov += (THREE.MathUtils.lerp(chaseFov, fov, w) - cam.fov) * Math.min(1, dt * 5);
      if (c.t >= c.dur) {
        this.cine = null;
        this.view.cinematic(false);
      }
    } else {
      cam.position.copy(this.camPos);
      cam.lookAt(this.look);
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
    }
    cam.updateProjectionMatrix();

    // gölge kamerası aracı izler
    this.sun.target.position.set(p.x, deckY(p.x), p.z);
    this.sun.position.copy(this.atm.sunDir).multiplyScalar(120).add(this.sun.target.position);
  }

  // ------------------------------------------------------------ motor kancaları
  override applyQuality(q: QualityProfile): void {
    this.sea.applyQuality(q);
    this.sun.castShadow = q.shadows;
    this.car.setShadows(q.shadows);
    this.world.scenery.setShadows(q.shadows);
    if (q.shadows && this.sun.shadow.mapSize.x !== q.shadowMapSize) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  override onPause(): void {
    this.controls.reset();
    this.audio.suspend();
  }

  override onResume(): void {
    if (this.state !== 'brief') this.audio.resume();
  }

  override dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    this.controls.dispose();
    this.audio.dispose();
    this.view?.dispose();
    this.world?.dispose();
    super.dispose();
  }
}
