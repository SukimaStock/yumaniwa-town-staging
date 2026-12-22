'use strict';
window.patavisionHall=(()=>{
 const TURN=380, READ=TURN+400, SEEK=READ+120, CHANGE=SEEK+300, SET=CHANGE+530;
 const CUT=CHANGE+.24*530, INTERVAL=9000;
 const clamp=x=>Math.min(1,Math.max(0,x));
 const period=i=>i===2?8000:i===8?6400:6000;
 function render(g,m,film,stock,time){
  const {t,idx,next,active,frame,elapsed}=m;
  const r=(x,y,w,h,c,a=1)=>{g.globalAlpha=a;g.fillStyle=c;g.fillRect(x,y,w,h)};
  const dot=(x,y,c,a)=>r(x,y,1,1,c,a);
  g.save();
  g.imageSmoothingEnabled=false;
  // The film loses sync after the barcode has been read. Keep the glass in place.
  const sw=(t-CHANGE)/530,dip=t<CHANGE?1:sw<.24?1-sw/.24:Math.pow((sw-.24)/.76,.68);
  const phase=elapsed*.0013;
  const shade=time===2?.87:time===1?.82:.80;
  const v=shade*dip*(.988+.012*Math.cos(phase*3.8));
  g.save();
  g.translate(185,127);
  g.beginPath();g.rect(1,0,12,10);g.rect(0,1,14,8);g.clip();
  r(0,0,14,10,'#15202b');
  // Keep a small trace of the last field on large changes within a film.
  if(frame>0&&elapsed>250){
   g.globalAlpha=.18*v;g.drawImage(film,(frame-1)*14,active*10,14,10,0,0,14,10)
  }
  g.globalAlpha=v;g.drawImage(film,frame*14,active*10,14,10,0,0,14,10);
  for(let i=1;i<10;i+=2)r(0,i,14,1,'#11152b',.08);
  r(0,9,14,1,'#14212d',.4);r(13,0,1,10,'#101823',.27);
  r(0,0,14,1,'#233846',.34);
  r(1,0,2,7,'#bcccdc',time===2?.10:.18);
  r(1,1,2,1,'#dae6e7',.23);
  r(3,1,1,2,'#b4cde3',.095);
  r(10,2,3,1,'#efeacf',time===2?.05:.12);
  if(t>=CHANGE){
   const line=clamp(1-Math.abs(sw-.24)*4.4);
   r(1,5,12,1,'#ceeada',.22*line)
  }
  g.restore();
  // A few reflected pixels on the inside lip of the bezel.
  g.globalAlpha=(time===2?.22:.11)*v;g.drawImage(film,frame*14+1,active*10+6,12,3,186,137,12,1);
  // The card window has three active paper rows between the two lips.
  const p=t<0?0:clamp(t/TURN),under=t<0?active:next;
  function card(n){
   r(189,141,6,3,time===2?'#dbd6c8':'#f8e9c6');
   g.globalAlpha=.93;g.drawImage(stock,0,2*n,4,2,190,141,4,2);
   dot(189,143,'#aa9379');dot(194,143,'#9b816a');
  }
  card(under);
  if(t>=0&&t<TURN){
   // The old leaf pivots on its lower eyelets then disappears behind the slot.
   // The back stays visible until the last edge passes the bottom lip.
   if(p<.22){
    card(idx);
    r(189,141,6,1,'#2f232e',.15+p);
   }else if(p<.36){
    r(189,141,6,1,'#332630',.48);
    r(189,142,6,2,'#cbb698');
    g.globalAlpha=.83;g.drawImage(stock,0,2*idx,4,2,190,142,4,1);
   }else if(p<.48){
    r(189,142,6,1,'#2f2631',.5);r(189,143,6,1,'#fff7d9')
   }else if(p<.67){
    r(189,142,6,1,'#e7d9bd');r(189,143,6,1,'#b5a691');dot(190,143,'#605657')
   }else if(p<.82){
    r(189,143,6,1,'#b6a28b');r(189,142,6,1,'#43343b',.2)
   }else if(p<.93)r(189,143,6,1,'#453032',.35)
  }
  if(t>=READ&&t<SEEK){
   const k=Math.sin(Math.PI*(t-READ)/(SEEK-READ));
   dot(188,142,'#ffb955',.95*k);dot(189,142,'#fc874a',.38*k)
  }
  // A fifteen-stop flywheel. Only the little finger recess, never the face, rotates.
  let angle=((t<0?active:idx+p)-8)*2*Math.PI/15+.68;
  dot(182+Math.round(1.2*Math.cos(angle)),145+Math.round(Math.sin(angle)),'#6b5857',.84);
  // Leave the mint lens in place during the handoff, with its filament cool.
  if(m.auto){r(187,145,2,1,'#ffb051',.72);dot(187,145,'#ffe098',.86)}
  else r(187,145,2,2,'#592425',.32);
  const heat=t<0?1:Math.max(1-clamp(t/92),clamp((t-SET+140)/140));
  r(199,145,2,2,'#134743',.83*(1-heat));
  r(198,144,4,3,'#7ff5ca',heat*(time===2?.19:.08));
  dot(199,145,'#e3ffdb',heat);dot(200,146,'#66eec4',.72*heat);
  g.restore()
 }

 // One timeline for the film and the physical card. Advance only in the hall.
 let reel,deck,last=null,ms=INTERVAL-2450,first=0,current=0,held=false;
 function paint(ctx,x,y,minute,still){
  if(!reel){
   reel=new Image();deck=new Image();
   reel.src='./assets/patavision-20/films-mini.png';
   deck.src='./assets/patavision-20/cards-mini.png';
  }
  if(!reel.naturalWidth||!deck.naturalWidth)return;
  const now=performance.now();
  if(last!==null&&!held&&!still&&!document.hidden)ms+=Math.min(140,now-last);
  last=now;
  const cycle=Math.floor(ms/INTERVAL),pos=ms%INTERVAL;
  const next=(first+cycle)%15,idx=cycle?(next+14)%15:first;
  const t=cycle>0&&pos<SET&&!still?pos:-1;
  const active=t>=0&&t<CUT?idx:next;
  current=active;
  const elapsed=still?0:cycle===0?ms-(INTERVAL-2450):pos<CUT?pos+INTERVAL-CUT:pos-CUT;
  const frame=Math.floor((Math.max(0,elapsed)%period(active))*24/period(active));
  ctx.save();
  ctx.translate(x-169,y-114);
  render(ctx,{t,idx,next,active,frame,elapsed,auto:true},reel,deck,minute<360||minute>=1140?2:minute>=960?1:0);
  ctx.restore()
 }
 function release(i){
  held=false;last=null;
  if(Number.isInteger(i)&&i>=0&&i<15){first=current=i;ms=INTERVAL-2450}
 }
 // Use the same image URLs as the iframe. No film sheets or games are prefetched.
 const parts=['part6.png','part1.webp','part4.jpeg','part5.jpeg','part7.png','part3.png','part8.png','part9.png','part10.png'];
 const warmed=new Set();
 let inHall=false,task=0,loading=null,owner=null;
 function visit(active){
  inHall=active;
  clearTimeout(task);
  if(!active&&loading){
   loading.onload=loading.onerror=null;
   loading.removeAttribute('src');
   loading=null;
  }
  if(active)warm();
 }
 function warm(){
  if(!inHall||loading||held||document.hidden||navigator.connection?.saveData)return;
  const name=parts.find(n=>!warmed.has(n));
  if(!name)return;
  const im=new Image();
  loading=im;
  im.fetchPriority='low';
  im.onload=im.onerror=()=>{
   if(loading!==im)return;
   loading=null;
   if(!im.naturalWidth)return;
   warmed.add(name);
   if(inHall)task=setTimeout(warm,120);
  };
  im.src='./assets/patavision-20/'+name;
 }
 document.addEventListener('visibilitychange',()=>{if(inHall&&!document.hidden)visit(true)});
 function cover(panel,opaque){
  if(opaque){if(panel.isConnected&&panel.open)owner=panel;return}
  if(owner!==panel)return;
  owner=null;
  window.resumeTownLoop?.();
 }
 return {paint,release,visit,cover,covered:()=>!!(owner?.open&&owner.isConnected),
  // Hand the in-flight part to the same-origin cabinet. Stop the queue
  // without aborting the image that the first frame is about to use.
  pendingPart(name){
   return held&&loading?.src===new URL('./assets/patavision-20/'+name,document.baseURI).href?loading:null
  },
  hold(){inHall=false;clearTimeout(task);held=true;return current}}
})();
