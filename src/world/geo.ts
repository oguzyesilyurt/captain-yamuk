import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Konum / Euler dönüşü / ölçekten matris. */
export function mat(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  return _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).clone();
}

/**
 * Aynı materyali paylaşan parçaları tek geometriye birleştirir (draw call azaltımı).
 * Tüm parçalar index'siz, yalnızca position/normal/uv içerir.
 */
export class MeshBucket {
  private parts = new Map<string, THREE.BufferGeometry[]>();

  add(key: string, geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    g.morphAttributes = {};
    g.clearGroups();
    if (matrix) g.applyMatrix4(matrix);
    let list = this.parts.get(key);
    if (!list) this.parts.set(key, (list = []));
    list.push(g);
  }

  /** Her anahtar için bir Mesh üretir; geçici parçalar serbest bırakılır. */
  build(materials: Record<string, THREE.Material>, shadows = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [key, list] of this.parts) {
      const material = materials[key];
      if (!material) throw new Error(`Materyal yok: ${key}`);
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = key;
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      out.push(mesh);
    }
    this.parts.clear();
    return out;
  }
}

/** Keskin olmayan kenarları yumuşatır (bevel/eğri yüzeyler için). */
export function creased(geo: THREE.BufferGeometry, angle = 0.6): THREE.BufferGeometry {
  const g = toCreasedNormals(geo, angle);
  if (g !== geo) geo.dispose();
  return g;
}

/**
 * Plan (üstten) görünüşte yuvarlatılmış dikdörtgen; ön tarafı şişkin kavisli.
 * Shape koordinatı: (x, -z).
 */
export function roundedPlan(x0: number, x1: number, hw: number, rBack: number, rFront: number, bulge = 0): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(x0 + rBack, -hw);
  s.lineTo(x1 - rFront, -hw);
  if (bulge > 0) {
    s.bezierCurveTo(x1 - rFront * 0.35, -hw, x1, -hw + rFront * 0.4, x1 + bulge * 0.65, -hw * 0.55);
    s.quadraticCurveTo(x1 + bulge, -hw * 0.25, x1 + bulge, 0);
    s.quadraticCurveTo(x1 + bulge, hw * 0.25, x1 + bulge * 0.65, hw * 0.55);
    s.bezierCurveTo(x1, hw - rFront * 0.4, x1 - rFront * 0.35, hw, x1 - rFront, hw);
  } else {
    s.absarc(x1 - rFront, -hw + rFront, rFront, -Math.PI / 2, 0, false);
    s.lineTo(x1, hw - rFront);
    s.absarc(x1 - rFront, hw - rFront, rFront, 0, Math.PI / 2, false);
  }
  s.lineTo(x0 + rBack, hw);
  s.absarc(x0 + rBack, hw - rBack, rBack, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, -hw + rBack);
  s.absarc(x0 + rBack, -hw + rBack, rBack, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Yuvarlatılmış dikdörtgen shape (merkezli). */
export function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/**
 * Plan shape'i yukarı doğru (y) extrude eder; bevel ile yuvarlak kenarlar.
 * Sonuç: tabanı y0, üstü y0+h olan katı; plan dış hattı bevel payı kadar büyür.
 */
export function slab(shape: THREE.Shape, y0: number, h: number, bevel = 0.18, curveSegments = 14): THREE.BufferGeometry {
  const b = Math.min(bevel, h / 2 - 0.01);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, h - 2 * b),
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: 3,
    curveSegments,
  });
  g.rotateX(-Math.PI / 2); // extrude yönü → +y, shape y → -z
  g.translate(0, y0 + b, 0);
  return creased(g, 0.7);
}

/** Plan shape çevresinde kapalı yol noktaları (xz düzleminde). */
export function outline(shape: THREE.Shape, y: number, inset: number, divisions = 160): THREE.Vector3[] {
  const pts = shape.getSpacedPoints(divisions);
  pts.pop(); // kapanış tekrarı
  const out: THREE.Vector3[] = [];
  const n = pts.length;
  // shape yönü CCW (x, -z) düzleminde → içe doğru normal
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[(i + 1) % n];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l;
    const ny = tx / l; // sol normal (CCW → iç)
    out.push(new THREE.Vector3(pts[i].x + nx * inset, y, -(pts[i].y + ny * inset)));
  }
  return out;
}

/**
 * Pencere bandı: plan çevresini sararak yükselen şerit; u = çevre uzunluğu / periyot.
 * Duvarın biraz dışında (offset) durur.
 */
export function wrapBand(
  shape: THREE.Shape,
  y0: number,
  y1: number,
  offset: number,
  period: number,
  shear?: (p: THREE.Vector3) => void,
): THREE.BufferGeometry {
  const ring = outline(shape, 0, -offset, 220);
  ring.push(ring[0].clone());
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let acc = 0;
  for (let i = 0; i < ring.length; i++) {
    if (i > 0) acc += ring[i].distanceTo(ring[i - 1]);
    const lo = new THREE.Vector3(ring[i].x, y0, ring[i].z);
    const hi = new THREE.Vector3(ring[i].x, y1, ring[i].z);
    if (shear) {
      shear(lo);
      shear(hi);
    }
    pos.push(lo.x, lo.y, lo.z, hi.x, hi.y, hi.z);
    uv.push(acc / period, 0, acc / period, 1);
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
  // Normallerin dışa baktığından emin ol (sarım yönü shape'e bağlı)
  const n = g.attributes.normal;
  const p = g.attributes.position;
  let c = 0;
  for (let i = 0; i < n.count; i++) c += n.getX(i) * p.getX(i) + n.getZ(i) * p.getZ(i);
  if (c < 0) {
    const ix = g.index!.array as Uint16Array | Uint32Array;
    for (let i = 0; i < ix.length; i += 3) {
      const t = ix[i + 1];
      ix[i + 1] = ix[i + 2];
      ix[i + 2] = t;
    }
    g.computeVertexNormals();
  }
  return g;
}

/** Korkuluk: direkler + üst ve orta tırabzan (kapalı veya açık yol). */
export function railing(
  bucket: MeshBucket,
  key: string,
  path: THREE.Vector3[],
  closed: boolean,
  height = 1.0,
  spacing = 1.25,
): void {
  const curve = new THREE.CatmullRomCurve3(path, closed, 'centripetal', 0.2);
  const len = curve.getLength();
  const segs = Math.max(8, Math.round(len / 0.5));
  for (const [dy, r] of [
    [height, 0.05],
    [height * 0.5, 0.032],
  ] as const) {
    const lifted = new THREE.CatmullRomCurve3(
      path.map((p) => p.clone().setY(p.y + dy)),
      closed,
      'centripetal',
      0.2,
    );
    bucket.add(key, new THREE.TubeGeometry(lifted, segs, r, 6, closed));
  }
  const n = Math.max(2, Math.round(len / spacing));
  const post = new THREE.CylinderGeometry(0.035, 0.04, height, 6, 1, true);
  post.translate(0, height / 2, 0);
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const p = curve.getPointAt(Math.min(1, i / n));
    bucket.add(key, post.clone(), mat(p.x, p.y, p.z));
  }
  post.dispose();
}

/** Lathe profilinden (r, y) çiftleri ile dönel geometri. */
export function lathe(profile: [number, number][], segments = 24): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

/** İki nokta arasında silindir/çubuk. */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 3, seg);
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

/** Katı bir parçanın etrafına Mesh oluşturmadan yalnızca geometri döndürmek için yardımcı. */
export function mergeInto(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(list.map((x) => (x.index ? x.toNonIndexed() : x)), false);
  list.forEach((x) => x.dispose());
  return g!;
}
