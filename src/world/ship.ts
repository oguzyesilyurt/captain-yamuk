import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  MeshBucket,
  creased,
  lathe,
  mat,
  outline,
  railing,
  rod,
  roundedPlan,
  roundedRect,
  slab,
  wrapBand,
} from './geo';
import type { Sea } from './sea';
import { deckTexture, flagTexture, glowTexture, hazardTexture, nameTexture, windowTextures } from './textures';

/*
 * Prosedürel offshore DP destek gemisi. Koordinatlar gemi yerelinde (metre, stilize ölçek):
 * +x baş (pruva), -x kıç, +y yukarı, +z sancak, -z iskele. Su hattı y = 0.
 */

const HL = 20; // yarı boy
const HB = 4.6; // yarı en
const KEEL = -2.6;
const Y_TOP = 0.5; // sintine eğrisinin üstü
const AFT_DECK = 1.5;
const FWD_DECK = 3.8;
const STEP_X = 2.5;

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const bowF = (x: number) => sm(4, 18, x);
function hbAt(x: number): number {
  let w = HB;
  if (x > 5) {
    const t = Math.min(1, (x - 5) / (HL - 5));
    w = HB * Math.pow(Math.max(0, 1 - Math.pow(t, 2.2)), 0.55);
  }
  if (x < -18.8) {
    const t = (-18.8 - x) / 1.2;
    w *= 1 - 0.06 * t * t;
  }
  return Math.max(w, 0.07);
}
const keelAt = (x: number) => KEEL + 2.1 * Math.pow(sm(11, 20, x), 1.5) + 1.3 * sm(-12, -20, x);
const sheerAt = (x: number) => 2.5 + 2.2 * sm(0.5, 4.0, x) + 0.9 * Math.pow(sm(8, 20, x), 2);
const deckAt = (x: number) => (x < STEP_X ? AFT_DECK : FWD_DECK);
/** Kesitte y yüksekliğindeki yarı genişlik (su üstünde baş tarafta hafif dışa açılma). */
function widthAt(x: number, y: number): number {
  const w = hbAt(x);
  if (y >= Y_TOP) {
    const flare = 0.1 * bowF(x) + (x > 17 ? 0.25 * sm(17, 20, x) : 0);
    return w * (1 + (flare * (y - Y_TOP)) / Math.max(0.5, sheerAt(x) - Y_TOP)) + flare * 0.4 * ((y - Y_TOP) / 5);
  }
  return w;
}
/** Başta eğik (rake) pruva: yukarı çıktıkça öne kayar. */
const rakeX = (x: number, y: number) => x + 0.24 * (y - keelAt(x)) * sm(14, 20, x);

const PALETTE = {
  white: '#f4f0e8',
  metal: '#a9b4b5',
  dark: '#3a4148',
  orange: '#f07a2a',
  yellow: '#f5b733',
  red: '#c8423a',
  blue: '#2f6ea6',
  green: '#4f7d63',
};

export class DPShip {
  readonly group = new THREE.Group();
  /** Salınımı alan iç grup (dış grup konum/yön). */
  private body = new THREE.Group();
  readonly halfLength = HL;
  readonly halfBeam = HB;

  private radarA = new THREE.Group();
  private radarB = new THREE.Group();
  private hook = new THREE.Group();
  private flag!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private flagBase!: Float32Array;
  private glow!: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private meshes: THREE.Mesh[] = [];
  private heave = 0;
  private pitch = 0;
  private roll = 0;
  /** Köprüüstü kamera noktası (salınımla birlikte hareket eder). */
  readonly bridgeAnchor = new THREE.Object3D();
  /** Bayrağın gemi yerelindeki rüzgâr altı açısı ve dalgalanma şiddeti. */
  private flagYaw = 0;
  private flagTargetYaw = 0;
  private flagStrength = 1;

  constructor() {
    this.group.add(this.body);
    this.bridgeAnchor.position.set(12.9, 12.7, 0); // köprü camının hemen arkası
    this.body.add(this.bridgeAnchor);
    this.build();
  }

  /**
   * Rüzgâr: dünya koordinatında estiği yön (x,z) ve hız (m/s). Bayrak rüzgâr altına döner.
   */
  setWind(dirX: number, dirZ: number, speed: number): void {
    const yaw = this.group.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const lx = dirX * c - dirZ * s;
    const lz = dirX * s + dirZ * c;
    this.flagTargetYaw = Math.atan2(lz, -lx);
    this.flagStrength = Math.min(1.8, 0.45 + speed / 14);
  }

  setShadows(on: boolean): void {
    for (const m of this.meshes) {
      m.castShadow = on;
      m.receiveShadow = on;
    }
  }

  // ------------------------------------------------------------------ yapım
  private build(): void {
    const b = new MeshBucket();
    const std = (color: string, rough = 0.62, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });

    const win = windowTextures(8, [1, 4, 5, 7]);
    const bridgeWin = windowTextures(6, [], true);
    const deckTex = deckTexture();
    deckTex.repeat.set(1, 1);
    const materials: Record<string, THREE.Material> = {
      white: std(PALETTE.white, 0.55),
      metal: std(PALETTE.metal, 0.5, { metalness: 0.15 }),
      dark: std(PALETTE.dark, 0.6),
      orange: std(PALETTE.orange, 0.5),
      yellow: std(PALETTE.yellow, 0.5),
      red: std(PALETTE.red, 0.55),
      blue: std(PALETTE.blue, 0.55),
      green: std(PALETTE.green, 0.6),
      deck: std('#ffffff', 0.8, { map: deckTex }),
      hazard: std('#ffffff', 0.6, { map: hazardTexture() }),
      windows: std('#ffffff', 0.25, { map: win.map, emissive: '#ffffff', emissiveMap: win.emissive, emissiveIntensity: 1.4 }),
      bridgeWindows: std('#ffffff', 0.18, { map: bridgeWin.map, emissive: '#ffffff', emissiveMap: bridgeWin.emissive }),
      glass: std('#1b2c44', 0.15, { metalness: 0.3 }),
      lampRed: new THREE.MeshBasicMaterial({ color: '#ff3b2f' }),
      lampGreen: new THREE.MeshBasicMaterial({ color: '#2dff7a' }),
      lampWhite: new THREE.MeshBasicMaterial({ color: '#fff4d6' }),
    };

    this.buildHull();
    this.buildDecks(b);
    this.buildSuperstructure(b);
    this.buildMast(b);
    this.buildLifesaving(b);
    this.buildAftDeck(b);
    this.buildForecastle(b);
    this.buildLights(b);

    for (const m of b.build(materials)) {
      if (m.name.startsWith('lamp')) {
        m.castShadow = false;
        m.receiveShadow = false;
      } else this.meshes.push(m);
      this.body.add(m);
    }

    this.buildRadars(materials);
    this.buildHook(materials);
    this.buildDecals();
    this.buildFlag();
  }

  private buildHull(): void {
    // İstasyonlar: başa doğru sıklaşır
    const xs: number[] = [];
    for (let i = 0; i <= 70; i++) {
      const t = i / 70;
      xs.push(-HL + 2 * HL * (t + 0.35 * t * (1 - t) * (t - 0.2)));
    }
    xs[xs.length - 1] = HL;
    const SIDE = 7;
    const BILGE = 16;
    const prof = (x: number): [number, number][] => {
      // iskele güverte kenarından omurgaya
      const sheer = sheerAt(x);
      const keel = keelAt(x);
      const w = hbAt(x);
      const n = 5.5 - 3.3 * bowF(x);
      const pts: [number, number][] = [];
      for (let i = 0; i < SIDE; i++) {
        const y = sheer + ((Y_TOP - sheer) * i) / SIDE;
        pts.push([-widthAt(x, y), y]);
      }
      for (let i = 0; i <= BILGE; i++) {
        const th = (i / BILGE) * (Math.PI / 2);
        const z = w * Math.pow(Math.cos(th), 2 / n);
        const y = Y_TOP - (Y_TOP - keel) * Math.pow(Math.sin(th), 2 / n);
        pts.push([-z, y]);
      }
      // sancak (ayna)
      const half = pts.length;
      for (let i = half - 2; i >= 0; i--) pts.push([-pts[i][0], pts[i][1]]);
      return pts;
    };

    const P = prof(0).length;
    const pos: number[] = [];
    const hAttr: number[] = [];
    for (const x of xs) {
      const sheer = sheerAt(x);
      for (const [z, y] of prof(x)) {
        pos.push(rakeX(x, y), y, z);
        hAttr.push(y, y - sheer);
      }
    }
    const idx: number[] = [];
    for (let s = 0; s < xs.length - 1; s++) {
      for (let j = 0; j < P - 1; j++) {
        const a = s * P + j;
        const c = a + P;
        idx.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    // Ayna kıç (transom) ve pruva kapakları: yelpaze
    const capAt = (s: number, flip: boolean) => {
      const base = pos.length / 3;
      let cy = 0;
      const x0 = xs[s];
      const pr = prof(x0);
      for (const [, y] of pr) cy += y;
      cy /= pr.length;
      pos.push(rakeX(x0, cy), cy, 0);
      hAttr.push(cy, cy - sheerAt(x0));
      for (let j = 0; j < P - 1; j++) {
        const a = s * P + j;
        if (flip) idx.push(base, a + 1, a);
        else idx.push(base, a, a + 1);
      }
    };
    capAt(0, false);
    capAt(xs.length - 1, true);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(hAttr, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Dışa bakmıyorsa sarımı çevir
    const n = g.attributes.normal;
    let score = 0;
    for (let i = 0; i < n.count; i += 7) score += n.getZ(i) * (pos[i * 3 + 2] >= 0 ? 1 : -1);
    if (score < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }

    const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.05 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aH;\nvarying vec2 vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aH;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vH;')
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          {
            float aa = fwidth(vH.x) * 1.2 + 0.002;
            vec3 bottom = vec3(0.50, 0.12, 0.08);
            vec3 boot = vec3(0.92, 0.88, 0.82);
            vec3 hull = vec3(0.045, 0.16, 0.33);
            vec3 c = mix(bottom, boot, smoothstep(-0.12 - aa, -0.12 + aa, vH.x));
            c = mix(c, hull, smoothstep(0.22 - aa, 0.22 + aa, vH.x));
            float ab = fwidth(vH.y) * 1.2 + 0.002;
            c = mix(c, boot, smoothstep(-0.42 - ab, -0.42 + ab, vH.y));
            diffuseColor.rgb = c;
          }`,
        );
    };
    const mesh = new THREE.Mesh(g, material);
    mesh.name = 'hull';
    mesh.castShadow = mesh.receiveShadow = true;
    this.meshes.push(mesh);
    this.body.add(mesh);
  }

  private buildDecks(b: MeshBucket): void {
    // Güverte yüzeyi: iç bordaya kadar şerit
    const deckStrip = (x0: number, x1: number, y: number, inset: number) => {
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      const steps = Math.ceil((x1 - x0) / 0.4);
      for (let i = 0; i <= steps; i++) {
        const x = x0 + ((x1 - x0) * i) / steps;
        const w = Math.max(0.01, widthAt(x, y) - inset);
        const X = rakeX(x, y);
        pos.push(X, y, -w, X, y, w);
        uv.push(X / 4, -w / 4, X / 4, w / 4);
        if (i > 0) {
          const a = (i - 1) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) {
        g.setIndex(idx.map((_, i) => idx[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]));
        g.computeVertexNormals();
      }
      return g;
    };
    b.add('deck', deckStrip(-HL + 0.05, STEP_X, AFT_DECK, 0.28));
    b.add('metal', deckStrip(STEP_X - 0.2, HL - 0.6, FWD_DECK, 0.28));
    // Sarı-siyah güvenlik kenarı (arka güverte, kıç tarafı)
    const hz = new THREE.PlaneGeometry(8.2, 0.35);
    hz.rotateX(-Math.PI / 2);
    const hzUv = hz.attributes.uv;
    for (let i = 0; i < hzUv.count; i++) hzUv.setX(i, hzUv.getX(i) * 12);
    b.add('hazard', hz, mat(-19.05, AFT_DECK + 0.01, 0));

    // İç borda duvarları (iskele/sancak)
    const wall = (x0: number, x1: number, side: 1 | -1) => {
      const pos: number[] = [];
      const idx: number[] = [];
      const steps = Math.ceil((x1 - x0) / 0.4);
      for (let i = 0; i <= steps; i++) {
        const x = x0 + ((x1 - x0) * i) / steps;
        const y0 = deckAt(x);
        const y1 = sheerAt(x) - 0.05;
        pos.push(rakeX(x, y0), y0, side * (widthAt(x, y0) - 0.26), rakeX(x, y1), y1, side * (widthAt(x, y1) - 0.26));
        if (i > 0) {
          const a = (i - 1) * 2;
          if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    for (const s of [1, -1] as const) {
      b.add('white', wall(-HL + 0.05, STEP_X - 0.01, s));
      b.add('white', wall(STEP_X, HL - 0.5, s));
    }
    // Kıç iç duvarı ve basamak duvarı
    const sternW = widthAt(-HL + 0.2, AFT_DECK) - 0.26;
    b.add('white', new RoundedBoxGeometry(0.22, sheerAt(-HL) - AFT_DECK, sternW * 2, 2, 0.08), mat(-HL + 0.2, (sheerAt(-HL) + AFT_DECK) / 2, 0));
    b.add('white', new THREE.BoxGeometry(0.2, FWD_DECK - AFT_DECK, (widthAt(STEP_X, AFT_DECK) - 0.26) * 2), mat(STEP_X, (FWD_DECK + AFT_DECK) / 2, 0));

    // Yuvarlak küpeşte (gunwale) — kapalı halka
    const rim: THREE.Vector3[] = [];
    const rimPt = (x: number, side: number) => {
      const y = sheerAt(x) + 0.02;
      return new THREE.Vector3(rakeX(x, y), y, side * Math.max(0.02, widthAt(x, y) - 0.13));
    };
    for (let x = -HL + 0.15; x < HL - 0.35; x += 0.6) rim.push(rimPt(x, -1));
    rim.push(rimPt(HL - 0.15, 0));
    for (let x = HL - 0.6; x > -HL + 0.15; x -= 0.6) rim.push(rimPt(x, 1));
    const rimCurve = new THREE.CatmullRomCurve3(rim, true, 'centripetal', 0.3);
    b.add('white', new THREE.TubeGeometry(rimCurve, 260, 0.17, 8, true));
  }

  private buildSuperstructure(b: MeshBucket): void {
    // Katlar: [x0, x1, yarı en, y0, y1, ön şişkinlik]
    const tiers: [number, number, number, number, number, number][] = [
      [2.0, 13.4, 4.15, AFT_DECK, 4.6, 0.6],
      [3.0, 13.0, 4.0, 4.5, 6.6, 0.8],
      [4.2, 12.6, 3.7, 6.6, 9.0, 0.9],
      [5.6, 12.2, 3.3, 9.0, 11.2, 0.9],
    ];
    const shapes: THREE.Shape[] = [];
    tiers.forEach(([x0, x1, hw, y0, y1, bulge], i) => {
      const sh = roundedPlan(x0, x1, hw, 0.55, 2.0, bulge);
      shapes.push(sh);
      b.add('white', slab(sh, y0, y1 - y0, 0.2));
      // Çatı saçağı: biraz taşan ince kenar
      if (i > 0) b.add('white', slab(roundedPlan(x0 - 0.12, x1 + 0.12, hw + 0.12, 0.6, 2.1, bulge), y1 - 0.16, 0.2, 0.08));
      if (i > 0) b.add('windows', wrapBand(sh, y0 + 0.75, y0 + 1.45, 0.025, 12));
    });

    // T1 kıç yüzü: kapılar + lomboz
    for (const z of [-2.4, 2.4]) {
      b.add('dark', slab(roundedRect(0.1, 1.0, 0.04), AFT_DECK, 2.0, 0.04), mat(1.98, 0, z));
      b.add('glass', new THREE.CircleGeometry(0.16, 16), mat(1.96, AFT_DECK + 1.55, z, 0, -Math.PI / 2));
    }
    for (const z of [-0.8, 0.8]) {
      b.add('glass', new THREE.CircleGeometry(0.3, 20), mat(1.96, 3.3, z, 0, -Math.PI / 2));
      b.add('white', new THREE.TorusGeometry(0.32, 0.06, 6, 20), mat(1.95, 3.3, z, 0, -Math.PI / 2));
    }

    // Köprüüstü: geniş, kanatlı, öne eğik camlar
    const bx0 = 7.2;
    const bx1 = 13.0;
    const by0 = 11.2;
    const bh = 2.6;
    const shear = (p: THREE.Vector3) => {
      const front = sm(9.5, bx1 + 0.8, p.x);
      p.x += front * Math.min(1, Math.max(0, (p.y - by0) / bh)) * 0.55;
    };
    const shearGeo = (g: THREE.BufferGeometry) => {
      const p = g.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        shear(v);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.computeBoundingSphere();
      return g;
    };
    const bridge = roundedPlan(bx0, bx1, 4.75, 0.6, 2.4, 1.0);
    b.add('white', shearGeo(slab(bridge, by0, bh, 0.2)));
    b.add('bridgeWindows', wrapBand(bridge, by0 + 0.55, by0 + 2.15, 0.03, 6.6, shear));
    // Siperlik (visor) ve tavan
    const visor = roundedPlan(bx0 - 0.15, bx1 + 0.45, 4.95, 0.7, 2.6, 1.0);
    b.add('white', shearGeo(slab(visor, by0 + bh - 0.05, 0.38, 0.12)));
    b.add('dark', shearGeo(slab(roundedPlan(bx0 + 0.3, bx1 + 0.1, 4.6, 0.5, 2.3, 0.9), by0 + bh - 0.12, 0.1, 0.03)));

    // Korkuluklar
    railing(b, 'white', outline(shapes[1], 6.6, 0.25), true, 1.0);
    railing(b, 'white', outline(shapes[2], 9.0, 0.25), true, 1.0);
    railing(b, 'white', openPath(outline(shapes[3], 11.2, 0.25), (p) => p.x < bx0 - 0.3), false, 1.0);
    const roofY = by0 + bh + 0.33;
    const roofRail = outline(visor, roofY, 0.3).map((p) => {
      shear(p.setY(by0 + bh));
      return p.setY(roofY);
    });
    railing(b, 'white', roofRail, true, 0.9, 1.4);

    // Bacalar (iki adet) — turuncu bant, siyah ağız
    for (const z of [-2.3, 2.3]) {
      const fs = roundedRect(1.4, 1.0, 0.45);
      b.add('white', slab(fs, 9.0, 3.4, 0.18), mat(5.0, 0, z));
      const band = roundedRect(1.48, 1.08, 0.48);
      b.add('orange', slab(band, 11.0, 0.55, 0.06), mat(5.0, 0, z));
      b.add('dark', slab(roundedRect(1.3, 0.9, 0.4), 12.38, 0.25, 0.08), mat(5.0, 0, z));
    }
  }

  private buildMast(b: MeshBucket): void {
    const roof = 14.15;
    const mx = 9.7;
    b.add('white', creased(lathe([[0.0, 0], [0.3, 0], [0.28, 0.4], [0.16, 2.2], [0.11, 5.4], [0.0, 5.45]], 16)), mat(mx, roof, 0));
    // Çapraz seren + DGPS antenleri
    b.add('white', rod(new THREE.Vector3(mx, 17.6, -2.3), new THREE.Vector3(mx, 17.6, 2.3), 0.07));
    for (const z of [-2.1, 2.1]) {
      b.add('white', rod(new THREE.Vector3(mx, 17.6, z), new THREE.Vector3(mx, 18.05, z), 0.03));
      b.add('white', lathe([[0, 0], [0.18, 0], [0.2, 0.08], [0.14, 0.2], [0, 0.24]], 14), mat(mx, 18.05, z));
    }
    // Radar platformu
    b.add('metal', lathe([[0, 0], [0.75, 0], [0.75, 0.08], [0, 0.08]], 20), mat(mx + 0.55, 16.15, 0));
    b.add('white', rod(new THREE.Vector3(mx + 0.2, 15.2, 0), new THREE.Vector3(mx + 0.55, 16.15, 0), 0.06));
    // Uydu kubbeleri
    for (const z of [-2.9, 2.9]) {
      b.add('white', lathe([[0.22, 0], [0.18, 0.8], [0, 0.8]], 12), mat(7.9, roof, z));
      b.add('white', new THREE.SphereGeometry(0.62, 20, 14), mat(7.9, roof + 1.25, z));
    }
    // Kırbaç antenler
    for (const [x, z, h] of [
      [7.4, -4.3, 3.6],
      [7.4, 4.3, 3.6],
      [8.6, -3.8, 2.6],
    ] as const) {
      b.add('dark', rod(new THREE.Vector3(x, roof, z), new THREE.Vector3(x, roof + h, z), 0.025, 5));
    }
    // Pruva direği
    b.add('white', creased(lathe([[0, 0], [0.18, 0], [0.14, 0.3], [0.08, 4.4], [0, 4.45]], 12)), mat(18.0, FWD_DECK, 0));
  }

  private buildRadars(materials: Record<string, THREE.Material>): void {
    const make = (group: THREE.Group, len: number, x: number, y: number, z: number, pedestal: number) => {
      const bk = new MeshBucket();
      bk.add('dark', lathe([[0, 0], [0.28, 0], [0.24, pedestal], [0, pedestal]], 14));
      bk.add('white', new RoundedBoxGeometry(0.32, 0.36, len, 3, 0.13), mat(0, pedestal + 0.3, 0));
      bk.add('dark', new RoundedBoxGeometry(0.06, 0.12, len * 0.96, 2, 0.03), mat(0.16, pedestal + 0.3, 0));
      for (const m of bk.build(materials)) group.add(m);
      group.position.set(x, y, z);
      this.body.add(group);
    };
    make(this.radarA, 4.2, 10.25, 16.23, 0, 0.35);
    make(this.radarB, 2.8, 12.3, 14.15, 2.5, 0.7);
  }

  private buildLifesaving(b: MeshBucket): void {
    // Kapalı tip filika (iki yanda), davit kollarıyla
    for (const side of [-1, 1]) {
      const z = side * 4.75;
      const cx = 8.3;
      const cy = 7.45;
      b.add('orange', new THREE.CapsuleGeometry(0.82, 3.6, 6, 18), mat(cx, cy, z, 0, 0, Math.PI / 2, 1, 1.05, 1.0));
      b.add('white', new THREE.CapsuleGeometry(0.6, 2.8, 6, 16), mat(cx, cy + 0.42, z, 0, 0, Math.PI / 2, 1, 0.9, 1));
      b.add('white', new THREE.TorusGeometry(0.84, 0.06, 6, 32), mat(cx, cy - 0.05, z, Math.PI / 2, 0, 0, 2.95, 1.02, 1));
      for (const dx of [-1.6, 1.6]) {
        const base = new THREE.Vector3(cx + dx, 6.6, side * 3.8);
        const top = new THREE.Vector3(cx + dx, 9.1, z);
        const ctrl = new THREE.Vector3(cx + dx, 9.3, side * 3.75);
        const curve = new THREE.QuadraticBezierCurve3(base, ctrl, top);
        b.add('metal', new THREE.TubeGeometry(curve, 14, 0.1, 6, false));
        b.add('dark', rod(top, new THREE.Vector3(cx + dx, cy + 0.75, z), 0.025, 4));
      }
    }
    // Can salı kapsülleri (T2 çatısı, kıç)
    for (const z of [-3.0, -1.9, 1.9, 3.0]) {
      b.add('white', new THREE.CapsuleGeometry(0.3, 0.7, 4, 12), mat(3.6, 6.95, z, 0, 0, Math.PI / 2));
      b.add('dark', new THREE.TorusGeometry(0.31, 0.025, 4, 16), mat(3.6, 6.95, z, 0, Math.PI / 2));
    }
    // Can simitleri
    const buoy = (x: number, y: number, z: number, ry: number) => {
      b.add('orange', new THREE.TorusGeometry(0.34, 0.09, 8, 20), mat(x, y, z, 0, ry));
      for (let k = 0; k < 4; k++) {
        b.add('white', new THREE.TorusGeometry(0.34, 0.095, 8, 3, 0.32), mat(x, y, z, 0, ry, (k * Math.PI) / 2 + 0.6));
      }
    };
    buoy(2.95, 7.25, -3.2, Math.PI / 2);
    buoy(2.95, 7.25, 3.2, Math.PI / 2);
    for (const x of [-15, -5]) {
      for (const s of [-1, 1]) buoy(x, 2.0, s * (widthAt(x, 2) - 0.36), 0);
    }
  }

  private buildAftDeck(b: MeshBucket): void {
    const D = AFT_DECK;
    // --- Offshore vinç (sancak, yaşam mahalli arkası)
    const px = -0.9;
    const pz = 2.85;
    b.add('white', creased(lathe([[0, 0], [1.0, 0], [1.0, 0.25], [0.75, 0.4], [0.66, 3.2], [0.85, 3.35], [0.85, 3.55], [0, 3.55]], 24)), mat(px, D, pz));
    const sy = D + 3.55;
    b.add('yellow', creased(lathe([[0, 0], [1.15, 0], [1.2, 0.35], [1.05, 0.75], [0, 0.75]], 24)), mat(px, sy, pz));
    // Kabin
    const cab = roundedRect(2.2, 1.3, 0.45);
    b.add('yellow', slab(cab, sy + 0.6, 1.7, 0.25), mat(px - 0.2, 0, pz + 1.15));
    b.add('glass', slab(roundedRect(0.08, 1.0, 0.04), sy + 1.25, 0.8, 0.03), mat(px - 1.32, 0, pz + 1.15));
    // Bom: yanal profil extrude
    const yaw = Math.PI + 0.16; // kıça ve hafif iskeleye
    const elev = 0.5;
    const L = 15;
    const prof = new THREE.Shape();
    prof.moveTo(0, -0.6);
    prof.lineTo(L, -0.3);
    prof.quadraticCurveTo(L + 0.45, 0, L, 0.3);
    prof.lineTo(0, 0.65);
    prof.quadraticCurveTo(-0.65, 0, 0, -0.6);
    const boomGeo = creased(new THREE.ExtrudeGeometry(prof, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 8 }));
    boomGeo.translate(0, 0, -0.25);
    const pivot = new THREE.Vector3(px, sy + 1.1, pz);
    const boomM = new THREE.Matrix4().compose(pivot, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, elev, 'YZX')), new THREE.Vector3(1, 1, 1));
    b.add('yellow', boomGeo, boomM);
    // Hidrolik silindir
    const cylA = new THREE.Vector3(px - 0.2, sy + 0.6, pz).add(new THREE.Vector3(Math.cos(yaw) * -0.9, 0, -Math.sin(yaw) * -0.9));
    const cylB = new THREE.Vector3(L * 0.35, -0.2, 0).applyMatrix4(boomM);
    b.add('metal', rod(cylA, cylB, 0.16));
    // Mafsallı ucu (knuckle jib)
    const tip = new THREE.Vector3(L, 0, 0).applyMatrix4(boomM);
    const jibM = new THREE.Matrix4().compose(tip, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, -0.95, 'YZX')), new THREE.Vector3(1, 1, 1));
    const jib = new THREE.Shape();
    jib.moveTo(0, -0.4);
    jib.lineTo(4.2, -0.22);
    jib.quadraticCurveTo(4.5, 0, 4.2, 0.22);
    jib.lineTo(0, 0.4);
    jib.quadraticCurveTo(-0.4, 0, 0, -0.4);
    const jibGeo = creased(new THREE.ExtrudeGeometry(jib, { depth: 0.42, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 8 }));
    jibGeo.translate(0, 0, -0.21);
    b.add('yellow', jibGeo, jibM);
    b.add('dark', new THREE.CylinderGeometry(0.32, 0.32, 0.9, 16), mat(tip.x, tip.y, tip.z, Math.PI / 2, yaw - Math.PI / 2, 0));
    this.hook.position.copy(new THREE.Vector3(4.3, 0, 0).applyMatrix4(jibM));

    // --- Kıç A-çerçevesi
    const arch: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const a = t * Math.PI;
      const z = -Math.cos(a) * 3.7;
      const y = D + Math.pow(Math.sin(a), 0.35) * 6.6;
      const x = -19.0 - 0.9 * Math.pow(Math.sin(a), 0.6);
      arch.push(new THREE.Vector3(x, y, z));
    }
    b.add('orange', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch, false, 'centripetal'), 48, 0.27, 10, false));
    for (const z of [-3.7, 3.7]) b.add('dark', lathe([[0, 0], [0.55, 0], [0.5, 0.25], [0.3, 0.4], [0, 0.4]], 16), mat(-19.0, D, z));
    b.add('dark', new THREE.TorusGeometry(0.42, 0.13, 8, 20), mat(-19.95, D + 6.1, 0, 0, Math.PI / 2));
    b.add('metal', new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12), mat(-19.95, D + 6.1, 0, Math.PI / 2));

    // --- Konteynerler (oluklu yan yüzler)
    const container = (cx: number, cz: number, key: string) => {
      b.add(key, new RoundedBoxGeometry(6.0, 2.5, 2.4, 3, 0.12), mat(cx, D + 1.25, cz));
      for (let i = 0; i < 11; i++) {
        const x = cx - 2.5 + i * 0.5;
        for (const s of [-1, 1]) b.add(key, new RoundedBoxGeometry(0.22, 2.2, 0.1, 2, 0.04), mat(x, D + 1.25, cz + s * 1.2));
      }
      b.add('dark', new RoundedBoxGeometry(0.08, 2.3, 2.2, 2, 0.03), mat(cx - 3.0, D + 1.25, cz));
    };
    container(-7.8, -2.55, 'blue');
    container(-14.2, -2.55, 'red');
    // --- Boru istifi (sancak)
    const pipe = new THREE.CylinderGeometry(0.32, 0.32, 8.5, 16, 1, false);
    const pipes: [number, number][] = [
      [-1.05, 0], [-0.35, 0], [0.35, 0], [1.05, 0],
      [-0.7, 0.6], [0, 0.6], [0.7, 0.6],
      [-0.35, 1.2], [0.35, 1.2],
    ];
    for (const [dz, dy] of pipes) {
      b.add('green', pipe.clone(), mat(-12.0, D + 0.34 + dy, 2.5 + dz, 0, 0, Math.PI / 2));
      b.add('dark', new THREE.CircleGeometry(0.22, 12), mat(-16.26, D + 0.34 + dy, 2.5 + dz, 0, -Math.PI / 2));
    }
    pipe.dispose();
    for (const x of [-15, -9]) b.add('dark', new RoundedBoxGeometry(0.4, 0.3, 3.0, 2, 0.08), mat(x, D + 0.12, 2.5));
    // Babalar (bollard) borda boyunca
    const bitt = lathe([[0, 0], [0.26, 0], [0.22, 0.1], [0.2, 0.5], [0.28, 0.55], [0.28, 0.62], [0, 0.62]], 14);
    for (const x of [-17.5, -4]) {
      for (const s of [-1, 1]) {
        const z = s * (widthAt(x, D) - 0.75);
        b.add('dark', bitt.clone(), mat(x - 0.35, D, z));
        b.add('dark', bitt.clone(), mat(x + 0.35, D, z));
      }
    }
    bitt.dispose();
    // Güverte projektörü T1 kıç yüzünde
    for (const z of [-3.4, 3.4]) {
      b.add('dark', new RoundedBoxGeometry(0.35, 0.3, 0.45, 2, 0.08), mat(1.85, 4.2, z));
      b.add('lampWhite', new THREE.CircleGeometry(0.12, 12), mat(1.66, 4.2, z, 0, -Math.PI / 2));
    }
  }

  private buildForecastle(b: MeshBucket): void {
    const D = FWD_DECK;
    // Irgat (windlass): iki kampana + gövde
    b.add('green', new RoundedBoxGeometry(1.4, 0.8, 1.2, 3, 0.2), mat(15.6, D + 0.4, 0));
    for (const s of [-1, 1]) {
      b.add('dark', lathe([[0, -0.4], [0.55, -0.4], [0.55, -0.32], [0.38, -0.25], [0.38, 0.25], [0.55, 0.32], [0.55, 0.4], [0, 0.4]], 20), mat(15.6, D + 0.7, s * 1.15, Math.PI / 2));
      b.add('dark', rod(new THREE.Vector3(15.9, D + 0.55, s * 1.15), new THREE.Vector3(18.3, D + 0.1, s * 1.0), 0.1, 6));
    }
    const bitt = lathe([[0, 0], [0.24, 0], [0.2, 0.1], [0.18, 0.45], [0.26, 0.5], [0.26, 0.56], [0, 0.56]], 14);
    for (const s of [-1, 1]) {
      b.add('dark', bitt.clone(), mat(14.0, D, s * 2.6));
      b.add('dark', bitt.clone(), mat(14.6, D, s * 2.5));
    }
    bitt.dispose();
    // Halat rulosu
    for (const s of [-1, 1]) b.add('yellow', new THREE.TorusGeometry(0.35, 0.16, 8, 20), mat(13.9, D + 0.16, s * 1.4, Math.PI / 2));
    // Lombozlar (gövde yanında)
    for (let x = 3.2; x <= 8.0; x += 1.2) {
      for (const s of [-1, 1]) {
        const z = s * (widthAt(x, 3.0) + 0.02);
        b.add('glass', new THREE.CircleGeometry(0.2, 16), mat(rakeX(x, 3.0), 3.0, z, 0, s > 0 ? 0 : Math.PI));
        b.add('white', new THREE.TorusGeometry(0.22, 0.05, 6, 18), mat(rakeX(x, 3.0), 3.0, z, 0, s > 0 ? 0 : Math.PI));
      }
    }
  }

  private buildLights(b: MeshBucket): void {
    const glowPts: number[] = [];
    const glowCol: number[] = [];
    const lamp = (key: 'lampRed' | 'lampGreen' | 'lampWhite', x: number, y: number, z: number, r = 0.13) => {
      b.add(key, new THREE.SphereGeometry(r, 10, 8), mat(x, y, z));
      const c = new THREE.Color(key === 'lampRed' ? '#ff4a3a' : key === 'lampGreen' ? '#3dff86' : '#fff1c9');
      glowPts.push(x, y, z);
      glowCol.push(c.r, c.g, c.b);
    };
    // Borda fenerleri (köprü kanatları)
    lamp('lampRed', 12.0, 12.55, -4.95);
    lamp('lampGreen', 12.0, 12.55, 4.95);
    b.add('dark', new RoundedBoxGeometry(0.5, 0.4, 0.15, 2, 0.05), mat(12.0, 12.55, -4.82));
    b.add('dark', new RoundedBoxGeometry(0.5, 0.4, 0.15, 2, 0.05), mat(12.0, 12.55, 4.82));
    // Manevra kısıtlı (DP) işareti: kırmızı-beyaz-kırmızı
    lamp('lampRed', 9.95, 19.1, 0, 0.12);
    lamp('lampWhite', 9.95, 18.6, 0, 0.12);
    lamp('lampRed', 9.95, 18.1, 0, 0.12);
    // Silyon (pruva direği) ve pupa feneri
    lamp('lampWhite', 18.0, FWD_DECK + 4.55, 0, 0.14);
    lamp('lampWhite', -HL - 0.08, 2.15, 0, 0.12);
    // A-çerçeve ve vinç çalışma ışıkları
    lamp('lampWhite', -20.2, AFT_DECK + 6.45, -1.0, 0.1);
    lamp('lampWhite', -20.2, AFT_DECK + 6.45, 1.0, 0.1);
    for (const z of [-3.4, 3.4]) {
      glowPts.push(1.6, 4.2, z);
      glowCol.push(1.0, 0.86, 0.6);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(glowPts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(glowCol, 3));
    this.glow = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 2.4,
        map: glowTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    this.glow.renderOrder = 5;
    this.body.add(this.glow);
  }

  private buildHook(materials: Record<string, THREE.Material>): void {
    const bk = new MeshBucket();
    const len = 5.5;
    bk.add('dark', new THREE.CylinderGeometry(0.03, 0.03, len, 4), mat(0, -len / 2, 0));
    bk.add('yellow', new RoundedBoxGeometry(0.55, 0.7, 0.4, 2, 0.12), mat(0, -len - 0.3, 0));
    bk.add('dark', new THREE.TorusGeometry(0.2, 0.06, 6, 14, Math.PI * 1.4), mat(0, -len - 0.85, 0, 0, 0, Math.PI * 0.8));
    for (const m of bk.build(materials)) this.hook.add(m);
    this.body.add(this.hook);
  }

  private buildDecals(): void {
    const decalMat = (t: THREE.Texture) =>
      new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        alphaTest: 0.3,
        roughness: 0.5,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    // Bordaya uyan isim şeridi (gövde eğrisini takip eder)
    const name = decalMat(nameTexture(['CAPTAIN YAMUK']));
    for (const side of [-1, 1]) {
      const xa = 10.0;
      const xb = 17.0;
      const ya = 2.55;
      const yb = 3.75;
      const NX = 28;
      const NY = 3;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= NX; i++) {
        const x = xa + ((xb - xa) * i) / NX;
        for (let j = 0; j <= NY; j++) {
          const y = ya + ((yb - ya) * j) / NY;
          pos.push(rakeX(x, y), y, side * (widthAt(x, y) + 0.03));
          uv.push(side > 0 ? i / NX : 1 - i / NX, j / NY);
        }
      }
      for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NY; j++) {
          const a = i * (NY + 1) + j;
          const c = a + NY + 1;
          idx.push(a, c, a + 1, a + 1, c, c + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, name);
      m.receiveShadow = true;
      this.body.add(m);
    }
    // Ayna kıç yazısı
    const stern = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), decalMat(nameTexture(['CAPTAIN YAMUK', 'İSTANBUL'])));
    stern.rotation.y = -Math.PI / 2;
    stern.position.set(-HL - 0.03, 1.05, 0);
    stern.receiveShadow = true;
    this.body.add(stern);
  }

  private buildFlag(): void {
    const poleX = -19.75;
    const poleZ = 1.7;
    const top = AFT_DECK + 4.6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, top - AFT_DECK, 6), new THREE.MeshStandardMaterial({ color: PALETTE.white, roughness: 0.5 }));
    pole.position.set(poleX, (top + AFT_DECK) / 2, poleZ);
    this.body.add(pole);
    const g = new THREE.PlaneGeometry(1.5, 1.0, 12, 6);
    g.translate(-0.75, 0, 0); // direk +x kenarında
    this.flagBase = Float32Array.from(g.attributes.position.array);
    this.flag = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.position.set(poleX - 0.03, top - 0.5, poleZ);
    this.body.add(this.flag);
  }

  // ------------------------------------------------------------------ animasyon
  /** Dalgaya göre yumuşak salınım, radarlar, kanca ve bayrak. */
  update(dt: number, t: number, sea: Sea): void {
    const p = this.group.position;
    const yaw = this.group.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const at = (lx: number, lz: number) => sea.heightAt(p.x + lx * c + lz * s, p.z - lx * s + lz * c, t);
    const bow = at(HL * 0.7, 0);
    const stern = at(-HL * 0.7, 0);
    const port = at(0, -HB);
    const stbd = at(0, HB);
    const mid = (bow + stern + port + stbd) / 4;
    // Büyük gemi: dalgayı sönümleyerek takip eder
    const k = 1 - Math.exp(-dt * 1.6);
    this.heave += (mid * 0.6 - this.heave) * k;
    this.pitch += (Math.atan2(bow - stern, HL * 1.4) * 0.5 - this.pitch) * k;
    this.roll += (Math.atan2(stbd - port, HB * 2) * 0.35 + Math.sin(t * 0.45) * 0.012 - this.roll) * k;
    this.body.position.y = this.heave;
    this.body.rotation.set(this.roll, 0, this.pitch, 'XZY');

    this.radarA.rotation.y = t * 2.2;
    this.radarB.rotation.y = -t * 3.1 + 1.0;
    this.hook.rotation.set(Math.sin(t * 0.9) * 0.05 - this.roll * 0.6, 0, Math.sin(t * 0.7 + 1) * 0.04 - this.pitch * 0.6);

    // Bayrak dalgalanması (varsayılan: rüzgâr baştan → bayrak kıça doğru)
    let dy = this.flagTargetYaw - this.flagYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.flagYaw += dy * (1 - Math.exp(-dt * 2.5));
    this.flag.rotation.y = this.flagYaw;
    const fs = this.flagStrength;
    const pos = this.flag.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const base = this.flagBase;
    for (let i = 0; i < arr.length; i += 3) {
      const u = -base[i]; // direkten uzaklık
      const w = Math.sin(u * 4.2 - t * 7.0 * fs + base[i + 1] * 1.3) * 0.12 * u * fs + Math.sin(u * 2.3 - t * 4.1 * fs) * 0.05 * u;
      arr[i + 2] = w;
      arr[i + 1] = base[i + 1] - (u * u * 0.05) / fs;
    }
    pos.needsUpdate = true;
    this.flag.geometry.computeVertexNormals();

    (this.glow.material as THREE.PointsMaterial).opacity = 0.85 + Math.sin(t * 2.3) * 0.08;
  }
}

/** Kapalı noktalar listesinden koşulu sağlayan tek bitişik parçayı açık yol olarak döndürür. */
function openPath(points: THREE.Vector3[], pred: (p: THREE.Vector3) => boolean): THREE.Vector3[] {
  const n = points.length;
  const start = points.findIndex((p) => !pred(p));
  if (start < 0) return points;
  const out: THREE.Vector3[] = [];
  for (let i = 1; i <= n; i++) {
    const p = points[(start + i) % n];
    if (pred(p)) out.push(p);
    else if (out.length) break;
  }
  return out;
}
