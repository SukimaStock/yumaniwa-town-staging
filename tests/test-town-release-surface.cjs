// Default: Staging. For a proposed town-only release, pass candidate and
// previously published checkout paths. Neither checkout is modified.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const [candidate, published] = process.argv.slice(2);
assert.equal(!!candidate, !!published, 'supply both candidate and published roots');
const root = candidate || path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const gate = read('developer-access.js');
const main = read('main.js');
assert.match(main, /var DEV_MODE_ENABLED\s*=\s*false;/);
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="\.\/([^"?]+)/g)].map(m=>m[1]);
assert(scripts.includes('main.js') && scripts.indexOf('developer-access.js') > scripts.indexOf('main.js'));
assert(scripts.includes('town-analytics.js'));

function access(hostname, pathname, search, expected) {
    const button = candidate ? null : {hidden:true};
    const env = {
        DEV_MODE_ENABLED:false, URLSearchParams, location:{hostname,pathname,search},
        document:{getElementById:id=>id==='btn-debug-toggle'?button:null}
    };
    env.window = env;
    vm.runInNewContext(gate, env);
    assert.equal(env.DEV_MODE_ENABLED,expected,pathname+search);
    if (button) assert.equal(button.hidden,!expected);
}
for (const query of ['', '?dev=1&debugMap=1&loadTrace=1']) {
    access('sukimastock.github.io','/yumaniwa-town/',query,false);
    access('sukimastock.github.io','/yumaniwa-town',query,false);
}
if (!candidate) {
    for (const path of ['/yumaniwa-town-staging/', '/yumaniwa-town-staging']) {
        for (const query of ['', '?dev=0', '?debugMap=1', '?dev=true']) {
            access('sukimastock.github.io',path,query,false);
        }
        access('sukimastock.github.io',path,'?dev=1',true);
    }
    access('yumaniwa.town','/','?dev=1',false);
    access('localhost','/','?dev=1',true);
    access('localhost','/yumaniwa-town/','?dev=1',false);
    assert.match(html, /<button\b[^>]*\bhidden\b[^>]*id="btn-debug-toggle"/);
    assert.match(html, /<meta\b[^>]*noindex,nofollow[^>]*name="robots"/);
    console.log('PASS staging isolation and production developer gate');
} else {
    assert.doesNotMatch(html, /noindex|nofollow|btn-debug-toggle|\.\/lab\/|town-creation-draft|map-factory\/zip/i);
    assert.match(html, /href="\.\/shinpo\/"/);
    assert(fs.existsSync(path.join(root,'shinpo/index.html')));
    const preserved = ['robots.txt','sitemap.xml','town-analytics.js','BingSiteAuth.xml',
        ...fs.readdirSync(published).filter(name=>/^google[\da-f]+\.html$/i.test(name))];
    assert(preserved.length > 4, 'published site verification file missing');
    for (const file of preserved) {
        assert.equal(read(file),fs.readFileSync(path.join(published,file),'utf8'),file);
    }
    console.log('PASS town-only release surface and preserved production files');
}
