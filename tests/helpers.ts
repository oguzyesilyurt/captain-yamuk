import { expect, type Page } from '@playwright/test';

/** DEV konum hazırlığı; konsola yaklaşma etkileşimi ve DP başlatma gerçek UI'dan. */
export async function openDPFromCabin(page: Page) {
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room', 'cabin');
  await expect(page.locator('.veil')).toBeHidden();
  await page.evaluate(() => {
    const s = (window as any).__hunt.scene;
    s.enter('bridge', null);
    s.pos.set(.85, -1.4); s.vel.set(0, 0);
  });
  await expect(page.locator('.cb-act')).toContainText('DP Operasyonu');
  await page.locator('.cb-act').click();
  await page.getByRole('button', { name: 'Vardiyayı başlat', exact: true }).click();
  await expect(page.locator('.veil')).toBeHidden();
}
