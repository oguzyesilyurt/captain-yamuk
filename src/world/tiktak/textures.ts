import * as THREE from 'three';
import { LOT, PAVE_X1, ROAD_HW } from './route';

/** TikTak haritası için prosedürel canvas dokuları. */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement, repeat = false, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
function speckle(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number): void {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

export const ROAD_REPEAT = 12; // m: bir doku tekrarı (kesik çizgi 4 m + 8 m boşluk)

/** Yol: u = enine (0..1 = -HW..+HW), v = boyuna (1 tekrar = ROAD_REPEAT m). */
export function roadTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#4a4d53';
  g.fillRect(0, 0, W, H);
  speckle(g, W, H, 5000, 0.12);
  const u = (lat: number) => ((lat + ROAD_HW) / (2 * ROAD_HW)) * W;
  // tekerlek izleri (şerit ortaları biraz koyu)
  for (const lat of [-2.55, -1.45, 1.45, 2.55]) {
    const grad = g.createLinearGradient(u(lat) - 10, 0, u(lat) + 10, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.5, 'rgba(20,20,24,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(u(lat) - 10, 0, 20, H);
  }
  // kenar çizgileri
  g.fillStyle = '#f2efe6';
  const lw = (0.16 / (2 * ROAD_HW)) * W;
  g.fillRect(u(-4.2) - lw / 2, 0, lw, H);
  g.fillRect(u(4.2) - lw / 2, 0, lw, H);
  // orta kesik çizgi: 4 m çizgi / 12 m
  g.fillRect(u(0) - lw / 2, 0, lw, (4 / ROAD_REPEAT) * H);
  // kenar bandı (banket)
  g.fillStyle = 'rgba(120,118,110,0.55)';
  g.fillRect(0, 0, u(-4.42), H);
  g.fillRect(u(4.42), 0, W - u(4.42), H);
  return tex(c, true);
}

/** Otopark: park çizgileri, iade alanı yazısı. Düzlem (LOT.x0..PAVE_X1, z0..z1) üzerine tam oturur. */
export function lotTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 640;
  const [c, g] = canvas(W, H);
  const X = (x: number) => ((x - LOT.x0) / (PAVE_X1 - LOT.x0)) * W;
  const Z = (z: number) => ((z - LOT.z0) / (LOT.z1 - LOT.z0)) * H;
  g.fillStyle = '#55585e';
  g.fillRect(0, 0, W, H);
  speckle(g, W, H, 9000, 0.1);
  g.strokeStyle = '#f4f1e8';
  g.lineWidth = 5;
  for (const zs of [-1, 1]) {
    const zEdge = zs < 0 ? LOT.z0 : LOT.z1;
    const zIn = zEdge - zs * 5.6;
    for (let x = -498; x <= -467; x += 3) {
      g.beginPath();
      g.moveTo(X(x), Z(zEdge));
      g.lineTo(X(x), Z(zIn));
      g.stroke();
    }
  }
  // iade alanı: turuncu çerçeve + yazı
  g.strokeStyle = '#ffb347';
  g.lineWidth = 8;
  g.setLineDash([22, 14]);
  g.strokeRect(X(-486), Z(-3.4), X(-472) - X(-486), Z(3.4) - Z(-3.4));
  g.setLineDash([]);
  g.fillStyle = 'rgba(255,179,71,0.9)';
  g.font = '900 54px system-ui, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.translate(X(-479), Z(0));
  g.rotate(Math.PI / 2);
  g.fillText('İADE', 0, 0);
  g.restore();
  // çıkış oku
  g.fillStyle = 'rgba(244,241,232,0.85)';
  g.save();
  g.translate(X(-462), Z(0));
  g.beginPath();
  g.moveTo(26, 0);
  g.lineTo(-6, -24);
  g.lineTo(-6, -10);
  g.lineTo(-34, -10);
  g.lineTo(-34, 10);
  g.lineTo(-6, 10);
  g.lineTo(-6, 24);
  g.closePath();
  g.fill();
  g.restore();
  return tex(c);
}

export interface SignSpec {
  title: string;
  sub?: string;
  /** zemin rengi: yeşil otoyol, mavi şehir, kahverengi turistik, turuncu */
  bg?: string;
  arrow?: 'right' | 'left' | 'up' | 'uturn';
}

/** Yuvarlak köşeli yol levhası (beyaz bordür + yazı + ok). 1024×(aspect) */
export function signTexture(s: SignSpec, aspect = 3.4): THREE.CanvasTexture {
  const W = 1024;
  const H = Math.round(W / aspect);
  const [c, g] = canvas(W, H);
  g.clearRect(0, 0, W, H);
  const r = H * 0.14;
  g.fillStyle = s.bg ?? '#1f7a45';
  g.beginPath();
  g.roundRect(4, 4, W - 8, H - 8, r);
  g.fill();
  g.strokeStyle = '#f7f5ee';
  g.lineWidth = H * 0.035;
  g.beginPath();
  g.roundRect(H * 0.06, H * 0.06, W - H * 0.12, H - H * 0.12, r * 0.75);
  g.stroke();
  g.fillStyle = '#f7f5ee';
  g.textBaseline = 'middle';
  const hasArrow = !!s.arrow;
  const tx = hasArrow ? H * 0.95 : W / 2;
  g.textAlign = hasArrow ? 'left' : 'center';
  const maxW = W - (hasArrow ? H * 1.15 : H * 0.3);
  if (s.sub) {
    g.font = `900 ${Math.round(H * 0.36)}px system-ui, "Segoe UI", sans-serif`;
    g.fillText(s.title, tx, H * 0.38, maxW);
    g.font = `700 ${Math.round(H * 0.17)}px system-ui, "Segoe UI", sans-serif`;
    g.fillText(s.sub, tx, H * 0.72, maxW);
  } else {
    g.font = `900 ${Math.round(H * 0.42)}px system-ui, "Segoe UI", sans-serif`;
    g.fillText(s.title, tx, H * 0.52, maxW);
  }
  if (s.arrow) {
    g.save();
    g.translate(H * 0.5, H * 0.5);
    g.lineWidth = H * 0.09;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#f7f5ee';
    const k = H * 0.22;
    g.beginPath();
    if (s.arrow === 'uturn') {
      g.moveTo(-k * 0.7, k);
      g.lineTo(-k * 0.7, -k * 0.1);
      g.arc(0, -k * 0.1, k * 0.7, Math.PI, 0);
      g.lineTo(k * 0.7, k * 0.6);
      g.moveTo(k * 0.25, k * 0.25);
      g.lineTo(k * 0.7, k * 0.75);
      g.lineTo(k * 1.15, k * 0.25);
    } else {
      const rot = s.arrow === 'right' ? 0 : s.arrow === 'left' ? Math.PI : -Math.PI / 2;
      g.rotate(rot);
      g.moveTo(-k, 0);
      g.lineTo(k, 0);
      g.moveTo(k * 0.35, -k * 0.6);
      g.lineTo(k, 0);
      g.lineTo(k * 0.35, k * 0.6);
    }
    g.stroke();
    g.restore();
  }
  return tex(c);
}

/** Yuvarlak hız levhası (kırmızı halka). */
export function limitTexture(text: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#d8262c';
  g.beginPath();
  g.arc(128, 128, 124, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fbfbf7';
  g.beginPath();
  g.arc(128, 128, 94, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1a1a1a';
  g.font = '900 96px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 134, 170);
  return tex(c);
}

/** Terminal cam cephesi: mavi-gök yansımalı paneller + dikmeler. 1 tekrar ≈ 8 m × 12 m. */
export function curtainTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, g] = canvas(256, 384);
  const [ce, ge] = canvas(256, 384);
  const grad = g.createLinearGradient(0, 0, 0, 384);
  grad.addColorStop(0, '#cfe6f5');
  grad.addColorStop(0.45, '#7fb2d6');
  grad.addColorStop(1, '#3d6f97');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 384);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, 256, 384);
  // içeride sıcak ışık (alt kat)
  const warm = g.createLinearGradient(0, 230, 0, 384);
  warm.addColorStop(0, 'rgba(255,220,160,0)');
  warm.addColorStop(1, 'rgba(255,214,150,0.55)');
  g.fillStyle = warm;
  g.fillRect(0, 230, 256, 154);
  ge.fillStyle = 'rgba(120,90,50,1)';
  ge.fillRect(0, 300, 256, 84);
  g.fillStyle = '#e9eef2';
  for (let x = 0; x <= 256; x += 64) g.fillRect(x - 3, 0, 6, 384);
  for (const y of [0, 128, 256, 384]) g.fillRect(0, y - 4, 256, 8);
  // çapraz parlama
  g.strokeStyle = 'rgba(255,255,255,0.28)';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(20, 360);
  g.lineTo(220, 40);
  g.stroke();
  return { map: tex(c, true), emissive: tex(ce, true) };
}

/** Ev duvarı: beyaz zemin + pencere sıraları (instanceColor ile boyanır). 1 tekrar = 4 m × 3 m. */
export function houseTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 96);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 96);
  speckle(g, 128, 96, 300, 0.05);
  g.fillStyle = '#d9d2c6';
  g.beginPath();
  g.roundRect(40, 24, 48, 50, 8);
  g.fill();
  const grad = g.createLinearGradient(0, 28, 0, 70);
  grad.addColorStop(0, '#9cc4de');
  grad.addColorStop(1, '#2f4e6b');
  g.fillStyle = grad;
  g.beginPath();
  g.roundRect(44, 28, 40, 42, 6);
  g.fill();
  g.fillStyle = '#efe9df';
  g.fillRect(62, 28, 4, 42);
  return tex(c, true);
}

/** Pist: koyu asfalt, orta kesik çizgi, kenar çizgileri. u enine, v boyuna (1 tekrar 60 m). */
export function runwayTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 512);
  g.fillStyle = '#3c3f44';
  g.fillRect(0, 0, 256, 512);
  speckle(g, 256, 512, 3000, 0.1);
  g.fillStyle = '#f2f0ea';
  g.fillRect(10, 0, 6, 512);
  g.fillRect(240, 0, 6, 512);
  g.fillRect(124, 0, 8, 220);
  return tex(c, true);
}

/** Kırmızı-beyaz bariyer kolu şeritleri. */
export function stripeTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 256);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#f6f3ea' : '#d72d2d';
    g.fillRect(0, i * 32, 64, 32);
  }
  return tex(c, true);
}

/** Büyük çatı yazısı (şeffaf zemin). */
export function bannerTexture(text: string, color = '#ffffff', sub?: string): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 192);
  g.clearRect(0, 0, 1024, 192);
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,0.25)';
  g.shadowBlur = 6;
  if (sub) {
    g.font = '900 104px system-ui, "Segoe UI", sans-serif';
    g.fillText(text, 512, 74, 1000);
    g.font = '800 46px system-ui, "Segoe UI", sans-serif';
    g.fillText(sub, 512, 156, 1000);
  } else {
    g.font = '900 128px system-ui, "Segoe UI", sans-serif';
    g.fillText(text, 512, 100, 1000);
  }
  return tex(c);
}
