(() => {
'use strict';
// One wind-turbine blade, scaled to the existing transparent demonstration
// compartment. Chassis-local metres: +Z forward, compartment z=-6.24..2.96.
function create(T){
 const group=new T.Group();group.name='Wind turbine blade demonstration cargo';
 const material=(color,roughness,metalness)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const skin=material(0xf2f0e8,.48,.04),rootSteel=material(0xa0a7a6,.38,.52),strap=material(0x827d65,.86,.02),saddleSteel=material(0x65736f,.58,.34),pad=material(0x343c3b,.92,.02),bolt=material(0x424d4e,.50,.55);
 const materials=[skin,rootSteel,strap,saddleSteel,pad,bolt];
 const L=8.66,rootZ=2.64,N=48,SECTIONS=67,PI=Math.PI;
 const knots=[0,.06,.15,.27,.43,.60,.75,.88,.96,1];
 const chords=[.78,.80,1.30,1.48,1.35,1.09,.76,.44,.18,.035],ratios=[1,.88,.38,.30,.245,.206,.167,.145,.125,.12];
 const mix=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
 function value(a,t){let i=0;while(i<knots.length-2&&t>knots[i+1])i++;return mix(a[i],a[i+1],smooth((t-knots[i])/(knots[i+1]-knots[i])))}
 function section(t,j){
  const a=j*2*PI/N,u=.5-.5*Math.cos(a),c=value(chords,t),th=value(ratios,t),sign=Math.sin(a)<0?-1:1;
  const xAir=c*(u-.43);
  // Smooth closed-surface thickness, gently cambered composite airfoil.
  const half=5*th*c*(.2969*Math.sqrt(u)-.126*u-.3516*u*u+.2843*u*u*u-.1036*u*u*u*u);
  const yAir=.035*c*Math.sin(PI*u)+sign*half;
  const blend=smooth(Math.min(1,Math.max(0,(t-.035)/.155))),r=.39+.018*Math.min(1,t/.06);
  const x=mix(-r*Math.cos(a),xAir,blend),y=mix(r*Math.sin(a),yAir,blend);
  const twist=(13*(1-t)-3)*PI/180,bx=-.03+.28*t*t,by=1.35+.23*t*t;
  return [bx+x*Math.cos(twist)-y*Math.sin(twist),by+x*Math.sin(twist)+y*Math.cos(twist),rootZ-L*t]
 }
 const positions=[],ids=[];
 for(let k=0;k<=SECTIONS;k++){
  const t=k/SECTIONS;
  for(let j=0;j<N;j++)positions.push(...section(t,j));
  if(k<SECTIONS)for(let j=0;j<N;j++){const a=k*N+j,b=k*N+(j+1)%N;ids.push(a,b,a+N,b,b+N,a+N)}
 }
 // Root and tip caps, closed geometry.
 const first=positions.length/3;positions.push(-.03,1.35,rootZ);
 const last=positions.length/3;positions.push(...Array.from({length:N},(_,j)=>section(1,j)).reduce((a,p)=>a.map((v,i)=>v+p[i]/N),[0,0,0]));
 for(let j=0;j<N;j++){ids.push(first,(j+1)%N,j);const a=SECTIONS*N+j,b=SECTIONS*N+(j+1)%N;ids.push(last,a,b)}
 const bladeGeo=new T.BufferGeometry();bladeGeo.setAttribute('position',new T.Float32BufferAttribute(positions,3));bladeGeo.setIndex(ids);bladeGeo.computeVertexNormals();bladeGeo.computeBoundingBox();
 const blade=new T.Mesh(bladeGeo,skin);blade.name='Lofted tapered composite blade';group.add(blade);
 const V=(x,y,z)=>new T.Vector3(x,y,z);
 function box(x,y,z,w,h,d,mat,name){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);o.name=name;group.add(o);return o
 }
 function cylinder(x,y,z,r,l,mat,axis='z',n=40){
  const o=new T.Mesh(new T.CylinderGeometry(r,r,l,n),mat);o.position.set(x,y,z);if(axis==='z')o.rotation.x=PI/2;group.add(o);return o
 }
 // Root mounting flange with a dark recessed ring and regularly spaced bolts.
 const flange=new T.Mesh(new T.RingGeometry(.28,.397,56),rootSteel);flange.position.set(-.03,1.35,rootZ+.007);flange.material.side=T.DoubleSide;group.add(flange);
 const inner=new T.Mesh(new T.CircleGeometry(.273,48),pad);inner.position.set(-.03,1.35,rootZ+.009);group.add(inner);
 for(let i=0;i<16;i++){const a=i*2*PI/16;cylinder(-.03+.337*Math.cos(a),1.35+.337*Math.sin(a),rootZ+.014,.017,.021,bolt,'z',8)}
 function saddle(t){
  const z=rootZ-L*t,points=Array.from({length:N},(_,i)=>section(t,i)),bottom=points.reduce((u,v)=>u[1]<v[1]?u:v);
  // Two outrigger legs on the existing side rails; the transverse member
  // sits above the pump pack, and a padded saddle meets the blade underside.
  for(const x of [-.78,.78]){
   box(x,.403,z,.16,.47,.4,saddleSteel,'Cargo support leg');
   box(x,.2,z,.25,.064,.48,rootSteel,'Cargo support foot');
  }
  box(0,.663,z,1.88,.10,.43,saddleSteel,'Cargo cross member');
  const lower=.713,top=bottom[1]-.018;
  if(top>lower)box(bottom[0],(top+lower)/2,z,.43,top-lower,.39,saddleSteel,'Shaped blade saddle');
  box(bottom[0],bottom[1]-.018/2,z,.40,.018,.39,pad,'Rubber contact pad');
  // Thin closed restraint around the actual blade section. Slight offset
  // above the skin avoids z-fighting and gives continuous contact.
  const q=[],ix=[],mid=points.reduce((s,p)=>[s[0]+p[0]/N,s[1]+p[1]/N],[0,0]);
  for(let i=0;i<N;i++){
   const p=points[i],dx=p[0]-mid[0],dy=p[1]-mid[1],n=Math.hypot(dx,dy)||1;
   const x=p[0]+.009*dx/n,y=p[1]+.009*dy/n;
   q.push(x,y,z-.043,x,y,z+.043);
   const a=2*i,b=2*((i+1)%N);ix.push(a,b,a+1,b,b+1,a+1)
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(q,3));geo.setIndex(ix);geo.computeVertexNormals();
  strap.side=T.DoubleSide;const band=new T.Mesh(geo,strap);band.name='Padded restraint band';group.add(band);
  const [loX,hiX]=[Math.min(...points.map(v=>v[0])),Math.max(...points.map(v=>v[0]))];
  for(const [x,sign] of [[loX,-1],[hiX,1]]){
   // Short continuous lashing leg from restraint to cross-member.
   const closest=points.reduce((a,b)=>Math.abs(a[0]-x)<Math.abs(b[0]-x)?a:b);
   const a=V(x,closest[1],z),b=V(clamp(x+sign*.11,-.91,.91),.715,z),dir=b.clone().sub(a);
   const o=new T.Mesh(new T.BoxGeometry(.063,.021,dir.length()),strap);o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(V(0,0,1),dir.normalize());group.add(o);
  }
 }
 const clamp=(a,b,c)=>Math.min(c,Math.max(b,a));
 saddle(.095);saddle(.777);
 let detailed=null;
 function setDetail(flag){flag=!!flag;if(flag===detailed)return;detailed=flag;for(const m of materials){m.transparent=flag;m.opacity=flag?.19:1;m.depthWrite=!flag;m.needsUpdate=true}}
 setDetail(false);
 const bounds=bladeGeo.boundingBox;
 return {group,setDetail,spec:Object.freeze({length:L,rootZ,tipZ:rootZ-L,bladeMin:bounds.min.toArray(),bladeMax:bounds.max.toArray(),supports:[rootZ-L*.095,rootZ-L*.777],illustrative:true})}
}
window.ChassisCargo=Object.freeze({create});
})();
