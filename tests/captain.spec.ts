import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const folder = 'artifacts/captain';
const cases = [
  ['menu', '__menu', null],
  ['cabin', '__cabin', 'cabin'],
  ['hunt', '__hunt', 'hunt'],
] as const;

for (const [id, hook, button] of cases) {
  test(`ortak kaptan görünümü ve animasyonları: ${id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('http://127.0.0.1:5173/captain-yamuk/');
    await expect(page.locator('#splash')).toHaveCount(0);
    if (button) {
      await page.locator(`[data-id=${button}]`).click();
      await expect(page.locator('.veil')).toBeHidden();
    }
    const result = await page.evaluate((hook) => {
      const c = (window as any)[hook].captain;
      const meshes: any[] = [];
      c.group.traverse((o: any) => { if (o.isMesh) meshes.push(o); });
      const colors = (name: string) => [...new Set(meshes.filter((m) => m.material.name === name).map((m) => m.material.color.getHexString()))];
      const bones = ['root', 'hips', 'spine', 'neck', 'head'].map((key) => c[key].uuid);
      const swing = (speed: number) => {
        let max = 0;
        for (let i = 0; i < 90; i++) {
          c.update(1 / 60, speed);
          max = Math.max(max, Math.abs(c.hip.l.rotation.x), Math.abs(c.shoulder.r.rotation.x));
        }
        return max;
      };
      const walk = swing(1.7);
      const run = swing(3.5);
      for (let i = 0; i < 150; i++) c.update(1 / 60, 0);
      const actions = ['interact', 'surprised', 'angry', 'scan', 'cheer'].map((action) => {
        const length = c.play(action);
        c.update(0.2, 0);
        const started = c.currentAction === action;
        const finite = Object.values(c.pose).every((n) => typeof n === 'number' && Number.isFinite(n));
        c.update(length + 0.1, 0);
        return { action, started, finite, finished: !c.busy };
      });
      // Kozmetik değişiklikler hareket eklemlerini yeniden kurmamalı.
      c.setLook({ hairStyle: 'short', hat: true });
      const optionalHat = c.capGroup.visible && c.capGroup.children.length > 0;
      c.setLook({ hairStyle: 'bald', hat: false });
      return {
        look: c.look, colors: { uniform: colors('captain-uniform'), pants: colors('captain-pants'), epaulet: colors('captain-epaulet'), shoe: colors('captain-shoe') },
        bald: !c.face.getObjectByName('captain-hair'), beard: meshes.some((m) => m.material.name === 'captain-beard'),
        hatHidden: !c.capGroup.visible, optionalHat, walk, run, actions,
        sameBones: bones.every((uuid, i) => uuid === ['root', 'hips', 'spine', 'neck', 'head'].map((key) => c[key].uuid)[i]),
      };
    }, hook);
    expect(result.look).toMatchObject({ hairStyle: 'bald', hat: false, beard: 'full', uniform: '#f6f3ec', pants: '#f6f3ec' });
    expect(result.colors).toEqual({ uniform: ['f6f3ec'], pants: ['f6f3ec'], epaulet: ['22345a'], shoe: ['17171c'] });
    expect(result.bald && result.beard && result.hatHidden && result.optionalHat && result.sameBones).toBe(true);
    expect(result.walk).toBeGreaterThan(0.4);
    expect(result.run).toBeGreaterThan(result.walk);
    for (const action of result.actions) expect(action).toMatchObject({ started: true, finite: true, finished: true });
    await mkdir(folder, { recursive: true });

    if (id === 'menu') {
      for (const [width, height] of [[390, 844], [844, 390], [932, 430], [1366, 768], [1920, 1080]]) {
        await page.setViewportSize({ width, height });
        await page.screenshot({ path: `${folder}/menu-${width}x${height}.png`, animations: 'disabled' });
      }
    } else {
      await page.evaluate((hook) => {
        const s = (window as any)[hook].scene;
        s.pos.set(0, 0); s.az = Math.PI / 2; s.yaw = 0; s.zoom = 0.5;
        s.focus.set(0, 0.85, 0); s.updateCamera(0);
      }, hook);
      for (const [view, az] of [['front', Math.PI / 2], ['side', 0], ['back', -Math.PI / 2]] as const) {
        await page.evaluate(({ hook, az }) => { (window as any)[hook].scene.az = az; }, { hook, az });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))));
        await page.screenshot({ path: `${folder}/${id}-${view}.png`, animations: 'disabled' });
      }
      await page.evaluate((hook) => { (window as any)[hook].captain.play('surprised'); }, hook);
      await page.screenshot({ path: `${folder}/${id}-surprised.png`, animations: 'disabled' });
    }
    expect(errors).toEqual([]);
  });
}
