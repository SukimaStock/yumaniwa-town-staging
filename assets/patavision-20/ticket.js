// B admission ticket. Keep the paper under the actual outlet until the tear completes.
function createPatavisionPrinter({audio,muted,atlas,english,schedule,available,W}){
const $=s=>document.getElementById(s),body=$('body'),stage=$('press'),group=$('group'),sign=$('sign'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
let idx=0,num=0,w,h,sh=42,ink,pap,red,ac,beeps=false,free=false,back=false,copied=false,progress=0,side=1,drag=null,locked=false,gen=0,stamp='',ticketNo='',glyph
const n3=i=>String(i).padStart(3,'0'),rad=t=>t*Math.PI/180
function path(d,c,extra=''){return '<path d="'+d+'" fill="'+c+'" '+extra+'/>'}
function stroke(d,c,width=1,dash=''){return path(d,'none','stroke="'+c+'" stroke-width="'+width+'" stroke-linecap="round" stroke-dasharray="'+(dash||'none')+'"')}
function circ(x,y,r,c){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'}
function rect(x,y,a,b,c,r=0){return '<rect x="'+x+'" y="'+y+'" width="'+a+'" height="'+b+'" rx="'+r+'" fill="'+c+'"/>'}
function text(s,x,y,sz,c=ink,align='start',max=0,style=''){
 const serial=/^[0-9. ]+$|^No\./.test(s),url=/[/?=]|^[-a-z]+$/.test(s)
 const family=serial?'Courier New,monospace':url?'Georgia,serif':'Georgia,Times New Roman,Hiragino Mincho ProN,YuMincho,Noto Serif CJK JP,serif'
 const weight=url?500:700
 let v=text.m??=document.createElement('canvas').getContext('2d')
 v.font=weight+' '+sz+'px '+family
 let tracking=url?0:serial?.45:sz*.036
 let len=v.measureText(s).width+tracking*s.length
 if(max&&len>max)sz*=max/len
 return '<text x="'+x+'" y="'+y+'" font-size="'+sz+'" font-weight="'+weight+'" letter-spacing="'+tracking+'" fill="'+c+'" text-anchor="'+align+'" style="font-family:'+family+';'+style+'">'+s.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</text>'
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
function pic(x,y,s){
 const major=s===1
 const [a,b,mark,fit]=glyph
 const scale=major?fit:Math.min(195/a,109/b)
 let z=''
 if(major){
 const tint='#b56942'
 let loops=''
 for(let l=0;l<9;l++){
 let d=''
 for(let i=0;i<=432;i++){
 let t=i*Math.PI/216,f=6*Math.cos(24*t+l*.698),rx=100+f,ry=67+f
 d+=(i?'L':'M')+(120+rx*Math.cos(t)).toFixed(1)+' '+(90+ry*Math.sin(t)).toFixed(1)}
 loops+=stroke(d+'Z',tint,.52)}
 z+='<g opacity=".59">'+loops+'</g>'
 z+='<ellipse cx="120" cy="90" rx="91" ry="58" fill="none" stroke="'+tint+'" stroke-width=".9"/>'
 z+='<ellipse cx="120" cy="90" rx="87.5" ry="54.5" fill="none" stroke="'+tint+'" stroke-width=".55" stroke-dasharray="1.2 2.3"/>'
 for(let j=0;j<4;j++)z+='<g transform="translate('+(j%2?240:0)+' '+(j>1?180:0)+') scale('+(j%2?-1:1)+' '+(j>1?-1:1)+')">'+path('M4 40Q6 7 40 4Q12 13 4 40 M9 33Q17 12 37 9Q21 15 9 33 M4 4L13 6L6 13Z',ink)+circ(16,16,1.7,tint)+'</g>'
 }
 return '<g transform="translate('+x+' '+y+') scale('+s+')">'+z+'<g transform="translate('+(120-a*scale/2)+' '+(90-b*scale/2)+') scale('+scale+')" opacity=".95">'+mark+'</g></g>'
}
function frame(x,y,a,b,c,th=1){return stroke('M'+x+' '+y+'h'+a+'v'+b+'h-'+a+'Z',c,th)}
function front(){
 const name=W[idx].name
 let t=frame(10,14,248,315,ink,1.25)+frame(13,17,242,309,ink,.42)
 t+=text((english?'YUMANIWA LEISURE CENTER':'湯間庭町レジャーセンター'),134,35,12,ink,'middle',218)
 t+=text((english?'ADMISSION':'遊 戯 記 念 券'),134,60,21,ink,'middle',210)+stroke('M21 67H247',ink,.8)
 t+=pic(14,66,1)+text('PATAVISION',134,82,11,ink,'middle',106)
 t+=rect(103,225,62,16,pap)+text('No. '+n3(idx+1),134,237,13,red,'middle')
 t+=text(name,134,268,24,ink,'middle',215)
 t+=stroke('M21 286H247M21 289H247',ink,.8)
 t+=text(stamp,24,313,15,ink,'start',114)+text('No. '+ticketNo,244,313,15,red,'end')
 return t}
function reverse(){
 let y=146,link=W[idx].url.replace(/^https:\/\//,''),rows=[link]
 if(link.length>29){let u=link.includes('itch.io')?link.indexOf('/')+1:link.indexOf('=')+1;rows=[link.slice(0,u),link.slice(u)]}
 let z=frame(11,14,w-22,h-26,ink,1.2)
 z+=text((english?'YUMANIWA LEISURE CENTER':'湯間庭町　レジャーセンター'),w/2,36,15,ink,'middle',w-40)
 z+=pic(w/2-43,46,.36)+text("No."+n3(idx+1),w/2,125,12,ink,'middle')
 z+=text('〒　'+W[idx].name,w/2,y,17,red,'middle',w-46)
 let a=y+7,b=rows.length*19+9
 z+=stroke('M21 '+a+'H'+(w-21),ink,1,'3 3')+stroke('M21 '+(a+b)+'H'+(w-21),ink,1,'3 3')
 rows.forEach((line,j)=>z+=text(line,w/2,a+19+j*19,17,ink,'middle',w-42))
 z+=text('PATAVISION',21,h-24,13)+text('No.'+ticketNo,w-21,h-24,14,red,'end')
 z+=text((english?'See you again':'またのお越しを'),w/2,241,16,ink,'middle')
 let cy=278,cx=w/2
 return z+'<g id="seal" opacity="'+(copied?1:0)+'" transform="rotate(-9 '+cx+' '+cy+')">'+frame(cx-31,cy-12,62,25,red,2)+text((english?'COPIED':'複写済'),cx,cy+6,16,red,'middle')+'</g>'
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
 veil.classList.add('near');body.focus({preventScroll:true})
}
function flip(){
 if(locked||!free)return
 let old=pose();back=!back;$('manual').hidden=true;body.style.transform=pose();instruct();sound(2)
 if(!reduce.matches){body.getAnimations().forEach(a=>a.cancel());body.animate([{transform:old},{transform:pose()}],{duration:425,easing:'cubic-bezier(.3,.02,.26,1)'})}
}
async function copy(){
 let url=W[idx].url,n=gen,ok=false
 try{await navigator.clipboard.writeText(url);ok=true}catch{
 if(gen!==n||!free||!back||veil.hidden)return
 let t=$('manual');t.hidden=false;t.value=url;t.focus();t.select();t.setSelectionRange(0,url.length)
 try{ok=document.execCommand('copy')}catch{}
 if(ok)t.hidden=true}
 if(gen!==n||!back||veil.hidden)return
 if(ok){copied=true;instruct();sound(2.8);$('seal').setAttribute('opacity','1');if(!reduce.matches)$('seal').animate([{opacity:.1},{opacity:1}],175)}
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
 run++;gen++;drag=null;locked=false;issued=false;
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
