import * as THREE from 'three';
import { MeshBucket, creased, mat, roundedRect, slab } from '../geo';
import type { Sea } from '../sea';
import { buildBridge, roundProfile, sweepX } from './bridge';
import { BRIDGE_HALF, CARRIAGE, HOME, LAND_Y, LOT, PAVE_X1, ROAD_HW, TOLL_X, Track, ZONE_X, deckY } from './route';
import { buildScenery, type Scenery } from './scenery';
import { Terrain } from './terrain';
import { ROAD_REPEAT, limitTexture, lotTexture, roadTexture, signTexture, stripeTexture, type SignSpec } from './textures';

const G = LAND_Y - 0.35;
const ROAD_LIFT = 0.05;

/** Yol şeridi (u enine, v boyuna) + kenar etekleri (set/tabliye kenarını kapatır). */
function roadGeometry(track: Track): { road: THREE.BufferGeometry; skirt: THREE.BufferGeometry } {
  const n = track.n;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const sk: number[] = [];
  const skIdx: number[] = [];
  for (let k = 0; k <= n; k++) {
    const i = k % n;
    const x = track.x[i];
    const z = track.z[i];
    const rx = -track.tz[i];
    const rz = track.tx[i];
    const lx = x - rx * ROAD_HW;
    const lz = z - rz * ROAD_HW;
    const qx = x + rx * ROAD_HW;
    const qz = z + rz * ROAD_HW;
    const ly = deckY(lx) + ROAD_LIFT;
    const qy = deckY(qx) + ROAD_LIFT;
    pos.push(lx, ly, lz, qx, qy, qz);
    const v = (k * track.step) / ROAD_REPEAT;
    uv.push(0, v, 1, v);
    sk.push(lx, ly, lz, lx, ly - 1.6, lz, qx, qy, qz, qx, qy - 1.6, qz);
    if (k > 0) {
      const a = (k - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      const b = (k - 1) * 4;
      skIdx.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
      skIdx.push(b + 2, b + 6, b + 3, b + 3, b + 6, b + 7);
    }
  }
  const road = new THREE.BufferGeometry();
  road.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  road.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  road.setIndex(idx);
  road.computeVertexNormals();
  // normaller yukarı baksın (sarım ters olabilir)
  const nr = road.attributes.normal;
  if (nr.getY(0) < 0) {
    const ix = road.index!.array as Uint32Array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    road.computeVertexNormals();
  }
  const skirt = new THREE.BufferGeometry();
  skirt.setAttribute('position', new THREE.Float32BufferAttribute(sk, 3));
  skirt.setIndex(skIdx);
  skirt.computeVertexNormals();
  return { road, skirt };
}

/** Güzergâh boyunca profil süpürme (lat, dy) — include(i) bayrağına göre parçalı. */
function sweepTrack(track: Track, profile: [number, number][], include: (i: number) => boolean, stride = 1): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const n = track.n;
  let run: number[] = [];
  const flush = () => {
    if (run.length >= 2) {
      const m = profile.length + 1;
      const pos: number[] = [];
      const idx: number[] = [];
      run.forEach((i, r) => {
        const rx = -track.tz[i];
        const rz = track.tx[i];
        for (let k = 0; k < m; k++) {
          const [lat, dy] = profile[k % profile.length];
          const x = track.x[i] + rx * lat;
          const z = track.z[i] + rz * lat;
          pos.push(x, deckY(x) + dy, z);
        }
        if (r > 0) {
          const a = (r - 1) * m;
          const b = r * m;
          for (let k = 0; k < m - 1; k++) idx.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      out.push(g);
    }
    run = [];
  };
  // döngünün başlangıcı dahil edilmeyen bir noktadan başla (dikiş olmasın)
  let start = 0;
  while (start < n && include(start)) start++;
  for (let k = 0; k <= n; k += stride) {
    const i = (start + k) % n;
    if (include(i)) run.push(i);
    else flush();
  }
  flush();
  return out;
}

interface Arm {
  lift: THREE.Group;
  east: boolean;
  open: number;
  lamp: THREE.Mesh;
}

export interface VehicleSet {
  count: number;
  x: Float32Array;
  z: Float32Array;
}

/**
 * TikTuk haritası: arazi (iki yaka), yol, bariyerler, gişe, tabelalar, otopark,
 * asma köprü ve manzara. update(): gişe kolları, uyarı ışıkları, uçak ve tekneler.
 */
export class TikTukWorld {
  readonly group = new THREE.Group();
  readonly track = new Track();
  readonly terrain = new Terrain(this.track);
  readonly scenery: Scenery;
  private arms: Arm[] = [];
  private beacons: THREE.MeshBasicMaterial;
  private green = new THREE.MeshBasicMaterial({ color: '#36e07a' });
  private red = new THREE.MeshBasicMaterial({ color: '#ff4a3a' });
  private zoneMat!: THREE.MeshBasicMaterial;
  private homePin = new THREE.Group();
  private homePinY = 0;
  private owned: { dispose(): void }[] = [];

  constructor(quality: 0 | 1 | 2) {
    const step = [14, 11, 9][quality];
    this.group.add(this.terrain.build(-1150, -118, -700, 700, step));
    this.group.add(this.terrain.build(118, 1100, -700, 700, step));

    const roadTex = roadTexture();
    const { road, skirt } = roadGeometry(this.track);
    const roadMesh = new THREE.Mesh(road, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);
    this.group.add(new THREE.Mesh(skirt, new THREE.MeshStandardMaterial({ color: '#bdb6a8', roughness: 0.9, side: THREE.DoubleSide })));

    // otopark zemini
    const lotGeo = new THREE.PlaneGeometry(PAVE_X1 - LOT.x0, LOT.z1 - LOT.z0);
    lotGeo.rotateX(-Math.PI / 2);
    const lot = new THREE.Mesh(lotGeo, new THREE.MeshStandardMaterial({ map: lotTexture(), roughness: 0.9 }));
    lot.position.set((LOT.x0 + PAVE_X1) / 2, LAND_Y + 0.03, (LOT.z0 + LOT.z1) / 2);
    lot.receiveShadow = true;
    this.group.add(lot);

    const bucket = new MeshBucket();
    this.barriers(bucket);
    this.toll(bucket);
    this.signs(bucket);
    const mats: Record<string, THREE.Material> = {
      concrete: new THREE.MeshStandardMaterial({ color: '#dcd6cb', roughness: 0.85, side: THREE.DoubleSide }),
      steel: new THREE.MeshStandardMaterial({ color: '#9aa3ab', roughness: 0.35, metalness: 0.7, side: THREE.DoubleSide }),
      white: new THREE.MeshStandardMaterial({ color: '#f5f2ec', roughness: 0.5 }),
      glass: new THREE.MeshStandardMaterial({ color: '#4d7ea3', roughness: 0.1, metalness: 0.5 }),
      yellow: new THREE.MeshStandardMaterial({ color: '#f2c23a', roughness: 0.6 }),
      blue: new THREE.MeshStandardMaterial({ color: '#1e4f8a', roughness: 0.5 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#fff7e2', emissive: '#fff0c8', emissiveIntensity: 0.9 }),
    };
    for (const m of bucket.build(mats)) this.group.add(m);

    const bridge = buildBridge();
    this.beacons = bridge.beacons;
    this.group.add(bridge.group);

    this.scenery = buildScenery(this.track, this.terrain, quality);
    this.group.add(this.scenery.group);
    this.zoneAndHome();
  }

  // ------------------------------------------------------------ hizmet alanı sınırı + ev
  /** Yerde kırmızı kesikli sınır, hafif parlayan “geofence” perdesi, uyarı levhası ve 300 m ötede kaptanın evi. */
  private zoneAndHome(): void {
    const g = new THREE.Group();
    g.name = 'service-zone';
    const dashMat = new THREE.MeshBasicMaterial({ color: '#ff3b2f' });
    const dash = new THREE.CapsuleGeometry(0.35, 3.2, 2, 8);
    dash.rotateX(Math.PI / 2);
    this.owned.push(dashMat, dash);
    const n = 52;
    const dashes = new THREE.InstancedMesh(dash, dashMat, n);
    for (let i = 0; i < n; i++) {
      const z = -156 + i * 6.1;
      dashes.setMatrixAt(i, mat(ZONE_X, this.terrain.height(ZONE_X, z) + 0.25, z));
    }
    dashes.computeBoundingSphere();
    g.add(dashes);
    // perde: alttan yukarı sönen kırmızı ışık
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 64;
    const cx = c.getContext('2d')!;
    const grad = cx.createLinearGradient(0, 64, 0, 0);
    grad.addColorStop(0, 'rgba(255,70,50,0.75)');
    grad.addColorStop(1, 'rgba(255,70,50,0)');
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 4, 64);
    const tex = new THREE.CanvasTexture(c);
    this.zoneMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(316, 7, 1, 1), this.zoneMat);
    curtain.rotation.y = Math.PI / 2;
    curtain.position.set(ZONE_X, LAND_Y + 2.6, 0);
    curtain.name = 'zone-curtain';
    this.owned.push(tex, curtain.geometry);
    g.add(curtain);
    // uyarı levhası (dönüş cebinin ucunda, gelen sürücüye bakar)
    const post = new THREE.CapsuleGeometry(0.16, 4.2, 3, 8);
    const postMat = new THREE.MeshStandardMaterial({ color: '#9aa3ab', roughness: 0.35, metalness: 0.7 });
    this.owned.push(post, postMat);
    for (const dz of [-3.2, 3.2]) {
      const m = new THREE.Mesh(post, postMat);
      m.position.set(ZONE_X - 2, LAND_Y + 2.2, dz);
      g.add(m);
    }
    const signTex = signTexture({ title: 'HİZMET ALANI SONU', sub: 'Bu bölgede TikTuk park edilemez', bg: '#c42b22' }, 7.4 / 2.2);
    const signMat = signMaterial(signTex);
    const signGeo = new THREE.PlaneGeometry(7.4, 2.2);
    signGeo.rotateY(-Math.PI / 2);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(ZONE_X - 2.1, LAND_Y + 4.3, 0);
    sign.name = 'zone-sign';
    this.owned.push(signTex, signMat, signGeo);
    g.add(sign);

    // kaptanın evi: yuvarlak hatlı, sıcak renkli; üstünde süzülen konum iğnesi
    const hy = this.terrain.height(HOME.x, HOME.z);
    const home = new THREE.Group();
    home.name = 'captain-home';
    home.position.set(HOME.x, hy - 0.4, HOME.z);
    home.rotation.y = Math.PI / 2; // kapı batıya, köprüye bakar
    const wall = new THREE.MeshStandardMaterial({ color: '#f3d9b1', roughness: 0.8 });
    const roofM = new THREE.MeshStandardMaterial({ color: '#c4502f', roughness: 0.7 });
    const wood = new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffcf6a', emissiveIntensity: 0.5, roughness: 0.3 });
    const body = slab(roundedRect(12, 9, 1.2), 0, 6.5, 0.3);
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-6.9, 0);
    roofShape.lineTo(6.9, 0);
    roofShape.quadraticCurveTo(1, 3.6, 0, 3.8);
    roofShape.quadraticCurveTo(-1, 3.6, -6.9, 0);
    const roof = new THREE.ExtrudeGeometry(roofShape, { depth: 10, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.3, bevelSegments: 3, curveSegments: 10 });
    roof.translate(0, 6.4, -5);
    const chimney = new THREE.CylinderGeometry(0.55, 0.65, 3, 14);
    chimney.translate(3.4, 9.2, 1.5);
    const door = slab(roundedRect(1.6, 0.25, 0.12), 0, 2.6, 0.06);
    door.translate(0, 0, 4.6);
    const win = new THREE.SphereGeometry(0.9, 16, 10);
    win.scale(1, 1, 0.25);
    this.owned.push(wall, roofM, wood, glass, body, roof, chimney, door, win);
    home.add(new THREE.Mesh(body, wall), new THREE.Mesh(roof, roofM), new THREE.Mesh(chimney, roofM), new THREE.Mesh(door, wood));
    for (const [x, y] of [[-3.6, 3.8], [3.6, 3.8], [-3.6, 1.6], [3.6, 1.6]]) {
      const w = new THREE.Mesh(win, glass);
      w.position.set(x, y, 4.55);
      home.add(w);
    }
    for (const o of home.children) (o as THREE.Mesh).castShadow = true;
    g.add(home);
    // konum iğnesi (uzaktan görünsün diye büyük; sis etkilemesin)
    const pinMat = new THREE.MeshBasicMaterial({ color: '#ff5a4a', fog: false });
    const pinHead = new THREE.SphereGeometry(3.2, 20, 14);
    const pinTip = new THREE.ConeGeometry(2.1, 5.2, 18);
    pinTip.rotateX(Math.PI);
    pinTip.translate(0, -4, 0);
    const dot = new THREE.SphereGeometry(1.3, 14, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
    this.owned.push(pinMat, pinHead, pinTip, dot, dotMat);
    const d = new THREE.Mesh(dot, dotMat);
    d.position.z = 2.2;
    d.scale.z = 0.4;
    this.homePin.add(new THREE.Mesh(pinHead, pinMat), new THREE.Mesh(pinTip, pinMat), d);
    this.homePinY = hy + 22;
    this.homePin.position.set(HOME.x, this.homePinY, HOME.z);
    this.homePin.name = 'home-pin';
    g.add(this.homePin);
    this.group.add(g);
  }

  // ------------------------------------------------------------ bariyerler
  private barriers(b: MeshBucket): void {
    const t = this.track;
    // orta refüj: New Jersey profili (gişe adası hariç)
    const nj = roundProfile(
      [
        [-0.32, -0.05],
        [-0.24, 0.14],
        [-0.11, 0.82],
        [0.11, 0.82],
        [0.24, 0.14],
        [0.32, -0.05],
      ],
      0.08,
    );
    const xs = (a: number, c: number) => {
      const out: number[] = [];
      for (let x = a; x < c; x += 4) out.push(x);
      out.push(c);
      return out;
    };
    b.add('concrete', sweepX(nj, xs(-383, TOLL_X - 9), deckY));
    b.add('concrete', sweepX(nj, xs(TOLL_X + 9, 233), deckY));
    // dış korkuluk (otoparka açılan uç ve gişe hariç), köprüde tabliye korkuluğu var
    const nearToll = (i: number) => Math.abs(t.x[i] - TOLL_X) < 10;
    const outer = (i: number) => {
      const s = i * t.step;
      if (s < 26 || s > t.length - 26) return false;
      if (nearToll(i)) return false;
      return Math.abs(t.x[i]) > BRIDGE_HALF - 2;
    };
    const lat = ROAD_HW + 0.35;
    const beam = roundProfile([[lat, 0.42], [lat + 0.12, 0.42], [lat + 0.12, 0.78], [lat, 0.78]], 0.05, 2);
    for (const g of sweepTrack(t, beam, outer)) b.add('steel', g);
    const post = new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6);
    for (let i = 0; i < t.n; i += 2) {
      if (!outer(i)) continue;
      const x = t.x[i] - t.tz[i] * (lat + 0.2);
      const z = t.z[i] + t.tx[i] * (lat + 0.2);
      b.add('steel', post.clone(), mat(x, deckY(x) + 0.4, z));
    }
    post.dispose();
    // ceplerde iç bordür
    const inner = (i: number) => (t.x[i] < -383 || t.x[i] > 233) && !(i * t.step < 8 || i * t.step > t.length - 8);
    const curb = roundProfile([[-ROAD_HW - 0.45, -0.2], [-ROAD_HW + 0.02, -0.2], [-ROAD_HW + 0.02, 0.16], [-ROAD_HW - 0.45, 0.16]], 0.1, 2);
    for (const g of sweepTrack(t, curb, inner)) b.add('concrete', g);
  }

  // ------------------------------------------------------------ gişe
  private toll(b: MeshBucket): void {
    const x = TOLL_X;
    const top = LAND_Y + 6.4;
    b.add('blue', slab(roundedRect(8.5, 36, 2.6), top, 1.1, 0.4), mat(x, 0, 0));
    // kanopi altı ışık şeritleri
    for (const z of [-8, -4, 4, 8]) {
      const l = new THREE.CapsuleGeometry(0.12, 5.5, 3, 8);
      b.add('lamp', l, mat(x, top - 0.05, z, 0, 0, Math.PI / 2));
    }
    // adalar + kabinler + sütunlar
    for (const z of [-11.6, 0, 11.6]) {
      b.add('yellow', slab(roundedRect(14, 2.5, 1.1), G, 0.62, 0.18), mat(x, 0, z));
      b.add('white', slab(roundedRect(3.6, 1.8, 0.7), LAND_Y + 0.25, 1.1, 0.2), mat(x + 0.6, 0, z));
      b.add('glass', slab(roundedRect(3.3, 1.55, 0.6), LAND_Y + 1.3, 1.5, 0.15), mat(x + 0.6, 0, z));
      b.add('white', slab(roundedRect(3.9, 2.1, 0.8), LAND_Y + 2.8, 0.35, 0.15), mat(x + 0.6, 0, z));
      for (const dx of [-3, 3]) b.add('white', new THREE.CapsuleGeometry(0.32, top - LAND_Y - 0.6, 3, 10), mat(x + dx, (top + LAND_Y) / 2 + 0.2, z));
    }
    // fascia tabelası (iki yön)
    for (const dir of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(11, 2.4);
      geo.rotateY(dir < 0 ? -Math.PI / 2 : Math.PI / 2);
      const spec: SignSpec = { title: 'GİŞELER', sub: 'HGS · Köprü geçişi 147,50 ₺ · Dönüşü de', bg: '#1e4f8a' };
      const m = new THREE.Mesh(geo, signMaterial(signTexture(spec, 11 / 2.4)));
      m.position.set(x + dir * 4.47, top + 0.55, dir * CARRIAGE * -1);
      this.group.add(m);
    }
    // bariyer kolları: her şeritte bir kol, adadan şerit ortasına
    const stripe = stripeTexture();
    stripe.repeat.set(1, 3);
    const armGeo = new THREE.CapsuleGeometry(0.08, 4.4, 3, 8);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 0, 2.45);
    const armMat = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5 });
    const housing = creased(new THREE.CapsuleGeometry(0.25, 0.6, 3, 10), 1);
    const lampGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const arms: [number, number, boolean][] = [
      [1.25, 1, true],
      [10.35, -1, true],
      [-1.25, -1, false],
      [-10.35, 1, false],
    ];
    for (const [z, dir, east] of arms) {
      const ax = east ? x - 2.2 : x + 3.4; // kabinden önce
      b.add('yellow', housing.clone(), mat(ax, LAND_Y + 0.6, z));
      const pivot = new THREE.Group();
      pivot.position.set(ax, LAND_Y + 1.05, z);
      pivot.rotation.y = dir > 0 ? 0 : Math.PI;
      const lift = new THREE.Group();
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.castShadow = true;
      lift.add(arm);
      pivot.add(lift);
      this.group.add(pivot);
      const lamp = new THREE.Mesh(lampGeo, this.red);
      lamp.position.set(ax, top - 0.35, z + dir * 3);
      this.group.add(lamp);
      this.arms.push({ lift, east, open: 0, lamp });
    }
    housing.dispose();
  }

  // ------------------------------------------------------------ tabelalar
  private signs(b: MeshBucket): void {
    const gantries: [number, boolean, SignSpec][] = [
      [-365, true, { title: 'KÖPRÜ', sub: 'Karşı yaka 1 km · Orada da bir şey yok', arrow: 'up' }],
      [-205, true, { title: 'ASMA KÖPRÜ', sub: 'Geçiş ücretlidir. Dönüşü de.', arrow: 'up' }],
      [214, true, { title: 'EV · 400 m', sub: 'Kaptan, neredeyse geldin!', arrow: 'up' }],
      [205, false, { title: 'HAVALİMANI', sub: 'Köprü yine ücretli · Ev arkanda kaldı', arrow: 'up' }],
      [-330, false, { title: 'TikTuk İADE', sub: 'Eve 300 m kalmıştı. Tebrikler.', arrow: 'up', bg: '#c4621c' }],
    ];
    const post = new THREE.CapsuleGeometry(0.22, 7.6, 3, 10);
    for (const [x, east, spec] of gantries) {
      const zc = east ? CARRIAGE : -CARRIAGE;
      const face = east ? -1 : 1;
      for (const dz of [-5.5, 5.5]) b.add('steel', post.clone(), mat(x, LAND_Y + 4.0, zc + dz));
      const truss = new THREE.CapsuleGeometry(0.16, 11, 3, 8);
      for (const y of [7.2, 9.6]) b.add('steel', truss.clone(), mat(x - face * 0.35, LAND_Y + y, zc, Math.PI / 2, 0, 0));
      truss.dispose();
      const back = new THREE.ExtrudeGeometry(roundedRect(9.9, 3.1, 0.4), { depth: 0.18, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
      back.rotateY(Math.PI / 2);
      b.add('steel', creased(back, 0.8), mat(face < 0 ? x + 0.06 : x - 0.24, deckY(x) + 8.4, zc));
      const geo = new THREE.PlaneGeometry(9.7, 2.9);
      geo.rotateY(face < 0 ? -Math.PI / 2 : Math.PI / 2);
      const m = new THREE.Mesh(geo, signMaterial(signTexture(spec, 9.7 / 2.9)));
      m.position.set(x + face * 0.02, deckY(x) + 8.4, zc);
      this.group.add(m);
    }
    post.dispose();

    // yol kenarı levhaları: [x, doğu yönü mü, tür]
    const small: [number, number, boolean, SignSpec | string][] = [
      [-300, CARRIAGE, true, { title: 'GİŞE 500 m', sub: 'HGS · OGS · Gözyaşı', bg: '#1e4f8a' }],
      [-232, CARRIAGE, true, '120'],
      [205, CARRIAGE, true, { title: 'Kaptanın Mahallesi', sub: 'Hoş geldin! (Şimdilik)', bg: '#7a4a26' }],
      [-215, -CARRIAGE, false, { title: 'Hiçbir Yer', sub: '0 km', bg: '#7a4a26' }],
      [-420, -18, false, { title: 'OTOPARK', sub: 'Kiralık araç iade', bg: '#1e4f8a' }],
      [240, -CARRIAGE, false, '90'],
    ];
    const pole = new THREE.CapsuleGeometry(0.07, 2.6, 3, 8);
    const proj = { i: 0, s: 0, lat: 0, tx: 0, tz: 0 };
    for (const [x, z, , spec] of small) {
      this.track.project(x, z, -1, proj);
      const i = proj.i;
      const tx = this.track.tx[i];
      const tz = this.track.tz[i];
      const off = ROAD_HW + 1.7;
      const px = this.track.x[i] - tz * off;
      const pz = this.track.z[i] + tx * off;
      const py = deckY(px);
      if (Math.abs(px) < BRIDGE_HALF) continue;
      const ry = Math.atan2(-tx, -tz);
      b.add('steel', pole.clone(), mat(px, py + 1.4, pz));
      const round = typeof spec === 'string';
      const w = round ? 1.1 : 2.6;
      const hgt = round ? 1.1 : 1.6;
      const geo = new THREE.PlaneGeometry(w, hgt);
      const m = new THREE.Mesh(geo, signMaterial(round ? limitTexture(spec) : signTexture(spec, w / hgt)));
      m.position.set(px, py + 3.1, pz);
      m.rotation.y = ry;
      this.group.add(m);
      const backGeo = new THREE.PlaneGeometry(w * 0.96, hgt * 0.96);
      backGeo.rotateY(Math.PI);
      backGeo.translate(0, 0, -0.02);
      const back = new THREE.Mesh(backGeo, new THREE.MeshStandardMaterial({ color: '#8d959c', roughness: 0.5, metalness: 0.5 }));
      back.position.copy(m.position);
      back.rotation.y = ry;
      this.group.add(back);
    }
    pole.dispose();
  }

  // ------------------------------------------------------------ çerçeve
  update(dt: number, t: number, sea: Sea, vehicles: VehicleSet[]): void {
    this.scenery.update(dt, t, sea);
    this.zoneMat.opacity = 0.55 + Math.sin(t * 2.4) * 0.25;
    this.homePin.position.y = this.homePinY + Math.sin(t * 2) * 1.2;
    this.homePin.rotation.y = t * 0.8;
    this.beacons.color.setRGB(Math.sin(t * 3) > 0.2 ? 1 : 0.25, 0.1, 0.08);
    // gişe kolları: yaklaşan araç varsa kalk
    let eastNear = false;
    let westNear = false;
    for (const v of vehicles) {
      for (let k = 0; k < v.count; k++) {
        const x = v.x[k];
        const z = v.z[k];
        if (Math.abs(z) > 14) continue;
        if (z > 0 && x > TOLL_X - 42 && x < TOLL_X + 4) eastNear = true;
        else if (z < 0 && x < TOLL_X + 42 && x > TOLL_X - 4) westNear = true;
      }
    }
    for (const a of this.arms) {
      const want = (a.east ? eastNear : westNear) ? 1 : 0;
      a.open += Math.max(-dt * 0.9, Math.min(dt * 2.6, want - a.open));
      const e = a.open * a.open * (3 - 2 * a.open);
      a.lift.rotation.x = -e * 1.45;
      a.lamp.material = a.open > 0.8 ? this.green : this.red;
    }
  }

  dispose(): void {
    this.green.dispose();
    this.red.dispose();
    this.zoneMat.dispose();
    for (const o of this.owned) o.dispose();
  }
}

function signMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.45, transparent: false, alphaTest: 0.5 });
}
