import {cutBrowser} from './v69-cut-browser.mjs';
import {verifyEconomyPublication, verifyPlacementRollback} from './v69-economy-boundary-browser.mjs';
import {checkMonthlyRollback, checkFillRollback} from './v69-month-economy-browser.mjs';
import {registerStaffNoticeRecovery} from './v69-staff-notice-browser.mjs';
import {actionSaveMetadata, legacyAndBlockedDialogs, legacySaveGate, recoveryExport} from './v69-save-menu-browser.mjs';
const browserOptions = {engine:process.env.AMBER_ECONOMY_ENGINE ?? 'chromium', timeout:180000};
// The matching R0 case covers native conflict and failed readback.
cutBrowser('actual generic and market actions publish callbacks only after the candidate is saved',
 (open, context) => verifyEconomyPublication(open, context, {modes:['ok','quota','encode']}), browserOptions);

cutBrowser('actual monthly, fill and placement failures retain the last committed state', async (open, context) => {
 await checkMonthlyRollback(open, context);
 await checkFillRollback(open, context);
 await verifyPlacementRollback(open, context);
}, browserOptions);
cutBrowser('old-format migration gate cannot be bypassed by save, retry candidate, or generic action',
 legacySaveGate,browserOptions);
cutBrowser('pending legacy migration closes gameplay dialogs so backup controls remain reachable',
 legacyAndBlockedDialogs,browserOptions);
cutBrowser('action pause and elapsed metadata are saved before live publication and remain unchanged on failure',
 actionSaveMetadata,browserOptions);
cutBrowser('recovery closes the modal and exposes export without changing the committed game',
 recoveryExport,browserOptions);

registerStaffNoticeRecovery('failure during automatic staff notice cannot reopen a simultaneous trade offer in the same render');
