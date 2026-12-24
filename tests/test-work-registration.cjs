'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {audit,intake}=require('../tools/work-registration.cjs');
const registry=require('../tools/work-registration.json');
const lifecycle=require('../data/work-lifecycle.json');
const root=path.join(__dirname,'..');
const works=require('../tools/release-validator.cjs').readWorks(root);
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const routes='work-routes.js',pv='assets/patavision-20/index.html',desk='works/yumaniwa-tourist-desk/index.html';
const labels='assets/shop-labels.js',analytics='town-analytics.js';
test('approved registrations match the current town',()=>assert.deepEqual(audit(),[]));
for(const [file,from,to,diagnostic] of [
    [routes,'"oden": "oden"','"oden": "wrong"','oden｜正式住所'],
    ['oden/index.html',"set('work','oden')","set('work','wrong')",'oden｜短縮住所'],
    [routes,"['oden', [alley,17,15]],",'','oden｜帰町先'],
    [routes,"case 'oden':","case 'wrong':",'oden｜遊戯印'],
    [labels,'"oden":[0','"wrong":[0','oden｜マッチラベル'],
    ['town-pixel.js',"['oden',15,211],",'','oden｜マッチ箱'],
    [desk,'\\"oden\\":\\"oden\\"','\\"oden\\":\\"wrong\\"','oden｜住所録'],
    [pv,'../../works/oden/index.html','../../works/ambertime/index.html','oden｜端末から'],
    [pv,'url:TownRoutes.publicPlay(entryId(path))',"url:TownRoutes.publicPlay('ambertime')",'記念券の住所'],
    [pv,'おでんの具を鍋に並べる落ちものパズル。横一列、出汁がしみたら出来上がり。','','oden｜端末の和文'],
    [pv,'Line up the falling','','oden｜端末の英文'],
    [labels,"'Match Label Copy'","'Bad Copy'",'Match Label Copy｜'],
    [analytics,"'Direct Town Explore'","'Bad Explore'",'Direct Town Explore｜'],
    ['assets/patavision-20/ticket.js',"ticketGoal('Ticket Copy')",'','Ticket Copy｜'],
    [routes,'const waitForDisplay = remote && host.hidden','const waitForDisplay = false','dreamstravaganza｜外部'],
    ['giant/index.html','sukimastock.itch.io','example.invalid','a-giants-amusement｜短縮住所'],
    ['kanko/index.html',"'place','tourist_desk'","'place','other'",'tourist_desk｜短縮住所']
]) {
    test('reject missing or incorrect '+diagnostic,()=>{
        const source=read(file), changed=source.replace(from,to);
        assert.notEqual(changed,source,'fixture no longer matches '+file);
        const errors=audit(f=>f===file?changed:read(f),works);
        assert.ok(errors.some(e=>e.includes(diagnostic)),JSON.stringify(errors));
    });
}
test('new open work is discovered without extending a fixed command line',()=>{
    const candidate={id:'audit-new',title:'Audit New',status:'open'};
    const errors=audit(read,[...works,candidate]);
    assert.ok(errors.some(e=>e.includes('audit-new｜')));
    assert.ok(errors.some(e=>e.includes('16作品目')));
    assert.deepEqual(audit(read,[...works,{...candidate,status:'preparing'}]),[]);
});
test('intake separates author decisions, internal play and external display',()=>{
    const plan=id=>intake(id,works,registry,lifecycle);
    assert.equal(plan('oden').requirements.stamp,'play');
    assert.equal(plan('a-giants-amusement').requirements.stamp,'display');
    assert.equal(plan('tourist_desk').requirements.ticket,false);
    assert.ok(plan('audit-new').todo.some(t=>t.includes('16作品目')));
    assert.throws(()=>plan('../invalid'));
});
