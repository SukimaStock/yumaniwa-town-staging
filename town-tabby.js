// C2, the tabby at the oden stall. Both scenes use the town's local clock.
window.YUMANIWA_TABBY=(()=>{
 function atBoard(minute){
   const lighting=window.YUMANIWA_TOWN_LIGHTING || parent.YUMANIWA_TOWN_LIGHTING;
   if(!lighting)return minute>=300 && minute<1020; // standalone board
   const period=lighting.periodForLocalTime(Math.floor(minute/60),minute%60);
   return period==='morning'||period==='noon'
 }
const kitten={
  width:15,height:10,faceX:6,ear:6,neck:2,
  back:[
   '...000000',
   '.006565450',
   '.0554353440',
   '054335534430',
   '054455444330',
   '043444333220',
   '.0332222110',
   '..00000000'
  ],
  chin:['..4354333333','.434556777760','0344456788760','0333455677650','.00000000000'],
  face:[
   '0.......0',
   '050000050',
   '05b545b50',
   '055474550',
   '045575540',
   '061181160',
   '0688b8860',
   '.0788870.',
   '..00000..'
  ],
  tail:['.0','0430','05443210','034434450','.024334450','..00000000'],
  tipX:7,tipY:7,tip:['.67','45780','2300']

};
const coat='211d2b 352d40 443f53 54556b 697187 818ca0 a5afbb c5c8c7 f6e2c0 d9b09b b37374 e49388 635063 a69895 37333e fff1d3'.split(' ').map(c=>'#'+c);
 return {kitten,coat,atBoard}
})();
