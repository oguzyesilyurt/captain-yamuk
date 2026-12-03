import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Deniz trafiği: az sayıda, yuvarlak hatlı stilize tekne. İki detay seviyesi (LOD):
 * yakında tam model, uzakta yalnızca gövde, çok uzakta gizli. Gövdeler elipsoit (kutu gemi yok).
 * Gemi ileri yönü yerel +x (DPShip ile aynı kural); yaw: rotation.y.
 */
export type VesselKind = 'container' | 'fishing' | 'sail' | 'tug';

export interface Vessel {
  kind: VesselKind;
  name: string;
  group: THREE.Group;
  hi: THREE.Group;
  lo: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  length: number;
  /** Olay için: durdurulmuş (yanan gemi) */
  stopped: boolean;
}

const NEAR = 380;
const FAR = 1600;

const mats = new Map<string, THREE.MeshStandardMaterial>();
const m = (color: string, rough = 0.6) => {
  let x = mats.get(color + rough);
  if (!x) mats.set(color + rough, (x = new THREE.MeshStandardMaterial({ color, roughness: rough })));
  return x;
};

/** Elipsoit gövde: suya yarı gömülü, yuvarlak baş-kıç. */
function hull(len: number, beam: number, depth: number, color: string, seg = 20): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg / 2));
  g.scale(len / 2, depth, beam / 2);
  const mesh = new THREE.Mesh(g, m(color));
  mesh.position.y = depth * 0.25;
  return mesh;
}

function box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, r = 0.25): THREE.Mesh {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), m(color, 0.55));
  mesh.position.set(x, y, z);
  return mesh;
}

function build(kind: VesselKind): { hi: THREE.Group; lo: THREE.Mesh; length: number } {
  const hi = new THREE.Group();
  let length = 12;
  if (kind === 'container') {
    length = 70;
    hi.add(hull(70, 11, 3.2, '#2b3a55'));
    const red = hull(70.4, 11.2, 1.1, '#b8402c');
    red.position.y = -0.4;
    hi.add(red);
    const cols = ['#e2472f', '#2f7fd8', '#f2b84b', '#3cc0b0', '#eae4d6', '#7a8a3a'];
    let i = 0;
    for (let x = -22; x <= 20; x += 7) for (let lay = 0; lay < 2; lay++) {
      hi.add(box(6.4, 2.4, 9, cols[(i++ * 7 + lay * 3) % cols.length], x, 2.4 + lay * 2.5, 0, 0.3));
    }
    hi.add(box(7, 7, 10, '#f3efe6', -29, 5, 0, 0.6));
    hi.add(box(5, 1.2, 10.6, '#2b3a55', -29, 9, 0, 0.4));
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.6, 14), m('#e2472f'));
    funnel.position.set(-32.5, 10.4, 0);
    hi.add(funnel);
  } else if (kind === 'fishing') {
    length = 14;
    hi.add(hull(14, 4.6, 1.6, '#2f7fd8'));
    hi.add(box(4, 2.4, 3.2, '#f6f1e7', 1.5, 1.9, 0, 0.4));
    hi.add(box(4.2, 0.4, 3.4, '#e2472f', 1.5, 3.2, 0, 0.2));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 7, 8), m('#f6f1e7'));
    mast.position.set(-2.5, 4, 0);
    hi.add(mast);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 6), m('#f6f1e7'));
    boom.rotation.z = 1.1;
    boom.position.set(-4, 4.6, 0);
    hi.add(boom);
  } else if (kind === 'sail') {
    length = 10;
    hi.add(hull(10, 3.2, 1.1, '#f6f1e7'));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 11, 8), m('#c9c4b8'));
    mast.position.set(0.6, 5.8, 0);
    hi.add(mast);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(-2.2, 4.5, 0, 10);
    shape.lineTo(0, 0);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), new THREE.MeshStandardMaterial({ color: '#fffaf0', side: THREE.DoubleSide, roughness: 0.8 }));
    sail.position.set(0.5, 0.8, 0);
    sail.rotation.y = Math.PI / 2;
    hi.add(sail);
  } else {
    length = 22;
    hi.add(hull(22, 8, 2.4, '#e2472f'));
    hi.add(box(7, 3.4, 6, '#f6f1e7', 3, 2.8, 0, 0.6));
    hi.add(box(5, 2.2, 5, '#f6f1e7', 3.2, 5.4, 0, 0.5));
    const fender = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.45, 8, 28), m('#1b1b20', 0.9));
    fender.rotation.x = Math.PI / 2;
    fender.scale.set(2.4, 1, 1);
    fender.position.y = 0.8;
    hi.add(fender);
  }
  const color = kind === 'container' ? '#2b3a55' : kind === 'fishing' ? '#2f7fd8' : kind === 'sail' ? '#f6f1e7' : '#e2472f';
  const lo = hull(length, kind === 'container' ? 11 : length * 0.33, kind === 'container' ? 3.2 : 1.6, color, 8);
  if (kind === 'container') lo.scale.y = 2.2; // uzaktan yük yığını hissi
  for (const o of hi.children) {
    (o as THREE.Mesh).castShadow = false;
  }
  return { hi, lo, length };
}

const NAMES: Record<VesselKind, string[]> = {
  container: ['Mavi Kervan', 'Deniz Yıldızı', 'Akdeniz Ekspres'],
  fishing: ['Kıvılcım', 'Hamsi Reis', 'Yakamoz'],
  sail: ['Rüzgârgülü', 'Lodos'],
  tug: ['Güçlü Ali', 'Römorkör 7'],
};

export class Traffic {
  readonly group = new THREE.Group();
  readonly vessels: Vessel[] = [];
  /** Ölçüm: son güncellemede detaylı / sade / gizli */
  readonly counts = { hi: 0, lo: 0, hidden: 0 };

  constructor(origin: { x: number; z: number }, count = 5) {
    const kinds: VesselKind[] = ['container', 'fishing', 'sail', 'tug', 'fishing', 'container'];
    for (let i = 0; i < count; i++) this.spawn(kinds[i % kinds.length], origin, i);
  }

  spawn(kind: VesselKind, origin: { x: number; z: number }, i = 0): Vessel {
    const { hi, lo, length } = build(kind);
    const group = new THREE.Group();
    group.name = `vessel-${kind}`;
    group.add(hi, lo);
    const a = Math.random() * Math.PI * 2;
    const d = 350 + i * 180 + Math.random() * 300;
    const v: Vessel = {
      kind, name: NAMES[kind][i % NAMES[kind].length], group, hi, lo,
      x: origin.x + Math.cos(a) * d, z: origin.z + Math.sin(a) * d,
      yaw: Math.random() * Math.PI * 2,
      speed: kind === 'container' ? 6.5 : kind === 'sail' ? 2.8 : kind === 'tug' ? 4.2 : 3.4,
      length, stopped: false,
    };
    this.vessels.push(v);
    this.group.add(group);
    return v;
  }

  /** Hareket + LOD. center: oyuncu gemisi; uzaklaşan tekneler oyuncunun önüne yeniden yerleşir. */
  update(dt: number, t: number, center: { x: number; z: number }, cam: THREE.Vector3, heightAt: (x: number, z: number) => number): void {
    let hi = 0, lo = 0, hidden = 0;
    for (const v of this.vessels) {
      if (!v.stopped) {
        v.x += Math.cos(v.yaw) * v.speed * dt;
        v.z -= Math.sin(v.yaw) * v.speed * dt;
      }
      const dc = Math.hypot(v.x - center.x, v.z - center.z);
      if (dc > 2200 && !v.stopped) {
        const a = Math.random() * Math.PI * 2;
        v.x = center.x + Math.cos(a) * 1400;
        v.z = center.z + Math.sin(a) * 1400;
        v.yaw = Math.atan2(-(center.z - v.z), center.x - v.x) + (Math.random() - 0.5) * 1.2;
      }
      const d = Math.hypot(v.x - cam.x, v.z - cam.z);
      const near = d < NEAR, show = d < FAR;
      v.hi.visible = near;
      v.lo.visible = !near && show;
      v.group.visible = show;
      if (near) hi++; else if (show) lo++; else hidden++;
      if (!show) continue;
      const y = heightAt(v.x, v.z);
      v.group.position.set(v.x, y * 0.8, v.z);
      v.group.rotation.set(Math.sin(t * 0.9 + v.x) * 0.03, v.yaw, Math.sin(t * 0.7 + v.z) * 0.02);
    }
    this.counts.hi = hi;
    this.counts.lo = lo;
    this.counts.hidden = hidden;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mm && ![...mats.values()].includes(mm as THREE.MeshStandardMaterial)) mm.dispose();
    });
    for (const x of mats.values()) x.dispose();
    mats.clear();
    this.group.removeFromParent();
  }
}
