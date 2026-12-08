// After Hours audio lab 01: same constant-step WSOLA grain algorithm.
// This standalone diagnostic accepts one decoded stereo/mono buffer.
class AHStretch extends AudioWorkletProcessor {
 static get parameterDescriptors(){return [{name:'playbackRate',defaultValue:1,minValue:.02,maxValue:5,automationRate:'k-rate'}];}
 constructor(options){super();const o=options.processorOptions||{};
  this.ch=o.sample;this.n=this.ch[0].length;this.step=o.fs/sampleRate;
  this.H=Math.max(128,Math.round(sampleRate*.020));this.search=Math.round(o.fs*.006);this.q=o.offset*o.fs;this.startFrame=o.startFrame;
  this.prev=[new Float32Array(this.H),new Float32Array(this.H)];this.chunk=[new Float32Array(this.H),new Float32Array(this.H)];
  this.weights=new Float32Array(this.H);for(let j=0;j<this.H;j++)this.weights[j]=.5-.5*Math.cos(Math.PI*(j+.5)/this.H);
  this.first=true;this.idx=this.H;this.reported=false;
 }
 wrap(x){return ((x%this.n)+this.n)%this.n;}
 read(c,x){if(x<0||x>=this.n)x=this.wrap(x);const a=Math.floor(x),f=x-a;return c[a]+(c[a+1===this.n?0:a+1]-c[a])*f;}
 corr(x,stride){const l=this.ch[0],r=this.ch[1]||l,p=this.prev[0],q=this.prev[1];let dot=0,aa=0,bb=0;
  for(let j=0;j<this.H;j+=stride){const k=x+j*this.step,a=p[j],b=q[j],c=this.read(l,k),d=this.read(r,k);dot+=a*c+b*d;aa+=a*a+b*b;bb+=c*c+d*d;}
  return aa>1e-8&&bb>1e-8?dot/Math.sqrt(aa*bb):0;
 }
 makeChunk(speed){let x=this.q;const h=this.H;
  if(!this.first){const expected=this.wrap(this.lastX+h*this.step),diff=this.wrap(x-expected+this.n/2)-this.n/2;
   if(Math.abs(speed-1)<.0001&&Math.abs(diff)<.51){x=expected;}
   else{let best=-Infinity,bestD=0;const search=this.search;
    const score=(d,stride)=>this.corr(x+d,stride)-.025*Math.abs(d)/Math.max(1,search);
    const coarse=Math.max(2,Math.round(this.step*6));for(let d=-search;d<=search;d+=coarse){const v=score(d,8);if(v>best){best=v;bestD=d;}}
    const v0=score(0,8);if(v0>=best){bestD=0;}
    const center=bestD;best=-Infinity;for(let d=center-coarse;d<=center+coarse;d++){if(Math.abs(d)>search)continue;const v=score(d,4);if(v>best){best=v;bestD=d;}}
    x=this.wrap(x+bestD);
   }
  }
  for(let k=0;k<2;k++){const c=this.ch[k]||this.ch[0],out=this.chunk[k],tail=this.prev[k];for(let j=0;j<h;j++){const a=this.read(c,x+j*this.step),w=this.weights[j];out[j]=this.first?a:tail[j]*(1-w)+a*w;tail[j]=this.read(c,x+(j+h)*this.step);}}
  this.first=false;this.lastX=x;this.idx=0;
 }
 process(inputs,outputs,params){const out=outputs[0];if(!out?.length)return true;const speed=params.playbackRate[0],len=out[0].length;
  for(let i=0;i<len;i++){const frame=currentFrame+i;if(frame<this.startFrame)continue;
   if(this.first&&frame>this.startFrame)this.q=this.wrap(this.q+(frame-this.startFrame)*speed*this.step);
   if(this.idx>=this.H)this.makeChunk(speed);
   for(let c=0;c<out.length;c++)out[c][i]=this.chunk[Math.min(1,c)][this.idx];
   this.idx++;this.q+=speed*this.step;if(this.q>=this.n)this.q%=this.n;
   if(!this.reported){this.reported=true;this.port.postMessage({type:'rendering'});}
  }return true;
 }
}
registerProcessor('ah-stretch',AHStretch);
