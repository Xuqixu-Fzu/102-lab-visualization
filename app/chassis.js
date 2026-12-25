(() => {
'use strict';
const $=id=>document.getElementById(id), T=window.THREE, M=window.ChassisMotion, Path=window.ChassisPath;
const canvas=$('chassisCanvas');
if(!canvas||!M||!T){if($('sceneStatus'))$('sceneStatus').textContent='三维资源未加载';return;}
const {AXLES,TRACK,R,START,END,RATE,DURATION,FRAME_Y,TIRE_PROFILE,TIRE_SEGMENTS,roads,clamp,roadHeight,meshHeight}=M;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const params=new URLSearchParams(location.search);
const firstRoad=Object.hasOwn(roads,params.get('road'))?params.get('road'):'speedbump';
const firstAxle=clamp(Number(params.get('axle'))||1,1,6)|0;
const rawPosition=params.get('at'),firstPosition=rawPosition!==null&&rawPosition.trim()!==''?Number(rawPosition):NaN;
const pinned=Number.isFinite(firstPosition);
const state={road:firstRoad,dist:pinned?START+clamp(firstPosition,0,END-START):START,speed:1,axle:firstAxle,camera:'iso',power:true,bend:!!Path&&params.get('bend')==='1',grade:['up','down','flat'].includes(params.get('grade'))?params.get('grade'):'up',truck:params.get('truck')!=='0',cargo:params.get('cargo')!=='0',playing:!pinned&&!reduced.matches,zoom:1,yaw:params.get('bend')==='1'?1.08:firstRoad==='leftdip'?-1.01:1.01,pitch:params.get('bend')==='1'?.36:.49};
let renderer=null,note='',scene=null,camera=null,terrain=null,rig=null,body=null,finish=null,truckShell=null,cargo=null,modules=[],wheels=[],pins=[],scratch=null,dirty=true,visible=true,readoutVisible=false,last=0,rendered=0,contextLost=false;
const PI=Math.PI, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const frameMatrix=new T.Matrix4(), bodyQuat=new T.Quaternion();
const hardware={axles:6,corners:12,pumps:6,powerLinks:12,byAxle:AXLES.map((_,i)=>({axle:i+1,pump:'M'+(i+1),corners:['L'+(i+1),'R'+(i+1)]}))};
let current=null,hudTime=-1,shadowGeo=null,shadowMat=null,landscape=null,bodyShadow=null;
state.steerTest=false;state.steerAngle=0;
const cameraPoses={iso:[1.01,.49],top:[1.12,1.53],close:[.88,.54],travel:[1.28,.22]};
const worldUp=V(0,1,0);
const setText=(id,s)=>{const el=$(id);if(el&&el.textContent!==s)el.textContent=s;};
const mat=(color,roughness=.70,metalness=.18)=>new T.MeshStandardMaterial({color,roughness,metalness});
const standard={frame:mat(0x293739,.49,.61),side:mat(0x3a4b4a,.46,.52),steel:mat(0x94a3a1,.29,.70),dark:mat(0x252e31,.72,.32),black:mat(0x171b1d,.86,.05),tread:mat(0x262a2a,.87,.01),hub:mat(0x64706e,.43,.66),burnish:mat(0xb0aa95,.40,.62),oilA:mat(0x437979,.56,.25),oilAHot:mat(0xc87d3f,.46,.26),oilB:mat(0x53686a,.64,.20),oilBHot:mat(0x8aafb4,.44,.25),pump:mat(0x496768,.54,.55),pumpHot:mat(0xa96b39,.48,.50),axleHot:mat(0x886043,.51,.53),cap:mat(0xc18a52,.47,.60),stripe:mat(0xa48761,.81,.08),ground:mat(0x465155,.99,.00)};
const solid=new Map();
function box(w,h,d,m,p){const key='b'+[w,h,d];if(!solid.has(key))solid.set(key,new T.BoxGeometry(w,h,d));const o=new T.Mesh(solid.get(key),m);if(p)o.position.copy(p);return o;}
function cylinder(r,h,m,p,axis='y',s=24){const key='c'+[r,h,s];if(!solid.has(key))solid.set(key,new T.CylinderGeometry(r,r,h,s));const o=new T.Mesh(solid.get(key),m);if(p)o.position.copy(p);if(axis==='x')o.rotation.z=PI/2;if(axis==='z')o.rotation.x=PI/2;return o;}
function cylinderAlong(a,b,r,m,s=14){const mid=a.clone().add(b).multiplyScalar(.5), dir=b.clone().sub(a),o=cylinder(r,dir.length(),m,mid,'y',s);o.quaternion.setFromUnitVectors(worldUp,dir.normalize());return o;}
function hose(points,r,material){const curve=new T.CatmullRomCurve3(points,false,'centripetal');return new T.Mesh(new T.TubeGeometry(curve,25,r,7,false),material);}
const jointGeom=new T.SphereGeometry(1,16,8);
function ball(r,p,m){const o=new T.Mesh(jointGeom,m);o.position.copy(p);o.scale.setScalar(r);return o;}
function setPart(o,a,b){
 const v=scratch.subVectors(b,a);
 o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(worldUp,v.clone().normalize());o.scale.y=Math.max(.002,v.length());
}
function rings(profile,m){const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(p[0],p[1])),TIRE_SEGMENTS);g.rotateZ(-PI/2);return new T.Mesh(g,m);}
function tyreGroup(side){
 const unit=new T.Group(),spin=new T.Group(),face=new T.Group();
 unit.name='Wheel heading';spin.name='Tyre and rotating rim';face.scale.x=side;unit.add(spin);
 const tire=rings(TIRE_PROFILE,standard.black);
 const rim=rings([[.260,-.166],[.319,-.178],[.386,-.193],[.418,-.170],[.418,.170],[.386,.193],[.319,.178],[.260,.166],[.260,-.166]],standard.hub);
 // A hollow rotating flange. Inboard edge stays inside the tyre, and the shaft is drawn separately.
 const flange=rings([[.109,-.146],[.157,-.146],[.204,-.105],[.218,-.068],[.218,.111],[.188,.149],[.144,.161],[.109,.161],[.109,-.146]],standard.hub);
 const drum=rings([[.178,-.126],[.220,-.126],[.231,-.095],[.231,-.059],[.206,-.057],[.178,-.057],[.178,-.126]],standard.dark);
 face.add(cylinder(.126,.025,standard.steel,V(.173,0,0),'x',30),cylinder(.086,.012,standard.hub,V(.191,0,0),'x',24));
 const bolt=cylinder(.019,.021,standard.burnish,V(),'x',8),bolts=new T.InstancedMesh(bolt.geometry,standard.burnish,10);
 const spoke=box(.065,.041,.111,standard.steel,V()),spokes=new T.InstancedMesh(spoke.geometry,standard.steel,10);
 const lug=cylinder(.026,.009,standard.dark,V(),'x',12),seats=new T.InstancedMesh(lug.geometry,standard.dark,10);
 for(let i=0;i<10;i++){
  const angle=i*PI/5,c=Math.cos(angle),s=Math.sin(angle);
  bolt.position.set(.163,.171*c,.171*s);bolt.updateMatrix();bolts.setMatrixAt(i,bolt.matrix);
  lug.position.set(.152,.171*c,.171*s);lug.updateMatrix();seats.setMatrixAt(i,lug.matrix);
  spoke.position.set(.090,.244*c,.244*s);spoke.rotation.x=angle+PI/2;spoke.updateMatrix();spokes.setMatrixAt(i,spoke.matrix);
 }
 face.add(spokes,seats,bolts);
 spin.add(tire,rim,drum,flange,face);
 return {unit,spin,tire,rim,flange};
}
function flexTube(color){
 const n=12,k=7,g=new T.BufferGeometry(),p=new Float32Array((n+1)*k*3),norm=new Float32Array(p.length),ix=[];
 for(let i=0;i<n;i++)for(let j=0;j<k;j++){const a=i*k+j,b=i*k+(j+1)%k;ix.push(a,b,a+k,b,b+k,a+k);}
 g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('normal',new T.BufferAttribute(norm,3).setUsage(T.DynamicDrawUsage));g.setIndex(ix);
 const m=new T.Mesh(g,color);m.frustumCulled=false;
 const centers={a:V(),b:V()},curve=new Float64Array((n+1)*3);return {m,g,p,norm,n,k,centers,curve};
}
// A flexible hose bends to take up travel; its displayed centerline does not stretch.
const hoseLengths=[.465,.845,.525,.625];
function cubicLength(a,b,c,d,n){
 let len=0,lastX=a.x,lastY=a.y,lastZ=a.z;
 for(let i=1;i<=n;i++){
  const t=i/n,s=1-t,j=s*s*s,k=3*s*s*t,l=3*s*t*t,m=t*t*t;
  const x=j*a.x+k*b.x+l*c.x+m*d.x,y=j*a.y+k*b.y+l*c.y+m*d.y,z=j*a.z+k*b.z+l*c.z+m*d.z;
  len+=Math.hypot(x-lastX,y-lastY,z-lastZ);lastX=x;lastY=y;lastZ=z;
 }
 return len;
}
function shapeFlex(h,a,b0,c0,d,r,dir,fixed){
 h.centers.a.copy(a);h.centers.b.copy(d);
 const b=b0.clone(),c=c0.clone();
 let lo=0,hi=1.18;
 for(let i=0;i<14;i++){
  const s=(lo+hi)*.5;b.copy(b0).addScaledVector(dir,s);c.copy(c0).addScaledVector(dir,s);
  if(cubicLength(a,b,c,d,h.n)>fixed)hi=s;else lo=s;
 }
 const s=(lo+hi)*.5;b.copy(b0).addScaledVector(dir,s);c.copy(c0).addScaledVector(dir,s);
 h.length=cubicLength(a,b,c,d,h.n);h.nominal=fixed;h.radius=r;
 const q=V(),tang=V(),ref=V(0,1,0),refAlt=V(0,0,1),u=V(),v=V();
 const kd=b.clone().sub(a),ke=c.clone().sub(b),kf=d.clone().sub(c);
 for(let i=0;i<=h.n;i++){
  const t=i/h.n,s=1-t;
  q.set(0,0,0).addScaledVector(a,s*s*s).addScaledVector(b,3*s*s*t).addScaledVector(c,3*s*t*t).addScaledVector(d,t*t*t);
  h.curve[3*i]=q.x;h.curve[3*i+1]=q.y;h.curve[3*i+2]=q.z;
  tang.set(0,0,0).addScaledVector(kd,s*s).addScaledVector(ke,2*s*t).addScaledVector(kf,t*t).normalize();
  u.crossVectors(Math.abs(tang.y)>.94?refAlt:ref,tang).normalize();v.crossVectors(tang,u).normalize();
  for(let j=0;j<h.k;j++){
   const alpha=2*PI*j/h.k,cc=Math.cos(alpha),ss=Math.sin(alpha),n=(i*h.k+j)*3;
   const nx=cc*u.x+ss*v.x,ny=cc*u.y+ss*v.y,nz=cc*u.z+ss*v.z;
   h.norm[n]=nx;h.norm[n+1]=ny;h.norm[n+2]=nz;h.p[n]=q.x+r*nx;h.p[n+1]=q.y+r*ny;h.p[n+2]=q.z+r*nz;
  }
 }
 h.g.attributes.position.needsUpdate=true;h.g.attributes.normal.needsUpdate=true;
}
function portDirection(axis,k){
 const v=k<2?V(0,0,k===0?1:-1):V(0,1,0);
 return v.addScaledVector(axis,-v.dot(axis)).normalize();
}
function pump(i){
 const g=new T.Group(), rotNode=new T.Group();
 g.position.set(.02,.36,.06);
 const casing=cylinder(.19,.54,standard.pump,V(-.22,0,0),'x'), coupling=cylinder(.109,.19,standard.steel,V(.127,0,0),'x');
 g.add(casing,coupling,cylinder(.15,.18,standard.dark,V(.33,0,0),'x'),box(.22,.26,.30,standard.cap,V(.46,-.014,0)),
   box(.30,.08,.24,standard.dark,V(-.26,.183,.016)),box(.53,.052,.39,standard.steel,V(-.09,-.195,0)));
 const fin=box(.481,.029,.031,standard.pump,V()),fins=new T.InstancedMesh(fin.geometry,standard.pump,11);
 for(let n=0;n<11;n++){
  const a=n*2*PI/11;
  fin.position.set(-.22,.19*Math.cos(a),.19*Math.sin(a));fin.rotation.x=a;fin.updateMatrix();fins.setMatrixAt(n,fin.matrix);
 }
 g.add(fins);
 rotNode.position.x=-.517; rotNode.add(cylinder(.145,.034,standard.dark,V(),'x'));
 for(let n=0;n<6;n++){
  const a=n*PI/3,y=.085*Math.cos(a),z=.085*Math.sin(a),b=box(.017,.085,.022,standard.steel,V(-.022,y,z));
  b.rotation.x=a;rotNode.add(b);
 }
 g.add(rotNode);
 return {g,casing,rotNode,i};
}
function makeBody(){
 body=new T.Group();rig.add(body);
 for(const x of [-.78,.78]){
  body.add(box(.16,.22,12.36,standard.frame,V(x,0,-.03)),
   box(.238,.066,12.37,standard.side,V(x,.135,-.03)),box(.232,.068,12.36,standard.dark,V(x,-.138,-.03)));
  for(const z of [-5.77,5.71])body.add(box(.34,.18,.60,standard.steel,V(x,-.008,z)));
 }
 for(const z of [-5.94,-4.22,-2.10,0,2.10,4.22,5.93])body.add(box(1.78,.15,.19,standard.side,V(0,-.043,z)));
 body.add(box(2.45,.19,.25,standard.frame,V(0,.016,6.04)),box(2.30,.18,.23,standard.frame,V(0,.018,-6.08)));
 for(const x of [-.85,.85])for(const z of [-6.216,6.199])body.add(box(.32,.11,.04,standard.burnish,V(x,.02,z)));
 const flat=M.frame('speedbump',START).corners;
 for(let i=0;i<6;i++){
  const z=AXLES[i],ax=new T.Group();ax.position.z=z;body.add(ax);
  const base=box(2.26,.125,.54,standard.side,V(0,.086,0));ax.add(base,box(.98,.105,.66,standard.dark,V(0,-.153,0)));
  const pp=pump(i);ax.add(pp.g);
  const branches=new T.Group();ax.add(branches);
  const branchParts=[],valves=[],feeds=[];
  // P splits at this axle's manifold; T returns to this axle's tank, via a separate line.
  const pressure=V(.54,.46,.18),ret=V(-.43,.29,-.32),suction=V(-.38,.21,-.31);
  ax.add(box(.19,.15,.17,standard.cap,pressure.clone().add(V(0,-.036,0))),
   box(.36,.20,.15,standard.dark,ret.clone().add(V(0,-.086,0))));
  branches.add(hose([V(.45,.42,.073),V(.56,.44,.105),pressure],.025,standard.oilA),
   hose([suction,V(-.21,.20,-.37),V(.23,.20,-.12),V(.34,.29,-.08)],.026,standard.oilB));
  for(const side of [-1,1]){
   const ref=flat[2*i+(side>0?1:0)],point=p=>V(p[0],p[1]-FRAME_Y,p[2]-z);
   const x=1.015*side,supplyZ=.236,returnZ=-.23;
   const valve=V(x,.252,.073),pEntry=valve.clone().add(V(-side*.088,-.025,.061)),tEntry=valve.clone().add(V(-side*.088,-.025,-.063));
   ax.add(box(.23,.14,.33,standard.dark,valve),
     cylinder(.061,.052,standard.steel,valve.clone().add(V(0,.079,0)),'y',14));
   const b1=hose([pressure.clone().add(V(.025*side,.023,0)),V(.39*side,.49,supplyZ),V(.74*side,.425,supplyZ),V(x-.120*side,.365,.188),pEntry],.024,standard.oilA);
   const b2=hose([ret.clone().add(V(.025*side,.004,0)),V(.21*side,.31,returnZ-.05),V(.66*side,.29,returnZ),V(x-.11*side,.269,-.145),tEntry],.020,standard.oilB);
   branches.add(b1,b2);branchParts.push([b1,b2]);
   // Upper clevis and double inboard brackets are both physically attached to the axle carrier.
   const top=point(ref.strut.base),sp=point(ref.steer.base);
   ax.add(cylinderAlong(V(side*.77,.14,top.z-.13),top.clone().add(V(0,-.022,-.034)),.067,standard.side),
     cylinderAlong(V(side*.80,.11,top.z+.17),top.clone().add(V(0,-.030,.034)),.065,standard.side),
     cylinder(.074,.192,standard.steel,top,'z',18),
     cylinderAlong(V(side*.56,-.13,.40),sp,.068,standard.side), cylinder(.071,.13,standard.steel,sp,'z',16));
   for(const joint of ref.inner){
    const pin=point(joint);
    ax.add(cylinderAlong(V(side*.58,-.10,pin.z-.073),pin.clone().add(V(0,.053,-.04)),.079,standard.dark),
     cylinderAlong(V(side*.78,-.11,pin.z+.105),pin.clone().add(V(0,.022,.032)),.073,standard.side),
     cylinder(.076,.153,standard.dark,pin,'z',18),cylinder(.037,.175,standard.steel,pin,'z',16));
   }
   const sourcePorts=[
    valve.clone().add(V(side*.069,.083,-.031)),
    valve.clone().add(V(-side*.029,.083,-.031)),
    valve.clone().add(V(side*.069,.083,.091)),
    valve.clone().add(V(-side*.029,.083,.091))
   ];
   const fixedFeeds=[];
   for(let k=2;k<4;k++){
    const v=sourcePorts[k],j=k-2,control=V(side*(.49+.036*j),-.394,.462+.100*j);
    // Cross the frame rail above it, then descend on the inboard side and attach to a fixed guide.
    // No flex span is laid in the steering tyre's swept volume.
    const pipe=hose([v.clone(),V(side*(1.02-.05*j),.418+.042*j,.290+.052*j),
      V(side*.784,.402+.035*j,.399+.085*j),V(side*(.503+.036*j),.31,.439+.093*j),
      V(side*(.479+.036*j),-.125,.459+.099*j),control],.017,j?standard.oilB:standard.oilA);
    branches.add(pipe,cylinder(.033,.057,standard.dark,control,'y',12));
    fixedFeeds.push(pipe);sourcePorts[k]=control;
   }
   valves.push(sourcePorts.map(v=>v.add(V(0,0,z))));feeds.push(fixedFeeds);
  }
  modules.push({ax,base,pp,branches,branchParts,valves,feeds});
 }

 for(let i=0;i<6;i++)for(const side of [-1,1]){
  const w=tyreGroup(side),barrel=cylinder(.101,1,standard.hub,null,'y',24),rod=cylinder(.043,1,standard.steel,null,'y',18);
  const link=cylinder(.052,1,standard.side,null,'y',16),arm=cylinder(.056,1,standard.side,null,'y',16);
  const upright=cylinder(.061,1,standard.frame,null,'y',18),spindle=cylinder(.077,1,standard.steel,null,'y',22);
  const bearingSeat=cylinder(.112,1,standard.dark,null,'y',24),steerKnuckle=cylinder(.057,1,standard.side,null,'y',16);
  spindle.name='Non-rolling wheel spindle';bearingSeat.name='Non-rolling steering bearing seat';
  const carrierLink=cylinder(.063,1,standard.side,null,'y',14);
  const fork1=cylinder(.039,1,standard.side,null,'y',14),fork2=cylinder(.039,1,standard.side,null,'y',14),forkPin=cylinder(.023,1,standard.steel,null,'y',16);
  const steerArm=cylinder(.039,1,standard.dark,null,'y',14);
  const steerBarrel=cylinder(.052,1,standard.pump,null,'y',18),steerRod=cylinder(.023,1,standard.steel,null,'y',14);
  const collar=cylinder(.111,.066,standard.cap,null,'y',22),steerCollar=cylinder(.061,.047,standard.steel,null,'y',18);
  const eyeTop=ball(.070,V(),standard.steel),eyeBottom=ball(.066,V(),standard.dark),joint=ball(.067,V(),standard.steel),sl=ball(.038,V(),standard.steel);
  const shadow=new T.Mesh(shadowGeo,shadowMat);shadow.scale.set(.78,1,.63);shadow.renderOrder=1;
  const flex=Array.from({length:4},(_,j)=>flexTube(j<2?standard.oilA:standard.oilB));
  const ends=flex.map(()=>cylinder(.030,1,standard.cap,null,'y',12));
  rig.add(w.unit,barrel,rod,collar,steerCollar,link,arm,upright,spindle,bearingSeat,steerKnuckle,carrierLink,fork1,fork2,forkPin,steerArm,eyeTop,eyeBottom,joint,sl,steerBarrel,steerRod,shadow,
   ...flex.map(x=>x.m),...ends);
  wheels.push({w,barrel,rod,collar,steerCollar,link,arm,upright,spindle,bearingSeat,steerKnuckle,carrierLink,fork1,fork2,forkPin,steerArm,eyeTop,eyeBottom,joint,sl,steerBarrel,steerRod,shadow,flex,ends,i,side});
 }
}
const TERRAIN=M.TERRAIN;
const gradeMode=()=>state.bend&&Path?state.grade:'flat';
const roadFn=()=>M.roadFunction(gradeMode());
function paintRoad(){
 if(!scene)return;
 if(terrain){
  scene.remove(terrain);const geometries=new Set(),materials=new Set();
  terrain.traverse(x=>{if(x.isInstancedMesh)x.dispose?.();if(x.geometry)geometries.add(x.geometry);if(x.material&&x.material!==standard.stripe){for(const m of [].concat(x.material))materials.add(m)}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());landscape?.texture.dispose();landscape=null;
 }
 terrain=new T.Group();
 const a=TERRAIN,nx=a.nx,nz=a.nz,p=[],c=[],uv=[],ids=[];
 const bend=state.bend&&Path,mode=gradeMode(),heightFn=roadFn(),map=bend?Path.surface(state.road,TERRAIN,heightFn):null;
 const place=(x,z)=>bend?Path.point(x,z):[x,z],baseHeight=z=>M.gradeHeight(z,mode);
 const floor=(x,z)=>{
  if(z<a.z0||z>a.z1)return heightFn(state.road,x,z);
  if(!map)return meshHeight(state.road,x,z);
  const at=place(x,z);return map(at[0],at[1]);
 };
 const relief=[],shoulder=bend?[.25,.26,.205]:[.37,.283,.179],asphalt=bend?[.18,.208,.214]:[.26,.221,.164];
 scene.background.set(bend?0xb1c1c9:0xc7d3da);
 scene.fog.color.copy(scene.background);scene.fog.near=bend?35:42;scene.fog.far=bend?116:130;
 const grit=(i,j)=>(((i*31+j*127+13)*37%29)-14)*.0008;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=a.x0+(a.x1-a.x0)*i/nx,z=a.z0+(a.z1-a.z0)*j/nz,y=heightFn(state.road,x,z),local=roadHeight(state.road,x,z);
  const at=place(x,z);p.push(at[0],y,at[1]);relief.push(local);uv.push(x*.57,z*.57);
  const isShoulder=Math.abs(x)>=3.14,base=isShoulder?shoulder:asphalt,v=grit(i,j),lane=(bend?.006:-.025)*Math.exp(-Math.pow((Math.abs(x)-TRACK)/.34,2));
  // Natural surface tones, with local (not absolute altitude) diagnostic tint.
  const f=clamp((Math.abs(local)-.004)/.19,0,1),t=isShoulder?0:Math.pow(f,.69)*.72;
  const tint=local>=0?[.465,.325,.199]:[.076,.179,.231];
  c.push(base[0]+(tint[0]-base[0])*t+v+lane,base[1]+(tint[1]-base[1])*t+v+lane,base[2]+(tint[2]-base[2])*t+v+lane);
  if(i<nx&&j<nz){const q=j*(nx+1)+i;ids.push(q,q+nx+1,q+1,q+1,q+nx+1,q+nx+2);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();
 const shade=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,metalness:0,map:finish?.asphalt||null,
  bumpMap:finish?.asphalt||null,bumpScale:.011,roughnessMap:finish?.grain||null,envMapIntensity:.23});
 const r=new T.Mesh(g,shade);terrain.add(r);
 // Intersect the displayed triangles, not a second height map, for every contour.
 // The 5 mm lift avoids z-fighting and never participates in tyre contact.
 const contours=[{levels:[.04,.105,.17,.235],color:0xe6be87},
                 {levels:[-.04,-.09,-.14,-.188],color:0x8ccddd}];
 for(const {levels,color} of contours){
  const segments=[];
  for(let q=0;q<ids.length;q+=3){
   const tri=[ids[q]*3,ids[q+1]*3,ids[q+2]*3];
   const ys=tri.map(k=>relief[k/3]),lo=Math.min(...ys),hi=Math.max(...ys);
   if(hi<.039&&lo>-.039)continue;
   for(const level of levels){
    if(level<=lo||level>=hi)continue;
    for(let k=0;k<3;k++){
     const j=(k+1)%3,h0=ys[k],h1=ys[j];
     if((h0<level)===(h1<level))continue;
     const a=tri[k],b=tri[j],u=(level-h0)/(h1-h0);
     segments.push(p[a]+(p[b]-p[a])*u,p[a+1]+(p[b+1]-p[a+1])*u+.005,p[a+2]+(p[b+2]-p[a+2])*u);
    }
   }
  }
  if(segments.length){
   const cg=new T.BufferGeometry();
   cg.setAttribute('position',new T.Float32BufferAttribute(segments,3));
   const guide=new T.LineSegments(cg,new T.LineBasicMaterial({color,transparent:true,opacity:.68,depthWrite:false}));
   guide.name='Road elevation contours';terrain.add(guide);
  }
 }
 // The flat extensions only carry the drawing beyond the calibrated road interval.
 // All tyre contact remains on the original triangle grid above.
 for(const [zA,zB] of [[a.z0-27,a.z0],[a.z1,a.z1+31]]){
  const pp=[],cc=[],tt=[],ix=[];
  for(const z of [zA,zB])for(let i=0;i<=nx;i++){
   const x=a.x0+(a.x1-a.x0)*i/nx,at=place(x,z);
   pp.push(at[0],heightFn(state.road,x,z),at[1]);tt.push(x*.57,z*.57);
   cc.push(...(Math.abs(x)>=3.14?shoulder:asphalt));
  }
  for(let i=0;i<nx;i++)ix.push(i,i+nx+1,i+1,i+1,i+nx+1,i+nx+2);
  const ext=new T.BufferGeometry();
  ext.setAttribute('position',new T.Float32BufferAttribute(pp,3));ext.setAttribute('color',new T.Float32BufferAttribute(cc,3));
  ext.setAttribute('uv',new T.Float32BufferAttribute(tt,2));ext.setIndex(ix);ext.computeVertexNormals();terrain.add(new T.Mesh(ext,shade));
 }
 function ribbon(x0,x1,z0,z1,color,opacity=.68){
  const v=[],ix=[],steps=Math.ceil((z1-z0)*10);
  for(let k=0;k<=steps;k++){
   const z=z0+(z1-z0)*k/steps;
   const l=place(x0,z),r=place(x1,z);v.push(l[0],floor(x0,z)+.014,l[1],r[0],floor(x1,z)+.014,r[1]);
   const i=k*2;if(k<steps)ix.push(i,i+2,i+1,i+1,i+2,i+3);
  }
  const q=new T.BufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(v,3));q.setIndex(ix);q.computeVertexNormals();
  terrain.add(new T.Mesh(q,new T.MeshBasicMaterial({color,transparent:true,opacity})));
 }
 if(bend){
  ribbon(-3.12,-3.035,a.z0-25,a.z1+28,0xd9ddd4,.84);ribbon(3.035,3.12,a.z0-25,a.z1+28,0xd9ddd4,.84);
  for(let z=a.z0-24;z<a.z1+27;z+=3.8)ribbon(-.046,.046,z,z+1.65,0xe4d9b0,.82);
  // Low roadside guardrail on the valley side, grounded on the same surface.
  const a0=a.z0+3,a1=a.z1-5,step=2.25,n=Math.ceil((a1-a0)/step),x=4.22;
  const railMat=new T.MeshStandardMaterial({color:0x9ca9a9,metalness:.18,roughness:.74});
  const post=new T.InstancedMesh(new T.BoxGeometry(.092,.72,.095),railMat,n+1);
  const rail=new T.InstancedMesh(new T.BoxGeometry(.084,.15,1),railMat,n);
  const dummy=new T.Object3D(),Z=V(0,0,1);
  const at=(s,h)=>{const p=place(x,s);return V(p[0],floor(x,s)+h,p[1])};
  for(let i=0;i<=n;i++){
   const s=a0+(a1-a0)*i/n;dummy.position.copy(at(s,.36));dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();post.setMatrixAt(i,dummy.matrix);
   if(i<n){const b=at(a0+(a1-a0)*(i+1)/n,.58),a=at(s,.58),d=b.clone().sub(a);dummy.position.copy(a).lerp(b,.5);dummy.quaternion.setFromUnitVectors(Z,d.clone().normalize());dummy.scale.set(1,1,d.length());dummy.updateMatrix();rail.setMatrixAt(i,dummy.matrix)}
  }
  post.instanceMatrix.needsUpdate=rail.instanceMatrix.needsUpdate=true;post.computeBoundingSphere();rail.computeBoundingSphere();terrain.add(post,rail);
 }else{
  // A compacted Gobi service road, with faint worn edges instead of paint.
  ribbon(-3.12,-3.045,a.z0-25,a.z1+28,0xa89b7a,.20);ribbon(3.045,3.12,a.z0-25,a.z1+28,0xa89b7a,.20);
 }
 if(window.ChassisLandscape){
  landscape=window.ChassisLandscape.create(T,{mountain:!!bend,place,grade:mode,gradeHeight:baseHeight,terrain:a,shoulder});
  terrain.add(landscape.group);
 }
 scene.add(terrain);
}
function initRenderer(){
 renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 renderer.setClearColor(0xb5c6c0,1);
 scene=new T.Scene();scene.background=new T.Color(0xb5c6c0);scene.fog=new T.Fog(0xb5c6c0,25,62);
 camera=new T.OrthographicCamera(-8,8,5,-5,.1,165);
 scene.add(new T.HemisphereLight(0xe2eef0,0x8e998e,1.29));
 const main=new T.DirectionalLight(0xffecd5,2.64);main.position.set(-6,10,8);scene.add(main);
 const fill=new T.DirectionalLight(0xc6dade,.69);fill.position.set(6,5,-11);scene.add(fill);
 // The continuous landscape owns background ground, not a platform cutting across slopes.
 if(window.ChassisFinish)finish=window.ChassisFinish.prepare(T,renderer,scene,standard);
 rig=new T.Group();rig.name='Vehicle chassis route';scene.add(rig);
 const c=document.createElement('canvas');c.width=128;c.height=128;
 const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(64,64,2,64,64,64);
 grad.addColorStop(0,'rgba(21,24,23,.78)');grad.addColorStop(.42,'rgba(21,24,23,.43)');grad.addColorStop(1,'rgba(21,24,23,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 shadowGeo=new T.PlaneGeometry(1,1);shadowGeo.rotateX(-PI/2);
 shadowMat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const bodyShadowGeo=new T.PlaneGeometry(5.7,14.3,20,46);bodyShadowGeo.rotateX(-PI/2);bodyShadowGeo.translate(.68,0,-.35);
 bodyShadow=new T.Mesh(bodyShadowGeo,new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.79,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));bodyShadow.name='Conforming contact shadow';bodyShadow.renderOrder=1;bodyShadow.frustumCulled=false;rig.add(bodyShadow);
 makeBody();if(window.ChassisShell){truckShell=window.ChassisShell.create(T);truckShell.group.name="Transparent body shell";body.add(truckShell.group);}
 if(window.ChassisCargo){cargo=window.ChassisCargo.create(T);body.add(cargo.group)}
 paintRoad();
}
scratch=V();
function setupPose(){
 const angle=state.steerTest?state.steerAngle*PI/180:0;
 const f=M.frame(state.road,state.dist,{axle:state.axle,yaw:angle,bend:state.bend,grade:gradeMode(),steerTest:state.steerTest});
 const r=f.route,roadMap=r?Path.surface(state.road,TERRAIN,roadFn()):null;
 const cYaw=r?Math.cos(r.heading):1,sYaw=r?Math.sin(r.heading):0;
 const surface=roadMap?(x,z)=>roadMap(r.x+cYaw*x+sYaw*z,r.z-sYaw*x+cYaw*z):(x,z)=>meshHeight(state.road,x,z);
 if(rig){rig.position.set(r?.x||0,0,r?.z||0);rig.rotation.y=r?.heading||0;rig.updateMatrixWorld(true);}
 if(bodyShadow){
  const p=bodyShadow.geometry.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i);p.setY(i,surface(x,z+f.roadOriginZ)+.0105)}
  p.needsUpdate=true;
 }
 bodyQuat.setFromEuler(new T.Euler(-f.pitch,0,f.roll,'YXZ'));
 frameMatrix.compose(V(0,FRAME_Y+f.heave,0),bodyQuat,V(1,1,1));
 if(body){body.position.set(0,FRAME_Y+f.heave,0);body.quaternion.copy(bodyQuat);body.updateMatrixWorld(true);}
 if(truckShell){truckShell.group.visible=state.truck;truckShell.setDetail(state.camera==='close');}
 if(cargo){cargo.group.visible=state.cargo;cargo.setDetail(state.camera==='close')}
 for(let i=0;i<f.corners.length;i++){
  const c=f.corners[i],w=wheels[i];if(!w)continue;
  const selected=c.axle===state.axle,hub=V(...c.hub),out=V(...c.outer),kin=V(...c.king);
  const top=V(...c.strut.base),lower=V(...c.strut.eye),gland=V(...c.strut.gland);
  const rack=V(...c.steer.base),tip=V(...c.steer.eye),steerGuide=V(...c.steer.gland);
  w.w.unit.position.copy(hub);w.w.unit.rotation.y=c.yaw;w.w.spin.rotation.x=c.spin;

  // The closed swing joint fixes both arm lengths. Only the visible part of a fixed piston rod changes.
  setPart(w.arm,V(...c.inner[0]),out);setPart(w.link,V(...c.inner[1]),out);
  const mc=c.mount,root=V(...mc.forkRoot),blade1=V(...mc.forkFront),blade2=V(...mc.forkBack),carry=V(...mc.carrierLow);
  setPart(w.upright,carry,V(...mc.carrierHigh));setPart(w.carrierLink,out,carry);
  // This stack follows kingpin yaw and suspension movement. No component here inherits spin.rotation.x.
  const wheelAxis=V(w.side*Math.cos(c.yaw),0,-w.side*Math.sin(c.yaw)),axisAt=d=>hub.clone().addScaledVector(wheelAxis,d);
  const innerSeat=axisAt(-.301),outerSeat=axisAt(-.213);
  setPart(w.steerKnuckle,kin,innerSeat);
  setPart(w.bearingSeat,innerSeat,outerSeat);
  setPart(w.spindle,axisAt(-.260),axisAt(-.020));
  setPart(w.fork1,root.clone().add(V(0,0,.043)),blade1);
  setPart(w.fork2,root.clone().add(V(0,0,-.043)),blade2);setPart(w.forkPin,blade1,blade2);
  setPart(w.barrel,top,gland);setPart(w.rod,gland,lower);
  setPart(w.steerArm,kin.clone().add(V(0,.105,0)),tip);
  setPart(w.steerBarrel,rack,steerGuide);setPart(w.steerRod,steerGuide,tip);
  w.barrel.material=selected?standard.pumpHot:standard.hub;
  w.collar.position.copy(gland);w.collar.quaternion.copy(w.barrel.quaternion);
  w.steerCollar.position.copy(steerGuide);w.steerCollar.quaternion.copy(w.steerBarrel.quaternion);
  w.eyeTop.position.copy(top);w.eyeBottom.position.copy(lower);w.joint.position.copy(out);w.sl.position.copy(tip);
  const gx=c.contact.contactX,gz=c.contact.contactZ,h=c.contact.height,d=.032;
  const dx=(surface(gx+d,gz)-surface(gx-d,gz))/(2*d);
  const dz=(surface(gx,gz+d)-surface(gx,gz-d))/(2*d);
  w.shadow.position.set(gx,h+.009,gz-f.roadOriginZ);w.shadow.quaternion.setFromUnitVectors(worldUp,V(-dx,1,-dz).normalize());
  const hardware=modules[w.i].valves[w.side>0?1:0];
  for(let k=0;k<w.flex.length;k++){
   const kind=k<2?'strut':'steer',cyl=c[kind],radius=k<2?.101:.052,axis=V(...cyl.axis);
   const normal=portDirection(axis,k),point=V(...cyl.bores[k%2]),s=k%2?-1:1;
   const fitStart=point.clone().addScaledVector(normal,radius-.010),end=point.clone().addScaledVector(normal,radius+.035);
   const src=hardware[k].clone().applyMatrix4(frameMatrix);
   const loop=src.clone().add(k<2?V(-w.side*.022,.072,.077*s):V(-w.side*.052,-.087,.039*s));
   const approach=end.clone().addScaledVector(normal,k<2?.042:.050).add(V(0,k<2?.062:-.059,.054*s));
   const slack=k<2?V(0,.18,s):V(0,-.25,s);
   const hose=w.flex[k];hose.m.visible=state.power;w.ends[k].visible=state.power;
   if(state.power){
    setPart(w.ends[k],fitStart,end);
    hose.m.material=selected?(k%2?standard.oilBHot:standard.oilAHot):(k%2?standard.oilB:standard.oilA);
    shapeFlex(hose,src,loop,approach,end,k<2?.017:.014,slack.normalize(),hoseLengths[k]);
   }
  }
  c.rendered={armLengths:[w.arm.scale.y,w.link.scale.y],strutBarrel:w.barrel.scale.y,steerBarrel:w.steerBarrel.scale.y,steerYaw:w.w.unit.rotation.y,
   forkPinM:w.forkPin.scale.y,wheelSpin:w.w.spin.rotation.x,
   bearing:{a:innerSeat.toArray(),b:outerSeat.toArray(),radius:.112},
   hoses:w.flex.map(x=>({shown:x.m.visible,start:x.centers.a.toArray(),end:x.centers.b.toArray(),length:x.length,nominal:x.nominal}))};
 }
 if(terrain)terrain.position.z=r?0:-state.dist;
 modules.forEach((m,i)=>{
  const selected=state.axle===i+1;
  m.base.material=selected?standard.axleHot:standard.side;
  m.pp.casing.material=selected?standard.pumpHot:standard.pump;
  // Equal nominal phase rate is for topology illustration, with no implied pump control law.
  m.pp.rotNode.rotation.x=(state.dist-START)*6+.5*(i+1);
  m.branches.visible=state.power;
  for(const [a,b] of [...m.branchParts,...m.feeds]){a.material=selected?standard.oilAHot:standard.oilA;b.material=selected?standard.oilBHot:standard.oilB;}
 });
 return f;
}
function wheelClearance(){
 if(!renderer||contextLost||!wheels.length)return [];
 scene.updateMatrixWorld(true);
 const pos=V(),bent=state.bend&&Path?Path.surface(state.road,TERRAIN,roadFn()):null;
 return wheels.map(({w,i,side})=>{
  const p=w.tire.geometry.attributes.position;let delta=Infinity;
  for(let k=0;k<p.count;k++){
   pos.fromBufferAttribute(p,k).applyMatrix4(w.tire.matrixWorld);
   if(pos.y>w.unit.position.y-.45)continue;
   delta=Math.min(delta,pos.y-(bent?bent(pos.x,pos.z):meshHeight(state.road,pos.x,state.dist+pos.z)));
  }
  return {axle:i+1,side:side<0?'L':'R',minGap:delta};
 });
}
function camFit(f){
 if(!camera)return;
 const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
 const sceneWidth=canvas.parentElement?.clientWidth||width;
 const DPR=Math.min(devicePixelRatio||1,sceneWidth<650?1.55:1.85);
 if(canvas.width!==Math.floor(width*DPR)||canvas.height!==Math.floor(height*DPR)){renderer.setPixelRatio(DPR);renderer.setSize(width,height,false);}
 const focus=state.camera==='close',travel=state.camera==='travel',vehicleHeading=rig?.rotation.y||0;
 const focusZ=focus?AXLES[state.axle-1]:0,gradeOffset=f.gradeMode==='flat'?0:f.heave+Math.sin(f.pitch)*focusZ;
 const targetLocal=V(0,(focus?.94:1.87)+gradeOffset,focusZ),target=targetLocal.clone();
 if(rig)target.applyMatrix4(rig.matrixWorld);
 const scenic=travel||(state.camera==='iso'&&f.gradeMode!=='flat');
 const yaw=state.yaw+(focus||scenic?vehicleHeading:0),p=state.pitch;
 camera.position.copy(target).add(V(Math.cos(p)*Math.sin(yaw),Math.sin(p),Math.cos(p)*Math.cos(yaw)).multiplyScalar(travel?31:23));
 if(scenic&&landscape){
  // Keep the low scenic camera on the visible side of the roadside ridge.
  // This is only a viewing constraint; it never changes the vehicle pose.
  const e=camera.position,origin=state.bend?0:state.dist,dx=e.x-target.x,dz=e.z-target.z;
  let safe=e.y;
  for(let i=3;i<=40;i++){const t=i/40,h=landscape.heightAt(target.x+dx*t,target.z+dz*t+origin);safe=Math.max(safe,target.y+(h+1.05+.65*(1-t)-target.y)/t)}
  e.y=safe;
 }
 camera.lookAt(target);camera.updateMatrixWorld(true);
 const right=V(1,0,0).applyQuaternion(camera.quaternion),up=V(0,1,0).applyQuaternion(camera.quaternion);
 const ax=2.07,az=focus?1.46:6.68,rangeY=focus?[-1.0,1.67]:[-2.04,2.44];
 let mx=0,my=0;
 for(const x of [-ax,ax])for(const z of [-az,az])for(const y of rangeY){
  const v=V(x,y,z);if(f.gradeMode!=='flat'&&!focus)v.applyQuaternion(bodyQuat);if(rig)v.applyQuaternion(rig.quaternion);
  mx=Math.max(mx,Math.abs(v.dot(right)));my=Math.max(my,Math.abs(v.dot(up)));
 }
 const aspect=width/height,half=(Math.max(my,mx/aspect)*(focus?1.18:travel?1.40:state.camera==='top'?1.20:1.23)+.12)/state.zoom;
 camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 return {width,height};
}
function updatePins(box){
 if(!camera||!box)return;
 for(let i=0;i<pins.length;i++){
  const el=pins[i],visibleAxis=state.camera!=='close'||state.axle===i+1;
  const v=V(-.03,.78,AXLES[i]).applyMatrix4(frameMatrix);if(rig)v.applyMatrix4(rig.matrixWorld);v.project(camera);
  el.hidden=!visibleAxis||Math.abs(v.x)>.93||Math.abs(v.y)>.90;
  if(!el.hidden){el.style.left=((v.x+1)*50).toFixed(2)+'%';el.style.top=((1-v.y)*50).toFixed(2)+'%';el.classList.toggle('selected',state.axle===i+1);}
 }
}
function mm(v){const n=Math.round(v*1000);return (n>0?'+':'')+n+' mm';}
function deg(v){return (v>=.00088?'+':'')+(v*180/PI).toFixed(1)+'°';}
const gaugeCache=new Map();
function gauge(id,value,unit,scale){
 if(!gaugeCache.has(id)){
  const el=$(id);gaugeCache.set(id,el?{el,number:el.querySelector('.ch-num'),bar:el.querySelector('.ch-bar'),last:null}:null);
 }
 const g=gaugeCache.get(id);if(!g)return;
 const n=unit==='mm'?Math.round(value*1000):Math.round(value*180/PI*10)/10;
 const label=(n>0?'+':'')+(unit==='mm'?String(n):n.toFixed(1));
 if(g.last===label)return;
 g.last=label;g.number.textContent=label;
 g.el.dataset.sign=n<0?'negative':n>0?'positive':'zero';
 if(g.bar)g.bar.style.setProperty('--amount',Math.min(Math.abs(n)/scale,1)*50+'%');
}
function updateHUD(f){
 const active=state.axle-1,c1=f.corners[active*2],c2=f.corners[active*2+1],dist=state.dist-START;
 setText('positionDisplay',dist.toFixed(1)+' m');setText('timeDisplay',(dist/RATE).toFixed(1)+' s');
 const cursor=$('gradeCursor');if(cursor){const x=4+140*clamp(dist/(END-START),0,1);cursor.setAttribute('x1',x.toFixed(2));cursor.setAttribute('x2',x.toFixed(2));}
 setText('selectedAxle','A'+state.axle+' · M'+state.axle);
 for(const [node,c] of [['axleLeft',c1],['axleRight',c2]]){
  setText(node,mm(c.relief)+' / '+mm(c.comp));
 }
 setText('bodyPose','俯仰 '+deg(f.pitch)+' · 侧倾 '+deg(f.roll));
 const label=state.steerTest?'检查':f.route?'协同':'直行';
 setText('bendRead',label+' · 左 '+deg(c1.yaw)+' / 右 '+deg(c2.yaw));
 setText('axleMode',state.steerTest?'铰链检查':f.route?'协同过弯':'直行');
 for(const [side,c] of [['L',c1],['R',c2]]){
  gauge('ground'+side,c.relief,'mm',300);
  gauge('stroke'+side,c.comp,'mm',300);
  gauge('turn'+side,c.yaw,'deg');
 }
 gauge('pitchValue',f.pitch,'deg');
 gauge('rollValue',f.roll,'deg');
 const grade=f.gradeSlope*100;
 setText('gradeValue',(grade>=.05?'+':'')+(Math.abs(grade)<.05?'0.0':grade.toFixed(1))+'%');
 setText('elevationValue',f.gradeElevation.toFixed(2)+' m');
 const slider=$('timeline');if(slider){slider.value=dist.toFixed(2);slider.setAttribute('aria-valuetext',(dist/RATE).toFixed(1)+' 秒，前进 '+dist.toFixed(1)+' 米');}
 for(const el of document.querySelectorAll('[data-axle]')){
  const i=2*(Number(el.dataset.axle)-1),a=f.corners[i],b=f.corners[i+1];
  if(a&&b) {
   el.dataset.contact=String(Math.abs(a.relief)>.038||Math.abs(b.relief)>.038);
   const tracks=el.querySelectorAll('.ch-axis-tracks i');
   for(const [k,c] of [a,b].entries()){
    const rail=tracks[k];if(!rail)continue;
    const n=Math.round(c.relief*1000), last=rail.dataset.level;
    if(last===String(n))continue;
    rail.dataset.level=n;rail.dataset.sign=n<0?'negative':n>0?'positive':'zero';
    rail.style.setProperty('--level',Math.min(Math.abs(n)/300,1)*47+'%');
   }
  }
 }
}
let reliefKey='';
function drawRelief(){
 const panel=$('roadRelief'),positive=$('reliefRise'),negative=$('reliefDip');
 if(!panel||!positive||!negative)return;
 const key=state.road+'|'+state.bend+'|'+state.grade;
 if(key===reliefKey)return;
 reliefKey=key;
 const bent=state.bend&&Path?Path.surface(state.road,TERRAIN,roadHeight):null;
 const h=(x,z)=>bent?bent(...Path.point(x,z)):meshHeight(state.road,x,z);
 const up=[],down=[];
 for(let i=0;i<=140;i++){
  const x=4+i,z=START+(END-START)*i/140,l=h(-TRACK,z),r=h(TRACK,z);
  up.push(x+' '+(20-56*Math.max(0,l,r)).toFixed(2));
  down.push(x+' '+(20-56*Math.min(0,l,r)).toFixed(2));
 }
 const path=changes=>'M4 20 L'+changes.join(' L')+' L144 20 Z';
 positive.setAttribute('d',path(up));negative.setAttribute('d',path(down));
 panel.dataset.reliefRoad=state.road;
 const card=$('gradeProfile'),profile=$('gradeProfileLine'),datum=$('gradeExtent');
 if(card&&profile){const mode=gradeMode();card.hidden=mode==='flat';
  const pts=[];for(let i=0;i<=140;i++){const z=START+(END-START)*i/140,y=M.gradeHeight(z,mode);pts.push((4+i)+' '+(34-28*y/M.GRADE.rise).toFixed(2))}
  profile.setAttribute('d','M'+pts.join(' L'));if(datum)datum.textContent='0 – '+M.GRADE.rise.toFixed(1)+' m';
 }
}
function staticUI(){
 drawRelief();
 for(const el of document.querySelectorAll('[data-road]'))el.setAttribute('aria-pressed',String(el.dataset.road===state.road));
 for(const el of document.querySelectorAll('[data-axle]'))el.setAttribute('aria-pressed',String(Number(el.dataset.axle)===state.axle));
 for(const [id,k] of [['cameraIso','iso'],['cameraTop','top'],['cameraClose','close'],['cameraTravel','travel']])if($(id))$(id).setAttribute('aria-pressed',String(state.camera===k));
 setText('roadNote',state.bend&&state.road==='speedbump'?'沿弯道铺设全宽隆起；各轮按自己的轮迹通过，不强制左右轮同时接触。':roads[state.road].note);
 const check=$('steerCheck'),toolsRow=$('steerTools'),angle=$('steerAngle');
 if(check)check.setAttribute('aria-pressed',String(state.steerTest));if(toolsRow)toolsRow.hidden=!state.steerTest;if(angle)angle.value=String(state.steerAngle);
 setText('steerRead',(state.steerAngle>0?'+':'')+state.steerAngle+'°');
 const st=$('sceneStatus');
 const bendCheck=bendMode,truckCheck=showTruck;if(bendCheck)bendCheck.checked=state.bend;if(truckCheck)truckCheck.checked=state.truck;
 const slope=$('gradeMode');if(slope){slope.value=state.grade;slope.disabled=!state.bend;}
 const blade=$('showCargo');if(blade)blade.checked=state.cargo;
 setText('environmentName',state.bend?(state.grade==='flat'?'山路 · 平坡':state.grade==='down'?'山路 · 下坡':'山路 · 上坡'):'戈壁 · 直行');
 if(st){st.textContent=note||(state.steerTest?'轴模块转向检查':(state.bend?'弯道协同':'运动学演示')+(state.playing?' · 播放中':' · 已暂停'));st.dataset.active=String(state.playing&&!note);}
 const p=$('playToggle');if(p){p.textContent=state.playing?'暂停':'播放';p.setAttribute('aria-pressed',String(state.playing));}
 dirty=true;
}
function play(bool){
 if(state.dist>=END-.0001&&bool)state.dist=START;
 if(bool){state.steerTest=false;state.steerAngle=0;}
 state.playing=bool;last=0;staticUI();
}
function setCamera(k){state.camera=k;[state.yaw,state.pitch]=cameraPoses[k];if(k==='iso'&&state.bend){state.pitch=.36;state.yaw=1.08}
 else if(state.road==='leftdip'&&k!=='travel')state.yaw*=-1;state.zoom=1;staticUI();}
function pickAxle(n){state.axle=clamp(n,1,6);staticUI();}
function pickRoad(k){if(!Object.hasOwn(roads,k))return;state.road=k;state.dist=START;state.steerTest=false;state.steerAngle=0;last=0;if(state.camera==='iso'&&Math.abs(Math.abs(state.yaw)-1.01)<.14)state.yaw=state.bend?1.08:k==='leftdip'?-1.01:1.01;paintRoad();staticUI();}
function fallback(message){
 note=message;canvas.hidden=true;
 const empty=$('sceneEmpty');
 if(empty){empty.hidden=false;}
 contextLost=true;staticUI();
}
try{initRenderer();}catch(_){fallback('三维不可用 · 保留运动读数');}
if($('scenePins')){
 for(let i=0;i<6;i++){
  const p=document.createElement('button');p.type='button';p.className='scenePin';p.textContent='A'+(i+1);
  p.setAttribute('aria-label','聚焦第 '+(i+1)+' 轴');p.tabIndex=-1;
  p.addEventListener('click',()=>{pickAxle(i+1);setCamera('close');});
  $('scenePins').append(p);pins.push(p);
 }
 if(contextLost)$('scenePins').hidden=true;
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback('三维已暂停 · 重新打开可重载');if($('scenePins'))$('scenePins').hidden=true;});
const slider=$('timeline');
if(slider){slider.min=0;slider.max=END-START;slider.step=.01;slider.addEventListener('input',()=>{state.dist=START+Number(slider.value);play(false);});}
const on=(id,type,fn)=>{if($(id))$(id).addEventListener(type,fn);};
on('playToggle','click',()=>play(!state.playing));
on('steerCheck','click',()=>{
 state.steerTest=!state.steerTest;state.steerAngle=0;
 if(state.steerTest){play(false);setCamera('close');}else staticUI();
});
on('steerAngle','input',e=>{if(state.steerTest){state.steerAngle=clamp(Number(e.currentTarget.value)||0,-16,16);setText('steerRead',(state.steerAngle>0?'+':'')+state.steerAngle+'°');dirty=true;}});
on('replay','click',()=>{state.dist=START;play(!reduced.matches);});
on('speedRate','change',e=>{state.speed=Number(e.currentTarget.value)||1;});
on('cameraIso','click',()=>setCamera('iso'));on('cameraTop','click',()=>setCamera('top'));on('cameraClose','click',()=>setCamera('close'));on('cameraTravel','click',()=>setCamera('travel'));
on('zoomIn','click',()=>{state.zoom=clamp(state.zoom*1.18,.6,2.2);dirty=true;});
on('zoomOut','click',()=>{state.zoom=clamp(state.zoom/1.18,.6,2.2);dirty=true;});
on('showPower','change',e=>{state.power=e.currentTarget.checked;dirty=true;});
on('showTruck','change',e=>{state.truck=e.currentTarget.checked;if(truckShell)truckShell.group.visible=state.truck;dirty=true;});
 on('showCargo','change',e=>{state.cargo=e.currentTarget.checked;if(cargo)cargo.group.visible=state.cargo;dirty=true;});
 on('gradeMode','change',e=>{state.grade=['up','down','flat'].includes(e.currentTarget.value)?e.currentTarget.value:'up';state.steerTest=false;state.steerAngle=0;last=0;paintRoad();staticUI();});
on('bendMode','change',e=>{
 state.bend=!!Path&&e.currentTarget.checked;state.steerTest=false;state.steerAngle=0;
 if(state.camera==='iso'&&(Math.abs(state.pitch-.49)<.015||Math.abs(state.pitch-.36)<.015||Math.abs(state.pitch-.39)<.015)){
  state.pitch=state.bend?.36:.49;
  if(Math.abs(Math.abs(state.yaw)-1.01)<.18)state.yaw=state.bend?1.08:state.road==='leftdip'?-1.01:1.01;
 }
 if(state.dist>=END-.001){state.dist=START;state.playing=!reduced.matches;}
 last=0;paintRoad();staticUI();
});
for(const e of document.querySelectorAll('[data-road]'))e.addEventListener('click',()=>pickRoad(e.dataset.road));
for(const e of document.querySelectorAll('[data-axle]'))e.addEventListener('click',()=>pickAxle(Number(e.dataset.axle)));
let pointer=null;
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY};if(e.pointerType!=='touch')canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{
 if(!pointer||pointer.id!==e.pointerId)return;
 const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
 if(e.pointerType==='touch'&&Math.abs(dy)>Math.abs(dx))return;
 state.yaw-=dx*.009;state.pitch=clamp(state.pitch+dy*.005,.17,1.54);
 pointer.x=e.clientX;pointer.y=e.clientY;dirty=true;
});
for(const type of ['pointerup','pointercancel','lostpointercapture','pointerleave'])canvas.addEventListener(type,()=>{pointer=null;});
canvas.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.shiftKey)return;
 e.preventDefault();state.zoom=clamp(state.zoom*Math.exp(clamp(-e.deltaY*.0013,-.27,.27)),.6,2.2);dirty=true;
},{passive:false});
canvas.addEventListener('keydown',e=>{
 if(['+','=','-','_'].includes(e.key)){
  e.preventDefault();state.zoom=clamp(state.zoom*(['-','_'].includes(e.key)?1/1.18:1.18),.6,2.2);dirty=true;return;
 }
 const map={ArrowLeft:[.075,0],ArrowRight:[-.075,0],ArrowUp:[0,-.045],ArrowDown:[0,.045]};
 if(!Object.hasOwn(map,e.key))return;e.preventDefault();
 state.yaw+=map[e.key][0];state.pitch=clamp(state.pitch+map[e.key][1],.17,1.54);dirty=true;
});
document.addEventListener('visibilitychange',()=>{last=0;dirty=true;});
window.addEventListener('pagehide',()=>play(false));
reduced.addEventListener?.('change',e=>{if(e.matches)play(false);});
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;dirty=true;},{rootMargin:'80px'}).observe(canvas.parentElement);
 const panel=$('modelReadout');if(panel)new IntersectionObserver(([entry])=>{readoutVisible=entry.isIntersecting;last=0;dirty=true;}).observe(panel);
}
if('ResizeObserver' in window)new ResizeObserver(()=>{dirty=true;}).observe(canvas.parentElement);
else window.addEventListener('resize',()=>{dirty=true;});
if(contextLost)visible=true;
function animate(t){
 const active=visible||readoutVisible||contextLost;
 if(!document.hidden&&(dirty||(active&&state.playing))){
  let finished=false;
  // This is a deterministic position-driven replay. Count actual visible
  // elapsed time rather than dropping frames' time under rendering load;
  // pagehide / visibility and offscreen observers reset the clock.
  if(state.playing&&last)state.dist=Math.min(END,state.dist+Math.max(0,(t-last)/1000)*RATE*state.speed);
  if(state.dist>=END-.00001&&state.playing){state.playing=false;finished=true;}
  const f=setupPose(),box=renderer&&visible&&!contextLost?camFit(f):null;
  if(box){updatePins(box);renderer.render(scene,camera);rendered++;}
  current=f;if(dirty||t-hudTime>=60){updateHUD(f);hudTime=t;}
  dirty=false;if(finished)staticUI();
 }
 last=active&&state.playing&&!document.hidden?t:0;
 requestAnimationFrame(animate);
}
window.ChassisOverview=Object.freeze({wheelClearance,snapshot:()=>{
 const f=current||M.frame(state.road,state.dist,{bend:state.bend,grade:gradeMode()});
 return {road:state.road,distance:state.dist,speed:state.speed,axle:state.axle,camera:state.camera,playing:state.playing,power:state.power,bend:state.bend,truck:state.truck,truckRendered:truckShell?.group.visible||false,cargo:state.cargo,cargoRendered:cargo?.group.visible||false,cargoSpec:cargo?.spec||null,rendered,webgl:!contextLost,zoom:state.zoom,yaw:state.yaw,orbitPitch:state.pitch,steerTest:state.steerTest,steerAngle:state.steerAngle,status:'示意',
  duration:DURATION,elapsed:(state.dist-START)/RATE,routeLength:END-START,drawCalls:renderer?.info.render.calls||0,triangles:renderer?.info.render.triangles||0,...f,corners:f.corners.map(c=>({...c})),components:{...hardware,byAxle:hardware.byAxle.map(a=>({...a,corners:[...a.corners]}))}};
}});
staticUI();requestAnimationFrame(animate);
})();