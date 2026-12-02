import * as THREE from 'three';
import { BRIDGE_HALF, LAND_Y, type Track } from './route';

// ------------------------------------------------------------ gürültü
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export function fbm(x: number, y: number, oct = 4): number {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < oct; i++) {
    v += a * noise(x, y);
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.3;
    a *= 0.5;
  }
  return v;
}
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Havalimanı düzlüğü (x0,x1,z0,z1). */
export const AIRPORT_FLAT = { x0: -820, x1: -455, z0: -300, z1: 300 };

/** Kıyı çizgisinin |x| değeri (boğaz merkezden). */
export function coastX(z: number): number {
  return 152 + 8 * Math.sin(z * 0.011 + 1) * smooth(30, 120, Math.abs(z)) + 7 * Math.sin(z * 0.027) * smooth(40, 160, Math.abs(z)) + Math.max(0, Math.abs(z) - 260) * 0.12;
}

function coastProfile(u: number): number {
  const land = LAND_Y - 0.4;
  if (u < -40) return land;
  if (u < -6) return mix(land, 1.5, smooth(-40, -6, u));
  if (u < 10) return mix(1.5, -0.3, (u + 6) / 16);
  return mix(-0.3, -7, smooth(10, 32, u));
}

function rectDist(x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }): number {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

/**
 * Arazi yüksekliği: kıyıda kumsala inen yamaç, yoldan uzaklaştıkça tepeler,
 * yol çevresinde set (embankment), havalimanında düzlük.
 */
export class Terrain {
  constructor(private track: Track) {}

  /** dRoad verilmezse hesaplanır. */
  height(x: number, z: number, dRoad = this.track.distance(x, z)): number {
    const side = x < 0 ? -1 : 1;
    const u = side < 0 ? x + coastX(z) : coastX(z) - x;
    let h = coastProfile(u);
    const landness = 1 - smooth(-70, -30, u);
    const flatD = rectDist(x, z, AIRPORT_FLAT);
    const hillAmt = smooth(26, 130, dRoad) * smooth(10, 70, flatD) * landness;
    if (hillAmt > 0) {
      const n = fbm(x * 0.0055 + 3, z * 0.0055 - 7);
      const m = fbm(x * 0.02, z * 0.02, 3);
      h += hillAmt * (Math.max(0, n - 0.32) * 70 + m * 6);
    }
    // yol seti: kara yolunda yol altı hep LAND_Y'nin hemen altında
    if (Math.abs(x) > BRIDGE_HALF - 4) {
      const emb = LAND_Y - 0.35 - Math.max(0, dRoad - 7) * 0.6;
      if (dRoad < 7) h = LAND_Y - 0.35;
      else h = Math.max(h, emb);
    }
    // havalimanı düzlüğü
    const flat = 1 - smooth(0, 30, flatD);
    if (flat > 0) h = mix(h, LAND_Y - 0.35, flat);
    return h;
  }

  /** Bir yaka için ızgara mesh (köşe renkli). */
  build(x0: number, x1: number, z0: number, z1: number, step: number): THREE.Mesh {
    const nx = Math.round((x1 - x0) / step) + 1;
    const nz = Math.round((z1 - z0) / step) + 1;
    const pos = new Float32Array(nx * nz * 3);
    const col = new Float32Array(nx * nz * 3);
    const hgt = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        // kıyıya yakın sütunlarda biraz rastgele kaydırma yok: düzgün ızgara + gürültülü yükseklik
        const x = x0 + ((x1 - x0) * i) / (nx - 1);
        const z = z0 + ((z1 - z0) * j) / (nz - 1);
        const k = j * nx + i;
        const y = this.height(x, z);
        hgt[k] = y;
        pos.set([x, y, z], k * 3);
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        const b = a + 1;
        const c = a + nx;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // renk: kum / çimen tonları / kuru tepe / kaya (eğim)
    const nrm = g.attributes.normal;
    const sand = new THREE.Color('#ead7a6');
    const wet = new THREE.Color('#c2a674');
    const grassA = new THREE.Color('#86b957');
    const grassB = new THREE.Color('#5f9a45');
    const dry = new THREE.Color('#bfb66c');
    const rock = new THREE.Color('#a39886');
    const c = new THREE.Color();
    const tmp = new THREE.Color();
    for (let k = 0; k < nx * nz; k++) {
      const x = pos[k * 3];
      const z = pos[k * 3 + 2];
      const y = hgt[k];
      const n = fbm(x * 0.03, z * 0.03, 3);
      c.copy(grassA).lerp(grassB, smooth(0.35, 0.7, n));
      c.lerp(dry, smooth(18, 40, y) * 0.7 + smooth(0.6, 0.8, fbm(x * 0.01 + 5, z * 0.01, 2)) * 0.3);
      const slope = 1 - nrm.getY(k);
      c.lerp(rock, smooth(0.25, 0.5, slope) * 0.8);
      c.lerp(tmp.copy(sand), smooth(3.2, 1.8, y));
      c.lerp(wet, smooth(0.6, -0.8, y));
      col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
    mesh.receiveShadow = true;
    return mesh;
  }
}
