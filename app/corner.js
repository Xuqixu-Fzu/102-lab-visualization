(() => {
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('view'), scene=$('scene');
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
if(!gl||!window.CORNER_WHEEL){$('sceneState').textContent='三维视图未能启动：请检查浏览器 WebGL 或本地资源';return;}
const VERT='attribute vec3 aPos,aNor; uniform mat4 uVP,uModel; uniform mat3 uN; varying vec3 normal,world; void main(){vec4 p=uModel*vec4(aPos,1.0); world=p.xyz; normal=uN*aNor; gl_Position=uVP*p;}';
const FRAG=`
precision mediump float;
uniform vec4 uColor;
uniform vec3 uEye;
uniform float uShine,uFluid;
varying vec3 normal,world;
void main(){
 vec3 n=normalize(normal+vec3(0.0,0.000001,0.0));
 vec3 v=normalize(uEye-world);
 vec3 key=normalize(vec3(-.53, .84, .53));
 vec3 back=normalize(vec3(.55,.42,-.81));
 vec3 card=normalize(vec3(.85,.12,.45));
 float diffuse=.37+.61*max(dot(n,key),0.)+.21*max(dot(n,back),0.);
 float rim=pow(1.-clamp(abs(dot(v,n)),0.,1.),2.8);
 float spec=pow(max(dot(normalize(key+v),n),0.),27.0);
 float second=pow(max(dot(normalize(card+v),n),0.),56.0);
 vec3 c=uColor.rgb*diffuse+(spec+.8*second)*uShine*vec3(.78,.92,1.)+rim*(.085+.08*max(dot(n,back),0.))*vec3(.6,.84,1.);
 if(uFluid>.5)c=uColor.rgb*(.90+.1*diffuse)+.04*rim;
 gl_FragColor=vec4(c,uColor.a);
}`;
function shader(k,s){const sh=gl.createShader(k);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
const A={p:gl.getAttribLocation(program,'aPos'),n:gl.getAttribLocation(program,'aNor')};
const U=Object.fromEntries(['uVP','uModel','uN','uColor','uShine','uFluid','uEye'].map(k=>[k,gl.getUniformLocation(program,k)]));
const RAD=Math.PI/180,deg=r=>r*RAD;
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const T=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
const S=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
const Rx=a=>{const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1];};
const Ry=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1];};
function mul(a,b){const c=Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[i*4+j]+=a[k*4+j]*b[i*4+k];return c;}
const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((x,y,i)=>x+y*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const s=Math.hypot(...a)||1;return a.map(x=>x/s);};
const point=(m,a)=>[0,1,2,3].map(j=>m[j]*a[0]+m[4+j]*a[1]+m[8+j]*a[2]+m[12+j]);
function look(eye,target){const z=unit(sub(eye,target)),x=unit(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];}
function perspective(fov,a,n,f){const u=1/Math.tan(fov/2);return [u/a,0,0,0,0,u,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
function frame(a,b,x,z=x){const q=sub(b,a),dy=Math.hypot(...q)||.0001,y=q.map(v=>v/dy);const p=unit(cross(y,Math.abs(y[1])>.95?[0,0,1]:[0,1,0])),r=cross(p,y),c=mix(a,b,.5);return [p[0]*x,p[1]*x,p[2]*x,0,y[0]*dy,y[1]*dy,y[2]*dy,0,r[0]*z,r[1]*z,r[2]*z,0,...c,1];}
function normal(m){const a=m.slice(0,3),b=m.slice(4,7),c=m.slice(8,11);const x=cross(b,c),y=cross(c,a),z=cross(a,b),det=dot(a,x)||1;return [...x,...y,...z].map(v=>v/det);}
function mesh(v,index,mode=gl.TRIANGLES){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,v instanceof Float32Array?v:new Float32Array(v),gl.STATIC_DRAW);let e=null;if(index){e=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);}return {b,e,size:index?index.length:v.length/6,mode};}
function raw(s){if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s).buffer;return Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;}
const cad=Object.fromEntries(Object.entries(window.CORNER_WHEEL).map(([k,x])=>[k,mesh(new Float32Array(raw(x.v)),new Uint16Array(raw(x.i)))]));
const vert=(v,p,n)=>{v.push(...p,...n);};
function boxMesh(){const res=[];for(const [n,a,b] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,1,0],[0,0,-1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[0,0,1],[-1,0,0]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>n.map((x,i)=>(x+u*a[i]+v*b[i])/2));[0,1,2,0,2,3].forEach(i=>vert(res,pts[i],n));}return mesh(res);}
function tubeMesh(cap=true,N=48,st=0,ed=2*Math.PI){const arr=[];for(let i=0;i<N;i++){const a=st+(ed-st)*i/N,b=st+(ed-st)*(i+1)/N;const x=Math.cos(a),z=Math.sin(a),k=Math.cos(b),w=Math.sin(b),p=[x,-.5,z],q=[k,-.5,w],r=[k,.5,w],t=[x,.5,z],n=[x,0,z],m=[k,0,w];[[p,n],[t,n],[r,m],[p,n],[r,m],[q,m]].forEach(([v,h])=>vert(arr,v,h));if(cap){for(const j of [-.5,.5]){const nf=[0,Math.sign(j),0];[[0,j,0],[x,j,z],[k,j,w]].forEach(v=>vert(arr,v,nf));}}}return mesh(arr);}
function sphereMesh(){const arr=[],N=20,M=14,pt=(i,j)=>{const a=i*2*Math.PI/N,b=j*Math.PI/M;return [Math.cos(a)*Math.sin(b),Math.cos(b),Math.sin(a)*Math.sin(b)];};for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=pt(i,j),b=pt(i+1,j),c=pt(i+1,j+1),d=pt(i,j+1);for(const x of [a,b,c,a,c,d])vert(arr,x,x);}return mesh(arr);}
const cube=boxMesh(),tube=tubeMesh(),openTube=tubeMesh(false),sphere=sphereMesh();
function gridMesh(step,strong){const v=[],n=[0,1,0];for(let i=-24;i<=24;i++){if((i%4===0)!==strong)continue;const p=i*step;vert(v,[p,0,-5],n);vert(v,[p,0,5],n);vert(v,[-5,0,p],n);vert(v,[5,0,p],n);}return mesh(v,null,gl.LINES);}
const grid=gridMesh(.25,false),gridBold=gridMesh(.25,true);
const BUMP=1.22,DIP=3.30,ROAD_END=5.5,ROAD_SPEED=.54;
const routeSteer=s=>22*Math.sin(s*1.58-.82);
const WHEEL_X=-.304566, WHEEL_R=.71985, WHEEL_NEUTRAL=.835;
const BOTTOM_GAP=.0015, BENCH_TOP=2.210, ROAD_LEVEL=WHEEL_NEUTRAL-WHEEL_R-BOTTOM_GAP;
const STEER_BASE=[.995,1.025,.630],STEER_ARM=[.062,.105,.385];
const STEER_NEUTRAL=Math.hypot(STEER_ARM[0]-STEER_BASE[0],WHEEL_NEUTRAL+STEER_ARM[1]-STEER_BASE[1],STEER_ARM[2]-STEER_BASE[2]);
const STEER_BARREL=.580,STEER_ROD=.670;
const bodyX=[-1.25,.42], groundWheel=new Float32Array(raw(window.CORNER_WHEEL.tire.v));
const hill=(u,c,w,h)=>{const q=(u-c)/w;if(Math.abs(q)>=1)return 0; const a=.5+.5*Math.cos(Math.PI*q);return h*a*a;};
const elevation=u=>hill(u,BUMP,1.10,.095)+hill(u,DIP,1.22,-.075);
const surface=u=>ROAD_LEVEL+elevation(u);
const chartX=u=>4+180*u/ROAD_END,chartY=u=>22-elevation(u)*193;
$('routePath').setAttribute('d',Array.from({length:150},(_,i)=>{const u=ROAD_END*i/149;return (i?'L':'M')+chartX(u).toFixed(2)+' '+chartY(u).toFixed(2);}).join(' '));
$('routeFill').setAttribute('d',$('routePath').getAttribute('d')+' L184,45 L4,45 Z');
function roadSurface(x0,x1,offset=0,z0=-6,z1=11){
 const out=[],s=.035;
 function v(x,z){const n=unit([0,1,-(surface(z+.004)-surface(z-.004))/.008]);vert(out,[x,surface(z)+offset,z],n);}
 for(let i=0;i<Math.ceil((z1-z0)/s);i++){const z=z0+i*s,q=Math.min(z+s,z1);v(x0,z);v(x0,q);v(x1,z);v(x1,z);v(x0,q);v(x1,q);}
 return mesh(out);
}
const asphalt=roadSurface(...bodyX), worn=roadSurface(-.64,.095,.0008);
const markingLeft=roadSurface(bodyX[0]+.060,bodyX[0]+.084,.003),markingRight=roadSurface(bodyX[1]-.085,bodyX[1]-.061,.003);
function profileSides(){
 const out=[],base=-.16,d=.035,start=-6,end=11, n=(end-start)/d;
 for(const x of bodyX)for(let i=0;i<Math.ceil(n);i++){
  const z=start+i*d,e=Math.min(end,z+d),u=[x,surface(z),z],v=[x,surface(e),e],a=[x,base,z],b=[x,base,e],N=[x<0?-1:1,0,0];
  for(const p of [u,a,v,a,b,v])vert(out,p,N);
 }
 return mesh(out);
}
const roadSide=profileSides();
// Geometry-only rolling contact: choose the lowest allowed axle center for given tire pose.
// The local axle spins about X; heading yaw is independent about the vertical steer axis.
function contactAngle(distance,yaw){
 const spin=distance/WHEEL_R,c0=Math.cos(spin),s0=Math.sin(spin),c1=Math.cos(yaw),s1=Math.sin(yaw);
 let floor=-Infinity,hz=0,hx=0,yc=0;
 for(let i=0;i<groundWheel.length;i+=6){
  const x=groundWheel[i], a=groundWheel[i+1],b=groundWheel[i+2];
  const y=c0*a-s0*b;if(y>-.32)continue;
  const z=c1*(s0*a+c0*b)-s1*x;
  const f=surface(distance+z)-y;
  if(f>floor){floor=f;hz=z;hx=c1*x+s1*(s0*a+c0*b);yc=y;}
 }
 return {wheelY:floor+BOTTOM_GAP,contactZ:hz,contactX:hx,vertexY:yc,spin,roadAt:surface(distance+hz)};
}
function draw(o,m,c,shin=0,a=1,fluid=0){gl.bindBuffer(gl.ARRAY_BUFFER,o.b);gl.vertexAttribPointer(A.p,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(A.n,3,gl.FLOAT,false,24,12);gl.uniformMatrix4fv(U.uModel,false,m);gl.uniformMatrix3fv(U.uN,false,normal(m));gl.uniform4f(U.uColor,c[0],c[1],c[2],a);gl.uniform1f(U.uShine,shin);gl.uniform1f(U.uFluid,fluid);if(o.e){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.e);gl.drawElements(o.mode,o.size,gl.UNSIGNED_SHORT,0);}else gl.drawArrays(o.mode,0,o.size);}
const rgb=(h)=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255);
const colors={tire:rgb('252d35'),hub:rgb('c1cdd6'),body:rgb('5e788d'),dark:rgb('314653'),guide:rgb('96b6c5'),metal:rgb('ddeaf3'),gold:rgb('e5ac55'),load:rgb('4ed5a9'),rubber:rgb('303a3d'),cap:rgb('fb5d3d'),rod:rgb('2eaaef')};
function box(p,d,c,shine=.05){draw(cube,mul(T(...p),S(...d)),c,shine);}
function cyl(a,b,r,c,shine=.1,o=tube,alpha=1,fluid=0){draw(o,frame(a,b,r),c,shine,alpha,fluid);}
function ball(p,r,c,shine=.12){draw(sphere,mul(T(...p),S(r,r,r)),c,shine);}
function beam(a,b,width,depth,c){draw(cube,frame(a,b,width,depth),c,.14);}
const state={steer:-16,travel:0,road:0,hold:true,autoSteer:true,playing:false,phase:0,cutaway:true,yaw:-.69,pitch:.345,scale:1,drag:false,last:0};
let dirty=true,over=null,projection=null;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const signed=(q,u=' mm')=>{q=Math.abs(q)<.05?0:q;return (q<0?'−':q>0?'+':'')+Math.abs(q).toFixed(1)+u;};
function controls(){
 const d=Math.round(state.steer);$('steer').style.setProperty('--progress',(d+28)/56*100+'%');$('steer').value=d;$('road').value=state.road;
 $('steerOut').textContent=(d>0?'+':d<0?'−':'')+Math.abs(d)+'°';$('roadOut').textContent=state.road.toFixed(2)+' m';

 const current=Math.max(0,Math.min(ROAD_END,state.road+(over?.roadContactWorld[2]||0))), cursor=chartX(current);
 $('routeCursor').setAttribute('x1',cursor);$('routeCursor').setAttribute('x2',cursor);
 $('routeDot').setAttribute('cx',cursor);$('routeDot').setAttribute('cy',chartY(current));
 if(over){
  $('travelOut').textContent=signed(over.travel);
  $('roadHeightOut').textContent=signed(over.contactRoadDeltaMM);
  $('strokeOut').textContent=signed(over.strokeDeltaMM);
  const steerStroke=signed(over.steeringCylinder.strokeMM);
  $('steerCylinderOut').textContent=steerStroke;
  $('tagSteerStroke').textContent=steerStroke;
  $('heightOut').textContent=signed(over.platformErrorMM);
  $('absoluteHeight').textContent='目标 '+BENCH_TOP.toFixed(3)+' m · 当前 '+over.platformTopY.toFixed(3)+' m';
 }
 $('active').setAttribute('aria-pressed',String(state.hold));$('locked').setAttribute('aria-pressed',String(!state.hold));
 $('tagTopState').textContent=state.hold?'保持目标高度':'固定缸长 · 随轮端升降';
 const pressure=over?.pressure || classifyPressures({cap:45,rod:45});
 const v=over?.pressure.strokeSpeedMMps||0;
 $('strutMode').textContent=!state.hold?'随动 · 缸长固定':Math.abs(v)<1?'近零速 · 示意平衡':v>0?'补偿 · 向下伸出':'补偿 · 向上缩回';
 for(const side of ['cap','rod']){
  const v=pressure[side],rank={high:'较高',low:'较低',equal:'近等',unknown:'不可比'}[v.status];
  $(side+'Out').textContent=Number.isFinite(v.value)?v.value.toFixed(2)+' bar':'—';
  $(side+'Rank').textContent=rank;
  $(side+'Card').style.setProperty('--sample-color',cssColor(v.color));
  $(side+'Card').dataset.rank=v.status;$(side+'Card').style.setProperty('--value',clamp(v.value/PRESSURE_LIMIT,0,1)*100+'%');
 }
 const pair=[pressure.cap,pressure.rod],hi=pair.find(v=>v.status==='high'),lo=pair.find(v=>v.status==='low');
 $('legendHigh').style.backgroundColor=cssColor(hi?.color||pressureRamp.high[1]);
 $('legendLow').style.backgroundColor=cssColor(lo?.color||pressureRamp.low[1]);
 $('play').title=state.playing?'暂停路况':'播放路况';$('play').setAttribute('aria-label',$('play').title);$('play').setAttribute('aria-pressed',String(state.playing));
}
// Relative rank chooses hue. Absolute bar on one fixed range chooses depth.
const PRESSURE_LIMIT=110,PRESSURE_NEAR=.05;
const pressureRamp={high:[rgb('f5aca0'),rgb('b22032')],low:[rgb('a9d5f6'),rgb('1f59bb')],neutral:rgb('89959c')};
const cssColor=col=>'rgb('+col.map(x=>Math.round(x*255)).join(',')+')';
for(const [id,stops] of [['scaleHigh',pressureRamp.high],['scaleLow',pressureRamp.low]]){
 $(id).style.background='linear-gradient(90deg,'+stops.map(cssColor).join(',')+')';
}
$('legendNeutral').style.backgroundColor=cssColor(pressureRamp.neutral);
function press(distance,yaw){
 // Compare neighboring points of the forward demonstration, even while paused or scrubbing backwards.
 // The cap chamber is above the piston; positive rod extension is DOWN, opposite to wheel lift.
 const da=.018, a=Math.max(0,distance-da),b=Math.min(ROAD_END,distance+da);
 const steer=s=>yaw+(state.autoSteer?deg(routeSteer(s)-routeSteer(distance)):0);
 const rate=state.hold?-(contactAngle(b,steer(b)).wheelY-contactAngle(a,steer(a)).wheelY)*ROAD_SPEED/(b-a)*1000:0;
 return window.DemoPressure.pair(rate,state.hold?45:32,29,44);
}
function classifyPressures(p){
 const complete=[p.cap,p.rod].every(x=>Number.isFinite(x)&&x>=0);
 const signed=complete?p.cap-p.rod:NaN,tied=complete&&Math.abs(signed)<PRESSURE_NEAR;
 const entry=(value,high)=>{
  const status=!complete?'unknown':tied?'equal':high?'high':'low';
  const ramp=pressureRamp[status],weight=clamp((Math.abs(signed)-PRESSURE_NEAR)/2,0,1);
  const color=ramp?mix(pressureRamp.neutral,mix(...ramp,clamp(value/PRESSURE_LIMIT,0,1)),weight*weight*(3-2*weight)):pressureRamp.neutral;
  return {value:Number.isFinite(value)&&value>=0?value:null,status,color};
 };
 return {cap:entry(p.cap,signed>0),rod:entry(p.rod,signed<0),scaleBar:[0,PRESSURE_LIMIT],nearDifferenceBar:PRESSURE_NEAR};
}
function axes(y,moving){
 const p=point(moving,[0,0,0]);const red=rgb('52878a');const white=rgb('49656a');
 cyl([-.88,.023,.84],[-.55,.023,.84],.010,red);
 cyl([-.88,.023,.84],[-.88,.023,.56],.010,white);
 cyl([-.88,.023,.84],[-.88,.24,.84],.010,white);
}
function shadows(){
 gl.depthMask(false);
 const c=rgb('050f14');
 cyl([-.39,.005,0],[-.39,.010,0],.72,c,0,tube,.50);
 cyl([.54,.004,.1],[.54,.007,.1],.54,c,0,tube,.33);
 gl.depthMask(true);
}
function render(){
 const px=Math.min(devicePixelRatio||1,1.75),w=Math.max(1,Math.round(canvas.clientWidth*px)),h=Math.max(1,Math.round(canvas.clientHeight*px));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(program);gl.enableVertexAttribArray(A.p);gl.enableVertexAttribArray(A.n);
 const asp=w/h,r=(asp<1.16?6.45:5.48)*state.scale,end=[-.17,1.08,.24],sy=Math.sin(state.yaw),cy=Math.cos(state.yaw),sp=Math.sin(state.pitch),cp=Math.cos(state.pitch);
 const eye=[end[0]+r*sy*cp,end[1]+r*sp,end[2]+r*cy*cp];
 projection=mul(perspective(deg(32),asp,.07,70),look(eye,end));gl.uniformMatrix4fv(U.uVP,false,projection);gl.uniform3fv(U.uEye,eye);
 draw(grid,T(0,0,0),rgb('38586b'),0,.27);draw(gridBold,T(0,0,0),rgb('476677'),0,.34);shadows();
 const distance=state.road, d=deg(state.steer), c=contactAngle(distance,d), y=c.wheelY;
 const dy=y-WHEEL_NEUTRAL, b=state.hold?0:dy;
 state.travel=dy*1e3;
 const rot=Ry(d), wheelYaw=mul(T(0,y,0),rot),
       spinAround=mul(T(WHEEL_X,0,0),mul(Rx(c.spin),T(-WHEEL_X,0,0))),
       wheel=mul(wheelYaw,spinAround);
 // Suspension and tie-rod attachments follow the steering knuckle but do not spin with the tire.
 const transform=p=>point(wheelYaw,p).slice(0,3);
 const tyreCenter=transform([WHEEL_X,0,0]);
 const roadM=T(0,0,-distance);
 draw(roadSide,roadM,rgb('364754'),.02);draw(asphalt,roadM,rgb('41515d'),.03);
 draw(worn,roadM,rgb('3b4a55'),.03);draw(markingLeft,roadM,rgb('b9bcc2'),.03);draw(markingRight,roadM,rgb('b9bcc2'),.03);
 const sn=unit([0,1,-(surface(distance+c.contactZ+.003)-surface(distance+c.contactZ-.003))/.006]);
 const foot=[c.contactX,c.roadAt+.006,c.contactZ];
 gl.depthMask(false);draw(tube,frame(foot,foot.map((x,i)=>x+.002*sn[i]),.18,.105),rgb('09131a'),0,.42);gl.depthMask(true);
 axes(y,wheelYaw);
 // Constant reference line uses world coordinates even in the fixed-length comparison.
 for(let i=0;i<12;i++){const u=-.79+i*.165;cyl([u,BENCH_TOP,-.36],[u+.098,BENCH_TOP,-.36],.0065,rgb('66e4bf'),.10);}
 // Carriage and chassis rise only when height-hold is disabled.
 box([.53,2.10+b,.035],[1.16,.17,.55],colors.body);
 box([.53,2.192+b,.035],[1.19,.036,.59],colors.guide);
 box([.39,1.971+b,.035],[.79,.090,.38],colors.dark);
 box([.83,1.408+b,-.24],[.22,1.39,.14],colors.body);
 beam([.83,1.44+b,-.24],[.31,2.05+b,-.24],.082,.091,colors.guide);
 beam([.86,.73+b,-.24],[.50,.75+b,-.24],.064,.08,colors.body);
 box([.22,2.191+b,.036],[.40,.033,.36],colors.load,.14);
 for(const z of [-.112,.182])for(const x of [.080,.366])cyl([x,2.181+b,z],[x,2.225+b,z],.018,colors.metal);
 // Articulated mount and wheel-end carrier: the kingpin can steer inside the moving strut support.
 const joint=[.157,y+.255,.064], kpin=[0,y,.005];
 const lower=[.10,y-.235,.011];
 beam([.74,.687+b,-.19],lower,.09,.078,colors.guide);
 beam([.74,.687+b,.24],lower,.09,.078,colors.guide);
 cyl([.74,.687+b,-.24],[.74,.687+b,.292],.043,colors.dark);
 ball(lower,.072,colors.metal);
 beam([.105,y-.22,.016],joint,.104,.106,colors.body);
 cyl([.0,y-.218,.005],[.0,y+.27,.005],.062,colors.guide);
 cyl([.0,y+.261,.005],joint,.050,colors.metal);
 ball(joint,.070,colors.guide);
 // Measured-shaped tire and hub come from one original left wheel and move as one rigid pair.
 draw(cad.tire,wheel,colors.tire,.19);draw(cad.hub,wheel,colors.hub,.23);
 const armRoot=transform([.035,.071,.045]),armTip=transform(STEER_ARM),rack=[STEER_BASE[0],STEER_BASE[1]+b,STEER_BASE[2]];
 beam(armRoot,armTip,.067,.076,colors.gold);
 // The installed steering cylinder pivots at its chassis pin; its barrel and rod stay coaxial.
 const steerSpan=sub(armTip,rack), steerLength=Math.hypot(...steerSpan), steerAxis=unit(steerSpan);
 const onSteerAxis=u=>rack.map((x,i)=>x+steerAxis[i]*u);
 const gland=onSteerAxis(STEER_BARREL),steerPiston=onSteerAxis(steerLength-STEER_ROD);
 const steerSteel=rgb('c1d0d7'), steerTube=rgb('637781'), steerCap=rgb('34494e'), steerBand=rgb('c2a47a');
 // Chassis arm extends to the clevis and never moves with wheel steer.
 beam([.862,1.025+b,-.205],[.970,1.025+b,.588],.112,.124,colors.body);
 box([.973,1.025+b,.618],[.142,.136,.150],colors.dark,.10);
 const pin=(c,xr,h,col)=>cyl([c[0],c[1]-h/2,c[2]],[c[0],c[1]+h/2,c[2]],xr,col,.21);
 box([rack[0],rack[1]+.064,rack[2]],[.149,.021,.119],colors.guide,.14);
 box([rack[0],rack[1]-.064,rack[2]],[.149,.021,.119],colors.guide,.14);
 pin(rack,.022,.159,steerSteel);pin(rack,.050,.097,steerCap);
 cyl(onSteerAxis(.029),onSteerAxis(.112),.039,steerCap);
 cyl(onSteerAxis(.093),onSteerAxis(.560),.072,steerTube,.16);
 cyl(onSteerAxis(.096),onSteerAxis(.135),.080,steerCap);
 cyl(onSteerAxis(.540),gland,.083,steerCap,.16);
 cyl(onSteerAxis(.569),gland,.046,steerSteel,.21);
 cyl(onSteerAxis(.302),onSteerAxis(.320),.0735,steerBand,.08);
 for(const u of [.180,.478]){
  const q=onSteerAxis(u);
  cyl([q[0],q[1]+.060,q[2]],[q[0],q[1]+.093,q[2]],.016,steerCap,.17);
  cyl([q[0],q[1]+.087,q[2]],[q[0],q[1]+.103,q[2]],.020,steerSteel,.15);
 }
 // Solid metal rod is shown outside the gland. Its fixed hidden length stays inside the barrel over the demonstration range.
 cyl(gland,armTip,.026,steerSteel,.48);
 cyl(onSteerAxis(steerLength-.083),onSteerAxis(steerLength-.016),.036,steerCap,.18);
 ball(armTip,.049,steerCap,.24);
 pin(armTip,.021,.109,steerSteel);
 // Fixed barrel. Wheel travel translates the steel piston rod and internal piston only.
 const x=.157,z=.064,lo=1.387+b,hi=2.019+b, yp=1.725+dy;
 cyl([x,hi-.045,z],[x,2.195+b,z],.102,colors.dark);
 cyl([x,hi-.026,z],[x,hi+.028,z],.154,colors.body);
 cyl([x,lo-.045,z],[x,lo+.024,z],.155,colors.guide);
 cyl([x,lo-.086,z],[x,lo-.044,z],.087,colors.dark);
 cyl([x,joint[1],z],[x,yp,z],.055,colors.metal,.31);
 cyl([x,yp-.022,z],[x,yp+.022,z],.109,colors.metal,.20);
 const p=press(distance,d),pressure={...classifyPressures(p),strokeSpeedMMps:p.velocity,axis:[0,-1,0]};
 const cr=pressure.cap.color,br=pressure.rod.color;
 if(state.cutaway){
   gl.depthMask(false);
   gl.enable(gl.CULL_FACE);
   cyl([x,lo+.024,z],[x,yp-.021,z],.125,br,.08,openTube,.88,1);
   cyl([x,yp+.021,z],[x,hi-.024,z],.125,cr,.08,openTube,.88,1);
   cyl([x,lo+.02,z],[x,hi-.02,z],.139,rgb('aec1c8'),.08,openTube,.085);
   gl.disable(gl.CULL_FACE);
   gl.depthMask(true);
   // One visible lengthwise barrel rib and paired end rings frame the transparent chambers.
   cyl([x+.128,lo+.024,z-.036],[x+.128,hi-.024,z-.036],.017,colors.body);
 }else{
   cyl([x,lo+.02,z],[x,hi-.02,z],.139,colors.body,.20);
 }
 cyl([x+.130,hi-.088,z],[x+.187,hi-.088,z],.022,state.cutaway?cr:colors.guide,.07,tube,1,state.cutaway?1:0);
 cyl([x+.130,lo+.089,z],[x+.187,lo+.089,z],.022,state.cutaway?br:colors.guide,.07,tube,1,state.cutaway?1:0);
 labels([.32,2.17+b,.15],[x+.03,1.62+b,z+.13],onSteerAxis(.33),[-1.21,surface(BUMP)+.028,BUMP-distance],[-1.21,surface(DIP)+.030,DIP-distance]);
 over={angle:state.steer,travel:state.travel,wheelPivot:kpin,wheelCenter:tyreCenter,rodLower:joint,pistonY:yp,barrelCenter:[x,(lo+hi)/2,z],tieRodStart:rack,tieRodEnd:armTip,width:w,height:h,
   steeringCylinder:{chassisPin:rack,armPin:armTip,rodEnd:armTip,axis:steerAxis,gland,piston:steerPiston,lengthM:steerLength,strokeMM:(steerLength-STEER_NEUTRAL)*1000,rodExposedM:steerLength-STEER_BARREL,insertedM:STEER_BARREL+STEER_ROD-steerLength,barrelLengthM:STEER_BARREL},
   roadDistance:distance, roadProfileAtStationMM:elevation(distance)*1000,contactRoadDeltaMM:(c.roadAt-ROAD_LEVEL)*1000, roadContactWorld:[c.contactX,c.roadAt,c.contactZ],
   contactGapMM:(y+c.vertexY-c.roadAt)*1000,wheelSpinRadians:c.spin, chassisShiftMM:b*1000,strokeDeltaMM:(b-dy)*1000,strokeLengthM:(2.195+b)-joint[1],platformTopY:BENCH_TOP+b,platformErrorMM:b*1000,pressure};
 controls();
}
let marks=true;
const names=['tagTop','tagStrut','tagSteer'], lines=Array.from($('leaders').children);
function labels(...p){
 const w=canvas.clientWidth,h=canvas.clientHeight,small=w<620;
 const pts=p.slice(0,3).map(v=>{const a=point(projection,v);return [(a[0]/a[3]+1)*.5*w,(1-a[1]/a[3])*.5*h,a[3]]});
 const boxes=[];
 names.forEach((id,i)=>{
  const label=$(id),g=lines[i],[x,y,front]=pts[i];
  const hide=()=>{label.hidden=true;g.style.display='none'};
  if(!marks||x<8||x>w-8||y<15||y>h-20||front<0){hide();return}
  label.hidden=false;
  const lw=label.offsetWidth,lh=label.offsetHeight,pm=i===0?-1:1;
  const gap=clamp(w*(i===0?.215:i===1?.192:.118),small?36:58,212);
  const x0=clamp(x+pm*gap-(pm<0?lw:0),16,w-lw-16);
  const y0=clamp(y+(i===0?12:i===1?-35:-18),small?65:91,h-50-lh);
  const endX=x0+(pm<0?lw+9:-9),endY=y0+10;
  if((endX-x)*pm<10||boxes.some(b=>x0<b[0]+b[2]+8&&x0+lw>b[0]-8&&y0<b[1]+b[3]+4&&y0+lh>b[1]-4)){hide();return}
  boxes.push([x0,y0,lw,lh]);
  label.style.left=x0+'px';label.style.top=y0+'px';label.style.textAlign=pm<0?'right':'left';
  const elbowX=x+pm*Math.min(Math.abs(endY-y)+10,Math.abs(endX-x)*.65);
  g.style.display='';g.firstElementChild.setAttribute('d','M'+x+' '+y+' L'+elbowX+' '+endY+' H'+endX);
  g.lastElementChild.setAttribute('cx',x);g.lastElementChild.setAttribute('cy',y);
 });
}
function loop(now){
 if(state.playing){
  if(!state.last)state.last=now;
  const dt=Math.min(.075,(now-state.last)/1000);state.phase+=dt;state.last=now;
  state.road=Math.min(ROAD_END,state.road+dt*ROAD_SPEED);
  if(state.autoSteer)state.steer=routeSteer(state.road);
  if(state.road>=ROAD_END)stop();
  dirty=true;
 }
 if(dirty){dirty=false;render();}
 requestAnimationFrame(loop);
}
function stop(){state.playing=false;state.last=0;controls();}
$('play').onclick=()=>{if(state.playing){stop();return;}if(state.road>=ROAD_END-.001){state.road=0;state.phase=0;}state.playing=true;state.last=0;controls();dirty=true;};
$('neutral').onclick=()=>{stop();state.road=0;state.steer=0;state.phase=0;controls();dirty=true;};
$('road').oninput=e=>{const value=+e.target.value;stop();state.road=value;controls();dirty=true;};
$('steer').oninput=e=>{state.steer=+e.target.value;state.autoSteer=false;$('autoSteer').checked=false;controls();dirty=true;};
$('autoSteer').onchange=e=>{state.autoSteer=e.target.checked;};
$('active').onclick=()=>{state.hold=true;controls();dirty=true;};
$('locked').onclick=()=>{state.hold=false;controls();dirty=true;};
$('chambers').onchange=e=>{state.cutaway=e.target.checked;$('strutDesc').textContent=state.cutaway?'上无杆腔 / 下有杆腔':'外壁视图';dirty=true;};
$('showTags').onclick=()=>{marks=!marks;$('showTags').setAttribute('aria-pressed',String(marks));dirty=true;};
$('openNotes').onclick=()=>{stop();$('notes').showModal()};
for(const [id,value] of [['tagBump',BUMP],['tagDip',DIP]]){
 $(id).onclick=()=>{stop();state.road=value;controls();dirty=true;};
}
const clearPreset=()=>['cam3d','camFront','camSide','camSteer'].forEach(id=>$(id).setAttribute('aria-pressed','false'));
canvas.addEventListener('keydown',e=>{
 if(e.key===' '){e.preventDefault();$('play').click();return}
 if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','=','-','0'].includes(e.key))return;
 e.preventDefault();clearPreset();
 if(e.key==='0'){$('cam3d').click();return}
 state.yaw+=(e.key==='ArrowLeft'?.07:e.key==='ArrowRight'?-.07:0);
 state.pitch=clamp(state.pitch+(e.key==='ArrowUp'?.06:e.key==='ArrowDown'?-.06:0),-.08,1.42);
 state.scale=clamp(state.scale*(e.key==='-'?1.12:['+','='].includes(e.key)?.9:1),.72,1.8);
 dirty=true;
});
function setcam(id,y,p){[$('cam3d'),$('camFront'),$('camSide'),$('camSteer')].forEach(b=>b.setAttribute('aria-pressed',String(b.id===id)));state.yaw=y;state.pitch=p;state.scale=1;dirty=true;}
$('cam3d').onclick=()=>setcam('cam3d',-.69,.345);$('camFront').onclick=()=>setcam('camFront',.02,.095);$('camSide').onclick=()=>setcam('camSide',-Math.PI/2,.11);$('camSteer').onclick=()=>setcam('camSteer',.66,.255);
canvas.addEventListener('pointerdown',e=>{state.drag=true;canvas.setPointerCapture(e.pointerId);state.x=e.clientX;state.y=e.clientY;});
canvas.addEventListener('pointermove',e=>{if(!state.drag)return;clearPreset();state.yaw+=(e.clientX-state.x)*-.007;state.pitch=clamp(state.pitch+(e.clientY-state.y)*.007,-.08,1.42);state.x=e.clientX;state.y=e.clientY;dirty=true;});
['pointerup','pointercancel','lostpointercapture'].forEach(k=>canvas.addEventListener(k,()=>state.drag=false));
canvas.addEventListener('wheel',e=>{e.preventDefault();state.scale=clamp(state.scale*Math.exp(e.deltaY*.00075),.72,1.8);dirty=true;},{passive:false});
new ResizeObserver(()=>dirty=true).observe(scene);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('message',e=>{if(e.source===window.parent&&e.data?.type==='corner:pause')stop();});
window.cornerPressureDebug=(cap,rod)=>classifyPressures({cap,rod});
window.cornerDebug=()=>({state:{...state},model:over,cad:Object.fromEntries(Object.entries(window.CORNER_WHEEL).map(([k,v])=>[k,{name:v.name,triangles:v.triangles}]))});
function reportHeight(){
 if(window.parent!==window)window.parent.postMessage({type:'studio:height',height:document.querySelector('main').getBoundingClientRect().height},'*');
}
new ResizeObserver(reportHeight).observe(document.querySelector('main'));
controls();
requestAnimationFrame(()=>{
 render();dirty=false;$('sceneState').hidden=true;document.body.classList.add('ready');
 if(window.parent!==window)window.parent.postMessage({type:'studio:ready'},'*');
 reportHeight();requestAnimationFrame(loop);
});
})();