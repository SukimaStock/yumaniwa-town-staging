import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function loadMarket() {
  const runtime = new URL('../v69/', import.meta.url);
  const context = vm.createContext({console, structuredClone, Event, setTimeout, clearTimeout,
    document: {documentElement: {dataset: {}}, dispatchEvent() {}}});
  vm.runInContext('globalThis.window = globalThis', context);
  vm.runInContext(readFileSync(new URL('preview-cases-b.js', runtime), 'utf8'), context);
  const source = readFileSync(new URL('game.js', runtime), 'utf8');
  const entry = 'var caskSlots = [null, null, null, null];';
  assert.equal(source.split(entry).length, 2);
  vm.runInContext(source.replace(entry, `globalThis.market = {
    D: partner_orders_exports, brandReputation, shopCarriesBrand, planSales,
    successor() {
      return readSession(amberTimePreviewCasesB['valley-successor'], {
        enabled: true, restore: restoreDistillery4, monthMs: PARALLEL_PARAMETERS2.monthMs,
        stepMs: PARALLEL_PARAMETERS2.distillStepMs
      }).game;
    }
  }; return;`), context);
  return context.market;
}

test('an inherited cask under a new brand can use the original shop and wholesaler', () => {
  const market = loadMarket(), D = market.D;
  let game = D.enableShopProfiles(market.successor());
  const oldBrand = game.brands[0], oldReputation = market.brandReputation(game, oldBrand.id);
  const relations = JSON.stringify(game.shop.relations);
  const desk = game.regionalPartners.contracts.find(c => c.partnerId === 'trial-region-desk');
  const oldReleases = JSON.stringify(game.releases);
  game = D.bottleBranded(game, game.core.casks[0].id, {name:'朝凪', bottle:oldBrand.bottle, label:oldBrand.label}, 5);
  const release = game.releases.at(-1), productId = release.productId;
  assert.notEqual(release.brandId, oldBrand.id);
  assert.equal(JSON.stringify(game.releases.slice(0, -1)), oldReleases);
  assert.deepEqual(market.brandReputation(game, oldBrand.id), oldReputation);
  assert.equal(market.brandReputation(game, release.brandId).bonus, 0);
  assert.equal(market.shopCarriesBrand(game, {shopId:'department', brandId:oldBrand.id}, release.brandId), false);
  assert.equal(market.shopCarriesBrand({...game, brandIdentity:null}, game.shop.relations[0], release.brandId), false);
  game = D.listBottles(game, productId);
  game = D.assignStoreProduct(game, {productId, shopId:'town-liquor', count:2});
  assert.equal(JSON.stringify(game.shop.relations), relations);
  const quote = D.regionalDeliveryQuote(game, productId, desk.partnerId);
  assert.ok(quote.ok, quote.reason);
  const cash = game.core.cash;
  game = D.assignRegionalProduct(game, {productId, partnerId:desk.partnerId, contractId:desk.id, allocationId:quote.nextAllocationId, count:1});
  game = D.deliverRegionalProduct(game, {productId, partnerId:desk.partnerId, contractId:desk.id,
    allocationIds:[quote.nextAllocationId], deliveryId:quote.nextDeliveryId, routeVersion:1});
  const receipt = game.regionalDeliveries.recentReceipts.at(-1);
  assert.equal(receipt.releaseId, release.id);
  assert.equal(receipt.brandId, release.brandId);
  assert.equal(receipt.unitPrice, quote.unitPrice);
  assert.equal(Math.round((game.core.cash-cash)*100), Math.round(quote.unitPrice*100));
  assert.equal(JSON.stringify(game.regionalPartners.contracts.find(c => c.id === desk.id)), JSON.stringify(desk));
  const saved = D.serializeDistillery(game);
  const cold = loadMarket().D;
  assert.equal(cold.serializeDistillery(cold.restoreDistillery(saved)), saved);
});

test('two brands with identical bottles have separate monthly demand credit', () => {
  const {planSales} = loadMarket();
  const bottle = {age:24, price:18, count:20, roughness:0.22, character:0.42, wood:0.35};
  const established = {...bottle, id:7, marketBrandId:1, marketReputation:1.12};
  const newBrand = {...bottle, id:8, marketBrandId:2, marketReputation:1};
  const options = {month:1, seed:3};
  const first = planSales([established, newBrand], 'town-liquor', {}, options);
  assert.equal(first.groups.length, 2);
  const [oldGroup, newGroup] = first.groups;
  assert.equal(oldGroup.attempts, newGroup.attempts);
  assert.ok(Math.abs(oldGroup.probability / newGroup.probability - 1.12) < 1e-10);
  const second = planSales([established, {...newBrand, marketReputation:1.01}], 'town-liquor',
    first.ledger, {...options, month:2});
  assert.deepEqual(second.groups.map(g => g.key), first.groups.map(g => g.key));
  assert.ok(second.groups[1].probability > newGroup.probability);
  assert.throws(() => planSales([established, {...newBrand, marketReputation:1.01}],
    'town-liquor', first.ledger, options), /different conditions/);
});
