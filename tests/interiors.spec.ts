import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const cases = ['captain-cabin', 'corridor', 'cabin', 'bridge', 'mess', 'lounge', 'stairs', 'deck'];
const folder = 'artifacts/interiors';

for (const id of cases) {
  test(`iç mekân 360°: ${id}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1366, height: 768 });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://127.0.0.1:5173/captain-yamuk/');
    await expect(page.locator('#splash')).toHaveCount(0);
    await page.locator(`[data-id=${id === 'captain-cabin' ? 'cabin' : 'hunt'}]`).click();
    await expect(page.locator('.veil')).toBeHidden();
    await page.evaluate((id) => {
      const s = id === 'captain-cabin' ? (window as any).__cabin.scene : (window as any).__hunt.scene;
      if (id !== 'captain-cabin') s.enter(id, null);
      s.az = 0;
      s.pos.set(0, id === 'lounge' ? 0.25 : 0);
      s.zoom = 1.35;
      s.focus.set(0, 0.85, 0);
      s.updateCamera(0);
    }, id);
    await mkdir(folder, { recursive: true });
    const audit = [];
    for (let angle = 0; angle <= 360; angle += 45) {
      if (angle > 0) {
        // Gerçek sürükleme: az -= dx / min(width,height) * 3.
        await page.mouse.move(860, 410);
        await page.mouse.down();
        await page.mouse.move(860 - Math.PI / 4 * 768 / 3, 410, { steps: 12 });
        await page.mouse.up();
      }
      // Pointer olayından sonraki gerçek oyun karesini bekle; önceki açının
      // duvar durumunu ölçüp yeni açıya aitmiş gibi raporlama.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))));
      const info = await page.evaluate((id) => {
        const s = id === 'captain-cabin' ? (window as any).__cabin.scene : (window as any).__hunt.scene;
        const walls = s.room.walls.map((w: any) => {
          const shell = w.group.children.find((o: any) => o.isMesh && o.name.startsWith('paint'));
          shell.geometry.computeBoundingBox();
          const box = shell.geometry.boundingBox;
          return { name: w.group.name, cutaway: w.cutaway, wallVisible: w.group.visible, decorVisible: w.decor.visible, parented: w.decor.parent === w.group, thickness: box.max.z - box.min.z };
        });
        const invalid: string[] = [];
        s.room.group.traverse((o: any) => {
          if (!o.isMesh) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            if (![p.getX(i), p.getY(i), p.getZ(i)].every(Number.isFinite)) { invalid.push(o.name); break; }
          }
        });
        return { az: s.az, near: s.camera.near, far: s.camera.far, walls, invalid };
      }, id);
      expect(info.az).toBeCloseTo(angle * Math.PI / 180, 3);
      expect(info.near).toBeGreaterThanOrEqual(0.3);
      expect(info.invalid).toEqual([]);
      for (const wall of info.walls) {
        expect(wall.parented).toBe(true);
        expect(wall.thickness).toBeGreaterThanOrEqual(0.23);
        expect(wall.wallVisible).toBe(!wall.cutaway);
        expect(wall.decorVisible).toBe(!wall.cutaway);
      }
      audit.push({ angle, ...info });
      await page.screenshot({ path: `${folder}/${id}-${String(angle).padStart(3, '0')}.png`, animations: 'disabled' });
    }
    // Aynı odanın mobil kadrajı ve gölgesiz düşük kalite yolu.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(async (id) => {
      const s = id === 'captain-cabin' ? (window as any).__cabin.scene : (window as any).__hunt.scene;
      const { QUALITY_PROFILES } = await import('/captain-yamuk/src/core/quality.ts' as string);
      s.applyQuality(QUALITY_PROFILES.low);
    }, id);
    await page.screenshot({ path: `${folder}/${id}-mobile.png`, animations: 'disabled' });
    expect(errors).toEqual([]);
    await writeFile(`${folder}/${id}-audit.json`, JSON.stringify(audit, null, 2));
  });
}
