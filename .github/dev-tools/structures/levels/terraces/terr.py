# terr.py tile …: flat laser surface > 2.5 m above the ground, no house, no deck of the game: regions (1 line each) -> ../terr/<tile>.npz + stdout json
import sys,json
s=open('/tmp/claude-0/s/543019230490/scratchpad/c-rf/acc.py').read().split("tot={}")[0]
exec(compile(s,'t','exec'))
from scipy import ndimage as nd
D='/tmp/claude-0/s/543019230490/scratchpad/sfl/'
os.makedirs(D+'terr',exist_ok=True)
for q in sys.argv[1:]:
    if not os.path.exists(D+'rast/'+q+'.json'):continue
    J=json.load(open(D+'rast/'+q+'.json'));nx,nz,st=J['nx'],J['nz'],J['st'];b=open(D+'rast/'+q+'.bin','rb').read();m=np.frombuffer(b[:nx*nz],'u1').reshape(nz,nx);g=np.frombuffer(b[nx*nz:],'f4').reshape(nz,nx)
    af=np.array(J['af']);E,N=T.transform(af[:,0],af[:,1]);A=np.linalg.lstsq(np.c_[E-E[0],N-N[0],np.ones(5)],af[:,2:],rcond=None)[0]
    lo=np.full(nx*nz,np.inf);n=np.zeros(nx*nz);acc=[];names=set()
    for e in np.arange(E.min()-1,E.max()+401,200):
        for f in np.arange(N.min()-1,N.max()+301,150):names.add(name(e,f))
    I=[];H=[]
    for k in names:
        s_=sheet(k)
        if s_ is None:continue
        P=s_[0];W=np.c_[P[:,0]-E[0],P[:,1]-N[0],np.ones(len(P))]@A;i=np.floor((W[:,0]-J['x0'])/st).astype(int);j=np.floor((W[:,1]-J['z0'])/st).astype(int);o=(i>=0)&(j>=0)&(i<nx)&(j<nz);I.append((j*nx+i)[o].astype('i4'));H.append(P[o,2].astype('f4'));cache.clear()
    if not I:continue
    I=np.concatenate(I);H=np.concatenate(H);o=np.lexsort((H,I));I=I[o];H=H[o];u,f,c=np.unique(I,return_index=True,return_counts=True)
    p5=np.full(nx*nz,np.nan,'f4');p9=p5.copy();md=p5.copy();cn=np.zeros(nx*nz,'i4')
    p5[u]=H[f+(c*.05).astype(int)];p9[u]=H[f+(c*.85).astype(int)];md[u]=H[f+c//2];cn[u]=c
    p5,p9,md,cn=[a.reshape(nz,nx) for a in(p5,p9,md,cn)]
    ok=(cn>=5)&(p9-p5<.35)&(p5-g>2.5)&(m&3==0)
    # neighbours at nearly the same height
    L=np.zeros_like(ok)
    for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
        r=np.roll(md,sh,ax);L=L|0
    core=ok.copy()
    lab,k=nd.label(ok)
    # split by height: join only where the step is < .35
    par=np.arange(nx*nz)
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    id_=np.arange(nx*nz).reshape(nz,nx);h1=ok[:,1:]&ok[:,:-1]&(abs(md[:,1:]-md[:,:-1])<.35);v1=ok[1:]&ok[:-1]&(abs(md[1:]-md[:-1])<.35)
    a=np.r_[id_[:,1:][h1],id_[1:][v1]];b_=np.r_[id_[:,:-1][h1],id_[:-1][v1]]
    nc,lb=connected_components(sp.coo_matrix((np.ones(len(a)),(a,b_)),shape=(nx*nz,)*2),directed=False);lb=np.where(ok.ravel(),lb,-1);sz=np.bincount(lb[lb>=0],minlength=nc);out=[]
    keep=np.zeros((nz,nx),'i4')
    for w in np.nonzero(sz*st*st>=100)[0]:
        z,x=np.nonzero(lb.reshape(nz,nx)==w);er=nd.binary_erosion((lb.reshape(nz,nx)==w)[max(0,z.min()-1):z.max()+2,max(0,x.min()-1):x.max()+2]).sum()*st*st
        if er<24:continue
        hh=md[z,x];pad=lb.reshape(nz,nx)[max(0,z.min()-2):z.max()+3,max(0,x.min()-2):x.max()+3]==w;M=m[max(0,z.min()-2):z.max()+3,max(0,x.min()-2):x.max()+3];rim=nd.binary_dilation(pad,iterations=1)&~pad
        out.append(dict(t=q,id=len(out)+1,x=round(J['x0']+(np.median(x)+.5)*st,1),z=round(J['z0']+(np.median(z)+.5)*st,1),m2=int(sz[w]*st*st),core=int(er),lo=round(float(hh.min()),1),hi=round(float(hh.max()),1),up=round(float(np.median(hh-g[z,x])),1),path=int((m[z,x]&4>0).sum()*4),street=int((m[z,x]&16>0).sum()*4),rail=int((m[z,x]&8>0).sum()*4),rdeck=int((M[rim]&2>0).sum()),rhouse=int((M[rim]&1>0).sum()),rim=int(rim.sum()),bx=[int(J['x0']+x.min()*st),int(J['z0']+z.min()*st),int(J['x0']+x.max()*st+st),int(J['z0']+z.max()*st+st)]));keep[z,x]=len(out)
    np.savez_compressed(D+'terr/'+q+'.npz',keep=keep.astype('i2'),md=md)
    for o in out:print(json.dumps(o))
    sys.stdout.flush()
