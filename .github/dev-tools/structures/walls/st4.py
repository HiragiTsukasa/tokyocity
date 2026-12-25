# stations, step 4: roofs, back walls and height check of all platforms -> work/st4.pkl     (st4.py [id ...] prints single ones)
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *
VB=4.0; UB=0.5
def mode(r,step=0.1): # height with the most points in a 0.3 m window
    r=np.sort(r); j=np.searchsorted(r,r+0.3); k=int(np.argmax(j-np.arange(len(r)))); w=r[k:j[k]]; return float(np.median(w)),len(w)
def simplify(x,y,tol):
    keep=[0,len(x)-1]
    def rec(a,b):
        if b-a<2: return
        t=(x[a+1:b]-x[a])/(x[b]-x[a]+1e-9); e=np.abs(y[a+1:b]-(y[a]+(y[b]-y[a])*t)); k=int(np.argmax(e))
        if e[k]>tol: k+=a+1; keep.append(k); rec(a,k); rec(k,b)
    rec(0,len(x)-1); return sorted(set(keep))
def roofs(F):
    I=F['I']*2.0
    if len(I)<2: return dict(n=0,st=[])
    v0=I[0]-1; v1=I[-1]+1; nb=max(1,int(round((v1-v0)/VB))); e0=np.interp(v0+(np.arange(nb)+.5)*(v1-v0)/nb,I,F['e0']); e1=np.interp(v0+(np.arange(nb)+.5)*(v1-v0)/nb,I,F['e1']); res=[]; H=[]
    v=F['v'];
    if not len(v): return dict(n=nb,v0=v0,v1=v1,st=['?']*nb,prof=[None]*nb,e0=e0,e1=e1,dh=None,nh=0,back=np.full(nb,np.nan),backn=np.zeros(nb),top=np.full(nb,np.nan))
    b=np.floor((v-v0)/(v1-v0)*nb).astype(int); o=np.argsort(b,kind='stable'); b=b[o]; u=F['u'][o]; r=F['r'][o]; lo=np.searchsorted(b,np.arange(nb)); hi=np.searchsorted(b,np.arange(nb),side='right'); st=[]; prof=[]; back=np.full(nb,np.nan); backn=np.zeros(nb); top=np.full(nb,np.nan); ph=[]
    for k in range(nb):
        U=u[lo[k]:hi[k]]; R=r[lo[k]:hi[k]]; w=e1[k]-e0[k]; m=(U>e0[k]+0.3)&(U<e1[k]-0.3); q=m&(np.abs(R)<0.5); npl=int(q.sum()); 
        if npl>4: ph.append(R[q])
        # back edge
        g=(U>e1[k]-0.45)&(U<e1[k]+0.9)&(R>0.35)&(R<3.0); 
        if g.sum()>=4: back[k]=np.percentile(R[g],92); backn[k]=len(np.unique(np.floor(R[g]/0.25)))
        # canopy: mode of the heights in every half metre across
        c0=math.floor((e0[k]-5)/UB); c1=math.ceil((e1[k]+5)/UB); hh=np.full(c1-c0,np.nan); z=(R>2.2)&(R<8.0); cu=np.floor(U[z]/UB).astype(int)-c0; rz=R[z]
        for j in range(c1-c0):
            s=rz[cu==j]
            if len(s)>=3: h,n=mode(s); 
            else: continue
            if n>=3: hh[j]=h
        uu=(np.arange(c0,c1)+.5)*UB; ins=(uu>e0[k]+0.2)&(uu<e1[k]-0.2); fill=np.isfinite(hh[ins]).mean() if ins.any() else 0
        hi_=(U>e0[k])&(U<e1[k])&(R>=8.0); 
        if hi_.sum()>8: top[k]=np.percentile(R[hi_],50)
        if fill>=0.4 and ins.any():
            # grow from the middle outwards as long as the surface goes on
            idx=np.nonzero(ins)[0]; f=[j for j in idx if np.isfinite(hh[j])]; med=np.median(hh[f]); f=[j for j in f if abs(hh[j]-med)<1.6]; 
            if not f: st.append('?'); prof.append(None); continue
            P=list(f)
            for d,start in ((-1,min(f)),(1,max(f))):
                j=start; last=hh[j]; miss=0
                while 0<j+d and j+d<len(hh):
                    j+=d
                    if np.isfinite(hh[j]) and abs(hh[j]-last)<0.35: P.append(j); last=hh[j]; miss=0
                    else:
                        miss+=1
                        if miss>1: break
            P=sorted(set(P)); prof.append((uu[P],hh[P])); st.append('R')
        elif npl>=4: st.append('o'); prof.append(None)
        elif hi_.sum()>8: st.append('b'); prof.append(None)
        else: st.append('?'); prof.append(None)
    ph=np.concatenate(ph) if ph else np.zeros(0); dh=None
    if len(ph)>30: dh=mode(ph)[0]
    return dict(n=nb,v0=v0,v1=v1,st=st,prof=prof,e0=e0,e1=e1,dh=dh,nh=len(ph),back=back,backn=backn,top=top)
def stretches(Q): # roofed stretches with one cross profile each
    st=list(Q['st']); n=len(st); 
    # unknown stations between roofed ones of nearly the same height count as roofed (up to 5 = 20 m)
    i=0
    while i<n:
        if st[i]!='R':
            j=i
            while j<n and st[j]!='R': j+=1
            if i>0 and j<n and j-i<=5 and all(s in '?b' for s in st[i:j]): 
                for k in range(i,j): st[k]='r'
            elif i>0 and j<n and j-i<=1: st[i]='r'
            i=j
        else: i+=1
    # height in the middle and at the sides of every cross-section: a new stretch begins where either changes (a gable becomes a butterfly roof)
    def ms(k):
        p=Q['prof'][k]
        if p is None: return np.nan,np.nan
        c=(Q['e0'][k]+Q['e1'][k])/2; w=max(1.0,(Q['e1'][k]-Q['e0'][k])/2); a=np.abs(p[0]-c)/w; m=a<0.35; e=(a>0.7)&(a<1.4); md=np.median(p[1]); return (np.median(p[1][m]) if m.any() else md),(np.median(p[1][e]) if e.any() else md)
    MS=np.array([ms(k) for k in range(n)]).reshape(-1,2); out=[]; i=0
    def differs(k,ref): r=np.nanmedian(np.array(ref[-4:]),0) if len(ref) else np.array([np.nan,np.nan]); d=np.abs(MS[k]-r); return bool(np.isfinite(d).all() and d.max()>0.42)
    while i<n:
        if st[i] not in 'Rr': i+=1; continue
        j=i; ref=[MS[i]] if np.isfinite(MS[i]).all() else []
        while j+1<n and st[j+1] in 'Rr':
            if ref and differs(j+1,ref):
                k=j+2
                while k<n and st[k]=='r': k+=1
                if k>=n or st[k]!='R' or differs(k,ref): break      # one odd cross-section alone does not end a stretch
            elif np.isfinite(MS[j+1]).all(): ref.append(MS[j+1])
            j+=1
        ks=[k for k in range(i,j+1) if Q['prof'][k] is not None]
        if ks:
            # positions relative to the platform: near half counted from the near edge, far half from the far edge
            A=collections.defaultdict(list)
            for k in ks:
                e0,e1=Q['e0'][k],Q['e1'][k]; mid=(e0+e1)/2
                for u,h in zip(*Q['prof'][k]): A[('a',round((u-e0)/UB)) if u<mid else ('b',round((u-e1)/UB))].append(h)
            need=max(1,0.3*len(ks)); w=float(np.median([Q['e1'][k]-Q['e0'][k] for k in ks])); a=sorted((q*UB,float(np.median(v))) for (s,q),v in A.items() if s=='a' and len(v)>=need and q*UB<=w/2+0.1); b=sorted((q*UB+w,float(np.median(v))) for (s,q),v in A.items() if s=='b' and len(v)>=need and q*UB>=-w/2-0.1); L=a+b
            if len(L)>=3:
                x=np.array([q[0] for q in L]); y=np.array([q[1] for q in L]); y=np.array([np.median(y[max(0,k-1):k+2]) if 0<k<len(y)-1 else y[k] for k in range(len(y))]); K=simplify(x,y,0.12); K=K if len(K)<=7 else simplify(x,y,0.25); out.append(dict(a=i,b=j+1,w=w,pts=[(round(float(x[k]),2),round(float(y[k]),2)) for k in K],n=len(ks),h=float(np.median(y))))
        i=j+1
    # a single cross-section says little: it joins the stretch beside it, or goes
    k=0
    while k<len(out):
        r=out[k]
        if r['n']>1: k+=1; continue
        if k and out[k-1]['b']==r['a']: out[k-1]['b']=r['b']
        elif k+1<len(out) and out[k+1]['a']==r['b']: out[k+1]['a']=r['a']
        else:
            for q in range(r['a'],r['b']): st[q]='?'
        out.pop(k)
    return out,''.join(st)
if __name__=='__main__':
    P,T=pickle.load(open(ME+'work/st2d.pkl','rb')); st2.TRK=Tr(T); ok=[p for p in P if 'S' in p]; ids=[int(a) for a in sys.argv[1:]]; import time; t0=time.time()
    ok.sort(key=lambda p:(round(p['g'].bounds[0]/800),p['g'].bounds[1])); n=0
    for p in ok:
        if ids and p['id'] not in ids: continue
        F=frame(p); Q=roofs(F); R,s=stretches(Q) if Q['n'] else ([], ''); p['roof']=R; p['st']=s; p['Q']={k:Q.get(k) for k in('v0','v1','n','dh','nh','back','backn','top','e0','e1')}; n+=1
        if ids: print(p['id'],p['k'].get('ref'),''.join(Q['st']),s,'level check',Q['dh'],Q['nh']); [print('   ',r) for r in R]; b=Q['back']; print('   back',np.round(b,1).tolist()[:40],Q['backn'].astype(int).tolist()[:40])
        if n%100==0: print(n,round(time.time()-t0),'s',flush=True)
    if not ids:
        pickle.dump((P,T),open(ME+'work/st4.pkl','wb')); s=collections.Counter(c for p in ok for c in p['st']); print('stations of 4 m by state',s); d=np.array([p['Q']['dh'] for p in ok if p['Q'].get('dh') is not None]); print('height check: platforms',len(d),'median',np.median(d).round(3),'p5 p25 p75 p95',np.percentile(d,[5,25,75,95]).round(2)); print('with roof',sum(bool(p['roof']) for p in ok),'stretches',sum(len(p['roof']) for p in ok),'length km',round(sum((r['b']-r['a'])*VB for p in ok for r in p['roof'])/1000,1))
