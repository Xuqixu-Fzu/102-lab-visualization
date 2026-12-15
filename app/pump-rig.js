(() => {
'use strict';
// Functional model only: illustrative supply routing, not installation or flow data.
const TAU=2*Math.PI,X=[1,0,0],Y=[0,1,0];
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,m)=>a.map(x=>x*m);
const norm=x=>{const m=Math.hypot(...x)||1;return mul(x,1/m);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a,b,t)=>add(a,mul(sub(b,a),t)), point=(o,x,y,z)=>add(o,[x,y,z]);
const clamp=x=>Math.max(0,Math.min(x,1));
const spec=Object.freeze([
 {id:'P1',origin:[-.42,0,.46],port:[-.025,.34,.46],body:[.27,.38,.43],rail:[.30,.57,.56],light:[.56,.93,.88]},
 {id:'P2',origin:[-2.17,0,-1.77],port:[-1.775,.34,-1.77],body:[.42,.37,.30],rail:[.57,.46,.33],light:[.98,.76,.47]}
]);
function tri(out,a,b,c,n){out.push(...a,...n,...b,...n,...c,...n);}
function box(out,c,l){
 for(const [n,u,v] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]]){
  const p=(a,b)=>c.map((x,i)=>x+(n[i]+a*u[i]+b*v[i])*l[i]/2);
  const [a,b,d,e]=[p(-1,-1),p(1,-1),p(1,1),p(-1,1)];
  tri(out,a,b,d,n);tri(out,a,d,e,n);
 }
}
function tube(out,a,b,r1,r2=r1,N=10,caps=false){
 const d=sub(b,a);if(Math.hypot(...d)<1e-5)return;
 const ax=norm(d),u=norm(cross(ax,Math.abs(ax[1])>.95?X:Y)),v=cross(ax,u);
 const n=i=>add(mul(u,Math.cos(TAU*i/N)),mul(v,Math.sin(TAU*i/N)));
 for(let i=0;i<N;i++){
  const e=n(i),f=n(i+1),p=add(a,mul(e,r1)),q=add(a,mul(f,r1)),s=add(b,mul(e,r2)),t=add(b,mul(f,r2));
  out.push(...p,...e,...t,...f,...q,...f,...p,...e,...s,...e,...t,...f);
  if(caps){tri(out,a,q,p,mul(ax,-1));tri(out,b,s,t,ax);}
 }
}
const anglePhase=turns=>TAU*((turns%1+1)%1);
const amp=(v,ref)=>Number.isFinite(v)?clamp((Math.abs(v)-1)/(ref-1)):0;
const rpm2=(f,loadV=0)=>{
 const road=f.configuration==='five'?Math.max(Math.abs(f.left.roadVelocity),Math.abs(f.right.roadVelocity)):Math.abs(f.roadVelocity);
 return 360+980*clamp((road+Math.abs(loadV)*.22)/73);
};
function state({recRpm,recTurns,demoRpm,demoTurns,time,playing,frame,motion,loadV}){
 const five=frame.configuration==='five',useP1=Number.isFinite(recRpm)&&recRpm>=0,useP2=Number.isFinite(demoRpm)&&demoRpm>=0;
 const loads={
  steerLeft:amp(motion.left,53),steerRight:amp(motion.right,53),tie:amp(motion.tie,13),
  ...(five?{midL:amp(frame.left.midVelocity,34),midR:amp(frame.right.midVelocity,34),
    roadL:amp(frame.left.roadVelocity,59),roadR:amp(frame.right.roadVelocity,59)}:
   {mid:amp(frame.midVelocity,42),road:amp(frame.roadVelocity,48)}),
  load:five?amp(loadV,21):0
 };
 loads.p1Steer=Math.max(loads.steerLeft,loads.steerRight,loads.tie);
 loads.p1Susp=Math.max(loads.mid||0,loads.midL||0,loads.midR||0);
 loads.p1Bus=Math.max(loads.p1Steer,loads.p1Susp);
 loads.p2Bus=Math.max(loads.load,loads.road||0,loads.roadL||0,loads.roadR||0);
 return {rpm:[useP1?recRpm:null,useP2?demoRpm:null],phase:[anglePhase((recTurns||0)*.10),anglePhase((demoTurns||0)*.10)],time,playing,loads,rig:five?'five':'three'};
}
function motorMeshes(){
 const z=[[],[],[],[],[]];
 for(const [i,p] of spec.entries()){
  const o=p.origin,f=(a,b,c)=>point(o,a,b,c),axis=(l,r,y,rad)=>tube(z[i+2],f(l,y,0),f(r,y,0),rad,rad,20,true);
  box(z[0],f(-.015,.035,0),[.88,.075,.44]);box(z[1],f(-.015,.087,0),[.80,.037,.37]);
  for(const x of [-.26,.16])for(const q of [-.12,.12])box(z[1],f(x,.105,q),[.115,.12,.12]);
  axis(-.29,.105,.245,.142);axis(-.325,-.276,.245,.156);
  for(let k=0;k<7;k++)axis(-.260+k*.050,-.245+k*.050,.245,.155);
  tube(z[0],f(-.338,.245,0),f(-.328,.245,0),.119,.119,28,true);
  tube(z[1],f(.096,.245,0),f(.20,.245,0),.078,.078,16,true);
  box(z[i+2],f(.25,.25,0),[.24,.229,.238]);box(z[1],f(.365,.25,0),[.036,.261,.267]);
  box(z[i+2],f(-.06,.397,0),[.20,.067,.16]);
  box(z[1],f(.30,.379,.0),[.13,.026,.135]);
  tube(z[4],f(.37,.34,0),p.port,.036,.036,10,true);
 }
 return [[z[0],[.19,.245,.27]],[z[1],[.62,.66,.65]],[z[2],spec[0].body],[z[3],spec[1].body],[z[4],[.71,.65,.50]]].map(([v,color])=>({vertices:new Float32Array(v),color}));
}
function pointsOf(p){
 const out=[p[0]];
 for(let i=1;i+1<p.length;i++){
  const a=p[i-1],b=p[i],c=p[i+1],d=Math.min(.066,Math.hypot(...sub(a,b))*.32,Math.hypot(...sub(c,b))*.32);
  if(d<.0001){out.push(b);continue;}
  const u=add(b,mul(norm(sub(a,b)),d)),v=add(b,mul(norm(sub(c,b)),d));
  out.push(u,mix(mix(u,b,.33),mix(b,v,.33),.33),mix(mix(u,b,.67),mix(b,v,.67),.67),v);
 }
 out.push(p.at(-1));return out;
}
function branch(id,pump,key,points,endpoint=false){
 const p=pointsOf(points),meters=[0];for(let i=1;i<p.length;i++)meters.push(meters[i-1]+Math.hypot(...sub(p[i],p[i-1])));
 const at=d=>{let i=1;const t=Math.max(0,Math.min(meters.at(-1),d));while(i<p.length-1&&meters[i]<t)i++;return mix(p[i-1],p[i],(t-meters[i-1])/(meters[i]-meters[i-1]||1));};
 return {id,pump,key,p,meters,at,length:meters.at(-1),endpoint};
}
function layout(hall,ground,rig){
 const five=rig==='five',susp=(x,y,z)=>[hall.susp[0]+x,ground[1]+y,hall.susp[2]+z];
 const st=(x,y,z)=>[hall.steer[0]+x,ground[0]+y,hall.steer[2]+z];
 const m1=[-.05,.115,-.48],m2=susp(-.50,.105,1.03),
       m3=susp(.71,.18,.58),m4=susp(-.71,.13,.64),ms=st(-.92,.071,.01);
 const lines=[];
 const b=(id,pump,key,points,end)=>lines.push(branch(id,pump,key,points,end));
 b('p1-main',0,'p1Bus',[spec[0].port,[.084,.34,.46],[.084,.115,.46],[.084,.115,-.48],m1]);
 b('p1-steer-feed',0,'p1Steer',[m1,[.22,.115,-.48],[.22,.115,-.565],[ms[0],.115,-.565],ms]);
 b('p1-control-feed',0,'p1Susp',[m1,[-.86,.115,-.48],[-.86,.115,-2.35],[m3[0],.115,-2.35],m3]);
 b('p2-main',1,'p2Bus',[spec[1].port,[-1.66,.34,-1.77],[-1.66,.105,-1.77],[-1.66,.105,m2[2]],m2,m4]);
 for(const [id,key,z] of [['assist-left','steerLeft',-.62],['tie','tie',0],['assist-right','steerRight',.62]]){
  const end=st(-.54,.014,z),base=[ms[0],ms[1],end[2]];
  b(id,0,key,[ms,base,[base[0],end[1],end[2]],end],true);
 }
 function control(key,x){
  const end=susp(x,1.38,.35),rise=[m3[0],end[1],m3[2]];
  b(key==='mid'?'control':key==='midL'?'control-left':'control-right',0,key,[m3,rise,[end[0],end[1],rise[2]],end],true);
 }
 function road(key,x){
  const end=susp(x,.58,.43),base=[end[0],m4[1],m4[2]];
  b(key==='road'?'road':key==='roadL'?'road-left':'road-right',1,key,[m4,base,[base[0],end[1],base[2]],end],true);
 }
 if(five){control('midL',-.33);control('midR',.39);road('roadL',-.37);road('roadR',.43);}
 else{control('mid',.035);road('road',.035);}
 const load=susp(.035,2.23,.43);
 b('load',1,'load',[m4,[m4[0],load[1],m4[2]],[load[0],load[1],m4[2]],load],true);
 const pipeV=[[],[],[]];
 for(const line of lines){
  const pl=pipeV[line.pump],p=line.p;
  for(let i=1;i<p.length;i++)tube(pl,p[i-1],p[i],.022,.022,8);
  if(line.endpoint)box(pipeV[2],p.at(-1),[.067,.082,.072]);
 }
 for(const m of [m1,m3,m4,ms])box(pipeV[2],m,[.128,.080,.106]);
 return {lines,meshes:[
  {vertices:new Float32Array(pipeV[0]),color:spec[0].rail},
  {vertices:new Float32Array(pipeV[1]),color:spec[1].rail},
  {vertices:new Float32Array(pipeV[2]),color:[.65,.65,.59]}
 ]};
}
function rotors(s){
 return spec.map((u,i)=>{
  const p=s.phase[i],o=u.origin,buffer=[];
  const origin=point(o,-.358,.245,0),q=(t,r)=>point(origin,0,r*Math.cos(t),r*Math.sin(t));
  tube(buffer,point(origin,-.012,0,0),point(origin,.026,0,0),.048,.048,12,true);
  for(let j=0;j<5;j++){
   const t=p+TAU*j/5; tube(buffer,q(t,.031),q(t+.27,.095),j===0?.019:.011,j===0?.019:.011,6,true);
  }
  return {vertices:new Float32Array(buffer),color:u.light};
 });
}
function markers(layout,s){
 const out=[[],[]], details=[];
 if(s.playing)for(const branch of layout.lines){
  const amount=s.loads[branch.key]||0;if(!(s.rpm[branch.pump]>0)||amount<.026)continue;
  const stride=.64,head=(s.time*(.88+branch.pump*.16))%stride;
  for(let d=head+.095;d<branch.length-.048;d+=stride){
   const p=branch.at(d), q=branch.at(Math.max(0,d-.065-.095*amount)),t=branch.at(Math.min(branch.length,d+.044+.022*amount));
   const v=out[branch.pump];tube(v,q,p,.024,.026,7);tube(v,p,t,.038,.004,7);
   details.push({branch:branch.id,pump:branch.pump,d,tail:q,tip:t});
  }
 }
 return {packets:out.map((v,i)=>({vertices:new Float32Array(v),color:spec[i].light})),details};
}
window.PumpRig=Object.freeze({spec,state,rpm2,layout,motorMeshes,rotors,markers});
})();
