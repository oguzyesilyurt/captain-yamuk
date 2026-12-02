import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openDPFromCabin } from './helpers';

for (const failed of [false, true]) test(`köprüüstü DP akışı: ${failed ? 'başarısız' : 'tamamlanan'}`, async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://127.0.0.1:5173/captain-yamuk/');
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=shift]').click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
  await expect(page.locator('.dp-hud')).toHaveCount(0);
  await page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    Object.assign(s.state.get('cabin/painting'), { crooked: false, deg: 0, shown: 0, timer: -1 });
  });
  await openDPFromCabin(page);
  await page.evaluate((failed) => {
    const s = (window as any).__dp.scene;
    if (failed) { s.sim.x = 100; s.farTime = 3; }
    else s.shiftTime = 239.9;
  }, failed);
  await expect(page.getByRole('heading', { name: failed ? 'Vardiya Erken Bitti' : 'Vardiya Tamamlandı', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Köprüüstüne dön', exact: true }).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'bridge');
  await expect(page.locator('.veil')).toBeHidden();
  await expect(page.locator('.dp-hud')).toHaveCount(0);
  const audit = await page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    const names: string[] = [];
    s.room.group.traverse((o: any) => { if (o.name) names.push(o.name); });
    return { dp: names.filter(n => n === 'dp-monitor').length,
      radars: names.filter(n => n === 'radar-monitor').length,
      chart: names.includes('navigation-chart'), radio: names.includes('vhf-display'),
      straight: !s.state.get('cabin/painting').crooked,
      console: s.interactables().some((it: any) => it.id === 'dp-console') };
  });
  expect(audit).toEqual({ dp: 2, radars: 2, chart: true, radio: true, straight: true, console: true });
  await mkdir('artifacts/bridge', { recursive: true });
  if (!failed) {
    await page.evaluate(() => { const s = (window as any).__hunt.scene; s.az = Math.PI/2; s.pos.set(.9,.3); s.zoom = 1.2; });
    for (const [width,height] of [[844,390],[932,430],[1366,768],[1920,1080]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(200);
      await page.screenshot({ path: `artifacts/bridge/${width}x${height}.png` });
    }
  }
  expect(errors).toEqual([]);
});
