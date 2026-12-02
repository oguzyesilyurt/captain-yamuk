import * as THREE from 'three';
import type { QualityProfile } from '../core/quality';
import { GameScene, type SceneContext } from '../core/scene';
import type { UI } from '../ui/ui';
import { MainMenu } from '../ui/mainMenu';
import { Sea } from '../world/sea';
import { CaptainPortrait } from '../world/captainPortrait';
import { DPShip } from '../world/ship';
import { createSky, sunsetAtmosphere, type Atmosphere } from '../world/sky';

/** Ana menü: gün batımında DP gemisi, hareketli deniz, yavaş süzülen kamera. */
export class MenuScene extends GameScene {
  readonly id = 'menu';
  override readonly hud = 'menu' as const;
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.5, 2500);

  private atm: Atmosphere = sunsetAtmosphere();
  private sea = new Sea(this.atm);
  private ship = new DPShip();
  private sun = new THREE.DirectionalLight(0xffc48a, 3.0);
  private sky!: THREE.Mesh;
  private menu: MainMenu;
  private target = new THREE.Vector3(0, 6, 0);
  private dist = 70;
  private portrait = new CaptainPortrait();

  constructor(private ui: UI) {
    super();
    this.menu = new MainMenu(ui);
  }

  override async init(ctx: SceneContext): Promise<void> {
    const u = this.atm.uniforms;
    this.sky = createSky(this.atm, ctx.quality.level !== 'low');
    this.scene.add(this.sky);

    // Ortam ışığı: gökyüzünden PMREM (yumuşak gün batımı yansımaları)
    const envScene = new THREE.Scene();
    const envSky = createSky(this.atm, false);
    envScene.add(envSky);
    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0, 0.1, 2000).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    envSky.geometry.dispose();
    (envSky.material as THREE.Material).dispose();

    this.scene.add(new THREE.HemisphereLight(0xffc9a8, 0x1c3550, 0.9));
    this.sun.color.copy(u.uSunColor.value).lerp(new THREE.Color('#ffffff'), 0.25);
    this.sun.position.copy(this.atm.sunDir).multiplyScalar(60);
    this.sun.target.position.set(0, 4, 0);
    const sc = this.sun.shadow.camera;
    sc.left = -26;
    sc.right = 26;
    sc.top = 26;
    sc.bottom = -26;
    sc.near = 5;
    sc.far = 140;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);

    this.scene.add(this.sea.mesh);
    this.ship.group.rotation.y = 0;
    this.scene.add(this.ship.group);
    this.sea.setShip({ x: 0, z: 0, heading: 0, halfLength: this.ship.halfLength, halfBeam: this.ship.halfBeam, wake: 0.12, wash: 0.65 });

    this.menu.mount();
    if (import.meta.env.DEV) (window as unknown as { __menu?: unknown }).__menu = { scene: this, captain: this.portrait.captain };
  }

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
    this.portrait.resize(width, height);
    const aspect = width / Math.max(1, height);
    const cam = this.camera;
    cam.aspect = aspect;
    const landscape = aspect >= 1;
    // Geminin tamamı görünsün: dar ekranda yatay sığdırma
    const R = landscape ? 19.5 : 20.5;
    const vf = THREE.MathUtils.degToRad(cam.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * aspect);
    const fit = Math.min(vf * (landscape ? 1.0 : 1.35), hf);
    this.dist = (R / Math.sin(fit)) * (landscape ? 1.0 : 0.92);
    // Menü alanı için görüntü merkezini kaydır (yatay: sağa, dikey: yukarı)
    if (landscape) cam.setViewOffset(width, height, -width * 0.19, -height * 0.02, width, height);
    else cam.setViewOffset(width, height, -width * 0.05, height * 0.14, width, height);
    cam.updateProjectionMatrix();
  }

  update(dt: number, t: number): void {
    this.portrait.update(dt);
    this.atm.uniforms.uTime.value = t;
    // Kamera: iskele-baş omuzluğundan, yavaşça süzülen yörünge
    const az = -0.72 + Math.sin(t * 0.045) * 0.12;
    const el = 0.19 + Math.sin(t * 0.07 + 1) * 0.02;
    const d = this.dist;
    this.camera.position.set(
      this.target.x + Math.cos(az) * Math.cos(el) * d,
      this.target.y + Math.sin(el) * d + Math.sin(t * 0.5) * 0.25,
      this.target.z + Math.sin(az) * Math.cos(el) * d,
    );
    this.camera.lookAt(this.target);

    this.ship.update(dt, t, this.sea);
  }

  override dispose(): void {
    this.menu.unmount();
    this.portrait.dispose();
    super.dispose();
  }

  override renderOverlay(renderer: THREE.WebGLRenderer): void {
    if (!this.ui.sheetOpen) this.portrait.render(renderer);
  }
}
