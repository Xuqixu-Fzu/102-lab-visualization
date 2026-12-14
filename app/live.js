/* Read-only loopback WebSocket adapter. No implicit connection or WebSocket.send. */
(() => {
'use strict';
const LOOPBACK = new Set(['localhost','127.0.0.1']);
const channels=['alpha_deg','beta_deg','sp1_bar','sp2_bar','sph1_bar','sph2_bar','ns_rpm'];
function validate(s){
 const uri=new URL(s.trim());
 if(uri.protocol!=='ws:'||!LOOPBACK.has(uri.hostname)||!uri.port||uri.username||uri.password||uri.hash)
  throw Error('请输入带端口的本机 ws 地址（localhost 或 127.0.0.1）。');
 return uri.href;
}
function normalize(raw){
 if(typeof raw!=='string'||raw.length>4096)throw Error('只支持 ≤4 KB 的 JSON 文本帧');
 const f=JSON.parse(raw), values=f&&f.values;
 if(!f||!values||typeof values!=='object'||f.quality!=='good'||!Number.isFinite(f.source_time_s)
    ||!Number.isSafeInteger(f.sample_index)||f.sample_index<0||typeof f.session_id!=='string'||!f.session_id.trim()
    ||typeof f.clock_id!=='string'||!f.clock_id.trim())throw Error('缺少有效会话、样本号、源时钟、时间或质量标记');
 const out=channels.map(k=>Number.isFinite(values[k])?values[k]:null);
 if(out[0]===null&&out[1]===null)throw Error('至少需要一路实测转角');
 if(out.slice(2,6).every(v=>v===null))throw Error('至少需要一路实测压力');
 return {session:f.session_id,clock:f.clock_id,row:f.sample_index,time:f.source_time_s, values:out};
}
function create(onFrame,notify){
 let ws=null,last=null,rx=0,open=false,closed=true,bad=0,timer=null,qualityFail=false;
 const stop=()=>{
  if(timer!==null){clearInterval(timer);timer=null;}
  if(ws){const s=ws;ws=null;s.onmessage=s.onopen=s.onclose=s.onerror=null;if(s.readyState<2)s.close(1000);}
  open=false;closed=true;last=null;rx=0;qualityFail=false;
 };
 return {connect(address){
   const u=validate(address);stop();bad=0;closed=false;
   const s=new WebSocket(u);ws=s;notify('connecting',bad);
   s.onopen=()=>{if(ws!==s)return;open=true;rx=performance.now();notify('waiting',bad);};
   s.onmessage=(e)=>{
    if(ws!==s)return;
    let next;
    try{next=normalize(e.data);}catch(err){bad++;qualityFail=true;notify('invalid',bad);return;}
    const reset=!last||next.session!==last.session||next.clock!==last.clock;
    if(!reset&&(next.row<=last.row||next.time<=last.time)){bad++;qualityFail=true;notify('invalid',bad);return;}
    last=next;rx=performance.now();qualityFail=false;onFrame(next,reset);notify('receiving',bad);
   };
   s.onerror=()=>{if(ws===s){open=false;notify('error',bad);}};
   s.onclose=()=>{if(ws!==s)return;open=false;closed=true;ws=null;if(timer!==null){clearInterval(timer);timer=null;}notify('closed',bad);};
   timer=setInterval(()=>{if(open&&!closed&&!qualityFail&&last&&performance.now()-rx>1200)notify('stale',bad);},250);
  },stop
 };
}
window.ReadOnlyLive={create,validate};
})();
