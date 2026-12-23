// A2. Render only the free corner; the original artwork and hit area stay intact.
window.TownPaperCorner=function(face,paper){
 const art=face.firstElementChild,rest=paper?0:5,w=paper?268:340,h=paper?340:202
 const sprite=document.createElement('canvas'),d=1
 sprite.width=sprite.height=17
 const g=sprite.getContext('2d')
 if(!g)return ()=>{}
 const ink=paper?'#536953':'#be593c',dark=paper?'#817e60':'#96674d'
 sprite.setAttribute('aria-hidden','true')
 sprite.style.cssText='position:absolute;pointer-events:none;image-rendering:pixelated;width:'+3400/w+'%;height:'+3400/h+'%;'+(paper?'left:0;top:0':'right:0;bottom:0;transform:rotate(180deg)')
 face.append(sprite)
 function draw(n){
  sprite.hidden=!n
  if(!n){art.style.removeProperty('clip-path');return}
  const points=[]
  function point(x,y){
   points.push((paper?x:w-x)*100/w+'% '+(paper?y:h-y)*100/h+'%')
  }
  point(0,2*n)
  for(let k=0;k<n;k++){point(2*k+2,2*(n-k));point(2*k+2,2*(n-k-1))}
  point(w,0);point(w,h);point(0,h)
  art.style.clipPath='polygon('+points.join(',')+')'
  g.clearRect(0,0,17,17)
  const dot=(x,y,c,width=1)=>{g.fillStyle=c;g.fillRect(x*d,y*d,d*width,d)}
  // Flat, one-pixel contact shadow. No blur or transparency on the lifted paper.
  for(let y=1;y<n;y++){
   dot(n,y,dark);dot(y,n,dark)
   if(n>=10&&y>2){dot(n+1,y,'#cdb690');dot(y,n+1,'#cdb690')}
  }
  for(let y=1;y<n;y++){
   const x=n-y
   dot(x,y,'#e2d0a8',y)
   if(y>1)dot(x+1,y,'#f5e8c8',y-1)
   dot(x,y,'#fff4d5')
   if(y>=4)dot(n-1,y,'#d6bd93')
   if(y===n-1)dot(1,y,'#d6bd93',n-1)
  }
  if(n>=10){
   for(let j=4;j<n-3;j++){dot(n-4,j,ink);dot(j,n-4,ink)}
   if(!paper&&n>=14)for(let j=7;j<n-5;j++){dot(n-6,j,'#d58964');dot(j,n-6,'#d58964')}
  }
 }
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const frames=[[.47,6],[.53,9],[.59,12],[.65,15],[.78,12],[.84,9],[.89,6],[.95,rest]]
 let timer,index=0
 function settle(){
  clearTimeout(timer)
  draw(rest)
  if(!rest)sprite.remove()
 }
 function step(){
  if(!face.isConnected||document.hidden||motion.matches||index===frames.length-1){settle();return}
  draw(frames[index][1])
  const delay=(frames[index+1][0]-frames[index][0])*1660
  index++
  timer=setTimeout(step,delay)
 }
 if(motion.matches)settle()
 else{draw(rest);timer=setTimeout(step,780)}
 return settle
}
