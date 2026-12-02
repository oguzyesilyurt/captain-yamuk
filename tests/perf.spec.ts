import { test, expect, type Page } from '@playwright/test';

/**
 * Performans bütçesi: renderer.info (gölge + ana geçiş toplamı) ile her sahnede
 * draw call ve üçgen sayısı ölçülür. Yazılımsal GPU'da FPS anlamsız olduğundan
 * bütçe, orta segment telefonda 50+ FPS hedefine göre konmuş iş yükü sınırlarıdır.
 */
const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const BUDGET = {
  high: { tiktak: [160, 1_000_000], dp: [100, 400_000], room: [360, 300_000] },
  low: { tiktak: [110, 450_000], dp: [70, 200_000], room: [240, 160_000] },
} as const;

async function stats(page: Page) {
  // bir sonraki saniye örneğini bekle
  const before = await page.evaluate(() => (window as any).__engine.stats.fps);
  await page.waitForTimeout(2200);
  void before;
  return page.evaluate(() => ({ ...(window as any).__engine.stats }));
}

for (const q of ['high', 'low'] as const) {
  test(`performans bütçesi (${q}): oda, DP ve TikTuk`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
    await page.goto(BASE);
    await expect(page.locator('#splash')).toHaveCount(0);
    await page.evaluate(async (q) => {
      const { Save } = await import('/captain-yamuk/src/core/save.ts' as string);
      Save.update((d: any) => { d.settings.quality = q; });
      const { resolveQuality } = await import('/captain-yamuk/src/core/quality.ts' as string);
      (window as any).__engine.applyQuality(resolveQuality(q));
    }, q);
    const b = BUDGET[q];
    const report: Record<string, unknown> = {};
    await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
    await expect(page.locator('.veil')).toBeHidden();
    for (const room of ['cabin', 'corridor', 'bridge', 'mess', 'deck']) {
      await page.evaluate((r) => { const s = (window as any).__hunt.scene; if (s.area.id !== r) s.enter(r, null); }, room);
      const s = await stats(page);
      report[room] = [s.drawCalls, s.triangles];
      expect(s.drawCalls, room).toBeLessThanOrEqual(b.room[0]);
      expect(s.triangles, room).toBeLessThanOrEqual(b.room[1]);
    }
    await page.evaluate(() => { const s = (window as any).__hunt.scene; s.enter('bridge', null); s.pos.set(.85, -1.4); s.vel.set(0, 0); });
    await page.locator('.cb-act', { hasText: 'DP' }).click();
    await page.getByRole('button', { name: 'Vardiyayı başlat', exact: true }).click();
    await expect(page.locator('.veil')).toBeHidden();
    let s = await stats(page);
    report.dp = [s.drawCalls, s.triangles];
    expect(s.drawCalls).toBeLessThanOrEqual(b.dp[0]);
    expect(s.triangles).toBeLessThanOrEqual(b.dp[1]);
    await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
    await page.getByRole('button', { name: 'Ana menüye dön', exact: true }).click();
    await expect(page.locator('.veil')).toBeHidden();
    await page.locator('[data-id=tiktak]').click();
    await page.locator('.tk-brief .btn.primary').click();
    s = await stats(page);
    report.tiktak = [s.drawCalls, s.triangles];
    expect(s.drawCalls).toBeLessThanOrEqual(b.tiktak[0]);
    expect(s.triangles).toBeLessThanOrEqual(b.tiktak[1]);
    // Yüksek kalite: dinamik çözünürlük netliği %90'ın altına indirmez.
    if (q === 'high') expect(s.pixelRatio).toBeGreaterThanOrEqual(2 * 0.9 - 1e-6);
    // LOD: uzak ağaç hücreleri sade geometride, çok uzaktakiler gizli.
    const lod = await page.evaluate(() => (window as any).__tk.world.scenery.lods.map((l: any) => ({ ...l.counts })));
    expect(lod.some((c: any) => c.lo > 0)).toBe(true);
    test.info().annotations.push({ type: 'ölçüm', description: JSON.stringify(report) });
    console.log(q, JSON.stringify(report));
  });
}
