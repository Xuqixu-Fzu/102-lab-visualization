(() => {
'use strict';
const $=id=>document.getElementById(id), dt=.01,end=12,n=Math.round(end/dt)+1;
const PD=CADRenderer.pressureDisplay, P=[0,PD.max], S=[-30,30];
const cfg={road:{x:.034192653,z:0,lo:.353,hi:.879,divider:.613,radius:.074},mid:{x:.034192653,z:0,lo:1.152,hi:1.629,divider:1.371,radius:.067}};
const drive=(v,base,swing,speed)=>window.DemoPressure.pair(v,base,swing,speed);
const omega=2*Math.PI/4;
const threeData=Array.from({length:n},(_,i)=>{
 const t=i*dt,u=omega*t,d=30*Math.sin(u),v=30*omega*Math.cos(u),roadMm=Math.abs(d)<1e-14?0:d;
 const mid=drive(-v,25,12,26),road=drive(v,28,13,26);
 return {i,t,mm:roadMm,roadMm,midRelMm:-roadMm,loadMm:0,pA:mid.cap,pB:mid.rod,roadPA:road.cap,roadPB:road.rod,midVelocity:-v,roadVelocity:v};
});
const fiveFrame=t=>{
 const u=omega*t,left=27*Math.sin(u),right=20*(.38*Math.sin(u)+.62*Math.sin(2*u));
 return {configuration:'five',left:{roadMm:Math.abs(left)<1e-12?0:left},right:{roadMm:Math.abs(right)<1e-12?0:right}};
};
const fiveData=Array.from({length:n},(_,i)=>{
 const t=i*dt,frame=fiveFrame(t),pose=CADRenderer.suspensionPose(frame);
 // Relative pin-to-pin span, including the movement of both lower pins and the free slider.
 const h=.001, before=CADRenderer.suspensionPose(fiveFrame(t-h)),after=CADRenderer.suspensionPose(fiveFrame(t+h));
 const branch=side=>{
  const lo=before.branches[side],hi=after.branches[side];
  const mv=(hi.relativeMm-lo.relativeMm)/(2*h),rv=(hi.roadMm-lo.roadMm)/(2*h),mid=drive(mv,25,12,15),road=drive(rv,28,13,31);
  return {...frame[side],midRelMm:pose.branches[side].relativeMm,midVelocity:mv,roadVelocity:rv,pA:mid.cap,pB:mid.rod,roadPA:road.cap,roadPB:road.rod};
 };
 return {configuration:'five',i,t,loadMm:pose.upperRelativeMm,left:branch('left'),right:branch('right')};
});
const ink=window.PressureInk,tones={};
function frameWithInk(frames,idx,five){
 const key=five?'five':'three';
 if(!tones[key]){
  tones[key]={};for(const side of five?['left','right']:['solo']){
   const values=(a,b)=>frames.map(f=>{const v=five?f[side]:f;return {t:f.t,d:v[a]-v[b]};});
   tones[key][side]={mid:ink.series(values('pA','pB'),ink.motion.bench),road:ink.series(values('roadPA','roadPB'),ink.motion.bench)};
  }
 }
 const result=side=>({mid:tones[key][side].mid[idx],road:tones[key][side].road[idx]}),f=frames[idx];
 return five?{...f,left:{...f.left,ink:result('left')},right:{...f.right,ink:result('right')}}:{...f,ink:result('solo')};
}
const spec={
 three:{
  title:'中央三缸 · 联动',axis:'三缸纵向联动',desc:'中央串联：负载缸、悬架缸与路况缸。',
  subtitle:'路况缸输入，悬架缸反向补偿，上部负载缸保持中位。',
  detail:'上缸固定 · 中缸补偿 · 下缸输入',overall:'102 CAD 装配 · 中央三缸',chart:'路况输入、悬架补偿与负载中位',
  groups:[['上 · 负载缸','中位'],['中 · 悬架缸','反向补偿'],['下 · 路况缸','位移输入']],
  note:'上缸和上滑台保持中位；中缸缸体随下缸杆移动，侧向缸不参与。',
  channels:[['路况输入','#137f75',f=>f.roadMm],['悬架补偿','#795eb5',f=>f.midRelMm],['负载中位','#3e505b',f=>f.loadMm],['悬架 A 腔','#855375',f=>f.pA,true],['悬架 B 腔','#9c690c',f=>f.pB,true]]
 },
 five:{
  title:'五缸 · 左右双支路',axis:'双路输入与补偿',desc:'中央负载缸 + 左右悬架缸 + 左右路况缸。',
  subtitle:'左右路况分别输入；上滑台与负载杆沿固定导杆随动，由中位起步。',
  detail:'共用上滑台可移动 · 导杆固定',overall:'102 CAD 装配 · 五缸双路',chart:'左右路况、悬架缸行程与上滑台位移',
  groups:[['上 · 负载缸','缸体固定 · 杆随动'],['左右斜置 · 悬架缸','上下铰随动'],['左右竖置 · 路况缸','独立输入'],['橙环：活动滑套','浅色刻线：示意边界']],
  note:'上滑台、负载杆和两侧上铰同移；原 CAD 导杆固定，行程边界仅作演示。',
  channels:[['左路况','#137f75',f=>f.left.roadMm],['右路况','#345a9c',f=>f.right.roadMm],['左补偿','#795eb5',f=>f.left.midRelMm],['右补偿','#9c690c',f=>f.right.midRelMm],['上滑台','#a14f23',f=>f.loadMm]]
 }
};
const query=new URL(location.href).searchParams;
let rig=['5','five'].includes(query.get('rig'))?'five':'three', mode='steering',current=0,player=false,clockStart=0,clockAt=0,rate=1,renderer=null,parts=null,loading=null,snap=null,view='detail';
const activeData=(name=rig)=>name==='five'?fiveData:threeData;
const extrema=()=>{
 const values=activeData(),k=f=>rig==='five'?f.left.roadMm:f.roadMm;
 let max=0,min=0;for(let i=1;i<values.length;i++){if(k(values[i])>k(values[max])+1e-9)max=i;if(k(values[i])<k(values[min])-1e-9)min=i;}
 return {peak:max,trough:min};
};
const seek=$('suspSeek'), canvas=$('suspChart'), chart=canvas.getContext('2d'), scene=$('suspCanvas');
seek.max=String(n-1);
function describe(){
 const conf=spec[rig],five=rig==='five';
 $('suspCfgThree').setAttribute('aria-pressed',String(!five));$('suspCfgFive').setAttribute('aria-pressed',String(five));
 $('suspThreeStroke').hidden=five;$('suspThreeReads').hidden=five;$('suspFiveReads').hidden=!five;
 $('suspConfigDesc').textContent=conf.desc;$('suspViewTitle').textContent=conf.title;
 $('suspAxisTitle').textContent=conf.axis;$('suspModelNote').textContent=conf.note;
 $('suspRecords').textContent='合成演示 · 0–12 s · 100 Hz'+(five?' · 正/负峰取左路':'');
 $('suspChartTitle').textContent=conf.chart;$('suspPill').textContent=conf[view];
 $('suspBenchRoles').replaceChildren(...conf.groups.map(([title,label],i)=>{
  const span=document.createElement('span'),b=document.createElement('b');b.textContent=label;
  span.append(title+' ',b);if(five&&i===3)span.className='limitLegend';return span;
 }));
 $('suspChartLegend').replaceChildren(...conf.channels.map(([title,color])=>{
  const span=document.createElement('span'),i=document.createElement('i');i.style.backgroundColor=color;span.append(i,title);return span;
 }));
 document.documentElement.dataset.suspRig=rig;
 if(mode==='suspension')$('pageSubtitle').textContent=conf.subtitle;
}
describe();
function paintChart(i) {
 const r=Math.min(2,devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const channels=spec[rig].channels,data=activeData();
 const W=Math.round(w*r),H=Math.round(h*r),L=43,R=w-46,T=23,B=h-24, dx=t=>L+(R-L)*t/end, dy=(v,range)=>B-(B-T)*(v-range[0])/(range[1]-range[0]);
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;snap=null;}
 if(!snap){
  snap=document.createElement('canvas');snap.width=W;snap.height=H;
  const c=snap.getContext('2d');c.scale(r,r);c.font='11px "Microsoft YaHei",sans-serif';
  c.strokeStyle='#e1e9e8';c.fillStyle='#50686c';c.fillText('位移 mm',4,13);if(rig==='three')c.fillText('压力 bar',R-3,13);
  for(let k=0;k<=4;k++){
   const f=k/4,y=B-(B-T)*f;
   c.beginPath();c.moveTo(L,y);c.lineTo(R,y);c.stroke();
   c.fillText((S[0]+(S[1]-S[0])*f).toFixed(0),L-24,y+3);
   if(rig==='three')c.fillText((P[1]*f).toFixed(0),R+7,y+3);
  }
  for(let k=0;k<=6;k++){c.textAlign='center';c.fillText((2*k).toFixed(0)+' s',dx(2*k),h-6);}
  c.textAlign='left';
  channels.forEach(([,color,value,pressure],j)=>{
   c.strokeStyle=color;c.fillStyle=color;c.lineWidth=j<2?1.75:1.5;
   c.setLineDash(rig==='five'&&(j===2||j===3)?[5,3]:[]);
   c.beginPath();for(const s of data){const x=dx(s.t),y=dy(value(s),pressure?P:S);if(s.i===0)c.moveTo(x,y);else c.lineTo(x,y);}c.stroke();
  });c.setLineDash([]);
 }
 chart.setTransform(1,0,0,1,0,0);chart.clearRect(0,0,W,H);chart.drawImage(snap,0,0);
 chart.setTransform(r,0,0,r,0,0);
 const s=data[i],x=dx(s.t);chart.setLineDash([4,3]);chart.strokeStyle='#142e39';chart.beginPath();chart.moveTo(x,T);chart.lineTo(x,B);chart.stroke();chart.setLineDash([]);
 channels.forEach(([,color,value,pressure])=>{chart.fillStyle=color;chart.beginPath();chart.arc(x,dy(value(s),pressure?P:S),3.2,0,Math.PI*2);chart.fill();});
}
function draw(i){
 current=Math.max(0,Math.min(n-1,i));const f=frameWithInk(activeData(),current,rig==='five');
 seek.value=String(current);$('suspTime').textContent=f.t.toFixed(3);
 if(rig==='five'){
  $('suspFiveUpper').textContent=(f.loadMm>.004?'+':'')+f.loadMm.toFixed(2);
  for(const [raw,label] of [['left','Left'],['right','Right']]){
   const b=f[raw];$('susp'+label+'Road').textContent=b.roadMm.toFixed(2);$('susp'+label+'Mid').textContent=b.midRelMm.toFixed(2);
   PD.chips($('susp'+label+'MidP'),['A','B'],[b.pA,b.pB],b.ink.mid);
   PD.chips($('susp'+label+'RoadP'),['A','B'],[b.roadPA,b.roadPB],b.ink.road);
  }
 }else{
  const pair=ink.visualPair(f.pA,f.pB,f.ink.mid);
  $('suspStroke').textContent=f.roadMm.toFixed(2);$('suspMid').textContent=f.midRelMm.toFixed(2);$('suspUpper').textContent=f.loadMm.toFixed(2);
  PD.chips($('suspRoadP'),['A','B'],[f.roadPA,f.roadPB],f.ink.road);
  for(const [letter,k,j] of [['A','pA',0],['B','pB',1]]){
   $('suspP'+letter).textContent=f[k].toFixed(2);PD.paint($('susp'+letter),pair[j]);$('suspRole'+letter).textContent=pair[j].label;
  }
 }
 paintChart(current);if(renderer&&parts)renderer.drawSuspension(f);
 document.documentElement.dataset.suspFrame=String(current);
}
function pause(){player=false;$('suspPlay').textContent='▶ 播放';$('suspPlay').setAttribute('aria-pressed','false');}
function start(){
 if(player){pause();return;}if(current===n-1)draw(0);
 if(mode!=='suspension')return;player=true;clockStart=performance.now();clockAt=activeData()[current].t;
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
  const required=['cyl-top-body','cyl-top-rod','cyl-mid-body','cyl-mid-rod','cyl-bottom-body','cyl-bottom-rod','carriage-upper',
   ...['left','right'].flatMap(k=>['cyl-'+k+'-body','cyl-'+k+'-rod','cyl-'+k+'-link-body','cyl-'+k+'-link-rod','clevis-'+k+'-lower','clevis-'+k+'-upper'])];
  if(!required.every(g=>parts.some(m=>m.g===g)))throw Error('三缸或五缸的关键 CAD 分件未识别');
  renderer=CADRenderer.create(scene,{noDefault:true});
  renderer.mountSuspension(parts,cfg);draw(current);renderer.viewSuspension(view);
  status.hidden=true;
 })().catch(e=>{renderer=null;parts=null;status.textContent='悬架几何未加载，演示曲线仍可用。 '+e.message;console.error(e);})
 .finally(()=>{loading=null;});
 return loading;
}

// Legacy view URLs redirect into the shared overview. Old markup remains inert.
const panels={combined:'combinedPage',corner:'cornerPage'};
const tabs={combined:'tabCombined',corner:'tabCorner'};
const titles={combined:['台架总览','转向台架和悬架台架，同一视图。'],
 corner:['车辆角单元','单轮转向、路面和悬架联动。']};
function show(requested){
 const modeNext=requested==='corner'?'corner':'combined';
 if(mode!==modeNext){
  if(mode==='combined')window.combinedController?.pause();
  if(mode==='corner')$('cornerFrame')?.contentWindow?.postMessage({type:'corner:pause'},'*');
  mode=modeNext;
 }
 for(const name of Object.keys(panels)){
  const on=name===mode;$(panels[name]).hidden=!on;$(tabs[name]).setAttribute('aria-pressed',String(on));
 }
 $('pageTitle').textContent=titles[mode][0];$('pageSubtitle').textContent=titles[mode][1];
 if(mode==='combined'){
  window.benchFocus=requested==='suspension'?'suspension':undefined;
  if(window.combinedController)window.combinedController.enter(window.benchFocus);
  else window.bootBench();
 }
 if(mode==='corner'&&!$('cornerFrame').getAttribute('src'))$('cornerFrame').src='corner.html?embed=1&v=pressure6';
 document.documentElement.dataset.labView=mode;
}
for(const name of Object.keys(tabs))$(tabs[name]).onclick=()=>show(name);
window.showLabView=show;
// Combined replay keeps the original three-cylinder configuration by default.
window.suspensionDemo={config:{...cfg},dt,duration:end,rows:n,sampleAt:(i,layout='three')=>{
 return frameWithInk(activeData(layout),Math.max(0,Math.min(n-1,Math.round(i))),layout==='five');
}};
function switchRig(next){
 if(next===rig)return;pause();rig=next;snap=null;describe();draw(current);if(renderer&&parts)renderer.viewSuspension(view);
}
$('suspCfgThree').onclick=()=>switchRig('three');$('suspCfgFive').onclick=()=>switchRig('five');
$('suspPlay').onclick=start;$('suspReset').onclick=()=>{pause();draw(0);};$('suspPeak').onclick=()=>{pause();draw(extrema().peak);};$('suspTrough').onclick=()=>{pause();draw(extrema().trough);};
$('suspOverall').onclick=()=>{view='overall';$('suspPill').textContent=spec[rig][view];if(renderer&&parts)renderer.viewSuspension(view);};
$('suspDetail').onclick=()=>{view='detail';$('suspPill').textContent=spec[rig][view];if(renderer&&parts)renderer.viewSuspension(view);};
seek.oninput=()=>{pause();draw(Number(seek.value));};
$('suspRate').onchange=()=>{clockStart=performance.now();clockAt=activeData()[current].t;rate=Number($('suspRate').value);};
canvas.onclick=e=>{const rect=canvas.getBoundingClientRect();pause();draw(Math.round((e.clientX-rect.left-43)/(rect.width-89)*(n-1)));};
new ResizeObserver(()=>{snap=null;if(mode==='suspension')paintChart(current);}).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.suspensionInspect=()=>{
 const f=window.suspensionDemo.sampleAt(current,rig);
 return {mode,view,rig,sample:f,ready:Boolean(renderer&&parts),rows:n,playing:player,
  roles:rig==='five'?Object.fromEntries(['left','right'].map(side=>[side,CADRenderer.cutawayStates([f[side].pA,f[side].pB,f[side].roadPA,f[side].roadPB])])):CADRenderer.cutawayStates([f.pA,f.pB,null,null]).slice(0,2),
  ...extrema(),source:'SYNTHETIC_DEMO',movement:CADRenderer.suspensionPose(f),staticFrameY_m:0,sourceParts:parts&&parts.parts};
};
})();
