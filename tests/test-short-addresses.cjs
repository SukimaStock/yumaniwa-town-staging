// Independent approved ledger, including the terminal order.
const expectedSlugs = {
    "oden": "oden",
    "ambertime": "ambertime",
    "dotweather": "dotweather",
    "by-the-way": "bytheway",
    "pumpoko": "pumpoko",
    "orbit": "orbit",
    "diorama-calendar": "calendar",
    "coffee-factory": "coffee",
    "rojiura-masala": "masala",
    "steamclock": "steamclock",
    "junkissa-dive": "dive",
    "midnight-cola": "cola",
    "yakitori-wars": "yumado",
    "dreamstravaganza": "muso",
    "a-giants-amusement": "giant"
};
const places = {
    "leisure_catalog": "patavision",
    "tomogushi_alley_map": "tomogushi",
    "leisure_center_map": "leisure",
    "yumado_street_map": "yumado-street",
    "onsen_slope_map": "onsen",
    "recreation_road_map": "recreation",
    "tourist_desk": "kanko"
};
module.exports = {expectedSlugs,places};
if (require.main===module) {
    const {test}=require('node:test'),assert=require('node:assert/strict');
    const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
    const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    const external=new Set(['dreamstravaganza','a-giants-amusement']);
    for (const prefix of ['/','/yumaniwa-town-staging/']) {
        test('Static entrances, legacy links and campaign isolation at '+prefix,()=>{
            const root='https://example.org'+prefix;
            const seen=new Set();
            for (const [id,slug] of Object.entries({...expectedSlugs,...places})) {
                assert(!seen.has(slug));seen.add(slug);
                const html=read(slug+'/index.html');
                assert.match(html,/noindex/);
                const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
                let next;
                const location=new URL(root+slug+'/?work=fake&place=other&lang=en&utm_source=test#here');
                location.replace=url=>{next=url};
                vm.runInNewContext(script,{URL,location,history:{state:null}});
                if (external.has(id)) {
                    assert.equal(next,'https://sukimastock.itch.io/'+id);
                    continue;
                }
                const url=new URL(next);
                const key=Object.hasOwn(places,id)?'place':'work';
                assert.equal(url.origin+url.pathname,root);
                assert.deepEqual(Object.fromEntries(url.searchParams),{lang:'en',utm_source:'test',[key]:id});
                assert.equal(url.hash,'#here');
                const c={URL,URLSearchParams,location:url,document:{currentScript:{src:root+'work-routes.js'}}};
                c.window=c;vm.runInNewContext(read('work-routes.js'),c);
                const visible=c.TownRoutes.address(key,id);
                assert.equal(visible.href,root+slug+'?lang=en&utm_source=test#here');
                c.location=visible;
                if(key==='work')assert.equal(c.TownRoutes.requested(),id);
                assert.equal(c.TownRoutes.address('place','station_plaza').href,root+'?lang=en&utm_source=test#here');
            }
            assert.equal(seen.size,22);
        });
    }
}
if (require.main===module) {
    const {test}=require('node:test'),assert=require('node:assert/strict');
    const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
    test('Only a fresh same-tab reload restores a street origin',()=>{
        const script=fs.readFileSync(path.join(__dirname,'../oden/index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
        for(const [type,age,slug,restore] of [['navigate',0,'oden',false],['reload',0,'oden',true],['reload',70000,'oden',false],['reload',0,'coffee',false]]) {
            const location=new URL('https://example.org/t/oden/'), state={townVisit:'oden',townOrigin:{place:'station_plaza'}};
            let next,cleared=false;
            location.replace=url=>{next=url};
            location.reload=()=>{next='restored'};
            const history={replaceState:s=>assert.deepEqual(structuredClone(s),state)};
            const sessionStorage={getItem:()=>JSON.stringify({at:Date.now()-age,path:'/t/'+slug,state}),removeItem:()=>{cleared=true}};
            vm.runInNewContext(script,{URL,location,history,sessionStorage,performance:{getEntriesByType:()=>[{type}]}});
            assert(cleared);assert.equal(next,restore?'restored':'https://example.org/t/?work=oden');
        }
    });
}
