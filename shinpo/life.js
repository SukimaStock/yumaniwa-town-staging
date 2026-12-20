// Station board. All three layers share a single logical grid and ground line.
function createBoardLife($, motion, english, redraw){
 const art=makeBoardSprites(), cat=$('cat'), birds=[$('bird0'),$('bird1')];
 const floor=$('street'), sky=$('sky'), wildlife=$('wildlife'), rack=$('rack');
 const round=Math.round, pi=Math.PI, clip=t=>Math.min(1,Math.max(0,t));
 const ease=t=>t*t*(3-2*t);
 const px=n=>n+'px';
 let view, minute=-1, dusk=0, moon=0, tone;
 let inReader=false, hidden=document.hidden, timer=0, last=0, t=0, breezeTime=0;
 let lastPress=-Infinity,tapTime=-10, smile=false, glanceUntil=0, glance=2, stretchAt=-10;
 let nextStretch=13, nextVisit=21, nextWind=4, wind=-10;
 const motionless=()=>motion.matches;
 const time=()=>{
  const date=new parent.Date();
  return date.getHours()*60+date.getMinutes()
 };

 // Same outdoor colour ramps and minute interpolation as town-pixel.js skyAt,
 // blueHour and surface. The printed paper and type keep their original contrast.
 const sun=[
  [0,.27,.35,.56,6,12,33],[255,.27,.35,.56,6,12,33],
  [300,.62,.56,.75,27,22,39],[355,.95,.77,.72,26,17,20],
  [440,1,.97,.92,6,7,6],[700,1,1,1,0,0,0],[910,1,.96,.89,4,1,3],
  [990,1.06,.93,.76,7,1,1],[1050,1.08,.83,.65,12,3,9],
  [1100,.69,.57,.68,15,8,25],[1140,.39,.43,.66,8,11,31],
  [1215,.29,.37,.59,6,12,33],[1440,.27,.35,.56,6,12,33]
 ];
 const colours=new Map();
 function light(m){
  if(m===minute)return;
  minute=m;
  const away=!window.YUMANIWA_TABBY.atBoard(m);
  if(cat.hidden!==away){
   cat.hidden=away;
   lastPress=-Infinity;tapTime=stretchAt=-10;glanceUntil=0;
   delete cat.dataset.pose
  }
  const k=sun.findIndex((p,j)=>j>0&&p[0]>=m);
  const a=sun[k-1],b=sun[k];
  tone=a.map((v,i)=>v+(b[i]-v)*((m-a[0])/(b[0]-a[0])));
  dusk=clip((.95-tone[2])*1.65);
  moon=ease(clip(m<720?(324-m)/69:(m-1080)/85));
  colours.clear()
 }
 function tint(hex){
  if(colours.has(hex))return colours.get(hex);
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const blue=[.615*r+1,.685*g+5,.78*b+.056*r+17];
  const rgb=[r,g,b].map((v,i)=>{
   const day=Math.min(255,v*tone[i+1]+tone[i+4]);
   return round(day+(blue[i]-day)*moon)
  });
  const value='rgba('+rgb.join(',')+','+(hex.length===9?parseInt(hex.slice(7),16)/255:1)+')';
  colours.set(hex,value);
  return value
 }
 const ink={
  set fillStyle(c){view.front.fillStyle=tint(c)},
  fillRect(x,y,w,h){view.front.fillRect(x,y,w,h)}
 };
 function prepare(){
  // The iframe fills the pavement. Lay out taps above the home indicator.
  const inset=parseFloat(parent.getComputedStyle(window.frameElement).getPropertyValue('--board-bottom'))||0;
  $('app').style.setProperty('--safe-bottom',px(inset));
  const width=$('vista').clientWidth,fullHeight=$('vista').clientHeight;
  const height=fullHeight-inset;
  if(width<40||height<40)return;
  if(!inReader||minute<0)light(time());
  const dpr=window.devicePixelRatio||1, raw=Math.min(width/200,height/344);
  const snap=Math.max(1,round(raw*dpr))/dpr;
  // Follow the town's 8% tolerance, without cropping the eaves on narrow screens.
  const scale=Math.abs(snap/raw-1)<=.08&&snap*192<=width&&snap*340<=height?snap:raw;
  const w=Math.ceil(width/scale),h=Math.ceil(fullHeight/scale);
  const X=Math.floor((w-200)/2),Y=Math.floor((Math.ceil(height/scale)-344)/2);
  for(const c of [sky,floor,wildlife]){
   c.width=w;c.height=h;
   c.style.width=px(w*scale);c.style.height=px(h*scale);
   const g=c.getContext('2d');
   g.imageSmoothingEnabled=false;g.translate(X,Y)
  }
  Object.assign(rack.style,{left:px(X*scale),top:px(Y*scale),width:px(200*scale),height:px(308*scale)});
  view={w,h,X,Y,scale,ctx:floor.getContext('2d'),front:wildlife.getContext('2d'),
   back:sky.getContext('2d'),night:dusk,flowers:[]};
  if(!timer&&!hidden&&!inReader)timer=setTimeout(resume,0);
  return view
 }
 function rect(g,x,y,w,h,c){
  g.fillStyle=tint(c);g.fillRect(round(x),round(y),w,h)
 }
 function wire(x,bend=sag()){
  const u=clip((x-3)/180);
  return round(11+Math.sin(pi*u)*(6+bend))
 }
 function sag(){
  return flock.reduce((sum,b)=>sum+(b.place==='wire'?1+(t-b.landed<.24?1:0):0),0)
 }
 function horizon(){
  const {back:g,w,h,X,Y}=view,left=-X;
  // The opaque mountains start below the sky. Only the upper band changes.
  const height=Math.min(h,84+Y);
  rect(g,left,-Y,w,height,'#91c8ca');
  for(let i=0;i<5;i++)rect(g,left,5+i*13,w,14,['#a9d5cf','#c4ded0','#e0e6c9','#f0e3bf','#f6d99c'][i]);
  if(dusk>.4){
   g.fillStyle='rgba(24,25,55,'+dusk*.56+')';
   g.fillRect(left,-Y,w,height);
   for(let j=0;j<w/12;j++){
    g.fillStyle=j%3===0?'#ffe8b3':'#cad3de';
    g.fillRect(left+(j*83+13)%w,-Y+(j*17+6)%(Y+21),1,1)
   }
  }
  const drift=round(breezeTime*.92);
  for(let j=0;j<Math.ceil(w/55);j++){
   const x=left-40+((j*73+57+drift)%(w+40)),y=-Y+6+(j*31+8)%(Y+21);
   g.globalAlpha=.91-.74*dusk;
   rect(g,x,y,27+j%3*3,2,'#fff3d6');rect(g,x+6,y-2,12,2,'#fff3d6');rect(g,x+10,y-4,5,2,'#fff3d6');
   g.globalAlpha=1
  }
  const pass=(breezeTime+5)%37;
  if(pass<14&&dusk<.65){
   for(let j=0;j<2;j++){
    const x=left-18+round((w+52)*pass/14)-j*14,y=round(4-Y*.55+Math.sin(pass*.9)*2)+j*4;
    for(let dx=-3;dx<=3;dx++){
     const flap=Math.floor(breezeTime*2+j)%2;
     rect(g,x+dx,y+round((flap?1:-1)*Math.abs(dx)*.55),1,1,'#465069')
    }
   }
  }
  const bend=sag();
  for(let x=left;x<left+w;x++){
   const u=clip((x-3)/180);
   rect(g,x,wire(x,bend),1,1,'#373644');
   rect(g,x,20+Math.sin(pi*u)*6,1,1,'#504b50')
  }
 }

 // The visible tap area travels with the animal. A flying bird never takes a
 // tap from a headline. The native buttons also work with a keyboard.
 function target(button,x,y){
  const {scale,X,Y}=view;
  const left=px((x+X)*scale),top=px(Math.max(22,(y+Y)*scale));
  if(button.style.left!==left)button.style.left=left;
  if(button.style.top!==top)button.style.top=top
 }
 function focusCat(direction,seconds){
  if(cat.hidden)return;
  glance=direction;glanceUntil=t+seconds
 }
 function kitten(){
  const dt=t-tapTime,still=motionless();
  const responding=dt<1.65, watching=t<glanceUntil;
  const age=t-stretchAt;
  const stretch=still||watching||responding?0:Math.min(clip(age/.48),clip((2.05-age)/.62));
  const pose=responding?(smile?'smile':'listen'):watching?'look':stretch?'stretch':'idle';
  if(cat.dataset.pose!==pose)cat.dataset.pose=pose;
  const blink=t%5.9,ear=t%8.7;
  const tail=still?0:round(1.5+1.5*Math.sin(t*(responding&&smile?7:2)));
  const frame={
   breath:!still&&Math.sin(t*2.4)>.58,
   ear:responding&&(still||dt<.36||dt>.48&&dt<.73)||!still&&ear>3.2&&ear<3.52,
   blink:!responding&&!watching&&(stretch>.3||!still&&(blink>4.6&&blink<4.85||dusk>.65&&blink>2.5)),
   smile:responding&&smile,tail,stretch,
   look:responding?(smile?0:dt<.42?1:0):watching?glance:0
  };
  const g=view.front;
  rect(g,135,277,18,2,'#392d3059');rect(g,137,277,14,1,'#392d3066');
  art.cat(ink,144,278,frame);target(cat,144,272)
 }
 const flock=birds.map((button,i)=>({
  button,i,place:'roof',home:126+32*i,wireX:62+32*i,landed:0,flight:null,
  nextHop:3.3+i*4.5,hop:-2,face:i?-1:1
 }));
 function perch(b,place){
  if(place==='wire')return [b.wireX,wire(b.wireX)];
  if(place==='ground')return [106,279];
  if(place==='away')return [view.w-view.X+16,-view.Y+7];
  return [b.home,27]
 }
 function land(b,place){
  b.flight=null;b.place=place;b.landed=t;b.hop=-2;
  b.face=place==='ground'||b.i===0?1:-1;
  b.nextHop=t+3+Math.random()*5;
  if(place==='ground')focusCat(-1,3.2)
 }
 function fly(b,to){
  if(b.flight||b.place==='away'&&to!=='roof')return;
  if(motionless()){
   land(b,to==='away'?'roof':to);focusCat(2,1.35);return
  }
  const from=b.place;
  const ground=from==='ground'||to==='ground';
  const away=from==='away'||to==='away';
  const seconds=ground?2.4:away?1.45:.96;
  b.flight={from,to,start:t,seconds};
  b.place='flight';
  if(to!=='ground'&&from!=='ground')focusCat(2,seconds+.94)
 }
 function bird(b){
  if(b.flight&&t-b.flight.start>=b.flight.seconds)land(b,b.flight.to);
  if(b.place==='wire'&&t-b.landed>9)fly(b,'roof');
  if(b.place==='away'&&t-b.landed>2.6)fly(b,'roof');
  if(b.place==='ground'&&t-b.landed>(cat.hidden?7:4))fly(b,'roof');
  const button=b.button,still=motionless();
  if(button.dataset.perch!==b.place){
   button.dataset.perch=b.place;
   const blocked=!!b.flight||b.place==='away';
   button.setAttribute('aria-disabled',String(blocked));
   button.tabIndex=blocked?-1:0
  }
  if(b.place==='away')return;
  let [x,y]=perch(b,b.place),wing=null,step=false,tilt=0,face=b.face;
  if(b.flight){
   const {from,to,start,seconds}=b.flight;
   const p=clip((t-start)/seconds),f=ease(p);
   const [x0,y0]=perch(b,from),[x1,y1]=perch(b,to);
   x=round(x0+(x1-x0)*f);y=round(y0+(y1-y0)*f-9*Math.sin(pi*p));face=x1>x0?1:-1;
   if(from==='ground'||to==='ground'){
    // Fly around the right post, outside the four paper targets.
    const u=to==='ground'?p:1-p;
    const route=[[0,b.home,27],[.19,192,25],[.76,192,239],[.9,151,250],[1,106,279]];
    const j=route.findIndex((v,k)=>k>0&&u<=v[0]);
    const a=route[j-1],z=route[j],v=(u-a[0])/(z[0]-a[0]);
    x=round(a[1]+(z[1]-a[1])*v);y=round(a[2]+(z[2]-a[2])*v-7*Math.sin(pi*v));
    face=(u<.55?1:-1)*(to==='ground'?1:-1)
   }
   y=Math.max(13-view.Y,y);
   wing=Math.floor((t-start)*14)%4
  }else if(!still){
   if(t>=b.nextHop){
    b.hop=t;b.nextHop=t+4+Math.random()*6;
    if(b.place!=='ground')b.face*=-1
   }
   const hop=t-b.hop;
   if(hop<.54){
    const q=hop/.54;
    y-=round(Math.abs(Math.sin(q*pi*2))*3);x+=round(4*Math.sin(q*pi)*b.face);step=true
   }
   const phase=(t+b.i*2.2)%4.6;
   tilt=phase<.43?1:phase>3.6?-1:0
  }
  if(b.place==='ground')rect(view.front,x-6,279,12,1,'#392d3059');
  if(b.place==='roof')rect(view.front,x-5,27,10,1,'#18192488');
  art.bird(ink,x,y,{face,tilt,wing,step});
  if(!b.flight)target(button,x,y-5)
 }

 // One gust reaches the left tree, papers, then the far planter.
 function windOffset(x){
  const u=t-wind-x*.006;
  return u>0&&u<1.65?round(1.75*Math.sin(2*pi*u/.85)*(1-u/1.65)):0
 }
 function plants(){
  const g=view.front;
  for(const f of view.flowers){
   const dx=windOffset(f.x),x=f.x+dx,y=f.y;
   rect(g,x-2,y,5,1,f.color);rect(g,x-1,y-1,3,3,f.color);rect(g,x,y,1,1,'#be653a')
  }
  for(const [x,y,side] of [[26,11,1],[13,17,1],[17,0,1],[174,8,-1],[177,17,-1],[188,6,-1]]){
   const dx=windOffset(x),u=x+dx;
   rect(g,u,y,5,2,'#496641');
   rect(g,u+side,y,3,1,'#bbb85b');
   rect(g,u+3*side,y+2,3,1,'#708347')
  }
  const notices=rack.querySelectorAll('.note');
  for(let i=0;i<notices.length;i++){
   const movement=t-wind-[.32,.97,.6,1.18][i];
   notices[i].classList.toggle('breeze',!inReader&&movement>0&&movement<.46)
  }
 }
 function act(){
  if(t>=nextWind){
   wind=t;nextWind=t+9+Math.random()*13
  }
  if(!cat.hidden&&t>=nextStretch&&t-tapTime>3){
   stretchAt=t;nextStretch=t+22+Math.random()*11;
   const guest=flock.find(b=>b.place==='ground');
   if(guest){glanceUntil=0;fly(guest,'roof')}
  }
  if(t>nextVisit){
   const visitor=flock[1];
   if(visitor.place==='roof'&&t-visitor.landed>5){
    fly(visitor,'ground');nextStretch=t+5.6;
    nextVisit=t+36+Math.random()*24+12*dusk
   }else nextVisit=t+5
  }
 }
 function paint(){
  if(!view)return;
  horizon();
  const {front:g,w,h,X,Y}=view;
  g.clearRect(-X,-Y,w,h);
  plants();
  for(const b of flock)bird(b);
  if(!cat.hidden)kitten()
 }
 function tick(){
  clearTimeout(timer);
  if(hidden||inReader||!view){timer=0;return}
  const now=performance.now(),dt=last?Math.min((now-last)/1000,.8):0;
  last=now;
  const still=motionless();
  if(!still)breezeTime+=dt;
  t+=dt;
  if(!still)act();
  if(time()!==minute)redraw();
  else paint();
  const lively=flock.some(b=>b.flight||t-b.hop<.65)||t-tapTime<1.8||t-stretchAt<2.2||t-wind<3;
  const waiting=t-tapTime<1.8||t<glanceUntil||flock.some(b=>b.place==='wire');
  const interval=still?(waiting?160:10000):lively?60:140;
  if(still&&interval>800)last=0;
  const nowDate=new parent.Date();
  timer=setTimeout(tick,Math.min(interval,60000-nowDate.getSeconds()*1000-nowDate.getMilliseconds()))
 }
 function resume(){
  hidden=document.hidden;
  last=0;tick()
 }
 function reading(value){
  if(inReader===value)return;
  inReader=value;
  lastPress=-Infinity;
  // Keep one still frame through the entire stack, including the sky.
  // On return, resume with zero elapsed time and refresh the local light.
  if(inReader){clearTimeout(timer);timer=0;last=0;return}
  resume()
 }
 cat.setAttribute('aria-label',english?'Grey tabby':'灰色の縞猫');
 cat.onclick=()=>{
  if(inReader||cat.hidden)return;
  const now=performance.now();
  smile=now-lastPress<3400&&!smile;
  lastPress=now;tapTime=t;stretchAt=-10;glanceUntil=0;
  const visitor=flock.find(b=>b.place==='ground');
  if(visitor)fly(visitor,'roof');
  tick()
 };
 flock.forEach(b=>{
  b.button.setAttribute('aria-label',english?'Sparrow '+(b.i+1):'小鳥 '+(b.i+1));
  b.button.onclick=()=>{
   if(inReader||b.flight||b.place==='away')return;
   lastPress=-Infinity;tapTime=-10;stretchAt=-10;
   fly(b,b.place==='ground'?'roof':b.place==='wire'?'away':'wire');
   tick()
  }
 });
 motion.addEventListener('change',()=>{
  if(inReader)return;
  if(motionless()){
   lastPress=-Infinity;wind=stretchAt=tapTime=-10;glanceUntil=0;
   for(const b of flock)land(b,'roof')
  }
  resume()
 });
 window.addEventListener('pagehide',()=>{hidden=true;clearTimeout(timer)});
 window.addEventListener('pageshow',resume);
 document.addEventListener('visibilitychange',resume);
 return {prepare,paint,tint,reading,resume}
}
