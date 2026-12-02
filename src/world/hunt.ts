import * as THREE from 'three';
import { Cabin } from './cabin';
import { carpetTexture, floorTexture, shipFloorTexture, signTexture, tileTexture } from './cabinTextures';
import { MeshBucket, lathe, mat, rod } from './geo';
import { Room, V, rbox, type MatSet, type Side } from './room';

/*
 * Yamukluk Avı alanları ve düzeltilebilir (yamuk) nesneler.
 * Her nesne bir `set(açı)` ile döndürülür; açı 0 = kusursuz hizalı.
 */

export type RoomId = 'corridor' | 'cabin' | 'bridge' | 'mess' | 'lounge' | 'stairs' | 'deck';
export type ItemKind = 'painting' | 'tablecloth' | 'chair' | 'tv' | 'books' | 'photo' | 'rug' | 'glasses';

export const ITEM_NAMES: Record<ItemKind, string> = {
  painting: 'Tablo',
  tablecloth: 'Masa örtüsü',
  chair: 'Sandalye',
  tv: 'Televizyon',
  books: 'Kitaplar',
  photo: 'Fotoğraf çerçevesi',
  rug: 'Halı',
  glasses: 'Çay bardakları',
};

export interface HuntItem {
  /** Kalıcı anahtar: oda/nesne */
  key: string;
  kind: ItemKind;
  name: string;
  /** Radar işareti ve kamera bakışı için merkez */
  center: THREE.Object3D;
  /** Açıyı (radyan) uygular */
  set(a: number): void;
  /** Etkileşim noktası (dünya) ve yarıçapı */
  x: number;
  z: number;
  r: number;
  /** En fazla yamukluk (derece) */
  maxDeg: number;
}

export interface DoorSpot {
  to: RoomId;
  x: number;
  z: number;
  label: string;
}

export interface Spawn {
  x: number;
  z: number;
  yaw: number;
}

export interface HuntArea {
  id: RoomId;
  title: string;
  room: Room;
  items: HuntItem[];
  doors: DoorSpot[];
  spawn(from: RoomId | null): Spawn;
}

export const ROOM_TITLES: Record<RoomId, string> = {
  corridor: 'Koridor',
  cabin: 'Kaptan Kabini',
  bridge: 'Köprüüstü',
  mess: 'Yemek Salonu',
  lounge: 'Dinlenme Alanı',
  stairs: 'Merdiven Holü',
  deck: 'Açık Güverte',
};

// ================================================================ nesne üreticileri

const add = (b: MeshBucket, M: THREE.Matrix4, key: string, geo: THREE.BufferGeometry, local: THREE.Matrix4 = new THREE.Matrix4()) =>
  b.add(key, geo, M.clone().multiply(local));

function build(b: MeshBucket, m: MatSet, parent: THREE.Object3D): void {
  for (const mesh of b.build(m.all())) parent.add(mesh);
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

/** Duvar tablosu: çivi menteşe, alt tarafta çerçeve. Eksen: duvar normali (z). */
export function makePainting(m: MatSet, tex: string, w: number, h: number, frame = 'gold'): { pivot: THREE.Group; center: THREE.Object3D } {
  const pivot = new THREE.Group();
  const b = new MeshBucket();
  const cy = -0.12 - h / 2;
  const outer = new THREE.Shape();
  const r = 0.05;
  outer.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  outer.absarc(w / 2 - r, -h / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false);
  outer.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  outer.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  const inner = new THREE.Path();
  inner.moveTo(-w / 2 + 0.06, -h / 2 + 0.06);
  inner.lineTo(w / 2 - 0.06, -h / 2 + 0.06);
  inner.lineTo(w / 2 - 0.06, h / 2 - 0.06);
  inner.lineTo(-w / 2 + 0.06, h / 2 - 0.06);
  outer.holes.push(inner);
  b.add(frame, new THREE.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), mat(0, cy, 0.01));
  b.add('metal', new THREE.SphereGeometry(0.018, 10, 8));
  for (const sx of [-1, 1]) b.add('dark', rod(V(0, 0, 0.01), V(sx * w * 0.34, -0.13, 0.02), 0.005, 4));
  build(b, m, pivot);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 0.1), m.get(tex));
  canvas.position.set(0, cy, 0.018);
  pivot.add(canvas);
  return { pivot, center: anchor(pivot, 0, cy, 0.05) };
}

/** Duvar televizyonu (ekran "Yamuk Haber"). Eksen: z. */
function makeTV(m: MatSet): { pivot: THREE.Group; center: THREE.Object3D } {
  const pivot = new THREE.Group();
  const b = new MeshBucket();
  b.add('dark', rbox(1.0, 0.6, 0.07, 0.035, 4), mat(0, 0, 0.09));
  b.add('dark', rbox(0.1, 0.03, 0.02, 0.01), mat(0, -0.285, 0.13));
  build(b, m, pivot);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.52), m.get('tv'));
  scr.position.set(0, 0.01, 0.133);
  pivot.add(scr);
  return { pivot, center: anchor(pivot, 0, 0, 0.1) };
}

const BOOK_COLORS = ['red', 'navy', 'green', 'yellow', 'teal', 'purple', 'orange', 'woodDark'];

/** Kitap sırası: her kitap kendi tabanından devrilir (domino gibi). */
function makeBooks(m: MatSet, n: number, seed = 0): { group: THREE.Group; center: THREE.Object3D; set(a: number): void } {
  const group = new THREE.Group();
  const books: THREE.Group[] = [];
  const widths: number[] = [];
  let x = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.045 + (((i + seed) * 37) % 5) * 0.006;
    const hh = 0.2 + (((i + seed) * 53) % 7) * 0.012;
    const g = new THREE.Group();
    g.position.set(x + w / 2, 0, 0);
    const b = new MeshBucket();
    b.add(BOOK_COLORS[(i + seed) % BOOK_COLORS.length], rbox(w, hh, 0.17, 0.008, 2), mat(0, hh / 2, 0));
    b.add('gold', rbox(w + 0.002, 0.012, 0.02, 0.003, 1), mat(0, hh * 0.78, 0.08));
    build(b, m, g);
    group.add(g);
    books.push(g);
    widths.push(w);
    x += w + 0.015;
  }
  const center = anchor(group, x / 2, 0.14, 0.05);
  return {
    group,
    center,
    set: (a) => books.forEach((bk, i) => {
      const tilt = a * (1 - i * 0.07);
      bk.rotation.z = tilt;
      // Eğilen kitabın alt köşesi rafın içine batmasın.
      bk.position.y = Math.abs(Math.sin(tilt)) * widths[i] / 2;
    }),
  };
}

/** Yemek/ofis sandalyesi parçaları (yerel: oturan +z'ye bakar). */
function chairParts(b: MeshBucket, M: THREE.Matrix4, captain = false): void {
  if (captain) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(b, M, 'dark', rod(V(0, 0.08, 0), V(Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34), 0.025));
      add(b, M, 'dark', new THREE.SphereGeometry(0.04, 10, 8), mat(Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34));
    }
    add(b, M, 'steel', lathe([[0.045, 0], [0.045, 0.42], [0.03, 0.44], [0, 0.44]], 14), mat(0, 0.06, 0));
    add(b, M, 'navy', rbox(0.62, 0.12, 0.58, 0.06, 4), mat(0, 0.54, 0));
    add(b, M, 'navy', rbox(0.6, 0.78, 0.12, 0.06, 4), mat(0, 0.98, -0.28, -0.12));
    add(b, M, 'navy', rbox(0.34, 0.16, 0.1, 0.05, 4), mat(0, 1.42, -0.33, -0.12));
    for (const s of [-1, 1]) {
      add(b, M, 'dark', rbox(0.07, 0.06, 0.46, 0.03), mat(s * 0.34, 0.76, 0.02));
      add(b, M, 'dark', rbox(0.05, 0.2, 0.05, 0.02), mat(s * 0.34, 0.64, -0.14));
    }
    return;
  }
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) add(b, M, 'woodDark', rbox(0.045, 0.46, 0.045, 0.015), mat(x, 0.23, z));
  add(b, M, 'woodLight', rbox(0.46, 0.06, 0.44, 0.025), mat(0, 0.48, 0));
  add(b, M, 'red', rbox(0.4, 0.045, 0.38, 0.02, 3), mat(0, 0.52, 0.01));
  for (const x of [-0.18, 0.18]) add(b, M, 'woodDark', rbox(0.045, 0.52, 0.045, 0.015), mat(x, 0.76, -0.2));
  add(b, M, 'woodLight', rbox(0.44, 0.15, 0.04, 0.02), mat(0, 0.94, -0.2));
  add(b, M, 'woodLight', rbox(0.36, 0.05, 0.03, 0.012), mat(0, 0.74, -0.2));
}

/** Ayakta duran fotoğraf çerçevesi (yerel: +z'ye bakar). */
function photoParts(b: MeshBucket, m: MatSet, parent: THREE.Object3D, key: string, s = 1): void {
  b.add('gold', rbox(0.2 * s, 0.25 * s, 0.025, 0.012), mat(0, 0.125 * s, 0, -0.18));
  b.add('woodDark', rod(V(0, 0.02, -0.01), V(0, 0.18 * s, -0.08 * s), 0.008));
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.16 * s, 0.2 * s), m.get(key));
  photo.applyMatrix4(mat(0, 0.125 * s, 0.021, -0.18));
  parent.add(photo);
}

/** Türk çay bardakları (ince belli) tepside. */
function glassesParts(b: MeshBucket, parent: THREE.Object3D): void {
  b.add('steel', lathe([[0, 0], [0.33, 0], [0.34, 0.025], [0.32, 0.03], [0, 0.012]], 28), mat(0, 0, 0, 0, 0, 0, 1, 1, 0.42));
  for (let i = 0; i < 4; i++) {
    const x = -0.21 + i * 0.14;
    b.add('white', lathe([[0, 0], [0.05, 0.004], [0.055, 0.012], [0.05, 0.014], [0, 0.008]], 18), mat(x, 0.022, 0));
    b.add('red', new THREE.TorusGeometry(0.045, 0.004, 4, 18), mat(x, 0.036, 0, Math.PI / 2));
    b.add('glass', lathe([[0, 0], [0.022, 0], [0.026, 0.02], [0.018, 0.045], [0.024, 0.075], [0.03, 0.1], [0.027, 0.1], [0.021, 0.075], [0.015, 0.045], [0, 0.02]], 18), mat(x, 0.03, 0));
    b.add('tea', lathe([[0, 0], [0.02, 0.005], [0.016, 0.04], [0.021, 0.07], [0, 0.07]], 14), mat(x, 0.036, 0));
  }
  void parent;
}

/** Sarkan masa örtüsü: açı değiştikçe kenarları masaya göre yeniden dökülür. */
class Tablecloth {
  readonly mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(
    m: MatSet,
    key: string,
    private tw: number,
    private td: number,
  ) {
    const geo = new THREE.PlaneGeometry(tw + 0.42, td + 0.42, 28, 22);
    geo.rotateX(-Math.PI / 2);
    this.base = Float32Array.from(geo.attributes.position.array as Float32Array);
    this.mesh = new THREE.Mesh(geo, m.get(key));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.set(0);
  }
  /** a: örtünün masaya göre dönüşü (radyan) */
  set(a: number): void {
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const hx = this.tw / 2 + 0.012;
    const hz = this.td / 2 + 0.012;
    for (let i = 0; i < p.count; i++) {
      const u = this.base[i * 3];
      const v = this.base[i * 3 + 2];
      // örtü yereli → masa çerçevesi
      const x = u * c + v * s;
      const z = -u * s + v * c;
      const qx = Math.max(-hx, Math.min(hx, x));
      const qz = Math.max(-hz, Math.min(hz, z));
      const dx = x - qx;
      const dz = z - qz;
      const d = Math.hypot(dx, dz);
      let X = x;
      let Y = 0.006;
      let Z = z;
      if (d > 1e-5) {
        const out = Math.min(d, 0.03);
        X = qx + (dx / d) * out;
        Z = qz + (dz / d) * out;
        Y = -(d - out) * 0.98 + 0.006;
        // hafif dalga
        Y += Math.sin(u * 14 + v * 9) * 0.008 * Math.min(1, d * 6);
      }
      p.setXYZ(i, X, Y, Z);
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

// ================================================================ ortak oda

abstract class AreaRoom extends Room {
  readonly items: HuntItem[] = [];
  readonly doors: DoorSpot[] = [];

  protected item(kind: ItemKind, id: string, center: THREE.Object3D, set: (a: number) => void, x: number, z: number, r: number, maxDeg: number): void {
    this.items.push({ key: `${this.areaId}/${id}`, kind, name: ITEM_NAMES[kind], center, set, x, z, r, maxDeg });
  }

  protected abstract get areaId(): RoomId;

  /** Duvar tablosu nesnesi */
  protected wallPainting(side: Side, g: THREE.Group, m: MatSet, id: string, tex: string, lx: number, ny: number, w: number, h: number): void {
    const p = makePainting(m, tex, w, h);
    p.pivot.position.set(lx, ny, 0.03);
    g.add(p.pivot);
    const s = this.toWorld(side, lx, 0.65);
    this.item('painting', id, p.center, (a) => (p.pivot.rotation.z = a), s.x, s.z, 0.95, 22);
  }

  protected wallTV(side: Side, g: THREE.Group, m: MatSet, id: string, lx: number, y: number): void {
    const b = new MeshBucket();
    b.add('dark', rbox(0.22, 0.22, 0.06, 0.02), mat(lx, y, 0.03));
    build(b, m, g);
    const tv = makeTV(m);
    tv.pivot.position.set(lx, y, 0);
    g.add(tv.pivot);
    const s = this.toWorld(side, lx, 0.75);
    this.item('tv', id, tv.center, (a) => (tv.pivot.rotation.z = a), s.x, s.z, 1.0, 15);
  }

  /** Kitaplar: parent'a (yerel +z öne bakan) yerleşir. */
  protected booksOn(parent: THREE.Object3D, m: MatSet, id: string, x: number, y: number, z: number, n: number, wx: number, wz: number, seed = 0): void {
    const bk = makeBooks(m, n, seed);
    bk.group.position.set(x, y, z);
    parent.add(bk.group);
    this.item('books', id, bk.center, bk.set, wx, wz, 0.95, 24);
  }

  protected photoItem(id: string, key: string, x: number, y: number, z: number, ry: number, r = 0.9): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    this.group.add(pivot);
    const b = new MeshBucket();
    photoParts(b, this.shared, pivot, key);
    build(b, this.shared, pivot);
    this.item('photo', id, anchor(pivot, 0, 0.13, 0), (a) => (pivot.rotation.y = ry + a), x, z, r, 30);
  }

  protected chairItem(id: string, x: number, z: number, ry: number, captain = false): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0, z);
    this.group.add(pivot);
    const b = new MeshBucket();
    chairParts(b, new THREE.Matrix4(), captain);
    build(b, this.shared, pivot);
    this.item('chair', id, anchor(pivot, 0, 0.6, 0), (a) => (pivot.rotation.y = ry + a), x, z, captain ? 1.05 : 0.85, 30);
    this.circle(x, z, captain ? 0.4 : 0.26);
  }

  protected rugItem(id: string, key: string, x: number, z: number, w: number, d: number, maxDeg: number): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.02, z);
    this.group.add(pivot);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.shared.get(key));
    rug.rotation.x = -Math.PI / 2;
    rug.receiveShadow = true;
    pivot.add(rug);
    this.item('rug', id, anchor(pivot, 0, 0.05, 0), (a) => (pivot.rotation.y = a), x, z, Math.min(w, d) / 2 + 0.75, maxDeg);
  }

  protected clothItem(id: string, key: string, x: number, y: number, z: number, tw: number, td: number): void {
    const cloth = new Tablecloth(this.shared, key, tw, td);
    cloth.mesh.position.set(x, y, z);
    this.group.add(cloth.mesh);
    this.item('tablecloth', id, anchor(this.group, x, y + 0.05, z), (a) => cloth.set(a), x, z, Math.max(tw, td) / 2 + 0.75, 24);
  }

  protected glassesItem(id: string, x: number, y: number, z: number, ry: number): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    this.group.add(pivot);
    const b = new MeshBucket();
    glassesParts(b, pivot);
    build(b, this.shared, pivot);
    this.item('glasses', id, anchor(pivot, 0, 0.08, 0), (a) => (pivot.rotation.y = ry + a), x, z, 1.0, 28);
  }

  /** Yemek/çay masası (dikdörtgen, yuvarlak köşe) */
  protected table(b: MeshBucket, x: number, z: number, w: number, d: number, h = 0.75): void {
    b.add('wood', rbox(w, 0.05, d, 0.022, 3), mat(x, h - 0.025, z));
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.add('woodDark', lathe([[0.035, 0], [0.025, 0.1], [0.03, h - 0.12], [0.04, h - 0.06], [0, h - 0.05]], 12), mat(x + sx * (w / 2 - 0.1), 0, z + sz * (d / 2 - 0.1)));
  }

  protected plant(b: MeshBucket, x: number, z: number, s = 1): void {
    b.add('pot', lathe([[0, 0], [0.16, 0], [0.2, 0.32], [0.23, 0.34], [0.22, 0.38], [0.18, 0.36], [0, 0.35]].map(([r, y]) => [r * s, y * s] as [number, number]), 22), mat(x, 0, z));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const up = 0.5 + ((i * 37) % 10) / 20;
      const lg = new THREE.SphereGeometry(0.09 * s, 12, 8);
      lg.scale(0.5, 1, 2.2);
      lg.translate(0, 0, 0.18 * s);
      b.add(i % 2 ? 'leaf' : 'leafDark', lg, mat(x, (0.4 + up * 0.35) * s, z, -up + 0.2, a, 0));
    }
    this.circle(x, z, 0.28 * s);
  }

  protected doorSpot(side: Side, lx: number, to: RoomId, label: string): void {
    const s = this.toWorld(side, lx, 0.55);
    this.doors.push({ to, x: s.x, z: s.z, label });
  }

  /** Kapıdan içeri adım: kapının 0.85 m önü, odaya dönük */
  protected spawnAt(side: Side, lx: number): Spawn {
    const s = this.toWorld(side, lx, 0.85);
    const yaw = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side];
    return { x: s.x, z: s.z, yaw };
  }

  protected sign(g: THREE.Group, m: MatSet, key: string, text: string, lx: number, y: number, w = 0.9): void {
    m.set(key, new THREE.MeshStandardMaterial({ map: signTexture(text), roughness: 0.6 }));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.25), m.get(key));
    p.position.set(lx, y, 0.03);
    g.add(p);
  }
}

// ================================================================ koridor (merkez)

const CORRIDOR_DOORS: [RoomId, number, string, string][] = [
  ['cabin', -4.2, 'KABİN', 'Kabine gir'],
  ['stairs', -1.4, 'MERDİVEN', 'Merdiven holüne gir'],
  ['mess', 1.4, 'YEMEK SALONU', 'Yemek salonuna gir'],
  ['lounge', 4.2, 'DİNLENME', 'Dinlenme alanına gir'],
];

class CorridorRoom extends AreaRoom {
  protected get areaId(): RoomId {
    return 'corridor';
  }
  constructor() {
    super({ w: 6, d: 1.5, floor: floorTexture });
    this.addWall(
      'n',
      CORRIDOR_DOORS.map(([, x]) => Room.doorHole(x)),
      (g, m) => {
        for (const [to, x, text, label] of CORRIDOR_DOORS) {
          this.door(g, m, x, 0.35);
          this.sign(g, m, `sign_${to}`, text, x, 2.33);
          this.doorSpot('n', x, to, label);
        }
        this.wallPainting('n', g, m, 'painting1', 'lighthouse', -2.8, 2.08, 0.58, 0.74);
        this.wallPainting('n', g, m, 'painting2', 'painting', 2.8, 2.0, 0.84, 0.6);
        // yangın tüpü
        const b = new MeshBucket();
        b.add('red', lathe([[0, 0], [0.09, 0], [0.1, 0.05], [0.1, 0.48], [0.07, 0.55], [0.03, 0.58], [0, 0.58]], 18), mat(0, 0.32, 0.13));
        b.add('dark', rod(V(0, 0.9, 0.13), V(0.08, 0.95, 0.2), 0.015));
        b.add('metal', rbox(0.26, 0.05, 0.12, 0.02), mat(0, 0.3, 0.07));
        build(b, m, g);
      },
      'paintBlue',
    );
    this.addWall(
      's',
      [-3, 0, 3].map((x): [number, number, number, number] => [x - 0.26, 1.24, x + 0.26, 1.76]),
      (g, m) => [-3, 0, 3].forEach((x) => this.window(g, m, x, 1.5, 0.52, 0.52, false)),
      'paintBlue',
    );
    this.addWall('w', [], () => {}, 'paintBlue');
    this.addWall('e', [], () => {}, 'paintBlue');
    this.rugItem('runner', 'runner', 0, 0.15, 8, 0.9, 7);
    const b = new MeshBucket();
    // köşe sehpası + fotoğraf
    b.add('woodDark', lathe([[0, 0], [0.18, 0], [0.04, 0.05], [0.035, 0.62], [0.26, 0.64], [0.26, 0.68], [0, 0.68]], 22), mat(-5.45, 0, -0.95));
    this.circle(-5.45, -0.95, 0.3);
    this.plant(b, 5.45, -1.0);
    this.flush(b);
    this.photoItem('photo', 'photo3', -5.45, 0.68, -0.95, 0.5, 1.0);
  }
}

// ================================================================ köprüüstü

class BridgeRoom extends AreaRoom {
  private radarMat!: THREE.Material;
  protected get areaId(): RoomId {
    return 'bridge';
  }
  constructor() {
    super({ w: 4.2, d: 2.6, h: 2.9, floor: shipFloorTexture, floorRough: 0.85 });
    const wins = [-2.5, 0, 2.5];
    this.addWall(
      'n',
      wins.map((x): [number, number, number, number] => [x - 1.12, 1.2, x + 1.12, 2.5]),
      (g, m) => wins.forEach((x) => this.window(g, m, x, 1.85, 2.24, 1.3, false)),
      'paintAlt',
      'console',
    );
    this.addWall('s', [Room.doorHole(0)], (g, m) => this.door(g, m, 0), 'paintAlt', 'console');
    this.addWall(
      'w',
      [],
      (g, m) => {
        const b = new MeshBucket();
        for (const y of [1.3, 1.78]) {
          b.add('woodDark', rbox(1.2, 0.045, 0.24, 0.02), mat(0, y, 0.12));
          for (const dx of [-0.5, 0.5]) b.add('metal', rbox(0.03, 0.14, 0.18, 0.012), mat(dx, y - 0.09, 0.09));
        }
        // ikinci raftaki klasörler (sabit)
        for (let i = 0; i < 6; i++) b.add(i % 2 ? 'navy' : 'red', rbox(0.07, 0.3, 0.2, 0.012), mat(-0.45 + i * 0.09, 1.8 + 0.15, 0.12));
        build(b, m, g);
        this.booksOn(g, m, 'books', -0.35, 1.3225, 0.12, 9, ...this.wxz('w', 0, 0.7));
      },
      'paintAlt',
      'console',
    );
    this.addWall(
      'e',
      [],
      (g, m) => this.wallPainting('e', g, m, 'chart', 'chart', 0, 2.1, 1.1, 0.76),
      'paintAlt',
      'console',
    );

    // ---- DP konsolu (kuzey boyunca)
    const b = new MeshBucket();
    b.add('console', rbox(7.7, 0.78, 0.8, 0.06, 4), mat(0, 0.39, -2.2));
    b.add('dark', rbox(7.7, 0.08, 0.86, 0.04), mat(0, 0.8, -2.2));
    b.add('console', rbox(7.4, 0.32, 0.12, 0.05, 4), mat(0, 1.02, -2.31, -0.5));
    this.box(-3.95, 3.95, -2.6, -1.75);
    // levyeler ve DP joystick
    for (const [x, col] of [[-0.35, 'red'], [-0.2, 'green'], [-0.05, 'red'], [0.1, 'green']] as const) {
      b.add('steel', rod(V(x, 0.84, -2.0), V(x, 1.0, -1.98), 0.012));
      b.add(col, new THREE.SphereGeometry(0.028, 10, 8), mat(x, 1.01, -1.98));
    }
    b.add('dark', lathe([[0, 0], [0.09, 0], [0.08, 0.03], [0, 0.03]], 18), mat(0.45, 0.84, -2.0));
    b.add('dark', rod(V(0.45, 0.86, -2.0), V(0.45, 1.0, -2.0), 0.018));
    b.add('orange', new THREE.SphereGeometry(0.035, 12, 10), mat(0.45, 1.02, -2.0));
    // Ayrı VHF telsiz ünitesi, el mikrofonu, spiral kablo ve anten.
    b.add('dark', rbox(.72,.25,.34,.035), mat(-.85,.97,-2.02));
    for (let i=0;i<5;i++) b.add('metal',rbox(.12,.012,.012,.004),mat(-1.06,1.02-i*.025,-1.842));
    for (const x of [-.67,-.53]) b.add('gold',new THREE.CylinderGeometry(.025,.025,.035,12),mat(x,.91,-1.83,Math.PI/2));
    b.add('dark',rbox(.12,.22,.09,.03),mat(-1.3,.97,-1.9));
    for(let i=0;i<24;i++) {
      const a=i*.65, next=(i+1)*.65;
      b.add('dark',rod(V(-1.3+Math.cos(a)*.035,.85-i*.008,-1.86+Math.sin(a)*.035),V(-1.3+Math.cos(next)*.035,.85-(i+1)*.008,-1.86+Math.sin(next)*.035),.009));
    }
    b.add('dark',rod(V(-.58,1.1,-2.1),V(-.58,1.48,-2.1),.009));
    // Harita masası: kapı ve konsol arasındaki yürüyüş hattının dışında.
    this.table(b,2.55,.6,1.85,1.15,.88);
    this.box(1.6,3.5,-.01,1.21);
    b.add('gold',rbox(.08,.015,1.02,.01),mat(3.31,.92,.6));
    b.add('red',rod(V(1.96,.91,.9),V(2.18,.91,.9),.012));
    b.add('navy',rbox(.36,.035,.27,.018),mat(2.03,.91,.95));
    b.add('white',rbox(.31,.008,.23,.008),mat(2.03,.933,.95));
    for (let i=0;i<4;i++) b.add('metal',rbox(.22,.002,.006,.001),mat(2.03,.939,.9+i*.035));
    // kahve kupası
    b.add('white', lathe([[0, 0], [0.045, 0], [0.05, 0.1], [0.044, 0.1], [0.04, 0.012], [0, 0.012]], 18), mat(-2.2, 0.84, -2.0));
    // pusula dikmesi
    b.add('steel', lathe([[0, 0], [0.22, 0], [0.12, 0.08], [0.08, 0.8], [0.18, 0.95], [0.18, 1.05], [0, 1.12]], 24), mat(-3.4, 0, -0.9));
    this.circle(-3.4, -0.9, 0.25);
    this.flush(b);
    // ekranlar (eğik panel üstünde)
    const screens: [number, string][] = [[-2.6, 'screen'], [-1.4, 'radarScreen'], [1.4, 'screen'], [2.6, 'radarScreen']];
    for (const [x, key] of screens) {
      const monitor = new THREE.Group();
      monitor.name = key === 'radarScreen' ? 'radar-monitor' : 'dp-monitor';
      monitor.position.set(x,1.17,-2.08);
      monitor.rotation.x = -.35;
      const housing = new THREE.Mesh(rbox(.94,.51,.08,.035),this.shared.get('dark'));
      housing.position.z = -.05;
      monitor.add(housing);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(.84,.41),this.shared.get(key));
      s.position.z = .001;
      monitor.add(s);
      this.group.add(monitor);
    }
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.52,.91),this.shared.get('chart'));
    chart.name = 'navigation-chart';
    chart.rotation.x = -Math.PI/2;
    chart.position.set(2.55,.911,.6);
    this.group.add(chart);
    const radio = new THREE.Mesh(new THREE.PlaneGeometry(.24,.08),new THREE.MeshBasicMaterial({map:signTexture('VHF 16')}));
    radio.name = 'vhf-display';
    radio.position.set(-.73,1.01,-1.843);
    this.group.add(radio);
    this.radarMat = this.shared.get('radarScreen');
    this.photoItem('photo', 'photo1', 3.0, 0.84, -2.0, 0.25);
    this.chairItem('chair', 0, -0.95, Math.PI, true);
  }
  private wxz(side: Side, lx: number, into: number): [number, number] {
    const s = this.toWorld(side, lx, into);
    return [s.x, s.z];
  }
  protected override tick(_dt: number, t: number): void {
    (this.radarMat as THREE.MeshBasicMaterial).color.setScalar(0.85 + Math.sin(t * 3) * 0.15);
  }
}

// ================================================================ yemek salonu

class MessRoom extends AreaRoom {
  protected get areaId(): RoomId {
    return 'mess';
  }
  constructor() {
    super({ w: 4.2, d: 3.0, floor: tileTexture, floorRough: 0.4 });
    this.addWall(
      'n',
      [[2.9, 1.05, 3.9, 1.95]],
      (g, m) => {
        this.window(g, m, 3.4, 1.5, 1.0, 0.9);
        this.sign(g, m, 'sign_cay', 'ÇAY OCAĞI', -0.2, 1.95, 1.3);
      },
      'paintPeach',
    );
    this.addWall('s', [Room.doorHole(0)], (g, m) => this.door(g, m, 0), 'paintPeach');
    this.addWall('w', [], (g, m) => this.wallPainting('w', g, m, 'painting', 'painting', 0, 2.05, 0.9, 0.62), 'paintPeach');
    this.addWall('e', [], (g, m) => this.wallTV('e', g, m, 'tv', 0, 1.62), 'paintPeach');

    const b = new MeshBucket();
    // servis tezgâhı + semaver
    b.add('woodLight', rbox(4.8, 0.92, 0.6, 0.05, 4), mat(-0.2, 0.46, -2.7));
    b.add('steel', rbox(4.86, 0.05, 0.66, 0.02), mat(-0.2, 0.945, -2.7));
    this.box(-2.65, 2.25, -3.0, -2.38);
    b.add('steel', lathe([[0, 0], [0.16, 0], [0.18, 0.05], [0.2, 0.3], [0.15, 0.42], [0.1, 0.45], [0.12, 0.5], [0.08, 0.6], [0.04, 0.62], [0, 0.62]], 24), mat(-2.1, 0.97, -2.72));
    b.add('red', lathe([[0, 0], [0.09, 0], [0.11, 0.06], [0.1, 0.16], [0.05, 0.2], [0.03, 0.24], [0, 0.24]], 20), mat(-2.1, 1.59, -2.72));
    b.add('dark', rod(V(-1.96, 1.15, -2.72), V(-1.86, 1.12, -2.62), 0.012));
    for (let i = 0; i < 4; i++) b.add('white', lathe([[0, 0], [0.12, 0], [0.13, 0.015], [0.1, 0.02], [0, 0.012]], 20), mat(0.6 + i * 0.05, 0.97 + i * 0.02, -2.72));
    // masalar ve sabit sandalyeler
    const tables: [number, number][] = [[-1.7, -0.3], [1.7, -0.3]];
    for (const [tx, tz] of tables) {
      this.table(b, tx, tz, 1.5, 0.9);
      this.box(tx - 0.8, tx + 0.8, tz - 0.5, tz + 0.5);
    }
    const chairs: [number, number, number][] = [
      [-2.1, -1.02, 0], [-1.3, -1.02, 0], [-2.1, 0.42, Math.PI],
      [1.3, -1.02, 0], [2.1, 0.42, Math.PI], [1.3, 0.42, Math.PI],
    ];
    for (const [x, z, ry] of chairs) {
      chairParts(b, mat(x, 0, z, 0, ry), false);
      this.circle(x, z, 0.24);
    }
    this.plant(b, -3.8, 2.6);
    this.flush(b);
    this.clothItem('cloth1', 'cloth1', -1.7, 0.75, -0.3, 1.5, 0.9);
    this.clothItem('cloth2', 'cloth2', 1.7, 0.75, -0.3, 1.5, 0.9);
    this.chairItem('chairA', -1.3, 0.42, Math.PI);
    this.chairItem('chairB', 2.1, -1.02, 0);
    this.glassesItem('glasses', -0.9, 0.97, -2.72, 0);
  }
}

// ================================================================ dinlenme alanı

class LoungeRoom extends AreaRoom {
  protected get areaId(): RoomId {
    return 'lounge';
  }
  constructor() {
    super({ w: 3.4, d: 2.6, floor: carpetTexture, floorRough: 0.95 });
    this.addWall(
      'n',
      [[1.7, 1.05, 2.7, 1.95]],
      (g, m) => {
        this.window(g, m, 2.2, 1.5, 1.0, 0.9);
        this.wallTV('n', g, m, 'tv', -0.4, 1.55);
      },
      'paintGreen',
    );
    this.addWall('s', [Room.doorHole(0)], (g, m) => this.door(g, m, 0), 'paintGreen');
    this.addWall('w', [], (g, m) => this.wallPainting('w', g, m, 'painting', 'lighthouse', 0.2, 2.1, 0.58, 0.74), 'paintGreen');
    this.addWall('e', [], () => {}, 'paintGreen');

    const b = new MeshBucket();
    // TV dolabı
    b.add('woodLight', rbox(1.6, 0.48, 0.45, 0.05, 4), mat(-0.4, 0.24, -2.35));
    for (const x of [-0.8, 0, 0.8]) b.add('woodDark', rbox(0.012, 0.36, 0.01, 0.004), mat(-0.4 + x * 0.5, 0.24, -2.12));
    this.box(-1.25, 0.45, -2.6, -2.1);
    // kanepe (kuzeye bakar)
    b.add('sofa', rbox(2.2, 0.42, 0.85, 0.12, 4), mat(0, 0.25, 0.95));
    b.add('sofa', rbox(2.2, 0.6, 0.22, 0.1, 4), mat(0, 0.62, 1.3, 0.12));
    for (const s of [-1, 1]) b.add('sofa', rbox(0.22, 0.58, 0.85, 0.1, 4), mat(s * 1.1, 0.33, 0.95));
    for (const x of [-0.5, 0.5]) b.add('cushion', rbox(0.95, 0.14, 0.62, 0.07, 4), mat(x, 0.5, 0.88));
    b.add('teal', rbox(0.42, 0.36, 0.14, 0.07, 4), mat(-0.75, 0.68, 1.14, 0.2, 0.2));
    this.box(-1.25, 1.25, 0.5, 1.42);
    // sehpa
    this.table(b, 0, -0.45, 1.0, 0.6, 0.42);
    this.box(-0.55, 0.55, -0.78, -0.12);
    // kitaplık (doğu duvarı)
    const kx = 3.18;
    // Açık raf: kitapların içine gömüldüğü dolu blok yerine arka/yan/üst paneller.
    b.add('wood', rbox(0.045, 1.85, 1.3, 0.015), mat(kx + 0.175, 0.925, -0.4));
    for (const z of [-1.025, 0.225]) b.add('wood', rbox(0.4, 1.85, 0.05, 0.015), mat(kx, 0.925, z));
    for (const y of [0.025, 1.825]) b.add('wood', rbox(0.4, 0.05, 1.3, 0.015), mat(kx, y, -0.4));
    for (const y of [0.35, 0.8, 1.25]) b.add('woodDark', rbox(0.36, 0.035, 1.22, 0.012), mat(kx - 0.03, y, -0.4));
    for (let i = 0; i < 10; i++) b.add(BOOK_COLORS[i % BOOK_COLORS.length], rbox(0.17, 0.22 + (i % 3) * 0.02, 0.05, 0.008), mat(kx - 0.05, 0.36 + 0.12 + (i % 3) * 0.01, -0.92 + i * 0.07));
    this.box(2.95, 3.4, -1.08, 0.28);
    // koltuk
    b.add('teal', rbox(0.8, 0.4, 0.8, 0.14, 4), mat(-2.5, 0.24, -0.6, 0, 0.6));
    b.add('teal', rbox(0.8, 0.55, 0.2, 0.1, 4), mat(-2.5, 0.6, -0.6, 0, 0.6).multiply(mat(0, 0, -0.32, -0.15)));
    this.circle(-2.5, -0.6, 0.48);
    this.plant(b, -2.95, -2.15);
    this.flush(b);
    // kitaplıktaki yamuk kitaplar: odaya (-x) bakan raf
    const shelf = new THREE.Group();
    shelf.position.set(kx - 0.05, 0.8175, -0.75);
    shelf.rotation.y = -Math.PI / 2;
    this.group.add(shelf);
    this.booksOn(shelf, this.shared, 'books', 0, 0, 0, 10, kx - 0.75, -0.4, 3);
    this.rugItem('rug', 'rug', 0, -0.45, 2.3, 1.55, 18);
    this.photoItem('photo', 'photo2', 0.25, 0.42, -0.5, 0.15);
  }
}

// ================================================================ alan fabrikası

/** Alt koridordan üst sahanlığa yürünebilen merdiven. */
class StairsRoom extends AreaRoom {
  protected get areaId(): RoomId { return 'stairs'; }
  constructor() {
    super({ w: 2.5, d: 3.2, h: 4.5, floor: shipFloorTexture });
    this.addWall('s', [Room.doorHole(0)], (g,m) => this.door(g,m,0));
    // Üst kapılar merdiven sahanlığının yüksekliğinde.
    this.addWall('n', [[-1.65,1.18,-.75,3.3],[.75,1.18,1.65,3.3]], (g,m) => {
      const landing = new THREE.Group(); landing.position.y=1.2; g.add(landing);
      this.door(landing,m,-1.2); this.door(landing,m,1.2);
      this.sign(landing,m,'bridge-sign','KÖPRÜÜSTÜ',-1.2,2.35);
      this.sign(landing,m,'deck-sign','AÇIK GÜVERTE',1.2,2.35);
    });
    this.addWall('w', [], (g,m) => this.wallPainting('w',g,m,'chart','lighthouse',0,2.5,.8,.7));
    this.addWall('e', [], () => {});
    const b=new MeshBucket();
    for(let i=0;i<10;i++) {
      const h=(i+1)*.12;
      b.add('wood',rbox(2.6,h,.25,.015),mat(0,h/2,1.125-i*.25));
    }
    b.add('wood',rbox(4.9,1.2,1.7,.02),mat(0,.6,-2.35));
    for(const x of [-1.4,1.4]) {
      for(let i=0;i<=10;i++) b.add('gold',rbox(.045,.85,.045,.01),mat(x,.425+i*.12,1.25-i*.25));
      b.add('gold',rod(V(x,.88,1.3),V(x,2.08,-1.3),.035));
    }
    build(b,this.shared,this.group);
    // Merdiven yanlarından platformun içine girilemez.
    this.box(-2.5,-1.38,-1.5,1.4); this.box(1.38,2.5,-1.5,1.4);
    this.doorSpot('s',0,'corridor','Alt koridora dön');
    this.doorSpot('n',-1.2,'bridge','Köprüüstüne gir');
    this.doorSpot('n',1.2,'deck','Açık güverteye çık');
  }
  override floorHeight(_x:number,z:number):number {
    if(z>=1.25) return 0;
    if(z<=-1.25) return 1.2;
    return Math.min(1.2,Math.ceil((1.25-z)/.25)*.12);
  }
}

class DeckRoom extends AreaRoom {
  protected get areaId(): RoomId { return 'deck'; }
  constructor() {
    super({ w:4.5,d:3.5,floor:floorTexture });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(70,70), new THREE.MeshStandardMaterial({ color: '#307f9a', roughness: .36, metalness: .15 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -.65;
    this.group.add(sea);
    this.addWall('s',[Room.doorHole(0)],(g,m)=>{
      this.door(g,m,0); this.sign(g,m,'stairs-sign','MERDİVEN',0,2.35);
    });
    const b=new MeshBucket();
    for(const z of [-3.4,3.4]) for(let x=-4.4;x<=4.4;x+=.55) {
      if(z>0 && Math.abs(x)<.65) continue;
      b.add('white',rbox(.045,1.05,.045,.01),mat(x,.525,z));
    }
    for(const x of [-4.4,4.4]) {
      b.add('white',rbox(.06,.06,6.8,.02),mat(x,1.05,0));
      for(let z=-3.4;z<=3.4;z+=.55) b.add('white',rbox(.045,1.05,.045,.01),mat(x,.525,z));
    }
    b.add('white',rbox(8.8,.06,.06,.02),mat(0,1.05,-3.4));
    this.table(b,-2,-1,1.3,.8); this.glassesItem('tea',-2,.8,-1,0);
    this.chairItem('deckchair',-2,.1,Math.PI);
    this.plant(b,3,-2.5); this.plant(b,-3,-2.5);
    // Günlük kontrol noktası: yangın dolabı, can simidi ve bağlı halat.
    b.add('red',rbox(.65,.8,.45,.055),mat(3.65,.4,.8));
    b.add('white',rbox(.2,.2,.012,.02),mat(3.65,.5,1.033));
    b.add('gold',new THREE.TorusGeometry(.27,.075,10,28),mat(3.65,1.16,.8));
    for(let i=0;i<4;i++) b.add('woodLight',new THREE.TorusGeometry(.24-i*.045,.018,8,24),mat(3.05,.04,.2,-Math.PI/2));
    this.box(3.3,4,.55,1.05);
    this.box(-2.65,-1.35,-1.4,-.6);
    build(b,this.shared,this.group);
  }
}

export function buildArea(id: RoomId, trophies: { xp: number }[], total: number): HuntArea {
  if (id === 'cabin') return cabinArea(trophies, total);
  const room = id === 'corridor' ? new CorridorRoom() : id === 'bridge' ? new BridgeRoom() : id === 'mess' ? new MessRoom() : id === 'lounge' ? new LoungeRoom() : id === 'stairs' ? new StairsRoom() : new DeckRoom();
  room.group.updateMatrixWorld(true);
  const side: Side = 's';
  return {
    id,
    title: ROOM_TITLES[id],
    room,
    items: room.items,
    doors: id === 'corridor' || id === 'stairs' ? room.doors : [{ to: id === 'bridge' || id === 'deck' ? 'stairs' : 'corridor', ...room.toWorld(side, 0, 0.55), label: id === 'bridge' || id === 'deck' ? 'Merdiven holüne dön' : 'Koridora çık' }],
    spawn: (from) => {
      if (id === 'stairs') {
        if (from === 'bridge' || from === 'deck') return { x: from === 'bridge' ? -1.2 : 1.2, z: -2.05, yaw: 0 };
        return { x: 0, z: 2.2, yaw: Math.PI };
      }
      if (id === 'corridor') {
        const d = CORRIDOR_DOORS.find((c) => c[0] === from);
        if (!d) return { x: 0, z: 0.55, yaw: Math.PI * 0.85 };
        return { x: d[1], z: -1.5 + 0.85, yaw: 0 };
      }
      const s = room.toWorld(side, 0, 0.85);
      return { x: s.x, z: s.z, yaw: Math.PI };
    },
  };
}

/** Kabin: mevcut tablo ve halı + dolap üstündeki kitaplar. */
function cabinArea(trophies: { xp: number }[], total: number): HuntArea {
  const cabin = new Cabin(trophies, total);
  const items: HuntItem[] = [];
  const m = cabin.sharedMats;
  const center = new THREE.Object3D();
  center.position.set(0, -0.44, 0.05);
  cabin.painting.add(center);
  items.push({ key: 'cabin/painting', kind: 'painting', name: ITEM_NAMES.painting, center, set: (a) => (cabin.painting.rotation.z = a), x: -0.78, z: -2.1, r: 0.95, maxDeg: 20 });
  const rugC = new THREE.Object3D();
  cabin.rug.add(rugC);
  items.push({ key: 'cabin/rug', kind: 'rug', name: ITEM_NAMES.rug, center: rugC, set: (a) => (cabin.rug.rotation.z = a), x: 0.3, z: 0.55, r: 1.5, maxDeg: 16 });
  const shelf = new THREE.Group();
  shelf.position.set(3.0, 2.145, -2.18);
  shelf.rotation.y = -Math.PI / 2;
  cabin.group.add(shelf);
  const bk = makeBooks(m, 7, 5);
  shelf.add(bk.group);
  items.push({ key: 'cabin/books', kind: 'books', name: ITEM_NAMES.books, center: bk.center, set: bk.set, x: 2.5, z: -1.6, r: 1.0, maxDeg: 24 });
  cabin.group.updateMatrixWorld(true);
  return {
    id: 'cabin',
    title: ROOM_TITLES.cabin,
    room: cabin,
    items,
    doors: [{ to: 'corridor', x: 2.0, z: 2.25, label: 'Koridora çık' }],
    spawn: () => ({ x: 2.0, z: 1.95, yaw: Math.PI }),
  };
}

export const ALL_ROOMS: RoomId[] = ['corridor', 'cabin', 'stairs', 'bridge', 'mess', 'lounge', 'deck'];
