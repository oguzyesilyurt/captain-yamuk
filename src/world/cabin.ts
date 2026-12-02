import * as THREE from 'three';
import { jacketGeometry } from './captain';
import { floorTexture } from './cabinTextures';
import { MeshBucket, creased, lathe, mat, rod, roundedRect } from './geo';
import { Room, V, rbox, type MatSet } from './room';

/*
 * Kaptan kabini: oyuncak maket (diorama) tarzı oda. Ortak kabuk (duvar solması, zemin, kapı,
 * pencere) Room'dan gelir; burada yalnızca kabine özel eşyalar kurulur.
 */

export const W = 3.6; // iç yarı genişlik (x)
export const D = 2.8; // iç yarı derinlik (z)

export interface Spot {
  x: number;
  z: number;
  /** Etkileşim yarıçapı */
  r: number;
  /** Karakterin dönmesi gereken nokta */
  look: { x: number; z: number };
}

export interface TrophyInfo {
  xp: number;
}

export class Cabin extends Room {
  readonly spots: Record<'painting' | 'shelf' | 'computer', Spot>;
  /** Tablo menteşesi (çivi): rotation.z ile eğilir */
  readonly painting = new THREE.Group();
  /** Yamuk halı (Yamukluk Avı'nda düzeltilebilir) */
  readonly rug: THREE.Mesh;
  private hourHand = new THREE.Group();
  private minuteHand = new THREE.Group();
  private screenMat!: THREE.MeshBasicMaterial;

  constructor(trophies: TrophyInfo[], total: number) {
    super({ w: W, d: D, floor: floorTexture });
    this.rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.73), this.shared.get('rug'));
    this.rug.rotation.set(-Math.PI / 2, 0, 0.12); // elbette yamuk
    this.rug.position.set(0.3, 0.02, 0.55);
    this.rug.receiveShadow = true;
    this.group.add(this.rug);
    this.buildWalls(trophies, total);
    this.buildFurniture();
    this.spots = {
      painting: { x: -0.78, z: -2.1, r: 0.95, look: { x: -0.78, z: -D } },
      shelf: { x: -2.2, z: -2.15, r: 0.95, look: { x: -2.2, z: -D } },
      computer: { x: 0.85, z: -1.3, r: 0.8, look: { x: 0.85, z: -D } },
    };
  }

  // ---------------------------------------------------------------- duvarlar
  private buildWalls(trophies: TrophyInfo[], total: number): void {
    this.addWall('n', [[0.15, 1.0, 1.65, 1.95]], (g, m) => {
      this.window(g, m, 0.9, 1.475, 1.5, 0.95);
      this.shelfDecor(g, m, trophies, total);
      this.paintingDecor(g, m);
      this.lifeRing(g, m);
    });
    this.addWall('s', [Room.doorHole(-2.0)], (g, m) => this.door(g, m, -2.0), 'paintAlt');
    this.addWall('w', [], (g, m) => this.westDecor(g, m));
    this.addWall('e', [], () => {}, 'paintAlt');
  }

  private shelfDecor(g: THREE.Group, m: MatSet, trophies: TrophyInfo[], total: number): void {
    const b = new MeshBucket();
    const cx = -2.2;
    const ys = [1.2, 1.64];
    for (const y of ys) {
      b.add('wood', rbox(1.45, 0.05, 0.27, 0.02), mat(cx, y, 0.14));
      for (const dx of [-0.6, 0.6]) b.add('woodDark', rbox(0.04, 0.16, 0.2, 0.015), mat(cx + dx, y - 0.1, 0.1));
    }
    const per = Math.ceil(total / ys.length);
    for (let i = 0; i < total; i++) {
      const row = Math.floor(i / per);
      const col = i % per;
      const x = cx + (col - (per - 1) / 2) * 0.27;
      const y = ys[row] + 0.025;
      const t = trophies[i];
      if (t) this.trophy(b, x, y, 0.15, t.xp, i);
      else b.add('plaque', rbox(0.1, 0.13, 0.02, 0.008), mat(x, y + 0.065, 0.06, -0.12));
    }
    for (const mesh of b.build(m.all())) g.add(mesh);
  }

  /** Kupa: lathe gövde + kulplar + ahşap kaide. Ödülün büyüklüğü XP'ye göre altın/gümüş/bronz. */
  private trophy(b: MeshBucket, x: number, y: number, z: number, xp: number, i: number): void {
    const metal = xp >= 80 ? 'gold' : xp >= 40 ? 'silver' : 'bronze';
    const s = xp >= 80 ? 1.15 : xp >= 40 ? 1 : 0.9;
    b.add('woodDark', rbox(0.12 * s, 0.05, 0.1 * s, 0.015), mat(x, y + 0.025, z));
    const cup = lathe(
      [[0, 0], [0.045, 0], [0.045, 0.012], [0.018, 0.03], [0.012, 0.08], [0.03, 0.1], [0.058, 0.14], [0.068, 0.2], [0.062, 0.202], [0.052, 0.165], [0, 0.15]].map(
        ([r, h]) => [r * s, h * s] as [number, number],
      ),
      22,
    );
    b.add(metal, cup, mat(x, y + 0.05, z, 0, i * 0.7));
    for (const sx of [-1, 1]) {
      const hnd = new THREE.TorusGeometry(0.03 * s, 0.007 * s, 6, 12, Math.PI);
      b.add(metal, hnd, mat(x + sx * 0.062 * s, y + 0.05 + 0.15 * s, z, 0, 0, -sx * Math.PI / 2));
    }
    if (i % 3 === 1) b.add(metal, new THREE.SphereGeometry(0.02 * s, 10, 8), mat(x, y + 0.05 + 0.22 * s, z));
  }

  private paintingDecor(g: THREE.Group, m: MatSet): void {
    const p = this.painting;
    p.position.set(-0.78, 2.08, 0.03);
    g.add(p);
    const fw = 0.88;
    const fh = 0.64;
    const outer = roundedRect(fw, fh, 0.06);
    outer.holes.push(new THREE.Path(roundedRect(fw - 0.12, fh - 0.12, 0.02).getPoints(6)));
    const fr = new THREE.ExtrudeGeometry(outer, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
    const frame = new THREE.Mesh(creased(fr, 0.5), m.get('gold'));
    frame.position.set(0, -0.12 - fh / 2, 0.01);
    frame.castShadow = true;
    p.add(frame);
    const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(fw - 0.1, fh - 0.1), m.get('painting'));
    canvasMesh.position.set(0, -0.12 - fh / 2, 0.018);
    p.add(canvasMesh);
    // çivi + ip
    p.add(new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), m.get('metal')));
    for (const sx of [-1, 1]) p.add(new THREE.Mesh(rod(V(0, 0, 0.01), V(sx * 0.3, -0.13, 0.02), 0.005, 4), m.get('dark')));
  }

  private lifeRing(g: THREE.Group, m: MatSet): void {
    const b = new MeshBucket();
    const x = 2.3;
    const y = 1.6;
    for (let i = 0; i < 4; i++) {
      const tor = new THREE.TorusGeometry(0.24, 0.07, 12, 10, Math.PI / 2);
      b.add(i % 2 ? 'white' : 'orange', tor, mat(x, y, 0.08, 0, 0, (i * Math.PI) / 2));
    }
    // ip sargıları
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const r = new THREE.TorusGeometry(0.075, 0.009, 6, 14);
      b.add('sheet', r, mat(x + Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, 0.08, 0, Math.PI / 2, a));
    }
    b.add('metal', new THREE.SphereGeometry(0.02, 8, 6), mat(x, y + 0.34, 0.03));
    for (const mesh of b.build(m.all())) g.add(mesh);
  }

  private westDecor(g: THREE.Group, m: MatSet): void {
    // batı yereli: x → dünya -z, z → oda içi
    const b = new MeshBucket();
    const cert = (x: number, key: string) => {
      b.add('woodDark', rbox(0.48, 0.38, 0.03, 0.015), mat(x, 1.62, 0.02));
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), m.get(key));
      plane.position.set(x, 1.62, 0.043);
      g.add(plane);
    };
    cert(-0.62, 'cert1');
    cert(-1.28, 'cert2');
    // duvar saati (gerçek saati gösterir)
    const cx = 1.5;
    const cy = 1.75;
    b.add('woodDark', new THREE.TorusGeometry(0.2, 0.03, 10, 28), mat(cx, cy, 0.04));
    b.add('white', new THREE.CylinderGeometry(0.2, 0.2, 0.02, 28), mat(cx, cy, 0.03, Math.PI / 2));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.add('dark', rbox(0.014, i % 3 ? 0.03 : 0.05, 0.01, 0.004), mat(cx + Math.sin(a) * 0.16, cy + Math.cos(a) * 0.16, 0.045, 0, 0, -a));
    }
    for (const mesh of b.build(m.all())) g.add(mesh);
    for (const [hand, len, w] of [[this.hourHand, 0.1, 0.016], [this.minuteHand, 0.15, 0.011]] as const) {
      hand.position.set(cx, cy, hand === this.hourHand ? 0.058 : 0.071);
      const hm = new THREE.Mesh(rbox(w, len, 0.008, 0.004), m.get('dark'));
      hm.position.y = len / 2 - 0.015;
      hand.add(hm);
      g.add(hand);
    }
  }

  // ---------------------------------------------------------------- mobilyalar
  private buildFurniture(): void {
    const b = new MeshBucket();
    const C = this.colliders;
    const box = (x0: number, x1: number, z0: number, z1: number) => this.box(x0, x1, z0, z1);

    // ---- yatak (baş batı duvarında)
    const bx = -2.575;
    const bz = 0.95;
    b.add('wood', rbox(2.05, 0.26, 1.2, 0.06), mat(bx, 0.23, bz));
    for (const [dx, dz] of [[-0.95, -0.52], [0.95, -0.52], [-0.95, 0.52], [0.95, 0.52]]) b.add('woodDark', rbox(0.1, 0.12, 0.1, 0.03), mat(bx + dx, 0.06, bz + dz));
    b.add('sheet', rbox(1.96, 0.2, 1.1, 0.08, 4), mat(bx, 0.45, bz));
    b.add('duvet', rbox(1.45, 0.1, 1.17, 0.05, 4), mat(bx + 0.3, 0.55, bz));
    b.add('sheet', rbox(0.16, 0.12, 1.18, 0.055, 3), mat(bx - 0.43, 0.56, bz));
    b.add('white', rbox(0.38, 0.15, 0.82, 0.07, 4), mat(-3.28, 0.62, bz, 0, 0, -0.18));
    b.add('wood', rbox(0.1, 1.0, 1.32, 0.05, 4), mat(-3.55, 0.55, bz));
    b.add('woodDark', rbox(0.12, 0.08, 1.36, 0.035), mat(-3.55, 1.06, bz));
    b.add('wood', rbox(0.08, 0.5, 1.22, 0.04), mat(-1.56, 0.3, bz));
    box(-W, -1.5, 0.33, 1.57);

    // ---- komodin + lamba + çerçeve
    b.add('wood', rbox(0.5, 0.56, 0.46, 0.04), mat(-3.3, 0.28, -0.2));
    b.add('woodDark', rbox(0.012, 0.012, 0.4, 0.004), mat(-3.05, 0.36, -0.2));
    b.add('gold', new THREE.SphereGeometry(0.025, 10, 8), mat(-3.04, 0.45, -0.2));
    b.add('gold', lathe([[0, 0], [0.09, 0], [0.09, 0.02], [0.03, 0.04], [0.02, 0.24], [0, 0.24]], 18), mat(-3.36, 0.56, -0.3));
    b.add('shade', lathe([[0.13, 0], [0.135, 0.01], [0.08, 0.17], [0.075, 0.175], [0.125, 0.005]], 22), mat(-3.36, 0.75, -0.3));
    this.framedPhoto(b, -3.2, 0.56, -0.05, 0.9, 0.14, 'photo1');
    box(-W, -3.03, -0.45, 0.05);

    // ---- çalışma masası (pencere altında)
    const dz = -2.42;
    b.add('wood', rbox(1.64, 0.05, 0.64, 0.02), mat(0.9, 0.75, dz));
    b.add('wood', rbox(0.44, 0.72, 0.58, 0.03), mat(1.46, 0.37, dz));
    for (const y of [0.22, 0.48]) {
      b.add('woodDark', rbox(0.4, 0.01, 0.012, 0.004), mat(1.46, y + 0.12, dz + 0.295));
      b.add('gold', new THREE.SphereGeometry(0.02, 10, 8), mat(1.46, y, dz + 0.3));
    }
    b.add('wood', rbox(0.05, 0.72, 0.58, 0.02), mat(0.12, 0.37, dz));
    b.add('woodDark', rbox(1.2, 0.3, 0.02, 0.01), mat(0.68, 0.55, dz - 0.27));
    // monitör
    b.add('dark', lathe([[0, 0], [0.13, 0], [0.12, 0.02], [0.03, 0.025], [0, 0.025]], 22), mat(0.8, 0.775, -2.62));
    b.add('dark', rod(V(0.8, 0.78, -2.64), V(0.8, 0.95, -2.64), 0.02));
    b.add('dark', rbox(0.62, 0.38, 0.04, 0.02), mat(0.8, 1.05, -2.62));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), this.shared.get('screen'));
    screen.position.set(0.8, 1.05, -2.592);
    this.screenMat = screen.material as THREE.MeshBasicMaterial;
    this.group.add(screen);
    b.add('dark', rbox(0.44, 0.025, 0.15, 0.01), mat(0.8, 0.79, -2.32));
    b.add('white', new THREE.SphereGeometry(0.03, 12, 8), mat(1.14, 0.79, -2.32));
    // kupa (kahve)
    b.add('orange', lathe([[0, 0], [0.045, 0], [0.05, 0.1], [0.044, 0.1], [0.04, 0.012], [0, 0.012]], 18), mat(0.32, 0.775, -2.36));
    b.add('orange', new THREE.TorusGeometry(0.025, 0.007, 6, 12), mat(0.375, 0.83, -2.36));
    b.add('woodDark', new THREE.CylinderGeometry(0.04, 0.04, 0.005, 14), mat(0.32, 0.86, -2.36));
    // masa lambası
    b.add('dark', lathe([[0, 0], [0.08, 0], [0.07, 0.02], [0, 0.025]], 16), mat(0.3, 0.775, -2.66));
    b.add('metal', rod(V(0.3, 0.79, -2.66), V(0.38, 1.12, -2.62), 0.012));
    b.add('metal', rod(V(0.38, 1.12, -2.62), V(0.52, 1.08, -2.5), 0.012));
    b.add('orange', lathe([[0.02, 0], [0.04, 0.0], [0.09, 0.1], [0.085, 0.105], [0.035, 0.008]], 18), mat(0.52, 1.1, -2.5, 0.9, 0, 0.6));
    this.framedPhoto(b, 1.45, 0.775, -2.62, -0.35, -0.12, 'photo2');
    box(0.06, 1.72, -D, -2.12);

    // ---- sandalye (masaya dönük, biraz yamuk)
    const ch = mat(0.85, 0, -1.85, 0, Math.PI + 0.22);
    const add = (key: string, geo: THREE.BufferGeometry, local: THREE.Matrix4) => b.add(key, geo, ch.clone().multiply(local));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add('dark', rod(V(0, 0.08, 0), V(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3), 0.022), new THREE.Matrix4());
      add('dark', new THREE.SphereGeometry(0.035, 10, 8), mat(Math.cos(a) * 0.3, 0.035, Math.sin(a) * 0.3));
    }
    add('metal', lathe([[0.035, 0], [0.035, 0.4], [0.025, 0.42], [0, 0.42]], 14), mat(0, 0.06, 0));
    add('navy', rbox(0.5, 0.09, 0.48, 0.045, 4), mat(0, 0.49, 0));
    add('navy', rbox(0.48, 0.55, 0.08, 0.04, 4), mat(0, 0.82, 0.24, -0.1));
    add('dark', rbox(0.06, 0.25, 0.05, 0.02), mat(0, 0.6, 0.24));
    for (const sx of [-1, 1]) add('dark', rbox(0.05, 0.04, 0.3, 0.02), mat(sx * 0.27, 0.67, 0.02));
    C.push({ kind: 'circle', x: 0.85, z: -1.85, r: 0.3 });

    // ---- elbise dolabı (doğu duvarı, kuzey köşe)
    const wx = 3.22;
    const wz = -2.06;
    b.add('wood', rbox(0.62, 2.05, 1.28, 0.05, 4), mat(wx, 1.065, wz));
    b.add('woodDark', rbox(0.68, 0.07, 1.34, 0.03), mat(wx, 2.11, wz));
    b.add('woodDark', rbox(0.66, 0.08, 1.3, 0.03), mat(wx, 0.04, wz));
    b.add('woodDark', rbox(0.01, 1.85, 0.012, 0.004), mat(wx - 0.312, 1.1, wz));
    for (const sz of [-1, 1]) {
      b.add('gold', new THREE.SphereGeometry(0.028, 10, 8), mat(wx - 0.33, 1.1, wz + sz * 0.08));
      b.add('woodDark', rbox(0.01, 1.5, 0.48, 0.02), mat(wx - 0.31, 1.15, wz + sz * 0.32));
    }
    box(2.94, W, -D, -1.47);

    // ---- portmanto + yedek üniforma ve kep
    const cx = 3.15;
    const cz = -0.85;
    b.add('woodDark', lathe([[0, 0], [0.22, 0], [0.22, 0.03], [0.05, 0.07], [0, 0.07]], 20), mat(cx, 0, cz));
    b.add('woodDark', rod(V(cx, 0.05, cz), V(cx, 1.78, cz), 0.025));
    b.add('woodDark', new THREE.SphereGeometry(0.045, 12, 10), mat(cx, 1.8, cz));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      b.add('woodDark', rod(V(cx, 1.68, cz), V(cx + Math.cos(a) * 0.14, 1.76, cz + Math.sin(a) * 0.14), 0.013));
    }
    // ceket (askıda, karakterle aynı kalıp) — portmantonun batı tarafında
    const jx = cx - 0.17;
    b.add('white', jacketGeometry(), mat(jx, 1.12, cz, 0, -Math.PI / 2 + 0.08));
    for (const s of [-1, 1]) {
      b.add('navy', rbox(0.13, 0.025, 0.1, 0.012), mat(jx, 1.6, cz + s * 0.15, s * 0.3, -Math.PI / 2));
      for (let k = 0; k < 3; k++) b.add('gold', rbox(0.1, 0.012, 0.016, 0.005), mat(jx, 1.615, cz + s * (0.12 + k * 0.025), s * 0.3, -Math.PI / 2));
    }
    for (const y of [1.45, 1.35, 1.25]) b.add('gold', new THREE.SphereGeometry(0.014, 8, 6), mat(jx - 0.12, y, cz + 0.05));
    // kep tepesi asılı
    b.add('white', lathe([[0, 0.085], [0.12, 0.083], [0.195, 0.07], [0.205, 0.055], [0.19, 0.04], [0.165, 0.025]], 24), mat(cx + 0.08, 1.7, cz + 0.06, 0.25, 0, -0.5));
    b.add('dark', new THREE.CylinderGeometry(0.168, 0.172, 0.065, 24), mat(cx + 0.08, 1.71, cz + 0.06, 0.25, 0, -0.5));
    C.push({ kind: 'circle', x: cx - 0.05, z: cz, r: 0.3 });

    // ---- saksı bitkisi (güneydoğu köşe)
    const px = 3.1;
    const pz = 2.3;
    b.add('pot', lathe([[0, 0], [0.16, 0], [0.2, 0.32], [0.23, 0.34], [0.22, 0.38], [0.18, 0.36], [0, 0.35]], 22), mat(px, 0, pz));
    b.add('woodDark', new THREE.CylinderGeometry(0.18, 0.18, 0.02, 18), mat(px, 0.355, pz));
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const up = 0.5 + ((i * 37) % 10) / 20;
      const lg = new THREE.SphereGeometry(0.09, 12, 8);
      lg.scale(0.5, 1, 2.2);
      lg.translate(0, 0, 0.18);
      b.add(i % 2 ? 'leaf' : 'leafDark', lg, mat(px, 0.4 + up * 0.35, pz, -up + 0.2, a, 0));
    }
    C.push({ kind: 'circle', x: px, z: pz, r: 0.3 });

    for (const mesh of b.build(this.shared.all())) this.group.add(mesh);
  }

  private framedPhoto(b: MeshBucket, x: number, y: number, z: number, ry: number, tilt: number, key: string): void {
    const m = mat(x, y, z, 0, ry, tilt);
    b.add('gold', rbox(0.2, 0.25, 0.025, 0.012), m.clone().multiply(mat(0, 0.125, 0, -0.18)));
    b.add('woodDark', rod(V(0, 0.02, -0.01), V(0, 0.18, -0.08), 0.008), m.clone());
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), this.shared.get(key));
    photo.applyMatrix4(m.clone().multiply(mat(0, 0.125, 0.021, -0.18)));
    this.group.add(photo);
  }

  // ---------------------------------------------------------------- çerçeve
  protected override tick(_dt: number, t: number): void {
    // saat: gerçek yerel saat
    const now = new Date();
    const min = now.getMinutes() + now.getSeconds() / 60;
    this.minuteHand.rotation.z = -(min / 60) * Math.PI * 2;
    this.hourHand.rotation.z = -(((now.getHours() % 12) + min / 60) / 12) * Math.PI * 2;
    // ekran hafifçe titrer
    this.screenMat.color.setScalar(0.92 + Math.sin(t * 7) * 0.04);
  }
}
