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

const WOOD = hex('#c07a3e');
const WOOD_D = hex('#6e3d1c');
const ROPE = hex('#e9dcc0');

const TILT = (-13 * Math.PI) / 180; // can simidinin yamukluğu
const HELM = (19 * Math.PI) / 180; // dümen de kendi yamuğunda
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const band = (v, a, b, w) => smooth(a - w, a + w, v) * (1 - smooth(b - w, b + w, v));

/** Küçük gemi dümeni: göbek, jant, 8 kol ve tutamaklar. Koordinat: dümen merkezli. */
function helm(x, y, col, px) {
  const [wx, wy] = rot(x, y, HELM);
  const r = Math.hypot(wx, wy);
  const ang = Math.atan2(wy, wx);
  const k = Math.round(ang / (Math.PI / 4));
  const da = ang - k * (Math.PI / 4);
  const perp = r * Math.abs(Math.sin(da));
  const aa = Math.max(px, 0.002);
  // gölge (sağ alta)
  const sr = Math.hypot(wx - 0.008, wy - 0.012);
  col = mix(col, [0, 0, 0], 0.22 * band(sr, 0.075, 0.118, 0.01));
  // kollar + tutamaklar
  const spoke = (1 - smooth(0.0075 - aa, 0.0075 + aa, perp)) * (1 - smooth(0.128 - aa, 0.128 + aa, r));
  const knobR = Math.hypot(r - 0.138, perp);
  const knob = 1 - smooth(0.016 - aa, 0.016 + aa, knobR * (r > 0.138 ? 1 : 1.25));
  const rim = band(r, 0.084, 0.106, aa);
  const hub = 1 - smooth(0.03 - aa, 0.03 + aa, r);
  const cap = 1 - smooth(0.014 - aa, 0.014 + aa, r);
  const lightDir = -(wx + wy) / Math.max(r, 1e-4);
  const woodLit = mix(WOOD, [1, 0.93, 0.8], 0.18 * Math.max(0, lightDir));
  col = mix(col, mix(WOOD_D, woodLit, 0.75), Math.max(spoke, knob));
  col = mix(col, mix(WOOD_D, woodLit, 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, (r - 0.084) / 0.022)))), rim);
  col = mix(col, WOOD_D, hub);
  col = mix(col, GOLD, cap);
  return col;
}

// Yamuk can simidi + içinde küçük dümen — normalize koordinatlar [0,1].
function shade(x, y, scale, px) {
  let col = mix(SKY_TOP, SEA, smooth(0.0, 1.0, y));
  // ufuk parıltısı
  col = mix(col, GOLD, 0.18 * Math.exp(-((y - 0.62) ** 2) / 0.004));
  const cx = 0.5, cy = 0.48;
  const [dx, dy0] = rot((x - cx) / scale, (y - cy) / scale, TILT);
  const dy = dy0 * 1.07; // hafif basık: tam yuvarlak bile değil
  // gölge
  const sd = Math.hypot(dx - 0.02, (dy - 0.05) * 1.6);
  col = mix(col, [0, 0, 0], 0.25 * (1 - smooth(0.3, 0.42, sd)) * smooth(0.12, 0.2, sd));
  const r = Math.hypot(dx, dy);
  const rin = 0.185, rout = 0.37;
  // simidin deliğinde dümen
  if (r < rin + 0.01) col = helm(dx, dy, col, px);
  const inRing = smooth(rin - 0.006, rin + 0.006, r) * (1 - smooth(rout - 0.006, rout + 0.006, r));
  if (inRing > 0) {
    const ang = Math.atan2(dy, dx);
    const segF = ((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2);
    const seg = Math.floor(segF) % 2;
    let ring = seg === 0 ? RED : WHITE;
    const t = (r - rin) / (rout - rin);
    const tube = Math.sin(Math.PI * t);
    const nl = -(dx + dy) / Math.max(r, 1e-4);
    const light = 0.55 + 0.45 * tube + 0.15 * nl * tube;
    ring = ring.map((v) => Math.min(1, v * light));
    ring = mix(ring, [1, 1, 1], 0.5 * Math.exp(-((t - 0.45) ** 2) / 0.01) * smooth(0.3, 0.9, nl));
    // halat sargıları: kırmızı bölümlerin ortasında
    const mid = Math.abs(segF - Math.floor(segF) - 0.5) * (Math.PI / 2) * r;
    if (seg === 0) ring = mix(ring, ROPE.map((v) => v * (0.7 + 0.3 * tube)), (1 - smooth(0.012, 0.018, mid)) * 0.95);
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
          const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, scale, 1 / (size * scale));
          acc = acc.map((v, i) => v + c[i]);
        }
      const o = (py * size + px) * 4;
      for (let i = 0; i < 3; i++) buf[o + i] = Math.round((acc[i] / (SS * SS)) * 255);
      buf[o + 3] = 255;
    }
  return png(size, buf);
}

// Tüm boyutlar: Android başlatıcı (48–512), maskable (güvenli bölge r=0.4), iOS ve favicon.
const icons = [
  ...[48, 72, 96, 128, 144, 192, 256, 384, 512].map((n) => [`icon-${n}.png`, n, 1]),
  ['maskable-192.png', 192, 0.82],
  ['maskable-512.png', 512, 0.82],
  ['apple-touch-icon.png', 180, 0.92],
  ['apple-touch-icon-167.png', 167, 0.92],
  ['apple-touch-icon-152.png', 152, 0.92],
  ['apple-touch-icon-120.png', 120, 0.92],
  ['favicon-16.png', 16, 1.25],
  ['favicon-32.png', 32, 1.2],
];
for (const [name, size, scale] of icons) {
  writeFileSync(new URL(name, OUT), render(size, scale));
  console.log('yazıldı', name);
}
