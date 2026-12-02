import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBucket, creased, lathe, mat, roundedPlan, roundedRect, slab, wrapBand } from '../geo';
import type { Sea } from '../sea';
import { LAND_Y, LOT, inLot, type Track } from './route';
import { AIRPORT_FLAT, fbm, type Terrain } from './terrain';
import { LodInstances } from '../lodInstances';
import { bannerTexture, curtainTexture, houseTexture, runwayTexture } from './textures';

const G = LAND_Y - 0.35; // düz zemin

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------ ağaçlar
function blobCanopy(detail = 2): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blobs: [number, number, number, number][] = [
    [0, 4.2, 0, 2.2],
    [1.1, 3.6, 0.6, 1.5],
    [-0.9, 3.7, -0.7, 1.6],
    [0.2, 5.3, -0.3, 1.4],
  ];
  for (const [x, y, z, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const k = 1 + (fbm(vx * 0.9 + x * 3, vy * 0.9 + vz * 0.7, 2) - 0.5) * 0.28;
      p.setXYZ(i, vx * k + x, vy * k * 0.9 + y, vz * k + z);
    }
    parts.push(g);
  }
  const m = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return creased(m, Math.PI * 0.6);
}

function cypressCanopy(segments = 12): THREE.BufferGeometry {
  return lathe(
    [
      [0.01, 1.6],
      [0.9, 2.2],
      [1.35, 3.6],
      [1.3, 5.6],
      [1.0, 7.4],
      [0.55, 8.7],
      [0.01, 9.4],
    ],
    segments,
  );
}

function trunkGeo(segments = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.22, 0.36, 3.4, segments, 1, true);
  g.translate(0, 1.7, 0);
  return g;
}

interface Placement {
  x: number;
  z: number;
  y: number;
  s: number;
  r: number;
  kind: 0 | 1;
}

function placeTrees(track: Track, terrain: Terrain, count: number, rand: () => number): Placement[] {
  const out: Placement[] = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 25) {
    let x: number;
    let z: number;
    if (out.length < count * 0.6) {
      // yol çevresi
      const i = Math.floor(rand() * track.n);
      const side = rand() < 0.5 ? -1 : 1;
      const off = side * (11 + Math.pow(rand(), 1.6) * 70);
      x = track.x[i] - track.tz[i] * off;
      z = track.z[i] + track.tx[i] * off;
    } else {
      // uzak tepeler
      const west = rand() < 0.55;
      x = west ? -170 - rand() * 650 : 170 + rand() * 650;
      z = (rand() - 0.5) * 900;
    }
    if (Math.abs(x) < 168) continue;
    if (inLot(x, z, 6)) continue;
    if (x > AIRPORT_FLAT.x0 && x < AIRPORT_FLAT.x1 - 10 && z > AIRPORT_FLAT.z0 && z < AIRPORT_FLAT.z1) continue;
    const d = track.distance(x, z, 2);
    if (d < 10.5) continue;
    const y = terrain.height(x, z, d);
    if (y < 2.6) continue;
    const cypress = rand() < (d < 40 ? 0.35 : 0.22);
    out.push({ x, z, y, s: 0.75 + rand() * 0.6, r: rand() * Math.PI * 2, kind: cypress ? 1 : 0 });
  }
  return out;
}

/** Ağaçlar hücreli LOD: yakında detaylı + gölgeli, uzakta sade + gölgesiz, çok uzakta gizli. */
function treeMeshes(list: Placement[], rand: () => number): LodInstances[] {
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5537', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
  const greens = ['#5f9e3e', '#6fae47', '#4f8c3a', '#7bb14d', '#8aa845'].map((c) => new THREE.Color(c));
  const dark = ['#3f7a3a', '#4a8540', '#356b33'].map((c) => new THREE.Color(c));
  const trunks = list.map((p) => ({ matrix: mat(p.x, p.y - 0.2, p.z, 0, p.r, 0, p.s * (p.kind ? 0.8 : 1), p.s * (p.kind ? 0.7 : 1), p.s * (p.kind ? 0.8 : 1)) }));
  const round = list.filter((p) => p.kind === 0).map((p) => ({
    matrix: mat(p.x, p.y - 0.2, p.z, 0, p.r, 0, p.s),
    color: greens[Math.floor(rand() * greens.length)].clone().offsetHSL(0, 0, (rand() - 0.5) * 0.06),
  }));
  const cyp = list.filter((p) => p.kind === 1).map((p) => ({
    matrix: mat(p.x, p.y - 0.2, p.z, 0, p.r, 0, p.s * 0.95, p.s * (0.9 + rand() * 0.35), p.s * 0.95),
    color: dark[Math.floor(rand() * dark.length)].clone(),
  }));
  const opts = { cell: 90, near: 140, far: 1100, receiveShadow: true };
  return [
    new LodInstances(trunks, trunkGeo(8), trunkGeo(4), trunkMat, { ...opts, far: 420 }),
    new LodInstances(round, blobCanopy(2), blobCanopy(1), leafMat, opts),
    new LodInstances(cyp, cypressCanopy(12), cypressCanopy(6), leafMat, opts),
  ];
}

// ------------------------------------------------------------ evler
function houseMeshes(track: Track, terrain: Terrain, rand: () => number, count: number): LodInstances[] {
  const spots: { x: number; z: number; y: number; r: number; s: number; f: number }[] = [];
  let guard = 0;
  while (spots.length < count && guard++ < count * 40) {
    const east = spots.length < count * 0.65;
    const x = east ? 225 + rand() * 300 : -200 - rand() * 230;
    const z = (rand() < 0.5 ? -1 : 1) * (28 + rand() * 230);
    const d = track.distance(x, z, 2);
    if (d < 18) continue;
    const y = terrain.height(x, z, d);
    if (y < 4 || Math.abs(terrain.height(x + 5, z, d) - y) > 2.2 || Math.abs(terrain.height(x, z + 5, d) - y) > 2.2) continue;
    if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < 16)) continue;
    spots.push({ x, z, y, r: Math.round(rand() * 4) * (Math.PI / 2) + (rand() - 0.5) * 0.5, s: 0.8 + rand() * 0.45, f: rand() < 0.3 ? 2 : 1 });
  }
  const wallTex = houseTexture();
  wallTex.repeat.set(1 / 4, 1 / 3);
  const body = slab(roundedRect(10, 8, 1.0), 0, 6, 0.25);
  // tek kat yüksekliği 3 m → texture v metre cinsinden
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-4.9, 0);
  roofShape.lineTo(4.9, 0);
  roofShape.quadraticCurveTo(0.8, 2.5, 0, 2.65);
  roofShape.quadraticCurveTo(-0.8, 2.5, -4.9, 0);
  const roof = new THREE.ExtrudeGeometry(roofShape, { depth: 10.4, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 3, curveSegments: 10 });
  roof.translate(0, 0, -5.2);
  roof.rotateY(Math.PI / 2);
  const roofG = creased(roof, 0.8);
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: wallTex, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
  const walls = ['#f6ead6', '#f3d9c2', '#e9efe9', '#f7e3a8', '#dfe8f2', '#f2d0c4'].map((c) => new THREE.Color(c));
  const tiles = ['#c4553a', '#b64a32', '#d06a45', '#a9442f'].map((c) => new THREE.Color(c));
  const bodyItems = spots.map((p) => ({ matrix: mat(p.x, p.y - 0.6, p.z, 0, p.r, 0, p.s, p.f === 2 ? 1.6 : 1, p.s), color: walls[Math.floor(rand() * walls.length)] }));
  const roofItems = spots.map((p) => ({ matrix: mat(p.x, p.y - 0.6 + 6 * (p.f === 2 ? 1.6 : 1) - 0.1, p.z, 0, p.r, 0, p.s, p.s, p.s), color: tiles[Math.floor(rand() * tiles.length)] }));
  // evler zaten sade: aynı geometri, uzakta yalnızca gölge kapanır
  const opts = { cell: 120, near: 170, far: 1200, receiveShadow: true };
  const bodies = new LodInstances(bodyItems, body, body, wallMat, opts);
  const roofs = new LodInstances(roofItems, roofG, roofG, roofMat, opts);
  return [bodies, roofs];
}

// ------------------------------------------------------------ uçak
function planeModel(): THREE.Group {
  const group = new THREE.Group();
  const bucket = new MeshBucket();
  const fus = lathe(
    [
      [0.01, -18],
      [0.45, -17.6],
      [1.2, -15],
      [1.95, -10],
      [2.1, -4],
      [2.1, 10],
      [1.95, 13.5],
      [1.45, 16],
      [0.75, 17.5],
      [0.01, 18.1],
    ],
    24,
  );
  fus.rotateZ(-Math.PI / 2);
  {
    const p = fus.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      if (x < -8) p.setY(i, p.getY(i) + (-8 - x) * 0.1);
    }
    fus.computeVertexNormals();
  }
  bucket.add('white', fus);
  const wing = (span: number, root: [number, number], tip: [number, number], thick: number) => {
    const s = new THREE.Shape();
    s.moveTo(root[0], 0);
    s.lineTo(tip[0], span);
    s.lineTo(tip[1], span);
    s.lineTo(root[1], 0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: thick * 0.45, bevelSegments: 3 });
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getZ(i)) * 0.06);
    return creased(g, 0.9);
  };
  for (const s of [-1, 1]) {
    const w = wing(s * 17, [3.5, -4], [-5.2, -7.6], 0.35);
    w.translate(0, -0.7, 0);
    bucket.add('wing', w);
    const hs = wing(s * 6, [-13.5, -17.2], [-16.4, -18.2], 0.2);
    hs.translate(0, 1.3, 0);
    bucket.add('wing', hs);
    const eng = lathe(
      [
        [0.01, -2.2],
        [0.7, -2.1],
        [1.05, -1.2],
        [1.1, 0.8],
        [1.0, 1.8],
        [0.85, 2.1],
        [0.01, 2.05],
      ],
      18,
    );
    eng.rotateZ(-Math.PI / 2);
    eng.translate(1.5, -2.0, s * 6.2);
    bucket.add('engine', eng);
    // pencere şeridi
    const win = new THREE.CapsuleGeometry(0.17, 24, 3, 8);
    win.applyMatrix4(mat(-0.5, 0.55, s * 2.03, 0, 0, Math.PI / 2, 1, 1, 0.5));
    bucket.add('dark', win);
    const cock = new THREE.SphereGeometry(0.5, 12, 8);
    cock.applyMatrix4(mat(16.1, 0.75, s * 0.75, 0, s * 0.5, 0.35, 1.2, 0.5, 0.7));
    bucket.add('dark', cock);
  }
  const fin = new THREE.Shape();
  fin.moveTo(-11.5, 0);
  fin.lineTo(-16.6, 7.6);
  fin.lineTo(-18.6, 7.6);
  fin.lineTo(-18.4, 0);
  fin.closePath();
  const finG = new THREE.ExtrudeGeometry(fin, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2 });
  finG.translate(0, 1.2, -0.125);
  bucket.add('tail', creased(finG, 0.9));
  const mats: Record<string, THREE.Material> = {
    white: new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.35, metalness: 0.1 }),
    wing: new THREE.MeshStandardMaterial({ color: '#c9ced5', roughness: 0.45, metalness: 0.3 }),
    engine: new THREE.MeshStandardMaterial({ color: '#e1e4e8', roughness: 0.35, metalness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: '#1f2a38', roughness: 0.2, metalness: 0.5 }),
    tail: new THREE.MeshStandardMaterial({ color: '#2b6cb3', roughness: 0.4 }),
  };
  for (const m of bucket.build(mats)) group.add(m);
  return group;
}

// ------------------------------------------------------------ tekneler
function boatModel(len: number, beam: number, hullColor: string, topColor: string, ferry: boolean): THREE.Group {
  const g = new THREE.Group();
  const bucket = new MeshBucket();
  bucket.add('hull', slab(roundedPlan(-len / 2, len / 2 - beam * 0.6, beam / 2, beam * 0.4, beam * 0.45, beam * 0.8), -1.0, ferry ? 2.8 : 1.4, ferry ? 0.4 : 0.25));
  bucket.add('top', slab(roundedRect(len * 0.55, beam * 0.75, beam * 0.25), ferry ? 1.8 : 0.4, ferry ? 2.2 : 1.1, 0.25), mat(-len * 0.08, 0, 0));
  if (ferry) {
    bucket.add('top', slab(roundedRect(len * 0.35, beam * 0.6, beam * 0.2), 4.0, 1.6, 0.2), mat(-len * 0.05, 0, 0));
    const funnel = lathe([[0.01, 0], [1.0, 0], [0.95, 2.4], [0.7, 2.7], [0.01, 2.7]], 16);
    funnel.translate(-len * 0.18, 5.6, 0);
    bucket.add('funnel', funnel);
  } else {
    const ws = new THREE.SphereGeometry(beam * 0.3, 12, 8);
    ws.applyMatrix4(mat(len * 0.05, 1.4, 0, 0, 0, 0, 1.2, 0.5, 1.4));
    bucket.add('glass', ws);
  }
  const mats: Record<string, THREE.Material> = {
    hull: new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.5 }),
    top: new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.6 }),
    funnel: new THREE.MeshStandardMaterial({ color: '#f2b84b', roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: '#2a3c52', roughness: 0.15, metalness: 0.5 }),
  };
  for (const m of bucket.build(mats)) g.add(m);
  return g;
}

interface Boat {
  obj: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  w: number;
  ph: number;
  draft: number;
  foam?: { halfLength: number; halfBeam: number };
}

// ------------------------------------------------------------ havalimanı
function airport(group: THREE.Group, quality: number): void {
  const bucket = new MeshBucket();
  // terminal
  const tx = -562;
  const plan = roundedRect(40, 150, 9);
  bucket.add('white', slab(plan, G, 12, 0.4), mat(tx, 0, 0));
  const curtain = curtainTexture();
  const band = wrapBand(plan, G + 0.5, G + 11.4, 0.08, 8);
  band.translate(tx, 0, 0);
  // çatı: dalgalı kabuk, doğuya (otoparka) saçak
  const rs = new THREE.Shape();
  rs.moveTo(-24, 0);
  rs.bezierCurveTo(-14, 7, 6, 7.5, 27, 0.8);
  rs.lineTo(27, -0.4);
  rs.bezierCurveTo(6, 6.1, -14, 5.6, -24, -1.2);
  rs.closePath();
  const roof = new THREE.ExtrudeGeometry(rs, { depth: 158, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 3, curveSegments: 24 });
  roof.translate(tx, G + 12.2, -79);
  bucket.add('white', creased(roof, 0.7));
  // destek sütunları (saçak altı)
  for (let z = -70; z <= 70; z += 20) {
    const col = new THREE.CapsuleGeometry(0.35, 11, 3, 10);
    bucket.add('steel', col, mat(tx + 25.5, G + 6, z));
  }
  // kule
  const twx = -612;
  const twz = -128;
  bucket.add('white', lathe([[0.01, 0], [3.4, 0], [2.6, 2.4], [2.1, 26], [2.8, 28.2], [5.1, 30.2], [5.4, 31]], 24), mat(twx, G, twz));
  bucket.add('glassDark', lathe([[5.0, 31], [5.7, 32.6], [5.75, 35.4], [5.1, 36.6]], 24), mat(twx, G, twz));
  bucket.add('white', lathe([[5.4, 36.5], [5.8, 37], [4.2, 38.4], [0.01, 38.9]], 24), mat(twx, G, twz));
  bucket.add('steel', new THREE.CylinderGeometry(0.12, 0.12, 6, 6), mat(twx, G + 41.5, twz));
  // hangarlar (yarım silindir)
  for (const z of [-210, 205]) {
    const hg = new THREE.CylinderGeometry(13, 13, 34, 28, 1, false, 0, Math.PI);
    hg.rotateZ(Math.PI / 2);
    hg.rotateY(Math.PI / 2);
    bucket.add('hangar', hg, mat(-640, G, z));
  }
  // apron + pist + taksi yolu
  const apron = new THREE.PlaneGeometry(130, 560);
  apron.rotateX(-Math.PI / 2);
  bucket.add('apron', apron, mat(-650, G + 0.04, 0), );
  const rw = new THREE.PlaneGeometry(46, 1100);
  rw.rotateX(-Math.PI / 2);
  const uv = rw.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (1100 / 60));
  bucket.add('runway', rw, mat(-745, G + 0.06, 0));
  // otopark kioskü (TikTak)
  const kx = -507;
  bucket.add('white', slab(roundedRect(5, 9, 1.4), G, 3.1, 0.3), mat(kx, 0, 0));
  bucket.add('orange', slab(roundedRect(7.5, 12, 2), G + 3.1, 0.55, 0.25), mat(kx + 0.8, 0, 0));
  for (const z of [-5.2, 5.2]) bucket.add('steel', new THREE.CapsuleGeometry(0.14, 3, 3, 8), mat(kx + 3.9, G + 1.6, z));
  // otopark sınır babaları
  const bollard = new THREE.CapsuleGeometry(0.18, 0.6, 3, 8);
  for (let x = LOT.x0; x <= -470; x += 3.5) {
    for (const z of [LOT.z0 - 0.6, LOT.z1 + 0.6]) bucket.add('orange', bollard.clone(), mat(x, G + 0.5, z));
  }
  for (let z = LOT.z0; z <= LOT.z1; z += 3.25) bucket.add('orange', bollard.clone(), mat(LOT.x0 - 0.6, G + 0.5, z));
  bollard.dispose();

  const rwTex = runwayTexture();
  const mats: Record<string, THREE.Material> = {
    white: new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.55 }),
    steel: new THREE.MeshStandardMaterial({ color: '#8a939c', roughness: 0.4, metalness: 0.6 }),
    glassDark: new THREE.MeshStandardMaterial({ color: '#3a6283', roughness: 0.1, metalness: 0.6 }),
    hangar: new THREE.MeshStandardMaterial({ color: '#b7bec4', roughness: 0.5, metalness: 0.4 }),
    apron: new THREE.MeshStandardMaterial({ color: '#b9b6ad', roughness: 0.9 }),
    runway: new THREE.MeshStandardMaterial({ map: rwTex, roughness: 0.9 }),
    orange: new THREE.MeshStandardMaterial({ color: '#f2a33a', roughness: 0.5 }),
  };
  for (const m of bucket.build(mats)) {
    if (m.name === 'apron' || m.name === 'runway') m.castShadow = false;
    group.add(m);
  }
  const glass = new THREE.Mesh(band, new THREE.MeshStandardMaterial({ map: curtain.map, emissiveMap: curtain.emissive, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.35 }));
  group.add(glass);

  // yazılar
  const banner = (text: string, sub: string | undefined, w: number, h: number, x: number, y: number, z: number, ry: number, color = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: bannerTexture(text, color, sub), transparent: true, depthWrite: false }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
  };
  banner('HAVALİMANI', 'Gelen yolcu · Giden umut', 34, 6.4, tx + 20.2, G + 8.4, 0, Math.PI / 2);
  banner('TikTak', 'Kiralık araç · Dakika işliyor', 9, 1.7, kx + 4.6, G + 4.6, 0, Math.PI / 2, '#ffffff');

  // park halindeki uçak
  const parked = planeModel();
  parked.position.set(-628, G + 3.35, 62);
  group.add(parked);
  if (quality > 0) {
    const parked2 = planeModel();
    parked2.position.set(-632, G + 3.35, -60);
    parked2.rotation.y = 0.15;
    group.add(parked2);
  }
}

export interface Scenery {
  group: THREE.Group;
  update(dt: number, t: number, sea: Sea): void;
  /** Kamera konumuna göre ağaç/ev LOD seçimi. */
  lod(cam: THREE.Vector3): void;
  setShadows(on: boolean): void;
  readonly lods: LodInstances[];
}

/** Ağaçlar, evler, havalimanı, kalkan uçak ve tekneler. quality: 0 düşük, 1 orta, 2 yüksek. */
export function buildScenery(track: Track, terrain: Terrain, quality: number): Scenery {
  const group = new THREE.Group();
  const rand = rng(20261202);
  const trees = placeTrees(track, terrain, [260, 480, 720][quality], rand);
  const lods = [...treeMeshes(trees, rand), ...houseMeshes(track, terrain, rand, [16, 26, 34][quality])];
  for (const l of lods) group.add(l.group);
  airport(group, quality);

  // kalkış yapan uçak
  const flyer = planeModel();
  flyer.visible = false;
  group.add(flyer);

  // tekneler
  const boats: Boat[] = [];
  const ferry = boatModel(24, 8, '#24476e', '#f7f5ef', true);
  boats.push({ obj: ferry, cx: 0, cz: -205, rx: 112, rz: 42, w: 0.05, ph: 0.4, draft: 0.2, foam: { halfLength: 12, halfBeam: 4 } });
  boats.push({ obj: boatModel(7, 2.6, '#f4f1ea', '#e2472f', false), cx: 10, cz: 170, rx: 75, rz: 34, w: -0.16, ph: 2, draft: 0.1 });
  if (quality > 0) boats.push({ obj: boatModel(6, 2.3, '#f6c453', '#f4f1ea', false), cx: -40, cz: -95, rx: 34, rz: 18, w: 0.22, ph: 4, draft: 0.1 });
  for (const b of boats) group.add(b.obj);

  const PLANE_CYCLE = 52;
  return {
    group,
    lods,
    lod(cam: THREE.Vector3) {
      for (const l of lods) l.update(cam);
    },
    setShadows(on: boolean) {
      for (const l of lods) l.setShadows(on);
    },
    update(dt: number, t: number, sea: Sea) {
      // uçak: pistte hızlan → kalk → uzaklaş
      const ct = (t + 20) % PLANE_CYCLE;
      if (ct < 2 || ct > 36) flyer.visible = false;
      else {
        flyer.visible = true;
        let z: number;
        let y = G + 3.35;
        let pitch = 0;
        if (ct < 15) {
          const k = ct - 2;
          z = 440 - 0.5 * 5.4 * k * k;
        } else {
          const k = ct - 15;
          z = 440 - 0.5 * 5.4 * 169 - 70 * k;
          y += k * k * 0.6;
          pitch = Math.min(0.2, k * 0.05);
        }
        flyer.position.set(-745, y, z);
        flyer.rotation.set(0, Math.PI / 2, pitch);
      }
      // tekneler
      let foamSet = false;
      for (const b of boats) {
        const a = t * b.w + b.ph;
        const x = b.cx + Math.cos(a) * b.rx;
        const z = b.cz + Math.sin(a) * b.rz;
        const dx = -Math.sin(a) * b.rx * Math.sign(b.w);
        const dz = Math.cos(a) * b.rz * Math.sign(b.w);
        const h = Math.atan2(dz, dx);
        b.obj.position.set(x, sea.heightAt(x, z, t) - b.draft, z);
        b.obj.rotation.set(Math.sin(t * 1.3 + b.ph) * 0.03, -h, Math.sin(t * 0.9 + b.ph) * 0.025);
        if (b.foam && !foamSet) {
          foamSet = true;
          sea.setShip({ x, z, heading: h, halfLength: b.foam.halfLength, halfBeam: b.foam.halfBeam, wake: 0.35, wash: 0 });
        }
      }
      void dt;
    },
  };
}
