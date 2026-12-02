import * as THREE from 'three';
import { CAR, trafficGeometry } from '../../world/tiktak/car';
import { LANE, TOLL_X, deckY, type Track } from '../../world/tiktak/route';

const PALETTE = ['#e2472f', '#2b6cb3', '#f4f1ea', '#3a3f47', '#8fc0e8', '#2f8f5b', '#f2c23a', '#b23a5a', '#c9ced5', '#6a4fb3'].map((c) => new THREE.Color(c));

export interface PlayerState {
  s: number;
  lat: number;
  v: number;
  x: number;
  z: number;
  h: number;
  onRoad: boolean;
}

export interface Hit {
  strength: number;
  /** oyuncunun düzeltilmiş konumu ve hızı */
  x: number;
  z: number;
  v: number;
}

/**
 * Hareketli trafik: tek döngü, iki şerit (sağ yavaş, sol hızlı). Araç takibi (önündekine/oyuncuya göre yavaşlama),
 * virajda ve gişede hız sınırı. Çizim InstancedMesh ile (otomobil + minibüs = 2 draw call).
 */
export class Traffic {
  readonly meshes: THREE.InstancedMesh[];
  readonly count: number;
  readonly x: Float32Array;
  readonly z: Float32Array;
  private s: Float32Array;
  private lat: Float32Array;
  private v: Float32Array;
  private cruise: Float32Array;
  private kind: Uint8Array;
  private slot: Uint16Array;
  private h: Float32Array;
  private bob: Float32Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3(1, 1, 1);
  private sample = { x: 0, z: 0, tx: 0, tz: 0 };

  constructor(
    private track: Track,
    count: number,
  ) {
    this.count = count;
    this.x = new Float32Array(count);
    this.z = new Float32Array(count);
    this.s = new Float32Array(count);
    this.lat = new Float32Array(count);
    this.v = new Float32Array(count);
    this.cruise = new Float32Array(count);
    this.kind = new Uint8Array(count);
    this.slot = new Uint16Array(count);
    this.h = new Float32Array(count);
    this.bob = new Float32Array(count);
    const L = track.length;
    let vans = 0;
    for (let i = 0; i < count; i++) {
      // başlangıç cebinden (otopark çıkışı) uzak dağıt
      const span = L - 90;
      this.s[i] = 45 + ((i + Math.random() * 0.6) / count) * span;
      const right = Math.random() < 0.55;
      this.lat[i] = right ? LANE : -LANE;
      this.cruise[i] = right ? 19 + Math.random() * 4 : 24 + Math.random() * 5;
      this.v[i] = this.cruise[i] * 0.8;
      this.kind[i] = i % 5 === 3 ? 1 : 0;
      if (this.kind[i]) {
        this.cruise[i] *= 0.88;
        this.slot[i] = vans++;
      } else this.slot[i] = i - vans;
      this.bob[i] = Math.random() * 10;
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.15 });
    const cars = new THREE.InstancedMesh(trafficGeometry(), mat, count - vans);
    const vanMesh = new THREE.InstancedMesh(trafficGeometry(1.15, 1.3), mat, Math.max(1, vans));
    vanMesh.count = vans;
    for (let i = 0; i < count; i++) {
      const target = this.kind[i] ? vanMesh : cars;
      target.setColorAt(this.slot[i], PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    }
    for (const m of [cars, vanMesh]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false; // örnekler tüm haritaya yayılı
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.meshes = [cars, vanMesh];
    this.update(0, 0, null);
  }

  /** dt=0 ile yalnızca yerleşim. Çarpışma olursa oyuncu için düzeltme döner. */
  update(dt: number, t: number, player: PlayerState | null): Hit | null {
    const tr = this.track;
    const L = tr.length;
    const n = this.count;
    for (let i = 0; i < n; i++) {
      if (dt <= 0) break;
      const idx = Math.floor(this.s[i] / tr.step) % tr.n;
      let target = Math.min(this.cruise[i], tr.vmax[(idx + 10) % tr.n] * 0.95);
      if (Math.abs(this.x[i] - TOLL_X) < 34) target = Math.min(target, 10);
      // önündeki araç (aynı şerit)
      let gap = 1e9;
      let aheadV = 0;
      for (let j = 0; j < n; j++) {
        if (j === i || this.lat[j] !== this.lat[i]) continue;
        let ds = this.s[j] - this.s[i];
        if (ds < 0) ds += L;
        if (ds < gap) {
          gap = ds;
          aheadV = this.v[j];
        }
      }
      if (player && player.onRoad && Math.abs(player.lat - this.lat[i]) < 2.6) {
        let ds = player.s - this.s[i];
        ds = ((ds % L) + L) % L;
        if (ds < gap) {
          gap = ds;
          aheadV = Math.max(0, player.v);
        }
      }
      if (gap < 32) target = Math.min(target, Math.max(0, aheadV + (gap - 11) * 0.7));
      const diff = target - this.v[i];
      this.v[i] = Math.max(0, this.v[i] + Math.sign(diff) * Math.min(Math.abs(diff), (diff > 0 ? 3.2 : 9) * dt));
      this.s[i] = (this.s[i] + this.v[i] * dt) % L;
    }

    // yerleşim + matrisler
    const [cars, vans] = this.meshes;
    for (let i = 0; i < n; i++) {
      tr.sample(this.s[i], this.sample);
      const sm = this.sample;
      const x = sm.x - sm.tz * this.lat[i];
      const z = sm.z + sm.tx * this.lat[i];
      this.x[i] = x;
      this.z[i] = z;
      this.h[i] = Math.atan2(sm.tz, sm.tx);
      const bob = Math.sin(t * 9 + this.bob[i]) * 0.012 * Math.min(1, this.v[i] / 10);
      this.p.set(x, deckY(x) + 0.05 + bob, z);
      this.q.setFromEuler(this.e.set(0, -this.h[i], bob * 0.6));
      this.m.compose(this.p, this.q, this.sc);
      (this.kind[i] ? vans : cars).setMatrixAt(this.slot[i], this.m);
    }
    cars.instanceMatrix.needsUpdate = true;
    vans.instanceMatrix.needsUpdate = true;

    if (!player) return null;
    // oyuncu çarpışması (yönlü kutu, araç uzunluğu ~4–4.6 m)
    for (let i = 0; i < n; i++) {
      const dx = player.x - this.x[i];
      const dz = player.z - this.z[i];
      if (dx * dx + dz * dz > 36) continue;
      const c = Math.cos(this.h[i]);
      const sn = Math.sin(this.h[i]);
      const lx = dx * c + dz * sn; // boyuna
      const ly = -dx * sn + dz * c; // yanal (+ sağ)
      const hl = CAR.halfLength * (this.kind[i] ? 1.15 : 1) + CAR.halfLength * 0.92;
      const hw = CAR.halfWidth * 2 + 0.05;
      const px = hl - Math.abs(lx);
      const py = hw - Math.abs(ly);
      if (px <= 0 || py <= 0) continue;
      let nx = player.x;
      let nz = player.z;
      let v = player.v;
      let strength: number;
      if (py < px) {
        // yandan sürtünme: yana it
        const push = Math.sign(ly || 1) * (py + 0.02);
        nx += -sn * push;
        nz += c * push;
        v *= 0.82;
        strength = 0.4;
      } else {
        const push = Math.sign(lx || -1) * (px + 0.02);
        nx += c * push;
        nz += sn * push;
        // arkadan çarpma: öndekinin hızının altına in; önden: geri sek
        strength = Math.min(1, Math.abs(player.v - this.v[i]) / 12);
        v = lx < 0 ? Math.min(v, this.v[i] * 0.6) : Math.max(v, this.v[i] * 0.8);
        this.v[i] *= lx < 0 ? 1 : 0.7;
      }
      return { strength, x: nx, z: nz, v };
    }
    return null;
  }
}
