import type { AchievementDef, LevelInfo } from '../game/career';
import type { ActiveEvent } from '../game/dp/events';
import type { FamilyMessage } from '../game/dp/family';
import type { DPMode, Env } from '../game/dp/sim';
import { dirToCompass } from '../game/dp/sim';
import { h } from './ui';

export type Status = 'ok' | 'warn' | 'bad';

export interface HudState {
  timeLeft: number;
  mode: DPMode;
  autoDown: boolean;
  /** Gösterilen (ölçülen) konum sapması */
  posErr: number;
  sensorFault: boolean;
  heading: number; // pusula derecesi
  targetHeading: number;
  headErr: number; // derece, işaretli (+ iskele)
  yamukluk: number; // 0..100
  env: Env;
  events: readonly ActiveEvent[];
  status: Status;
  efficiency: number;
}

export interface RadarData {
  /** kamera ileri yönü (dünya x,z, birim) */
  fx: number;
  fz: number;
  ship: { x: number; z: number; yaw: number };
  target: { x: number; z: number; yaw: number };
  zone: number;
  env: Env;
  status: Status;
}

export interface ShiftReport {
  failed: boolean;
  score: number;
  inZonePct: number;
  avgPosErr: number;
  avgHeadErr: number;
  maxYamukluk: number;
  events: number;
  familyMsgs: number;
  /** Vardiyadan kazanılan XP (başarı ödülleri hariç) */
  xp: number;
  /** Bu vardiyada açılan başarılar */
  achievements: AchievementDef[];
  /** Vardiya başındaki ve sonundaki kariyer durumu */
  before: LevelInfo;
  after: LevelInfo;
  durationSec: number;
  best: boolean;
}

export const YAMUK_LEVELS: [number, string][] = [
  [0, 'Kusursuz kaptan'],
  [25, 'Hafif şüpheli'],
  [50, 'Aile grubunda konuşuluyor'],
  [75, 'Ekran görüntüsü alındı'],
  [100, 'Uluslararası yamukluk krizi'],
];
/** Eşik metni: değer eşiğe ulaştığında o metne geçer (%100 = ≥99.5). */
export const yamukLabel = (v: number): string => {
  let label = YAMUK_LEVELS[0][1];
  for (const [t, l] of YAMUK_LEVELS) if (v >= (t === 100 ? 99.5 : t)) label = l;
  return label;
};

const STATUS_COLOR: Record<Status, string> = { ok: '#5dffa0', warn: '#ffc861', bad: '#ff5a4a' };
export const statusColor = (s: Status): string => STATUS_COLOR[s];

const fmtDeg = (d: number) => `${String(Math.round(d) % 360).padStart(3, '0')}°`;
const fmtTime = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
/** Rüzgârın/akıntının geldiği değil gittiği yön → denizcilikte rüzgâr "geldiği" yönle söylenir */
const fromDeg = (dir: number) => (dirToCompass(dir) + 180) % 360;
const compassName = (deg: number) => ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'][Math.round(deg / 45) % 8];

/** Küçük DOM yardımcıları: yalnızca değişince yaz. */
function setText(el: HTMLElement, v: string): void {
  if (el.textContent !== v) el.textContent = v;
}
function setClass(el: HTMLElement, cls: string, on: boolean): void {
  if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
}

// Radar için basit gemi ayak izi (yerel: x baş, z sancak)
const FOOTPRINT: [number, number][] = [
  [20, 0], [16.5, 2.4], [12, 3.9], [5, 4.6], [-19, 4.6], [-20, 3.9], [-20, -3.9], [-19, -4.6], [5, -4.6], [12, -3.9], [16.5, -2.4],
];

export interface HudCallbacks {
  onToggleMode(): void;
  onCamera(): void;
}

export class DPHud {
  readonly el: HTMLElement;
  private time = h('b', { class: 'dp-time' });
  private modeChip = h('span', { class: 'dp-chip' });
  private dev = h('b', {});
  private devTag = h('span', { class: 'dp-tag', hidden: true }, 'GÜVENİLMEZ');
  private hdg = h('b', {});
  private hdgErr = h('span', { class: 'dp-sub' });
  private yBar = h('i', {});
  private yBox: HTMLElement;
  private family = h('div', { class: 'dp-family', 'aria-live': 'polite' });
  private flashEl = h('div', { class: 'dp-flash', hidden: true });
  private achEl = h('div', { class: 'dp-ach', hidden: true, role: 'status' });
  private achTimer = 0;
  private timers = new Set<number>();
  private yLabel = h('span', { class: 'dp-ylabel' });
  private yPct = h('b', { class: 'dp-ypct' });
  private card: HTMLElement;
  private alarms = h('div', { class: 'dp-alarms', 'aria-live': 'polite' });
  private alarmEls = new Map<ActiveEvent, { root: HTMLElement; text: HTMLElement; bar: HTMLElement; btn: HTMLButtonElement | null }>();
  private noticeEl = h('div', { class: 'dp-notice', hidden: true });
  private noticeTimer = 0;
  private modeBtn: HTMLButtonElement;
  private modeLbl = h('b', {});
  private modeSub = h('small', {});
  private camBtn: HTMLButtonElement;
  private envWind = h('span', {});
  private envCur = h('span', {});
  private envWave = h('span', {});
  private envThr = h('span', { class: 'warn', hidden: true });
  private radar = h('canvas', { class: 'dp-radar', width: '140', height: '140', 'aria-hidden': 'true' });
  private radarCtx: CanvasRenderingContext2D | null;
  private overlay: HTMLElement | null = null;

  constructor(
    private parent: HTMLElement,
    controls: HTMLElement,
    touch: boolean,
    cb: HudCallbacks,
  ) {
    this.card = h(
      'div',
      { class: 'dp-card glass' },
      h('div', { class: 'dp-row' }, h('span', { class: 'dp-lbl' }, 'VARDİYA'), this.time, this.modeChip),
      h('div', { class: 'dp-row' }, h('span', { class: 'dp-lbl' }, 'SAPMA'), this.dev, this.devTag),
      h('div', { class: 'dp-row' }, h('span', { class: 'dp-lbl' }, 'HEADING'), this.hdg, this.hdgErr),
      (this.yBox = h(
        'div',
        { class: 'dp-yamuk' },
        h('div', { class: 'dp-row' }, h('span', { class: 'dp-lbl' }, 'YAMUKLUK'), this.yPct),
        h('div', { class: 'dp-ybar' }, this.yBar, ...[25, 50, 75].map((t) => h('s', { style: `left:${t}%` }))),
        this.yLabel,
      )),
    );

    this.camBtn = h('button', { class: 'btn round ghost dp-cam', 'aria-label': 'Kamera görünümü', title: 'Kamera (C)', onclick: () => cb.onCamera() });
    this.camBtn.innerHTML = CAM_ICON;
    this.radarCtx = this.radar.getContext('2d');
    const right = h('div', { class: 'dp-right' }, this.camBtn, this.radar);

    this.modeBtn = h(
      'button',
      { class: 'dp-mode', 'aria-label': 'DP modu değiştir', title: 'Mod değiştir (M)', onclick: () => cb.onToggleMode() },
      this.modeLbl,
      this.modeSub,
    );

    const envBar = h('div', { class: 'dp-env' }, this.envWind, this.envCur, this.envWave, this.envThr);
    const keys = touch
      ? null
      : h('div', { class: 'dp-keys' }, 'WASD / Oklar: konum · Q/E: heading · M: mod · C: kamera · Esc: duraklat');

    this.el = h(
      'div',
      { class: `dp-hud${touch ? ' touch' : ' desktop'}` },
      h('div', { class: 'dp-left' }, this.card, this.family),
      right,
      this.alarms,
      this.noticeEl,
      this.achEl,
      this.flashEl,
      envBar,
      controls,
      this.modeBtn,
      ...(keys ? [keys] : []),
    );
    parent.prepend(this.el);
  }

  update(s: HudState): void {
    setText(this.time, fmtTime(s.timeLeft));
    setClass(this.time, 'low', s.timeLeft < 20);
    const autoBroken = s.mode === 'auto' && s.autoDown;
    setText(this.modeChip, s.mode === 'auto' ? (s.autoDown ? 'OTO ✕' : 'OTO') : 'MANUEL');
    this.modeChip.dataset.m = autoBroken ? 'bad' : s.mode;

    setText(this.dev, `${s.posErr.toFixed(1)} m`);
    this.dev.dataset.s = s.status;
    this.devTag.hidden = !s.sensorFault;

    setText(this.hdg, `${fmtDeg(s.heading)} → ${fmtDeg(s.targetHeading)}`);
    const e = Math.abs(s.headErr) < 0.05 ? 0 : s.headErr;
    setText(this.hdgErr, `${e >= 0 ? '+' : '−'}${Math.abs(e).toFixed(1)}° ${Math.abs(e) < 0.5 ? '' : e > 0 ? 'iskele' : 'sancak'}`);
    this.hdgErr.dataset.s = Math.abs(e) > 12 ? 'bad' : Math.abs(e) > 5 ? 'warn' : 'ok';

    const y = Math.round(s.yamukluk);
    setText(this.yPct, `%${y}`);
    this.yBar.style.transform = `scaleX(${Math.max(0.02, s.yamukluk / 100)})`;
    this.yBar.dataset.s = y >= 75 ? 'bad' : y >= 40 ? 'warn' : 'ok';
    setText(this.yLabel, yamukLabel(s.yamukluk));
    setClass(this.yBox, 'crisis', s.yamukluk >= 99.5);

    // Mod düğmesi
    setText(this.modeLbl, s.mode === 'auto' ? 'OTO DP' : 'MANUEL');
    setText(
      this.modeSub,
      autoBroken ? 'Arızalı! Manuele geç' : s.mode === 'auto' ? 'Dokun: manuele geç' : s.autoDown ? 'Oto DP kullanılamaz' : 'Dokun: oto DP',
    );
    this.modeBtn.dataset.m = autoBroken ? 'bad' : s.mode;

    // Çevre
    const wd = fromDeg(s.env.windDir);
    setText(this.envWind, `Rüzgâr ${compassName(wd)} ${s.env.windSpeed.toFixed(0)} m/s`);
    setText(this.envCur, `Akıntı → ${compassName(dirToCompass(s.env.currentDir))} ${s.env.currentSpeed.toFixed(2)} m/s`);
    const w = s.env.waves;
    setText(this.envWave, `Dalga ${w < 0.35 ? 'hafif' : w < 0.6 ? 'orta' : w < 0.82 ? 'yüksek' : 'çok yüksek'}`);
    this.envWave.className = w >= 0.82 ? 'warn' : '';
    this.envThr.hidden = s.efficiency > 0.99;
    setText(this.envThr, `İtici %${Math.round(s.efficiency * 100)}`);

    this.syncAlarms(s.events);
  }

  private syncAlarms(events: readonly ActiveEvent[]): void {
    for (const [ev, ui] of this.alarmEls) {
      if (!events.includes(ev)) {
        ui.root.classList.add('leaving');
        window.setTimeout(() => ui.root.remove(), 260);
        this.alarmEls.delete(ev);
      }
    }
    for (const ev of events) {
      let ui = this.alarmEls.get(ev);
      if (!ui) {
        const text = h('span', { class: 'al-text' });
        const bar = h('i', {});
        const btn = ev.action ? h('button', { class: 'btn primary al-btn', onclick: () => ev.action?.run() }, ev.action.label) : null;
        const root = h(
          'div',
          { class: `dp-alarm ${ev.severity}` },
          h('div', { class: 'al-head' }, h('span', { class: 'al-ico' }, ev.severity === 'fault' ? '!' : '≈'), h('b', {}, ev.title)),
          text,
          ...(btn ? [btn] : []),
          h('div', { class: 'al-bar' }, bar),
        );
        this.alarms.append(root);
        ui = { root, text, bar, btn };
        this.alarmEls.set(ev, ui);
      }
      setText(ui.text, ev.text);
      if (ui.btn) {
        ui.btn.hidden = !!ev.action?.busy;
      }
      const frac = ev.progress !== null ? ev.progress : ev.remaining !== null && ev.total > 0 ? ev.remaining / ev.total : 1;
      ui.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`;
      setClass(ui.bar, 'prog', ev.progress !== null);
    }
  }

  notice(text: string, tone: 'ok' | 'warn' = 'ok', ms = 2800): void {
    setText(this.noticeEl, text);
    this.noticeEl.dataset.t = tone;
    this.noticeEl.hidden = false;
    this.noticeEl.style.animation = 'none';
    void this.noticeEl.offsetWidth;
    this.noticeEl.style.animation = '';
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => (this.noticeEl.hidden = true), ms);
  }

  private later(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  /** Aile grubu mesajı: köşede, tıklanamaz (kontrolleri engellemez), kendiliğinden kaybolur. */
  familyMessage(m: FamilyMessage): void {
    const el = h(
      'div',
      { class: 'fam-msg', 'data-lv': String(m.level) },
      h('div', { class: 'fam-head' }, h('span', { class: 'fam-av' }, m.sender[0]), h('b', {}, 'Aile Grubu'), h('span', {}, `· ${m.sender}`)),
      h('p', {}, m.text),
    );
    this.family.prepend(el);
    // en fazla 3 balon; eskiler hemen çıkar
    while (this.family.children.length > 3) this.family.lastElementChild!.remove();
    this.later(() => {
      el.classList.add('leaving');
      this.later(() => el.remove(), 300);
    }, 6000);
  }

  /** %75 eşiği: "ekran görüntüsü alındı" deklanşör flaşı. */
  flash(): void {
    const f = this.flashEl;
    f.hidden = false;
    f.style.animation = 'none';
    void f.offsetWidth;
    f.style.animation = '';
    this.later(() => (f.hidden = true), 700);
  }

  private tips = new Map<'move' | 'turn', HTMLElement>();

  /** İlk vardiya: kontrollerin yanında ne işe yaradıklarını söyleyen ipuçları (dokunmatik). */
  showControlTips(): void {
    const mk = (which: 'move' | 'turn', icon: string, title: string, sub: string) => {
      const el = h('div', { class: `dp-tip tip-${which}`, role: 'note' }, h('span', { class: 'dp-tip-ico', 'aria-hidden': 'true' }, icon), h('span', {}, h('b', {}, title), h('small', {}, sub)));
      this.tips.set(which, el);
      this.el.append(el);
    };
    mk('move', '✥', 'Sol: gemiyi kaydır', 'İleri, geri, yanlara');
    mk('turn', '⟲', 'Sağ: burnu çevir', 'İskele ↔ sancak');
  }

  hideControlTip(which: 'move' | 'turn'): void {
    const el = this.tips.get(which);
    if (!el) return;
    this.tips.delete(which);
    el.classList.add('leaving');
    window.setTimeout(() => el.remove(), 300);
  }

  achievement(def: AchievementDef): void {
    this.achEl.replaceChildren(
      h('span', { class: 'ach-ico' }, '🏆'),
      h('span', {}, h('small', {}, 'BAŞARI AÇILDI'), h('b', {}, def.title)),
      h('em', {}, `+${def.xp} XP`),
    );
    this.achEl.hidden = false;
    this.achEl.style.animation = 'none';
    void this.achEl.offsetWidth;
    this.achEl.style.animation = '';
    window.clearTimeout(this.achTimer);
    this.achTimer = window.setTimeout(() => (this.achEl.hidden = true), 3800);
  }

  setCameraMode(mode: 'orbit' | 'bridge'): void {
    this.camBtn.setAttribute('aria-pressed', String(mode === 'bridge'));
    this.camBtn.title = mode === 'bridge' ? 'Dış kamera (C)' : 'Köprüüstü (C)';
  }

  drawRadar(d: RadarData): void {
    const ctx = this.radarCtx;
    if (!ctx || this.radar.offsetParent === null) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const css = this.radar.clientWidth || 120;
    const px = Math.round(css * dpr);
    if (this.radar.width !== px) {
      this.radar.width = px;
      this.radar.height = px;
    }
    const W = px;
    const c = W / 2;
    const R = c - 3 * dpr;
    const range = 62; // m: yarıçap
    const s = R / range;
    // ekran sağı = ileri vektörünün saat yönünde dikey
    const rx = -d.fz;
    const rz = d.fx;
    const P = (x: number, z: number): [number, number] => {
      const px2 = x - d.target.x;
      const pz2 = z - d.target.z;
      return [c + (px2 * rx + pz2 * rz) * s, c - (px2 * d.fx + pz2 * d.fz) * s];
    };
    const V = (dx: number, dz: number): [number, number] => [dx * rx + dz * rz, -(dx * d.fx + dz * d.fz)];

    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(c, c, R * 0.1, c, c, R);
    g.addColorStop(0, 'rgba(18, 60, 82, 0.9)');
    g.addColorStop(1, 'rgba(8, 28, 48, 0.92)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    // menzil halkaları
    ctx.strokeStyle = 'rgba(160, 230, 255, 0.16)';
    ctx.lineWidth = 1 * dpr;
    for (const r of [20, 40, 60]) {
      ctx.beginPath();
      ctx.arc(c, c, r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    // tarama
    const sweep = (performance.now() / 1000) * 1.4;
    const sg = ctx.createConicGradient ? ctx.createConicGradient(sweep, c, c) : null;
    if (sg) {
      sg.addColorStop(0, 'rgba(120, 255, 200, 0.18)');
      sg.addColorStop(0.12, 'rgba(120, 255, 200, 0)');
      sg.addColorStop(1, 'rgba(120, 255, 200, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, W);
    }

    const poly = (x: number, z: number, yaw: number, grow: number) => {
      const bx = Math.cos(yaw);
      const bz = -Math.sin(yaw);
      const sx = Math.sin(yaw);
      const sz = Math.cos(yaw);
      ctx.beginPath();
      FOOTPRINT.forEach(([lx, lz], i) => {
        const gx = lx + Math.sign(lx) * grow;
        const gz = lz + Math.sign(lz) * grow;
        const [X, Y] = P(x + gx * bx + gz * sx, z + gx * bz + gz * sz);
        if (i === 0) ctx.moveTo(X, Y);
        else ctx.lineTo(X, Y);
      });
      ctx.closePath();
    };
    const col = statusColor(d.status);
    // hedef alanı
    poly(d.target.x, d.target.z, d.target.yaw, d.zone);
    ctx.setLineDash([3 * dpr, 3 * dpr]);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();
    ctx.setLineDash([]);
    // hedef yön çizgisi
    {
      const [x0, y0] = P(d.target.x, d.target.z);
      const [vx, vy] = V(Math.cos(d.target.yaw), -Math.sin(d.target.yaw));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + vx * R * 1.2, y0 + vy * R * 1.2);
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // gemi
    poly(d.ship.x, d.ship.z, d.ship.yaw, 0);
    ctx.fillStyle = 'rgba(255, 247, 236, 0.92)';
    ctx.fill();
    {
      const [x0, y0] = P(d.ship.x, d.ship.z);
      const [vx, vy] = V(Math.cos(d.ship.yaw), -Math.sin(d.ship.yaw));
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + vx * R * 1.2, y0 + vy * R * 1.2);
      ctx.strokeStyle = '#ffe58a';
      ctx.lineWidth = 1.8 * dpr;
      ctx.stroke();
    }
    ctx.restore();

    // kenar okları: rüzgâr (beyaz) ve akıntı (turkuaz) — gittikleri yönü gösterir
    const arrow = (dir: number, color: string, len: number) => {
      const [vx, vy] = V(Math.cos(dir), Math.sin(dir));
      const ex = c - vx * (R - 4 * dpr);
      const ey = c - vy * (R - 4 * dpr);
      const tx = ex + vx * len * dpr;
      const ty = ey + vy * len * dpr;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.4 * dpr;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      const nx = -vy;
      const ny = vx;
      const a = 5 * dpr;
      ctx.beginPath();
      ctx.moveTo(tx + vx * a, ty + vy * a);
      ctx.lineTo(tx + nx * a * 0.8, ty + ny * a * 0.8);
      ctx.lineTo(tx - nx * a * 0.8, ty - ny * a * 0.8);
      ctx.closePath();
      ctx.fill();
    };
    arrow(d.env.windDir, '#ffffff', 10 + d.env.windSpeed * 0.8);
    arrow(d.env.currentDir, '#58e6ff', 8 + d.env.currentSpeed * 30);

    // kuzey işareti
    const [nx, ny] = V(0, -1);
    ctx.fillStyle = '#ffc861';
    ctx.font = `900 ${10 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', c + nx * (R - 8 * dpr), c + ny * (R - 8 * dpr));

    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();
  }

  // ------------------------------------------------------------ paneller
  private openOverlay(panel: HTMLElement): void {
    this.closeOverlay();
    this.overlay = h('div', { class: 'overlay dp-overlay' }, panel);
    this.parent.append(this.overlay);
  }

  closeOverlay(): void {
    this.overlay?.remove();
    this.overlay = null;
  }

  showBriefing(targetHeading: number, minutes: number, touch: boolean, onStart: () => void): void {
    const li = (b: string, t: string) => h('li', {}, h('b', {}, b), ' ', t);
    const panel = h(
      'div',
      { class: 'panel glass scrollable dp-brief' },
      h('h2', {}, 'Vardiya Brifingi'),
      h(
        'p',
        {},
        `Gemiyi işaretli hedef alanda ve ${fmtDeg(targetHeading)} heading'de ${minutes} dakika tut. `,
        'Normalde Oto DP işi halleder. Arıza çıkınca MANUEL moda geç ve gemiyi sen tut.',
      ),
      h(
        'ul',
        { class: 'dp-list' },
        touch ? li('Sol joystick:', 'gemiyi kaydır (kameraya göre).') : li('WASD / Oklar:', 'gemiyi kaydır (kameraya göre).'),
        touch ? li('Sağ kaydırıcı:', 'heading — iskele / sancak.') : li('Q / E:', 'heading — iskele / sancak.'),
        li('Mod düğmesi:', touch ? 'Oto DP ↔ Manuel.' : 'Oto DP ↔ Manuel (M).'),
        li('Kamera:', touch ? 'boş alanı sürükle, iki parmakla yakınlaştır.' : 'sürükle, tekerlekle yakınlaştır, C: köprüüstü.'),
        li('Yeşil çizgi:', 'hedef konum ve yön. Sarı ok: mevcut yön.'),
      ),
      h('button', { class: 'btn primary', onclick: () => { this.closeOverlay(); onStart(); } }, 'Vardiyayı başlat'),
    );
    this.openOverlay(panel);
  }

  showReport(r: ShiftReport, onRetry: () => void, onReturn: () => void): void {
    const stat = (label: string, value: string) => h('div', { class: 'stat' }, h('b', {}, value), h('span', {}, label));
    this.el.classList.add('ended');

    // kariyer çubuğu: önceki → yeni XP; seviye atlandıysa sıfırdan dolar
    const { before, after } = r;
    const leveled = after.level > before.level;
    const rankUp = after.rank !== before.rank;
    const fill = h('i', {});
    fill.style.transform = `scaleX(${leveled ? 0 : Math.max(0.02, before.progress)})`;
    const gained = after.xp - before.xp;
    const achXp = r.achievements.reduce((a, d) => a + d.xp, 0);
    const rank = h(
      'div',
      { class: `dp-rank${rankUp ? ' up' : ''}` },
      h(
        'div',
        { class: 'rk-head' },
        h('span', { class: 'rk-lv' }, `Sv. ${after.level}`),
        h('b', {}, after.rank),
        ...(rankUp ? [h('em', {}, 'Rütbe atladın!')] : leveled ? [h('em', {}, 'Seviye atladın!')] : []),
        h('span', { class: 'rk-xp' }, `+${gained} XP`),
      ),
      h('div', { class: 'rk-bar' }, fill),
      h(
        'small',
        {},
        after.next === null ? `${after.xp} XP · en yüksek seviye` : `${after.xp - after.floor} / ${after.next - after.floor} XP`,
        achXp > 0 ? ` · vardiya +${r.xp}, başarı +${achXp}` : '',
        after.nextRank ? ` · sıradaki rütbe: ${after.nextRank.title} (Sv. ${after.nextRank.level})` : '',
      ),
    );
    requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.transform = `scaleX(${Math.max(0.02, after.progress)})`)));

    const ach = r.achievements.length
      ? h(
          'div',
          { class: 'dp-ach-list' },
          ...r.achievements.map((d) => h('div', { class: 'ach-chip' }, h('span', {}, '🏆'), h('b', {}, d.title), h('small', {}, d.text))),
        )
      : null;

    const panel = h(
      'div',
      { class: 'panel glass scrollable dp-report' },
      h('h2', {}, r.failed ? 'Vardiya Erken Bitti' : 'Vardiya Tamamlandı'),
      h(
        'div',
        { class: 'dp-score' },
        h('b', {}, String(Math.round(r.score))),
        h('span', {}, 'performans puanı'),
        ...(r.best ? [h('em', {}, 'Yeni rekor!')] : []),
      ),
      h('p', { class: 'dp-verdict' }, shiftVerdict(r)),
      rank,
      ...(ach ? [ach] : []),
      h(
        'div',
        { class: 'stats' },
        stat('Hedefte kalma', `%${Math.round(r.inZonePct)}`),
        stat('Ort. sapma', `${r.avgPosErr.toFixed(1)} m`),
        stat('Ort. heading farkı', `${r.avgHeadErr.toFixed(1)}°`),
        stat('Maks. yamukluk', `%${Math.round(r.maxYamukluk)}`),
        stat('Olay', String(r.events)),
        stat('Aile mesajı', String(r.familyMsgs)),
      ),
      h(
        'div',
        { class: 'dp-actions' },
        h('button', { class: 'btn primary', onclick: onReturn }, 'Köprüüstüne dön'),
        h('button', { class: 'btn ghost', onclick: onRetry }, 'Yeni vardiya'),
      ),
    );
    this.openOverlay(panel);
  }

  dispose(): void {
    window.clearTimeout(this.noticeTimer);
    window.clearTimeout(this.achTimer);
    for (const t of this.timers) window.clearTimeout(t);
    this.timers.clear();
    this.closeOverlay();
    this.el.remove();
  }
}

const pick = (a: string[]): string => a[Math.floor(Math.random() * a.length)];

/** Puan, yamukluk ve aile tepkisine göre komik vardiya değerlendirmesi. */
export function shiftVerdict(r: Pick<ShiftReport, 'failed' | 'score' | 'maxYamukluk' | 'familyMsgs'>): string {
  if (r.failed)
    return pick([
      'Konum kaybedildi! Gemi hedef alandan fazla uzaklaştı. Aile grubu çoktan haberdar.',
      'Gemi kendi rotasını çizdi. Şirket buna “keşif seferi” demeyi düşünüyor.',
      'Köprüden geçip geri dönsen daha az zarar verirdin.',
    ]);
  if (r.maxYamukluk >= 99.5 && r.score >= 60) return 'Uluslararası yamukluk krizi çıktı ama vardiya bitti. Diplomatlar devrede.';
  if (r.familyMsgs === 0 && r.score >= 70) return 'Aile grubunda derin bir sessizlik. Ya gurur duyuyorlar ya da uyuyorlar.';
  if (r.score >= 90) return pick(['Ufuk çizgisi seninle gurur duyuyor.', 'Su terazisi bile kıskandı.', 'Bugün gemi düzdü. Kimse inanmayacak ama düzdü.']);
  if (r.score >= 75) return pick(['Aile grubunda sadece iki kişi dalga geçti.', 'Neredeyse düz. Masa örtüsü kadar değil ama yakın.']);
  if (r.score >= 55) return pick(['Gemi düzdü… çoğunlukla.', 'Fotoğraf atmadan önce bir kez daha düşün.']);
  if (r.score >= 35) return pick(['Masa örtüsü bile senden daha düz.', 'Ekran görüntüleri aile arşivine eklendi.']);
  return 'Köprüden geçip geri dönsen daha az zarar verirdin.';
}

const CAM_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<rect x="3" y="7" width="13" height="10" rx="2.6"/><path d="M16 10.5l4.2-2.3c.4-.2.8.1.8.5v6.6c0 .4-.4.7-.8.5L16 13.5"/><circle cx="9.5" cy="12" r="2"/></svg>';
