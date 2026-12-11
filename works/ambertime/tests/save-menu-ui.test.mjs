import {cutBrowser} from './v69-cut-browser.mjs';
import {saveMenuStates, separatedExportAndReset} from './v69-save-menu-browser.mjs';

const options = {engine:process.env.AMBER_ECONOMY_ENGINE ?? 'chromium'};

cutBrowser('save menu distinguishes a validated record, no record, storage failure and preview',
  saveMenuStates,options);
cutBrowser('export and reset are separate, while actionable transition stays outside archived options',
  separatedExportAndReset,options);
