import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openDPFromCabin } from './helpers';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const move = (page: Page) => page.evaluate(() => {
  const c = (window as any).__dp.scene.controls;
  c.update(0.016);
  return { x: c.move.x, y: c.move.y, turn: c.turn, touching: c.touching };
});
async function center(page: Page, label: string) {
  const b = (await page.getByLabel(label, { exact: true }).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number; id: number }[]) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
}

test('DP joystick ve dümen: bırakma, kaçan pointerup, duraklatma, eğitim', async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await openDPFromCabin(page);
  const cdp = await context.newCDPSession(page);

  // İlk vardiya: iki ipucu görünür.
  await expect(page.locator('.dp-tip.tip-move')).toBeVisible();
  await expect(page.locator('.dp-tip.tip-turn')).toBeVisible();
  await mkdir('artifacts/controls', { recursive: true });
  await page.screenshot({ path: 'artifacts/controls/dp-tips.png' });

  // 1) Gerçek dokunma: sağa sürükle → bırak → sıfır.
  const joy = await center(page, 'Konum joystick');
  await touch(cdp, 'touchStart', [{ ...joy, id: 1 }]);
  await touch(cdp, 'touchMove', [{ x: joy.x + 60, y: joy.y, id: 1 }]);
  expect((await move(page)).x).toBeGreaterThan(0.5);
  await expect(page.locator('.dp-tip.tip-move')).toHaveCount(0);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => (await move(page)).x).toBe(0);

  // 2) Kaçan pointerup: sentetik basış hiç bitmez; yeni gerçek dokunuş devralır ve bırakınca sıfırlanır.
  await page.evaluate(({ x, y }) => {
    const el = document.querySelector('[aria-label="Konum joystick"]')!;
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 99, clientX: x + 60, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: true }));
  }, joy);
  expect((await move(page)).x).toBeGreaterThan(0.5);
  await touch(cdp, 'touchStart', [{ x: joy.x - 60, y: joy.y, id: 2 }]);
  expect((await move(page)).x).toBeLessThan(-0.5);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => (await move(page)).x).toBe(0);

  // 3) Basılıyken duraklatma: kontrol bırakılır, devam edince gemi kaymaz.
  await page.evaluate(({ x, y }) => {
    document.querySelector('[aria-label="Konum joystick"]')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 98, clientX: x + 60, clientY: y, bubbles: true, pointerType: 'touch' }));
  }, joy);
  await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
  await page.getByRole('button', { name: 'Devam et', exact: true }).click();
  expect(await move(page)).toMatchObject({ x: 0, y: 0, touching: false });

  // 4) Pencere odağını kaybetme (bildirim, uygulama değiştirme) de bırakır.
  const turn = await center(page, 'Heading kontrolü');
  await page.evaluate(({ x, y }) => {
    document.querySelector('[aria-label="Heading kontrolü"]')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 97, clientX: x + 70, clientY: y, bubbles: true, pointerType: 'touch' }));
  }, turn);
  expect(Math.abs((await move(page)).turn)).toBeGreaterThan(0.3);
  await expect(page.locator('.dp-tip.tip-turn')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect((await move(page)).turn).toBe(0);

  // Eğitim kaydedildi: bir sonraki vardiyada ipucu çıkmaz.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('captain-yamuk:save')!).meta.dpTutorial)).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
});

test('butonlar pointerdown anında tepki verir, hayalet click çift işlem yapmaz', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
  await expect(page.locator('.veil')).toBeHidden();
  const cdp = await context.newCDPSession(page);
  const pause = await center(page, 'Duraklat');
  // Parmak henüz kalkmadan duraklatma açılır.
  await touch(cdp, 'touchStart', [{ ...pause, id: 1 }]);
  await expect(page.locator('.overlay:not(.sheet):not(.rotate)').filter({ hasText: 'Duraklatıldı' })).toBeVisible();
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(300);
  // Parmak kalkınca oluşan click alttaki yeni düğmeyi tetiklememeli.
  await expect(page.getByText('Duraklatıldı')).toBeVisible();
  await expect(page.locator('.sheet')).toBeHidden();
  // Basılı durum sınıfı bırakınca kalkar.
  await expect(page.locator('.pressed')).toHaveCount(0);
  await context.close();
});
