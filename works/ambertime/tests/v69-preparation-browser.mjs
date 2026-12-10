import assert from 'node:assert/strict';
import {career} from './v69-staff-fixture.mjs';

export const engine = process.env.AMBER_PREPARATION_ENGINE || 'chromium';

export async function waitForRoom(page, room) {
  await page.waitForFunction(room => document.body.dataset.room === room &&
    document.querySelector('#scene-root')?.dataset.room === room &&
    document.querySelector('#room-nav [aria-pressed=true]')?.dataset.room === room, room);
}

export async function enterDistill(page) {
  await page.locator('#room-nav [data-room=distill]').tap();
  await waitForRoom(page, 'distill');
}

export async function fillingRecord({hasCask = false, awaitingStop = false} = {}) {
  const {D, step, fill, record, game} = await career();
  assert.equal(game.core.casks.length, 0);
  if (hasCask) {
    fill();
    step(D.tickDistillery);
  }
  step(D.startRangeDistillation);
  step(D.beginCollection);
  for (let i = 0; i < (awaitingStop ? 12 : 13); i++) step(D.distillStep);
  if (!awaitingStop) step(D.stopDistillation);
  return record();
}
