// Uygulama ikonlarını bağımlılıksız üretir (PNG + zlib). Çalıştır: npm run icons
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../public/icons/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const SKY_TOP = hex('#1d6fa3');
const SEA = hex('#0a3554');
const RED = hex('#e2472f');
const WHITE = hex('#f6f1e7');
const GOLD = hex('#f2b84b');

// Can simidi (yamuk: 22° döndürülmüş, hafif eğik) — normalize koordinatlar [0,1].
function shade(x, y, scale) {
  let col = mix(SKY_TOP, SEA, smooth(0.0, 1.0, y));
  // ufuk parıltısı
  col = mix(col, GOLD, 0.18 * Math.exp(-((y - 0.62) ** 2) / 0.004));
  const cx = 0.5, cy = 0.48;
  const dx = (x - cx) / scale, dy = (y - cy) / scale;
  // gölge
  const sd = Math.hypot(dx - 0.02, (dy - 0.05) * 1.6);
  col = mix(col, [0, 0, 0], 0.25 * (1 - smooth(0.3, 0.42, sd)) * smooth(0.12, 0.2, sd));
  const r = Math.hypot(dx, dy);
  const rin = 0.17, rout = 0.37;
  const inRing = smooth(rin - 0.006, rin + 0.006, r) * (1 - smooth(rout - 0.006, rout + 0.006, r));
  if (inRing > 0) {
    const ang = Math.atan2(dy, dx) + (22 * Math.PI) / 180;
    const seg = Math.floor(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 2;
    let ring = seg === 0 ? RED : WHITE;
    // tüp hacmi: iç/dış kenarda koyulaş, üst-sol ışık
    const t = (r - rin) / (rout - rin);
    const tube = Math.sin(Math.PI * t);
    const light = 0.55 + 0.45 * tube + 0.15 * (-(dx + dy) / Math.max(r, 1e-4)) * tube;
    ring = ring.map((v) => Math.min(1, v * light));
    // speküler
    ring = mix(ring, [1, 1, 1], 0.5 * Math.exp(-((t - 0.45) ** 2) / 0.01) * smooth(0.3, 0.9, -(dx + dy) / Math.max(r, 1e-4)));
    col = mix(col, ring, inRing);
  }
  return col;
}

function render(size, scale) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 4;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      let acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, scale);
          acc = acc.map((v, i) => v + c[i]);
        }
      const o = (py * size + px) * 4;
      for (let i = 0; i < 3; i++) buf[o + i] = Math.round((acc[i] / (SS * SS)) * 255);
      buf[o + 3] = 255;
    }
  return png(size, buf);
}

const icons = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['maskable-512.png', 512, 0.82], // güvenli bölge (r=0.4) içinde
  ['apple-touch-icon.png', 180, 0.92],
  ['favicon-32.png', 32, 1.2],
];
for (const [name, size, scale] of icons) {
  writeFileSync(new URL(name, OUT), render(size, scale));
  console.log('yazıldı', name);
}
