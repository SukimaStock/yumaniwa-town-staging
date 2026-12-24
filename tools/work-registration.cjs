#!/usr/bin/env node
'use strict';
// Trusted staging checkouts only. No network, writes, browser or production lookup.
// The contract is independently reviewed. Never rebuild it from a failing candidate.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const release = require('./release-validator.cjs');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const evaluate = (code, context = {}) => vm.runInNewContext(code, context, {timeout:1500});
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = a => [...a].sort();
const valid = s => typeof s === 'string' && s.trim().length > 0;
const base = 'https://example.invalid/staging/';
const canonical = 'https://yumaniwa.town/';
const deskPath = 'works/yumaniwa-tourist-desk/index.html';
function part(text, start, end) {
    const i = text.indexOf(start), j = text.indexOf(end, i + start.length);
    if (i < 0 || j < 0) throw Error('検査対象の構造を確認 ' + start);
    return text.slice(i + start.length, j);
}

function audit(load = read, works = release.readWorks(root)) {
    const errors = [];
    const check = (ok, id, note) => { if (!ok) errors.push(id + '｜' + note); };
    const {destinations:rows, profiles} = JSON.parse(load('tools/work-registration.json'));
    const open = works.filter(w => w.status === 'open');
    const ids = kind => rows.filter(r => r.kind === kind).map(r => r.id);
    const local = ids('work'), places = ids('place'), games = rows.filter(r => r.kind !== 'place');
    const routes = load('work-routes.js'), town = load('town-pixel.js');
    const book = JSON.parse(part(routes,'const book = ',';'));
    const external = evaluate('new Map(' + part(routes,'const outside = new Map(',');') + ')');
    const wanted = new Set([...open.map(w=>w.id),...external.keys(),...games.map(r=>r.id)]);
    check(wanted.size <= 15, '*', '16作品目。端末の収容数と住所録の改頁を作者と相談');
    check(Math.max(places.length,Object.keys(book.place).length) <= 7, '*', '施設頁の収容数を作者と相談');
    for (const key of ['id','slug']) check(new Set(rows.map(r=>r[key])).size === rows.length,'*', key+' 重複');
    for (const w of open) check(local.includes(w.id),w.id,'公開作品が登録要件にありません');
    check(equal(sorted(local),sorted(open.map(w=>w.id))),'*','町内作品とopen集合');
    check(equal(sorted(ids('outside')),sorted(external.keys())),'*','外部作品の埋め込み一覧');
    for (const kind of ['work','outside','place']) {
        check(equal(Object.keys(book[kind]),ids(kind)),kind,'住所の登録順と対象ID');
        const p = profiles[kind];
        check(p?.stamp === ({work:'play',outside:'display',place:null})[kind] &&
            p.label === (kind==='work') && p.ticket === (kind!=='place'),kind,'適用条件');
    }
    const doors = evaluate('const alley = '+part(routes,'const alley = ', 'function arrival(')+';doors');
    const shelves = evaluate('('+part(town,'const shelves=','const inks')+')');
    const shelfRows = Object.entries(shelves).flatMap(([scene,list])=>list.map(([id,...xy])=>({id,scene,xy})));
    const labels = load('assets/shop-labels.js');
    const stock = evaluate('('+part(labels,'const stock=','const font=')+')');
    const evidence = part(routes,'function evidence(', 'function observe(');
    for (const [name,keys] of [['帰町先',doors.keys()],['棚',shelfRows.map(s=>s.id)],['マッチラベル',Object.keys(stock)]])
        check(equal(sorted(keys),sorted(local)),'*',name+'の対象一覧');
    const ctx = {URL,document:{currentScript:{src:base+'work-routes.js'}},WORKS:works,getWorkById:id=>works.find(w=>w.id===id)};
    ctx.window=ctx;
    evaluate(routes,ctx);
    const cabinet = load('assets/patavision-20/index.html');
    const data = JSON.parse(part(cabinet,'const data=',',urls='));
    const eng = JSON.parse(part(cabinet,'const entries=','\n]')+']');
    const dest = evaluate(part(cabinet,'data.dest=',';'), {records:ctx.TownRecords});
    for (const key of [data.names,data.codes,eng,dest]) check(key.length===games.length,'*','端末のカード数');
    const desk = load(deskPath);
    const page = JSON.parse(part(desk,'function ledgerPage(){return ',';}\n'));
    const ledger = part(page,'<script>','async function copyAddress');
    for (const lang of ['ja','en']) {
        const result = evaluate(ledger+';pages.map(p=>p.map(id=>({id,...entry(id)})))',{
            parent:{parent:{},document:{documentElement:{lang}}},document:{addEventListener(){}},
            window:{addEventListener(){}},localStorage:{getItem:()=>null}
        });
        check(result.length===4 && result.every((p,i)=>p.length<=(i===3?7:5)) &&
            equal(result[3]?.map(e=>e.id),places) && result.flat().length===rows.length,lang,'住所録の頁割り');
        const flat=result.flat();
        rows.forEach(({id,slug,kind,...r},i)=>{
            const e=flat[i], url=canonical+slug;
            check(e?.id===id && valid(r[lang]) && e.name===r[lang] && valid(e.mark) &&
                e.url===url && e.visit===(kind==='outside'?url:url+'?lang='+lang),id,'住所録 '+lang+' の名称・順番・図柄・コピー先・訪問先');
        });
    }
    for (const row of rows) {
        const {id,slug,kind,card}=row;
        if (!/^[a-z0-9-]+$/.test(slug)) {check(false,id,'短縮住所の形式');continue;}
        check(book[kind]?.[id]===slug,id,'正式住所');
        const url=kind==='place'?ctx.TownRoutes.publicPlace(id):ctx.TownRoutes.publicPlay(id);
        check(url===canonical+slug,id,'公開用URL');
        try {
            const location=new URL(slug+'/?lang=en',base);
            let target;
            location.replace=u=>{target=new URL(u)};
            evaluate(part(load(slug+'/index.html'),'<script>','</script>'),{URL,location,history:{state:null}});
            check(kind==='outside'?target?.href==='https://sukimastock.itch.io/'+id:
                target?.href===base+'?lang=en&'+kind+'='+id,id,'短縮住所の転送');
        } catch {check(false,id,slug+'/index.html の入口を確認');}
        if (kind==='place') continue;
        const i=card-1;
        check(games[i]===row && data.names[i]===row.caption && data.codes[i]?.length>0,id,'端末番号・表題・カード');
        check(eng[i]?.[0]===row.english && eng[i].length>1 && eng[i].every(valid),id,'端末の英文');
        check(valid(data.guide[i]?.guideLine)||cabinet.includes('data.guide['+i+']={guideLine:"') &&
            !cabinet.includes('data.guide['+i+']={guideLine:""'),id,'端末の和文');
        const entry=new URL(dest[i],base+'assets/patavision-20/index.html').href;
        check(ctx.TownRecords.idForEntry(entry)===id,id,'端末からの起動先と記念券の作品ID');
        if (kind==='outside') {
            check(entry===external.get(id) && routes.includes('const waitForDisplay = remote && host.hidden'),id,'外部の表示成立判定');
            continue;
        }
        check(equal(doors.get(id),row.door) && !!row.door,id,'帰町先の地区・座標');
        const shelf=shelfRows.find(s=>s.id===id);
        check(shelf && shelf.scene===row.door?.[0] && equal(shelf.xy,row.shelf),id,'マッチ箱の地区・座標');
        const plate=stock[id];
        check(plate?.[0]===i && valid(plate[1]) && plate[2]?.length>0 && plate[2].every(valid),id,'マッチラベルの版');
        check(evidence.includes("case '"+id+"':"),id,'遊戯印の開始判定');
    }
    const ticket=load('assets/patavision-20/ticket.js'), analytics=load('town-analytics.js');
    check(/W:\s*data\.dest\.map[\s\S]*?url:\s*TownRoutes\.publicPlay\(entryId\(path\)\)/.test(cabinet)
        && ticket.includes('url=W[idx].url') && cabinet.includes('printer?.issue(state.i)'),'*','記念券の住所・発券');
    check(town.includes('TownShopLabels.offer(') && labels.includes('clipboard.writeText(url)'),'町','ラベルの受渡し');
    for(const [source,names,hook] of [
        [labels,['Match Label Take','Match Label Copy'],'trackTownPaperGoal?.('],
        [ticket,['Ticket Take','Ticket Copy'],'ticketGoal('],
        [desk,['Ledger Open'],'trackTownPaperGoal?.('],
        [page,['Ledger Copy','Ledger Visit'],'trackTownPaperGoal?.('],
        [analytics,['Direct Work Ready','Direct Town Return','Direct Town Explore'],'track(']
    ]) for (const n of names) {
        check(source.split(hook+"'"+n+"'").length===2 && analytics.includes("'"+n+"'"),n,'計測名と呼び出し箇所');
    }
    check(ticket.includes('parent.trackTownPaperGoal?.(name,body)') && page.includes("a.hash='ym-ledger'") &&
        analytics.includes("=== '#ym-ledger'"),'*','記念券の中継・住所録経由の除外');
    return errors;
}


// Intake reports facts and pending decisions, never permission to promote.
function intake(id, works, registry, lifecycle) {
    if(!/^[a-z0-9][a-z0-9-]*$/.test(id||'') && !registry.destinations.some(r=>r.kind==='place' && r.id===id)) throw Error('--plan <作品ID>');
    const item=registry.destinations.find(r=>r.id===id);
    const work=works.find(w=>w.id===id);
    const entry=lifecycle.works.find(w=>w.id===id);
    const games=registry.destinations.filter(r=>r.kind!=='place');
    const todo=[];
    if (!item) {
        const collision=registry.destinations.find(r=>r.slug===id);
        if(collision) todo.push('AI｜住所 /'+id+' は '+collision.id+' が使用中。別候補を用意');
        todo.push('AI｜原本・セーブキー・依存素材・既存の決定を照合し、未決分だけ整理');
    }
    if(!item && games.length>=15) todo.push('作者相談｜端末は15枠。16作品目の置き方、住所録の改頁を決める。既存枠は転用しない');
    if(!item) todo.push('作者相談｜作品名・町内か外部か・地区・店先・短い住所・遊戯成立点の未決分');
    if(!item || item.kind==='work') {
        if(!work) todo.push('AI｜作品データと入口の候補を作成');
        if(!entry) todo.push('AI｜探索・昇格の状態と素材の所在を確認');
        if(work?.status!=='open') todo.push('AI｜公開範囲の承認を照合。非公開の作品を自動で開かない');
    }
    if(!item) todo.push('AI｜決定後に登録要件を作成。アドレス・印・棚・券・日英・計測の適用先を確認');
    if(item?.kind==='outside') todo.push('AI｜外部転送・埋め込み表示成立・失敗時の未記録を確認');
    if(item?.kind==='work') todo.push('AI｜店先・端末・直リンクでタイトル退出と実プレイ、帰町、保存、再取得を比較');
    todo.push('AI｜登録検査と既存公開検査、staging配信確認。未確認の実機・外部設定は別記');
    todo.push('作者相談｜未決の意匠・紹介文・公開時期・本番反映範囲だけを相談。承認済みの判断は引き継ぐ');
    return {id,title:work?.title||item?.ja||entry?.title||null,visibility:work?.status||null,
        lifecycle:entry?.status||null,registration:item||null,requirements:registry.profiles[item?.kind]||null,
        capacity:{works:games.length,places:registry.destinations.length-games.length},todo};
}
module.exports={audit,intake};
if(require.main===module) {
    try {
        const works=release.readWorks(root);
        const registry=JSON.parse(read('tools/work-registration.json'));
        const ids=works.filter(w=>w.status==='open').map(w=>w.id);
        if(process.argv[2]==='--plan' && process.argv.length===4) {
            const report=intake(process.argv[3],works,registry,JSON.parse(read('data/work-lifecycle.json')));
            report.gaps=audit(read,works);
            console.log(JSON.stringify(report,null,2));
            if(report.gaps.length) process.exitCode=1;
        } else if(process.argv.length===2) {
            const errors=audit(read,works);
            // Extra dynamic scope. Never infer a production publication set from staging.
            const result=release.validate({env:'staging',root,ids});
            for(const e of result.results.filter(x=>['FAIL','HQ_REQUIRED'].includes(x.status)))
                errors.push(e.work+'｜'+e.check+' '+e.message);
            console.log('staging open:',ids.join(','),'destinations:',registry.destinations.length,result.summary);
            for(const error of errors) console.error('FAIL',error);
            if(errors.length || result.exitCode) process.exitCode=1;
            else console.log('PASS 登録照合。実機・外部設定・本番公開は別判定');
        } else throw Error('node tools/work-registration.cjs [--plan <id>]');
    } catch(e) {console.error('FAIL 登録検査',e.message);process.exitCode=2;}
}
