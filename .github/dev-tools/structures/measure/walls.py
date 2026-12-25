# wall lines from a ground grid: ridge pixels of the gradient -> profile across -> foot / top -> linked polylines
import numpy as np, math
from scipy import ndimage as ndi
def fill(h):
    if np.isfinite(h).all(): return h
    m=~np.isfinite(h); i=ndi.distance_transform_edt(m,return_distances=False,return_indices=True); return h[tuple(i)]
def edges(h,res=0.5,gmin=0.35,hmin=0.6,med=3):
    """h: heights (row 0 = north). returns dict of arrays per edge point: r,c (float, pixel centres), nr,nc (unit vector uphill), foot, top, w, d15, d10, s1, s2"""
    h=fill(h).astype(np.float64); hs=ndi.median_filter(h,size=med) if med>1 else h
    k=1/(2*res); gr=ndi.correlate1d(hs,[-k,0,k],axis=0,mode='nearest'); gc=ndi.correlate1d(hs,[-k,0,k],axis=1,mode='nearest')
    sm=[0.25,0.5,0.25]; gr=ndi.correlate1d(gr,sm,axis=1,mode='nearest'); gc=ndi.correlate1d(gc,sm,axis=0,mode='nearest'); g=np.hypot(gr,gc)
    gs=ndi.gaussian_filter(g,0.6/res*0.5) if res<0.8 else g
    R,C=np.nonzero(gs>gmin); 
    if not len(R): return None
    gg=np.maximum(g[R,C],1e-6); nr=gr[R,C]/gg; nc=gc[R,C]/gg; s=0.5/res if res<0.8 else 1.0
    def at(a,r,c): return ndi.map_coordinates(a,[r,c],order=1,mode='nearest')
    v=gs[R,C]; f1=at(gs,R+nr*s*1.0,C+nc*s*1.0); f2=at(gs,R-nr*s*1.0,C-nc*s*1.0)
    ok=(v>=f1)&(v>=f2)&((v>f1)|(v>f2)); R=R[ok]; C=C[ok]; nr=nr[ok]; nc=nc[ok]
    if not len(R): return None
    dt=0.25; nt=20; t=np.arange(-nt,nt+1)*dt; P=at(hs,R[:,None]+nr[:,None]*t[None]/res,C[:,None]+nc[:,None]*t[None]/res)   # along the uphill normal, +-5 m
    n=len(R); d2=(P[:,2:]-P[:,:-2])/(2*dt)                    # slope over 0.5 m centred at i+1
    # steepest 0.5 m near the centre (within 0.75 m)
    mid=nt-1; loc=d2[:,mid-3:mid+4]; pk=loc.max(1); i0=mid-3+loc.argmax(1)+1       # index into P of the steepest place
    thr=np.maximum(0.3,0.3*pk); a=i0.copy(); b=i0.copy(); ar=np.arange(n)
    ga=np.ones(n,bool); gb=np.ones(n,bool)
    for q in range(12):
        ja=a-1; ga&=(ja>=1)&(d2[ar,np.clip(ja-1,0,d2.shape[1]-1)]>=thr); a=np.where(ga,ja,a)
        jb=b+1; gb&=(jb<=2*nt-1)&(d2[ar,np.clip(jb-1,0,d2.shape[1]-1)]>=thr); b=np.where(gb,jb,b)
    a=np.maximum(a-1,0); b=np.minimum(b+1,2*nt)              # a half window further: where the slope has ended
    foot=P[ar,a]; top=P[ar,b]; w=(b-a)*dt; H=top-foot
    m6=6; m4=4
    def win(m):
        D=P[:,m:]-P[:,:-m]; idx=np.arange(D.shape[1])[None]; good=(idx>=(np.minimum(a,i0-m))[:,None])&(idx<=np.maximum(b-m,i0)[:,None]); return np.where(good,D,-1e9).max(1)
    d15=win(m6); d10=win(m4)
    sa=np.maximum(a-6,0); s1=(foot-P[ar,sa])/np.maximum((a-sa)*dt,dt); sb=np.minimum(b+6,2*nt); s2=(P[ar,sb]-top)/np.maximum((sb-b)*dt,dt)
    side=np.clip((np.maximum(s1,0)+np.maximum(s2,0))/2,0,None)
    ok=(d15>=hmin)&(H>=hmin)&(H-side*w>=0.75*hmin)&(pk>=0.6)
    cen=(t[a]+t[b])/2
    o=dict(r=R+nr*cen/res,c=C+nc*cen/res,pr=R,pc=C,nr=nr,nc=nc,foot=foot,top=top,w=w,d15=d15,d10=d10,s1=s1,s2=s2,pk=pk)
    return {k:x[ok] for k,x in o.items()}
def link(e,res=0.5,minlen=3.0,maxturn=42):
    """edge points -> chains (index lists in order, high side to the LEFT of the direction seen from above)"""
    n=len(e['r']); 
    if not n: return []
    from collections import defaultdict
    grid=defaultdict(list); r=e['r']; c=e['c']; nr=e['nr']; nc=e['nc']; top=e['top']; foot=e['foot']
    cs=2.0 if res<0.8 else 1.5
    ci=(r//cs).astype(int); cj=(c//cs).astype(int)
    for i in range(n): grid[(ci[i],cj[i])].append(i)
    used=np.zeros(n,bool); order=np.argsort(-e['d15']); cosm=math.cos(math.radians(maxturn)); reach=2.9 if res<0.8 else 2.3; chains=[]
    # direction of travel with the high side on the left: image coordinates r down, c right; left of (dr,dc) is (-dc, dr) -> want = (nr,nc) => dr=nc, dc=-nr
    tr=nc; tc=-nr
    R=r.tolist(); C=c.tolist(); TR=tr.tolist(); TC=tc.tolist(); FT=foot.tolist(); TP=top.tolist()
    def walk(i,sg):
        out=[]; cur=i
        while True:
            a=int(R[cur]//cs); b=int(C[cur]//cs); best=-1; bc=1e9; dr0=TR[cur]*sg; dc0=TC[cur]*sg; kill=[]
            k=int(math.ceil(reach/cs))
            for x in range(a-k,a+k+1):
                for y in range(b-k,b+k+1):
                    for j in grid.get((x,y),()):
                        if used[j]: continue
                        dr=R[j]-R[cur]; dc=C[j]-C[cur]; al=dr*dr0+dc*dc0; ac=abs(dr*dc0-dc*dr0)
                        if TR[j]*TR[cur]+TC[j]*TC[cur]<cosm: continue
                        if al<=0.35:
                            if al>-0.8 and ac<1.6: kill.append(j)
                            continue
                        if al>reach or ac>0.9*al+0.25: continue
                        hh=min(TP[j],TP[cur])-max(FT[j],FT[cur])            # the two steps share some height
                        if hh<0.25*min(TP[j]-FT[j],TP[cur]-FT[cur]): continue
                        cost=al+1.6*ac
                        if cost<bc: bc=cost; best=j
            for j in kill: used[j]=True
            if best<0: return out
            used[best]=True; out.append(best); cur=best
    for i in order.tolist():
        if used[i]: continue
        used[i]=True; f=walk(i,1); b=walk(i,-1); ch=b[::-1]+[i]+f
        L=sum(math.hypot(R[ch[k+1]]-R[ch[k]],C[ch[k+1]]-C[ch[k]]) for k in range(len(ch)-1))*res
        if L>=minlen: chains.append(ch)
    return chains
def dp(pts,tol):
    n=len(pts); keep=np.zeros(n,bool); keep[0]=keep[-1]=True; st=[(0,n-1)]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        p=pts[a+1:b]-pts[a]; d=pts[b]-pts[a]; L=math.hypot(*d[:2]); q=abs(p[:,0]*d[1]-p[:,1]*d[0])/L if L>1e-6 else np.hypot(p[:,0],p[:,1])
        k=int(q.argmax())
        if q[k]>tol: keep[a+1+k]=True; st.append((a,a+1+k)); st.append((a+1+k,b))
    return np.nonzero(keep)[0]
def lines(e,chains,res=0.5,tol=0.35,htol=0.25):
    """chains -> list of dict(rc=[[r,c]..], foot, top, H, w, len, d10)"""
    out=[]
    for ch in chains:
        rc=np.column_stack([e['r'][ch],e['c'][ch]]); k=len(ch)
        z=lambda a,m=5: ndi.median_filter(a,size=min(m,k|1),mode='nearest') if k>=3 else a
        ft=z(e['foot'][ch],7); tp=z(e['top'][ch],7); 
        if k>=5: rc=np.column_stack([ndi.uniform_filter1d(rc[:,0],3,mode='nearest'),ndi.uniform_filter1d(rc[:,1],3,mode='nearest')]) 
        s=np.r_[0,np.cumsum(np.hypot(*np.diff(rc,axis=0).T))]*res
        ix=set(dp(rc*res,tol).tolist())
        for y in(ft,tp): ix|=set(dp(np.column_stack([s,y]),htol).tolist())
        ix=np.array(sorted(ix)); out.append(dict(rc=rc[ix],foot=ft[ix],top=tp[ix],H=float(np.median(tp-ft)),w=float(np.median(e['w'][ch])),len=float(s[-1]),d10=float(np.median(e['d10'][ch])),d15=float(np.median(e['d15'][ch])),raw=rc,rf=ft,rt=tp,s=s))
    return out
def extract(h,res=0.5,**kw):
    e=edges(h,res,**{k:v for k,v in kw.items() if k in('gmin','hmin','med')})
    if e is None or not len(e['r']): return [],e
    ch=link(e,res,**{k:v for k,v in kw.items() if k in('minlen','maxturn')}); return lines(e,ch,res),e
