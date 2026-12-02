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

test('yürüyüş: adım hıza bağlı, basan ayak kaymıyor, sakin yürüme hızı', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('http://127.0.0.1:5173/captain-yamuk/');
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=hunt]').click();
  await expect(page.locator('.veil')).toBeHidden();
  const result = await page.evaluate(async () => {
    const THREE = await import('/captain-yamuk/node_modules/.vite/deps/three.js' as string).catch(() => null);
    const cap = (window as any).__hunt.captain;
    const g = cap.group;
    const V = g.position.constructor;
    const measure = (speed: number) => {
      const dt = 1 / 60;
      let x = 0;
      const frames: { lx: number; ly: number; rx: number; ry: number; lk: number; rk: number }[] = [];
      for (let i = 0; i < 240; i++) {
        x += speed * dt;
        g.position.set(x, 0, 0);
        g.rotation.y = Math.PI / 2; // yerel +z (yüz) → dünya +x yönüne yürü
        cap.update(dt, speed);
        g.updateMatrixWorld(true);
        const l = new V(), r = new V();
        cap.ankle.l.getWorldPosition(l);
        cap.ankle.r.getWorldPosition(r);
        if (i >= 60) frames.push({ lx: l.x, ly: l.y, rx: r.x, ry: r.y, lk: cap.knee.l.rotation.x, rk: cap.knee.r.rotation.x });
      }
      // Duruştaki (dizi bükülmemiş) ayağın dünyadaki yatay kayması ve yükseklik oynaması
      let slide = 0, planted = 0, steps = 0, prevLow = '', yMin = 9, yMax = -9;
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1], b = frames[i];
        for (const k of ['l', 'r'] as const) {
          const ka = k === 'l' ? a.lk : a.rk, kb = k === 'l' ? b.lk : b.rk;
          if (ka < 0.035 && kb < 0.035) {
            const y = k === 'l' ? b.ly : b.ry;
            yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
            slide += Math.abs((k === 'l' ? b.lx - a.lx : b.rx - a.rx));
            planted++;
          }
        }
        const low = b.lk < b.rk ? 'l' : 'r';
        if (prevLow && low !== prevLow) steps++;
        prevLow = low;
      }
      const dist = speed * (frames.length - 1) * dt;
      // kaymayı yerde geçen sürede alınan yola oranla
      return { slideRatio: slide / Math.max(1e-6, speed * planted * dt), stepLen: dist / Math.max(1, steps), planted, bob: yMax - yMin };
    };
    void THREE;
    return { walk: measure(1.25), run: measure(2.9), slow: measure(0.6) };
  });
  console.log(JSON.stringify(result));
  // Basan ayak yürüme yolunun en fazla %20'si kadar kayar (önce >%60).
  expect(result.walk.slideRatio).toBeLessThan(0.2);
  expect(result.slow.slideRatio).toBeLessThan(0.2);
  expect(result.run.slideRatio).toBeLessThan(0.25);
  // Basan ayak yerden kalkmaz/gömülmez (±1,5 cm).
  expect(result.walk.bob).toBeLessThan(0.03);
  // Adım uzunluğu hızla büyür.
  expect(result.run.stepLen).toBeGreaterThan(result.walk.stepLen * 1.3);
  expect(result.walk.stepLen).toBeGreaterThan(result.slow.stepLen);
});
