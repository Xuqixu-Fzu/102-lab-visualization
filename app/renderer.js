(() => {
'use strict';
const rad=Math.PI/180, cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const nrm=a=>{const d=Math.hypot(...a);return a.map(x=>x/(d||1));};
const plus=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mult=(a,k)=>a.map(x=>x*k);
const rot=(v,t)=>[Math.cos(t)*v[0]-Math.sin(t)*v[1],Math.sin(t)*v[0]+Math.cos(t)*v[1]];
const around=(p,c,t)=>plus(c,rot(sub(p,c),t));
const axes=[[-.95,.08651],[.95,.08651]], bases=[[-.27499,-.14316],[.27501,-.14316]], wj=[[-.93221,-.20099],[.92369,-.20096]],
      tj=[[-.93247,-.30140],[.91976,-.30140]], tie0=mult(plus(...tj),.5);
const delta=(a,b)=>Math.atan2(b[1],b[0])-Math.atan2(a[1],a[0]);
const tr=(a=0,p=[0,0],s=[0,0])=>({a,p,s});
function pose(a,b){
 const r=[a*rad,b*rad], cj=wj.map((v,i)=>around(v,axes[i],r[i])), tj2=tj.map((v,i)=>around(v,axes[i],r[i]));
 const cs=cj.map((v,i)=>delta(sub(wj[i],bases[i]),sub(v,bases[i])));
 const ps=cj.map((v,i)=>sub(v,around(wj[i],bases[i],cs[i])));
 const ta=delta(sub(tj[1],tj[0]),sub(tj2[1],tj2[0])), ts=sub(mult(plus(...tj2),.5),tie0);
 const side=tj2.map((v,i)=>sub(v,around(tj[i],tie0,ta)));
 return {left:tr(r[0],axes[0]),right:tr(r[1],axes[1]),fixed:tr(),lBody:tr(cs[0],bases[0]),rBody:tr(cs[1],bases[1]),
 lPiston:tr(cs[0],bases[0],ps[0]),rPiston:tr(cs[1],bases[1],ps[1]),tie:tr(ta,tie0,ts),lTie:tr(ta,tie0,side[0]),rTie:tr(ta,tie0,side[1]),
 joints:[...cj,...tj2],strokes:cj.map((v,i)=>Math.hypot(...sub(v,bases[i]))-Math.hypot(...sub(wj[i],bases[i])))};
}

/* Circle centres recovered from the original barrel STL section vertices (metres).
   Piston faces are projected from the original rod STL along the corresponding bore axis.
   Geometry is a CAD-based view, not a measured stroke or a pressure-to-chamber calibration. */
const sections=[
 {g:'lBody',rod:'lPiston',from:[-.39317230,.01941215,-.15334694],to:[-.72195190,.01941215,-.18170121],faces:[.15430,.17930],bore:.036,shell:.045,rodR:[0,.020],signal:"assist"},
 {g:'rBody',rod:'rPiston',from:[ .39316115,.01941215,-.15347630],to:[ .72190970,.01941215,-.18219036],faces:[.14580,.17080],bore:.036,shell:.045,rodR:[0,.020],signal:"assist"},
 {g:'tie',rod:'lTie',from:[-.26500002,.02441215,-.30140138],to:[.26500002,.02441215,-.30140138],faces:[.255,.275],bore:.050,shell:.0625,rodR:[.032,.032],signal:"tie"}
];

const fullScale=55, ink=window.PressureInk, clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const cameraZoom=Object.freeze({min:.45,max:6});
const mapPair=ink.oilPair;
const pressureDisplay={
 max:fullScale,pair:mapPair,
 css:ink.css, label:r=>ink.labels[r],
 applyLegend(doc){
  ink.applyLegend(doc);
  ink.applyOilLegend(doc);
  doc.querySelectorAll('[data-pmax]').forEach(e=>{e.textContent=fullScale+' bar';});
 },
 roles(p){return {high:p.role==='high',low:p.role==='low',neutral:!['high','low'].includes(p.role)};},
 paint(el,p){
  el.dataset.role=p.role;el.style.setProperty('--chamber-ink',p.css);
  const role=el.querySelector('.pressureRole');if(role)role.textContent=p.label;
 },
 chips(el,names,values,visual){
  const states=mapPair(values[0],values[1],visual);
  if(!el.querySelector('.pChip')){
   for(let i=0;i<2;i++){
    const chip=el.ownerDocument.createElement('span'), dot=el.ownerDocument.createElement('i'), text=el.ownerDocument.createElement('b'), rank=el.ownerDocument.createElement('small');
    chip.className='pChip';dot.className='pDot';text.className='pChipValue';rank.className='pressureRole';
    const meter=el.ownerDocument.createElement('i');meter.className='pMeter';meter.setAttribute('aria-hidden','true');meter.append(el.ownerDocument.createElement('i'));
    chip.append(dot,text,rank,meter);el.append(chip);
   }
  }
  states.forEach((p,i)=>{
   const chip=el.children[i];this.paint(chip,p);
   chip.style.setProperty('--chamber-level',clamp(p.bar/fullScale,0,1)*100+'%');
   chip.querySelector('.pChipValue').textContent=names[i]+' '+(Number.isFinite(p.bar)?p.bar.toFixed(2)+' bar':'—');
  });
 }
};

function cutawayStates(p){return [...mapPair(p[0],p[1]),...mapPair(p[2],p[3])];}
function tieLengthDelta(a,b){const x=around(tj[0],axes[0],a*rad),y=around(tj[1],axes[1],b*rad);return Math.hypot(...sub(y,x))-Math.hypot(...sub(tj[1],tj[0]));}
const steel=[.49,.57,.62], neutralOil=[.76,.67,.49];
function steeringFrame(q,look=[0,1,0]){
 const axis=nrm(sub(q.to,q.from)),frontVector=sub(look,mult(axis,dot(look,axis)));
 const front=Math.hypot(...frontVector)>.0001?nrm(frontVector):[0,1,0];
 return {axis,origin:q.from,front,side:nrm(cross(axis,front)),length:Math.hypot(...sub(q.to,q.from))};
}
// REC vector order is sp1, sp2, sph1, sph2. Never permute the source vector itself.
const steeringPressureGroups=Object.freeze({
 assist:Object.freeze({indices:Object.freeze([1,0]),channels:Object.freeze(['sp2','sp1']),basis:'record-motion-inferred'}),
 tie:Object.freeze({indices:Object.freeze([2,3]),channels:Object.freeze(['sph1','sph2']),basis:'axial-projection'})
});
function steeringPressureGroup(key,p){
 const {indices,channels,basis}=steeringPressureGroups[key],values=indices.map(i=>p[i]);
 return {channels,values,basis};
}
function steeringProjection(q,p){
 // Assist A (sp2): left cap ↔ right rod. Assist B (sp1): left rod ↔ right cap.
 // A/B polarity is inferred from both recorded pressure pairs and CAD motion, not field port tracing.
 const {channels:names,values}=steeringPressureGroup(q.signal,p),samples=mapPair(...values);
 const order=q.g==='rBody'?[1,0]:[0,1];
 return order.map(i=>({...samples[i],channel:names[i],displaySide:i===0?'A':'B'}));
}
function filledBores(st,pressures=[]){
 return sections.map(q=>{
  const display=steeringProjection(q,pressures),source=display.map(x=>x.channel);
  const frame=steeringFrame(q),axis2=[frame.axis[0],frame.axis[2]], barrel=st[q.g],rod=st[q.rod];
  const d=rot(sub(rod.s,barrel.s),-barrel.a),shift=dot(axis2,d),nominalLo=q.faces[0]+shift,nominalHi=q.faces[1]+shift;
  const thickness=q.faces[1]-q.faces[0],lo=clamp(nominalLo,.003,frame.length-thickness-.003),hi=lo+thickness;
  const outer=q.bore-.00018,near=0,far=frame.length;
  const make=(start,end,shaft,i)=>{
   const inner=shaft?shaft+.00015:0,L=end-start,p=display[i],bar=Number.isFinite(p.bar)?p.bar:null,tint=bar===null?neutralOil:p.tint;
   return {start,end,inner,outer,shape:shaft?'annular':'full',volumeM3:Math.PI*(outer**2-inner**2)*L,
    displaySide:p.displaySide,channel:p.channel,bar,tint,css:ink.css(tint),role:p.role};
  };
  return {piece:q.g,frame,rodPiece:q.rod,boreRadius:q.bore,shellRadius:q.shell,piston:[lo,hi],nominalPiston:[nominalLo,nominalHi],modelStroke:shift,pistonClamped:lo!==nominalLo,
   chambers:[make(near,lo,q.rodR[0],0),make(hi,far,q.rodR[1],1)],colorReference:{mode:'probe-projection',source,order:q.signal==='assist'?'inboard-outboard':'model-left-right',circuitLayout:q.signal==='assist'?'cross-connected':'tie',basis:steeringPressureGroups[q.signal].basis},pressureMapped:false};
 });
}
function cutawaySections(a,b,pressures){return filledBores(pose(a,b),pressures);}
function coaxMesh(frame,lo,hi,outer,inner=0,caps=true){
 const {axis,origin,front,side}=frame,out=[],N=64;
 const normal=t=>plus(mult(front,Math.cos(t)),mult(side,Math.sin(t)));
 const at=(d,r,n)=>plus(plus(origin,mult(axis,d)),mult(n,r));
 const tri=(a,b,c,n,m,k)=>out.push(...a,...n,...b,...m,...c,...k);
 const quad=(a,b,c,d,n)=>{tri(a,b,c,n,n,n);tri(a,c,d,n,n,n);};
 for(let i=0;i<N;i++){
  const n=normal(2*Math.PI*i/N),m=normal(2*Math.PI*(i+1)/N),p=at(lo,outer,n),q=at(lo,outer,m),s=at(hi,outer,n),t=at(hi,outer,m);
  tri(p,q,t,n,m,m);tri(p,t,s,n,m,n);
  if(caps){
   const a=at(lo,inner,n),b=at(lo,inner,m),c=at(hi,inner,n),d=at(hi,inner,m);
   quad(p,q,b,a,mult(axis,-1));quad(s,t,d,c,axis);
   if(inner){const u=mult(n,-1),v=mult(m,-1);tri(a,d,b,u,v,v);tri(a,c,d,u,u,v);}
  }
 }
 return new Float32Array(out);
}
const palette={tire:[.113,.135,.155],hub:[.67,.71,.72],steel:[.64,.69,.71],rod:[.60,.68,.72],pressure:[.30,.44,.51],base:[.78,.75,.69],grid:[.23,.32,.37]};
// Original 90° heading relation with additional side clearance along the steering-axle direction.
const hall=Object.freeze({steer:[1.515,0,-.5725],susp:[-2.080,0,-3.430],steerYaw:Math.PI/2,suspYaw:0});
const stops=[[.26,.55,.79],[.33,.75,.64],[.90,.66,.35],[.92,.38,.20]];
function heat(z){const t=Math.max(0,Math.min(2.999999,z*3)),i=Math.floor(t);return stops[i].map((v,j)=>v+(stops[i+1][j]-v)*(t-i));}
function decode(b64){const s=atob(b64),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a.buffer;}

const suspensionStatic='suspension-motion', combinedScene='combined-rigs';
function makeVerticalTube(conf,lo,hi,radius) {
 const f=32,a=[];
 const point=(h,t)=>[conf.x+radius*Math.cos(t),h,conf.z+radius*Math.sin(t)];
 const capA=[conf.x,lo,conf.z],capB=[conf.x,hi,conf.z], down=[0,-1,0],up=[0,1,0];
 const n=t=>[Math.cos(t),0,Math.sin(t)];
 const tri=(v,w,x,p,q,r)=>a.push(...v,...p,...w,...q,...x,...r);
 for(let i=0;i<f;i++){
  const u=i*2*Math.PI/f,v=(i+1)*2*Math.PI/f, t0=point(lo,u),t1=point(lo,v),t2=point(hi,u),t3=point(hi,v);
  tri(t0,t1,t3,n(u),n(v),n(v));tri(t0,t3,t2,n(u),n(v),n(u));
  tri(capA,t0,t1,down,down,down);tri(capB,t3,t2,up,up,up);
 }
 return new Float32Array(a);
}


// Centers of the two pairs of CAD clevis eyes, in display metres.
// Five-cylinder layout = existing upper load cylinder + two side branches.
const dualSuspensionGeometry=Object.freeze({
 left:{lower:[-.365807347,1.046035,0],upper:[-.289037,1.689579,0],road:{x:-.365807347,z:0,lo:.336,hi:.865,divider:.616,radius:.074}},
 right:{lower:[.434192653,1.090440,-.001],upper:[.343645,1.689579,-.001],road:{x:.434192653,z:0,lo:.336,hi:.865,divider:.661,radius:.074}}
});
const dualUnused=new Set(['cyl-bottom-body','cyl-bottom-rod','cyl-mid-body','cyl-mid-rod']);
const triUnused=g=>/^cyl-(left|right)-/.test(g)||/^clevis-(left|right)-(upper|lower)$/.test(g);
const dualGuidePositions=[-.500807347,.569192653];
const dualTravelLimitMm=20, dualGuideBearingY=1.931579;
function fiveCylinderPose(f){
 // Common-mode demo input gives free slider travel with a smooth illustrative bound.
 // CAD guides and upper load barrel are fixed; the carriage starts at neutral, not mechanically locked.
 const inputs=['left','right'].map(k=>Number.isFinite(f[k]?.roadMm)?f[k].roadMm:0);
 const upperRelativeMm=dualTravelLimitMm*Math.tanh(.90*(inputs[0]+inputs[1])/(2*dualTravelLimitMm));
 const carrierY=upperRelativeMm*.001;
 const offsets={'cyl-top-body':0,'cyl-top-rod':carrierY,'carriage-upper':carrierY,
  'clevis-left-upper':carrierY,'clevis-right-upper':carrierY}, transforms={},branches={};
 for(const side of ['left','right']){
  const g=dualSuspensionGeometry[side], x=Number.isFinite(f[side]?.roadMm)?f[side].roadMm:0,y=x*.001;
  const mounted=[g.lower[0],g.lower[1]+y,g.lower[2]],upper=[g.upper[0],g.upper[1]+carrierY,g.upper[2]],zero=sub(g.upper,g.lower),line=sub(upper,mounted);
  const roll=Math.atan2(line[1],line[0])-Math.atan2(zero[1],zero[0]);
  const len=Math.hypot(...line),relativeMm=(len-Math.hypot(...zero))*1000;
  offsets['cyl-'+side+'-rod']=y;offsets['clevis-'+side+'-lower']=y;
  transforms['cyl-'+side+'-link-body']={roll,pivot:g.lower,y};
  transforms['cyl-'+side+'-link-rod']={roll,pivot:g.upper,y:carrierY};
  branches[side]={roadMm:x,lower:mounted,upper,axis:nrm(line),relativeMm,spanM:len,
   barrelPinWorld:mounted.slice(),rodPinWorld:upper.slice(),roadRodY:y,roadBodyY:0};
 }
 return {configuration:'five',offsets,transforms,branches,upperNeutralMm:0,upperRelativeMm,travelLimitMm:dualTravelLimitMm,loadingRodY:carrierY,loadingBodyY:0,carrierY,
  guideDatumY:dualGuideBearingY,guideFollowerY:dualGuideBearingY+carrierY,guideRailOffsetsY:[0,0],
  guideBoundsY:[dualGuideBearingY-dualTravelLimitMm*.001,dualGuideBearingY+dualTravelLimitMm*.001]};
}
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const vertical=[0,1,0];
function sectionDefs(cfg){
 const v=(key,id,cfg,inner)=>({key,id,lo:cfg.lo,hi:cfg.hi,radius:cfg.radius,inner,origin:[cfg.x,0,cfg.z],axis:vertical,fallback:cfg.divider});
 return [v('bottom','cyl-bottom',cfg.road,.052),v('mid','cyl-mid',cfg.mid,.056),...['left','right'].flatMap(side=>{
  const g=dualSuspensionGeometry[side],id='cyl-'+side;
  return [v(side+'Road',id,g.road,.052),{key:side+'Mid',id:id+'-link',origin:g.lower,axis:nrm(sub(g.upper,g.lower)),lo:.077,hi:.452,radius:.035,inner:.026,fallback:.24}];
 })];
}
// The existing imported CAD has isolated rods. Project each inboard end onto its own axis.
// This is the visible demonstration divider, not an assertion about the hidden physical piston crown.
function estimateDividers(parts,cfg){
 return Object.fromEntries(sectionDefs(cfg).map(c=>{
  let d=Infinity;
  for(const m of parts)if(m.g===c.id+'-rod'){
   const v=m.vertices;for(let i=0;i<v.length;i+=6){const t=(v[i]-c.origin[0])*c.axis[0]+(v[i+1]-c.origin[1])*c.axis[1]+(v[i+2]-c.origin[2])*c.axis[2];d=Math.min(d,t);}
  }
  return [c.key,Number.isFinite(d)?d:c.fallback];
 }));
}
function suspensionSections(cfg,f,dividers,m=suspensionPose(f)){
 const five=m.configuration==='five', list=sectionDefs(cfg).filter((_,i)=>five?i>=2:i<2);
 return list.map(c=>{
  const side=c.key.startsWith('left')?'left':'right', b=m.branches?.[side], mid=c.key==='mid'||c.key.endsWith('Mid');
  const d=dividers[c.key]??c.fallback, q=five?f[side]:f; let {origin,axis}=c, travel=0;
  if(five&&mid){origin=b.lower;axis=b.axis;travel=b.relativeMm*.001;}
  else if(five)travel=b.roadRodY;
  else if(mid){origin=plus(origin,[0,m.midBodyY,0]);travel=m.relativeMidMm*.001;}
  else travel=m.roadRodY;
  const split=clamp(d+travel,c.lo+.020,c.hi-.020), pair=mapPair(mid?q?.pA:q?.roadPA,mid?q?.pB:q?.roadPB,mid?q?.oil?.mid:q?.oil?.road);
  return {...c,group:c.id+'-body',origin,axis,split,splitNeutral:d,unclamped:d+travel,pair};
 });
}
// Render an annular rod-side chamber, with a view-facing cut so the rod and divider remain visible.
function chamberSlice(c,a,b,r,inner,eye){
 const start=c.axis===vertical?.66:.54,end=2*Math.PI-start,seg=28,out=[],w=sub(eye,mult(c.axis,dot(eye,c.axis))),
       e=Math.hypot(...w)>.0001?nrm(w):nrm(cross(c.axis,[0,0,1])), k=nrm(cross(c.axis,e)), neg=mult(c.axis,-1);
 const at=(d,r,n)=>plus(plus(c.origin,mult(c.axis,d)),mult(n,r));
 const normal=t=>plus(mult(e,Math.cos(t)),mult(k,Math.sin(t)));
 const tri=(p,q,s,n,o,u)=>out.push(...p,...n,...q,...o,...s,...u);
 const quad=(a,b,c,d,n)=>{tri(a,b,c,n,n,n);tri(a,c,d,n,n,n);};
 for(let i=0;i<seg;i++){
  const n=normal(start+(end-start)*i/seg),o=normal(start+(end-start)*(i+1)/seg);
  const p=at(a,r,n),q=at(a,r,o),s=at(b,r,n),t=at(b,r,o),x=at(a,inner,n),y=at(a,inner,o),z=at(b,inner,n),h=at(b,inner,o);
  tri(p,q,t,n,o,o);tri(p,t,s,n,o,n);quad(p,q,y,x,neg);quad(s,t,h,z,c.axis);
  if(inner>0){const N=mult(n,-1),O=mult(o,-1);tri(x,h,y,N,O,O);tri(x,z,h,N,N,O);}
  if(i===0)quad(p,s,z,x,mult(cross(c.axis,n),-1));
  if(i===seg-1)quad(q,t,h,y,cross(c.axis,o));
 }
 return new Float32Array(out);
}

/* One ideal kinematic demonstration, not suspension dynamics:
   road piston carries the middle barrel; the upper load interface and
   middle piston stay at their original CAD coordinates. */
function suspensionPose(f){
 if(f.configuration==='five')return fiveCylinderPose(f);
 const v=Number.isFinite(f.roadMm)?f.roadMm:0, y=v*.001;
 const offsets={'cyl-bottom-rod':y,'cyl-mid-body':y,'cyl-mid-rod':0,'cyl-top-body':0,'cyl-top-rod':0,'carriage-upper':0};
 return {offsets,roadBodyY:0,roadRodY:y,midBodyY:y,midRodY:0,loadingBodyY:0,loadingRodY:0,
  carrierY:0,relativeMidMm:-v,upperNeutralMm:0,roadTipY:1.123835206+y,midFootY:1.123835206+y,
  midTipY:1.769303083,upperFootY:1.769579411};
}

// Model fittings are anchored to the imported barrel only. Original CAD has no verified port/pipe registration.
function suspensionPortSeats(parts,cfg){
 const seats={},bodySets=Object.fromEntries(parts.filter(m=>m.g?.startsWith('cyl-')&&m.g.endsWith('-body')).map(m=>[m.g,m.vertices]));
 const front=[-.16,0,1];
 const load={key:'load',id:'cyl-top',origin:[.034192653,0,0],axis:vertical,lo:2.297,hi:2.839,radius:.081};
 const names={mid:'control',bottom:'road',leftMid:'controlLeft',rightMid:'controlRight',leftRoad:'roadLeft',rightRoad:'roadRight'};
 for(const c of [...sectionDefs(cfg),load]){
  const body=c.id+'-body',m=bodySets[body],n=nrm(sub(front,mult(c.axis,dot(front,c.axis))));
  const endMargin=c.id.endsWith('-link')?.034:.064,ends=[c.lo+endMargin,c.hi-endMargin];
  if(c.key==='load')ends.reverse(); // upper load cylinder has a downward-facing rod.
  seats[names[c.key]||'load']=ends.map(axial=>{
   const center=plus(c.origin,mult(c.axis,axial));let best=0;
   // Outer positive ray hit on the actual triangles gives a no-gap contact point.
   for(let i=0;m&&i<m.length;i+=18){
    const a=[m[i],m[i+1],m[i+2]],b=[m[i+6],m[i+7],m[i+8]],d=[m[i+12],m[i+13],m[i+14]];
    const u=sub(b,a),v=sub(d,a),h=cross(n,v),det=dot(u,h);
    if(Math.abs(det)<1e-10)continue;
    const w=sub(center,a),x=dot(w,h)/det;if(x<-.00001||x>1.00001)continue;
    const j=cross(w,u),y=dot(n,j)/det;if(y<-.00001||x+y>1.00001)continue;
    const t=dot(v,j)/det;if(t>best&&t<.17)best=t;
   }
   const radius=best||c.radius;
   return {seat:plus(center,mult(n,radius)),normal:n,body,axial,radius,meshHit:best>0};
  });
 }
 return seats;
}
function create(canvas,option={}){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL 尚不可用');
 function shader(type,src){const x=gl.createShader(type);gl.shaderSource(x,src);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x;}
 const prog=gl.createProgram();
 gl.attachShader(prog,shader(gl.VERTEX_SHADER,
 'attribute vec3 p,n; uniform vec3 right,up,eye,center,rigOffset; uniform vec2 sc,rot,pivot,shift,rigSpin,partRoll,partPivot; uniform float farD,shiftY,rigFlip; varying vec3 nor,local; void main(){local=p;vec2 xy=p.xy-partPivot; vec2 pxy=vec2(partRoll.x*xy.x-partRoll.y*xy.y,partRoll.y*xy.x+partRoll.x*xy.y)+partPivot;vec3 pp=vec3(pxy,p.z);vec2 nn0=vec2(partRoll.x*n.x-partRoll.y*n.y,partRoll.y*n.x+partRoll.x*n.y);vec3 nn=vec3(nn0,n.z);vec2 xz=pp.xz-pivot; vec2 xz2=vec2(rot.x*xz.x-rot.y*xz.y,rot.y*xz.x+rot.x*xz.y)+pivot+shift; xz2.y*=rigFlip;vec2 world=vec2(rigSpin.x*xz2.x-rigSpin.y*xz2.y,rigSpin.y*xz2.x+rigSpin.x*xz2.y); vec3 q=vec3(world.x,pp.y+shiftY,world.y)+rigOffset-center; vec2 localN=vec2(rot.x*nn.x-rot.y*nn.z,rot.y*nn.x+rot.x*nn.z); localN.y*=rigFlip;nor=vec3(rigSpin.x*localN.x-rigSpin.y*localN.y,nn.y,rigSpin.y*localN.x+rigSpin.x*localN.y); gl_Position=vec4(dot(right,q)*sc.x,dot(up,q)*sc.y,-dot(eye,q)/farD,1.0);}'));
 gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,
 'precision mediump float; uniform vec3 tint; uniform highp vec3 eye; uniform float plain,opacity,fluid,oilTime; uniform vec3 cutAxis,cutOrigin,cutFront,oilAxis,oilAcross,oilOrigin; uniform vec4 cutRange; uniform vec2 oilExtent; varying vec3 nor,local; '+ink.oilGLSL+' void main(){if(cutRange.w>.5){vec3 dl=local-cutOrigin;float t=dot(dl,cutAxis);bool barrel=t>cutRange.x && t<cutRange.y;vec3 radial=dl-t*cutAxis;if(cutRange.w>2.5){if(!barrel)discard;}else if(cutRange.w>1.5){if(barrel)discard;}else if(barrel && dot(radial,cutFront)>cutRange.z*length(radial))discard;} float z=length(nor);vec3 n=normalize(nor+vec3(.0001));vec3 light=normalize(vec3(-.48,.81,.47));float sky=max(0.,dot(n,light));float edge=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);float gloss=pow(max(dot(n,normalize(light+eye)),0.),24.);float shade=.46+.54*sky+.29*max(0.,dot(n,normalize(vec3(.65,.45,-.72))));vec3 c=tint*shade+(edge*.09+gloss*.11)*vec3(.76,.89,1.0);float alpha=opacity;if(fluid>2.5){if(dot(n,eye)<-.045)discard;vec3 v=local-oilOrigin;float ax=dot(v,oilAxis),side=dot(v,oilAcross)*oilExtent.x;c=oilMaterial(tint,n,eye,ax,oilTime,side,0.);alpha*=.875+.100*sqrt(abs(dot(n,eye)));}else if(fluid>1.5){c=tint*(.80+.16*sky)+.065*gloss;alpha*=.32+.57*edge+.12*gloss;}else if(fluid>.5){vec3 v=local-oilOrigin;float ax=dot(v,oilAxis),side=dot(v,oilAcross)*oilExtent.x;float depth=smoothstep(.21,1.,length(vec2(side,ax*oilExtent.y)))*step(.001,oilExtent.y);c=oilMaterial(tint,n,eye,ax,oilTime,side,depth);}if(plain>.5||z<.01)c=tint;gl_FragColor=vec4(c,alpha);}'));
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);
 const attrib=['p','n'].map(x=>gl.getAttribLocation(prog,x)), u={}; for(const x of ['right','up','eye','center','sc','rot','pivot','shift','farD','tint','plain','opacity','fluid','shiftY','rigOffset','rigSpin','rigFlip','partRoll','partPivot','cutAxis','cutOrigin','cutFront','cutRange','oilAxis','oilAcross','oilOrigin','oilExtent','oilTime'])u[x]=gl.getUniformLocation(prog,x);
 const upload=(o)=>{const arr=o.vertices||new Float32Array(decode(o.data));if (!(arr instanceof Float32Array)||arr.length%6!==0)throw new Error('Invalid CAD buffer');const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);let yMin=Infinity;if(o.c==='tire'&&(o.g==='left'||o.g==='right'))for(let i=1;i<arr.length;i+=6)yMin=Math.min(yMin,arr[i]);return {g:o.g,c:o.c,len:arr.length/6,buf,yMin};};
 const dynamic=option.noDefault?[]:window.CAD_MESHES.map(upload);const staticMeshes={};
 const steerMin=Math.min(...dynamic.filter(m=>m.c==='tire').map(m=>m.yMin));let steerGrounding=Number.isFinite(steerMin)?-steerMin:0;
 let supportMeshes=[],supportBounds=null;
 let suspGrounding=0;
 let suspConfig=null,suspBounds=null,suspDividers={},suspFrame={roadMm:0,pA:null,pB:null,roadPA:null,roadPB:null};
 let combinedPreset='isometric',lastProbe=[],lastBores=[],showOil=true,customized=false,lastFit=null;
 const pumpModel=option.noDefault?null:window.PumpRig,supplyMeshes={};
 let pumpSet=null,supplyFrame=null,supplyVisible=true,lastSupply=null,seatTemplates={},valveMounts=null;
 let yaw=2.15, pitch=.69, zoom=1, center=[0,0,0], pan=[0,0,0], panBasis=null, span=3.87, active='dynamic', args=[0,0,[null,null,null,null],0], pointer;
 const g=[];for(let i=-10;i<=10;i++){const p=i/4;g.push(p,-.751,-2.5,0,0,0,p,-.751,2.5,0,0,0,-2.5,-.751,p,0,0,0,2.5,-.751,p,0,0,0);}
 const grid=upload({g:'fixed',c:'grid',vertices:new Float32Array(g)});
 const gridWide=[]; for(let i=-16;i<=16;i++){const k=i/4;gridWide.push(k,-.003,-1.35,0,0,0,k,-.003,1.35,0,0,0);}
 for(let i=-5;i<=5;i++){const k=i/4;gridWide.push(-4,-.003,k,0,0,0,3.75,-.003,k,0,0,0);}
 const floor=upload({g:'fixed',c:'grid',vertices:new Float32Array(gridWide)});
 const gridFocus=[];for(let i=-7;i<=7;i++){const p=i*.20;gridFocus.push(p,-.003,-.95,0,0,0,p,-.003,.95,0,0,0);if(Math.abs(i)<=5)gridFocus.push(-1.40,-.003,p,0,0,0,1.40,-.003,p,0,0,0);}
 const stageCorners=[[-3.77,-.012,-4.57],[3.39,-.012,-4.57],[3.39,-.012,1.42],[-3.77,-.012,1.42]];
 const stage=upload({g:'fixed',c:'grid',vertices:new Float32Array([0,3,2,0,2,1].flatMap(i=>[...stageCorners[i],0,1,0]))});
 const tiles=[];for(let i=-7;i<=6;i++){const x=i*.5;tiles.push(x,-.008,-4.57,0,0,0,x,-.008,1.42,0,0,0)}for(let i=-9;i<=2;i++){const z=i*.5;tiles.push(-3.77,-.008,z,0,0,0,3.39,-.008,z,0,0,0)}
 const lane=upload({g:'fixed',c:'grid',vertices:new Float32Array(tiles)});
 const focusFloor=upload({g:'fixed',c:'grid',vertices:new Float32Array(gridFocus)});
 const steeringGround=[];
 for(let x=-1.25;x<=1.26;x+=.25)steeringGround.push(x,-.003,-1.88,0,0,0,x,-.003,1.88,0,0,0);
 for(let z=-1.75;z<=1.76;z+=.25)steeringGround.push(-1.34,-.003,z,0,0,0,1.34,-.003,z,0,0,0);
 const steerFocusFloor=upload({g:'fixed',c:'grid',vertices:new Float32Array(steeringGround)});
 const cutBuffer={g:'fixed',c:'steel',buf:gl.createBuffer(),len:0};
 function draw(a=0,b=0,p=[null,null,null,null],recordTime=0){args=[a,b,p,recordTime];

  const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);
  const e=[Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)], rr=nrm(cross([0,1,0],e)), up=nrm(cross(e,rr));
  gl.uniform3fv(u.right,rr);gl.uniform3fv(u.up,up);gl.uniform3fv(u.eye,e);gl.uniform3fv(u.center,center);
  const ar=w/h,focus=active===combinedScene&&combinedPreset==='suspension',steerOnly=active===combinedScene&&combinedPreset==='steering',steerLayout=[hall.steer[0],steerGrounding,hall.steer[2]],suspLayout=[hall.susp[0],suspGrounding,hall.susp[2]];
  const rotSteer=[Math.cos(hall.steerYaw),Math.sin(hall.steerYaw)];
  const wSteer=p=>[steerLayout[0]+rotSteer[0]*p[0]+rotSteer[1]*p[2],steerLayout[1]+p[1],steerLayout[2]+rotSteer[1]*p[0]-rotSteer[0]*p[2]];
  const steerBox={min:[supportBounds?.min[0]??-1.65,supportBounds?.min[1]??-.7,-1.08],max:[supportBounds?.max[0]??1.65,.85,1.08]};
  const corners=(b,to)=>[b.min[0],b.max[0]].flatMap(x=>[b.min[1],b.max[1]].flatMap(y=>[b.min[2],b.max[2]].map(z=>sub(to([x,y,z]),center))));
  let spanX=2*zoom/span*Math.min(1,1.40/ar),spanY=spanX*ar,viewCenter=center;
  if(active===combinedScene){
   const points=steerOnly?[]:corners(suspBounds,p=>plus(p,suspLayout));
   if(!focus)points.push(...corners(steerBox,wSteer));
   const xx=points.map(q=>dot(rr,q)),yy=points.map(q=>dot(up,q));
   const midX=(Math.min(...xx)+Math.max(...xx))*.5,midY=(Math.min(...yy)+Math.max(...yy))*.5;
   const ex=(Math.max(...xx)-Math.min(...xx))*.5,ey=(Math.max(...yy)-Math.min(...yy))*.5;
   const compact=canvas.clientWidth<650;
   spanX=zoom*Math.min((focus?.79:steerOnly?.91:.87)/ex,(focus?.84:steerOnly?(compact?.74:.86):.87)/(ey*ar));spanY=spanX*ar;
   const bias=steerOnly?(compact?.056:.025):0;
   viewCenter=plus(center,plus(mult(rr,midX),mult(up,midY+bias/spanY)));
   lastFit={minX:.5-.5*spanX*ex,maxX:.5+.5*spanX*ex,minY:.5-.5*spanY*ey+bias*.5,maxY:.5+.5*spanY*ey+bias*.5};
  }
  viewCenter=plus(viewCenter,pan);
  panBasis={right:rr,up,x:2/(spanX*canvas.clientWidth),y:2/(spanY*canvas.clientHeight)};
  gl.uniform3fv(u.center,viewCenter);gl.uniform2f(u.sc,spanX,spanY);gl.uniform1f(u.farD,span*6);
  const showSupply=active===combinedScene&&!focus&&!steerOnly&&supplyVisible&&supplyFrame&&pumpModel;
  lastSupply=null;option.pumpTags?.forEach(t=>t.hidden=true);option.pumpTrunkTags?.forEach(t=>t.hidden=true);option.valveTags?.forEach(t=>t.hidden=true);
  const ps=pose(a,b), both=active===combinedScene, which=(active==='dynamic'||both)?dynamic:staticMeshes[active];
  let rigOffset=[0,0,0],rotRig=[1,0],rigFlip=1;
  const projectWorld=p=>{const d=sub(p,viewCenter);return [(.5+.5*dot(d,rr)*spanX)*canvas.clientWidth,(.5-.5*dot(d,up)*spanY)*canvas.clientHeight];};
  const project=(p,offset)=>projectWorld(plus(p,offset));
  const marks=option.suspLabels;
  const annotate=(lengths,m)=>{
   if(!marks)return;
   for(const label of marks){
    const key=label.dataset.part,c=lengths.find(q=>q.key===key),p=key==='load'?[.03419,2.25,0]:c&&plus(c.origin,mult(c.axis,(c.lo+c.hi)*.5));
    label.hidden=!focus||!p;if(label.hidden)continue;
    const [x,y]=project(p,suspLayout),w=canvas.clientWidth,h=canvas.clientHeight,side=label.dataset.side==='left'?-1:1;
    if(x<24||x>w-24||y<15||y>h-18){label.hidden=true;continue;}
    const bw=label.offsetWidth,delta=Math.round(Math.min(64,Math.max(25,w*.061))),edge=side<0?clamp(x-delta,10+bw,w-10):clamp(x+delta,10,w-bw-10);
    label.style.left=edge+'px';label.style.top=y+'px';label.style.setProperty('--lead',Math.abs(edge-x)+'px');
   }
  };
  function markSteering(open){
   const note=option.steerOilNote;if(note)note.hidden=!open||!showOil;
   if(!option.steerLabels)return;
   const right=Math.max(...corners(steerBox,wSteer).map(p=>projectWorld(plus(p,center))[0]));
   let headY=null;
   for(const [i,label] of option.steerLabels.entries()){
    label.hidden=!open;if(!open)continue;
    const r=sections[i===0?1:2],at=mult(plus(r.from,r.to),.5),u=ps[r.g],xz=plus(around([at[0],at[2]],u.p,u.a),u.s),[x,y]=projectWorld(wSteer([xz[0],at[1]+.085,xz[1]]));
    const w=canvas.clientWidth,h=canvas.clientHeight,small=w<650,bw=label.offsetWidth,bh=label.offsetHeight;
    if(steerOnly){
     // Keep both sensor groups out of the model even on a phone; the names provide attribution.
     const tx=small?(i===0?12:w-bw-12):(i===0?Math.max(22,lastFit.minX*w-bw-27):Math.min(w-bw-22,lastFit.maxX*w+27));
     label.style.left=tx+'px';label.style.top=(small?12:Math.round(clamp(h*.18,25,112)))+'px';
     option.steerLeaders?.[i]?.setAttribute('hidden','');continue;
    }
    if(x<8||y<8||x>w-8||y>h-8){label.hidden=true;option.steerLeaders?.[i]?.setAttribute("hidden","");continue;}
    if(headY===null)headY=clamp(y-27,36,h-120);
    const tx=small?(i===0?12:w-12-bw):clamp(right+31,12,w-bw-26),ty=small?14:headY+i*57;
    label.style.left=tx+'px';label.style.top=ty+'px';
    const ex=small?tx+bw*.50:tx,ey=small?ty+bh:ty+bh*.50;
    const l=option.steerLeaders?.[i];if(l){l.removeAttribute("hidden");l.setAttribute('d','M'+x+' '+y+' L'+(small?ex:x+(ex-x)*.70)+' '+ey+' H'+ex);}
   }
   if(!open)option.steerLeaders?.forEach(l=>{l.setAttribute("hidden","");});
  }
  function rigCaptions(){
   const labels=option.combinedLabels;if(!labels||labels.length!==2)return;
   if(steerOnly){labels[0].hidden=false;labels[0].style.left='50%';labels[1].hidden=true;return;}
   const marks=[steerLayout,suspLayout].map(v=>{
    const p=[v[0],0,v[2]],d=sub(p,viewCenter);
    return [(d[0]*rr[0]+d[1]*rr[1]+d[2]*rr[2])*spanX,(d[0]*up[0]+d[1]*up[1]+d[2]*up[2])*spanY];
   });
   const overlap=Math.abs(marks[0][0]-marks[1][0])*canvas.clientWidth/2<(labels[0].offsetWidth+labels[1].offsetWidth)/2+12;
   marks.forEach(([x,y],i)=>{
    const lock=labels[i],note=option.steerOilNote,px=(x+1)*canvas.clientWidth*.5;
    const collideOil=i===1&&showOil&&zoom>1.18&&note&&px-lock.offsetWidth*.5<note.offsetLeft+note.offsetWidth+12;
    lock.hidden=overlap||collideOil||Math.abs(x)>.94||Math.abs(y)>1.02;
    lock.style.left=((x+1)*50).toFixed(2)+'%';
   });
  }

  function one(m,lines=false,color=null,alpha=1,yShift=0,fluid=false,part=null,cut=null){
   const v=ps[m.g]||ps.fixed;gl.uniform2f(u.rot,Math.cos(v.a),Math.sin(v.a));gl.uniform2fv(u.pivot,v.p);gl.uniform2fv(u.shift,v.s);
   gl.uniform3fv(u.tint,color||(palette[m.c]||palette.steel));gl.uniform1f(u.plain,lines?1:0);gl.uniform1f(u.opacity,alpha);gl.uniform1f(u.fluid,Number(fluid));gl.uniform1f(u.shiftY,part?part.y:yShift);gl.uniform2f(u.partRoll,part?Math.cos(part.roll):1,part?Math.sin(part.roll):0);gl.uniform2f(u.partPivot,part?part.pivot[0]:0,part?part.pivot[1]:0);gl.uniform3fv(u.rigOffset,rigOffset);gl.uniform2fv(u.rigSpin,rotRig);gl.uniform1f(u.rigFlip,rigFlip);
   if(cut){gl.uniform3fv(u.cutAxis,cut.axis);gl.uniform3fv(u.cutOrigin,cut.origin);gl.uniform3fv(u.cutFront,cut.front);gl.uniform4fv(u.cutRange,cut.range);}
   else gl.uniform4f(u.cutRange,0,0,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,m.buf);attrib.forEach((p,i)=>{gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,i*12);});
   gl.drawArrays(lines?gl.LINES:gl.TRIANGLES,0,m.len);
  }


  function drawSection(v,group,col,fluid,section,time=0,opacity=1){
   if(fluid===true||fluid===1||fluid===3){
    const {axis,origin,radius,side,halfLength}=section;
    const screenSide=side??nrm(cross(axis,e));
    gl.uniform3fv(u.oilAxis,axis);gl.uniform3fv(u.oilAcross,screenSide);gl.uniform3fv(u.oilOrigin,origin);
    gl.uniform2f(u.oilExtent,1/radius,halfLength?1/halfLength:0);gl.uniform1f(u.oilTime,time);
   }
   gl.bindBuffer(gl.ARRAY_BUFFER,cutBuffer.buf);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);
   cutBuffer.g=group;cutBuffer.len=v.length/6;one(cutBuffer,false,col,opacity,0,fluid);
  }

  function renderSupply(){
   const s=supplyFrame;
   const load=pack=>pack.map(q=>({mesh:upload({...q,g:'fixed'}),color:q.color}));
   pumpSet??=load([...pumpModel.motorMeshes(),...pumpModel.mkTanks()]);
   if(!supplyMeshes[s.rig]){
    const plan=pumpModel.layout(hall,[steerGrounding,suspGrounding],s.rig,valveMounts);
    supplyMeshes[s.rig]={plan,meshes:load(plan.meshes)};
   }
   const {plan,meshes}=supplyMeshes[s.rig];
   rigOffset=[0,0,0];rotRig=[1,0];rigFlip=1;
   for(const {mesh,color} of [...pumpSet,...meshes])one(mesh,false,color);
   const moving=suspensionPose(suspFrame),ports={};
   for(const [k,arr] of Object.entries(seatTemplates)){
    ports[k]=arr.map(f=>{
     const m=moving.transforms?.[f.body],dz=m?.y??(moving.offsets[f.body]||0);
     const xy=m?around(f.seat.slice(0,2),m.pivot,m.roll):f.seat.slice(0,2);
     const normal=m?[...rot(f.normal.slice(0,2),m.roll),f.normal[2]]:f.normal;
     return {...f,seat:plus([xy[0],xy[1]+dz,f.seat[2]],suspLayout),normal};
    });
   }
   const steerNames={lBody:'assistLeft',rBody:'assistRight',tie:'tie'};
   for(const q of sections){
    const v=ps[q.g],frame=steeringFrame(q,[0,.60,-.80]);
    ports[steerNames[q.g]]=[.031,frame.length-.031].map((axial,i)=>{
     // Inner assist ports retain their axial seat and circuit; angle the schematic exit up
     // to keep the fixture and hose clear of the adjacent tie throughout the replay sweep.
     const n=i===0&&q.g!=='tie'?steeringFrame(q,[0,1,0]).front:frame.front;
     const normalXZ=rot([n[0],n[2]],v.a),normal=[rotSteer[0]*normalXZ[0]+rotSteer[1]*normalXZ[1],n[1],rotSteer[1]*normalXZ[0]-rotSteer[0]*normalXZ[1]];
     const p=plus(plus(frame.origin,mult(frame.axis,axial)),mult(n,q.shell));
     const xz=plus(around([p[0],p[2]],v.p,v.a),v.s);
     return {seat:wSteer([xz[0],p[1],xz[1]]),normal,body:q.g,axial,radius:q.shell,meshHit:true};
    });
   }
   const hose=pumpModel.hoses(plan,ports),trace=pumpModel.markers(plan,s,hose.lines);
   for(const {vertices,color} of [...hose.packets,...pumpModel.rotors(s),...trace.packets])if(vertices.length)drawSection(vertices,'fixed',color,false,null);
   const trunkLabels=plan.trunkTags.map((q,i)=>{
    const [x,y]=projectWorld(q),label=option.pumpTrunkTags?.[i],w=canvas.clientWidth,h=canvas.clientHeight;
    if(label&&w>670&&x>14&&x<w-14&&y>=25&&y<h-25){
     label.hidden=false;label.style.left=x+'px';label.style.top=y+'px';
    }
    return [x,y];
   });
   const tags=pumpModel.spec.map((p,i)=>{
    const [x,y]=projectWorld(plus(p.origin,[0,.47,0])),label=option.pumpTags?.[i],w=canvas.clientWidth,h=canvas.clientHeight;
    if(label&&x>14&&x<w-14&&y>=25&&y<h-26){
     label.hidden=false;label.style.left=x+'px';label.style.top=y+'px';
    }
    return [x,y];
   });
   const valveLabels=plan.valves.map(v=>projectWorld(v.tag));
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w<650){
    const a=valveLabels[0],b=valveLabels[1],dx=b[0]-a[0];
    // Keep the two close steering IDs readable without moving either valve or its anchor.
    if(Math.abs(b[1]-a[1])<15&&Math.abs(dx)<20){
     const n=(dx<0?-1:1)*(20-Math.abs(dx))*.5;a[0]-=n;b[0]+=n;
    }
   }
   valveLabels.forEach(([x,y],i)=>{
    const label=option.valveTags?.[i];
    if(label&&x>15&&x<w-15&&y>22&&y<h-33){
     label.hidden=false;label.style.left=x+'px';label.style.top=y+'px';
    }
   });
   lastSupply={...s,tags,trunkLabels,valveLabels,valves:plan.valves,tracers:trace.details,connectors:hose.connectors,
    routes:[...plan.lines,...hose.lines].map(({id,pump,key,kind,station,length,endpoint,p,valve})=>({id,pump,key,kind,station,length,endpoint,start:p[0],end:p.at(-1),valve}))};
  }

  function renderSuspensionScene(){
   const movement=suspensionPose(suspFrame),five=movement.configuration==='five';
   const lengths=suspensionSections(suspConfig,suspFrame,suspDividers,movement);
   const shellSections=showOil?new Map(sectionDefs(suspConfig).map(q=>[q.id+'-body',q])):null;
   for(const m of staticMeshes[suspensionStatic]){
    const dz=movement.offsets[m.g]||0;
    if(five&&dualUnused.has(m.g))continue;
    if(!five&&triUnused(m.g))continue;
    const s=shellSections?.get(m.g),part=movement.transforms?.[m.g];
    let cut=null;
    if(s){
     const a=part?.roll||0, localXY=rot(e.slice(0,2),-a), look=[...localXY,e[2]], x=sub(look,mult(s.axis,dot(look,s.axis)));
     const front=Math.hypot(...x)>.0001?nrm(x):nrm(cross(s.axis,[0,0,1]));
     cut={...s,front,range:[s.lo+.006,s.hi-.006,Math.cos(.82),1]};
    }
    const coat=m.g==='cyl-top-body'?[.54,.65,.69]:lengths.some(c=>c.group===m.g)?steel:null;
    one(m,false,coat,1,dz,false,part,cut);
   }
   const drawTube=(v,col,fluid,section)=>drawSection(v,'fixed',col,fluid,section,suspFrame.t??0);
   if(showOil)for(const c of lengths){
    const gap=.006;
    drawTube(chamberSlice(c,c.lo,c.split-gap,c.radius,0,e),c.pair[0].tint,true,c);
    drawTube(chamberSlice(c,c.split+gap,c.hi,c.radius,c.inner,e),c.pair[1].tint,true,c);
    drawTube(chamberSlice(c,c.split-gap,c.split+gap,c.radius*1.045,0,e),[.72,.78,.82],false);
   }
   // CAD guides stay fixed. Highlight the actual sliding bearings on the carriage.
   // Thin neighboring grey marks indicate the synthetic travel reference, not CAD hard stops.
   if(five)for(const x of dualGuidePositions){
    const y=movement.guideFollowerY, gaugeX=x+(x<0?-.108:.108);
    drawTube(makeVerticalTube({x,z:0},y-.008,y+.008,.060),[.80,.84,.86],false);
    const [lo,hi]=movement.guideBoundsY;
    drawTube(makeVerticalTube({x:gaugeX,z:.015},lo-.009,hi+.009,.005),[.49,.66,.72],false);
    for(const edge of [lo,hi]){
     drawTube(makeVerticalTube({x:gaugeX,z:.015},edge-.0028,edge+.0028,.013),[.69,.80,.82],false);
    }
    drawTube(makeVerticalTube({x:gaugeX,z:.015},y-.0033,y+.0033,.014),[.80,.84,.86],false);
   }
   annotate(lengths,movement);
   return;
  }

  if(active===suspensionStatic){renderSuspensionScene();return;}
  if(active!=='dynamic'&&!both){which.forEach(m=>one(m));return;}
  if(both){
   if(focus){lastProbe=[];lastBores=[];markSteering(false);option.combinedLabels?.forEach(label=>label.hidden=true);rigOffset=suspLayout;rotRig=[1,0];one(focusFloor,true,[.19,.25,.29]);renderSuspensionScene();return;}
   if(steerOnly){
    rigOffset=[steerLayout[0],0,steerLayout[2]];one(steerFocusFloor,true,[.23,.32,.37]);
    marks?.forEach(label=>label.hidden=true);
   }else{one(stage,false,[.24,.255,.265]);one(lane,true,[.35,.37,.38]);}
   rigOffset=steerLayout;rotRig=rotSteer;rigFlip=-1;
   supportMeshes.forEach(m=>one(m));
  }else one(grid,true);
  // Original steel ends & rod remain solid. Glass surrounds the original bore, not the pressure readouts.
  const lookLocal=[rotRig[0]*e[0]+rotRig[1]*e[2],rigFlip*(-rotRig[1]*e[0]+rotRig[0]*e[2])],glazing=new Map();
  lastProbe=[];lastBores=[];
  for(const q of sections)for(const v of steeringProjection(q,p)){
   lastProbe.push({piece:q.g,channel:v.channel,bar:v.bar,role:v.role,css:v.css,displaySide:v.displaySide,mode:'probe-projection',pressureMapped:false});
  }
  if(showOil&&(both||active==='dynamic')){
   lastBores=filledBores(ps,p);
   for(const q of sections){
    const v=ps[q.g],xz=rot(lookLocal,-v.a),frame=steeringFrame(q,[xz[0],e[1],xz[1]]),cut={...frame,range:[0,frame.length,0,2]};
    glazing.set(q.g,{q,frame,cut});
   }
  }
  const glass=[];
  which.forEach(m=>{
   const sleeve=m.c==='pressure'?glazing.get(m.g):null;
   one(m,false,m.c==='pressure'?steel:null,1,0,false,null,sleeve?.cut);
   if(sleeve)glass.push({m,cut:sleeve.cut});
  });
  if(glass.length){
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   for(const {piece,chambers} of lastBores){
    const {frame,q}=glazing.get(piece);
    for(const v of chambers){
     drawSection(coaxMesh(frame,v.start,v.end,v.outer,v.inner),piece,v.tint,3,{...frame,radius:q.bore},0,.97);
    }
   }
   // The imported cylinder skin is transparent through its entire perimeter between the bore ends.
   for(const {m,cut} of glass)one(m,false,[.54,.65,.71],.10,0,2,null,{...cut,range:[0,cut.range[1],0,3]});
   for(const {q,frame} of glazing.values())drawSection(coaxMesh(frame,0,frame.length,q.shell,0,false),q.g,[.59,.73,.80],2,null,0,.14);
   gl.depthMask(true);gl.disable(gl.BLEND);
  }
  if(both){
   if(!steerOnly){rigOffset=suspLayout;rotRig=[1,0];rigFlip=1;renderSuspensionScene();}
   if(showSupply)renderSupply();
   markSteering(true);rigCaptions();
  }
 }
 function view(v){active='dynamic';center=[0,0,0];pan=[0,0,0];span=3.87;zoom=1;yaw=v==='top'?Math.PI:2.15;pitch=v==='top'?1.567:.69;if(v==='cutaway'){center=[0,.018,-.243];span=1.70;yaw=2.63;pitch=.78;}draw(...args);}
 function staticView(kind,list,bounds){if(!staticMeshes[kind])staticMeshes[kind]=list.map(upload);active=kind;const lo=bounds&&bounds.min,hi=bounds&&bounds.max;center=lo&&hi?mult(plus(lo,hi),.5):[0,.7,0];pan=[0,0,0];span=lo&&hi?Math.max(...sub(hi,lo))*1.68:4;zoom=1;yaw=2.15;pitch=.61;draw(...args);}
 const endDrag=e=>{
  if(pointer&&e.pointerId===pointer.id){pointer=null;canvas.style.removeProperty('cursor');}
 };
 canvas.addEventListener('pointerdown',e=>{
  if(pointer||(e.button!==0&&e.button!==1))return;
  const middle=e.button===1;
  if(middle){e.preventDefault();canvas.style.cursor='move';}
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,mode:middle?'pan':'orbit',mask:middle?4:1};
  canvas.setPointerCapture(e.pointerId);
 });
 for(const k of ['mousedown','auxclick'])canvas.addEventListener(k,e=>{if(e.button===1)e.preventDefault();});
 const orbitChanged=()=>{if(active===combinedScene){customized=true;option.cameraChanged?.();}};
 canvas.addEventListener('pointermove',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;
  if(e.pointerType==='mouse'&&!(e.buttons&pointer.mask)){endDrag(e);return;}
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;if(!dx&&!dy)return;
  pointer.x=e.clientX;pointer.y=e.clientY;
  if(pointer.mode==='pan'){
   if(!panBasis)return;
   const q=plus(pan,plus(mult(panBasis.right,-dx*panBasis.x),mult(panBasis.up,dy*panBasis.y)));
   pan=mult(q,Math.min(1,8/(Math.hypot(...q)||1)));
  }else{yaw-=dx*.007;pitch=clamp(pitch+dy*.006,.08,1.567);}
  orbitChanged();draw(...args);
 });
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,endDrag);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),cameraZoom.min,cameraZoom.max);orbitChanged();draw(...args);},{passive:false});
 new ResizeObserver(()=>{const dpr=Math.min(2,devicePixelRatio||1);if(canvas.width!==Math.round(canvas.clientWidth*dpr)||canvas.height!==Math.round(canvas.clientHeight*dpr))draw(...args);}).observe(canvas);

 function mountSuspension(parts,config) {
  suspConfig=config;
  if(!staticMeshes[suspensionStatic]){staticMeshes[suspensionStatic]=parts.map(upload);suspDividers=estimateDividers(parts,config);}
  suspBounds=parts.bounds;active=suspensionStatic;viewSuspension('overall');
 }
 function viewSuspension(mode) {
  if(!suspConfig)return;
  active=suspensionStatic;zoom=1;pan=[0,0,0];
  if(mode==='detail'){
   center=[suspConfig.mid.x,1.54,suspConfig.mid.z];span=3.65;yaw=suspFrame.configuration==='five'?3.07:2.72;pitch=suspFrame.configuration==='five'?.13:.18;
  }else{
   const lo=suspBounds.min,hi=suspBounds.max;center=mult(plus(lo,hi),.5);span=Math.max(...sub(hi,lo))*1.65;yaw=2.64;pitch=.32;
  }
  draw(...args);
 }
 function drawSuspension(frame){suspFrame=frame;if(active===suspensionStatic)draw(...args);}

 function mountCombined(parts,config,preset='isometric',frame,support,orbit,oil=true,pumps=true) {
  if(support?.length){supportMeshes=support.map(upload);supportBounds=support.bounds;steerGrounding=-supportBounds.min[1];}
  suspConfig=config;suspBounds=parts.bounds;suspGrounding=-suspBounds.min[1];seatTemplates=suspensionPortSeats(parts,config);
  valveMounts=pumpModel?.mountValves(hall,[steerGrounding,suspGrounding],parts,support)??null;active=combinedScene;
  if(!staticMeshes[suspensionStatic]){staticMeshes[suspensionStatic]=parts.map(upload);suspDividers=estimateDividers(parts,config);}
  // Install the complete first pose before drawing the large paired model once.
  if(frame){suspFrame=frame.suspension;supplyFrame=frame.supply??null;const f=frame.steering;args=[f.alpha,f.beta,f.pressures,f.time];}
  supplyVisible=Boolean(pumps);showOil=Boolean(oil);viewCombined(preset,orbit);
 }
 function viewCombined(mode='isometric',orbit=null) {
  if(!suspConfig)return;
  active=combinedScene;combinedPreset=mode;zoom=1;pan=[0,0,0];customized=false;
  if(mode==='suspension'){center=plus(mult(plus(suspBounds.min,suspBounds.max),.5),[hall.susp[0],suspGrounding,hall.susp[2]]);span=4.5;yaw=.06;pitch=.12;}
  else if(mode==='steering'){center=[hall.steer[0],1.28,hall.steer[2]];span=5.5;yaw=-1.30;pitch=.575;}
  else{center=[0,1.26,0];span=7.9;yaw=mode==='front'?-1.47:-.725;pitch=mode==='front'?.23:.42;}
  if(orbit){({yaw,pitch,zoom}=orbit);if(orbit.pan)pan=orbit.pan.slice();customized=true;}
  draw(...args);
 }
 function drawCombined(alpha,beta,pressures,demo,recordTime,supply){
  suspFrame=demo;supplyFrame=supply??null;if(active===combinedScene)draw(alpha,beta,pressures,recordTime);
 }

 return {draw,view,staticView,pose,heat,mountCombined,viewCombined,drawCombined,supply:()=>lastSupply,resetPan(){pan=[0,0,0];},
  showSupply(value){supplyVisible=Boolean(value);if(active===combinedScene)draw(...args);},
  pauseSupply(){if(supplyFrame?.playing){supplyFrame={...supplyFrame,playing:false};if(active===combinedScene)draw(...args);}},
  showOil(value){showOil=Boolean(value);draw(...args);},combinedViewInfo:()=>({steerLowestY:steerMin+steerGrounding,suspLowestY:suspBounds?.min[1]+suspGrounding,steerGrounding,suspGrounding,yaw,pitch,zoom,pan:pan.slice(),showOil,customized,lastFit,visibleRigs:combinedPreset==='steering'?['steering']:combinedPreset==='suspension'?['suspension']:['steering','suspension'],hall,supportParts:supportMeshes.length,supportBounds}),steeringProbes:()=>lastProbe.slice(),steeringChambers:()=>lastBores.slice(),sections:()=>suspConfig?suspensionSections(suspConfig,suspFrame,suspDividers):[],mountSuspension,viewSuspension,drawSuspension,isStatic:()=>active!=='dynamic',triangleCount:dynamic.reduce((t,m)=>t+m.len/3,0)};
}
window.CADRenderer={create,decode,pose,heat,cameraZoom,steeringPressureGroup,cutawayStates,cutawaySections,tieLengthDelta,suspensionPose,dualSuspensionGeometry,pressureDisplay};
if(typeof document!=='undefined')pressureDisplay.applyLegend(document);
})();
