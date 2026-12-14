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

/* Section positions inferred from the CAD envelope and rod mesh; this is
   display geometry, not a measured chamber ID or piston-stroke calibration. */
const sections=[
 {g:'lBody',axis0:bases[0],axis1:wj[0],lo:.111,hi:.452,piston:.273,r:.036,y:.01941,pair:0},
 {g:'rBody',axis0:bases[1],axis1:wj[1],lo:.111,hi:.452,piston:.2645,r:.036,y:.01941,pair:0},
 {g:'tie',axis0:tj[0],axis1:tj[1],lo:.674,hi:1.187,piston:.925,r:.078,y:.02441,pair:2}
];

const fullScale=55, equals=.01;
const hues = {high:[[245,172,160],[178,32,50]],low:[[169,213,246],[31,89,187]],neutral:[[211,221,227],[104,121,136]]};
const roleLabels={high:'较高',low:'较低',equal:'近等压',unpaired:'缺对侧',missing:'无数据'};
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const lerp=(lo,hi,x)=>lo.map((v,i)=>v+(hi[i]-v)*x);
const printRgb=(v)=>'rgb('+v.map(a=>Math.round(a)).join(', ')+')';
const tintCss=tint=>printRgb(tint.map(x=>255*x));
function mapPair(a,b){
 const numeric=[a,b].map(Number.isFinite);
 const roles=numeric.every(Boolean)?(Math.abs(a-b)<=equals?['equal','equal']:a>b?['high','low']:['low','high']):numeric.map(q=>q?'unpaired':'missing');
 return roles.map((role,i)=>{
  const bar=[a,b][i], shade=numeric[i]?clamp(bar/fullScale,0,1):0;
  const ends=hues[role]||hues.neutral;
  const rgb=role==='missing'?[164,174,185]:lerp(ends[0],ends[1],shade);
  const w=clamp((Math.abs(a-b)-equals)/1.2,0,1);
  const tint=((role==='high'||role==='low')?lerp(lerp(...hues.neutral,shade),rgb,w*w*(3-2*w)):rgb).map(x=>x/255);
  return {role,bar,shade,tint,css:tintCss(tint),label:roleLabels[role]};
 });
}
const pressureDisplay={
 max:fullScale,pair:mapPair,
 css:(t)=>tintCss(t), label:r=>roleLabels[r],
 applyLegend(doc){
  for(const role of ['high','low']){
   const [light,dark]=hues[role].map(printRgb);
   doc.documentElement.style.setProperty('--p-'+role+'-light',light);
   doc.documentElement.style.setProperty('--p-'+role+'-dark',dark);
  }
  doc.querySelectorAll('[data-pmax]').forEach(e=>{e.textContent=fullScale+' bar';});
 },
 roles(p){return {high:p.role==='high',low:p.role==='low',neutral:!['high','low'].includes(p.role)};},
 paint(el,p){
  el.dataset.role=p.role;el.style.setProperty('--chamber-ink',p.css);
  const role=el.querySelector('.pressureRole');if(role)role.textContent=p.label;
 },
 chips(el,names,values){
  const states=mapPair(values[0],values[1]);
  if(el.childElementCount!==2){
   for(let i=0;i<2;i++){
    const chip=el.ownerDocument.createElement('span'), dot=el.ownerDocument.createElement('i'), text=el.ownerDocument.createElement('b'), rank=el.ownerDocument.createElement('small');
    chip.className='pChip';dot.className='pDot';text.className='pChipValue';rank.className='pressureRole';
    chip.append(dot,text,rank);el.append(chip);
   }
  }
  states.forEach((p,i)=>{
   const chip=el.children[i];this.paint(chip,p);
   chip.querySelector('.pChipValue').textContent=names[i]+' '+(Number.isFinite(p.bar)?p.bar.toFixed(2)+' bar':'—');
  });
 }
};

function cutawayStates(p){return [...mapPair(p[0],p[1]),...mapPair(p[2],p[3])];}
function tieLengthDelta(a,b){const x=around(tj[0],axes[0],a*rad),y=around(tj[1],axes[1],b*rad);return Math.hypot(...sub(y,x))-Math.hypot(...sub(tj[1],tj[0]));}
function cutawaySections(a,b){
 // REC pressure channels are paired as recorded, but no validated line-to-CAD chamber map exists.
 // Never assign a measured colour by piston travel or fill each physical end from column order.
 const st=pose(a,b), neutral=mapPair(null,null);
 return sections.map((q,i)=>{
  const shift=i<2?st.strokes[i]:(Math.hypot(...sub(tj[1],tj[0]))-Math.hypot(...sub(st.joints[3],st.joints[2])))*.5;
  return {piece:q.g,lo:q.lo,divider:clamp(q.piston+shift,q.lo+.050,q.hi-.050),hi:q.hi,a:neutral[0],b:neutral[1],pressureMapped:false};
 });
}
function makeTube(q, x0,x1,r,cap=true) {
 const e=nrm(sub(q.axis1,q.axis0)), k=[-e[1],e[0]], f=32;
 const pt=(x,a)=>[q.axis0[0]+e[0]*x+k[0]*r*Math.cos(a),q.y+r*Math.sin(a),q.axis0[1]+e[1]*x+k[1]*r*Math.cos(a)];
 const nn=a=>[k[0]*Math.cos(a),Math.sin(a),k[1]*Math.cos(a)];
 const ends=[-1,1].map(s=>[s*e[0],0,s*e[1]]);
 const mid=x=>[q.axis0[0]+e[0]*x,q.y,q.axis0[1]+e[1]*x];
 const out=[];
 function tri(a,b,c,ma,mb,mc){out.push(...a,...ma,...b,...mb,...c,...mc);}
 for(let i=0;i<f;i++){
  const a=2*Math.PI*i/f,b=2*Math.PI*(i+1)/f,N=nn(a),M=nn(b);
  const p=pt(x0,a),q2=pt(x1,a),r2=pt(x0,b),s=pt(x1,b);
  tri(p,r2,s,N,M,M);tri(p,s,q2,N,M,N);
  if(cap) {tri(mid(x0),p,r2,ends[0],ends[0],ends[0]);tri(mid(x1),s,q2,ends[1],ends[1],ends[1]);}
 }
 return new Float32Array(out);
}

const palette={tire:[.185,.216,.248],hub:[.71,.76,.79],steel:[.64,.72,.79],rod:[.62,.72,.78],pressure:[.34,.49,.54],base:[.34,.53,.60],grid:[.23,.32,.37]};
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
// Geometry for the inclined side-cylinder cutaway, using the very same pin-to-pin axis as the CAD parts.
function inclinedFluidTube(origin,axis,lo,hi,radius){
 const v=[],side=[axis[1],-axis[0],0],z=[0,0,1],segments=32;
 const pos=(d,a)=>origin.map((x,i)=>x+axis[i]*d+radius*(side[i]*Math.cos(a)+z[i]*Math.sin(a)));
 const normal=a=>side.map((x,i)=>x*Math.cos(a)+z[i]*Math.sin(a));
 const tri=(p,q,r,a,b,c)=>v.push(...p,...a,...q,...b,...r,...c);
 const floor=origin.map((x,i)=>x+lo*axis[i]),ceil=origin.map((x,i)=>x+hi*axis[i]),down=axis.map(x=>-x);
 for(let i=0;i<segments;i++){
  const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments,la=pos(lo,a),lb=pos(lo,b),ha=pos(hi,a),hb=pos(hi,b),na=normal(a),nb=normal(b);
  tri(la,lb,hb,na,nb,nb);tri(la,hb,ha,na,nb,na);tri(floor,la,lb,down,down,down);tri(ceil,hb,ha,axis,axis,axis);
 }
 return new Float32Array(v);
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

function create(canvas,option={}){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL 尚不可用');
 function shader(type,src){const x=gl.createShader(type);gl.shaderSource(x,src);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x;}
 const prog=gl.createProgram();
 gl.attachShader(prog,shader(gl.VERTEX_SHADER,
 'attribute vec3 p,n; uniform vec3 right,up,eye,center,rigOffset; uniform vec2 sc,rot,pivot,shift,rigSpin,partRoll,partPivot; uniform float farD,shiftY; varying vec3 nor; void main(){vec2 xy=p.xy-partPivot; vec2 pxy=vec2(partRoll.x*xy.x-partRoll.y*xy.y,partRoll.y*xy.x+partRoll.x*xy.y)+partPivot;vec3 pp=vec3(pxy,p.z);vec2 nn0=vec2(partRoll.x*n.x-partRoll.y*n.y,partRoll.y*n.x+partRoll.x*n.y);vec3 nn=vec3(nn0,n.z);vec2 xz=pp.xz-pivot; vec2 xz2=vec2(rot.x*xz.x-rot.y*xz.y,rot.y*xz.x+rot.x*xz.y)+pivot+shift; vec2 world=vec2(rigSpin.x*xz2.x-rigSpin.y*xz2.y,rigSpin.y*xz2.x+rigSpin.x*xz2.y); vec3 q=vec3(world.x,pp.y+shiftY,world.y)+rigOffset-center; vec2 localN=vec2(rot.x*nn.x-rot.y*nn.z,rot.y*nn.x+rot.x*nn.z); nor=vec3(rigSpin.x*localN.x-rigSpin.y*localN.y,nn.y,rigSpin.y*localN.x+rigSpin.x*localN.y); gl_Position=vec4(dot(right,q)*sc.x,dot(up,q)*sc.y,-dot(eye,q)/farD,1.0);}'));
 gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,
 'precision mediump float; uniform vec3 tint; uniform highp vec3 eye; uniform float plain,opacity,fluid; varying vec3 nor; void main(){float z=length(nor);vec3 n=normalize(nor+vec3(.0001));vec3 light=normalize(vec3(-.48,.81,.47));float sky=max(0.,dot(n,light));float edge=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);float gloss=pow(max(dot(n,normalize(light+eye)),0.),24.);float shade=.46+.54*sky+.29*max(0.,dot(n,normalize(vec3(.65,.45,-.72))));vec3 c=tint*shade+(edge*.09+gloss*.11)*vec3(.76,.89,1.0);if(fluid>.5)c=tint*(.93+.07*sky);if(plain>.5||z<.01)c=tint;gl_FragColor=vec4(c,opacity);}'));
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);
 const attrib=['p','n'].map(x=>gl.getAttribLocation(prog,x)), u={}; for(const x of ['right','up','eye','center','sc','rot','pivot','shift','farD','tint','plain','opacity','fluid','shiftY','rigOffset','rigSpin','partRoll','partPivot'])u[x]=gl.getUniformLocation(prog,x);
 const upload=(o)=>{const arr=o.vertices||new Float32Array(decode(o.data));if (!(arr instanceof Float32Array)||arr.length%6!==0)throw new Error('Invalid CAD buffer');const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);let yMin=Infinity;if(o.c==='tire'&&(o.g==='left'||o.g==='right'))for(let i=1;i<arr.length;i+=6)yMin=Math.min(yMin,arr[i]);return {g:o.g,c:o.c,len:arr.length/6,buf,yMin};};
 const dynamic=option.noDefault?[]:window.CAD_MESHES.map(upload);const staticMeshes={};
 const steerMin=Math.min(...dynamic.filter(m=>m.c==='tire').map(m=>m.yMin));const steerGrounding=Number.isFinite(steerMin)?-steerMin:0;
 let suspGrounding=0;
 let suspConfig=null,suspBounds=null,suspFrame={roadMm:0,pA:null,pB:null,roadPA:null,roadPB:null};
 let combinedPreset='isometric';
 let yaw=2.15, pitch=.69, zoom=1, center=[0,0,0], span=3.87, active='dynamic', args=[0,0,[null,null,null,null]], pointer;
 const g=[];for(let i=-10;i<=10;i++){const p=i/4;g.push(p,-.751,-2.5,0,0,0,p,-.751,2.5,0,0,0,-2.5,-.751,p,0,0,0,2.5,-.751,p,0,0,0);}
 const grid=upload({g:'fixed',c:'grid',vertices:new Float32Array(g)});
 const gridWide=[]; for(let i=-16;i<=16;i++){const k=i/4;gridWide.push(k,-.003,-1.35,0,0,0,k,-.003,1.35,0,0,0);}
 for(let i=-5;i<=5;i++){const k=i/4;gridWide.push(-4,-.003,k,0,0,0,3.75,-.003,k,0,0,0);}
 const floor=upload({g:'fixed',c:'grid',vertices:new Float32Array(gridWide)});
 const cutBuffer={g:'fixed',c:'steel',buf:gl.createBuffer(),len:0};
 function draw(a=0,b=0,p=[null,null,null,null]){args=[a,b,p];
 function renderCut(q,x0,x1,r,color,fluid=true){const v=makeTube(q,x0,x1,r);gl.bindBuffer(gl.ARRAY_BUFFER,cutBuffer.buf);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);cutBuffer.g=q.g;cutBuffer.len=v.length/6;one(cutBuffer,false,color,1,0,fluid);}
  const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);
  const e=[Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw)], rr=nrm(cross([0,1,0],e)), up=nrm(cross(e,rr));
  gl.uniform3fv(u.right,rr);gl.uniform3fv(u.up,up);gl.uniform3fv(u.eye,e);gl.uniform3fv(u.center,center);
  const ar=w/h, fittedSpan=active===combinedScene&&combinedPreset!=='suspension'?Math.max(span,6.95*Math.min(1.40,ar)/ar):span;gl.uniform2f(u.sc,2*zoom/fittedSpan*Math.min(1,1.40/ar),2*zoom/fittedSpan*Math.min(1.40,ar));gl.uniform1f(u.farD,span*6);
  const ps=pose(a,b), both=active===combinedScene, which=(active==='dynamic'||both)?dynamic:staticMeshes[active];
  let rigOffset=[0,0,0],rotRig=[1,0];

  const steerLayout=[-2.03,steerGrounding,0], suspLayout=[1.74,suspGrounding,0], spanX=2*zoom/fittedSpan*Math.min(1,1.40/ar), spanY=2*zoom/fittedSpan*Math.min(1.40,ar);
  function rigCaptions(){
   const labels=option.combinedLabels;if(!labels||labels.length!==2)return;
   const marks=[steerLayout,suspLayout].map(v=>{
    const p=[v[0],0,v[2]],d=sub(p,center);
    return [(d[0]*rr[0]+d[1]*rr[1]+d[2]*rr[2])*spanX,(d[0]*up[0]+d[1]*up[1]+d[2]*up[2])*spanY];
   });
   const overlap=Math.abs(marks[0][0]-marks[1][0])*canvas.clientWidth/2<(labels[0].offsetWidth+labels[1].offsetWidth)/2+12;
   marks.forEach(([x,y],i)=>{
    const lock=labels[i];lock.hidden=overlap||Math.abs(x)>.94||Math.abs(y)>1.02;
    lock.style.left=((x+1)*50).toFixed(2)+'%';
   });
  }

  function one(m,lines=false,color=null,alpha=1,yShift=0,fluid=false,part=null){
   const v=ps[m.g]||ps.fixed;gl.uniform2f(u.rot,Math.cos(v.a),Math.sin(v.a));gl.uniform2fv(u.pivot,v.p);gl.uniform2fv(u.shift,v.s);
   gl.uniform3fv(u.tint,color||(palette[m.c]||palette.steel));gl.uniform1f(u.plain,lines?1:0);gl.uniform1f(u.opacity,alpha);gl.uniform1f(u.fluid,fluid?1:0);gl.uniform1f(u.shiftY,part?part.y:yShift);gl.uniform2f(u.partRoll,part?Math.cos(part.roll):1,part?Math.sin(part.roll):0);gl.uniform2f(u.partPivot,part?part.pivot[0]:0,part?part.pivot[1]:0);gl.uniform3fv(u.rigOffset,rigOffset);gl.uniform2fv(u.rigSpin,rotRig);
   gl.bindBuffer(gl.ARRAY_BUFFER,m.buf);attrib.forEach((p,i)=>{gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,i*12);});
   gl.drawArrays(lines?gl.LINES:gl.TRIANGLES,0,m.len);
  }


  function renderSuspensionScene(){
   const movement=suspensionPose(suspFrame),five=movement.configuration==='five';
   const lengths=five?['left','right'].flatMap(side=>{
    const g=dualSuspensionGeometry[side],m=movement.branches[side],f=suspFrame[side];
    return [
     {group:'cyl-'+side+'-body',cfg:g.road,body:0,piston:m.roadRodY,pair:mapPair(f?.roadPA,f?.roadPB)},
     {group:'cyl-'+side+'-link-body',axis:m.axis,pin:m.lower,radius:.033,lo:.058,hi:.451,split:.255+m.relativeMm*.001,pair:mapPair(f?.pA,f?.pB)}
    ];
   }):[
    {group:'cyl-bottom-body',cfg:suspConfig.road,body:0,piston:movement.roadRodY,pair:mapPair(suspFrame.roadPA,suspFrame.roadPB)},
    {group:'cyl-mid-body',cfg:suspConfig.mid,body:movement.midBodyY,piston:0,pair:mapPair(suspFrame.pA,suspFrame.pB)}
   ];
   const shells=[], ghost=[];
   for(const m of staticMeshes[suspensionStatic]){
    const dz=movement.offsets[m.g]||0;
    if(five&&dualUnused.has(m.g))continue;
    if(lengths.some(c=>c.group===m.g))shells.push(m);
    else if(!five&&(m.g||'').includes('-link-'))ghost.push(m);
    else one(m,false,m.g==='cyl-top-body'?[.54,.65,.69]:null,1,dz,false,movement.transforms?.[m.g]);
   }
   function drawTube(v,col,fluid){
    gl.bindBuffer(gl.ARRAY_BUFFER,cutBuffer.buf);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);
    cutBuffer.g='fixed';cutBuffer.len=v.length/6;one(cutBuffer,false,col,1,0,fluid);
   }
   for(const c of lengths){
    if(c.axis){
     const gap=.006,split=clamp(c.split,c.lo+.028,c.hi-.028);
     drawTube(inclinedFluidTube(c.pin,c.axis,c.lo,split-gap,c.radius),c.pair[0].tint,true);
     drawTube(inclinedFluidTube(c.pin,c.axis,split+gap,c.hi,c.radius),c.pair[1].tint,true);
     drawTube(inclinedFluidTube(c.pin,c.axis,split-gap,split+gap,c.radius*1.03),[.62,.68,.72],false);
     continue;
    }
    const cfg=c.cfg,gap=.0075,lo=cfg.lo+c.body,hi=cfg.hi+c.body,split=clamp(cfg.divider+c.piston,lo+.029,hi-.029);
    const pipe=(l,h,r,col,fluid=true)=>{
     const v=makeVerticalTube(cfg,l,h,r);gl.bindBuffer(gl.ARRAY_BUFFER,cutBuffer.buf);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);
     cutBuffer.g='fixed';cutBuffer.len=v.length/6;one(cutBuffer,false,col,1,0,fluid);
    };
    // Vertical rods point +Y. Cap-side chamber lies below each piston.
    pipe(lo,split-gap,cfg.radius,c.pair[0].tint);
    pipe(split+gap,hi,cfg.radius,c.pair[1].tint);
    pipe(split-gap,split+gap,cfg.radius*1.02,[.62,.68,.72],false);
   }
   // CAD guides stay fixed. Highlight the actual sliding bearings on the carriage.
   // Thin neighboring grey marks indicate the synthetic travel reference, not CAD hard stops.
   if(five)for(const x of dualGuidePositions){
    const y=movement.guideFollowerY, gaugeX=x+(x<0?-.108:.108);
    drawTube(makeVerticalTube({x,z:0},y-.008,y+.008,.060),[.93,.67,.22],false);
    const [lo,hi]=movement.guideBoundsY;
    drawTube(makeVerticalTube({x:gaugeX,z:.015},lo-.009,hi+.009,.005),[.49,.66,.72],false);
    for(const edge of [lo,hi]){
     drawTube(makeVerticalTube({x:gaugeX,z:.015},edge-.0028,edge+.0028,.013),[.69,.80,.82],false);
    }
    drawTube(makeVerticalTube({x:gaugeX,z:.015},y-.0033,y+.0033,.014),[.93,.67,.22],false);
   }
   gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   ghost.forEach(m=>one(m,false,[.44,.56,.60],.35));
   shells.forEach(m=>one(m,false,[.66,.78,.84],.105,movement.offsets[m.g]||0,false,movement.transforms?.[m.g]));
   gl.disable(gl.BLEND);gl.depthMask(true);
   return;
  }

  if(active===suspensionStatic){renderSuspensionScene();return;}
  if(active!=='dynamic'&&!both){which.forEach(m=>one(m));return;}
  if(both){one(floor,true,[.16,.235,.28]);rigOffset=steerLayout;rotRig=[Math.cos(Math.PI-.30),Math.sin(Math.PI-.30)];}else one(grid,true);
  const casing=[];
  which.forEach(m=>{if(m.c==='pressure')casing.push(m);else one(m);});
  const chambers=cutawaySections(a,b);
  for(let i=0;i<chambers.length;i++){
   const q=sections[i], c=chambers[i], cut=c.divider, gap=.0075;
   renderCut(q,c.lo,cut-gap,q.r,c.a.tint);
   renderCut(q,cut+gap,c.hi,q.r,c.b.tint);
   renderCut(q,cut-gap,cut+gap,q.r*1.02,[.66,.70,.73],false);
   renderCut(q,c.lo-.015,c.lo,q.r*1.18,[.56,.61,.67],false);
   renderCut(q,c.hi,c.hi+.015,q.r*1.18,[.56,.61,.67],false);
  }
  gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  casing.forEach(m=>one(m,false,[.63,.77,.84],.10));
  gl.disable(gl.BLEND);gl.depthMask(true);
  if(both){rigOffset=suspLayout;rotRig=[1,0];renderSuspensionScene();rigCaptions();}
 }
 function view(v){active='dynamic';center=[0,0,0];span=3.87;zoom=1;yaw=v==='top'?Math.PI:2.15;pitch=v==='top'?1.567:.69;if(v==='cutaway'){center=[0,.018,-.243];span=1.70;yaw=2.63;pitch=.78;}draw(...args);}
 function staticView(kind,list,bounds){if(!staticMeshes[kind])staticMeshes[kind]=list.map(upload);active=kind;const lo=bounds&&bounds.min,hi=bounds&&bounds.max;center=lo&&hi?mult(plus(lo,hi),.5):[0,.7,0];span=lo&&hi?Math.max(...sub(hi,lo))*1.68:4;zoom=1;yaw=2.15;pitch=.61;draw(...args);}
 canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;pointer=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!pointer)return;yaw-=(e.clientX-pointer[0])*.007;pitch=Math.max(.08,Math.min(1.567,pitch+(e.clientY-pointer[1])*.006));pointer=[e.clientX,e.clientY];draw(...args);});
 canvas.addEventListener('lostpointercapture',()=>{pointer=null;});
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.min(2.8,Math.max(.45,zoom*Math.exp(-e.deltaY*.001)));draw(...args);},{passive:false});
 new ResizeObserver(()=>{const dpr=Math.min(2,devicePixelRatio||1);if(canvas.width!==Math.round(canvas.clientWidth*dpr)||canvas.height!==Math.round(canvas.clientHeight*dpr))draw(...args);}).observe(canvas);

 function mountSuspension(parts,config) {
  suspConfig=config;
  if(!staticMeshes[suspensionStatic])staticMeshes[suspensionStatic]=parts.map(upload);
  suspBounds=parts.bounds;active=suspensionStatic;viewSuspension('overall');
 }
 function viewSuspension(mode) {
  if(!suspConfig)return;
  active=suspensionStatic;zoom=1;
  if(mode==='detail'){
   center=[suspConfig.mid.x,1.54,suspConfig.mid.z];span=3.65;yaw=suspFrame.configuration==='five'?3.07:2.72;pitch=suspFrame.configuration==='five'?.13:.18;
  }else{
   const lo=suspBounds.min,hi=suspBounds.max;center=mult(plus(lo,hi),.5);span=Math.max(...sub(hi,lo))*1.65;yaw=2.64;pitch=.32;
  }
  draw(...args);
 }
 function drawSuspension(frame){suspFrame=frame;if(active===suspensionStatic)draw(...args);}

 function mountCombined(parts,config,preset='isometric',frame) {
  suspConfig=config;suspBounds=parts.bounds;suspGrounding=-suspBounds.min[1];active=combinedScene;
  if(!staticMeshes[suspensionStatic])staticMeshes[suspensionStatic]=parts.map(upload);
  // Install the complete first pose before drawing the large paired model once.
  if(frame){suspFrame=frame.suspension;const f=frame.steering;args=[f.alpha,f.beta,f.pressures];}
  viewCombined(preset);
 }
 function viewCombined(mode='isometric') {
  if(!suspConfig)return;
  active=combinedScene;combinedPreset=mode;zoom=1;
  if(mode==='suspension'){center=[1.74,1.49,0];span=3.8;yaw=.06;pitch=.12;}
  else{center=[-.33,1.41,0];span=5.15;yaw=mode==='front'?0:-.22;pitch=mode==='front'?.075:.26;}
  draw(...args);
 }
 function drawCombined(alpha,beta,pressures,demo){
  suspFrame=demo;if(active===combinedScene)draw(alpha,beta,pressures);
 }

 return {draw,view,staticView,pose,heat,mountCombined,viewCombined,drawCombined,combinedViewInfo:()=>({steerLowestY:steerMin+steerGrounding,suspLowestY:suspBounds?.min[1]+suspGrounding,steerGrounding,suspGrounding,yaw,pitch,zoom}),mountSuspension,viewSuspension,drawSuspension,isStatic:()=>active!=='dynamic',triangleCount:dynamic.reduce((t,m)=>t+m.len/3,0)};
}
window.CADRenderer={create,decode,pose,heat,cutawayStates,cutawaySections,tieLengthDelta,suspensionPose,dualSuspensionGeometry,pressureDisplay};
if(typeof document!=='undefined')pressureDisplay.applyLegend(document);
})();
