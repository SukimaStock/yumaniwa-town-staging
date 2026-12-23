const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const routes = read('work-routes.js')
const desk = read('works/yumaniwa-tourist-desk/index.html')
const js = JSON.parse(desk.split('function ledgerPage(){return ')[1].split(';}\n')[0]).split('<script>')[1].split('</script>')[0]
const key = 'yumaniwa.ledger.last.v1'
function setup(data = new Map(), denied = false) {
    const localStorage = {
        getItem(k){if(denied)throw Error('blocked');return data.get(k) ?? null},
        setItem(k,v){if(denied)throw Error('blocked');data.set(k,v)}
    }
    const window = {getWorkById:id=>({id,status:'open'})}
    const document = {currentScript:{src:'https://yumaniwa.town/work-routes.js'},addEventListener(){}}
    vm.runInNewContext(routes,{window,document,URL,localStorage,setTimeout,clearTimeout})
    const records = window.TownRecords
    function page(standalone=false) {
        const ctx = {window:{addEventListener(){}},document,parent:{parent:standalone?{}:window},localStorage}
        vm.runInNewContext(js.split('async function copyAddress')[0] + js.slice(js.indexOf('function openingPage()'), js.indexOf('render(openingPage())'))+';this.page=openingPage()',ctx)
        return ctx.page
    }
    function play(id, persist=true, input=true) {
        const handlers = {}
        const doc = {addEventListener(k,f){handlers[k]=f},removeEventListener(){}}
        const frame = {ownerDocument:{defaultView:doc},contentDocument:doc,contentWindow:{document:doc,townWindowAdapter:{hasPlayed:()=>true}}}
        const session = records.observe(id,frame,()=>true,undefined,persist)
        if(input){
            frame.ownerDocument.activeElement=frame
            handlers.click?.({type:'click',isTrusted:true})
        }
        session.finish()
    }
    return {data,records,play,page}
}
test('all works open on their own page, including repeat plays',()=>{
    const s=setup()
    const book=JSON.parse(routes.split('const book = ')[1].split(';')[0])
    const ids=Object.keys({...book.work,...book.outside})
    assert.equal(ids.length,15)
    for(const [i,id] of ids.entries()){
        s.play(id)
        assert.equal(s.page(),Math.floor(i/5))
        assert.equal(s.page(true),Math.floor(i/5))
    }
    s.play('coffee-factory')
    assert.equal(setup(s.data).page(),1)
    assert.equal(s.records.hasPlayed('midnight-cola'),true)
    s.play('oden')
    assert.equal(s.page(),0)
})
test('never guess from old stamps, navigation, corrupt data or lab play',()=>{
    const s=setup()
    assert.equal(s.page(),0)
    s.data.set('yumaniwa.played.v1.midnight-cola','1')
    assert.equal(s.page(),0)
    for(const value of ['tourist_desk','gone','steamclock']){
        s.data.set(key,value)
        assert.equal(s.page(),0)
    }
    s.play('midnight-cola')
    s.play('oden',true,false)
    s.play('coffee-factory',false)
    assert.equal(s.page(),2)
    assert.equal(s.data.get(key),'midnight-cola')
})
test('when storage is blocked the bookmark survives in the current host',()=>{
    const s=setup(new Map(),true)
    s.play('midnight-cola')
    assert.equal(s.page(),2)
    assert.equal(s.page(true),0)
    assert.equal(s.data.size,0)
})
