import test from 'node:test';
import assert from 'node:assert/strict';
import {STAFF_ENCOUNTER_TEXT} from '../../staff-encounter-text.mjs';
import {career,staffPage,sizes,enter,capture} from '../v69-staff-fixture.mjs';

// Eligibility to hire and the later room notification are separate milestones.
async function offers() {
  const c = await career(), {D,step} = c;
  const cases = {distill:{},bottling:{}};
  const offered = kind=>D.staffOpportunities(c.game).some(job=>job.kind===kind);
  assert.equal(D.staffStatus(c.game).canHire,false);
  assert.equal(D.bottlingStaffStatus(c.game).canHire,false);
  for (let run=1;run<=6;run++) {
    if (run===6) cases.distill.before = c.record();
    const id = c.fill();
    assert.equal(c.game.staffExperience.manualFills,run);
    assert.equal(D.staffStatus(c.game).canHire,true);
    assert.equal(offered('distill'),run===6);
    if (run===6) {
      cases.distill.at = c.record();
      break;
    }
    let remaining = D.quote(c.game,id).count;
    while (remaining>0) {
      const prior = c.game.staffExperience.manualBottles;
      const next = [1,149,150].find(n=>n>prior) ?? Infinity;
      const count = Math.min(remaining,next-prior);
      step(D.bottleBranded,id,prior?{brandId:1}:{name:'AmberTime'},count);
      const total = c.game.staffExperience.manualBottles;
      assert.equal(total,prior+count);
      assert.equal(D.bottlingStaffStatus(c.game).canHire,true);
      assert.equal(offered('bottling'),total>=150);
      if (total===149) cases.bottling.before = c.record();
      if (total===150) cases.bottling.at = c.record();
      remaining -= count;
      step(D.setMarketRetail,{productId:c.game.result.productId,count});
    }
    for (let i=0;i<12;i++) {
      if (c.game.shop.offer) step(D.acceptShop,c.game.shop.offer.shopId,c.game.shop.offer.id);
      if (c.game.trade.offer) step(D.declineOffer);
      step(D.tickDistillery,c.game.core.month,{fundsSales:true});
    }
  }
  return {D,cases};
}

for (let repeat=1; repeat<=6; repeat++) test('hosted staff geometry '+repeat, {
  skip:!process.env.AMBER_BROWSER_MODULE,timeout:180000
}, async()=>{
  const {D,cases} = await offers();
  const {chromium} = await import(process.env.AMBER_BROWSER_MODULE);
  const browser = await chromium.launch({executablePath:process.env.AMBER_BROWSER_EXECUTABLE});
  try {
    for (const [kind,room,panel,cost,status] of [
      ['distill','distill','staff-panel',40,D.staffStatus],
      ['bottling','warehouse','bottler-panel',20,D.bottlingStaffStatus]
    ]) {
      const visit = async page=>{
        await page.locator(`#room-nav [data-room="${room}"]`).tap();
        await page.waitForFunction(room=>document.body.dataset.room===room,room);
      };
      const early = await staffPage(browser,cases[kind].before);
      await visit(early.page);
      assert.equal(status(await early.snapshot()).canHire,true);
      assert.ok(await early.page.locator('#open-staff-panel').isHidden());
      assert.deepEqual(early.errors,[]);
      await early.page.close();

      const {page,snapshot,errors} = await staffPage(browser,cases[kind].at,{clock:true});
      await visit(page);
      const icon = page.locator('#open-staff-panel');
      const dialog = page.locator('#action-dialog');
      const portrait = dialog.locator(`[data-staff-encounter="${kind}"]`);
      const hire = dialog.locator(`[data-action="staff-opportunity-hire"][data-id="${kind}"]`);
      assert.ok(await icon.evaluate(e=>e.hasAttribute('data-pending-opportunity')));
      await icon.tap();
      await portrait.waitFor();
      assert.equal(await portrait.locator('p').innerText(),STAFF_ENCOUNTER_TEXT[kind]);
      assert.equal(await hire.innerText(),'採用する');
      await page.waitForFunction(kind=>amberPlacement.snapshot().staffProgression[kind].noticed,kind);
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(([w,h])=>innerWidth===w && innerHeight===h,[width,height]);
        const g = await dialog.evaluate(e=>{
          const box = e.getBoundingClientRect(), body = e.querySelector('#dialog-body');
          const actions = e.querySelector('#dialog-actions').getBoundingClientRect();
          const art = e.querySelector('svg.staff-portrait').getBoundingClientRect();
          return {box:box.toJSON(),overflow:body.scrollWidth-body.clientWidth,bottom:actions.bottom,art:[art.width,art.height]};
        });
        const settled=await dialog.evaluate(e=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
          resolve({box:e.getBoundingClientRect().toJSON(), width:innerWidth,height:innerHeight,
            scene:document.querySelector('#scene-root')?.dataset.viewport,
            widthCSS:getComputedStyle(e).width,heightCSS:getComputedStyle(e).height,
            font:document.documentElement.dataset.fontState,
            visual:[visualViewport?.width,visualViewport?.height],
          });
        }))));
        console.log('GEOMETRY '+JSON.stringify({repeat,kind,width,height,g,settled}));
        assert.ok(g.box.x>=0 && g.box.y>=0 && g.box.right<=width && g.box.bottom<=height);
        assert.ok(g.overflow<=0);
        assert.ok(g.bottom<=height);
        assert.deepEqual(g.art,[48,72]);
        await capture(page,`encounter-${kind}-${width}x${height}`);
      }
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.clock.fastForward(6700);
      assert.ok(await portrait.isVisible());
      const before = await snapshot();
      assert.equal(status(before).hireCost,cost);
      await dialog.locator('[data-action="staff-opportunity-later"]').tap();
      await dialog.waitFor({state:'hidden'});
      assert.equal(status(await snapshot()).hired,false);
      assert.equal((await snapshot()).core.cash,before.core.cash);

      // Reopening shows terms only. The portrait belongs to the initial offer.
      await icon.focus();
      await page.keyboard.press('Enter');
      await hire.waitFor();
      assert.equal(await portrait.count(),0);
      await page.keyboard.press('Tab');
      assert.ok(await hire.evaluate(e=>e===document.activeElement));
      await page.keyboard.press('Enter');
      await page.locator(`#action-dialog[open][data-kind="${panel}"]`).waitFor();
      const after = await snapshot();
      assert.equal(after.core.cash,before.core.cash-cost);
      assert.equal(status(after).hired,true);
      const raw = D.serializeDistillery(after);
      assert.equal(D.serializeDistillery(D.restoreDistillery(raw)),raw);
      await page.reload();
      await enter(page);
      assert.equal(D.serializeDistillery(await snapshot()),raw);
      await visit(page);
      await icon.tap();
      await page.locator(`#action-dialog[open][data-kind="${panel}"]`).waitFor();
      assert.equal(await hire.count(),0);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally { await browser.close(); }
});
