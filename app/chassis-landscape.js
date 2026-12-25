(() => {
'use strict';
// Procedural, deterministic scenery. The contact surface is owned by ChassisMotion;
// this module joins the roadside outside its outermost vertices and never feeds the solver.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function rng(seed){return()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function hash(i,j){let q=Math.imul(i+937,374761393)^Math.imul(j-739,668265263);q=Math.imul(q^(q>>>13),1274126177);return ((q^(q>>>16))>>>0)/4294967295}
function noise(x,z){const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,a=u*u*(3-2*u),b=v*v*(3-2*v);const l=hash(i,j)*(1-a)+hash(i+1,j)*a,r=hash(i,j+1)*(1-a)+hash(i+1,j+1)*a;return (l*(1-b)+r*b)*2-1}
const fbm=(x,z)=>.55*noise(x,z)+.28*noise(x*2.1+8,z*2.1-7)+.12*noise(x*4.5-2,z*4.5+6)+.05*noise(x*9,z*9);
function texture(T,mountain){
 const c=document.createElement('canvas');c.width=c.height=256;
 const g=c.getContext('2d'),pix=g.createImageData(256,256),rnd=rng(mountain?73241:82519);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){const q=(y*256+x)*4,d=fbm(x*.048,y*.048),a=193+19*d+(rnd()-.5)*36;pix.data[q]=a;pix.data[q+1]=a;pix.data[q+2]=a;pix.data[q+3]=255}
 g.putImageData(pix,0,0);
 for(let i=0;i<2700;i++){const x=rnd()*256,y=rnd()*256,a=.3+rnd()*2.6;g.fillStyle=i%4?'rgba(231,222,201,.23)':'rgba(48,42,33,.31)';g.beginPath();g.ellipse(x,y,a,a*(.28+rnd()*.6),rnd()*Math.PI,0,6.283);g.fill()}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;
}
function create(T,{mountain,place,grade,gradeHeight,terrain,shoulder}){
 const group=new T.Group();group.name=mountain?'Mountain road landscape':'Gobi gravel plain';
 const seed=rng(mountain?93872:76104),tex=texture(T,mountain);
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,map:tex,bumpMap:tex,bumpScale:mountain?.10:.047,envMapIntensity:.1});
 const baseColor=new T.Color(...shoulder);
 const colors=mountain?[new T.Color(0x7b8174),new T.Color(0xaaa89b),new T.Color(0x555d49),new T.Color(0x687d57)]:
                         [new T.Color(0xb5a080),new T.Color(0xc4b38d),new T.Color(0x807363),new T.Color(0xa29778)];
 const col=new T.Color(),uCol=new T.Color();
 function ground(u,s){
  const d=Math.max(0,Math.abs(u)-5.5),blend=smooth(0,3.7,d);
  const n=fbm(u*.112+9,s*.079),m=fbm(u*.33-6,s*.29+11);
  if(!mountain){
   const dunes=smooth(3.4,19,d)*(.55+1.2*fbm(u*.062+4,s*.045)+.75*Math.pow(Math.abs(noise(u*.08,s*.064)),1.7));
   return gradeHeight(s)+blend*((.16+.011*d)*n+.20*m+dunes+.012*d);
  }
  // A roadside cut and a descending valley. Relief increases away from the
  // shoulder; the nearest strip remains open for the oversized vehicle.
  const far=smooth(8.0,23,d),far2=smooth(20,62,d),left=u<0;
  // Cut into a rocky bank at the inside of the turn, with a low valley
  // outside. Keep the first four metres of shoulder free of high terrain.
  const cut=5.4*smooth(2.4,13.8,d)*(.84+.22*noise(s*.088,1.7));
  const valley=gradeHeight(s)*.64*smooth(3.5,26,d);
  const near=left?cut:-4.9*smooth(.9,13,d)-valley;
  const mountainRise=(left?3.6:3.6)*far+far2*(9+8.0*fbm(u*.05,s*.042));
  const striated=noise(u*.14+s*.067,s*.17);
  const ridges=(.30+1.65*far)*n+(.12+.5*far)*m+smooth(2.7,9.5,d)*.6*striated;
  return gradeHeight(s)+blend*(near+mountainRise+ridges);
 }
 function tint(u,s,h){
  const d=Math.max(0,Math.abs(u)-5.5),f=smooth(0,1.9,d),n=fbm(u*.19,s*.14),m=noise(u*.43,s*.4);
  col.copy(colors[0]).lerp(colors[1],clamp(.43+n*.82,0,1));
  col.lerp(colors[2],clamp(.15-.45*n+.32*m,0,.54));
  if(mountain){
   const rock=smooth(2.0,8.0,d)*(.52+.32*noise(u*.31,s*.25));
   const seam=.5+.5*Math.sin((h-gradeHeight(s))*4.8+4.0*fbm(s*.115,u*.105)+s*.027);
   uCol.set(0x8f8d82).lerp(new T.Color(0x626d6c),seam*.72);
   col.lerp(uCol,clamp(rock,0,.84));
   const grass=smooth(-.05,.58,fbm(u*.26+20,s*.21))*smooth(1.8,10,d)*.73;col.lerp(colors[3],grass);
  }
  col.lerp(baseColor,1-f).multiplyScalar(1+.08*noise(u*.8,s*.8));
  return col;
 }
 function mesh(points,co,uv,index,name){
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(points,3));geom.setAttribute('color',new T.Float32BufferAttribute(co,3));geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geom.setIndex(index);geom.computeVertexNormals();
  const o=new T.Mesh(geom,mat);o.name=name;group.add(o);return o;
 }
 // Source road vertices are retained at +/-5.5 m. The next strip shares these
 // stations (including the extended road) so no floating edge is introduced.
 const a=terrain,sMin=a.z0-27,sMax=a.z1+31,sNodes=[];
 for(let s=sMin;s<a.z0-.01;s+=1.5)sNodes.push(s);
 for(let j=0;j<=a.nz;j++)sNodes.push(a.z0+(a.z1-a.z0)*j/a.nz);
 for(let s=a.z1+1.5;s<sMax-.01;s+=1.5)sNodes.push(s);sNodes.push(sMax);
 const uNodes=[5.5,5.83,6.18,6.55,7,7.55,8.15,8.8,9.5,10.3,11.2,12.2,13.3,14.5,15.7,17,18,19];
 for(const side of [-1,1]){
  const p=[],c=[],t=[],ix=[],w=uNodes.length;
  for(let j=0;j<sNodes.length;j++){
   const s=sNodes[j];
   for(let i=0;i<w;i++){
    const u=side*uNodes[side<0?w-1-i:i],p2=place(u,s),y=ground(u,s);
    p.push(p2[0],y,p2[1]);t.push(p2[0]*.42,p2[1]*.42);const q=tint(u,s,y);c.push(q.r,q.g,q.b);
    if(i<w-1&&j<sNodes.length-1){const v=j*w+i;ix.push(v,v+w,v+1,v+1,v+w,v+w+1)}
   }
  }
  mesh(p,c,t,ix,'Roadside terrain');
 }
 // Broad world-space background (nearest centreline projection). The outer
 // offset strip is limited to 19 m to stay inside the minimum turn radius.
 const centre=[];for(let s=sMin-74;s<=sMax+74;s+=2){const a=place(0,s);centre.push([a[0],a[1],s]);}
 function project(x,z){
  let best=Infinity,out=[0,0];
  for(let i=1;i<centre.length;i++){
   const a=centre[i-1],b=centre[i],dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz,k=clamp(((x-a[0])*dx+(z-a[1])*dz)/d,0,1),
    ex=x-a[0]-dx*k,ez=z-a[1]-dz*k,v=ex*ex+ez*ez;
   if(v<best){best=v;out=[(ex*dz-ez*dx)/Math.sqrt(d),a[2]+(b[2]-a[2])*k]}
  }
  return out;
 }
 const p=[],c=[],t=[],ix=[],dx=3.1;
 const routeBounds=centre.filter(v=>v[2]>=sMin-15&&v[2]<=sMax+15);
 const minX=Math.min(...routeBounds.map(v=>v[0]))-85,maxX=Math.max(...routeBounds.map(v=>v[0]))+85;
 const minZ=Math.min(...routeBounds.map(v=>v[1]))-85,maxZ=Math.max(...routeBounds.map(v=>v[1]))+85;
 const w=Math.ceil((maxX-minX)/dx)+1,h=Math.ceil((maxZ-minZ)/dx)+1;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=minX+i*dx,z=minZ+j*dx,[u,s]=project(x,z),d=Math.abs(u);
  let y=ground(u,s)-.095;
  // Completely below the road / contact envelope. It meets the hillside
  // outside the detailed roadside strip and cannot cover a dip in the road.
  if(d<8.5)y=gradeHeight(s)-.74-(1-smooth(6.4,8.5,d))*.32;
  else if(d<19.5)y-=.2*(1-smooth(17.2,19.5,d));
  p.push(x,y,z);t.push(x*.42,z*.42);
  const q=tint(u,s,y);c.push(q.r,q.g,q.b);
  if(i<w-1&&j<h-1){const v=j*w+i;ix.push(v,v+w,v+1,v+1,v+w,v+w+1)}
 }
 mesh(p,c,t,ix,'Distant connected terrain');
 const tmp=new T.Object3D(),stoneGeo=new T.IcosahedronGeometry(1,1),stoneMat=new T.MeshStandardMaterial({color:0xb2a79b,roughness:.96,metalness:0,envMapIntensity:.17});
 const sp=stoneGeo.attributes.position;for(let k=0;k<sp.count;k++){const x=sp.getX(k),y=sp.getY(k),z=sp.getZ(k),v=.87+.23*noise(x*7.5+y*4.5,z*8.0-y*5.2);sp.setXYZ(k,x*v,y*v,z*v)}sp.needsUpdate=true;stoneGeo.computeVertexNormals();
 const rocks=mountain?1050:1280,stones=new T.InstancedMesh(stoneGeo,stoneMat,rocks);stones.name='Weathered gravel and scattered rock fragments';
 const stoneTone=new T.Color();
 for(let i=0;i<rocks;i++){
  const s=sMin+(sMax-sMin)*seed(),side=seed()<.5?-1:1,d=.41+Math.pow(seed(),1.8)*12.7,u=side*(5.5+d),xy=place(u,s);
  const n=seed(),size=(mountain?.035:.019)+(mountain?.42:.19)*n*n*n+(seed()>.986?(mountain?.73:.25):0),hy=size*(.36+.51*seed());
  tmp.position.set(xy[0],ground(u,s)+hy*.60,xy[1]);tmp.rotation.set(seed()*.25,seed()*Math.PI*2,seed()*.2);tmp.scale.set(size*(.65+seed()*.69),hy,size*(.75+seed()*.72));tmp.updateMatrix();stones.setMatrixAt(i,tmp.matrix);
  stoneTone.set(mountain?0x858274:0xb7a17f).lerp(new T.Color(mountain?0xb9ada0:0x706658),seed()*.59);stones.setColorAt(i,stoneTone)
 }
 stones.instanceMatrix.needsUpdate=true;stones.computeBoundingSphere();group.add(stones);
 // A handful of multi-stem dry tufts / low scrub, scattered away from wheels.
 const tuftPos=[],tuftCol=[],tuftId=[];
 for(let j=0;j<8;j++){
  const ang=j*2.39996,c=Math.cos(ang),s=Math.sin(ang),r=.13+.035*(j%3),tip=.12+.08*((j*7)%5)/4;
  const n=tuftPos.length/3;tuftPos.push(-.012*s,0,.012*c,.012*s,0,-.012*c,r*c,tip,r*s);
  const q=new T.Color(mountain?(j%3?0x757e56:0x9c9665):(j%3?0x7c7454:0xb3a170));for(let k=0;k<3;k++)tuftCol.push(q.r,q.g,q.b);tuftId.push(n,n+1,n+2);
 }
 const tg=new T.BufferGeometry();tg.setAttribute('position',new T.Float32BufferAttribute(tuftPos,3));tg.setAttribute('color',new T.Float32BufferAttribute(tuftCol,3));tg.setIndex(tuftId);tg.computeVertexNormals();
 const tm=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide,envMapIntensity:.1});
 const count=mountain?330:172,tufts=new T.InstancedMesh(tg,tm,count);tufts.name='Sparse roadside grass and scrub';
 for(let i=0;i<count;i++){
  const s=sMin+(sMax-sMin)*seed(),side=seed()<.5?-1:1,u=side*(6.6+Math.pow(seed(),1.4)*12.2),xy=place(u,s),scale=.55+1.2*seed();
  tmp.position.set(xy[0],ground(u,s)-.02,xy[1]);tmp.rotation.set(0,seed()*6.283,0);tmp.scale.set(scale,scale,scale);tmp.updateMatrix();tufts.setMatrixAt(i,tmp.matrix)
 }
 tufts.instanceMatrix.needsUpdate=true;tufts.computeBoundingSphere();group.add(tufts);
 return {group,texture:tex,heightAt:(x,z)=>{const [u,s]=project(x,z);return ground(u,s)}};
}
window.ChassisLandscape=Object.freeze({create});
})();
