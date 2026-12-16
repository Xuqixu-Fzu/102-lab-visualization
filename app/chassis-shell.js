(() => {
'use strict';
// A generic six-axle heavy truck silhouette. Chassis-local metres: +Z forward.
// Illustration only: no production body, structural specification, or measured data.
function create(T) {
  const group = new T.Group();
  group.name = '通用重卡 · 高透外壳';
  const bins = new Map();
  function append(name, points) {
    if (!bins.has(name)) bins.set(name, []);
    for (const p of points) bins.get(name).push(...p);
  }
  function surface(name, ...p) {
    for (let i=1; i<p.length-1; i++) append(name,[p[0],p[i],p[i+1]]);
  }
  function trace(name, ...chain) {
    for (let i=1; i<chain.length; i++) append(name,[chain[i-1],chain[i]]);
  }
  const S = { paint:[0x759097,.211,.083], lower:[0x647a85,.175,.068],
    glass:[0x4b6d7d,.224,.091], roof:[0xb8c6c4,.126,.055], cabRoof:[0x8ea4a8,.194,.071],
    bed:[0x9bafb2,.155,.063], cargoTrim:[0x526873,.72,.31], cargoRib:[0x6b838a,.32,.14],
    tailLamp:[0x9c5446,.65,.29], grille:[0x42565e,.212,.074], headlamp:[0xf5e4b6,.222,.125],
    contour:[0x607d86,.69,.41], trim:[0x516b77,.56,.31], crease:[0x6d838a,.47,.25], cargoEdge:[0x5c7882,.76,.34] };
  const mats = [];
  const cab=new T.Group(), cargoBody=new T.Group();
  cab.name='Transparent truck cab';cargoBody.name='Separate transparent cargo body';
  group.add(cab,cargoBody);
  const cargoParts=new Set(['bed','roof','cargoEdge','cargoTrim','cargoRib','tailLamp']);
  function mesh(name, line, order) {
    const def=S[name], geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(bins.get(name),3));
    const opt={color:def[0],transparent:true,opacity:def[1],depthWrite:false};
    const material=line?new T.LineBasicMaterial({...opt,toneMapped:false}):
      new T.MeshStandardMaterial({...opt,roughness:name==='glass'?.36:.56,metalness:name==='signal'?.09:.22,side:T.DoubleSide});
    if (!line) {geo.computeVertexNormals(); material.forceSinglePass = true;}
    const shape=line?new T.LineSegments(geo,material):new T.Mesh(geo,material);
    shape.name = name;
    shape.renderOrder=order;
    (cargoParts.has(name)?cargoBody:cab).add(shape);mats.push([material,def[1],def[2]]);
  }

  // Eight control vertices down each cab side. Neither floor nor wheel-arch face is filled.
  const side = s => {
    const v=(x,y,z)=>[s*x,y,z];
    const a=v(1.12,.65,3.73), b=v(1.10,.68,5.90), c=v(1.08,1.14,6.29);
    const d=v(1.075,1.63,6.29), e=v(1.015,2.43,5.74), f=v(.97,2.60,5.43);
    const g=v(.97,2.60,3.99), h=v(1.03,2.40,3.74), j=v(1.10,1.61,3.73);
    // A-pillar and window aperture have different face materials, not a second transparent skin.
    const q1=v(1.097,1.67,3.96), q2=v(1.076,1.73,6.075);
    const q3=v(1.023,2.32,5.68), q4=v(1.046,2.32,3.96);
    surface('paint',a,b,c,d,q2,q1,j);
    surface('paint',j,q1,q4,h); surface('paint',h,q4,q3,e,f,g);
    surface('paint',q2,d,e,q3);
    surface('glass',q1,q2,q3,q4);
    surface('lower',v(1.082,.535,5.58),v(1.095,.535,5.98),b,v(1.12,.66,5.52));
    trace('contour',a,b,c,d,e,f,g,h,j,a);
    trace('trim',q1,q2,q3,q4,q1);
    trace('crease',v(1.117,1.41,3.78),v(1.111,1.41,5.88),v(1.09,1.46,6.22));
    trace('trim',v(1.117,.746,4.10),v(1.120,1.63,4.10),v(1.094,1.675,4.19));
    trace('crease',v(1.120,1.32,4.16),v(1.117,1.32,4.35));
    trace('crease',v(1.111,1.65,5.97),v(1.123,1.52,5.83),v(1.115,.80,5.83));
    trace('contour',v(1.085,.535,5.55),v(1.105,.535,5.97),b);
    return {a,b,c,d,e,f,g,h,j};
  };
  const L=side(-1), R=side(1);
  surface('cabRoof',L.f,R.f,R.g,L.g);
  surface('cabRoof',L.e,R.e,R.f,L.f);
  surface('paint',L.h,L.g,R.g,R.h);
  surface('lower',L.j,L.a,R.a,R.j);
  surface('paint',L.h,L.j,R.j,R.h);
  trace('contour',L.g,R.g,R.f,L.f,L.g);
  trace('contour',L.d,R.d,R.e,L.e,L.d);
  trace('trim',L.h,R.h);

  // Single sloped windshield plane and a lower front fascia with inset material zones.
  const windshieldEdge = (s,t)=>[s*(1.075-.060*t),1.63+.8*t,6.29-.55*t+.003];
  const w1=windshieldEdge(-.92,.105),w2=windshieldEdge(.92,.105),w3=windshieldEdge(.92,.91),w4=windshieldEdge(-.92,.91);
  surface('glass',w1,w2,w3,w4);
  surface('paint',L.d,R.d,w2,w1);surface('paint',L.d,w1,w4,L.e);
  surface('paint',L.e,w4,w3,R.e);surface('paint',w2,R.d,R.e,w3);
  trace('trim',w1,w2,w3,w4,w1);
  const face=(x,y)=>[x,y,6.345-.035*Math.abs(x)];
  surface('paint',L.c,L.d,R.d,R.c);
  const l0=face(-1.09,.52),r0=face(1.09,.52),l1=face(-1.115,.695),r1=face(1.115,.695);
  const lu=face(-1.05,1.12),ru=face(1.05,1.12);
  surface('lower',l0,r0,r1,ru,lu,l1);
  trace('contour',lu,l1,l0,r0,r1,ru);
  const zG=6.354, ga=[-.588,.786,zG],gb=[.588,.786,zG],gc=[.588,1.266,zG],gd=[-.588,1.266,zG];
  surface('grille',ga,gb,gc,gd); trace('trim',ga,gb,gc,gd,ga);
  for(const y of [.87,.955,1.04,1.125,1.21]) trace('trim',[-.54,y,zG+.003],[.54,y,zG+.003]);
  for(const s of [-1,1]) {
    const light=[[s*.706,.945,6.353],[s*1.002,.947,6.34],[s*.976,1.12,6.34],[s*.721,1.119,6.353]];
    surface('headlamp',...light); trace('trim',...light,light[0]);
    trace('contour',[s*.745,1.059,6.36],[s*.958,1.059,6.35]);
  }

  // Clearly separate the cab and van body. Both ride the same six-axle frame,
  // with no trailer joint, solid lower skirt or enclosing floor under the axles.
  const tail=-6.24, front=2.96, top=2.46, ledge=.635;
  const cargo=[[-1.125,tail],[1.125,tail],[1.16,tail+.10],[1.16,front-.11],[1.095,front],[-1.095,front],[-1.16,front-.11],[-1.16,tail+.10]];
  const at=(i,y)=>[cargo[i][0],y,cargo[i][1]];
  surface('roof',...cargo.map((_,i)=>at(i,top)));
  for(let i=0;i<cargo.length;i++) {
    const j=(i+1)%cargo.length;
    surface('bed',at(i,ledge),at(j,ledge),at(j,top),at(i,top));
    trace('cargoEdge',at(i,top),at(j,top));
    if([0,1,3,6].includes(i)) trace('cargoEdge',at(i,ledge),at(i,top));
    trace('cargoEdge',at(i,ledge),at(j,ledge));
  }
  for(const s of [-1,1]) {
    trace('cargoTrim',[s*1.161,.565,tail+.11],[s*1.161,.565,front-.11]);
    trace('cargoRib',[s*1.161,.809,tail+.13],[s*1.161,.809,front-.13]);
    for(const z of [-3.95,-1.68,.59]) trace('cargoRib',[s*1.161,.81,z],[s*1.161,2.35,z]);
    for(const y of [1.04,2.02]) trace('cargoTrim',[s*.94,y,tail-.007],[s*1.09,y,tail-.007]);
    trace('cargoTrim',[s*.10,.865,tail-.008],[s*.21,.865,tail-.008],[s*.21,2.285,tail-.008]);
    surface('tailLamp',[s*.817,.588,tail-.012],[s*1.072,.588,tail-.012],[s*1.072,.698,tail-.012],[s*.817,.698,tail-.012]);
  }
  trace('cargoTrim',[-1.08,.805,tail-.006],[-1.08,2.375,tail-.006],[1.08,2.375,tail-.006],[1.08,.805,tail-.006],[-1.08,.805,tail-.006]);
  trace('cargoTrim',[0,.805,tail-.009],[0,2.375,tail-.009]);
  trace('cargoRib',[-1.087,2.38,front+.003],[1.087,2.38,front+.003]);

  ['bed','roof','cabRoof','paint','glass','lower','grille','tailLamp','headlamp'].forEach((k,i)=>mesh(k,false,11+i));
  ['cargoEdge','cargoTrim','cargoRib','contour','trim','crease'].forEach((k,i)=>mesh(k,true,22+i));
  let isDetail=null;
  function setDetail(flag) {
    flag=Boolean(flag);
    if(flag===isDetail)return;
    isDetail=flag;
    for(const [material,overview,detail] of mats) material.opacity=flag?detail:overview;
  }
  setDetail(false);
  return {group,setDetail};
}
window.ChassisShell = Object.freeze({create});
})();
