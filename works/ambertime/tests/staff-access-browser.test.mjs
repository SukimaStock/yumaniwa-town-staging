import test from 'node:test';
import assert from 'node:assert/strict';
import {career,staffPage,sizes,capture} from './v69-staff-fixture.mjs';

test('active staff work survives visiting both panels and the sales room before supply unlocks', {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:120000
}, async t=>{
  const c = await career(), {D,step} = c, id = c.fill();
  step(D.bottleBranded,id,{name:'AmberTime'},1);
  step(D.hireStaff);
  step(D.hireBottlingStaff);
  step(D.reserveBottling,id,{mode:'age',age:6,count:2});
  step(D.reserveStaff,id);
  const month = c.game.core.month;
  assert.equal(c.game.usual.reservation.status,'queued');
  assert.equal(D.canBeginUsual(c.game).ok,false);
  assert.throws(()=>D.beginUsual(c.game),/今月は仕込み済み/);
  step(D.tickDistillery);
  assert.equal(c.game.core.month,month+1);
  assert.equal(D.canBeginUsual(c.game).ok,true);
  step(D.beginUsual);
  for(let i=0;i<10;i++) step(D.distillStep);
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    const {page,snapshot,errors} = await staffPage(browser,c.record());
    const before = await snapshot();
    assert.equal(before.usual.reservation.status,'active');
    assert.equal(before.still.distillation.progress,10);
    assert.ok(before.automation.reservations.some(r=>r.caskId===id && r.status==='active'));
    assert.ok(!D.staffOpportunities(before).some(job=>job.kind==='supply'));
    const dialog = page.locator('#action-dialog'), icon = page.locator('#open-staff-panel');
    await page.evaluate(()=>{
      const scene = document.querySelector('#scene-root');
      window.staffAccessPaint = {room:scene.dataset.room, frames:0};
      new MutationObserver(()=>{
        window.staffAccessPaint = {room:scene.dataset.room, frames:window.staffAccessPaint.frames+1};
      }).observe(scene,{attributeFilter:['data-hit-regions']});
    });
    async function switchRoom(room) {
      const frames = await page.evaluate(()=>window.staffAccessPaint.frames);
      await page.locator(`#room-nav [data-room="${room}"]`).tap();
      try {
        await page.waitForFunction(({room,frames})=>
          document.body.dataset.room===room &&
          document.querySelector(`#room-nav [data-room="${room}"]`).getAttribute('aria-pressed')==='true' &&
          window.staffAccessPaint.room===room && window.staffAccessPaint.frames>frames,{room,frames});
      } catch (error) {
        const state = await page.evaluate(()=>({
          room:document.body.dataset.room,
          paint:window.staffAccessPaint,
          ...window.amberPlacement.diagnostics()
        }));
        t.diagnostic(JSON.stringify({target:room,state,errors}));
        await capture(page,`access-transition-failure-${room}`);
        throw error;
      }
    }
    async function checkSales() {
      await switchRoom('sales');
      assert.ok(await icon.isHidden());
      assert.equal(await icon.getAttribute('data-scene-visible'),'false');
      const hitRegions = JSON.parse(await page.locator('#scene-root').getAttribute('data-hit-regions'));
      assert.ok(!hitRegions.some(region=>region.key==='open-staff-panel'));
      assert.ok(await dialog.isHidden());
    }
    let salesTransitions = 0;
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      for (const room of ['distill','warehouse']) {
        await switchRoom(room);
        const label = await icon.getAttribute('aria-label');
        assert.ok(label.includes(room==='distill'?'蒸留担当者':'ビン詰め担当者'),label);
        if (room==='warehouse') assert.doesNotMatch(label,/仕込み/);
        await icon.tap();
        await dialog.waitFor();
        assert.equal(await dialog.getAttribute('data-kind'),room==='distill'?'staff-panel':'bottler-panel');
        const g = await dialog.evaluate(e=>e.getBoundingClientRect().toJSON());
        assert.ok(g.x>=0 && g.y>=0 && g.right<=width && g.bottom<=height);
        assert.equal(await dialog.locator('[data-action="staff-manage-back"]').count(),0);
        await capture(page,`access-${room}-${width}x${height}`);
        await dialog.locator('#dialog-actions [data-action="cancel"]').tap();
        await dialog.waitFor({state:'hidden'});
      }
      for (let visit=0;visit<4;visit++) {
        if (visit>0) await switchRoom('warehouse');
        await checkSales();
        salesTransitions++;
      }
    }
    assert.equal(salesTransitions,20);
    t.diagnostic(`${salesTransitions} sales transitions with committed room and Canvas controls`);
    await page.emulateMedia({reducedMotion:'reduce'});
    await switchRoom('distill');
    await icon.focus();
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    assert.equal(await dialog.getAttribute('data-kind'),'staff-panel');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(D.serializeDistillery(await snapshot()),D.serializeDistillery(before));
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
