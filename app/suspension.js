(() => {
'use strict';
const $=id=>document.getElementById(id), dt=.01,end=12,n=Math.round(end/dt)+1;
const PD=CADRenderer.pressureDisplay, P=[0,PD.max], S=[-30,30];
const cfg={road:{x:.034192653,z:0,lo:.353,hi:.879,divider:.613,radius:.074},mid:{x:.034192653,z:0,lo:1.152,hi:1.629,divider:1.371,radius:.067}};
const data=Array.from({length:n},(_,i)=>{
 const t=i*dt,u=2*Math.PI*t/4,s=Math.sin(u),c=Math.cos(u),roadMm=Math.abs(s)<1e-14?0:30*s;
 return {i,t,mm:roadMm,roadMm,midRelMm:-roadMm,loadMm:0,pA:26-8*c+2*s,pB:22+7*c-2*s,roadPA:27+9*c+2*s,roadPB:25-7*c-2*s};
});
const peak=data.findIndex(x=>Math.abs(x.roadMm-S[1])<1e-9), trough=data.findIndex(x=>Math.abs(x.roadMm-S[0])<1e-9), roles={high:'高压',low:'低压',equal:'近等压',unpaired:'无对侧值',missing:'缺数'};
let mode='steering', current=0, player=false, clockStart=0, clockAt=0, rate=1, renderer=null, parts=null, loading=null, snap=null, view='detail';
const seek=$('suspSeek'), canvas=$('suspChart'), chart=canvas.getContext('2d'), scene=$('suspCanvas');
seek.max=String(n-1);$('suspAxisTitle').textContent='三缸纵向联动';$('suspRecords').textContent='合成演示 · 0–12 s · 100 Hz 样本';
$('suspModelNote').textContent='正弦路况为输入；上缸和上滑台保持中位，中缸随底杆补偿。两侧斜缸未联动。';
function paintChart(i) {
 const r=Math.min(2,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const W=Math.round(w*r),H=Math.round(h*r),L=43,R=w-46,T=23,B=h-24, dx=t=>L+(R-L)*t/end, dy=(v,range)=>B-(B-T)*(v-range[0])/(range[1]-range[0]);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;snap=null;}
 if(!snap){
  snap=document.createElement('canvas');snap.width=W;snap.height=H;
  const c=snap.getContext('2d');c.scale(r,r);c.font='11px "Microsoft YaHei",sans-serif';
  c.strokeStyle='#e1e9e8';c.fillStyle='#50686c';c.fillText('位移 mm',4,13);c.fillText('压力 bar',R-3,13);
  for(let k=0;k<=4;k++){
   const f=k/4,y=B-(B-T)*f;
   c.beginPath();c.moveTo(L,y);c.lineTo(R,y);c.stroke();
   c.fillText((S[0]+(S[1]-S[0])*f).toFixed(0),L-24,y+3);
   c.fillText((P[1]*f).toFixed(1),R+7,y+3);
  }
  for(let k=0;k<=6;k++){c.textAlign='center';c.fillText((2*k).toFixed(0)+' s',dx(2*k),h-6);}
  c.textAlign='left';
  const colors=['#137f75','#795eb5','#3e505b','#855375','#9c690c'],tags=['路况','补偿','负载中位','中缸A','中缸B'];
  ['roadMm','midRelMm','loadMm','pA','pB'].forEach((key,j)=>{
   c.strokeStyle=colors[j];c.fillStyle=colors[j];c.fillRect(L+10+j*70,7,11,3);c.fillText(tags[j],L+25+j*70,13);
   c.lineWidth=1.5;c.beginPath();for(const s of data){const x=dx(s.t),y=dy(s[key],j<3?S:P);if(s.i===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();
  });
 }
 chart.setTransform(1,0,0,1,0,0);chart.clearRect(0,0,W,H);chart.drawImage(snap,0,0);
 chart.setTransform(r,0,0,r,0,0);
 const s=data[i],x=dx(s.t);chart.setLineDash([4,3]);chart.strokeStyle='#142e39';chart.beginPath();chart.moveTo(x,T);chart.lineTo(x,B);chart.stroke();chart.setLineDash([]);
 [s.roadMm,s.midRelMm,s.loadMm,s.pA,s.pB].forEach((v,j)=>{chart.fillStyle=['#137f75','#795eb5','#3e505b','#855375','#9c690c'][j];chart.beginPath();chart.arc(x,dy(v,j<3?S:P),3.2,0,Math.PI*2);chart.fill();});
}
function draw(i){
 current=Math.max(0,Math.min(n-1,i));const f=data[current], pair=CADRenderer.cutawayStates([f.pA,f.pB,null,null]);
 seek.value=String(current);$('suspTime').textContent=f.t.toFixed(3);$('suspStroke').textContent=f.roadMm.toFixed(2);$('suspMid').textContent=f.midRelMm.toFixed(2);$('suspUpper').textContent=f.loadMm.toFixed(2);PD.chips($('suspRoadP'),['A','B'],[f.roadPA,f.roadPB]);
 for(const [letter,k,j] of [['A','pA',0],['B','pB',1]]){
  $('suspP'+letter).textContent=f[k].toFixed(2);PD.paint($('susp'+letter),pair[j]);
  $('suspRole'+letter).textContent=pair[j].label;
 }
 paintChart(current);if(renderer&&parts)renderer.drawSuspension(f);
 document.documentElement.dataset.suspFrame=String(current);
}
function pause(){player=false;$('suspPlay').textContent='▶ 播放';$('suspPlay').setAttribute('aria-pressed','false');}
function start(){
 if(player){pause();return;}if(current===n-1)draw(0);
 if(mode!=='suspension')return;player=true;clockStart=performance.now();clockAt=data[current].t;
 $('suspPlay').textContent='Ⅱ 暂停';$('suspPlay').setAttribute('aria-pressed','true');
 requestAnimationFrame(tick);
}
function tick(t){
 if(!player)return;const e=clockAt+Math.max(0,t-clockStart)*rate/1000;
 const i=Math.min(n-1,Math.floor(e/dt+1e-9));if(i!==current)draw(i);
 if(i===n-1){pause();return;}requestAnimationFrame(tick);
}
async function mount(){
 if(parts&&renderer)return;
 if(loading)return loading;
 const status=$('suspError');status.hidden=false;status.textContent='载入 102 悬架装配…';
 loading=(async()=>{
  if(typeof window.loadSuspensionAnimation!=='function')await new Promise((ok,bad)=>{
   const s=document.createElement('script');s.src='assets/geometry/suspension-animation.js';s.onload=ok;s.onerror=()=>bad(Error('悬架几何文件不可用'));document.head.append(s);
  });
  parts=await window.loadSuspensionAnimation();
  if(!['cyl-top-body','cyl-top-rod','cyl-mid-body','cyl-mid-rod','cyl-bottom-body','cyl-bottom-rod','carriage-upper'].every(g=>parts.some(m=>m.g===g)))throw Error('三缸关键分件未识别');
  renderer=CADRenderer.create(scene,{noDefault:true});
  renderer.mountSuspension(parts,cfg);renderer.viewSuspension(view);$('suspPill').textContent=view==='detail'?'上缸固定 · 中缸补偿 · 下缸输入':'102 原页装配 · 三缸关系演示';
  status.hidden=true;draw(current);
 })().catch(e=>{renderer=null;parts=null;status.textContent='悬架几何未加载，演示曲线仍可用。 '+e.message;console.error(e);})
 .finally(()=>{loading=null;});
 return loading;
}

const allPanels={steering:'steeringPage',suspension:'suspensionPage',combined:'combinedPage',corner:'cornerPage'};
const allModes={steering:'steerMode',suspension:'demoMode',combined:'combinedMode',corner:'cornerMode'};
const allTabs={steering:'tabSteering',suspension:'tabSuspension',combined:'tabCombined',corner:'tabCorner'};
const labels={
 steering:['转向台架联动验证','用同一份记录驱动车轮姿态、压力曲线和数值读数。'],
 suspension:['悬架台架联动演示','正弦路况为输入，上缸保持中位，中缸反向补偿。'],
 combined:['转向与悬架同屏回放','同一台相机、同一条时间轴，查看两套台架的运动与压力。'],
 corner:['车辆角单元联动演示','独立场景，查看车轮转向与悬架相对运动。']
};
function show(selected){
 if(!Object.hasOwn(allPanels,selected))return;
 if(mode!==selected){
  if(mode==='steering'&&window.replayInspect?.().playing)$('play').click();
  if(mode==='suspension')pause();
  if(mode==='combined')window.combinedController?.pause();
  if(mode==='corner')$('cornerFrame')?.contentWindow?.postMessage({type:'corner:pause'},'*');
  mode=selected;
 }
 for(const name of Object.keys(allPanels)){
  const on=name===mode;$(allPanels[name]).hidden=!on;$(allModes[name]).hidden=!on;$(allTabs[name]).setAttribute('aria-pressed',String(on));
 }
 $('pageTitle').textContent=labels[mode][0];$('pageSubtitle').textContent=labels[mode][1];
 if(mode==='suspension'){draw(current);mount();}
 if(mode==='combined')window.combinedController?.enter();
 if(mode==='corner'&&!$('cornerFrame').getAttribute('src'))$('cornerFrame').src='corner.html?embed=1';
 document.documentElement.dataset.labView=mode;
}
for(const name of Object.keys(allTabs))$(allTabs[name]).onclick=()=>show(name);
window.showLabView=show;
window.suspensionDemo={config:{...cfg},dt,duration:end,rows:n,sampleAt:i=>({...data[Math.max(0,Math.min(n-1,Math.round(i)))]})};
$('suspPlay').onclick=start;$('suspReset').onclick=()=>{pause();draw(0);};$('suspPeak').onclick=()=>{pause();draw(peak);};$('suspTrough').onclick=()=>{pause();draw(trough);};
$('suspOverall').onclick=()=>{view='overall';$('suspPill').textContent='102 原页装配 · 三缸关系演示';if(renderer&&parts)renderer.viewSuspension(view);};
$('suspDetail').onclick=()=>{view='detail';$('suspPill').textContent='上缸固定 · 中缸补偿 · 下缸输入';if(renderer&&parts)renderer.viewSuspension(view);};
seek.oninput=()=>{pause();draw(Number(seek.value));};
$('suspRate').onchange=()=>{clockStart=performance.now();clockAt=data[current].t;rate=Number($('suspRate').value);};
canvas.onclick=e=>{const rect=canvas.getBoundingClientRect();pause();draw(Math.round((e.clientX-rect.left-43)/(rect.width-89)*(n-1)));};
new ResizeObserver(()=>{snap=null;if(mode==='suspension')paintChart(current);}).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.suspensionInspect=()=>({mode,view,sample:{...data[current]},ready:Boolean(renderer&&parts),rows:n,playing:player,
 roles:CADRenderer.cutawayStates([data[current].pA,data[current].pB,null,null]).slice(0,2),peak,trough,source:'SYNTHETIC_DEMO',
 movement:CADRenderer.suspensionPose(data[current]),staticFrameY_m:0,sourceParts:parts&&parts.parts});
})();
