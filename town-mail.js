// Station postbox presentation. The town owns navigation and the external link.
(() => {
 'use strict';
 const style = document.createElement('style');
 style.textContent = `
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post){align-items:center;justify-content:center;gap:12px;padding: max(48px,env(safe-area-inset-top)) 0 10px;background:#08142830}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post{
 position:relative;isolation:isolate;flex:none;width:min(84%,312px);margin:min(19vh,148px) 0 0;max-height:calc(100% - 65px - min(19vh,148px));padding:0;overflow:visible;border:none!important;border-image:none!important;background:none;box-shadow:none;filter:none}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post :is(.rpg-subtitle,.rpg-menu-title),html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) button:before{display:none!important}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .rpg-window-header{padding:0;margin:0;border:none}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .rpg-menu-list{display:flex;flex-direction:column;gap:0;margin:0!important;padding:0;overflow:visible}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) :is(button,.rpg-title,.rpg-description){
 position:static;transform:none;border:none!important;border-image:none!important;background:none;box-shadow:none;filter:none;margin:0;width:auto;height:auto;min-height:0;padding:6px 3px;display:block;text-align:center;color:#fff3d2;letter-spacing:0;font:16px/1.4 TownMisaki,monospace;text-shadow:2px 2px #171427,-1px -1px #171427,0 0 5px #100e1e}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) button{min-height:44px;cursor:pointer}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) button:focus-visible{outline:2px dotted #f3b869}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) button:active{opacity:.7}
:is(#scene-container,.menu-afterimage):has(> .town-post) canvas{image-rendering:pixelated;pointer-events:none}
:is(#scene-container,.menu-afterimage):has(> .town-post) .mailtag{display:block;margin-top:3px;font:12px/1.3 TownMisaki,monospace;opacity:.86}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post,html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post.reading{
 background:repeating-linear-gradient(120deg,#a74536 0 9px,transparent 9px 17px,#42647b 17px 26px,transparent 26px 34px) top/100% 4px no-repeat,#f8edcf;
 padding:17px 18px 9px;box-shadow:0 0 0 2px #564335,2px 4px #c3aa85,4px 7px #291d2a55}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post :is(button,.rpg-title),html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .reading :is(button,.rpg-title,.rpg-description){color:#47332b;text-shadow:none}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post:not(.reading) .rpg-title{text-align:left;color:#91392d;margin:12px 0 28px}
:is(#scene-container,.menu-afterimage):has(> .town-post) .mailart{position:absolute;right:16px;top:14px;width:52px;height:60px;filter:drop-shadow(1px 2px #97563544)}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post button:first-child{border-block:1px solid #b38d6788!important;color:#743630;padding:12px 0}
html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .reading .rpg-description{text-align:left;white-space:pre-line;line-height:1.65}
@media(prefers-reduced-motion:no-preference){.town-post .mailart{animation:stationStampIn .32s ease-out}@keyframes stationStampIn{from{opacity:.2;translate:0 8px}}}
@media(max-height:600px){html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post{margin:0;max-height:calc(100% - 54px)}html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post){gap:3px}}
@media(max-height:390px){
 html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post.reading{overflow:auto}
 html body[data-mode=C] :is(#scene-container,.menu-afterimage):has(> .town-post) .town-post:not(.reading) .rpg-title{margin:5px 0 16px}
}
 `;
 document.head.append(style);

 function stationStamp() {
   const c = document.createElement('canvas');
   c.className = 'mailart';
   c.setAttribute('aria-hidden','true');
   c.width = 40;
   c.height = 46;
   const g = c.getContext('2d'), iv = '#fff2cb';
   function r(x,y,w,h,color) { g.fillStyle=color; g.fillRect(x,y,w,h); }

 r(0,0,40,46,'#fff9df');for(let i=0;i<46;i+=4){g.clearRect(0,i,1,2);g.clearRect(39,i,1,2);g.clearRect(i,0,2,1);g.clearRect(i,45,2,1)}
 r(3,3,34,40,'#45445a');r(4,4,32,37,'#809eae');r(4,15,32,8,'#e5ae83');r(26,9,6,8,'#ffe599');r(25,10,8,6,'#ffe599');
 for(let i=0;i<32;i++){let h=Math.round(6+4*Math.sin(i*.3));r(i+4,22-h,1,h,'#656e80')}
 r(4,22,32,20,'#344352');r(9,25,22,11,'#ac684b');
 for(let i=0;i<9;i++){r(18-i,17+i,4+i*2,1,'#292842');r(19-i,17+i,2+i*2,1,'#424360')}
 r(7,26,26,2,'#201f32');for(let i of [11,15,23,27])r(i,29,2,5,'#ffcf70');
 r(18,28,4,8,'#372638');r(19,22,3,3,iv);r(6,36,28,1,'#dda970');
 for(let i=0;i<9;i++)r(11+2*i,39,1,1,iv);

   return c;
 }

 function presentPostcard() {
   const scene = document.getElementById('scene-container');
   const board = scene.querySelector('.town-post');
   if (!board) return;
   const en = document.documentElement.lang === 'en';
   const exit = scene.querySelector('.town-exit');
   if (exit) exit.textContent = en ? '← Station' : '← 駅前へ';
   if (window.destinationViewMode === 'message') {
     board.classList.add('reading');
     const text = board.querySelector('.rpg-description');
     if (text) for (const node of text.childNodes) {
       if (node.nodeType !== Node.TEXT_NODE) continue;
       node.data = node.data
       .replace('おたよりを送る','おたよりを書く')
       .replace('Send a message','Write a letter');
     }
     return;
   }
   const write = board.querySelector('.rpg-menu-list button');
   if (!write || window.destinationViewMode !== 'menu') return;
   board.prepend(stationStamp());
   write.textContent = en ? 'Write a letter' : 'おたよりを書く';
   const hint = document.createElement('small');
   hint.className = 'mailtag';
   hint.textContent = en ? 'Opens Google Forms' : '外部フォームが開きます';
   write.append(hint);
 }

 const render = window.renderDestination;
 window.renderDestination = function () {
   const result = render.apply(this, arguments);
   if (window.currentDestinationId === 'town_feedback_box') presentPostcard();
   return result;
 };
})();
