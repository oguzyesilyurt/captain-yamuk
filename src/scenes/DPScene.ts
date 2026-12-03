import * as THREE from 'three';
import { rewardDaily } from '../ui/shiftActivities';
import { Audio } from '../game/audio';
import type { QualityProfile } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { Save } from '../core/save';
import { GameScene, type SceneContext } from '../core/scene';
import { DPControls } from '../game/controls';
import { levelInfo, unlockAchievement, type AchievementDef, type AchievementId, type LevelInfo } from '../game/career';
import { EventDirector, baselineEnv, type ActiveEvent } from '../game/dp/events';
import { FamilyChat } from '../game/dp/family';
import { DPSim, clamp, yawToCompass } from '../game/dp/sim';
import { vibrate } from '../platform/device';
import { DPHud, statusColor, type ShiftReport, type Status } from '../ui/dpHud';
import '../ui/dp.css';
import type { UI } from '../ui/ui';
import { Sea } from '../world/sea';
import { DPShip } from '../world/ship';
import { ThrusterFx } from '../world/thrusterFx';
import { createSky, dayAtmosphere, type Atmosphere } from '../world/sky';

const SHIFT_LENGTH = 240; // sn
const ZONE = 4; // m: hedef ayak izi çevresindeki tolerans
const FAIL_DIST = 45; // m
const DEG = Math.PI / 180;

type State = 'brief' | 'run' | 'end';
type CamMode = 'orbit' | 'bridge';

/** DP Operasyonu: hedef konum/heading'i korumaya çalışan gemi, rastgele arızalar, oto/manuel mod. */
export class DPScene extends GameScene {
  readonly id = 'dp';
  override readonly requiresLandscape = true;
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 2500);

  private atm: Atmosphere = dayAtmosphere();
  private base = {
    zenith: this.atm.uniforms.uZenith.value.clone(),
    mid: this.atm.uniforms.uMid.value.clone(),
    horizon: this.atm.uniforms.uHorizon.value.clone(),
    sun: this.atm.uniforms.uSunColor.value.clone(),
  };
  private storm = {
    zenith: new THREE.Color('#3b4a5c'),
    mid: new THREE.Color('#6d7c8a'),
    horizon: new THREE.Color('#9aa3a6'),
    sun: new THREE.Color('#b9c2c8'),
  };
  private sea = new Sea(this.atm, true);
  private ship = new DPShip();
  private thrusters = new ThrusterFx(this.ship.halfLength, this.ship.halfBeam);
  private sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  private hemi = new THREE.HemisphereLight(0xcfe6ff, 0x28506a, 1.05);

  private sim: DPSim;
  private director: EventDirector;
  private controls = new DPControls();
  private view: DPHud;
  private touch = isTouchDevice();
  private state: State = 'brief';
  private shiftTime = 0;

  // skor
  private samples = 0;
  private qualitySum = 0;
  private inZoneTime = 0;
  private posErrSum = 0;
  private headErrSum = 0;
  private yamukluk = 0;
  private maxYamuk = 0;
  private farTime = 0;

  // yamukluk mizahı + kariyer
  private family = new FamilyChat();
  private faults = 0;
  /** DP arızası/yeniden başlatma sırasında görülen en büyük konum sapması (yoksa null) */
  private outageMax: number | null = null;
  private peakedHigh = false;
  private unlocked: AchievementDef[] = [];
  private careerStart: LevelInfo = levelInfo(Save.get().progress.xp);

  // kamera
  private camMode: CamMode = 'orbit';
  private az = 2.3;
  private el = 0.6;
  private zoom = 1;
  private fitDist = 90;
  private lookYaw = 0;
  private focus = new THREE.Vector3();
  private fwd = { x: 1, z: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private canvas!: HTMLCanvasElement;

  private hudTimer = 0;
  private radarTimer = 0;
  private cleanup: (() => void)[] = [];
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();

  /** Nöbette DP ihmal edildiyse gemi kaymış başlar (m, derece). */
  private drift: { m: number; deg: number } | null;

  constructor(private ui: UI, drift?: { m: number; deg: number }) {
    super();
    this.drift = drift && drift.m > 0.5 ? { m: Math.min(28, drift.m), deg: Math.min(14, drift.deg) } : null;
    this.sim = new DPSim(baselineEnv());
    // hedef heading: rüzgâra kabaca karşı, 5°'lik adımlara yuvarlanmış (pusulada okunaklı)
    const into = Math.atan2(-Math.sin(this.sim.env.windDir), -Math.cos(this.sim.env.windDir));
    const yaw = Math.round((-into + (Math.random() - 0.5) * 0.8) / (5 * DEG)) * 5 * DEG;
    this.sim.target.yaw = yaw;
    this.sim.yaw = yaw;
    this.az = -yaw + 2.3; // kamera gemiye göre sancak-kıç omuzluğunda
    if (this.drift) {
      const a = Math.random() * Math.PI * 2;
      this.sim.x += Math.cos(a) * this.drift.m;
      this.sim.z += Math.sin(a) * this.drift.m;
      this.sim.yaw += (Math.random() < 0.5 ? -1 : 1) * this.drift.deg * DEG;
    }
    this.director = new EventDirector(this.sim, {
      onStart: (e) => this.onEventStart(e),
      onEnd: (e, msg) => {
        if (msg) this.view.notice(msg, 'ok');
        if ((e.kind === 'dpFail' || e.kind === 'reboot') && this.outageMax !== null) {
          if (this.outageMax <= 12 && this.state === 'run') this.achieve('dpGaveUp');
          this.outageMax = null;
        }
      },
    });
    this.view = new DPHud(ui.root, this.controls.el, this.touch, {
      onToggleMode: () => this.toggleMode(),
      onCamera: () => this.toggleCamera(),
    });
  }

  override async init(ctx: SceneContext): Promise<void> {
    this.canvas = ctx.renderer.domElement;
    this.scene.add(createSky(this.atm, ctx.quality.level !== 'low'));

    const envScene = new THREE.Scene();
    const envSky = createSky(this.atm, false);
    envScene.add(envSky);
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0, 0.1, 2000).texture;
    this.scene.environmentIntensity = 0.6;
    pmrem.dispose();
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();

    this.scene.add(this.hemi);
    const sc = this.sun.shadow.camera;
    sc.left = -28;
    sc.right = 28;
    sc.top = 28;
    sc.bottom = -28;
    sc.near = 5;
    sc.far = 150;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);

    this.sea.setSpecular(0.4);
    this.scene.add(this.sea.mesh);
    this.scene.add(this.ship.group);
    this.ship.group.add(this.thrusters.group);
    this.syncShip(0, 0);

    this.bindCamera();
    this.bindKeys();
    this.view.setCameraMode(this.camMode);
    this.view.showBriefing(yawToCompass(this.sim.target.yaw), SHIFT_LENGTH / 60, this.touch, () => this.begin());
    this.controls.enabled = false;
    this.pushHud();
    // Geliştirme: tarayıcı testlerinden olay tetiklemek için
    if (import.meta.env.DEV) (window as unknown as { __dp?: unknown }).__dp = { scene: this, sim: this.sim, director: this.director };
  }

  // ------------------------------------------------------------ akış
  private begin(): void {
    this.careerStart = levelInfo(Save.get().progress.xp);
    this.state = 'run';
    this.controls.enabled = true;
    if (this.drift) this.view.notice(`Sen yokken gemi ${Math.round(this.drift.m)} m sürüklendi, heading ${Math.round(this.drift.deg)}° kaydı!`, 'warn', 4000);
    else this.view.notice('Vardiya başladı. Oto DP devrede.', 'ok');
    // İlk kullanım eğitimi: her kontrol bir kez kullanılınca ipucu kalkar, tercih kaydedilir.
    if (this.touch && !Save.get().meta.dpTutorial) {
      const left = new Set<'move' | 'turn'>(['move', 'turn']);
      this.view.showControlTips();
      this.controls.onUse = (which) => {
        if (!left.delete(which)) return;
        this.view.hideControlTip(which);
        if (left.size === 0) {
          this.controls.onUse = null;
          Save.update((d) => { d.meta.dpTutorial = true; });
        }
      };
    }
  }

  private onEventStart(e: ActiveEvent): void {
    Audio.alarm();
    if (e.kind === 'dpFail' || e.kind === 'reboot') this.outageMax = this.sim.posError;
    if (e.severity === 'fault') {
      this.faults++;
      vibrate([120, 60, 120], Save.settings.vibration);
      if (this.camMode === 'bridge' && e.kind === 'sensor') this.view.notice('Köprüüstünden bakınca daha iyi görünüyor… belki.', 'warn');
    }
  }

  /** Gerçek olayla başarı açar; oyun sırasında kontrolleri engellemeyen afiş gösterir. */
  private achieve(id: AchievementId): void {
    const def = unlockAchievement(id);
    if (!def) return;
    this.unlocked.push(def);
    if (this.state === 'run') this.view.achievement(def);
  }

  private toggleMode(): void {
    if (this.state !== 'run') return;
    const sim = this.sim;
    if (sim.mode === 'auto') {
      sim.setMode('manual');
      this.view.notice('Manuel kontrol: gemi senin ellerinde.', 'warn', 2000);
    } else if (sim.autoDown) {
      this.view.notice('Oto DP şu an kullanılamıyor!', 'warn', 2000);
    } else {
      sim.setMode('auto');
      this.view.notice(sim.sensorFault ? 'Oto DP devrede… ama sensör hâlâ hatalı!' : 'Oto DP devrede.', sim.sensorFault ? 'warn' : 'ok', 2000);
    }
    this.pushHud();
  }

  private toggleCamera(): void {
    this.camMode = this.camMode === 'orbit' ? 'bridge' : 'orbit';
    this.lookYaw = 0;
    this.camera.fov = this.camMode === 'bridge' ? 62 : 38;
    this.camera.updateProjectionMatrix();
    this.view.setCameraMode(this.camMode);
  }

  private endShift(failed: boolean): void {
    if (this.state === 'end') return;
    this.state = 'end';
    if (failed) Audio.comic(); else Audio.success();
    this.controls.enabled = false;
    this.controls.reset();
    const n = Math.max(1, this.samples);
    let score = (this.qualitySum / n) * 100;
    if (failed) score *= 0.5;
    const xp = failed ? Math.round(score * 0.3) : 20 + Math.round(score * 1.2);
    const prevBest = Save.get().stats.dpBestScore ?? -1;
    const best = !failed && Math.round(score) > prevBest;
    Save.addXp(xp);
    Save.incStat('dpShifts');
    Save.incStat(failed ? 'dpFailed' : 'dpCompleted');
    Save.incStat('dpTimeSec', Math.round(this.shiftTime));
    Save.incStat('dpEvents', this.director.count);
    Save.incStat('familyMsgs', this.family.count);
    if (!failed) Save.maxStat('dpBestScore', Math.round(score));
    if (!failed) {
      this.achieve('straightAtLast');
      if (this.family.count === 0) this.achieve('familyPride');
      if (this.faults > 0 && score >= 92) this.achieve('straightestCaptain');
      if ((Save.get().stats.dpCompleted ?? 0) >= 10) this.achieve('yamukPhd');
    }
    Save.flush();

    if (!failed) rewardDaily(this.ui, 'dp');

    const report: ShiftReport = {
      failed,
      score,
      inZonePct: (this.inZoneTime / Math.max(1, this.shiftTime)) * 100,
      avgPosErr: this.posErrSum / n,
      avgHeadErr: this.headErrSum / n,
      maxYamukluk: this.maxYamuk,
      events: this.director.count,
      familyMsgs: this.family.count,
      xp,
      achievements: this.unlocked,
      before: this.careerStart,
      after: levelInfo(Save.get().progress.xp),
      durationSec: this.shiftTime,
      best,
    };
    if (failed) vibrate([200, 80, 200, 80, 300], Save.settings.vibration);
    this.view.showReport(
      report,
      () => this.ui.nav?.shift(),
      () => this.ui.nav?.bridge(),
    );
  }

  // ------------------------------------------------------------ giriş
  private bindKeys(): void {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyM') this.toggleMode();
      else if (e.code === 'KeyC') this.toggleCamera();
    };
    window.addEventListener('keydown', onKey);
    this.cleanup.push(() => window.removeEventListener('keydown', onKey));
  }

  /** Boş alanda sürükleme: kamera yörüngesi; iki parmak / tekerlek: yakınlaştırma. */
  private bindCamera(): void {
    const c = this.canvas;
    const down = (e: PointerEvent) => {
      if (this.pointers.size >= 2) return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) this.pinch = this.pinchDist();
    };
    const move = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 1) {
        const k = 1 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
        if (this.camMode === 'orbit') {
          this.az += dx * k * 3.2;
          this.el = clamp(this.el + dy * k * 2.2, 0.22, 1.25);
        } else {
          this.lookYaw = clamp(this.lookYaw - dx * k * 2.5, -1.4, 1.4);
        }
      } else if (this.pointers.size === 2) {
        const d = this.pinchDist();
        if (this.pinch > 0 && d > 0) this.setZoom(this.zoom * (this.pinch / d));
        this.pinch = d;
      }
    };
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      this.pinch = this.pointers.size === 2 ? this.pinchDist() : 0;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.setZoom(this.zoom * Math.exp(e.deltaY * 0.0012));
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wheel, { passive: false });
    this.cleanup.push(() => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('wheel', wheel);
    });
  }

  private pinchDist(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private setZoom(z: number): void {
    this.zoom = clamp(z, 0.45, 2.2);
  }

  // ------------------------------------------------------------ çerçeve
  update(dt: number, t: number): void {
    this.atm.uniforms.uTime.value = t;
    const sim = this.sim;

    if (this.state === 'run') {
      this.controls.update(dt);
      this.shiftTime += dt;
      this.director.update(dt, this.shiftTime, SHIFT_LENGTH);
      // kameraya göre manuel giriş → dünya
      const f = this.fwd;
      const mv = this.controls.move;
      sim.step(dt, { x: mv.x * -f.z + mv.y * f.x, z: mv.x * f.x + mv.y * f.z, turn: this.controls.turn });
      this.score(dt);
      if (this.shiftTime >= SHIFT_LENGTH) this.endShift(false);
      else if (this.farTime > 3) this.endShift(true);
    } else if (this.state === 'brief') {
      // brifingde çevre canlı ama gemi yerinde
      sim.time += dt;
    }

    this.syncShip(dt, t);
    if (dt > 0) this.updateThrusters(dt);
    this.updateWeather();
    this.updateCamera(dt);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1;
      this.pushHud();
    }
    this.radarTimer -= dt;
    if (this.radarTimer <= 0) {
      this.radarTimer = 1 / 15;
      this.view.drawRadar({
        fx: this.fwd.x,
        fz: this.fwd.z,
        ship: { x: sim.x, z: sim.z, yaw: sim.yaw },
        target: sim.target,
        zone: ZONE,
        env: sim.env,
        status: this.status(),
      });
    }
  }

  private status(): Status {
    const p = this.sim.posError;
    const hd = Math.abs(this.sim.headingError) / DEG;
    if (p > 12 || hd > 12) return 'bad';
    if (p > ZONE || hd > 5) return 'warn';
    return 'ok';
  }

  private score(dt: number): void {
    const sim = this.sim;
    const p = sim.posError;
    const hd = Math.abs(sim.headingError) / DEG;
    const q = 0.6 * clamp(1 - p / 15, 0, 1) + 0.4 * clamp(1 - hd / 15, 0, 1);
    this.samples++;
    this.qualitySum += q;
    this.posErrSum += p;
    this.headErrSum += hd;
    if (p <= ZONE && hd <= 5) this.inZoneTime += dt;
    this.farTime = p > FAIL_DIST ? this.farTime + dt : 0;
    if (p > FAIL_DIST * 0.75 && this.farTime === 0 && Math.random() < dt * 0.4) {
      this.view.notice('Hedef alandan çok uzaklaşıyorsun!', 'warn', 1600);
    }

    // Yamukluk: heading sapması 15°'de kriz; yükselişi hızlı, düşüşü yavaş
    const target = clamp(hd / 15, 0, 1) * 100;
    const rate = target > this.yamukluk ? 30 : 12;
    this.yamukluk += clamp(target - this.yamukluk, -rate * dt, rate * dt);
    this.maxYamuk = Math.max(this.maxYamuk, this.yamukluk);
    if (this.outageMax !== null) this.outageMax = Math.max(this.outageMax, p);

    // Kuzenler grubu: eşik geçişlerinde komik mesaj (tıklanamaz, kontrolleri engellemez)
    const msg = this.family.update(dt, this.yamukluk);
    if (msg) {
      this.view.familyMessage(msg);
      if (msg.level >= 75) this.view.flash();
      vibrate(40, Save.settings.vibration);
    }
    if (this.yamukluk >= 25) this.achieve('firstYamuk');
    if (this.yamukluk >= 75) this.peakedHigh = true;
    else if (this.peakedHigh && this.yamukluk < 5) this.achieve('horizonPeace');
  }

  private pushHud(): void {
    const sim = this.sim;
    this.view.update({
      timeLeft: SHIFT_LENGTH - this.shiftTime,
      mode: sim.mode,
      autoDown: sim.autoDown,
      posErr: sim.measuredPosError,
      sensorFault: sim.sensorFault,
      heading: yawToCompass(sim.yaw),
      targetHeading: yawToCompass(sim.target.yaw),
      headErr: sim.headingError / DEG,
      yamukluk: this.yamukluk,
      env: sim.env,
      events: this.director.active,
      status: this.status(),
      efficiency: sim.efficiency,
    });
  }

  private syncShip(dt: number, t: number): void {
    const sim = this.sim;
    const g = this.ship.group;
    g.position.set(sim.x, 0, sim.z);
    g.rotation.y = sim.yaw;
    this.ship.setWind(Math.cos(sim.env.windDir), Math.sin(sim.env.windDir), sim.env.windSpeed);
    if (dt > 0) this.ship.update(dt, t, this.sea);
    this.sea.setShip({
      x: sim.x,
      z: sim.z,
      heading: -sim.yaw,
      halfLength: this.ship.halfLength,
      halfBeam: this.ship.halfBeam,
      wake: clamp(sim.speed / 1.6, 0, 0.45),
      wash: 0.2 + sim.thrustLoad * 0.8,
    });
    this.sea.setMarkers(sim.target.x, sim.target.z, -sim.target.yaw, statusColor(this.status()), ZONE);
  }

  /** Gemi yerel çerçevesinde itme: ok + köpük geri bildirimi. */
  private updateThrusters(dt: number): void {
    const sim = this.sim, T = sim.thrust;
    const c = Math.cos(sim.yaw), s = Math.sin(sim.yaw);
    const on = this.state === 'run';
    const surge = on ? clamp((T.x * c - T.z * s) / 0.16, -1, 1) : 0;
    const sway = on ? clamp(-(T.x * s + T.z * c) / 0.13, -1, 1) : 0;
    const yaw = on ? clamp(T.yaw / 0.014, -1, 1) : 0;
    this.thrusters.update(dt, surge, sway, yaw);
  }

  /** Dalga şiddetine bağlı fırtına görünümü: gri gökyüzü, sönük güneş, yüksek dalga. */
  private updateWeather(): void {
    const w = this.sim.env.waves;
    this.sea.setAmplitude(0.55 + 1.3 * w);
    const k = clamp((w - 0.45) / 0.45, 0, 1);
    const u = this.atm.uniforms;
    u.uZenith.value.copy(this.base.zenith).lerp(this.storm.zenith, k);
    u.uMid.value.copy(this.base.mid).lerp(this.storm.mid, k);
    u.uHorizon.value.copy(this.base.horizon).lerp(this.storm.horizon, k);
    u.uSunColor.value.copy(this.base.sun).lerp(this.storm.sun, k);
    this.sun.intensity = 2.6 * (1 - 0.55 * k);
    this.sun.color.copy(u.uSunColor.value);
    this.hemi.intensity = 1.05 * (1 - 0.25 * k);
    this.scene.environmentIntensity = 0.6 * (1 - 0.4 * k);
  }

  private updateCamera(dt: number): void {
    const sim = this.sim;
    const cam = this.camera;
    const a = 1 - Math.exp(-dt * 2.5);
    // odak: gemi ile hedef arası (gemi önde), yumuşak takip
    this.tmp.set(sim.x * 0.8 + sim.target.x * 0.2, 3, sim.z * 0.8 + sim.target.z * 0.2);
    if (dt === 0) this.focus.copy(this.tmp);
    else this.focus.lerp(this.tmp, a);

    if (this.camMode === 'orbit') {
      const d = this.fitDist * this.zoom;
      cam.position.set(
        this.focus.x + Math.cos(this.el) * Math.cos(this.az) * d,
        this.focus.y + Math.sin(this.el) * d,
        this.focus.z + Math.cos(this.el) * Math.sin(this.az) * d,
      );
      cam.lookAt(this.focus);
      this.fwd.x = -Math.cos(this.az);
      this.fwd.z = -Math.sin(this.az);
    } else {
      const anchor = this.ship.bridgeAnchor;
      anchor.getWorldPosition(cam.position);
      const ly = this.lookYaw;
      this.tmp2.set(anchor.position.x + Math.cos(ly) * 30, anchor.position.y - 9, -Math.sin(ly) * 30);
      anchor.parent!.localToWorld(this.tmp2);
      cam.lookAt(this.tmp2);
      const h = sim.yaw + ly;
      this.fwd.x = Math.cos(h);
      this.fwd.z = -Math.sin(h);
    }

    // gölge kamerası gemiyi izler
    this.sun.target.position.set(sim.x, 0, sim.z);
    this.sun.position.copy(this.atm.sunDir).multiplyScalar(70).add(this.sun.target.position);
  }

  // ------------------------------------------------------------ motor kancaları
  override applyQuality(q: QualityProfile): void {
    this.sea.applyQuality(q);
    this.sun.castShadow = q.shadows;
    this.ship.setShadows(q.shadows);
    if (q.shadows && this.sun.shadow.mapSize.x !== q.shadowMapSize) {
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  override resize(width: number, height: number): void {
    const cam = this.camera;
    const aspect = width / Math.max(1, height);
    cam.aspect = aspect;
    // tüm gemi + çevresi (≈ 30 m yarıçap) görünsün
    const vf = THREE.MathUtils.degToRad(38) / 2;
    const hf = Math.atan(Math.tan(vf) * aspect);
    this.fitDist = 30 / Math.sin(Math.min(vf * 1.15, hf));
    cam.updateProjectionMatrix();
  }

  override onPause(): void {
    this.controls.reset();
    this.pointers.clear();
  }

  override dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    this.controls.dispose();
    this.view.dispose();
    super.dispose();
  }
}
