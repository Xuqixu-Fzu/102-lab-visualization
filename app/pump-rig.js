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
 const steerMove=motion.left*motion.right<0?motion.left:0;
 const workMotion={assist:steerMove,tie:motion.tie,load:five?-loadV:0,
  ...(five?{midL:frame.left.midVelocity,midR:frame.right.midVelocity,roadL:frame.left.roadVelocity,roadR:frame.right.roadVelocity}:{mid:frame.midVelocity,road:frame.roadVelocity})};
 const loads={
  assist:amp(steerMove,53),tie:amp(motion.tie,13),
  ...(five?{midL:amp(frame.left.midVelocity,34),midR:amp(frame.right.midVelocity,34),
    roadL:amp(frame.left.roadVelocity,59),roadR:amp(frame.right.roadVelocity,59)}:
   {mid:amp(frame.midVelocity,42),road:amp(frame.roadVelocity,48)}),
  load:five?amp(loadV,21):0
 };
 loads.p1Steer=Math.max(loads.assist,loads.tie);
 loads.p1Susp=Math.max(loads.mid||0,loads.midL||0,loads.midR||0);
 loads.p1Bus=Math.max(loads.p1Steer,loads.p1Susp);
 loads.p2Bus=Math.max(loads.load,loads.road||0,loads.roadL||0,loads.roadR||0);
 return {rpm:[useP1?recRpm:null,useP2?demoRpm:null],phase:[anglePhase((recTurns||0)*.10),anglePhase((demoTurns||0)*.10)],time,playing,loads,motion:workMotion,rig:five?'five':'three'};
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
const TINTS=[
 [[.25,.60,.58],[.35,.44,.47],[.28,.52,.51],[.38,.54,.57]],
 [[.69,.49,.27],[.50,.46,.40],[.56,.43,.29],[.62,.54,.44]]
];
const kindIndex={P:0,T:1,A:2,B:3};
const tankPort=u=>point(u.origin,.34,.265,.51);
function layout(hall,ground,rig){
 const five=rig==='five',susp=(x,y,z)=>[hall.susp[0]+x,ground[1]+y,hall.susp[2]+z],st=(x,y,z)=>[hall.steer[0]+x,ground[0]+y,hall.steer[2]+z];
 const pump1=[.02,.110,-.42],pump2=susp(-.54,.115,1.01);
 const control=susp(.77,1.16,.59), service=susp(-.83,.43,.67), steer=st(-.91,.096,.025);
 const lines=[],blocks=[],work=[],trunkTags=[];
 const b=(id,pump,key,kind,points,station='')=>{const v=branch(id,pump,key,points,Boolean(station));lines.push({...v,kind,station});};
 const off=(p,k)=>point(p,0,k*.018,k*.123);
 for(const [i,power] of spec.entries()){
  const trunk=i?pump2:pump1, p0=off(trunk,0), t0=off(trunk,1), p=power.port,t=tankPort(power);
  const lead=i?-.050:.11;
  b('p'+(i+1)+'-supply',i,i?'p2Bus':'p1Bus','P',[p,[p[0]+lead,p[1],p[2]],[p[0]+lead,p0[1],p[2]],[p[0]+lead,p0[1],p0[2]],p0]);
  b('p'+(i+1)+'-return',i,i?'p2Bus':'p1Bus','T',[t,[t[0]+lead+.10,t[1],t[2]],[t[0]+lead+.10,t0[1],t[2]],[t[0]+lead+.10,t0[1],t0[2]],t0]);
  trunkTags.push([p[0]+lead,p0[1]+.06,p[2]-.094],[t[0]+lead+.10,t0[1]+.065,t[2]-.12]);
  blocks.push({p:off(trunk,.5),size:[.14,.077,.237]});
 }
 function bus(which,key,start,end,via){
  for(const [j,k] of ['P','T'].entries()){
   const a=off(start,j),z=off(end,j);
   b(key+'-'+k,which,key,k,[a,...via(a,z,j),z]);
  }
  blocks.push({p:off(end,.5),size:[.16,.143,.312]});
 }
 bus(0,'p1Steer',pump1,steer,(a,z,i)=>[[.26+i*.093,a[1],a[2]],[.26+i*.093,a[1],z[2]],[z[0],a[1],z[2]]]);
 bus(0,'p1Susp',pump1,control,(a,z,i)=>[[-.83-i*.086,a[1],a[2]],[-.83-i*.086,a[1],-2.24+i*.115],[z[0]+i*.085,a[1],-2.24+i*.115],[z[0]+i*.085,z[1],z[2]]]);
 bus(1,'p2Bus',pump2,service,(a,z,i)=>[[a[0],a[1],z[2]+.162+i*.085],[z[0]-.116*i,a[1],z[2]+.162+i*.085],[z[0]-.116*i,z[1],z[2]]]);
 // A/B wires are paired after the valve. Same A passage reaches left cap/right rod.
 for(const [device,side] of [['assistLeft',-1],['assistRight',1],['tie',0]]){
  const key=side?'assist':'tie';
  for(const [j,k] of ['A','B'].entries()){
   const first=side===1?1-j:j, z=side*(first?.714:.418)+(side?0:first?.21:-.21);
   const tier=.042+j*.094+(side?0:.105),a=point(steer,j*.046-.027,.042,side*.068+j*.043+(side?0:-.018));
   const neck=point(a,j*.028+.018,tier-.042,0),anchor=st(-.55+j*.075,.072+j*.105,z);
   b(device+'-'+k,0,key,k,[a,neck,[neck[0],neck[1],anchor[2]], [anchor[0],neck[1],anchor[2]], anchor],device);
   work.push({id:device+'-'+k,device,pump:0,key,kind:k,port:first,anchor});
  }
 }
 function serviceDevice(device,pump,key,x,h,source,dist=.14){
  for(const [j,k] of ['A','B'].entries()){
   const a=point(source,j*dist*.53-.026,.043,.032+j*.094);
   const y=h[j],z=.64+j*.085,anchor=susp(x+(j?.035:-.055),y,z);
   const elbow=[a[0],anchor[1],a[2]];
   b(device+'-'+k,pump,key,k,[a,elbow,[anchor[0],anchor[1],elbow[2]],anchor],device);
   work.push({id:device+'-'+k,device,pump,key,kind:k,port:j,anchor});
  }
 }
 if(five){
  serviceDevice('controlLeft',0,'midL',-.34,[1.13,1.48],control);
  serviceDevice('controlRight',0,'midR',.39,[1.16,1.52],point(control,.07,-.28,-.12));
  bus(0,'p1Susp',point(control,0,-.01,0),point(control,.07,-.28,-.12),(a,z)=>[[z[0],a[1],a[2]],[z[0],z[1],a[2]]]);
  serviceDevice('roadLeft',1,'roadL',-.366,[.415,.792],service);
  serviceDevice('roadRight',1,'roadR',.434,[.415,.792],point(service,-.025,-.17,-.036));
  bus(1,'p2Bus',service,point(service,-.025,-.17,-.036),(a,z)=>[[z[0]-.08,a[1],a[2]],[z[0]-.08,z[1],a[2]]]);
 }else{
  serviceDevice('control',0,'mid',.035,[1.222,1.564],control);
  serviceDevice('road',1,'road',.035,[.438,.822],service);
 }
 serviceDevice('load',1,'load',.035,[2.752,2.390],point(service,-.097,.11,-.05));
 blocks.push({p:point(service,-.064,.075,-.028),size:[.22,.23,.277]});
 const slots=Array.from({length:8},()=>[]),solid=[];
 for(const line of lines){
  const v=slots[line.pump*4+kindIndex[line.kind]],p=line.p;
  const r=line.kind==='P'||line.kind==='T'?.019:.014;
  for(let i=1;i<p.length;i++)tube(v,p[i-1],p[i],r,r,8);
 }
 for(const s of blocks){
  box(solid,s.p,s.size);box(solid,point(s.p,0,s.size[1]*.57,0),[s.size[0]*.78,.024,s.size[2]*.88]);
 }
 for(const w of work)box(solid,w.anchor,[.038,.046,.039]);
 return {lines,work,trunkTags,meshes:[
  ...slots.map((v,i)=>({vertices:new Float32Array(v),color:TINTS[Math.floor(i/4)][i%4]})),
  {vertices:new Float32Array(solid),color:[.48,.54,.53]}
 ].filter(q=>q.vertices.length)};
}
function mkTanks(){
 const shell=[],trim=[];
 for(const u of spec){
  const o=tankPort(u);box(shell,point(o,0,-.165,.025),[.265,.201,.34]);
  box(trim,point(o,0,-.053,.025),[.281,.029,.351]);
  box(trim,point(o,.079,-.028,.093),[.052,.026,.050]);
  tube(trim,point(o,0,-.05,0),o,.028,.028,8,true);
 }
 return [{vertices:new Float32Array(shell),color:[.35,.40,.40]},{vertices:new Float32Array(trim),color:[.59,.66,.65]}];
}
const cubic=(a,b,c,d,t)=>mix(mix(mix(a,b,t),mix(b,c,t),t),mix(mix(b,c,t),mix(c,d,t),t),t);
function hoses(plan,ports){
 const slots=Array.from({length:8},()=>[]),metal=[],sleeve=[],connectors=[],lines=[];
 for(const w of plan.work){
  const fit=ports[w.device]?.[w.port];if(!fit)continue;
  const {seat,normal}=fit, step=(x)=>add(seat,mul(normal,x)),end=step(.074);
  const h1=mix(w.anchor,end,.29),h2=step(.171);
  const p=Array.from({length:9},(_,i)=>cubic(w.anchor,h1,h2,end,i/8));
  const v=slots[w.pump*4+kindIndex[w.kind]], r=.013;
  for(let i=1;i<p.length;i++)tube(v,p[i-1],p[i],r,r,7);
  tube(metal,step(-.006),step(.019),.033,.030,10,true);
  tube(metal,step(.018),step(.042),.026,.026,6,true);
  tube(sleeve,step(.041),step(.066),.019,.016,8,true);
  tube(metal,step(.065),end,.017,.015,10,true);
  const traced=branch('hose-'+w.id,w.pump,w.key,p,true);
  lines.push({...traced,kind:w.kind,station:w.device});
  connectors.push({...w,seat,normal,end,body:fit.body,axial:fit.axial,radius:fit.radius,meshHit:fit.meshHit,terminalGap:Math.hypot(...sub(p.at(-1),end))});
 }
 return {lines,connectors,packets:[
  ...slots.map((v,i)=>({vertices:new Float32Array(v),color:TINTS[Math.floor(i/4)][i%4]})),
  {vertices:new Float32Array(metal),color:[.72,.74,.70]},
  {vertices:new Float32Array(sleeve),color:[.40,.45,.43]}
 ].filter(q=>q.vertices.length)};
}
function markers(plan,s,hoses=[]){
 const out=Array.from({length:4},()=>[]),details=[];
 if(s.playing)for(const path of [...plan.lines,...hoses]){
  const amount=s.loads[path.key]||0;
  const dir=path.kind==='P'?1:path.kind==='T'?-1:Math.sign(s.motion[path.key]||0)*(path.kind==='A'?1:-1);
  if(!(s.rpm[path.pump]>0)||amount<.026||!dir)continue;
  const stride=path.kind==='P'||path.kind==='T'?.61:.47,head=(s.time*(.91+path.pump*.13))%stride;
  // Use path arc length for both directions. Supply and return never share a lighting direction.
  for(let u=head+.082;u<path.length-.055;u+=stride){
   const d=dir>0?u:path.length-u,p=path.at(d),q=path.at(d-dir*(.054+.075*amount)),t=path.at(d+dir*.036);
   const v=out[path.pump*2+(dir>0?0:1)];
   tube(v,q,p,.019,.019,7);tube(v,p,t,.028,.003,7);
   details.push({branch:path.id,pump:path.pump,kind:path.kind,d,dir,tail:q,tip:t});
  }
 }
 return {packets:out.map((v,i)=>({vertices:new Float32Array(v),color:i%2?[.77,.83,.82]:spec[Math.floor(i/2)].light})),details};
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
window.PumpRig=Object.freeze({spec,state,rpm2,layout,motorMeshes,mkTanks,hoses,rotors,markers});
})();
