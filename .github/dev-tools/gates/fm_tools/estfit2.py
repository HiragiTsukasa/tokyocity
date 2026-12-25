import json, glob, math, re, numpy as np
O='/tmp/claude-0/s/543019230490/scratchpad/fm/out/'
G=re.compile(r'official_residence|park|garden|wood|forest|cemetery|flowerbed|recreation|village|zoo|theme|playground|meadow|grass|shrub|scrub')
X=[];Y=[];P=[];H=[];GR=[];A=[];NN=[];MM=[]
for f in sorted(glob.glob(O+'est_base_*.json')):
    p=re.search('est_base_(.*).json',f).group(1)
    for d in json.load(open(f)):
        if not d.get('rh') or d['rh']<=2 or 'bu' not in d: continue
        nb=d.get('near') or []; n=len(nb)
        if n:
            v=sorted((h,1.0) for e,h,a in nb); t=sum(w for _,w in v)/2; s=0
            for h,w in v:
                s+=w
                if s>=t: break
            m=h
        else: m=0
        P.append(p);Y.append(d['rh']);H.append(d['h']);A.append(d['a']);NN.append(n);MM.append(m);GR.append(any(G.search(k) for k in d['land']));X.append(d['bu'])
Y=np.array(Y);H=np.array(H);A=np.array(A,float);NN=np.array(NN);MM=np.array(MM,float);BU=np.array(X);GR=np.array(GR);P=np.array(P)
print(len(Y),'green',GR.sum())
def rep(nm,E):
    e=np.log(E/Y); o=[]
    for p in sorted(set(P)):
        m=P==p
        if m.sum()<8: continue
        o.append('%s %.2f/%+.2f/%.0f%%/%.0f%%'%(p[:8],np.median(abs(e[m])),np.median(e[m]),100*(e[m]>math.log(2)).mean(),100*(e[m]<-math.log(2)).mean()))
    print('== %s: |log| median %.3f mean %.3f bias %+.2f  >2x high %.1f%% low %.1f%%'%(nm,np.median(abs(e)),abs(e).mean(),np.median(e),100*(e>math.log(2)).mean(),100*(e<-math.log(2)).mean())); print('   '+' | '.join(o))
rep('now',H)
for lo,hi in((5,45),(45,90),(90,160),(160,400),(400,1500),(1500,1e9)):
    m=(A>=lo)&(A<hi); 
    if m.sum(): print('area %d-%d n %d real p20 %.1f p50 %.1f p80 %.1f guess %.1f | green n %d real %.1f'%(lo,hi,m.sum(),*np.percentile(Y[m],[20,50,80]),np.median(H[m]),(m&GR).sum(),np.median(Y[m&GR]) if (m&GR).any() else 0))
w=NN/(NN+4.0); la=np.log(np.clip(A,20,2500)/100); lm=np.where(NN>0,np.log(np.clip(MM,3,60)/9),0)*w
F=np.stack([np.ones(len(Y)),la,la*la,lm,BU,la*lm,la*BU],1)
W=np.ones(len(Y)); 
for p in set(P): W[P==p]=1/np.sqrt(min((P==p).sum(),1e9))*10
def fit(M,m): return np.linalg.lstsq(M[m]*W[m,None],np.log(Y[m])*W[m],rcond=None)[0]
for nm,cols in(('area',[0,1]),('area+local',[0,1,3]),('area+built',[0,1,4]),('area+local+built',[0,1,3,4]),('+cross',[0,1,3,4,5,6]),('all',[0,1,2,3,4,5,6])):
    M=F[:,cols]; E=np.zeros(len(Y))
    for p in set(P): m=P!=p; c=fit(M,m); E[P==p]=np.exp(M[P==p]@c)   # each place predicted from the others
    print(nm,np.round(fit(M,np.ones(len(Y),bool)),3)); rep(nm,E)
