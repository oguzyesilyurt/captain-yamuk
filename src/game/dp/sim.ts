/**
 * Basitleştirilmiş, arcade DP gemi modeli (gerçek DP eğitimi değildir).
 *
 * Dünya: x doğu, z güney (kuzey = -z). yaw = gemi grubunun rotation.y değeri;
 * pruva yönü (x,z) = (cos yaw, -sin yaw). Pozitif yaw = iskeleye (sola) dönüş.
 * Tüm kuvvetler kütleye bölünmüş ivme olarak (m/s², rad/s²) tutulur.
 */

export type DPMode = 'auto' | 'manual';

export interface Env {
  /** Rüzgârın estiği yön (radyan, vektör = (cos, sin) x/z düzleminde) */
  windDir: number;
  /** m/s */
  windSpeed: number;
  currentDir: number;
  /** m/s */
  currentSpeed: number;
  /** 0..1 dalga şiddeti */
  waves: number;
}

export interface ManualInput {
  /** Dünya koordinatında istenen ivme yönü, -1..1 */
  x: number;
  z: number;
  /** -1..1, pozitif = iskeleye dön */
  turn: number;
}

const DRAG = 0.22; // suya göre hız sönümü (1/s)
const YAW_DAMP = 0.45;
const MAX_SURGE = 0.16; // m/s²
const MAX_SWAY = 0.13;
const MAX_YAW = 0.014; // rad/s²
const K_WIND = 0.00016;
const K_WIND_YAW = 0.000026;
const THRUST_LAG = 1.1; // s

export const TAU = Math.PI * 2;
export const wrapPi = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** yaw → pusula derecesi (0 = kuzey, saat yönü) */
export const yawToCompass = (yaw: number): number => (((90 - (yaw * 180) / Math.PI) % 360) + 360) % 360;
/** Dünya vektör açısı → pusula derecesi (yönün gittiği taraf) */
export const dirToCompass = (a: number): number => {
  const x = Math.cos(a);
  const z = Math.sin(a);
  return ((((Math.atan2(x, -z) * 180) / Math.PI) % 360) + 360) % 360;
};

/** Yumuşak sözde-gürültü: birkaç sinüsün toplamı, ~[-1,1]. */
const wobble = (t: number, seed: number): number =>
  (Math.sin(t * 0.31 + seed) * 0.5 + Math.sin(t * 0.83 + seed * 2.1) * 0.3 + Math.sin(t * 2.1 + seed * 3.7) * 0.2);

export class DPSim {
  // --- gerçek durum
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  yaw = 0;
  r = 0;
  time = 0;

  readonly target = { x: 0, z: 0, yaw: 0 };
  mode: DPMode = 'auto';

  // --- arızalar
  /** Oto DP devre dışı (arıza / yeniden başlatma). Mod 'auto' kalsa da iticiler boşta. */
  autoDown = false;
  sensorFault = false;
  /** Konum referansı hatası (m) */
  readonly bias = { x: 0, z: 0 };
  private biasDir = 0;
  /** İtici verimi 0..1 */
  efficiency = 1;

  // --- çevre: mevcut ve hedeflenen (yumuşak geçiş)
  readonly env: Env;
  readonly envTarget: Env;

  /** Uygulanan itici ivmesi (dünya) ve yaw ivmesi — görsel çalkantı için */
  readonly thrust = { x: 0, z: 0, yaw: 0 };
  private demand = { x: 0, z: 0, yaw: 0 };
  private ix = 0;
  private iz = 0;
  private iy = 0;

  constructor(env: Env) {
    this.env = { ...env };
    this.envTarget = { ...env };
  }

  // ------------------------------------------------------------ ölçümler
  get posError(): number {
    return Math.hypot(this.x - this.target.x, this.z - this.target.z);
  }
  /** Ölçülen (sensör hatası dahil) konum sapması */
  get measuredPosError(): number {
    return Math.hypot(this.x + this.bias.x - this.target.x, this.z + this.bias.z - this.target.z);
  }
  /** Hedef heading'e göre fark (radyan, + = hedefin iskelesinde) */
  get headingError(): number {
    return wrapPi(this.yaw - this.target.yaw);
  }
  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }
  /** Toplam itici yükü 0..1 */
  get thrustLoad(): number {
    return clamp(Math.hypot(this.thrust.x / MAX_SURGE, this.thrust.z / MAX_SWAY) * 0.7 + Math.abs(this.thrust.yaw / MAX_YAW) * 0.4, 0, 1);
  }
  get autoActive(): boolean {
    return this.mode === 'auto' && !this.autoDown;
  }

  /** Rüzgâr ivmesi (anlık, esinti dahil) */
  windForce(out: { x: number; z: number; yaw: number }): void {
    const e = this.env;
    const gust = 1 + 0.22 * wobble(this.time * 1.3, 4.2) * (0.5 + e.waves);
    const w = e.windSpeed * gust;
    const wx = Math.cos(e.windDir);
    const wz = Math.sin(e.windDir);
    // geminin rüzgâra göre açısı: borda rüzgârı daha etkili
    const bx = Math.cos(this.yaw);
    const bz = -Math.sin(this.yaw);
    const along = wx * bx + wz * bz;
    const beam = Math.sqrt(Math.max(0, 1 - along * along));
    const f = K_WIND * w * w * (0.55 + 0.45 * beam);
    out.x = wx * f;
    out.z = wz * f;
    // yaw momenti: baş rüzgâra dönmeye çalışır (üst yapı önde)
    const cross = bx * wz - bz * wx; // sin(rüzgâr - pruva), y ekseni etrafında
    out.yaw = K_WIND_YAW * w * w * cross * (along > 0 ? 1 : 0.6);
  }

  setMode(m: DPMode): void {
    if (m === this.mode) return;
    this.mode = m;
    // Oto moda geçişte integratörler sıfırdan, mevcut itici çıkışından devam
    this.ix = this.iz = this.iy = 0;
  }

  // ------------------------------------------------------------ adım
  step(dt: number, input: ManualInput): void {
    let left = dt;
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 30);
      this.substep(h, input);
      left -= h;
    }
  }

  private wind = { x: 0, z: 0, yaw: 0 };

  private substep(dt: number, input: ManualInput): void {
    this.time += dt;
    this.relaxEnv(dt);
    this.updateBias(dt);
    const e = this.env;
    const wind = this.wind;
    this.windForce(wind);

    // ---- itici talebi
    const d = this.demand;
    if (this.mode === 'manual') {
      d.x = input.x * MAX_SURGE;
      d.z = input.z * MAX_SURGE;
      d.yaw = input.turn * MAX_YAW;
    } else if (!this.autoDown) {
      this.autoControl(dt, wind);
    } else {
      d.x = d.z = d.yaw = 0;
    }

    // gemi eksenlerinde sınırla (baş-kıç daha güçlü), verim uygula
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    let surge = d.x * c - d.z * s;
    let sway = -(d.x * s + d.z * c); // +sway = iskele
    const eff = this.efficiency;
    surge = clamp(surge, -MAX_SURGE * eff, MAX_SURGE * eff);
    sway = clamp(sway, -MAX_SWAY * eff, MAX_SWAY * eff);
    const tx = surge * c - sway * s;
    const tz = -surge * s - sway * c;
    const ty = clamp(d.yaw, -MAX_YAW * eff, MAX_YAW * eff);
    const k = 1 - Math.exp(-dt / THRUST_LAG);
    const T = this.thrust;
    T.x += (tx - T.x) * k;
    T.z += (tz - T.z) * k;
    T.yaw += (ty - T.yaw) * k;

    // ---- dalga sürüklenmesi + rastgele itki (rüzgâr yönünde)
    const wv = e.waves;
    const waveDrift = 0.022 * wv * wv;
    const nx = wobble(this.time * 0.9, 1.3) * 0.035 * wv;
    const nz = wobble(this.time * 0.8, 7.9) * 0.035 * wv;
    const ny = wobble(this.time * 0.7, 3.3) * 0.004 * wv;

    // ---- akıntıya göre sürtünme
    const cx = Math.cos(e.currentDir) * e.currentSpeed;
    const cz = Math.sin(e.currentDir) * e.currentSpeed;
    const ax = -DRAG * (this.vx - cx) + wind.x + Math.cos(e.windDir) * waveDrift + nx + T.x;
    const az = -DRAG * (this.vz - cz) + wind.z + Math.sin(e.windDir) * waveDrift + nz + T.z;
    const ar = -YAW_DAMP * this.r + wind.yaw + ny + T.yaw;

    this.vx += ax * dt;
    this.vz += az * dt;
    this.r += ar * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.yaw = wrapPi(this.yaw + this.r * dt);
  }

  /** PID + rüzgâr ileri beslemesi. Sensör hatasında yanlış konumu düzeltmeye çalışır. */
  private autoControl(dt: number, wind: { x: number; z: number; yaw: number }): void {
    const ex = this.target.x - (this.x + this.bias.x);
    const ez = this.target.z - (this.z + this.bias.z);
    const ey = wrapPi(this.target.yaw - this.yaw);
    const decay = Math.exp(-dt * 0.02);
    this.ix = clamp(this.ix * decay + ex * dt, -60, 60);
    this.iz = clamp(this.iz * decay + ez * dt, -60, 60);
    this.iy = clamp(this.iy * decay + ey * dt, -3, 3);
    const d = this.demand;
    d.x = 0.03 * ex - 0.32 * this.vx + 0.0022 * this.ix - wind.x * 0.95;
    d.z = 0.03 * ez - 0.32 * this.vz + 0.0022 * this.iz - wind.z * 0.95;
    d.yaw = 0.022 * ey - 0.5 * this.r + 0.0012 * this.iy - wind.yaw * 0.95;
  }

  private relaxEnv(dt: number): void {
    const e = this.env;
    const t = this.envTarget;
    const turn = (a: number, b: number, rate: number) => {
      const d = wrapPi(b - a);
      return a + clamp(d, -rate * dt, rate * dt);
    };
    e.windDir = turn(e.windDir, t.windDir, 0.45);
    e.currentDir = turn(e.currentDir, t.currentDir, 0.18);
    const k = (tau: number) => 1 - Math.exp(-dt / tau);
    e.windSpeed += (t.windSpeed - e.windSpeed) * k(3);
    e.currentSpeed += (t.currentSpeed - e.currentSpeed) * k(5);
    e.waves += (t.waves - e.waves) * k(6);
  }

  private updateBias(dt: number): void {
    const b = this.bias;
    if (this.sensorFault) {
      // sabit yönde kayan hata, hafif kıvrılarak
      this.biasDir += wobble(this.time * 0.4, 9.1) * dt * 0.4;
      const mag = Math.hypot(b.x, b.z);
      if (mag < 26) {
        b.x += Math.cos(this.biasDir) * 0.75 * dt;
        b.z += Math.sin(this.biasDir) * 0.75 * dt;
      }
    } else {
      const k = 1 - Math.exp(-dt / 1.5);
      b.x -= b.x * k;
      b.z -= b.z * k;
    }
  }

  startSensorFault(dir: number): void {
    this.sensorFault = true;
    this.biasDir = dir;
  }
}
