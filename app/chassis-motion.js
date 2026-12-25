(() => {
'use strict';
const AXLES=Object.freeze([5.25,3.15,1.05,-1.05,-3.15,-5.25]),TRACK=1.50,R=.71985,START=-8.5,END=25,RATE=2.15,FRAME_Y=1.59;
const TERRAIN=Object.freeze({x0:-5.5,x1:5.5,z0:-16,z1:45,nx:72,nz:240});
const TIRE_PROFILE=Object.freeze([[.41,-.206],[.55,-.206],[.635,-.194],[.682,-.169],[.712,-.112],[R,-.069],[R,.069],[.712,.112],[.682,.169],[.635,.194],[.55,.206],[.41,.206],[.41,-.206]].map(Object.freeze));
const TIRE_SEGMENTS=64, CONTACT_GAP=.0008;
const PIN_X=TRACK-.304566-.740, PIN_Y=.687+(R-.835)-FRAME_Y, PIN_Z_A=-.190,PIN_Z_B=.240,ARM_OUT_Z=.011;
const ARM_R=Math.hypot(.640,-.087), NEUTRAL_SWING=Math.atan2(-.087,.640), SWING_MIN=-.94,SWING_MAX=.72;
const STRUT_UP=[TRACK-.304566-.157,2.175+(R-.835)-FRAME_Y,.064], STRUT_DOWN=[-.157,.255,.059];
const STRUT_GLAND=.788, STRUT_ROD=.615, STEER_GLAND=.580, STEER_ROD=.670;
// Offsets on the stationary barrels, beyond the entire swept piston thickness on both sides.
const STRUT_PORTS=Object.freeze([.134,.736]),STEER_PORTS=Object.freeze([.105,.505]),PISTON_HALF=.014;
const STEER_BASE=[TRACK-.304566-.995,1.025+(R-.835)-FRAME_Y,.630], STEER_TIP=[-.062,.105,.380];
const roads=Object.freeze({
 speedbump:{name:'全宽减速带',note:'同一根减速带。两侧轮胎接地姿态一致，六轴按轴距逐个经过。',markers:[{z:5.5,x:0,w:3.65}]},
 leftdip:{name:'左侧下陷',note:'只改变左轮迹。查看左轮落入凹段时，轮端和悬架的铰接动作。',markers:[{z:5.7,x:-1.5,w:1.3}]},
 mixed:{name:'交错起伏',note:'左凸、右陷，再接全宽缓坡；两条轮迹与六轴各自采样同一条连续路。',markers:[{z:3.2,x:-1.5,w:1.25},{z:6.8,x:1.5,w:1.25},{z:10.6,x:0,w:3.65}]}
});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function pulse(z,c,w){const r=(z-c)/w;return Math.abs(r)>=1?0:.5+.5*Math.cos(Math.PI*r);}
function track(x,x0){return pulse(x,x0,1.37);}
// The analytic definition supplies triangle vertices. Terrain and support share meshHeight().
function roadHeight(road,x,z){
 if(road==='leftdip')return -.22*track(x,-TRACK)*pulse(z,5.7,2.55);
 if(road==='mixed')return .23*track(x,-TRACK)*pulse(z,3.2,1.65)-.205*track(x,TRACK)*pulse(z,6.8,2.18)+.155*pulse(z,10.6,2.5);
 return .285*pulse(z,5.5,1.76);
}
// Design road profile, common to terrain triangles and wheel support. The two
// mountain routes have identical local relief; only the baseline grade changes.
const GRADE=Object.freeze({rise:1.8,start:-5,end:20});
function gradeHeight(s,mode='up'){
 if(mode==='flat')return 0;
 const u=clamp((s-GRADE.start)/(GRADE.end-GRADE.start),0,1), f=u*u*(3-2*u);
 return GRADE.rise*(mode==='down'?1-f:f);
}
function gradeSlope(s,mode='up'){
 if(mode==='flat')return 0;
 const u=clamp((s-GRADE.start)/(GRADE.end-GRADE.start),0,1);
 return (mode==='down'?-1:1)*GRADE.rise*6*u*(1-u)/(GRADE.end-GRADE.start);
}
const gradeOnly=Object.freeze({flat:()=>0,up:(_road,_x,s)=>gradeHeight(s,'up'),down:(_road,_x,s)=>gradeHeight(s,'down')});
const roadFunctions=Object.freeze({flat:roadHeight,
 up:(road,x,s)=>roadHeight(road,x,s)+gradeHeight(s,'up'),
 down:(road,x,s)=>roadHeight(road,x,s)+gradeHeight(s,'down')});
const roadFunction=mode=>roadFunctions[mode]||roadHeight;
const terrainData=new Map();
function grid(road){
 if(!terrainData.has(road)){
  const {x0,x1,z0,z1,nx,nz}=TERRAIN, heights=new Float64Array((nx+1)*(nz+1));
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++) heights[j*(nx+1)+i]=roadHeight(road,x0+(x1-x0)*i/nx,z0+(z1-z0)*j/nz);
  terrainData.set(road,heights);
 }
 return terrainData.get(road);
}
function makeMeshHeight(road){
 const {x0,x1,z0,z1,nx,nz}=TERRAIN,a=grid(road),fx=nx/(x1-x0),fz=nz/(z1-z0);
 return (x,z)=>{
  const u=(x-x0)*fx,v=(z-z0)*fz;
  if(u<0||u>nx||v<0||v>nz)return roadHeight(road,x,z);
  const i=Math.min(Math.floor(u),nx-1),j=Math.min(Math.floor(v),nz-1),f=u-i,g=v-j,q=j*(nx+1)+i;
  const h00=a[q],h10=a[q+1],h01=a[q+nx+1],h11=a[q+nx+2];
  return f+g<=1?h00+(h10-h00)*f+(h01-h00)*g:h11+(h01-h11)*(1-f)+(h10-h11)*(1-g);
 };
}
const heights=Object.freeze(Object.fromEntries(Object.keys(roads).map(road=>[road,makeMeshHeight(road)])));
const meshHeight=(road,x,z)=>(heights[road]||heights.speedbump)(x,z);
const RINGS=TIRE_PROFILE.filter(([r])=>r>=.68).concat([[R,0],[.6995,-.141],[.6995,.141]]);
function tyreSamples(spin,yaw){
 const points=[],cs=Math.cos(yaw),ss=Math.sin(yaw), sa=Math.sin(spin),ca=Math.cos(spin);
 for(let i=0;i<2*TIRE_SEGMENTS;i++){
  const a=i*Math.PI/TIRE_SEGMENTS,u=Math.sin(a),v=Math.cos(a);
  const yn=-(u*ca+v*sa),zn=v*ca-u*sa;
  if(yn>-.72)continue;
  const avg=(i%2===1)?Math.cos(Math.PI/TIRE_SEGMENTS):1;
  for(const [r,x] of RINGS){
   const z=zn*r*avg;
   points.push([cs*x+ss*z,yn*r*avg,cs*z-ss*x]);
  }
 }
 return points;
}
function tyreGround(sample,h,x,z,struct=false){
 let max=-Infinity, sampleI=0;
 for(let i=0;i<sample.length;i++){
  const p=sample[i],v=h(x+p[0],z+p[2])-p[1];
  if(v>max){max=v;sampleI=i;}
 }
 if(!struct)return max;
 const a=sample[sampleI];
 return {requiredY:max,contactX:x+a[0],contactZ:z+a[2],profileY:a[1],height:h(x+a[0],z+a[2])};
}
function support(road,x,z){return supportOn(heights[road]||heights.speedbump,x,z);}
function supportOn(h,x,z){
 let best=h(x,z)+R;
 for(let i=-9;i<=9;i++){
  const d=i*.0575;
  const crown=Math.sqrt(R*R-d*d);
  best=Math.max(best,h(x,z+d)+crown,h(x-.073,z+d)+crown,h(x+.073,z+d)+crown);
 }
 return best;
}
function transform(p,heave,pitch,roll){
 const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 const y=p[0]*sr+p[1]*cr;
 return [p[0]*cr-p[1]*sr,FRAME_Y+heave+cp*y+sp*p[2],cp*p[2]-sp*y];
}
function wheelOffset(side,yaw,x,y,z){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [c*side*x+s*z,y,c*z-s*side*x];
}
function atTheta(axle,side,theta,heave,pitch,roll,yaw){
 const z=AXLES[axle],outer=transform([side*(PIN_X+ARM_R*Math.cos(theta)),PIN_Y+ARM_R*Math.sin(theta),z+ARM_OUT_Z],heave,pitch,roll);
 const king=[outer[0]+side*.100,outer[1]+.235,outer[2]-.006];
 const shift=wheelOffset(side,yaw,.304566,0,-.005);
 return {outer,king,hub:king.map((x,i)=>x+shift[i])};
}
function actuator(a,b,gland,rod,ports){
 const length=distance(a,b),axis=b.map((x,i)=>(x-a[i])/length);
 const at=t=>a.map((x,i)=>x+axis[i]*t),pistonDepth=length-rod;
 const bores=ports.map(at);
 const portMargin=Math.min(pistonDepth-PISTON_HALF-ports[0],ports[1]-pistonDepth-PISTON_HALF);
 return {base:a,eye:b,gland:at(gland),piston:at(pistonDepth),axis,length,barrel:gland,rod,exposed:length-gland,bores,pistonDepth,ports,portMargin};
}
const neutralStrut=2.175-.835-.255;
function getCorner(road,dist,i,side,heave,pitch,roll,yaw,spin,samples,surface=null){
 const h=surface||(heights[road]||heights.speedbump),z=AXLES[i],origin=surface?0:dist;
 const shape=samples;
 const error=(theta)=>{
  const p=atTheta(i,side,theta,heave,pitch,roll,yaw);
  return p.hub[1]-tyreGround(shape,h,p.hub[0],origin+p.hub[2])-CONTACT_GAP;
 };
 let lo=SWING_MIN,hi=SWING_MAX, eLo=error(lo),eHi=error(hi),limited=false;
 if(eLo>0||eHi<0){limited=true;lo=hi=eLo>0?lo:hi;}
 else if(surface){
  // Bracketed secant updates converge quickly on the shallow road grades; keep a bounded fallback.
  for(let k=0;k<16;k++){
   const span=hi-lo,guess=lo-eLo*span/(eHi-eLo);
   const a=k%4===3?(lo+hi)*.5:clamp(guess,lo+span*.045,hi-span*.045),ea=error(a);
   if(Math.abs(ea)<.000018){lo=hi=a;break;}
   if(ea>0){hi=a;eHi=ea;}else{lo=a;eLo=ea;}
  }
 }else for(let k=0;k<15;k++){
  const a=(lo+hi)*.5;
  if(error(a)>0)hi=a;else lo=a;
 }
 const swing=(lo+hi)*.5,p=atTheta(i,side,swing,heave,pitch,roll,yaw);
 const {outer,king,hub}=p, groundInfo=tyreGround(shape,h,hub[0],origin+hub[2],true);
 const inner=[PIN_Z_A,PIN_Z_B].map(d=>transform([side*PIN_X,PIN_Y,z+d],heave,pitch,roll));
 const upper=transform([side*STRUT_UP[0],STRUT_UP[1],z+STRUT_UP[2]],heave,pitch,roll);
 const lower=[king[0]+side*STRUT_DOWN[0],king[1]+STRUT_DOWN[1],king[2]+STRUT_DOWN[2]];
 const rack=transform([side*STEER_BASE[0],STEER_BASE[1],z+STEER_BASE[2]],heave,pitch,roll);
 const tip=wheelOffset(side,yaw,...STEER_TIP).map((x,n)=>x+king[n]);
 const strut=actuator(upper,lower,STRUT_GLAND,STRUT_ROD,STRUT_PORTS), steer=actuator(rack,tip,STEER_GLAND,STEER_ROD,STEER_PORTS);
 // Load goes through the unsprung carrier, not through its yawing spindle or the wheel.
 const carrierLow=[king[0],king[1]-.235,king[2]],carrierHigh=[king[0],king[1]+.259,king[2]];
 const forkRoot=[king[0],king[1]+.217,king[2]+.009],forkFront=[lower[0],lower[1],lower[2]+.084],forkBack=[lower[0],lower[1],lower[2]-.084];
 const mount={carrierLow,carrierHigh,forkRoot,forkFront,forkBack};
 return {axle:i+1,side:side<0?'L':'R',x:hub[0],offset:z,z:dist+hub[2],ground:h(hub[0],origin+hub[2]),hubY:hub[1],upperY:upper[1],
  groundGap:hub[1]-groundInfo.requiredY,contact:groundInfo,limited,stroke:strut.length,comp:neutralStrut-strut.length,spin,yaw,swing,hub,king,outer,inner,armLengths:inner.map(a=>distance(a,outer)),strut,steer,mount};
}
// Arc length of the nominal wheel path on the mountain grade. Retain the
// existing planar roll tables for flat roads. Up/down mirror the same length.
const gradeRollTables=new Map(),ROLL_STEP=.05,ROLL_N=Math.round((END-START)/ROLL_STEP);
function gradeRoll(track,s,x,z){
 const key=x+':'+z;
 let values=gradeRollTables.get(key);
 if(!values){
  values=new Float64Array(ROLL_N+1);values[0]=START;
  const grade=track.surface('grade',TERRAIN,gradeOnly.up);
  let q=track.pose(START),w=track.localToWorld(q,x,z),h=grade(...w),prev=track.roll(START,x,z);
  for(let j=1;j<=ROLL_N;j++){
   const d=START+j*ROLL_STEP,pose=track.pose(d),pt=track.localToWorld(pose,x,z),y=grade(...pt),r=track.roll(d,x,z);
   values[j]=values[j-1]+Math.hypot(r-prev,y-h);h=y;prev=r;
  }
  gradeRollTables.set(key,values);
 }
 const u=clamp((s-START)/ROLL_STEP,0,ROLL_N),i=Math.min(ROLL_N-1,Math.floor(u));
 return values[i]+(u-i)*(values[i+1]-values[i]);
}
function frame(road,dist,options={}){
 const track=options.bend?window.ChassisPath:null,route=track?track.pose(dist):null;
 const gradeMode=route&&(options.grade==='up'||options.grade==='down')?options.grade:'flat';
 let surface=null,gradeSurface=null;
 if(route){
  const height=track.surface(road,TERRAIN,roadFunction(gradeMode)),c=Math.cos(route.heading),s=Math.sin(route.heading);
  const world=(x,z)=>[route.x+c*x+s*z,route.z-s*x+c*z];
  surface=(x,z)=>height(...world(x,z));
  if(gradeMode!=='flat'){
   const baseline=track.surface('grade',TERRAIN,gradeOnly[gradeMode]);
   gradeSurface=(x,z)=>baseline(...world(x,z));
  }
 }
 const lookup=surface||(heights[road]||heights.speedbump),base=surface?0:dist;
 let m=0,p=0,r=0,zz=0,xx=0,active=0,gm=0,gp=0,gr=0;
 const weighted=(h,x,z)=>(supportOn(h,x,z-.12)*.50+supportOn(h,x,z-.54)*.32+supportOn(h,x,z-1.12)*.18)-R;
 for(const offset of AXLES)for(const x of [-TRACK,TRACK]){
  const z=base+offset;
  // Track the graded chassis plane without attenuating absolute altitude.
  // Only the local bump/dip retains the original suspension presentation.
  const gh=gradeSurface?gradeSurface(x,z):0;
  const h=weighted(lookup,x,z)-(gradeSurface?weighted(gradeSurface,x,z):0);
  gm+=gh;gp+=gh*offset;gr+=gh*x;
  m+=h;p+=h*offset;r+=h*x;zz+=offset*offset;xx+=x*x;
 }
 const heave=gm/12+m/12*.58,pitch=Math.atan(gp/zz+p/zz*.69),roll=Math.atan(gr/xx+r/xx*.72),corners=[];
 const spin=dist/R,angle=clamp(Number(options.yaw)||0,-.30,.30);
 const neutralSample=tyreSamples(spin,0),steerSample=angle?tyreSamples(spin,angle):neutralSample;
 for(let i=0;i<AXLES.length;i++)for(const side of [-1,1]){
  let c;
  const manual=i+1===options.axle&&(angle!==0||options.steerTest);
  if(!route){
   c=getCorner(road,dist,i,side,heave,pitch,roll,manual?angle:0,spin,manual?steerSample:neutralSample);
  }else{
   const k=route.curvature,x=side*TRACK,z=AXLES[i];
   const phase=(gradeSurface?gradeRoll(track,dist,x,z):track.roll(dist,x,z))/R;
   const tangent=(u,v)=>Math.atan2(k*v,1-k*u);
   let yaw=manual?angle:tangent(x,z);
   c=getCorner(road,dist,i,side,heave,pitch,roll,yaw,phase,tyreSamples(phase,yaw),surface);
   if(!manual){
    const better=tangent(c.hub[0],c.hub[2]);
    if(Math.abs(better-yaw)>.00014){
     yaw=better;c=getCorner(road,dist,i,side,heave,pitch,roll,yaw,phase,tyreSamples(phase,yaw),surface);
    }
   }
   c.referenceYaw=tangent(c.hub[0],c.hub[2]);c.manualYaw=manual;
   c.rollPath=phase*R-START;
  }
  c.relief=c.ground-(gradeSurface?gradeSurface(c.hub[0],c.hub[2]):0);
  if(Math.abs(c.relief)>.038)active++;corners.push(c);
 }
 return {corners,heave,pitch,roll,active,route,roadOriginZ:base,gradeMode,gradeElevation:gradeHeight(dist,gradeMode),gradeSlope:gradeSlope(dist,gradeMode)};
}
window.ChassisMotion=Object.freeze({AXLES,TRACK,R,START,END,RATE,FRAME_Y,TERRAIN,TIRE_PROFILE,TIRE_SEGMENTS,CONTACT_GAP,ARM_R,NEUTRAL_SWING,STRUT_GLAND,STEER_GLAND,roads,clamp,roadHeight,roadFunction,gradeHeight,gradeSlope,GRADE,meshHeight,support,transform,frame,mix});
})();