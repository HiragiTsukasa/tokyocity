import sys
s=open('/tmp/claude-0/s/543019230490/scratchpad/c-rf/acc.py').read().split("tot={}")[0]
exec(compile(s,'t','exec'))
A=frame({'x':-6025,'z':-700})
x0,x1,z0,z1,st=-6080,-5970,-880,-530,1.0
# all points into the frame, one map per band
from collections import defaultdict
c=[np.array([x,z,1])@A for x in(x0,x1) for z in(z0,z1)];E=[q[0] for q in c];N=[q[1] for q in c]
Pts=[]
e0=-160000+int((min(E)+160000)//400)*400
for a in np.arange(min(E)//400*400,max(E)+400,400):
    for b in np.arange(min(N)//300*300,max(N)+300,300):
        s_=sheet(name(a+1,b+1))
        if s_ is not None:Pts.append(s_[0])
P=np.concatenate(Pts);Ai=np.linalg.inv(np.c_[A,[0,0,1]]);W=np.c_[P[:,:2],np.ones(len(P))]@Ai
x,z,h=W[:,0],W[:,1],P[:,2];k=(x>x0)&(x<x1)&(z>z0)&(z<z1);x,z,h=x[k],z[k],h[k];print(len(x))
np.savez('../out/ter_pts.npz',x=x,z=z,h=h)
nx,nz=int((x1-x0)/st),int((z1-z0)/st);i=((x-x0)/st).astype(int)+((z-z0)/st).astype(int)*nx;o=np.argsort(i);i=i[o];hh=h[o];u,f=np.unique(i,return_index=True);f=np.r_[f,len(i)]
med=np.full(nx*nz,np.nan);lo=med.copy();sp=med.copy();cnt=np.zeros(nx*nz)
for q in range(len(u)):
    v=hh[f[q]:f[q+1]];med[u[q]]=np.median(v);lo[u[q]]=np.percentile(v,5);sp[u[q]]=np.percentile(v,90)-np.percentile(v,10);cnt[u[q]]=len(v)
np.savez('../out/ter_grid.npz',med=med.reshape(nz,nx),lo=lo.reshape(nz,nx),sp=sp.reshape(nz,nx),cnt=cnt.reshape(nz,nx))
from PIL import Image
m=lo.reshape(nz,nx);im=np.zeros((nz,nx,3),'u1')
import colorsys
def col(v,s):
    if v!=v:return(40,40,40)
    if v<38.5:return(60,60,int(120+20*(v-34)))
    if v>50.5:return(200,200,200)
    r,g,b=colorsys.hsv_to_rgb((v-38.5)/12*.8,1,1 if s<.4 else .6);return(int(r*255),int(g*255),int(b*255))
S_=sp.reshape(nz,nx)
for a in range(nz):
    for b in range(nx):im[a,b]=col(m[a,b],S_[a,b])
Image.fromarray(im).resize((nx*6,nz*6),0).save('../out/ter.png');
for zz in range(-860,-540,10):print(zz,' '.join('%4.1f%s'%(m[zz-z0,xx-x0],' ' if S_[zz-z0,xx-x0]<.4 else '*') for xx in range(-6076,-5972,5)))
