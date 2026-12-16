(() => {
'use strict';
const AXLES=Object.freeze([5.25,3.15,1.05,-1.05,-3.15,-5.25]), TRACK=1.50, R=.71985;
const START=-8.5, END=25, RATE=2.15;
const roads=Object.freeze({
 speedbump:{name:'全宽减速带',note:'同一根减速带。左右同轴同时抬起，六轴按轴距逐个经过。',markers:[{z:5.5,x:0,w:3.65}]},
 leftdip:{name:'左侧下陷',note:'只改变左轮迹。右轮保持在平路，留意车架的侧倾和左右行程差。',markers:[{z:5.7,x:-1.5,w:1.3}]},
 mixed:{name:'交错起伏',note:'左凸、右陷，再接全宽缓坡；左右轮与前后轴依次动作。',markers:[{z:3.2,x:-1.5,w:1.25},{z:6.8,x:1.5,w:1.25},{z:10.6,x:0,w:3.65}]}
});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function pulse(z,c,w){const r=(z-c)/w;return Math.abs(r)>=1?0:.5+.5*Math.cos(Math.PI*r);}
function track(x,x0){return pulse(x,x0,1.37);}
function roadHeight(road,x,z){
 if(road==='leftdip')return -.22*track(x,-TRACK)*pulse(z,5.7,2.55);
 if(road==='mixed')return .23*track(x,-TRACK)*pulse(z,3.2,1.65)-.205*track(x,TRACK)*pulse(z,6.8,2.18)+.155*pulse(z,10.6,2.5);
 return .285*pulse(z,5.5,1.76);
}
function support(road,x,z){
 let best=roadHeight(road,x,z)+R;
 for(let i=-12;i<=12;i++){
  const dx=i*.0435;
  best=Math.max(best,roadHeight(road,x,z+dx)+Math.sqrt(R*R-dx*dx));
 }
 return best;
}
function frame(road,dist){
 const corners=[]; let m=0,p=0,r=0, zz=0,xx=0,active=0;
 for(let axle=0;axle<AXLES.length;axle++)for(const x of [-TRACK,TRACK]){
  const offset=AXLES[axle],z=dist+offset,ground=roadHeight(road,x,z);
  const hubY=support(road,x,z);
  const h=(support(road,x,z-.12)*.50+support(road,x,z-.54)*.32+support(road,x,z-1.12)*.18)-R;
  m+=h;p+=h*offset;r+=h*x;zz+=offset*offset;xx+=x*x;
  if(Math.abs(ground)>.038)active++;
  corners.push({axle:axle+1,side:x<0?'L':'R',x,offset,z,ground,hubY});
 }
 const heave=m/12*.58, pitch=Math.atan(p/zz*.69), roll=Math.atan(r/xx*.72);
 return {corners,heave,pitch,roll,active};
}
window.ChassisMotion=Object.freeze({AXLES,TRACK,R,START,END,RATE,roads,clamp,roadHeight,support,frame});
})();