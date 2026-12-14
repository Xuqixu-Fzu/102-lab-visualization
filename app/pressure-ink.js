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
 window.PressureInk=Object.freeze({hex,labels,small,bench,corner,pair,entry,tint,css,applyLegend});
})();