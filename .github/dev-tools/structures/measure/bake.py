# compact wall lines. format "WL1": see write(). used by bake_sample.py and by the all-Tokyo run
import sys; sys.path.insert(0,'SCRATCH/st/st-levels/tools')
import numpy as np, math, gzip, zlib, struct
import walls as W
BAD=[]
def uv(v,o):
    v=int(v)
    while v>127: o.append(v&127|128); v>>=7
    o.append(v)
def sv(v,o): v=int(v); uv((v<<1)^(v>>31) if v<0 else v<<1,o)
def select(L,indist=None,hmin=0.6,lmin=3.0,steep=True,inside=0.6):
    """walls worth shipping: steep, long enough, not under a building. indist(r,c) -> metres to the footprint edge (negative inside)"""
    out=[]
    for l in L:
        if l['len']<lmin or l['H']<hmin or not(np.isfinite(l['rc']).all() and np.isfinite(l['foot']).all() and np.isfinite(l['top']).all()): BAD.append(1) if l['len']>=lmin and l['H']>=hmin else 0; continue
        if steep and not(l['d10']>=0.75*l['H'] or l['d10']>=1.2): continue
        if indist is not None:
            d=indist(l['raw'][:,0],l['raw'][:,1]); q=d<-1.0
            if q.mean()>inside: continue
        out.append(l)
    return out
def write(lines,ox,oz,q=0.25,hq=0.1):
    """lines: [(pts Nx2 world metres, foot N, top N)], the high side to the LEFT of the direction of travel seen from above.
    bytes: 'WL1', uint32 origin tile given by the file name; varint n lines; per line: varint points, then per point zigzag varints: dx, dz (q metres, relative to the previous
    point, the first to the first point of the previous line), dfoot (hq, relative to the previous foot), varint height top-foot (hq)"""
    o=bytearray(b'WL1'); uv(len(lines),o); px=pz=pf=0
    # neighbours close together: order along a coarse z curve
    def key(l): x=int((l[0][0][0]-ox)//62); z=int((l[0][0][1]-oz)//62); return (z//4,x//4,z,x)
    n=0
    for p,f,t in sorted(lines,key=key):
        X=np.round((p[:,0]-ox)/q).astype(int); Z=np.round((p[:,1]-oz)/q).astype(int); F=np.round(f/hq).astype(int); H=np.maximum(1,np.round((t-f)/hq)).astype(int)
        keep=np.r_[True,(np.diff(X)!=0)|(np.diff(Z)!=0)]; X,Z,F,H=X[keep],Z[keep],F[keep],H[keep]
        if len(X)<2: continue
        uv(len(X),o); lx,lz,lf=px,pz,pf; px,pz,pf=int(X[0]),int(Z[0]),int(F[0])
        for i in range(len(X)): sv(int(X[i]-lx),o); sv(int(Z[i]-lz),o); sv(int(F[i]-lf),o); uv(int(H[i]),o); lx,lz,lf=X[i],Z[i],F[i]
        n+=1
    b=bytes(o); return b
def read(b,ox,oz,q=0.25,hq=0.1):
    p=[3]
    def u():
        v=0;s=0
        while True:
            c=b[p[0]]; p[0]+=1; v|=(c&127)<<s
            if c<128: return v
            s+=7
    def z(): v=u(); return (v>>1)^-(v&1)
    n=u(); out=[]; px=pz=pf=0
    while p[0]<len(b):
        k=u(); x,zz,f=px,pz,pf; P=[];F=[];T=[]
        for i in range(k):
            x+=z(); zz+=z(); f+=z(); h=u()
            if i==0: px,pz,pf=x,zz,f
            P.append((ox+x*q,oz+zz*q)); F.append(f*hq); T.append((f+h)*hq)
        out.append((np.array(P),np.array(F),np.array(T)))
    return out
