/* SEC seasonal planet — standalone, no external models or network dependencies. */
(()=>{
'use strict';
const PI=Math.PI,TAU=PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const hash=n=>{let x=Math.sin(n*127.1+311.7)*43758.5453123;return x-Math.floor(x)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const sphere=(lon,lat)=>[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)];
const terrain=(x,y,z)=>.53*x+.29*y-.31*z+.16*Math.sin(9*x+3*z)*Math.cos(7*y-2*z)+.095*Math.sin(17*z+6*y)*Math.sin(12*x)+.035*Math.sin(43*x+15*z)*Math.cos(31*y);
const palettes=[
 {land:[119,190,79],high:[195,224,116],sea:[12,89,123],shore:[47,160,163],sky:'#28463f',leaf:['#eac4c8','#e9aebc','#f5d6c9','#9ac66d','#bdde8a']},
 {land:[64,151,64],high:[169,207,83],sea:[8,80,126],shore:[38,153,170],sky:'#183f50',leaf:['#7eac43','#a4c45c','#58863c','#c1d573','#80b85e']},
 {land:[182,119,49],high:[248,193,83],sea:[15,76,110],shore:[45,144,151],sky:'#493729',leaf:['#dd7829','#efb74a','#bb4828','#f3d076','#995824']},
 {land:[192,216,229],high:[249,250,247],sea:[24,91,142],shore:[94,183,208],sky:'#20394f',leaf:['#bcd9df','#d8e8e8','#f1f5f5','#8eafb9','#c2d8e4']}
];
const N=288, TW=512,TH=256;
function makeTexture(season){
 const p=palettes[season], data=new Uint8ClampedArray(TW*TH*4);
 for(let j=0;j<TH;j++){const lat=PI*(.5-j/(TH-1));for(let i=0;i<TW;i++){
  const lon=TAU*(i/(TW-1)-.5),[x,y,z]=sphere(lon,lat),h=terrain(x,y,z);
  const grain=.5+.19*Math.sin(89*x+53*z)*Math.sin(111*y-23*z)+.18*Math.sin(29*x-38*y)*Math.cos(34*z+12*x);
  const cloud=.5+.25*Math.sin(14*x+8*z)*Math.cos(13*y-5*z)+.15*Math.sin(28*z-12*x)*Math.sin(24*y);
  let c;
  if(h>0){let k=clamp(.22+cloud*.55+h*.34+(grain-.5)*.22,0,1);c=p.land.map((v,a)=>mix(v,p.high[a],k));if(h<.023)c=c.map((v,a)=>mix(v,[235,218,145][a],.46));}
  else{
   let k=clamp(1+h*3.1,0,1)*.7+cloud*.15;
   c=p.sea.map((v,a)=>mix(v,p.shore[a],k));
   const wave=Math.abs(Math.sin(36*x+13*y+4*Math.sin(19*z))*Math.sin(43*y-15*z+3*Math.sin(22*x)));
   const foam=Math.pow(wave,13)*(season===3?30:13)+grain*11;
   c=c.map((v,a)=>v+foam*(a===0?.64:1));
   if(h>-.012)c=c.map((v,a)=>mix(v,[158,221,201][a],.48));
   if(season===3){const crack=Math.pow(1-Math.abs(Math.sin(16*x+21*y+4*Math.sin(12*z))),28)*Math.pow(1-Math.abs(Math.sin(10*z-13*y)),2)*20;c=c.map(v=>v+crack)}
   if(season===3&&(Math.abs(y)>.64||h>-.08)){const snow=clamp((Math.max(Math.abs(y)-.64,h+.08)) *5+cloud*.13,0,.9);c=c.map((v,a)=>mix(v,[200,233,241][a],snow));}
  }
  const k=(j*TW+i)*4; data[k]=c[0];data[k+1]=c[1];data[k+2]=c[2];data[k+3]=255;
 }}
 return data
}
const trees=[],flowers=[],schools=[];
for(let i=0;i<480;i++){
 const lon=TAU*hash(i*7+1)-PI,lat=Math.asin(2*hash(i*7+2)-1),v=sphere(lon,lat),h=terrain(...v);
 if(h>.075&&trees.length<84&&hash(i*7+3)>.35&&trees.every(a=>dot(a.v,v)<.994))trees.push({v,h:.085+hash(i*7+5)*.07,w:.026+hash(i*7+6)*.017,k:i});
 if(h>.015&&flowers.length<100)flowers.push({v,k:i});
 if(h<-.12&&schools.length<30&&hash(i*7+4)>.5)schools.push({lon,lat,k:i});
}
// Real depth-tested 3D geometry. Terrain, trunks and crowns share the same world coordinates.
function createPlanet(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:false,preserveDrawingBuffer:true});
 if(!gl)return null;
 const vert=`
 attribute vec3 aPos,aNormal,aColor;
 attribute float aKind;
 uniform mat3 uRot;uniform vec2 uScale;
 varying vec3 vPos,vNormal,vColor,vView;varying float vKind;
 void main(){vec3 v=uRot*aPos;vView=v;vPos=aPos;vNormal=uRot*aNormal;vColor=aColor;vKind=aKind;gl_Position=vec4(v.xy*uScale,-v.z*.52,1.0);}
 `;
 const frag=`
 precision highp float;
 uniform mat3 uRot;uniform float uTime,uSeason,uPass,uOpacity;
 varying vec3 vPos,vNormal,vColor,vView;varying float vKind;
 float rnd(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
 float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(rnd(i),rnd(i+vec3(1,0,0)),f.x),mix(rnd(i+vec3(0,1,0)),rnd(i+vec3(1,1,0)),f.x),f.y),mix(mix(rnd(i+vec3(0,0,1)),rnd(i+vec3(1,0,1)),f.x),mix(rnd(i+vec3(0,1,1)),rnd(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float fbm(vec3 p){return .55*noise(p)+.27*noise(p*2.09)+.12*noise(p*4.17)+.06*noise(p*8.23);}
 float height(vec3 p){return .53*p.x+.29*p.y-.31*p.z+.16*sin(9.0*p.x+3.0*p.z)*cos(7.0*p.y-2.0*p.z)+.095*sin(17.0*p.z+6.0*p.y)*sin(12.0*p.x)+.035*sin(43.0*p.x+15.0*p.z)*cos(31.0*p.y);}
 void main(){
 vec3 p=normalize(vPos),n=normalize(vNormal),L=normalize(vec3(-.55,.70,.92)),V=vec3(0,0,1),H=normalize(L+V);
 float diffuse=max(dot(n,L),0.0),facing=max(dot(n,V),0.0);
 vec3 c=vColor;float alpha=1.0;
 if(vKind<.5){
  float h=height(p);float front=dot(normalize(vView),V);
  if(uPass<.5&&(h>=0.0||front>=0.0))discard;
  if(uPass>.5&&uPass<1.5&&h<0.0)discard;
  if(uPass>1.5&&(h>=0.0||front<0.0))discard;
  if(uPass<.5){gl_FragColor=vec4(.025,.18,.27,1.);return;}
  float grain=fbm(p*33.0),broad=fbm(p*8.0);
  if(h<0.0){
   float depth=1.0-smoothstep(-.40,-.025,h);
   vec3 sea=mix(vec3(.035,.37,.38),vec3(.009,.10,.19),depth);
   sea=mix(sea,vec3(.04,.59,.55),(1.0-depth)*smoothstep(.29,.73,broad)*.63);
   float reef=(1.0-depth)*smoothstep(.47,.75,grain);
   sea=mix(sea,vec3(.23,.65,.53),reef*.23);
   // Multiple small flowing wave normals plus sky reflection and a broad sun glitter path.
   vec3 wave=vec3(sin(dot(p,vec3(78,19,39))+uTime*.83+noise(p*15.0)*6.0),
   sin(dot(p,vec3(-43,91,28))-uTime*.65+noise(p*18.0)*5.0),
   sin(dot(p,vec3(35,-51,83))+uTime*.53));
   vec3 tang=wave-p*dot(wave,p);vec3 wn=normalize(n+uRot*tang*.024);
   float fresnel=pow(1.0-max(dot(wn,V),0.0),3.0);
   float glint=pow(max(dot(wn,H),0.0),115.0)*.50+pow(max(dot(wn,H),0.0),18.0)*.095;
   float rip=sin(dot(p,vec3(112,47,63))+uTime*.75+5.0*fbm(p*21.0));
   float wav=pow(max(0.,rip),14.0)*smoothstep(.48,.76,noise(p*51.0));
   float foam=(1.0-smoothstep(0.001,.014+grain*.006,abs(h)))*(.7+grain*.3);
   c=sea*(.54+.49*diffuse)+vec3(.14,.36,.49)*fresnel*.78+vec3(.83,.94,.94)*glint+vec3(.54,.78,.79)*wav*.065;
   c=mix(c,vec3(.74,.91,.83),foam*.78);
   if(uPass<.5)c=vec3(.025,.18,.27)*(.66+.34*broad);
   else alpha=clamp(uOpacity+fresnel*.34+glint*.32+foam*.42,0.12,.94);
   if(uSeason>2.5){
    float ice=smoothstep(.44,.85,abs(p.y)+(.12+grain*.10))*.88+(1.0-depth)*.21;
    float cracks=pow(1.0-abs(sin(dot(p,vec3(25,18,12))+noise(p*10.)*4.0)),20.)*smoothstep(.35,.75,grain);
    if(uPass>1.5){c=mix(c,vec3(.46,.71,.82)*(.58+.42*diffuse)+cracks*.13,clamp(ice,0.,.95));alpha=mix(alpha,.93,ice*.85);}
   }
  }else{
   vec3 lo,hi;
   if(uSeason<.5){lo=vec3(.20,.40,.13);hi=vec3(.64,.77,.28);}
   else if(uSeason<1.5){lo=vec3(.10,.29,.075);hi=vec3(.49,.65,.20);}
   else if(uSeason<2.5){lo=vec3(.33,.19,.067);hi=vec3(.78,.51,.20);}
   else{lo=vec3(.40,.54,.58);hi=vec3(.91,.94,.93);}
   c=mix(lo,hi,smoothstep(.20,.83,broad*.78+grain*.22+h*.12));
   float mountain=smoothstep(.39,.76,h)*smoothstep(.36,.70,broad);
   c=mix(c,vec3(.39,.38,.30),mountain*.70);
   if(uSeason>2.5)c=mix(c,vec3(.92,.95,.94),mountain*.85);
   float sand=1.0-smoothstep(.006,.040,h);
   c=mix(c,uSeason>2.5?vec3(.83,.88,.86):vec3(.72,.62,.39),sand);
   c*=.48+.64*diffuse;c*=.94+.11*grain;c*=vColor;if(front<0.0)c=mix(vec3(.025,.16,.23),c,.19);
  }
  c+=vec3(.12,.26,.31)*pow(1.0-facing,5.0)*.35;
 }else{
  float grain=fbm(vPos*340.0),f=fbm(vPos*100.0);
  c*=.38+.78*diffuse;c*=.82+.35*grain;
  if(vKind>1.5)c+=vec3(.16,.23,.12)*pow(max(dot(n,H),0.0),18.0)*.20+vColor*(f-.5)*.19;
  if(vKind>2.5)c+=vColor*.30+vec3(.10,.14,.16)*pow(max(dot(n,H),0.0),35.0);
 }
 gl_FragColor=vec4(pow(max(c,vec3(0.0)),vec3(.91)),alpha);
 }`;
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh}
 const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,vert),fs=shader(gl.FRAGMENT_SHADER,frag);gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
 const attrs=['aPos','aNormal','aColor','aKind'].map(s=>gl.getAttribLocation(program,s));
 const un={};for(const a of ['uRot','uScale','uTime','uSeason','uPass','uOpacity'])un[a]=gl.getUniformLocation(program,a);
 const radial=v=>{let h=terrain(...v);return 1+Math.max(0,h)*.085+Math.max(0,h-.30)*.055};
 const point=v=>mul(v,radial(v));
 const surfaceNormal=v=>{const u=norm(cross(Math.abs(v[1])>.90?[1,0,0]:[0,1,0],v)),w=cross(v,u),e=.0015;
  return norm(cross(add(point(norm(add(v,mul(u,e)))),mul(point(norm(add(v,mul(u,-e)))),-1)),add(point(norm(add(v,mul(w,e)))),mul(point(norm(add(v,mul(w,-e)))),-1))))};
 let verts=[];
 const vertex=(p,n,c,k)=>verts.push(...p,...n,...c,k);
 const tri=(a,b,c,col,k)=>{vertex(a[0],a[1],a[2]||col,k);vertex(b[0],b[1],b[2]||col,k);vertex(c[0],c[1],c[2]||col,k)};
 function buffer(){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);let result={b,count:verts.length/10};verts=[];return result}
 function mesh(rows,cols,fn,col,k){const g=[];for(let j=0;j<=rows;j++){let row=[];for(let i=0;i<=cols;i++)row.push(fn(i/cols,j/rows));g.push(row)}for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){tri(g[j][i],g[j+1][i],g[j][i+1],col,k);tri(g[j][i+1],g[j+1][i],g[j+1][i+1],col,k)}}
 mesh(84,154,(u,v)=>{const s=sphere(TAU*u-PI,PI*(v-.5));let ao=1;
  if(terrain(...s)>0)for(const o of trees){const d=1-dot(s,o.v);if(d<.004)ao=Math.min(ao,1-.34*Math.exp(-d*1500))}
  return [point(s),surfaceNormal(s),[ao,ao,ao]]},[1,1,1],0);
 const earth=buffer();
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
 const basis=n=>{const x=norm(cross(Math.abs(n[1])>.9?[1,0,0]:[0,1,0],n));return [x,cross(n,x)]};
 function tube(a,b,r1,r2,c,k=1){const n=norm(add(b,mul(a,-1))),[x,z]=basis(n);mesh(1,7,(u,v)=>{let f=TAU*u,rr=add(mul(x,Math.cos(f)),mul(z,Math.sin(f)));return [add(add(mul(a,1-v),mul(b,v)),mul(rr,mix(r1,r2,v))),rr]},c,k)}
 function crown(center,n,rx,ry,rz,col,seed,kind=2){
  const [x,z]=basis(n);
  mesh(5,9,(u,v)=>{const a=TAU*u,b=PI*(v-.5),s=[Math.cos(b)*Math.cos(a),Math.sin(b),Math.cos(b)*Math.sin(a)];const f=1+.12*Math.sin(a*5+seed)*Math.cos(b*4)+.07*Math.sin(a*8+b*9+seed);
   const delta=add(add(mul(x,s[0]*rx*f),mul(n,s[1]*ry*f)),mul(z,s[2]*rz*f));
   const normal=norm(add(add(mul(x,s[0]/rx),mul(n,s[1]/ry)),mul(z,s[2]/rz)));
   return [add(center,delta),normal]},col,kind)
 }
 function buildTrees(season){
  const leaf=season===0?['#b4ce5a','#e1a6ad','#edc2c8','#90b453','#d2d99b']:season===1?['#456d2c','#7c9c3e','#a0b957','#557c37','#6f9234']:season===2?['#ca6d27','#dba044','#9e3f25','#e2b84c','#a66a30']:['#344e4c','#4b6f70','#607e7d','#45636a','#77999b'];
  for(const o of trees){
   const n=o.v,h=terrain(...n);if(h<.075)continue;
   const [x,z]=basis(n),base=point(n),size=(.77+hash(o.k*31)*.48),height=o.h*size*1.15,w=o.w*size*1.43;
   const loc=(a,b,c)=>add(base,add(add(mul(x,a),mul(n,b)),mul(z,c)));
   const bark=season===3?[.34,.35,.31]:[.37,.24,.13],c=rgb(leaf[o.k%leaf.length]);
   const top=loc(w*.10,height,0);
   tube(loc(0,-.004,0),top,w*.14,w*.045,bark);
   if(season===3){
    for(let j=0;j<5;j++){
     const y=height*(.23+j*.151),r=w*(1.05-j*.181),tierH=height*(.24-j*.009);
     mesh(5,14,(u,v)=>{
      const a=TAU*u,rad=add(mul(x,Math.cos(a)),mul(z,Math.sin(a)));
      const irregular=1+.13*Math.sin(a*7+o.k+j)+.08*Math.cos(a*11+j);
      const rr=r*Math.pow(1-v,.50)*irregular;
      const p=add(loc(0,y+tierH*v-.032*height*(1-v)*Math.sin(a*7+o.k+j),0),mul(rad,rr));
      const normal=norm(add(rad,mul(n,r/tierH*.85)));
      const snow=clamp(.34+v*.69+.17*Math.sin(a*5+o.k+j)+.13*Math.sin(a*9-j),0,1);
      return [p,normal,c.map((v,k)=>mix(v,[.88,.94,.95][k],snow))]
     },c,2);
     if(j<4)for(let k=0;k<4;k++){const a=k*PI/2+o.k+j*.7;
      crown(loc(Math.cos(a)*r*.62,y+tierH*.37,Math.sin(a)*r*.62),n,r*.34,tierH*.23,r*.33,[.79,.88,.90],o.k+k+j,2);
     }
    }
   }else{
    for(let j=0;j<9;j++){
     const a=j*2.39996+o.k,r=w*(.35+hash(o.k*19+j)*.43),y=height*(.48+hash(o.k*29+j)*.49);
     const end=loc(Math.cos(a)*r,y,Math.sin(a)*r),start=loc(0,height*(.35+j*.035),0);
     tube(start,end,w*.065,w*.021,bark);
     const shade=.80+hash(o.k*13+j)*.28;
     crown(end,n,w*(.66+hash(j+o.k)*.19),height*.245,w*.73,c.map(v=>v*shade),o.k+j,2);
    }
    crown(top,n,w*.76,height*.235,w*.74,c.map(v=>v*1.08),o.k,2);
   }
  }
  return buffer()
 }
 // Underwater bodies live inside the radius; land animals follow the elevated surface.
 let seaBuffer=null,seaTick=-1,treeBuffer=null,treeSeason=-1;
 function buildLife(time,season){
  const ell=(p,n,x,rx,ry,rz,c)=>{const z=cross(n,x);mesh(5,10,(u,v)=>{const a=TAU*u,b=PI*(v-.5),sx=Math.cos(b)*Math.cos(a),sy=Math.sin(b),sz=Math.cos(b)*Math.sin(a);return [add(p,add(add(mul(x,sx*rx),mul(n,sy*ry)),mul(z,sz*rz))),norm(add(add(mul(x,sx/rx),mul(n,sy/ry)),mul(z,sz/rz)))]},c,3)};
  function swimmer(v,angle,size,c,type,depth,phase){
   if(terrain(...v)>-.075)return;
   const [x,z]=basis(v),d=add(mul(x,Math.cos(angle)),mul(z,Math.sin(angle))),side=cross(v,d),base=mul(v,depth);
   const loc=(a,b,h=0)=>add(base,add(add(mul(d,a*size),mul(side,b*size)),mul(v,h*size)));
   const P=p=>[p,v],fin=(a,b,c1,col=c)=>tri(P(a),P(b),P(c1),col,3);
   const flap=Math.sin(time*3+phase)*.30;
   if(type==='turtle'){
    ell(base,v,d,size*.63,size*.26,size*.43,c);ell(loc(.77,0),v,d,size*.22,size*.18,size*.17,[.77,.87,.46]);
    for(let s of [-1,1]){fin(loc(.34,s*.22),loc(.10,s*.77,flap),loc(-.28,s*.40),[.57,.72,.40]);fin(loc(-.43,s*.18),loc(-.75,s*.57,-flap),loc(-.71,s*.12),c)}
   }else if(type==='ray'){
    ell(base,v,d,size*.55,size*.13,size*.43,c);
    for(let s of [-1,1]){fin(loc(.48,s*.08),loc(-.20,s*1.15,flap),loc(-.62,s*.18),c);fin(loc(.48,s*.08),loc(-.20,s*1.15,flap),loc(-.10,s*.15),[.70,.62,.90])}
    tube(loc(-.42,0),loc(-1.35,.12,flap),size*.048,size*.012,c,3);
   }else if(type==='seal'){
    ell(base,v,d,size*.69,size*.32,size*.33,c.map(n=>n*.82));
    ell(loc(.61,0,.05),v,d,size*.33,size*.30,size*.29,c);
    ell(loc(.85,0,.02),v,d,size*.13,size*.13,size*.16,[.36,.42,.47]);
    for(let s of [-1,1]){fin(loc(.14,s*.21),loc(-.12,s*.62,flap),loc(-.44,s*.16),c);fin(loc(-.59,s*.08),loc(-1.02,s*.23,flap),loc(-.77,s*.05),c)}
   }else{
    const big=type==='whale'||type==='dolphin',seal=false;
    ell(base,v,d,size*.72,size*(big?.27:.20),size*(big?.30:.23),c);
    ell(loc(big?.42:.52,0),v,d,size*.37,size*.17,size*.18,c);
    if(type==='dolphin')ell(loc(.83,0),v,d,size*.23,size*.09,size*.10,c);
    if(big)ell(loc(.15,0,-.14),v,d,size*.48,size*.15,size*.24,[.73,.86,.89]);
    const tail=loc(-.70,0,flap*.25);
    for(let s of [-1,1]){fin(tail,loc(-1.12,s*(big?.48:.30),flap),loc(-1.04,0,flap),c);fin(loc(.08,s*.13),loc(-.25,s*.57,-.15+flap*.15),loc(-.34,s*.12),c)}
    if(!seal)fin(loc(.14,0,.17),loc(-.16,0,.55),loc(-.36,0,.17),c);
   }
  }
  const primary=['dolphin','whale','ray','seal'][season],secondary=['fish','turtle','fish','fish'][season];
  const cols=[[.53,.80,.96],[.40,.69,.88],[.70,.56,.95],[.80,.88,.96]];
  // Front-facing deep-water region also moves with the globe rather than the camera.
  const sites=[[-.55,.19],[-.84,-.39],[-1.22,.46],[.02,-.48]];
  sites.forEach(([lon,lat],i)=>{let v=sphere(lon+.14*Math.sin(time*.29+i),lat+.075*Math.sin(time*.35+i*2));swimmer(v,.4*Math.cos(time*.29+i),i===0?.15:i===1?.105:.065,cols[season],i<2?primary:secondary,.78+i*.045,i)});
  schools.slice(0,8).forEach((s,k)=>{const l=s.lon+.07*Math.sin(time*.44+s.k),a=s.lat+.035*Math.cos(time*.33+s.k);for(let j=0;j<4;j++)swimmer(sphere(l+.043*j,a+.025*Math.sin(j*2+s.k)),.4*Math.sin(s.k),.018,[.84,.75+(k%2)*.17,.43+(season%2)*.35],'fish',.87+j*.018,s.k+j)});
  // Surface birds (seasonal palettes and wing shapes) follow a continuous flight path.
  const birdCol=season===0?[.91,.81,.56]:season===1?[.92,.96,.96]:season===2?[.79,.67,.45]:[.96,.97,.99];
  for(let i=0;i<5;i++){
   const v=sphere(.45+time*.14+i*.28,.49+.15*Math.sin(time*.38+i)),[x,z]=basis(v),b=mul(v,1.20+.019*Math.sin(time*2+i)),s=.036+(i%2)*.006;
   const loc=(a,c,h=0)=>add(b,add(add(mul(x,a*s),mul(z,c*s)),mul(v,h*s)));
   ell(b,v,x,s*.52,s*.20,s*.19,birdCol);
   const flap=Math.sin(time*4.7+i)*.75;
   for(let side of [-1,1]){const p=[loc(0,0),v],q=[loc(-.24,side*1.05,flap),v],r=[loc(-.64,side*.40,flap*.32),v];tri(p,q,r,birdCol,3);tri(p,r,[loc(-.28,side*.15),v],[.38,.38,.36],3)}
  }
  // Land animal trails are checked against terrain on each update.
  const animals=season===0?'rabbit':season===1?'fox':season===2?'deer':'penguin';
  const candidates=trees.filter(o=>terrain(...o.v)>.24);
  for(let i=0;i<Math.min(5,candidates.length);i++){
   const src=candidates[(i*7+3)%candidates.length].v,[tx,tz]=basis(src),v=norm(add(src,add(mul(tx,.085*Math.sin(time*.52+i)),mul(tz,.065*Math.cos(time*.52+i)))));
   if(terrain(...v)<.11)continue;
   const b=point(v),[x,z]=basis(v),s=animals==='deer'?.042:.035;
   const loc=(a,c,h)=>add(b,add(add(mul(x,a*s),mul(z,c*s)),mul(v,h*s)));
   const fur=animals==='rabbit'?[.86,.80,.69]:animals==='fox'?[.88,.35,.13]:animals==='deer'?[.58,.32,.16]:[.13,.17,.21];
   if(animals==='penguin'){ell(loc(0,0,.68),v,x,s*.38,s*.69,s*.40,fur);ell(loc(.12,0,.65),v,x,s*.33,s*.53,s*.41,[.91,.94,.93]);ell(loc(0,0,1.28),v,x,s*.31,s*.32,s*.31,fur);tri([loc(.22,0,1.28),v],[loc(.72,0,1.22),v],[loc(.2,0,1.12),v],[.96,.61,.14],3)}
   else{
    ell(loc(0,0,.57),v,x,s*.67,s*.36,s*.36,fur);ell(loc(.62,0,.89),v,x,s*.30,s*.32,s*.28,fur);
    for(let k=0;k<4;k++){const a=k<2?-.43:.43,c=k%2?.24:-.24,step=.18*Math.sin(time*5+i+k*PI);tube(loc(a,c,.42),loc(a+step,c,.04),s*.07,s*.045,fur,3)}
    for(let side of [-1,1])tube(loc(.62,side*.14,1.04),loc(.55,side*.19,animals==='deer'?1.69:1.39),s*.085,s*.039,fur,3);
    if(animals==='fox')tube(loc(-.5,0,.53),loc(-1.15,0,.72),s*.15,s*.045,fur,3)
   }
  }
  return buffer()
 }
 function draw(b){gl.bindBuffer(gl.ARRAY_BUFFER,b.b);attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===3?1:3,gl.FLOAT,false,40,i===3?36:i*12)});gl.drawArrays(gl.TRIANGLES,0,b.count)}
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
 return {healthy(){return !gl.isContextLost()},render(W,H,yaw,pitch,zoom,season,time,opacity,life){
  if(treeSeason!==season){if(treeBuffer)gl.deleteBuffer(treeBuffer.b);treeBuffer=buildTrees(season);treeSeason=season}
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),R=Math.min(W*.35,H*.30)*zoom;
  const rot=new Float32Array([c,sp*s,-cp*s,0,cp,sp,s,-sp*c,cp*c]);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(program);
  gl.uniformMatrix3fv(un.uRot,false,rot);gl.uniform2f(un.uScale,2*R/W,2*R/H);gl.uniform1f(un.uSeason,season);gl.uniform1f(un.uTime,time);gl.uniform1f(un.uOpacity,opacity);
  gl.disable(gl.BLEND);gl.depthMask(true);gl.uniform1f(un.uPass,0);draw(earth);gl.uniform1f(un.uPass,1);draw(earth);draw(treeBuffer);
  if(life){let tick=Math.floor(time*7)+season*10000000;if(tick!==seaTick){if(seaBuffer)gl.deleteBuffer(seaBuffer.b);seaBuffer=buildLife(time,season);seaTick=tick}if(seaBuffer)draw(seaBuffer)}
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.uniform1f(un.uPass,2);draw(earth);gl.depthMask(true);gl.disable(gl.BLEND);if(gl.isContextLost())throw Error('WebGL context lost');const err=gl.getError();if(err!==gl.NO_ERROR)throw Error('WebGL error '+err);
 },dispose(){gl.deleteBuffer(earth.b);if(treeBuffer)gl.deleteBuffer(treeBuffer.b);if(seaBuffer)gl.deleteBuffer(seaBuffer.b);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}

window.SECPlanetGuide=({body,t,grid,layout})=>{
 const root=document.createElement('div');root.className='sec-season-root';body.replaceChildren(root);
 const st=document.createElement('style');
 st.textContent=`
 .sec-season-root{color:#eaf4fa;background:#081923;border-radius:0 0 14px 14px;overflow:hidden}
 .sec-season-root *{box-sizing:border-box}
 .ss-layoutbar{display:flex;align-items:center;gap:8px;padding:6px 8px;background:#102c3c;color:#eaf4fa;font-weight:700;font-size:12px}.ss-layoutbar select{flex:1;min-width:0;background:#1b3949;color:#fff;border:1px solid #79afb4;border-radius:7px;min-height:38px;padding:5px 8px;font:600 13px system-ui}.ss-orbit[hidden]{display:none!important}.sec-season-root:fullscreen,.sec-season-root.ss-fullroot{background:#081923;overflow:auto;height:100dvh;max-height:100dvh}.sec-season-root.ss-fullroot{position:fixed;inset:0;z-index:2147483000}.sec-season-root:fullscreen .ss-stage,.sec-season-root.ss-fullroot .ss-stage{height:clamp(300px,65dvh,640px)}.sec-season-root:fullscreen .ss-close,.sec-season-root.ss-fullroot .ss-close{display:block}.ss-top,.ss-controls{display:flex;gap:5px;align-items:center;padding:8px;background:#102c3c}
 .ss-top button,.ss-controls button{flex:1;min-height:38px;border:1px solid #496571;border-radius:9px;color:#e1eff5;background:#1b3949;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;padding:5px 3px}
 .ss-top button[aria-pressed=true]{color:#112c38;background:var(--active,#bde2ad);border-color:var(--active,#bde2ad)}
 .ss-controls button[aria-pressed=true]{background:#367080;border-color:#79afb4}
 .ss-stage{position:relative;overflow:hidden;isolation:isolate;height:clamp(420px,128vw,590px);background:radial-gradient(ellipse at 50% 46%,var(--sky,#294c47),#10242e 56%,#071018 90%);transition:background .4s}
 .ss-stage:fullscreen{width:100%;height:100%;max-height:none;background-color:#081923}
 .ss-stage.ss-full{position:fixed;inset:0;height:100dvh;z-index:2147483000}
 .ss-stars{position:absolute;inset:0;pointer-events:none;opacity:.22;background-image:radial-gradient(circle,#b9eaf7 0 1px,transparent 1.6px),radial-gradient(circle,#9fd9ce 0 .7px,transparent 1.4px);background-size:63px 69px,97px 103px;background-position:4px 17px,36px 49px}
 .ss-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}
 .ss-canvas:active{cursor:grabbing}
 .ss-orbit{position:absolute;inset:0;pointer-events:none}
 .ss-orbit a{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;gap:3px;width:clamp(66px,21%,106px);min-height:40px;padding:5px 4px;border-radius:11px;border:1px solid #c0e8e790;background:linear-gradient(155deg,#f4fffff5,#d8e9e9f0);color:#163644;text-decoration:none;text-align:center;font:700 12px/1.17 system-ui,sans-serif;box-shadow:0 3px 9px #0006;pointer-events:auto;touch-action:manipulation;overflow-wrap:anywhere}
 .ss-orbit a .ss-icon{font-size:15px;flex:none}.ss-orbit a:active{background:#b9edd9}
 .ss-note{text-align:center;padding:7px 5px 10px;color:#b8cdd5;font:12px/1.35 system-ui,sans-serif;background:#102c3c}
 .ss-settings{padding:8px 10px;background:#102c3c;border-top:1px solid #48616c}.ss-settings summary{cursor:pointer;font-weight:700;padding:6px 2px}.ss-options{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.ss-options label{display:grid;gap:4px;font-size:12px}.ss-options select,.ss-options button{width:100%;min-height:36px;border:1px solid #648491;border-radius:7px;background:#1b3949;color:#eaf4fa;font:600 12px system-ui;padding:5px}.ss-options input{width:100%;accent-color:#a9d6ce}.ss-install{grid-column:1/-1}.ss-orbit[data-look=glass] a{background:linear-gradient(150deg,#8fcdd54d,#193744dc);color:#efffff;border-color:#80cbd2;box-shadow:0 4px 8px #0008,inset 0 1px #e7ffff99}.ss-orbit[data-look=round] a{border-radius:50%;width:54px;min-height:54px;flex-direction:column;font-size:9px;gap:1px}.ss-orbit[data-look=round] a .ss-icon{font-size:18px}.ss-orbit.ss-grid{position:relative;inset:auto;display:grid;grid-template-columns:repeat(2,1fr);padding:7px;gap:6px;background:#102c3c;pointer-events:auto}.ss-orbit.ss-grid a{position:static;transform:none;width:100%;border-radius:9px;min-height:38px;flex-direction:row;font-size:12px}.ss-stage.ss-grid-mode{height:clamp(310px,92vw,460px)}.ss-stage:fullscreen{height:100%}.ss-eco{padding:5px 3px;background:#102c3c;font:11px system-ui;color:#bde8ec;text-align:center;pointer-events:none}.ss-eco:empty{display:none}.ss-close{display:none;position:absolute;top:8px;right:8px;z-index:5;min-height:36px;background:#1b3949;border:1px solid #82a9af;color:#fff;border-radius:8px;padding:4px 12px}
 .ss-stage:fullscreen .ss-close,.ss-stage.ss-full .ss-close{display:block}
 @media(max-width:360px){.ss-orbit a{font-size:11px;gap:2px}.ss-orbit a .ss-icon{font-size:12px}}
 `;
 root.append(st);
 const top=document.createElement('div');top.className='ss-top';
 const layoutBar=document.createElement('div');layoutBar.className='ss-layoutbar';const stage=document.createElement('div');stage.className='ss-stage';stage.dataset.noswipe='1';
 const stars=document.createElement('div');stars.className='ss-stars';
 let canvas=document.createElement('canvas');canvas.className='ss-canvas';canvas.setAttribute('tabindex','0');canvas.setAttribute('role','img');
 const orbit=document.createElement('nav');orbit.className='ss-orbit';
 const exit=document.createElement('button');exit.className='ss-close';exit.type='button';exit.textContent='×';
 const controls=document.createElement('div');controls.className='ss-controls';
 const note=document.createElement('div');note.className='ss-note';const eco=document.createElement('div');eco.className='ss-eco';
 stage.append(stars,canvas,orbit,exit);root.append(top,layoutBar,stage,eco,controls,note);
 let saved={};try{saved=JSON.parse(localStorage.getItem('vrt.sec.seasons.1')||'{}')||{}}catch{}
 let season=clamp(Number.isInteger(saved.season)?saved.season:1,0,3),spin=saved.spin!==false,ring=saved.ring!==false,zoom=1,yaw=-.25,pitch=.12,phase=0;
 let auto=saved.auto!==false,period=[15,30,60,120].includes(saved.period)?saved.period:30,menu=['orbit','fixed','sides','grid','above','scene'].includes(saved.menu)?saved.menu:'orbit',look=['card','glass','round'].includes(saved.look)?saved.look:'glass',opacity=Number.isFinite(saved.opacity)?clamp(saved.opacity,.20,.80):.40,life=saved.life!==false,graphics=saved.graphics==='simple'?'simple':'auto',seasonElapsed=0;
 if(layout==='both'){menu='sides';ring=false} else ring=menu==='orbit';
 let disposed=false,visible=true,raf=0,last=0,dirty=true,lastInput=0,hadCanvas=true,links=[],sig='';
 const persist=()=>{try{localStorage.setItem('vrt.sec.seasons.1',JSON.stringify({season,spin,ring,auto,period,menu,look,opacity,life,graphics}))}catch{}};
 const button=(parent,fn)=>{const b=document.createElement('button');b.type='button';b.onclick=fn;parent.append(b);return b};
 function changeSeason(i,manual=false){season=i;seasonElapsed=0;if(manual)auto=false;if(!renderer)texture=textures[i]||(textures[i]=makeTexture(i));persist();refreshControls();dirty=true;render();kick()}
 const sButtons=palettes.map((p,i)=>button(top,()=>changeSeason(i,true)));
 const autoBtn=button(top,()=>{auto=!auto;seasonElapsed=0;persist();refreshControls();kick()});
 const play=button(controls,()=>{spin=!spin;persist();refreshControls();kick()});
 const ringBtn=button(controls,()=>{menu=menu==='orbit'?'fixed':'orbit';ring=menu==='orbit';persist();refreshControls();position();kick()});
 const reset=button(controls,()=>{yaw=-.25;pitch=.12;zoom=1;phase=0;dirty=true;render();position();kick()});
 const full=button(controls,()=>{if(document.fullscreenElement===root||root.classList.contains('ss-fullroot'))hideFull();else{if(root.requestFullscreen)root.requestFullscreen().catch(()=>root.classList.add('ss-fullroot'));else root.classList.add('ss-fullroot')}});
 function hideFull(){if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});root.classList.remove('ss-fullroot')}
 exit.onclick=hideFull;
 const settings=document.createElement('details');settings.className='ss-settings';const summary=document.createElement('summary');summary.textContent=t('⚙ 星球設定','⚙ Planet settings','⚙ ការកំណត់');const opts=document.createElement('div');opts.className='ss-options';settings.append(summary,opts);root.append(settings);
 const option=(label,choices,value,change,parent=opts)=>{const l=document.createElement('label'),span=document.createElement('span'),select=document.createElement('select');span.textContent=label;for(let [v,n] of choices)select.add(new Option(n,v));select.value=value;select.onchange=()=>{change(select.value);persist();refreshControls();dirty=true;render();kick()};l.append(span,select);parent.append(l);return select};
 const menuOpt=option(t('選單排列','Menu layout','ម៉ឺនុយ'),[['orbit',t('環繞旋轉','Orbit','វិលជុំ')],['fixed',t('四周固定','Fixed ring','ថេរ')],['sides',t('左右兩側','Both sides','សងខាង')],['grid',t('下方雙欄','Grid below','ខាងក្រោម')],['above',t('上方雙欄','Grid above','ខាងលើ')],['scene',t('純星球（原功能卡片仍在下方）','Planet only','ភពតែប៉ុណ្ណោះ')]],menu,v=>{menu=v;ring=v==='orbit';phase=0;position()},layoutBar);menuOpt.parentElement.style.cssText='display:flex;align-items:center;gap:7px;width:100%';
 const lookOpt=option(t('選單樣式','Menu style','រចនាប័ទ្ម'),[['glass',t('透明玻璃','Glass','កញ្ចក់')],['card',t('白色卡片','Light cards','កាត')],['round',t('圓形徽章','Round badges','រង្វង់')]],look,v=>{look=v;position()});
 const periodOpt=option(t('自動換季間隔','Season interval','ប្តូររដូវ'),[15,30,60,120].map(v=>[v,v+' '+t('秒','sec','វិ')]),period,v=>{period=+v;seasonElapsed=0});
 const graphicsOpt=option(t('顯示畫質','Graphics','គុណភាព'),[['auto',t('自動 3D','Auto 3D','3D')],['simple',t('相容模式','Compatibility','សមស្រប')]],graphics,v=>{graphics=v;switchGraphics()});
 const lifeOpt=option(t('生物活動','Wildlife','សត្វ'),[['on',t('開啟','On','បើក')],['off',t('關閉','Off','បិទ')]],life?'on':'off',v=>{life=v==='on'});
 const opLabel=document.createElement('label'),opText=document.createElement('span'),opRange=document.createElement('input');opText.textContent=t('海水透明度','Ocean transparency','ភាពថ្លា');opRange.type='range';opRange.min='20';opRange.max='80';opRange.value=Math.round((1-opacity)*100);opRange.oninput=()=>{opacity=1-Number(opRange.value)/100;persist();dirty=true;render();kick()};opLabel.append(opText,opRange);opts.append(opLabel);
 const install=button(opts,()=>{if(window.VRTAppInstall?.install)window.VRTAppInstall.install();else alert(t('請用 Chrome 瀏覽器選單 → 安裝應用程式／加到主畫面。','Open Chrome menu → Install app / Add to Home screen.','បើក Chrome ហើយដំឡើង App'))});install.className='ss-install';install.textContent=t('📲 安裝 SEC App','📲 Install SEC App','📲 ដំឡើង SEC App');

 let renderer=null,ctx=null,im=null;
 const textures=[];let texture=null;
 const off=document.createElement('canvas');off.width=off.height=N;
 const oc=off.getContext('2d'),pixels=[];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let nx=(x+.5-N/2)/(N/2),ny=(N/2-y-.5)/(N/2),r=nx*nx+ny*ny;if(r<1)pixels.push([4*(y*N+x),nx,ny,Math.sqrt(1-r)])}
 function replaceCanvas(){const next=canvas.cloneNode(false);canvas.replaceWith(next);canvas=next;return next}
 function simpleRenderer(replace=true){
  const old=renderer;renderer=null;if(old){try{old.dispose()}catch{}}if(replace)replaceCanvas();
  ctx=canvas.getContext('2d');hadCanvas=!!(ctx&&oc);texture=textures[season]||(textures[season]=makeTexture(season));im=hadCanvas?oc.createImageData(N,N):null;
 }
 function setupRenderer(){
  if(graphics==='simple'){simpleRenderer(false);return}
  try{renderer=createPlanet(canvas);if(!renderer)throw Error('WebGL unavailable');ctx=null;hadCanvas=true}
  catch(e){console.warn('SEC 3D fallback:',e);simpleRenderer(true)}
 }
 setupRenderer();
 let W=0,H=0,R=0,cx=0,cy=0;
 function resize(){
  W=stage.clientWidth;H=stage.clientHeight;if(!W||!H)return;
  let d=Math.min(devicePixelRatio||1,renderer&&W<600?1.25:1.5);canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);if(ctx)ctx.setTransform(d,0,0,d,0,0);
  cx=W/2;cy=H/2;dirty=true;position();render();kick()
 }
 function refreshControls(){
  const names=[t('春','Spring','និទាឃ'),t('夏','Summer','ក្តៅ'),t('秋','Autumn','ស្លឹកឈើជ្រុះ'),t('冬','Winter','រងា')];
  sButtons.forEach((b,i)=>{b.textContent=['🌸','☀','🍂','❄'][i]+' '+names[i];b.setAttribute('aria-pressed',String(season===i));b.style.setProperty('--active',['#eac8d6','#c0e2a8','#edbc80','#c7e1f4'][i])});
  stage.style.setProperty('--sky',palettes[season].sky);
  autoBtn.textContent=t('循環','Auto','ស្វ័យ');autoBtn.setAttribute('aria-pressed',String(auto));autoBtn.title=t('春夏秋冬自動輪流','Automatically cycle seasons','ប្តូររដូវស្វ័យប្រវត្តិ');
  menuOpt.value=menu;graphicsOpt.value=graphics;lookOpt.value=look;periodOpt.value=period;lifeOpt.value=life?'on':'off';
  eco.textContent=life?[t('海豚・海魚・春鳥・兔子','Dolphins · fish · birds · rabbits','ផ្សោត · ត្រី · បក្សី'),t('鯨魚・海龜・海鳥・狐狸','Whales · turtles · seabirds · foxes','ត្រីបាឡែន · អណ្តើក'),t('魟魚・魚群・候鳥・鹿','Rays · fish · migrating birds · deer','ត្រី · បក្សី · ក្តាន់'),t('海豹・冷水魚・冬鳥・企鵝','Seals · cold-water fish · birds · penguins','ត្រី · បក្សី')][season]:'';

  play.textContent=spin?t('⏸ 自旋','⏸ Spin','⏸ វិល'):t('▶ 自旋','▶ Spin','▶ វិល');play.setAttribute('aria-pressed',String(spin));
  ringBtn.textContent=ring?t('⟳ 環繞','⟳ Orbit','⟳ ជុំវិញ'):t('固定選單','Fixed menu','ម៉ឺនុយថេរ');ringBtn.setAttribute('aria-pressed',String(ring));
  reset.textContent=t('↺ 回正','↺ Reset','↺ កំណត់');full.textContent=t('⛶ 全螢幕','⛶ Full','⛶ ពេញ');
  exit.setAttribute('aria-label',t('退出全螢幕','Exit fullscreen','បិទ'));
  note.textContent=renderer?t('手指拖曳旋轉・雙指縮放・點擊環繞選單','Drag to rotate · Pinch to zoom · Tap a shortcut','អូសដើម្បីបង្វិល · ពង្រីក · ចុចម៉ឺនុយ'):t('此裝置使用簡化畫面，仍可使用選單。','Simplified view on this device; shortcuts still work.','ប្រើម៉ឺនុយបាន');
  canvas.setAttribute('aria-label',t('四季立體星球','Four-season 3D planet','ភពបួនរដូវ'));
  orbit.setAttribute('aria-label',t('保安功能選單','Security shortcuts','ម៉ឺនុយសន្តិសុខ'));
 }
 function refresh(){
  if(disposed)return;refreshControls();
  const all=[...grid.querySelectorAll('a.mod-btn[href]')];
  const next=all.map(a=>[a.getAttribute('href'),a.querySelector('.mb-t1')?.textContent||a.textContent,a.querySelector('.mb-ic')?.textContent||'◆',a.target,a.rel]);
  const key=JSON.stringify(next);if(key!==sig){sig=key;
   links=next.map(([href,name,icon,target,rel])=>{let a=document.createElement('a'),i=document.createElement('span'),n=document.createElement('span');a.href=href;if(target)a.target=target;if(rel)a.rel=rel;i.className='ss-icon';i.textContent=icon;n.textContent=name.trim();a.append(i,n);a.setAttribute('aria-label',name.trim());return a});
   orbit.replaceChildren(...links);position();
  }
 }
 function position(){
  const gridMode=menu==='grid'||menu==='above',sceneOnly=menu==='scene';orbit.hidden=sceneOnly;orbit.classList.toggle('ss-grid',gridMode);stage.classList.toggle('ss-grid-mode',gridMode||sceneOnly);orbit.dataset.look=look;
  if(menu==='above'){if(stage.previousElementSibling!==orbit)stage.before(orbit)}else if(menu==='grid'){if(stage.nextElementSibling!==orbit)stage.after(orbit)}else if(orbit.parentElement!==stage)stage.insertBefore(orbit,exit);
  if(!W||!H||gridMode||sceneOnly)return;const count=links.length;const rx=Math.max(65,W/2-Math.min(61,W*.135)),ry=Math.max(105,H/2-33);
  for(let i=0;i<count;i++){const a=-PI/2+TAU*i/count+(ring?phase:0),el=links[i],left=i<Math.ceil(count/2),n=left?Math.ceil(count/2):Math.floor(count/2),j=left?i:i-Math.ceil(count/2),x=menu==='sides'?(left?W*.12:W*.88):cx+rx*Math.cos(a),y=menu==='sides'?(38+(H-76)*(j+.5)/Math.max(n,1)):cy+ry*Math.sin(a);el.style.left=x+'px';el.style.top=y+'px'}
 }
 function render(){
  if(disposed||!hadCanvas||!W||!H)return;
  if(renderer){try{if(!renderer.healthy())throw Error('Context lost');renderer.render(W,H,yaw,pitch,zoom,season,motionTime,opacity,life);dirty=false;return}catch(e){console.warn('SEC rendering switched to compatibility:',e);fallbackNow();return}}
  const p=palettes[season],cos=Math.cos(yaw),sin=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const world=v=>{let x=cos*v[0]+sin*v[2],z=-sin*v[0]+cos*v[2];return [x,cp*v[1]-sp*z,sp*v[1]+cp*z]};
  R=Math.min(W*((menu==='grid'||menu==='above'||menu==='scene')?.39:.34),H*.34)*zoom;
  const a=im.data,tex=texture;
  for(const [k,x,y,z] of pixels){
   const wy=cp*y+sp*z,wz=-sp*y+cp*z,wx=cos*x-sin*wz,zz=sin*x+cos*wz;
   let u=(Math.atan2(wx,zz)/TAU+.5)*(TW-1),v=(.5-Math.asin(clamp(wy,-1,1))/PI)*(TH-1);
   const idx=(Math.round(v)*TW+Math.round(u))*4;
   const lit=.42+.58*Math.max(0,-.37*x+.52*y+.77*z);
   const rim=Math.pow(1-z,3)*.22,spec=Math.pow(Math.max(0,-.42*x+.48*y+.77*z),46)*33;
   a[k]=tex[idx]*lit+rim*105+spec;a[k+1]=tex[idx+1]*lit+rim*160+spec;a[k+2]=tex[idx+2]*lit+rim*190+spec;a[k+3]=255
  }
  oc.putImageData(im,0,0);
  ctx.clearRect(0,0,W,H);
  const g=ctx.createRadialGradient(cx,cy,R*.88,cx,cy,R*1.24);g.addColorStop(0,'#65b7d14a');g.addColorStop(1,'#65b7d100');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,R*1.24,0,TAU);ctx.fill();
  const proj=v=>{const q=world(v);return [cx+q[0]*R,cy-q[1]*R,q[2]]};
  const items=trees.map(o=>({o,q:proj(o.v)})).sort((a,b)=>a.q[2]-b.q[2]);
  function ellipse(x,y,rx,ry,c,angle=0){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,Math.max(.3,rx),Math.max(.3,ry),angle,0,TAU);ctx.fill()}
  function tree(it){
   const {o,q}=it,base=q,tip=proj(mul(o.v,1+o.h)),dx=tip[0]-base[0],dy=tip[1]-base[1],len=Math.hypot(dx,dy),ux=dx/(len||1),uy=dy/(len||1),w=R*o.w;
   if(q[2]<-.30)return;
   ctx.lineCap='round';ctx.strokeStyle=season===3?'#6c7775':'#72533b';ctx.lineWidth=Math.max(1,R*.009);ctx.beginPath();ctx.moveTo(base[0],base[1]);ctx.lineTo(tip[0],tip[1]);ctx.stroke();
   const c=p.leaf[o.k%p.leaf.length];
   if(season===3){
    for(let j=0;j<4;j++){
     const f=.38+j*.18,X=base[0]+dx*f,Y=base[1]+dy*f,size=w*(1.2-j*.20);ellipse(X,Y,size,size*.71,'#5f8790',Math.atan2(uy,ux)+PI/2);ellipse(X+ux*size*.23,Y+uy*size*.23,size*.88,size*.47,c,Math.atan2(uy,ux)+PI/2)
    }
   }else{
    for(let j=0;j<7;j++){const ang=TAU*j/7+o.k,rr=j===6?0:w*.61,X=tip[0]+Math.cos(ang)*rr,Y=tip[1]+Math.sin(ang)*rr;ellipse(X,Y,w*.68,w*.65,j<3?'#355439':c)}
    const grad=ctx.createRadialGradient(tip[0]-w*.32,tip[1]-w*.36,w*.08,tip[0],tip[1],w*1.12);grad.addColorStop(0,c);grad.addColorStop(.66,c);grad.addColorStop(1,season===2?'#91502c':'#51713e');ellipse(tip[0],tip[1],w*.92,w*.84,grad)
   }
  }
  items.filter(it=>it.q[2]<0).forEach(tree);
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.clip();ctx.drawImage(off,cx-R,cy-R,2*R,2*R);
  if(life&&season!==3){
   let tm=motionTime;
   // A small whale follows the deep-water hemisphere, below the surface glints.
   const whaleLon=-.55+.30*Math.sin(tm*.18),whaleLat=.16+.06*Math.sin(tm*.22),wv=sphere(whaleLon,whaleLat),wq=proj(wv);
   if(wq[2]>.2&&terrain(...wv)<-.06){
    const q2=proj(sphere(whaleLon+.03,whaleLat+.006)),ang=Math.atan2(q2[1]-wq[1],q2[0]-wq[0]),size=R*.078;
    ctx.save();ctx.translate(wq[0],wq[1]);ctx.rotate(ang);ctx.scale(size,size);ctx.globalAlpha=.72;
    ctx.fillStyle='#75c3d4';ctx.beginPath();ctx.moveTo(-1.05,0);ctx.bezierCurveTo(-.55,-.58,.74,-.50,1.10,-.04);ctx.bezierCurveTo(1.28,.40,-.12,.59,-1.05,0);ctx.fill();
    ctx.fillStyle='#53a2bf';ctx.beginPath();ctx.moveTo(-.85,0);ctx.quadraticCurveTo(-1.35,-.06,-1.65,-.52);ctx.quadraticCurveTo(-1.85,-.08,-1.56,0);ctx.quadraticCurveTo(-1.85,.13,-1.65,.55);ctx.quadraticCurveTo(-1.3,.1,-.85,0);ctx.fill();ctx.beginPath();ctx.moveTo(.15,.15);ctx.quadraticCurveTo(-.2,.9,-.55,.65);ctx.lineTo(-.26,.19);ctx.fill();ctx.restore();
   }
   for(const s of schools){let lon=s.lon+.045*Math.sin(tm*.45+s.k),lat=s.lat+.018*Math.cos(tm*.36+s.k);for(let j=0;j<6;j++){
    const v=sphere(lon+.027*j,lat+.014*Math.sin(j*2+s.k));if(terrain(...v)>-.045)continue;
    const q=proj(v);if(q[2]<.12)continue;const l=R*(.011+.003*(j%3))*Math.sqrt(q[2]);let angle=.4*Math.sin(s.k)+.2*Math.sin(tm+j);ctx.save();ctx.translate(q[0],q[1]);ctx.rotate(angle);ctx.globalAlpha=.42+q[2]*.48;ellipse(0,0,l,l*.39,j%3===0?'#e7d68a':'#a0e9ed');ctx.fillStyle='#b5dbdb';ctx.beginPath();ctx.moveTo(-l*.6,0);ctx.lineTo(-l*1.55,-l*.55);ctx.lineTo(-l*1.55,l*.55);ctx.fill();ctx.restore()
   }}
  }
  for(const f of flowers){if(season!==0&&season!==2)continue;const q=proj(f.v);if(q[2]>.25){ellipse(q[0],q[1],R*.009,R*.006,season===0?'#f5d1dc':'#f6d079')}}
  ctx.restore();
  items.filter(it=>it.q[2]>=0).forEach(tree);
  ctx.strokeStyle='#a9e3fa55';ctx.lineWidth=.85;ctx.beginPath();ctx.arc(cx,cy,R,0,TAU);ctx.stroke();
  dirty=false;
 }
 let motionTime=0;
 function frame(now){raf=0;if(disposed||!visible||document.hidden)return;
  if(now-last>=(renderer?50:85)){const elapsed=Math.min(1,(now-last)/1000||.035),dt=Math.min(.075,elapsed);last=now;
   if(auto){seasonElapsed+=elapsed;if(seasonElapsed>=period)changeSeason((season+1)%4)}
   if(spin&&now-lastInput>1200){yaw+=dt*.22;dirty=true}
   if(spin||life){motionTime+=dt;dirty=true}
   if(ring&&now-lastInput>1200){phase=(phase+dt*.065)%TAU;position()}
   if(dirty)render()
  }
  if(spin||ring||dirty||auto||life)kick()
 }
 function kick(){if(!raf&&!disposed&&visible&&!document.hidden&&(spin||ring||dirty||auto||life)&&hadCanvas)raf=requestAnimationFrame(frame)}
 const pointers=new Map();let pinch=0;
 const distance=()=>{let [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 orbit.addEventListener('pointerdown',()=>{lastInput=performance.now()});
 function bindCanvas(){canvas.addEventListener('pointerdown',e=>{try{canvas.setPointerCapture(e.pointerId)}catch{};pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pinch=distance();lastInput=performance.now()});
 canvas.addEventListener('pointermove',e=>{let old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>1){const d=distance();if(pinch>0)zoom=clamp(zoom*d/pinch,.72,1.35);pinch=d}else{yaw+= (e.clientX-old.x)*.009;pitch=clamp(pitch+(e.clientY-old.y)*.009,-1.35,1.35);if(ring)phase+=(e.clientX-old.x)*.002}lastInput=performance.now();dirty=true;position();render();kick()});
 const up=e=>{pointers.delete(e.pointerId);pinch=distance();lastInput=performance.now();kick()};
 canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);
 canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();yaw+=(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*.15;pitch=clamp(pitch+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)*.15,-1.35,1.35);lastInput=performance.now();dirty=true;render();kick()});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(!disposed&&renderer)fallbackNow()});}
 function fallbackNow(){if(disposed||!renderer)return;simpleRenderer(true);pointers.clear();bindCanvas();refreshControls();resize();kick()}
 function switchGraphics(){if(disposed)return;if(graphics==='simple'){if(renderer)fallbackNow();return}if(renderer)return;replaceCanvas();setupRenderer();pointers.clear();bindCanvas();refreshControls();resize();kick()}
 bindCanvas();
 const ro=new ResizeObserver(resize);ro.observe(stage);
 const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible){last=0;dirty=true;kick()}else if(raf){cancelAnimationFrame(raf);raf=0}},{threshold:.01});io.observe(stage);
 const vis=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else{dirty=true;kick()}};
 document.addEventListener('visibilitychange',vis);
 refresh();resize();kick();
 return {refresh,dispose(){disposed=true;cancelAnimationFrame(raf);io.disconnect();ro.disconnect();document.removeEventListener('visibilitychange',vis);hideFull();renderer?.dispose();canvas.width=canvas.height=1;off.width=off.height=1;root.remove()}}
};
})();

