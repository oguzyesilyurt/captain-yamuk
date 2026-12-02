import * as THREE from 'three';

/**
 * İtici geri bildirimi (gemi yerel çerçevesi: +x pruva, -z iskele).
 * Baş ve kıç tünel iticilerinin yanında itme yönünü gösteren yuvarlak uçlu ok,
 * suya doğru püsküren köpük halkaları; kıçta ileri/geri ana itici oku.
 * Sabit havuz: karede nesne oluşturulmaz.
 */
const FOAM = 36;

function arrowShape(): THREE.Shape {
  // yuvarlatılmış kalın ok (x yönünü gösterir)
  const s = new THREE.Shape();
  s.moveTo(-1.6, -0.45);
  s.lineTo(0.2, -0.45);
  s.lineTo(0.2, -1.05);
  s.quadraticCurveTo(0.3, -1.12, 0.42, -1.02);
  s.lineTo(1.75, -0.1);
  s.quadraticCurveTo(1.86, 0, 1.75, 0.1);
  s.lineTo(0.42, 1.02);
  s.quadraticCurveTo(0.3, 1.12, 0.2, 1.05);
  s.lineTo(0.2, 0.45);
  s.lineTo(-1.6, 0.45);
  s.quadraticCurveTo(-1.85, 0, -1.6, -0.45);
  return s;
}

interface Jet { x: number; z: number; dirZ: number; amt: number }

export class ThrusterFx {
  readonly group = new THREE.Group();
  private arrows: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>[] = [];
  private foam: THREE.InstancedMesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private parts = Array.from({ length: FOAM }, () => ({ x: 0, z: 0, vx: 0, vz: 0, life: 0, max: 1 }));
  private next = 0;
  private emitAcc = [0, 0, 0];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private sc = new THREE.Vector3();
  private jets: Jet[];

  constructor(private hl: number, private hb: number) {
    const geo = new THREE.ShapeGeometry(arrowShape(), 6);
    geo.rotateX(-Math.PI / 2); // yatay: şekil +x, yerel y → -z
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i < 2 ? 0x7ff5c0 : 0xffd27a, transparent: true, opacity: 0, depthWrite: false });
      const a = new THREE.Mesh(i === 0 ? geo : geo.clone(), mat);
      a.renderOrder = 3;
      a.visible = false;
      this.arrows.push(a);
      this.group.add(a);
    }
    const ring = new THREE.RingGeometry(0.35, 0.75, 14);
    ring.rotateX(-Math.PI / 2);
    this.foam = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }), FOAM);
    this.foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foam.frustumCulled = false;
    this.foam.renderOrder = 2;
    this.foam.count = 0;
    this.group.add(this.foam);
    this.group.position.y = 0.35;
    this.jets = [
      { x: hl * 0.72, z: 0, dirZ: 0, amt: 0 },
      { x: -hl * 0.72, z: 0, dirZ: 0, amt: 0 },
      { x: -hl - 0.6, z: 0, dirZ: 0, amt: 0 },
    ];
  }

  /**
   * surge/sway/yaw: -1..1 normalize itme (sway +: iskele, yaw +: iskeleye dönüş).
   */
  update(dt: number, surge: number, sway: number, yaw: number): void {
    const bow = THREE.MathUtils.clamp(sway + yaw * 0.9, -1, 1);
    const stern = THREE.MathUtils.clamp(sway - yaw * 0.9, -1, 1);
    const hb = this.hb;
    const lat = [bow, stern];
    for (let i = 0; i < 2; i++) {
      const a = this.arrows[i];
      const v = lat[i];
      const mag = Math.abs(v);
      a.visible = mag > 0.06;
      a.material.opacity += ((mag > 0.06 ? 0.35 + mag * 0.55 : 0) - a.material.opacity) * Math.min(1, dt * 8);
      // ok geminin itildiği tarafta, dışa doğru: iskele = -z
      const side = v > 0 ? -1 : 1;
      a.position.set(this.jets[i].x, 0, side * (hb + 1.4 + mag * 0.8));
      a.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const s = 0.7 + mag * 0.9;
      a.scale.set(s, 1, s);
      // jet suyu ters tarafa püskürür
      this.jets[i].z = -side * (hb + 0.3);
      this.jets[i].dirZ = -side;
      this.jets[i].amt = mag;
    }
    const ma = this.arrows[2];
    const sm = Math.abs(surge);
    ma.visible = sm > 0.06;
    ma.material.opacity += ((sm > 0.06 ? 0.3 + sm * 0.5 : 0) - ma.material.opacity) * Math.min(1, dt * 8);
    ma.position.set(surge > 0 ? this.hl + 2.6 : -this.hl - 2.6, 0, 0);
    ma.rotation.y = surge > 0 ? 0 : Math.PI;
    ma.scale.setScalar(0.8 + sm);
    this.jets[2].amt = sm;
    this.jets[2].x = surge > 0 ? -this.hl - 0.4 : -this.hl + 0.4;

    // köpük yayımı
    for (let j = 0; j < 3; j++) {
      const jet = this.jets[j];
      if (jet.amt < 0.06) continue;
      this.emitAcc[j] += dt * (6 + jet.amt * 18);
      while (this.emitAcc[j] >= 1) {
        this.emitAcc[j] -= 1;
        const p = this.parts[this.next];
        this.next = (this.next + 1) % FOAM;
        const sp = 2 + jet.amt * 4;
        p.x = jet.x + (Math.random() - 0.5) * 1.2;
        p.z = jet.z;
        if (j === 2) { p.vx = (surge > 0 ? -1 : 1) * sp; p.vz = (Math.random() - 0.5) * 1.5; }
        else { p.vx = (Math.random() - 0.5) * 1.2; p.vz = jet.dirZ * sp; }
        p.life = 0;
        p.max = 0.8 + Math.random() * 0.6;
      }
    }
    let n = 0;
    for (const p of this.parts) {
      if (p.life >= p.max) continue;
      p.life += dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vx *= 1 - dt * 1.5;
      p.vz *= 1 - dt * 1.5;
      const k = p.life / p.max;
      const s = 0.6 + k * 2.2;
      this.v.set(p.x, 0, p.z);
      this.sc.set(s * (1 - k * 0.3), 1, s * (1 - k * 0.3));
      this.m.compose(this.v, this.q, this.sc);
      if (k < 1) this.foam.setMatrixAt(n++, this.m);
    }
    this.foam.count = n;
    this.foam.instanceMatrix.needsUpdate = true;
  }
}
