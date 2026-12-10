import test from 'node:test';
import assert from 'node:assert/strict';
import {career,staffPage,sizes,capture} from './v69-staff-fixture.mjs';

test('active staff work survives visiting both panels and the sales room before supply unlocks', {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:120000
}, async()=>{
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
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      for (const room of ['distill','warehouse','sales']) {
        await page.locator(`#room-nav [data-room="${room}"]`).tap();
        await page.waitForFunction(room=>document.body.dataset.room===room,room);
        if (room==='sales') {
          assert.ok(await icon.isHidden());
          continue;
        }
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
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('#room-nav [data-room="distill"]').tap();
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
