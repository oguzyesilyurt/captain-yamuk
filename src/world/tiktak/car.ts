import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, lathe, mat } from '../geo';

/**
 * Yuvarlak hatlı kompakt hatchback. Boyutlar (m): boy 4.0, en 1.78, yükseklik ~1.45.
 * Yerel eksen: +x burun, +y yukarı, +z sağ (sürücüye göre).
 */
export const CAR = {
  halfLength: 2.0,
  halfWidth: 0.9,
  wheelR: 0.34,
  wheelX: 1.3,
  wheelZ: 0.83,
};

/** Geometri detay katsayısı: 1 = oyuncu arabası; trafik/park arabaları ~0.4 (LOD). */
let D = 1;
const sg = (n: number, min = 3) => Math.max(min, Math.round(n * D));

/** Yan profil (x, y) şeklini en boyunca çıkarır; bevel ile yumuşak kenar; z'de içe eğim (tumblehome). */
function sideExtrude(pts: [number, number][], width: number, bevel: number, pinch: (x: number, y: number) => number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  // Yumuşak hat: kontrol noktalarından spline
  shape.splineThru(pts.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
  shape.closePath();
  const depth = Math.max(0.01, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: sg(4, 1),
    curveSegments: sg(28, 6),
  });
  g.translate(0, 0, -depth / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setZ(i, p.getZ(i) * pinch(x, y));
  }
  return creased(g, 0.9);
}

export interface CarGeometries {
  body: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  trim: THREE.BufferGeometry; // koyu plastik: ızgara, tampon altı, ayna altı, çamurluk kemerleri
  head: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  plate: THREE.BufferGeometry;
}

/** sx/sy: minibüs gibi varyantlar için gövde ölçeği (tekerlekler ölçeklenmez). detail: LOD katsayısı. */
export function carGeometries(sx = 1, sy = 1, detail = 1): CarGeometries {
  D = detail;
  try {
    return buildCar(sx, sy);
  } finally {
    D = 1;
  }
}

function buildCar(sx: number, sy: number): CarGeometries {
  const pinchBody = (x: number, y: number) => {
    const ex = Math.min(1, Math.abs(x) / (2.05 * sx));
    return (1 - 0.1 * Math.pow(ex, 4)) * (1 - 0.06 * Math.max(0, (y - 0.7 * sy) / (0.3 * sy)));
  };
  const bodyPts: [number, number][] = [
    [-1.96, 0.3],
    [-0.2, 0.27],
    [1.9, 0.3],
    [2.02, 0.48],
    [1.96, 0.72],
    [1.55, 0.86],
    [0.75, 0.96],
    [-0.6, 0.99],
    [-1.75, 0.98],
    [-2.0, 0.82],
    [-2.03, 0.5],
  ].map(([x, y]) => [x * sx, y * sy]) as [number, number][];
  const body = sideExtrude(bodyPts, 1.78, 0.16, pinchBody);

  // cam kabin: ön cam eğimli, arka bagaj kapısı dik
  const cabTop = 1.44 * sy;
  const glassPts: [number, number][] = [
    [0.85 * sx, 0.9 * sy],
    [0.35 * sx, 1.2 * sy],
    [-0.15 * sx, cabTop],
    [-1.25 * sx, cabTop],
    [-1.78 * sx, 1.3 * sy],
    [-1.93 * sx, 0.92 * sy],
  ];
  const pinchGlass = (_x: number, y: number) => 1 - 0.16 * Math.max(0, Math.min(1, (y - 0.95 * sy) / (0.5 * sy)));
  const glass = sideExtrude(glassPts, 1.56, 0.1, pinchGlass);

  // tavan paneli (gövde rengi) + B direği
  const roofPts: [number, number][] = [
    [0.0 * sx, cabTop - 0.04],
    [-0.3 * sx, cabTop + 0.05],
    [-1.3 * sx, cabTop + 0.06],
    [-1.72 * sx, cabTop - 0.06],
    [-1.6 * sx, cabTop - 0.11],
    [-0.2 * sx, cabTop - 0.08],
  ];
  const roof = sideExtrude(roofPts, 1.42, 0.06, () => 1);
  const pillar = creased(new THREE.CapsuleGeometry(0.06, 0.38 * sy, sg(3, 1), sg(8, 4)), 1);
  const pillars: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const pg = pillar.clone();
    pg.applyMatrix4(mat(-0.55 * sx, 1.18 * sy, s * 0.7, s * 0.13, 0, 0, 1, 1, 0.6));
    pillars.push(pg);
  }
  pillar.dispose();

  // koyu parçalar: ızgara, alt tampon şeridi, çamurluk kemerleri, aynalar
  const trimParts: THREE.BufferGeometry[] = [];
  const grille = new THREE.CapsuleGeometry(0.11, 0.7, sg(4, 1), sg(10, 4));
  grille.applyMatrix4(mat(1.98 * sx, 0.5 * sy, 0, Math.PI / 2, 0, 0, 0.6, 1, 1));
  trimParts.push(grille);
  const skirt = new THREE.CapsuleGeometry(0.07, 3.2 * sx, sg(3, 1), sg(8, 4));
  for (const s of [-1, 1]) {
    const k = skirt.clone();
    k.applyMatrix4(mat(0, 0.33, s * 0.86, 0, 0, Math.PI / 2, 1, 1, 0.8));
    trimParts.push(k);
  }
  skirt.dispose();
  for (const wx of [-CAR.wheelX * sx, CAR.wheelX * sx]) {
    for (const s of [-1, 1]) {
      const arch = new THREE.TorusGeometry(0.43, 0.065, sg(6), sg(20, 6), Math.PI);
      arch.applyMatrix4(mat(wx, 0.34, s * 0.9));
      trimParts.push(arch);
    }
  }
  for (const s of [-1, 1]) {
    const mirror = new THREE.SphereGeometry(0.11, sg(12, 5), sg(8, 3));
    mirror.applyMatrix4(mat(0.68 * sx, 1.0 * sy, s * 0.95, 0, 0, 0, 0.9, 0.7, 1.1));
    trimParts.push(mirror);
  }
  const trim = mergeGeometries(trimParts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  trimParts.forEach((g) => g.dispose());

  // farlar: basık damlalar; stoplar: yatay yuvarlak şeritler
  const headParts: THREE.BufferGeometry[] = [];
  const tailParts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.SphereGeometry(0.15, sg(14, 6), sg(10, 4));
    hl.applyMatrix4(mat(1.93 * sx, 0.73 * sy, s * 0.6, 0, s * 0.35, -0.25, 0.55, 0.55, 1.35));
    headParts.push(hl);
    const tl = new THREE.CapsuleGeometry(0.07, 0.3, sg(4, 1), sg(10, 4));
    tl.applyMatrix4(mat(-2.0 * sx, 0.84 * sy, s * 0.58, Math.PI / 2, s * 0.25, 0, 1, 1, 0.55));
    tailParts.push(tl);
  }
  const head = mergeGeometries(headParts.map((g) => g.toNonIndexed()), false)!;
  const tail = mergeGeometries(tailParts.map((g) => g.toNonIndexed()), false)!;
  headParts.forEach((g) => g.dispose());
  tailParts.forEach((g) => g.dispose());

  const plate = new THREE.PlaneGeometry(0.52, 0.12);
  plate.rotateY(-Math.PI / 2);
  plate.translate(-2.04 * sx, 0.55 * sy, 0);

  const bodyAll = mergeGeometries([body, roof, ...pillars].map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  [body, roof, ...pillars].forEach((g) => g.dispose());
  return { body: bodyAll, glass, trim, head, tail, plate };
}

/** Lastik (lathe, yuvarlak omuz) + jant (çanak + 5 kol). Eksen: z. */
export function wheelGeometries(detail = 1): { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
  D = detail;
  try {
    return buildWheel();
  } finally {
    D = 1;
  }
}

function buildWheel(): { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
  const R = CAR.wheelR;
  const tire = lathe(
    [
      [R * 0.62, -0.12],
      [R * 0.9, -0.125],
      [R * 0.99, -0.09],
      [R, 0],
      [R * 0.99, 0.09],
      [R * 0.9, 0.125],
      [R * 0.62, 0.12],
    ],
    sg(28, 8),
  );
  tire.rotateX(Math.PI / 2);
  const parts: THREE.BufferGeometry[] = [];
  const dish = lathe(
    [
      [0.001, 0.1],
      [R * 0.25, 0.105],
      [R * 0.62, 0.095],
      [R * 0.66, 0.06],
      [R * 0.64, -0.06],
    ],
    sg(24, 8),
  );
  dish.rotateX(Math.PI / 2);
  parts.push(dish);
  // uzak LOD'da jant kolları görünmez: atlanır
  for (let k = 0; k < (D < 0.6 ? 0 : 5); k++) {
    const sp = new THREE.CapsuleGeometry(0.028, R * 0.42, 3, 6);
    const a = (k / 5) * Math.PI * 2;
    sp.applyMatrix4(mat(Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, 0.112, 0, 0, a - Math.PI / 2));
    parts.push(sp);
  }
  const rim = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
  parts.forEach((g) => g.dispose());
  return { tire: creased(tire, 1.2), rim };
}

function plateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 60;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f5f5f0';
  g.beginPath();
  g.roundRect(0, 0, 256, 60, 8);
  g.fill();
  g.fillStyle = '#1d4fa8';
  g.fillRect(0, 0, 30, 60);
  g.fillStyle = '#fff';
  g.font = '800 16px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('TR', 15, 50);
  g.fillStyle = '#111';
  g.font = '900 38px system-ui, sans-serif';
  g.fillText('34 YMK 007', 144, 45, 214);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Wheel {
  pivot: THREE.Group;
  spin: THREE.Group;
  front: boolean;
}

/**
 * Oyuncunun kiralık aracı: süspansiyonlu gövde, dönen/yönlenen tekerlekler, fren lambası.
 * root konumu yol yüzeyinde; body yaylanır (pitch/roll/heave), tekerlekler yerde kalır.
 */
export class PlayerCar {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private wheels: Wheel[] = [];
  private tailMat: THREE.MeshStandardMaterial;
  private headMat: THREE.MeshStandardMaterial;
  private rev: THREE.Mesh;
  private spinAngle = 0;
  // yay durumları
  private pitch = 0;
  private pitchV = 0;
  private roll = 0;
  private rollV = 0;
  private heave = 0;
  private heaveV = 0;
  private bumpT = 0;

  constructor(color: THREE.ColorRepresentation = '#f2a33a') {
    const g = carGeometries();
    const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.18 });
    const glass = new THREE.MeshStandardMaterial({ color: '#1c2a3a', roughness: 0.08, metalness: 0.6, envMapIntensity: 1.4 });
    const trim = new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.7 });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#fff8e6', emissive: '#fff1c8', emissiveIntensity: 0.9, roughness: 0.15 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: '#c3141c', emissive: '#ff1a1a', emissiveIntensity: 0.5, roughness: 0.25 });
    const plate = new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 });

    const add = (geo: THREE.BufferGeometry, m: THREE.Material, shadow = true) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = shadow;
      mesh.receiveShadow = shadow;
      this.body.add(mesh);
      return mesh;
    };
    add(g.body, paint);
    add(g.glass, glass);
    add(g.trim, trim);
    add(g.head, this.headMat, false);
    add(g.tail, this.tailMat, false);
    add(g.plate, plate, false);
    // geri vites lambası
    const revGeo = new THREE.SphereGeometry(0.05, 10, 8);
    this.rev = new THREE.Mesh(revGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.rev.position.set(-2.02, 0.62, 0.38);
    this.rev.visible = false;
    this.body.add(this.rev);
    this.root.add(this.body);

    const wg = wheelGeometries();
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1e1f22', roughness: 0.92 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#d7dade', roughness: 0.28, metalness: 0.85 });
    for (const x of [CAR.wheelX, -CAR.wheelX]) {
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(x, CAR.wheelR, s * CAR.wheelZ);
        const spin = new THREE.Group();
        const tire = new THREE.Mesh(wg.tire, tireMat);
        const rim = new THREE.Mesh(wg.rim, rimMat);
        tire.castShadow = true;
        // dış yüz dışarı baksın
        if (s < 0) spin.scale.z = -1;
        spin.add(tire, rim);
        pivot.add(spin);
        this.root.add(pivot);
        this.wheels.push({ pivot, spin, front: x > 0 });
      }
    }
  }

  /**
   * @param speed ileri hız (m/s), steer tekerlek açısı (rad, + sağa),
   * accel boyuna ivme, lat yanal ivme (+ sağa), braking fren lambası.
   */
  update(dt: number, speed: number, steer: number, accel: number, lat: number, braking: boolean, reversing: boolean, rough: number): void {
    this.spinAngle -= (speed / CAR.wheelR) * dt;
    for (const w of this.wheels) {
      w.spin.rotation.z = this.spinAngle;
      w.pivot.rotation.y = w.front ? -steer : 0;
    }
    // süspansiyon: kritik altı sönümlü yaylar
    const k = 70;
    const c = 8.5;
    const tp = THREE.MathUtils.clamp(accel * 0.0085, -0.06, 0.05);
    const tr = THREE.MathUtils.clamp(-lat * 0.011, -0.075, 0.075);
    this.pitchV += (k * (tp - this.pitch) - c * this.pitchV) * dt;
    this.pitch += this.pitchV * dt;
    this.rollV += (k * (tr - this.roll) - c * this.rollV) * dt;
    this.roll += this.rollV * dt;
    // yol pürüzü: hızla artan küçük zıplamalar
    this.bumpT -= dt;
    if (this.bumpT <= 0 && Math.abs(speed) > 2) {
      this.bumpT = 0.25 + Math.random() * 0.6;
      this.heaveV += (Math.random() - 0.3) * Math.min(1, Math.abs(speed) / 30) * (0.35 + rough);
      this.pitchV += (Math.random() - 0.5) * 0.12 * (0.4 + rough);
    }
    this.heaveV += (k * 1.4 * (0 - this.heave) - c * this.heaveV) * dt;
    this.heave += this.heaveV * dt;
    this.body.position.y = 0.04 + this.heave * 0.05 - Math.abs(this.pitch) * 0.3;
    this.body.rotation.z = this.pitch;
    this.body.rotation.x = this.roll;
    this.tailMat.emissiveIntensity = braking ? 3.2 : 0.5;
    this.rev.visible = reversing;
  }

  /** Çarpışma sarsıntısı. */
  jolt(strength: number): void {
    this.heaveV += strength * 1.5;
    this.rollV += (Math.random() - 0.5) * strength;
    this.pitchV += (Math.random() - 0.5) * strength * 0.6;
  }

  setShadows(on: boolean): void {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material !== this.headMat && o.material !== this.tailMat) o.castShadow = on;
    });
  }

  set headlights(v: number) {
    this.headMat.emissiveIntensity = v;
  }
}

/**
 * Trafik araçları için tek geometri: parçalar köşe rengiyle boyanır; gövde beyaz → instanceColor ile renklenir.
 * Cam/lastik koyu kalır (çarpım küçük).
 */
export function trafficGeometry(sx = 1, sy = 1, detail = 0.3): THREE.BufferGeometry {
  const g = carGeometries(sx, sy, detail);
  const w = wheelGeometries(detail);
  const paint = (geo: THREE.BufferGeometry, c: [number, number, number]) => {
    const ng = geo.index ? geo.toNonIndexed() : geo;
    if (ng !== geo) geo.dispose();
    for (const name of Object.keys(ng.attributes)) if (name !== 'position' && name !== 'normal') ng.deleteAttribute(name);
    const n = ng.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set(c, i * 3);
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return ng;
  };
  const parts = [
    paint(g.body, [1, 1, 1]),
    paint(g.glass, [0.09, 0.11, 0.14]),
    paint(g.trim, [0.12, 0.12, 0.13]),
    paint(g.head, [2.2, 2.2, 2.0]),
    paint(g.tail, [1.4, 0.08, 0.08]),
  ];
  g.plate.dispose();
  for (const x of [CAR.wheelX * sx, -CAR.wheelX * sx]) {
    for (const s of [-1, 1]) {
      const t = w.tire.clone();
      t.translate(x, CAR.wheelR, s * CAR.wheelZ);
      parts.push(paint(t, [0.06, 0.06, 0.07]));
      const r = w.rim.clone();
      if (s < 0) r.scale(1, 1, -1);
      r.translate(x, CAR.wheelR, s * CAR.wheelZ);
      parts.push(paint(r, [0.55, 0.56, 0.58]));
    }
  }
  w.tire.dispose();
  w.rim.dispose();
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}
