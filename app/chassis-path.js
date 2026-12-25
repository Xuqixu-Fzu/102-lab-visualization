(() => {
'use strict';
// Display-only six-axle steering path. Coordinates are metres, +X right, +Z forward.
const START=-8.5,RATE=2.15,DURATION=60,END=START+RATE*DURATION;
const run=Object.freeze({start:START,end:END,rate:RATE,duration:DURATION});
const STEP=.025, N=Math.round((END-START)/STEP);
const AXLES=[5.25,3.15,1.05,-1.05,-3.15,-5.25], TRACK=1.5;
// Three connected, asymptotically tangent bends. The first is the original
// road; the subsequent counter-turns keep the route advancing down-valley.
const bends=Object.freeze([
 {entry:-4,arc:2,exit:17,end:23,k:.042},
 {entry:33,arc:39,exit:60,end:66,k:-.031},
 {entry:79,arc:85,exit:106,end:112,k:.031}
].map(b=>Object.freeze({...b,lenIn:b.arc-b.entry,lenOut:b.end-b.exit})));
const ENTRY=bends[0].entry;
function bendCurvature(s,b){
 if(s<=b.entry||s>=b.end)return 0;
 if(s<b.arc)return .5*b.k*(1-Math.cos(Math.PI*(s-b.entry)/b.lenIn));
 if(s<=b.exit)return b.k;
 return .5*b.k*(1+Math.cos(Math.PI*(s-b.exit)/b.lenOut));
}
function bendHeading(s,b){
 if(s<=b.entry)return 0;
 const enter=b.k*b.lenIn/2,exit=enter+b.k*(b.exit-b.arc);
 if(s<b.arc){const d=s-b.entry;return .5*b.k*(d-b.lenIn/Math.PI*Math.sin(Math.PI*d/b.lenIn))}
 if(s<=b.exit)return enter+b.k*(s-b.arc);
 if(s<b.end){const d=s-b.exit;return exit+.5*b.k*(d+b.lenOut/Math.PI*Math.sin(Math.PI*d/b.lenOut))}
 return exit+b.k*b.lenOut/2;
}
function curvature(s){let k=0;for(const b of bends)k+=bendCurvature(s,b);return k}
function heading(s){let h=0;for(const b of bends)h+=bendHeading(s,b);return h}
const endAngle=heading(END);
const xs=new Float64Array(N+1), zs=new Float64Array(N+1);
zs[0]=START;
for(let i=1;i<=N;i++){
 const s=START+(i-1)*STEP,a=heading(s),b=heading(s+STEP*.5),c=heading(s+STEP);
 xs[i]=xs[i-1]+STEP*(Math.sin(a)+4*Math.sin(b)+Math.sin(c))/6;
 zs[i]=zs[i-1]+STEP*(Math.cos(a)+4*Math.cos(b)+Math.cos(c))/6;
}
// Cubic Hermite interpolation preserves the tangent of the sample endpoints.
function interpolate(a,b,da,db,q){const q2=q*q,q3=q2*q;return (2*q3-3*q2+1)*a+(q3-2*q2+q)*STEP*da+(-2*q3+3*q2)*b+(q3-q2)*STEP*db;}
function pose(s){
 if(s<=ENTRY)return {x:0,z:s,heading:0,curvature:0};
 if(s>=END){const d=s-END;return {x:xs[N]+d*Math.sin(endAngle),z:zs[N]+d*Math.cos(endAngle),heading:endAngle,curvature:0};}
 const q=(s-START)/STEP,i=Math.min(N-1,Math.floor(q)),f=Math.min(1,q-i),a=heading(START+i*STEP),b=heading(START+(i+1)*STEP);
 return {x:interpolate(xs[i],xs[i+1],Math.sin(a),Math.sin(b),f),z:interpolate(zs[i],zs[i+1],Math.cos(a),Math.cos(b),f),heading:heading(s),curvature:curvature(s)};
}
function localToWorld(p,x,z){
 const c=Math.cos(p.heading),s=Math.sin(p.heading);
 return [p.x+c*x+s*z,p.z-s*x+c*z];
}
function point(u,s){return localToWorld(pose(s),u,0);}
// Distance in the wheel plane of a nominal contact centre; no tire slip or force estimated.
const rolls=new Map(), wheelKey=(x,z)=>x+':'+z, speedRatio=(kap,x,z)=>Math.hypot(1-kap*x,kap*z);
function makeRollTable(x,z){
 const a=new Float64Array(N+1);a[0]=START;
 for(let i=1;i<=N;i++){
  const s=START+(i-1)*STEP;
  a[i]=a[i-1]+STEP*(speedRatio(curvature(s),x,z)+4*speedRatio(curvature(s+STEP*.5),x,z)+speedRatio(curvature(s+STEP),x,z))/6;
 }
 return a;
}
for(const z of AXLES)for(const x of [-TRACK,TRACK])rolls.set(wheelKey(x,z),makeRollTable(x,z));
function roll(s,x,z){
 if(s<=ENTRY)return s;
 const key=wheelKey(x,z);
 let a=rolls.get(key);
 // Only the twelve nominal corner tables are retained. Other callers are supported without growing the cache.
 if(!a)a=makeRollTable(x,z);
 if(s>=END)return a[N]+s-END;
 const q=(s-START)/STEP,i=Math.min(N-1,Math.floor(q)),f=Math.min(1,q-i);
 const s0=START+i*STEP;
 return interpolate(a[i],a[i+1],speedRatio(curvature(s0),x,z),speedRatio(curvature(s0+STEP),x,z),f);
}
// Terrain rendering uses the same curvilinear vertices and triangle ordering.
const surfaces=new WeakMap();
function makeSurface(road,terrain,roadHeight){
 const {x0,x1,z0,z1,nx,nz}=terrain, width=nx+1,n=width*(nz+1);
 const xx=new Float64Array(n),zz=new Float64Array(n),hh=new Float64Array(n);
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let j=0;j<=nz;j++){
  const s=z0+(z1-z0)*j/nz,p=pose(s),c=Math.cos(p.heading),sn=Math.sin(p.heading);
  for(let i=0;i<=nx;i++){
   const u=x0+(x1-x0)*i/nx,q=j*width+i,x=p.x+u*c,z=p.z-u*sn;
   xx[q]=x;zz[q]=z;hh[q]=roadHeight(road,u,s);
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  }
 }
 const cell=.48,cols=Math.floor((maxX-minX)/cell)+1,rows=Math.floor((maxZ-minZ)/cell)+1;
 const buckets=Array.from({length:cols*rows},()=>[]);
 const faces=new Float64Array(nx*nz*2*9);
 function add(t,a,b,c){
  const o=t*9,ax=xx[a],az=zz[a],bx=xx[b],bz=zz[b],cx=xx[c],cz=zz[c];
  const div=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
  faces[o]=ax;faces[o+1]=az;faces[o+2]=hh[a];faces[o+3]=(cz-az)/div;faces[o+4]=-(cx-ax)/div;
  faces[o+5]=-(bz-az)/div;faces[o+6]=(bx-ax)/div;faces[o+7]=hh[b]-hh[a];faces[o+8]=hh[c]-hh[a];
  const loX=Math.floor((Math.min(ax,bx,cx)-minX)/cell),hiX=Math.floor((Math.max(ax,bx,cx)-minX)/cell);
  const loZ=Math.floor((Math.min(az,bz,cz)-minZ)/cell),hiZ=Math.floor((Math.max(az,bz,cz)-minZ)/cell);
  for(let j=loZ;j<=hiZ;j++)for(let i=loX;i<=hiX;i++)buckets[j*cols+i].push(o);
 }
 let t=0;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const q=j*width+i;
  add(t++,q,q+width,q+1);
  add(t++,q+1,q+width,q+width+1);
 }
 let last=-1;
 const eps=1e-10;
 const value=(o,x,z)=>{
  const dx=x-faces[o],dz=z-faces[o+1],u=faces[o+3]*dx+faces[o+4]*dz;
  if(u < -eps||u > 1+eps)return NaN;
  const v=faces[o+5]*dx+faces[o+6]*dz;
  return v< -eps||u+v>1+eps?NaN:faces[o+2]+u*faces[o+7]+v*faces[o+8];
 };
 return (x,z)=>{
  if(last!==-1){const h=value(last,x,z);if(!Number.isNaN(h))return h;}
  const i=Math.floor((x-minX)/cell),j=Math.floor((z-minZ)/cell);
  if(i<0||i>=cols||j<0||j>=rows)return 0;
  const ids=buckets[j*cols+i];
  if(!ids)return 0;
  for(let k=0;k<ids.length;k++){
   const h=value(ids[k],x,z);
   if(!Number.isNaN(h)){last=ids[k];return h;}
  }
  // Outside the meshed road (the wheel tracks stay well inside the strip).
  return 0;
 };
}
function surface(road,terrain,roadHeight){
 let functions=surfaces.get(terrain);
 if(!functions){functions=new WeakMap();surfaces.set(terrain,functions);}
 let roads=functions.get(roadHeight);
 if(!roads){roads=new Map();functions.set(roadHeight,roads);}
 if(!roads.has(road))roads.set(road,makeSurface(road,terrain,roadHeight));
 return roads.get(road);
}
window.ChassisPath=Object.freeze({run,bends,pose,point,localToWorld,roll,surface});
})();