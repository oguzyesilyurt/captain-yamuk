import * as THREE from 'three';
import { Captain } from './captain';
import type { Collider, Room } from './room';

/**
 * Beybaba (1. Zabit): nöbet saatinde köprüüstü dışında gezen kaptanı yakalamaya çalışır.
 * - Odayı bir hat boyunca devriye gezer, uçlarda durup etrafına bakınır.
 * - Görüş konisi yerde görünür; mobilya görüş hattını keser (arkasına saklanılır).
 * - Görünce şüphe artar: önce "?" sonra "!"; şüphe dolarsa yakalar.
 */
const RANGE = 3.4;
const HALF = (32 * Math.PI) / 180;
const SPEED = 0.85;

function markTexture(ch: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(48, 48, 40, 0, Math.PI * 2);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#fff';
  g.stroke();
  g.fillStyle = '#fff';
  g.font = '900 60px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 48, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type BeybabaEvent = 'spotted' | 'caught' | null;

export class Beybaba {
  readonly model = new Captain({ uniform: '#24324f', pants: '#1e2a40', hairStyle: 'short', hair: '#9a9a9a', beard: 'full', beardColor: '#a8a8a8', hat: true, headScale: 1, belly: 1.15 });
  /** 0..1: dolunca yakalar */
  suspicion = 0;
  private cone: THREE.Mesh;
  private coneMat = new THREE.MeshBasicMaterial({ color: 0xffd34a, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  private mark: THREE.Sprite;
  private texQ = markTexture('?', '#f2b84b');
  private texE = markTexture('!', '#e2472f');
  private path: [number, number][];
  private wp = 1;
  private look = 0;
  private lookBase = 0;
  private yaw = 0;
  private spotted = false;
  /** Yakalama sonrası: kaptana döner ve durur */
  frozen = false;
  private collider: Extract<Collider, { kind: 'circle' }>;

  constructor(private room: Room, from: { x: number; z: number }) {
    this.path = Beybaba.route(room, from);
    const [x, z] = this.path[0];
    this.model.group.name = 'beybaba';
    this.model.group.scale.setScalar(0.95);
    this.model.group.position.set(x, room.floorHeight(x, z), z);
    const geo = new THREE.CircleGeometry(RANGE, 28, -HALF, HALF * 2);
    geo.rotateX(-Math.PI / 2); // yatay; açıklık +x yönünde, rotation.y = yaw - π/2 ile modelin önüne döner
    this.cone = new THREE.Mesh(geo, this.coneMat);
    this.cone.position.y = 0.03;
    this.cone.renderOrder = 2;
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texQ, depthTest: false, transparent: true }));
    this.mark.scale.setScalar(0.34);
    this.mark.position.y = 2.15;
    this.mark.visible = false;
    this.mark.renderOrder = 5;
    this.model.group.add(this.mark);
    room.group.add(this.model.group, this.cone);
    this.collider = { kind: 'circle', x, z, r: 0.24 };
    room.colliders.push(this.collider);
  }

  /** Kaptanın girdiği taraftan en uzak, engelsiz bir devriye hattı seçer. */
  private static route(room: Room, from: { x: number; z: number }): [number, number][] {
    const w = room.w - 0.7, d = room.d - 0.7;
    const lines: [number, number][][] = [];
    for (const t of [0, 0.35, -0.35, 0.7, -0.7]) {
      lines.push([[-w, t * d], [w, t * d]]);
      lines.push([[t * w, -d], [t * w, d]]);
    }
    const free = (x: number, z: number) =>
      room.colliders.every((c) => (c.kind === 'box' ? x < c.x0 - 0.3 || x > c.x1 + 0.3 || z < c.z0 - 0.3 || z > c.z1 + 0.3 : Math.hypot(x - c.x, z - c.z) > c.r + 0.3));
    let best: [number, number][] = [[-w * 0.5, 0], [w * 0.5, 0]];
    let bestScore = -Infinity;
    for (const [a, b] of lines) {
      // engelsiz en uzun parça
      let run: [number, number] | null = null;
      let start = -1;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const ok = free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        if (ok && start < 0) start = t;
        if ((!ok || i === 40) && start >= 0) {
          const end = ok ? t : (i - 1) / 40;
          if (!run || end - start > run[1] - run[0]) run = [start, end];
          start = -1;
        }
      }
      if (!run) continue;
      const len = (run[1] - run[0]) * Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1.6) continue;
      const p0: [number, number] = [a[0] + (b[0] - a[0]) * run[0], a[1] + (b[1] - a[1]) * run[0]];
      const p1: [number, number] = [a[0] + (b[0] - a[0]) * run[1], a[1] + (b[1] - a[1]) * run[1]];
      const far = Math.min(Math.hypot(p0[0] - from.x, p0[1] - from.z), Math.hypot(p1[0] - from.x, p1[1] - from.z));
      const score = len + far * 0.8;
      if (score > bestScore) {
        bestScore = score;
        // kaptandan uzak uçtan başla
        best = Math.hypot(p0[0] - from.x, p0[1] - from.z) > Math.hypot(p1[0] - from.x, p1[1] - from.z) ? [p0, p1] : [p1, p0];
      }
    }
    return best;
  }

  get position(): THREE.Vector3 {
    return this.model.group.position;
  }

  /** Görüş hattı: mobilya (kutu/daire engel) keserse görmez. */
  private canSee(cx: number, cz: number): boolean {
    const p = this.model.group.position;
    const dx = cx - p.x, dz = cz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > RANGE) return false;
    const ang = Math.atan2(dx, dz);
    const diff = Math.abs(((ang - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > HALF) return false;
    const steps = Math.ceil(dist / 0.12);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = p.x + dx * t, z = p.z + dz * t;
      for (const c of this.room.colliders) {
        if (c === this.collider) continue;
        if (c.kind === 'box' ? x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 : Math.hypot(x - c.x, z - c.z) < c.r * 0.8) return false;
      }
    }
    return true;
  }

  update(dt: number, captain: THREE.Vector2, t: number): BeybabaEvent {
    const g = this.model.group;
    const p = g.position;
    let speed = 0;
    let ev: BeybabaEvent = null;
    if (this.frozen) {
      this.yaw = Math.atan2(captain.x - p.x, captain.y - p.z);
    } else {
      const seen = this.canSee(captain.x, captain.y);
      const near = Math.hypot(captain.x - p.x, captain.y - p.z);
      if (seen) this.suspicion = Math.min(1, this.suspicion + dt * (0.55 + 1.4 * (1 - near / RANGE)));
      else this.suspicion = Math.max(0, this.suspicion - dt * 0.35);
      if (seen && this.suspicion > 0.55) {
        // fark etti: kaptana döner ve yaklaşır
        this.yaw = Math.atan2(captain.x - p.x, captain.y - p.z);
        if (!this.spotted) { this.spotted = true; ev = 'spotted'; }
        if (near > 0.9) {
          const step = Math.min(near - 0.9, dt * SPEED * 1.3);
          p.x += Math.sin(this.yaw) * step;
          p.z += Math.cos(this.yaw) * step;
          speed = SPEED * 1.3;
        }
      } else {
        if (this.suspicion < 0.2) this.spotted = false;
        const target = this.path[this.wp];
        const dx = target[0] - p.x, dz = target[1] - p.z;
        const dist = Math.hypot(dx, dz);
        if (this.look > 0) {
          // uçta durup etrafına bakınır
          this.look -= dt;
          this.yaw = this.lookBase + Math.sin((2.4 - this.look) * 2.2) * 0.75;
          if (this.look <= 0) this.wp = (this.wp + 1) % this.path.length;
        } else if (dist < 0.05) {
          this.look = 2.4;
          this.lookBase = this.yaw;
        } else {
          const step = Math.min(dist, dt * SPEED);
          p.x += (dx / dist) * step;
          p.z += (dz / dist) * step;
          speed = SPEED;
          const want = Math.atan2(dx, dz);
          this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-dt * 6));
        }
      }
      if (this.suspicion >= 1) ev = 'caught';
    }
    g.rotation.y = this.yaw;
    p.y = this.room.floorHeight(p.x, p.z);
    this.collider.x = p.x;
    this.collider.z = p.z;
    this.model.update(dt, speed);
    // koni ve işaret
    this.cone.position.set(p.x, p.y + 0.03, p.z);
    this.cone.rotation.y = this.yaw - Math.PI / 2;
    this.coneMat.color.setRGB(1, 0.83 - 0.5 * this.suspicion, 0.29 - 0.2 * this.suspicion);
    this.coneMat.opacity = 0.18 + 0.22 * this.suspicion + (this.suspicion > 0.55 ? 0.06 * Math.sin(t * 14) : 0);
    this.mark.visible = this.suspicion > 0.08 || this.frozen;
    const m = this.mark.material as THREE.SpriteMaterial;
    const tex = this.suspicion > 0.55 || this.frozen ? this.texE : this.texQ;
    if (m.map !== tex) { m.map = tex; m.needsUpdate = true; }
    this.mark.scale.setScalar(0.3 + 0.08 * this.suspicion + (this.frozen ? 0.04 * Math.sin(t * 10) : 0));
    return ev;
  }

  dispose(): void {
    this.model.group.removeFromParent();
    this.cone.removeFromParent();
    this.model.dispose();
    this.cone.geometry.dispose();
    this.coneMat.dispose();
    (this.mark.material as THREE.Material).dispose();
    this.texQ.dispose();
    this.texE.dispose();
    const i = this.room.colliders.indexOf(this.collider);
    if (i >= 0) this.room.colliders.splice(i, 1);
  }
}
