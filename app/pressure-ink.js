/* Pressure hue is relative *within a known pair*. Never use it to infer
   chamber identity, motion direction, absolute pressure or an alarm. */
(() => {
 'use strict';
 const hex=Object.freeze({low:'#477D91',equal:'#85949C',high:'#D3A05F',unpaired:'#A5B2BC',missing:'#67737E',unmapped:'#B2BAC6'});
 const labels=Object.freeze({low:'较低',equal:'压差小',high:'较高',unpaired:'缺对侧',missing:'无数据',unmapped:'腔位未标定'});
 const small=.5,bench=6,corner=10, clamp=t=>Math.max(0,Math.min(1,t));
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 const css=c=>'rgb('+c.map(x=>Math.round(x*255)).join(', ')+')';
 const transfer=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
 const srgb=x=>clamp(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055);
 function lab(color){
  const [r,g,b]=color.map(transfer),
   l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),
   m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),
   s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.7936177850*m-.0040720468*s,1.9779984951*l-2.4285922050*m+.4505937099*s,.0259040371*l+.7827717662*m-.8086757660*s];
 }
 function fromLab([L,a,b]){
  const l=(L+.3963377774*a+.2158037573*b)**3,
   m=(L-.1055613458*a-.0638541728*b)**3,
   s=(L-.0894841775*a-1.2914855480*b)**3;
  return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.7076147010*s].map(srgb);
 }
 const anchor=Object.fromEntries(Object.entries(hex).map(([k,v])=>[k,rgb(v)]));
 const labs=Object.fromEntries(Object.entries(anchor).map(([k,v])=>[k,lab(v)]));
 function tint(role,amount=1){
  if(role!=='high'&&role!=='low')return anchor[role].slice();
  if(amount<=0)return anchor.equal.slice();
  if(amount>=1)return anchor[role].slice();
  return fromLab(labs.equal.map((v,i)=>v+(labs[role][i]-v)*amount));
 }
 const entry=(role,bar,saturation=0)=>{
  const color=tint(role,saturation);
  return {role,bar:Number.isFinite(bar)?bar:null,label:labels[role],tint:color,css:css(color),saturation};
 };
 function pair(a,b,full=bench,fade=1){
  const good=[a,b].map(Number.isFinite);
  if(!good.every(Boolean))return [a,b].map((v,i)=>entry(good[i]?'unpaired':'missing',v));
  const d=a-b, magnitude=Math.abs(d),t=clamp((magnitude-small)/(full-small)),sat=Math.min(t*t*(3-2*t),clamp(fade));
  if(magnitude<=small)return [entry('equal',a),entry('equal',b)];
  return [entry(d>0?'high':'low',a,sat),entry(d<0?'high':'low',b,sat)];
 }
 function applyLegend(doc){
  for(const [key,value] of Object.entries(hex))doc.documentElement.style.setProperty('--pressure-'+key,value);
  doc.querySelectorAll('[data-pressure-ink]').forEach(i=>{const c=hex[i.dataset.pressureInk];i.style.setProperty('--chamber-ink',c);i.style.backgroundColor=c;});
  const samples=Array.from({length:13},(_,i)=>{const k=i/6-1;return css(tint(k>=0?'high':'low',Math.abs(k)))+' '+(i*100/12).toFixed(3)+'%'});
  doc.documentElement.style.setProperty('--pressure-ramp','linear-gradient(90deg,'+samples.join(',')+')');
 }

 // Display only: all durations below are simulation seconds, not browser frames.
 // Finite lease keeps seek/replay independent of UI history after a long weak-pressure phase.
 const motion=Object.freeze({
  corner:Object.freeze({release:1.5,enter:5,full:14,confirm:.12,lease:.20,tail:.10,average:.145,lead:.145,step:.020}),
  bench:Object.freeze({release:1,enter:3.5,full:9,confirm:.10,lease:.20,tail:.10,average:.130,lead:.115,step:.010})
 });
 const smooth=v=>{const x=clamp(v);return x*x*(3-2*x);};
 const span=c=>c.confirm+c.lease+c.tail+c.average+3*c.step;
 /* points = [{t, d}] in chronological simulation order.
    Give at least span(config) of history, or begin at real time zero.
    Numeric pressures are neither resampled nor filtered by this routine. */
 function appearance(points,c){
  const targets=[],eps=1e-8;
  let phase=0,generation=0,run=null,evidence=-Infinity,seed=0;
  for(let i=0;i<points.length;i++){
   const {t,d}=points[i],a=Math.abs(d),s=Number.isFinite(d)&&a>c.release?Math.sign(d):0;
   if(s!==phase){generation++;run=null;evidence=-Infinity;phase=s;}
   if(!s){run=null;evidence=-Infinity;targets.push({t,w:0,g:generation});continue;}
   const initial=i===0&&t<=eps&&a>=c.enter;
   const requested=smooth((a-c.release)/(c.full-c.release));
   if(a>=c.enter){
    if(run===null)run=t;
    if(initial||t>=run+c.confirm-eps)evidence=t;
   }else run=null;
   const lease=1-smooth((t-evidence-c.lease)/c.tail),w=requested*lease;
   if(initial)seed=w;
   targets.push({t,w,g:generation});
  }
  if(!phase||targets.length===0)return {sign:0,amount:0,waiting:true};
  const end=targets.at(-1),from=end.t-c.average;
  let area=targets[0].t<=eps&&from<0&&targets[0].g===end.g?seed*(-from):0;
  for(let i=1;i<targets.length;i++){
   const l=targets[i-1],r=targets[i];
   if(r.t<=from||r.g!==end.g||r.t<=l.t)continue;
   const lWeight=l.g===end.g?l.w:0, a=Math.max(l.t,from), w=lWeight+(r.w-lWeight)*(a-l.t)/(r.t-l.t);
   area+=(r.t-a)*(w+r.w)/2;
  }
  const d=points.at(-1).d,softStop=smooth((Math.abs(d)-c.release)/(c.enter-c.release));
  const amount=Math.min(clamp(area/c.average),softStop);
  return {sign:phase,amount,waiting:!end.w&&amount<.006};
 }
 function visualPair(a,b,shown){
  if(!shown)return pair(a,b,bench);
  const raw=pair(a,b,bench),d=a-b;
  if(!Number.isFinite(a)||!Number.isFinite(b))return raw;
  if(Math.abs(d)<=small)return raw.map(x=>({...x,paintState:'small'}));
  const amount=shown.sign===Math.sign(d)?shown.amount:0;
  return raw.map(x=>({...entry(x.role,x.bar,amount<.006?0:amount),paintState:amount<.006?'waiting':'colored'}));
 }
 // A known synthetic trajectory can start taking the outgoing color away before the current sign releases.
 // Look-ahead never gives the opposite color. Numeric pressure and rank are functions of this sample alone.
 function approach(now,future,c){
  const s=Math.sign(now.d);if(!s||Math.abs(now.d)<=c.release)return 0;
  let prior=now;
  for(let i=0;i<future.length;i++){
   const p=future[i];if(p.t-now.t>c.lead+c.step)break;
   if(p.d*s<=c.release&&prior.d*s>c.release){
    const q=future[i+1];
    if(!q||q.d*s<=c.release){
     const f=(prior.d*s-c.release)/((prior.d-p.d)*s),t=prior.t+(p.t-prior.t)*clamp(f);
     return smooth((t-now.t)/c.lead);
    }
   }
   prior=p;
  }
  return 1;
 }
 function series(points,c){
  let start=0;
  return points.map((p,i)=>{
   while(start<i&&points[start].t<p.t-span(c))start++;
   const result=appearance(points.slice(Math.max(0,start-1),i+1),c);
   if(!result.amount)return result;
   const ahead=points.slice(i+1,i+3+Math.ceil(c.lead/c.step));
   return {...result,amount:Math.min(result.amount,approach(p,ahead,c))};
  });
 }

 // A fixed scale for the pressure values supplied by each view; no assumption about gauge/absolute reference.
 // Reserve more perceptual contrast for the 10–55 bar range used most by the rigs.
 // All views use these same continuous anchors, including one fixed 0–110 bar legend.
 const oilScale=110,oilAnchors=[[0,'#EBCF98'],[11,'#E3BB7A'],[28,'#CE994F'],[46,'#AE6E32'],[74,'#8D5024'],[110,'#6F3C21']].map(([p,c])=>[p,lab(rgb(c))]);
 function oilTone(bar){
  if(!Number.isFinite(bar))return anchor.missing.slice();
  const p=clamp(bar/oilScale)*oilScale;
  let k=1;while(k<oilAnchors.length-1&&p>oilAnchors[k][0])k++;
  const [a,A]=oilAnchors[k-1],[b,B]=oilAnchors[k],f=(p-a)/(b-a);
  return fromLab(A.map((v,j)=>v+(B[j]-v)*f));
 }
 function oilPair(a,b,estimated){
  return pair(a,b).map((p,i)=>{
   const oilBar=Number.isFinite(p.bar)?(Number.isFinite(estimated?.[i])?estimated[i]:p.bar):null;
   const color=oilTone(oilBar);
   return {...p,oilBar,tint:color,css:css(color),colorMode:'absolute-oil'};
  });
 }
 // Unknown chamber mapping: same measured group mean in both chambers.
 // Insufficient data must never be styled as low pressure or treated as zero.
 function oilCircuitMean(a,b){
  if(!Number.isFinite(a)||!Number.isFinite(b))return null;
  const bar=(a+b)*.5,tint=oilTone(bar);
  return {bar,tint,css:css(tint)};
 }
 const oilTimeConstant=.09;
 function oilFilter(source,rows,stride,columns){
  // Causal material-only exponential response on timestamps. No change to time, pressure or record arrays.
  const m=columns.length,result=new Float32Array(rows*m),mean=new Float64Array(m);
  for(let i=0;i<rows;i++){
   const n=i*stride, step=i===0?1:-Math.expm1(-Math.max(0,source[n]-source[n-stride])/oilTimeConstant);
   for(let j=0;j<m;j++){
    const v=source[n+columns[j]];
    if(!Number.isFinite(v)){result[i*m+j]=NaN;mean[j]=NaN;continue;}
    mean[j]=i===0||!Number.isFinite(mean[j])?v:mean[j]+step*(v-mean[j]);result[i*m+j]=mean[j];
   }
  }
  return result;
 }
 function applyOilLegend(doc){
  const marks=[...new Set([...oilAnchors.map(([v])=>v),...Array.from({length:23},(_,i)=>i*oilScale/22)])].sort((a,b)=>a-b);
  const ramp=marks.map(p=>css(oilTone(p))+' '+(100*p/oilScale)+'%');
  doc.documentElement.style.setProperty('--oil-ramp','linear-gradient(90deg,'+ramp.join(',')+')');
 }
 // Filled cylinders have no free surface. Shimmer is optical only, not measured oil flow.
 // Phase depends on replay position, never on display time.
 const oilGLSL='vec3 oilMaterial(vec3 tint,vec3 n,vec3 v,float station,float time,float side,float depth){float facing=abs(dot(n,v));vec3 h=normalize(v+vec3(-.39,.67,.56));float spot=abs(dot(n,h));float broad=pow(spot,12.);float rim=smoothstep(.37,1.,abs(side));float sway=.046*sin(15.0*station)*cos(time*1.40);float u=(side+.31+sway)*4.1;float stripe=exp(-u*u);float ripple=sin(station*27.0)*cos(time*1.52)+.35*sin(station*42.0+.85)*sin(time*.93);vec3 glint=vec3(1.0,.88,.60)*(.035*broad+.071*stripe);return tint*(.88+.07*sqrt(facing)-.075*rim-.065*depth+.014*ripple)+glint;}';

 window.PressureInk=Object.freeze({hex,labels,small,bench,corner,pair,entry,tint,css,applyLegend,motion,span,appearance,approach,series,visualPair,oilScale,oilTone,oilPair,oilCircuitMean,oilFilter,oilTimeConstant,applyOilLegend,oilGLSL});
})();