import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:5173/captain-yamuk/';
const sc = (page: Page, fn: string) => page.evaluate(`(() => { const s = window.__hunt.scene; return (${fn}); })()`);

async function start(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(BASE);
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByRole('button', { name: 'Vardiyaya Başla', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
}

test('gemi saati: 4 sa nöbet / 4 sa istirahat, ekranda saat, istirahatte uyku', async ({ page }) => {
  await start(page);
  await expect(page.locator('.hn-clock')).toContainText('08:0');
  await expect(page.locator('.hn-clock')).toContainText('NÖBET');
  // hızlandırılmış: 1 sn ≈ 1 oyun dakikası
  const c0 = (await sc(page, 's.clock')) as number;
  await page.waitForTimeout(2000);
  const c1 = (await sc(page, 's.clock')) as number;
  expect(c1 - c0).toBeGreaterThan(0.5); // yazılımsal GPU'da kare süresi sınırlanabilir
  expect(c1 - c0).toBeLessThan(3.5);
  // nöbette yatak: uyunmaz
  await page.evaluate(() => { const s = (window as any).__hunt.scene; const b = s.interactables().find((i: any) => i.id === 'bed'); s.pos.set(b.x, b.z); s.vel.set(0, 0); });
  await expect(page.locator('.cb-act')).toContainText('nöbetteyken olmaz');
  // nöbet biter → istirahat
  await sc(page, 's.sessionClock = 11 * 60 + 59.2');
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-watch', 'rest');
  await expect(page.locator('.hn-clock')).toContainText('İSTİRAHAT');
  await expect(page.locator('.cb-say')).toContainText('İstirahat');
  await expect(page.locator('.cb-act')).toContainText('Uyu');
  await page.locator('.cb-act').click();
  await expect(page.locator('.hn-clock')).toContainText('16:0');
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-watch', 'watch');
});

test('yalpa: kamera + sallanan lamba, kötü havada artar, hassasiyet 0 kapatır', async ({ page }) => {
  await start(page);
  const sample = async () => page.evaluate(async () => {
    const s = (window as any).__hunt.scene;
    let roll = 0, lamp = 0;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      roll = Math.max(roll, Math.abs(s.swayRoll));
      lamp = Math.max(lamp, Math.abs(s.pendant.rotation.z));
    }
    return { roll, lamp };
  });
  const calm = (await page.evaluate(() => { const s = (window as any).__hunt.scene; s.updateClock = () => {}; s.swayAmp = 0.55; s.swayT = 1; }), await sample());
  await page.evaluate(() => { (window as any).__hunt.scene.swayAmp = 2.7; });
  await page.waitForTimeout(1500);
  const rough = await sample();
  expect(calm.roll).toBeGreaterThan(0.001);
  expect(rough.roll).toBeGreaterThan(calm.roll * 2);
  expect(rough.lamp).toBeGreaterThan(0.02);
  // Ayarlar: hareket hassasiyeti 0 → kamera sabit, lamba yine sallanır
  await page.getByRole('button', { name: 'Duraklat', exact: true }).click();
  await page.getByRole('button', { name: 'Ayarlar' }).click();
  const slider = page.getByRole('slider', { name: 'Hareket hassasiyeti' });
  await slider.fill('0');
  await page.getByRole('button', { name: 'Tamam', exact: true }).click();
  // ayarlar kapanınca oyun kendiliğinden devam eder
  await expect.poll(() => page.evaluate(() => (window as any).__engine.isPaused)).toBe(false);
  await expect.poll(() => page.evaluate(() => Math.abs((window as any).__hunt.scene.swayRoll)), { timeout: 15_000 }).toBeLessThan(0.0005);
  const off = await sample();
  expect(off.lamp).toBeGreaterThan(0.01);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('captain-yamuk:save')!).settings.motion)).toBe(0);
});

test('nöbette DP ihmali: sürüklenme, ekran yamulur, Kuzenler yazar; DP kaymış başlar', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await sc(page, 's.neglect = 200');
  await expect(page.locator('.hn-drift')).toBeVisible();
  await expect(page.locator('.hn-drift')).toContainText('m kaydı');
  await expect.poll(() => sc(page, 's.extraRoll'), { timeout: 8000 }).toBeLessThan(-0.03);
  await expect.poll(() => page.evaluate(() => (window as any).__save.get().chat.length)).toBeGreaterThan(0);
  await mkdir('artifacts/shiplife', { recursive: true });
  await page.screenshot({ path: 'artifacts/shiplife/drift.png' });
  const m = (await sc(page, 's.driftM')) as number;
  expect(m).toBeGreaterThan(20);
  await page.evaluate(() => { const s = (window as any).__hunt.scene; s.enter('bridge', null); s.pos.set(.85, -1.4); s.vel.set(0, 0); });
  await page.locator('.cb-act', { hasText: 'DP' }).click();
  await page.getByRole('button', { name: 'Vardiyayı başlat', exact: true }).click();
  await expect(page.getByText(/sürüklendi/)).toBeVisible();
  expect(await page.evaluate(() => (window as any).__dp.sim.posError)).toBeGreaterThan(15);
  await page.evaluate(() => { (window as any).__dp.scene.shiftTime = 239.9; });
  await page.getByRole('button', { name: 'Köprüüstüne dön' }).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'bridge');
  expect(await sc(page, 's.neglect')).toBeLessThan(5);
  await expect(page.locator('.hn-drift')).toBeHidden();
});

test('Beybaba devriyesi: görüş konisi, "!" uyarısı, kaçınca vazgeçer, yakalanınca azar + XP cezası', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await page.evaluate(() => (window as any).__save.addXp(100));
  const spawn = async () => page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    for (let i = 0; i < 40 && !s.beybaba; i++) { s.offBridge = 100; s.bbCooldown = 0; s.enter('mess', null); }
    return !!s.beybaba;
  });
  expect(await spawn()).toBe(true);
  expect(await sc(page, '!!s.room.group.getObjectByName("beybaba")')).toBe(true);
  // görüş alanına gir, sonra kaç: şüphe artar, sonra söner
  const inFront = `(() => { const b = s.beybaba; b.frozen = false; const q = b.position; s.pos.set(q.x + Math.sin(b.yaw) * 2.2, q.z + Math.cos(b.yaw) * 2.2); s.vel.set(0, 0); b.path = [[q.x, q.z], [q.x, q.z]]; b.look = 0; return true; })()`;
  await sc(page, inFront);
  await expect.poll(() => sc(page, 's.beybaba.suspicion'), { intervals: [50] }).toBeGreaterThan(0.1);
  await sc(page, '(s.pos.set(s.beybaba.position.x - Math.sin(s.beybaba.yaw) * 3, s.beybaba.position.z - Math.cos(s.beybaba.yaw) * 3), 1)');
  await page.waitForTimeout(400);
  const fading = (await sc(page, 's.beybaba ? s.beybaba.suspicion : 0')) as number;
  await page.waitForTimeout(1200);
  expect((await sc(page, 's.beybaba ? s.beybaba.suspicion : 0')) as number).toBeLessThan(fading + 1e-6);
  expect(await sc(page, 's.scolding')).toBe(false);
  // yakalanma
  const xp0 = await page.evaluate(() => (window as any).__save.get().progress.xp);
  await sc(page, inFront);
  await expect.poll(() => sc(page, 's.scolding'), { timeout: 6000 }).toBe(true);
  await expect(page.locator('.cb-say')).toContainText('Beybaba:');
  await page.screenshot({ path: 'artifacts/shiplife/beybaba.png' });
  expect(await page.evaluate(() => (window as any).__save.get().progress.xp)).toBe(xp0 - 15);
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'bridge', { timeout: 8000 });
  await expect.poll(() => page.evaluate(() => (window as any).__save.get().stats.beybabaCaught)).toBe(1);
  const last = await page.evaluate(() => (window as any).__save.get().chat.at(-1));
  expect(last).toBeTruthy();
});

test('mürettebat sohbetleri: çok satır, 2-3 seçenek, tekrar etmez', async ({ page }) => {
  await start(page);
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => { const s = (window as any).__hunt.scene; s.enter('mess', null); s.talkTo('Nuri'); });
    await expect(page.locator('.dl-panel')).toBeVisible();
    ids.push(await page.evaluate(() => (window as any).__save.get().meta.dialogsSeen.at(-1)));
    for (let k = 0; k < 14 && (await page.locator('.dl-panel').count()); k++) {
      if (await page.locator('.dl-choice').count()) {
        const n = await page.locator('.dl-choice').count();
        expect(n).toBeGreaterThanOrEqual(2);
        expect(n).toBeLessThanOrEqual(3);
        await page.locator('.dl-choice').last().click();
      } else await page.locator('.dl-next').click();
    }
    await expect(page.locator('.dl-panel')).toHaveCount(0);
  }
  expect(new Set(ids).size).toBe(3);
});
