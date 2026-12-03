import * as THREE from 'three';
import { Save, type SessionData } from '../core/save';
import { Audio } from '../game/audio';
import type { SceneContext } from '../core/scene';
import { ACHIEVEMENTS, unlockAchievement } from '../game/career';
import { AlignGame, type AlignResult } from '../ui/alignGame';
import '../ui/hunt.css';
import { Phone } from '../ui/phone';
import { cousinMessage } from '../game/cousins/cousins';
import { h, type UI } from '../ui/ui';
import { ROOM_TITLES, buildArea, type HuntArea, type HuntItem, type ItemKind, type RoomId } from '../world/hunt';
import { Cabin } from '../world/cabin';
import { glowTexture } from '../world/textures';
import { RoomScene, type Interactable } from './RoomScene';
import { CrewPatrol } from '../world/crew';
import { openLog, openDrinks, openEquipment, rewardDaily } from '../ui/shiftActivities';

const RADAR_ACTIVE = 6;
const RADAR_COOLDOWN = 18;
const RECROOK_CHANCE = 0.6;
const BASE_XP: Record<ItemKind, number> = { tablecloth: 20, painting: 15, tv: 15, rug: 15, chair: 12, books: 12, glasses: 12, photo: 10 };

const FIX_LINES = ['Dümdüz. Su terazisi alkışlıyor.', 'İşte kaptan dokunuşu!', 'Milimetrik. Kuzenler gururlu.', 'Bir yamuk daha tarihe karıştı.'];
const RECROOK_LINES: Record<ItemKind, string> = {
  painting: 'Bu tablo bana inat yapıyor!',
  tablecloth: 'Masa örtüsünü kim yine yamulttu?!',
  chair: 'Sandalyeyi kim çekti? Kimse mi? Tabii…',
  tv: 'Televizyon bile yalpaya uydu!',
  books: 'Kitaplar yine domino oynuyor.',
  photo: 'Kuzenlerle fotoğraf bile bana küsmüş.',
  rug: 'Halı kendi kendine mi yürüyor bu gemide?',
  glasses: 'Çay bardakları yine sıradan çıktı!',
};
const CLEAN_LINES = ['Tertemiz. Bu oda kusursuz… şimdilik.', 'Radar sessiz. Şüpheli derecede düz.', 'Burada yamuk yok. İnanması zor.'];

interface ItemState {
  /** Hedef açı (derece) */
  deg: number;
  /** Görünen açı ve hızı (yay) */
  shown: number;
  vel: number;
  crooked: boolean;
  /** Tekrar yamulma geri sayımı (sn); <0 ise yok */
  timer: number;
}

export interface InteriorProgress {
  sceneId: 'cabin' | 'hunt';
  items: [string, ItemState][];
  visited: RoomId[];
}

/**
 * Ortak gemi içi: kabin, koridor, merdiven, köprüüstü, yemek, dinlenme ve güverte.
 * Yamuk nesneyi bul → hizalama mini oyunu → XP. Radar yamukları derece etiketiyle gösterir.
 * Düzeltilenlerin bir kısmı bir süre sonra kendiliğinden yeniden yamulur.
 */
export class HuntScene extends RoomScene {
  readonly id: 'hunt' | 'cabin';
  private transit: { to: RoomId; left: number } | null = null;
  private routes = h('p', { class: 'hn-routes' });
  private area!: HuntArea;
  private state = new Map<string, ItemState>();
  private trophies: { xp: number }[];
  private switching = false;
  private align: { game: AlignGame; item: HuntItem } | null = null;
  private pendingAlign = -1;
  private pendingItem: HuntItem | null = null;
  private reacts = 0;
  private fixesThisRun = 0;
  private visited = new Set<RoomId>();
  private restored = false;
  private crew: CrewPatrol | null = null;
  /** "Devam Et": ilk odaya girince uygulanacak konum */
  private resumeAt: { x: number; z: number; yaw: number } | null = null;
  private sessionTimer = 0;
  private sessionSeed = (Math.random() * 2 ** 32) >>> 0;
  private sessionClock = 8 * 60;
  // telefon
  private phone: Phone;
  private viewShift = 0;
  private chatIn = 45 + Math.random() * 40;

  // radar
  private radarT = -1; // etkin süre sayacı
  private radarCd = 0;
  private radarBtn: HTMLButtonElement;
  private radarLbl = h('small', {}, 'RADAR');
  private sweep: HTMLElement | null = null;
  private tags = new Map<string, HTMLElement>();
  private glows: { item: HuntItem; sprite: THREE.Sprite }[] = [];
  private glowTex = glowTexture();
  private ring: THREE.Mesh;

  // HUD
  private cardTitle = h('h2', {});
  private cardRoom = h('p', {});
  private cardTotal = h('p', {});
  private fadeEl = h('div', { class: 'hn-fade' });
  private hudKey = '';

  constructor(ui: UI, private start: RoomId = 'cabin', sceneId: 'hunt' | 'cabin' = 'hunt') {
    super(ui, 'WASD / Oklar: yürü · Shift: koş · E: düzelt / kapı · Q: radar · R: tepki · Sürükle: kamera');
    this.id = sceneId;
    const got = Save.get().achievements;
    this.trophies = ACHIEVEMENTS.filter((a) => got[a.id]).map((a) => ({ xp: a.xp }));
    this.radarBtn = h('button', { class: 'hn-radar', 'aria-label': 'Yamukluk Radarı', onclick: () => this.radar() }, h('span', {}, '📡', this.radarLbl));
    this.phone = new Phone((open) => {
      this.captain.setPhone(open);
      this.hudEl.classList.toggle('phone-open', open);
      if (open) this.joyRelease();
    });
    this.hudEl.append(h('div', { class: 'hn-card' }, this.cardTitle, this.cardRoom, this.cardTotal, this.routes), this.radarBtn, this.fadeEl, this.phone.button, this.phone.peekEl, this.phone.panel);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7fe0a8, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
  }

  override async init(ctx: SceneContext): Promise<void> {
    await super.init(ctx);
    this.scene.add(this.ring);
    this.enter(this.start, null);
    if (this.resumeAt) {
      this.pos.set(this.resumeAt.x, this.resumeAt.z);
      this.yaw = this.resumeAt.yaw;
      this.resumeAt = null;
      this.saveSession();
    }
    if (!this.restored) Save.incStat(this.id === 'cabin' ? 'cabinVisits' : 'huntRuns');
    this.say('Gemide bir yerlerde yamukluk kokusu var. Radarı aç!', 3200);
    if (import.meta.env.DEV) {
      const hooks = window as unknown as Record<string, unknown>;
      hooks.__hunt = { scene: this, captain: this.captain };
      if (this.id === 'cabin') hooks.__cabin = { scene: this, captain: this.captain, cabin: this.room };
    }
  }

  // ---------------------------------------------------------------- odalar
  private enter(id: RoomId, from: RoomId | null): void {
    this.stopRadarVisuals();
    this.crew?.dispose();
    this.area = buildArea(id, this.trophies, ACHIEVEMENTS.length);
    this.crew = new CrewPatrol(this.area.room,id);
    for (const it of this.area.items) {
      let st = this.state.get(it.key);
      if (!st) {
        const sign = Math.random() < 0.5 ? -1 : 1;
        const deg = sign * it.maxDeg * (0.45 + Math.random() * 0.55);
        st = { deg, shown: deg, vel: 0, crooked: true, timer: -1 };
        this.state.set(it.key, st);
      }
      st.shown = st.deg;
      st.vel = 0;
      it.set((st.shown * Math.PI) / 180);
    }
    this.setRoom(this.area.room, this.area.spawn(from));
    if (id === 'bridge' && from === null) this.pos.set(.9, -.95);
    this.visited.add(id);
    this.hudKey = '';
    if (!this.resumeAt) this.saveSession();
  }

  private goTo(to: RoomId): void {
    if (this.switching) return;
    this.switching = true;
    const door = this.area.doors.find((d) => d.to === to);
    if (!door) { this.switching = false; return; }
    this.room.openDoor(door.x, door.z);
    this.captain.play('interact');
    this.transit = { to, left: 0.85 };
  }

  private count(id: RoomId = this.area.id): number {
    let n = 0;
    for (const [k, st] of this.state) if (k.startsWith(id + '/') && st.crooked) n++;
    return n;
  }

  protected interactables(): Interactable[] {
    if (this.switching) return [];
    const list: Interactable[] = this.area.doors.map((d) => ({
      id: 'door:' + d.to,
      x: d.x,
      z: d.z,
      r: 0.75,
      look: { x: d.x, z: d.z },
      label: d.label,
      icon: '🚪',
      run: () => this.goTo(d.to),
    }));
    if (this.area.room instanceof Cabin) {
      const spots = this.area.room.spots;
      list.push({ id: 'shelf', ...spots.shelf, label: 'Kupalara bak', icon: '🏆', run: () => this.ui.openAchievements() });
      list.push({ id: 'computer', ...spots.computer, label: 'Vardiya bilgisayarı', icon: '🖥️', run: () => this.say('DP operasyonu köprüüstündeki konsoldan başlatılır. Koridordan merdiven holüne geç.', 4500) });
    }
    if (this.area.id === 'bridge') list.push({
      id: 'dp-console', x: .85, z: -1.4, r: .95,
      look: { x: .45, z: -2 }, label: 'DP Operasyonu', icon: '🕹️',
      run: () => this.ui.nav?.shift(),
    });
    if (this.area.id === 'bridge') list.push({ id: 'daily-log', x: 2.2, z: 1.55, r: .9, look: {x:2.1,z:.9}, label: 'Seyir defterini doldur', icon: '📖', run: () => openLog(this.ui) });
    if (this.area.id === 'mess') list.push({ id: 'daily-drink', x: -.9, z: -1.7, r: .85, look: {x:-.9,z:-2.7}, label: 'Çay / kahve al', icon: '☕', run: () => openDrinks(this.ui) });
    if (this.area.id === 'deck') list.push({ id: 'daily-equipment', x: 2.7, z: .8, r: .9, look: {x:3.6,z:.8}, label: 'Ekipmanı kontrol et', icon: '🛟', run: () => openEquipment(this.ui) });
    for (const p of this.crew?.people ?? []) {
      const {x,z} = p.model.group.position;
      list.push({id:'crew:'+p.name,x,z,r:.95,look:{x,z},label:`Konuş: ${p.name}`,icon:'💬',run:()=>{
        this.say(this.crew!.talk(p.name),4200);
        Save.incStat('crewChats');
      }});
    }
    for (const it of this.area.items) {
      const st = this.state.get(it.key)!;
      if (!st.crooked) continue;
      const c = it.center.getWorldPosition(TMP);
      list.push({ id: it.key, x: it.x, z: it.z, r: it.r, look: { x: c.x, z: c.z }, label: `Düzelt: ${it.name}`, icon: '📐', run: () => this.startFix(it) });
    }
    return list;
  }

  protected override canMove(): boolean {
    return !this.align && this.pendingAlign < 0 && !this.switching && !this.phone.isOpen;
  }

  protected override onKey(code: string): boolean {
    if (code === 'KeyP' && !this.align) {
      this.phone.toggle();
      return true;
    }
    if (code === 'Escape' && this.phone.isOpen) {
      this.phone.close();
      return true;
    }
    if (this.phone.isOpen) return false;
    if (code === 'KeyQ') {
      this.radar();
      return true;
    }
    return false;
  }

  protected override emoteLine(): string {
    const n = this.count();
    return n ? `Bu odada ${n} yamuk var, hissediyorum!` : 'Her şey düz ama ben yine de sinirliyim.';
  }

  // ---------------------------------------------------------------- hizalama
  private startFix(it: HuntItem): void {
    this.captain.play('interact');
    this.pendingAlign = 0.4;
    this.pendingItem = it;
    this.zoom = Math.min(this.zoom, 0.8);
  }

  private openAlign(it: HuntItem): void {
    const st = this.state.get(it.key)!;
    const game = new AlignGame(
      it.kind,
      it.name,
      st.deg,
      (deg) => {
        st.shown = deg;
        st.vel = 0;
        it.set((deg * Math.PI) / 180);
      },
      (r) => this.endAlign(it, r),
    );
    this.align = { game, item: it };
    this.hudEl.classList.add('aligning');
    this.hudEl.append(game.el);
  }

  private endAlign(it: HuntItem, r: AlignResult | null): void {
    this.align = null;
    this.hudEl.classList.remove('aligning');
    const st = this.state.get(it.key)!;
    if (!r) {
      // vazgeçti: bıraktığı yerde kalır (ama düz sayılmaz)
      st.deg = Math.sign(st.shown || 1) * Math.max(3, Math.abs(st.shown));
      this.say('Sonra hallederim… belki.', 1600);
      return;
    }
    st.deg = 0;
    st.vel = 0;
    st.crooked = false;
    st.timer = Math.random() < RECROOK_CHANCE ? 30 + Math.random() * 40 : -1;
    const bonus = Math.max(0, Math.min(8, Math.round(10 - r.time)));
    const xp = BASE_XP[it.kind] + bonus;
    Save.addXp(xp);
    Audio.success();
    Save.incStat('huntFixes');
    rewardDaily(this.ui,'fix',it.key);
    if (it.key === 'cabin/painting') Save.incStat('paintingFixes');
    Save.incStat('huntXp', xp);
    this.fixesThisRun++;
    this.captain.play('cheer');
    const line = FIX_LINES[Math.floor(Math.random() * FIX_LINES.length)];
    this.say(`${line} +${xp} XP${bonus ? ' (hız bonusu!)' : ''}`, 2400);
    if (it.kind === 'tablecloth') {
      const def = unlockAchievement('tablecloth');
      if (def) this.ui.toast(`🏆 Başarı: ${def.title} (+${def.xp} XP)`, undefined, true, 3800);
    }
    if (this.count() === 0) window.setTimeout(() => this.say(`${ROOM_TITLES[this.area.id]} kusursuz! Şimdilik…`, 2400), 2500);
    this.hudKey = '';
  }

  // ---------------------------------------------------------------- radar
  private radar(): void {
    if (this.radarCd > 0 || this.align || this.switching || this.captain.busy) return;
    this.radarCd = RADAR_COOLDOWN;
    this.radarT = 0;
    Save.incStat('huntScans');
    this.captain.play('scan');
    this.vel.set(0, 0);
    this.ring.visible = true;
    this.sweep?.remove();
    this.sweep = h('div', { class: 'hn-sweep' });
    this.hudEl.prepend(this.sweep);
    this.radarBtn.classList.add('active');
  }

  private showMarks(): void {
    const crooked = this.area.items.filter((it) => this.state.get(it.key)!.crooked);
    if (!crooked.length) {
      this.say(CLEAN_LINES[Math.floor(Math.random() * CLEAN_LINES.length)], 2400);
      return;
    }
    this.say(`Radar ${crooked.length} yamukluk buldu!`, 2000);
    for (const it of crooked) {
      const sm = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff6a4a, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
      const sprite = new THREE.Sprite(sm);
      sprite.renderOrder = 10;
      this.scene.add(sprite);
      this.glows.push({ item: it, sprite });
      const tag = h('div', { class: 'hn-tag' }, it.name, h('b', {}));
      this.hudEl.append(tag);
      this.tags.set(it.key, tag);
    }
  }

  private stopRadarVisuals(): void {
    for (const g of this.glows) {
      this.scene.remove(g.sprite);
      g.sprite.material.dispose();
    }
    this.glows = [];
    for (const t of this.tags.values()) t.remove();
    this.tags.clear();
    this.sweep?.remove();
    this.sweep = null;
    this.ring.visible = false;
    this.radarT = -1;
    this.radarBtn.classList.remove('active');
  }

  private updateRadar(dt: number, t: number): void {
    if (this.radarCd > 0) this.radarCd = Math.max(0, this.radarCd - dt);
    const p = 1 - this.radarCd / RADAR_COOLDOWN;
    this.radarBtn.style.setProperty('--p', p.toFixed(3));
    this.radarBtn.disabled = this.radarCd > 0;
    this.radarLbl.textContent = this.radarCd > 0 ? `${Math.ceil(this.radarCd)} sn` : 'RADAR';
    if (this.radarT < 0) return;
    const prev = this.radarT;
    this.radarT += dt;
    if (prev < 0.55 && this.radarT >= 0.55) this.showMarks();
    // yayılan halka
    const k = Math.min(1, this.radarT / 1.3);
    const maxR = Math.hypot(this.room.w, this.room.d) + 0.5;
    this.ring.visible = k < 1;
    this.ring.position.set(this.pos.x, 0.03, this.pos.y);
    this.ring.scale.setScalar(0.2 + k * maxR);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    // işaretler
    const W = this.hudEl.clientWidth;
    const H = this.hudEl.clientHeight;
    const fadeOut = Math.min(1, (RADAR_ACTIVE - this.radarT) / 0.6);
    for (const g of this.glows) {
      const st = this.state.get(g.item.key)!;
      const c = g.item.center.getWorldPosition(TMP);
      g.sprite.position.copy(c);
      const pulse = 0.85 + Math.sin(t * 6) * 0.15;
      g.sprite.scale.setScalar((st.crooked ? 0.9 : 0.6) * pulse);
      g.sprite.material.color.set(st.crooked ? 0xff6a4a : 0x7fe0a8);
      g.sprite.material.opacity = Math.max(0, fadeOut);
      const tag = this.tags.get(g.item.key);
      if (!tag) continue;
      c.y += 0.32;
      c.project(this.camera);
      const vis = c.z < 1 && fadeOut > 0;
      tag.hidden = !vis;
      if (vis) tag.style.transform = `translate(${((c.x + 1) / 2) * W}px, ${((1 - c.y) / 2) * H}px) translate(-50%, -100%)`;
      tag.style.opacity = String(Math.max(0, fadeOut));
      tag.classList.toggle('ok', !st.crooked);
      (tag.lastChild as HTMLElement).textContent = st.crooked ? `${Math.abs(st.shown).toFixed(0)}°` : '0° ✓';
    }
    if (this.radarT >= RADAR_ACTIVE) this.stopRadarVisuals();
  }

  // ---------------------------------------------------------------- çerçeve
  protected override tick(dt: number, t: number): void {
    this.crew?.update(dt,this.pos,!this.canMove());
    // telefon: kaptan bakarken kamera yaklaşır, sahne panelin solunda kalır
    const phoneOn = this.phone.isOpen;
    const target = phoneOn ? 0.2 : 0;
    this.viewShift += (target - this.viewShift) * (1 - Math.exp(-dt * 6));
    if (Math.abs(this.viewShift) < 1e-3 && !phoneOn) {
      if (this.camera.view?.enabled) this.camera.clearViewOffset();
      this.viewShift = 0;
    } else {
      const a = this.camera.aspect;
      this.camera.setViewOffset(1000 * a, 1000, 1000 * a * this.viewShift, 0, 1000 * a, 1000);
    }
    if (phoneOn && !this.align) this.zoom = Math.max(0.6, this.zoom - dt * 0.8);
    // Kuzenler ara sıra yazar (gemide gezerken)
    this.chatIn -= dt;
    if (this.chatIn <= 0 && !this.align && !this.switching) {
      this.chatIn = 70 + Math.random() * 60;
      this.phone.incoming(cousinMessage('any'));
    }
    // otomatik kayıt: kaldığı yerden devam
    this.sessionTimer += dt;
    if (this.sessionTimer >= 4 && !this.transit) this.saveSession();
    if (this.transit) {
      this.transit.left -= dt;
      if (this.transit.left < .25) this.fadeEl.classList.add('on');
      if (this.transit.left <= 0) {
        const to = this.transit.to, from = this.area.id;
        this.transit = null;
        this.enter(to, from);
        this.switching = false;
        this.fadeEl.classList.remove('on');
        this.say(ROOM_TITLES[to], 1800);
      }
    }
    if (this.pendingAlign >= 0) {
      this.pendingAlign -= dt;
      if (this.pendingAlign < 0 && this.pendingItem) {
        this.openAlign(this.pendingItem);
        this.pendingItem = null;
      }
    }
    this.align?.game.update(dt);
    if (!this.align && !this.phone.isOpen && this.zoom < 1) this.zoom = Math.min(1, this.zoom + dt * 0.25);

    // tekrar yamulma sayaçları (tüm gemi)
    for (const [key, st] of this.state) {
      if (st.timer < 0 || st.crooked) continue;
      st.timer -= dt;
      if (st.timer > 0) continue;
      const here = this.area.items.find((i) => i.key === key);
      // mini oyun açıkken o nesne bozulmaz; erteler
      if (here && (this.align || this.switching)) {
        st.timer = 4;
        continue;
      }
      const sign = Math.random() < 0.5 ? -1 : 1;
      const max = here?.maxDeg ?? 20;
      st.deg = sign * max * (0.5 + Math.random() * 0.5);
      st.crooked = true;
      st.timer = -1;
      if (!here) {
        st.shown = st.deg;
        continue;
      }
      st.vel = sign * 140;
      this.reacts++;
      if (!this.captain.busy) {
        this.lookAt(here.center.getWorldPosition(TMP).x, TMP.z);
        this.captain.play(this.reacts % 2 ? 'surprised' : 'angry');
      }
      this.say(RECROOK_LINES[here.kind], 2600);
      this.hudKey = '';
    }

    // yaylar (mini oyundaki nesne hariç)
    for (const it of this.area.items) {
      if (this.align?.item === it) continue;
      const st = this.state.get(it.key)!;
      const acc = -40 * (st.shown - st.deg) - 5 * st.vel;
      st.vel += acc * dt;
      st.shown += st.vel * dt;
      it.set((st.shown * Math.PI) / 180);
    }

    this.updateRadar(dt, t);
    this.updateCard();
  }

  private updateCard(): void {
    const n = this.count();
    const total = Save.get().stats.huntFixes ?? 0;
    const key = `${this.area.id}|${n}|${total}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    this.cardTitle.textContent = this.area.title;
    this.routes.textContent = 'Bağlantılar: ' + this.area.doors.map(d => ROOM_TITLES[d.to]).join(' · ');
    this.hudEl.dataset.room = this.area.id;
    this.cardRoom.replaceChildren('Bu odada: ', h('b', { class: n ? '' : 'clean' }, n ? `${n} yamuk` : 'kusursuz ✓'));
    this.cardTotal.replaceChildren('Düzeltilen: ', h('b', {}, String(total)), this.fixesThisRun ? ` (bu tur ${this.fixesThisRun})` : '');
  }

  override onPause(): void {
    super.onPause();
  }

  captureProgress(): InteriorProgress {
    return { sceneId: this.id, items: [...this.state].map(([k, v]) => [k, { ...v }]), visited: [...this.visited] };
  }

  restoreProgress(progress: InteriorProgress): void {
    this.restored = true;
    this.state = new Map(progress.items.map(([k, v]) => [k, { ...v }]));
    this.visited = new Set(progress.visited);
  }

  /** Kaldığı yerden devam için oturum özeti. */
  sessionSnapshot(): SessionData {
    return {
      at: Date.now(),
      scene: this.id,
      room: this.area.id,
      x: this.pos.x,
      z: this.pos.y,
      yaw: this.yaw,
      items: [...this.state].map(([k, v]) => [k, { deg: v.deg, crooked: v.crooked, timer: v.timer }]),
      visited: [...this.visited],
      clock: this.sessionClock,
      seed: this.sessionSeed,
    };
  }

  saveSession(): void {
    this.sessionTimer = 0;
    if (!this.area) return;
    Save.setSession(this.sessionSnapshot());
  }

  /** Kayıtlı oturumdan başlat (init'ten önce çağrılır; başlangıç odası oturumun odası olmalı). */
  resumeSession(s: SessionData): void {
    this.restored = true;
    this.state = new Map(s.items.map(([k, v]) => [k, { deg: v.deg, shown: v.deg, vel: 0, crooked: v.crooked, timer: v.timer }]));
    this.visited = new Set(s.visited as RoomId[]);
    this.resumeAt = { x: s.x, z: s.z, yaw: s.yaw };
    this.sessionSeed = s.seed;
    this.sessionClock = s.clock;
  }

  override dispose(): void {
    if (this.area && !this.switching) this.saveSession();
    this.phone.dispose();
    this.crew?.dispose();
    this.crew = null;
    this.switching = false;
    this.transit = null;
    this.align?.game.dispose();
    this.align = null;
    this.stopRadarVisuals();
    this.glowTex.dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    super.dispose();
  }
}

const TMP = new THREE.Vector3();
