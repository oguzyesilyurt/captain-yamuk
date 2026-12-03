import * as THREE from 'three';
import { Audio } from '../game/audio';
import type { QualityProfile } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { Save } from '../core/save';
import { GameScene, type SceneContext } from '../core/scene';
import { cousinMessage } from '../game/cousins/cousins';
import { PointerTrack } from '../game/pointerTrack';
import { vibrate } from '../platform/device';
import '../ui/transit.css';
import { h, type UI } from '../ui/ui';
import { Particles } from '../world/particles';
import { Sea } from '../world/sea';
import { DPShip } from '../world/ship';
import { createSky, dayAtmosphere, type Atmosphere } from '../world/sky';
import { Traffic, type Vessel } from '../world/traffic';

const MAX_SPEED = 7.5; // m/s ≈ 14,5 kn
const KN = 1.943844;
const ARRIVE_R = 80; // m
const ARRIVE_V = 1.6; // m/s
const RESCUE_R = 140;
const RESCUE_HOLD = 8; // sn
const WORK_POINTS = ['Çalışma Noktası B-7', 'Kuyu Başı K-3', 'Şamandıra Hattı M-2', 'Boru Hattı P-11'];

/**
 * Transit: köprüüstünden gaz kolu + dümen ile gemiyi sonraki çalışma noktasına sür.
 * Orada hızı düşürüp DP'ye geçilir. Yolda az sayıda LOD'lu trafik ve rastgele bir olay
 * (yanan tekne: ateş/duman, telsizden mayday, yardım görevi) çıkabilir.
 */
export class TransitScene extends GameScene {
  readonly id = 'transit';
  override readonly requiresLandscape = true;
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 3000);

  private atm: Atmosphere = dayAtmosphere();
  private sea = new Sea(this.atm, false);
  private sky!: THREE.Mesh;
  private ship = new DPShip();
  private traffic: Traffic;
  private sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  private hemi = new THREE.HemisphereLight(0xcfe6ff, 0x28506a, 1.05);
  private fire = new Particles(90, { additive: true, lift: 4, drag: 0.8 });
  private smoke = new Particles(110, { additive: false, lift: 2.2, drag: 0.35 });
  private water = new Particles(140, { additive: false, lift: -9.8, drag: 0.1 });
  private beacon = new THREE.Group();

  // durum (dünya koordinatı; gemi ileri yönü +x yereli, yaw ile döner)
  x = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  throttle = 0;
  rudder = 0;
  private rudderInput = 0;
  private keys = new Set<string>();
  readonly target: { x: number; z: number; name: string };
  arrived = false;
  private time = 0;

  // olay
  event: { vessel: Vessel; state: 'mayday' | 'going' | 'rescuing' | 'done' | 'ignored'; hold: number; t: number } | null = null;
  private eventAt: number;

  // kamera
  private az = Math.PI * 0.82;
  private el = 0.42;
  private dist = 95;
  private pointers = new Map<number, { x: number; y: number }>();

  // arayüz
  private hudEl: HTMLElement;
  private speedEl = h('b', {});
  private headEl = h('b', {});
  private distEl = h('b', {});
  private arrow = h('span', { class: 'tr-arrow' }, '➤');
  private objective = h('p', { class: 'tr-obj' });
  private lever: HTMLElement;
  private leverKnob = h('span', { class: 'tr-lever-knob' }, h('small', {}));
  private wheel: HTMLElement;
  private wheelKnob = h('span', { class: 'tr-wheel-knob' });
  private dpBtn: HTMLButtonElement;
  private radio = h('div', { class: 'tr-radio', hidden: true, role: 'alertdialog', 'aria-label': 'Telsiz' });
  private tracks: PointerTrack[] = [];
  private cleanup: (() => void)[] = [];
  private touch = isTouchDevice();
  private hudT = 0;

  constructor(private ui: UI, opts: { event?: boolean } = {}) {
    super();
    const a = (Math.random() - 0.5) * 1.2;
    const d = 1400 + Math.random() * 300;
    this.target = { x: Math.cos(a) * d, z: -Math.sin(a) * d, name: WORK_POINTS[Math.floor(Math.random() * WORK_POINTS.length)] };
    this.yaw = a + (Math.random() - 0.5) * 0.5;
    this.traffic = new Traffic({ x: 0, z: 0 }, 5);
    const ev = opts.event ?? Math.random() < 0.6;
    this.eventAt = ev ? 20 + Math.random() * 25 : Infinity;

    const leverTrack = h('div', { class: 'tr-lever-track' }, this.leverKnob);
    this.lever = h('div', { class: 'tr-lever', role: 'slider', 'aria-label': 'Gaz kolu', 'aria-valuemin': '-40', 'aria-valuemax': '100' }, h('span', { class: 'tr-lbl' }, 'GAZ'), leverTrack);
    this.wheel = h('div', { class: 'tr-wheel', role: 'slider', 'aria-label': 'Dümen', 'aria-valuemin': '-100', 'aria-valuemax': '100' }, h('span', { class: 'tr-lbl' }, 'DÜMEN'), h('div', { class: 'tr-wheel-track' }, this.wheelKnob));
    this.dpBtn = h('button', { class: 'btn primary tr-dp', hidden: true, onclick: () => this.toDP() }, '🕹️ DP’ye geç');
    const card = h(
      'div',
      { class: 'tr-card glass' },
      h('h2', {}, 'Transit'),
      this.objective,
      h('div', { class: 'tr-row' }, h('span', {}, 'Sürat'), this.speedEl),
      h('div', { class: 'tr-row' }, h('span', {}, 'Rota'), this.headEl),
      h('div', { class: 'tr-row' }, h('span', {}, 'Hedef'), h('span', { class: 'tr-dist' }, this.arrow, this.distEl)),
    );
    const keys = this.touch ? null : h('div', { class: 'tr-keys' }, 'W/S: gaz · A/D: dümen · Sürükle: kamera');
    this.hudEl = h('div', { class: `tr-hud${this.touch ? ' touch' : ''}` }, card, this.lever, this.wheel, this.dpBtn, this.radio, ...(keys ? [keys] : []));
    ui.root.prepend(this.hudEl);
    this.bindControls(leverTrack);
  }

  override async init(ctx: SceneContext): Promise<void> {
    this.sky = createSky(this.atm, ctx.quality.level !== 'low');
    this.scene.add(this.sky);
    const envScene = new THREE.Scene();
    const envSky = createSky(this.atm, false);
    envScene.add(envSky);
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0, 0.1, 2000).texture;
    this.scene.environmentIntensity = 0.6;
    pmrem.dispose();
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.near = 5;
    sc.far = 220;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.sea.mesh, this.ship.group, this.traffic.group);
    this.scene.add(this.fire.points, this.smoke.points, this.water.points, this.beacon);
    this.buildBeacon();
    this.objective.textContent = `${this.target.name} noktasına git, yavaşla, DP’ye geç.`;
    this.bindCamera();
    this.sync(0, 0);
    this.ui.toast('Transit: gaz kolunu ileri it, dümenle hedef okuna dön.', undefined, true, 3600);
    if (import.meta.env.DEV) (window as unknown as { __transit?: unknown }).__transit = { scene: this };
  }

  /** Çalışma noktasında yüzen işaret şamandırası (yuvarlak gövde + ışık). */
  private buildBeacon(): void {
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.4, 18, 12), new THREE.MeshStandardMaterial({ color: '#f2b84b', roughness: 0.5 }));
    body.scale.y = 0.7;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 6, 10), new THREE.MeshStandardMaterial({ color: '#e2472f' }));
    pole.position.y = 3.4;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe08a', emissiveIntensity: 2 }));
    lamp.position.y = 6.6;
    const ring = new THREE.Mesh(new THREE.RingGeometry(ARRIVE_R - 2, ARRIVE_R, 64), new THREE.MeshBasicMaterial({ color: '#5dffa0', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.4;
    this.beacon.add(body, pole, lamp, ring);
    this.beacon.name = 'work-point';
  }

  // ------------------------------------------------------------ kontroller
  private bindControls(leverTrack: HTMLElement): void {
    const setLever = (e: PointerEvent) => {
      const r = leverTrack.getBoundingClientRect();
      const t = 1 - (e.clientY - r.top) / r.height; // 0 alt, 1 üst
      this.throttle = THREE.MathUtils.clamp(-0.4 + t * 1.4, -0.4, 1);
      if (Math.abs(this.throttle) < 0.06) this.throttle = 0;
    };
    this.tracks.push(new PointerTrack(leverTrack, { start: setLever, move: setLever, end: () => {} }));
    const wheelTrack = this.wheel.querySelector('.tr-wheel-track') as HTMLElement;
    const setWheel = (e: PointerEvent) => {
      const r = wheelTrack.getBoundingClientRect();
      this.rudderInput = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    };
    this.tracks.push(new PointerTrack(wheelTrack, { start: setWheel, move: setWheel, end: () => (this.rudderInput = 0) }));
    const kd = (e: KeyboardEvent) => {
      if (this.ui.sheetOpen) return;
      this.keys.add(e.code);
    };
    const ku = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => { this.keys.clear(); this.rudderInput = 0; };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    this.cleanup.push(() => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
    });
  }

  private bindCamera(): void {
    const c = this.ui.root.ownerDocument.getElementById('game') as HTMLCanvasElement;
    const down = (e: PointerEvent) => { this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
    const move = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p || this.pointers.size > 1) return;
      this.az -= (e.clientX - p.x) * 0.006;
      this.el = THREE.MathUtils.clamp(this.el + (e.clientY - p.y) * 0.004, 0.18, 1.1);
      p.x = e.clientX;
      p.y = e.clientY;
    };
    const up = (e: PointerEvent) => this.pointers.delete(e.pointerId);
    const wheel = (e: WheelEvent) => { this.dist = THREE.MathUtils.clamp(this.dist * Math.exp(e.deltaY * 0.001), 50, 200); };
    c.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wheel, { passive: true });
    this.cleanup.push(() => {
      c.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      c.removeEventListener('wheel', wheel);
    });
  }

  // ------------------------------------------------------------ çerçeve
  update(dt: number, t: number): void {
    this.time += dt;
    // klavye
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) this.throttle = Math.min(1, this.throttle + dt * 0.6);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) this.throttle = Math.max(-0.4, this.throttle - dt * 0.6);
    const kr = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const want = kr !== 0 ? kr : this.rudderInput;
    this.rudder += (want - this.rudder) * (1 - Math.exp(-dt * 3));
    // basit gemi dinamiği: sürat gaza yavaşça yaklaşır, dönüş hızı süratle artar
    const targetV = this.throttle * MAX_SPEED;
    this.speed += (targetV - this.speed) * (1 - Math.exp(-dt / 7));
    const turn = -this.rudder * 0.085 * (Math.abs(this.speed) / MAX_SPEED + 0.12) * Math.sign(this.speed || 1);
    this.yaw += turn * dt;
    this.x += Math.cos(this.yaw) * this.speed * dt;
    this.z -= Math.sin(this.yaw) * this.speed * dt;

    this.updateEvent(dt, t);
    this.sync(dt, t);
    this.traffic.update(dt, t, this, this.camera.position, (x, z) => this.sea.heightAt(x, z, t));
    this.fire.update(dt);
    this.smoke.update(dt);
    this.water.update(dt);
    this.updateCamera(dt);

    const dTarget = Math.hypot(this.target.x - this.x, this.target.z - this.z);
    const canDP = dTarget < ARRIVE_R && Math.abs(this.speed) < ARRIVE_V && (!this.event || this.event.state === 'done' || this.event.state === 'ignored');
    if (canDP !== !this.dpBtn.hidden) {
      this.dpBtn.hidden = !canDP;
      if (canDP) {
        this.arrived = true;
        Audio.notify();
        this.ui.toast(`${this.target.name}: konumdasın. DP’ye geçebilirsin.`, undefined, true, 2600);
      }
    }
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.pushHud(dTarget);
    }
  }

  private sync(dt: number, t: number): void {
    const g = this.ship.group;
    g.position.set(this.x, 0, this.z);
    g.rotation.y = this.yaw;
    this.ship.setWind(-1, 0.3, 6);
    if (dt > 0) this.ship.update(dt, t, this.sea);
    // deniz ağı gemiyle taşınır (dalgalar dünya koordinatında; kaymasın diye 8 m adımla)
    this.sea.mesh.position.set(Math.round(this.x / 8) * 8, 0, Math.round(this.z / 8) * 8);
    this.sea.setShip({ x: this.x, z: this.z, heading: -this.yaw, halfLength: this.ship.halfLength, halfBeam: this.ship.halfBeam, wake: THREE.MathUtils.clamp(Math.abs(this.speed) / 3, 0, 1), wash: 0.2 + Math.abs(this.throttle) * 0.6 });
    this.beacon.position.set(this.target.x, this.sea.heightAt(this.target.x, this.target.z, t) * 0.6, this.target.z);
    this.sun.position.set(this.x - 60, 120, this.z + 40);
    this.sun.target.position.set(this.x, 0, this.z);
  }

  private updateCamera(dt: number): void {
    // kamera geminin arkasında, rotaya yumuşakça döner
    const behind = -this.yaw + Math.PI;
    if (this.pointers.size === 0) this.az += Math.atan2(Math.sin(behind - this.az), Math.cos(behind - this.az)) * (1 - Math.exp(-dt * 0.6));
    const cam = this.camera;
    cam.position.set(this.x + Math.cos(this.az) * Math.cos(this.el) * this.dist, Math.sin(this.el) * this.dist + 6, this.z + Math.sin(this.az) * Math.cos(this.el) * this.dist);
    cam.lookAt(this.x, 6, this.z);
    this.sky.position.copy(cam.position);
  }

  private pushHud(dTarget: number): void {
    this.speedEl.textContent = `${(this.speed * KN).toFixed(1)} kn`;
    const hdg = ((90 - (this.yaw * 180) / Math.PI) % 360 + 360) % 360;
    this.headEl.textContent = `${Math.round(hdg).toString().padStart(3, '0')}°`;
    this.distEl.textContent = dTarget > 1000 ? `${(dTarget / 1000).toFixed(2)} km` : `${Math.round(dTarget)} m`;
    // hedef oku: ekrana göre (kamera yönü) değil, gemi burnuna göre
    const bearing = Math.atan2(-(this.target.z - this.z), this.target.x - this.x);
    const rel = Math.atan2(Math.sin(bearing - this.yaw), Math.cos(bearing - this.yaw));
    this.arrow.style.transform = `rotate(${-rel - Math.PI / 2}rad)`;
    const lv = (this.throttle + 0.4) / 1.4;
    this.leverKnob.style.bottom = `calc(${lv * 100}% - ${lv * 52}px)`;
    (this.leverKnob.firstChild as HTMLElement).textContent = this.throttle >= 0 ? `${Math.round(this.throttle * 100)}%` : 'TORNA';
    this.lever.setAttribute('aria-valuenow', String(Math.round(this.throttle * 100)));
    this.wheelKnob.style.left = `calc(${((this.rudder + 1) / 2) * 100}% - ${((this.rudder + 1) / 2) * 60}px)`;
    this.wheelKnob.style.transform = `rotate(${this.rudder * 90}deg)`;
    this.wheel.setAttribute('aria-valuenow', String(Math.round(this.rudder * 100)));
    this.hudEl.dataset.arrived = String(this.arrived);
  }

  // ------------------------------------------------------------ yanan tekne
  private updateEvent(dt: number, t: number): void {
    if (!this.event && this.time >= this.eventAt) this.startFire();
    const ev = this.event;
    if (!ev) return;
    ev.t += dt;
    const v = ev.vessel;
    const burning = ev.state !== 'done';
    // ateş + duman (söndükçe azalır)
    const k = ev.state === 'rescuing' ? 1 - ev.hold / RESCUE_HOLD : burning ? 1 : 0;
    const vy = this.sea.heightAt(v.x, v.z, t) * 0.8;
    if (k > 0 && v.group.visible) {
      for (let i = 0; i < 3; i++) if (Math.random() < k) this.fire.emit({ x: v.x + (Math.random() - 0.5) * 4, y: vy + 2.5, z: v.z + (Math.random() - 0.5) * 2, vx: 0, vy: 3, vz: 0, spread: 1.4, life: 1.1, size: 8, grow: -0.5, color: FIRE[(Math.random() * 3) | 0] });
      if (Math.random() < 0.6) this.smoke.emit({ x: v.x, y: vy + 5, z: v.z, vx: 2.5, vy: 2, vz: 0.8, spread: 1.2, life: 5, size: 7, grow: 2.5, color: k > 0.5 ? SMOKE_DARK : SMOKE_LIGHT });
    } else if (!burning && Math.random() < 0.15) {
      this.smoke.emit({ x: v.x, y: vy + 3, z: v.z, vx: 1.5, vy: 1.5, vz: 0.5, spread: 0.6, life: 4, size: 5, grow: 1.5, color: SMOKE_LIGHT });
    }
    const d = Math.hypot(v.x - this.x, v.z - this.z);
    if (ev.state === 'going' && d < RESCUE_R && Math.abs(this.speed) < ARRIVE_V) {
      ev.state = 'rescuing';
      this.radioMsg('Kaptan', 'Yangın monitörleri açık! Konumu koru…', []);
    }
    if (ev.state === 'rescuing') {
      if (d > RESCUE_R * 1.3 || Math.abs(this.speed) > ARRIVE_V * 1.5) {
        ev.state = 'going';
        this.radioMsg(v.name, 'Kaptan uzaklaşma! Su gelmiyor!', []);
      } else {
        ev.hold += dt;
        // köprüden yangına su püskürtmesi
        const sx = this.x, sz = this.z;
        const dx = (v.x - sx) / d, dz = (v.z - sz) / d;
        for (let i = 0; i < 3; i++) this.water.emit({ x: sx + dx * 18, y: 14, z: sz + dz * 18, vx: dx * Math.min(52, d * 0.56), vy: 9, vz: dz * Math.min(52, d * 0.56), spread: 0.8, life: 2.4, size: 4, grow: 1.5, color: WATER });
        if (ev.hold >= RESCUE_HOLD) this.rescued();
      }
    }
    if (ev.state === 'mayday' && ev.t > 25) {
      ev.state = 'ignored';
      this.radioMsg('Sahil Güvenlik', 'Bölgeye botumuz ulaştı. Teşekkürler, rotanıza devam edin.', [{ label: 'Tamam', run: () => this.hideRadio() }]);
    }
  }

  private startFire(): void {
    // rotanın önüne, yakına bir balıkçı teknesi
    const v = this.traffic.spawn('fishing', { x: this.x, z: this.z });
    v.name = 'Kıvılcım';
    const ahead = 420;
    v.x = this.x + Math.cos(this.yaw + 0.35) * ahead;
    v.z = this.z - Math.sin(this.yaw + 0.35) * ahead;
    v.stopped = true;
    v.speed = 0;
    this.event = { vessel: v, state: 'mayday', hold: 0, t: 0 };
    Audio.alarm();
    vibrate([120, 60, 120], Save.settings.vibration);
    this.radioMsg('Kıvılcım (balıkçı)', 'MAYDAY MAYDAY MAYDAY! Makine dairesinde yangın, üç kişiyiz! Yakındaki gemi, duyuyor musunuz?', [
      { label: '🚒 Yardıma git', run: () => this.acceptRescue() },
      { label: 'Sahil Güvenliğe ilet', run: () => this.declineRescue() },
    ]);
  }

  private acceptRescue(): void {
    if (!this.event) return;
    this.event.state = 'going';
    this.objective.textContent = `Yanan tekneye yaklaş (${RESCUE_R} m), yavaşla ve konumu koru.`;
    this.radioMsg('Kaptan', 'Kıvılcım, burası Captain Yamuk. Geliyoruz, dayanın!', []);
    window.setTimeout(() => this.hideRadio(), 2600);
  }

  private declineRescue(): void {
    if (!this.event) return;
    this.event.state = 'ignored';
    this.radioMsg('Sahil Güvenlik', 'Mesaj alındı, bot yolda. Rotanıza devam edin.', []);
    window.setTimeout(() => this.hideRadio(), 2600);
  }

  private rescued(): void {
    const ev = this.event!;
    ev.state = 'done';
    this.objective.textContent = `${this.target.name} noktasına git, yavaşla, DP’ye geç.`;
    Save.addXp(40);
    Save.incStat('rescues');
    Audio.success();
    this.ui.toast('Yangın söndürüldü, mürettebat güvende! +40 XP', undefined, true, 3600);
    this.radioMsg('Kıvılcım (balıkçı)', 'Sağ olun kaptan! Hayatımızı kurtardınız. Geminiz biraz yamuk ama yüreğiniz dümdüz!', [{ label: 'Rica ederim', run: () => this.hideRadio() }]);
    const line = cousinMessage('fire');
    window.setTimeout(() => this.ui.toast(`Kuzenler · ${line.from}: ${line.text || 'sticker gönderdi'}`, undefined, true, 3200), 3800);
  }

  private radioMsg(from: string, text: string, actions: { label: string; run: () => void }[]): void {
    this.radio.hidden = false;
    this.radio.replaceChildren(
      h('div', { class: 'tr-radio-head' }, h('span', {}, '📻 Kanal 16'), h('b', {}, from)),
      h('p', {}, text),
      ...(actions.length ? [h('div', { class: 'tr-radio-act' }, ...actions.map((a) => h('button', { class: 'btn', onclick: () => a.run() }, a.label)))] : []),
    );
  }

  private hideRadio(): void {
    this.radio.hidden = true;
  }

  private toDP(): void {
    Save.incStat('transits');
    this.ui.nav?.shift();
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
    super.resize(width, height);
    const px = height * 0.9;
    this.fire.setScale(px);
    this.smoke.setScale(px);
    this.water.setScale(px);
  }

  override onPause(): void {
    this.keys.clear();
    this.rudderInput = 0;
    for (const tr of this.tracks) tr.release();
  }

  override dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    for (const tr of this.tracks) tr.dispose();
    this.hudEl.remove();
    this.traffic.dispose();
    this.fire.dispose();
    this.smoke.dispose();
    this.water.dispose();
    super.dispose();
  }
}

const FIRE = [new THREE.Color('#ffb347'), new THREE.Color('#ff6a2a'), new THREE.Color('#ffd36b')];
const SMOKE_DARK = new THREE.Color('#3a3a40');
const SMOKE_LIGHT = new THREE.Color('#9aa1a8');
const WATER = new THREE.Color('#d9f2ff');
