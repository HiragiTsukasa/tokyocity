import sys,json,subprocess,os,numpy as np
from functools import lru_cache
from pyproj import Transformer
F='/tmp/claude-0/s/543019230490/scratchpad/fs/'
T=Transformer.from_crs(4326,6677,always_xy=True)
# world -> E,N: exact through geo.js formula
def _p():
    js="import('/home/user/tokyocity/js/geo.js').then(g=>{const o=[];for(let x=-90000;x<=45000;x+=5000)for(let z=-40000;z<=30000;z+=5000){const q=g.worldToLonLat(x,z);o.push([x,z,q.lon??q[0],q.lat??q[1]])}console.log(JSON.stringify(o))})"
    f=F+'grid.json'
    if not os.path.exists(f):open(f,'w').write(subprocess.check_output(['node','--input-type=module','-e',js],stderr=subprocess.DEVNULL).decode())
    return np.array(json.load(open(f)))
_g=_p()
# lon,lat affine in x,z (equirectangular)
_A=np.linalg.lstsq(np.c_[_g[:,:2],np.ones(len(_g))],_g[:,2:],rcond=None);assert np.abs(np.c_[_g[:,:2],np.ones(len(_g))]@_A[0]-_g[:,2:]).max()<1e-8
def EN(x,z):
    q=np.c_[np.atleast_1d(x),np.atleast_1d(z),np.ones(np.size(x))]@_A[0];return T.transform(q[:,0],q[:,1])
def name(E,N):
    a=int((300000-N)//30000);b=int((E+160000)//40000);y=300000-a*30000-N;x=E+160000-b*40000
    return '09%s%s%d%d%d%d'%(chr(65+a),chr(65+b),y//3000,x//4000,y%3000//300,x%4000//400)
@lru_cache(300)
def sheet(n):
    f=F+'tops/%s.npy'%n
    return np.load(f) if os.path.exists(f) else None
def at(x,z,which=0):
    E,N=EN(x,z);E=np.asarray(E);N=np.asarray(N);ke=np.floor(E/400).astype(int);kn=np.floor(N/300).astype(int);o=np.full(len(E),np.nan)
    for k in set(zip(ke,kn)):
        m=(ke==k[0])&(kn==k[1]);G=sheet(name(k[0]*400+.5,k[1]*300+.5))
        if G is None:continue
        v=G[which][(E[m]-k[0]*400).astype(int),(N[m]-k[1]*300).astype(int)].astype(float);v[v==-9999]=np.nan;o[m]=v/10
    return o
def show(x0,x1,z0,z1,st,which=0):
    for z in np.arange(z0,z1,st):print(int(z),' '.join('%5.1f'%v if v==v else '    .' for v in at(np.arange(x0,x1,st),np.full(len(np.arange(x0,x1,st)),z),which)))
if __name__=='__main__':show(*[float(v) for v in sys.argv[1:6]],which=int(sys.argv[6]) if len(sys.argv)>6 else 0)
