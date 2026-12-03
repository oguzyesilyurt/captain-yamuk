import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

/**
 * SPEC §16 yerleşim denetimi: her çözünürlükte bütün ekranlar gezilir ve
 * gerçek DOM ölçülür. Mobilde iPhone çentiği/ev çubuğu güvenli alanları
 * (--sat/--sar/--sab/--sal) simüle edilir.
 *  - bounds: görünür arayüz parçası ekrandan taşıyor
 *  - safe:   HUD parçası/buton çentik veya ev çubuğu alanına giriyor
 *  - overlap: iki bağımsız HUD bloğu üst üste biniyor (joystick dahil)
 *  - tap:    dokunmatik hedef 44 px'ten küçük (masaüstü 32 px)
 *  - clip:   metin kutusundan taşıyor/kırpılıyor
 */
type Insets = { t: number; r: number; b: number; l: number };
type Issue = { kind: string; detail: string };

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const NONE: Insets = { t: 0, r: 0, b: 0, l: 0 };
const sizes = [
  { w: 390, h: 844, touch: true, insets: { t: 47, r: 0, b: 34, l: 0 } },
  { w: 844, h: 390, touch: true, insets: { t: 0, r: 47, b: 21, l: 47 } },
  { w: 932, h: 430, touch: true, insets: { t: 0, r: 59, b: 21, l: 59 } },
  { w: 1366, h: 768, touch: false, insets: NONE },
  { w: 1920, h: 1080, touch: false, insets: NONE },
] as const;

async function audit(page: Page, insets: Insets, touch: boolean): Promise<Issue[]> {
  // Açılış animasyonları (panel, bildirim) bitmeden ölçme; sonsuz döngüler hariç.
  await page.waitForFunction(() => document.getAnimations().every((a) =>
    a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), undefined, { timeout: 2500 }).catch(() => {});
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(({ I, touch }) => {
    const W = innerWidth, H = innerHeight, out: { kind: string; detail: string }[] = [];
    const ui = document.getElementById('ui')!;
    const name = (e: Element) => {
      const cls = [...e.classList].slice(0, 2).join('.');
      const label = e.getAttribute('aria-label') ?? (e.textContent ?? '').trim().slice(0, 24);
      return `${e.tagName.toLowerCase()}${cls ? '.' + cls : ''}${label ? ` "${label}"` : ''}`;
    };
    const visible = (el: Element) => {
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const full = (e: Element) => { const r = e.getBoundingClientRect(); return r.width >= W * 0.9 && r.height >= H * 0.9; };
    const bare = (e: Element) => {
      const cs = getComputedStyle(e);
      return cs.backgroundImage === 'none' && /rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) &&
        parseFloat(cs.borderTopWidth) === 0 && cs.boxShadow === 'none' && !e.matches('button,input,canvas,.joy,.turn,[role=button]');
    };
    const inScroll = (e: Element) => {
      for (let p = e.parentElement; p && p !== ui; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) return p;
      }
      return null;
    };
    // Kapsam: açık modal varsa yalnızca en üstteki modal; yoksa tüm HUD katmanları.
    const modals = [...ui.querySelectorAll('.overlay,.rotate,.al-wrap,.veil')].filter(visible)
      .sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0));
    const roots: Element[] = modals.length ? [modals[modals.length - 1]] : [ui];
    // Bloklar: tam ekran katmanların ve saydam sarmalayıcıların içindeki ilk "boyalı" kutular.
    const blocks: Element[] = [];
    const walk = (p: Element) => {
      for (const c of p.children) {
        if (!visible(c) || c.matches('.fps,.dp-flash,.tk-cine .tk-bar,.toast')) continue;
        // Bileşik tek parça öğeler: logo harfleri ve rota şeridi kasıtlı iç içe çizilir.
        if (!c.matches('.logo,.tk-route') && (full(c) || (bare(c) && c.children.length))) walk(c);
        else blocks.push(c);
      }
    };
    roots.forEach(walk);
    const rect = (e: Element) => e.getBoundingClientRect();
    const EPS = 1;
    const all = roots.flatMap((r) => [r, ...r.querySelectorAll('*')]).filter(visible);
    for (const e of all) {
      if (full(e) || e.closest('.tk-cine') || e.matches('.fps')) continue;
      const r = rect(e);
      const sc = inScroll(e);
      if (sc) { // kaydırılabilir alanda yalnızca kaydırıcı kutusu önemlidir
        continue;
      }
      if (r.left < -EPS || r.top < -EPS || r.right > W + EPS || r.bottom > H + EPS) out.push({ kind: 'bounds', detail: `${name(e)} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` });
    }
    const safe = { l: I.l, t: I.t, r: W - I.r, b: H - I.b };
    const interactive = all.filter((e) => e.matches('button,input,select,[role=button],[role=slider],.joy,.turn,label.task-check'));
    for (const e of new Set([...blocks, ...interactive])) {
      if (e.matches('.tk-bar') || inScroll(e)) continue;
      const r = rect(e);
      if (r.left < safe.l - EPS || r.top < safe.t - EPS || r.right > safe.r + EPS || r.bottom > safe.b + EPS) out.push({ kind: 'safe', detail: `${name(e)} ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}` });
    }
    const min = touch ? 44 : 32;
    for (const e of interactive) {
      if (e.matches('input[type=checkbox]') && e.closest('label')) continue; // etiket satırı hedeftir
      const r = rect(e);
      if (Math.min(r.width, r.height) < min - 0.5) out.push({ kind: 'tap', detail: `${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}` });
    }
    // İsabet testi: dokunma noktasında gerçekten bu kontrol mü var? (örtülen buton/joystick)
    for (const e of interactive) {
      const r = rect(e), sc = inScroll(e);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (sc) { const v = sc.getBoundingClientRect(); if (cy < v.top || cy > v.bottom) continue; }
      if (cx < 0 || cy < 0 || cx > W || cy > H || e.matches('input[type=checkbox]')) continue;
      const hit = document.elementFromPoint(cx, cy);
      // Aynı paneldeki yapışkan eylem çubuğunun altında kalan içerik kaydırılarak açılır.
      const sticky = (x: Element | null) => { for (; x && x !== sc; x = x.parentElement) if (getComputedStyle(x).position === 'sticky') return true; return false; };
      if (sc && hit && sc.contains(hit) && sticky(hit)) continue;
      if (hit && !e.contains(hit) && !hit.contains(e)) out.push({ kind: 'covered', detail: `${name(e)} ← ${name(hit)}` });
    }
    // Kaydırmalı paneldeki ana eylem ilk bakışta tam görünmeli.
    for (const e of all.filter((x) => x.matches('.overlay .btn.primary'))) {
      const sc = inScroll(e);
      if (!sc) continue;
      const r = rect(e), v = sc.getBoundingClientRect();
      if (r.top < v.top - EPS || r.bottom > v.bottom + EPS) out.push({ kind: 'primary', detail: `${name(e)} kaydırma alanında kesik (${Math.round(r.bottom)}>${Math.round(v.bottom)})` });
    }
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i], b = blocks[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = rect(a), rb = rect(b);
      const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ix > 4 && iy > 4) out.push({ kind: 'overlap', detail: `${name(a)} × ${name(b)} (${Math.round(ix)}x${Math.round(iy)})` });
    }
    for (const e of all) {
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const cs = getComputedStyle(e);
      if (cs.textOverflow === 'ellipsis' || /(auto|scroll)/.test(cs.overflowX + cs.overflowY)) continue;
      if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0) out.push({ kind: 'clip', detail: `${name(e)} ${e.scrollWidth}>${e.clientWidth}` });
    }
    return out;
  }, { I: insets, touch });
}

const SHOTS = 'artifacts/layout';

async function setup(context: BrowserContext, insets: Insets) {
  const page = await context.newPage();
  await page.addInitScript(() => ((window as any).__noPatrol = true));
  await page.addInitScript((I) => {
    // iOS çentik/ev çubuğu; env(safe-area-inset-*) yerine aynı CSS değişkenleri.
    const css = `:root{--sat:${I.t}px!important;--sar:${I.r}px!important;--sab:${I.b}px!important;--sal:${I.l}px!important}`;
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); });
  }, insets);
  return page;
}

for (const s of sizes) {
  test(`yerleşim ${s.w}x${s.h}: taşma, çentik, çakışma ve dokunma hedefleri`, async ({ browser }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({
      viewport: { width: s.w, height: s.h }, isMobile: s.touch, hasTouch: s.touch, deviceScaleFactor: 1, reducedMotion: 'reduce',
    });
    const page = await setup(context, s.insets);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const report: Record<string, Issue[]> = {};
    const dir = `${SHOTS}/${s.w}x${s.h}`;
    await mkdir(dir, { recursive: true });
    const check = async (screen: string) => {
      const issues = await audit(page, s.insets, s.touch);
      report[screen] = issues;
      await page.screenshot({ path: `${dir}/${screen}.png` });
      await writeFile(`${dir}/report.json`, JSON.stringify(report, null, 2));
    };
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    const toMenu = async () => {
      await click('Duraklat');
      await click('Ana menüye dön');
      await expect(page.locator('.menu-list')).toBeVisible();
      await expect(page.locator('.veil')).toBeHidden();
    };

    await page.goto(BASE);
    await expect(page.locator('#splash')).toHaveCount(0);
    await expect(page.locator('.menu-list')).toBeVisible();
    await check('menu');
    for (const [btn, screen] of [['Ayarlar', 'settings'], ['Başarılar', 'achievements'], ['İstatistikler', 'stats']] as const) {
      await click(btn);
      await expect(page.locator('.sheet')).toBeVisible();
      await check(screen);
      await click('Geri');
      await expect(page.locator('.sheet')).toBeHidden();
    }

    if (s.h > s.w) {
      await click('Vardiyaya Başla');
      await expect(page.locator('.rotate')).toBeVisible();
      await check('rotate');
    } else {
      // Kabin: görev listesi açık/kapalı, etkileşim düğmesi, konuşma balonu, duraklatma.
      await click('Vardiyaya Başla');
      await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
      await expect(page.locator('.veil')).toBeHidden();
      const near = async (room: string, id: string) => {
        await page.evaluate(({ room, id }) => {
          const sc = (window as any).__hunt.scene;
          if (sc.area.id !== room) sc.enter(room, null);
          const it = sc.interactables().find((i: any) => i.id.startsWith(id));
          if (!it) throw Error(`Etkileşim yok: ${id}`);
          sc.pos.set(it.x, it.z); sc.vel.set(0, 0);
        }, { room, id });
        await expect(page.locator('.cb-act')).toBeVisible();
      };
      await near('cabin', 'computer');
      await page.locator('.cb-act').click();
      await expect(page.locator('.cb-say')).toBeVisible();
      await check('cabin');
      await page.getByRole('button', { name: 'Vardiya görevlerini kapat' }).click();
      await check('cabin-collapsed');
      await page.getByRole('button', { name: 'Vardiya görevlerini aç' }).click();
      await click('Duraklat');
      await check('pause');
      await click('Devam et');
      for (const [room, id] of [['bridge', 'daily-log'], ['mess', 'daily-drink'], ['deck', 'daily-equipment']] as const) {
        await near(room, id);
        await check(room);
        await page.locator('.cb-act').click();
        await expect(page.locator('.sheet')).toBeVisible();
        await check(`${room}-sheet`);
        await click('Geri');
        await expect(page.locator('.sheet')).toBeHidden();
      }
      await near('corridor', 'crew:');
      await page.locator('.cb-act').click();
      await expect(page.locator('.dl-panel')).toBeVisible();
      await check('corridor-talk');
      for (let i = 0; i < 8 && (await page.locator('.dl-choice').count()) === 0; i++) await page.locator('.dl-next').click();
      await check('corridor-talk-choices');
      await page.keyboard.press('Escape');
      await expect(page.locator('.dl-panel')).toHaveCount(0);
      // Yamukluk hizalama oyunu
      await page.evaluate(() => {
        const sc = (window as any).__hunt.scene;
        sc.enter('cabin', null);
        Object.assign(sc.state.get('cabin/painting'), { deg: 9, shown: 9, vel: 0, crooked: true, timer: -1 });
      });
      await near('cabin', 'cabin/painting');
      await page.locator('.cb-act').click();
      await expect(page.locator('.al-wrap')).toBeVisible();
      await check('align');
      await page.getByRole('button', { name: 'Vazgeç' }).click();
      await expect(page.locator('.al-wrap')).toHaveCount(0);

      // Telefon: gelen mesaj önizlemesi, sohbet, akış, galeri
      await page.evaluate(() => {
        const c = (window as any).__cousins;
        c.cousinMessage('dp2'); c.cousinMessage('tk-bump');
        const sc = (window as any).__hunt.scene;
        sc.phone.incoming({ from: 'Gürcan', text: 'Bedellide 21 gün boyunca hiç yamuk durmadım. Senin için endişeliyim.' });
      });
      await expect(page.locator('.ph-peek')).toBeVisible();
      await check('phone-peek');
      await page.locator('.ph-btn').click();
      await expect(page.locator('.ph-ov')).toBeVisible();
      await check('phone-chat');
      for (const [tab, screen] of [['Lodos', 'phone-feed'], ['Galeri', 'phone-gallery']] as const) {
        await page.getByRole('tab', { name: tab }).click();
        await check(screen);
      }
      await page.getByRole('button', { name: 'Telefonu kapat' }).click();
      await expect(page.locator('.ph-ov')).toBeHidden();

      // DP: brifing, alarmlar + Kuzenler mesajları + bildirim, rapor.
      await near('bridge', 'dp-console');
      await page.locator('.cb-act').click();
      await expect(page.getByRole('button', { name: 'Vardiyayı başlat' })).toBeVisible();
      await check('dp-briefing');
      await click('Vardiyayı başlat');
      await expect(page.locator('.veil')).toBeHidden();
      await expect(page.locator('.dp-hud')).toBeVisible();
      await check('dp');
      await page.evaluate(() => {
        const dp = (window as any).__dp;
        for (const k of ['dpFail', 'thruster', 'sensor']) dp.director.start(k);
        const v = dp.scene.view;
        // en kalabalık durum: uzun metin, sticker ve fotoğraflı mesaj
        v.familyMessage({ level: 25, from: 'Gürcan', text: 'Bedellide 21 gün boyunca hiç yamuk durmadım. Senin için endişeliyim.' });
        v.familyMessage({ level: 50, from: 'Almira', text: 'bunu senin için çizdim', media: 'st:dumen' });
        v.familyMessage({ level: 75, from: 'Oğuz', text: 'Senin attığın gün batımı fotoğrafı 📐', media: 'img:ufuk' });
        v.notice('Hedef alandan çok uzaklaşıyorsun!', 'warn', 60000);
        v.achievement({ title: 'Gemiyi Sonunda Düz Tuttun', xp: 50 });
      });
      await expect(page.locator('.dp-alarm')).toHaveCount(3);
      await check('dp-busy');
      await page.evaluate(() => { (window as any).__dp.scene.shiftTime = 239.9; });
      await expect(page.getByRole('heading', { name: 'Vardiya Tamamlandı', exact: true })).toBeVisible();
      await check('dp-report');
      await click('Köprüüstüne dön');
      await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'bridge');
      // Transit: köprüüstü dümeninden seyir, sonra yanan tekne mayday'i
      await page.evaluate(() => {
        const sc = (window as any).__hunt.scene;
        const h = sc.interactables().find((i: any) => i.id === 'helm');
        sc.pos.set(h.x, h.z);
        sc.vel.set(0, 0);
      });
      await expect(page.locator('.cb-act')).toContainText('Seyir');
      await page.locator('.cb-act').click();
      await expect(page.locator('.tr-hud')).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('.veil')).toBeHidden();
      await page.evaluate(() => { const sc = (window as any).__transit.scene; sc.eventAt = Infinity; document.querySelectorAll('.toast').forEach((t) => t.remove()); });
      await check('transit');
      await page.evaluate(() => { (window as any).__transit.scene.eventAt = 0; });
      await expect(page.locator('.tr-radio')).toContainText('MAYDAY');
      await page.waitForTimeout(500);
      await check('transit-mayday');
      await toMenu();

      // TikTuk: brifing, sürüş + mesajlar, sinematik, rapor.
      await click('TikTuk Macerası');
      await expect(page.getByRole('button', { name: 'Kontağı çevir' })).toBeVisible();
      await expect(page.locator('.veil')).toBeHidden();
      await check('tiktak-briefing');
      await click('Kontağı çevir');
      await expect(page.locator('.tk-hud')).toBeVisible();
      await page.evaluate(() => {
        const v = (window as any).__tk.scene.view;
        v.familyMessage({ from: 'Berke', text: 'Senin park tarzın bu kaptan.', media: 'img:park' });
        v.familyMessage({ from: 'Belemir', text: 'Madem havalimanına döndün, şu parfümü alıver.' }, true);
        v.notice('Köprü geçiş ücreti: 50 ₺', 'cash', 60000);
      });
      await check('tiktak');
      await page.evaluate(() => (window as any).__tk.scene.view.cinematic(true, 'Köprü', 'Gişelere yaklaşıyorsun'));
      await check('tiktak-cinematic');
      // Hizmet alanı dışı: uygulama uyarısı + sinirli kaptan + Kuzenler + replik
      await page.evaluate(() => { const sc = (window as any).__tk.scene; sc.view.cinematic(false); sc.phys.v = 0; sc.homeLeft = 300; sc.enterZone(); });
      await expect.poll(() => page.evaluate(() => (window as any).__tk.scene.zone?.phase), { timeout: 8000 }).toBe('rant');
      await page.evaluate(() => { const sc = (window as any).__tk.scene; sc.zone.next = 0; sc.zone.t = 5; });
      await expect(page.locator('.tk-rant')).toBeVisible();
      await page.waitForTimeout(700);
      await check('tiktak-zone');
      await page.locator('.tk-zone .btn.ghost').click();
      await expect(page.locator('.tk-zone')).toHaveCount(0);
      await page.evaluate(() => { const sc = (window as any).__tk.scene; sc.finish(); });
      await expect(page.getByRole('button', { name: 'Yine kirala' })).toBeVisible();
      await check('tiktak-report');
    }

    const problems = Object.entries(report).flatMap(([k, v]) => v.map((i) => `${k}: [${i.kind}] ${i.detail}`));
    expect(problems).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  });
}
