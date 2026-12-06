/** Rebuild the read-only map snapshot. No game entry, model or storage is executed. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const source = readFileSync(new URL('../ambertime/v69/game.js', import.meta.url), 'utf8');
const expected = '269e72bc8c1bfad1e21e40b4c9d20c5f8f04a446';
const expectedSHA256 = '2e4ab5d811d6a1c9fa18c69497886987333690cdea10f5a8e56baa76bc489362';
if(createHash('sha256').update(source).digest('hex') !== expectedSHA256) throw new Error('Source SHA256 mismatch.');
const gitBlob = createHash('sha1').update(`blob ${Buffer.byteLength(source)}\0`).update(source).digest('hex');
if (gitBlob !== expected) throw new Error('Baseline changed; choose and review a new source commit before re-extracting.');
const between = (start, end) => {
 const a=source.indexOf(start); const b=source.indexOf(end,a+start.length);
 if(a<0||b<0)throw new Error(`Missing source boundary: ${start}`);
 return source.slice(a,b).trimEnd();
};
const fn = name => {
 const pattern = new RegExp('^function '+name+'\\([^]*?^}', 'm');
 const value = source.match(pattern)?.[0];
 if(!value)throw new Error(`Missing source function: ${name}`);
 return value;
};
const blocks = [
 between('var __getOwnPropNames', 'var __export'),
 between('// run18/src/ambertime/map-grid.mjs', '// run18/src/ambertime/local-direct-market.mjs'),
 between('var OFFICE_LIST, OFFICE_BY_ID, STORE_CANDIDATES', '// run18/src/ambertime-flavor-lab-v02/model.mjs'),
 between('// run18/src/ambertime/experiments/world-map/v01/rpg-atlas.json', '// run18/src/ambertime/map-scenery-view.mjs'),
 between('const compactSceneryCache', 'function mapButterfliesAllowed'),
 between('var offsets, esc8, motionDocuments;', '// run18/src/ambertime/world-map-view.mjs'),
 between('var seasonFor =', '// Local v57:'),
 fn('mapAmbientPixels'), fn('mapWildlifeSprite'), fn('mapWildlifeRandom'), fn('mapWildlifeSafe'), fn('mapWildlifeEpisode'),
 fn('marker'),
 'const recallShopExteriors = new Map();', fn('recallShopExterior')
];
const header = `// Generated from AmberTime v69 game.js at 7dc3c29cf834888fb44a5c91bc465edff76ccc35.\n// Original source Git blob ${expected}. Exact selected source blocks; no bootstrap.\n`;
const footer = `\ninit_map();\ninit_map_landmarks();\ninit_local_direct_market();\ninit_map_scenery_view();\nexport { GRID, MAP_CELL, SIZE, STAGES, rpg_atlas_default, renderMap, drawMapSeason, drawMapWeather, mapSeasonPalette, mapSeasonKey, mapWeatherKey, mapWeatherProtected, mapWeatherStaticPixels, mapWeatherMotionPixels, mapAmbientPixels, mapWildlifeSprite, mapWildlifeRandom, mapWildlifeSafe, mapWildlifeEpisode, drawMapScenery, drawMerchant, sceneryLayout, mapObservationBounds, landmarks, merchants, signs, paint, STORE_CANDIDATES, OFFICE_LIST, OFFICE_BY_ID, marker, recallShopExterior, seasonFor };\n`;
writeFileSync(new URL('./baseline-map.mjs',import.meta.url),header+blocks.join('\n\n')+footer);
console.log(JSON.stringify({snapshot:fileURLToPath(new URL('./baseline-map.mjs',import.meta.url)),sourceGitBlob:gitBlob,blocks:blocks.length}));
