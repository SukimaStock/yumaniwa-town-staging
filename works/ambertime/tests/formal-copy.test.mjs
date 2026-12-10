import {cutBrowser, collectionRecord, fillDialog} from './v69-cut-browser.mjs';
import vm from 'node:vm';
import {checkDelivery} from './v69-delivery.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {STAGES,mapStep} from '../world-map-view.mjs';
import {BREWING_CARDS,brewingCardsMarkup} from '../brewing-cards.mjs';
import {shopOrderMarkup} from '../shop-order-view.mjs';
import {spiritReadoutView} from '../spirit-readout-view.mjs';
const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
const app=read('shop-app.mjs'),html=read('index.html'),placement=read('placement-ui.mjs');
const manifest=JSON.parse(read('design/formal-copy/approved-copy.json'));
const section=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,'context exists: '+start);return app.slice(a,b);};
const contains=(source,labels)=>{for(const label of labels)assert.ok(source.includes(label),'expected contextual display: '+label);};

test('approved manifest enumerates all 103 grouped decisions and separate map/adoption scope',()=>{
 assert.equal(manifest.entries.length,103);assert.equal(manifest.count.approvedGroupedItems,103);assert.equal(manifest.count.expandedStringChanges,106);
 assert.deepEqual(manifest.entries.map(x=>x.id),Array.from({length:103},(_,i)=>'copy-'+String(i+1).padStart(3,'0')));
 for(const entry of manifest.entries){assert.ok(entry.scope&&entry.preserveNotes&&entry.expectedCallSite,entry.id);for(const path of entry.expectedCallSite.match(/works\/ambertime\/[\w.-]+/g)??[])assert.ok(fs.existsSync(new URL('../'+path.split('/').at(-1),import.meta.url)),entry.id+' source exists');}
 assert.equal(manifest.count.mapChangeAdditional,1);assert.equal(manifest.formalAdoption.id,'placement-formal');
});
cutBrowser('heading-backed selection shortens only visible names and keeps exact recipe labels',async open=>{
 assert.deepEqual(BREWING_CARDS.map(x=>x.label),['ふつうの麦芽','ピート麦芽','短い発酵','長い発酵']);
 const cards=brewingCardsMarkup({labConnection:{cards:{malt:'plain',ferment:'short'}},operations:[]});
 const labels=['ふつう','ピート','短め','長め'];
 for(const label of labels)assert.ok(cards.includes('<span class="brewing-name">'+label+'</span>'));
 assert.equal(spiritReadoutView({phase:'estimate',litres:1,axes:[]}).kind,'ここまで');
 assert.equal(spiritReadoutView({phase:'confirmed',litres:1,phrase:'',axes:[]}).hidden,true);
 contains(html,['id="go-distill" type="button">蒸留室','画面を離れると停止']);
 const page=await open();
 const resources=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname));
 assert.deepEqual(resources.filter(x=>/\.m?js$/.test(x)).map(x=>x.split('/').pop()),['game.js','formal-storage.mjs']);
 await page.locator('#start-distill').tap();
 const dialog=page.locator('#action-dialog[open]');
 assert.deepEqual(await dialog.locator('.brewing-name:visible').allTextContents(),labels);
 assert.deepEqual(await dialog.locator('.flavor-cards h3').allTextContents(),['麦芽','発酵']);
 assert.equal(await dialog.locator('[data-action=flavor-start]').innerText(),'決める');
 assert.ok(await dialog.locator('.brewing-icon').evaluateAll(nodes=>nodes.length===4 && nodes.every(c=>
   c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3 && v))));
 const result=await open(await collectionRecord());
 await result.locator('#distill-glass').tap();
 await fillDialog(result);
 assert.equal(await result.locator('#dialog-title').innerText(),'蒸留結果');
 assert.match(await result.locator('.fill-volume:visible').innerText(),/^原酒\s*[0-9.]+\s*L$/);
 assert.equal(await result.locator('#spirit-readout:visible').count(),0);
 assert.equal(await result.locator('.fill-result-phrase:visible').count(),1);
});

cutBrowser('staff and ledger displays keep contextual short labels and important operation distinctions',async open=>{
 // Supplement the visible ledger and hire checks with the infrequent states
 // of existing reservations. No assumptions about neighbouring declarations.
 const runtime=read('v69/game.js').replace(/\\u([a-f\d]{4})/gi,(_,code)=>String.fromCharCode(parseInt(code,16)));
 contains(runtime,['依頼期間','今回だけ','続ける','3回まで','たるなし','予約取消','自分で行う',
   '次の代へ引き継ぐ','先に共通設定を保存','原酒が1本分足りません','保存しました','保存済み']);
 assert.match(runtime,/<label[^>]*for="bottling-mode"[^>]*>共通設定<\/label>/);
 const record=vm.runInNewContext(read('v69/preview-cases-b.js')+';amberTimePreviewCasesB["valley-successor"]');
 assert.ok(record);
 const page=await open(JSON.stringify({...JSON.parse(record),userPaused:true}));
 await page.waitForFunction(()=>window.amberPlacement?.diagnostics().entryView==='playing');
 for(let i=0;i<10 && await page.locator('#action-dialog[open]').count();i++){
   await page.locator('[data-action=map-continue]:visible, #close-dialog:visible').first().tap();
 }
 const dialog=page.locator('#action-dialog[open]');
 const tap=action=>dialog.locator('[data-action='+action+']').first().tap();
 const section=id=>dialog.locator('[data-action=ledger-section][data-id='+id+']').tap();
 const words=async labels=>contains((await dialog.innerText()).replace(/\s/g,''),labels);
 await page.locator('#open-ledger').tap();
 await dialog.locator('.ledger-sections').waitFor();
 assert.deepEqual(await dialog.locator('.ledger-sections button:visible').allTextContents(),['仕込み','たる','発売','取扱店']);
 await words(['歩み','これまでの売上','維持費累計']);
 await section('recipes');
 await words(['手動仕込み','味わいの地図']);
 await section('shops');
 await dialog.locator('[data-action=ledger-shop-open]').filter({hasText:'太陽食堂'}).tap();
 await dialog.locator('.ledger-shop-detail').waitFor();
 await words(['納品計','入金','初回納品','直近納品']);
 await page.keyboard.press('Escape');
 await section('releases');
 await tap('ledger-release');
 const archive=dialog.locator('.ledger-release-archive');
 assert.equal(await archive.evaluate(d=>d.open),false);
 await archive.locator(':scope > summary').tap();
 await words(['詳しい記録','元のたる','試飲熟成','取扱店へ納品','入金','ビン詰め本数','在庫']);
 await page.keyboard.press('Escape');
 await page.keyboard.press('Escape');
 await page.locator('#open-staff-panel').tap();
 await words(['ビン詰め担当者','採用費£20','給料£2／回','待機中は無料']);
 assert.equal(await dialog.locator('[data-action=staff-opportunity-hire]').innerText(),'採用する');
 assert.equal(await dialog.locator('[data-action=staff-opportunity-later]').innerText(),'戻る');
});
test('bottling and placement copy removes duplicate quantity and preserves operations',()=>{
 assert.ok(!app.includes('id="bottle-selected"'));contains(app,["'ビン詰め後 '+money", "'残り '+q.remaining"]);
 contains(placement,['希望 ','希望 0本','ひとつ戻す','全部分け直す','これで決める']);assert.ok(!placement.includes('今月の希望'));
 contains(section("}else if(kind==='shop-offer')","}else if(kind==='decision')"),["button('受ける','shop-accept'","button('断る','shop-decline'","button('あとで','shop-later'","shopOfferNext(offer.shopId)","この店にお酒を置けるようになります。"]);
});
test('manual town and automatic order displays remain distinct without mutating recorded facts',()=>{
 const state={core:{month:12},placement:{version:1},shopDemand:{lastOrders:[{shopId:'town-liquor',month:12,requested:2,shipped:2,unmet:0,reason:'fulfilled'},{shopId:'supermarket',month:12,requested:10,shipped:0,unmet:10,reason:'insufficient-stock'}]}},raw=JSON.stringify(state);
 assert.equal(shopOrderMarkup(state,'town-liquor'),'');const result=shopOrderMarkup(state,'supermarket',{monthLabel:()=> '1年1月'});
 contains(result,['1年1月</p>','注文 10本','発送なし','在庫不足']);assert.equal(JSON.stringify(state),raw);
 assert.ok(!/setTimeout\(|requestAnimationFrame\(|localStorage|structuredClone\(/.test(read('shop-order-view.mjs')));
});
test('map symbols use conventional direction, accessible names, current name and unlocked bounds',()=>{
 assert.deepEqual(STAGES,['蒸留所','近所','町','地方','日本','地球']);
 const map=section("}else if(kind==='world-map')","}else if(kind==='staff-manager')");
 contains(map,["button('−','world-map-out'",'worldMapStage>=mapViewMax()', 'aria-label="縮小"',"button('＋','world-map-in'",'worldMapStage===1','aria-label="拡大"','MAP_STAGES[worldMapStage-1]',"introduction?'つづける':'戻る'"]);
 contains(app,["a==='world-map-out'?'out':'in'"]);
 for(let max=1;max<=6;max++)for(let current=1;current<=max;current++){assert.equal(mapStep(current,'out',max),Math.min(current+1,max));assert.equal(mapStep(current,'in',max),Math.max(current-1,1));}
});
test('ordinary URL uses native store market and preserves legacy placement details',()=>{
 contains(app,['const placementEnabled=true;','export const SAVE_KEY=FORMAL_SAVE_KEY','nativeModel.newWorldNetworkDistillery(seed)','placementUI.markup(id']);
 const product=section("}else if(kind==='product'){","if(kind==='product')body=shopStartedMarkup()+body;");
 assert.ok(!/D\.listBottles|button\([^\n]*'list'|sales-destination-choice|自家販売を始める/.test(product));
 contains(product,["x.shop.id!=='town-liquor'",'departmentDestination','releaseComparisonButton','<summary>価格</summary>']);
});
test('cache reader chain updates every changed helper and worker entry',()=>{
 checkDelivery(['readSession','serializeSession','initializeCaskSlots','shopOrderMarkup','caskDetailProfile',
   'spiritReadoutView','historyRecordView','ledgerView','createPlacementUI','flavorTypeView'],
   ['.fill-result-phrase','.ledger-release-row','.market-bottle']);
});
