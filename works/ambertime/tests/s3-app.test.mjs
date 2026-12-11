import assert from 'node:assert/strict';
import {collectionRecord, disk, snapshot} from './v69-cut-browser.mjs';
import {active, assertFresh, confirmNew, continueGame, diagnostics, entryBrowser, exportText,
  fileProbe, injectQuota, key, local, newGame, oldMainKey, persistPausedClockChange, production, quotaCandidate, scopedLegacy,
  titleError} from './v69-entry-compat-browser.mjs';

const unrelated = {'unrelated-work':'keep'};
const corruptInputs = ['{broken', ...[7,6,5,4,3,2].map(version => JSON.stringify({version}))];

for (const raw of corruptInputs) {
  entryBrowser(`unsupported/corrupt boot preserves original and permits confirmed restart: ${raw}`, async open => {
    const page = await open({seed:{...unrelated,[key]:raw}});
    const original = await disk(page);
    assert.deepEqual(original, {raw,revision:0});
    assert.equal(await snapshot(page), null);
    assert.equal((await diagnostics(page)).sessionActive, false);
    assert.equal(await page.locator('#entry-continue').isVisible(), false);
    assert.equal(await exportText(page), raw);
    await confirmNew(page);
    await page.locator('#entry-back').click();
    await page.locator('#entry-new:visible:enabled').waitFor();
    assert.deepEqual(await disk(page), original);
    await confirmNew(page);
    await page.locator('#entry-begin').click();
    await active(page);
    await assertFresh(page, original);
    assert.equal(await local(page, 'unrelated-work'), unrelated['unrelated-work']);
    assert.equal(await page.locator('#recovery').isVisible(), false);
  });
}

entryBrowser('new game autosaves and a cold boot restores exact state, slots, ledger and clock', async open => {
  const first = await open();
  const blank = await disk(first);
  assert.deepEqual(blank, {raw:undefined,revision:0});
  await newGame(first);
  const fresh = await assertFresh(first, blank);
  const initial = await snapshot(first);
  await first.close();
  const resumed = await open();
  await continueGame(resumed);
  assert.deepEqual(await snapshot(resumed), initial);
  assert.deepEqual(await disk(resumed), fresh);
  // Restore a legal paused collection with a nonzero clock and nonempty operation
  // history. The new-game branch alone would miss lost clocks and replay state.
  const raw = await collectionRecord();
  const saved = JSON.parse(raw);
  assert.ok(saved.elapsed > 0);
  assert.ok(saved.game.operations.length > 0);
  assert.equal(saved.userPaused, true);
  await disk(resumed, raw);
  await resumed.close();
  const firstRestore = await open();
  const committed = await disk(firstRestore);
  assert.deepEqual(committed,{raw,revision:fresh.revision+1});
  await continueGame(firstRestore);
  const live = await snapshot(firstRestore);
  assert.deepEqual(live.operations,saved.game.operations);
  assert.deepEqual((await diagnostics(firstRestore)).caskSlots,saved.caskSlots);
  assert.equal((await diagnostics(firstRestore)).clockPending,false);
  assert.equal(await firstRestore.locator('#month-progress').getAttribute('aria-valuenow'),
    String(Math.round(100 * saved.elapsed / 6000)));
  assert.deepEqual(await disk(firstRestore),committed);
  await firstRestore.close();
  const cold = await open();
  await continueGame(cold);
  assert.deepEqual(await snapshot(cold),live);
  assert.deepEqual((await diagnostics(cold)).caskSlots,saved.caskSlots);
  assert.equal((await diagnostics(cold)).clockPending,false);
  assert.deepEqual(await disk(cold),committed);
  await cold.locator('#open-ledger').click();
  await cold.locator('#action-dialog[open][data-kind=ledger]').waitFor();
  const persisted = await persistPausedClockChange(cold);
  assert.equal(persisted.revision,committed.revision+1);
  assert.equal(persisted.raw,JSON.stringify({...saved,userPaused:false}),
    'resaving the cold-boot state may change the pause setting only');
});

entryBrowser('cancel restart makes no changes even when saving is blocked', async open => {
  const page = await open({seed:{[key]:'old'}});
  const original = await disk(page);
  await injectQuota(page);
  await confirmNew(page);
  await page.locator('#entry-back').click();
  await page.locator('#entry-new:visible:enabled').waitFor();
  assert.deepEqual(await disk(page), original);
  assert.equal(await snapshot(page), null);
  assert.equal((await diagnostics(page)).sessionActive, false);
  assert.deepEqual(await page.evaluate(() => window.entryQuotaHits), []);
  // Confirming afterward proves the same still-armed write failure is real.
  await confirmNew(page);
  await page.locator('#entry-begin').click();
  await titleError(page);
  await quotaCandidate(page);
  assert.deepEqual(await disk(page), original);
});

entryBrowser('quota failure preserves committed game; confirmed restart succeeds once storage is available', async open => {
  const page = await open({seed:{[key]:await collectionRecord()}});
  await continueGame(page);
  const previous = await disk(page), game = await snapshot(page);
  await injectQuota(page);
  await page.locator('#toggle-time').evaluate(button => button.click());
  await page.locator('#retry-save:visible').waitFor();
  assert.equal((await diagnostics(page)).canSave, false);
  assert.equal(await page.locator('#save-status').textContent(), '未保存');
  await quotaCandidate(page);
  assert.deepEqual(await snapshot(page), game);
  assert.deepEqual(await disk(page), previous);
  await page.locator('#recovery-new').evaluate(button => button.click());
  await page.locator('#entry-begin:visible:enabled').waitFor();
  await injectQuota(page);
  await page.locator('#entry-begin').click();
  await titleError(page);
  await quotaCandidate(page);
  assert.equal((await diagnostics(page)).canSave, false);
  assert.deepEqual(await snapshot(page), game);
  assert.deepEqual(await disk(page), previous);
  await page.locator('#entry-recheck').click();
  await confirmNew(page);
  await page.locator('#entry-begin').click();
  await active(page);
  await assertFresh(page, previous);
});

entryBrowser('quota failure from corrupt boot does not erase original or claim success', async open => {
  const page = await open({seed:{[key]:'broken'}});
  const original = await disk(page);
  await confirmNew(page);
  await injectQuota(page);
  await page.locator('#entry-begin').click();
  await titleError(page);
  const proposed = await quotaCandidate(page);
  assert.equal(proposed.version,9);
  assert.equal(proposed.elapsed,0);
  assert.equal(await snapshot(page), null);
  assert.equal((await diagnostics(page)).canSave, false);
  assert.deepEqual(await disk(page), original);
  assert.equal(await exportText(page), 'broken');
  await page.locator('#entry-recheck').click();
  await confirmNew(page);
  await page.locator('#entry-begin').click();
  await active(page);
  await assertFresh(page,original);
});

entryBrowser('restart never overwrites another tab after this tab observed its save', async open => {
  const page = await open({seed:{[key]:await collectionRecord()}});
  await continueGame(page);
  const before = await disk(page), game = await snapshot(page);
  await page.locator('#reset').evaluate(button => button.click());
  await page.locator('#entry-begin:visible:enabled').waitFor();
  const writer = await open();
  assert.deepEqual(await disk(writer),before);
  await confirmNew(writer);
  await writer.locator('#entry-begin').click();
  await active(writer);
  const committed = await assertFresh(writer,before);
  assert.notEqual(committed.raw,before.raw);
  await titleError(page);
  assert.equal(await page.locator('#entry-begin').isVisible(),false);
  await page.locator('#entry-begin').evaluate(button => button.click());
  assert.deepEqual(await disk(page),committed);
  assert.deepEqual(await snapshot(page),game);
  await page.locator('#entry-recheck').click();
  await continueGame(page);
  assert.deepEqual(await snapshot(page),await snapshot(writer));
  assert.deepEqual(await disk(page),committed);
});

for (const text of ['broken', JSON.stringify({version:5})]) {
  entryBrowser('invalid debug import leaves a healthy game usable: ' + text, async open => {
    const page = await open({seed:{[key]:await collectionRecord()}});
    await continueGame(page);
    const before = await disk(page), game = await snapshot(page);
    assert.equal(await fileProbe(page,'restore-file',text),1);
    await page.locator('#storage-notice:visible').waitFor();
    assert.match(await page.locator('#storage-notice').textContent(), /読み込めません/);
    const d = await diagnostics(page);
    assert.equal(d.canSave,true);
    assert.equal(d.sessionActive,true);
    assert.deepEqual(await snapshot(page),game);
    assert.deepEqual(await disk(page),before);
    await page.locator('#open-ledger').click();
    await page.locator('#action-dialog[open][data-kind=ledger]').waitFor();
    const persisted = await persistPausedClockChange(page);
    assert.equal(persisted.revision,before.revision+1);
    assert.equal(persisted.raw,JSON.stringify({...JSON.parse(before.raw),userPaused:false}));
    assert.equal((await diagnostics(page)).lastSaveError,null);
    assert.deepEqual(await snapshot(page),game);
  });
}

entryBrowser('debug import is inaccessible outside debug mode', async open => {
  const owner = await open();
  await newGame(owner);
  const baseline = await disk(owner);
  for (const choice of [
    {query:''},
    {path:production, query:'?debug=1&preview=1'},
    {query:'?debug=1&preview=1'},
  ]) {
    const page = await open(choice);
    const preview = choice.path === undefined && choice.query.includes('preview=1');
    if (!preview) {
      assert.equal(await page.evaluate(() => !!window.amberPlacement),false);
      if (choice.path) await newGame(page); else await continueGame(page);
      assert.equal(await page.locator('#recovery-import').evaluate(node => node.hidden),true);
    }
    assert.equal(await page.locator('#entry-transfer').isVisible(),false);
    if (choice.path === production) {
      assert.equal(await page.locator('meta[name=ambertime-channel]').getAttribute('content'),'production');
      assert.equal(await page.locator('a[href*="v69-legacy-entry.html"]').count(),0);
    }
    const pageBaseline = await disk(page);
    for (const id of ['restore-file','entry-load-file']) {
      assert.equal(await fileProbe(page,id,baseline.raw),0);
    }
    assert.equal(await page.evaluate(() => window.entryFileReads),0);
    assert.deepEqual(await disk(page),pageBaseline);
    assert.deepEqual(await disk(owner),baseline);
    await page.close();
  }
});

for (const oldKey of ['sukimastock.ambertime.placement-trial.v1','sukimastock.ambertime.wholesale.v20']) {
  entryBrowser('legacy key is exportable, never auto-converted or deleted: ' + oldKey, async open => {
    const raw = 'original legacy 日本語\n';
    const legacy = await open({legacy:true,seed:{[oldKey]:raw}});
    assert.equal(await snapshot(legacy),null);
    assert.equal(await local(legacy,oldMainKey),null);
    assert.equal(await exportText(legacy),raw);
    await confirmNew(legacy);
    assert.equal(await local(legacy,oldMainKey),null);
    await legacy.locator('#entry-begin').click();
    await active(legacy);
    // The archived client advances in an empty distillery. Pause its own clock
    // before comparing the old bytes across work in the current client.
    await legacy.locator('#toggle-time').evaluate(button => button.click());
    const oldMain = await local(legacy,oldMainKey);
    const archived = JSON.parse(oldMain);
    assert.equal(archived.version,8);
    assert.equal(archived.userPaused,true);
    assert.equal((await diagnostics(legacy)).clockPending,false);
    assert.equal(await local(legacy,oldKey),raw);
    const current = await open();
    assert.deepEqual(await disk(current),{raw:undefined,revision:0});
    assert.equal(await current.locator('#entry-continue').isVisible(),false);
    assert.equal(await current.locator('#entry-export').isVisible(),false);
    const localKey = oldKey.replace('.ambertime.','.local-ambertime.');
    const writer = await open();
    const localRaw = 'scoped ' + raw;
    assert.equal(await scopedLegacy(writer,localKey,localRaw),localRaw);
    await titleError(current);
    await current.locator('#entry-recheck').click();
    assert.equal(await exportText(current),localRaw);
    assert.deepEqual(await disk(current),{raw:undefined,revision:1});
    await confirmNew(current);
    await current.locator('#entry-begin').click();
    await active(current);
    await assertFresh(current,{revision:1});
    assert.equal(await scopedLegacy(current,localKey),localRaw);
    assert.equal(await local(current,oldKey),raw);
    assert.ok(await local(current,oldMainKey) === oldMain,'v69 changed the paused old Web save');
    await current.close();
    await legacy.close();
  });
}

entryBrowser('legacy-key concurrent change prevents confirmed replacement', async open => {
  const oldKey = 'sukimastock.ambertime.placement-trial.v1';
  const stale = await open({legacy:true,seed:{[oldKey]:'old'}});
  const other = await open({legacy:true});
  await confirmNew(stale);
  await other.evaluate(id => localStorage.setItem(id,'new from other tab'),oldKey);
  await stale.locator('#entry-begin').click();
  await titleError(stale);
  assert.equal((await diagnostics(stale)).lastSaveError.code,'conflict');
  assert.equal(await snapshot(stale),null);
  assert.equal(await local(stale,oldMainKey),null);
  assert.equal(await local(stale,oldKey),'new from other tab');

  const localKey = oldKey.replace('.ambertime.','.local-ambertime.');
  const current = await open({seed:{[localKey]:'scoped old'}});
  assert.equal(await exportText(current),'scoped old');
  const currentOther = await open();
  await confirmNew(current);
  assert.equal(await scopedLegacy(currentOther,localKey,'new scoped value'),'new scoped value');
  await titleError(current);
  assert.equal(await current.locator('#entry-begin').isVisible(),false);
  await current.locator('#entry-begin').evaluate(button => button.click());
  assert.deepEqual(await disk(current),{raw:undefined,revision:1});
  assert.equal(await scopedLegacy(current,localKey),'new scoped value');
  assert.equal(await local(current,oldKey),'new from other tab');
  await current.locator('#entry-recheck').click();
  assert.equal(await exportText(current),'new scoped value');
});
