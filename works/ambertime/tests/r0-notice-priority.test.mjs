import {cutBrowser} from './v69-cut-browser.mjs';
import {browserOptions, checkNoticePriority, checkNoticeRecovery} from './v69-notice-priority-browser.mjs';

// The case names identify the prior contracts. The v69 mapping preserves
// blocking review/decision handling and keeps staff and shop offers passive
// until selected, with a separate durable acknowledgement boundary.
cutBrowser('actual selection prefixes preserve tasting/decision then staff→trade→shop→generation→fill→map priority and save before publication',
  checkNoticePriority, browserOptions());
cutBrowser('notice save failure rolls back each candidate and publishes no notice or map; hidden and denied-save prevent formal notice writes',
  checkNoticeRecovery, browserOptions());
