import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { disposeObject } from '../core/dispose';
import type { QualityProfile } from '../core/quality';
import { isTouchDevice } from '../core/quality';
import { GameScene, type SceneContext } from '../core/scene';
import { clamp, wrapPi } from '../game/dp/sim';
import { Joystick } from '../game/joystick';
import { swayDeg } from '../game/shipLife';
import { Save } from '../core/save';
import '../ui/cabin.css';
import { h, type UI } from '../ui/ui';
import { Captain } from '../world/captain';
import type { Collider, Room } from '../world/room';

/** Sakin yürüme ve koşu hızları (m/s). */
const WALK = 1.25;
const RUN = 2.9;
export const RADIUS = 0.27;

export interface Interactable {
  id: string;
  x: number;
  z: number;
  /** Etkileşim yarıçapı */
  r: number;
  look: { x: number; z: number };
  label: string;
  icon?: string;
  run(): void;
}

/**
 * Gemi içi odalarda serbest dolaşma: kaptan, çapraz takip kamerası (35–47°), sürükleyerek döndürme,
 * yakınlaştırma, şeffaflaşan duvarlar, çarpışma, yakındaki nesne için etkileşim düğmesi.
 * Kabin ve Yamukluk Avı bu sınıftan türer.
 */
export abstract class RoomScene extends GameScene {
  override readonly requiresLandscape = true;
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.35, 60);

  protected room!: Room;
  protected captain = new Captain();
  protected sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  private hemi = new THREE.HemisphereLight(0xfff4e4, 0x6a4a3a, 1.1);
  private lamp = new THREE.PointLight(0xffc98a, 5, 9, 1.6);
  /** Tavandan sarkan, yalpayla sallanan lamba (ışık ampulü izler) */
  private pendant = new THREE.Group();
  private bulb = new THREE.Object3D();
  /** Yalpa genliği (derece, hava durumuna göre alt sınıf ayarlar) ve ek ekran eğimi (rad) */
  protected swayAmp = 0.55;
  protected extraRoll = 0;
  private swayRoll = 0;
  private swayPitch = 0;
  private lampSwing = 0;
  private lampVel = 0;
  private swayT = 0;
  protected touch = isTouchDevice();
  private canvas!: HTMLCanvasElement;
  private shadowsOn = false;

  // karakter
  protected pos = new THREE.Vector2(0, 0);
  protected vel = new THREE.Vector2();
  protected yaw = Math.PI * 0.85;
  private keys = new Set<string>();
  protected faceTarget: number | null = null;

  // kamera
  protected az = Math.PI / 4;
  private el = 0.72;
  protected zoom = 1;
  private fit = 9;
  protected focus = new THREE.Vector3(0, 0.9, 0);
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;

  // arayüz
  private joy = new Joystick('Hareket joystick');
  private animSpeed = 0;
  protected hudEl: HTMLElement;
  private actBtn: HTMLButtonElement;
  private actIco = h('span', { class: 'cb-act-ico' }, '✋');
  private actLabel = h('b', {});
  private sayEl = h('div', { class: 'cb-say', hidden: true });
  private sayTimer = 0;
  private near: Interactable | null = null;
  private nearKey = '';
  protected cleanup: (() => void)[] = [];

  constructor(
    protected ui: UI,
    keysHint: string,
  ) {
    super();
    this.actBtn = h('button', { class: 'cb-act', hidden: true, 'aria-label': 'Etkileşim', onclick: () => this.interact() }, this.actIco, this.actLabel);
    const emote = h('button', { class: 'btn round ghost cb-emote', 'aria-label': 'Sinirlen', title: 'Tepki (R)', onclick: () => this.emote() }, '😤');
    const hint = this.touch ? null : h('div', { class: 'cb-keys' }, keysHint);
    this.hudEl = h('div', { class: `cb-hud${this.touch ? ' touch' : ' desktop'}` }, this.sayEl, this.joy.el, this.actBtn, emote, ...(hint ? [hint] : []));
    ui.root.prepend(this.hudEl);
  }

  /** Şu an etkileşilebilir noktalar */
  protected abstract interactables(): Interactable[];
  /** Oda özel güncelleme */
  protected tick(_dt: number, _t: number): void {}
  /** false ise karakter hareket etmez (ör. mini oyun açık) */
  protected canMove(): boolean {
    return true;
  }
  /** Alt sınıfın ek tuşları; işlendiyse true */
  protected onKey(_code: string): boolean {
    return false;
  }
  protected emoteLine(): string {
    return 'Hepsi yamuk!';
  }

  override async init(ctx: SceneContext): Promise<void> {
    this.canvas = ctx.renderer.domElement;
    const s = this.scene;
    s.background = backgroundTexture();
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    const env = new RoomEnvironment();
    s.environment = pmrem.fromScene(env, 0.04).texture;
    s.environmentIntensity = 0.45;
    pmrem.dispose();
    env.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 4;
    this.buildPendant();
    s.add(this.hemi, this.sun, this.sun.target, this.lamp, this.captain.group, this.pendant);
    this.bindInput();
  }

  /** Odayı değiştirir: eskisi tamamen dispose edilir, karakter spawn noktasına konur. */
  protected setRoom(room: Room, spawn: { x: number; z: number; yaw: number }): void {
    if (this.room) {
      this.scene.remove(this.room.group);
      disposeObject(this.room.group);
    }
    this.room = room;
    this.scene.add(room.group);
    room.setShadows(this.shadowsOn);
    this.pos.set(spawn.x, spawn.z);
    this.vel.set(0, 0);
    this.yaw = spawn.yaw;
    this.faceTarget = null;
    // ışıklar oda boyutuna göre
    const ext = Math.max(room.w, room.d) + 1.5;
    this.sun.position.set(-room.w, 7.5, -room.d - 2.7);
    this.sun.target.position.set(0.3, 0, 0.4);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -ext;
    sc.right = sc.top = ext;
    sc.near = 1;
    sc.far = 24;
    sc.updateProjectionMatrix();
    this.lamp.position.set(0, 2.3, 0.2);
    this.pendant.position.set(0.35, room.h, 0.55);
    this.pendant.visible = !room.outdoor;
    this.lamp.distance = ext * 1.6;
    this.near = null;
    this.nearKey = '';
    this.actBtn.hidden = true;
    this.updateCamera(0);
  }

  // ---------------------------------------------------------------- giriş
  private bindInput(): void {
    const c = this.canvas;
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => t.removeEventListener(type, fn as EventListener));
    };
    const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
    on(window, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || this.ui.sheetOpen) return;
      if (!e.repeat && this.onKey(e.code)) {
        e.preventDefault();
        return;
      }
      if (MOVE.has(e.code)) {
        e.preventDefault();
        this.keys.add(e.code);
      } else if (!e.repeat && e.code === 'KeyE') this.interact();
      else if (!e.repeat && e.code === 'KeyR') this.emote();
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.keys.clear());

    on(c, 'pointerdown', (e) => {
      if (this.pointers.size >= 2) return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) this.pinch = this.pinchDist();
    });
    on(c, 'pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 1) {
        const k = 1 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
        this.az -= dx * k * 3;
        this.el = clamp(this.el + dy * k * 1.6, 0.6, 0.82); // 35–47° arası
      } else if (this.pointers.size === 2) {
        const d = this.pinchDist();
        if (this.pinch > 0 && d > 0) this.zoom = clamp(this.zoom * (this.pinch / d), 0.5, 1.35);
        this.pinch = d;
      }
    });
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      this.pinch = this.pointers.size === 2 ? this.pinchDist() : 0;
    };
    on(c, 'pointerup', up);
    on(c, 'pointercancel', up);
    on(
      c,
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0012), 0.5, 1.35);
      },
      { passive: false },
    );
  }

  private pinchDist(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  // ---------------------------------------------------------------- etkileşim
  protected interact(): void {
    const it = this.near;
    if (!it || this.captain.busy || !this.canMove()) return;
    this.lookAt(it.look.x, it.look.z);
    this.vel.set(0, 0);
    it.run();
  }

  protected lookAt(x: number, z: number): void {
    this.faceTarget = Math.atan2(x - this.pos.x, z - this.pos.y);
  }

  private emote(): void {
    if (this.captain.busy || !this.canMove()) return;
    this.captain.play('angry');
    this.say(this.emoteLine(), 2200);
  }

  protected say(text: string, ms = 2600): void {
    this.sayEl.textContent = text;
    this.sayEl.hidden = false;
    this.sayEl.style.animation = 'none';
    void this.sayEl.offsetWidth;
    this.sayEl.style.animation = '';
    window.clearTimeout(this.sayTimer);
    this.sayTimer = window.setTimeout(() => (this.sayEl.hidden = true), ms);
  }

  /** Etkileşim listesi değişince düğmeyi tazele */
  protected refreshNear(): void {
    this.nearKey = '#';
  }

  // ---------------------------------------------------------------- çerçeve
  update(dt: number, t: number): void {
    this.updateCharacter(dt);
    this.tick(dt, t);
    this.updateSway(dt);
    this.updateCamera(dt);
    const cx = this.camera.position.x - this.focus.x;
    const cz = this.camera.position.z - this.focus.z;
    const l = Math.hypot(cx, cz) || 1;
    this.room.update(dt, t, cx / l, cz / l);
    this.updateNear();
  }

  private updateCharacter(dt: number): void {
    const k = this.keys;
    const on = (...c: string[]) => c.some((x) => k.has(x));
    const free = this.canMove();
    let ix = free ? (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) + this.joy.value.x : 0;
    let iy = free ? (on('KeyW', 'ArrowUp') ? 1 : 0) - (on('KeyS', 'ArrowDown') ? 1 : 0) + this.joy.value.y : 0;
    let m = Math.hypot(ix, iy);
    if (m > 1) {
      ix /= m;
      iy /= m;
      m = 1;
    }
    const act = this.captain.currentAction;
    const locked = act === 'interact' || act === 'scan' || (this.captain.busy && m < 0.1);
    const run = on('ShiftLeft', 'ShiftRight') || this.joy.value.x ** 2 + this.joy.value.y ** 2 > 0.88 ** 2;
    const speed = locked ? 0 : m < 0.08 ? 0 : run ? RUN : WALK * Math.min(1, m / 0.85);
    // kameraya göre yön: ileri = kameradan hedefe
    const fx = -Math.cos(this.az);
    const fz = -Math.sin(this.az);
    const wx = fx * iy - fz * ix;
    const wz = fz * iy + fx * ix;
    const wl = Math.hypot(wx, wz) || 1;
    const a = 1 - Math.exp(-dt * (speed > 0 ? 10 : 14));
    this.vel.x += ((wx / wl) * speed - this.vel.x) * a;
    this.vel.y += ((wz / wl) * speed - this.vel.y) * a;
    const px = this.pos.x, pz = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.collide();
    // Animasyon gerçek yer değiştirmeyle senkron: duvara yürürken yerinde koşmaz.
    const moved = dt > 0 ? Math.hypot(this.pos.x - px, this.pos.y - pz) / dt : 0;
    this.animSpeed += (moved - this.animSpeed) * (1 - Math.exp(-dt * 18));

    const v = this.vel.length();
    if (v > 0.15 && !locked) {
      this.faceTarget = null;
      this.turnTo(Math.atan2(this.vel.x, this.vel.y), dt, 12);
    } else if (this.faceTarget !== null) {
      this.turnTo(this.faceTarget, dt, 9);
    }
    this.captain.group.position.set(this.pos.x, this.room.floorHeight(this.pos.x, this.pos.y), this.pos.y);
    this.captain.group.rotation.y = this.yaw;
    this.captain.update(dt, this.animSpeed);
  }

  private turnTo(target: number, dt: number, rate: number): void {
    this.yaw += wrapPi(target - this.yaw) * (1 - Math.exp(-dt * rate));
  }

  private collide(): void {
    const p = this.pos;
    const { w, d } = this.room;
    for (let iter = 0; iter < 2; iter++) {
      p.x = clamp(p.x, -w + RADIUS, w - RADIUS);
      p.y = clamp(p.y, -d + RADIUS, d - RADIUS);
      for (const c of this.room.colliders) pushOut(p, c, this.vel);
    }
  }

  private updateNear(): void {
    let best: Interactable | null = null;
    let bd = Infinity;
    if (this.canMove()) {
      for (const s of this.interactables()) {
        const d = Math.hypot(s.x - this.pos.x, s.z - this.pos.y);
        if (d < s.r && d < bd) {
          bd = d;
          best = s;
        }
      }
    }
    const key = best ? best.id + best.label : '';
    this.near = best;
    this.actBtn.disabled = this.captain.busy;
    if (key === this.nearKey) return;
    this.nearKey = key;
    this.actBtn.hidden = !best;
    if (best) {
      this.actLabel.textContent = best.label + (this.touch ? '' : ' (E)');
      this.actIco.textContent = best.icon ?? '✋';
    }
  }

  /** Yuvarlak abajurlu sarkıt lamba: kordon + lathe abajur + parlayan ampul. */
  private buildPendant(): void {
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.6 });
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc98a, emissiveIntensity: 1.6 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.62, 6), cordMat);
    cord.position.y = -0.31;
    const shade = new THREE.Mesh(
      new THREE.LatheGeometry([[0.02, 0], [0.05, -0.02], [0.12, -0.09], [0.19, -0.17], [0.2, -0.19]].map(([x, y]) => new THREE.Vector2(x, y)), 24),
      shadeMat,
    );
    shade.position.y = -0.6;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), bulbMat);
    bulb.position.y = -0.74;
    this.bulb.position.y = -0.78;
    this.pendant.name = 'pendant-lamp';
    this.pendant.add(cord, shade, bulb, this.bulb);
    for (const m of [cord, shade, bulb]) m.castShadow = false;
  }

  /** Yalpa: kamera hafifçe yuvarlanır, lamba sarkaç gibi gecikmeli sallanır. */
  private updateSway(dt: number): void {
    this.swayT += dt;
    const motion = Save.settings.motion;
    const { roll, pitch } = swayDeg(this.swayT, this.swayAmp);
    const k = 1 - Math.exp(-dt * 3);
    this.swayRoll += ((roll * motion * 0.8 * Math.PI) / 180 - this.swayRoll) * k;
    this.swayPitch += ((pitch * motion * 0.8 * Math.PI) / 180 - this.swayPitch) * k;
    // sarkaç: geminin eğimine göre zorlanır (hassasiyet 0 olsa da lamba sallanır)
    const force = (-roll * Math.PI) / 180 * 2.2;
    this.lampVel += (-9 * (this.lampSwing - force) - 0.8 * this.lampVel) * dt;
    this.lampSwing += this.lampVel * dt;
    this.pendant.rotation.z = this.lampSwing;
    this.pendant.rotation.x = (pitch * Math.PI) / 180 * 1.5;
    this.pendant.updateMatrixWorld();
    this.bulb.getWorldPosition(this.lamp.position);
  }

  protected updateCamera(dt: number): void {
    // hedef: karakter, oda merkezine hafif çekilmiş (oda bağlamı görünsün)
    const tx = this.pos.x * 0.75;
    const tz = this.pos.y * 0.75;
    const a = dt === 0 ? 1 : 1 - Math.exp(-dt * 4);
    this.focus.x += (tx - this.focus.x) * a;
    this.focus.z += (tz - this.focus.z) * a;
    this.focus.y = 0.85 + this.room.floorHeight(this.pos.x, this.pos.y);
    const d = this.fit * this.zoom;
    const cam = this.camera;
    cam.position.set(
      this.focus.x + Math.cos(this.el) * Math.cos(this.az) * d,
      this.focus.y + Math.sin(this.el) * d,
      this.focus.z + Math.cos(this.el) * Math.sin(this.az) * d,
    );
    cam.lookAt(this.focus);
    cam.rotateZ(this.swayRoll + this.extraRoll);
    cam.rotateX(this.swayPitch);
  }

  // ---------------------------------------------------------------- motor kancaları
  override applyQuality(q: QualityProfile): void {
    this.shadowsOn = q.shadows;
    this.sun.castShadow = q.shadows;
    this.room?.setShadows(q.shadows);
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
    cam.updateProjectionMatrix();
    // ~5.5 m genişlik yatayda sığsın; dikeyde daha uzak
    const vf = THREE.MathUtils.degToRad(cam.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * aspect);
    this.fit = clamp(4.6 / Math.tan(Math.min(hf, vf * 1.55)), 7, 16);
  }

  /** Basılı joystick/tuşları bırakır (ör. telefon açılınca). */
  protected joyRelease(): void {
    this.keys.clear();
    this.joy.release();
  }

  override onPause(): void {
    this.keys.clear();
    this.joy.release();
    this.pointers.clear();
  }

  override dispose(): void {
    for (const c of this.cleanup) c();
    this.cleanup = [];
    window.clearTimeout(this.sayTimer);
    this.joy.dispose();
    this.hudEl.remove();
    disposeObject(this.pendant);
    this.captain.dispose();
    super.dispose();
  }
}

function pushOut(p: THREE.Vector2, c: Collider, vel: THREE.Vector2): void {
  if (c.kind === 'circle') {
    const dx = p.x - c.x;
    const dz = p.y - c.z;
    const d = Math.hypot(dx, dz);
    const min = c.r + RADIUS;
    if (d < min && d > 1e-5) {
      p.x = c.x + (dx / d) * min;
      p.y = c.z + (dz / d) * min;
    }
    return;
  }
  const x0 = c.x0 - RADIUS;
  const x1 = c.x1 + RADIUS;
  const z0 = c.z0 - RADIUS;
  const z1 = c.z1 + RADIUS;
  if (p.x <= x0 || p.x >= x1 || p.y <= z0 || p.y >= z1) return;
  const opts = [p.x - x0, x1 - p.x, p.y - z0, z1 - p.y];
  const i = opts.indexOf(Math.min(...opts));
  if (i === 0) p.x = x0;
  else if (i === 1) p.x = x1;
  else if (i === 2) p.y = z0;
  else p.y = z1;
  if (i < 2) vel.x = 0;
  else vel.y = 0;
}

function backgroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2b3a5c');
  grad.addColorStop(0.6, '#4a3f62');
  grad.addColorStop(1, '#6b4f5e');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
