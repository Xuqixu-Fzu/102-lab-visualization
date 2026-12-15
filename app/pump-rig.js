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
 if(five){
  for(const [ids,k] of [[['midL','midR'],'control'],[['roadL','roadR'],'roadValve']]){
   const [a,b]=ids, va=Math.abs(workMotion[a])>1?Math.sign(workMotion[a]):0, vb=Math.abs(workMotion[b])>1?Math.sign(workMotion[b]):0;
   // Shared A/B spool cannot imply opposite routing on two parallel branches.
   if(va*vb<0){workMotion[a]=workMotion[b]=0;loads[a]=loads[b]=0;}
   workMotion[k]=(va*vb<0?0:va||vb);
   loads[k]=Math.max(loads[a],loads[b]);
  }
 }else{
  workMotion.control=workMotion.mid;workMotion.roadValve=workMotion.road;
  loads.control=loads.mid;loads.roadValve=loads.road;
 }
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
const VALVES=[
 {id:'V1',key:'assist',pump:0,rig:'steering',name:'左右助力缸',x:-.185,z:-.563,width:.222,depth:.190,y:.095},
 {id:'V2',key:'tie',pump:0,rig:'steering',name:'中央横拉杆缸',x:.185,z:-.563,width:.222,depth:.190,y:.095},
 {id:'V3',key:'control',pump:0,rig:'suspension',name:'悬架控制缸',x:.615,z:.462,width:.230,depth:.175,y:.255},
 {id:'V4',key:'road',pump:1,rig:'suspension',name:'路况缸',x:.012,z:.468,width:.230,depth:.175,y:.255},
 {id:'V5',key:'load',pump:1,rig:'suspension',name:'负载缸',x:-.610,z:.465,width:.230,depth:.175,y:.255},
];
function seatAt(parts,x,z,ground){
 let best=-Infinity;
 for(const m of parts||[])if(m.g==='fixed'&&m.c==='base'){
  for(let i=0,v=m.vertices;i<v.length;i+=18){
   const ax=v[i],ay=v[i+1],az=v[i+2], bx=v[i+6],by=v[i+7],bz=v[i+8],cx=v[i+12],cy=v[i+13],cz=v[i+14];
   if(x<Math.min(ax,bx,cx)-.0003||x>Math.max(ax,bx,cx)+.0003||z<Math.min(az,bz,cz)-.0003||z>Math.max(az,bz,cz)+.0003)continue;
   const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-9)continue;
   const a=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,b=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d;
   if(a<-.0001||b<-.0001||a+b>1.0001)continue;
   const y=a*ay+b*by+(1-a-b)*cy+ground;
   if(y>=-.003&&y<=.37)best=Math.max(best,y);
  }
 }
 return Number.isFinite(best)?best:null;
}
function mountValves(hall,ground,suspParts,steerParts){
 return VALVES.map(s=>{
  const steer=s.rig==='steering',g=ground[steer?0:1],parts=steer?steerParts:suspParts;
  const rot=[Math.cos(hall.steerYaw),Math.sin(hall.steerYaw)];
  const xyz=(x,y,z)=>steer?[hall.steer[0]+rot[0]*x+rot[1]*z,y,hall.steer[2]+rot[1]*x-rot[0]*z]:[hall.susp[0]+x,y,hall.susp[2]+z];
  const feet=[];
  for(const a of [-1,1])for(const b of [-1,1]){
   const x=s.x+a*s.width*.37,z=s.z+b*s.depth*.34,h=seatAt(parts,x,z,g);
   feet.push({seat:xyz(x,h??s.y,z),contact:h!==null});
  }
  const deck=Math.max(...feet.map(f=>f.seat[1])), top=deck+.136;
  const c=xyz(s.x,deck,s.z);
  const ports={};
  for(const [k,xside,zside] of [['P',-1,-1],['T',1,-1],['A',-1,1],['B',1,1]]){
   const side=steer?zside:-zside,depth=s.depth*.48, x=s.x+xside*s.width*.24;
   ports[k]={seat:xyz(x,top-.037,s.z+side*depth),end:xyz(x,top-.037,s.z+side*(depth+.035))};
  }
  return {...s,c,deck,top,feet,ports,tag:pot(c,0,top-deck+.034,0),dimensions:steer?[s.depth,.13,s.width]:[s.width,.13,s.depth]};
 });
}
const pot=point;
function layout(hall,ground,rig,mounted){
 const five=rig==='five',susp=(x,y,z)=>[hall.susp[0]+x,ground[1]+y,hall.susp[2]+z],st=(x,y,z)=>[hall.steer[0]+x,ground[0]+y,hall.steer[2]+z];
 const valves=mounted??mountValves(hall,ground), by=Object.fromEntries(valves.map(v=>[v.key,v]));
 const pump1=[.02,.103,-.42],pump2=susp(-.54,.104,1.00);
 const lines=[],work=[],trunkTags=[];
 const b=(id,pump,key,kind,points,station='',valve='')=>{const v=branch(id,pump,key,points,Boolean(station));lines.push({...v,kind,station,valve});};
 const off=(p,k)=>point(p,0,k*.016,k*.112);
 for(const [i,power] of spec.entries()){
  const trunk=i?pump2:pump1, p0=off(trunk,0), t0=off(trunk,1), p=power.port,t=tankPort(power);
  const lead=i?-.050:.11;
  b('p'+(i+1)+'-supply',i,i?'p2Bus':'p1Bus','P',[p,[p[0]+lead,p[1],p[2]],[p[0]+lead,p0[1],p[2]],[p[0]+lead,p0[1],p0[2]],p0]);
  b('p'+(i+1)+'-return',i,i?'p2Bus':'p1Bus','T',[t,[t[0]+lead+.10,t[1],t[2]],[t[0]+lead+.10,t0[1],t[2]],[t[0]+lead+.10,t0[1],t0[2]],t0]);
  trunkTags.push([p[0]+lead,p0[1]+.06,p[2]-.094],[t[0]+lead+.10,t0[1]+.065,t[2]-.12]);
 }
 const header=(v,kind)=>v.ports[kind].end;
 function bus(v,from,key,via){
  for(const [i,k] of ['P','T'].entries()){
   const a=off(from,i),z=header(v,k);
   b(v.id+'-'+k,v.pump,key,k,[a,...via(a,z,i),z],'',v.id);
  }
 }
 bus(by.assist,pump1,'assist',(a,z,i)=>[[.26+i*.092,a[1],a[2]],[.26+i*.092,a[1],z[2]],[z[0]-.106,a[1],z[2]],[z[0]-.056,z[1],z[2]]]);
 bus(by.tie,pump1,'tie',(a,z,i)=>[[.35+i*.14,a[1],a[2]+.10],[.35+i*.14,a[1],z[2]],[z[0]-.106,a[1],z[2]],[z[0]-.057,z[1],z[2]]]);
 bus(by.control,pump1,'control',(a,z,i)=>[[-.82-i*.105,a[1],a[2]],[-.82-i*.105,a[1],z[2]+.17+i*.095],[z[0],a[1],z[2]+.17+i*.095],[z[0],z[1],z[2]+.06]]);
 bus(by.road,pump2,'roadValve',(a,z,i)=>[[a[0],a[1],z[2]+.173+i*.10],[z[0],a[1],z[2]+.173+i*.10],[z[0],z[1],z[2]+.052]]);
 bus(by.load,pump2,'load',(a,z,i)=>[[a[0],a[1],z[2]+.288+i*.10],[z[0],a[1],z[2]+.288+i*.10],[z[0],z[1],z[2]+.054]]);
 const link=(device,pump,key,kind,port,anchor,from,via,valve)=>{
  b(device+'-'+kind,pump,key,kind,[from,...via,anchor],device,valve);
  work.push({id:device+'-'+kind,device,pump,key,kind,port,anchor,valve});
 };
 for(const [j,k] of ['A','B'].entries()){
  const v=by.assist,a=header(v,k),top=st(-.73-j*.08,.088+j*.093,-.28+j*.085);
  b('assist-common-'+k,0,'assist',k,[a,[a[0]+.068,a[1],a[2]],[top[0],.57,a[2]],[top[0],top[1],a[2]],top],'',v.id);
  for(const [device,side] of [['assistLeft',-1],['assistRight',1]]){
   const first=side===1?1-j:j,z=side*(first?.714:.418),anchor=st(-.55+j*.075,.072+j*.105,z);
   link(device,0,'assist',k,first,anchor,top,[[top[0],top[1],anchor[2]],[anchor[0],top[1],anchor[2]]],v.id);
  }
  const c=by.tie,h=header(c,k),anchor=st(-.55+j*.075,.075+j*.08,j?.21:-.21);
  const fixed=[st(-.62-j*.098,0,0)[0],anchor[1]+.10,h[2]+.13+j*.07];
  link('tie',0,'tie',k,j,anchor,h,[[h[0]+.07,h[1],h[2]], [fixed[0],.55,fixed[2]],fixed,[fixed[0],fixed[1],anchor[2]],[anchor[0],fixed[1],anchor[2]]],c.id);
 }
 function suspLinks(kind,devices){
  const v=by[kind],lane=kind==='load'?-.74:kind==='control'?.76:.17,base=kind==='road'?.335:.58;
  const key=kind==='road'?'roadValve':kind;
  for(const [j,k] of ['A','B'].entries()){
   const a=header(v,k),gap=j*.092,top=susp(lane+(j>0?.087:0),base+gap,.627+gap);
   b(kind+'-common-'+k,v.pump,key,k,[a,[a[0],a[1],a[2]-.044],[top[0],a[1]+.062,top[2]],[top[0],top[1],top[2]],top],'',v.id);
   for(const [device,motion,x,h] of devices){
    const anchor=susp(x+(j?.035:-.055),h[j],.64+gap);
    const y=anchor[1]-(j?.015:.075), elbow=[top[0],y,top[2]];
    link(device,v.pump,motion,k,j,anchor,top,[elbow,[anchor[0],y,elbow[2]]],v.id);
   }
  }
 }
 suspLinks('control',five?[['controlLeft','midL',-.34,[1.13,1.48]],['controlRight','midR',.39,[1.16,1.52]]]:[['control','mid',.035,[1.222,1.564]]]);
 suspLinks('road',five?[['roadLeft','roadL',-.366,[.415,.792]],['roadRight','roadR',.434,[.415,.792]]]:[['road','road',.035,[.438,.822]]]);
 suspLinks('load',[['load','load',.035,[2.752,2.390]]]);
 const slots=Array.from({length:8},()=>[]),feet=[],bodies=[[],[]],metal=[],bands=[], dark=[];
 for(const line of lines){
  const v=slots[line.pump*4+kindIndex[line.kind]],p=line.p;
  const r=line.kind==='P'||line.kind==='T'?.018:.013;
  for(let i=1;i<p.length;i++)tube(v,p[i-1],p[i],r,r,8);
 }
 for(const v of valves){
  const [x,,z]=v.dimensions,d=v.deck,c=v.c;
  box(feet,[c[0],d+.021,c[2]],[x+.020,.032,z+.018]);
  for(const f of v.feet){
   const seat=f.seat;
   tube(metal,seat,[seat[0],d+.056,seat[2]],.017,.017,8,true);
   tube(metal,seat,[seat[0],seat[1]+.010,seat[2]],.026,.026,8,true);
  }
  box(bodies[v.pump],[c[0],d+.078,c[2]],[x,.092,z]);
  box(bands,[c[0],d+.125,c[2]],[x*.92,.015,z*.89]);
  for(const sign of [-1,1]){
   const way=v.rig==='steering'?[0,0,sign]:[sign,0,0],base=[c[0],d+.082,c[2]];
   const a=add(base,mul(way,(v.rig==='steering'?z:x)*.37)),b=add(a,mul(way,.054));
   tube(dark,a,b,.031,.028,12,true);tube(bands,b,add(b,mul(way,.009)),.025,.025,10,true);
  }
  for(const [k,p] of Object.entries(v.ports)){
   tube(metal,p.seat,mix(p.seat,p.end,.57),.021,.021,6,true);
   tube(metal,mix(p.seat,p.end,.52),p.end,.016,.014,10,true);
  }
 }
 // Tee transitions are just the visible bores joining at the same point; there are no extra valve boxes.
 return {lines,work,trunkTags,valves,meshes:[
  ...slots.map((v,i)=>({vertices:new Float32Array(v),color:TINTS[Math.floor(i/4)][i%4]})),
  ...[[feet,[.47,.50,.49]],[bodies[0],[.34,.44,.47]],[bodies[1],[.52,.47,.39]],[bands,[.65,.65,.57]],[dark,[.24,.29,.30]],[metal,[.74,.74,.68]]].map(([v,color])=>({vertices:new Float32Array(v),color}))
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
  lines.push({...traced,kind:w.kind,station:w.device,valve:w.valve});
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
window.PumpRig=Object.freeze({spec,state,rpm2,mountValves,layout,motorMeshes,mkTanks,hoses,rotors,markers});
})();
