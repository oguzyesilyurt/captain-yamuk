import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBucket, creased, lathe, mat, roundedRect } from '../geo';
import { BRIDGE_HALF, LAND_Y, TOWER_X, deckY } from './route';

/**
 * x boyunca profil süpürme: profile (z, yOffset) çiftleri, y = yFn(x) + yOffset.
 * closed: profil kapalı halka. Düzgün normaller (indeksli ızgara).
 */
export function sweepX(profile: [number, number][], xs: number[], yFn: (x: number) => number, closed = true): THREE.BufferGeometry {
  const m = profile.length;
  const cols = closed ? m + 1 : m;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y0 = yFn(x);
    for (let k = 0; k < cols; k++) {
      const [z, dy] = profile[k % m];
      pos.push(x, y0 + dy, z);
      uv.push(k / (cols - 1), x / 8);
    }
    if (i > 0) {
      const a = (i - 1) * cols;
      const b = i * cols;
      for (let k = 0; k < cols - 1; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Yuvarlatılmış kapalı profil: köşe listesi → her köşede küçük yay. */
export function roundProfile(corners: [number, number][], r: number, seg = 3): [number, number][] {
  const out: [number, number][] = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const p = corners[i];
    const a = corners[(i - 1 + n) % n];
    const b = corners[(i + 1) % n];
    const da = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const db = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, da / 2) / da;
    const rb = Math.min(r, db / 2) / db;
    const s: [number, number] = [p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra];
    const e: [number, number] = [p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      // ikinci derece Bezier (s → p → e)
      const u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]);
    }
  }
  return out;
}

const range = (a: number, b: number, step: number) => {
  const out: number[] = [];
  for (let x = a; x < b; x += step) out.push(x);
  out.push(b);
  return out;
};

export const CABLE_Z = 12.2;
const TOWER_TOP = 80;
const CABLE_LOW = 3.2; // orta açıklıkta tabliye üstü

/** Ana kablo yüksekliği (x'e göre). */
export function cableY(x: number): number {
  const a = Math.abs(x);
  const top = TOWER_TOP - 2.5;
  if (a <= TOWER_X) {
    const low = deckY(0) + CABLE_LOW;
    return low + (top - low) * (a / TOWER_X) ** 2;
  }
  // yan açıklık: kule tepesinden ankraja hafif sarkık
  const t = (a - TOWER_X) / (ANCHOR_X - TOWER_X);
  const lin = top + (LAND_Y + 2.2 - top) * t;
  return lin - Math.sin(Math.PI * t) * 4;
}
export const ANCHOR_X = 212;

export interface BridgeParts {
  group: THREE.Group;
  /** kule tepesindeki uyarı ışıkları (yanıp söner) */
  beacons: THREE.MeshBasicMaterial;
}

/**
 * Asma köprü: aerodinamik tabliye kirişi, iki kule (yuvarlak bacaklar, kemerli kirişler),
 * ana kablolar, askı halatları (InstancedMesh), ankraj blokları, korkuluk, aydınlatma direkleri.
 */
export function buildBridge(): BridgeParts {
  const group = new THREE.Group();
  const bucket = new MeshBucket();
  const xsDeck = range(-BRIDGE_HALF - 18, BRIDGE_HALF + 18, 3);

  // tabliye kirişi (kapalı profil): üstü yolun 3 cm altında
  const deckProfile = roundProfile(
    [
      [-11.8, -0.06],
      [-12.5, -0.7],
      [-11.0, -2.1],
      [-6.5, -2.6],
      [6.5, -2.6],
      [11.0, -2.1],
      [12.5, -0.7],
      [11.8, -0.06],
    ],
    0.7,
  );
  bucket.add('deck', sweepX(deckProfile, xsDeck, deckY));
  // dış korkuluk: yuvarlak tırabzan + alt kiriş
  for (const s of [-1, 1]) {
    const rail = roundProfile([[s * 11.55, 1.05], [s * 11.75, 1.05], [s * 11.75, 1.22], [s * 11.55, 1.22]], 0.08, 2);
    bucket.add('steel', sweepX(rail, range(-BRIDGE_HALF, BRIDGE_HALF, 4), deckY));
    const curb = roundProfile([[s * 11.2, -0.05], [s * 11.9, -0.05], [s * 11.9, 0.35], [s * 11.2, 0.35]], 0.12, 2);
    bucket.add('concrete', sweepX(curb, range(-BRIDGE_HALF, BRIDGE_HALF, 4), deckY));
  }
  const post = new THREE.CylinderGeometry(0.045, 0.05, 1.1, 6);
  for (let x = -BRIDGE_HALF; x <= BRIDGE_HALF; x += 2.5) {
    for (const s of [-1, 1]) bucket.add('steel', post.clone(), mat(x, deckY(x) + 0.6, s * 11.65));
  }
  post.dispose();

  // kuleler
  const legShape = roundedRect(3.2, 4.2, 1.2);
  for (const tx of [-TOWER_X, TOWER_X]) {
    for (const s of [-1, 1]) {
      const leg = new THREE.ExtrudeGeometry(legShape, { depth: TOWER_TOP + 6, bevelEnabled: false, curveSegments: 8, steps: 12 });
      leg.rotateX(-Math.PI / 2);
      leg.translate(0, -6, 0);
      const p = leg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const t = Math.max(0, (y + 6) / (TOWER_TOP + 6));
        const k = 1 - 0.32 * t;
        p.setX(i, p.getX(i) * k);
        p.setZ(i, p.getZ(i) * k + s * (15.2 - 2.6 * t));
      }
      leg.translate(tx, 0, 0);
      bucket.add('tower', creased(leg, 0.9));
      // kubbe başlık + temel
      const cap = new THREE.SphereGeometry(1.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.applyMatrix4(mat(tx, TOWER_TOP, s * 12.6, 0, 0, 0, 1.1, 0.9, 1.25));
      bucket.add('tower', cap);
    }
    // su içindeki ayak (lathe)
    const foot = lathe(
      [
        [0.01, -8],
        [7.5, -8],
        [7.8, -1],
        [7.2, 1.6],
        [6.4, 2.2],
        [0.01, 2.2],
      ],
      28,
    );
    foot.scale(0.9, 1, 2.6);
    foot.translate(tx, 0, 0);
    bucket.add('concrete', foot);
    // yatay kirişler: tabliye altı + orta + üst kemer
    for (const y of [deckY(tx) - 3.2, 46]) {
      const beam = new THREE.CapsuleGeometry(1.0, 23, 4, 12);
      const tAtY = (y + 6) / (TOWER_TOP + 6);
      beam.applyMatrix4(mat(tx, y, 0, Math.PI / 2, 0, 0, 1.05, 1 - 0.0 * tAtY, 1.35));
      bucket.add('tower', beam);
    }
    const arch = new THREE.TorusGeometry(11.3, 0.95, 10, 36, Math.PI);
    arch.applyMatrix4(mat(tx, TOWER_TOP - 11.5, 0, 0, Math.PI / 2, 0, 1, 1.1, 1));
    bucket.add('tower', arch);
    const topBeam = new THREE.CapsuleGeometry(1.1, 21.5, 4, 12);
    topBeam.applyMatrix4(mat(tx, TOWER_TOP - 1.2, 0, Math.PI / 2, 0, 0, 1.2, 1, 1));
    bucket.add('tower', topBeam);
  }

  // ana kablolar
  const cableXs = range(-ANCHOR_X, ANCHOR_X, 4);
  for (const s of [-1, 1]) {
    const pts = cableXs.map((x) => {
      const zt = Math.abs(x) <= TOWER_X ? CABLE_Z : CABLE_Z + ((Math.abs(x) - TOWER_X) / (ANCHOR_X - TOWER_X)) * 0.8;
      return new THREE.Vector3(x, cableY(x), s * zt);
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    bucket.add('cable', new THREE.TubeGeometry(curve, 220, 0.42, 8, false));
  }
  // ankraj blokları
  for (const ax of [-ANCHOR_X, ANCHOR_X]) {
    for (const s of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(roundedRect(9, 5, 1.6), { depth: 4.2, bevelEnabled: true, bevelThickness: 0.8, bevelSize: 0.8, bevelSegments: 3, curveSegments: 8 });
      g.rotateX(-Math.PI / 2);
      g.translate(ax + Math.sign(ax) * 2.5, LAND_Y - 2.4, s * 13.2);
      bucket.add('concrete', creased(g, 0.8));
    }
  }
  // yan açıklık ayakları (kıyıda)
  for (const px of [-160, 160]) {
    for (const s of [-1, 1]) {
      const col = new THREE.CapsuleGeometry(1.3, deckY(px) + 4, 4, 14);
      col.applyMatrix4(mat(px, (deckY(px) - 2.6) / 2 - 2, s * 6.5, 0, 0, 0, 1, 1, 1.5));
      bucket.add('concrete', col);
    }
  }

  // aydınlatma direkleri (orta refüj): kıvrık boru + lamba başlığı
  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 6.5, 0),
    new THREE.Vector3(0, 8.2, 0.6),
    new THREE.Vector3(0, 8.4, 1.8),
  ]);
  const poleBase = new THREE.TubeGeometry(poleCurve, 16, 0.1, 6, false);
  const lampBase = new THREE.CapsuleGeometry(0.18, 0.6, 3, 8);
  lampBase.applyMatrix4(mat(0, 8.3, 2.0, Math.PI / 2, 0, 0, 1, 1, 0.55));
  for (let x = -BRIDGE_HALF + 10; x <= BRIDGE_HALF - 10; x += 24) {
    for (const s of [-1, 1]) {
      const m = mat(x, deckY(x) + 0.8, 0, 0, s > 0 ? 0 : Math.PI, 0);
      bucket.add('steel', poleBase.clone(), m);
      bucket.add('lamp', lampBase.clone(), m);
    }
  }
  poleBase.dispose();
  lampBase.dispose();

  const materials: Record<string, THREE.Material> = {
    deck: new THREE.MeshStandardMaterial({ color: '#c9c6bf', roughness: 0.82, side: THREE.DoubleSide }),
    concrete: new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.88, side: THREE.DoubleSide }),
    tower: new THREE.MeshStandardMaterial({ color: '#e7e1d4', roughness: 0.7 }),
    steel: new THREE.MeshStandardMaterial({ color: '#59636e', roughness: 0.45, metalness: 0.6, side: THREE.DoubleSide }),
    cable: new THREE.MeshStandardMaterial({ color: '#c94f3a', roughness: 0.45, metalness: 0.35 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff6df', emissive: '#ffe7b0', emissiveIntensity: 0.6, roughness: 0.3 }),
  };
  for (const m of bucket.build(materials)) {
    if (m.name === 'lamp') m.castShadow = false;
    group.add(m);
  }

  // askı halatları
  const hangers: THREE.Matrix4[] = [];
  for (let x = -ANCHOR_X + 8; x <= ANCHOR_X - 8; x += 6) {
    if (Math.abs(Math.abs(x) - TOWER_X) < 4 || Math.abs(x) > BRIDGE_HALF) continue;
    const top = cableY(x);
    const bot = deckY(x) + 0.2;
    if (top - bot < 1) continue;
    for (const s of [-1, 1]) hangers.push(mat(x, (top + bot) / 2, s * CABLE_Z, 0, 0, 0, 1, top - bot, 1));
  }
  const hangerGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 5, 1, true);
  const hangerMesh = new THREE.InstancedMesh(hangerGeo, new THREE.MeshStandardMaterial({ color: '#3f454c', roughness: 0.5, metalness: 0.5 }), hangers.length);
  hangers.forEach((m, i) => hangerMesh.setMatrixAt(i, m));
  hangerMesh.instanceMatrix.needsUpdate = true;
  hangerMesh.computeBoundingSphere();
  group.add(hangerMesh);

  // kule tepesi uyarı ışıkları
  const beacons = new THREE.MeshBasicMaterial({ color: '#ff3b2f' });
  const bGeo: THREE.BufferGeometry[] = [];
  for (const tx of [-TOWER_X, TOWER_X]) {
    for (const s of [-1, 1]) {
      const b = new THREE.SphereGeometry(0.45, 10, 8);
      b.translate(tx, TOWER_TOP + 1.2, s * 12.6);
      bGeo.push(b);
    }
  }
  const beaconMesh = new THREE.Mesh(mergeGeometries(bGeo, false)!, beacons);
  bGeo.forEach((g) => g.dispose());
  group.add(beaconMesh);
  return { group, beacons };
}
