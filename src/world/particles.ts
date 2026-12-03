import * as THREE from 'three';

/**
 * Tek çizim çağrılı yumuşak parçacık sistemi (ateş, duman, su püskürtmesi).
 * Sabit havuz; karede bellek ayırmaz. Parçacık başına boyut, saydamlık ve renk.
 */
export interface EmitOptions {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  spread: number;
  life: number;
  size: number;
  grow: number;
  color: THREE.Color;
}

export class Particles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pos: Float32Array;
  private vel: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private col: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grow: Float32Array;
  private base: Float32Array;
  private next = 0;
  /** Yukarı kaldırma (duman) veya yerçekimi (su: negatif) */
  lift: number;
  drag: number;

  constructor(private n: number, opts: { additive: boolean; lift?: number; drag?: number; fadeIn?: number }) {
    this.lift = opts.lift ?? 0;
    this.drag = opts.drag ?? 0.4;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.grow = new Float32Array(n);
    this.base = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } },
      transparent: true,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        uniform float uScale;
        attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
        varying float vA; varying vec3 vC;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / max(1.0, -mv.z);
          vA = aAlpha; vC = aColor;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float a = smoothstep(1.0, 0.0, r) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(vC, a);
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  /** Ekran yüksekliğine göre nokta ölçeği */
  setScale(px: number): void {
    this.points.material.uniforms.uScale.value = px;
  }

  emit(o: EmitOptions): void {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    const r = () => (Math.random() - 0.5) * 2 * o.spread;
    this.pos[i * 3] = o.x + r() * 0.3;
    this.pos[i * 3 + 1] = o.y;
    this.pos[i * 3 + 2] = o.z + r() * 0.3;
    this.vel[i * 3] = o.vx + r();
    this.vel[i * 3 + 1] = o.vy + Math.abs(r()) * 0.5;
    this.vel[i * 3 + 2] = o.vz + r();
    this.life[i] = o.life * (0.75 + Math.random() * 0.5);
    this.max[i] = this.life[i];
    this.base[i] = o.size * (0.7 + Math.random() * 0.6);
    this.grow[i] = o.grow;
    this.col[i * 3] = o.color.r;
    this.col[i * 3 + 1] = o.color.g;
    this.col[i * 3 + 2] = o.color.b;
  }

  update(dt: number): void {
    const k = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      this.life[i] -= dt;
      const t = 1 - Math.max(0, this.life[i]) / this.max[i];
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 2] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + this.lift * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.base[i] * (1 + this.grow[i] * t);
      this.alpha[i] = Math.min(1, t * 6) * (1 - t);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
  }

  /** Canlı parçacık sayısı (test/ölçüm) */
  get alive(): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) if (this.life[i] > 0) n++;
    return n;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
