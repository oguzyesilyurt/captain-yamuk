import * as THREE from 'three';

/** Prosedürel canvas dokuları (harici asset yok). */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, srgb = true, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Ahşap kaplı arka güverte: tahtalar + sarı güvenlik çizgileri. 1 tekrar = 4 m. */
export function deckTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 512);
  const plank = 512 / 16;
  for (let i = 0; i < 16; i++) {
    const shade = 0.88 + ((i * 37) % 11) / 60;
    g.fillStyle = `rgb(${Math.round(176 * shade)}, ${Math.round(128 * shade)}, ${Math.round(86 * shade)})`;
    g.fillRect(0, i * plank, 512, plank);
    // tahta ekleri
    const off = ((i * 173) % 512);
    g.fillStyle = 'rgba(60,35,20,0.35)';
    g.fillRect(off, i * plank, 2, plank);
    g.fillRect((off + 256) % 512, i * plank, 2, plank);
    // damar
    g.strokeStyle = 'rgba(90,55,30,0.12)';
    g.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      const y = i * plank + 6 + k * 9;
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin((x + i * 50) * 0.03) * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,25,15,0.55)';
    g.fillRect(0, i * plank, 512, 2);
  }
  return tex(c, true, true);
}

/** Kenar boyası çizgileri için ayrı sarı kenar (güverte kenarına bant olarak). */
export function hazardTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128, 32);
  g.fillStyle = '#f2b84b';
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = '#2a2a2a';
  for (let x = -32; x < 160; x += 32) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 32, 0);
    g.lineTo(x + 16, 0);
    g.fill();
  }
  return tex(c, true, true);
}

/**
 * Yaşam mahalli pencere bandı: 8 pencere / tekrar; bazıları içeriden sıcak ışıklı.
 * map: çerçeve beyaz (duvar rengi), cam koyu + gün batımı yansıması.
 * emissive: yalnızca ışıklı pencereler.
 */
export function windowTextures(count = 8, lit: number[] = [1, 4, 5], tall = false): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const W = 128 * count;
  const H = 128;
  const [c, g] = canvas(W, H);
  const [ce, ge] = canvas(W, H);
  g.fillStyle = '#f3efe8';
  g.fillRect(0, 0, W, H);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, W, H);
  for (let i = 0; i < count; i++) {
    const x = i * 128 + (tall ? 6 : 18);
    const w = tall ? 116 : 92;
    const y = tall ? 8 : 22;
    const h = tall ? 112 : 84;
    // çerçeve gölgesi
    rr(g, x - 3, y - 3, w + 6, h + 6, 16);
    g.fillStyle = '#c9c4bb';
    g.fill();
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, '#f0a885');
    grad.addColorStop(0.35, '#7a5e86');
    grad.addColorStop(1, '#1c2f4d');
    rr(g, x, y, w, h, 14);
    g.fillStyle = grad;
    g.fill();
    if (lit.includes(i)) {
      const lg = g.createLinearGradient(0, y, 0, y + h);
      lg.addColorStop(0, '#ffe2a8');
      lg.addColorStop(1, '#f6a95a');
      rr(g, x, y, w, h, 14);
      g.fillStyle = lg;
      g.fill();
      rr(ge, x, y, w, h, 14);
      ge.fillStyle = '#ffb860';
      ge.fill();
      // perde
      g.fillStyle = 'rgba(180,90,60,0.55)';
      rr(g, x, y, w * 0.22, h, 10);
      g.fill();
    }
    // parlama çizgisi
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x + w * 0.2, y + h * 0.85);
    g.lineTo(x + w * 0.55, y + h * 0.15);
    g.stroke();
    if (tall) {
      // köprüüstü: ince orta kayıt
      g.fillStyle = '#e9e4dc';
      g.fillRect(x - 6, y + h * 0.5 - 2, w + 12, 4);
    }
  }
  return { map: tex(c, true, true), emissive: tex(ce, true, true) };
}

/** Gövde üstü isim yazısı (şeffaf). */
export function nameTexture(lines: string[], color = '#f6f1e7'): THREE.CanvasTexture {
  const [c, g] = canvas(1024, 256);
  g.clearRect(0, 0, 1024, 256);
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (lines.length === 1) {
    g.font = '900 150px system-ui, "Segoe UI", sans-serif';
    g.fillText(lines[0], 512, 136, 1000);
  } else {
    g.font = '900 120px system-ui, "Segoe UI", sans-serif';
    g.fillText(lines[0], 512, 86, 1000);
    g.font = '800 72px system-ui, "Segoe UI", sans-serif';
    g.fillText(lines[1], 512, 196, 1000);
  }
  return tex(c);
}

/** Türk bayrağı (dalgalanan kumaş için). */
export function flagTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(192, 128);
  g.fillStyle = '#e30a17';
  g.fillRect(0, 0, 192, 128);
  const cx = 192 * 0.38;
  const cy = 64;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx, cy, 32, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e30a17';
  g.beginPath();
  g.arc(cx + 8, cy, 25.6, 0, Math.PI * 2);
  g.fill();
  // yıldız
  g.fillStyle = '#fff';
  g.beginPath();
  const sx = cx + 42;
  const R = 16;
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? R : R * 0.382;
    g.lineTo(sx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  return tex(c);
}

/** Yumuşak ışık halesi (additive sprite/point). */
export function glowTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}
