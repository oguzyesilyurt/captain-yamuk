import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { lathe } from './geo';

/*
 * Modüler, stilize kaptan karakteri.
 * - Hiyerarşik eklem grupları (kalça → omurga → göğüs → boyun/kafa, omuz → dirsek → el, kalça → diz → bilek).
 * - Görünüm `CaptainLook` ile tanımlanır; yüz parçaları (sakal, saç, ten, göz) ayrı modüllerdir ve
 *   `setLook` ile yeniden kurulur. İleride fotoğraftan türetilen renk/ölçüler buraya beslenebilir.
 * - Animasyonlar prosedüreldir: yürüme/koşu döngüsü + bekleme üstüne tek seferlik eylemler
 *   (etkileşim, şaşırma, sinirlenme) yumuşak ağırlıkla bindirilir.
 * Yerel eksen: +z ileri (yüz), +y yukarı, +x karakterin solu. Ayak tabanı y = 0.
 */

export type BeardStyle = 'full' | 'short' | 'goatee' | 'none';

export interface CaptainLook {
  skin: string;
  hair: string;
  hairStyle: 'bald' | 'short';
  hat: boolean;
  beard: BeardStyle;
  beardColor: string;
  eyes: string;
  uniform: string;
  pants: string;
  /** Kafa / gövde oranı ince ayarı (1 = varsayılan) */
  headScale: number;
  belly: number;
}

export const DEFAULT_LOOK: CaptainLook = {
  skin: '#efc3a0',
  hair: '#4a3a30',
  hairStyle: 'bald',
  hat: false,
  beard: 'full',
  beardColor: '#5a4a40',
  eyes: '#3a2a20',
  uniform: '#f6f3ec',
  pants: '#f6f3ec',
  headScale: 1,
  belly: 1,
};

export type CaptainAction = 'interact' | 'surprised' | 'angry' | 'scan' | 'cheer';

const ACTION_LEN: Record<CaptainAction, number> = { interact: 1.15, surprised: 1.5, angry: 1.7, scan: 1.5, cheer: 1.1 };

const POSE_KEYS = [
  'rootY', 'rootRz', 'spineRx', 'spineRy', 'spineRz', 'headRx', 'headRy', 'headRz',
  'lShRx', 'lShRz', 'lElRx', 'rShRx', 'rShRz', 'rElRx',
  'lHipRx', 'lHipRz', 'lKnRx', 'lAnRx', 'rHipRx', 'rHipRz', 'rKnRx', 'rAnRx',
  'brow', 'eye', 'mouth', 'cap',
] as const;
type PoseKey = (typeof POSE_KEYS)[number];
type Pose = Record<PoseKey, number>;
const zeroPose = (): Pose => Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as Pose;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Eylem zarfı: hızlı giriş, yumuşak çıkış */
const envelope = (t: number) => smooth(0, 0.14, t) * (1 - smooth(0.78, 1, t));

/** Sağa/sola simetrik parçalar için yardımcı */
const SIDES = [1, -1] as const;

/**
 * Tek bacak yürüme döngüsü (faz 0..2π). [0, π): duruş, kalça -1 → +1 doğrusal (ayak geri);
 * [π, 2π): salınım, kosinüsle +1 → -1 (ayak öne), lift diz bükümü 0..1.
 */
function gait(phase: number): { hip: number; lift: number } {
  const TAU = Math.PI * 2;
  const q = ((phase % TAU) + TAU) % TAU;
  if (q < Math.PI) return { hip: (2 * q) / Math.PI - 1, lift: 0 };
  const u = (q - Math.PI) / Math.PI; // 0..1
  return { hip: Math.cos(u * Math.PI), lift: Math.sin(u * Math.PI) };
}

/** Kalça ekleminden taban altına bacak boyu (m, ölçek 1). */
const LEG_LEN = 0.83;
/** Hıza bağlı tek adım uzunluğu (m): sakin yürüyüşte kısa, koşuda uzun. */
function stepLength(speed: number): number {
  return Math.min(1.15, 0.32 + 0.26 * speed);
}

export class Captain {
  readonly group = new THREE.Group();
  look: CaptainLook;

  // eklemler
  private root = new THREE.Group(); // zıplama / ağırlık aktarımı
  private hips = new THREE.Group();
  private spine = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private face = new THREE.Group(); // yeniden kurulabilir yüz modülü
  private capGroup = new THREE.Group();
  private shoulder: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };
  private elbow: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };
  private hip: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };
  private knee: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };
  private ankle: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };

  // yüz ifadesi parçaları
  private eyes: THREE.Object3D[] = [];
  private brows: THREE.Object3D[] = [];
  private mouth: THREE.Object3D | null = null;

  private mats: Record<string, THREE.MeshStandardMaterial> = {};
  private pose = zeroPose();
  private phase = 0;
  private walkW = 0;
  /** Hıza göre hesaplanan kalça salınım açısı (rad). */
  private swing = 0;
  private runW = 0;
  private time = 0;
  private blinkIn = 2.5;
  private blink = 0;
  private action: { kind: CaptainAction; t: number; len: number } | null = null;
  private hands: Record<'l' | 'r', THREE.Group> = { l: new THREE.Group(), r: new THREE.Group() };
  /** Elde telefon: hedef (0/1) ve yumuşatılmış ağırlık */
  private phoneOn = 0;
  private phoneW = 0;
  private phone = new THREE.Group();

  constructor(look: Partial<CaptainLook> = {}) {
    this.group.name = 'captain';
    this.face.name = 'captain-face';
    this.capGroup.name = 'captain-cap';
    this.look = { ...DEFAULT_LOOK, ...look };
    this.buildMaterials();
    this.buildBody();
    this.buildFace();
    this.buildPhone();
    this.group.add(this.root);
    this.root.add(this.hips);
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  // ---------------------------------------------------------------- görünüm
  private buildMaterials(): void {
    const L = this.look;
    const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.mats = {
      skin: std(L.skin, 0.55),
      hair: std(L.hair, 0.85),
      beard: std(L.beardColor, 0.9),
      uniform: std(L.uniform, 0.62),
      pants: std(L.pants, 0.66),
      epaulet: std('#22345a', 0.6),
      white: std('#f6f3ec', 0.5),
      gold: std('#e8b64a', 0.32, 0.55),
      shoe: std('#17171c', 0.28, 0.1),
      black: std('#141418', 0.4),
      eyeWhite: std('#fbfaf6', 0.25),
      phone: std('#1c2230', 0.35, 0.3),
      iris: std(L.eyes, 0.3),
      tie: std('#16203a', 0.45),
      mouth: std('#6b2a24', 0.6),
    };
    for (const [key, material] of Object.entries(this.mats)) material.name = `captain-${key}`;
  }

  /** Görünümü değiştirir: renkler anında, sakal/kafa ölçeği yüz modülü yeniden kurularak. */
  setLook(look: Partial<CaptainLook>): void {
    Object.assign(this.look, look);
    const L = this.look;
    this.mats.skin.color.set(L.skin);
    this.mats.hair.color.set(L.hair);
    this.mats.beard.color.set(L.beardColor);
    this.mats.uniform.color.set(L.uniform);
    this.mats.pants.color.set(L.pants);
    this.mats.iris.color.set(L.eyes);
    if (L.hat && !this.capGroup.children.length) this.buildCap();
    this.capGroup.visible = L.hat;
    this.buildFace();
  }

  private mesh(geo: THREE.BufferGeometry, mat: string, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(geo, this.mats[mat]);
    m.name = `captain-${mat}`;
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  private buildBody(): void {
    const L = this.look;
    // ---- kalça / pantolon üstü
    this.hips.position.y = 0.86;
    const pelvis = this.mesh(new THREE.SphereGeometry(0.17, 20, 14), 'pants', this.hips, 0, -0.02, 0);
    pelvis.scale.set(1.08, 0.62, 0.78);

    // ---- bacaklar
    for (const s of SIDES) {
      const k = s > 0 ? 'l' : 'r';
      const hip = this.hip[k];
      hip.position.set(0.095 * s, -0.03, 0);
      this.hips.add(hip);
      const thigh = this.mesh(new THREE.CapsuleGeometry(0.078, 0.3, 6, 14), 'pants', hip, 0, -0.19, 0);
      thigh.scale.set(1, 1, 0.95);
      const knee = this.knee[k];
      knee.position.y = -0.4;
      hip.add(knee);
      this.mesh(new THREE.CapsuleGeometry(0.066, 0.3, 6, 14), 'pants', knee, 0, -0.18, 0);
      const ankle = this.ankle[k];
      ankle.position.y = -0.38;
      knee.add(ankle);
      // ayakkabı: yuvarlak burunlu, lathe ile
      const shoeGeo = lathe(
        [[0, 0], [0.05, 0.004], [0.062, 0.03], [0.058, 0.062], [0.04, 0.085], [0, 0.09]],
        18,
      );
      shoeGeo.rotateX(Math.PI / 2);
      const shoe = this.mesh(shoeGeo, 'shoe', ankle, 0, -0.07, -0.05);
      shoe.scale.set(1.05, 0.75, 2.3);
      shoe.position.y = -0.03;
      const sole = this.mesh(new RoundedBoxGeometry(0.12, 0.025, 0.27, 2, 0.012), 'black', ankle, 0, -0.068, 0.045);
      sole.castShadow = false;
    }

    // ---- gövde (ceket) : lathe, derinlikte basık
    this.spine.position.y = 0.04;
    this.hips.add(this.spine);
    const b = L.belly;
    const torsoGeo = lathe(
      [
        [0, -0.08], [0.17, -0.07], [0.19 * b, 0.02], [0.2 * b, 0.12], [0.19 * b, 0.24], [0.205, 0.36],
        [0.215, 0.42], [0.19, 0.475], [0.12, 0.505], [0.05, 0.515], [0, 0.515],
      ],
      28,
    );
    const torso = this.mesh(torsoGeo, 'uniform', this.spine);
    torso.scale.set(1, 1, 0.74);
    // gömlek yakası + kravat (göğüs önü, V şekli)
    const v = new THREE.Shape();
    v.moveTo(-0.075, 0.5);
    v.lineTo(0.075, 0.5);
    v.lineTo(0.0, 0.3);
    v.closePath();
    const shirt = new THREE.ExtrudeGeometry(v, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
    this.mesh(shirt, 'white', this.spine, 0, 0, 0.122);
    const tie = new THREE.Shape();
    tie.moveTo(-0.018, 0.49);
    tie.lineTo(0.018, 0.49);
    tie.lineTo(0.026, 0.36);
    tie.lineTo(0, 0.325);
    tie.lineTo(-0.026, 0.36);
    tie.closePath();
    this.mesh(new THREE.ExtrudeGeometry(tie, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), 'tie', this.spine, 0, 0, 0.14);
    // düğmeler (iki sıra) ve kemer
    const btn = new THREE.SphereGeometry(0.014, 10, 8);
    for (const y of [0.27, 0.18, 0.09]) for (const s of SIDES) this.mesh(btn, 'gold', this.spine, 0.05 * s, y, 0.148 - (0.27 - y) * 0.03).scale.set(1, 1, 0.6);
    const belt = this.mesh(new THREE.TorusGeometry(0.188, 0.018, 8, 32), 'black', this.spine, 0, -0.03, 0);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.02, 0.75, 1);
    this.mesh(new RoundedBoxGeometry(0.06, 0.04, 0.02, 2, 0.008), 'gold', this.spine, 0, -0.03, 0.142);

    // ---- apoletler (göğse sabit, kolla dönmez): yuvarlak plaka + 3 altın şerit
    for (const s of SIDES) {
      const ep = new THREE.Group();
      ep.position.set(0.19 * s, 0.515, -0.005);
      ep.rotation.z = -0.22 * s;
      this.spine.add(ep);
      this.mesh(new RoundedBoxGeometry(0.15, 0.03, 0.11, 3, 0.014), 'epaulet', ep);
      for (let i = 0; i < 3; i++) this.mesh(new RoundedBoxGeometry(0.018, 0.012, 0.1, 2, 0.005), 'gold', ep, (-0.035 + i * 0.035) * s, 0.021, 0);
      this.mesh(new THREE.SphereGeometry(0.012, 10, 8), 'gold', ep, -0.055 * s, 0.018, 0);
    }

    // ---- kollar
    for (const s of SIDES) {
      const k = s > 0 ? 'l' : 'r';
      const sh = this.shoulder[k];
      sh.position.set(0.215 * s, 0.42, 0);
      this.spine.add(sh);
      this.mesh(new THREE.SphereGeometry(0.075, 16, 12), 'uniform', sh);
      this.mesh(new THREE.CapsuleGeometry(0.06, 0.22, 6, 14), 'uniform', sh, 0, -0.15, 0);
      const el = this.elbow[k];
      el.position.y = -0.29;
      sh.add(el);
      this.mesh(new THREE.CapsuleGeometry(0.052, 0.2, 6, 14), 'uniform', el, 0, -0.13, 0);
      // kol ağzı altın şeritleri
      for (const y of [-0.21, -0.235]) {
        const ring = this.mesh(new THREE.TorusGeometry(0.054, 0.0065, 6, 20), 'gold', el, 0, y, 0);
        ring.rotation.x = Math.PI / 2;
      }
      // el: avuç + başparmak
      const hand = this.hands[k];
      hand.position.y = -0.3;
      el.add(hand);
      this.mesh(new THREE.SphereGeometry(0.05, 14, 12), 'skin', hand).scale.set(0.95, 1.2, 0.72);
      const thumb = this.mesh(new THREE.CapsuleGeometry(0.017, 0.035, 4, 8), 'skin', hand, -0.03 * s, 0.01, 0.025);
      thumb.rotation.z = 0.6 * s;
      thumb.rotation.x = -0.4;
    }

    // ---- boyun ve kafa
    this.neck.position.y = 0.5;
    this.spine.add(this.neck);
    this.mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 14), 'skin', this.neck, 0, 0.03, 0);
    // beyaz gömlek yakası
    const collar = this.mesh(new THREE.TorusGeometry(0.068, 0.018, 8, 22), 'white', this.neck, 0, 0.0, 0.005);
    collar.rotation.x = Math.PI / 2;
    this.head.position.y = 0.07;
    this.neck.add(this.head);
    this.head.add(this.face);
    this.head.add(this.capGroup);
    if (L.hat) this.buildCap();
    this.capGroup.visible = L.hat;
  }

  private buildCap(): void {
    const c = this.capGroup;
    c.position.set(0, 0.255, -0.01);
    c.rotation.x = -0.08;
    this.head.add(c);
    // tepe (beyaz, kenara doğru taşkın)
    const crown = lathe([[0, 0.085], [0.12, 0.083], [0.195, 0.07], [0.205, 0.055], [0.19, 0.04], [0.165, 0.025]], 30);
    this.mesh(crown, 'white', c).scale.set(1, 1, 0.95);
    // bant
    this.mesh(new THREE.CylinderGeometry(0.168, 0.172, 0.065, 30, 1, true), 'black', c, 0, 0.0, 0);
    const band = this.mesh(new THREE.TorusGeometry(0.17, 0.008, 6, 30), 'gold', c, 0, -0.03, 0);
    band.rotation.x = Math.PI / 2;
    // siperlik: yarım elips, bevel
    const vis = new THREE.Shape();
    vis.absellipse(0, 0, 0.16, 0.11, 0, Math.PI, false, 0);
    vis.closePath();
    const visor = new THREE.ExtrudeGeometry(vis, { depth: 0.008, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 2, curveSegments: 20 });
    visor.rotateX(Math.PI / 2);
    const vm = this.mesh(visor, 'shoe', c, 0, -0.035, 0.13);
    vm.rotation.x = 0.32;
    vm.scale.z = 1;
    // amblem: altın çapa benzeri rozet
    const badge = this.mesh(new THREE.SphereGeometry(0.03, 14, 10), 'gold', c, 0, 0.02, 0.17);
    badge.scale.set(1.2, 1, 0.4);
    for (const s of SIDES) {
      const leaf = this.mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 6), 'gold', c, 0.035 * s, 0.015, 0.165);
      leaf.rotation.z = 0.9 * s;
    }
  }

  /** Yüz modülü: kafa, kulak, göz, kaş, burun, ağız, saç, sakal. Görünüm değişince yeniden kurulur. */
  private buildFace(): void {
    const f = this.face;
    for (const child of [...f.children]) {
      f.remove(child);
      child.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.eyes = [];
    this.brows = [];
    const L = this.look;
    f.scale.setScalar(L.headScale);
    const C = 0.15; // kafa merkezi (boyun üstü)

    const scalp = this.mesh(new THREE.SphereGeometry(0.17, 32, 24), 'skin', f, 0, C, 0);
    scalp.name = 'captain-scalp';
    scalp.scale.set(1, 1.04, 0.98);
    // yanaklar (dolgun)
    for (const s of SIDES) this.mesh(new THREE.SphereGeometry(0.045, 14, 10), 'skin', f, 0.082 * s, C - 0.025, 0.118);
    // kulaklar
    for (const s of SIDES) this.mesh(new THREE.SphereGeometry(0.04, 12, 10), 'skin', f, 0.168 * s, C, -0.005).scale.set(0.5, 1, 0.8);
    // burun
    this.mesh(new THREE.SphereGeometry(0.036, 16, 12), 'skin', f, 0, C - 0.015, 0.17).scale.set(1, 0.95, 1.05);
    // gözler: beyaz + iris + parıltı; grup ölçeği kırpma/şaşırma için
    for (const s of SIDES) {
      const eye = new THREE.Group();
      eye.position.set(0.062 * s, C + 0.03, 0.145);
      f.add(eye);
      this.mesh(new THREE.SphereGeometry(0.03, 16, 12), 'eyeWhite', eye).scale.set(1, 1.15, 0.6);
      this.mesh(new THREE.SphereGeometry(0.017, 12, 10), 'iris', eye, 0, -0.002, 0.014).scale.set(1, 1.1, 0.6);
      const hl = this.mesh(new THREE.SphereGeometry(0.005, 6, 5), 'eyeWhite', eye, 0.006, 0.008, 0.024);
      hl.castShadow = false;
      this.eyes.push(eye);
      const brow = new THREE.Group();
      brow.position.set(0.062 * s, C + 0.085, 0.142);
      f.add(brow);
      const bm = this.mesh(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), L.beard === 'none' ? 'hair' : 'beard', brow);
      bm.rotation.z = Math.PI / 2;
      this.brows.push(brow);
    }
    // ağız (şaşırınca açılır)
    const mouth = this.mesh(new THREE.SphereGeometry(0.022, 14, 10), 'mouth', f, 0, C - 0.09, 0.168);
    mouth.scale.set(1.3, 0.15, 0.5);
    this.mouth = mouth;

    // Kel görünümde saç geometrisi üretme; sakal ve kaşlar bağımsız kalır.
    if (L.hairStyle === 'short') {
      const hair = new THREE.SphereGeometry(0.178, 28, 18, Math.PI * 0.83, Math.PI * 1.34, Math.PI * 0.18, Math.PI * 0.42);
      this.mesh(hair, 'hair', f, 0, C + 0.01, -0.005);
    }

    // sakal modülü
    if (L.beard !== 'none') {
      const full = L.beard === 'full';
      if (L.beard !== 'goatee') {
        // çeneyi saran kabuk (alt yarı küre dilimi)
        const shell = new THREE.SphereGeometry(0.178, 28, 16, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.56, Math.PI * (full ? 0.42 : 0.36));
        const sm = this.mesh(shell, 'beard', f, 0, C + 0.005, 0.008);
        sm.rotation.y = 0;
        sm.scale.set(1.02, full ? 1.08 : 1, 1.02);
        // favoriler
        for (const s of SIDES) this.mesh(new THREE.CapsuleGeometry(0.022, 0.06, 4, 8), 'beard', f, 0.158 * s, C - 0.02, 0.03).rotation.x = 0.2;
      }
      // çene yumrusu
      this.mesh(new THREE.SphereGeometry(full ? 0.075 : 0.05, 16, 12), 'beard', f, 0, C - (full ? 0.135 : 0.12), 0.095).scale.set(1.15, 0.85, 0.85);
      // bıyık: iki yuvarlak tutam
      for (const s of SIDES) {
        const m = this.mesh(new THREE.CapsuleGeometry(0.018, 0.05, 4, 10), 'beard', f, 0.03 * s, C - 0.058, 0.163);
        m.rotation.z = (Math.PI / 2) * s - 0.35 * s;
        m.scale.set(1, 1, 0.75);
      }
    }
    f.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  /** Sağ elde yuvarlak köşeli telefon; ekranı kaptanın yüzüne bakar. */
  private buildPhone(): void {
    const ph = this.phone;
    ph.name = 'captain-phone';
    this.mesh(new RoundedBoxGeometry(0.074, 0.142, 0.014, 2, 0.007), 'phone', ph);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1a2a, emissive: 0x7fd0ff, emissiveIntensity: 0.75, roughness: 0.2 });
    screenMat.name = 'captain-phone-screen';
    this.mats.screen = screenMat;
    const scr = this.mesh(new RoundedBoxGeometry(0.064, 0.126, 0.002, 1, 0.006), 'screen', ph, 0, 0, 0.0075);
    scr.castShadow = false;
    // avuçta: el kemiğinin ucunda, ekran yukarı-geri (yüze) dönük
    ph.position.set(0.015, -0.055, 0.035);
    ph.rotation.set(-1.25, 0, 0.12);
    ph.scale.setScalar(0.001);
    ph.visible = false;
    this.hands.r.add(ph);
  }

  /** Telefona bakma: kol kalkar, baş eğilir, telefon elde belirir. */
  setPhone(on: boolean): void {
    this.phoneOn = on ? 1 : 0;
  }

  get phoneWeight(): number {
    return this.phoneW;
  }

  // ---------------------------------------------------------------- animasyon
  /** Tek seferlik eylem başlatır; süresini (sn) döner. Devam eden eylem varsa yerini alır. */
  play(kind: CaptainAction): number {
    this.action = { kind, t: 0, len: ACTION_LEN[kind] };
    return ACTION_LEN[kind];
  }

  get busy(): boolean {
    return this.action !== null;
  }

  get currentAction(): CaptainAction | null {
    return this.action?.kind ?? null;
  }

  /** speed: gerçek yatay hız (m/s). Yürüme ~1.25, koşu ~2.9. */
  update(dt: number, speed: number): void {
    this.time += dt;
    const t = this.time;
    const walkT = smooth(0.05, 0.55, speed);
    const runT = smooth(2.0, 2.8, speed);
    const k = 1 - Math.exp(-dt * 10);
    this.walkW += (walkT - this.walkW) * k;
    this.runW += (runT - this.runW) * k;
    // Ayak kaymasız döngü: adım uzunluğu hızla büyür, kadans = hız / adım.
    // Bir adım = π faz; basan ayak bedene göre tam hız kadar geriye gider.
    const legLen = LEG_LEN * this.group.scale.x;
    const step = stepLength(speed) * this.group.scale.x;
    if (speed > 0.02) this.phase += (dt * Math.PI * speed) / step;
    else if (this.walkW > 0.01) {
      // dururken bacaklar en yakın duruş fazına (sp ≈ 0) yerleşir
      const target = Math.round(this.phase / Math.PI) * Math.PI;
      this.phase += (target - this.phase) * (1 - Math.exp(-dt * 6));
    }
    this.swing = Math.asin(Math.min(0.85, step / (2 * legLen)));

    const P = this.pose;
    const p = this.phase;
    const w = this.walkW;
    const r = this.runW;
    const sp = Math.sin(p);
    const cp = Math.cos(p); void cp;

    // ---- bekleme: nefes, ağırlık aktarımı, etrafa bakınma
    const breath = Math.sin(t * 1.7);
    const idle = 1 - w;
    P.rootY = -0.006 * breath * idle;
    P.rootRz = 0.02 * Math.sin(t * 0.45) * idle;
    P.spineRx = 0.02 * breath * idle;
    P.spineRy = 0;
    P.spineRz = -0.015 * Math.sin(t * 0.45) * idle;
    P.headRx = -0.03 + 0.03 * Math.sin(t * 0.33) * idle;
    P.headRy = 0.28 * Math.sin(t * 0.27) * Math.sin(t * 0.11) * idle;
    P.headRz = 0.03 * Math.sin(t * 0.5) * idle;
    P.lShRz = 0.1 + 0.015 * breath;
    P.rShRz = -0.1 - 0.015 * breath;
    P.lShRx = P.rShRx = 0;
    P.lElRx = P.rElRx = -0.15;
    P.lHipRx = P.rHipRx = 0;
    P.lHipRz = 0.03;
    P.rHipRz = -0.03;
    P.lKnRx = P.rKnRx = 0.03;
    P.lAnRx = P.rAnRx = -0.03;
    P.brow = 0;
    P.eye = 1;
    P.mouth = 0;
    P.cap = 0;

    // ---- yürüme / koşu döngüsü
    if (w > 0.001) {
      const A = w * this.swing; // kalça salınımı: adım uzunluğundan (ayak kaymaz)
      const Kn = w * (0.35 + this.swing * 0.9 + 0.5 * r);
      const Ar = w * (0.18 + this.swing * 0.7 + 0.35 * r);
      // Duruşta kalça açısı doğrusal: basan ayak bedene göre sabit hızla geri gider = yerde sabit.
      // Salınımda kosinüsle öne döner; diz yalnızca salınımda bükülür (ayak yerden kalkar).
      const lg = gait(p), rg = gait(p + Math.PI);
      P.lHipRx = lg.hip * A;
      P.rHipRx = rg.hip * A;
      P.lKnRx = 0.03 + Kn * lg.lift;
      P.rKnRx = 0.03 + Kn * rg.lift;
      P.lAnRx = -(P.lHipRx + P.lKnRx) * 0.7;
      P.rAnRx = -(P.rHipRx + P.rKnRx) * 0.7;
      P.lShRx = sp * Ar;
      P.rShRx = -sp * Ar;
      P.lElRx = -0.25 - 0.9 * r * w - 0.15 * Math.max(0, -sp) * w;
      P.rElRx = -0.25 - 0.9 * r * w - 0.15 * Math.max(0, sp) * w;
      P.lShRz = 0.1 + 0.08 * r;
      P.rShRz = -0.1 - 0.08 * r;
      // Pelvis, basan düz bacağın yayını izler: bacaklar açıldıkça alçalır, ayak yerden kalkmaz.
      const legLenS = LEG_LEN * this.group.scale.x;
      // basan bacak: duruşta olan (lift = 0) bacağın açısı
      const stanceHip = lg.lift === 0 ? P.lHipRx : P.rHipRx;
      P.rootY += -legLenS * (1 - Math.cos(stanceHip)) / this.group.scale.x - 0.012 * w - 0.03 * r;
      P.rootRz += 0.035 * sp * w;
      P.spineRx += 0.05 * w + 0.16 * r;
      P.spineRy = 0.1 * sp * w;
      P.headRx += -0.04 * w - 0.08 * r;
      P.headRy *= 1 - w;
      P.headRz *= 1 - w;
    }

    // ---- telefona bakma (yürürken de tutulabilir; kol ve baş bindirmesi)
    this.phoneW += (this.phoneOn - this.phoneW) * (1 - Math.exp(-dt * 7));
    if (this.phoneW < 0.002 && !this.phoneOn) this.phoneW = 0;
    if (this.phoneW > 0) {
      const q = this.phoneW;
      const m = (key: PoseKey, v: number, wgt = q) => (P[key] += (v - P[key]) * wgt);
      const scroll = Math.sin(t * 2.3) * 0.04 + Math.max(0, Math.sin(t * 0.9)) ** 8 * 0.12; // başparmakla kaydırma
      m('rShRx', -0.5 + scroll * 0.3);
      m('rShRz', 0.22);
      m('rElRx', -1.85 + scroll);
      m('lShRx', -0.42);
      m('lShRz', -0.18);
      m('lElRx', -1.55);
      m('headRx', 0.42 + 0.03 * Math.sin(t * 0.7));
      m('headRy', 0.08 * Math.sin(t * 0.37));
      m('headRz', 0);
      m('spineRx', 0.06);
      m('brow', 0.25 * Math.max(0, Math.sin(t * 0.5)));
    }
    this.phone.visible = this.phoneW > 0.05;
    this.phone.scale.setScalar(Math.max(0.001, smooth(0.05, 0.6, this.phoneW)));

    // ---- göz kırpma
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blink = 0.13;
      this.blinkIn = 2 + Math.random() * 3.5;
    }
    if (this.blink > 0) {
      this.blink -= dt;
      P.eye = 0.12;
    }

    // ---- eylem bindirme
    const a = this.action;
    if (a) {
      a.t += dt;
      const n = a.t / a.len;
      if (n >= 1) this.action = null;
      else this.applyAction(a.kind, n, a.t, envelope(n));
    }

    this.apply();
  }

  private applyAction(kind: CaptainAction, n: number, t: number, e: number): void {
    const P = this.pose;
    const mix = (key: PoseKey, v: number, weight = e) => (P[key] += (v - P[key]) * weight);
    if (kind === 'interact') {
      // sağ kolla uzanıp düzeltme hareketi + başla takip
      const reach = smooth(0, 0.35, n) * (1 - smooth(0.75, 1, n));
      const wig = Math.sin(t * 16) * 0.12 * smooth(0.35, 0.45, n) * (1 - smooth(0.65, 0.75, n));
      mix('rShRx', -1.45 + wig);
      mix('rShRz', -0.18 + wig * 0.5);
      mix('rElRx', -0.35);
      mix('lShRx', -0.25);
      mix('lElRx', -0.9);
      mix('spineRx', 0.08);
      mix('headRx', -0.18);
      mix('headRy', 0);
      mix('rootY', -0.02 * reach);
      mix('brow', 0.3);
    } else if (kind === 'scan') {
      // radar: sağ el alında siper, kafa sağa sola tarar, hafif öne eğilir
      mix('rShRx', -1.25);
      mix('rShRz', -0.85);
      mix('rElRx', -2.1);
      mix('lShRz', 0.25);
      mix('lElRx', -0.5);
      mix('spineRx', 0.1);
      mix('headRy', Math.sin(n * Math.PI * 2) * 0.7);
      mix('headRx', -0.08);
      mix('brow', 0.5);
      mix('eye', 1.2);
    } else if (kind === 'cheer') {
      // başarı: tek kol havaya, küçük sıçrama
      const hop = Math.max(0, Math.sin(Math.min(1, n / 0.45) * Math.PI));
      mix('rootY', 0.07 * hop, 1);
      mix('rShRz', -2.6);
      mix('rElRx', -0.3 + Math.sin(t * 18) * 0.15);
      mix('lShRz', 0.3);
      mix('lElRx', -0.9);
      mix('headRx', -0.15);
      mix('brow', 0.6);
      mix('mouth', 0.5);
    } else if (kind === 'surprised') {
      // küçük zıplama, kollar havaya, kep havalanır, gözler büyür, ağız "O"
      const hop = Math.max(0, Math.sin(Math.min(1, n / 0.38) * Math.PI));
      const settle = smooth(0.4, 1, n);
      mix('rootY', 0.16 * hop - 0.05 * (1 - hop) * (1 - settle), 1);
      mix('lShRz', 2.3 - 0.4 * settle);
      mix('rShRz', -2.3 + 0.4 * settle);
      mix('lShRx', -0.3);
      mix('rShRx', -0.3);
      mix('lElRx', -0.5 + 0.15 * Math.sin(t * 20));
      mix('rElRx', -0.5 - 0.15 * Math.sin(t * 20));
      mix('lHipRx', -0.25 * hop);
      mix('rHipRx', -0.25 * hop);
      mix('lKnRx', 0.5 * hop);
      mix('rKnRx', 0.5 * hop);
      mix('spineRx', -0.18);
      mix('headRx', -0.3);
      mix('headRy', 0);
      mix('brow', 1);
      mix('eye', 1.45);
      mix('mouth', 1);
      mix('cap', 0.14 * Math.max(0, Math.sin(Math.min(1, n / 0.55) * Math.PI)), 1);
    } else {
      // sinirlenme: ayak vurma, yumruk sallama, kafa sallama, çatık kaş
      const stomp = Math.max(0, Math.sin(t * 9)) * smooth(0.1, 0.2, n) * (1 - smooth(0.7, 0.85, n));
      const shake = Math.sin(t * 22) * 0.18;
      mix('rHipRx', -0.45 * stomp);
      mix('rKnRx', 0.7 * stomp);
      mix('lShRx', -0.6 + shake);
      mix('rShRx', -0.6 - shake);
      mix('lShRz', 0.35);
      mix('rShRz', -0.35);
      mix('lElRx', -1.9);
      mix('rElRx', -1.9);
      mix('spineRx', 0.14);
      mix('headRx', 0.12);
      mix('headRy', Math.sin(t * 14) * 0.25);
      mix('headRz', 0);
      mix('brow', -1);
      mix('eye', 0.75);
      mix('mouth', 0.45);
      mix('rootY', -0.03);
    }
  }

  private apply(): void {
    const P = this.pose;
    this.root.position.y = P.rootY;
    this.root.rotation.z = P.rootRz;
    this.spine.rotation.set(P.spineRx, P.spineRy, P.spineRz);
    this.head.rotation.set(P.headRx, P.headRy, P.headRz);
    this.shoulder.l.rotation.set(P.lShRx, 0, P.lShRz);
    this.shoulder.r.rotation.set(P.rShRx, 0, P.rShRz);
    this.elbow.l.rotation.x = P.lElRx;
    this.elbow.r.rotation.x = P.rElRx;
    this.hip.l.rotation.set(P.lHipRx, 0, P.lHipRz);
    this.hip.r.rotation.set(P.rHipRx, 0, P.rHipRz);
    this.knee.l.rotation.x = P.lKnRx;
    this.knee.r.rotation.x = P.rKnRx;
    this.ankle.l.rotation.x = P.lAnRx;
    this.ankle.r.rotation.x = P.rAnRx;
    // yüz
    for (const e of this.eyes) e.scale.set(1 + (P.eye - 1) * 0.3, Math.max(0.08, P.eye), 1);
    this.brows.forEach((b, i) => {
      const s = i === 0 ? 1 : -1;
      b.position.y = 0.15 + 0.085 + P.brow * 0.022;
      b.rotation.z = P.brow < 0 ? P.brow * 0.35 * s : P.brow * -0.12 * s;
    });
    if (this.mouth) this.mouth.scale.set(1.3 - P.mouth * 0.45, 0.15 + P.mouth * 0.9, 0.5);
    this.capGroup.position.y = 0.255 + P.cap;
    this.capGroup.rotation.z = P.cap * 1.2;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of Object.values(this.mats)) m.dispose();
  }
}

/** Kabinde askıda duran yedek ceket için gövde profili (karakterle aynı kalıp). */
export function jacketGeometry(): THREE.BufferGeometry {
  const g = lathe(
    [[0, -0.1], [0.17, -0.09], [0.19, 0.02], [0.2, 0.14], [0.2, 0.36], [0.22, 0.42], [0.19, 0.475], [0.1, 0.5], [0, 0.5]],
    24,
  );
  g.scale(1, 1, 0.55);
  return g;
}

