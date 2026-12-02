import * as THREE from 'three';

/**
 * Hücrelere bölünmüş, iki seviyeli (LOD) InstancedMesh kümesi.
 *
 * Tek dev InstancedMesh'in sınır küresi bütün haritayı kaplar: kamera ve gölge
 * frustumu hiçbir zaman eleyemez, uzak örnekler de tam detayla iki kez (gölge + ana)
 * çizilir. Burada örnekler ızgara hücrelerine ayrılır; her hücrenin kendi sınır küresi
 * olur (frustum culling çalışır). Kameraya yakın hücreler detaylı ve gölge düşüren,
 * uzak hücreler sade ve gölgesiz geometriyle çizilir; çok uzaktakiler gizlenir.
 * Güncelleme karede bellek ayırmaz.
 */
export interface LodItem {
  matrix: THREE.Matrix4;
  color?: THREE.Color;
}

export interface LodOptions {
  cell?: number;
  /** Bu mesafeye kadar detaylı geometri + gölge */
  near?: number;
  /** Bu mesafeden sonra hücre gizlenir */
  far?: number;
  receiveShadow?: boolean;
}

interface Cell {
  x: number;
  z: number;
  hi: THREE.InstancedMesh;
  lo: THREE.InstancedMesh;
}

export class LodInstances {
  readonly group = new THREE.Group();
  private cells: Cell[] = [];
  private near2: number;
  private far2: number;
  /** Ölçüm/test için: son güncellemedeki detaylı ve sade hücre sayısı. */
  readonly counts = { hi: 0, lo: 0, hidden: 0 };

  constructor(items: LodItem[], hiGeo: THREE.BufferGeometry, loGeo: THREE.BufferGeometry, material: THREE.Material, opts: LodOptions = {}) {
    const size = opts.cell ?? 90;
    this.near2 = (opts.near ?? 110) ** 2;
    this.far2 = (opts.far ?? 900) ** 2;
    const buckets = new Map<string, LodItem[]>();
    for (const it of items) {
      const k = `${Math.floor(it.matrix.elements[12] / size)},${Math.floor(it.matrix.elements[14] / size)}`;
      let b = buckets.get(k);
      if (!b) buckets.set(k, (b = []));
      b.push(it);
    }
    for (const list of buckets.values()) {
      const mk = (geo: THREE.BufferGeometry, shadow: boolean) => {
        const m = new THREE.InstancedMesh(geo, material, list.length);
        list.forEach((it, i) => {
          m.setMatrixAt(i, it.matrix);
          if (it.color) m.setColorAt(i, it.color);
        });
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        m.castShadow = shadow;
        m.receiveShadow = !!opts.receiveShadow && shadow;
        this.group.add(m);
        return m;
      };
      const hi = mk(hiGeo, true);
      const lo = mk(loGeo, false);
      lo.visible = false;
      const c = hi.boundingSphere!.center;
      this.cells.push({ x: c.x, z: c.z, hi, lo });
    }
  }

  /** Kamera konumuna göre seviye seçer (birkaç karede bir çağırmak yeterli). */
  update(cam: THREE.Vector3): void {
    let hi = 0, lo = 0, hidden = 0;
    for (const c of this.cells) {
      const dx = c.x - cam.x, dz = c.z - cam.z;
      const d2 = dx * dx + dz * dz;
      const near = d2 < this.near2;
      const show = d2 < this.far2;
      c.hi.visible = near;
      c.lo.visible = !near && show;
      if (near) hi++;
      else if (show) lo++;
      else hidden++;
    }
    this.counts.hi = hi;
    this.counts.lo = lo;
    this.counts.hidden = hidden;
  }

  /** Gölge kalite ayarı: gölge kapalıyken detaylı hücreler de gölge düşürmez. */
  setShadows(on: boolean): void {
    for (const c of this.cells) c.hi.castShadow = on;
  }
}
