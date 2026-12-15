// SEC • local, articulated 3D character. Units in half-heads, +Y down, +Z toward the viewer.
(()=>{
'use strict';
const {sin,cos,PI,abs,min,max,hypot}=Math,TAU=2*PI;
const add=(a,b,n=1)=>a.map((x,i)=>x+n*b[i]),sub=(a,b)=>add(a,b,-1),mul=(a,k)=>a.map(x=>x*k),unit=a=>mul(a,1/(hypot(...a)||1)),cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],O=[0,0,0],id=[X,Y,Z,O];
const dir=(m,[x,y,z])=>add(add(mul(m[0],x),m[1],y),m[2],z),pt=(m,p)=>add(m[3],dir(m,p));
const join=(m,n)=>[...n.slice(0,3).map(a=>dir(m,a)),pt(m,n[3])];
function pose(p=O,y=0,x=0,z=0){
 const a=[[cos(y),0,-sin(y)],Y,[sin(y),0,cos(y)],p];
 return join(a,join([X,[0,cos(x),sin(x)],[0,-sin(x),cos(x)],O],[[cos(z),sin(z),0],[-sin(z),cos(z),0],Z,O]))
}
function align(a,b){
 let v=unit(sub(b,a)),u=unit(cross(v,abs(v[2])>.93?X:Z));
 return [u,v,cross(u,v),a]
}
const lerp=(a,b,t)=>add(a,sub(b,a),t),limit=(v,l,h)=>max(l,min(h,v));
function renderer(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
 if(!gl)throw Error('WebGL');
 const program=gl.createProgram();
 function compile(type,str){
  let k=gl.createShader(type);gl.shaderSource(k,str);gl.compileShader(k);
  if(!gl.getShaderParameter(k,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(k));
  gl.attachShader(program,k);gl.deleteShader(k)
 }
 compile(gl.VERTEX_SHADER,`
 attribute vec3 v,n,color;
 attribute vec2 uv;
 uniform mat4 model;
 uniform vec3 camera;
 uniform mediump float edge;
 varying vec3 ink,normal;
 varying vec2 face;
 void main(){
  vec3 p=(model*vec4(v,1.)).xyz;
  normal=mat3(model)*n;
  p+=normal*edge;
  gl_Position=vec4(p.x*camera.x,(camera.z-p.y)*camera.y,-p.z*.054,1.);
  ink=color;face=uv;
 }`);
 compile(gl.FRAGMENT_SHADER,`
 precision mediump float;
 varying vec3 ink,normal;
 varying vec2 face;
 uniform sampler2D portrait;
 uniform mediump float edge;
 void main(){
  vec3 n=normalize(normal);
  float light=dot(n,vec3(-.43,-.68,.59));
  float tone=.72+.13*smoothstep(-.15,-.08,light)+.18*smoothstep(-.25,.85,light);
  vec3 c=ink;
  if(face.y>-.1){
   c=texture2D(portrait,face).rgb;
   tone=.89+.12*smoothstep(-.58,.32,light);
  }
  vec3 outC=c*tone+vec3(.053,.071,.112)*pow(max(0.,1.-n.z),3.)*max(.0,-n.y+.36);
  if(face.y< -1.5){
   float flash=pow(max(0.,dot(n,vec3(-.24,-.42,.875))),20.);
   outC+=vec3(.18,.146,.168)*flash;
  }
  if(edge>0.)outC=mix(vec3(.09,.068,.119),c,.23);
  gl_FragColor=vec4(outC,1.);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.frontFace(gl.CW);gl.enable(gl.CULL_FACE);
 const [model,camera,edge]=['model','camera','edge'].map(k=>gl.getUniformLocation(program,k));
 const attrs=['v','n','color','uv'].map(k=>gl.getAttribLocation(program,k));
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 const buffers=[];
 function clear(){while(buffers.length)gl.deleteBuffer(buffers.pop())}
 function make(a){
  const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);
  const count=a.length/11;
  return (m,border=.012)=>{
   gl.bindBuffer(gl.ARRAY_BUFFER,b);
   attrs.forEach((k,i)=>{gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,i===3?2:3,gl.FLOAT,false,44,12*i)});
   gl.uniformMatrix4fv(model,false,new Float32Array([...m[0],0,...m[1],0,...m[2],0,...m[3],1]));
   if(border){gl.uniform1f(edge,border);gl.cullFace(gl.FRONT);gl.drawArrays(gl.TRIANGLES,0,count)}
   gl.cullFace(gl.BACK);gl.uniform1f(edge,0);gl.drawArrays(gl.TRIANGLES,0,count)
  }
 }
 return {make,clear,paint(c){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c)},
 begin(w,h,mid){gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform3f(camera,2/w,2/h,mid)},
 end(){clear();gl.deleteTexture(tex);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
}
// The face is a dynamic UV layer on the head, with independent pupils, lids, brows and lips.
function portrait(){
 let c=document.createElement('canvas');c.width=1536;c.height=512;
 let g=c.getContext('2d'),last='';
 const oval=(x,y,a,b,col)=>{g.beginPath();g.ellipse(x,y,a,b,0,0,TAU);g.fillStyle=col;g.fill()};
 function path(str,col){let p=new Path2D(str);g.fillStyle=col;g.fill(p);return p}
 return (male,gaze,lid,mouth,smile,paint)=>{
  let key=[male,...gaze.map(n=>Math.round(n*24)),Math.round(lid*12),Math.round(mouth*13),Math.round(smile*9)].join('/');
  if(key===last)return;
  last=key;
  g.setTransform(c.width/TAU,0,0,256,c.width/2,0);
  let skin=g.createLinearGradient(0,.63,0,2);
  skin.addColorStop(0,male?'#bb765e':'#cd806d');skin.addColorStop(.3,male?'#f2bf96':'#ffdac1');skin.addColorStop(.76,male?'#f8c6a4':'#ffe0ca');skin.addColorStop(1,male?'#df9878':'#f3b296');
  g.fillStyle=skin;g.fillRect(-PI,0,TAU,2);
  for(let sign of [-1,1]){
   g.save();g.scale(sign,1);
   let blush=g.createRadialGradient(.55,1.395,0,.55,1.395,.34);blush.addColorStop(0,male?'#df70544a':'#ff787fa8');blush.addColorStop(1,'#ff9f8100');
   oval(.55,1.395,.44,.283,blush);
   if(!male)for(let i=0;i<5;i++)oval(.461+i*.045,1.408-.014*sin(i),.005,.024,'#f580739c');
   g.translate(.413,1.171);
   if(male)g.scale(.94,.72);
   const eye='#301d2a',dark=male?'#362c31':'#362132';
   path(male?'M-.274 -.233 Q.12 -.334 .36 -.385 Q.22 -.285 -.25 -.169Z':'M-.255 -.236 Q.007 -.362 .312 -.272 Q.039 -.31 -.225 -.211Z',dark);
   g.translate(0,lid*.054-smile*.013);g.scale(1,1-.96*lid);
   const shape='M-.249 .019 Q-.07 -.242 .232 -.104 L.286 -.137 Q.261 .109 .082 .148 Q-.209 .182 -.249 .019Z';
   const mask=path(shape,'#fff8ec');
   g.save();g.clip(mask);
   let ix=-.018+sign*.086*gaze[0],iy=-.002+.052*gaze[1];
   let ir=g.createLinearGradient(0,-.135,0,.155);
   ['#160f22',male?'#143848':'#6c1931',male?'#268d9a':'#cd3b42',male?'#80eaf0':'#ffa459'].forEach((v,i)=>ir.addColorStop([0,.45,.79,1][i],v));
   oval(ix,iy,.158,.188,'#25182b');oval(ix,iy,.145,.172,ir);oval(ix,iy-.011,.08,.127,'#2a1527');
   for(let j=0;j<8;j++)oval(ix+.116*cos(.59+j*.274),iy+.143*sin(.59+j*.274),.008,.015,'#ffdfb66b');
   oval(ix-sign*.068,iy-.072,.043,.04,'#fff');oval(ix+.071,iy+.073,.018,.018,'#fffce9');
   g.restore();
   path('M-.258 .032 Q-.097 -.252 .227 -.139 L.315 -.197 L.278 -.139 L.355 -.154 L.265 -.063 Q-.014 -.225 -.258 .032Z',eye);
   path('M.097 .147 Q.245 .116 .26 -.04 Q.244 .131 .097 .147Z',eye);
   path('M-.205 -.086 Q-.082 -.235 .109 -.194 Q-.094 -.208 -.205 -.086Z','#ab595e');
   if(!male)path('M.229 -.11 L.329 -.235 L.269 -.105 L.339 -.105 L.263 -.059Z',eye);
   g.restore();
   if(lid>.82){g.save();g.translate(sign*.416,1.21);g.scale(sign,1);path('M-.24 0Q0 .085 .29 -.046Q.08 .13 -.24 0','#322533');g.restore()}
  }
  path('M-.028 1.33 Q-.051 1.406 -.073 1.417 L-.004 1.45 Q-.017 1.401 .01 1.39Z','#dc8770');
  oval(.01,1.386,.027,.012,'#fff0d5');
  g.save();g.translate(0,1.611);g.scale(1+smile*.24,1);
  if(mouth>.055){
   g.scale(1,mouth);let mask=path('M-.185 -.032 Q0 -.087 .185 -.032 Q.003 .313 -.185 -.032Z','#7f343d');
   g.save();g.clip(mask);oval(0,.147,.143,.085,'#f38479');oval(0,-.066,.21,.061,'#fff9e3');g.restore()
  }else{g.beginPath();g.moveTo(-.163,-smile*.034);g.quadraticCurveTo(-.05,.03,.043,.008);g.quadraticCurveTo(.131,.004,.161,-smile*.034);g.lineWidth=.015;g.strokeStyle='#9e484b';g.stroke()}
  g.restore();oval(.018,1.734,.048,.009,'#ffefe0');
  paint(c)
 }
}
function wardrobe(gpu,male,look){
 gpu.clear();
 let data=[];
 const batch=()=>{let r=gpu.make(data);data=[];return r};
 const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
 function skin(rows,c,n=20,frame=id,type=-1){
  let pts=rows.map(([y,w,d,x=0,z=0])=>Array.from({length:n},(_,i)=>{
   let a=(i/n-.5)*TAU;
   return pt(frame,[x+max(.001,w)*sin(a),y,z+max(.001,d)*cos(a)])
  }));
  let colors=rgb(c);
  const vert=(j,i)=>{
   let k=i%n,row=pts[j],slope=sub(pts[min(j+1,pts.length-1)][k],pts[max(j-1,0)][k]);
   let normal=unit(cross(sub(row[(k+1)%n],row[(k+n-1)%n]),slope));
   return [...row[k],...normal,...colors,i/n,type===1?rows[j][0]/2:type]
  };
  let rowsV=rows.map((_,j)=>Array.from({length:n+1},(_,i)=>vert(j,i)));
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){
   let a=rowsV[j][i],b=rowsV[j][i+1],d=rowsV[j+1][i],e=rowsV[j+1][i+1];
   data.push(...a,...b,...d,...d,...b,...e)
  }
 }
 function ball(p,a,b,c,color,n=12,q=id){
  skin(Array.from({length:11},(_,i)=>[-b*cos(PI*i/10),a*sin(PI*i/10),c*sin(PI*i/10)]),color,n,join(q,pose(p)))
 }
 function line(a,b,r,s,c,n=10){
  let l=hypot(...sub(b,a));
  skin([[0,0,0],[0,r,r],[l,s,s],[l,0,0]],c,n,align(a,b))
 }
 function seam(pts,col,w=.012){for(let i=1;i<pts.length;i++)line(pts[i-1],pts[i],w,w,col,6)}
 // Double-sided tailored panels, turned collars and fine piping.
 function panel(points,c){
  let [a,b,d]=points,v=unit(cross(sub(b,a),sub(d,a)));
  for(let k=1;k<points.length-1;k++)for(let f of [1,-1]){
   for(let p of f>0?[a,points[k],points[k+1]]:[a,points[k+1],points[k]])data.push(...p,...mul(v,f),...rgb(c),0,-1)
  }
 }
 function box(p,w,h,d,c,rot=id){
  let m=[rot[0],rot[1],rot[2],p],a=[];
  for(let i=0;i<8;i++)a.push(pt(m,[(i&1?w:-w)/2,(i&2?h:-h)/2,(i&4?d:-d)/2]));
  for(let f of [[0,1,3,2],[4,5,7,6],[0,4,6,2],[1,5,7,3],[0,1,5,4],[2,3,7,6]])panel(f.map(i=>a[i]),c)
 }
 const face=male?0xf3be97:0xffdbc0,shadow=male?0xc38566:0xe7a085,hair=male?0x272336:0x312633,ink=0x1b1a29,shine=male?0x4c4258:0x574354;
 const alloy=0x405472,gold=0xffc759,white=0xfffcf7;
 const [cloth,trim,pants,accent]=[
  [0x304b72,0x18263e,0x1e2c45,0xffc45a],[0xc1936e,0x725040,0x44503f,0xf7cf90],
  [0xbed3ed,0x4973a2,0x33496c,0xf8fafc],[0xfdfaf3,0xabbccd,0x2c354e,0xb73551],
  [0x53796c,0x233f41,0x242e41,0xf2a754]
 ][look];
 let model={};
 const w=male?.884:.839;
 skin([[.018,.03,.05],[.09,.39,.4],[.29,.662,.654],[.66,w,.77],[.98,w,.794],[1.25,w*.963,.779],[1.478,w*.894,.718],[1.646,male?.632:.566,.614,0,.084],[1.808,male?.454:.363,.42,0,.204],[1.954,.152,.18,0,.333],[1.982,.018,.04,0,.37]],face,48,id,1);
 for(let k of [-1,1]){
  ball([k*.795,1.31,.081],.133,.231,.155,face);
  ball([k*.846,1.312,.19],.062,.141,.06,shadow);
  if(!male)ball([k*.841,1.516,.158],.041,.054,.042,gold)
 }
 // Rounded crown and curved clumps tapering toward the cheek.
 skin([[-.17,.02,.02],[-.147,.281,.289],[-.045,.514,.536],[.098,.745,.707],[.383,.92,.854],[.7,1.005,.859],[.96,1.012,.76,0,-.142],[1.26,.945,.655,0,-.256],[1.57,.805,.541,0,-.26],[male?1.74:1.98,.49,.3,0,-.336],[male?1.784:2.055,.01,.02,0,-.33]],hair,36,id,-2);
 function lock(list,c){
  skin(list.map(([x,y,z,b,d])=>[y,b,d,x,z]),c,10,id,-2)
 }
 for(let k of [-1,1]){
  for(let i=0;i<5;i++){
   let z=.36-i*.169,len=(male?1.339:2.006)+.136*sin(i*2+k),a=(1-i*.013)*k;
   lock([[.328*a,-.062,z*.53,.066,.048],[.724*a,.311,z,.222,.183],[.918*a,.815,z,.116,.17],[.94*a,1.11,z,.102,.145],[a*(male?.913:.85),len-.21,z+.095,.073,.103],[a*(male?.822:.63)+.037*i*k,len,z+.14,.003,.006]],i%2?ink:hair)
  }
  lock([[.28*k,-.03,.35,.11,.1],[.73*k,.39,.527,.183,.121],[.846*k,.872,.54,.113,.122],[.823*k,1.162,.487,.095,.095],[.676*k,male?1.394:1.826,.58,.007,.006]],hair);
  lock([[.525*k,.079,.391,.013,.01],[.806*k,.429,.548,.036,.032],[.903*k,.755,.598,.015,.016],[.91*k,.86,.613,.001,.002]],shine)
 }
 // Side-swept bangs leave both eyes visible.
 for(let i=0;i<7;i++){
  let end=[-.817,-.65,-.358,-.118,.038,.557,.804][i],l=[1.38,1.057,.875,1.067,.89,.917,1.31][i]-(male?.136:0);
  let z=Math.sqrt(1-end*end),root=.19-i*.025;
  lock([[root,-.154,.052,.01,.02],[root+end*.303,-.005,.426,.224,.15],[root*.85+end*.59,.254,.715-.12*end*end,.233,.126],[root*.61+end*.86,.55,.859-.299*end*end,.179,.098],[end+.044,l*.865,.91*z+.041,.091,.049],[end,l,.903*z+.01,.002,.003]],i%3===0?0x29202e:hair);
  let x=root*.85+end*.59,dx=root*.61+end*.86-x;
  lock([[x,.258,.85-.12*end*end,.002,.002],[x+dx*.46,.39,.923-.196*end*end,.042,.026],[x+dx*.84,.525,.956-.294*end*end,.009,.006]],shine)
 }
 if(male){
  for(let i=0;i<5;i++)lock([[.16,-.201,.072,.03,.007],[.41-i*.123,-.048,.316,.158,.082],[.717-i*.246,.143,.502,.119,.123],[.921-i*.324,.19+i*.063,.54,.002,.002]],hair)
 }else{
  for(let k of [-1,1]){
   lock([[.61*k,.174,.441,.03,.015],[.889*k,.656,.568,.051,.035],[.934*k,1.211,.464,.046,.03],[.901*k,1.522,.471,.026,.021],[.738*k,1.863,.519,.003,.002]],ink);
   seam([[.858*k,.423,.312],[.976*k,.724,.385],[1.061*k,1.069,.201],[1.047*k,1.458,.159],[.949*k,1.739,.141]],hair,.009);
   lock([[.271*k,-.029,.432,.008,.006],[.713*k,.279,.682,.025,.024],[.857*k,.621,.62,.034,.023],[.844*k,.987,.631,.012,.008],[.758*k,1.43,.581,.001,.002]],shine)
  }
  seam([[-.188,-.103,.109],[-.094,-.197,.092],[.029,-.218,.075],[.144,-.181,.019],[.215,-.129,.017]],hair,.015)
 }
 model.head=batch();
 // Upper body. Sleeves are separate so hands can be positioned on their props.
 let a=male?1.304:1.048,b=male?.879:.755;
 model.shoulder=a;
 skin([[1.656,.33,.316],[2.1,.29,.291],[2.406,.335,.336],[2.636,.568,.383]],face);
 skin([[2.257,.34,.32],[2.37,.61,.398],[2.507,a,.458],[2.76,a+.042,.488],[3.096,a*.945,.566,0,.056],[3.325,a*.894,.565,0,.042],[3.755,b+.084,.485],[4.182,b,.445],[4.475,b+.113,.515],[4.616,b+.02,.488],[4.676,.044,.022]],cloth,32);
 if(look===2){
  ball([0,2.468,-.28],.953,.421,.572,trim,24);
  for(let k of [-1,1]){
   line([.087*k,2.719,.511],[.634*k,2.333,.168],.094,.184,trim);
   seam([[k*.244,2.675,.529],[k*.212,3.27,.644],[k*.242,3.53,.584]],white,.024);
   ball([k*.242,3.53,.584],.037,.082,.033,gold)
  }
  panel([[-.476,3.827,.487],[.476,3.827,.487],[.652,4.265,.376],[-.652,4.265,.376]],trim);
  skin([[4.386,b+.13,.533],[4.616,b+.1,.516]],trim,28);
 }else{
  let lapel=look===0?0x46668b:look===1?0xd8af88:look===4?trim:white;
  panel([[0,2.705,.578],[-.30,2.255,.41],[.30,2.255,.41]],look===4?white:face);
  seam([[0,2.806,.552],[0,3.14,.645],[0,3.35,.63],[0,3.788,.505],[0,4.18,.46],[0,4.497,.531]],trim,.017);
  for(let k of [-1,1]){
   panel([[k*.288,2.118,.318],[k*.618,2.405,.43],[k*.44,2.956,.606],[k*.023,2.675,.551]],lapel);
   if(look!==4)for(let i=0;i<4;i++)ball([0,2.964+i*.428,[.627,.646,.516,.488][i]],.039,.04,.026,look===0?gold:trim,8);
   if(look<2){
    box([k*(a-.229),2.473,.08],.536,.089,.495,trim,pose(O,0,0,k*.159));
    for(let j=0;j<2;j++)box([k*(a-.124-j*.113),2.454,.081],.058,.106,.506,accent,pose(O,0,0,k*.159));
    let x=k*.532;
    panel([[x-.229,3.018,.603],[x+.229,3.018,.592],[x+.216,3.588,.5],[x,3.649,.522],[x-.216,3.589,.5]],look?0xb18361:0x253e60);
    panel([[x-.248,3.007,.627],[x+.248,3.007,.627],[x+.248,3.151,.64],[x,3.216,.65],[x-.248,3.151,.64]],lapel);
    ball([x,3.136,.67],.04,.042,.027,gold);
   }
   if(look===4){
    panel([[k*.327,2.316,.374],[k*.58,2.596,.497],[k*.218,3.784,.53],[k*.105,4.49,.538],[0,4.49,.536],[0,2.659,.554]],white);
    seam([[k*.572,2.602,.515],[k*.368,3.355,.641],[k*.253,3.826,.504],[k*.134,4.492,.537]],ink,.031)
   }
  }
  if(look===3){
   ball([0,2.712,.59],.156,.145,.098,accent);
   panel([[0,2.761,.67],[.113,2.827,.662],[.178,3.974,.569],[0,4.156,.552],[-.178,3.974,.569],[-.113,2.827,.662]],accent)
  }
  if(look===0||look===4){
   let y=look?3.03:2.832;
   ball([.524,y,.58],.155,.18,.051,gold);
   ball([.524,y,.619],.112,.138,.021,trim);
   for(let i=0;i<5;i++){
    let t=i*TAU/5;
    line([.524,y,.646],[.524+.093*sin(t),y-.104*cos(t),.65],.032,.005,gold,6)
   }
   box([-.53,y,.562],.457,.169,.081,ink);
   for(let i=0;i<3;i++)box([-.645+i*.111,y,.607],.061,.062,.012,white)
  }
  if(look===1){
   for(let k of [-1,1]){
    seam([[k*.298,2.24,.24],[k*.359,2.716,.596],[k*.339,3.177,.693],[k*.201,3.89,.654]],ink,.037);
    line([k*.189,3.808,.672],[k*.202,4.316,.712],.131,.182,ink,14);
    line([k*.201,4.255,.703],[k*.212,4.345,.706],.188,.191,0x4c5253,14);
    line([k*.195,3.79,.674],[k*.195,3.924,.688],.122,.131,0x48413b,14)
   }
   box([0,4.033,.672],.286,.219,.123,0x161c29)
  }
 }
 model.body=batch();
 let hip=male?.996:.966;
 skin([[4.49,b+.086,.529],[4.978,hip,.622],[5.388,hip+.045,.668],[5.679,hip-.018,.602],[5.763,.126,.22]],pants,32);
 skin([[4.563,b+.134,.56],[4.837,hip+.023,.584]],look===2?trim:ink,24);
 box([0,4.697,.576],.39,.244,.091,look===2?trim:gold);box([0,4.697,.628],.286,.141,.02,ink);
 for(let k of [-1,1]){
  if(look<2)box([k*.883,4.966,.342],.306,.495,.325,ink);
  if(look===1&&!male){
   line([k*.91,4.97,.139],[k*1.189,6.583,-.31],.151,.286,0x394433);
   line([0,4.768,.58],[k*.292,5.872,.712],.144,.19,0x364638)
  }
 }
 if(look===1&&!male){
  skin([[4.684,.932,.598],[5.162,1.11,.689],[5.837,1.216,.783],[6.517,1.337,.811]],0x4e5a43,28);
  for(let i=0;i<14;i++){
   let t=i*TAU/14;
   seam([[1.121*sin(t),5.304,.722*cos(t)],[1.339*sin(t),6.505,.815*cos(t)]],0x354131,.025)
  }
  ball([0,4.839,.718],.262,.184,.194,0x384936)
 }
 model.hip=batch();
 const sleeve=look===1?1.54:look===0?1.03:1.93;
 for(let sign of [-1,1]){
  ball(O,.32,.319,.341,cloth);
  skin([[0,.308,.306],[.404,.346,.349],[sleeve-.195,.266,.282],[sleeve-.145,.314,.322],[sleeve,.295,.31],[sleeve,.02,.02]],cloth,16);
  if(look<2){
   skin([[sleeve-.145,.317,.329],[sleeve,.303,.32]],look?0xb08764:trim);
   line([0,sleeve-.021,0],[0,1.905,0],.223,.195,face);
   if(!look){ball([sign*.297,.558,.145],.093,.207,.175,trim);ball([sign*.333,.547,.188],.06,.13,.125,gold)}
  }
  model['upper'+sign]=batch();
  let tone=look<2?face:cloth;
  ball(O,.215,.225,.221,tone);
  skin([[0,.206,.216],[.259,.244,.239],[.792,.201,.193],[1.479,.144,.143],[1.603,.135,.142]],tone,16);
  if(look>=2)skin([[1.298,.211,.199],[1.37,.188,.18],[1.58,.17,.17]],trim,14);
  if(sign===1){line([0,1.314,0],[0,1.484,0],.194,.195,ink);ball([0,1.391,.173],.134,.129,.054,alloy);ball([0,1.391,.207],.1,.1,.028,0x91d9e9)}
  model['lower'+sign]=batch();
  for(let grip of [0,1]){
   ball([0,.213,0],.197,.297,.126,face);
   for(let j=0;j<4;j++){
    let x=(j-1.5)*.086,len=.346-.043*abs(j-1);
    let a=[x,.343,.009],b=[x,.357+.52*len,.035+grip*.054],end=[x*1.14,.351+len-grip*.198,.083+grip*.189];
    line(a,b,.056,.05,face);line(b,end,.052,.036,face);ball(end,.037,.041,.037,face,8)
   }
   line([-sign*.141,.116,.024],[-sign*.235,.365,.139],.081,.056,face);
   model['hand'+sign+grip]=batch()
  }
 }
 const casual=look===2||look===4;
 skin([[-.346,.092,.092],[-.112,.491,.559],[.441,.516,.555],[1.259,.461,.495],[2.035,.365,.382],[2.873,.323,.351],[3.057,.176,.19]],pants,20);
 if(look===0||(look===1&&male)){box([.016,1.377,.432],.592,.68,.101,trim);box([.016,1.121,.505],.616,.189,.087,cloth)}
 model.thigh=batch();
 ball(O,.328,.334,.349,pants);
 skin([[0,.334,.356],[.655,.369,.401,0,-.061],[1.677,.287,.318],[2.178,.296,.312],[2.545,.247,.251],[2.883,.262,.265]],pants,18);
 if(!casual){
  skin([[2.066,.31,.364],[2.16,.318,.367],[2.23,.307,.321],[2.992,.255,.277]],ink,16);
  for(let i=0;i<5;i++)line([-.103,2.263+i*.139,.322],[.103,2.296+i*.139,.32],.021,.021,0x576276)
 }
 model.shin=batch();
 ball([0,.144,.2],.314,.297,.616,casual?white:ink,16);
 ball([0,.293,.214],.336,.138,.649,casual?trim:0x14141d,16);
 model.shoe=batch();
 for(let k of [-1,1]){
  let book=pose([.463*k,0,-.148],k*.317,-.29);
  box(book[3],.974,1.111,.106,white,book);
  box(pt(book,[0,0,.064]),1.016,1.147,.055,0x126970,book);
  for(let j of [-1,1])box(pt(book,[0,j*.44,.1]),.815,.023,.015,gold,book);
  if(k===1)for(let i=0;i<3;i++)box(pt(book,[0,-.185+.1*i,.102]),.51-.08*i,.03,.016,gold,book)
 }
 line([0,-.564,.174],[0,.569,-.144],.092,.092,0x153c4b);
 model.read=batch();
 skin([[-.45,.349,.349],[-.375,.336,.336],[.421,.275,.275],[.45,0,0]],0x67bccb,24);
 line([0,-.463,0],[0,-.397,0],.358,.354,white,22);
 line([0,-.471,0],[0,-.466,0],.313,.313,0x355777,22);
 for(let j of [-1,1])line([0,j*.259,0],[0,j*.259+.026,0],.32-j*.018,.32-j*.018,white,22);
 model.drink=batch();
 ball(O,.366,.331,.245,white,18);
 box([0,.14,.085],.376,.342,.331,0x162b35);
 for(let j=0;j<7;j++)ball([.273*sin(j*2.3),-.097-.09*cos(j),.186],.019,.036,.017,0xe2b777,6);
 model.eat=batch();
 line([0,-.167,0],[0,.89,0],.142,.116,ink,14);
 line([0,.082,0],[0,.16,0],.154,.152,gold,14);
 ball([0,-.274,0],.255,.268,.249,0x373954);
 for(let i=0;i<8;i++){
  let v=(i-3.5)*.05,r=.252*Math.sqrt(1-v*v/.073);
  line([0,v-.274,0],[0,v-.265,0],r,r,0x9298a7,16)
 }
 model.sing=batch();
 return model
}
function ik(a,end,bend,l,h){
 let dir=unit(sub(end,a)),dist=limit(hypot(...sub(end,a)),abs(l-h)+.01,l+h-.001);
 const d=(dist*dist+l*l-h*h)/(2*dist),normal=unit(cross(dir,cross(bend,dir)));
 return add(add(a,dir,d),normal,Math.sqrt(max(0,l*l-d*d)))
}
function segment(a,b,length){
 let m=align(a,b);
 m[1]=mul(m[1],hypot(...sub(b,a))/length);
 return m
}
function render(gpu,M,paint,s,w,h){
 let {time:t,action,zoom,male}=s;
 const dance=action==='dance',read=action==='read',drink=action==='drink',eat=action==='eat',sing=action==='sing';
 let f=t*2.95,beat=sin(f),lift=(1-cos(1.55*t))*.5,up=limit(lift*1.86-.15,0,1),look=s.look;
 const size=max(13.38,5.6*h/w)/zoom;
 const mid=size*.5-.31-.22/zoom;
 gpu.begin(w/h*size,size,mid);
 let sway=dance?.54*beat:sing?.196*sin(f*.65):.037*sin(f*.48);
 let dip=dance?.267*beat*beat:.024*sin(f*.62);
 let yaw=s.yaw+.168*look[0]+(dance?.234*sin(f):0);
 let base=pose([sway,dip,0],yaw);
 let hip=join(base,pose([0,5.39,0],0,0,dance?beat*.081:0));
 let body=join(join(base,pose([0,4.571,0],look[0]*.14,read?-.071:.014,(dance?beat*.178:sing?.089*sin(f*.65):-.051*look[0]))),pose([0,-4.571,0]));
 let tilt=read?-.266:drink?.192*up:sing?.106+.056*beat:0;
 let head=join(join(body,pose([0,1.91,0],.416*look[0]+(dance?.214*beat:0),tilt-.224*look[1],-.118*look[0]+(dance?.134*cos(f):sing?.123*sin(f*.82):.025*sin(t*1.4)))),pose([0,-1.91,0]));
 let blink=max(0,1-abs(t%3.87-3.43)*9.2);
 let mouth=sing?.29+.63*abs(sin(6.22*t)*cos(2.12*t)):eat&&up>.83?.4*abs(sin(t*6.55)):dance?.29+.132*beat:.015;
 paint(male,[limit(look[0]+(read?.448*sin(3*t):0),-1,1),read?.945:look[1]],drink&&up>.87?1:blink,mouth,read?.12:.62,gpu.paint);
 M.hip(join(hip,pose([0,-5.39,0])));M.body(body);M.head(head,.009);
 let prop,grips={};
 if(read){
  prop=join(body,pose([0,3.442+.061*sin(t*2),1.796],.082*sin(t),0,.026*sin(t)));
  for(let k of [-1,1])grips[k]=pt(prop,[k*.912,.286,-.077])
 }
 if(drink||eat||sing){
  let mouthPt=pt(head,[0,1.612,.748]);
  let target=add(mouthPt,dir(pose(O,yaw),drink?[.06,.175,.473]:eat?[.08,.125,.279]:[.043,.41,.528]));
  let p=lerp(pt(body,[1.17,3.682,1.644]),target,sing?.944+.025*beat:up);
  prop=pose(p,yaw,drink?1.048*up:sing?.601:0,drink?-.196*up:sing?-.18:.09);
  grips[1]=pt(prop,drink?[.359,.074,.067]:eat?[.259,.186,.053]:[.083,.372,.015])
 }
 if(prop)M[action](prop,.012);
 for(let k of [-1,1]){
  let a=pt(body,[k*M.shoulder,2.773,0]),e,wrist,hand;
  const grab=grips[k];
  if(grab||dance){
   let dest=grab||pt(body,[k*(1.97+.702*cos(f)),2.051+k*1.47*beat,.908+.512*cos(f*2)]);
   let wrist0=add(dest,dir(body,[k*.126,.217,-.209]));
   e=ik(a,wrist0,dir(body,[k*.821,1.01,-.493]),1.91,1.57);wrist=wrist0;
   hand=align(wrist,dest);
  }else{
   let wave=.083*sin(t*1.75+k);
   e=pt(body,[k*(M.shoulder+.322+wave),4.627,-.159]);
   wrist=pt(body,[k*(M.shoulder+.408+wave),6.194,.136+wave]);
   hand=join(align(e,wrist),pose(O,-k*.66,0,.056*k));hand[3]=wrist
  }
  M['upper'+k](segment(a,e,1.91));M['lower'+k](segment(e,wrist,1.57));M['hand'+k+Number(!!grab||dance)](hand,.007);
  let leg=pt(hip,[.505*k,.043,0]);
  let foot=pt(pose(O,yaw),[k*(dance?1.169:.686),11.522-(dance?.321*max(0,beat*-k):0),k*.151]);
  let knee=ik(leg,foot,dir(base,[k*.27,0,1]),3.166,2.962);
  M.thigh(segment(leg,knee,3.05));M.shin(segment(knee,foot,2.88));M.shoe(pose(foot,yaw+k*.121))
 }
}
window.SECCharacterModel=canvas=>{
 const gpu=renderer(canvas),paint=portrait();
 let model=null,key='';
 return {draw(s,w,h){
  if(key!==s.male+':'+s.lookId){
   model=wardrobe(gpu,s.male,s.lookId);key=s.male+':'+s.lookId
  }
  render(gpu,model,paint,s,w,h)
 },dispose:gpu.end}
}
})();
window.SECGuide=optsIn=>{
 'use strict';
 const {body,t,grid}=optsIn;
 const key='ac_sec_home_character_v1',clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
 const actions=['look','dance','read','drink','eat','sing'];
 let cfg={};try{cfg=JSON.parse(localStorage.getItem(key))||{}}catch{}
 const s={male:cfg.male===true,lookId:[0,1,2,3,4].includes(cfg.lookId)?cfg.lookId:1,
   action:actions.includes(cfg.action)?cfg.action:'look',zoom:clamp(+cfg.zoom||1.73,1,4.1),time:1.8,look:[0,0],yaw:0};
 let pause=cfg.pause??matchMedia('(prefers-reduced-motion:reduce)').matches;
 function save(){
  const {male,lookId,zoom,action}=s;
  try{localStorage.setItem(key,JSON.stringify({male,lookId,zoom,action,pause}))}catch{}
 }
 const paths={
  pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8z',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',exit:'M4 9h5V4m6 0v5h5m0 6h-5v5M9 20v-5H4',
  center:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  face:'M5 9V5h4m6 0h4v4m0 6v4h-4m-6 0H5v-4M9 10v1m6-1v1m-6 3q3 3 6 0',
  arrow:'m9 6 6 6-6 6',
  patrol:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 11l3 3 5-6',
  cctv:'M3 4h18l-4 9H6zM7 13v4h6m0-2v5m6-12 3 2-2 4-3-2',
  container:'M2 6h12v11H7m-4 0H2V6m12 3h4l4 5v3h-2m-4 0h-2M4 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0m12 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  gate:'M10 4h9v16h-9M2 12h12m-5-5 5 5-5 5',
  expense:'M3 7V5l14-2v4M3 7h17v13H3zM20 11h-6v5h6',
  attendance:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  commute:'M3 16v-6q0-6 9-6t9 6v6M3 13h18M7 13V8h10v5M3 16h18v2H3zM6 18v3m12-3v3',
  fire:'M11 2c1 7-7 8-7 13a8 7 0 0 0 16 0q0-5-3-8l-2 4q0-6-4-9ZM9 19q-1-3 3-6 4 3 3 6',
  personnel:'M5 21q0-7 7-7t7 7M12 4a4 4 0 1 0 .01 0',
  passes:'M2 5h20v14H2zM8 9a2 2 0 1 0 .01 0M5 16q3-4 6 0m3-6h5m-5 4h4'
 };
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+(paths[k]||paths.arrow)+'"/></svg>';
 body.innerHTML=`<style>
 #shell{border:1px solid #b7cbe0;border-top:none;background:#eff5fb;border-radius:0 0 14px 14px;overflow:hidden}
 #rig{display:flex;flex-direction:column;--accent:#164f98;--line:#c5d4e5;background:#eff5fb}
 #rig [hidden]{display:none!important}
 #rig button,#rig select,#rig a{font:600 13px/1.4 system-ui,sans-serif;color:#153459;border:1px solid var(--line);background:#fff;min-width:0;border-radius:9px;cursor:pointer;touch-action:manipulation;text-decoration:none;box-shadow:0 1px 2px #1634510c;-webkit-tap-highlight-color:transparent}
 #rig :focus-visible{outline:3px solid #238aff;outline-offset:-3px}
 #rig button{padding:0 7px;min-height:36px;display:inline-flex;align-items:center;justify-content:center}
 #rig select{width:100%;padding:0 3px;min-height:38px}
 #rig svg{width:19px;height:19px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
 #rig button[aria-pressed=true],#rig button:active{color:#fff;background:var(--accent);border-color:var(--accent)}
 #rig button:disabled{opacity:.48;cursor:default}
 #pick{display:grid;grid-template-columns:auto auto minmax(0,1fr) minmax(0,1fr);gap:5px;padding:8px}
 #pick button{min-width:36px}
 #view{isolation:isolate;position:relative;overflow:hidden;background:radial-gradient(ellipse at 50% 38%,#fff 0%,#edf4fd 50%,#cddcec 100%);height:clamp(245px,calc(100svh - 445px),445px);border-block:1px solid var(--line)}
 #view:before,#view:after{position:absolute;content:'';pointer-events:none}
 #view:before{inset:0;background:linear-gradient(#4268b00b 1px,transparent 1px),linear-gradient(90deg,#4268b00b 1px,transparent 1px);background-size:27px 27px;mask-image:linear-gradient(100deg,#000 8%,transparent 45%,#000)}
 #view:after{width:72%;aspect-ratio:1;top:44%;left:50%;transform:translate(-50%,-50%);border:1px solid #fff;border-radius:50%;box-shadow:0 0 0 11px #ffffff36,0 0 0 13px #ffffff38;z-index:-1}
 #view[data-whole] #floor{position:absolute;bottom:1.5%;left:30%;width:40%;height:7%;border-radius:50%;background:radial-gradient(ellipse,#5577995c,transparent 69%);border:1px solid #fff9}
 #view canvas{touch-action:none;cursor:grab;width:100%;height:100%;display:block;position:relative}
 #view canvas:active{cursor:grabbing}
 #stamp{position:absolute;top:12px;left:12px;font:bold 10px/1.3 system-ui;letter-spacing:1.6px;color:#546f92;pointer-events:none}
 #view #lens{position:absolute;right:7px;top:8px;display:grid;gap:6px}
 #lens button{width:36px;background:#ffffffd9}
 #view #pct{position:absolute;bottom:9px;left:10px;padding:2px 5px;border-radius:6px;background:#ffffffc9;color:#385676;font:600 11px system-ui;font-variant-numeric:tabular-nums;pointer-events:none}
 #tools{display:flex;gap:5px;align-items:center;justify-content:space-between;padding:7px 8px}
 #tools button{flex:1}
 #tools #whole{flex:1.4;padding:0 4px}
 #tools #pause svg{stroke-width:2.7}
 #links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:0 8px 8px}
 #links a{display:flex;align-items:center;min-height:41px;padding:6px 7px;gap:6px;overflow-wrap:anywhere}
 #links a svg:first-child{color:#2863a5}
 #links a svg:last-child{margin-left:auto;width:13px;color:#7a93b2}
 #links a:is(:focus-visible,:hover,:active),#links a.active{background:#164f98;color:white;border-color:#164f98}
 #links a:is(:focus-visible,:hover,:active) svg,#links a.active svg{color:white}
 #error,#tip{text-align:center;font-size:12px;padding:2px 6px 9px;color:#425d7c}
 #error{padding:15px}
 #big{background:#edf5ff;width:100vw;max-width:none;height:100dvh;max-height:none;margin:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);border:0;overscroll-behavior:contain;color:inherit}
 #big::backdrop{background:#152739eb}
 #big #rig{max-width:850px;margin:auto;min-height:100%}
 #big #view{height:auto;min-height:230px;flex:1}
 #big #tools button,#big #links a{min-height:44px}
 @media(min-width:700px) and (orientation:landscape){
  #big #rig{display:grid;grid-template-columns:minmax(0,1fr) 250px;grid-template-rows:auto 1fr auto auto;max-width:1180px}
  #big #links{grid-column:2;grid-row:1/5;grid-template-columns:1fr;padding:8px;align-content:center}
  #big #links a{min-height:34px}
 }
 @media(max-width:375px){
  #rig a,#rig select{font-size:12px}#links a{padding:5px;gap:4px}#links a svg:last-child{display:none}
  #pick button{min-width:31px}#tools button{padding:0 3px}
 }
 </style>
 <div id="shell"><div id="rig">
  <div id="pick"><button id="female"></button><button id="male"></button><select id="outfit"></select><select id="motion"></select></div>
  <div id="view"><div id="floor"></div><canvas></canvas><div id="stamp">SEC</div><span id="pct"></span>
   <div id="lens"><button id="screen"></button><button id="pause"></button></div>
  </div>
  <div id="tools"><button id="minus"></button><button id="whole"></button><button id="face"></button><button id="center"></button><button id="plus"></button></div>
  <div id="error" hidden></div><nav id="links"></nav><div id="tip"></div>
 </div></div><dialog id="big"></dialog>`;
 const q=id=>body.querySelector('#'+id),rig=q('rig'),big=q('big'),view=q('view'),canvas=view.querySelector('canvas'),links=q('links');
 const abort=new AbortController();
 function on(el,event,fn,opt={}){el.addEventListener(event,fn,{...opt,signal:abort.signal})}
 let model,frame=0,prev=0,visible=true,dirty=true,closed=false,aim=[0,0],lost=false,navTimer,resetTimer;
 function invalidate(){dirty=true;schedule()}
 function schedule(){if(!frame&&model&&visible&&!closed&&!document.hidden)frame=requestAnimationFrame(draw)}
 function draw(now){
  frame=0;if(!visible||closed||document.hidden||!model)return;
  if(!dirty&&now-prev<39){schedule();return}
  let dt=prev?Math.min(.09,(now-prev)/1000):0;
  prev=now;
  if(!pause){
   s.time+=dt;
   s.look=s.look.map((v,i)=>v+((s.action==='look'?aim[i]:0)-v)*(1-Math.exp(-12*dt)))
  }
  const w=view.clientWidth,h=view.clientHeight;
  if(!w||!h)return;
  const r=Math.min(2.5,devicePixelRatio||1,1400/Math.max(w,h));
  const cw=Math.round(w*r),ch=Math.round(h*r);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  try{model.draw(s,w,h)}catch(e){unavailable();return}
  dirty=false;if(!pause)schedule()
 }
 function unavailable(){
  model=null;lost=true;q('error').hidden=false;
  view.hidden=q('pick').hidden=q('tools').hidden=q('tip').hidden=true;
  if(big.open)big.close();
 }
 function button(id,label,symbol){
  const b=q(id);b.title=label;b.setAttribute('aria-label',label);
  if(symbol)b.innerHTML=icon(symbol);else b.textContent=label
 }
 function status(){
  button('screen',big.open?t('退出全螢幕','Exit fullscreen','ចាកចេញពីពេញអេក្រង់'):t('全螢幕','Fullscreen','ពេញអេក្រង់'),big.open?'exit':'expand');
  button('pause',pause?t('播放','Play','លេង'):t('暫停','Pause','ផ្អាក'),pause?'play':'pause');
  for(const b of ['female','male'])q(b).setAttribute('aria-pressed',String(s.male===(b==='male')));
  q('pct').textContent=Math.round(100*s.zoom)+'%';
  q('minus').disabled=s.zoom<=1;q('plus').disabled=s.zoom>=4.1;
  view.toggleAttribute('data-whole',s.zoom===1);
 }
 function refresh(){
  button('female',t('女','F','ស្រី'));button('male',t('男','M','ប្រុស'));
  q('female').setAttribute('aria-label',t('女性','Female','ស្រី'));q('male').setAttribute('aria-label',t('男性','Male','ប្រុស'));
  const opts=(id,label,arr,value)=>{
   const select=q(id);select.setAttribute('aria-label',label);
   select.replaceChildren(...arr.map((v,i)=>new Option(v,id==='outfit'?i:actions[i])));select.value=value
  };
  opts('outfit',t('造型','Outfit','សម្លៀកបំពាក់'),[t('保安制服','Security','សន្តិសុខ'),t('卡其巡勤','Khaki','កាគី'),t('連帽便服','Hoodie','អាវក្រណាត់'),t('商務襯衫','Formal','អាវសឺមី'),t('休閒外套','Jacket','អាវក្រៅ')],s.lookId);
  opts('motion',t('動作','Action','សកម្មភាព'),[t('跟隨選單','Follow','តាមម៉ឺនុយ'),t('跳舞','Dance','រាំ'),t('讀書','Read','អាន'),t('喝水','Drink','ផឹកទឹក'),t('吃飯糰','Eat','ញ៉ាំ'),t('唱歌','Sing','ច្រៀង')],s.action);
  button('minus',t('縮小','Zoom out','បង្រួម'),'minus');button('plus',t('放大','Zoom in','ពង្រីក'),'plus');
  button('whole',t('全身','Full','ទាំងខ្លួន'));button('face',t('臉部特寫','Close-up','ផ្ទៃមុខ'),'face');
  button('center',t('回正','Reset view','កំណត់ឡើងវិញ'),'center');
  q('tip').textContent=t('拖曳旋轉・雙指縮放・輕點選單進入分頁','Drag to rotate · Pinch to zoom · Tap to open','អូសដើម្បីបង្វិល · ពង្រីកដោយម្រាមពីរ');
  q('error').textContent=t('無法顯示 3D 角色，仍可使用下方選單。','3D unavailable. Shortcuts remain available.','មិនអាចបង្ហាញ 3D បានទេ។ សូមប្រើម៉ឺនុយខាងក្រោម។');
  big.setAttribute('aria-label',t('保安角色','Security guide','តួអង្គសន្តិសុខ'));
  canvas.setAttribute('aria-label',big.getAttribute('aria-label'));canvas.setAttribute('role','img');
  const all=Array.from(grid.querySelectorAll('a.mod-btn[href]'));
  if(all.length)links.replaceChildren(...all.map(source=>{
   const a=document.createElement('a');a.href=source.href;
   const name=source.querySelector('.mb-t1')?.textContent||source.textContent;
   a.innerHTML=icon(source.href.match(/ac_sec_(\w+?)_v\d/)?.[1])+'<span></span>'+icon('arrow');
   a.querySelector('span').textContent=name;return a
  }));
  status()
 }
 function zoom(z){s.zoom=clamp(z,1,4.1);status();save();invalidate()}
 function home(z){s.yaw=0;s.look=aim=[0,0];zoom(z)}
 for(const id of ['female','male'])q(id).onclick=()=>{s.male=id==='male';status();save();invalidate()};
 q('outfit').onchange=e=>{s.lookId=Number(e.target.value);save();invalidate()};
 q('motion').onchange=e=>{
  s.action=e.target.value;s.time=1.8;s.look=aim=[0,0];
  if(s.action==='dance')home(1);
  else if(s.action!=='look'&&s.zoom>2.2)home(1.9);
  save();invalidate()
 };
 q('pause').onclick=()=>{pause=!pause;prev=0;save();status();invalidate()};
 q('minus').onclick=()=>zoom(s.zoom/1.22);q('plus').onclick=()=>zoom(s.zoom*1.22);
 q('center').onclick=()=>home(1.73);q('whole').onclick=()=>home(1);q('face').onclick=()=>home(4.1);
 function restore(){
  if(!big.contains(rig))return;
  q('shell').append(rig);status();invalidate();
  if(!closed)q('screen').focus({preventScroll:true})
 }
 q('screen').onclick=()=>{
  if(big.open){big.close();restore();return}
  big.append(rig);big.showModal();status();invalidate()
 };
 on(big,'close',()=>{if(!big.open)restore()});
 function look(e){
  if(s.action!=='look'||pause)return;
  const box=canvas.getBoundingClientRect();
  clearTimeout(resetTimer);
  aim=[clamp((e.clientX-box.left-box.width/2)*3.6/box.width,-1,1),
       clamp((e.clientY-box.top-box.height*.125*s.zoom)*2/box.height,-1,1)]
 }
 function neutral(){clearTimeout(resetTimer);resetTimer=setTimeout(()=>aim=[0,0],520)}
 const points=new Map();
 let span=0,baseZoom=0;
 const distance=()=>{let [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)||1};
 on(canvas,'pointerdown',e=>{
  if(e.button!==0||points.size>=2)return;
  canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===2){span=distance();baseZoom=s.zoom;aim=[0,0]}else look(e)
 });
 on(canvas,'pointermove',e=>{
  const p=points.get(e.pointerId);
  if(!p){if(e.pointerType==='mouse')look(e);return}
  const dx=e.clientX-p.x;p.x=e.clientX;p.y=e.clientY;
  if(points.size===2)zoom(baseZoom*distance()/span);
  else{s.yaw+=dx*5.2/view.clientWidth;aim=[0,0];invalidate()}
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])on(canvas,event,e=>{points.delete(e.pointerId);neutral()});
 on(canvas,'pointerleave',neutral);
 on(canvas,'wheel',e=>{if(e.ctrlKey||big.open){e.preventDefault();zoom(s.zoom*Math.exp(-e.deltaY*.003))}},{passive:false});
 on(links,'pointerover',look);on(links,'pointermove',look);on(links,'pointerdown',look);
 on(links,'pointerleave',neutral);on(links,'focusout',neutral);
 on(links,'focusin',e=>{
  let b=e.target.getBoundingClientRect();look({clientX:b.left+b.width/2,clientY:b.top+b.height/2})
 });
 on(links,'click',e=>{
  const a=e.target.closest('a');if(!a||e.metaKey||e.shiftKey||e.ctrlKey||e.altKey||e.button||e.defaultPrevented)return;
  if(e.detail&&s.action==='look'&&!pause&&!lost){
   e.preventDefault();clearTimeout(navTimer);links.querySelector('.active')?.classList.remove('active');
   a.classList.add('active');look(e);
   navTimer=setTimeout(()=>{if(!closed&&Array.from(links.children).some(link=>link.href===a.href))location.assign(a.href)},245)
  }
 });
 on(rig,'pointerdown',()=>{
  clearTimeout(navTimer);links.querySelector('.active')?.classList.remove('active')
 });
 const ro=new ResizeObserver(invalidate);ro.observe(view);
 const io=new IntersectionObserver(entries=>{
  visible=entries.at(-1).isIntersecting;prev=0;if(visible)invalidate()
 });io.observe(view);
 on(document,'visibilitychange',()=>{prev=0;if(!document.hidden)invalidate()});
 on(canvas,'webglcontextlost',unavailable);
 refresh();
 try{model=window.SECCharacterModel(canvas);invalidate()}catch{unavailable()}
 return {refresh,dispose(){
  closed=true;abort.abort();clearTimeout(navTimer);clearTimeout(resetTimer);cancelAnimationFrame(frame);
  ro.disconnect();io.disconnect();if(big.open)big.close();model?.dispose()
 }}
};
