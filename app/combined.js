(() => {
'use strict';
const $=id=>document.getElementById(id), demo=window.suspensionDemo, clock=$('comboSeek'), search=new URLSearchParams(location.search);
const inputs={ack:{meta:ACK_META,bytes:ACK_BYTES,start:ACK_META.onset},crab:{meta:REPLAY_META,bytes:REPLAY_BYTES,start:4.19410628962396}};
const rigButtons=[['three','comboRigThree'],['five','comboRigFive']], views=[['isometric','comboIso'],['front','comboFront'],['suspension','comboSuspFocus']];
let renderer=null,parts=null,loader=null,index=0,record='ack',rig=['5','five'].includes(search.get('rig'))?'five':'three',
 cache={},steering,oilCache={},duration=demo.duration,playing=false,begin=0,base=0,speed=1,preset='isometric',last=null;
const showOil=$('comboOil');
function choose(k){
 record=k;if(!cache[k]){cache[k]=new Float64Array(CADRenderer.decode(inputs[k].bytes));oilCache[k]=PressureInk.oilFilter(cache[k],inputs[k].meta.count,8,[3,4,5,6]);}steering=cache[k];
}
function selectFrame(t){
 const meta=inputs[record].meta,target=inputs[record].start+t;
 let lo=0,hi=meta.count-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(steering[m*8]<=target+1e-12)lo=m;else hi=m-1;}
 const i=lo*8;
 return {case:record,source:meta.record,sourceRow:lo+1,time:steering[i],target,alpha:steering[i+1],beta:steering[i+2],pressures:Array.from(steering.slice(i+3,i+7)),oilBar:Array.from(oilCache[record].slice(lo*4,lo*4+4))};
}
const mm=(n,d=2)=>n.toFixed(d)+' mm';
const phase=v=>Math.abs(v)<.5?'近零速':v>0?'伸出':'缩回';
function pause(){playing=false;$('comboPlay').setAttribute('aria-label','播放');$('comboPlay').title='播放';$('comboPlay').setAttribute('aria-pressed','false');}
function trace(i,draw=true){
 if(!steering)choose(record);
 index=Math.max(0,Math.min(demo.rows-1,Math.round(i)));
 const suspended=demo.sampleAt(index,rig),f=selectFrame(suspended.t),five=rig==='five';
 for(const [i,key] of ['comboSpLabel','comboSphLabel'].entries()){
  const p=CADRenderer.pressureDisplay.pair(f.pressures[2*i],f.pressures[2*i+1],f.oilBar.slice(2*i,2*i+2));
  for(const [j,e] of [...$(key).querySelectorAll('b')].entries()){
   e.style.setProperty('--chamber-ink',p[j].css);e.textContent=Number.isFinite(p[j].bar)?p[j].bar.toFixed(1):'—';e.title=p[j].label+' · '+e.textContent+' bar';
  }
 }
 last={clock:suspended.t,steering:f,suspension:suspended};
 clock.value=String(index);clock.style.setProperty('--progress',100*index/(demo.rows-1)+'%');$('comboTime').textContent=suspended.t.toFixed(3);
 $('comboAlpha').textContent=f.alpha.toFixed(2);$('comboBeta').textContent=f.beta.toFixed(2);
 $('comboSrc').textContent=f.source+' · 源时间 '+f.time.toFixed(6)+' s';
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
 // The actual pairs are drawn in the cutaway comparison, never assigned to piston ends.
 // Mount card values only when the panel is visible, but also fill its initial/seek values.
 if($('comboReadDrawer').open||!playing){
  const p=CADRenderer.pressureDisplay;
  p.chips($('comboSteerPressure'),['sp1','sp2'],f.pressures.slice(0,2),f.oilBar.slice(0,2));
  p.chips($('comboTiePressure'),['sph1','sph2'],f.pressures.slice(2,4),f.oilBar.slice(2,4));
  if(five)for(const [s,label] of [['left','Left'],['right','Right']]){
   const b=suspended[s];
   p.chips($('combo'+label+'MidP'),['无杆','有杆'],[b.pA,b.pB],b.oil?.mid);
   p.chips($('combo'+label+'RoadP'),['无杆','有杆'],[b.roadPA,b.roadPB],b.oil?.road);
  }else{
   p.chips($('comboDemoPressure'),['无杆','有杆'],[suspended.pA,suspended.pB],suspended.oil?.mid);
   p.chips($('comboRoadPressure'),['无杆','有杆'],[suspended.roadPA,suspended.roadPB],suspended.oil?.road);
  }
 }
 if(draw&&renderer&&parts)renderer.drawCombined(f.alpha,f.beta,f.pressures,suspended,f.oilBar,f.time);
}
function step(t){
 if(!playing)return;const x=Math.min(duration,base+Math.max(0,t-begin)*speed/1000),i=Math.floor(x/demo.dt+1e-9);
 if(i!==index)trace(i);
 if(i>=demo.rows-1){pause();trace(index,false);return;}
 requestAnimationFrame(step);
}
function applyRig(){for(const [k,id] of rigButtons)$(id).setAttribute('aria-pressed',String(k===rig));document.documentElement.dataset.overviewRig=rig;}
function chooseRig(k){if(rig===k)return;rig=k;applyRig();trace(index);}
function viewTo(v){
 preset=v;for(const [k,id] of views)$(id).setAttribute('aria-pressed',String(k===v));
 if(renderer)renderer.viewCombined(preset);
}
async function enter(focus){
 if(focus)viewTo(focus);
 trace(index);
 if(renderer&&parts||loader)return;
 const el=$('comboError');el.hidden=false;el.textContent='载入两个台架 CAD…';
 loader=(async()=>{
  if(typeof window.loadSuspensionAnimation!=='function')await new Promise((r,j)=>{
   const script=document.createElement('script');script.src='assets/geometry/suspension-animation.js';script.onload=r;script.onerror=()=>j(Error('悬架几何文件不可用'));document.head.append(script);
  });
  const loaded=await Promise.all([window.loadSuspensionAnimation(),window.loadSteeringSupport?.()??null]);parts=loaded[0];
  renderer=CADRenderer.create($('comboCanvas'),{combinedLabels:[$('comboTagSteer'),$('comboTagSusp')],suspLabels:[...document.querySelectorAll('.suspMarker')],steerLabels:[$('comboSpLabel'),$('comboSphLabel')],steerLeaders:[$('spLeader'),$('sphLeader')],steerOilNote:$('steerOilNote')});
  renderer.mountCombined(parts,demo.config,preset,last,loaded[1]);
  if(!showOil.checked)renderer.showOil(false);
  el.hidden=true;trace(index,false);
 })().catch(e=>{renderer=null;parts=null;el.textContent='CAD 未加载；读数仍可回放。 '+e.message;console.error(e);}).finally(()=>{loader=null;});
 await loader;
}
$('comboPlay').onclick=()=>{
 if(playing){pause();trace(index,false);return;}if(index>=demo.rows-1)trace(0);
 playing=true;begin=performance.now();base=demo.sampleAt(index,rig).t;
 $('comboPlay').setAttribute('aria-label','暂停');$('comboPlay').title='暂停';$('comboPlay').setAttribute('aria-pressed','true');requestAnimationFrame(step);
};
$('comboReset').onclick=()=>{pause();trace(0);};
$('comboRecord').onchange=()=>{pause();choose($('comboRecord').value);trace(index);};
$('comboSpeed').onchange=()=>{begin=performance.now();base=demo.sampleAt(index,rig).t;speed=Number($('comboSpeed').value);};
showOil.addEventListener('change',()=>renderer?.showOil(showOil.checked));
clock.max=String(demo.rows-1);clock.oninput=()=>{pause();trace(Number(clock.value));};
$('comboReadDrawer').addEventListener('toggle',()=>{if($('comboReadDrawer').open)trace(index,false);});
for(const [k,id] of rigButtons)$(id).onclick=()=>chooseRig(k);
for(const [k,id] of views)$(id).onclick=()=>viewTo(k);
$('comboCanvas').addEventListener('pointerdown',()=>{for(const [,id] of views)$(id).setAttribute('aria-pressed','false');});
$('comboCanvas').addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();$('comboPlay').click()}else if(e.key==='1'||e.key==='2'||e.key==='3'){e.preventDefault();viewTo(views[+e.key-1][0])}});
$('comboReadDrawer').addEventListener('toggle',()=>{if($('comboReadDrawer').open)$('comboReadDrawer').scrollIntoView({block:'nearest',behavior:'instant'})});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.combinedController={enter,pause,chooseRig,viewTo};
window.combinedInspect=()=>({ready:Boolean(renderer&&parts),index,playing,preset,rig,sourceParts:parts?.parts,turnTriangles:renderer?.triangleCount,last,
 movement:last?CADRenderer.suspensionPose(last.suspension):null,
 pressureSections:renderer?.sections(),steeringProbes:renderer?.steeringProbes(),
 steeringCutaway:last?CADRenderer.cutawaySections(last.steering.alpha,last.steering.beta):null,
 cameraCount:1,camera:renderer?.combinedViewInfo(),canvasCount:document.querySelectorAll('#combinedPage .scene canvas').length});
applyRig();
})();