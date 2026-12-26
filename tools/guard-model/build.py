from mh import *
import base64,sys
from scipy.spatial import cKDTree
import scipy.sparse as sp
BN=['hips','spine','chest','neck','head']
for s in 'LR':BN+=[x+s for x in ['clav','ua1','ua2','fa1','fa2','hand','f1','f2','t1','t2','th1','th2','shin','foot']]
BI={n:i for i,n in enumerate(BN)}
def red(b):
    s=b[-1] if b[-2:] in('.L','.R') else ''
    n=b[:-2] if s else b
    if n in('root','pelvis','spine05'):return 'hips'
    if n in('spine04','spine03'):return 'spine'
    if n in('spine02','spine01','breast'):return 'chest'
    if n.startswith('neck'):return 'neck'
    m={'clavicle':'clav','shoulder01':'clav','upperarm01':'ua1','upperarm02':'ua2','lowerarm01':'fa1','lowerarm02':'fa2','wrist':'hand','upperleg01':'th1','upperleg02':'th2','lowerleg01':'shin','lowerleg02':'shin','foot':'foot'}
    if n in m:return m[n]+s
    if n.startswith('metacarpal'):return 'hand'+s
    if n.startswith('finger1'):return ('t1' if n.endswith('-1') else 't2')+s
    if n.startswith('finger'):return ('f1' if n.endswith('-1') else 'f2')+s
    if n.startswith('toe'):return 'foot'+s
    return 'head'
W=np.zeros((13380,len(BN)))
for b,l in wj.items():
    k=BI[red(b)]
    for i,w in l:
        if i<13380:W[i,k]+=w
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
BF=np.array([f if len(f)==4 else f+[f[-1]] for f,g in zip(F,G) if g=='body'])
def tris(q):
    t=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]);return t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
def normals(P,T):
    n=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);N=np.zeros_like(P)
    for k in range(3):np.add.at(N,T[:,k],n)
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def lap(n,T):
    e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]])
    A=sp.csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n));A.data[:]=1
    return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def clip(M,s):
    """keep s>=0, M dict of per-vertex arrays + T"""
    T=M['T'];keys=[k for k in M if k!='T'];out={k:[M[k]] for k in keys};n=len(s);cache={};nt=[];ex=[]
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in cache:
            a,b=k;t=s[a]/(s[a]-s[b]);cache[k]=n+len(ex);ex.append((a,b,t))
        return cache[k]
    for t in T:
        ins=[s[i]>=0 for i in t];c=sum(ins)
        if c==3:nt.append(t)
        elif c==1:
            i=ins.index(True);a,b,d=t[i],t[(i+1)%3],t[(i+2)%3];nt.append([a,cut(a,b),cut(a,d)])
        elif c==2:
            i=ins.index(False);d,a,b=t[i],t[(i+1)%3],t[(i+2)%3];x,y=cut(a,d),cut(b,d);nt+= [[a,b,y],[a,y,x]]
    if ex:
        a=np.array([e[0] for e in ex]);b=np.array([e[1] for e in ex]);t=np.array([e[2] for e in ex])[:,None]
        for k in keys:out[k].append(M[k][a]*(1-t)+M[k][b]*t)
    R={k:np.concatenate(v) for k,v in out.items()};R['T']=np.array(nt);return compact(R)
def compact(M):
    u,i=np.unique(M['T'],return_inverse=True);R={k:v[u] for k,v in M.items() if k!='T'};R['T']=i.reshape(-1,3);return R
def merge(L):
    o=0;T=[]
    for m in L:T.append(m['T']+o);o+=len(m['P'])
    R={k:np.concatenate([m[k] for m in L]) for k in L[0] if k!='T'};R['T']=np.concatenate(T);return R
def smooth01(x):x=np.clip(x,0,1);return x*x*(3-2*x)
def build(male):
    extra=[('nose/nose-scale-horiz-decr',.25)] if 0 else []
    s='male' if male else 'female'
    v=person(male)
    H=np.ptp(v[:13380,1]);S=(14.1 if male else 13.55)/H;fl=v[:13380,1].min()
    conv=lambda p:np.stack([p[...,0]*S,14-(p[...,1]-fl)*S,p[...,2]*S+(.12 if male else -.02)],-1)
    dv=lambda d:np.stack([d[:,0]*S,-d[:,1]*S,d[:,2]*S],-1)[:13380]
    P=conv(v)[:13380];J={k:conv(x) for k,x in joints(v).items()}
    hd=lambda b:J[rig['bones'][b]['head']];tl=lambda b:J[rig['bones'][b]['tail']]
    e='targets/'
    ex='expression/units/asian/'
    blink=dv(tgt(ex+'eye-left-closure')+tgt(ex+'eye-right-closure'))
    smile=dv(tgt(ex+'mouth-corner-puller')*.55);opn=dv(tgt(ex+'mouth-open')*.8)
    T=tris(BF);N=-normals(P,T)  # y flip reverses winding
    if ((P[:,2]-P[:,2].mean())*N[:,2]).mean()<0:N=-N
    zero=np.zeros((13380,3));full=dict(P=P,N=N,W=W,B=blink,S=smile,O=opn,T=T)
    L=lap(13380,T)
    j=dict(hip=hd('upperleg01.L'),knee=hd('lowerleg01.L'),ankle=hd('foot.L'),toe=tl('foot.L'),sh=hd('upperarm01.L'),el=hd('lowerarm01.L'),wr=hd('wrist.L'),
       f1=hd('finger3-1.L'),f2=hd('finger3-2.L'),k2=hd('finger2-1.L'),k5=hd('finger5-1.L'),t1=hd('finger1-1.L'),t2=hd('finger1-2.L'),t3=tl('finger1-3.L'),f3=tl('finger3-3.L'),
       neck=hd('neck01'),head=hd('head'),eye=J['l-eye'] if 'l-eye' in J else hd('eye.L'),clav=hd('clavicle.L'),spine=hd('spine03'),mouth=hd('oris05') )
    side=np.sign(P[:,0]);A=np.abs(P)*[1,0,0]+P*[0,1,1]
    seg=lambda Q,a,b:((Q-a)@(b-a))/((b-a)@(b-a))
    ta=seg(A,j['sh'],j['el']);tf=seg(A,j['el'],j['wr'])
    arm=W[:,[BI[x+q] for x in['ua1','ua2','fa1','fa2','hand','f1','f2','t1','t2'] for q in 'LR']].sum(1)
    legw=W[:,[BI[x+q] for x in['th1','th2','shin','foot'] for q in 'LR']].sum(1)
    headw=W[:,BI['head']];waist=j['hip'][1]-(1.02 if male else 1.12)
    armfore=W[:,[BI[x+q] for x in['fa1','fa2','hand','f1','f2','t1','t2'] for q in 'LR']].sum(1)
    tt=np.where(arm>.5,np.maximum(ta,armfore*1.5),np.minimum(ta,0))
    slv=.80 if male else .66
    parts={}
    # ---- skin
    neckfld=(j['neck'][1]+.52)-P[:,1]
    isarm=arm>.5
    sk=np.where(isarm,tt-(slv-.16),np.where((np.abs(P[:,0])<1.0),np.minimum(j['neck'][1]+.16+.10*P[:,2]-P[:,1],np.where(P[:,1]<j['neck'][1]-.40,9.,.60-np.abs(P[:,0]))),-1.))
    parts['skin']=clip(full,sk)
    PS=P.copy();tw=np.clip(1-arm*2.5,0,1)[:,None]*(P[:,2:3]>-.2)*(smooth01((P[:,1:2]-j['neck'][1]-.5)/.6))
    for _ in range(120 if male else 130):PS=PS*(1-tw)+(L@PS)*tw
    if not male:
        PS=PS+tw*np.array([0,0,1.])*.07
    if male: # flatten pectoral relief under the shirt  (male_flat)
        g=np.exp(-((np.abs(P[:,0])-.62)/.62)**2-((P[:,1]-(j['sh'][1]+1.0))/.62)**2)*(P[:,2]>0)*(1-arm);PS[:,2]-=.10*g
    NS=-normals(PS,T);NS=NS if (NS*N).sum(1).mean()>0 else -NS
    # ---- cloth helper
    def cloth(off,it,extra=None,keep=.0):
        P,N=(PS,NS) if extra else (full['P'],full['N'])
        Q=P+N*off
        for i in range(it):
            Q2=L@Q;Q=Q*.35+Q2*.65
            d=((Q-P)*N).sum(1)[:,None];Q=Q+N*np.maximum(off-d,0)
        for i in range(3):Q=Q*.4+(L@Q)*.6
        return Q
    # chest cloth follows the ribcage, not the arms: no bulge when reaching forward
    WS=W.copy();fr=smooth01((P[:,2]+.1)/.45)*(1-smooth01((np.abs(P[:,0])-(.95 if male else .80))/.55))*smooth01((P[:,1]-j['neck'][1]-.55)/.5)
    ids=[BI[x+q] for x in['clav','ua1','ua2'] for q in 'LR'];mv_=WS[:,ids]*fr[:,None]*.9;WS[:,ids]-=mv_;WS[:,BI['chest']]+=mv_.sum(1)
    for _ in range(6):WS=np.where((arm<.6)[:,None],WS*.5+(L@WS)*.5,WS)
    WS/=WS.sum(1,keepdims=True)
    Q=cloth(.055 if male else .06,26,True)
    # sleeve ease
    ax=np.clip(ta,0,1.2);C=j['sh']+ax[:,None]*(j['el']-j['sh']);C=C*np.stack([side,1+0*side,1+0*side],1)
    e0=smooth01((ax-.25)/.6)*np.clip(arm,0,1);r=Q-C;rl=np.linalg.norm(r,axis=1,keepdims=True)
    Q=Q+r/np.maximum(rl,1e-6)*(e0*(.13 if male else .10))[:,None]
    # blouse over belt
    y=P[:,1];cx=smooth01((y-3.2)/1.2)*(1-smooth01((y-(waist-.35))/.45))*(1-np.clip(arm,0,1));
    rad=Q*[1,0,1];Q=Q+rad/np.maximum(np.linalg.norm(rad,axis=1,keepdims=True),1e-6)*(cx*.09)[:,None]
    M=dict(full);M['P']=Q;M['B']=M['S']=M['O']=zero
    M['W']=WS
    # neck opening: tilted plane, lower at front
    nk=y-(j['neck'][1]+.10+.10*P[:,2])
    sh=np.where(isarm,slv-tt,np.minimum(np.where(np.abs(P[:,0])<1.3,nk,1.),(waist+.05)-y))
    parts['shirt']=clip(M,sh)
    # cuffs
    # ---- trousers
    Q=cloth(.05,40)
    tl1=np.clip(seg(A,j['hip'],j['knee']),0,1);tl2=np.clip(seg(A,j['knee'],j['ankle']),0,1.1)
    low=seg(A,j['knee'],j['ankle'])>0
    C=np.where(low[:,None],j['knee']+tl2[:,None]*(j['ankle']-j['knee']),j['hip']+tl1[:,None]*(j['knee']-j['hip']))*np.stack([side,1+0*side,1+0*side],1)
    r=(Q-C)*[1,0,1];rl=np.linalg.norm(r,axis=1)
    kr,hr=(.555,.475) if male else (.50,.415)
    want=np.where(low,kr+(hr-kr)*tl2,np.where(tl1>.35,(kr+.17)+(kr-(kr+.17))*(tl1-.35)/.65,0))
    f=smooth01((tl1-.35)/.35)*np.where(low,1,1)
    nr=np.where(rl<want,want*.85+rl*.15,rl*.55+want*.45);nr=np.maximum(nr,rl*(1-.0*f)) if 0 else nr
    # calf set back a little: keep back fuller
    Q=Q+(r/np.maximum(rl,1e-6)[:,None])*((nr-rl)*f*(legw>.5))[:,None]
    M=dict(full);M['P']=Q;M['B']=M['S']=M['O']=zero
    hem=j['ankle'][1]+.12
    tr=np.where(arm>.3,-1.,np.minimum(Q[:,1]-waist,hem-Q[:,1]))
    parts['pants']=clip(M,tr)
    # ---- hair : shell on scalp outside ears and face
    ears=np.zeros(13380,bool)
    for q in 'lr':
        d=tgt('ears/%s-ear-trans-up'%q)[:13380];ears|=np.linalg.norm(d,axis=1)>.55*np.linalg.norm(d,axis=1).max()
    hb=headw+W[:,BI['neck']]
    hc=np.array([0,j['eye'][1]-.05,P[headw>.9][:,2].mean()]);ph=np.arctan2(np.abs(P[:,0]),P[:,2]-hc[2])  # 0 front, pi back
    earx=P[ears];eary0,eary1=earx[:,1].min(),earx[:,1].max();earph=np.arctan2(np.abs(earx[:,0]),earx[:,2]-hc[2]);e0,e1=np.percentile(earph,8),np.percentile(earph,92)
    eyey=j['eye'][1]
    d0=.02
    if male:
        xs=[0,1.0,e0-.30,e0-.24,e0-.10,e0-.03,e0+.08,(e0+e1)/2,e1-.05,e1+.12,2.62,3.15]
        ys=[eyey-.6,eyey-.5,eyey-.34,eyey+.10,eary0+.30,eary0+.26,eary0+.0,eary0-.05,eary0+.12,eary0+.50,eary1+.0,eary1+.10]
    else:
        xs=[0,1.0,e0-.30,e0-.24,e0-.10,e0-.03,e0+.08,(e0+e1)/2,e1-.05,e1+.12,2.62,3.15]
        ys=[eyey-.6,eyey-.5,eyey-.34,eyey+.12,eary0+.42,eary0+.36,eary0+.04,eary0-.03,eary0+.16,eary1-.12,eary1+.18,eary1+.26]
    hy=np.interp(ph,xs,ys)
    print('ear',eary0,eary1,e0,e1,'eye',eyey,'top',P[headw>.9][:,1].min())
    hf=np.where((hb>.6)&~ears&(P[:,1]<eary1+1.),hy-P[:,1],-1.)
    # exclude interior mouth etc
    hf=np.where((P[:,1]>eary1-.25)&(P[:,2]>hc[2]-.05),-1,hf)
    hf=np.where((ph<e0-.34),np.minimum(hf,eyey-.38-P[:,1]),hf)
    thick=(.05 if male else .085)*smooth01(hf/.30)+.012
    Q=P.copy()
    for i in range(6):Q=np.where(ears[:,None],Q,L@Q)
    M=dict(full);M['P']=P+N*thick[:,None];M['B']=M['S']=M['O']=zero;M['W']=np.eye(len(BN))[np.full(13380,BI['head'])]*np.clip(headw,0,1)[:,None]+np.eye(len(BN))[np.full(13380,BI['neck'])]*(1-np.clip(headw,0,1))[:,None]
    hair=[clip(M,hf)]
    # ---- procedural helper
    def one(b,n):return np.eye(len(BN))[np.full(n,BI[b])]
    def loft(rings,wfun,closed=True,cap=False):
        R=np.array(rings);m,n,_=R.shape;PP=R.reshape(-1,3);T=[]
        for a in range(m-1):
            for i in range(n if closed else n-1):
                b=(i+1)%n;T+=[[a*n+i,a*n+b,a*n+n+i],[a*n+n+i,a*n+b,a*n+n+b]]
        if cap:
            for a in cap:
                c=len(PP);PP=np.vstack([PP,R[a].mean(0)]);T+=[[c,a%m*n+i,a%m*n+(i+1)%n] for i in range(n)]
        w=wfun(PP);z=np.zeros((len(PP),3));return dict(P=PP,N=z.copy(),W=w,B=z,S=z,O=z,T=np.array(T))
    headone=lambda p:one('head',len(p))
    ang=np.linspace(0,2*np.pi,56,endpoint=False)
    hv=P[(headw>.8)&~ears]
    def headring(y,off,band=.12):
        q=hv[np.abs(hv[:,1]-y)<band];c=np.array([0,(q[:,2].max()+q[:,2].min())/2]);d=np.stack([np.sin(ang),np.cos(ang)],1)
        r=np.max((q[:,[0,2]]-c)@d.T,axis=0) # support function
        a,b=np.ptp(q[:,0])/2+off,np.ptp(q[:,2])/2+off
        x=np.sin(ang);z=np.cos(ang);n=2.25;k=(np.abs(x)**n+np.abs(z)**n)**(-1/n)
        return c,np.stack([a*k*x,np.full(56,y),c[1]+b*k*z],1),a,b
    if not male:
        c=np.array([0,eary1+.05,P[(headw>.5)&(np.abs(P[:,1]-eary1)<.12)][:,2].min()-.10]);th=np.linspace(0.02,np.pi-.02,12)
        hair.append(loft([[c+np.array([.36*np.sin(t)*np.sin(a),-.33*np.cos(t),.29*np.sin(t)*np.cos(a)]) for a in np.linspace(0,2*np.pi,24,endpoint=False)] for t in th],headone))
    parts['hair']=merge(hair)
    # ---- cap: band follows skull, crown widens and rises, peak at front (tilted back slightly)
    yb=eyey-(.38 if male else .40);tilt=.06;off=.055 if male else .085
    def tl_(R,zc):R=np.array(R);R[:,1]=R[:,1]-tilt*(R[:,2]-zc)*1.0;return R
    c,b0,a,b=headring(yb,off);top=hv[:,1].min();zc=c[1]
    g=lambda y,s,sz=0,fr=0:tl_(np.stack([b0[:,0]*s,np.full(56,y)-fr*np.maximum(0,np.cos(ang))**2,(b0[:,2]-zc)*s+zc+sz],1),zc)
    bh=.25;h=yb-top
    band=loft([g(yb+.0,.975),g(yb,1.0),g(yb-bh,1.012)],headone)
    kk=max(0,(yb-bh-.33)-(top-.05));print('crown lift',kk)
    cr=loft([g(yb-bh+.02,1.005),g(yb-bh-.04,1.03,0,.03),g(yb-bh-.12,1.075,0,.08),g(yb-bh-.19,1.115,-.01,.12),g(yb-bh-.235,1.125,-.01,.135),g(yb-bh-.275,1.10,-.01,.135),g(yb-bh-.31-kk,.96,-.01,.115),g(yb-bh-.335-kk,.6,-.01,.06),g(yb-bh-.345-kk,.2,-.0,.015)],headone,cap=[-1])
    pip=loft([g(yb-bh-.205,1.128,-.01,.125),g(yb-bh-.235,1.142,-.01,.135),g(yb-bh-.262,1.125,-.01,.135)],headone)
    # visor
    va=np.linspace(-1.02,1.02,34);rows=[]
    for q in [0,.33,.66,.95,1.0,.97,.5,0]:
        lower=len(rows)>=5;row=[]
        for t in va:
            k=(np.abs(np.sin(t))**2.25+np.abs(np.cos(t))**2.25)**(-1/2.25)
            ext=.56*np.cos(t/1.02*np.pi/2)**.62*q
            x=(a+ext*.35)*k*np.sin(t);z=zc+b*k*np.cos(t)+ext
            row.append([x,yb-.045-tilt*(z-zc)+ext*.62-.10*(np.abs(np.sin(t))**2)*q*0+(.035 if lower else 0)+.10*ext*np.sin(t)**2,z])
        rows.append(row)
    vis=loft(rows,headone,closed=False)
    # shield badge on cap (plain)
    fz=max(p[2] for p in g(yb-.5,1.10,0,.1))
    def shield(cx,cy,cz,w,h,nrm,up,bone,dep=.035):
        nrm=nrm/np.linalg.norm(nrm);up=up-nrm*(up@nrm);up/=np.linalg.norm(up);rt=np.cross(up,nrm)
        o=[(-1,.72),(-.55,.80),(0,1),(.55,.80),(1,.72),(.95,.0),(.62,-.6),(0,-1),(-.62,-.6),(-.95,.0)]
        O0=np.array([cx,cy,cz]);f=lambda s,d:[O0+rt*x*w*s+up*yv*h*s+nrm*d for x,yv in o]
        return loft([f(1,-.03),f(1,dep*.6),f(.86,dep),f(.80,dep*.7),f(.4,dep*1.35)],lambda p:one(bone,len(p)),cap=[-1])
    cb=cr['P'];fr=cb[(np.abs(cb[:,0])<.12)&(cb[:,2]>zc)];ym=yb-bh-.09-tilt*(b)*1.05;m=fr[np.argmin(np.abs(fr[:,1]-ym-.0))]
    badge1=shield(0,m[1]+.03,m[2]+.03,.115,.145,np.array([0,-.25,1.]),np.array([0,-1.,0]),'head')
    parts['cap']=cr;parts['band']=merge([band,vis]);parts['gold']=[badge1];parts['trim']=[pip]
    # ---- weights lookup from body
    kd=cKDTree(parts['shirt']['P']);SW=parts['shirt']['W']
    def near(p,k=4):
        d,i=kd.query(p,k=k);w=1/(d+1e-3);w/=w.sum(1,keepdims=True);r=(SW[i]*w[...,None]).sum(1);return r/r.sum(1,keepdims=True)
    # ---- collar: stand + turned-down leaf following the neck
    nv=P[(np.abs(P[:,1]-(j['neck'][1]+.05))<.22)&(np.abs(P[:,0])<1)&(arm<.1)]
    na,nb=np.percentile(np.abs(nv[:,0]),92)*1.0,0
    y0=j['neck'][1]
    q=P[(np.abs(P[:,1]-(y0-.12))<.12)&(np.abs(P[:,0])<1.2)&(headw<.6)];na=np.abs(q[:,0]).max()+.05;zf,zb=q[:,2].max()+.05,q[:,2].min()-.05;nc=(zf+zb)/2;nb=(zf-zb)/2
    ca=np.linspace(.07,2*np.pi-.07,60);sp_=P[(arm<.3)]
    skd=cKDTree(parts['shirt']['P'])
    def cring(grow,yy,front=0):
        R=[]
        for t in ca:
            fr=max(0,np.cos(t))
            R.append([(na+grow)*np.sin(t),yy+front*fr**1.5+.10*fr,nc+(nb+grow)*np.cos(t)+.03*fr])
        return np.array(R)
    def drape(R,offs):
        d,i=skd.query(R);n=parts['shirt']['P'][i];return R
    c1=cring(-.02,y0+.20);c2=cring(-.05,y0+.0);c3=cring(-.02,y0-.075,.02);c4=cring(.03,y0-.055,.03)
    # outer leaf edge, longer at the front points
    c5=[]
    for i,t in enumerate(ca):
        fr=np.exp(-((min(t,2*np.pi-t)-.34)/.30)**2);g0=.13+.05*fr
        c5.append([(na+g0+.05*fr)*np.sin(t),y0+.17+.34*fr+.06*max(0,np.cos(t)),nc+(nb+g0+.02*fr)*np.cos(t)+.05*fr])
    c5=np.array(c5);SP=parts['shirt']['P'];NN=normals(SP,parts['shirt']['T'])
    SN=NN if ((SP-SP.mean(0))*NN).sum(1).mean()>0 else -NN
    d,i=skd.query(c5,k=6);base_=SP[i].mean(1);bn=SN[i].mean(1);bn/=np.linalg.norm(bn,axis=1,keepdims=True)
    dd=((c5-base_)*bn).sum(1);c5=c5+bn*(.055-dd)[:,None]
    c45=(c4*.45+c5*.55);d,i=skd.query(c45,k=6);b_=SP[i].mean(1);bn=SN[i].mean(1);bn/=np.linalg.norm(bn,axis=1,keepdims=True);dd=((c45-b_)*bn).sum(1);c45=c45+bn*np.maximum(.060-dd,0)[:,None]
    c6=c5-0;c6=c5-bn*.05
    parts['collar']=loft([c1,c2,c3,c4,c45,c5,c6],near,closed=False)
    # ---- epaulettes on shoulder line
    ep=[];eb=[]
    for k in(1,-1):
        rows=[];ts=np.linspace(0,1,9)
        x0,x1=na+.30,j['sh'][0]+.10
        for t in ts:
            x=x0+(x1-x0)*t;row=[]
            for zz in np.linspace(-1,1,7):
                z=j['sh'][2]-.02+(nc-j['sh'][2])*(1-t)*.6+zz*(.17+.05*t)
                sel=(np.abs(SP[:,0]*k-x)<.22)&(np.abs(SP[:,2]-z)<.22);yy=np.sort(SP[sel][:,1])[:3].mean()
                row.append([k*x,yy,z])
            rows.append(row)
        R=np.array(rows)
        for _ in range(3):R[1:-1,:,1]=(R[:-2,:,1]+R[1:-1,:,1]*2+R[2:,:,1])/4;R[:,1:-1,1]=(R[:,:-2,1]+R[:,1:-1,1]*2+R[:,2:,1])/4
        R[:,:,1]-=.045
        edge=np.concatenate([R[:,0],R[-1,1:],R[::-1,-1][1:],R[0,::-1][1:-1]]);
        U=loft(R,near,closed=False);E=loft([edge,edge+[0,.09,0]],near);ep+=[U,E]
        for a in(6,7):
            r1=R[a]*.75+R[a-1]*.25;r2=R[a]*.35+R[a-1]*.65
            eb.append(loft([r1+[0,.0,0],r1-[0,.022,0],r2-[0,.022,0],r2],near,closed=False))
    parts['trim']+=ep;parts['gold']+=eb
    # ---- chest badge, name bar, buttons
    def surf(x,y):
        s=(np.abs(SP[:,0]-x)<.24)&(np.abs(SP[:,1]-y)<.24)&(SN[:,2]>.15);p=SP[s];w=np.exp(-((p[:,0]-x)**2+(p[:,1]-y)**2)/.012);z=(p[:,2]*w).sum()/w.sum();n=(SN[s]*w[:,None]).sum(0);return z,n/np.linalg.norm(n)
    cy=j['sh'][1]+(.92 if male else .72);cxx=.66 if male else .56
    def rebone(m,x,y,z):m['W']=np.repeat(near(np.array([[x,y,z]])),len(m['P']),0);return m
    z,n=surf(cxx,cy);parts['gold'].append(rebone(shield(cxx,cy,z+.03,.125,.16,n,np.array([0,-1.,0]),'chest',.04),cxx,cy,z))
    bz=[]
    y=j['neck'][1]+.62
    while y<waist-.25:
        z,n=surf(0,y);c0=np.array([0,y,z+.02]);u=np.array([1,0,0.]);w_=np.cross(n,u);an=np.linspace(0,2*np.pi,10,endpoint=False)
        b=lambda r,d:[c0+u*r*np.cos(q)+w_*r*np.sin(q)+n*d for q in an]
        bz.append(rebone(loft([b(.045,-.03),b(.045,.012),b(.028,.024)],lambda p:one('chest',len(p)),cap=[-1]),0,y,z));y+=.56
    parts['buttons']=merge(bz)
    # ---- belt
    PP=parts['pants']['P'];kp=cKDTree(PP);PW=parts['pants']['W']
    def nearp(p):
        d,i=kp.query(p,k=4);w=1/(d+1e-3);w/=w.sum(1,keepdims=True);return (PW[i]*w[...,None]).sum(1)
    allq=np.concatenate([PP,parts['shirt']['P'][np.abs(parts['shirt']['P'][:,0])<1.6]])
    def belt(y,off):
        q=allq[np.abs(allq[:,1]-y)<.16];q=q[np.abs(q[:,0])<1.7];cz=(q[:,2].max()+q[:,2].min())/2;d=np.stack([np.sin(ang),np.cos(ang)],1);h=((q[:,[0,2]]-[0,cz])@d.T).max(0)+off
        # radius from support function (hull)
        r=np.array([min(h[i]/max(1e-6,np.cos(ang[i]-t)) for i in range(56) if np.cos(ang[i]-t)>.2) for t in ang])
        r=(np.roll(r,1)+r*2+np.roll(r,-1))/4;return np.stack([r*np.sin(ang),np.full(56,y),cz+r*np.cos(ang)],1)
    yb_=waist+.04;rA=belt(yb_-.02,.045);rB=belt(yb_+.24,.045);inn=lambda R:R*[.96,1,.96]
    parts['belt']=loft([inn(rA),rA,(rA+rB)/2,rB,inn(rB)],nearp)
    fzb=((rA+rB)/2)[0]
    def rbox(c,w,h,d):
        o=[(-1,-1),(1,-1),(1,1),(-1,1)];f=lambda s,dd:[c+np.array([x*w*s,yv*h*s,dd]) for x,yv in o];m=loft([f(1,-.03),f(1,d*.7),f(.9,d),f(.72,d),f(.72,d*.6)],nearp,cap=[-1]);return m
    parts['metal']=rbox(fzb+[0,0,.005],.17,.13,.045)
    # belt pouch + radio
    pch=[]
    for x,wd,ht,zz in((-1,.16,.30,.3),(1,.15,.24,.25)):
        a_=1.15*x;i=int(round((a_%(2*np.pi))/(2*np.pi)*56))%56;p=((rA+rB)/2)[i];out=np.array([np.sin(a_),0,np.cos(a_)]);t_=np.array([np.cos(a_),0,-np.sin(a_)])
        f=lambda s,d,dy=0:[p+t_*wd*s*u+np.array([0,1,0])*(ht*s*w2+.10)+out*d for u,w2 in((-1,-.9),(-.8,-1),(.8,-1),(1,-.9),(1,.9),(.8,1),(-.8,1),(-1,.9))]
        pch.append(loft([f(1,-.05),f(1,.16),f(.9,.21)],nearp,cap=[-1]))
    parts['belt']=merge([parts['belt']]+pch)
    # ---- shoes: loft along the foot direction
    sh_=[];so=[]
    fd=(j['toe']-j['ankle'])*[1,0,1];fd/=np.linalg.norm(fd);fd=fd*.75+np.array([0,0,1])*.25;fd/=np.linalg.norm(fd)
    fv=P[(W[:,BI['footL']]>.5)];rt=np.array([fd[2],0,-fd[0]]);u=(fv-j['ankle'])@fd;w_=(fv-j['ankle'])@rt
    heel,toe=u.min()-.08,u.max()+.16;Ln=toe-heel;wm=max(abs(w_).max(),.42)*.98
    prof=[(0,.45,.58),(.03,.60,.66),(.10,.72,.70),(.22,.76,.74),(.34,.77,.72),(.46,.86,.60),(.60,.98,.48),(.74,1.0,.41),(.86,.90,.36),(.94,.70,.31),(.985,.42,.25),(1.,.18,.2)]
    wc=np.interp(np.linspace(0,1,12),[0,1],[0,0])
    for k in(1,-1):
        bone='foot'+('L' if k>0 else 'R');rings=[];sole=[]
        an=np.linspace(0,2*np.pi,22,endpoint=False)
        cen=[np.median(w_[np.abs(u-(heel+Ln*np.clip(t,.06,.9)))<.22]) for t,_,_ in prof]
        for (t,wd,ht),cw in zip(prof,cen):
            c0=j['ankle']+fd*(heel+Ln*t)+rt*cw;ring=[];sr=[]
            for q in an:
                x=np.cos(q);y_=np.sin(q);w2=wm*wd*np.sign(x)*abs(x)**.75
                yy=14-.13-(ht-.10)*max(0,y_)**.8 if y_>0 else 14-.13+.0*y_
                p=c0+rt*w2*(1-.32*max(0,y_)**2.2*(1-.3*t));ring.append([p[0]*k,yy,p[2]])
                p=c0+rt*w2*1.05;sr.append([p[0]*k,(14-.14) if y_>0 else 14.0,p[2]])
            rings.append(ring);sole.append(sr)
        wf=lambda p,b=bone:one(b,len(p))
        sh_.append(loft(rings,wf,cap=[0,-1]));so.append(loft(sole,wf,cap=[0,-1]))
        # ankle shaft
        c0=j['ankle'];an2=an
        r=lambda y,a_,b_:[[k*(c0[0]+a_*np.sin(q)),y,c0[2]+b_*np.cos(q)] for q in an2]
        sh_.append(loft([r(14-.45,.36,.44),r(14-.75,.34,.40),r(14-1.0,.31,.36)],wf))
    parts['shoe']=merge(sh_);parts['sole']=merge(so)
    parts['trim']=merge(parts['trim']);parts['gold']=merge(parts['gold'])
    # sleeve hem turn: band ring offset
    M=dict(parts['shirt'])
    j['eyeR']=np.array([.0]);j['waist']=waist;j['hem']=hem;j['neckring']=np.array([na,nb,nc]);j['capy']=yb
    j['mouthv']=conv(np.array([v[i] for i in range(0,1)]))[0]
    return parts,j,P,S
if __name__=='__main__':
    for m in(1,0):
        p,j,P,S=build(m);print(m,'S',S,{k:(len(x['P']),len(x['T'])) for k,x in p.items()},sum(len(x['P']) for x in p.values()))
        print({k:np.round(x,2).tolist() for k,x in j.items()})
