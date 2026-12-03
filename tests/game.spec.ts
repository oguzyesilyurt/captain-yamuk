import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openDPFromCabin } from './helpers';

const key = 'captain-yamuk:save';
const sizes = [[390, 844], [844, 390], [932, 430], [1366, 768], [1920, 1080]] as const;

async function ready(page: Page) {
  await page.goto('./');
  await expect(page.locator('#splash')).toHaveCount(0);
  await expect(page.locator('#game')).toHaveAttribute('data-scene', 'menu');
  await expect(page.locator('.menu-list')).toBeVisible();
}

async function shot(page: Page, name: string) {
  await mkdir('artifacts/screenshots', { recursive: true });
  await page.screenshot({ path: `artifacts/screenshots/${name}.png`, animations: 'disabled' });
}

async function backToMenu(page: Page) {
  await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
  await page.getByRole('button', { name: 'Ana menüye dön', exact: true }).click();
  await expect(page.locator('.menu-list')).toBeVisible();
  await expect(page.locator('.veil')).toBeHidden();
}

for (const [width, height] of sizes) {
  test(`${width}x${height}: ekranlar, sahne geçişleri ve kontroller`, async ({ browser }) => {
    const mobile = width < 1000;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://127.0.0.1:5173/captain-yamuk/');
    await expect(page.locator('#splash')).toHaveCount(0);
    await expect(page.locator('#game')).toHaveAttribute('data-scene', 'menu');
    for (const btn of await page.locator('.menu-list button').all()) {
      const r = await btn.boundingBox();
      expect(r).toBeTruthy();
      expect(r!.y).toBeGreaterThanOrEqual(0);
      expect(r!.y + r!.height).toBeLessThanOrEqual(height);
    }
    await shot(page, `${width}x${height}-menu`);
    if (mobile) await page.getByRole('button', { name: 'Başarılar', exact: true }).tap();
    else await page.getByRole('button', { name: 'Başarılar', exact: true }).click();
    await expect(page.locator('.ach-card')).toHaveCount(10);
    await expect(page.locator('.ach-card.on')).toHaveCount(0);
    await shot(page, `${width}x${height}-achievements`);
    await page.getByRole('button', { name: 'Geri', exact: true }).click();
    await expect(page.locator('.sheet')).toBeHidden();
    await page.getByRole('button', { name: 'İstatistikler', exact: true }).click();
    await expect(page.locator('.stat').filter({ has: page.getByText('Oturum', { exact: true }) }).locator('b')).toHaveText('1');
    await shot(page, `${width}x${height}-stats`);
    await page.getByRole('button', { name: 'Geri', exact: true }).click();
    await expect(page.locator('.sheet')).toBeHidden();

    // Dikey telefonda gerçek yön uyarısı; oyun testine yatay devam edilir.
    if (height > width) {
      await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
      await expect(page.locator('.rotate')).toBeVisible();
      await shot(page, `${width}x${height}-rotate`);
      // Android davranışı: dokunuş tam ekrana aldı; pencereyi döndürmek için önce çık.
      await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
      await page.setViewportSize({ width: height, height: width });
      await expect(page.locator('.rotate')).toBeHidden();
    } else {
      await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
    }
    await openDPFromCabin(page);
    await expect(page.locator('.veil')).toBeHidden();
    await expect(page.locator('.dp-hud')).toBeVisible();
    await shot(page, `${width}x${height}-dp`);
    if (mobile) {
      // CDP gerçek, eş zamanlı iki parmak: joystick ve dümen.
      const joy = await page.getByLabel('Konum joystick', { exact: true }).boundingBox();
      const turn = await page.getByLabel('Heading kontrolü', { exact: true }).boundingBox();
      expect(joy).toBeTruthy(); expect(turn).toBeTruthy();
      const cdp = await context.newCDPSession(page);
      const points = [{ x: joy!.x + joy!.width / 2, y: joy!.y + joy!.height / 2, id: 1 }, { x: turn!.x + turn!.width * 0.8, y: turn!.y + turn!.height / 2, id: 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...points[0], y: points[0].y - 25 }, points[1]] });
      await expect(page.locator('.turn')).toHaveClass(/active/);
      await expect(page.getByLabel('Konum joystick', { exact: true })).toHaveClass(/active/);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('.turn')).not.toHaveClass(/active/);
    } else {
      await page.keyboard.press('m');
      await expect(page.locator('.dp-mode')).toContainText('MANUEL');
    }
    await backToMenu(page);
    for (const [label, selector, name] of [
      ['Kaptanın Kabini', '.cb-hud', 'cabin'],
      ['Yamukluk Avı', '.cb-hud', 'hunt'],
      ['TikTak Macerası', '.tk-hud', 'tiktak'],
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.locator(selector)).toBeVisible();
      await expect(page.locator('.veil')).toBeHidden();
      if (name === 'tiktak') await page.getByRole('button', { name: 'Kontağı çevir', exact: true }).click();
      await shot(page, `${width}x${height}-${name}`);
      await backToMenu(page);
      await expect(page.locator(selector)).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('ilk dokunuş, ses ayarları, duraklatma ve kalıcı ayarlar', async ({ page }) => {
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    const contexts: AudioContext[] = [];
    (window as any).__audioContexts = contexts;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) { super(options); contexts.push(this); }
    };
  });
  await ready(page);
  expect(await page.evaluate(() => (window as any).__audioContexts.length)).toBe(0);
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__audioContexts.map((c: AudioContext) => c.state))).toEqual(['running']);
  await page.getByLabel('Müzik sesi', { exact: true }).focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.getByLabel('Efekt sesi', { exact: true }).focus();
  await page.keyboard.press('Home');
  await page.getByRole('button', { name: 'Düşük', exact: true }).click();
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click();
  await expect(page.getByLabel('Müzik sesi', { exact: true })).toHaveValue('0.25');
  await expect(page.getByLabel('Efekt sesi', { exact: true })).toHaveValue('0');
  await expect(page.getByRole('button', { name: 'Düşük', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Geri', exact: true }).click();
  await expect(page.locator('.sheet')).toBeHidden();
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
  await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__audioContexts[0].state)).toBe('suspended');
  await page.getByRole('button', { name: 'Devam et', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__audioContexts[0].state)).toBe('running');
});

test('gerçek DP sonucu: XP, başarı, istatistik ve yeniden yükleme', async ({ page }) => {
  // Mevcut DEV kancası yalnızca süreyi kısaltır; sonuç/ödül/kayıt gerçek oyun kodundan gelir.
  await page.goto('http://127.0.0.1:5173/captain-yamuk/');
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await openDPFromCabin(page);
  await page.evaluate(() => { (window as any).__dp.scene.shiftTime = 239.9; });
  await expect(page.getByRole('heading', { name: 'Vardiya Tamamlandı', exact: true })).toBeVisible();
  const save = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  expect(save.stats.dpCompleted).toBe(1);
  expect(save.stats.dpShifts).toBe(1);
  expect(save.progress.xp).toBeGreaterThan(0);
  expect(save.achievements.straightAtLast.unlockedAt).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Köprüüstüne dön', exact: true }).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'bridge');
  await backToMenu(page);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Başarılar', exact: true }).click();
  await expect(page.locator('.ach-card.on').filter({ hasText: 'Gemiyi Sonunda Düz Tuttun' })).toHaveCount(1);
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  expect(after.progress.xp).toBe(save.progress.xp);
  expect(after.achievements).toEqual(save.achievements);
  await page.getByRole('button', { name: 'Geri', exact: true }).click();
  await expect(page.locator('.sheet')).toBeHidden();
  await page.getByRole('button', { name: 'İstatistikler', exact: true }).click();
  await expect(page.locator('.stat').filter({ hasText: /^1Tamamlanan$/ }).locator('b')).toHaveText('1');
  await shot(page, 'saved-real-stats');
});

test('Pages alt dizini, manifest, service worker ve çevrimdışı sahneler', async ({ page, context }) => {
  await ready(page);
  const info = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const manifest = await fetch(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href).then((r) => r.json());
    // Her ikon gerçekten bildirilen boyutta bir PNG.
    const real = await Promise.all(manifest.icons.map(async (i: { src: string; sizes: string }) => {
      const blob = await fetch(new URL(i.src, new URL('manifest.webmanifest', location.href))).then((r) => { if (!r.ok) throw Error('icon'); return r.blob(); });
      const bmp = await createImageBitmap(blob);
      return `${bmp.width}x${bmp.height}` === i.sizes;
    }));
    const apple = await Promise.all([...document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]')].map((l) => fetch(l.href).then((r) => r.ok && l.href.includes('/captain-yamuk/'))));
    return { scope: reg.scope, manifest, real, apple, scripts: [...document.scripts].map((s) => s.src).filter(Boolean), caches: await caches.keys() };
  });
  expect(info.scope).toContain('/captain-yamuk/');
  expect(info.manifest.start_url).toBe('./');
  expect(info.manifest.orientation).toBe('landscape');
  expect(info.real.every(Boolean)).toBe(true);
  expect(info.manifest.icons.filter((i: any) => i.purpose === 'maskable').map((i: any) => i.sizes)).toEqual(['192x192', '512x512']);
  expect(info.manifest.icons.map((i: any) => i.sizes)).toEqual(expect.arrayContaining(['48x48', '96x96', '144x144', '192x192', '512x512']));
  expect(info.apple.length).toBeGreaterThanOrEqual(4);
  expect(info.apple.every(Boolean)).toBe(true);
  expect(info.scripts.every((s) => s.includes('/captain-yamuk/'))).toBeTruthy();
  expect(info.caches.some((s) => s.startsWith('captain-yamuk-'))).toBeTruthy();
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  for (const label of ['Vardiyaya Başla', 'Kaptanın Kabini', 'Yamukluk Avı', 'TikTak Macerası']) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Duraklat', exact: true })).toBeVisible();
    await expect(page.locator('.veil')).toBeHidden();
    if (label === 'TikTak Macerası') await page.getByRole('button', { name: 'Kontağı çevir', exact: true }).click();
    if (label === 'Vardiyaya Başla') await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
    await backToMenu(page);
  }
  await context.setOffline(false);
});

test('bozuk kayıt ve storage erişim engeli güvenli açılır', async ({ browser }) => {
  for (const blocked of [false, true]) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(({ blocked, key }) => {
      if (blocked) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
      else localStorage.setItem(key, '{broken');
    }, { blocked, key });
    await ready(page);
    await page.getByRole('button', { name: 'Ayarlar', exact: true }).click();
    if (blocked) await expect(page.getByText(/ilerleme kaydedilmeyecek/)).toBeVisible();
    await context.close();
  }
});
