import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const KEY = 'captain-yamuk:save';

test('kayıt: kaldığı odadan, konumdan ve nesne durumlarıyla devam', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  // İlk açılışta oturum yok: Devam Et görünmez.
  await expect(page.locator('[data-id=continue]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();

  // Yemek salonuna geç, bir noktaya yürü, bir nesneyi düzelmiş say.
  const want = await page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    s.enter('mess', null);
    s.pos.set(0.6, 0.4);
    s.yaw = 1.2;
    const key = s.area.items[0].key;
    const st = s.state.get(key);
    st.deg = 0; st.crooked = false; st.timer = -1;
    s.saveSession();
    return { key, n: s.state.size };
  });
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).session?.room, KEY)).toBe('mess');
  // Mesaj geçmişi de kalıcı.
  await page.evaluate(() => {
    const Save = (window as any).__save;
    Save.pushChat({ at: Date.now(), from: 'Berke', text: 'test mesajı' });
    Save.flush();
  });

  // Uygulama kapanıp açılır.
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 45_000 });
  const cont = page.locator('[data-id=continue]');
  await expect(cont).toBeVisible();
  await expect(cont).toContainText('Yemek Salonu');
  await expect(page.getByRole('button', { name: 'Vardiyaya Başla', exact: true })).toBeVisible();
  await cont.click();
  await expect(page.locator('.veil')).toBeHidden();
  const got = await page.evaluate((key) => {
    const s = (window as any).__hunt.scene;
    return { room: s.area.id, x: s.pos.x, z: s.pos.y, crooked: s.state.get(key).crooked, n: s.state.size, id: s.id };
  }, want.key);
  expect(got.room).toBe('mess');
  expect(got.id).toBe('cabin');
  expect(got.x).toBeCloseTo(0.6, 1);
  expect(got.z).toBeCloseTo(0.4, 1);
  expect(got.crooked).toBe(false);
  expect(got.n).toBe(want.n);
  const chat = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).chat, KEY);
  expect(chat.at(-1)).toMatchObject({ from: 'Berke', text: 'test mesajı' });

  // Arka plana geçiş anında yazar (debounce beklemeden).
  await page.evaluate(() => { const s = (window as any).__hunt.scene; s.enter('deck', null); });
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).session.room, KEY)).toBe('deck');
  expect(errors).toEqual([]);
});

test('bozuk oturum kaydı yok sayılır', async ({ page }) => {
  await page.addInitScript((k) => {
    localStorage.setItem(k, JSON.stringify({ version: 1, session: { scene: 'hunt', room: '<script>', at: 1, x: 0, z: 0, yaw: 0 }, chat: [{ from: 1 }] }));
  }, KEY);
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await expect(page.locator('[data-id=continue]')).toHaveCount(0);
});
