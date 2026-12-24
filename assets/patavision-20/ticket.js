// B admission ticket. Keep the paper under the actual outlet until the tear completes.
function createPatavisionPrinter({audio,muted,atlas,english,latin,schedule,available,W}){
const $=s=>document.getElementById(s),body=$('body'),stage=$('press'),group=$('group'),sign=$('sign'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
let idx=0,num=0,w,h,sh=42,ink,pap,red,ac,beeps=false,free=false,back=false,copied=false,progress=0,side=1,drag=null,locked=false,gen=0,stamp='',ticketNo='',glyph
const n3=i=>String(i).padStart(3,'0'),rad=t=>t*Math.PI/180
function path(d,c,extra=''){return '<path d="'+d+'" fill="'+c+'" '+extra+'/>'}
function stroke(d,c,width=1,dash=''){return path(d,'none','stroke="'+c+'" stroke-width="'+width+'" stroke-linecap="round" stroke-dasharray="'+(dash||'none')+'"')}
function rect(x,y,a,b,c,r=0){return '<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" rx="'+r+'" fill="'+c+'"/>'}
// The cabinet's 5-dot Latin set plus a figure case for dates, URLs and counters.
const roman={...latin,
 0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
 3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
 6:[6,8,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],
 9:[14,17,17,15,1,2,12],'/':[1,1,2,4,8,16,16],'=':[0,0,31,0,31],
 '—':[0,0,0,31],'’':[12,4,8],Y:[17,17,10,4,4,4,4]
}
// 8 x 8 strikes from the town's Misaki Gothic 2nd, © 2002–2021 Num Kadoma.
// See works/ambertime/fonts/misaki.txt. Each byte is one row, MSB first.
const kana={
 '路':[230,170,228,74,240,206,238,0],
 '地':[68,84,222,118,84,210,30,0],
 '裏':[16,254,84,124,254,104,182,0],
 'マ':[0,254,2,4,40,16,8,0],
 'サ':[68,254,68,68,4,8,48,0],
 'ラ':[124,0,254,2,2,12,48,0],
 '純':[72,190,72,170,126,200,78,0],
 '喫':[22,254,214,250,220,8,54,0],
 '茶':[40,254,16,40,254,16,146,0],
 'ダ':[42,62,66,186,4,24,96,0],
 'イ':[2,4,8,56,200,8,8,0],
 'ヴ':[42,32,254,130,130,12,48,0],
 '真':[16,254,56,56,254,0,198,0],
 '夜':[16,254,40,78,218,68,90,0],
 '中':[16,254,146,146,254,16,16,0],
 'コ':[0,254,2,2,2,2,254,0],
 'ー':[0,0,128,126,0,0,0,0],
 'や':[72,92,234,34,36,16,16,0],
 'き':[16,124,8,254,36,64,60,0],
 'と':[32,32,44,48,64,128,126,0],
 'り':[88,100,68,68,4,8,48,0],
 '屋':[126,66,126,84,122,72,190,0],
 'ゆ':[16,188,202,138,170,156,32,0],
 'ま':[16,254,16,254,80,152,118,0],
 'ど':[42,32,44,48,64,128,126,0],
 '夢':[40,254,84,254,170,24,112,0],
 '想':[46,250,110,186,46,192,186,0],
 '天':[254,16,124,16,16,40,198,0],
 '外':[72,120,88,188,26,40,200,0],
 '湯':[156,20,190,16,158,170,150,0],
 '間':[238,170,254,170,186,170,186,0],
 '庭':[8,126,114,84,110,84,174,0],
 '町':[240,190,244,180,180,244,12,0],
 'レ':[64,64,64,66,68,88,96,0],
 'ジ':[106,16,192,34,4,24,96,0],
 'ャ':[0,64,92,228,40,32,16,0],
 'セ':[32,46,242,34,36,32,62,0],
 'ン':[192,32,0,2,4,24,96,0],
 'タ':[32,62,66,186,4,24,96,0],
 '遊':[148,62,22,218,110,84,190,0],
 '戯':[38,52,238,180,166,180,234,0],
 '記':[94,226,2,222,16,210,222,0],
 '念':[16,40,222,56,8,194,186,0],
 '券':[84,56,254,68,190,20,108,0],
 '控':[72,254,118,64,220,72,254,0],
 '〒':[254,0,254,16,16,16,16,0],
 'た':[32,240,46,64,72,144,142,0],
 'の':[0,124,146,146,162,194,28,0],
 'お':[32,246,32,60,98,162,108,0],
 '越':[68,254,84,246,84,218,190,0],
 'し':[64,64,64,64,66,68,56,0],
 'を':[16,252,32,118,152,40,62,0],
 '複':[80,254,44,76,244,104,86,0],
 '写':[254,162,60,32,254,8,24,0],
 '済':[136,62,148,8,182,156,164,0],
 '【':[28,24,16,16,16,24,28,0],
 '】':[112,48,16,16,16,48,112,0]
}
function dotRun(x,y,n){return 'M'+x+' '+y+'h'+n+'v1h-'+n+'Z'}
// A line is a single ink path. Keep the original string as its accessible name.
function text(s,x,y,sz,c=ink,align='start',max=0){
 let d='',pen=0,missing=false
 for(const ch of s){
  if(ch===' '||ch==='　'){pen+=ch===' '?4:6;continue}
  const wide=kana[ch],bits=wide?8:5
  if(!wide&&!roman[ch])missing=true
  const rows=wide||roman[ch]||roman['?']
  const narrow="il.‘’'".includes(ch)
  const start=narrow?1:0
  for(let j=0;j<rows.length;j++){
   let left=-1
   for(let k=0;k<=bits;k++){
    if(k<bits&&(rows[j]&(1<<(bits-1-k)))){if(left<0)left=k}
    else if(left>=0){d+=dotRun(pen+left-start,j,k-left);left=-1}
   }
  }
  pen+=wide?8:narrow?4:6
 }
 const width=pen-1,scale=Math.min(sz/7,max?max/width:Infinity)
 const offset=align==='middle'?width/2:align==='end'?width:0
 const escaped=s.replaceAll('&','&amp;').replaceAll('<','&lt;')
 const pos=(x-offset*scale).toFixed(2)+' '+(y-7*scale).toFixed(2)
 return '<g data-print=""'+(missing?' data-missing=""':'')+' transform="translate('+pos+') scale('+scale+')"><title>'+escaped+'</title>'+path(d,c)+'</g>'
}
// The JP/EN guides share the 86 x 36 pictogram on the second plate.
// Read it once at issue time, with no new assets or network requests.
function guideMark(i){
 const c=document.createElement('canvas')
 c.width=86;c.height=36
 const ctx=c.getContext('2d')
 ctx.drawImage(atlas,174,i*112,86,36,0,0,86,36)
 const p=ctx.getImageData(0,0,86,36).data
 const rows=[]
 let left=86,top=36,right=0,bottom=0
 for(let y=0;y<36;y++){
  let x=0
  while(x<86){
   const pos=(y*86+x)*4
   if(!p[pos+3]){x++;continue}
   const begin=x,color=p[pos]>210?red:p[pos]<40?pap:ink
   do{x++}while(x<86&&p[(y*86+x)*4+3]&&p[(y*86+x)*4]===p[pos])
   left=Math.min(left,begin);right=Math.max(right,x);top=Math.min(top,y);bottom=y+1
   rows.push([begin,y,x-begin,color])
  }
 }
 if(!rows.length)return [1,1,'',1]
 const a=right-left,b=bottom-top
 let radius=0
 const paths=new Map()
 for(const [start,line,len,color] of rows){
  const x=start-left,y=line-top
  radius=Math.max(radius,Math.hypot(Math.max(Math.abs(x-a/2),Math.abs(x+len-a/2))/79,Math.max(Math.abs(y-b/2),Math.abs(y+1-b/2))/48))
  paths.set(color,(paths.get(color)||'')+'M'+x+' '+y+'h'+len+'v1h-'+len+'Z')
 }
 return [a,b,Array.from(paths,([color,d])=>path(d,color)).join(''),1/radius]
}
// A stepped oval and punched diamonds, set in the same two inks as the counter.
let border
function ornament(){
 if(border)return border
 const tint='#b5613d'
 let outline='',stitch='',weave=''
 // Mirror one quadrant. Adjacent stamps share horizontal runs.
 for(let y=0;y<69;y++){
  const span=(a,b)=>Math.round(a*Math.sqrt(Math.max(0,1-((y+.5)/b)**2)))
  const outer=span(106,68),inner=span(96,58),rim=span(92,55),cut=span(90,53)
  if(outer>inner)outline+=dotRun(inner,y,outer-inner)
  if(rim>cut)stitch+=dotRun(cut,y,rim-cut)
  for(let x=inner;x<outer;x++){
   const u=(x+3)%8,v=(y+3)%8
   if(Math.abs(u-3)+Math.abs(v-3)===3)weave+=dotRun(x,y,1)
  }
 }
 let circle='',corner=''
 for(let i=0;i<4;i++){
  const sx=i%2?-1:1,sy=i>1?-1:1
  const flip='scale('+sx+' '+sy+')'
  circle+='<g transform="'+flip+'">'+path(outline,tint,'opacity=".24"')+path(weave,tint,'class="fine-print" opacity=".74"')+path(stitch,tint)+'</g>'
  corner+='<g transform="translate('+(i%2?240:0)+' '+(i>1?180:0)+') '+flip+'">'+
   path('M7 7h21v2h-8v2h-5v2h-2v2h-2v5H9v8H7Z M14 23h2v-5h2v-2h5v-2h8v2h-6v2h-5v2h-2v5h-2v6h-2Z',ink)+
   path('M23 20h3v2h2v3h-2v2h-3v-2h-2v-3h2Z',tint)+'</g>'
 }
 return border='<g transform="translate(120 90)">'+circle+'</g>'+corner
}
function pic(x,y,s){
 const major=s===1
 const [a,b,mark,fit]=glyph
 const scale=major?fit:Math.min(195/a,109/b)
 return '<g transform="translate('+x+' '+y+') scale('+s+')">'+(major?ornament():'')+'<g transform="translate('+(120-a*scale/2)+' '+(90-b*scale/2)+') scale('+scale+')" opacity=".95">'+mark+'</g></g>'
}
function frame(x,y,a,b,c,th=1){
 const d='M'+(x+4)+' '+y+'h'+(a-8)+'v2h2v2h2v'+(b-8)+'h-2v2h-2v2h-'+(a-8)+'v-2h-2v-2h-2v-'+(b-8)+'h2v-2h2Z'
 return path(d,'none','stroke="'+c+'" stroke-width="'+th+'"')
}
function front(){
 let t=frame(10,14,248,315,ink,2)+frame(14,18,240,307,ink)
 t+=text(english?'YUMANIWA LEISURE CENTER':'湯間庭町レジャーセンター',134,36,12,ink,'middle',218)
 t+=text(english?'ADMISSION':'遊 戯 記 念 券',134,61,19,ink,'middle',210)+rect(21,67,226,1,ink)
 t+=pic(14,66,1)+text('PATAVISION',134,84,11,ink,'middle',106)
 t+=text('No. '+n3(idx+1),134,241,12,red,'middle')
 const [name,subtitle]=W[idx].name.split(/(?=【)/)
 if(subtitle){
  t+=text(name,134,262,16,ink,'middle',218)
  t+=text(subtitle,134,279,12,ink,'middle',218)
 }else t+=text(name,134,273,22,ink,'middle',218)
 t+=rect(21,285,226,2,ink)+rect(21,289,226,1,ink)
 t+=text(stamp,23,313,14,ink,'start',112)+text('No. '+ticketNo,243,313,14,red,'end',104)
 return t
}
function reverse(){
 const link=W[idx].url.replace(/^https:\/\//,'')
 const split=link.indexOf('/')+1
 const rows=[link.slice(0,split),link.slice(split)]
 let z=frame(11,14,w-22,h-26,ink,2)
 z+=text(english?'YUMANIWA LEISURE CENTER':'湯間庭町　レジャーセンター',w/2,38,14,ink,'middle',w-42)
 const [name,subtitle]=W[idx].name.split(/(?=【)/)
 z+=pic(w/2-43,subtitle?39:46,.36)+text('No.'+n3(idx+1),w/2,subtitle?111:123,11,ink,'middle')
 z+=text('〒　'+name,w/2,subtitle?131:145,16,red,'middle',w-46)
 if(subtitle)z+=text(subtitle,w/2,148,12,red,'middle',w-46)
 for(const y of [155,208])for(let x=22;x<245;x+=6)z+=rect(x,y,3,1.5,ink)
 const height=Math.min(14,7*(w-44)/(6*Math.max(...rows.map(row=>row.length))-1))
 rows.forEach((line,j)=>z+=text(line,w/2,178+j*21,height,ink,'middle',w-44))
 z+=text('PATAVISION',21,h-24,12)+text('No.'+ticketNo,w-21,h-24,13,red,'end')
 z+=text(english?'See you again':'またのお越しを',w/2,243,15,ink,'middle')
 const cx=w/2,cy=276
 return z+'<g id="seal" opacity="'+(copied?1:0)+'" transform="rotate(-9 '+cx+' '+cy+')">'+frame(cx-37,cy-14,74,28,red,2)+text(english?'COPIED':'複写済',cx,cy+7,15,red,'middle',62)+'</g>'
}
function stock(a,b,id){
 let z=rect(0,-3,w,b+7,pap)
 let seed=idx*372+421;function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
 let fleck=''
 for(let j=0;j<Math.round(w*b/36);j++)fleck+='M'+Math.floor(rnd()*w)+' '+Math.floor(rnd()*b)+'h'+(rnd()<.6?1:2)
 return '<svg viewBox="0 0 '+w+' '+b+'"><defs><clipPath id="'+id+'"><path id="edge'+id+'"/></clipPath><linearGradient id="shade'+id+'"><stop stop-color="#4f3016" stop-opacity=".065"/><stop offset=".35" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#602711" stop-opacity=".04"/></linearGradient></defs><g clip-path="url(#'+id+')">'+z+a+stroke(fleck,'#5a30141d',.54)+stroke(fleck,'#fffbea45',.42,'1 3')+rect(0,-3,w,b+6,'url(#shade'+id+')')+'</g></svg>'
}
let teeth=[],perfs=0
function tilt(f){return 7*f}
function edge(){
 let count=Math.round(progress*perfs),d='M0 0',holes=''
 for(let j=0;j<perfs;j++){
 let x=j*w/perfs,l=w/perfs,done=(side===1?j:perfs-1-j)<count
 if(done)d+='L'+(x+l*.27)+' '+teeth[j]+'L'+(x+l*.51)+' '+(-teeth[j]*.48)+'L'+(x+l*.79)+' 0'
 else holes+='M'+(x+l*.18)+' -.95h'+(l*.65)+'v1.9h-'+(l*.65)+'Z'
 d+='L'+(x+l)+' 0'}
 let slope=Math.tan(rad(tilt(count/perfs))),pivot=(side===1?count:perfs-count)*w/perfs
 let attached='M0 '+(side===1?0:pivot*slope),slots=''
 for(let j=0;j<perfs;j++){
 let x=j*w/perfs,l=w/perfs,done=(side===1?j:perfs-1-j)<count
 let surface=a=>Math.max(0,side*(a-pivot)*slope)
 if(done)attached+='L'+(x+l*.27)+' '+teeth[j]+'L'+(x+l*.51)+' '+(-teeth[j]*.48)+'L'+(x+l*.79)+' 0'
 else slots+='M'+(x+l*.18)+' '+(surface(x+l*.18)-.95)+'l'+l*.65+' '+(l*.65*slope*side)+'v1.9l-'+l*.65+' '+(-l*.65*slope*side)+'Z'
 attached+='L'+(x+l)+' '+surface(x+l)}
 let bottom=attached+'V'+h+'H0Z',top=d+'V-'+sh+'H0Z'
 for(let n of ['F','R','S']){
 let e=$('edge'+n)
 e.setAttribute('d',(n==='S'?top+holes:bottom+slots));e.setAttribute('clip-rule','evenodd')
 e.setAttribute('transform',n==='S'?'translate(0 '+sh+')':n==='R'?'translate('+w+' 0) scale(-1 1)':'translate(0 0)')}
}
function make(){
 gen++;locked=false;drag=null;progress=0;side=1;back=copied=free=false;$('manual').hidden=true
 for(let el of [body,$('head'),group])el.getAnimations().forEach(a=>a.cancel())
 stage.classList.remove('free');

 ;[w,h,ink,pap,red]=[268,340,"#224638","#f6ebce","#ad452a"]
 glyph=guideMark(idx)
 stamp=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replaceAll('/','.')
 ticketNo=String(++num).padStart(5,'0')
 perfs=28;teeth=Array.from({length:perfs},(_,j)=>Math.sin(76*j+num)*2.4)
 group.style.width=w/390*100+'%';group.style.height=(h+sh)/526*100+'%'
 $('head').style.height=(sh+3)/(sh+h)*100+'%';$('head').style.opacity=1
 body.style.height=h/(h+sh)*100+'%';body.style.top=sh/(h+sh)*100+'%';body.style.transform='none';body.style.transformOrigin='center'
 $('stub').innerHTML=stock(text((english?'STUB':'遊戯券控'),14,27,15)+text('PV '+n3(idx+1),w/2,27,14,ink,'middle')+text(ticketNo,w-14,27,15,red,'end')+rect(0,0,w,6,'#31291446'),sh,'S')
 $('face').innerHTML=stock(front(),h,'F');$('reverse').innerHTML=stock(reverse(),h,'R')
 edge();instruct()
}
function instruct(){
 body.setAttribute('aria-description',W[idx].name+(free&&back?' '+W[idx].url:''))
 body.setAttribute('aria-label',free?back?(english?'Copy address':'住所をコピー'):(english?'Turn ticket over':'半券を裏返す'):(english?'Tear off ticket':'半券をもぎる'))
 sign.textContent=copied?(english?'Address copied':'住所をコピーしました'):''
 stage.classList.toggle('address',back)
 stage.classList.toggle('torn',progress>0)
}
function sound(t=1){
 if(!beeps||!ac||muted()||ac.state!=="running")return
 let rate=ac.sampleRate,sec=.016*t,buf=ac.createBuffer(1,Math.ceil(rate*sec),rate),samples=buf.getChannelData(0)
 for(let j=0;j<samples.length;j++)samples[j]=(Math.random()*2-1)*Math.exp(-j/samples.length*4)
 let s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=buf;f.type='bandpass';f.frequency.value=(3100+Math.random()*730)/Math.sqrt(t);g.gain.value=Math.min(.78,.32*t);s.connect(f).connect(g).connect(ac.destination);s.start()
}
function bend(next){
 let before=Math.round(progress*perfs)
 progress=Math.max(progress,Math.min(1,next));let m=Math.round(progress*perfs)
 if(before!==m){edge();sound(1)}
 let f=m/perfs,angle=tilt(f)
 body.style.transformOrigin=(side===1?f:1-f)*100+'% 0%'
 body.style.transform='rotate('+(-side*angle)+'deg)'
 if(progress>=1)finish()
}
// At the outlet the entire ticket is a child of #mouth. Only detached paper
// crosses into the enlarged view. Keep the offcut behind in the feed slot.
function pose(){
 let y=(526*.50-526*.153-sh-h/2)*100/h
 return 'translateY('+y+'%) rotateZ('+2+'deg) rotateY('+(back?180:0)+'deg)'
}
let settleCorner
function ticketGoal(name){
 try{if(!inLab&&parent!==window)parent.trackTownPaperGoal?.(name,body)}catch{}
}
function finish(){
 if(free)return
 const before=body.getBoundingClientRect()
 free=true;progress=1;drag=null;edge()
 const scrap=document.createElement('div');scrap.className='scrap'
 const mark=$('stub').innerHTML.replaceAll('shadeS','shadeScrap').replaceAll('id="S"','id="chit"').replaceAll('url(#S)','url(#chit)').replaceAll('edgeS','edgeChit')
 scrap.innerHTML=mark;mouth.append(scrap)
 const small=before.width
 stage.classList.remove('invite');stage.classList.add('free')
 $('head').style.opacity=0;body.style.transformOrigin='center';body.style.transform=pose()
 veil.append(stage);veil.hidden=false;$('stage').inert=true
 ticketGoal('Ticket Take')
 const after=body.getBoundingClientRect()
 const dx=before.left+before.width/2-after.left-after.width/2
 const dy=before.top+before.height/2-after.top-after.height/2
 const sc=small/after.width
 instruct();sound(2.3)
 if(!reduce.matches){
 stage.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+sc+') rotate('+(-side*6-2)+'deg)'},{transform:'translate('+dx+'px,'+(dy+12)+'px) scale('+sc+') rotate('+(-side*6-2)+'deg)',offset:.17},{transform:'none'}],{duration:535,easing:'cubic-bezier(.28,.68,.35,1)'})
 const lip=scrap.firstElementChild
 lip.animate([{transform:'translateY(0)'},{transform:'translateY(-102%)'}],{duration:270,delay:100,fill:'forwards'}).onfinish=()=>scrap.remove()
 }else scrap.remove()
 settleCorner=window.TownPaperCorner?.($('face'),true)
 veil.classList.add('near');body.focus({preventScroll:true})
}
function flip(){
 if(locked||!free)return
 settleCorner?.();clearCopy();let old=pose();back=!back;$('manual').hidden=true;body.style.transform=pose();instruct();sound(2)
 if(!reduce.matches){body.getAnimations().forEach(a=>a.cancel());body.animate([{transform:old},{transform:pose()}],{duration:425,easing:'cubic-bezier(.3,.02,.26,1)'})}
}
let copyTimer,copyRequest=0
function clearCopy(){
 copyRequest++;clearTimeout(copyTimer);copied=false
 $('seal')?.setAttribute('opacity','0')
 sign.textContent=''
}
async function copy(){
 clearCopy();$('manual').hidden=true
 const request=copyRequest
 let url=W[idx].url,n=gen,ok=false
 try{await navigator.clipboard.writeText(url);ok=true}catch{
 if(request!==copyRequest||gen!==n||!free||!back||veil.hidden)return
 let t=$('manual');t.hidden=false;t.value=url;t.focus();t.select();t.setSelectionRange(0,url.length)
 try{ok=document.execCommand('copy')}catch{}
 if(ok)t.hidden=true}
 if(request!==copyRequest||gen!==n||!back||veil.hidden)return
 if(ok){
  ticketGoal('Ticket Copy')
  copied=true;instruct();$('seal').setAttribute('opacity','1')
  const fx=window.TownPaperCopy
  copyTimer=setTimeout(clearCopy,fx?.duration??1450)
  fx?.play(body,muted()?null:ac)
 }
 else sign.textContent=(english?'Press and hold to copy':'下の住所を長押ししてコピーできます')
}
function auto(){
 if(locked||free||!available())return
 let start=performance.now(),p=progress,n=gen;locked=true
 function step(t){if(gen!==n)return
 if(!available()){locked=false;return}
 let f=reduce.matches?1:Math.min(1,(t-start)/(570*(1-p)))
 bend(p+(1-p)*f);if(!free)requestAnimationFrame(step);else locked=false}
 requestAnimationFrame(step)
}
body.onpointerdown=e=>{
 if(locked||drag||e.button!==0||!e.isPrimary||(!free&&!available()))return
 e.preventDefault();body.setPointerCapture(e.pointerId)
 let r=group.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,id:e.pointerId,start:progress,was:free,f:Math.min(2.1,w/r.width)}
 if(!free&&!progress)side=e.clientX<r.left+r.width/2?1:-1
}
function move(e){
 if(!drag||e.pointerId!==drag.id||drag.was||!available()&&!free)return
 let d=(e.clientY-drag.y)*drag.f,dx=(e.clientX-drag.x)*drag.f
 let f=Math.max(0,d+Math.min(Math.abs(dx)*.47,Math.max(0,d)*1.25)-3)/103

 bend(drag.start+f)
}
body.onpointermove=move
body.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 let d=drag;move(e);drag=null
 if(d.was){let dx=e.clientX-d.x,dy=e.clientY-d.y
 if(Math.abs(dx)>22)flip();else if(Math.abs(dy)<14&&Math.abs(dx)<14){if(back)copy();else flip()}}
 else if(!free&&available()){if(progress>.955)finish();else if(!progress&&Math.abs(e.clientY-d.y)<5)auto();else instruct()}
}
body.onpointercancel=body.onlostpointercapture=()=>{if(drag){drag=null;instruct()}}
body.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(e.repeat)return;free?back?copy():flip():auto()}}
const veil=$('veil'),feed=$('feed'),mouth=$('mouth')
let run=0,issued=false
function close(){
 if(!issued)return
 const wasOpen=!veil.hidden
 settleCorner?.();settleCorner=null;clearCopy();run++;gen++;drag=null;locked=false;issued=false;
 veil.hidden=true;veil.classList.remove('near');stage.classList.remove('invite')
 veil.append(stage);$('stage').inert=false;stage.getAnimations().forEach(a=>a.cancel())
 $('manual').hidden=true;mouth.querySelectorAll('.scrap').forEach(x=>x.remove());if(wasOpen)$('go').focus({preventScroll:true});schedule()
}
// Invalidate both asynchronous paper motions when another work starts.
function issue(i){
 close();issued=true
 const n=++run
 idx=i;ac=audio();beeps=true
 stage.classList.remove('invite');make()
 drag=null;locked=true;feed.style.transform='translateY(-101%)';mouth.append(stage)
 let last=-1,start=performance.now()
 function cycle(now){
  if(run!==n)return
  const steps=reduce.matches?1:48,p=Math.max(0,Math.min(steps,Math.floor((now-start-360)/(reduce.matches?190:38))))
  if(last!==p){
   feed.style.transform=p===steps?'none':'translateY(-'+(100*(steps-p)/steps)+'%)'
   if(p)sound(.76+Number(p%6===0)*.45)
   last=p
  }
  if(p<steps){requestAnimationFrame(cycle);return}
  sound(2);locked=false;stage.classList.add('invite')
 }
 requestAnimationFrame(cycle)
}
body.addEventListener('pointerdown',()=>{if(!locked)stage.classList.remove('invite');ac=audio();if(!muted())ac?.resume().catch(()=>{})})
veil.addEventListener('pointerdown',e=>{if(e.target===veil&&!locked){e.preventDefault();close()}})
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!veil.hidden){e.preventDefault();e.stopImmediatePropagation();close()}})
$('ticketExit').onclick=close
if(english){$('ticketExit').ariaLabel='Return to Patavision';$('manual').ariaLabel='Work address'}
return {issue,close,get open(){return !veil.hidden}}
}
