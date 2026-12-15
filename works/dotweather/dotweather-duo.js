// Two registered cities, one sky. Keep weather, settings and the transition clock on the host UI.
(() => {
  "use strict";
  const U = DotWeatherUI.prototype;
  const { draw, update, touch, transitionToCity } = U;
  const enabled = ui => ui.viewMode === "duo" && ui.cities.length > 1;
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  function neighbor(ui) {
    const other = Object.create(ui);
    other.cityIndex = (ui.cityIndex + 1) % ui.cities.length;
    return other.getDisplayCity();
  }

  function canvas() {
    const layer = document.createElement("canvas");
    layer.width = 720;
    layer.height = 640;
    return layer;
  }

  class Duo {
    constructor() {
      this.sky = canvas();
      this.fade = canvas();
      this.mask = canvas();
      this.masks = [];
      this.worlds = [0, 1].map(i => {
        const w = new DotWeatherWorld(360, 640);
        const skyline = w.drawSkyline;
        w.drawSky = () => {};
        w.updateCelestialPosition = city => ({
          x: Math.round(i ? this.width * .69 : 360 - this.width * .69),
          y: Math.round(this.height * (this.height < 500 ? .35 : city.timeOfDay === "dawn" ? .24 : .46))
        });
        const body = w.drawCelestialBody;
        w.drawCelestialBody = (s,c,p) => c.timeOfDay === "dawn" ? w.drawSun(s,p) : body.call(w,s,c,p);
        w.drawSkyline = (s,c) => {
          // Fade clouds and precipitation into the shared sky before drawing solid roofs.
          withCanvasContext(ctx => ctx.drawImage(this.fade, i ? -360 : 0, 0));
          skyline.call(w,s,c);
        };
        return w;
      });
    }

    prepare(cities, transitions) {
      const key = JSON.stringify([this.width, ...this.worlds.map((w,i) => {
        const s = w.resolveSkyStyle(w.getStyle(cities[i]), transitions[i]);
        return [s.top, s.bottom, s.haze];
      })]);
      if (this.key === key) return;
      this.key = key;
      const g = this.sky.getContext("2d");
      const radius = Math.round(this.width * .4);
      // Canvas rows use Codea's upward y axis. Match the native sky bands and haze.
      for (let y=0; y<640; y+=4) {
        const colors = this.worlds.map((w,i) =>
          w.getSkyColorAt(cities[i],transitions[i],y-y%8));
        const grad = g.createLinearGradient(360-radius,0,360+radius,0);
        for (let j=0; j<=12; j++) {
          const f=j/12, t=f*f*(3-2*f);
          const rgb=colors[0].map((a,k)=>Math.round(a+(colors[1][k]-a)*t));
          grad.addColorStop(f,"rgb("+rgb.join(",")+")");
        }
        g.fillStyle=grad;
        g.fillRect(0,y,720,4);
      }
      const f=this.fade.getContext("2d");
      f.globalCompositeOperation="copy";
      f.drawImage(this.sky,0,0);
      const alpha=f.createLinearGradient(360-radius*.65,0,360+radius*.65,0);
      alpha.addColorStop(0,"transparent");
      alpha.addColorStop(.5,"black");
      alpha.addColorStop(1,"transparent");
      f.globalCompositeOperation="destination-in";
      f.fillStyle=alpha;
      f.fillRect(0,0,720,640);
    }

    dither(ui, level) {
      if (!level) return;
      const g=this.mask.getContext("2d");
      if (!this.masks[level]) {
        const tile=document.createElement("canvas");
        tile.width=tile.height=8;
        const t=tile.getContext("2d");
        for(let y=0;y<4;y++) for(let x=0;x<4;x++) {
          if(!ui.isTransitionPixelAllowed(x+1,y+1,level)) t.fillRect(2*x,2*y,2,2);
        }
        this.masks[level]=g.createPattern(tile,"repeat");
      }
      g.globalCompositeOperation="copy";
      g.drawImage(this.sky,0,0);
      g.globalCompositeOperation="destination-in";
      g.fillStyle=this.masks[level];
      g.fillRect(0,0,720,640);
      withCanvasContext(ctx=>ctx.drawImage(this.mask,this.width-360,0));
    }

    render(ui) {
      const width=this.width=SSE.viewport.logicalWidth/2;
      const height=this.height=SSE.viewport.logicalHeight;
      const cities=[ui.getDisplayCity(),neighbor(ui)];
      const tr=ui.getTransitionView();
      const transitions=[tr,{...tr,oldSky:this.oldRight}];
      this.prepare(cities,transitions);
      withCanvasContext(ctx=>ctx.drawImage(this.sky,width-360,0));
      this.worlds.forEach((w,i)=>{
        const c=cities[i], center=(i+.5)*width;
        withCanvasContext(ctx=>{
          ctx.beginPath();
          ctx.rect(i*width,0,width,height);
          ctx.clip();
          ctx.translate(i ? width : width-360,0);
          w.draw(c,{lowPower:ui.lowPower||reduced(),forecast:false,transition:transitions[i]});
        });
        const style=w.getStyle(c);
        const colors=DotWeatherUI.lettering(c,{...style,
          top:style.top.map((v,k)=>style.bottom[k]+(v-style.bottom[k])*height/640)});
        const text=(value,y,scale,spacing,ink,x=center)=>
          DotWeatherPixel.drawText(value,x,height-y,{scale,spacing,...ink,align:"center"});
        const name=ui.fitCityName(c.name,Math.floor((width-56)/9));
        const fit=(value,y,max,ink)=>{
          const size=Math.min(2,Math.floor(4*max/(6*value.length))/4);
          text(value,y,size,Math.min(4,Math.floor(max/value.length-5*size)),ink);
        };
        fit(name,48,width-56,colors.name);
        fit(c.description,82,width-16,colors.condition);
        const temp=ui.formatTemperature(c.temp);
        const size=Math.min(7,Math.floor((width-10)/(5.6*temp.length)));
        text(temp,154+Math.round(size*3.5),size,Math.floor(size*.6),colors.current);
        text(i?">":"<",48,2,2,{...colors.control,alpha:Math.round(ui.menuAlpha*225)},i?2*width-16:16);
      });
      withCanvasContext(ctx=>{
        ctx.globalAlpha=ui.menuAlpha;
        ctx.fillStyle="rgba(12,20,43,.42)";
        ctx.fillRect(width-13,height-24,26,18);
        ctx.fillStyle="#fff4ec";
        for(let j=-1;j<=1;j++)ctx.fillRect(width-5,height-16+j*4,10,2);
      });
      this.dither(ui,tr.level);
    }
  }

  U.update=function(dt) {
    update.call(this,dt);
    if(this.viewMode==="duo" && this.cities.length<2) DotWeatherViewMode.get(this);
    const active=enabled(this)&&!this.menuOpen&&!this.preview;
    const wide=active&&WIDTH>HEIGHT;
    if(SSE.viewport.logicalWidth!==(wide?720:360)) SSE.viewport.configure(wide?720:360,wide?360:640);
    if(!active)return;
    this.duo ||= new Duo();
    if(!reduced()) this.duo.worlds.forEach(w=>w.update(dt,{lowPower:this.lowPower}));
  };
  U.draw=function(){
    if(!enabled(this)||this.menuOpen||this.preview)return draw.call(this);
    this.duo ||= new Duo();
    this.duo.render(this);
  };
  U.transitionToCity=function(index,context){
    if(enabled(this)&&!this.transitioning){
      this.duo ||= new Duo();
      this.duo.oldRight=this.duo.worlds[1].captureSky(neighbor(this));
      if(reduced()){
        this.cityIndex=(index+this.cities.length)%this.cities.length;
        this.menuOpen=false;
        this.panelMode="menu";
        this.world.setCity(this.getCity());
        this.saveCityState(this.getCity().id);
        return;
      }
    }
    return transitionToCity.call(this,index,context);
  };
  U.touch=function(t,context){
    if(!enabled(this)||this.menuOpen||this.preview)return touch.call(this,t,context);
    const hidden=this.menuAlpha<.08;
    this.menuIdle=0;
    this.menuAlpha=1;
    if(t.state===BEGAN)this.duoWake=hidden;
    if(this.transitioning||t.state!==ENDED||this.duoWake)return true;
    const w=SSE.viewport.logicalWidth,top=SSE.viewport.logicalHeight-t.y;
    if(top>84)return true;
    if(t.x<44||t.x>w-44)this.switchCity(t.x<44?-1:1,context);
    else {
      this.menuOpen=true;
      this.panelMode=Math.abs(t.x-w/2)<24&&top<42?"menu":"cities";
    }
    return true;
  };
})();
