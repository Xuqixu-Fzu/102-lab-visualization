(() => {
'use strict';
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function image(T,w,h,fn,{rgb=false,wrap=true}={}){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');fn(ctx,w,h);
 const t=new T.CanvasTexture(canvas);if(rgb)t.colorSpace=T.SRGBColorSpace;
 if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
function blot(T,road){
 return image(T,256,256,(g,w,h)=>{
  const random=rng(17831),s=g.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const d=(y*w+x)*4,base=road?167:198;
   const micro=base+(random()-.5)*(road?43:22)+(random()>.991?(road?-57:-25):0);
   s.data[d]=Math.max(0,Math.min(255,micro));s.data[d+1]=s.data[d];s.data[d+2]=s.data[d];s.data[d+3]=255;
  }
  g.putImageData(s,0,0);
  if(road)for(let i=0;i<1700;i++){
   const x=random()*w,y=random()*h,l=.35+random()*1.5;
   g.fillStyle=i%4?'rgba(206,199,179,.34)':'rgba(66,70,67,.44)';
   g.beginPath();g.ellipse(x,y,l,l*(.5+random()*.5),random()*7,0,7);g.fill();
  }
 },{rgb:road});
}
function brush(T){
 return image(T,128,128,(g,w,h)=>{
  const random=rng(273971);g.fillStyle='#aeaeae';g.fillRect(0,0,w,h);
  for(let y=0;y<h;y++){
   const v=Math.floor(148+random()*72);g.fillStyle='rgb('+v+','+v+','+v+')';g.fillRect(0,y,w,1);
  }
  for(let j=0;j<780;j++){const x=random()*w,y=random()*h,l=2+random()*37;g.fillStyle=j%4?'rgba(255,255,255,.11)':'rgba(20,20,20,.10)';g.fillRect(x,y,l,.6);}
 });
}
function tread(T){
 return image(T,512,256,(g,w,h)=>{
  const random=rng(7531),pix=g.createImageData(w,h);
  for(let i=0;i<w*h;i++){const q=i*4,c=Math.floor(166+(random()-.5)*32);pix.data[q]=pix.data[q+1]=pix.data[q+2]=c;pix.data[q+3]=255;}
  g.putImageData(pix,0,0);
  g.strokeStyle='#686868';g.lineWidth=4;g.lineJoin='round';g.lineCap='round';
  for(const y of [65,103,153,192]){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
  for(let x=-32;x<=w+48;x+=32){
   g.beginPath();g.moveTo(x,50);g.lineTo(x+5,70);g.lineTo(x+14,101);g.lineTo(x+4,128);g.lineTo(x+15,154);g.lineTo(x+23,190);g.lineTo(x+18,205);g.stroke();
   g.beginPath();g.moveTo(x+18,77);g.lineTo(x+24,87);g.moveTo(x+18,164);g.lineTo(x+24,174);g.stroke();
  }
 });
}
function room(T,renderer,scene){
 try{
  const g=new T.Scene();g.background=new T.Color(0x9aa4a5);
  const deck=new T.Mesh(new T.BoxGeometry(30,.1,30),new T.MeshBasicMaterial({color:0x696d66}));deck.position.y=-9;g.add(deck);
  for(const lamp of [
   {p:[-6,8,4],w:11,h:4,color:0xffeee0,light:2.0},
   {p:[7,4,-4],w:4,h:12,color:0xd6e5ed,light:1.85},
   {p:[-2,4,-9],w:14,h:3,color:0xe1ede3,light:1.18},
   {p:[0,11,1],w:7,h:10,color:0xfaf8f2,light:1.38}
  ]){
   const q=new T.Mesh(new T.PlaneGeometry(lamp.w,lamp.h),new T.MeshBasicMaterial({color:new T.Color(lamp.color).multiplyScalar(lamp.light),side:T.DoubleSide}));
   q.position.set(...lamp.p);q.lookAt(0,0,0);g.add(q);
  }
  const pm=new T.PMREMGenerator(renderer);const map=pm.fromScene(g,.075,.1,38);
  scene.environment=map.texture;
  g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});pm.dispose();
 }catch(_){/* Lighting remains usable on GPUs that cannot prefilter an environment. */}
}
function prepare(T,renderer,scene,m){
 const asphalt=blot(T,true),grain=blot(T,false),brushed=brush(T),rubber=tread(T);
 room(T,renderer,scene);
 const update=(key,props)=>{if(m[key])Object.assign(m[key],props,{needsUpdate:true});};
 update('frame',{color:new T.Color(0x314440),roughness:.72,metalness:.28,roughnessMap:grain,bumpMap:grain,bumpScale:.009,envMapIntensity:.43});
 update('side',{color:new T.Color(0x456055),roughness:.58,metalness:.36,roughnessMap:grain,envMapIntensity:.46});
 update('dark',{color:new T.Color(0x303b3d),roughness:.65,metalness:.28,envMapIntensity:.32});
 update('steel',{color:new T.Color(0xb3bfbd),roughness:.25,metalness:.87,roughnessMap:brushed,bumpMap:brushed,bumpScale:.0032,envMapIntensity:.96});
 update('hub',{color:new T.Color(0x677372),roughness:.43,metalness:.73,roughnessMap:brushed,envMapIntensity:.83});
 update('burnish',{color:new T.Color(0xcbbda2),roughness:.35,metalness:.72,roughnessMap:brushed,envMapIntensity:.78});
 update('black',{color:new T.Color(0x222726),roughness:.92,metalness:.0,roughnessMap:grain,bumpMap:rubber,bumpScale:.057,envMapIntensity:.18});
 for(const k of ['oilA','oilB'])update(k,{roughness:.72,metalness:.10,envMapIntensity:.36});
 update('pump',{color:new T.Color(0x526d68),roughness:.58,metalness:.42,roughnessMap:brushed,envMapIntensity:.56});
 return {asphalt,grain,brushed,rubber};
}
window.ChassisFinish=Object.freeze({prepare});
})();