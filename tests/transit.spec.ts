import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const tr = (page: Page, fn: string) => page.evaluate(`(() => { const s = window.__transit.scene; return (${fn}); })()`);

async function toTransit(page: Page, viewport = { width: 1366, height: 768 }) {
  await page.addInitScript(() => ((window as any).__noPatrol = true));
  await page.setViewportSize(viewport);
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
  // köprüüstü dümen noktası
  await page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    s.enter('bridge', null);
    const h = s.interactables().find((i: any) => i.id === 'helm');
    s.pos.set(h.x, h.z);
    s.vel.set(0, 0);
  });
  await expect(page.locator('.cb-act')).toContainText('Seyir: gemiyi sür');
  await page.locator('.cb-act').click();
  await expect(page.locator('.tr-hud')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.veil')).toBeHidden();
}

test('transit: gaz kolu kalıcı, dümen ortaya döner, klavye; hedef oku ve sürat', async ({ page }) => {
  test.setTimeout(90_000);
  await toTransit(page);
  await tr(page, 's.eventAt = Infinity');
  const lever = page.locator('.tr-lever-track');
  const lb = (await lever.boundingBox())!;
  // gaz kolunu en üste it ve bırak: yerinde kalır
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height * 0.7);
  await page.mouse.down();
  await page.mouse.move(lb.x + lb.width / 2, lb.y + 4, { steps: 4 });
  await page.mouse.up();
  expect(await tr(page, 's.throttle')).toBeGreaterThan(0.9);
  await page.waitForTimeout(400);
  expect(await tr(page, 's.throttle')).toBeGreaterThan(0.9);
  await expect.poll(() => tr(page, 's.speed'), { timeout: 10_000 }).toBeGreaterThan(0.3);
  await expect(page.locator('.tr-card')).toContainText('kn');
  // dümen sağa, bırakınca ortaya döner
  const wheel = page.locator('.tr-wheel-track');
  const wb = (await wheel.boundingBox())!;
  await page.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
  await page.mouse.down();
  await page.mouse.move(wb.x + wb.width - 4, wb.y + wb.height / 2, { steps: 3 });
  expect(await tr(page, 's.rudderInput')).toBeGreaterThan(0.8);
  await page.mouse.up();
  expect(await tr(page, 's.rudderInput')).toBe(0);
  // klavye: S gazı azaltır
  const th0 = (await tr(page, 's.throttle')) as number;
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyS');
  expect(await tr(page, 's.throttle')).toBeLessThan(th0);
  // trafik LOD: sayılar toplamı tekne sayısı
  const counts = (await tr(page, '({ ...s.traffic.counts, n: s.traffic.vessels.length })')) as any;
  expect(counts.hi + counts.lo + counts.hidden).toBe(counts.n);
  expect(counts.n).toBeGreaterThanOrEqual(4);
});

test('transit: çalışma noktasında yavaşla → DP’ye geç (sürüklenmesiz)', async ({ page }) => {
  test.setTimeout(90_000);
  await toTransit(page);
  await tr(page, 's.eventAt = Infinity');
  await expect(page.locator('.tr-dp')).toBeHidden();
  await tr(page, '(s.x = s.target.x - 20, s.z = s.target.z, s.speed = 0, s.throttle = 0)');
  await expect(page.locator('.tr-dp')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.tr-hud')).toHaveAttribute('data-arrived', 'true');
  await mkdir('test-results/shots', { recursive: true });
  await page.screenshot({ path: 'test-results/shots/transit-arrived.png' });
  await page.locator('.tr-dp').click();
  await expect(page.locator('.dp-hud')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => (window as any).__dp.scene.drift)).toBeNull();
});

test('yanan tekne: mayday, yardım, söndürme ödülü ve Kuzenler mesajı', async ({ page }) => {
  test.setTimeout(90_000);
  await toTransit(page, { width: 844, height: 390 });
  const xp0 = await page.evaluate(() => (window as any).__save.get().progress.xp);
  await tr(page, 's.eventAt = 0');
  await expect(page.locator('.tr-radio')).toContainText('MAYDAY');
  await expect.poll(() => tr(page, 's.fire.alive'), { timeout: 5000 }).toBeGreaterThan(3);
  await mkdir('test-results/shots', { recursive: true });
  await page.screenshot({ path: 'test-results/shots/transit-mayday.png' });
  await page.getByRole('button', { name: /Yardıma git/ }).click();
  expect(await tr(page, 's.event.state')).toBe('going');
  // tekneye yaklaş ve dur
  await tr(page, '(s.x = s.event.vessel.x - 90, s.z = s.event.vessel.z, s.speed = 0, s.throttle = 0)');
  await expect.poll(() => tr(page, 's.event.state'), { timeout: 5000 }).toBe('rescuing');
  await expect.poll(() => tr(page, 's.water.alive'), { timeout: 5000 }).toBeGreaterThan(3);
  await page.screenshot({ path: 'test-results/shots/transit-rescue.png' });
  await tr(page, 's.event.hold = 7.9');
  await expect.poll(() => tr(page, 's.event.state'), { timeout: 5000 }).toBe('done');
  await expect(page.locator('.tr-radio')).toContainText('Sağ olun');
  const after = await page.evaluate(() => { const d = (window as any).__save.get(); return { xp: d.progress.xp, rescues: d.stats.rescues, chat: d.chat.at(-1) }; });
  expect(after.xp).toBeGreaterThanOrEqual(xp0 + 40);
  expect(after.rescues).toBe(1);
  expect(after.chat).toBeTruthy();
});
