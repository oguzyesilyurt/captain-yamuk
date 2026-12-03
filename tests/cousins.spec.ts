import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openDPFromCabin } from './helpers';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';

test('Kuzenler: 7 kuzen, büyük havuz, tekrarsız seçim (yeniden açılışta da), çizilmiş medya', async ({ page }) => {
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.waitForFunction(() => (window as any).__cousins);
  const info = await page.evaluate(() => {
    const c = (window as any).__cousins;
    const lines = c.poolLines();
    const names = [...new Set(lines.map((l: any) => l.from))].sort();
    const bad = lines.filter((l: any) => /kızım|oğlum|kızın|oğlun|annen|eşin/i.test(l.text)).map((l: any) => l.text);
    const media = [...c.STICKER_IDS, ...c.PHOTO_IDS].map((id: string) => [id, !!c.mediaURL(id, 64)]);
    const usedMedia = lines.filter((l: any) => l.media).map((l: any) => l.media);
    const ids: string[] = [], from: string[] = [];
    for (let i = 0; i < 40; i++) { const m = c.cousinMessage('any'); ids.push(m.id); from.push(m.from); }
    const tk = c.cousinMessage('tk-zone');
    return { size: c.POOL_SIZE, names, bad, media, usedMedia, ids, from, tk, stickers: c.STICKER_IDS.length, photos: c.PHOTO_IDS.length };
  });
  expect(info.size).toBeGreaterThanOrEqual(150);
  expect(info.names).toEqual(['Almira', 'Aslı', 'Belemir', 'Berke', 'Gürcan', 'Oktay', 'Oğuz'].sort());
  expect(info.bad).toEqual([]);
  expect(info.media.every(([, ok]: any) => ok)).toBe(true);
  expect(info.usedMedia.every((m: string) => info.media.some(([id]: any) => id === m))).toBe(true);
  expect(info.stickers).toBeGreaterThanOrEqual(8);
  expect(info.photos).toBeGreaterThanOrEqual(5);
  expect(new Set(info.ids).size).toBe(info.ids.length);
  for (let i = 1; i < info.from.length; i++) expect(info.from[i]).not.toBe(info.from[i - 1]);
  expect(info.tk.text + (info.tk.media ?? '')).not.toBe('');

  // Kayıtlı geçmiş: uygulama yeniden açılınca son gösterilenler tekrar gelmez.
  await page.evaluate(() => (window as any).__save.flush());
  await page.reload();
  await page.waitForFunction(() => (window as any).__cousins);
  const after = await page.evaluate(() => Array.from({ length: 10 }, () => (window as any).__cousins.cousinMessage('any').id));
  const lastShown = info.ids.slice(-20).concat(info.tk.id);
  expect(after.filter((id: string) => lastShown.includes(id))).toEqual([]);
  const chat = await page.evaluate(() => (window as any).__save.get().chat.length);
  expect(chat).toBeGreaterThanOrEqual(41);
});

test('DP: Kuzenler balonu, sticker ve fotoğraflı mesaj', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await openDPFromCabin(page);
  await page.evaluate(() => {
    const v = (window as any).__dp.scene.view;
    v.familyMessage({ level: 25, from: 'Berke', text: 'Kaptan gemi yine yamuk, haberin olsun.' });
    v.familyMessage({ level: 50, from: 'Almira', text: '', media: 'st:yamuk-gemi' });
  });
  const msg = page.locator('.fam-msg').first();
  await expect(msg).toContainText('Kuzenler');
  await expect(msg).toContainText('Almira');
  await expect(msg.locator('img.cz-sticker')).toBeVisible();
  // Gerçek eşik: yamukluk %25'i geçince havuzdan bir kuzen yazar ve geçmişe kaydolur.
  await page.evaluate(() => { const s = (window as any).__dp.scene; s.family.cooldown = 0; s.yamukluk = 30; });
  await expect.poll(() => page.evaluate(() => (window as any).__save.get().chat.length)).toBeGreaterThan(0);
  await mkdir('artifacts/cousins', { recursive: true });
  await page.screenshot({ path: 'artifacts/cousins/dp-bubbles.png' });
});
