import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const scene = (page: Page) => page.evaluate(() => {
  const s = (window as any).__hunt.scene;
  return { phoneW: s.captain.phoneWeight, x: s.pos.x, z: s.pos.y, open: s.phone.isOpen };
});

test('telefon: Kuzenler sohbeti, hızlı cevap, akış beğenisi, galeri ve telefona bakma animasyonu', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).tap();
  await expect(page.locator('.veil')).toBeHidden();
  await page.waitForFunction(() => (window as any).__cousins);

  // Gemide gezerken kuzen yazar: önizleme + okunmamış rozeti.
  await page.evaluate(() => { (window as any).__hunt.scene.chatIn = 0; });
  await expect(page.locator('.ph-peek')).toBeVisible();
  await expect(page.locator('.ph-badge')).toHaveText('1');

  await page.locator('.ph-btn').tap();
  await expect(page.locator('.ph-ov')).toBeVisible();
  await expect.poll(async () => (await scene(page)).phoneW).toBeGreaterThan(0.9);
  // Telefondayken joystick gizli, kaptan yürümez.
  await expect(page.locator('.cb-hud .joy')).toBeHidden();
  const before = await scene(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyW');
  const after = await scene(page);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.01);
  // Sohbet geçmişi ve okundu.
  await expect(page.locator('.ph-msg')).toHaveCount(1);
  await expect(page.locator('.ph-badge')).toBeHidden();

  // Hızlı cevap: kaptan yazar, bir kuzen karşılık verir; geçmişe kaydolur.
  await page.getByRole('button', { name: 'Gemi dümdüz!' }).tap();
  await expect(page.locator('.ph-msg.me')).toHaveText(/Gemi dümdüz!/);
  await expect(page.locator('.ph-msg')).toHaveCount(3, { timeout: 4000 });
  const chat = await page.evaluate(() => (window as any).__save.get().chat.map((c: any) => c.from));
  expect(chat.slice(-2)[0]).toBe('Kaptan');
  await mkdir('artifacts/phone', { recursive: true });
  await page.screenshot({ path: 'artifacts/phone/chat.png' });

  // Akış: beğeni gerçek ve kalıcı.
  await page.getByRole('tab', { name: 'Lodos' }).tap();
  const like = page.getByRole('button', { name: 'Liman Kedisi gönderisini beğen' });
  await expect(like).toHaveText('♥412');
  await like.tap();
  await expect(like).toHaveText('♥413');
  await expect.poll(() => page.evaluate(() => (window as any).__save.get().meta.feedLikes)).toEqual(['f1']);
  await page.screenshot({ path: 'artifacts/phone/feed.png' });

  // Galeri: fotoğraf büyür, geri dönülür.
  await page.getByRole('tab', { name: 'Galeri' }).tap();
  await expect(page.locator('.ph-shot')).toHaveCount(8);
  await page.locator('.ph-shot').first().tap();
  await expect(page.locator('.ph-view figcaption')).toContainText('Gün batımı');
  await page.screenshot({ path: 'artifacts/phone/gallery.png' });
  await page.getByRole('button', { name: '‹ Galeri' }).tap();
  await expect(page.locator('.ph-shot')).toHaveCount(8);

  // Kapat: kaptan telefonu indirir, kontroller geri gelir.
  await page.getByRole('button', { name: 'Telefonu kapat' }).tap();
  await expect(page.locator('.ph-ov')).toBeHidden();
  await expect(page.locator('.cb-hud .joy')).toBeVisible();
  await expect.poll(async () => (await scene(page)).phoneW).toBeLessThan(0.05);
  expect(errors).toEqual([]);
  await context.close();
});

test('masaüstü: P telefonu açar, Esc duraklatmadan kapatır', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
  await page.keyboard.press('KeyP');
  await expect(page.locator('.ph-ov')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.ph-ov')).toBeHidden();
  await expect(page.getByText('Duraklatıldı')).toBeHidden();
});
