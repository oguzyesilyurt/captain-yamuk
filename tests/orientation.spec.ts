import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';

/** Tam ekran ve yön kilidi çağrılarını kaydeden sahte API'ler. */
const spy = () => {
  const calls: string[] = [];
  (window as any).__calls = calls;
  Element.prototype.requestFullscreen = function () { calls.push('fullscreen'); return Promise.resolve(); };
  Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
  const o = screen.orientation as any;
  o.lock = (k: string) => { calls.push(`lock:${k}`); return Promise.resolve(); };
};

test('Android: dikeyde oyun durur, dokununca tam ekran + yatay kilit istenir, yan çevirince devam', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.addInitScript(spy);
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).tap();
  // Buton dokunuşu jestiyle istek gitti.
  await expect.poll(() => page.evaluate(() => (window as any).__calls)).toEqual(['fullscreen', 'lock:landscape']);
  const rot = page.locator('.rotate');
  await expect(rot).toBeVisible();
  await expect(rot).toContainText('Dokun: tam ekran');
  expect(await page.evaluate(() => (window as any).__engine.isPaused)).toBe(true);
  // Katman tüm ekranı kaplar: alttaki oyuna dokunulamaz.
  await expect(page.locator('.veil')).toBeHidden();
  const hit = await page.evaluate(() => { const e = document.elementFromPoint(195, 700); return e?.closest('.rotate') ? 'rotate' : `${e?.tagName}.${e?.className}`; });
  expect(hit).toBe('rotate');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(rot).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).__engine.isPaused)).toBe(false);
  await context.close();
});

test('iOS: API yok; dikeyde tam ekran "telefonu yan çevir" katmanı', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IOS_UA });
  const page = await context.newPage();
  await page.addInitScript(spy);
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).tap();
  const rot = page.locator('.rotate');
  await expect(rot).toBeVisible();
  await expect(rot).toContainText('Telefonu yan çevir');
  await expect(rot).not.toContainText('Dokun');
  const box = (await rot.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(390);
  expect(box.height).toBeGreaterThanOrEqual(844);
  expect(await page.evaluate(() => (window as any).__calls)).toEqual([]);
  await context.close();
});
