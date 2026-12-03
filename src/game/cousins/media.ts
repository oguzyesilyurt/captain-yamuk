/**
 * Kuzenler grubundaki görsel mesajlar: tamamı kodla çizilir (gerçek fotoğraf/sticker yok).
 * - `st:*`  Almira'nın çizdiği sticker'lar: kalın beyaz kenarlı, yuvarlak, hafif yamuk.
 * - `img:*` "fotoğraflar": her şeyin biraz yamuk olduğu küçük sahneler (galeri de bunları kullanır).
 * Çıktı, boyut başına önbelleğe alınmış data URL'dir (img etiketinde kullanılır).
 */
type Ctx = CanvasRenderingContext2D;
type Draw = (g: Ctx, s: number) => void;

const NAVY = '#0a3554', SEA = '#1d6fa3', RED = '#e2472f', CREAM = '#f6f1e7', GOLD = '#f2b84b', WOOD = '#b9733a', INK = '#1b2a38';

function rr(g: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function circle(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
}
/** Sticker kenarı: önce kalın beyaz kontur + gölge, sonra dolgu. */
function sticker(g: Ctx, s: number, path: () => void, fill: string): void {
  g.save();
  g.lineJoin = 'round';
  g.shadowColor = 'rgba(0,20,40,.35)';
  g.shadowBlur = s * 0.04;
  g.shadowOffsetY = s * 0.02;
  path();
  g.lineWidth = s * 0.07;
  g.strokeStyle = '#fff';
  g.stroke();
  g.restore();
  path();
  g.fillStyle = fill;
  g.fill();
}
function eyes(g: Ctx, x: number, y: number, d: number, r: number, look = 0): void {
  for (const k of [-1, 1]) {
    circle(g, x + k * d, y, r);
    g.fillStyle = '#fff';
    g.fill();
    circle(g, x + k * d + look * r * 0.4, y + r * 0.15, r * 0.55);
    g.fillStyle = INK;
    g.fill();
  }
}
function waves(g: Ctx, s: number, y: number, color: string, amp = 0.025): void {
  g.beginPath();
  g.moveTo(0, s);
  g.lineTo(0, y);
  for (let x = 0; x <= s; x += s / 24) g.lineTo(x, y + Math.sin((x / s) * Math.PI * 6) * s * amp);
  g.lineTo(s, s);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

const STICKERS: Record<string, Draw> = {
  'yamuk-gemi': (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(-0.28);
    const hull = () => {
      g.beginPath();
      g.moveTo(-s * 0.36, -s * 0.02);
      g.lineTo(s * 0.38, -s * 0.02);
      g.quadraticCurveTo(s * 0.3, s * 0.2, s * 0.12, s * 0.2);
      g.lineTo(-s * 0.22, s * 0.2);
      g.quadraticCurveTo(-s * 0.34, s * 0.16, -s * 0.36, -s * 0.02);
      g.closePath();
    };
    sticker(g, s, hull, RED);
    rr(g, -s * 0.16, -s * 0.24, s * 0.3, s * 0.22, s * 0.05);
    g.fillStyle = CREAM;
    g.fill();
    rr(g, -s * 0.04, -s * 0.36, s * 0.08, s * 0.14, s * 0.03);
    g.fillStyle = NAVY;
    g.fill();
    eyes(g, 0, -s * 0.13, s * 0.065, s * 0.045, 1);
    g.rotate(0.28);
    g.strokeStyle = SEA;
    g.lineWidth = s * 0.035;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-s * 0.4, s * 0.3);
    g.quadraticCurveTo(-s * 0.2, s * 0.24, 0, s * 0.3);
    g.quadraticCurveTo(s * 0.2, s * 0.36, s * 0.4, s * 0.3);
    g.stroke();
  },
  dumen: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(0.35);
    const R = s * 0.27;
    const shape = () => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.moveTo(Math.cos(a) * R * 1.45 + s * 0.05, Math.sin(a) * R * 1.45);
        g.arc(Math.cos(a) * R * 1.45, Math.sin(a) * R * 1.45, s * 0.05, 0, Math.PI * 2);
      }
      g.moveTo(R + s * 0.05, 0);
      g.arc(0, 0, R + s * 0.05, 0, Math.PI * 2);
    };
    sticker(g, s, shape, WOOD);
    g.strokeStyle = '#7a4520';
    g.lineWidth = s * 0.045;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * R * 1.4, Math.sin(a) * R * 1.4);
      g.stroke();
    }
    circle(g, 0, 0, R * 0.78);
    g.fillStyle = CREAM;
    g.fill();
    g.rotate(-0.35);
    // baş dönmesi gözleri
    for (const k of [-1, 1]) {
      g.beginPath();
      for (let t = 0; t < 12; t += 0.3) g.lineTo(k * s * 0.08 + Math.cos(t) * t * s * 0.004, -s * 0.02 + Math.sin(t) * t * s * 0.004);
      g.strokeStyle = INK;
      g.lineWidth = s * 0.018;
      g.stroke();
    }
    g.beginPath();
    g.ellipse(0, s * 0.09, s * 0.06, s * 0.035, 0.3, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
  },
  gulen: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(-0.2);
    sticker(g, s, () => circle(g, 0, 0, s * 0.36), GOLD);
    g.strokeStyle = INK;
    g.lineWidth = s * 0.035;
    g.lineCap = 'round';
    for (const k of [-1, 1]) {
      g.beginPath();
      g.arc(k * s * 0.13, -s * 0.06, s * 0.06, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, s * 0.04, s * 0.2, 0.15, Math.PI - 0.15);
    g.closePath();
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.ellipse(0, s * 0.18, s * 0.09, s * 0.04, 0, 0, Math.PI * 2);
    g.fillStyle = RED;
    g.fill();
    // gözyaşı
    for (const k of [-1, 1]) {
      g.beginPath();
      g.ellipse(k * s * 0.27, s * 0.02, s * 0.035, s * 0.06, k * 0.4, 0, Math.PI * 2);
      g.fillStyle = '#7fd0ff';
      g.fill();
    }
  },
  'su-terazisi': (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(-0.22);
    sticker(g, s, () => rr(g, -s * 0.4, -s * 0.13, s * 0.8, s * 0.26, s * 0.08), GOLD);
    rr(g, -s * 0.2, -s * 0.07, s * 0.4, s * 0.14, s * 0.07);
    g.fillStyle = '#b8f0a8';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = s * 0.015;
    for (const x of [-0.05, 0.05]) {
      g.beginPath();
      g.moveTo(x * s, -s * 0.07);
      g.lineTo(x * s, s * 0.07);
      g.stroke();
    }
    // kabarcık kaçmış
    circle(g, s * 0.15, 0, s * 0.045);
    g.fillStyle = '#fff';
    g.fill();
    eyes(g, s * 0.15, -s * 0.005, s * 0.018, s * 0.014, 1);
  },
  yildiz: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(0.15);
    const star = () => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * 0.17 : s * 0.38;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    };
    sticker(g, s, star, GOLD);
    eyes(g, 0, -s * 0.02, s * 0.07, s * 0.045);
    g.beginPath();
    g.arc(0, s * 0.05, s * 0.06, 0.2, Math.PI - 0.2);
    g.strokeStyle = INK;
    g.lineWidth = s * 0.025;
    g.stroke();
  },
  araba: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(0.18);
    const body = () => {
      g.beginPath();
      g.roundRect(-s * 0.38, -s * 0.06, s * 0.76, s * 0.2, s * 0.08);
      g.roundRect(-s * 0.2, -s * 0.24, s * 0.36, s * 0.22, s * 0.09);
    };
    sticker(g, s, body, '#3cc0b0');
    rr(g, -s * 0.15, -s * 0.2, s * 0.26, s * 0.14, s * 0.06);
    g.fillStyle = '#d6f4ff';
    g.fill();
    for (const x of [-0.22, 0.22]) {
      circle(g, x * s, s * 0.15, s * 0.075);
      g.fillStyle = INK;
      g.fill();
      circle(g, x * s, s * 0.15, s * 0.03);
      g.fillStyle = '#ccc';
      g.fill();
    }
    eyes(g, s * 0.3, s * 0.02, s * 0.0, s * 0.035, 1);
  },
  donus: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(-0.12);
    // kalın U dönüşü oku: önce beyaz kenar, sonra kırmızı gövde
    const path = () => {
      g.beginPath();
      g.moveTo(s * 0.18, s * 0.3);
      g.lineTo(s * 0.18, -s * 0.04);
      g.arc(0, -s * 0.04, s * 0.18, 0, Math.PI, true);
      g.lineTo(-s * 0.18, s * 0.12);
    };
    const head = () => {
      g.beginPath();
      g.moveTo(-s * 0.34, s * 0.08);
      g.lineTo(-s * 0.02, s * 0.08);
      g.lineTo(-s * 0.18, s * 0.32);
      g.closePath();
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.save();
    g.shadowColor = 'rgba(0,20,40,.35)';
    g.shadowBlur = s * 0.04;
    g.shadowOffsetY = s * 0.02;
    g.strokeStyle = '#fff';
    g.lineWidth = s * 0.2;
    path();
    g.stroke();
    head();
    g.lineWidth = s * 0.07;
    g.stroke();
    g.fillStyle = '#fff';
    g.fill();
    g.restore();
    g.strokeStyle = RED;
    g.lineWidth = s * 0.12;
    path();
    g.stroke();
    head();
    g.fillStyle = RED;
    g.fill();
  },
  kalp: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(-0.25);
    const heart = () => {
      g.beginPath();
      g.moveTo(0, s * 0.3);
      g.bezierCurveTo(-s * 0.5, -s * 0.02, -s * 0.22, -s * 0.38, 0, -s * 0.14);
      g.bezierCurveTo(s * 0.22, -s * 0.38, s * 0.5, -s * 0.02, 0, s * 0.3);
      g.closePath();
    };
    sticker(g, s, heart, RED);
    circle(g, -s * 0.13, -s * 0.12, s * 0.05);
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fill();
  },
  ay: (g, s) => {
    g.translate(s / 2, s / 2);
    g.rotate(0.3);
    const moon = () => {
      g.beginPath();
      g.arc(0, 0, s * 0.34, Math.PI * 0.35, Math.PI * 1.65);
      g.arc(s * 0.16, -s * 0.02, s * 0.26, Math.PI * 1.45, Math.PI * 0.55, true);
      g.closePath();
    };
    sticker(g, s, moon, '#ffe28a');
    g.strokeStyle = INK;
    g.lineWidth = s * 0.022;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(-s * 0.16, -s * 0.04, s * 0.045, 0.2, Math.PI - 0.2);
    g.stroke();
    g.rotate(-0.3);
    g.font = `900 ${s * 0.12}px system-ui, sans-serif`;
    g.fillStyle = '#fff';
    g.fillText('z', s * 0.2, -s * 0.18);
    g.fillText('z', s * 0.3, -s * 0.3);
  },
};

/** "Fotoğraflar": küçük, yuvarlak köşeli sahneler; her birinde bir şey yamuk. */
const PHOTOS: Record<string, Draw> = {
  park: (g, s) => {
    g.fillStyle = '#5d6b78';
    g.fillRect(0, 0, s, s);
    g.strokeStyle = '#f5f0e0';
    g.lineWidth = s * 0.025;
    for (const x of [0.12, 0.42, 0.72]) {
      g.beginPath();
      g.moveTo(x * s, s * 0.18);
      g.lineTo(x * s, s * 0.88);
      g.stroke();
    }
    const car = (cx: number, cy: number, a: number, col: string) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(a);
      rr(g, -s * 0.11, -s * 0.2, s * 0.22, s * 0.4, s * 0.07);
      g.fillStyle = col;
      g.fill();
      rr(g, -s * 0.08, -s * 0.1, s * 0.16, s * 0.14, s * 0.04);
      g.fillStyle = '#cfe9f5';
      g.fill();
      g.restore();
    };
    car(s * 0.27, s * 0.52, 0, '#d8d2c4');
    car(s * 0.6, s * 0.5, 0.5, '#3cc0b0'); // iki çizgiyi birden kaplayan
    car(s * 0.87, s * 0.55, 0, RED);
  },
  tablo: (g, s) => {
    g.fillStyle = '#e9dcc4';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#c9b48f';
    g.fillRect(0, s * 0.8, s, s * 0.2);
    g.save();
    g.translate(s * 0.5, s * 0.42);
    g.rotate(0.17);
    rr(g, -s * 0.28, -s * 0.2, s * 0.56, s * 0.4, s * 0.03);
    g.fillStyle = WOOD;
    g.fill();
    rr(g, -s * 0.23, -s * 0.15, s * 0.46, s * 0.3, s * 0.02);
    g.fillStyle = SEA;
    g.fill();
    g.beginPath();
    g.rect(-s * 0.23, s * 0.02, s * 0.46, s * 0.13);
    g.fillStyle = NAVY;
    g.fill();
    circle(g, s * 0.1, -s * 0.06, s * 0.04);
    g.fillStyle = GOLD;
    g.fill();
    g.restore();
    g.strokeStyle = '#7a4520';
    g.lineWidth = s * 0.01;
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.1);
    g.lineTo(s * 0.36, s * 0.22);
    g.moveTo(s * 0.5, s * 0.1);
    g.lineTo(s * 0.68, s * 0.27);
    g.stroke();
  },
  ufuk: (g, s) => {
    g.save();
    g.translate(s / 2, s / 2);
    g.rotate(-0.14);
    g.translate(-s / 2, -s / 2);
    const sky = g.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, '#ffb98a');
    sky.addColorStop(0.55, '#ffe3b0');
    sky.addColorStop(0.56, SEA);
    sky.addColorStop(1, NAVY);
    g.fillStyle = sky;
    g.fillRect(-s * 0.3, -s * 0.3, s * 1.6, s * 1.6);
    circle(g, s * 0.62, s * 0.48, s * 0.11);
    g.fillStyle = '#ffd36b';
    g.fill();
    g.restore();
    // ön planda düz duran (!) korkuluk: yamuk olan ufuk
    g.fillStyle = '#e8e2d4';
    g.fillRect(0, s * 0.82, s, s * 0.04);
    for (let x = 0.08; x < 1; x += 0.16) g.fillRect(x * s, s * 0.82, s * 0.025, s * 0.18);
  },
  pasta: (g, s) => {
    g.fillStyle = '#fbe7ef';
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.ellipse(s * 0.5, s * 0.8, s * 0.38, s * 0.07, 0, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.save();
    g.translate(s * 0.5, s * 0.74);
    g.rotate(-0.16);
    rr(g, -s * 0.28, -s * 0.34, s * 0.56, s * 0.34, s * 0.05);
    g.fillStyle = '#f6c08e';
    g.fill();
    rr(g, -s * 0.28, -s * 0.38, s * 0.56, s * 0.1, s * 0.05);
    g.fillStyle = '#fff6ee';
    g.fill();
    g.fillStyle = RED;
    for (const x of [-0.16, 0, 0.16]) {
      circle(g, x * s, -s * 0.38, s * 0.035);
      g.fill();
    }
    g.fillRect(-s * 0.01, -s * 0.5, s * 0.02, s * 0.1);
    g.restore();
  },
  raf: (g, s) => {
    g.fillStyle = '#f2efe8';
    g.fillRect(0, 0, s, s);
    const cols = ['#e2472f', '#2f7fd8', '#f2b84b', '#3cc0b0', '#c94fb7'];
    for (let row = 0; row < 3; row++) {
      g.save();
      g.translate(s * 0.5, s * (0.3 + row * 0.27));
      g.rotate(row === 1 ? -0.09 : 0);
      g.fillStyle = WOOD;
      g.fillRect(-s * 0.45, 0, s * 0.9, s * 0.03);
      for (let i = 0; i < 6; i++) {
        rr(g, -s * 0.42 + i * s * 0.14, -s * 0.15, s * 0.1, s * 0.15, s * 0.02);
        g.fillStyle = cols[(i + row) % cols.length];
        g.fill();
      }
      g.restore();
    }
  },
  kopru: (g, s) => {
    const sky = g.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, '#9fd3f2');
    sky.addColorStop(1, '#e8f6ff');
    g.fillStyle = sky;
    g.fillRect(0, 0, s, s);
    waves(g, s, s * 0.7, SEA, 0.012);
    g.strokeStyle = RED;
    g.lineWidth = s * 0.035;
    for (const x of [0.25, 0.75]) {
      g.beginPath();
      g.moveTo(x * s, s * 0.72);
      g.lineTo(x * s, s * 0.2);
      g.stroke();
    }
    g.lineWidth = s * 0.012;
    g.beginPath();
    g.moveTo(0, s * 0.45);
    g.quadraticCurveTo(s * 0.25, s * 0.15, s * 0.5, s * 0.52);
    g.quadraticCurveTo(s * 0.75, s * 0.15, s, s * 0.45);
    g.stroke();
    g.fillStyle = '#5d6b78';
    g.fillRect(0, s * 0.56, s, s * 0.04);
    // köprünün ortasında U dönüşü yapan minik araba
    g.save();
    g.translate(s * 0.52, s * 0.55);
    g.rotate(2.6);
    rr(g, -s * 0.05, -s * 0.025, s * 0.1, s * 0.05, s * 0.02);
    g.fillStyle = '#3cc0b0';
    g.fill();
    g.restore();
  },
  gemi: (g, s) => {
    const sky = g.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, '#bfe4f7');
    sky.addColorStop(1, '#f4fbff');
    g.fillStyle = sky;
    g.fillRect(0, 0, s, s);
    waves(g, s, s * 0.64, SEA, 0.01);
    g.save();
    g.translate(s * 0.5, s * 0.62);
    g.rotate(-0.1);
    g.beginPath();
    g.moveTo(-s * 0.36, -s * 0.06);
    g.lineTo(s * 0.4, -s * 0.06);
    g.quadraticCurveTo(s * 0.32, s * 0.08, s * 0.2, s * 0.08);
    g.lineTo(-s * 0.3, s * 0.08);
    g.closePath();
    g.fillStyle = RED;
    g.fill();
    rr(g, -s * 0.28, -s * 0.2, s * 0.22, s * 0.14, s * 0.03);
    g.fillStyle = CREAM;
    g.fill();
    for (let i = 0; i < 3; i++) {
      rr(g, -s * 0.02 + i * s * 0.11, -s * 0.16, s * 0.09, s * 0.1, s * 0.015);
      g.fillStyle = ['#e2472f', '#2f7fd8', '#f2b84b'][i];
      g.fill();
    }
    g.restore();
  },
  cay: (g, s) => {
    g.fillStyle = '#f6e7d2';
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.ellipse(s * 0.5, s * 0.78, s * 0.3, s * 0.07, 0, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.save();
    g.translate(s * 0.5, s * 0.76);
    g.rotate(0.14);
    // ince belli bardak
    g.beginPath();
    g.moveTo(-s * 0.14, -s * 0.5);
    g.quadraticCurveTo(-s * 0.06, -s * 0.28, -s * 0.12, 0);
    g.lineTo(s * 0.12, 0);
    g.quadraticCurveTo(s * 0.06, -s * 0.28, s * 0.14, -s * 0.5);
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,.5)';
    g.fill();
    g.beginPath();
    g.moveTo(-s * 0.115, -s * 0.4);
    g.quadraticCurveTo(-s * 0.06, -s * 0.26, -s * 0.11, -s * 0.02);
    g.lineTo(s * 0.11, -s * 0.02);
    g.quadraticCurveTo(s * 0.06, -s * 0.26, s * 0.115, -s * 0.4);
    g.closePath();
    g.fillStyle = '#b5401c';
    g.fill();
    g.restore();
  },
};

export const STICKER_IDS = Object.keys(STICKERS).map((k) => `st:${k}`);
export const PHOTO_IDS = Object.keys(PHOTOS).map((k) => `img:${k}`);

const cache = new Map<string, string>();

/** Medya kimliğini (st:* / img:*) verilen piksel boyutunda çizer; bilinmeyen kimlikte null. */
export function mediaURL(id: string, px = 96): string | null {
  const key = `${id}@${px}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [kind, name] = id.split(':');
  const draw = kind === 'st' ? STICKERS[name] : kind === 'img' ? PHOTOS[name] : undefined;
  if (!draw) return null;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  if (!g) return null;
  if (kind === 'img') {
    rr(g, 0, 0, px, px, px * 0.1);
    g.clip();
  }
  draw(g, px);
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/** Mesaj balonunda gösterilecek medya öğesi. */
export function mediaEl(id: string, px: number, label: string): HTMLImageElement | null {
  const src = mediaURL(id, Math.round(px * Math.min(2, window.devicePixelRatio || 1)));
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.width = img.height = px;
  img.alt = label;
  img.className = id.startsWith('st:') ? 'cz-sticker' : 'cz-photo';
  img.draggable = false;
  return img;
}
