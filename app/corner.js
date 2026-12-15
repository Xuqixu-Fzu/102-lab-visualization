(() => {
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('view'), scene=$('scene');
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
if(!gl||!window.CORNER_WHEEL){$('sceneState').textContent='三维视图未能启动：请检查浏览器 WebGL 或本地资源';return;}
const VERT='attribute vec3 aPos,aNor; uniform mat4 uVP,uModel; uniform mat3 uN; varying vec3 normal,world; varying vec2 lens; void main(){lens=vec2(aPos.y*.52,aPos.z);vec4 p=uModel*vec4(aPos,1.0); world=p.xyz; normal=uN*aNor; gl_Position=uVP*p;}';
const FRAG=`
precision mediump float;
uniform vec4 uColor;
uniform vec3 uEye;
uniform float uShine,uFluid,uOilTime;
varying vec3 normal,world;
varying vec2 lens;
${window.PressureInk.oilGLSL}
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
 if(uFluid>.5)c=oilMaterial(uColor.rgb,n,v,lens.x,uOilTime,lens.y,0.);
 float a=uColor.a;
 if(uFluid>1.5){
  c=vec3(.59,.73,.80);
  a*=gl_FrontFacing?(.40+.6*rim):.16;
 }
 gl_FragColor=vec4(c,a);
}`;
function shader(k,s){const sh=gl.createShader(k);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
const A={p:gl.getAttribLocation(program,'aPos'),n:gl.getAttribLocation(program,'aNor')};
const U=Object.fromEntries(['uVP','uModel','uN','uColor','uShine','uFluid','uEye','uOilTime'].map(k=>[k,gl.getUniformLocation(program,k)]));
const RAD=Math.PI/180,deg=r=>r*RAD;
const I=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const T=(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1];
const S=(x,y,z)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
const Rx=a=>{const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1];};
const Ry=a=>{const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1];};
function mul(a,b){const c=Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[i*4+j]+=a[k*4+j]*b[i*4+k];return c;}
const mix=(a,b,w)=>a.map((x,i)=>x+(b[i]-x)*w);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const add=(a,b)=>a.map((x,i)=>x+b[i]), mult=(a,k)=>a.map(x=>x*k);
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
function profileMesh(inner=0,arc=Math.PI*2,start=0,N=48){
 const vs=[],axis=[0,1,0],n=t=>[Math.cos(t),0,Math.sin(t)];
 const pt=(v,r,y)=>[v[0]*r,y,v[2]*r];
 const tri=(a,b,c,n,m,k)=>{vert(vs,a,n);vert(vs,b,m);vert(vs,c,k);};
 const quad=(a,b,c,d,n)=>{tri(a,b,c,n,n,n);tri(a,c,d,n,n,n);};
 for(let i=0;i<N;i++){
  const a=n(start+arc*i/N),b=n(start+arc*(i+1)/N),p=pt(a,1,-.5),q=pt(b,1,-.5),r=pt(b,1,.5),s=pt(a,1,.5),
        h=pt(a,inner,-.5),j=pt(b,inner,-.5),k=pt(b,inner,.5),m=pt(a,inner,.5);
  tri(p,s,r,a,a,b);tri(p,r,q,a,b,b);quad(p,q,j,h,mult(axis,-1));quad(s,r,k,m,axis);
  if(inner>0){tri(h,j,k,mult(a,-1),mult(b,-1),mult(b,-1));tri(h,k,m,mult(a,-1),mult(b,-1),mult(a,-1));}
  if(arc<2*Math.PI-.001&&i===0)quad(p,h,m,s,cross(axis,a));
  if(arc<2*Math.PI-.001&&i===N-1)quad(q,r,k,j,cross(b,axis));
 }
 return mesh(vs);
}
function bevelBar(){
 const out=[], c=.34,p=[[-c,-.5],[c,-.5],[.5,-c],[.5,c],[c,.5],[-c,.5],[-.5,c],[-.5,-c]],pt=(n,j)=>[p[n][0],j,p[n][1]];
 for(let i=0;i<p.length;i++){
  const j=(i+1)%p.length,a=pt(i,-.5),b=pt(j,-.5),c=pt(j,.5),d=pt(i,.5),n=unit(cross(sub(d,a),sub(b,a)));
  for(const v of [a,d,c,a,c,b])vert(out,v,n);
  for(const y of [-.5,.5])for(const v of [[0,y,0],pt(i,y),pt(j,y)])vert(out,v,[0,y*2,0]);
 }
 return mesh(out);
}
const cube=boxMesh(),tube=tubeMesh(),sphere=sphereMesh(),bar=bevelBar(),APERTURE=.80;
const windowMesh=inner=>profileMesh(inner,2*Math.PI-2*APERTURE,APERTURE);
const wallWindow=windowMesh(.874),capWindow=windowMesh(0),rodWindow=windowMesh(.436);
const STEER_BORE=.061,STEER_SHELL=.069,STEER_SHAFT=.025,STEER_BORE_START=.125,STEER_BORE_END=.548,STEER_PISTON_HALF=.012;
const steerCapOil=profileMesh(),steerRodOil=profileMesh((STEER_SHAFT+.00030)/STEER_BORE),clearCylinder=tubeMesh(false,64);
function gridMesh(step,strong){const v=[],n=[0,1,0];for(let i=-24;i<=24;i++){if((i%4===0)!==strong)continue;const p=i*step;vert(v,[p,0,-5],n);vert(v,[p,0,5],n);vert(v,[-5,0,p],n);vert(v,[5,0,p],n);}return mesh(v,null,gl.LINES);}
const grid=gridMesh(.25,false),gridBold=gridMesh(.25,true);
const BUMP=1.22,DIP=3.30,ROAD_END=5.5,ROAD_SPEED=.54;
const routeSteer=s=>22*Math.sin(s*1.58-.82);
const WHEEL_X=-.304566, WHEEL_R=.71985, WHEEL_NEUTRAL=.835;
const BOTTOM_GAP=.0015, BENCH_TOP=2.210, ROAD_LEVEL=WHEEL_NEUTRAL-WHEEL_R-BOTTOM_GAP;
const STEER_BASE=[.995,1.025,.630],STEER_ARM=[.062,.105,.385];
const STEER_NEUTRAL=Math.hypot(STEER_ARM[0]-STEER_BASE[0],WHEEL_NEUTRAL+STEER_ARM[1]-STEER_BASE[1],STEER_ARM[2]-STEER_BASE[2]);
const STEER_BARREL=.580,STEER_ROD=.670;
const ARM_INNER_X=.740,ARM_INNER_Y=.687,ARM_INNER_Z=[-.190,.240],OUTER_X=.100,OUTER_Y=-.235,OUTER_Z=.011;
const ARM_RADIUS=Math.hypot(ARM_INNER_X-OUTER_X,ARM_INNER_Y-WHEEL_NEUTRAL-OUTER_Y);
const STRUT_TOP=[.157,2.175,.064],STRUT_FOOT=[.157,.255,.064],STRUT_NEUTRAL=STRUT_TOP[1]-WHEEL_NEUTRAL-STRUT_FOOT[1];
const STRUT_ROD=.615,STRUT_CAP=.139,STRUT_GLAND=.788,STRUT_WALL=.141,STRUT_BORE=.122,STRUT_PISTON_HALF=.014;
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
 const out=[],d=.035,start=-6,end=11, n=(end-start)/d;
 for(const x of bodyX)for(let i=0;i<Math.ceil(n);i++){
  const z=start+i*d,e=Math.min(end,z+d),u=[x,surface(z),z],v=[x,surface(e),e],a=[x,surface(z)-.045,z],b=[x,surface(e)-.045,e],N=[x<0?-1:1,0,0];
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
const colors={tire:rgb('252c31'),hub:rgb('b5c4cc'),body:rgb('496370'),dark:rgb('293b45'),guide:rgb('7e98a5'),metal:rgb('d4e5ed'),load:rgb('74a29f'),sleeve:rgb('495662')};
function box(p,d,c,shine=.05){draw(cube,mul(T(...p),S(...d)),c,shine);}
function cyl(a,b,r,c,shine=.1,o=tube,alpha=1,fluid=0){draw(o,frame(a,b,r),c,shine,alpha,fluid);}
function ball(p,r,c,shine=.12){draw(sphere,mul(T(...p),S(r,r,r)),c,shine);}
function beam(a,b,width,depth,c,k=.12){draw(bar,frame(a,b,width,depth),c,k);}
const path=(a,b,t)=>a.map((x,i)=>x+b[i]*t);
function axial(a,b,r,m,ink,eye,shine,fluid=0){
 const v=sub(b,a), l=Math.hypot(...v);if(l<.00001)return;
 const y=mult(v,1/l),e=sub(eye,mix(a,b,.5)),front=sub(e,mult(y,dot(y,e))), x=Math.hypot(...front)>.001?unit(front):unit(cross(y,[0,0,1])),z=cross(x,y),p=mix(a,b,.5);
 draw(m,[...mult(x,r),0,...v,0,...mult(z,r),0,...p,1],ink,shine,1,fluid);
}
function fork(center,t,spread=.11,inner=.065){
 const h=t===0?[1,0,0]:[0,0,1], perp=[h[2],0,-h[0]];
 const k=s=>add(center,mult(h,s));
 for(const t of [-1,1]){const q=k(t*spread/2);beam(path(q,perp,-.086),path(q,perp,.032),.042,.12,colors.body,.1);}
 cyl(k(-spread*.67),k(spread*.67),inner*.35,colors.metal,.24);
 cyl(k(-spread*.58),k(spread*.58),inner*.60,colors.guide,.16);
 for(const t of [-1,1]){cyl(k(t*spread*.51),k(t*spread*.66),inner*.68,colors.dark,.17);cyl(k(t*spread*.63),k(t*spread*.75),inner*.44,colors.metal,.25);}
}
function poseAt(distance,yaw,hold){
 const c=contactAngle(distance,yaw),y=c.wheelY,dy=y-WHEEL_NEUTRAL,b=hold?0:dy,
       inner=ARM_INNER_Y+b,outerY=y+OUTER_Y;
 const q=outerY-inner, swing=Math.asin(clamp(q/ARM_RADIUS,-1,1)), lower=[ARM_INNER_X-ARM_RADIUS*Math.cos(swing),outerY,OUTER_Z],dx=lower[0]-OUTER_X;
 // The road varies along Z only. This X translation leaves the already evaluated tyre contact envelope unchanged.
 const innerPins=ARM_INNER_Z.map(z=>[ARM_INNER_X,inner,z]);
 const joint=[STRUT_FOOT[0]+dx,y+STRUT_FOOT[1],STRUT_FOOT[2]],top=add(STRUT_TOP,[0,b,0]), delta=sub(joint,top),len=Math.hypot(...delta),axis=unit(delta),wheelYaw=mul(T(dx,y,0),Ry(yaw)),
       piston=path(top,axis,len-STRUT_ROD),gland=path(top,axis,STRUT_GLAND),transform=p=>point(wheelYaw,p).slice(0,3);
 const kpin=[dx,y,.005],armRoot=transform([.035,.071,.045]),armTip=transform(STEER_ARM),rack=add(STEER_BASE,[0,b,0]),steerDelta=sub(armTip,rack),steerLength=Math.hypot(...steerDelta),steerAxis=unit(steerDelta);
 return {c,y,b,dy,dx,swing,lower,innerPins,joint,top,len,axis,wheelYaw,piston,gland,kpin,armRoot,armTip,rack,steerLength,steerAxis};
}
// Conservative visible label test: a ray-to-component hides labels covered by the tyre envelope.
function tyreOccludes(eye,anchor,p,angle){
 const inv=Ry(-angle),coords=x=>point(inv,sub(x,[p.dx,p.y,0])).slice(0,3),a=coords(eye),b=coords(anchor),v=sub(b,a);
 let lo=0,hi=.992;
 if(Math.abs(v[0])<1e-8){if(a[0]<-.503||a[0]>-.106)return false;}
 else{const q=[(-.503-a[0])/v[0],(-.106-a[0])/v[0]].sort((a,b)=>a-b);lo=Math.max(lo,q[0]);hi=Math.min(hi,q[1]);}
 if(lo>hi)return false;
 const t=clamp(-(a[1]*v[1]+a[2]*v[2])/(v[1]*v[1]+v[2]*v[2]||1),lo,hi);
 return (a[1]+v[1]*t)**2+(a[2]+v[2]*t)**2<.703**2;
}
const cameraScale={min:.32,dollyFloor:.72,max:1.8};
const state={steer:-16,travel:0,road:0,hold:true,autoSteer:true,playing:false,phase:0,cutaway:true,yaw:-.69,pitch:.345,scale:1,pan:[0,0,0],last:0};
let dirty=true,over=null,projection=null,drag=null,panBasis=null;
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
  const {cap:a,rod:b}=over.steeringCylinder.pressure;
  $('tagSteerStroke').textContent='A '+a.bar.toFixed(1)+' · B '+b.bar.toFixed(1)+' bar';
  for(const [side,v] of [['A',a],['B',b]]){
   $('steer'+side+'Out').textContent=v.bar.toFixed(1)+' bar';
   $('steer'+side+'Read').style.setProperty('--sample-color',v.css);
  }
  $('heightOut').textContent=signed(over.platformErrorMM);
  $('absoluteHeight').textContent='目标 '+BENCH_TOP.toFixed(3)+' m · 当前 '+over.platformTopY.toFixed(3)+' m';
 }
 $('active').setAttribute('aria-pressed',String(state.hold));$('locked').setAttribute('aria-pressed',String(!state.hold));
 $('tagTopState').textContent=state.hold?'保持目标高度':'固定缸长 · 随轮端升降';
 const pressure=over?.pressure || classifyPressures({cap:45,rod:45});
 const v=over?.pressure.strokeSpeedMMps||0;
 $('strutMode').textContent=!state.hold?'随动 · 缸长固定':pressure.cap.role==='equal'?'补偿 · 压差小':v>0?'补偿 · 向下伸出':'补偿 · 向上缩回';
 for(const side of ['cap','rod']){
  const v=pressure[side],rank=v.label;
  $(side+'Out').textContent=Number.isFinite(v.value)?v.value.toFixed(2)+' bar':'—';
  $(side+'Rank').textContent=rank;
  $(side+'Card').style.setProperty('--sample-color',v.css);
  $(side+'Card').dataset.rank=v.status;$(side+'Card').style.setProperty('--value',clamp(v.value/PRESSURE_LIMIT,0,1)*100+'%');
 }
 $('play').title=state.playing?'暂停路况':'播放路况';$('play').setAttribute('aria-label',$('play').title);$('play').setAttribute('aria-pressed',String(state.playing));
}
// One mapping for the GPU cutaway, legend and the pressure cards.
const ink=window.PressureInk,PRESSURE_LIMIT=ink.oilScale;
ink.applyOilLegend(document);
function demoPressures(distance,yaw,auto=state.autoSteer,hold=state.hold,pose=poseAt(distance,yaw,hold)){
 // Stick to the selected road station through playback, pause, and either direction of scrub.
 let vStrut=0,vSteer=0;
 if(hold||auto){
  const da=.018,a=Math.max(0,distance-da),b=Math.min(ROAD_END,distance+da);
  const steer=s=>yaw+(auto?deg(routeSteer(s)-routeSteer(distance)):0);
  const p=poseAt(a,steer(a),hold),q=poseAt(b,steer(b),hold),rate=ROAD_SPEED/(b-a)*1000;
  vStrut=(q.len-p.len)*rate;if(auto)vSteer=(q.steerLength-p.steerLength)*rate;
 }
 // Neutral is evaluated at this same axle and chassis height, including on uneven road.
 // The return-to-centre load and automatic motion term are bounded teaching inputs, not measurements.
 const neutralTip=add([pose.dx,pose.y,0],STEER_ARM),zeroLength=Math.hypot(...sub(neutralTip,pose.rack));
 const staticStroke=(pose.steerLength-zeroLength)*1000;
 const bias=29*Math.tanh(staticStroke/25)+7*Math.tanh(vSteer/18);
 return {strut:window.DemoPressure.pair(vStrut,hold?45:32,29,44),
  steer:{cap:45+bias,rod:45-bias,velocity:vSteer,staticStrokeMM:staticStroke,mode:auto?'auto':'manual'}};
}
// The oil material uses the common fixed scale; the rank is based on this exact demo sample.
function classifyPressures(p){
 const [a,b]=ink.oilPair(p.cap,p.rod),entry=x=>({...x,value:x.bar,status:x.role,color:x.tint});
 return {cap:entry(a),rod:entry(b),scaleBar:[0,PRESSURE_LIMIT],nearDifferenceBar:ink.small,colorMode:'absolute-oil'};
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
 const dolly=Math.max(cameraScale.dollyFloor,state.scale);
 // Beyond the original closest position, magnify by narrowing the lens without moving the eye into the model.
 const halfFrustum=Math.tan(deg(16))*state.scale/dolly;
 const asp=w/h,r=(asp<1.16?6.45:5.48)*dolly,end=add([-.17,1.08,.24],state.pan),sy=Math.sin(state.yaw),cy=Math.cos(state.yaw),sp=Math.sin(state.pitch),cp=Math.cos(state.pitch);
 const out=[sy*cp,sp,cy*cp],eye=add(end,mult(out,r)),right=unit(cross([0,1,0],out));
 panBasis={right,up:cross(out,right),step:2*r*halfFrustum/canvas.clientHeight};
 projection=mul(perspective(2*Math.atan(halfFrustum),asp,.07,70),look(eye,end));gl.uniformMatrix4fv(U.uVP,false,projection);gl.uniform3fv(U.uEye,eye);
 draw(grid,T(0,0,0),rgb('38586b'),0,.27);draw(gridBold,T(0,0,0),rgb('476677'),0,.34);shadows();
 const distance=state.road,d=deg(state.steer),P=poseAt(distance,d,state.hold), {c,y,b,dy,dx,joint,top,axis,len,wheelYaw,kpin,lower,innerPins,rack,armRoot,armTip,steerLength,steerAxis}=P;
 state.travel=dy*1e3;
 const spinAround=mul(T(WHEEL_X,0,0),mul(Rx(c.spin),T(-WHEEL_X,0,0))),wheel=mul(wheelYaw,spinAround);
 const tyreCenter=point(wheelYaw,[WHEEL_X,0,0]).slice(0,3);
 const roadM=T(0,0,-distance);
 draw(roadSide,roadM,rgb('364754'),.02);draw(asphalt,roadM,rgb('3e4b54'),.013);
 draw(worn,roadM,rgb('39464f'),.012);draw(markingLeft,roadM,rgb('8c9499'),.02);draw(markingRight,roadM,rgb('8c9499'),.02);
 const sn=unit([0,1,-(surface(distance+c.contactZ+.003)-surface(distance+c.contactZ-.003))/.006]);
 const foot=[c.contactX+dx,c.roadAt+.003,c.contactZ];
 gl.depthMask(false);draw(tube,frame(foot,foot.map((x,i)=>x+.002*sn[i]),.18,.105),rgb('09131a'),0,.42);gl.depthMask(true);
 // Constant reference line uses world coordinates even in the fixed-length comparison.
 for(let i=0;i<12;i++){const u=-.79+i*.165;cyl([u,BENCH_TOP,-.36],[u+.098,BENCH_TOP,-.36],.0065,rgb('66e4bf'),.10);}
 // Compact chassis section, local tower and triangulated drop support. Geometry is illustrative, not a vehicle chassis design.
 const sh=(x,h,z)=>[x,h+b,z];
 beam(sh(.51,2.094,-.46),sh(.51,2.094,.56),.27,.142,colors.dark,.17);
 beam(sh(.51,2.174,-.46),sh(.51,2.174,.56),.31,.048,colors.guide,.21);
 beam(sh(.59,2.007,-.39),sh(.59,2.007,.42),.18,.060,colors.body,.16);
 for(const z of [-.255,.255]){
  beam(sh(.180,2.108,z*.40),sh(.536,2.108,z),.11,.11,colors.body,.15);
  beam(sh(.556,2.034,z),sh(.785,.838,z*.91),.115,.118,colors.body,.12);
 }
 beam(sh(.741,.744,-.356),sh(.741,.744,.471),.186,.112,colors.dark,.15);
 beam(sh(.810,.833,.282),sh(.968,.985,.601),.11,.083,colors.body,.15);
 box(sh(.53,2.206,.068),[.32,.008,.39],colors.load,.14);
 for(const x of [.400,.649])for(const z of [-.087,.224])cyl(sh(x,2.207,z),sh(x,2.218,z),.010,colors.metal,.24);
 beam(sh(.170,2.122,.064),sh(.58,2.122,.064),.114,.088,colors.body,.16);
 fork(top,1,.133,.067);
 for(const p of innerPins){
  const a=add(p,[0,0,-.040]),v=add(p,[0,0,.040]);
  cyl(a,v,.051,colors.dark,.13);cyl(add(a,[0,0,-.014]),add(v,[0,0,.014]),.032,colors.guide,.22);
 }
 for(const p of innerPins){
  beam(p,lower,.082,.072,colors.body,.12);
  beam(mix(p,lower,.12),mix(p,lower,.88),.037,.083,colors.guide,.17);
 }
 const bottom=[dx+.038,y-.214,.014],steerTop=[dx+.038,y+.215,.013];
 ball(lower,.061,colors.dark,.18);beam(lower,bottom,.111,.099,colors.body,.16);
 beam(bottom,steerTop,.138,.151,colors.dark,.16);
 cyl([dx,y-.226,.005],[dx,y+.238,.005],.045,colors.guide,.21);
 beam(steerTop,joint,.113,.084,colors.body,.14);
 fork(joint,1,.130,.055);
 cyl([dx-.115,y,.002],[dx+.031,y,.002],.126,colors.dark,.18);
 draw(cad.tire,wheel,colors.tire,.055);draw(cad.hub,wheel,colors.hub,.27);
 beam(armRoot,armTip,.062,.070,colors.body,.17);
 const onSteerAxis=u=>rack.map((x,i)=>x+steerAxis[i]*u);

 const s=steerLength-STEER_ROD,gland=onSteerAxis(STEER_BARREL),steerPiston=onSteerAxis(s);
 const steerSteel=colors.metal,steerTube=colors.sleeve,steerCap=colors.dark;
 const demos=demoPressures(distance,d,state.autoSteer,state.hold,P);
 const steerPressure={...classifyPressures(demos.steer),mode:demos.steer.mode,strokeSpeedMMps:demos.steer.velocity,staticStrokeMM:demos.steer.staticStrokeMM};
 const steerRanges=[[STEER_BORE_START,s-STEER_PISTON_HALF],[s+STEER_PISTON_HALF,STEER_BORE_END]];
 gl.uniform1f(U.uOilTime,distance/ROAD_SPEED);
 // The rod and barrel are both aimed from the inner joint to the outer spherical end.
 beam(sh(.830,.875,.310),rack,.127,.102,colors.body,.16);
 fork(rack,1,.116,.056);
 cyl(onSteerAxis(.038),onSteerAxis(.115),.041,steerCap,.15);

 if(state.cutaway){
  cyl(onSteerAxis(steerRanges[0][0]),onSteerAxis(steerRanges[0][1]),STEER_BORE,steerPressure.cap.color,0,steerCapOil,1,1);
  cyl(onSteerAxis(steerRanges[1][0]),onSteerAxis(steerRanges[1][1]),STEER_BORE,steerPressure.rod.color,0,steerRodOil,1,1);
  cyl(onSteerAxis(s-STEER_PISTON_HALF),onSteerAxis(s+STEER_PISTON_HALF),STEER_BORE*.993,colors.guide,.25);
  cyl(steerPiston,gland,STEER_SHAFT,steerSteel,.40);
 }else{
  cyl(onSteerAxis(.093),onSteerAxis(.553),STEER_SHELL,steerTube,.24);
  cyl(onSteerAxis(.301),onSteerAxis(.316),.0705,colors.guide,.20);
 }
 cyl(onSteerAxis(.091),onSteerAxis(.126),.077,colors.guide,.24);
 cyl(onSteerAxis(.548),gland,.081,steerCap,.24);
 cyl(onSteerAxis(.570),onSteerAxis(.586),.045,steerSteel,.25);
 for(const u of [.166,.485]){
  const q=onSteerAxis(u),up=unit(sub([0,1,0],mult(steerAxis,steerAxis[1])));
  cyl(path(q,up,.062),path(q,up,.089),.016,steerCap,.17);
  cyl(path(q,up,.085),path(q,up,.104),.019,steerSteel,.15);
 }
 cyl(gland,path(armTip,steerAxis,-.043),STEER_SHAFT,steerSteel,.42);
 cyl(path(armTip,steerAxis,-.072),path(armTip,steerAxis,-.028),.037,steerCap,.21);
 ball(armTip,.043,steerCap,.21);
 cyl(add(armTip,[0,-.053,0]),add(armTip,[0,.053,0]),.022,steerSteel,.21);
 // Section drawn along the same axis as both joints, piston, tube and gland.
 const C=u=>path(top,axis,u),q=len-STRUT_ROD,p=demos.strut,pressure={...classifyPressures(p),strokeSpeedMMps:p.velocity,axis};
 const cr=pressure.cap.color,br=pressure.rod.color;
 cyl(C(.031),C(.133),.087,colors.dark,.18);
 cyl(C(.098),C(.150),.148,colors.guide,.19);
 cyl(C(STRUT_GLAND-.021),C(STRUT_GLAND+.028),.155,colors.guide,.21);
 cyl(C(STRUT_GLAND+.023),C(STRUT_GLAND+.057),.089,colors.dark,.19);
 cyl(C(q),C(len-.022),.052,colors.metal,.49);
 cyl(C(len-.067),C(len-.026),.075,colors.dark,.19);
 if(state.cutaway){
  axial(C(STRUT_CAP),C(STRUT_GLAND-.010),STRUT_WALL,wallWindow,colors.sleeve,eye,.25);
  axial(C(STRUT_CAP+.008),C(q-STRUT_PISTON_HALF-.001),STRUT_BORE,capWindow,cr,eye,0,1);
  axial(C(q+STRUT_PISTON_HALF+.001),C(STRUT_GLAND-.016),STRUT_BORE,rodWindow,br,eye,0,1);
  cyl(C(q-.012),C(q+.012),STRUT_BORE*.99,colors.guide,.24);
 }else cyl(C(STRUT_CAP),C(STRUT_GLAND-.010),STRUT_WALL,colors.sleeve,.29);
 for(const at of [STRUT_CAP+.055,STRUT_GLAND-.066]){
  const e=unit(cross([0,0,1],axis)),mid=C(at);
  cyl(path(mid,e,.126),path(mid,e,.163),.022,colors.dark,.19);
  cyl(path(mid,e,.157),path(mid,e,.175),.019,colors.guide,.23);
 }

 if(state.cutaway){
  // Pressure-independent glass in the transparent pass. The oil remains within the original barrel envelope.
  gl.depthMask(false);
  cyl(onSteerAxis(STEER_BORE_START),onSteerAxis(STEER_BORE_END),STEER_SHELL,[.59,.73,.80],0,clearCylinder,.24,2);
  gl.depthMask(true);
 }
 const mid=C(.365), steerNote=onSteerAxis(.33);
 labels([.506,2.210+b,.202],mid,steerNote,[false,tyreOccludes(eye,mid,P,d),tyreOccludes(eye,steerNote,P,d)]);
 over={angle:state.steer,travel:state.travel,wheelPivot:kpin,wheelCenter:tyreCenter,rodLower:joint,pistonY:P.piston[1],barrelCenter:C((STRUT_CAP+STRUT_GLAND)*.5),tieRodStart:rack,tieRodEnd:armTip,width:w,height:h,
   arm:{innerPins,outerPin:lower,linkLengthsM:innerPins.map(x=>Math.hypot(...sub(x,lower))),pivotRadiusM:ARM_RADIUS,swingRad:P.swing,lateralShiftM:dx},
   strut:{topPin:top,lowerPin:joint,piston:P.piston,gland:P.gland,axis,lengthM:len,insertedM:STRUT_GLAND-q,exposedM:len-STRUT_GLAND,capLengthM:q-STRUT_PISTON_HALF-STRUT_CAP,rodLengthM:STRUT_GLAND-q-STRUT_PISTON_HALF},
   steeringCylinder:{chassisPin:rack,armPin:armTip,rodEnd:armTip,axis:steerAxis,gland,piston:steerPiston,lengthM:steerLength,strokeMM:(steerLength-STEER_NEUTRAL)*1000,rodExposedM:steerLength-STEER_BARREL,insertedM:STEER_BARREL+STEER_ROD-steerLength,barrelLengthM:STEER_BARREL,pressure:steerPressure,
    oil:{visible:state.cutaway,mode:'demonstration',boreRadiusM:STEER_BORE,barrelRadiusM:STEER_SHELL,axialRanges:steerRanges,
     pistonRange:[s-STEER_PISTON_HALF,s+STEER_PISTON_HALF],innerRadiiM:[0,STEER_SHAFT+.00030]}},
   roadDistance:distance,roadProfileAtStationMM:elevation(distance)*1000,contactRoadDeltaMM:(c.roadAt-ROAD_LEVEL)*1000,roadContactWorld:[c.contactX+dx,c.roadAt,c.contactZ],
   contactGapMM:(y+c.vertexY-c.roadAt)*1000,wheelSpinRadians:c.spin,chassisShiftMM:b*1000,strokeDeltaMM:(len-STRUT_NEUTRAL)*1000,strokeLengthM:len,platformTopY:BENCH_TOP+b,platformErrorMM:b*1000,pressure,oil:{visible:state.cutaway,outerRadiusM:STRUT_BORE,rodInnerRadiusM:STRUT_BORE*.436,bodyRadiusM:STRUT_WALL}};
 controls();
}
let marks=true;
const names=['tagTop','tagStrut','tagSteer'], lines=Array.from($('leaders').children);
function labels(a,b,c,hidden){
 const p=[a,b,c];
 const w=canvas.clientWidth,h=canvas.clientHeight,small=w<620;
 const pts=p.slice(0,3).map(v=>{const a=point(projection,v);return [(a[0]/a[3]+1)*.5*w,(1-a[1]/a[3])*.5*h,a[3]]});
 const boxes=[];
 names.forEach((id,i)=>{
  const label=$(id),g=lines[i],[x,y,front]=pts[i];
  const hide=()=>{label.hidden=true;g.style.display='none'};
  if(!marks||hidden[i]||x<8||x>w-8||y<15||y>h-20||front<0){hide();return}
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
$('neutral').onclick=()=>{stop();state.road=0;state.steer=0;state.phase=0;state.pan=[0,0,0];controls();dirty=true;};
$('road').oninput=e=>{const value=+e.target.value;stop();state.road=value;controls();dirty=true;};
$('steer').oninput=e=>{state.steer=+e.target.value;state.autoSteer=false;$('autoSteer').checked=false;controls();dirty=true;};
$('autoSteer').onchange=e=>{state.autoSteer=e.target.checked;dirty=true;};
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
 state.scale=clamp(state.scale*(e.key==='-'?1.12:['+','='].includes(e.key)?.9:1),cameraScale.min,cameraScale.max);
 dirty=true;
});
function setcam(id,y,p){[$('cam3d'),$('camFront'),$('camSide'),$('camSteer')].forEach(b=>b.setAttribute('aria-pressed',String(b.id===id)));state.yaw=y;state.pitch=p;state.scale=1;state.pan=[0,0,0];dirty=true;}
$('cam3d').onclick=()=>setcam('cam3d',-.69,.345);$('camFront').onclick=()=>setcam('camFront',.02,.095);$('camSide').onclick=()=>setcam('camSide',-Math.PI/2,.11);$('camSteer').onclick=()=>setcam('camSteer',.66,.255);
const stopDrag=e=>{if(drag?.id===e.pointerId){drag=null;canvas.style.removeProperty('cursor');}};
canvas.addEventListener('pointerdown',e=>{
 if(drag||(e.button!==0&&e.button!==1))return;
 const middle=e.button===1;if(middle){e.preventDefault();canvas.style.cursor='move';}
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,mode:middle?'pan':'orbit',mask:middle?4:1};
 canvas.setPointerCapture(e.pointerId);
});
for(const k of ['mousedown','auxclick'])canvas.addEventListener(k,e=>{if(e.button===1)e.preventDefault();});
canvas.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(e.pointerType==='mouse'&&!(e.buttons&drag.mask)){stopDrag(e);return;}
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!dx&&!dy)return;
 drag.x=e.clientX;drag.y=e.clientY;clearPreset();
 if(drag.mode==='pan'){
  if(!panBasis)return;
  const {right,up,step}=panBasis,q=add(state.pan,mult(add(mult(right,-dx),mult(up,dy)),step));
  state.pan=mult(q,Math.min(1,6/(Math.hypot(...q)||1)));
 }else{state.yaw-=dx*.007;state.pitch=clamp(state.pitch+dy*.007,-.08,1.42);}
 dirty=true;
});
for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,stopDrag);
canvas.addEventListener('wheel',e=>{e.preventDefault();state.scale=clamp(state.scale*Math.exp(e.deltaY*.00075),cameraScale.min,cameraScale.max);dirty=true;},{passive:false});
new ResizeObserver(()=>dirty=true).observe(scene);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('message',e=>{if(e.source===window.parent&&e.data?.type==='corner:pause')stop();});
window.cornerPressureDebug=(cap,rod)=>classifyPressures({cap,rod});
window.cornerPressureAtDebug=(distance,angle=routeSteer(distance),auto=true,hold=true)=>{const p=demoPressures(distance,deg(angle),auto,hold).strut;return {...classifyPressures(p),strokeSpeedMMps:p.velocity};};
window.cornerPoseDebug=(distance,steer,hold=true)=>poseAt(distance,deg(steer),hold);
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