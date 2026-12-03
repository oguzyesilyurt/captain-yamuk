import * as THREE from 'three';

/**
 * TikTuk haritasının güzergâhı: tek yönlü kapalı döngü.
 * Havalimanı cebi (batı) → doğuya otoyol (z=+6) → gişe → asma köprü → doğu dönüş cebi
 * → batıya otoyol (z=-6) → köprü → gişe → havalimanı. Sağ taraf (lat > 0) daima dış kenar.
 */
export const LAND_Y = 10;
export const CARRIAGE = 6;
export const ROAD_HW = 4.6;
export const LANE = 2;
export const BRIDGE_HALF = 185;
export const BRIDGE_RISE = 6;
export const TOWER_X = 100;
export const TOLL_X = -270;
/**
 * Kiralama otoparkı (sürülebilir dikdörtgen). Doğu kenarı batı cebinin tepesindeki yolun
 * içine kadar uzanır → otoparktan yola geçiş kesintisiz. Asfalt görseli x = PAVE_X1'e kadar.
 */
export const LOT = { x0: -500, x1: -455, z0: -13, z1: 13 };
export const PAVE_X1 = -456;
export const START = { x: -486, z: 0, heading: 0 };
/** TikTuk hizmet alanının doğu sınırı (dönüş cebinin hemen ötesi). Ötesinde park/iade yok. */
export const ZONE_X = 322;
/** Kaptanın evi: dönüş noktasından ~300 m ötede, hizmet alanı dışında. */
export const HOME = { x: 598, z: 0 };

/** Yol yüksekliği: karada sabit, köprüde yumuşak kemer. */
export function deckY(x: number): number {
  const a = Math.abs(x);
  if (a >= BRIDGE_HALF) return LAND_Y;
  return LAND_Y + BRIDGE_RISE * (0.5 + 0.5 * Math.cos((Math.PI * x) / BRIDGE_HALF));
}

const WEST_BULB: [number, number][] = [
  [-458, 0],
  [-452, 13],
  [-438, 20.5],
  [-420, 17],
  [-404, 8.5],
  [-385, 6],
];
const mirrorX = (x: number) => -150 - x;

function controlPoints(): THREE.Vector3[] {
  const p: [number, number][] = [...WEST_BULB];
  for (const x of [-330, -270, -200, -100, 0, 100, 200]) p.push([x, CARRIAGE]);
  // doğu cebi: batı cebinin x aynası
  const east = [...WEST_BULB].reverse().map(([x, z]) => [mirrorX(x), z] as [number, number]);
  p.push(...east);
  for (const [x, z] of [...WEST_BULB].slice(1, -1).map(([x, z]) => [mirrorX(x), -z] as [number, number])) p.push([x, z]);
  p.push([mirrorX(-385), -CARRIAGE]);
  for (const x of [200, 100, 0, -100, -200, -270, -330]) p.push([x, -CARRIAGE]);
  p.push([-385, -CARRIAGE]);
  for (const [x, z] of [...WEST_BULB].slice(1, -1).reverse()) p.push([x, -z]);
  return p.map(([x, z]) => new THREE.Vector3(x, 0, z));
}

export interface Projection {
  i: number;
  /** yay uzunluğu (m) */
  s: number;
  /** sağa doğru yanal sapma (m) */
  lat: number;
  tx: number;
  tz: number;
}

/** Güzergâh örnekleri: ~2 m aralıklı konum/teğet + eğriliğe bağlı hız sınırı. */
export class Track {
  readonly n: number;
  readonly length: number;
  readonly step: number;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly tx: Float32Array;
  readonly tz: Float32Array;
  /** viraj hız sınırı (m/s) */
  readonly vmax: Float32Array;

  constructor() {
    const curve = new THREE.CatmullRomCurve3(controlPoints(), true, 'centripetal');
    this.length = curve.getLength();
    const n = Math.round(this.length / 2);
    this.n = n;
    this.step = this.length / n;
    this.x = new Float32Array(n);
    this.z = new Float32Array(n);
    this.tx = new Float32Array(n);
    this.tz = new Float32Array(n);
    this.vmax = new Float32Array(n);
    const pts = curve.getSpacedPoints(n);
    for (let i = 0; i < n; i++) {
      this.x[i] = pts[i].x;
      this.z[i] = pts[i].z;
    }
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      const dx = this.x[b] - this.x[a];
      const dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
    }
    // eğrilik → hız sınırı (yanal ivme ≈ 5 m/s²), komşularla yumuşatılmış
    const raw = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const b = (i + 3) % n;
      const a = (i - 3 + n) % n;
      const dAng = Math.abs(Math.atan2(this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b], this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b]));
      const k = dAng / (6 * this.step);
      raw[i] = k > 1e-4 ? Math.min(32, Math.sqrt(5 / k)) : 32;
    }
    for (let i = 0; i < n; i++) {
      let m = 99;
      for (let j = -12; j <= 12; j++) m = Math.min(m, raw[(i + j + n) % n]);
      this.vmax[i] = m;
    }
  }

  wrap(i: number): number {
    return ((i % this.n) + this.n) % this.n;
  }

  /** s (m) konumundaki nokta ve teğet. */
  sample(s: number, out: { x: number; z: number; tx: number; tz: number }): void {
    const f = (((s / this.step) % this.n) + this.n) % this.n;
    const i = Math.floor(f);
    const j = (i + 1) % this.n;
    const t = f - i;
    out.x = this.x[i] + (this.x[j] - this.x[i]) * t;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * t;
    const tx = this.tx[i] + (this.tx[j] - this.tx[i]) * t;
    const tz = this.tz[i] + (this.tz[j] - this.tz[i]) * t;
    const l = Math.hypot(tx, tz) || 1;
    out.tx = tx / l;
    out.tz = tz / l;
  }

  /** En yakın güzergâh noktası. hint < 0 → tüm döngüde ara; aksi halde ±window örnek. */
  project(x: number, z: number, hint: number, out: Projection, window = 20): Projection {
    let best = Infinity;
    let bi = 0;
    let bt = 0;
    const n = this.n;
    const from = hint < 0 ? 0 : hint - window;
    const to = hint < 0 ? n - 1 : hint + window;
    for (let k = from; k <= to; k++) {
      const i = this.wrap(k);
      const j = (i + 1) % n;
      const ax = this.x[i];
      const az = this.z[i];
      const ex = this.x[j] - ax;
      const ez = this.z[j] - az;
      const l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const dx = x - (ax + ex * t);
      const dz = z - (az + ez * t);
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
        bt = t;
      }
    }
    const j = (bi + 1) % n;
    const px = this.x[bi] + (this.x[j] - this.x[bi]) * bt;
    const pz = this.z[bi] + (this.z[j] - this.z[bi]) * bt;
    const tx = this.tx[bi];
    const tz = this.tz[bi];
    out.i = bi;
    out.s = (bi + bt) * this.step;
    out.lat = (x - px) * -tz + (z - pz) * tx;
    out.tx = tx;
    out.tz = tz;
    return out;
  }

  /** Verilen koşulu ilk sağlayan örneğin s değeri (kilometre taşları için). */
  findS(pred: (x: number, z: number, tx: number, tz: number) => boolean, fromS = 0): number {
    const start = Math.floor(fromS / this.step);
    for (let k = 0; k < this.n; k++) {
      const i = this.wrap(start + k);
      if (pred(this.x[i], this.z[i], this.tx[i], this.tz[i])) return (start + k) * this.step;
    }
    return 0;
  }

  /** Bir noktanın yola yatay uzaklığı (kaba; inşa zamanı). */
  distance(x: number, z: number, stride = 3): number {
    let best = Infinity;
    for (let i = 0; i < this.n; i += stride) {
      const dx = x - this.x[i];
      const dz = z - this.z[i];
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

export const inLot = (x: number, z: number, margin = 0): boolean =>
  x > LOT.x0 - margin && x < LOT.x1 + margin && z > LOT.z0 - margin && z < LOT.z1 + margin;
