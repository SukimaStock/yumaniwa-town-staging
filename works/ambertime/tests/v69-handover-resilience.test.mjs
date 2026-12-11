import {cutBrowser} from './v69-cut-browser.mjs';
import {checkHandover, checkHandoverNoticeQuota} from './v69-handover-resilience-browser.mjs';

const options = {engine:process.env.AMBER_HANDOVER_ENGINE ?? 'chromium'};
cutBrowser('v69 handover: normal succession, keepsake, cold restore and continued play',
  (open, settings) => checkHandover(open, settings, 'normal'), options);
cutBrowser('v69 handover: pre-confirmation notice quota preserves the previous generation',
  checkHandoverNoticeQuota, options);
cutBrowser('v69 handover: final confirmation quota rolls back and can be retried once',
  (open, settings) => checkHandover(open, settings, 'quota'), options);
cutBrowser('v69 handover: quota then stale-tab conflict preserves the winner',
  (open, settings) => checkHandover(open, settings, 'quota-conflict'), options);
cutBrowser('v69 handover: stale-tab conflict then quota during recovered play preserves the winner',
  (open, settings) => checkHandover(open, settings, 'conflict-quota'), options);
