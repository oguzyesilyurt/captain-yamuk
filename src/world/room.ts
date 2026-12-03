import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  certificateTexture,
  chartTexture,
  clothTexture,
  lighthouseTexture,
  paintingTexture,
  photoTexture,
  radarScreenTexture,
  rugTexture,
  runnerTexture,
  screenTexture,
  tvTexture,
  viewTexture,
} from './cabinTextures';
import { MeshBucket, creased, mat, rod, roundedRect, slab } from './geo';

/*
 * Gemi içi odalar için ortak kabuk: oyuncak maket (diorama) tarzı, tavansız.
 * Kameraya bakan duvarlar, üzerlerindeki süslerle aynı hiyerarşide gizlenir.
 * Oda merkezi (0,0,0), zemin y = 0; kuzey -z, batı -x.
 */

export const T = 0.24; // dışarı doğru uzanan kapalı duvar kalınlığı

/** İnce kaplama yüzeyleri için fiziksel açıklığa ek derinlik tamponu payı. */
export const SURFACE_OFFSET = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };

export type Collider = { kind: 'box'; x0: number; x1: number; z0: number; z1: number } | { kind: 'circle'; x: number; z: number; r: number };
export type Side = 'n' | 's' | 'w' | 'e';
/** [x0, y0, x1, y1] duvar yerelinde; y0 ≤ 0 olan boşluk kapıdır (çentik). */
export type Hole = [number, number, number, number];

type MatFactory = () => THREE.Material;
const std = (color: string, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): MatFactory => () =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const mapped = (make: () => THREE.Texture, roughness = 0.75, extra: THREE.MeshStandardMaterialParameters = {}): MatFactory => () =>
  new THREE.MeshStandardMaterial({ map: make(), roughness, ...extra });
const basic = (make: () => THREE.Texture): MatFactory => () => new THREE.MeshBasicMaterial({ map: make() });

export const MATS: Record<string, MatFactory> = {
  paint: std('#f0e4cf', 0.92),
  paintAlt: std('#dfe9ec', 0.92),
  paintBlue: std('#cfe0ea', 0.92),
  paintGreen: std('#d9e6d2', 0.92),
  paintPeach: std('#f3dcc8', 0.92),
  wood: std('#a46f48', 0.55),
  woodLight: std('#c99a6b', 0.55),
  woodDark: std('#6b4430', 0.6),
  trim: std('#fbf6ee', 0.5),
  cap: std('#5a3c2b', 0.75),
  base: std('#3e2c24', 0.8),
  white: std('#f6f3ec', 0.5),
  sheet: std('#f4efe6', 0.9),
  duvet: std('#3f6ea3', 0.85),
  navy: std('#22345a', 0.65),
  red: std('#d4533b', 0.6),
  orange: std('#ef7b2e', 0.55),
  yellow: std('#f2c14e', 0.6),
  teal: std('#3e8f8a', 0.6),
  green: std('#5c8f4a', 0.65),
  purple: std('#7a5a9a', 0.65),
  metal: std('#9aa6ad', 0.35, 0.6),
  steel: std('#c3ccd1', 0.3, 0.7),
  dark: std('#2a2c33', 0.45),
  console: std('#3b4552', 0.5),
  gold: std('#e8b64a', 0.3, 0.65),
  silver: std('#d3dadf', 0.22, 0.7),
  bronze: std('#c07a45', 0.35, 0.55),
  plaque: std('#7d838b', 0.7),
  leaf: std('#4f9a5e', 0.7),
  leafDark: std('#3a7a4b', 0.75),
  pot: std('#c96f4a', 0.7),
  sofa: std('#c96a4a', 0.9),
  cushion: std('#f0c070', 0.9),
  fabric: std('#c8553d', 0.85, 0, { side: THREE.DoubleSide }),
  shade: std('#f6e2b8', 0.8, 0, { emissive: new THREE.Color('#ffcf80'), emissiveIntensity: 0.55 }),
  glass: std('#cfeaf5', 0.08, 0.1, { transparent: true, opacity: 0.55 }),
  tea: std('#a8361e', 0.2, 0, { transparent: true, opacity: 0.85 }),
  rug: mapped(rugTexture, 0.95, { alphaTest: 0.5, ...SURFACE_OFFSET }),
  runner: mapped(runnerTexture, 0.95, SURFACE_OFFSET),
  painting: mapped(paintingTexture, 0.7),
  lighthouse: mapped(lighthouseTexture, 0.7),
  chart: mapped(chartTexture, 0.8),
  cloth1: mapped(() => clothTexture('#d4453a'), 0.9, { side: THREE.DoubleSide, ...SURFACE_OFFSET }),
  cloth2: mapped(() => clothTexture('#3b6fb0'), 0.9, { side: THREE.DoubleSide, ...SURFACE_OFFSET }),
  cloth3: mapped(() => clothTexture('#3e8f6a'), 0.9, { side: THREE.DoubleSide, ...SURFACE_OFFSET }),
  cert1: mapped(() => certificateTexture('DP SERTİFİKASI', 'Dinamik Konumlandırma'), 0.8),
  cert2: mapped(() => certificateTexture('USTA GEMİCİ', 'Düzlük Bakanlığı onaylı'), 0.8),
  photo1: mapped(() => photoTexture(1), 0.6),
  photo2: mapped(() => photoTexture(2), 0.6),
  photo3: mapped(() => photoTexture(3), 0.6),
  screen: basic(screenTexture),
  radarScreen: basic(radarScreenTexture),
  tv: basic(tvTexture),
  view: basic(() => {
    const t = viewTexture();
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }),
  bulb: () => new THREE.MeshBasicMaterial({ color: '#ffe6b0' }),
};

/** Talep edildikçe materyal oluşturan önbellek (her duvar kendi örneğine sahip). */
export class MatSet {
  readonly map: Record<string, THREE.Material> = {};
  get(key: string): THREE.Material {
    return (this.map[key] ??= MATS[key]());
  }
  set(key: string, m: THREE.Material): void {
    this.map[key] = m;
  }
  /** MeshBucket.build için: istenen anahtar ilk erişimde oluşturulur */
  all(): Record<string, THREE.Material> {
    return new Proxy(this.map, { get: (_t, k: string) => this.get(k) });
  }
}

interface FadeWall {
  group: THREE.Group;
  decor: THREE.Group;
  cutaway: boolean;
  nx: number;
  nz: number;
  opacity: number;
}

export const rbox = (w: number, h: number, d: number, r = 0.04, seg = 3) =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface RoomSpec {
  /** iç yarı genişlik (x) ve yarı derinlik (z) */
  w: number;
  d: number;
  h?: number;
  /** zemin dokusu üreticisi; 1 tekrar ≈ 2 m */
  floor: () => THREE.Texture;
  floorRough?: number;
}

export class Room {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  /** Açık hava (güverte): tavan yok, sarkıt lamba asılmaz */
  outdoor = false;
  readonly w: number;
  readonly d: number;
  readonly h: number;
  protected shared = new MatSet();
  private walls: FadeWall[] = [];
  private shadows = false;
  private views: { mesh: THREE.Object3D; y: number; phase: number }[] = [];

  constructor(spec: RoomSpec) {
    this.w = spec.w;
    this.d = spec.d;
    this.h = spec.h ?? 2.5;
    const floorTex = spec.floor();
    floorTex.repeat.set(this.w, this.d);
    this.shared.set('floor', new THREE.MeshStandardMaterial({ map: floorTex, roughness: spec.floorRough ?? 0.62, ...SURFACE_OFFSET }));
    this.buildBase();
  }

  /** Yerel duvar koordinatını (x boyunca, z oda içine) dünyaya çevirir. */
  toWorld(side: Side, x: number, z = 0): { x: number; z: number } {
    const { w, d } = this;
    if (side === 'n') return { x, z: -d + z };
    if (side === 's') return { x: -x, z: d - z };
    if (side === 'w') return { x: -w + z, z: -x };
    return { x: w - z, z: x };
  }

  private buildBase(): void {
    const { w, d } = this;
    const b = new MeshBucket();
    // Ana kaidenin üstü -0.06, ahşap kaplamanın altı -0.06: aynı düzlemde
    // iki üst yüzey bırakma (kamera dönerken görülen tarak/parazit deseni).
    b.add('base', slab(roundedRect(2 * (w + T) + 0.7, 2 * (d + T) + 0.7, 0.35), -0.56, 0.5, 0.14, 10));
    b.add('woodDark', slab(roundedRect(2 * (w + T) + 0.36, 2 * (d + T) + 0.36, 0.22), -0.06, 0.06, 0.03, 10));
    for (const m of b.build(this.shared.all())) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.noReceiveShadow = true; // maket kaidesinde eğik gölge çizgileri oluşmasın
      this.group.add(m);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * w, 2 * d), this.shared.get('floor'));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.008;
    floor.receiveShadow = true;
    this.group.add(floor);
  }

  // ---------------------------------------------------------------- duvarlar
  protected addWall(side: Side, holes: Hole[], decor: (g: THREE.Group, m: MatSet) => void, paint = 'paint', wainscot = 'wood'): THREE.Group {
    const { w, d, h: H } = this;
    const len = side === 'n' || side === 's' ? 2 * w + 2 * T : 2 * d;
    const place: Record<Side, [number, number, number, number, number]> = {
      n: [0, -d, 0, 0, -1],
      s: [0, d, Math.PI, 0, 1],
      w: [-w, 0, Math.PI / 2, -1, 0],
      e: [w, 0, -Math.PI / 2, 1, 0],
    };
    const [x, z, ry, nx, nz] = place[side];
    const g = new THREE.Group();
    g.name = `wall-${side}`;
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const m = new MatSet();
    const b = new MeshBucket();

    // dış hat; zemine değen boşluklar çentik, diğerleri delik
    const doors = holes.filter((hh) => hh[1] <= 0).sort((a, c) => a[0] - c[0]);
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0);
    for (const [x0, , x1, y1] of doors) {
      const r = 0.12;
      s.lineTo(x0, 0);
      s.lineTo(x0, y1 - r);
      s.absarc(x0 + r, y1 - r, r, Math.PI, Math.PI / 2, true);
      s.absarc(x1 - r, y1 - r, r, Math.PI / 2, 0, true);
      s.lineTo(x1, 0);
    }
    s.lineTo(len / 2, 0);
    s.lineTo(len / 2, H);
    s.lineTo(-len / 2, H);
    s.closePath();
    for (const [x0, y0, x1, y1] of holes) {
      if (y0 <= 0) continue;
      const p = new THREE.Path();
      const r = 0.12;
      p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
      p.absarc(x1 - r, y0 + r, r, Math.PI * 1.5, Math.PI * 2, false);
      p.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
      p.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
      s.holes.push(p);
    }
    const wallGeo = new THREE.ExtrudeGeometry(s, { depth: T - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelOffset: -0.02, bevelSegments: 2, curveSegments: 8 });
    wallGeo.translate(0, 0, -T + 0.02);
    b.add(paint, creased(wallGeo, 0.5));
    b.add('cap', rbox(len, 0.07, T + 0.05, 0.03), mat(0, H + 0.02, -T / 2));
    // lambri + pervaz + süpürgelik (kapı boşluklarında kesilir)
    const segs: [number, number][] = [];
    let from = -len / 2;
    for (const [x0, , x1] of doors) {
      segs.push([from, x0 - 0.1]);
      from = x1 + 0.1;
    }
    segs.push([from, len / 2]);
    for (const [a, c] of segs) {
      const l = c - a;
      if (l < 0.1) continue;
      const cx = (a + c) / 2;
      b.add(wainscot, rbox(l, 0.86, 0.035, 0.015), mat(cx, 0.45, 0.018));
      b.add('trim', rbox(l, 0.05, 0.06, 0.02), mat(cx, 0.9, 0.03));
      b.add('trim', rbox(l, 0.1, 0.04, 0.015), mat(cx, 0.05, 0.02));
      const n = Math.max(1, Math.round(l / 0.9));
      for (let i = 1; i < n; i++) b.add('woodDark', rbox(0.025, 0.74, 0.012, 0.006), mat(a + (l * i) / n, 0.47, 0.04));
    }
    const ornaments = new THREE.Group();
    ornaments.name = `wall-decor-${side}`;
    g.add(ornaments);
    decor(ornaments, m);
    for (const mesh of b.build(m.all())) g.add(mesh);
    this.group.add(g);
    this.walls.push({ group: g, decor: ornaments, cutaway: false, nx, nz, opacity: 1 });
    return g;
  }

  /** Kapı boşluğu (duvar yereli, merkez cx). */
  static doorHole(cx: number): Hole {
    return [cx - 0.45, -0.01, cx + 0.45, 2.1];
  }

  /** Etkileşimde dışarı açılan kapı + kasa + lombar. */
  protected door(g: THREE.Group, m: MatSet, cx: number, _open = 0.5): void {
    const hinge = new THREE.Group();
    hinge.position.set(cx - 0.43, 0, -T);
    hinge.rotation.y = 0;
    hinge.name = 'interactive-door';
    hinge.userData.targetOpen = 0;
    g.add(hinge);
    const b = new MeshBucket();
    b.add('wood', rbox(0.86, 2.06, 0.06, 0.03), mat(0.43, 1.04, -0.03));
    b.add('trim', new THREE.TorusGeometry(0.13, 0.025, 8, 24), mat(0.43, 1.5, 0.0));
    b.add('gold', new THREE.SphereGeometry(0.035, 10, 8), mat(0.76, 1.0, 0.03));
    b.add('gold', new THREE.SphereGeometry(0.035, 10, 8), mat(0.76, 1.0, -0.09));
    for (const mesh of b.build(m.all())) hinge.add(mesh);
    const porthole = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), m.get('view'));
    porthole.position.set(0.43, 1.5, 0.002);
    hinge.add(porthole);
    const fb = new MeshBucket();
    fb.add('trim', rbox(0.08, 2.16, 0.07, 0.025), mat(cx - 0.49, 1.08, 0.02));
    fb.add('trim', rbox(0.08, 2.16, 0.07, 0.025), mat(cx + 0.49, 1.08, 0.02));
    fb.add('trim', rbox(1.06, 0.08, 0.07, 0.025), mat(cx, 2.14, 0.02));
    for (const mesh of fb.build(m.all())) g.add(mesh);
  }

  /** Pencere: çerçeve, kayıt, pervaz, dışarıda yalpalayan deniz manzarası, isteğe bağlı perde. */
  protected window(g: THREE.Group, m: MatSet, cx: number, cy: number, w: number, h: number, curtains = true): void {
    const b = new MeshBucket();
    const outer = roundedRect(w + 0.2, h + 0.2, 0.2);
    outer.holes.push(new THREE.Path(roundedRect(w, h, 0.12).getPoints(12)));
    const fr = new THREE.ExtrudeGeometry(outer, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    b.add('trim', creased(fr, 0.5), mat(cx, cy, 0.0));
    b.add('trim', rbox(0.04, h, 0.04, 0.015), mat(cx, cy, -T / 2));
    b.add('trim', rbox(w, 0.04, 0.04, 0.015), mat(cx, cy + h * 0.13, -T / 2));
    b.add('wood', rbox(w + 0.35, 0.05, 0.22, 0.02), mat(cx, cy - h / 2 - 0.03, 0.06));
    for (const mesh of b.build(m.all())) g.add(mesh);
    const view = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.7, h + 0.75), m.get('view'));
    view.position.set(cx, cy, -T - 0.08);
    g.add(view);
    this.views.push({ mesh: view, y: cy, phase: this.views.length * 0.7 });
    if (!curtains) return;
    for (const sx of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(0.42, h + 0.4, 12, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.42) * Math.PI * 3.2) * 0.035 + 0.04);
      geo.computeVertexNormals();
      const c = new THREE.Mesh(geo, m.get('fabric'));
      c.position.set(cx + sx * (w / 2 + 0.17), cy - 0.05, 0.06);
      c.castShadow = true;
      g.add(c);
    }
    g.add(new THREE.Mesh(rod(V(cx - w / 2 - 0.45, cy + h / 2 + 0.2, 0.08), V(cx + w / 2 + 0.45, cy + h / 2 + 0.2, 0.08), 0.018), m.get('gold')));
  }

  protected box(x0: number, x1: number, z0: number, z1: number): void {
    this.colliders.push({ kind: 'box', x0, x1, z0, z1 });
  }

  protected circle(x: number, z: number, r: number): void {
    this.colliders.push({ kind: 'circle', x, z, r });
  }

  /** Kova içeriğini paylaşılan materyallerle odaya ekler. */
  protected flush(b: MeshBucket, parent: THREE.Object3D = this.group): void {
    for (const mesh of b.build(this.shared.all())) parent.add(mesh);
  }

  get sharedMats(): MatSet {
    return this.shared;
  }

  // ---------------------------------------------------------------- çerçeve
  /** camX/camZ: hedeften kameraya yatay yön (birim). */
  update(dt: number, t: number, camX: number, camZ: number): void {
    this.group.traverse((o) => {
      if (o.name === 'interactive-door') o.rotation.y += (o.userData.targetOpen - o.rotation.y) * (1 - Math.exp(-dt * 9));
    });
    for (const w of this.walls) {
      const facing = w.nx * camX + w.nz * camZ;
      // Eşik çevresindeki küçük kamera hareketleri görünürlüğü titreştirmesin.
      const cutaway = facing > (w.cutaway ? 0.12 : 0.24);
      if (w.cutaway === cutaway) continue;
      w.cutaway = cutaway;
      // Çok katmanlı lambri/duvarı alpha-blend etmek kaide üzerinde parazit üretir.
      // Bütün duvarı kes: yüzeyler, dekor ve gölgeleri birlikte devreden çıkar.
      w.group.visible = w.decor.visible = !cutaway;
      w.opacity = cutaway ? 0 : 1;
      this.wallShadows(w, !cutaway);
    }
    // pencereden görünen ufuk geminin yalpasıyla eğilir (yamuk!)
    for (const v of this.views) {
      v.mesh.rotation.z = Math.sin(t * 0.55 + v.phase) * 0.045 + Math.sin(t * 0.21) * 0.02;
      v.mesh.position.y = v.y + Math.sin(t * 0.4) * 0.03;
    }
    this.tick(dt, t);
  }

  /** Oda özel animasyonları */
  protected tick(_dt: number, _t: number): void {}

  /** Kapı kanatları duvarın dekor grubunda kalır; kesitte birlikte gizlenir. */
  openDoor(x: number, z: number): void {
    let nearest: THREE.Object3D | undefined;
    let distance = Infinity;
    this.group.updateMatrixWorld(true);
    this.group.traverse((o) => {
      if (o.name !== 'interactive-door') return;
      const p = o.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < distance) { distance = d; nearest = o; }
    });
    if (nearest && distance < 1.8) nearest.userData.targetOpen = 1.45;
  }

  floorHeight(_x: number, _z: number): number { return 0; }

  get wallOpacities(): number[] {
    return this.walls.map((w) => w.opacity);
  }

  private wallShadows(wall: FadeWall, solid: boolean): void {
    wall.group.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      o.castShadow = this.shadows && solid && o.name !== 'cap';
      o.receiveShadow = this.shadows && solid;
    });
  }

  setShadows(on: boolean): void {
    this.shadows = on;
    const ws = new THREE.Vector3();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = on && !o.userData.noReceiveShadow;
      // Küçük dekor (kalem, kupa, düğme...) gölge geçişinde ayrı çizim maliyeti: gölgesi neredeyse görünmez.
      const r = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      m.getWorldScale(ws);
      if (r && r.radius * Math.max(ws.x, ws.y, ws.z) < 0.2) m.castShadow = false;
    });
    for (const wall of this.walls) this.wallShadows(wall, !wall.cutaway && wall.opacity > 0.985);
  }
}
