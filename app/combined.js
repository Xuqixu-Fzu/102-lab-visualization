(() => {
'use strict';
const $=id=>document.getElementById(id), demo=window.suspensionDemo, clock=$('comboSeek');
const inputs={ack:{meta:ACK_META,bytes:ACK_BYTES,start:ACK_META.onset},crab:{meta:REPLAY_META,bytes:REPLAY_BYTES,start:4.19410628962396}};
let renderer=null,parts=null,loader=null,index=0,record='ack',cache={},steering,duration=demo.duration,
 playing=false,begin=0,base=0,speed=1,preset='isometric',last=null;
function choose(k){
 record=k;if(!cache[k])cache[k]=new Float64Array(CADRenderer.decode(inputs[k].bytes));steering=cache[k];
}
function selectFrame(t){
 const meta=inputs[record].meta,target=inputs[record].start+t;
 let lo=0,hi=meta.count-1;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(steering[m*8]<=target+1e-12)lo=m;else hi=m-1;}
 const i=lo*8;
 return {case:record,source:meta.record,sourceRow:lo+1,time:steering[i],target,alpha:steering[i+1],beta:steering[i+2],pressures:Array.from(steering.slice(i+3,i+7))};
}
function pause(){playing=false;$('comboPlay').textContent='▶ 同步播放';$('comboPlay').setAttribute('aria-pressed','false');}
function trace(i,draw=true){
 if(!steering)choose(record);
 index=Math.max(0,Math.min(demo.rows-1,Math.round(i)));
 const suspended=demo.sampleAt(index),f=selectFrame(suspended.t);last={clock:suspended.t,steering:f,suspension:suspended};
 clock.value=String(index);$('comboTime').textContent=suspended.t.toFixed(3);
 $('comboAlpha').textContent=f.alpha.toFixed(2);$('comboBeta').textContent=f.beta.toFixed(2);$('comboMM').textContent=suspended.roadMm.toFixed(2);$('comboRigState').textContent='中缸 '+suspended.midRelMm.toFixed(2)+' mm · 上端 '+suspended.loadMm.toFixed(2)+' mm';
 $('comboSrc').textContent=f.source+' · 源时刻 '+f.time.toFixed(6)+' s';
 const p=CADRenderer.pressureDisplay;
 p.chips($('comboSteerPressure'),['sp1','sp2'],f.pressures.slice(0,2));p.chips($('comboTiePressure'),['sph1','sph2'],f.pressures.slice(2,4));
 p.chips($('comboDemoPressure'),['A','B'],[suspended.pA,suspended.pB]);p.chips($('comboRoadPressure'),['A','B'],[suspended.roadPA,suspended.roadPB]);
 if(draw&&renderer&&parts)renderer.drawCombined(f.alpha,f.beta,f.pressures,suspended);
}
function step(t){
 if(!playing)return;const x=Math.min(duration,base+Math.max(0,t-begin)*speed/1000),i=Math.floor(x/demo.dt+1e-9);
 if(i!==index)trace(i);
 if(i>=demo.rows-1){pause();return;}
 requestAnimationFrame(step);
}
async function enter(){
 trace(index);
 if(renderer&&parts||loader)return;
 const el=$('comboError');el.hidden=false;el.textContent='载入 102 两套 CAD…';
 loader=(async()=>{
  if(typeof window.loadSuspensionAnimation!=='function')await new Promise((r,j)=>{
   const script=document.createElement('script');script.src='assets/geometry/suspension-animation.js';script.onload=r;script.onerror=()=>j(Error('悬架几何文件不可用'));document.head.append(script);
  });
  parts=await window.loadSuspensionAnimation();
  renderer=CADRenderer.create($('comboCanvas'),{combinedLabels:[$('comboTagSteer'),$('comboTagSusp')]});
  renderer.mountCombined(parts,demo.config);renderer.viewCombined(preset);
  el.hidden=true;trace(index);
 })().catch(e=>{renderer=null;parts=null;el.textContent='同屏 CAD 未加载；下方读数仍可回放。 '+e.message;console.error(e);}).finally(()=>{loader=null;});
 await loader;
}
$('comboPlay').onclick=()=>{
 if(playing){pause();return;}if(index>=demo.rows-1)trace(0);
 playing=true;begin=performance.now();base=demo.sampleAt(index).t;
 $('comboPlay').textContent='Ⅱ 暂停';$('comboPlay').setAttribute('aria-pressed','true');requestAnimationFrame(step);
};
$('comboReset').onclick=()=>{pause();trace(0);};
$('comboFocus').onclick=()=>{pause();trace(1/demo.dt);};
$('comboRecord').onchange=()=>{pause();choose($('comboRecord').value);trace(index);};
$('comboSpeed').onchange=()=>{begin=performance.now();base=demo.sampleAt(index).t;speed=Number($('comboSpeed').value);};
clock.max=String(demo.rows-1);clock.oninput=()=>{pause();trace(Number(clock.value));};
function viewTo(v){preset=v;$('comboIso').setAttribute('aria-pressed',String(v==='isometric'));$('comboFront').setAttribute('aria-pressed',String(v==='front'));if(renderer)renderer.viewCombined(preset);}
$('comboIso').onclick=()=>viewTo('isometric');$('comboFront').onclick=()=>viewTo('front');
$('comboCanvas').addEventListener('pointerdown',()=>{$('comboIso').setAttribute('aria-pressed','false');$('comboFront').setAttribute('aria-pressed','false');});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.combinedController={enter,pause};
window.combinedInspect=()=>({ready:Boolean(renderer&&parts),index,playing,preset,sourceParts:parts?.parts,turnTriangles:renderer?.triangleCount,last,
 cameraCount:1,camera:renderer?.combinedViewInfo(),canvasCount:document.querySelectorAll('#combinedPage .scene canvas').length});
const tab=new URLSearchParams(location.search).get('tab');
window.showLabView(['combined','steering','suspension','corner'].includes(tab)?tab:'combined');
})();
