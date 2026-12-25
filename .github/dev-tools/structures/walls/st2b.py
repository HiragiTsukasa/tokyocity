# stations, step 2b: platforms step 2 had no track or no map outline for -> work/st2b.pkl
#  a) outlines drawn 3.6 to 7 m from the track   b) hidden stations: tracks of the raw map with a height by hand (HAND)   c) stops without any mapped platform: made from tracks and scan points
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *
P,T=pickle.load(open(ME+'work/st2.pkl','rb')); st2.TRK=Tr(T); stat=collections.Counter(); byid={p['id']:p for p in P}
def finish(p,S,how,lim=3.4):
    S=nearest_only(p,S); main=max(S,key=lambda a:a['n']-abs(a['d']-1.6)*3); p['S']=S; p['main']=S.index(main); p['how']=how; p.pop('no',None); p['shape']=[]
    if p['g'].geom_type=='LineString':
        t=st2.TRK.T[main['t']]; o,_=cross(t,np.arange(main['lo'],main['hi']+1),p['g']); v=[a for a in o[main['s']] if a[1]<9]; main['iv']=np.array([a[0] for a in v]); main['dv']=np.array([a[1] for a in v]); R=shape_line(p,S,main)
    else: R=shape_poly(p,S,lim)
    for o,e,H in R:
        q=Polygon(o)
        if q.area>=8: p['shape'].append(dict(P=o,E=e,Y=heights(o,e,S),H=[(h,he,heights(h,he,S)) for h,he in H],valid=q.is_valid))
    if not p['shape']: del p['S']; return False
    stat[how]+=1; return True
# ---- a
for p in P:
    if 'S' in p or p['ug']: continue
    C=[a for a in candidates(p,st2.TRK,7.0) if a['ty'] not in(5,0) and a['n']*2>=min(0.25*p['g'].length/2,30)]
    if C:
        y=max(C,key=lambda a:a['n'])['y']; finish(p,[a for a in C if abs(a['y']-y)<1.5],'far outline',max(3.4,max(a['d'] for a in C)+0.6))
# height of the ground along a line (0.5 m grid of the survey where there is one, else the elevation tiles of the game), smoothed: bed of tracks on the ground that no scan reaches
import zlib,struct
_G={}; MA=20037508.342789244; 
def grid_(tx,ty):
    if (tx,ty) in _G: return _G[tx,ty]
    r=None; f=ME+'work/grid/%d_%d.g'%(tx,ty); z=ME+'work/z15/%d_%d.z'%(tx,ty)
    if os.path.exists(f):
        b=open(f,'rb').read(); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); lo=np.frombuffer(zlib.decompress(b[8+n:8+n+h['lo']]),np.uint8).astype(np.uint16); hi=np.frombuffer(zlib.decompress(b[8+n+h['lo']:8+n+h['lo']+h['hi']]),np.uint8).astype(np.uint16); v=(lo|(hi<<8)).reshape(h['h'],h['w']); d=((v>>1).astype(np.int32)^-(v&1).astype(np.int32)).astype(np.int16)
        a=np.cumsum(np.cumsum(d.astype(np.int64),0),1).astype(np.int16).astype(np.float32)          # d = value - left - up + up left
        a[a==-32768]=np.nan; a=a*h['unit']+h['off']; r=('g',a,h)
    elif os.path.exists(z): b=open(z,'rb').read(); i0,j0,w,h=struct.unpack('<4i',b[4:20]); r=('z',np.frombuffer(b,np.float32,w*h,20).reshape(h,w),(i0,j0))
    _G[tx,ty]=r; return r
def bed(X,Z):
    lon=LON0+X/MX; lat=LAT0-Z/MZ; tx=np.floor((lon+180)/360*16384).astype(int); q=np.radians(lat); fy=(1-np.arcsinh(np.tan(q))/np.pi)/2; ty=np.floor(fy*16384).astype(int); Y=np.full(len(X),np.nan)
    for i in range(len(X)):
        g=grid_(int(tx[i]),int(ty[i]))
        if g is None: continue
        if g[0]=='g': h=g[2]; a=(X[i]-h['cx'])/1000; c=(Z[i]-h['cz'])/1000; e=[1,a,c,a*a,a*c,c*c]; u=float(np.dot(h['pc'],e)); v=float(np.dot(h['pr'],e)); u=int(round(u)); v=int(round(v))
        else: u=int(np.floor((lon[i]+180)/360*16384*512-g[2][0])); v=int(np.floor(fy[i]*16384*512-g[2][1]))
        if 0<=v<g[1].shape[0] and 0<=u<g[1].shape[1]: Y[i]=g[1][v,u]
    ok=np.isfinite(Y); 
    if not ok.any(): return Y
    Y=np.interp(np.arange(len(Y)),np.nonzero(ok)[0],Y[ok]); from scipy.ndimage import median_filter,uniform_filter1d; return uniform_filter1d(median_filter(Y,15,mode='nearest'),15,mode='nearest')      # 30 m each
# ---- b   (name, box lon0 lat0 lon1 lat1, filter on the tags of the rail way, height of the bed, platforms, note)
HAND=[('上野',(139.7755,35.7120,139.7795,35.7165),lambda k:k.get('layer')=='-1' and k.get('level')=='0',4.5,[402005797,402005798,116565403],'bed level just north of the platforms, 4.4 to 4.5'),
 ('渋谷',(139.7005,35.6580,139.7045,35.6600),lambda k:'銀座線' in k.get('name','') ,26.8,[759134298],'bed of the 銀座線 just outside its roof'),
 ('渋谷',(139.6965,35.6570,139.7005,35.6595),lambda k:'井の頭' in k.get('name',''),28.3,[1349961222,1349961223],'bed at the mouth of the tunnel near 神泉, taken as level'),
 ('池袋',(139.7085,35.7285,139.7120,35.7320),lambda k:'東上' in k.get('name','') and not (k.get('layer') or '').startswith('-'),32.45,[759422946,759422947],'bed 100 m further out'),
 ('新宿',(139.6985,35.6870,139.7010,35.6915),lambda k:'小田急' in k.get('name','') and not (k.get('layer') or '').startswith('-'),37.95,[481041360,481041361,481041362],'floor of the old platform beside them in the scan (39.2), as the JR platform 15/16'),
 ('モノレール浜松町',(139.7555,35.6545,139.7580,35.6570),lambda k:k.get('railway')=='monorail',20.5,[670546029,670547885],'bed 60 m further out'),
 ('上北台',(139.4140,35.7440,139.4175,35.7470),lambda k:k.get('railway')=='monorail',117.47,[1320340003,1320340004],'bed at the end of the known track'),
 ('武蔵境',(139.5415,35.7005,139.5465,35.7030),lambda k:'多摩川線' in k.get('name','') or (k.get('service')=='siding' and k.get('name') is None and False),67.2,[184097005],'bed 60 m further out'),
 ('奥多摩',(139.0945,35.8080,139.0990,35.8110),lambda k:'青梅線' in k.get('name','') and k.get('tunnel')!='yes',bed,[289134851],'ground under the tracks, no scan'),
 ('白丸',(139.1135,35.8110,139.1160,35.8128),lambda k:'青梅線' in k.get('name','') and k.get('tunnel')!='yes',bed,[369233072],'ground under the tracks, no scan'),
 ('鳩ノ巣',(139.1275,35.8143,139.1300,35.8160),lambda k:'青梅線' in k.get('name','') and k.get('tunnel')!='yes' and k.get('bridge')!='yes',bed,[],'ground under the tracks, no scan'),
 ('古里',(139.1500,35.8155,139.1535,35.8172),lambda k:'青梅線' in k.get('name','') and not k.get('service'),bed,[521190243,521190244],'ground under the tracks (elevation tiles), no scan'),
 ('川井',(139.1630,35.8130,139.1650,35.8145),lambda k:'青梅線' in k.get('name','') and k.get('bridge')!='yes',bed,[],'ground under the tracks, no scan'),
 ('御嶽',(139.1795,35.8005,139.1850,35.8025),lambda k:'青梅線' in k.get('name',''),bed,[664345423],'ground under the tracks, no scan'),
 ('大師前',(139.7805,35.7780,139.7830,35.7800),lambda k:'大師線' in k.get('name',''),8.04,[802294346],'bed at the end of the known track'),
 ('日暮里',(139.7695,35.7275,139.7725,35.7295),lambda k:'舎人' in k.get('name',''),18.7,[777104563],'bed beside it')]
rail=[]
for l in open(ME+'work/osm/rail.ndjson'):
    o=json.loads(l)
    if 'p' in o and o['k'].get('railway') in('rail','subway','monorail','light_rail','tram','narrow_gauge'): rail.append((o['id'],o['k'],np.array(o['p']).reshape(-1,2)))
def pseudo(ways,y,src): # raw map ways, joined end to end, as tracks; y a number or a function of the place
    ends=collections.defaultdict(list); W_=[W(w[2].ravel().tolist()) for w in ways]; used=set(); out=[]
    for i,w in enumerate(W_):
        if i in used: continue
        used.add(i); c=w; go=True
        while go:
            go=False
            for j,v in enumerate(W_):
                if j in used: continue
                for a,rev in ((v,False),(v[::-1],True)):
                    for front in (0,1):
                        e=c[-1] if not front else c[0]; s_=a[0] if not front else a[-1]
                        if np.hypot(*(e-s_))<0.1:
                            q=(c[-1]-c[-2]) if not front else (c[1]-c[0]); r=(a[1]-a[0]) if not front else (a[-1]-a[-2])
                            if (q*r).sum()>0.9*np.hypot(*q)*np.hypot(*r): c=np.concatenate([c,a[1:]]) if not front else np.concatenate([a[:-1],c]); used.add(j); go=True; break
                    if go: break
                if go: break
        s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(c,axis=0).T))]); m=max(2,int(round(s[-1]/2))+1); q=np.linspace(0,s[-1],m); X=np.interp(q,s,c[:,0]); Z=np.interp(q,s,c[:,1]); dx=np.gradient(X); dz=np.gradient(Z); L=np.hypot(dx,dz)+1e-9; Y=np.full(m,float(y)) if not callable(y) else y(X,Z); k=ways[i][1]
        out.append(dict(i=-1,id=-ways[i][0],s0=0,c=k.get('railway') if k.get('railway') in('monorail','tram','light_rail','subway') else 'rail',n=k.get('name',''),v=k.get('service'),X=X,Z=Z,Y=Y,s=q,ux=dx/L,uz=dz/L,t=np.full(m,1),q=np.full(m,0),l=np.full(m,np.nan),r=np.full(m,np.nan),a=np.full(m,np.nan),b=np.full(m,np.nan),src=src))
    return out
for nm,bx,fl,y,ids,note in HAND:
    w=[r for r in rail if fl(r[1]) and ((r[2][:,0]>=bx[0])&(r[2][:,0]<=bx[2])&(r[2][:,1]>=bx[1])&(r[2][:,1]<=bx[3])).any()]; new=pseudo(w,y,'hand'); n0=len(T); T+=new; st2.TRK=Tr(new)
    for i in ids:
        p=byid.get(i)
        if p is None: print('no platform',i); continue
        for k in ('S','levels'): p.pop(k,None)
        C=[a for a in candidates(p,st2.TRK,5.0) if a['n']*2>=min(0.25*p['g'].length/2,30)]; p['ug']=False
        if not C: print(nm,i,'no track',len(new)); continue
        ok=finish(p,C,'hand',4.2); p['hand']=note
        for a in p.get('S',[]): a['t']+=n0
        print(nm,i,p['k'].get('ref'),'tracks',[(a['name'],a['n'],round(a['d'],1)) for a in p.get('S',[])],ok)
st2.TRK=Tr(T)
pickle.dump((P,T),open(ME+'work/st2b.pkl','wb')); print(stat); print('left',[(p['id'],p['ward'],p['k'].get('ref')) for p in P if 'S' not in p and not p['ug']])
