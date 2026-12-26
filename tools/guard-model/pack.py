from build import *
import trimesh
rng=np.random.default_rng(3)
ORDER=['skin','hair','shirt','collar','pants','cap','band','belt','trim','gold','metal','buttons','shoe','sole']
def vn(P,T):
    # weld by position for normals except hard-edged pieces
    k=np.round(P*2000).astype(int);_,i=np.unique(k,axis=0,return_inverse=True);i=i.ravel();n=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]);N=np.zeros((i.max()+1,3))
    for q in range(3):np.add.at(N,i[T[:,q]],n)
    N=N[i];return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
out={}
for m in(1,0):
    parts,j,P0,S=build(m);L=[];o=0;rng_=[]
    for k in ORDER:
        p=parts[k]
        if k in('gold','metal','belt','trim','band','cap'):  # split for crisp edges by angle
            T=p['T'];fn=np.cross(p['P'][T[:,1]]-p['P'][T[:,0]],p['P'][T[:,2]]-p['P'][T[:,0]]);fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-9)
            inc=[[] for _ in p['P']]
            for fi,t in enumerate(T):
                for q in t:inc[q].append(fi)
            NP=[];NI={};NT=[]; NN=[]
            thr=.8 if k in('gold','metal') else .62
            for fi,t in enumerate(T):
                r=[]
                for q in t:
                    s=tuple(f for f in inc[q] if fn[f]@fn[fi]>thr)
                    if (q,s) not in NI:NI[(q,s)]=len(NP);NP.append(q);nn=fn[list(s)].sum(0) if s else fn[fi];NN.append(nn/max(np.linalg.norm(nn),1e-9))
                    r.append(NI[(q,s)])
                NT.append(r)
            p={a:(b[NP] if a!='T' else np.array(NT)) for a,b in p.items()};p['N']=np.array(NN)
        else:p['N']=vn(p['P'],p['T'])
        # orientation: outward by majority vs body centroid of part along normal (use ray parity later)
        L.append(p);rng_.append([k,o,len(p['T'])]);o+=len(p['T'])
    # orient each connected component using trimesh ray test
    M=merge(L);tm=trimesh.Trimesh(M['P'],M['T'],process=False)
    # AO + orientation
    vi=0;ao=[]
    dirs=rng.normal(size=(96,3));dirs/=np.linalg.norm(dirs,axis=1,keepdims=True)
    for p,(k,_,_) in zip(L,rng_):
        n=p['N'];Pp=p['P'];hit=np.zeros((len(Pp),len(dirs)),bool)
        for q,d in enumerate(dirs):hit[:,q]=tm.ray.intersects_any(Pp+d*.03,np.repeat(d[None],len(Pp),0))
        dt=n@dirs.T;pos=(np.maximum(dt,0)*~hit).sum(1)/np.maximum(np.maximum(dt,0).sum(1),1e-9);neg=(np.maximum(-dt,0)*~hit).sum(1)/np.maximum(np.maximum(-dt,0).sum(1),1e-9)
        # component-wise flip
        import scipy.sparse.csgraph as cg
        key=np.round(Pp*2000).astype(int);_,w=np.unique(key,axis=0,return_inverse=True);w=w.ravel();T=w[p['T']]
        A=sp.csr_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),(w.max()+1,)*2);_,lab=cg.connected_components(A,directed=False);lab=lab[w]
        for c in np.unique(lab):
            s=lab==c
            if neg[s].sum()>pos[s].sum():p['N'][s]*=-1;pos[s]=neg[s];ts=s[p['T'][:,0]];p['T'][ts]=p['T'][ts][:,::-1]
        ao.append(np.maximum(pos,.04))
        print(m,k,len(Pp),round(float(ao[-1].mean()),2))
    # self-occluded mouth / nostrils stay dark
    M=merge(L);AO=np.concatenate(ao)
    W_=M['W'];idx=np.argsort(-W_,axis=1)[:,:4];w=np.take_along_axis(W_,idx,1);w/=np.maximum(w.sum(1,keepdims=True),1e-9);wq=np.round(w*255).astype(int);wq[:,0]+=255-wq.sum(1)
    n=len(M['P']);ns=len(L[0]['P'])
    sc=max(np.abs(L[0][q]).max() for q in 'BSO');mor=np.concatenate([L[0][q] for q in 'BSO'],1)/sc*127
    b=lambda a,t:np.asarray(np.round(a)).astype(t).tobytes()
    blob=b(M['P']*2000,'<i2')+b(M['T'],'<u2')+b(M['N']*127,'i1')+b(AO*255,'u1')+b(idx,'u1')+wq.clip(0,255).astype('u1').tobytes()+b(mor,'i1')
    keys=['hip','knee','ankle','sh','el','wr','f1','f2','f3','k2','k5','t1','t2','t3','neck','head','eye','clav','spine','mouth']
    out['m' if m else 'f']=dict(n=n,t=len(M['T']),s=ns,g=[[k,a*3,c*3] for k,a,c in rng_],ms=sc/127,j={k:[round(float(x),4) for x in j[k]] for k in keys},waist=round(float(j['waist']),3),cap=round(float(j['capy']),3),d=base64.b64encode(blob).decode())
    print(n,len(blob))
json.dump(out,open('guard.json','w'),separators=(',',':'));print(os.path.getsize('guard.json'));import gzip;print(len(gzip.compress(open('guard.json','rb').read())))
