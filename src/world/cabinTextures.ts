import * as THREE from 'three';

/** Kabin için prosedürel canvas dokuları (harici asset yok). */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(c: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Bal rengi parke. 1 tekrar ≈ 2 m. */
export function floorTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 512);
  const rows = 8;
  const ph = 512 / rows;
  for (let i = 0; i < rows; i++) {
    let x = -((i * 137) % 220);
    while (x < 512) {
      const len = 200 + ((x * 7 + i * 31) & 63);
      const s = 0.86 + (((i * 13 + x) * 7) % 17) / 90;
      g.fillStyle = `rgb(${Math.round(196 * s)}, ${Math.round(140 * s)}, ${Math.round(92 * s)})`;
      g.fillRect(x, i * ph, len, ph);
      g.strokeStyle = 'rgba(120, 70, 35, 0.16)';
      g.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        const y = i * ph + 8 + k * 14;
        g.moveTo(x, y);
        for (let xx = x; xx <= x + len; xx += 24) g.lineTo(xx, y + Math.sin(xx * 0.05 + i + k) * 2.2);
        g.stroke();
      }
      g.fillStyle = 'rgba(70, 38, 18, 0.45)';
      g.fillRect(x, i * ph, 2, ph);
      x += len;
    }
    g.fillStyle = 'rgba(70, 38, 18, 0.5)';
    g.fillRect(0, i * ph, 512, 2);
  }
  return tex(c, true);
}

/** Halı: yuvarlak köşeli, kenar bordürlü, denizci desenli. */
export function rugTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 340);
  g.fillStyle = '#2f5d8a';
  g.beginPath();
  g.roundRect(0, 0, 512, 340, 60);
  g.fill();
  g.strokeStyle = '#f3e6cf';
  g.lineWidth = 14;
  g.beginPath();
  g.roundRect(26, 26, 460, 288, 44);
  g.stroke();
  g.strokeStyle = '#d9633f';
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(46, 46, 420, 248, 32);
  g.stroke();
  // ortada pusula gülü
  g.save();
  g.translate(256, 170);
  g.fillStyle = '#f3e6cf';
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.moveTo(0, -(i % 2 ? 50 : 82));
    g.lineTo(12, 0);
    g.lineTo(-12, 0);
    g.fill();
  }
  g.fillStyle = '#d9633f';
  g.beginPath();
  g.arc(0, 0, 14, 0, Math.PI * 2);
  g.fill();
  g.restore();
  return tex(c);
}

/** Yamuk tablo: gün batımında küçük bir gemi (elbette o da biraz eğik). */
export function paintingTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(384, 256);
  const sky = g.createLinearGradient(0, 0, 0, 160);
  sky.addColorStop(0, '#5a6fb0');
  sky.addColorStop(0.55, '#f0a07a');
  sky.addColorStop(1, '#ffd38a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 384, 160);
  g.fillStyle = '#ffe9b0';
  g.beginPath();
  g.arc(270, 150, 34, 0, Math.PI * 2);
  g.fill();
  const sea = g.createLinearGradient(0, 150, 0, 256);
  sea.addColorStop(0, '#3b6f9c');
  sea.addColorStop(1, '#1d3c5e');
  g.fillStyle = sea;
  g.fillRect(0, 150, 384, 106);
  g.strokeStyle = 'rgba(255, 225, 170, 0.5)';
  g.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    const y = 170 + i * 10;
    g.moveTo(220 + Math.sin(i) * 20, y);
    g.lineTo(320 - Math.cos(i) * 20, y);
    g.stroke();
  }
  // gemi silueti
  g.fillStyle = '#26232e';
  g.beginPath();
  g.moveTo(60, 168);
  g.lineTo(190, 168);
  g.quadraticCurveTo(205, 160, 200, 150);
  g.lineTo(70, 150);
  g.closePath();
  g.fill();
  g.beginPath();
  g.roundRect(150, 118, 34, 34, 6);
  g.fill();
  g.fillRect(162, 98, 4, 22);
  g.fillStyle = '#ffcf7a';
  for (let i = 0; i < 3; i++) g.fillRect(154 + i * 10, 126, 6, 6);
  return tex(c);
}

/** Çerçeveli sertifika. */
export function certificateTexture(title: string, sub: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 190);
  g.fillStyle = '#fbf5e6';
  g.fillRect(0, 0, 256, 190);
  g.strokeStyle = '#c8a24a';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 236, 170);
  g.fillStyle = '#2b3550';
  g.textAlign = 'center';
  g.font = '900 24px system-ui, sans-serif';
  g.fillText(title, 128, 62, 220);
  g.font = '700 15px system-ui, sans-serif';
  g.fillText(sub, 128, 92, 220);
  g.fillStyle = 'rgba(43, 53, 80, 0.35)';
  for (let i = 0; i < 3; i++) g.fillRect(48, 112 + i * 12, 160 - i * 30, 4);
  g.fillStyle = '#d9633f';
  g.beginPath();
  g.arc(205, 150, 18, 0, Math.PI * 2);
  g.fill();
  return tex(c);
}

/** Kuzenler fotoğrafı (stilize siluetler). */
export function photoTexture(seed: number): THREE.CanvasTexture {
  const [c, g] = canvas(160, 200);
  const bg = g.createLinearGradient(0, 0, 0, 200);
  bg.addColorStop(0, seed % 2 ? '#9fd3f0' : '#f6c98f');
  bg.addColorStop(1, seed % 2 ? '#5d9cc6' : '#e48a66');
  g.fillStyle = bg;
  g.fillRect(0, 0, 160, 200);
  const cols = ['#2b3550', '#d9633f', '#3c8a6a', '#7a4a8c'];
  const n = 2 + (seed % 2);
  for (let i = 0; i < n; i++) {
    const x = 30 + (i * 100) / Math.max(1, n - 1);
    const s = i === 0 ? 1 : 0.82;
    g.fillStyle = cols[(i + seed) % cols.length];
    g.beginPath();
    g.ellipse(x, 200, 30 * s, 60 * s, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#efc3a0';
    g.beginPath();
    g.arc(x, 200 - 78 * s, 18 * s, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c);
}

/** Bilgisayar ekranı: mini DP konsolu. */
export function screenTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(320, 200);
  g.fillStyle = '#0d2236';
  g.fillRect(0, 0, 320, 200);
  g.strokeStyle = 'rgba(120, 255, 200, 0.35)';
  g.lineWidth = 2;
  for (const r of [30, 55, 80]) {
    g.beginPath();
    g.arc(100, 105, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#ffe58a';
  g.beginPath();
  g.ellipse(100, 105, 9, 24, 0.12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#5dffa0';
  g.font = '900 18px system-ui, sans-serif';
  g.fillText('DP  OTO', 200, 50);
  g.font = '700 13px system-ui, sans-serif';
  g.fillStyle = '#bfe8ff';
  g.fillText('SAPMA 0.4 m', 200, 82);
  g.fillText('HDG 305°', 200, 104);
  g.fillStyle = '#ffc861';
  g.fillText('YAMUKLUK %3', 200, 126);
  g.fillStyle = 'rgba(93, 255, 160, 0.8)';
  g.fillRect(200, 146, 90, 8);
  return tex(c);
}

/** Pencereden deniz manzarası (gökyüzü + ufuk + deniz). Büyük tutulur; ufuk çizgisi rulo ile eğilir. */
export function viewTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 512);
  const sky = g.createLinearGradient(0, 0, 0, 280);
  sky.addColorStop(0, '#6fb4e6');
  sky.addColorStop(1, '#d8eef7');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 280);
  // bulutlar
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const [x, y, s] of [[90, 120, 1], [330, 80, 0.8], [440, 170, 0.6]] as const) {
    for (const [dx, dy, r] of [[0, 0, 28], [26, -10, 22], [50, 2, 24], [-24, 6, 18]] as const) {
      g.beginPath();
      g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
      g.fill();
    }
  }
  const sea = g.createLinearGradient(0, 280, 0, 512);
  sea.addColorStop(0, '#2f7fae');
  sea.addColorStop(1, '#174a72');
  g.fillStyle = sea;
  g.fillRect(0, 280, 512, 232);
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 97) % 512;
    const y = 292 + ((i * 53) % 210);
    g.fillRect(x, y, 14 + (i % 4) * 6, 2);
  }
  return tex(c);
}

// ---------------------------------------------------------------- Yamukluk Avı odaları

/** Yemek salonu: krem-lacivert dama karo. */
export function tileTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  const n = 4;
  const s = 256 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? '#2f4d74' : '#efe6d4';
      g.fillRect(i * s, j * s, s, s);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(i * s + 4, j * s + 4, s - 8, 6);
    }
  g.strokeStyle = 'rgba(40, 30, 20, 0.35)';
  g.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s, 256);
    g.moveTo(0, i * s);
    g.lineTo(256, i * s);
    g.stroke();
  }
  return tex(c, true);
}

/** Dinlenme alanı: yumuşak desenli halıfleks. */
export function carpetTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#7a8f6e';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 90 + ((i * 53) % 50);
    g.fillStyle = `rgba(${v}, ${v + 20}, ${v - 10}, 0.25)`;
    g.fillRect((i * 97) % 256, (i * 61) % 256, 3, 3);
  }
  g.strokeStyle = 'rgba(240, 225, 190, 0.22)';
  g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(64 + (i % 2) * 128, 64 + Math.floor(i / 2) * 128, 34, 0, Math.PI * 2);
    g.stroke();
  }
  return tex(c, true);
}

/** Köprüüstü: kaymaz koyu kauçuk kaplama. */
export function shipFloorTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#4a5866';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(20, 28, 36, 0.35)';
  for (let y = 8; y < 256; y += 16)
    for (let x = 8 + ((y / 16) % 2) * 8; x < 256; x += 16) {
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  g.strokeStyle = 'rgba(0,0,0,0.3)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  return tex(c, true);
}

/** Klasik ekose masa örtüsü. */
export function clothTexture(color: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#fbf6ec';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = color;
  g.globalAlpha = 0.55;
  for (let i = 0; i < 8; i += 2) {
    g.fillRect(i * 32, 0, 32, 256);
    g.fillRect(0, i * 32, 256, 32);
  }
  g.globalAlpha = 1;
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.strokeRect(6, 6, 244, 244);
  return tex(c);
}

/** Koridor halı yolluğu. */
export function runnerTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 96);
  g.fillStyle = '#9b2f2f';
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#e8c26a';
  g.fillRect(0, 8, 512, 6);
  g.fillRect(0, 82, 512, 6);
  for (let x = 20; x < 512; x += 48) {
    g.save();
    g.translate(x, 48);
    g.rotate(Math.PI / 4);
    g.fillRect(-9, -9, 18, 18);
    g.restore();
  }
  return tex(c);
}

/** Deniz haritası (eğik pusula gülü ve rota). */
export function chartTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(384, 256);
  g.fillStyle = '#efe2bf';
  g.fillRect(0, 0, 384, 256);
  g.fillStyle = '#9fc7d8';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(384, 0);
  g.lineTo(384, 140);
  g.bezierCurveTo(300, 170, 240, 120, 180, 160);
  g.bezierCurveTo(120, 200, 60, 150, 0, 190);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(60, 50, 30, 0.3)';
  g.lineWidth = 1;
  for (let x = 0; x < 384; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 256);
    g.stroke();
  }
  g.strokeStyle = '#c0392b';
  g.setLineDash([8, 6]);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(40, 40);
  g.bezierCurveTo(140, 90, 200, 30, 320, 100);
  g.stroke();
  g.setLineDash([]);
  g.translate(300, 200);
  g.fillStyle = '#3a3020';
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.beginPath();
    g.moveTo(0, -36);
    g.lineTo(7, 0);
    g.lineTo(-7, 0);
    g.fill();
  }
  return tex(c);
}

/** Deniz feneri tablosu. */
export function lighthouseTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 320);
  const sky = g.createLinearGradient(0, 0, 0, 220);
  sky.addColorStop(0, '#26315e');
  sky.addColorStop(1, '#8a6fa8');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 320);
  g.fillStyle = 'rgba(255, 236, 160, 0.35)';
  g.beginPath();
  g.moveTo(130, 92);
  g.lineTo(256, 40);
  g.lineTo(256, 130);
  g.closePath();
  g.fill();
  g.fillStyle = '#2d4b6e';
  g.fillRect(0, 220, 256, 100);
  g.fillStyle = '#4a4040';
  g.beginPath();
  g.ellipse(120, 236, 90, 24, 0, Math.PI, 0);
  g.fill();
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#f4efe6' : '#d4453a';
    g.fillRect(108 + i * 1.5, 100 + i * 20, 26 - i * 3, 20);
  }
  g.fillStyle = '#ffe9a0';
  g.fillRect(112, 82, 20, 18);
  return tex(c);
}

/** TV: "Yamuk Haberler" yayını. */
export function tvTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(320, 180);
  const bg = g.createLinearGradient(0, 0, 0, 180);
  bg.addColorStop(0, '#2a6db0');
  bg.addColorStop(1, '#173a66');
  g.fillStyle = bg;
  g.fillRect(0, 0, 320, 180);
  g.fillStyle = '#efc3a0';
  g.beginPath();
  g.arc(90, 80, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#22345a';
  g.beginPath();
  g.ellipse(90, 150, 46, 42, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#d4453a';
  g.fillRect(0, 138, 320, 42);
  g.fillStyle = '#fff';
  g.font = '900 17px system-ui, sans-serif';
  g.fillText('SON DAKİKA: GEMİ YİNE YAMUK', 10, 165, 300);
  g.fillStyle = '#ffc861';
  g.font = '900 15px system-ui, sans-serif';
  g.fillText('YAMUK HABER', 190, 30);
  return tex(c);
}

/** Köprüüstü radar ekranı. */
export function radarScreenTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#071a12';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(90, 255, 160, 0.5)';
  g.lineWidth = 2;
  for (const r of [40, 80, 118]) {
    g.beginPath();
    g.arc(128, 128, r, 0, Math.PI * 2);
    g.stroke();
  }
  const grad = g.createLinearGradient(128, 128, 240, 60);
  grad.addColorStop(0, 'rgba(90,255,160,0.7)');
  grad.addColorStop(1, 'rgba(90,255,160,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(128, 128);
  g.arc(128, 128, 118, -0.9, -0.3);
  g.fill();
  g.fillStyle = '#8dffc0';
  for (const [x, y] of [[70, 90], [180, 170], [150, 60]]) {
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c);
}

/** Kapı tabelası. */
export function signTexture(text: string): THREE.CanvasTexture {
  const [c, g] = canvas(512, 128);
  g.fillStyle = '#22345a';
  g.beginPath();
  g.roundRect(0, 0, 512, 128, 28);
  g.fill();
  g.strokeStyle = '#e8b64a';
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(10, 10, 492, 108, 22);
  g.stroke();
  g.fillStyle = '#fff7ec';
  g.font = '900 56px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 68, 470);
  return tex(c);
}
