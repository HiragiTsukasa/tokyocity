# places inside Tokyo, on land, for which the 0.5 m ground grid of the survey has no data (closed areas left out by the publisher): there are no walls there -> list with middle and size
#   nice -n 15 $PY -I -B tools/gaps.py [smallest area in m2, default 3000]
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys,os,json,math
sys.path.insert(0,HERE); sys.path.insert(1,(ST+'/st-viaducts/scripts')); from grids import read,ME2
from lib import *; import tokyo; from scipy import ndimage as ndi
G=ME2+'/work/grid/'; B=16; S_=B/2; MIN=float(sys.argv[1]) if len(sys.argv)>1 else 3000; D={}
for i,f in enumerate(sorted(os.listdir(G))):
    if not f.endswith('.g'): continue
    h,a=read(G+f); ok=a!=-32768; E0,N1=h['E0'],h['N1']; c0=int((math.ceil(E0/S_)*S_-E0)*2); r0=int((N1-math.floor(N1/S_)*S_)*2); H=(ok.shape[0]-r0)//B; W=(ok.shape[1]-c0)//B; q=ok[r0:r0+H*B,c0:c0+W*B].reshape(H,B,W,B).mean((1,3))
    e=int((E0*2+c0)/B); n=int((N1*2-r0)/B); D[f[:-2]]=(e,n,q.astype(np.float32))
e0=min(v[0] for v in D.values()); n1=max(v[1] for v in D.values()); e1=max(v[0]+v[2].shape[1] for v in D.values()); n0=min(v[1]-v[2].shape[0] for v in D.values()); M=np.full((n1-n0,e1-e0),-1,np.float32)
for e,n,q in D.values(): r=n1-n; c=e-e0; s=M[r:r+q.shape[0],c:c+q.shape[1]]; np.maximum(s,q,out=s)
no=(M>=0)&(M<0.5); no=ndi.binary_opening(no,iterations=1); L,k=ndi.label(no); out=[]; idx=ndi.find_objects(L)
for j,s in enumerate(idx):
    m=L[s]==j+1; A=m.sum()*S_*S_
    if A<MIN: continue
    r,c=np.nonzero(m); E=(e0+s[1].start+c+0.5)*S_; N=(n1-s[0].start-r-0.5)*S_; pick=np.linspace(0,len(E)-1,min(200,len(E))).astype(int); ins=tokyo.inside(E[pick],N[pick]); ins=np.asarray(ins[0] if isinstance(ins,tuple) else ins,bool).mean(); g=np.pad(m,1); rim=ndi.binary_dilation(g)&~g; rr,cc=np.nonzero(rim); rr=rr-1+s[0].start; cc=cc-1+s[1].start; k2=(rr>=0)&(cc>=0)&(rr<M.shape[0])&(cc<M.shape[1]); edge=float((M[rr[k2],cc[k2]]<0).mean()) if k2.any() else 1.0; lon,lat=p2ll(float(np.median(E)),float(np.median(N))); out.append((A,round(float(lon),5),round(float(lat),5),round(float(ins),2),round(edge,2)))
out.sort(reverse=True); print('pieces without data over',MIN,'m2:',len(out),'| those with 90 % inside Tokyo and closed:'); 
for a in out:
    if a[3]>0.9: print('%.1f ha at %.5f,%.5f inside %.2f open rim %.2f'%(a[0]/1e4,*a[1:]))
