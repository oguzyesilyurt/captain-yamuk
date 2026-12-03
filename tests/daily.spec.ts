import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { openDPFromCabin } from './helpers';

const key = 'captain-yamuk:save';
const save = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), key);
async function ready(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00Z'));
  await page.goto('http://127.0.0.1:5173/captain-yamuk/');
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=shift]').click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room','cabin');
  await expect(page.locator('.veil')).toBeHidden();
}
async function activity(page: Page, room: string, id: string) {
  await page.evaluate(({room,id}) => {
    const s=(window as any).__hunt.scene;
    if(s.area.id!==room) s.enter(room,null);
    const it=s.interactables().find((it:any)=>it.id===id);
    if(!it) throw Error(`Etkileşim eksik: ${id}`);
    s.pos.set(it.x,it.z); s.vel.set(0,0);
  }, {room,id});
  await expect.poll(()=>page.evaluate(()=> (window as any).__hunt.scene.near?.id)).toBe(id);
  await expect(page.locator('.cb-act')).toBeVisible();
  await page.locator('.cb-act').click();
}

test('günlük görevler: gerçek etkileşimler, tek ödül, kayıt ve gece yarısı', async ({page}) => {
  test.setTimeout(180_000);
  const errors: string[]=[];
  page.on('pageerror', e=>errors.push(e.message));
  await ready(page);
  const widget=page.locator('.daily-checklist');
  await expect(widget.locator('li')).toHaveCount(5);
  await page.getByRole('button',{name:'Vardiya görevlerini kapat'}).click();
  await expect(widget.locator('ul')).toBeHidden();
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=shift]').click();
  await expect(widget.locator('ul')).toBeHidden();
  await page.getByRole('button',{name:'Vardiya görevlerini aç'}).click();

  await activity(page,'bridge','daily-log');
  const sign=page.getByRole('button',{name:'Kaydı imzala'});
  await expect(sign).toBeDisabled();
  for(const c of await page.locator('.sheet input').all()) await c.check();
  await sign.click();
  await expect(widget.locator('[data-task=log]')).toHaveClass('done');
  await expect(page.locator('.sheet')).toBeHidden();
  const xp1=(await save(page)).progress.xp;
  await activity(page,'bridge','daily-log');
  for(const c of await page.locator('.sheet input').all()) await c.check();
  await sign.click();
  await expect(page.locator('.sheet')).toBeHidden();
  expect((await save(page)).progress.xp).toBe(xp1);

  await activity(page,'mess','daily-drink');
  await page.getByRole('button',{name:'Çay al',exact:true}).click();
  await expect(page.locator('.sheet')).toBeHidden();
  await expect(widget.locator('[data-task=drink]')).toHaveClass('done');
  await activity(page,'deck','daily-equipment');
  const complete=page.getByRole('button',{name:'Kontrolü tamamla'});
  await expect(complete).toBeDisabled();
  for(const c of await page.locator('.sheet input').all()) await c.check();
  await complete.click();
  await expect(page.locator('.sheet')).toBeHidden();

  await page.evaluate(()=> (window as any).__hunt.scene.enter('cabin',null));
  let fixes=0;
  for(const id of ['painting','painting','rug','books']) {
    await page.evaluate(id=>{
      const s=(window as any).__hunt.scene, st=s.state.get('cabin/'+id);
      Object.assign(st,{deg:.1,shown:.1,vel:0,crooked:true,timer:-1});
    },id);
    await activity(page,'cabin','cabin/'+id);
    fixes++;
    await expect.poll(async()=> (await save(page)).stats.huntFixes).toBe(fixes);
    await expect(page.locator('.al-wrap')).toHaveCount(0);
    if(fixes===2) expect((await save(page)).daily.counts.fix).toBe(1);
  }
  await openDPFromCabin(page);
  await page.evaluate(()=>{ (window as any).__dp.scene.shiftTime=239.9; });
  await expect(page.getByRole('heading',{name:'Vardiya Tamamlandı',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Köprüüstüne dön'}).click();
  await expect(page.locator('.cb-hud')).toHaveAttribute('data-room','bridge');
  await expect(widget.locator('li.done')).toHaveCount(5);
  const completed=await save(page);
  expect(completed.daily.rewarded).toHaveLength(5);
  expect(completed.stats.dailyXp).toBe(150);
  expect(completed.daily.day).toBe('2026-12-03');
  await mkdir('artifacts/daily',{recursive:true});
  await page.screenshot({path:'artifacts/daily/completed-desktop.png'});
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.locator('[data-id=shift]').click();
  await expect(widget.locator('li.done')).toHaveCount(5);
  expect((await save(page)).stats.dailyXp).toBe(150);
  // İstanbul'da 00:00:01; UTC'de tarih hâlâ 3 Aralık.
  await page.clock.setFixedTime(new Date('2026-12-03T21:00:01Z'));
  await expect(widget.locator('li.done')).toHaveCount(0);
  await expect(widget.locator('.daily-date')).toContainText('2026-12-04');
  expect((await save(page)).progress.xp).toBe(completed.progress.xp);
  await activity(page,'mess','daily-drink');
  await page.getByRole('button',{name:'Kahve al',exact:true}).click();
  await expect(widget.locator('[data-task=drink]')).toHaveClass('done');
  expect((await save(page)).stats.dailyXp).toBe(160);
  await page.setViewportSize({width:844,height:390});
  await expect(page.locator('.sheet')).toBeHidden();
  await page.screenshot({path:'artifacts/daily/mobile.png'});
  const box=await widget.boundingBox();
  expect(box!.y+box!.height).toBeLessThan(310);
  expect(errors).toEqual([]);
});

test('dört mürettebat: devriye, engeller, konuşma ve sahne temizliği',async({page})=>{
  test.setTimeout(180_000); // dört oda + çok adımlı sohbetler; yazılımsal GPU'da yavaş
  await page.addInitScript(()=>((window as any).__noPatrol=true));
  await ready(page);
  const names:string[]=[];
  for(const room of ['corridor','bridge','mess','deck']) {
    const before=await page.evaluate(room=>{
      const s=(window as any).__hunt.scene;
      s.enter(room,null); s.pos.set(0,2.2);
      const p=s.crew.people[0];
      return {name:p.name,x:p.model.group.position.x,z:p.model.group.position.z};
    },room);
    names.push(before.name);
    await page.waitForTimeout(800);
    const after=await page.evaluate(()=>{
      const s=(window as any).__hunt.scene,p=s.crew.people[0],pos=p.model.group.position;
      const distance=Math.hypot(pos.x-s.pos.x,pos.z-s.pos.y);
      const valid=s.room.colliders.every((c:any)=>c===p.collider || (c.kind==='box'
        ? pos.x<c.x0-.21 || pos.x>c.x1+.21 || pos.z<c.z0-.21 || pos.z>c.z1+.21
        : Math.hypot(pos.x-c.x,pos.z-c.z)>c.r+.21));
      return {x:pos.x,z:pos.z,valid,distance};
    });
    expect(Math.hypot(after.x-before.x,after.z-before.z)).toBeGreaterThan(.1);
    expect(after.valid).toBe(true);
    await activity(page,room,'crew:'+before.name);
    // çok satırlı sohbet: kişi adı, Devam ile ilerler, 2-3 seçenek, tıkanınca kapanır
    const panel=page.locator('.dl-panel');
    await expect(panel).toContainText(before.name);
    const first=await page.locator('.dl-text').textContent();
    for(let i=0;i<8 && await page.locator('.dl-choice').count()===0;i++) await page.locator('.dl-next').click();
    expect(await page.locator('.dl-choice').count()).toBeGreaterThanOrEqual(2);
    expect(await page.locator('.dl-choice').count()).toBeLessThanOrEqual(3);
    await page.locator('.dl-choice').first().click();
    await expect(page.locator('.dl-text')).not.toHaveText(first!);
    for(let i=0;i<12 && await panel.count();i++) {
      if(await page.locator('.dl-choice').count()) await page.locator('.dl-choice').first().click();
      else await page.locator('.dl-next').click();
    }
    await expect(panel).toHaveCount(0);
    const audit=await page.evaluate(()=>{
      const s=(window as any).__hunt.scene;
      s.pos.set(100,100);
      const p=s.crew.people[0]; p.wait=0;
      let invalid=0;
      for(let i=0;i<1800;i++) {
        s.crew.update(1/60,s.pos,false);
        const pos=p.model.group.position;
        if(!Number.isFinite(pos.x+pos.z) || Math.abs(pos.x)>s.room.w-.2 || Math.abs(pos.z)>s.room.d-.2) invalid++;
      }
      const old=s.crew,group=p.model.group;
      s.enter('cabin',null);
      return {invalid,removed:group.parent===null,empty:old.people.length===0};
    });
    expect(audit).toEqual({invalid:0,removed:true,empty:true});
  }
  expect(new Set(names).size).toBe(4);
});

test('mobil DP görev paneli ve yeni oda görüntüleri', async ({browser}) => {
  const context = await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:844,height:390}});
  const page = await context.newPage();
  await ready(page);
  await page.setViewportSize({width:844,height:390});
  await openDPFromCabin(page);
  const panel=await page.locator('.daily-checklist').boundingBox();
  for(const selector of ['.dp-radar','.turn','.dp-mode','.dp-cam']) {
    const control=await page.locator(selector).boundingBox();
    expect(control).toBeTruthy();
    const overlaps=panel!.x < control!.x+control!.width && panel!.x+panel!.width > control!.x
      && panel!.y < control!.y+control!.height && panel!.y+panel!.height > control!.y;
    expect(overlaps,selector).toBe(false);
  }
  await mkdir('artifacts/daily',{recursive:true});
  await page.screenshot({path:'artifacts/daily/dp-mobile.png'});
  // DP'de yalnızca salt-okunur ilerleme çipi; liste köprüüstüne dönünce geri gelir.
  await expect(page.locator('.daily-chip')).toHaveText('Vardiya 0/5');
  await expect(page.getByRole('button',{name:/Vardiya görevlerini/})).toHaveCount(0);
  await page.evaluate(()=>{ (window as any).__dp.scene.shiftTime=239.9; });
  await page.getByRole('button',{name:'Köprüüstüne dön'}).click();
  await expect(page.locator('.veil')).toBeHidden();
  await expect(page.locator('.daily-checklist ul')).toBeVisible();
  await page.setViewportSize({width:1366,height:768});
  for(const room of ['bridge','mess','deck','corridor']) {
    await page.evaluate(room=>{
      const s=(window as any).__hunt.scene;
      s.enter(room,null); s.pos.set(0,1); s.az=Math.PI/2; s.zoom=1.25;
      s.updateCamera(0);
    },room);
    await expect(page.locator('.cb-hud')).toHaveAttribute('data-room',room);
    await page.screenshot({path:`artifacts/daily/${room}.png`});
  }
  await context.close();
});
