import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

test('bağlantılı gemi: kapılar, merdiven, çarpışma ve nesne durumu', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:5173/captain-yamuk/');
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=cabin]').click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
  await mkdir('artifacts/ship-map', { recursive: true });
  const hook = () => page.evaluate(() => (window as any).__cabin.scene.area.id);
  const visit = async (to: string) => {
    const from = await hook();
    const label = await page.evaluate((to) => {
      const s = (window as any).__cabin.scene;
      const d = s.area.doors.find((d: any) => d.to === to);
      if (!d) throw new Error(`Eksik bağlantı: ${s.area.id} → ${to}`);
      s.pos.set(d.x, d.z); s.vel.set(0, 0);
      return d.label as string;
    }, to);
    await expect(page.locator('.cb-act')).toContainText(label);
    await expect(page.locator('.cb-act')).toBeVisible();
    await expect(page.locator('.cb-act')).toBeEnabled();
    await page.keyboard.press('KeyE');
    await expect.poll(() => page.evaluate(() => (window as any).__cabin.scene.switching)).toBe(true);
    // geçiş perdesi inmeden önce aynı odada kapı açılır (yük altında kare aralığı uzayabilir)
    await expect.poll(() => page.evaluate(() => {
      let opened = false;
      (window as any).__cabin.scene.room.group.traverse((o: any) => { if (o.name === 'interactive-door' && o.rotation.y > .1) opened = true; });
      return opened;
    }), { intervals: [25], timeout: 1500 }).toBe(true);
    expect(await hook()).toBe(from);
    await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', to);
    await page.screenshot({ path: `artifacts/ship-map/${to}.png` });
  };
  // Bir odadan çıkıp geri dönmek düzeltme durumunu sıfırlamamalı.
  await page.evaluate(() => {
    const s = (window as any).__cabin.scene;
    const st = s.state.get('cabin/painting');
    st.deg = st.shown = 0; st.crooked = false; st.timer = -1;
  });
  await visit('corridor');
  await visit('stairs');
  // Gerçek WASD ile alt basamaktan üst sahanlığa çık.
  await page.evaluate(() => {
    const s = (window as any).__cabin.scene;
    s.pos.set(0, 1.8); s.az = Math.PI / 2;
  });
  await page.keyboard.down('KeyW');
  // sakin yürüme hızı (1,25 m/s): sahanlığa varana dek yürü
  await expect.poll(() => page.evaluate(() => (window as any).__cabin.captain.group.position.y), { timeout: 8000 }).toBeCloseTo(1.2);
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: 'artifacts/ship-map/stairs-top.png' });
  await visit('bridge'); await visit('stairs'); await visit('deck');
  // Açık güvertenin kenarını koşarak geçemez.
  await page.evaluate(() => {
    const s = (window as any).__cabin.scene;
    s.pos.set(0, -3); s.az = Math.PI / 2;
  });
  await page.keyboard.down('Shift'); await page.keyboard.down('KeyW');
  await page.waitForTimeout(800);
  await page.keyboard.up('KeyW'); await page.keyboard.up('Shift');
  expect(await page.evaluate(() => (window as any).__cabin.scene.pos.y)).toBeGreaterThanOrEqual(-3.23);
  await visit('stairs'); await visit('corridor');
  await visit('mess'); await visit('corridor'); await visit('lounge'); await visit('corridor'); await visit('cabin');
  expect(await page.evaluate(() => (window as any).__cabin.scene.state.get('cabin/painting').crooked)).toBe(false);
  expect(await page.evaluate(() => [...(window as any).__cabin.scene.visited])).toHaveLength(7);
  // Kapı deliği ve gizlenen kesit duvarları da fiziksel sınırı kaldırmaz.
  const collisions = await page.evaluate(() => {
    const s = (window as any).__cabin.scene;
    s.pos.set(0, -100); s.collide(); const north = s.pos.y;
    s.pos.set(100, 0); s.collide(); const east = s.pos.x;
    const c = s.room.colliders.find((c: any) => c.kind === 'box');
    s.pos.set((c.x0+c.x1)/2, (c.z0+c.z1)/2); s.collide();
    return { north, east, w: s.room.w, d: s.room.d,
      outside: s.pos.x <= c.x0-.269 || s.pos.x >= c.x1+.269 || s.pos.y <= c.z0-.269 || s.pos.y >= c.z1+.269 };
  });
  expect(collisions.north).toBeGreaterThanOrEqual(-collisions.d+.269);
  expect(collisions.east).toBeLessThanOrEqual(collisions.w-.269);
  expect(collisions.outside).toBe(true);
  expect(errors).toEqual([]);
});
