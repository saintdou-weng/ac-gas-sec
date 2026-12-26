import numpy as np,json,os
D='/tmp/mh/makehuman/makehuman/data/'
V=[];F=[];G=[];UV=[];FU=[];g=''
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v':V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt':UV.append([float(x) for x in p[1:3]])
    elif p[0]=='g':g=p[1]
    elif p[0]=='f':
        F.append([int(x.split('/')[0])-1 for x in p[1:]]);G.append(g)
V=np.array(V)
def tgt(name):
    d=np.zeros_like(V)
    for l in open(D+'targets/'+name+'.target'):
        if l[0]=='#' or not l.strip():continue
        a=l.split();d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
rig=json.load(open(D+'rigs/default.mhskel'));wj=json.load(open(D+'rigs/default_weights.mhw'))['weights']
def joints(v):return {k:v[i].mean(0) for k,i in rig['joints'].items()}
def bone(v,b):
    j=joints(v);x=rig['bones'][b];return j[x['head']],j[x['tail']]
def person(male,extra=()):
    s='male' if male else 'female'
    v=V+tgt('macrodetails/asian-%s-young'%s)+tgt('macrodetails/universal-%s-young-averagemuscle-averageweight'%s)
    for n,w in extra:v=v+w*tgt(n)
    return v
