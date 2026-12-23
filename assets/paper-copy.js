// Successful address copies only. Request audio while the tap is still active.
window.TownPaperCopy=(()=>{
let context
function prepare(){
 try{
  context??=new (window.AudioContext||window.webkitAudioContext)()
  if(context.state==='suspended')context.resume().catch(()=>{})
  return context
 }catch{}
}
function noise(ac,freq,d,gain,delay=0){
 const t=ac.currentTime+delay,buf=ac.createBuffer(1,Math.ceil(d*ac.sampleRate),ac.sampleRate),a=buf.getChannelData(0)
 for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.exp(-5*i/a.length)
 const s=ac.createBufferSource(),f=ac.createBiquadFilter(),v=ac.createGain();s.buffer=buf;f.type='bandpass';f.frequency.value=freq;f.Q.value=.78;v.gain.value=gain;s.connect(f).connect(v).connect(ac.destination);s.start(t)
}
function play(target,ac){
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  target.animate?.([{translate:'0 0'},{translate:'0 1.5px',offset:.25},{translate:'0 0'}],{duration:175,easing:'ease-out'})
 if(!ac)return
 try{
 noise(ac,1190,.069,.35);noise(ac,3200,.035,.21);noise(ac,1350,.044,.1,.047)
 const o=ac.createOscillator(),v=ac.createGain(),t=ac.currentTime;o.frequency.setValueAtTime(265,t);o.frequency.exponentialRampToValueAtTime(105,t+.055);v.gain.setValueAtTime(b?.21:.11,t);v.gain.exponentialRampToValueAtTime(.0001,t+.06);o.connect(v).connect(ac.destination);o.start();o.stop(t+.065)
 }catch{}
}
return {prepare,play,duration:1450}
})()
