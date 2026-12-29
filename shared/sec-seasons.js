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
 if(h>.035&&trees.length<115&&hash(i*7+3)>.35&&trees.every(a=>dot(a.v,v)<.9955))trees.push({v,h:.085+hash(i*7+5)*.07,w:.026+hash(i*7+6)*.017,k:i});
 if(h>.015&&flowers.length<100)flowers.push({v,k:i});
 if(h<-.12&&schools.length<30&&hash(i*7+4)>.5)schools.push({lon,lat,k:i});
}
window.SECGuide=({body,t,grid,layout})=>{
 const root=document.createElement('div');root.className='sec-season-root';body.replaceChildren(root);
 const st=document.createElement('style');
 st.textContent=`
 .sec-season-root{color:#eaf4fa;background:#081923;border-radius:0 0 14px 14px;overflow:hidden}
 .sec-season-root *{box-sizing:border-box}
 .ss-top,.ss-controls{display:flex;gap:5px;align-items:center;padding:8px;background:#102c3c}
 .ss-top button,.ss-controls button{flex:1;min-height:38px;border:1px solid #496571;border-radius:9px;color:#e1eff5;background:#1b3949;font:600 13px/1.2 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;padding:5px 3px}
 .ss-top button[aria-pressed=true]{color:#112c38;background:var(--active,#bde2ad);border-color:var(--active,#bde2ad)}
 .ss-controls button[aria-pressed=true]{background:#367080;border-color:#79afb4}
 .ss-stage{position:relative;overflow:hidden;isolation:isolate;height:clamp(420px,128vw,590px);background:radial-gradient(ellipse at 50% 46%,var(--sky,#294c47),#10242e 56%,#071018 90%);transition:background .4s}
 .ss-stage:fullscreen{width:100%;height:100%;max-height:none;background-color:#081923}
 .ss-stage.ss-full{position:fixed;inset:0;height:100dvh;z-index:2147483000}
 .ss-stars{position:absolute;inset:0;pointer-events:none;opacity:.6;background-image:radial-gradient(circle,#b9eaf7 0 1px,transparent 1.6px),radial-gradient(circle,#9fd9ce 0 .7px,transparent 1.4px);background-size:63px 69px,97px 103px;background-position:4px 17px,36px 49px}
 .ss-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab}
 .ss-canvas:active{cursor:grabbing}
 .ss-orbit{position:absolute;inset:0;pointer-events:none}
 .ss-orbit a{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;gap:3px;width:clamp(66px,21%,106px);min-height:40px;padding:5px 4px;border-radius:11px;border:1px solid #c0e8e790;background:linear-gradient(155deg,#f4fffff5,#d8e9e9f0);color:#163644;text-decoration:none;text-align:center;font:700 12px/1.17 system-ui,sans-serif;box-shadow:0 3px 9px #0006;pointer-events:auto;touch-action:manipulation;overflow-wrap:anywhere}
 .ss-orbit a .ss-icon{font-size:15px;flex:none}.ss-orbit a:active{background:#b9edd9}
 .ss-note{text-align:center;padding:7px 5px 10px;color:#b8cdd5;font:12px/1.35 system-ui,sans-serif;background:#102c3c}
 .ss-close{display:none;position:absolute;top:8px;right:8px;z-index:5;min-height:36px;background:#1b3949;border:1px solid #82a9af;color:#fff;border-radius:8px;padding:4px 12px}
 .ss-stage:fullscreen .ss-close,.ss-stage.ss-full .ss-close{display:block}
 @media(max-width:360px){.ss-orbit a{font-size:11px;gap:2px}.ss-orbit a .ss-icon{font-size:12px}}
 `;
 root.append(st);
 const top=document.createElement('div');top.className='ss-top';
 const stage=document.createElement('div');stage.className='ss-stage';stage.dataset.noswipe='1';
 const stars=document.createElement('div');stars.className='ss-stars';
 const canvas=document.createElement('canvas');canvas.className='ss-canvas';canvas.setAttribute('tabindex','0');canvas.setAttribute('role','img');
 const orbit=document.createElement('nav');orbit.className='ss-orbit';
 const exit=document.createElement('button');exit.className='ss-close';exit.type='button';exit.textContent='×';
 const controls=document.createElement('div');controls.className='ss-controls';
 const note=document.createElement('div');note.className='ss-note';
 stage.append(stars,canvas,orbit,exit);root.append(top,stage,controls,note);
 let saved={};try{saved=JSON.parse(localStorage.getItem('vrt.sec.seasons.1')||'{}')||{}}catch{}
 let season=clamp(Number.isInteger(saved.season)?saved.season:1,0,3),spin=saved.spin!==false,ring=saved.ring!==false,zoom=1,yaw=-.25,pitch=.12,phase=0;
 if(layout==='both')ring=false;
 let disposed=false,visible=true,raf=0,last=0,dirty=true,lastInput=0,hadCanvas=true,links=[],sig='';
 const persist=()=>{try{localStorage.setItem('vrt.sec.seasons.1',JSON.stringify({season,spin,ring}))}catch{}};
 const button=(parent,fn)=>{const b=document.createElement('button');b.type='button';b.onclick=fn;parent.append(b);return b};
 const sButtons=palettes.map((p,i)=>button(top,()=>{season=i;texture=textures[i]||(textures[i]=makeTexture(i));persist();refreshControls();dirty=true;render();kick()}));
 const play=button(controls,()=>{spin=!spin;persist();refreshControls();kick()});
 const ringBtn=button(controls,()=>{ring=!ring;persist();refreshControls();position();kick()});
 const reset=button(controls,()=>{yaw=-.25;pitch=.12;zoom=1;phase=0;dirty=true;render();position();kick()});
 const full=button(controls,()=>{if(document.fullscreenElement===stage||stage.classList.contains('ss-full'))hideFull();else if(stage.requestFullscreen)stage.requestFullscreen().catch(()=>stage.classList.add('ss-full'));else stage.classList.add('ss-full')});
 function hideFull(){if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});stage.classList.remove('ss-full')}
 exit.onclick=hideFull;
 const textures=[];let texture=textures[season]=makeTexture(season);
 const off=document.createElement('canvas');off.width=off.height=N;
 const oc=off.getContext('2d'),ctx=canvas.getContext('2d');
 hadCanvas=!!(oc&&ctx);
 const im=hadCanvas?oc.createImageData(N,N):null, pixels=[];
 if(hadCanvas){for(let y=0;y<N;y++)for(let x=0;x<N;x++){let nx=(x+.5-N/2)/(N/2),ny=(N/2-y-.5)/(N/2),r=nx*nx+ny*ny;if(r<1)pixels.push([4*(y*N+x),nx,ny,Math.sqrt(1-r)])}}
 let W=0,H=0,R=0,cx=0,cy=0;
 function resize(){
  W=stage.clientWidth;H=stage.clientHeight;if(!W||!H)return;
  let d=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(W*d);canvas.height=Math.round(H*d);if(ctx)ctx.setTransform(d,0,0,d,0,0);
  cx=W/2;cy=H/2;dirty=true;position();render();kick()
 }
 function refreshControls(){
  const names=[t('春','Spring','និទាឃ'),t('夏','Summer','ក្តៅ'),t('秋','Autumn','ស្លឹកឈើជ្រុះ'),t('冬','Winter','រងា')];
  sButtons.forEach((b,i)=>{b.textContent=['🌸','☀','🍂','❄'][i]+' '+names[i];b.setAttribute('aria-pressed',String(season===i));b.style.setProperty('--active',['#eac8d6','#c0e2a8','#edbc80','#c7e1f4'][i])});
  stage.style.setProperty('--sky',palettes[season].sky);
  play.textContent=spin?t('⏸ 自旋','⏸ Spin','⏸ វិល'):t('▶ 自旋','▶ Spin','▶ វិល');play.setAttribute('aria-pressed',String(spin));
  ringBtn.textContent=ring?t('⟳ 環繞','⟳ Orbit','⟳ ជុំវិញ'):t('固定選單','Fixed menu','ម៉ឺនុយថេរ');ringBtn.setAttribute('aria-pressed',String(ring));
  reset.textContent=t('↺ 回正','↺ Reset','↺ កំណត់');full.textContent=t('⛶ 全螢幕','⛶ Full','⛶ ពេញ');
  exit.setAttribute('aria-label',t('退出全螢幕','Exit fullscreen','បិទ'));
  note.textContent=hadCanvas?t('手指拖曳旋轉・雙指縮放・點擊環繞選單','Drag to rotate · Pinch to zoom · Tap a shortcut','អូសដើម្បីបង្វិល · ពង្រីក · ចុចម៉ឺនុយ'):t('3D 無法顯示，仍可使用環繞選單。','3D unavailable; shortcuts still work.','ប្រើម៉ឺនុយបាន');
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
  if(!W||!H)return;const count=links.length;const rx=Math.max(65,W/2-Math.min(61,W*.135)),ry=Math.max(105,H/2-33);
  for(let i=0;i<count;i++){const a=-PI/2+TAU*i/count+phase,el=links[i],x=cx+rx*Math.cos(a),y=cy+ry*Math.sin(a);el.style.left=x+'px';el.style.top=y+'px'}
 }
 function render(){
  if(disposed||!hadCanvas||!W||!H)return;
  const p=palettes[season],cos=Math.cos(yaw),sin=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const world=v=>{let x=cos*v[0]+sin*v[2],z=-sin*v[0]+cos*v[2];return [x,cp*v[1]-sp*z,sp*v[1]+cp*z]};
  R=Math.min(W*.34,H*.29)*zoom;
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
  if(season!==3){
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
  if(now-last>=34){const dt=Math.min(.075,(now-last)/1000||.035);last=now;
   if(spin&&now-lastInput>1200){yaw+=dt*.22;dirty=true}
   if(spin){motionTime+=dt;dirty=true}
   if(ring&&now-lastInput>1200){phase=(phase+dt*.065)%TAU;position()}
   if(dirty)render()
  }
  if(spin||ring||dirty)kick()
 }
 function kick(){if(!raf&&!disposed&&visible&&!document.hidden&&(spin||ring||dirty)&&hadCanvas)raf=requestAnimationFrame(frame)}
 const pointers=new Map();let pinch=0;
 const distance=()=>{let [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 orbit.addEventListener('pointerdown',()=>{lastInput=performance.now()});
 canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pinch=distance();lastInput=performance.now()});
 canvas.addEventListener('pointermove',e=>{let old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>1){const d=distance();if(pinch>0)zoom=clamp(zoom*d/pinch,.72,1.35);pinch=d}else{yaw+= (e.clientX-old.x)*.009;pitch=clamp(pitch+(e.clientY-old.y)*.009,-1.35,1.35);if(ring)phase+=(e.clientX-old.x)*.002}lastInput=performance.now();dirty=true;position();render();kick()});
 const up=e=>{pointers.delete(e.pointerId);pinch=distance();lastInput=performance.now();kick()};
 canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);
 canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();yaw+=(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*.15;pitch=clamp(pitch+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)*.15,-1.35,1.35);lastInput=performance.now();dirty=true;render();kick()});
 const ro=new ResizeObserver(resize);ro.observe(stage);
 const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible){dirty=true;kick()}else if(raf){cancelAnimationFrame(raf);raf=0}},{threshold:.01});io.observe(stage);
 const vis=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else{dirty=true;kick()}};
 document.addEventListener('visibilitychange',vis);
 refresh();resize();kick();
 return {refresh,dispose(){disposed=true;cancelAnimationFrame(raf);io.disconnect();ro.disconnect();document.removeEventListener('visibilitychange',vis);hideFull();canvas.width=canvas.height=1;off.width=off.height=1;root.remove()}}
};
})();
