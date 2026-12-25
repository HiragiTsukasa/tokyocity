# stations, step 3: what the scan shows above and beside the platforms: roof stretches, back walls, height check -> work/st3.pkl
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st2 import *; import st2, os
import part, pipe
PT=VI.replace('scripts','')+'data/pts/'; _c={}
def sheet_pts(nm):
    if nm not in _c:
        if len(_c)>40: _c.pop(next(iter(_c)))
        f=PT+nm+'.npz'
        if not os.path.exists(f): _c[nm]=None
        else:
            z=np.load(f)['p']; E0,N0=part.corner(nm); _c[nm]=(z['x']/100.+E0,z['y']/100.+N0,z['z']/100.,z['f'],z['c'])
    return _c[nm]
def points(b): # scan points in a world box: x, z, y, f, c
    lon=np.array([b[0],b[2],b[0],b[2]])/MX+LON0; lat=LAT0-np.array([b[1],b[1],b[3],b[3]])/MZ; E,N=pl.to_plane(lon,lat); A=np.stack([E,N,np.ones(4)],1); X=np.array([b[0],b[2],b[0],b[2]]); Z=np.array([b[1],b[1],b[3],b[3]]); cx=np.linalg.lstsq(A,X,rcond=None)[0]; cz=np.linalg.lstsq(A,Z,rcond=None)[0]; out=[]
    g=np.meshgrid(np.arange(E.min(),E.max()+400,399.),np.arange(N.min(),N.max()+300,299.)); ge=np.minimum(g[0].ravel(),E.max()); gn=np.minimum(g[1].ravel(),N.max())
    for c in {pipe.nm(int(c)) for c in pipe.names(ge,gn)}:
        q=sheet_pts(c)
        if q is None: continue
        e,n,h,f,k=q; m=(e>=E.min())&(e<=E.max())&(n>=N.min())&(n<=N.max())
        if not m.any(): continue
        e=e[m];n=n[m]; x=e*cx[0]+n*cx[1]+cx[2]; z=e*cz[0]+n*cz[1]+cz[2]; w=(x>=b[0])&(x<=b[2])&(z>=b[1])&(z<=b[3]); out.append(np.stack([x[w],z[w],h[m][w],f[m][w],k[m][w]],1))
    return np.concatenate(out) if out else np.zeros((0,5))
def frame(p,mar=7): # points in the frame of the main track: v along (m), u across (+ = towards the platform), r above the platform
    a=p['S'][p['main']]; t=st2.TRK.T[a['t']]; g=shapely.union_all([Polygon(s['P']).buffer(0) for s in p['shape']]); b=g.bounds; q=points((b[0]-mar,b[1]-mar,b[2]+mar,b[3]+mar))
    i=np.arange(max(0,a['lo']-3),min(len(t['X']),a['hi']+4)); o,ins=cross(t,i,g); iv=o[a['s']]; I=np.array([v[0] for v in iv]); e0=np.array([v[1] for v in iv]); e1=np.array([v[2] for v in iv]); y=t['Y']+H0[a['kind']]
    if not len(q): return dict(I=I,e0=e0,e1=e1,v=np.zeros(0),t=t,a=a,y=y)
    f,sd,d,ov=foot(t,q[:,0],q[:,1],a['lo']-6,a['hi']+6); m=~ov&(d<30); q=q[m]; f=f[m]; u=sd[m]*a['s']; return dict(v=f*2,u=u,r=q[:,2]-np.interp(f,np.arange(len(y)),y),f=q[:,3],c=q[:,4],I=I,e0=e0,e1=e1,t=t,a=a,y=y)
if __name__=='__main__' and len(sys.argv)>1:
    from PIL import Image, ImageDraw
    P,T=pickle.load(open(ME+'work/st2.pkl','rb')); st2.TRK=Tr(T); ims=[]
    for w in sys.argv[2:]:
        p=next(p for p in P if p['id']==int(w)); F=frame(p); print(w,p['k'].get('ref'),p['ward'],'points',len(F['v']),[ (a['name'],round(a['d'],1)) for a in p['S']],'width',np.round(np.median(F['e1']-F['e0']),1),'len',len(F['I'])*2)
        L=F['I'][-1]*2-F['I'][0]*2+10; k=4; im=Image.new('RGB',(int(L*k)+20,330),(255,255,255)); d=ImageDraw.Draw(im); v0=F['I'][0]*2-5; m=(F['u']>np.interp(F['v'],F['I']*2,F['e0'])-0.5)&(F['u']<np.interp(F['v'],F['I']*2,F['e1'])+0.5)
        for v,r,f in zip(F['v'][m],F['r'][m],F['f'][m]): d.point(((v-v0)*k,120-r*10),fill=(0,0,0))
        d.line([(0,120),(L*k,120)],fill=(255,0,0)); mid=np.median((F['e0']+F['e1'])/2); U0=mid-14
        for j,(a_,b_) in enumerate([(0.05,0.2),(0.3,0.4),(0.5,0.6),(0.7,0.8),(0.85,0.95)]): # sections
            lo=v0+L*a_; hi=v0+L*b_; m=(F['v']>lo)&(F['v']<hi); ox=10+j*250
            for u,r in zip(F['u'][m],F['r'][m]):
                if 0<=(u-U0)*8<240: d.point((ox+(u-U0)*8,300-r*8),fill=(0,0,160))
            e=np.median(F['e0']); g_=np.median(F['e1']); d.line([(ox+(e-U0)*8,300),(ox+(g_-U0)*8,300)],fill=(255,0,0)); d.line([(ox+(0-U0)*8,300+10),(ox+(0-U0)*8,300+14)],fill=(0,160,0))
        ims.append(im)
    W_=max(i.width for i in ims); O=Image.new('RGB',(W_,sum(i.height+6 for i in ims)),(200,200,200)); y=0
    for i in ims: O.paste(i,(0,y)); y+=i.height+6
    O.save(sys.argv[1]); print(O.size)
