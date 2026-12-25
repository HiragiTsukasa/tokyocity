# stations, step 2c: stops of open tracks where the map has no platform: side, length and width from the scan, otherwise what is usual on the line -> work/st2c.pkl
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *; import re
P,T=pickle.load(open(ME+'work/st2b.pkl','rb')); st2.TRK=Tr(T); STOPS=json.load(open((ST+'/st-viaducts/stops.json'))); VERB='-v' in sys.argv
# usual platform lengths (m) by line: general knowledge of the trains that run there (cars x length + a little), an assumption
USUAL=[('大井町',106),('東横',168),('目黒線',170),('南北線',170),('池上',60),('多摩川線',60 if False else 60),('国分寺線',128),('多摩湖線',86),('拝島線',212),('西武新宿線',212),('井の頭',108),('動物園線',170),('競馬場線',212),('高尾線',212),('相模原線',212),('京王線',212),('八高線',86),('五日市線',128),('青梅',128),('京成本線',152),('京浜急行',125),('多摩都市モノレール',62),('舎人',52),('荒川線',18),('つくば',168),('京葉線',208),('横浜線',172),('武蔵野線',172),('浅草線',152),('都営地下鉄新宿線',212),('山手線',228),('西武多摩川線',86)]
def usual(n,x):
    if '青梅' in n and x<-46500: return 86
    if '多摩川線' in n and '西武' in n: return 86
    for k,v in USUAL:
        if k in n: return v
    return 125
byid=collections.defaultdict(list)
for i,t in enumerate(T): byid[t['id']].append(i)
srv=collections.defaultdict(list)
for p in P:
    for a in p.get('S',[]): srv[a['t']].append((a['lo'],a['hi']))
miss=[]
for s in STOPS:
    if s['type']=='tunnel' or s['station']=='?': continue
    x=(s['lon']-LON0)*MX; z=-(s['lat']-LAT0)*MZ; f=False; best=None
    for i in byid.get(s['chain'],[]):
        t=T[i]; d=np.hypot(t['X']-x,t['Z']-z); k=int(d.argmin())
        if d[k]<6:
            if best is None or d[k]<best[2]: best=(i,k,float(d[k]))
            if any(lo-15<=k<=hi+15 for lo,hi in srv[i]): f=True
    if not f and best and T[best[0]]['v'] not in('yard','crossover'): miss.append(dict(s,ti=best[0],k=best[1],x=x,z=z))
# stations the list of stops lacks because no scan reaches their tracks: stop positions of the raw map
EXTRA=[('鳩ノ巣',139.1287,35.81514),('鳩ノ巣',139.12871,35.81512),('川井',139.16403,35.8137)]
used_=set()
for nm,lo_,la_ in EXTRA:
    x=(lo_-LON0)*MX; z=-(la_-LAT0)*MZ; b=None
    for i,t in enumerate(T):
        if t['id']>=0 or i in used_: continue
        d=np.hypot(t['X']-x,t['Z']-z); k=int(d.argmin())
        if d[k]<6 and (b is None or d[k]<b[2]): b=(i,k,float(d[k]))
    if b is None: print('no track for',nm); continue
    used_.add(b[0]); miss.append(dict(station=nm,line='JR青梅線',track=None,chain=T[b[0]]['id'],type='ground',y=float(T[b[0]]['Y'][b[1]]),ti=b[0],k=b[1],x=x,z=z)); print('extra stop',nm,T[b[0]]['n'],'bed',round(float(T[b[0]]['Y'][b[1]]),2))
def evidence(t,k,half,oth):
    lo=max(0,k-half//2-6); hi=min(len(t['X'])-1,k+half//2+6); X=t['X'][lo:hi+1]; Z=t['Z'][lo:hi+1]; q=points((X.min()-9,Z.min()-9,X.max()+9,Z.max()+9)); kd=kindof(t); y=t['Y']+H0[kd]; res={}
    if len(q)<50: return None
    f,sd,d,ov=foot(t,q[:,0],q[:,1],lo,hi); m=~ov&(d<9); v=(f[m]-k)*2; u=sd[m]; r=q[m,2]-np.interp(f[m],np.arange(len(y)),y); n=int(2*half/4); b=np.floor((v+half)/4).astype(int); any_=np.bincount(b[(b>=0)&(b<n)],minlength=n)
    for s in (1,-1):
        us=u*s; pl=np.zeros(n); rf=np.zeros(n); rh=np.full(n,np.nan); bk=np.full(n,np.nan)
        for j in range(n):
            w=(b==j)&(us>1.35)&(us<5.5); a=w&(np.abs(r)<0.2); pl[j]=len(np.unique(np.floor(us[a]/0.4))); c=w&(us>1.8)&(r>2.4)&(r<6.5); rf[j]=c.sum(); rh[j]=np.median(r[c]) if c.sum()>5 else np.nan
        res[s]=(pl,rf,rh)
    return res,any_
def runs(m,k0,gap): # the run of true bins around bin k0, gaps up to gap bins closed
    idx=np.nonzero(m)[0]
    if not len(idx): return None
    a=int(idx[np.argmin(abs(idx-k0))]); 
    if abs(a-k0)>6: return None
    lo=hi=a
    while True:
        c=idx[(idx<lo)&(idx>=lo-gap-1)]
        if not len(c): break
        lo=int(c.min())
    while True:
        c=idx[(idx>hi)&(idx<=hi+gap+1)]
        if not len(c): break
        hi=int(c.max())
    return lo,hi
out=[]; stat=collections.Counter(); done=set()
for q in miss:
    t=T[q['ti']]; L=usual(t['n'],q['x']); half=int(max(60,L*0.5+44)//4*4); k=q['k']; kd=kindof(t)
    # neighbouring tracks at the same height, on either side
    nb={1:None,-1:None}; i0=slice(max(0,k-3),k+4)
    for j in np.unique(st2.TRK.own[st2.TRK.K.query_ball_point((t['X'][k],t['Z'][k]),24)]):
        if j==q['ti']: continue
        o=T[j]; f,sd,d,ov=foot(o,np.array([t['X'][k]]),np.array([t['Z'][k]])); 
        if ov[0] or abs(float(at(o,'Y',f)[0])-t['Y'][k])>1.2 or (d[0]>16 and o['n']!=t['n']): continue
        fx=float(at(o,'X',f)[0]); fz=float(at(o,'Z',f)[0]); u=(fx-t['X'][k])*t['uz'][k]-(fz-t['Z'][k])*t['ux'][k]; s=1 if u>0 else -1
        if abs(u)>2 and (nb[s] is None or abs(u)<nb[s][0]): nb[s]=(abs(u),int(j))
    E=evidence(t,k,half,None); side=[]; n=int(2*half/4); k0=n//2; info=''
    for s in (1,-1):
        room=nb[s][0] if nb[s] else 99; same=bool(nb[s]) and T[nb[s][1]]['n']==t['n'] and nb[s][0]<24
        if room<5.6: continue                                             # no room for a platform between the two tracks
        if E is None: side.append((s,0,None,same,0)); continue
        pl,rf,rh=E[0][s]; m=(pl>=3)|((rf>=8)&(np.abs(rh-np.nanmedian(rh) if np.isfinite(rh).any() else rh)<1.6)); r=runs(m,k0,4); share=float(m[max(0,k0-int(L/8)):k0+int(L/8)].mean()); side.append((s,share,r,same,int((pl>=3).sum()))); info+=f" side {s}: share {share:.2f} run {None if r is None else (r[1]-r[0]+1)*4} pl {int((pl>=3).sum())} rf {int((rf>=8).sum())}"
    use=[a for a in side if a[1]>=0.25]; mid=[a for a in side if a[3] and nb[a[0]][0]>=6.4]
    if mid: how='scan' if mid[0][1]>=0.25 else 'line'; use=[mid[0]]        # room between the two tracks of one line: an island
    elif not use and side: # no evidence: between two tracks with room, or on the outer side
        isl=[a for a in side if nb[a[0]] and nb[a[0]][0]<13]; use=[isl[0]] if isl else [max(side,key=lambda a:a[1])]; how='line'
    else: how='scan'
    if len(use)==2 and max(a[4] for a in use)>=8 and min(a[4] for a in use)<=1: use=[max(use,key=lambda a:a[4])]   # only one side shows a floor at platform height
    if len(use)==2 and not (L<30):
        a,b=sorted(use,key=lambda a:-a[1]); isl=[c for c in use if nb[c[0]] and nb[c[0]][0]<13]
        if b[1]<0.6*a[1] or isl: use=[isl[0]] if isl and isl[0][1]>0.5*a[1] else [a]
    if VERB: print(q['station'],t['n'],'L',L,'room',{s:None if v is None else round(v[0],1) for s,v in nb.items()},how,'use',[a[0] for a in use],info)
    for s,share,r,_,_ in use:
        v0,v1=-L/2,L/2
        if r is not None:
            a,b=r[0]*4-half,(r[1]+1)*4-half; l=b-a
            if 0.7*L<=l<=1.25*L: v0,v1=a,b; how2='scan'
            elif l>1.25*L and l<1.7*L: c=(a+b)/2; v0,v1=c-L/2,c+L/2; how2='scan+line'
            else: how2='scan+line'
        else: how2=how
        lo=int(np.clip(round(k+v0/2),0,len(t['X'])-1)); hi=int(np.clip(round(k+v1/2),0,len(t['X'])-1)); 
        if hi-lo<4: continue
        out.append(dict(q=q,s=s,lo=lo,hi=hi,how=how2 if how=='scan' else 'line',room=nb[s],kd=kd,share=share)); stat[how2 if how=='scan' else 'line']+=1
# two stops at one island platform make one platform
def width(t,lo,hi,s,kd): # to the edge of the deck or the back wall when st-viaducts knows it, else 3.5 m
    a=(t['l'] if s>0 else t['r'])[lo:hi+1]; a=a[np.isfinite(a)]; e=D0[kd]
    if len(a)>5:
        w=float(np.median(a))-0.3-e
        if 2.0<=w<=8: return w,1
    return {'tram':1.8,'setagaya':2.2,'tamamono':3.2,'agt':3.0}.get(kd,3.5),0
used=set(); new=[]
for i,a in enumerate(out):
    if i in used: continue
    used.add(i); t=T[a['q']['ti']]; S=[dict(t=a['q']['ti'],s=a['s'],n=a['hi']-a['lo']+1,ins=0,d=D0[a['kd']],w=0,y=float(np.median(t['Y'][a['lo']:a['hi']+1])),ty=int(np.bincount(t['t'][a['lo']:a['hi']+1]).argmax()),lo=a['lo'],hi=a['hi'],name=t['n'],v=t['v'],kind=a['kd'])]; mate=None
    if a['room'] and a['room'][0]<24:
        o=T[a['room'][1]]; f,sd,d,ov=foot(o,np.array([t['X'][a['lo']],t['X'][a['hi']]]),np.array([t['Z'][a['lo']],t['Z'][a['hi']]])); l2,h2=sorted([int(round(f[0])),int(round(f[1]))])
        for j,b in enumerate(out):
            if j not in used and b['q']['ti']==a['room'][1] and b['q']['station']==a['q']['station']:
                used.add(j); mate=b
        f_,sd_,_,_=foot(o,np.array([t['X'][a['q']['k']]]),np.array([t['Z'][a['q']['k']]])); S.append(dict(t=a['room'][1],s=1 if sd_[0]>0 else -1,n=h2-l2+1,ins=0,d=D0[a['kd']],w=0,y=float(np.median(o['Y'][l2:h2+1])),ty=int(np.bincount(o['t'][l2:h2+1]).argmax()),lo=l2,hi=h2,name=o['n'],v=o['v'],kind=kindof(o)))
    st=np.arange(a['lo'],a['hi']+1); nx=t['uz'][st]*a['s']; nz=-t['ux'][st]*a['s']; e=D0[a['kd']]; w,meas_=width(t,a['lo'],a['hi'],a['s'],a['kd']); far=np.full(len(st),e+w); fe=np.full(len(st),-1)
    if len(S)>1:
        o=T[S[1]['t']]; X=t['X'][st]; Z=t['Z'][st]; f2,sd2,d2,ov2=foot(o,X,Z); T2=np.abs(sd2); m=(T2>e+2.5)&~ov2; far=np.where(m,T2-D0[S[1]['kind']],far); fe=np.where(m,1,fe)
        if m.mean()<0.5: S=S[:1]
    far=np.maximum(far,e+1.2); A=np.stack([t['X'][st]+nx*e,t['Z'][st]+nz*e],1); B=np.stack([t['X'][st]+nx*far,t['Z'][st]+nz*far],1)[::-1]; Pt=np.concatenate([A,B]); Ed=np.concatenate([np.zeros(len(st),int),fe[::-1]]); g=Polygon(Pt); 
    if not g.is_valid: g=g.buffer(0)
    q=a['q']; new.append(dict(id=-(i+1),rel=False,k={},g=g,S=S,main=0,shape=[dict(P=Pt,E=Ed,Y=heights(Pt,Ed,S),H=[],valid=True)],how='made: '+a['how'],wm=meas_,name=q['station'],ug=False,ward='',L=0))
# made platforms that overlap mapped or other made ones go
ok=[p for p in P if 'S' in p]; tree=shapely.STRtree([p['g'] for p in ok]); keep=[]; names=collections.defaultdict(list)
for p in new:
    if p['how']=='made: line':
        near=[j for j in tree.query(p['g'].buffer(25)) if abs(ok[j]['S'][ok[j]['main']]['y']-p['S'][0]['y'])<3 and ok[j]['g'].distance(p['g'])<25]
        if near: stat['line only, mapped platform beside']+=1; print('dropped',p['name'],p['S'][0]['name'],[ok[j]['k'].get('ref') for j in near]); continue
    if any(ok[j]['g'].intersection(p['g']).area>0.3*min(ok[j]['g'].area or 9e9,p['g'].area) and abs(ok[j]['S'][ok[j]['main']]['y']-p['S'][0]['y'])<2 for j in tree.query(p['g'])): stat['overlaps a mapped one']+=1; continue
    if any(o['g'].intersection(p['g']).area>0.4*min(o['g'].area,p['g'].area) and abs(o['S'][0]['y']-p['S'][0]['y'])<2 for o in keep): stat['twice']+=1; continue
    keep.append(p)
pickle.dump((P+keep,T),open(ME+'work/st2c.pkl','wb')); print('missing stops',len(miss),'made',len(keep),stat, 'stations',len({p['name'] for p in keep})); print(collections.Counter(p['how'] for p in keep),'width from the deck',sum(p['wm'] for p in keep),'island',sum(len(p['S'])>1 for p in keep))
