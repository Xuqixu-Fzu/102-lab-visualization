(() => {
'use strict';
const $=id=>document.getElementById(id), T=window.THREE, M=window.ChassisMotion;
const canvas=$('chassisCanvas');
if(!canvas||!M||!T){if($('sceneStatus'))$('sceneStatus').textContent='三维资源未加载';return;}
const {AXLES,TRACK,R,START,END,RATE,roads,clamp,roadHeight}=M;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const params=new URLSearchParams(location.search);
const firstRoad=Object.hasOwn(roads,params.get('road'))?params.get('road'):'speedbump';
const firstAxle=clamp(Number(params.get('axle'))||1,1,6)|0;
const state={road:firstRoad,dist:-1.5,speed:1,axle:firstAxle,camera:'iso',power:true,playing:!reduced.matches,zoom:1,yaw:firstRoad==='leftdip'?-1.01:1.01,pitch:.61};
let renderer=null,note='',scene=null,camera=null,terrain=null,body=null,modules=[],wheels=[],pins=[],scratch=null,dirty=true,visible=true,last=0,rendered=0,contextLost=false;
const PI=Math.PI, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const frameMatrix=new T.Matrix4(), bodyQuat=new T.Quaternion();
const hardware={axles:6,corners:12,pumps:6,powerLinks:12,byAxle:AXLES.map((_,i)=>({axle:i+1,pump:'M'+(i+1),corners:['L'+(i+1),'R'+(i+1)]}))};
let current=null,hudTime=-1;
const cameraPoses={iso:[1.01,.61],top:[1.12,1.53],close:[.88,.54]};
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
function rings(profile,m){const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(p[0],p[1])),56);g.rotateZ(-PI/2);return new T.Mesh(g,m);}
function readRaw(s){if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s).buffer;return Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer;}
function fromCAD(data){
 if(!data?.v||!data.i)return null;
 const src=new Float32Array(readRaw(data.v)),g=new T.BufferGeometry();
 const b=new T.InterleavedBuffer(src,6);
 g.setAttribute('position',new T.InterleavedBufferAttribute(b,3,0));
 g.setAttribute('normal',new T.InterleavedBufferAttribute(b,3,3));
 g.setIndex(new T.BufferAttribute(new Uint16Array(readRaw(data.i)),1));
 // The known public corner asset describes its wheel at x=-0.304566 m.
 return g;
}
let cadTire=null,cadHub=null;
function tyreGroup(side){
 const unit=new T.Group(), spin=new T.Group(), profile=[[.41,-.206],[.55,-.206],[.635,-.194],[.682,-.169],[.712,-.112],[R,-.069],[R,.069],[.712,.112],[.682,.169],[.635,.194],[.55,.206],[.41,.206],[.41,-.206]];
 const display=new T.Group();
 display.add(rings(profile,standard.black),cylinder(.393,.37,standard.dark,V(),'x'),cylinder(.366,.40,standard.hub,V(),'x'));
 const a=side*1, face=.212*a;
 display.add(cylinder(.275,.037,standard.steel,V(face,0,0),'x'),cylinder(.132,.078,standard.hub,V(face+.025*a,0,0),'x'));
 const boltTemplate=cylinder(.023,.028,standard.burnish,V(),'x',8);
 const bolts=new T.InstancedMesh(boltTemplate.geometry,standard.burnish,10);
 for(let i=0;i<10;i++){
  const t=i*PI/5;
  boltTemplate.position.set(face+.024*a,.219*Math.cos(t),.219*Math.sin(t));boltTemplate.updateMatrix();
  bolts.setMatrixAt(i,boltTemplate.matrix);
 }
 const lug=box(.235,.012,.021,standard.tread,V()), tread=new T.InstancedMesh(lug.geometry,standard.tread,24);
 for(let i=0;i<24;i++){
  const t=i*PI/12;
  lug.position.set(0,.716*Math.cos(t),.716*Math.sin(t));lug.rotation.x=t;lug.updateMatrix();
  tread.setMatrixAt(i,lug.matrix);
 }
 display.add(bolts,tread);
 spin.add(display);let native=null;
 if(cadTire&&cadHub){
  native=new T.Group();const oriented=new T.Group();
  oriented.position.x=.304566;oriented.add(new T.Mesh(cadTire,standard.black),new T.Mesh(cadHub,standard.hub));
  native.scale.x=side>0?-1:1;native.add(oriented);native.visible=false;spin.add(native);
 }
 unit.add(spin);
 return {unit,spin,display,native};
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
 body=new T.Group();scene.add(body);
 for(const x of [-.78,.78]){
  body.add(box(.16,.22,12.36,standard.frame,V(x,0,-.03)),
   box(.238,.066,12.37,standard.side,V(x,.135,-.03)),box(.232,.068,12.36,standard.dark,V(x,-.138,-.03)));
  for(const z of [-5.77,5.71]) body.add(box(.34,.18,.60,standard.steel,V(x,-.008,z)));
 }
 for(const z of [-5.94,-4.22,-2.10,0,2.10,4.22,5.93])body.add(box(1.78,.15,.19,standard.side,V(0,-.043,z)));
 body.add(box(2.45,.19,.25,standard.frame,V(0,.016,6.04)),box(2.30,.18,.23,standard.frame,V(0,.018,-6.08)));
 for(const x of [-.85,.85]){
  for(const z of [-6.216,6.199])body.add(box(.32,.11,.04,standard.burnish,V(x,.02,z)));
 }
 for(let i=0;i<6;i++){
  const z=AXLES[i],ax=new T.Group();ax.position.z=z;body.add(ax);
  const base=box(2.26,.125,.54,standard.side,V(0,.086,0));ax.add(base);
  const skid=box(.98,.105,.66,standard.dark,V(0,-.153,0));ax.add(skid);
  const pp=pump(i);ax.add(pp.g);
  const branches=new T.Group();ax.add(branches);
  const branchParts=[];
  for(const side of [-1,1]){
   const returnZ=-.23,supplyZ=.18,x=1.12*side;
   const b1=hose([V(.47,.49,.02),V(.46,.50,supplyZ),V(.09,.57,supplyZ),V(.62*side,.54,supplyZ+.035),V(x,.47,supplyZ),V(x,.263,.025)],.030,standard.oilA);
   const b2=hose([V(.49,.42,-.075),V(.48,.39,returnZ),V(.0,.36,returnZ-.06),V(.49*side,.33,returnZ-.02),V(x,.34,returnZ),V(x,.245,-.065)],.024,standard.oilB);
   branches.add(b1,b2,cylinder(.043,.115,standard.cap,V(x,.244,.015),'y',16));
   branchParts.push([b1,b2]);
   ax.add(box(.22,.18,.34,standard.dark,V(x,.14,0)),cylinder(.061,.22,standard.steel,V(x,.186,0),'z',12));
  }
  modules.push({ax,base,pp,branches,branchParts});
 }
 if(window.CORNER_WHEEL){try{cadTire=fromCAD(window.CORNER_WHEEL.tire);cadHub=fromCAD(window.CORNER_WHEEL.hub);}catch(_){}}
 for(let i=0;i<6;i++)for(const side of [-1,1]){
  const w=tyreGroup(side),barrel=cylinder(.097,1,standard.hub,null,'y',18),rod=cylinder(.044,1,standard.steel,null,'y',16);
  const link=cylinder(.050,1,standard.dark,null,'y',12),arm=cylinder(.056,1,standard.side,null,'y',14);
  const steerBarrel=cylinder(.051,1,standard.pump,null,'y',16),steerRod=cylinder(.023,1,standard.steel,null,'y',16);
  const collar=cylinder(.105,.062,standard.cap,null,'y',18);
  const eye=ball(.073,V(),standard.steel),lower=ball(.070,V(),standard.steel),inner=ball(.048,V(),standard.steel);
  const foot=box(.18,.149,.22,standard.steel,V(0,.06,0));w.unit.add(foot);
  scene.add(w.unit,barrel,rod,collar,link,arm,eye,lower,inner,steerBarrel,steerRod);
  wheels.push({w,barrel,rod,collar,link,arm,eye,lower,inner,steerBarrel,steerRod,i,side});
 }
}
const TERRAIN={x0:-5.5,x1:5.5,z0:-16,z1:45,nx:52,nz:164};
function paintRoad(){
 if(!scene)return;
 if(terrain){scene.remove(terrain);terrain.traverse(x=>{if(x.geometry)x.geometry.dispose();if(x.material&&x.material!==standard.stripe){if(Array.isArray(x.material))x.material.forEach(m=>m.dispose());else x.material.dispose();}});}
 terrain=new T.Group();
 const a=TERRAIN,nx=a.nx,nz=a.nz,p=[],c=[],ids=[];
 const grit=(i,j)=>(((i*31+j*127+13)*37%29)-14)*.0015;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=a.x0+(a.x1-a.x0)*i/nx,z=a.z0+(a.z1-a.z0)*j/nz,y=roadHeight(state.road,x,z);
  p.push(x,y,z);
  const shoulder=Math.abs(x)>=3.10, base=shoulder?[.30,.326,.298]:[.215,.251,.253], v=grit(i,j), lane=.019*Math.exp(-Math.pow((Math.abs(x)-TRACK)/.29,2));
  const contour=clamp(Math.abs(y)*.12,0,.027);
  c.push(base[0]+v+lane+contour,base[1]+v+lane,base[2]+v+lane);
  if(i<nx&&j<nz){const q=j*(nx+1)+i;ids.push(q,q+nx+1,q+1,q+1,q+nx+1,q+nx+2);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ids);g.computeVertexNormals();
 const shade=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
 const r=new T.Mesh(g,shade);terrain.add(r);
 function ribbon(x0,x1,z0,z1,color){
  const v=[],ix=[],steps=Math.ceil((z1-z0)*10);
  for(let k=0;k<=steps;k++){
   const z=z0+(z1-z0)*k/steps;
   v.push(x0,roadHeight(state.road,x0,z)+.012,z,x1,roadHeight(state.road,x1,z)+.012,z);
   const i=k*2;if(k<steps)ix.push(i,i+2,i+1,i+1,i+2,i+3);
  }
  const q=new T.BufferGeometry();q.setAttribute('position',new T.Float32BufferAttribute(v,3));q.setIndex(ix);q.computeVertexNormals();
  terrain.add(new T.Mesh(q,new T.MeshBasicMaterial({color,transparent:true,opacity:.68})));
 }
 ribbon(-3.12,-3.075,a.z0,a.z1,0x93988c);ribbon(3.075,3.12,a.z0,a.z1,0x93988c);
 for(let z=-14;z<43;z+=2.4)ribbon(-.021,.021,z,z+.64,0x7d8b88);
 for(const {z,x,w} of roads[state.road].markers){
  for(let s=-.32;s<=.34;s+=.30){
   const v=[],q=[],span=16;
   for(let i=0;i<=span;i++){
    const a=x-w/2+w*i/span;
    for(const b of [z+s-.028,z+s+.028])v.push(a,roadHeight(state.road,a,b)+.017,b);
    const t=i*2;if(i<span)q.push(t,t+1,t+2,t+2,t+1,t+3);
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(q);
   terrain.add(new T.Mesh(g,new T.MeshBasicMaterial({color:0xb59160,transparent:true,opacity:.82,side:T.DoubleSide})));
  }
 }
 scene.add(terrain);
}
function initRenderer(){
 renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;
 renderer.setClearColor(0xd4d8d2,1);
 scene=new T.Scene();scene.background=new T.Color(0xd4d8d2);scene.fog=new T.Fog(0xd4d8d2,21,53);
 camera=new T.OrthographicCamera(-8,8,5,-5,.1,100);
 scene.add(new T.HemisphereLight(0xe2eef0,0x737b75,2.1));
 const main=new T.DirectionalLight(0xffecd5,2.47);main.position.set(-5,12,8);scene.add(main);
 const fill=new T.DirectionalLight(0xb7d2d6,1.15);fill.position.set(7,4,-12);scene.add(fill);
 const ground=box(110,.1,110,mat(0xa7aea4,.91,.00),V(0,-.34,0));scene.add(ground);
 const decor=new T.Group();
 const c=document.createElement('canvas');c.width=160;c.height=160;
 const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(80,80,4,80,80,80);
 grad.addColorStop(0,'rgba(24,28,27,.52)');grad.addColorStop(.49,'rgba(25,28,27,.32)');grad.addColorStop(1,'rgba(24,28,27,0)');
 ctx.fillStyle=grad;ctx.fillRect(0,0,160,160);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const g=new T.PlaneGeometry(1,1);g.rotateX(-PI/2);
 for(let z=-5.6;z<=5.61;z+=.88){const o=new T.Mesh(g,new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.45,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));o.scale.set(2.85,1,2.8);o.position.set(0,.012,z);o.renderOrder=1;decor.add(o);}
 scene.add(decor);
 makeBody();paintRoad();
}
scratch=V();
const pumpPhases=new Map();
function pumpRotation(road,dist,i){
 const ds=.075,h=.105;
 let profiles=pumpPhases.get(road);
 if(!profiles){
  const num=Math.ceil((END-START)/ds)+2;
  profiles=AXLES.map(offset=>{
   const v=new Float32Array(num);
   for(let n=1;n<num;n++){
    const z=START+(n-.5)*ds+offset;
    let motion=0;
    for(const x of [-TRACK,TRACK]){
     motion+=Math.abs(roadHeight(road,x,z+h)-roadHeight(road,x,z-h))/(2*h);
    }
    // An illustrative rotor pace; no hydraulic pressure, flow or power is estimated here.
    v[n]=v[n-1]+ds*(6.0+18*motion);
   }
   return v;
  });
  pumpPhases.set(road,profiles);
 }
 const q=clamp((dist-START)/ds,0,profiles[i].length-2),k=Math.floor(q),f=q-k;
 return profiles[i][k]*(1-f)+profiles[i][k+1]*f+.5*(i+1);
}
function setupPose(){
 const f=M.frame(state.road,state.dist);
 bodyQuat.setFromEuler(new T.Euler(-f.pitch,0,f.roll,'YXZ'));
 frameMatrix.compose(V(0,1.59+f.heave,0),bodyQuat,V(1,1,1));
 if(body){body.position.set(0,1.59+f.heave,0);body.quaternion.copy(bodyQuat);body.updateMatrixWorld(true);}
 for(let i=0;i<f.corners.length;i++){
  const c=f.corners[i],side=c.x<0?-1:1,z=c.offset;
  const upper=V(1.11*side,.216,z).applyMatrix4(frameMatrix);
  const axle=V(c.x,c.hubY,z);
  const lower=V(1.365*side,c.hubY+.177,z);
  const inboard=V(.90*side,-.132,z-.163).applyMatrix4(frameMatrix);
  const behind=V(.955*side,-.111,z+.229).applyMatrix4(frameMatrix);
  const joint=V(1.415*side,c.hubY+.016,z-.07);
  c.upperY=upper.y;c.stroke=upper.distanceTo(lower);c.comp=Math.hypot(1.59+.216-R-.177,.255)-c.stroke;
  const w=wheels[i];if(!w)continue;
  const selected=c.axle===state.axle, lowerRod=upper.clone().lerp(lower,.62);
  w.w.unit.position.copy(axle);w.w.spin.rotation.x=state.dist/R;
  if(w.w.native){const detail=state.camera==='close'&&selected;w.w.native.visible=detail;w.w.display.visible=!detail;}
  w.barrel.material=selected?standard.pumpHot:standard.hub;
  setPart(w.barrel,upper,lowerRod);
  setPart(w.rod,lowerRod,lower);
  setPart(w.arm,inboard,joint);
  setPart(w.link,behind,joint);
  const rack=V(.68*side,-.36,z+.28).applyMatrix4(frameMatrix),steerArm=V(1.415*side,c.hubY+.225,z+.233);
  const steerGuide=rack.clone().lerp(steerArm,.52);setPart(w.steerBarrel,rack,steerGuide);setPart(w.steerRod,steerGuide,steerArm);
  w.collar.position.copy(lowerRod);w.collar.quaternion.copy(w.barrel.quaternion);
  w.eye.position.copy(upper);w.lower.position.copy(lower);w.inner.position.copy(inboard);
 }
 if(terrain)terrain.position.z=-state.dist;
 modules.forEach((m,i)=>{
  const selected=state.axle===i+1;
  m.base.material=selected?standard.axleHot:standard.side;
  m.pp.casing.material=selected?standard.pumpHot:standard.pump;
  m.pp.rotNode.rotation.x=pumpRotation(state.road,state.dist,i);
  m.branches.visible=state.power;
  for(const [a,b] of m.branchParts){a.material=selected?standard.oilAHot:standard.oilA;b.material=selected?standard.oilBHot:standard.oilB;}
 });
 return f;
}
function camFit(){
 if(!camera)return;
 const b=canvas.getBoundingClientRect(),width=Math.max(1,Math.round(b.width)),height=Math.max(1,Math.round(b.height));
 const sceneWidth=canvas.parentElement?.clientWidth||width;
 const DPR=Math.min(devicePixelRatio||1,sceneWidth<650?1.55:1.85);
 if(canvas.width!==Math.floor(width*DPR)||canvas.height!==Math.floor(height*DPR)){renderer.setPixelRatio(DPR);renderer.setSize(width,height,false);}
 const focus=state.camera==='close';
 const target=V(0,focus?.91:.91,focus?AXLES[state.axle-1]:0);
 const yaw=state.yaw,p=state.pitch;
 camera.position.copy(target).add(V(Math.cos(p)*Math.sin(yaw),Math.sin(p),Math.cos(p)*Math.cos(yaw)).multiplyScalar(23));
 camera.lookAt(target);camera.updateMatrixWorld(true);
 const right=V(1,0,0).applyQuaternion(camera.quaternion),up=V(0,1,0).applyQuaternion(camera.quaternion);
 const ax=2.0,az=focus?1.42:6.55;
 let mx=0,my=0;
 for(const x of [-ax,ax])for(const z of [-az,az])for(const y of [-1.03,1.49]){
  const v=V(x,y,z);mx=Math.max(mx,Math.abs(v.dot(right)));my=Math.max(my,Math.abs(v.dot(up)));
 }
 const aspect=width/height,half=(Math.max(my,mx/aspect)*(focus?1.21:1.16)+.10)/state.zoom;
 camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 return {width,height};
}
function updatePins(box){
 if(!camera||!box)return;
 for(let i=0;i<pins.length;i++){
  const el=pins[i],visibleAxis=state.camera!=='close'||state.axle===i+1;
  const v=V(-.03,.78,AXLES[i]).applyMatrix4(frameMatrix).project(camera);
  el.hidden=!visibleAxis||Math.abs(v.x)>.93||Math.abs(v.y)>.90;
  if(!el.hidden){el.style.left=((v.x+1)*50).toFixed(2)+'%';el.style.top=((1-v.y)*50).toFixed(2)+'%';el.classList.toggle('selected',state.axle===i+1);}
 }
}
function mm(v){const n=Math.round(v*1000);return (n>0?'+':'')+n+' mm';}
function deg(v){return (v>=.00088?'+':'')+(v*180/PI).toFixed(1)+'°';}
function updateHUD(f){
 const active=state.axle-1,c1=f.corners[active*2],c2=f.corners[active*2+1],dist=state.dist-START;
 setText('positionDisplay',dist.toFixed(1)+' m');setText('timeDisplay',(dist/RATE).toFixed(1)+' s');
 setText('selectedAxle','A'+state.axle+' · M'+state.axle);
 for(const [node,c] of [['axleLeft',c1],['axleRight',c2]]){
  setText(node,mm(c.ground)+' / '+mm(c.comp));
 }
 setText('bodyPose','俯仰 '+deg(f.pitch)+' · 侧倾 '+deg(f.roll));
 const slider=$('timeline');if(slider){slider.value=dist.toFixed(2);slider.setAttribute('aria-valuetext',(dist/RATE).toFixed(1)+' 秒，前进 '+dist.toFixed(1)+' 米');}
 for(const el of document.querySelectorAll('[data-axle]')){
  const i=2*(Number(el.dataset.axle)-1),a=f.corners[i],b=f.corners[i+1];
  if(a&&b)el.dataset.contact=String(Math.abs(a.ground)>.038||Math.abs(b.ground)>.038);
 }
}
function staticUI(){
 for(const el of document.querySelectorAll('[data-road]'))el.setAttribute('aria-pressed',String(el.dataset.road===state.road));
 for(const el of document.querySelectorAll('[data-axle]'))el.setAttribute('aria-pressed',String(Number(el.dataset.axle)===state.axle));
 for(const [id,k] of [['cameraIso','iso'],['cameraTop','top'],['cameraClose','close']])if($(id))$(id).setAttribute('aria-pressed',String(state.camera===k));
 setText('roadNote',roads[state.road].note);
 const st=$('sceneStatus');
 if(st){st.textContent=note||(state.playing?'演示播放中':'演示已暂停');st.dataset.active=String(state.playing&&!note);}
 const p=$('playToggle');if(p){p.textContent=state.playing?'暂停':'播放';p.setAttribute('aria-pressed',String(state.playing));}
 dirty=true;
}
function play(bool){
 if(state.dist>=END-.0001&&bool)state.dist=START;
 state.playing=bool;last=0;staticUI();
}
function setCamera(k){state.camera=k;[state.yaw,state.pitch]=cameraPoses[k];if(state.road==='leftdip')state.yaw*=-1;state.zoom=1;staticUI();}
function pickAxle(n){state.axle=clamp(n,1,6);staticUI();}
function pickRoad(k){if(!Object.hasOwn(roads,k))return;state.road=k;state.dist=-1.5;last=0;if(state.camera==='iso'&&Math.abs(Math.abs(state.yaw)-1.01)<.14)state.yaw=k==='leftdip'?-1.01:1.01;paintRoad();staticUI();}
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
on('replay','click',()=>{state.dist=START;play(!reduced.matches);});
on('speedRate','change',e=>{state.speed=Number(e.currentTarget.value)||1;});
on('cameraIso','click',()=>setCamera('iso'));on('cameraTop','click',()=>setCamera('top'));on('cameraClose','click',()=>setCamera('close'));
on('zoomIn','click',()=>{state.zoom=clamp(state.zoom*1.18,.6,2.2);dirty=true;});
on('zoomOut','click',()=>{state.zoom=clamp(state.zoom/1.18,.6,2.2);dirty=true;});
on('showPower','change',e=>{state.power=e.currentTarget.checked;dirty=true;});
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
if('IntersectionObserver' in window){new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;dirty=true;},{rootMargin:'80px'}).observe(canvas.parentElement);}
if('ResizeObserver' in window)new ResizeObserver(()=>{dirty=true;}).observe(canvas.parentElement);
else window.addEventListener('resize',()=>{dirty=true;});
if(contextLost)visible=true;
function animate(t){
 if((visible||contextLost)&&!document.hidden&&(dirty||state.playing)){
  let finished=false;
  if(state.playing&&last)state.dist=Math.min(END,state.dist+clamp((t-last)/1000,0,.05)*RATE*state.speed);
  if(state.dist>=END-.00001&&state.playing){state.playing=false;finished=true;}
  const f=setupPose(),box=renderer&&!contextLost?camFit():null;
  if(box){updatePins(box);renderer.render(scene,camera);rendered++;}
  current=f;if(dirty||t-hudTime>=60){updateHUD(f);hudTime=t;}
  dirty=false;if(finished)staticUI();
 }
 last=(visible||contextLost)&&state.playing&&!document.hidden?t:0;
 requestAnimationFrame(animate);
}
window.ChassisOverview=Object.freeze({snapshot:()=>{
 const f=current||M.frame(state.road,state.dist);
 return {road:state.road,distance:state.dist,speed:state.speed,axle:state.axle,camera:state.camera,playing:state.playing,power:state.power,rendered,webgl:!contextLost,zoom:state.zoom,yaw:state.yaw,orbitPitch:state.pitch,status:'示意',
  drawCalls:renderer?.info.render.calls||0,triangles:renderer?.info.render.triangles||0,...f,corners:f.corners.map(c=>({...c})),components:{...hardware,byAxle:hardware.byAxle.map(a=>({...a,corners:[...a.corners]}))}};
}});
staticUI();requestAnimationFrame(animate);
})();