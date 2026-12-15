(() => {
'use strict';
const $=x=>document.getElementById(x), sty=x=>Object.assign({},x), parse=CADRenderer.decode;

const datasets={
 ack:{meta:ACK_META,bytes:ACK_BYTES,name:'阿克曼 FST',onset:ACK_META.onset},
 crab:{meta:REPLAY_META,bytes:REPLAY_BYTES,name:'蟹行 FST',onset:4.19410628962396}
};
const replayCache={};
let meta,d,n,total,start,onset,replayKey,maxTie, minTie,maxTieIndex;
const m=8,v=(i,j)=>d[i*m+j],sec=i=>v(i,0);
function choose(key){
 const source=datasets[key];
 if(!source)throw Error('未知回放记录');
 replayKey=key;meta=source.meta;onset=source.onset;
 if(!replayCache[key])replayCache[key]=new Float64Array(parse(source.bytes));
 d=replayCache[key];n=meta.count;if(d.length!==n*m||n<2)throw Error('回放数据尺寸不匹配');
 start=sec(0);total=sec(n-1);
 let ymin=Infinity,ymax=-Infinity,pmin=Infinity,pmax=-Infinity;
 maxTie=-Infinity;minTie=Infinity;maxTieIndex=0;
 for(let i=0;i<n;i++){
  ymin=Math.min(ymin,v(i,1),v(i,2));ymax=Math.max(ymax,v(i,1),v(i,2));
  for(let j=3;j<=6;j++){pmin=Math.min(pmin,v(i,j));pmax=Math.max(pmax,v(i,j));}
  const k=CADRenderer.tieLengthDelta(v(i,1),v(i,2))*1000;
  if(k>maxTie){maxTie=k;maxTieIndex=i;}
  minTie=Math.min(minTie,k);
 }
 yLim=[Math.floor(ymin/5)*5,Math.ceil(ymax/5)*5];pLim=[Math.min(0,Math.floor(pmin/5)*5),Math.max(CADRenderer.pressureDisplay.max,Math.ceil(pmax/5)*5)];
}

function find(t){
 let l=0,h=n-1;
 while(l<h){const k=Math.ceil((l+h)/2);if(sec(k)<=t)l=k;else h=k-1;}
 return l;
}
let driver, index=0, rate=1, playing=false, launch=0, launchT=0, channel=0, now=0, loading;
let yLim=[-30,30],pLim=[0,CADRenderer.pressureDisplay.max],view='dynamic';
const params = new URLSearchParams(location.search);
choose(params.get('replay')==='crab'?'crab':'ack');
const names=['sp1','sp2','sph1','sph2'], notes=['助力交叉油路 B（推定）','助力交叉油路 A（推定）','中央横拉杆压力','中央横拉杆压力'], colors=['#117c75','#3979b4','#bc6b24'];
const chart=$('chart'), ctx=chart.getContext('2d'), seek=$('seek'), grid=$('pressGrid');
const fmt=(x,d=2)=>x.toFixed(d).replace(/^-0\.0+$/,m=>m.substring(1));
for(const [i,name] of names.entries()){
 const button=document.createElement('button');button.type='button';button.className='pressCard';button.id='press'+i;button.setAttribute('aria-pressed','false');
 const lab=document.createElement('span');lab.textContent=name+' · bar';const b=document.createElement('b');b.id='metric'+i;b.textContent='—';
 const em=document.createElement('em');em.textContent=notes[i];const role=document.createElement('i');role.className='pressureRole';role.textContent='—';em.append(role);button.append(lab,b,em);button.addEventListener('click',()=>{channel=i; chartCache=null; liveMode?renderLive():update(index);});
 grid.append(button);
}

function updateChambers(pressures) {
 const st=CADRenderer.cutawayStates(pressures), p=CADRenderer.pressureDisplay;
 for(let j=0;j<4;j++)p.paint($('press'+j),st[j]);
}


function tieNumber(x){if(!Number.isFinite(x))return '—';const t=Math.abs(x)<.005?0:x;return (t>0?'+':'')+fmt(t);}
function displayTie(a,b,isLive=false){
 $('tieCurrent').textContent=tieNumber(Number.isFinite(a)&&Number.isFinite(b)?CADRenderer.tieLengthDelta(a,b)*1000:NaN);
 $('tiePeakLabel').textContent=isLive?'本机帧为几何估算':'本段最大伸长 '+tieNumber(maxTie)+' mm';
}
function replayLabels(){
 $('records').textContent=meta.record+' · '+n.toLocaleString('zh-CN')+' 点 · '+fmt(total,3)+' s';
 $('sourceSelect').value=replayKey;
 $('footerRecord').textContent=meta.record+' · 图 7 '+datasets[replayKey].name+'。';
 seek.max=String(n-1);seek.min='0';
}

const model=$('three'), clearError=()=>{$('modelError').hidden=true;model.hidden=false;};
try{driver=CADRenderer.create(model);}catch(e){model.hidden=true;const err=$('modelError');err.hidden=false;err.textContent='无法加载三维模型；曲线和数值回放仍可使用。 '+e.message;}
replayLabels();
CADRenderer.pressureDisplay.applyLegend(document);
let chartCache;
function drawChart(i){
 const ratio=Math.min(2,devicePixelRatio||1),cw=chart.clientWidth,ch=chart.clientHeight, W=Math.round(cw*ratio),H=Math.round(ch*ratio);
 if(!W||!H)return;
 if(chart.width!==W||chart.height!==H){chart.width=W;chart.height=H;chartCache=null;}
 const pad={l:45,r:44,t:21,b:26}, innerW=Math.max(1,cw-pad.l-pad.r), innerH=ch-pad.t-pad.b;
 const X=t=>pad.l+(t-start)/(total-start)*innerW, Y=(x,S)=>pad.t+(S[1]-x)/(S[1]-S[0])*innerH;
 if(!chartCache){
  chartCache=document.createElement('canvas');chartCache.width=W;chartCache.height=H;
  const g=chartCache.getContext('2d');g.scale(ratio,ratio);g.font='11px "Microsoft YaHei",sans-serif';g.lineWidth=1;
  const hline=(x1,y1,x2,y2)=>{g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();};
  for(let j=0;j<=4;j++){const f=j/4,Yp=pad.t+innerH*(1-f);
   g.strokeStyle='#e2eaeb';hline(pad.l,Yp,cw-pad.r,Yp);g.fillStyle='#556b70';g.textAlign='right';g.fillText(fmt(yLim[0]+f*(yLim[1]-yLim[0]),1),pad.l-6,Yp+4);
   g.textAlign='left';g.fillStyle=colors[2];g.fillText(fmt(pLim[0]+f*(pLim[1]-pLim[0]),1),cw-pad.r+6,Yp+4);
  }
  for(let j=0;j<=8;j++){g.textAlign='center';g.fillStyle='#667a80';g.fillText(fmt(start+j/8*(total-start),1),pad.l+innerW*j/8,ch-8);}
  g.fillStyle='#556b70';g.textAlign='left';g.fillText('转角 °',7,12);g.textAlign='right';g.fillText('压力 bar',cw-5,12);
  g.save();g.beginPath();g.rect(pad.l,pad.t,innerW,innerH);g.clip();
  const dt=Math.max(1,Math.floor(n/(innerW*2)));
  [1,2,3+channel].forEach((c,j)=>{const S=j<2?yLim:pLim;g.strokeStyle=colors[j];g.lineWidth=1.3;g.beginPath();
   let p=0;for(;p<n;p+=dt){const x=X(sec(p)), y=Y(v(p,c),S); if(p===0)g.moveTo(x,y);else g.lineTo(x,y);}
   g.lineTo(X(total),Y(v(n-1,c),S));g.stroke();
  });g.restore();
  g.textAlign='left';let lx=pad.l+7;['Alpha','Beta',names[channel]].forEach((label,j)=>{g.fillStyle=colors[j];g.fillRect(lx,6,10,3);g.fillText(label,lx+14,12);lx+=64;});
 }
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.drawImage(chartCache,0,0);
 ctx.setTransform(ratio,0,0,ratio,0,0);
 const t=sec(i), x=X(t);ctx.strokeStyle='#172c38';ctx.setLineDash([3,2]);ctx.beginPath();ctx.moveTo(x,pad.t);ctx.lineTo(x,ch-pad.b);ctx.stroke();ctx.setLineDash([]);
 [1,2,3+channel].forEach((c,j)=>{ctx.fillStyle=colors[j];ctx.beginPath();ctx.arc(x,Y(v(i,c),j<2?yLim:pLim),3.4,0,2*Math.PI);ctx.fill();});
}
function update(i){
 index=Math.max(0,Math.min(n-1,Number(i)));now=sec(index);
 $('sample').textContent=(index+1).toLocaleString('zh-CN');$('timeValue').textContent=fmt(now,6);
 $('alpha').textContent=fmt(v(index,1));$('beta').textContent=fmt(v(index,2));$('speedReading').textContent=fmt(v(index,7),1);
 for(let k=0;k<4;k++){$('metric'+k).textContent=fmt(v(index,3+k));$('press'+k).setAttribute('aria-pressed',String(k===channel));}
 drawChart(index);seek.value=String(index);
 const ps=[3,4,5,6].map(j=>v(index,j));updateChambers(ps);displayTie(v(index,1),v(index,2));
 if(driver&&view==='dynamic')driver.draw(v(index,1),v(index,2),ps);
 document.documentElement.dataset.frame=String(index);
}
function status(){const button=$('play');button.textContent=playing?'Ⅱ 暂停':'▶ 播放';button.setAttribute('aria-pressed',String(playing));}
function pause(){playing=false;status();}
function play(){
 if(playing){pause();return;}
 if(index===n-1)update(0);playing=true;launch=performance.now();launchT=sec(index);status();requestAnimationFrame(step);
}
function step(s){
 if(!playing)return;
 const t=launchT+Math.max(0,s-launch)*rate/1000;
 if(t>=total){update(n-1);pause();return;}
 const j=find(t);if(j!==index)update(j);
 requestAnimationFrame(step);
}
function jump(t){pause();update(find(t+1e-12));}
$('play').onclick=play;$('restart').onclick=()=>{pause();update(0);};$('onset').onclick=()=>jump(onset);
$('tiePeak').onclick=()=>{pause();update(maxTieIndex);};
$('sourceSelect').onchange=()=>{if(liveMode)return;pause();choose($('sourceSelect').value);replayLabels();chartCache=null;update(0);};
$('prev').onclick=()=>{pause();update(index-1);};$('next').onclick=()=>{pause();update(index+1);};
seek.oninput=()=>{pause();update(Number(seek.value));};$('rate').onchange=()=>{const t=performance.now();launchT=sec(index);launch=t;rate=Number($('rate').value);};
chart.addEventListener('click',e=>{if(liveMode)return;const rect=chart.getBoundingClientRect();const f=Math.min(1,Math.max(0,(e.clientX-rect.left-45)/(rect.width-89)));jump(start+(total-start)*f);});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
new ResizeObserver(()=>{chartCache=null;liveMode?renderLive():drawChart(index);}).observe(chart);
function dynamic(v){if(!driver)return;clearError();view='dynamic';driver.view(v);$('modelTitle').textContent='转向总成';$('sceneLabel').textContent=v==='cutaway'?'缸腔特写 · 透明缸壁 / 双腔压力':'SolidWorks STL · 轮端由记录转角驱动';$('modelNote').textContent='缸壁透明，腔体为示意；暂未标定压力通道与实物腔位对应。';liveMode?renderLive():update(index);}
async function context(kind){
 if(!driver)return;const b=$(kind==='steering'?'lab':'susp');if(b.disabled)return;b.disabled=true;
 $('sceneLabel').textContent='正在加载原平台 CAD 静态参考…';
 try{
  if(!loading)loading=new Promise((r,j)=>{const s=document.createElement('script');s.src='assets/geometry/lab-context.js';s.onload=r;s.onerror=j;document.head.append(s);});
  await loading;const parts=await window.loadLabContext(kind);if(!parts.length)throw Error('CAD empty');
  const meta=parts.bounds;clearError();driver.staticView(kind,parts,meta);view=kind;
  $('sceneLabel').textContent='102 布局原页 GLB · 装配参照，未联动';
  $('modelTitle').textContent=kind==='steering'?'转向台架 · 原页装配':'悬架台架 · 原页装配';
  $('modelNote').textContent='来自 102 最新已定位布局 HTML；右侧读数属于当前转向数据源。按斜视或俯视返回联动模型。';
 }catch(e){$('sceneLabel').textContent='原页 CAD 加载失败；回放和曲线仍可使用。';console.error(e);}
 finally{b.disabled=false;}
}
$('top').onclick=()=>dynamic('top');$('cutaway').onclick=()=>dynamic('cutaway');$('oblique').onclick=()=>dynamic('oblique');$('lab').onclick=()=>context('steering');$('susp').onclick=()=>context('suspension');

let liveMode=false, liveStatus='off', lastLive=null, history=[], pendingLive=false, liveScale=null;
const labels={connecting:'正在连接本机桥接…',waiting:'已连接 · 等待有效帧',receiving:'本机桥接接收中',stale:'数据过期 · 已冻结',invalid:'收到无效或乱序帧 · 已冻结',error:'本机连接失败',closed:'本机连接已断开'};
const liveStatusTo=(state,bad)=>{
 liveStatus=state; if(!liveMode)return;
 $('badgeText').textContent='● '+labels[state];$('badgeDetail').textContent='本机输入 · 未核实 ControlDesk';
 $('liveNote').textContent=labels[state]+'；未通过现场 ControlDesk 验收'+(bad?'。丢弃无效帧 '+bad+' 条':'');
};
const liveAdapter=ReadOnlyLive.create((f,reset)=>{
 if(!liveMode)return;
 if(reset)history=[];
 lastLive=f;history.push(f);
 if(history.length>700)history.splice(0,history.length-700);
 if(!pendingLive){pendingLive=true;requestAnimationFrame(()=>{pendingLive=false;if(liveMode)renderLive();});}
},liveStatusTo);
function renderLive(){
 if(!liveMode)return;
 const x=lastLive?lastLive.values:Array(7).fill(null);
 const num=(value,k)=>value===null?'—':fmt(value,k);
 $('sample').textContent=lastLive?lastLive.row.toLocaleString('zh-CN'):'—';
 $('timeValue').textContent=lastLive?num(lastLive.time,6):'—';
 $('alpha').textContent=num(x[0],2);$('beta').textContent=num(x[1],2);$('speedReading').textContent=num(x[6],1);
 for(let k=0;k<4;k++){$('metric'+k).textContent=num(x[2+k],2);$('press'+k).setAttribute('aria-pressed',String(k===channel));}
 const ys=history.flatMap(j=>j.values.slice(0,2)).filter(v=>v!==null), ps=history.map(j=>j.values[channel+2]).filter(v=>v!==null);
 const Ylim=[Math.min(-5,Math.floor(Math.min(0,...ys)/5)*5),Math.max(5,Math.ceil(Math.max(0,...ys)/5)*5)];
 const Plim=[Math.floor(Math.min(0,...ps)/5)*5,Math.max(CADRenderer.pressureDisplay.max,Math.ceil(Math.max(0,...ps)/5)*5)];liveScale=Plim;
 updateChambers(x.slice(2,6));displayTie(x[0],x[1],true);
 const canvasX=chart.clientWidth,canvasY=chart.clientHeight;if(canvasX&&canvasY){
  const ratio=Math.min(2,devicePixelRatio||1);chart.width=Math.round(canvasX*ratio);chart.height=Math.round(canvasY*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,canvasX,canvasY);
  const lo=lastLive?Math.min(history[0].time,lastLive.time-1):0,hi=lastLive?Math.max(lo+1,lastLive.time):1;
  const top=24,bottom=canvasY-27,l=45,r=canvasX-44, X=t=>l+(r-l)*(t-lo)/(hi-lo), Y=(y,rng)=>bottom-(bottom-top)*(y-rng[0])/(rng[1]-rng[0]);
  ctx.font='11px "Microsoft YaHei",sans-serif';ctx.fillStyle='#53717a';
  ctx.fillText('转角 °',4,13);ctx.fillText('压力 bar',canvasX-54,13);
  [0,.25,.5,.75,1].forEach(f=>{const y=bottom-(bottom-top)*f;ctx.strokeStyle='#dee9e8';ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(r,y);ctx.stroke();
   ctx.fillStyle='#53717a';ctx.fillText((Ylim[0]+f*(Ylim[1]-Ylim[0])).toFixed(1),3,y+3);ctx.fillStyle=colors[2];ctx.fillText((Plim[0]+f*(Plim[1]-Plim[0])).toFixed(1),r+5,y+3);
   if(lastLive){ctx.fillStyle='#53717a';ctx.fillText((lo+f*(hi-lo)).toFixed(2),Math.max(l,X(lo+f*(hi-lo))-18),canvasY-8);}
  });
  [0,1,channel+2].forEach((k,j)=>{
   const cap=[Ylim,Ylim,Plim][j];ctx.strokeStyle=colors[j];ctx.lineWidth=1.6;ctx.beginPath();let first=true;
   for(const f of history){const q=f.values[k];if(q===null){first=true;continue;}const a=X(f.time),b=Y(q,cap);if(first)ctx.moveTo(a,b);else ctx.lineTo(a,b);first=false;}
   ctx.stroke();ctx.fillStyle=colors[j];ctx.fillText(['Alpha','Beta',names[channel]][j],l+8+j*60,13);
  });
  if(!lastLive){ctx.fillStyle='#53717a';ctx.fillText('等待本机数据，未使用历史数据占位',l+6,top+18);}
 }
 if(driver&&view==='dynamic'){
  if(x[0]===null||x[1]===null){
   driver.draw(0,0,[null,null,null,null]);$('sceneLabel').textContent='本机桥接 · 缺少完整双轮转角，CAD 不联动';
  }else{
   driver.draw(x[0],x[1],x.slice(2,6));
   $('sceneLabel').textContent='本机桥接数据驱动 · 未核实 ControlDesk';
  }
 }
}
$('liveForm').addEventListener('submit',ev=>{
 ev.preventDefault();
 try{
  const address=ReadOnlyLive.validate($('liveUrl').value);pause();liveMode=true;lastLive=null;history=[];
  $('clockTag').textContent=' s · 本机输入源时间';$('seriesTitle').textContent='本机输入趋势';seek.disabled=true;
  for(const k of ['play','restart','onset','tiePeak','prev','next','rate','sourceSelect'])$(k).disabled=true;
  $('toReplay').disabled=false;renderLive();liveAdapter.connect(address);
 }catch(e){$('liveNote').textContent=e.message;}
});
$('toReplay').onclick=()=>{
 liveAdapter.stop();liveMode=false;liveStatus='off';lastLive=null;history=[];
 $('badgeText').textContent='● 历史回放';$('badgeDetail').textContent='未连接现场 ControlDesk';
 $('liveNote').textContent='未连接；仅接受本机桥接，不向台架发送命令。';$('clockTag').textContent=' s · REC 原始时间';$('seriesTitle').textContent='转角与压力趋势';
 for(const k of ['play','restart','onset','tiePeak','prev','next','rate','sourceSelect'])$(k).disabled=false;
 seek.disabled=false;$('toReplay').disabled=true;chartCache=null;update(index);
 if(driver&&view==='dynamic')$('sceneLabel').textContent='SolidWorks STL · 轮端由记录转角驱动';
};
window.liveInspect=()=>({active:liveMode,status:liveStatus,frame:lastLive,length:history.length,chambers:lastLive?CADRenderer.cutawayStates(lastLive.values.slice(2,6)):[]});

window.replayInspect=()=>({mode:'REPLAY',view,index,sourceRow:index+1,record:meta.record,onset,maxTie,minTie,maxTieRow:maxTieIndex+1,tieDelta:CADRenderer.tieLengthDelta(v(index,1),v(index,2))*1000,time:sec(index),alpha:v(index,1),beta:v(index,2),
 pressures:[3,4,5,6].map(j=>v(index,j)),rpm:v(index,7),count:n,channel,playing,chambers:CADRenderer.cutawaySections(v(index,1),v(index,2),[3,4,5,6].map(j=>v(index,j))),geometryTriangles:driver?driver.triangleCount:0,pose:CADRenderer.pose(v(index,1),v(index,2))});
const param=params.get('time');
update(param===null?0:find(Number(param)));
})();
