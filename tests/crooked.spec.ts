import { test, expect, type Page } from '@playwright/test';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const ROOMS = ['cabin', 'corridor', 'stairs', 'bridge', 'mess', 'lounge', 'deck'];

/** Bütün odaları gezer; oda başına yamuk anahtarları ve açılar. */
const survey = (page: Page) => page.evaluate((rooms) => {
  const s = (window as any).__hunt.scene;
  const out: Record<string, { keys: string[]; degs: number[]; items: number }> = {};
  for (const r of rooms) {
    s.enter(r, null);
    const items = s.area.items.map((i: any) => [i.key, s.state.get(i.key)]);
    out[r] = { keys: items.filter(([, st]: any) => st.crooked).map(([k]: any) => k), degs: items.filter(([, st]: any) => st.crooked).map(([, st]: any) => st.deg), items: items.length };
  }
  s.enter('cabin', null);
  return out;
}, ROOMS);

async function start(page: Page) {
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
}

test('yamukluk dengesi: oda başına 2-4 yamuk, en fazla 10°, her vardiyada farklı, devamda aynı', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  const a = await survey(page);
  for (const [room, r] of Object.entries(a)) {
    expect(r.keys.length, room).toBeGreaterThanOrEqual(Math.min(2, r.items));
    expect(r.keys.length, room).toBeLessThanOrEqual(4);
    for (const d of r.degs) expect(Math.abs(d), room).toBeLessThanOrEqual(10.001);
  }
  // Devam Et: aynı tohum ve aynı nesneler.
  await page.evaluate(() => (window as any).__hunt.scene.saveSession());
  await page.evaluate(() => (window as any).__save.flush());
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=continue]').click();
  await expect(page.locator('.veil')).toBeHidden();
  const again = await survey(page);
  expect(Object.values(again).map((r) => r.keys)).toEqual(Object.values(a).map((r) => r.keys));
  // Yeni vardiya: farklı nesneler (7 odada aynı seçim olasılığı ihmal edilebilir).
  await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
  await page.getByRole('button', { name: 'Ana menüye dön', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
  const b = await survey(page);
  expect(Object.values(b).map((r) => r.keys).flat().sort()).not.toEqual(Object.values(a).map((r) => r.keys).flat().sort());
});

test('kamara tablosu düzeltilince birkaç saniyede yine yamulur, kaptan her seferinde başka söylenir', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  const lines: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const s = (window as any).__hunt.scene;
      const it = s.area.items.find((x: any) => x.key === 'cabin/painting');
      Object.assign(s.state.get(it.key), { deg: 0.4, shown: 0.4, crooked: true, timer: -1 });
      s.endAlign(it, { time: 3 });
    });
    const t0 = Date.now();
    await expect.poll(() => page.evaluate(() => (window as any).__hunt.scene.state.get('cabin/painting').crooked), { timeout: 12_000, intervals: [200] }).toBe(true);
    const sec = (Date.now() - t0) / 1000;
    expect(sec).toBeGreaterThan(2.5);
    expect(sec).toBeLessThan(10);
    const deg = await page.evaluate(() => (window as any).__hunt.scene.state.get('cabin/painting').deg);
    expect(Math.abs(deg)).toBeLessThanOrEqual(10.001);
    lines.push(await page.locator('.cb-say').innerText());
  }
  expect(new Set(lines).size).toBe(3);
});

test('en az 4 farklı düzeltme animasyonu, nesne türüne göre; sonunda tam düz', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  const kinds = await page.evaluate(async () => {
    const s = (window as any).__hunt.scene;
    const seen: Record<string, { kind: string; peak: number; end: number }> = {};
    for (const room of ['cabin', 'mess', 'lounge', 'bridge', 'corridor', 'deck', 'stairs']) {
      s.enter(room, null);
      for (const it of s.area.items) {
        if (seen[it.kind]) continue;
        Object.assign(s.state.get(it.key), { deg: 0.5, shown: 0.5, crooked: true, timer: -1 });
        s.endAlign(it, { time: 3 });
        const kind = s.fixAnim.kind;
        let peak = 0;
        await new Promise<void>((res) => {
          const tick = () => {
            peak = Math.max(peak, Math.abs(s.state.get(it.key).shown));
            if (s.fixAnim) requestAnimationFrame(tick); else res();
          };
          tick();
        });
        seen[it.kind] = { kind, peak, end: s.state.get(it.key).shown };
      }
    }
    return seen;
  });
  const distinct = new Set(Object.values(kinds).map((k) => k.kind));
  expect(distinct.size).toBeGreaterThanOrEqual(4);
  for (const [kind, k] of Object.entries(kinds)) {
    expect(k.peak, kind).toBeGreaterThan(1); // görünür hareket
    expect(Math.abs(k.end), kind).toBeLessThan(0.01);
  }
});
