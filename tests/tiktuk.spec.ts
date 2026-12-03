import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';

async function startTikTuk(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'TikTuk Macerası', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Kontağı çevir' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.veil')).toBeHidden();
}

/** Aracı güzergâhta s metresine ışınla ve ilerlemeyi oraya ayarla. */
const teleport = (page: Page, offset: number) =>
  page.evaluate((offset) => {
    const sc = (window as any).__tk.scene;
    const t = sc.world.track;
    const s = sc.sAt('uturn') + offset;
    const i = Math.round(s / t.step) % t.n;
    sc.phys.x = t.x[i];
    sc.phys.z = t.z[i];
    sc.phys.h = Math.atan2(t.tz[i], t.tx[i]);
    sc.phys.v = 6; // sınıra doğru yuvarlanarak gelsin (taşa 1 m)
    sc.hint = i;
    sc.lastS = s;
    sc.total = s;
    // önceki kilometre taşları geçildi (gişe vb. bu testte önemli değil)
    for (const m of sc.milestones) if (m.s < s) m.done = true;
  }, offset);

test('TikTuk: ad, eve yolculuk, hizmet alanı sınırı, sinirli kaptan ve “eve 300 m kala” özeti', async ({ page }) => {
  test.setTimeout(120_000);
  await startTikTuk(page, { width: 1366, height: 768 });
  await expect(page.locator('.tk-brief')).toContainText('TikTuk');
  await expect(page.locator('.tk-brief')).toContainText('Ev, köprünün karşı yakasında');
  await expect(page.locator('body')).not.toContainText('TikTak');
  await page.getByRole('button', { name: 'Kontağı çevir' }).click();
  // haritada hizmet alanı + ev
  await expect(page.locator('.tk-map canvas')).toBeVisible();
  await expect(page.locator('.tk-map-home')).toBeVisible();
  await expect(page.locator('.tk-mock')).toContainText('KUZENLERİN');
  const world = await page.evaluate(() => {
    const g = (window as any).__tk.world.group;
    return ['service-zone', 'captain-home', 'home-pin', 'zone-sign', 'zone-curtain'].map((n) => !!g.getObjectByName(n));
  });
  expect(world).toEqual([true, true, true, true, true]);

  // dönüş noktasına 20 m kala: sınır olayı tetiklenir
  await teleport(page, -13);
  await expect(page.locator('.tk-zone')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.tk-zone')).toContainText('Hizmet alanı dışındasınız');
  await expect(page.locator('.tk-zone')).toContainText('park edilemez');
  await expect.poll(() => page.evaluate(() => (window as any).__tk.scene.zone?.phase), { timeout: 8000 }).toBe('rant');
  // araç durdu, kaptan indi ve sinirleniyor
  const st = await page.evaluate(() => {
    const sc = (window as any).__tk.scene;
    return { v: sc.phys.v, cap: !!sc.scene.getObjectByName('angry-captain'), action: sc.angry?.currentAction, controls: sc.controls.enabled, home: sc.homeLeft };
  });
  expect(Math.abs(st.v)).toBeLessThan(0.5);
  expect(st.cap).toBe(true);
  expect(st.action).toBe('angry');
  expect(st.controls).toBe(false);
  expect(st.home).toBeGreaterThan(270);
  expect(st.home).toBeLessThan(330);
  await expect(page.locator('.tk-family .tk-msg').first()).toBeVisible();
  await expect(page.locator('.tk-rant')).toContainText('Kaptan', { timeout: 8000 });
  await mkdir('test-results/shots', { recursive: true });
  await page.screenshot({ path: 'test-results/shots/tiktuk-zone.png' });
  // itiraz → kabul → havalimanına dönüş
  await page.getByRole('button', { name: /Ama evim şurada/ }).click();
  await expect(page.locator('.tk-zone')).toContainText('hizmet alanımızın dışında');
  await page.getByRole('button', { name: /Havalimanına dön/ }).click();
  await expect(page.locator('.tk-zone')).toHaveCount(0);
  const after = await page.evaluate(() => {
    const sc = (window as any).__tk.scene;
    return { zone: sc.zone, done: sc.zoneDone, controls: sc.controls.enabled, cap: !!sc.scene.getObjectByName('angry-captain'), obj: sc.objective };
  });
  expect(after).toMatchObject({ zone: null, done: true, controls: true, cap: false });
  expect(after.obj).toContain('Havalimanına dön');

  // iade → rapor
  await page.evaluate(() => (window as any).__tk.scene.finish());
  await expect(page.locator('.tk-summary')).toHaveText(/Eve (290|300|310) metre kala geri döndün\./);
  await expect(page.locator('.tk-report')).toContainText('Asrın Ulaşım Planlamacısı');
  await expect(page.locator('.tk-report')).toContainText('Eve 300 metre kala “hizmet alanı dışı” dendi');
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => (window as any).__tk.scene.phys.v)).toBe(0);
  await page.screenshot({ path: 'test-results/shots/tiktuk-report.png' });
});

test('TikTuk mobil: sınır uyarısı, Kuzenler ve replik çakışmıyor', async ({ page }) => {
  test.setTimeout(120_000);
  await startTikTuk(page, { width: 844, height: 390 });
  await page.getByRole('button', { name: 'Kontağı çevir' }).click();
  await expect(page.locator('.tk-map')).toBeVisible();
  // harita kart içinde, direksiyonun üstünde kalır
  const mapBox = (await page.locator('.tk-map').boundingBox())!;
  const steer = await page.locator('.tk-steer').boundingBox();
  if (steer) expect(mapBox.y + mapBox.height).toBeLessThan(steer.y);
  await teleport(page, -13);
  await expect.poll(() => page.evaluate(() => (window as any).__tk.scene.zone?.phase), { timeout: 8000 }).toBe('rant');
  await page.evaluate(() => { const sc = (window as any).__tk.scene; sc.zone.next = 0; });
  await expect(page.locator('.tk-rant')).toBeVisible();
  await page.waitForTimeout(1200); // giriş + sallanma animasyonu bitsin
  const boxes = await page.evaluate(() => {
    const r = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; };
    return { zone: r('.tk-zone'), rant: r('.tk-rant'), fam: r('.tk-family'), pause: r('button[aria-label="Duraklat"]') };
  });
  const overlap = (a: any, b: any) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  expect(boxes.zone).toBeTruthy();
  expect(overlap(boxes.zone, boxes.rant)).toBeFalsy();
  expect(overlap(boxes.zone, boxes.fam)).toBeFalsy();
  expect(overlap(boxes.zone, boxes.pause)).toBeFalsy();
  // butonlar dokunmaya yeterli büyük
  for (const b of await page.locator('.tk-zone .btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await mkdir('test-results/shots', { recursive: true });
  await page.screenshot({ path: 'test-results/shots/tiktuk-zone-mobile.png' });
});
