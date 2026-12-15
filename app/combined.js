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
 const {min,max}=CADRenderer.cameraZoom;
 return Math.abs(yaw)<=Math.PI+.00001&&pitch>=.08&&pitch<=1.567&&zoom>=min&&zoom<=max?{yaw,pitch,zoom}:null;
};
const cameraPan=value=>{
 const parts=value?.split(',');if(parts?.length!==3||parts.some(x=>!/^[-]?\d{1,2}(\.\d{1,6})?$/.test(x)))return null;
 const p=parts.map(Number);return Math.hypot(...p)<=8.00002?p:null;
};
const shareRoot='https://xuqixu-fzu.github.io/102-lab-visualization/';
const initFrame=safeInteger(search.get('frame'),demo.rows-1),sampleHint=safeInteger(search.get('sample'),Math.max(inputs.ack.meta.count,inputs.crab.meta.count),1);
let renderer=null,parts=null,loader=null,index=initFrame??0,record=search.get('record')==='crab'?'crab':'ack',rig=['5','five'].includes(search.get('rig'))?'five':'three',
 cache={},steering,duration=demo.duration,playing=false,begin=0,base=0,speed=['0.5','2'].includes(search.get('speed'))?Number(search.get('speed')):1,
 preset=sharedView?enumeratedView:search.get('tab')==='suspension'?'suspension':'isometric',last=null;
let initialOrbit=sharedView?sphereCamera(search.get('cam')):null;
if(initialOrbit)initialOrbit.pan=cameraPan(search.get('pan'));
let checkSample=initFrame!==null&&sampleHint!==null;
const supplyUI=$('comboSupplyMonitor'),supplyToggle=$('comboSupply');
const showOil=$('comboOil'),copyState=$('comboCopyState'),linkFallback=$('comboLinkFallback'),linkField=$('comboLinkField'),oilScale=$('comboSceneOilScale');
function choose(k){
 record=k;
 if(!cache[k]){
  const data=new Float64Array(CADRenderer.decode(inputs[k].bytes)),turns=new Float64Array(data.length/8);
  // Integrated rotation is a reproducible display phase, not a measured shaft angle.
  for(let row=1;row<turns.length;row++){
   const i=row*8, b=data[i+7],a=data[i-1],dt=data[i]-data[i-8];
   turns[row]=turns[row-1]+(Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>=0&&dt>0?(a+b)*.5*dt/60:0);
  }
  cache[k]={data,turns};
 }
 steering=cache[k].data;
}
function rowAt(t){
 let lo=0,hi=inputs[record].meta.count-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(steering[m*8]<=t+1e-12)lo=m;else hi=m-1;}
 return lo;
}
function selectFrame(t){
 const meta=inputs[record].meta,target=inputs[record].start+t,row=rowAt(target),i=row*8;
 return {case:record,source:meta.record,sourceRow:row+1,time:steering[i],target,ns:steering[i+7],alpha:steering[i+1],beta:steering[i+2],pressures:Array.from(steering.slice(i+3,i+7))};
}
function assistMotion(t){
 // Infer a rod-relative velocity cue from neighbouring recorded wheel positions and CAD, not pressure.
 const a=rowAt(t-.075)*8,b=rowAt(t+.075)*8,dt=steering[b]-steering[a];
 if(dt<=0)return {left:0,right:0,tie:0,active:null};
 const p=CADRenderer.pose(steering[a+1],steering[a+2]),q=CADRenderer.pose(steering[b+1],steering[b+2]);
 const [left,right]=q.strokes.map((x,i)=>(x-p.strokes[i])*1000/dt);
 // Axial shift of the same modeled tie piston used by the transparent section; not a measured flow or stroke.
 const tieShift=s=>Math.cos(s.tie.a)*(s.lTie.s[0]-s.tie.s[0])+Math.sin(s.tie.a)*(s.lTie.s[1]-s.tie.s[1]);
 const tie=(tieShift(q)-tieShift(p))*1000/dt;
 return {left,right,tie,active:left>3&&right<-3?'A':left<-3&&right>3?'B':null};
}
const demoPump={};
function pumpTrack(key,i){
 if(!demoPump[key]){
  const rpm=new Float64Array(demo.rows),turns=new Float64Array(demo.rows),v=new Float64Array(demo.rows);
  const frames=Array.from({length:demo.rows},(_,j)=>demo.sampleAt(j,key));const last=frames.length-1;
  for(let j=0;j<=last;j++){
   const a=Math.max(0,j-1),b=Math.min(last,j+1);
   v[j]=(frames[b].loadMm-frames[a].loadMm)/((b-a)*demo.dt);
   rpm[j]=PumpRig.rpm2(frames[j],v[j]);
   if(j>0)turns[j]=turns[j-1]+(rpm[j]+rpm[j-1])*.5*demo.dt/60;
  }
  demoPump[key]={rpm,v,turns};
 }
 const p=demoPump[key];return {demoRpm:p.rpm[i],loadV:p.v[i],demoTurns:p.turns[i]};
}
function updatePumpMonitor(s){
 for(const [i,id] of ['comboP1Rpm','comboP2Rpm'].entries()){
  const q=$(id),v=s.rpm[i];
  q.textContent=Number.isFinite(v)?v.toFixed(0):'—';
  q.parentElement.style.setProperty('--pump-level',(Number.isFinite(v)?Math.min(100,v/1600*100):0)+'%');
 }
}
const mm=(n,d=2)=>n.toFixed(d)+' mm';
const signedSpeed=n=>((n>=0?'+':'−')+Math.abs(n).toFixed(1)+' mm/s');
const phase=v=>Math.abs(v)<.5?'近零速':v>0?'伸出':'缩回';
function pause(){playing=false;renderer?.pauseSupply();$('comboPlay').setAttribute('aria-label','播放');$('comboPlay').title='播放';$('comboPlay').setAttribute('aria-pressed','false');}
function trace(i,draw=true){
 if(!steering)choose(record);
 index=Math.max(0,Math.min(demo.rows-1,Math.round(i)));
 const suspended=demo.sampleAt(index,rig),f=selectFrame(suspended.t),five=rig==='five';
 const assist=CADRenderer.steeringPressureGroup('assist',f.pressures),tie=CADRenderer.steeringPressureGroup('tie',f.pressures);
 for(const [key,group] of [['comboAssistLabel',assist],['comboTieLabel',tie]]){
  const p=CADRenderer.pressureDisplay.pair(...group.values);
  for(const [j,e] of [...$(key).querySelectorAll('.rpValues b')].entries()){
   e.style.setProperty('--chamber-ink',p[j].css);e.textContent=Number.isFinite(p[j].bar)?p[j].bar.toFixed(1):'—';e.title=p[j].label+' · '+e.textContent+' bar';
  }
 }
 const motion=assistMotion(f.time),move=v=>Math.abs(v)<=3?'近停':v>0?'伸':'缩';
 $('steerMotionCue').textContent='左'+move(motion.left)+' · 右'+move(motion.right)+'（CAD 估算）';
 const pair=CADRenderer.pressureDisplay.pair(...assist.values);
 const shown=pair[0].role==='high'?'A':pair[1].role==='high'?'B':null;
 $('comboSteerMotion').textContent='左杆 '+signedSpeed(motion.left)+' · 右杆 '+signedSpeed(motion.right)+
  (motion.active?'。若为主动驱动，'+motion.active+' 路预期高压':'。当前不判定主动高压侧')+
  (shown?'；录波显示 '+shown+' 路较高。':'；原测点压差小。');
 const supply=PumpRig.state({recRpm:f.ns,recTurns:cache[record].turns[f.sourceRow-1],...pumpTrack(rig,index),time:suspended.t,playing,frame:suspended,motion});
 updatePumpMonitor(supply);
 last={clock:suspended.t,steering:f,suspension:suspended,assistMotion:motion,supply};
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
 // A and B label the visual projection only; keep the exact original pressure channels and sample.
 // Mount card values only when the panel is visible, but also fill its initial/seek values.
 if($('comboReadDrawer').open||!playing){
  const p=CADRenderer.pressureDisplay;
  p.chips($('comboSteerPressure'),assist.channels.map((n,i)=>'AB'[i]+' · '+n),assist.values);
  p.chips($('comboTiePressure'),tie.channels.slice(),tie.values);
  if(five)for(const [s,label] of [['left','Left'],['right','Right']]){
   const b=suspended[s];
   p.chips($('combo'+label+'MidP'),['无杆','有杆'],[b.pA,b.pB],b.oil?.mid);
   p.chips($('combo'+label+'RoadP'),['无杆','有杆'],[b.roadPA,b.roadPB],b.oil?.road);
  }else{
   p.chips($('comboDemoPressure'),['无杆','有杆'],[suspended.pA,suspended.pB],suspended.oil?.mid);
   p.chips($('comboRoadPressure'),['无杆','有杆'],[suspended.roadPA,suspended.roadPB],suspended.oil?.road);
  }
 }
 if(draw&&renderer&&parts)renderer.drawCombined(f.alpha,f.beta,f.pressures,suspended,f.time,supply);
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
 supplyUI.hidden=preset==='suspension'||preset==='steering';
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
 const v=new URLSearchParams({tab:'combined',record,frame:String(index),sample:String(last.steering.sourceRow),view:preset,rig:rig==='five'?'5':'3',oil:showOil.checked?'1':'0',pumps:supplyToggle.checked?'1':'0',speed:String(speed)});
 const cam=renderer?.combinedViewInfo();
 if(cam?.customized){
  const yaw=Math.atan2(Math.sin(cam.yaw),Math.cos(cam.yaw));
  v.set('cam',[yaw,cam.pitch,cam.zoom].map(a=>a.toFixed(5)).join(','));
  if(cam.pan?.some(x=>Math.abs(x)>.000009))v.set('pan',cam.pan.map(a=>a.toFixed(5)).join(','));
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
  renderer=CADRenderer.create($('comboCanvas'),{combinedLabels:[$('comboTagSteer'),$('comboTagSusp')],suspLabels:[...document.querySelectorAll('.suspMarker')],steerLabels:[$('comboAssistLabel'),$('comboTieLabel')],steerLeaders:[$('assistLeader'),$('tieLeader')],steerOilNote:$('steerOilNote'),pumpTags:[$('comboP1Tag'),$('comboP2Tag')],pumpTrunkTags:[...document.querySelectorAll('[data-trunk]')],valveTags:[...document.querySelectorAll('[data-valve-tag]')],cameraChanged:()=>setViewUI(true)});
  renderer.mountCombined(parts,demo.config,preset,last,loaded[1],initialOrbit,showOil.checked,supplyToggle.checked);
  initialOrbit=null;el.hidden=true;trace(index,false);
 })().catch(e=>{renderer=null;parts=null;el.textContent='CAD 未加载；读数仍可回放。 '+e.message;console.error(e);}).finally(()=>{loader=null;});
 await loader;
}
$('comboPlay').onclick=()=>{
 if(playing){pause();trace(index,false);return;}if(index>=demo.rows-1)trace(0);
 playing=true;begin=performance.now();base=demo.sampleAt(index,rig).t;
 $('comboPlay').setAttribute('aria-label','暂停');$('comboPlay').title='暂停';$('comboPlay').setAttribute('aria-pressed','true');requestAnimationFrame(step);
};
$('comboReset').onclick=()=>{pause();renderer?.resetPan();trace(0);};
$('comboRecord').onchange=()=>{pause();$('comboSourceWarning').hidden=true;choose($('comboRecord').value);trace(index);};
$('comboSpeed').onchange=()=>{begin=performance.now();base=demo.sampleAt(index,rig).t;speed=Number($('comboSpeed').value);};
showOil.addEventListener('change',()=>{oilScale.hidden=!showOil.checked;renderer?.showOil(showOil.checked);});
$('comboCopyFrame').onclick=copyFrame;
supplyToggle.addEventListener('change',()=>renderer?.showSupply(supplyToggle.checked));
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
 pressureSections:renderer?.sections(),pumpScene:renderer?.supply(),steeringProbes:renderer?.steeringProbes(),steeringChambers:renderer?.steeringChambers(),
 steeringCutaway:last?CADRenderer.cutawaySections(last.steering.alpha,last.steering.beta,last.steering.pressures):null,
 cameraCount:1,camera:renderer?.combinedViewInfo(),canvasCount:document.querySelectorAll('#combinedPage .scene canvas').length});
supplyToggle.checked=search.get('pumps')!=='0';
showOil.checked=search.get('oil')!=='0';oilScale.hidden=!showOil.checked;$('comboRecord').value=record;$('comboSpeed').value=String(speed);
applyRig();setViewUI(Boolean(initialOrbit));
})();