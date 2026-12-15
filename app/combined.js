(() => {
'use strict';
const $=id=>document.getElementById(id), demo=window.suspensionDemo, clock=$('comboSeek'), search=new URLSearchParams(location.search);
const inputs={ack:{meta:ACK_META,bytes:ACK_BYTES,start:ACK_META.onset},crab:{meta:REPLAY_META,bytes:REPLAY_BYTES,start:4.19410628962396}};
const rigButtons=[['three','comboRigThree'],['five','comboRigFive']], views=[['isometric','comboIso'],['front','comboFront'],['suspension','comboSuspFocus'],['steering','comboSteerFocus']];
const isPreset=v=>views.some(([key])=>key===v);
const enumeratedView=search.get('view'),sharedView=isPreset(enumeratedView);
const safeInteger=(value,max,min=0)=>{if(value===null||!/^\d{1,8}$/.test(value))return null;const n=Number(value);return n>=min&&n<=max?n:null;};
const sphereCamera=value=>{
 const token=value?.split(',');if(token?.length!==3||token.some(v=>!/^[-]?\d{1,2}(\.\d{1,6})?$/.test(v)))return null;
 const [yaw,pitch,zoom]=token.map(Number);
 return Math.abs(yaw)<=Math.PI+.00001&&pitch>=.08&&pitch<=1.567&&zoom>=.45&&zoom<=2.8?{yaw,pitch,zoom}:null;
};
const shareRoot='https://xuqixu-fzu.github.io/102-lab-visualization/';
const initFrame=safeInteger(search.get('frame'),demo.rows-1),sampleHint=safeInteger(search.get('sample'),Math.max(inputs.ack.meta.count,inputs.crab.meta.count),1);
let renderer=null,parts=null,loader=null,index=initFrame??0,record=search.get('record')==='crab'?'crab':'ack',rig=['5','five'].includes(search.get('rig'))?'five':'three',
 cache={},steering,duration=demo.duration,playing=false,begin=0,base=0,speed=['0.5','2'].includes(search.get('speed'))?Number(search.get('speed')):1,
 preset=sharedView?enumeratedView:search.get('tab')==='suspension'?'suspension':'isometric',last=null;
let initialOrbit=sharedView?sphereCamera(search.get('cam')):null,checkSample=initFrame!==null&&sampleHint!==null;
const showOil=$('comboOil'),copyState=$('comboCopyState'),linkFallback=$('comboLinkFallback'),linkField=$('comboLinkField'),oilScale=$('comboSceneOilScale');
function choose(k){
 record=k;if(!cache[k])cache[k]=new Float64Array(CADRenderer.decode(inputs[k].bytes));steering=cache[k];
}
function selectFrame(t){
 const meta=inputs[record].meta,target=inputs[record].start+t;
 let lo=0,hi=meta.count-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(steering[m*8]<=target+1e-12)lo=m;else hi=m-1;}
 const i=lo*8;
 return {case:record,source:meta.record,sourceRow:lo+1,time:steering[i],target,alpha:steering[i+1],beta:steering[i+2],pressures:Array.from(steering.slice(i+3,i+7))};
}
const mm=(n,d=2)=>n.toFixed(d)+' mm';
const phase=v=>Math.abs(v)<.5?'近零速':v>0?'伸出':'缩回';
function pause(){playing=false;$('comboPlay').setAttribute('aria-label','播放');$('comboPlay').title='播放';$('comboPlay').setAttribute('aria-pressed','false');}
function trace(i,draw=true){
 if(!steering)choose(record);
 index=Math.max(0,Math.min(demo.rows-1,Math.round(i)));
 const suspended=demo.sampleAt(index,rig),f=selectFrame(suspended.t),five=rig==='five';
 for(const [i,key] of ['comboSpLabel','comboSphLabel'].entries()){
   const a=f.pressures[2*i],b=f.pressures[2*i+1],p=CADRenderer.pressureDisplay.pair(a,b),mean=PressureInk.oilCircuitMean(a,b);
  const meanLabel=$(key).querySelector('.rpMean');meanLabel.textContent=mean?mean.bar.toFixed(1):'—';
  meanLabel.style.setProperty('--chamber-ink',mean?.css??'var(--pressure-missing)');
  for(const [j,e] of [...$(key).querySelectorAll('.rpValues b')].entries()){
   e.style.setProperty('--chamber-ink',p[j].css);e.textContent=Number.isFinite(p[j].bar)?p[j].bar.toFixed(1):'—';e.title=p[j].label+' · '+e.textContent+' bar';
  }
 }
 last={clock:suspended.t,steering:f,suspension:suspended};
 clock.value=String(index);clock.style.setProperty('--progress',100*index/(demo.rows-1)+'%');$('comboTime').textContent=suspended.t.toFixed(3);
 $('comboAlpha').textContent=f.alpha.toFixed(2);$('comboBeta').textContent=f.beta.toFixed(2);
 $('comboSrc').textContent=f.source;
 $('comboReadClock').textContent=suspended.t.toFixed(3)+' s';$('comboSourceClock').textContent=f.time.toFixed(6)+' s';
 $('comboSourceRow').textContent='第 '+f.sourceRow+' 行';
 if(checkSample){checkSample=false;if(sampleHint!==f.sourceRow){const note=$('comboSourceWarning');note.hidden=false;note.textContent='链接标记的样本与当前记录不一致。以当前原始行号为准。';}}
 $('comboTagSteer').textContent='转向 · '+(record==='ack'?'REC613':'REC611');
 $('comboTagSusp').textContent='悬架 · '+(five?'五缸':'三缸')+'演示';$('comboTagSusp').title=five?'五缸上滑台可移动 · 演示非实测':'三缸中央联动 · 演示非实测';
 $('comboRigReadTitle').textContent=$('comboTagSusp').textContent;
 $('comboThreeRead').hidden=five;$('comboFiveRead').hidden=!five;
 const sum=five?'上滑台 '+mm(suspended.loadMm,1):'路况缸 '+mm(suspended.roadMm,1);
 $('comboReadSummary').textContent='左轮 '+f.alpha.toFixed(1)+'° · 右轮 '+f.beta.toFixed(1)+'° · '+sum;
 if(five){
  $('comboUpper').textContent=suspended.loadMm.toFixed(2);
  for(const [s,label] of [['left','Left'],['right','Right']]){
   const b=suspended[s];$('combo'+label+'Travel').textContent='路况 '+phase(b.roadVelocity)+' '+mm(b.roadMm)+' · 悬架 '+phase(b.midVelocity)+' '+mm(b.midRelMm);
  }
 }else{
  $('comboMM').textContent=suspended.roadMm.toFixed(2);
  $('comboRigState').textContent=phase(suspended.roadVelocity)+' · 悬架缸 '+phase(suspended.midVelocity)+' '+mm(suspended.midRelMm)+' · 负载缸中位';
 }
 // Raw labels are unchanged; the shared group mean is a visual reference only, not a measured chamber.
 // Mount card values only when the panel is visible, but also fill its initial/seek values.
 if($('comboReadDrawer').open||!playing){
  const p=CADRenderer.pressureDisplay;
  p.chips($('comboSteerPressure'),['sp1','sp2'],f.pressures.slice(0,2));
  p.chips($('comboTiePressure'),['sph1','sph2'],f.pressures.slice(2,4));
  if(five)for(const [s,label] of [['left','Left'],['right','Right']]){
   const b=suspended[s];
   p.chips($('combo'+label+'MidP'),['无杆','有杆'],[b.pA,b.pB],b.oil?.mid);
   p.chips($('combo'+label+'RoadP'),['无杆','有杆'],[b.roadPA,b.roadPB],b.oil?.road);
  }else{
   p.chips($('comboDemoPressure'),['无杆','有杆'],[suspended.pA,suspended.pB],suspended.oil?.mid);
   p.chips($('comboRoadPressure'),['无杆','有杆'],[suspended.roadPA,suspended.roadPB],suspended.oil?.road);
  }
 }
 if(draw&&renderer&&parts)renderer.drawCombined(f.alpha,f.beta,f.pressures,suspended,f.time);
}
function step(t){
 if(!playing)return;const x=Math.min(duration,base+Math.max(0,t-begin)*speed/1000),i=Math.floor(x/demo.dt+1e-9);
 if(i!==index)trace(i);
 if(i>=demo.rows-1){pause();trace(index,false);return;}
 requestAnimationFrame(step);
}
function applyRig(){for(const [k,id] of rigButtons)$(id).setAttribute('aria-pressed',String(k===rig));document.documentElement.dataset.overviewRig=rig;}
function chooseRig(k){if(rig===k)return;rig=k;applyRig();trace(index);}
function setViewUI(custom=false){
 $('combinedPage').dataset.benchView=preset;
 for(const [k,id] of views)$(id).setAttribute('aria-pressed',String(!custom&&k===preset));
}
function viewTo(v){
 if(!isPreset(v))return;preset=v;initialOrbit=null;setViewUI();
 if(renderer)renderer.viewCombined(preset);
}
function frameLink(){
 if(!last)return null;
 const page=new URL(location.protocol==='file:'?shareRoot:location.href);
 page.search='';page.hash='';page.username='';page.password='';
 const v=new URLSearchParams({tab:'combined',record,frame:String(index),sample:String(last.steering.sourceRow),view:preset,rig:rig==='five'?'5':'3',oil:showOil.checked?'1':'0',speed:String(speed)});
 const cam=renderer?.combinedViewInfo();
 if(cam?.customized){
  const yaw=Math.atan2(Math.sin(cam.yaw),Math.cos(cam.yaw));
  v.set('cam',[yaw,cam.pitch,cam.zoom].map(a=>a.toFixed(5)).join(','));
 }
 page.search=v.toString();return page.href;
}
async function copyFrame(){
 const url=frameLink();if(!url)return;
 linkFallback.hidden=true;copyState.textContent='';
 try{
  if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');
  await navigator.clipboard.writeText(url);copyState.textContent='已复制当前帧链接';
 }catch{
  linkField.value=url;linkFallback.hidden=false;linkField.focus({preventScroll:true});linkField.select();
  copyState.textContent='无法直接复制，已选中链接。';
 }
}
async function enter(focus){
 if(focus&&!sharedView&&preset!==focus)viewTo(focus);
 trace(index);
 if(renderer&&parts||loader)return;
 const el=$('comboError');el.hidden=false;el.textContent='载入两个台架 CAD…';
 loader=(async()=>{
  if(typeof window.loadSuspensionAnimation!=='function')await new Promise((r,j)=>{
   const script=document.createElement('script');script.src='assets/geometry/suspension-animation.js';script.onload=r;script.onerror=()=>j(Error('悬架几何文件不可用'));document.head.append(script);
  });
  const loaded=await Promise.all([window.loadSuspensionAnimation(),window.loadSteeringSupport?.()??null]);parts=loaded[0];
  renderer=CADRenderer.create($('comboCanvas'),{combinedLabels:[$('comboTagSteer'),$('comboTagSusp')],suspLabels:[...document.querySelectorAll('.suspMarker')],steerLabels:[$('comboSpLabel'),$('comboSphLabel')],steerLeaders:[$('spLeader'),$('sphLeader')],steerOilNote:$('steerOilNote'),cameraChanged:()=>setViewUI(true)});
  renderer.mountCombined(parts,demo.config,preset,last,loaded[1],initialOrbit,showOil.checked);
  initialOrbit=null;el.hidden=true;trace(index,false);
 })().catch(e=>{renderer=null;parts=null;el.textContent='CAD 未加载；读数仍可回放。 '+e.message;console.error(e);}).finally(()=>{loader=null;});
 await loader;
}
$('comboPlay').onclick=()=>{
 if(playing){pause();trace(index,false);return;}if(index>=demo.rows-1)trace(0);
 playing=true;begin=performance.now();base=demo.sampleAt(index,rig).t;
 $('comboPlay').setAttribute('aria-label','暂停');$('comboPlay').title='暂停';$('comboPlay').setAttribute('aria-pressed','true');requestAnimationFrame(step);
};
$('comboReset').onclick=()=>{pause();trace(0);};
$('comboRecord').onchange=()=>{pause();$('comboSourceWarning').hidden=true;choose($('comboRecord').value);trace(index);};
$('comboSpeed').onchange=()=>{begin=performance.now();base=demo.sampleAt(index,rig).t;speed=Number($('comboSpeed').value);};
showOil.addEventListener('change',()=>{oilScale.hidden=!showOil.checked;renderer?.showOil(showOil.checked);});
$('comboCopyFrame').onclick=copyFrame;
linkField.addEventListener('click',()=>linkField.select());
clock.max=String(demo.rows-1);clock.oninput=()=>{pause();trace(Number(clock.value));};
$('comboReadDrawer').addEventListener('toggle',()=>{if($('comboReadDrawer').open)trace(index,false);});
for(const [k,id] of rigButtons)$(id).onclick=()=>chooseRig(k);
for(const [k,id] of views)$(id).onclick=()=>viewTo(k);
$('comboCanvas').addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();$('comboPlay').click()}else if(/^[1-4]$/.test(e.key)){e.preventDefault();viewTo(views[Number(e.key)-1][0])}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.combinedController={enter,pause,chooseRig,viewTo};
window.combinedInspect=()=>({ready:Boolean(renderer&&parts),index,playing,preset,rig,speed,sourceParts:parts?.parts,turnTriangles:renderer?.triangleCount,last,
 movement:last?CADRenderer.suspensionPose(last.suspension):null,
 pressureSections:renderer?.sections(),steeringProbes:renderer?.steeringProbes(),steeringChambers:renderer?.steeringChambers(),
 steeringCutaway:last?CADRenderer.cutawaySections(last.steering.alpha,last.steering.beta,last.steering.pressures):null,
 cameraCount:1,camera:renderer?.combinedViewInfo(),canvasCount:document.querySelectorAll('#combinedPage .scene canvas').length});
showOil.checked=search.get('oil')!=='0';oilScale.hidden=!showOil.checked;$('comboRecord').value=record;$('comboSpeed').value=String(speed);
applyRig();setViewUI(Boolean(initialOrbit));
})();