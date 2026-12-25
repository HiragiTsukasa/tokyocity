# stations, step 2d: the outlines of the map mended -> work/st2d.pkl. The log names every platform that was touched
#  a0) tracks carried on with the level lines     a1) outlines of the map for made platforms (OWN), missing ones (ADD), false ones (FALSE), new ends (MOVE), widths measured (back.py)
#  a) what is no platform (NOT), underground platforms below open tracks (UNDER and by their tags), platforms on the wrong storey (STOREY)     b) one of two outlines at the same place and level goes
#  b2) tracks inside a station building, which the track data lack (INSIDE), the Yamaguchi line, a bed by hand     b3) a track of its storey runs through the outline: cut; the outline keeps away from a track it serves: filled
#  c) the scan shows floor or canopy going on beyond the end of the outline: lengthened along the track, at most to CAP     d) by hand where a structure hides it (LONG); ASMAP stays as it is     e) a made platform at the edge that a lengthened one now reaches goes
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *; import re
P,T=pickle.load(open(ME+'work/st2c.pkl','rb')); st2.TRK=Tr(T); byid={p['id']:p for p in P}; stat=collections.Counter(); VERB='-v' in sys.argv
STOREY={361265686:('つくば',15.5),198948449:('京葉線',23.8),777104556:('京成本線',20.2)}      # line and bed: 北千住 1;2 has the colour of the Tsukuba Express and level 2; 新木場 1;2 is on level 3; 日暮里 2 of Keisei on level 3
# platforms of an underground line that the map does not mark as such; they were given to the open track above
UNDER={1367518977:'荻窪, Marunouchi line',792713332:'南千住, Tsukuba Express',690016724:'雑司が谷, Fukutoshin line, below the tram stop 鬼子母神前'}
# longest platform of the line (m): cars x length + a little; an assumption, only used to stop a lengthening
CAP=[('新幹線',430),('埼京',215),('伊勢崎|国分寺線',172),('東海道|東北本線|常磐|総武本線|山手貨物|品鶴',315),('中央本線',255),('世田谷',36),('荒川線',30),('ゆりかもめ',60),('舎人',56),('多摩都市モノレール',70),('モノレール',120),('亀戸線|大師線',62),('八高',95),('池上',64),('東急多摩川',64),('多摩湖|西武多摩川',92),('国分寺線',130),('井の頭',112),('大井町',150),('三田線|目黒|南北',174),('日比谷',150),('丸ノ内',116),('銀座',110),('京浜急行電鉄空港',152),('京成|北総',156),('横浜線|武蔵野',178),('南武|五日市',134),('つくば',172),('動物園',215)]
def cap(n,x,z=0):
    if '山手貨物' in n and -9500<z<-5600: return 215      # 板橋, 十条: ten cars
    if '西武新宿線' in n and -15500<x<-6600: return 180      # local stops: eight cars
    if '青梅' in n: return 95 if x<-46500 else 250
    for k,v in CAP:
        if re.search(k,n): return v
    return 215
# hidden by a structure: which end (-1 north, +1 south) and the length, as long as the tracks beside it leave room, which is as long as the trains that stop there. An assumption
LONG={60538900:(-1,202,'信濃町: the end under the station building, ten cars'),822874562:(-1,208,'仙川: under a building and beyond it nothing seen; its two tracks keep more than 6 m apart; ten cars'),**{i:(1,210,'柴崎: floor of the platform seen again 60 to 84 m on, nothing seen between; ten cars') for i in(822881134,822881135)},**{i:(1,210,'めじろ台: canopy seen again 84 to 90 m on behind a deck over the tracks; ten cars') for i in(1011355160,1451947376)},
 822892903:(1,212,'百草園: floor seen again 80 to 96 m on, nothing seen between; ten cars, as the platform opposite'),401251699:(1,200,'平山城址公園: as the platform opposite, floor seen for 4 m'),159134928:(-1,166,'下井草: hidden by the station building for 36 m, as the platform opposite; eight cars'),1411349156:(-1,154,'牛浜: the map draws the platform in two pieces with the station building between them'),
 **{i:(-1,124,'鷹の台: canopy going on, then nothing seen; six cars') for i in(1454568168,1454568169)},**{i:(1,154,'日暮里, Keisei line: the arched roof goes on in the scan behind a gap; as long as its trains of 8 cars') for i in(777104555,777104556,777104557)},666311403:(1,308,'北千住 2;3, Joban rapid line: its tracks keep 10.6 to 12 m apart for 310 m and close up behind'),666311402:(1,308,'北千住 1: as platform 2;3 beside it'),402005797:(-1,305,'上野 13: under the viaduct of tracks 1 to 12; as long as its track runs straight = 15 cars'),402005798:(-1,305,'上野 14;15: the same; tracks 14 and 15 keep 12 to 15 m apart for 300 m and close up behind')}
# the 0.5 m ground grid (st-levels) shows the step of the platform beyond the outline: end along the main track, metres. Only few platforms are in that grid
GRID={399609704:(-1,96)}      # 府中競馬正門前: step for 58 m, canopy of the scan for 38 m more: ten cars
ASMAP={1201119430:'九品仏: four cars long, the doors of the fifth car stay shut',701464305:'都立大学: the scan shows the bed beyond both ends, though eight cars need 160 m',701464306:'都立大学',369262923:'東村山: being rebuilt since the scan',967131527:'東村山'}
level=lambda p:float(np.median([a['y'] for a in p['S']])); shp=lambda p:shapely.union_all([Polygon(s['P']).buffer(0) for s in p['shape']])
def finish(p,S,lim=3.4):
    S=nearest_only(p,S); main=max(S,key=lambda a:a['n']-abs(a['d']-1.6)*3); p['S']=S; p['main']=S.index(main); p['shape']=[]
    for o,e,H in shape_poly(p,S,lim):
        q=Polygon(o)
        if q.area>=8: p['shape'].append(dict(P=o,E=e,Y=heights(o,e,S),H=[(h,he,heights(h,he,S)) for h,he in H],valid=q.is_valid))
    return bool(p['shape'])
def lay(k,f):
    try: return int(float(k.get(f)))
    except (TypeError,ValueError): return None
# ---- a0   a track of st-viaducts ends where a building hides its bed; the level lines go on (height assumed there). Beside platforms the track is carried on with their line; height of the known track at the
# other side of the platform, else the shape of the level line, both joined to the end of the known piece
LINES=(ST+'/sd-levels/lines.ndjson'); again=set()
def carry_on():
    ch=collections.defaultdict(list); want={t['id'] for t in T}; MORE=collections.defaultdict(list); MNAME={}
    for l in open(LINES):
        if '"chain"' not in l: continue
        o=json.loads(l)
        if o['class'] not in('rail','tram','monorail','light_rail') or o.get('chain') is None: continue
        q=np.array(o['p'],float)
        if o['chain'] in want: ch[o['chain']].append((o['s0'],q))
        elif o['class']=='rail': MORE[o['chain']].append((o['s0'],q)); MNAME[o['chain']]=o.get('name') or MNAME.get(o['chain'],'')
    G=[p['g'] for p in P if 'S' in p]; ids=[p['id'] for p in P if 'S' in p]; tree=shapely.STRtree(G); K=st2.TRK; by=collections.defaultdict(list); T0=[(t['Y'],t['ux'],t['uz']) for t in T]
    for k,t in enumerate(T): by[t['id']].append(k)
    for c,ks in by.items():
        if c not in ch: continue
        S_,X_,Z_,Y_=[],[],[],[]
        for s0,q in sorted(ch[c],key=lambda v:v[0]): d=np.concatenate([[0],np.cumsum(np.hypot(np.diff(q[:,0]),np.diff(q[:,2])))]); u=np.arange(0,d[-1],2.0); S_.append(s0+u); X_.append(np.interp(u,d,q[:,0])); Z_.append(np.interp(u,d,q[:,2])); Y_.append(np.interp(u,d,q[:,1]))
        S_,X_,Z_,Y_=map(np.concatenate,(S_,X_,Z_,Y_)); rg=[(T[k]['s0'],T[k]['s0']+float(T[k]['s'][-1])) for k in ks]
        i0,i1=int(S_.argmin()),int(S_.argmax()); ring=len(ks)==1 and math.hypot(X_[i0]-X_[i1],Z_[i0]-Z_[i1])<6      # a loop line cut open in the middle of the missing piece: all of it goes to the end
        for c_,k in enumerate(ks):
            for e in ((1,) if ring else (-1,1)):
                a,b=rg[c_]; j=0 if e<0 else -1; w=np.abs(S_-(a if e<0 else b))<80; w&=np.hypot(X_-T[k]['X'][j],Z_-T[k]['Z'][j])<4      # the metres of the level line at the end of the known piece (long chains drift)
                if w.any(): w=np.nonzero(w)[0]; w=float(S_[w[np.hypot(X_[w]-T[k]['X'][j],Z_[w]-T[k]['Z'][j]).argmin()]]); a,b=(w,b) if e<0 else (a,w)
                lim=max([z+1 for y,z in rg if z<a-1]+[a-320]) if e<0 else min([y-1 for y,z in rg if y>b+1]+[b+320]); m=(S_<a-1.5)&(S_>lim) if e<0 else (S_>b+1.5)&(S_<lim)
                if ring: m|=S_<a-1.5
                if m.sum()<4: continue
                o=np.nonzero(m)[0]; o=o[np.argsort(S_[o]+(1e7 if ring else 0)*(S_[o]<a))]; o=o[::-1] if e<0 else o; x,z,y=X_[o],Z_[o],Y_[o]; t=T[k]; j=0 if e<0 else -1
                if math.hypot(x[0]-t['X'][j],z[0]-t['Z'][j])>9: continue
                w=np.nonzero(np.hypot(np.diff(x),np.diff(z))>6)[0]
                if len(w): x,z,y=x[:w[0]+1],z[:w[0]+1],y[:w[0]+1]
                if len(x)<4: continue
                hit=tree.query(shapely.points(x,z),predicate='dwithin',distance=6.0)
                if not len(hit[0]): continue
                h=int(hit[0].max())+1; pl_={ids[i] for i in hit[1]}; x,z,y=x[:h],z[:h],y[:h]
                # resample on the 2 m step from the end of the known piece
                xx=np.concatenate([[t['X'][j]],x]); zz=np.concatenate([[t['Z'][j]],z]); yy=np.concatenate([[y[0]],y]); d=np.concatenate([[0],np.cumsum(np.hypot(np.diff(xx),np.diff(zz)))]); u=np.arange(2.0,d[-1]+.1,2.0)
                if len(u)<3: continue
                x,z,y=np.interp(u,d,xx),np.interp(u,d,zz),np.interp(u,d,yy); y0=float(t['Y'][j]); ln=y-y[0]+y0; y=ln.copy(); how='line'
                dx=np.gradient(x); dz=np.gradient(z); L=np.hypot(dx,dz)+1e-9; D_,I_=K.K.query(np.stack([x,z],1),k=24,distance_upper_bound=16.0); v=np.full(len(x),np.nan)
                for i in range(len(x)):
                    for d_,w in zip(D_[i],I_[i]):
                        if not np.isfinite(d_): break
                        q=T0[K.own[w]]; r=K.idx[w]
                        if T[K.own[w]]['id']!=c and d_>2.4 and abs(q[0][r]-y0)<4 and abs(q[1][r]*dx[i]+q[2][r]*dz[i])>0.97*L[i]: v[i]=q[0][r]; break
                g=np.isfinite(v)
                if g.sum()>=0.5*len(v) and np.abs(np.interp(u,u[g],v[g])-ln)[len(u)//2:].max()<2.5: v=np.interp(u,u[g],v[g]); off_=y0-v[0]; y=v+off_*(1 if abs(off_)<0.6 else np.maximum(0,1-u/60)); how='track beside'
                if abs(y[-1]-y0)>0.045*u[-1]+0.6: y=ln if abs(ln[-1]-y0)<=0.045*u[-1]+0.6 else np.full(len(x),y0); how='line' if y is ln else 'flat'
                pl_={ids[i] for q_,i in tree.query(shapely.points(x,z),predicate='dwithin',distance=6.0).T.tolist() if abs(float(np.median([a_['y'] for a_ in byid[ids[i]]['S']]))-y[q_])<2}
                if not pl_: continue
                m=len(x); f=(lambda a_,v_:np.concatenate([v_[::-1],a_])) if e<0 else (lambda a_,v_:np.concatenate([a_,v_]))
                t['X']=f(t['X'],x); t['Z']=f(t['Z'],z); t['Y']=f(np.asarray(t['Y'],float),y); t['t']=f(t['t'],np.full(m,t['t'][j])); t['q']=f(t['q'],np.zeros(m,int))
                for w in 'lrab': t[w]=f(np.asarray(t[w],float),np.full(m,np.nan))
                rg[c_]=(a-2.0*m,b) if e<0 else (a,b+2.0*m); n=len(t['X']); t['s']=np.arange(n)*2.0; dx=np.gradient(t['X']); dz=np.gradient(t['Z']); L=np.hypot(dx,dz)+1e-9; t['ux']=dx/L; t['uz']=dz/L
                if e<0:
                    t['s0']-=2*m
                    for p in P:
                        for a_ in p.get('S',[]):
                            if a_['t']==k:
                                a_['lo']+=m; a_['hi']+=m
                                if 'iv' in a_: a_['iv']=np.asarray(a_['iv'])+m
                again.update(i for i in pl_ if any(a_['t']==k or T[a_['t']]['id']<0 for a_ in byid[i]['S'])); stat['track carried on']+=1; print('carried on:',c,t['n'],'end' if e>0 else 'start','%d m'%(2*m),how,'%.1f -> %.1f'%(y0,y[-1]),'(line %.1f)'%Y_[o[h-1]],sorted((byid[i].get('ward') or '')+' '+str(byid[i]['k'].get('ref'))+' '+str(i) for i in pl_))
    # a track without any known height beside a platform at which one is missing: whole from the level lines
    for c,l in MORE.items():
        q=np.concatenate([v for _,v in sorted(l,key=lambda v:v[0])]); d=np.concatenate([[0],np.cumsum(np.hypot(np.diff(q[:,0]),np.diff(q[:,2])))]); u=np.arange(0,d[-1],2.0); x,z,y=(np.interp(u,d,q[:,i]) for i in (0,2,1))
        if len(x)<8: continue
        dx=np.gradient(x); dz=np.gradient(z); L=np.hypot(dx,dz)+1e-9; n=len(x); t=dict(i=-1,id=c,s0=float(min(v[0] for v in l)),c='rail',n=MNAME[c],v=None,X=x,Z=z,Y=y,s=u,ux=dx/L,uz=dz/L,t=np.full(n,1),q=np.zeros(n,int),l=np.full(n,np.nan),r=np.full(n,np.nan),a=np.full(n,np.nan),b=np.full(n,np.nan),src='line')
        for i in sorted({ids[h] for h in tree.query(shapely.points(x,z),predicate='dwithin',distance=6.5)[1]}):
            p=byid[i]; lev=float(np.median([a_['y'] for a_ in p['S']])); k=[h for h in range(n) if p['g'].distance(Point(x[h],z[h]))<(6.5 if p['g'].geom_type=='LineString' else 4.0)]
            if len(k)<12 or abs(float(np.median(y[k]))-lev)>2 or any(len(K.K.query_ball_point((x[h],z[h]),1.3)) and T[K.own[K.K.query((x[h],z[h]))[1]]]['id']>=0 for h in k[::4]): continue
            t['Y']=y+lev-float(np.median(y[k])) if any(T[a_['t']]['id']<0 for a_ in p['S']) else y; T.append(t); again.add(i); stat['track without a height']+=1; print('without a height:',c,t['n'],'%d m beside'%(2*len(k)),i,p.get('ward'),p['k'].get('ref'),'line %.1f platform %.1f'%(np.median(y[k]),lev)); break
    st2.TRK=Tr(T)
carry_on()
# ---- a1   platforms that step 2c made although the map has them, or made wrongly. Read off top views of the scan with the roofs and station outlines of the map (topv.py)
from back import back,smooth
def outline(k,s,lo,hi,others,w=None): # along the stations lo..hi of track k: up to the track on the other side where there is one, else to the back (back.py); w: width given by hand
    t=T[k]; e=D0[kindof(t)]; i=np.arange(max(0,lo),min(len(t['X'])-1,hi)+1); X,Z=t['X'][i],t['Z'][i]; nx=t['uz'][i]*s; nz=-t['ux'][i]*s; far=np.full(len(i),np.nan)
    for j in others:
        o=T[j]; f,sd,d,ov=foot(o,X+nx*6,Z+nz*6); T2=(at(o,'X',f)-X)*nx+(at(o,'Z',f)-Z)*nz; m=~ov&(T2>1)&(T2<24); far=np.where(m&~(far<T2-D0[kindof(o)]),T2-D0[kindof(o)],far)
    b=e+(np.full(len(i),float(w)) if w else smooth(*back(t,s,int(i[0]),int(i[-1]),kindof(t))[:2])[0]); far=np.where(np.isfinite(far),far,b); ok_=far-e>1.1
    if not ok_.all(): r=max(np.split(np.nonzero(ok_)[0],np.nonzero(np.diff(np.nonzero(ok_)[0])>1)[0]+1),key=len); i,X,Z,nx,nz,far=(v[r] for v in (i,X,Z,nx,nz,far))
    g=Polygon(np.concatenate([np.stack([X+nx*e,Z+nz*e],1),np.stack([X+nx*far,Z+nz*far],1)[::-1]])); g=g if g.is_valid else g.buffer(0); return max(g.geoms,key=lambda q:q.area) if hasattr(g,'geoms') else g
def renew(p,g,tracks,y,lim=3.4): # give platform p the outline g; it serves tracks of this list only
    keep={k:p.get(k) for k in('g','S','main','shape')}; p['g']=g; C=[a for a in candidates(p,st2.TRK,max(lim,3.4)) if a['t'] in tracks and abs(a['y']-y)<2.5 and a['n']>=max(3,.3*max(1,g.length/4))]
    if C and finish(p,C,lim): return True
    p.update({k:v for k,v in keep.items() if v is not None}); print('RENEW FAILED',p['id'],len(C)); return False
MAPP={}
for l in open(ME+'work/osm/platform.ndjson'):
    o=json.loads(l)
    if 'p' in o: MAPP[o['id']]=o
def of_map(i,name,ward): o=MAPP[i]; g=Polygon(W(o['p'])).buffer(0); return dict(id=i,rel=False,k=o['k'],g=g,ug=False,ward=ward,L=0,how='',name=name)
# made platform -> the outline the map has for it: tagged public_transport=platform only, which step 2 did not read
OWN={-6:445412130,-8:695960618,-139:695960620,-47:1086816638,-48:1086816637,-100:843419931,-101:843419932,-103:1476351641,-151:1057513355,-152:1057513353,-154:1057513354,-179:508395259,-132:951999890}
# platforms of the map whose tracks lie under a station building, open at both ends, or which step 2 did not read: name, bed
ADD={60538900:('信濃町',27.2),822874562:('仙川',42.8),178829270:('町屋駅前',1.9)}
# made platforms the scan contradicts: only a hump of ground, a slope, or two real tracks closer than a platform needs
FALSE={-182:'拝島: ground between two tracks',-148:'日向和田: slope beside the single track',-150:'石神前: slope',-153:'軍畑: slope',-93:'小平: bed and lower ground; its trains stop at the two islands'}
# new ends (station index of the main track)
MOVE={-2:(3613,3690),-135:(3647,3724),-3:(4136,4212),-134:(3123,3199),-4:(6481,6557),-133:(788,864),-87:(1000,1078),-16:(5515,5571),-14:(5244,5301),-15:(508,566),-57:(1211,1265),-58:(1606,1669),-60:(2560,2611),-18:(142,193),-19:(805,864),-24:(1294,1353),
 -44:(1297,1402),-51:(9205,9311),-45:(5630,5734),-50:(4873,4977),-46:(6394,6500),-49:(4107,4212),-52:(1381,1487),-55:(2955,3061),-53:(3416,3522),-54:(904,1010),-20:(1394,1452),-23:(702,757),-21:(1746,1815),-22:(341,400),-17:(2648,2702),-26:(173,229),-10:(1819,1922),
 -11:(2360,2466),-155:(888,990),-9:(132,238),-90:(214,320),-27:(372,411),-158:(2292,2331),-64:(312,346),-164:(5061,5095),-68:(2915,2949),-160:(2463,2497),-69:(3226,3260),-159:(2151,2185),-66:(2178,2212),-67:(2587,2621),-65:(848,881),-163:(4521,4554),-29:(1072,1137),
 -102:(60,165),-123:(4183,4288),-31:(2933,3036),-84:(779,882),-136:(0,14),-137:(0,14),-7:(3596,3604),
 -186:(91,156),-184:(52,109),-92:(1548,1653),-120:(12207,12312),-95:(12235,12317),-117:(1540,1622),-147:(1457,1498),-149:(2016,2060),-125:(6553,6660),-94:(3794,3898),-122:(2993,3100),-181:(41,137),-62:(65,107),-104:(2541,2584),-99:(38,144),-119:(11212,11318),-70:(3345,3451)}
for m,i in OWN.items():
    q=byid.get(m)
    if q is None or 'S' not in q: print('OWN: no',m); continue
    p=of_map(i,q['name'],q['ward']); y=level(q); C=[a for a in candidates(p,st2.TRK,5.0) if abs(a['y']-y)<1.5]; best=max([a['n'] for a in C] or [0]); C=[a for a in C if a['n']>=.4*best]
    if C and finish(p,C): del q['S']; q['no']=1; P.append(p); byid[i]=p; stat['outline of the map']+=1; print('outline of the map:',i,p['name'],p['k'].get('ref'),'for',m,[(T[a['t']]['id'],a['s'],a['n']*2,round(a['d'],1)) for a in p['S']],'%.0f m2'%p['g'].area)
    else: print('OWN FAILED',i,q['name'])
for i,(nm_,y) in ADD.items():
    p=of_map(i,nm_,''); C=[a for a in candidates(p,st2.TRK,3.4) if abs(a['y']-y)<1.5]
    if C and finish(p,C): P.append(p); byid[i]=p; stat['added']+=1; print('added:',i,nm_,p['k'].get('ref'),[(T[a['t']]['id'],a['s'],a['n']*2,round(a['d'],1)) for a in p['S']])
    else: print('ADD FAILED',i,nm_)
for i,why in FALSE.items(): print('no platform:',i,why); byid[i].pop('S',None); byid[i]['no']=1; stat['no platform']+=1
# 拝島 1 lies on the other side of the Itsukaichi line than step 2c put it: roofs of the map along the track, floor in the scan at the far end
def entry(k,s,lo,hi): t=T[k]; return dict(t=k,s=s,n=hi-lo+1,ins=0,d=D0[kindof(t)],w=0,y=float(np.median(t['Y'][lo:hi+1])),ty=1,lo=lo,hi=hi,name=t['n'],v=t['v'],kind=kindof(t))
piece=lambda c,i: next(k for k,t in enumerate(T) if t['id']==c and len(t['X'])>i)
p=byid[-131]; k=piece(534,163); p['S']=[entry(k,1,60,163)]; p['main']=0; p['k']=dict(p['k'],ref='1'); p['how']='made: scan+line'; print('拝島 1:',renew(p,outline(k,1,60,163,[]),{k},p['S'][0]['y']),'%.0f m2'%p['g'].area); stat['moved']+=1
# 飛鳥山, towards 三ノ輪橋: the map has only the roof of the platform (12 m)
k=piece(577,2880); p=dict(id=min(byid)-1,rel=False,k={},g=None,how='made: line',name='飛鳥山',ug=False,ward='',L=0,main=0,S=[entry(k,1,2864,2872)]); print('飛鳥山:',renew(p,outline(k,1,2864,2872,[],2.2),{k},p['S'][0]['y'])); P.append(p); byid[p['id']]=p; stat['added']+=1
# 府中 3;4: the outline of the map leaves out the half beside track 4; an island as platform 1;2 opposite
p=byid[822889981]; a=p['S'][p['main']]; k=piece(3367,120); print('府中 3;4:',renew(p,outline(a['t'],a['s'],a['lo'],a['hi'],[k]),{b['t'] for b in p['S']}|{k},a['y'],4.2),[(T[b['t']]['id'],b['s'],b['n']*2,round(b['d'],1)) for b in p['S']]); stat['wider']+=1
for p in P:
    if p['id']>=0 or 'S' not in p or p['id'] in(-131,min(byid)): continue
    a=p['S'][p['main']]; m=MOVE.get(p['id']); side=len(p['S'])==1
    tram=a['kind'] in('tram','setagaya','funicular')
    if not m and (tram or not side): continue
    was=(a['lo'],a['hi'],p['g'].area/max(1,2*a['n'])); lo,hi=m or (a['lo'],a['hi']); ok_=renew(p,outline(a['t'],a['s'],lo,hi,[b['t'] for b in p['S'] if b is not a],2.0 if tram else None),{b['t'] for b in p['S']},a['y']); b=p['S'][p['main']]
    stat['moved' if m else 'width measured']+=ok_; print('moved:' if m else 'width:',p['id'],p['name'],a['name'][:14],'%d..%d %.1f m wide -> %d..%d %.1f'%(*was,b['lo'],b['hi'],p['g'].area/max(1,2*b['n'])),'%d m'%(b['n']*2),'' if ok_ else 'FAILED')
# ---- a
NOT={211240833:'東京: the shelter of a bus station beside the tracks, 170 m from the platforms'}
for i in NOT: print('no platform:',i,NOT[i]); byid[i].pop('S',None); byid[i]['no']=1; stat['no platform']+=1
for p in P:
    if 'S' not in p or p.get('hand'): continue
    if p['id'] in UNDER or (lay(p['k'],'layer') or 0)<=-2 and (lay(p['k'],'level') or 0)<=-2 and all((a.get('layer') or 0)>=0 for a in p['S']): print('underground, not here:',p['id'],p['ward'],p['S'][0]['name']); del p['S']; p['ug']=True; stat['underground']+=1
for i,(line,bed_) in STOREY.items():
    p=byid[i]; C=[a for a in candidates(p,st2.TRK,7.0) if line in (a['name'] or '') and abs(a['y']-bed_)<2]
    if not C: print('no track of',line,'beside',i); continue
    was=p['S'][0]['name'],level(p); p.pop('levels',None); ok_=finish(p,C,max(3.4,max(a['d'] for a in C)+0.6)); print('storey:',i,was,'->',[(a['name'],round(a['y'],1),round(a['d'],1)) for a in p['S']],ok_); stat['storey']+=1
    for q in P:
        if q['id']<0 and 'S' in q and abs(level(q)-level(p))<2 and q['g'].intersection(shp(p)).area>0.3*min(q['g'].area,shp(p).area): print('  made platform',q['id'],q.get('name'),'goes'); del q['S']; q['no']=1
# ---- b
ok=[p for p in P if 'S' in p]; G=[shp(p) for p in ok]; tr=shapely.STRtree(G)
for i,p in enumerate(ok):
    for j in tr.query(G[i]):
        q=ok[j]
        if j==i or 'S' not in p or 'S' not in q or abs(level(p)-level(q))>1.2 or G[i].area>G[j].area or (G[i].area==G[j].area and i<j): continue
        if G[i].intersection(G[j]).area>0.75*G[i].area:
            a,b=p['k'].get('ref'),q['k'].get('ref')
            if a and b and a!=b and G[i].area>0.8*G[j].area: q['k']=dict(q['k'],ref=';'.join(sorted({*a.split(';'),*b.split(';')})))
            print('twice:',p['id'],a,'lies in',q['id'],b,'->',q['k'].get('ref'),p['S'][0]['name'],'%.0f of %.0f m2'%(G[i].area,G[j].area)); del p['S']; p['no']=1; stat['twice']+=1
# ---- b2   tracks that the map draws inside the building of a station; bed = the level at the end of the known track, or its slope going on
INSIDE=[('池袋',(139.7095,35.7265,139.7125,35.7290),lambda k:'西武池袋線' in k.get('name','') and k.get('tunnel')=='building_passage',False),
 ('新小平',(139.4695,35.7295,139.4715,35.7335),lambda k:'武蔵野線' in k.get('name','') and k.get('tunnel')=='yes',True)]
src_=open(HERE+'/st2b.py',encoding='utf8').read(); exec(src_[src_.index('rail=[]'):src_.index('for nm,bx,fl,y,ids,note in HAND:')])
for nm_,bx,fl,slope in INSIDE:
    w=[r for r in rail if fl(r[1]) and ((r[2][:,0]>=bx[0])&(r[2][:,0]<=bx[2])&(r[2][:,1]>=bx[1])&(r[2][:,1]<=bx[3])).any()]; new=pseudo(w,0,'inside')
    for t in new:
        end={}; n_=len(t['X']); r=np.arange(n_)*2.0
        for e in (0,-1):
            c=[(math.hypot(u['X'][f]-t['X'][e],u['Z'][f]-t['Z'][e]),q,f) for q,u in enumerate(T) for f in (0,-1) if u.get('src')!='inside']; d,q,f=min(c)
            if d<9: u=T[q]; m=min(25,len(u['X'])-1); end[e]=(float(u['Y'][f]),(u['Y'][f]-(u['Y'][m] if f==0 else u['Y'][-1-m]))/(2*m),u)
        if not end: print('inside: no known end beside',nm_,t['id'],n_*2,'m'); continue
        if len(end)==2 and slope: t['Y']=np.interp(r,[0,r[-1]],[end[0][0],end[-1][0]])
        else: e=min(end); y0,g_,u=end[e]; rr=r if e==0 else r[::-1]; t['Y']=y0+(g_ if slope else 0)*np.minimum(rr,60)
        t['n']=t['n'] or next(iter(end.values()))[2]['n']; T.append(t); stat['track inside a building']+=1; print('inside:',nm_,t['id'],t['n'],'%d m'%(n_*2),{e:(v[2]['id'],round(v[0],2)) for e,v in end.items()})
st2.TRK=Tr(T)
# the Yamaguchi line (side-guided, nearly all of it in Saitama) is missing in the track data: its platform 多摩湖 3 hung on the end of the Tamako line. Floor = that of platform 1;2, which it continues
p=byid[1408941839]; q=byid[19282186]; y_=max(float(T[a['t']]['Y'][i]) for a in q['S'] for i in (a['lo'],a['hi'])) if 'S' in q else 87.3; w=[r for r in rail if r[1].get('name')=='西武山口線' and abs(r[2][:,0].mean()-139.44256)<0.0003 and abs(r[2][:,1].mean()-35.76656)<0.0004]
new=pseudo(w,y_+H0['rail']-H0['agt'],'inside'); T+=new; st2.TRK=Tr(T); C=[a for a in candidates(p,st2.TRK,5.0) if '山口' in (a['name'] or '')]
if C: p.pop('levels',None); print('Yamaguchi line:',p['id'],finish(p,C),[(a['name'],a['kind'],a['n'],round(a['y'],2),round(a['d'],2)) for a in p['S']]); stat['track missing in the data']+=1
else: print('Yamaguchi line: no track found',len(w),len(new))
# 鬼子母神前: the tram runs on a temporary deck over the road works, the bed was measured in the pit. Height of the level lines of sd-levels, as at the platform opposite
for i,y_ in {666079031:28.88}.items():
    p=byid[i]; a=p['S'][p['main']]; t=T[a['t']]; t['Y']=np.array(t['Y'],float); t['Y'][max(0,a['lo']-8):a['hi']+9]=y_; print('bed by hand:',i,round(a['y'],2),'->',y_); a['y']=y_; finish(p,p['S']); stat['bed by hand']+=1
# ---- b3   the outline is drawn roughly: a track runs through it, or it keeps away from a track that it serves. Everything within the usual distance of a track goes, everything between outline and track is added
def cut(p,g,lev):
    n=0
    for k,ii in st2.TRK.near(g.bounds,3).items():
        t=T[k]; e=D0[kindof(t)]
        for r in np.split(ii,np.nonzero(np.diff(ii)>1)[0]+1):
            a,b=max(0,r[0]-1),min(len(t['X']),r[-1]+2)
            if b-a<3 or abs(float(np.median(t['Y'][a:b]))-lev)>2.5: continue
            q=shapely.LineString(np.stack([t['X'][a:b],t['Z'][a:b]],1)); l=q.intersection(g.buffer(0.35)).length
            if l<4: continue
            g=g.difference(q.buffer(e-0.03,cap_style='flat')); n+=l
    if n: g=max(g.geoms,key=lambda q:q.area) if hasattr(g,'geoms') else g
    return g,n
def others(p): # shapes of the other platforms at the same level near p
    return [q for q in P if q is not p and 'S' in q and abs(level(q)-level(p))<1.5 and q['g'].distance(p['g'])<9]
def behind(p,a,near,O): # share of the stations [(station, near side)] where another platform lies between the track and p
    t=T[a['t']]; w=[v for v in near if v[1]>D0[a['kind']]+0.9]
    if not O or not w: return 0
    i=np.array([v[0] for v in w]); d=np.array([v[1] for v in w])/2+D0[a['kind']]/2; X=t['X'][i]+t['uz'][i]*a['s']*d; Z=t['Z'][i]-t['ux'][i]*a['s']*d; g=shapely.union_all([shp(q) for q in O]); return float(shapely.contains_xy(g,X,Z).sum())/len(near)
def runs(p,g,a): # stretches where the near side of the outline is farther than the limit of snapping: ([(station, near, far)], platform near before, after)
    t=T[a['t']]; n=len(t['X']); o,_=cross(t,np.arange(max(0,a['lo']-70),min(n,a['hi']+71)),g); v=[w for w in o[a['s']] if w[1]<9.5]; near={w[0] for w in v if w[1]<=3.4}; R=[]
    for w in v:
        if w[1]<=3.4: continue
        if R and w[0]-R[-1][-1][0]==1: R[-1].append(w)
        else: R.append([w])
    return [(r,r[0][0]-1 in near,r[-1][0]+1 in near) for r in R]
def fill(p,g):
    add=[]; note=[]; O=others(p); og=shapely.union_all([shp(q) for q in O]).buffer(0.1) if O else None
    for a in p['S']:
        t=T[a['t']]; e=D0[a['kind']]; far_=p.get('how')=='far outline' or not any(w[1]<=3.4 for w in cross(t,np.arange(a['lo'],a['hi']+1),g)[0][a['s']])
        for r,b0,b1 in runs(p,g,a):
            i=np.array([w[0] for w in r]); dn=np.array([w[1] for w in r]); nx=t['uz'][i]*a['s']; nz=-t['ux'][i]*a['s']; X=t['X'][i]; Z=t['Z'][i]
            free=np.array([not any(st2.TRK.own[w]!=a['t'] and abs(T[st2.TRK.own[w]]['Y'][st2.TRK.idx[w]]-t['Y'][i[k]])<3 for u in np.arange(1.2,dn[k],0.7) for w in st2.TRK.K.query_ball_point((X[k]+nx[k]*u,Z[k]+nz[k]*u),0.6)) for k in range(len(i))])
            if og is not None: u=(dn+1.56)/2; free&=~shapely.contains_xy(og,X+nx*u,Z+nz*u)
            q=points((X.min()-10,Z.min()-10,X.max()+10,Z.max()+10)); nf=nl=0
            if len(q): f,sd,d,ov=foot(t,q[:,0],q[:,1],max(0,int(i[0])-1),int(i[-1])+1) if i[0]>0 else foot(t,q[:,0],q[:,1],0,int(i[-1])+1); m=~ov; f=f[m]; u=sd[m]*a['s']; rr=q[m,2]-np.interp(f,np.arange(len(t['X'])),t['Y']+H0[a['kind']]); z=(u>2.0)&(u<np.interp(f,i,dn)-0.3); nf=int((z&(np.abs(rr)<0.25)).sum()); nl=int((z&(rr<-0.6)&(rr>-2.5)).sum())
            inner=b0 and b1; lim=8.2 if far_ else 7.5 if inner or (nf>20 and nf>nl) else 5.0; ok_=free&(dn<=lim)
            if not (inner or far_): # from the side where the outline is near, as far as nothing stops it
                k=np.nonzero(~ok_)[0]
                if b0 and len(k): ok_[k[0]:]=False
                elif b1 and len(k): ok_[:k[-1]+1]=False
                elif not b0 and not b1: ok_[:]=False
            for h in np.split(np.nonzero(ok_)[0],np.nonzero(np.diff(np.nonzero(ok_)[0])>1)[0]+1):
                if len(h)<2: continue
                j=np.arange(max(0,i[h[0]]-1),min(len(t['X']),i[h[-1]]+2)); w=np.interp(j,i,dn)+0.4; nx_=t['uz'][j]*a['s']; nz_=-t['ux'][j]*a['s']; add.append(Polygon(np.concatenate([np.stack([t['X'][j]+nx_*e,t['Z'][j]+nz_*e],1),np.stack([t['X'][j]+nx_*w,t['Z'][j]+nz_*w],1)[::-1]])).buffer(0))
                note.append('%s %dm %.1f-%.1f f%d b%d'%('inner' if inner else 'far' if far_ else 'end',len(h)*2,dn[h].min(),dn[h].max(),nf,nl))
    if not add: return g,note
    g=shapely.union_all([g.buffer(0.02)]+[q.buffer(0.02) for q in add]).buffer(-0.02); return (max(g.geoms,key=lambda q:q.area) if hasattr(g,'geoms') else g),note
def same(a,b): # the same side of the same track: once as a known chain, once as a way of the map. Most of the shorter one lies on the other
    if a['hi']-a['lo']>b['hi']-b['lo']: a,b=b,a
    t=T[a['t']]; u=T[b['t']]; i=np.arange(a['lo'],a['hi']+1); j=np.arange(max(0,b['lo']-2),min(len(u['X']),b['hi']+3)); d,k=cKDTree(np.stack([u['X'][j],u['Z'][j]],1)).query(np.stack([t['X'][i],t['Z'][i]],1)); m=len(i)//2; k=j[k[m]]
    return float((d<1.3).mean())>0.6 and (u['ux'][k]*t['ux'][i[m]]+u['uz'][k]*t['uz'][i[m]])*a['s']*b['s']>0
def refit(p,g,what): # new outline: tracks served, edge, level again
    keep={k:p[k] for k in('g','S','main','shape')}; lev=level(p); p['g']=g; old={b['t'] for b in keep['S']}; O=others(p); C=[]; half=g.length/4
    for a in sorted(candidates(p,st2.TRK,5.0),key=lambda a:(T[a['t']]['id']<0,a['d'])):
        if a['ty'] in(5,0) and a['t'] not in old or abs(a['y']-lev)>1.5: continue
        if a['t'] not in old and not (a['d']<=3.0 and a['n']*2>=half) and not (p['id'] in again and a['d']<=4.2 and a['n']>=8): continue
        t=T[a['t']]; o,_=cross(t,np.arange(a['lo'],a['hi']+1),g)
        if behind(p,a,o[a['s']],O)>0.5: print('   behind another platform:',p['id'],p['k'].get('ref'),t['id'],a['s'],a['n']*2,'m'); continue
        twin=[b for b in C if same(a,b)]
        if twin:
            if a['n']>twin[0]['n']+8: C[C.index(twin[0])]=a      # the map's own way reaches farther along the platform than the known chain
            continue
        C.append(a)
    for a in C: a['layer']=next((b.get('layer') for b in keep['S'] if b['t']==a['t']),None)
    if not C or not finish(p,C): p.update(keep); print('REFIT FAILED',what,p['id']); return False
    p.pop('levels',None); return True
again|={759422945}|{546564694,546564699,546564702,546564706,546564709,546564712,546564716,869143094,869143095}
def refit_line(p): # a platform the map has as a line only, with the tracks known now
    keep={k:p[k] for k in('S','main','shape')}; lev=level(p); C=[]
    for a in sorted(candidates(p,st2.TRK,8.5),key=lambda a:(T[a['t']]['id']<0,a['d'])):
        if a['n']<8 or abs(a['y']-lev)>1.5: continue
        twin=[b for b in C if same(a,b)]
        if twin:
            if a['n']>twin[0]['n']+8: C[C.index(twin[0])]=a
            continue
        C.append(a)
    if not C: return False
    S=nearest_only(p,C); main=max(S,key=lambda a:a['n']-abs(a['d']-1.6)*3); t=T[main['t']]; o,_=cross(t,np.arange(main['lo'],main['hi']+1),p['g']); v=[a for a in o[main['s']] if a[1]<9]; main['iv']=np.array([a[0] for a in v]); main['dv']=np.array([a[1] for a in v]); p['S']=S; p['main']=S.index(main); p['shape']=[]
    for a in S: a['layer']=next((b.get('layer') for b in keep['S'] if b['t']==a['t']),None)
    for o,e,H in shape_line(p,S,main):
        q=Polygon(o)
        if q.area>=8: p['shape'].append(dict(P=o,E=e,Y=heights(o,e,S),H=[],valid=q.is_valid))
    if not p['shape']: p.update(keep); return False
    p.pop('levels',None); return True
for p in P:
    if 'S' in p and p['g'].geom_type=='LineString' and p['id'] in again: was=[(T[a['t']]['id'],a['s'],a['n']*2) for a in p['S']]; print('line:',p['id'],p.get('ward'),p['k'].get('ref'),refit_line(p),was,'->',[(T[a['t']]['id'],a['s'],a['n']*2,round(a['d'],1)) for a in p['S']])
    if 'S' not in p or p['g'].geom_type=='LineString': continue
    was=[(T[a['t']]['id'],a['s'],a['n']*2) for a in p['S']]; g,n=cut(p,p['g'],level(p)); n0=n
    if n and not refit(p,g,'cut'): continue
    if p['id'] in again: refit(p,p['g'],'again')
    g,note=fill(p,p['g'])
    if note: refit(p,g,'fill')
    if n or note or p['id'] in again: print('outline:',p['id'],p.get('ward'),p['k'].get('ref'),p['S'][0]['name'],'track inside %d m'%n0 if n0 else '','filled '+', '.join(note) if note else '','|',was,'->',[(T[a['t']]['id'],a['s'],a['n']*2) for a in p['S']]); stat['cut']+=bool(n0); stat['filled']+=bool(note)
# a tram platform drawn too close to the track loses width when its edge is put right: the back goes back by the same amount
from shapely.affinity import translate
for p in P:
    if 'S' not in p or p['g'].geom_type=='LineString' or p['id']<0: continue
    a=p['S'][p['main']]
    if a['kind'] not in('tram','setagaya') or len(p['S'])>1: continue
    t=T[a['t']]; m=(a['lo']+a['hi'])//2; d=D0[a['kind']]+max(1.5,a['w'])-(a['d']+a['w'])
    if d>0.15 and refit(p,shapely.union_all([p['g'],translate(p['g'],t['uz'][m]*a['s']*d,-t['ux'][m]*a['s']*d)]).buffer(0.01).buffer(-0.01),'width'): stat['tram platform wider']+=1; print('wider:',p['id'],p.get('ward'),'%.1f m, now %.1f m wide'%(d,p['S'][p['main']]['w']))
# ---- c
ok=[p for p in P if 'S' in p]; G=[shp(p) for p in ok]; tr=shapely.STRtree(G)
def pieces(p,side): # 4 m pieces beyond an end: F floor, f a little floor, R canopy, B structure above, P another platform, . something lower, ? nothing
    a=p['S'][p['main']]; t=T[a['t']]; n=len(t['X']); g=shp(p); i=np.arange(max(0,a['lo']-3),min(n,a['hi']+4)); o,_=cross(t,i,g); iv=o[a['s']]
    if len(iv)<4: return None
    I=np.array([v[0] for v in iv]); e0=np.array([v[1] for v in iv]); e1=np.array([v[2] for v in iv]); y=t['Y']+H0[a['kind']]; end=int(I[0] if side<0 else I[-1]); m=(I<=end+12)&(I>=end+3) if side<0 else (I>=end-12)&(I<=end-3)
    if m.sum()<2: m=np.ones(len(I),bool)
    a0=float(np.median(e0[m])); a1=float(np.median(e1[m])); lo=max(0,end-60) if side<0 else end; hi=end if side<0 else min(n-1,end+60); nb=(hi-lo)//2
    if nb<2: return end,a0,a1,'',[]
    lo_=max(0,lo-10); hi_=min(n-1,hi+10); X=t['X'][lo_:hi_+1]; Z=t['Z'][lo_:hi_+1]; q=points((X.min()-12,Z.min()-12,X.max()+12,Z.max()+12))
    if not len(q): return end,a0,a1,'?'*nb,[]
    f,sd,d,ov=foot(t,q[:,0],q[:,1],lo_,hi_); k=~ov&(d<14); f=f[k]; u=sd[k]*a['s']; r=q[k,2]-np.interp(f,np.arange(n),y); b=np.floor((f-end)*side/2).astype(int); s=[]; w=a1-a0; own=(b>=-5)&(b<0)&(u>a0+.15)&(u<a1-.15)&(r>2.2)&(r<8); last=float(np.median(r[own])) if own.sum()>25 else None
    for j in range(nb):
        c0=min(max(0,end+side*(2*j+1)),n-1); mx=t['X'][c0]+t['uz'][c0]*a['s']*(a0+a1)/2; mz=t['Z'][c0]-t['ux'][c0]*a['s']*(a0+a1)/2; pt=Point(mx,mz)
        if any(ok[h] is not p and abs(level(ok[h])-level(p))<2 and G[h].contains(pt) for h in tr.query(pt)): s.append('P'); continue
        z=b==j; c=z&(u>a0+0.15)&(u<a1-0.15); fl=c&(np.abs(r)<0.2); cells=len(np.unique(np.floor(u[fl]/0.4))); near=z&(u>a0+0.1)&(u<a0+1.1); ne=int((near&(np.abs(r)<0.2)).sum()); na=int(near.sum()); tot=int(c.sum()); ro=c&(r>2.2)&(r<8); top=int((c&(r>=8)).sum()); low=int((c&(r<-0.4)).sum()); rh=float(np.median(r[ro])) if ro.sum()>8 else None
        if rh is not None and ro.sum()>0.4*tot and last is not None and abs(rh-last)<0.6: s.append('R'); last=0.7*last+0.3*rh; continue
        s.append('F' if cells>=max(3,0.45*w/0.4) and ne>=0.5*max(1,na) else 'f' if cells>=3 else 'B' if top>8 or ro.sum()>8 else '.' if low>4 else '_' if tot>4 else '?')
    return end,a0,a1,''.join(s),[]
def reach(s,L,W): # number of pieces the platform goes on for. Nothing seen (?, _) says nothing, a structure above only at a platform much shorter than its trains; something lower (.) speaks against
    for k in range(min(len(s),int((W+4-L)//4)),2,-1):
        q=s[:k]
        if q[-1] not in 'FRf' or 'P' in q: continue
        FR=sum(c in 'FR' for c in q); f=q.count('f'); bad=q.count('.')+(q.count('B') if L>=0.7*W else 0); info=FR+f+bad; gap=max([len(v) for v in re.split('[FRf]',q)]+[0])
        if gap>20 or gap>3 and sum(1 if c in 'FR' else .5 for c in q[-5:] if c in 'FRf')<1.5: continue
        if (FR>=2 and FR>=0.4*info and FR+f>=1.5*bad) or (L<0.8*W and info>=8 and bad<=(info//4 if L<0.6*W else 1)): return k
    return 0
def strip(p,side,end,a0,a1,m): # the piece from 3 stations inside the end to m stations beyond it, as far as nothing is in the way
    a=p['S'][p['main']]; t=T[a['t']]; n=len(t['X']); i=np.arange(end-side*4,end+side*(m+1),side); i=i[(i>=0)&(i<n)]; nx=t['uz'][i]*a['s']; nz=-t['ux'][i]*a['s']; e=D0[a['kind']]; far=np.full(len(i),max(a1,e+1.5)); X=t['X'][i]; Z=t['Z'][i]; go=len(i)
    for b in p['S']:
        if b['s']==a['s'] or b is a: continue
        o=T[b['t']]; f,sd,d,ov=foot(o,X+nx*far,Z+nz*far,b['lo']-6-m,b['hi']+6+m); T2=(at(o,'X',f)-X)*nx+(at(o,'Z',f)-Z)*nz; k=~ov&(T2>0)&(T2<far.max()+8); far=np.where(k,T2-D0[b['kind']],far)
    if len(p['S'])==1 and a1-e>7: w=smooth(*back(t,a['s'],int(i.min()),int(i.max()),a['kind'])[:2])[0]; k=np.clip(1-(np.arange(len(i))-4)/20,0,1); far=np.minimum(far,e+(w if side>0 else w[::-1])*(1-k)+(a1-e)*k) # the wide end of a side platform is not carried on: within 40 m down to the width back.py sees
    y=float(np.median(t['Y'][i])); near=st2.TRK.K.query_ball_point(np.stack([X+nx*(e+far)/2,Z+nz*(e+far)/2],1),far.max()/2+3); served={a['t']}|{b['t'] for b in p['S']}
    for j in range(5,len(i)):
        if far[j]-e<1.6: go=j; break
        q=np.array(near[j],int)
        if len(q):
            q=q[~np.isin(st2.TRK.own[q],list(served))]
            if len(q):
                yy=np.array([T[st2.TRK.own[w]]['Y'][st2.TRK.idx[w]] for w in q]); q=q[np.abs(yy-t['Y'][i[j]])<3]; u=(st2.TRK.P[q,0]-X[j])*nx[j]+(st2.TRK.P[q,1]-Z[j])*nz[j]; v=np.abs((st2.TRK.P[q,0]-X[j])*nz[j]-(st2.TRK.P[q,1]-Z[j])*nx[j])
                if ((u>e-0.6)&(u<far[j]+0.9)&(v<1.5)).any(): go=j; break
    i=i[:go]; 
    if len(i)<7: return None,0
    A=np.stack([X[:go]+nx[:go]*e,Z[:go]+nz[:go]*e],1); B=np.stack([X[:go]+nx[:go]*far[:go],Z[:go]+nz[:go]*far[:go]],1)[::-1]; g=Polygon(np.concatenate([A,B])); return (g if g.is_valid else g.buffer(0)),(go-5)*2
def lengthen(p,parts,why):
    old={a['t'] for a in p['S']}; L0=p['S'][p['main']]; keep={k:p[k] for k in('g','S','main','shape')}; g=shapely.union_all([shp(p).buffer(0.02)]+[q.buffer(0.02) for q in parts]).buffer(-0.02); g=max(g.geoms,key=lambda q:q.area) if g.geom_type=='MultiPolygon' else g; g,_=cut(p,g,L0['y']); p['g']=g; C=[a for a in candidates(p,st2.TRK,3.4) if a['t'] in old and abs(a['y']-L0['y'])<2.5]
    for a in C: a['layer']=next((b.get('layer') for b in keep['S'] if b['t']==a['t']),None)
    if not C or not finish(p,C): p.update(keep); return False
    p['long']=why; return True
rows=[]
for p in list(ok):
    if p['id']<0 or p['g'].geom_type=='LineString' or p['k'].get('access') in('private','no') : continue
    a=p['S'][p['main']]; n=a['name'] or ''; W_=max([cap(b['name'],p['g'].centroid.x,p['g'].centroid.y) for b in p['S'] if b['name']] or [215]); E={}
    if p['id'] in LONG:
        d,want,why=LONG[p['id']]; t=T[a['t']]; g=shp(p); o,_=cross(t,np.arange(max(0,a['lo']-3),min(len(t['X']),a['hi']+4)),g); iv=o[a['s']]; I=[v[0] for v in iv]; side=1 if (t['Z'][I[-1]]-t['Z'][I[0]])*d>0 else -1; end=I[0] if side<0 else I[-1]; L=(I[-1]-I[0])*2; k=[v for v in iv if abs(v[0]-end)<=12 and abs(v[0]-end)>=3]
        g,m=strip(p,side,end,float(np.median([v[1] for v in k])),float(np.median([v[2] for v in k])),int((want-L)/2)); done=g is not None and lengthen(p,[g],'hand'); print('by hand:',p['id'],p['k'].get('ref'),n,'from',L,'by',m,done,why); stat['by hand']+=done; continue
    if a['kind'] in('tram','setagaya','funicular','agt'): continue
    if p['id'] in GRID:
        side,m=GRID[p['id']]; r=pieces(p,side); g,m=strip(p,side,r[0],r[1],r[2],m//2); done=g is not None and lengthen(p,[g],'grid'); print('ground grid:',p['id'],n,'by',m,done); stat['ground grid']+=done; continue
    L=None
    for side in(-1,1):
        r=pieces(p,side)
        if r is None: break
        E[side]=r
    if len(E)<2: continue
    L=(E[1][0]-E[-1][0])*2; R={s:reach(E[s][3],L,W_)*4 for s in E}; have=W_-L
    if p['id'] in ASMAP or have<8 or max(R.values())<12: continue
    # more than fits: the side with less evidence gives way
    while sum(R.values())>have:
        s=min(R,key=lambda q:(sum(c in 'FR' for c in E[q][3][:R[q]//4])/max(1,R[q]//4),-R[q])) if min(R.values())>0 else max(R,key=lambda q:R[q]); R[s]=max(0,R[s]-4)
    parts=[]; got={}
    for s in(-1,1):
        if R[s]<12: continue
        g,m=strip(p,s,E[s][0],E[s][1],E[s][2],R[s]//2)
        if g is not None and m>=6: parts.append(g); got[s]=m
    if not parts: continue
    done=lengthen(p,parts,'scan'); stat['lengthened']+=done; rows.append((L,sum(got.values()),p,E,R,got,W_,done))
for L,m,p,E,R,got,W_,done in sorted(rows,key=lambda r:-r[1]): print('longer:' if done else 'FAILED:',p['id'],p['ward'],p['k'].get('ref'),p['S'][p['main']]['name'],'%d -> %d m (line at most %d)'%(L,L+m,W_),got,'|',E[-1][3][:30][::-1],'|',E[1][3][:30],'at %.4f,%.4f'%(LON0+p['g'].centroid.x/MX,LAT0-p['g'].centroid.y/MZ))
# ---- e   two platforms at the same edge of the same track: the made one goes, others are only printed
ok=[p for p in P if 'S' in p]
for i,p in enumerate(ok):
    for q in ok[i+1:]:
        if 'S' not in p or 'S' not in q: continue
        m=max([min(a['hi'],b['hi'])-max(a['lo'],b['lo']) for a in p['S'] for b in q['S'] if a['t']==b['t'] and a['s']==b['s']] or [0])
        if m<6: continue
        r=p if p['id']<0 and q.get('long') else q if q['id']<0 and p.get('long') else None; print('same edge for %d m:'%(m*2),p['id'],q['id'],p['ward'],p['S'][0]['name'],'' if r is None else '%d goes'%r['id'])
        if r is not None: del r['S']; r['no']=1; stat['made one goes']+=1
# ---- f   sides of a platform that are no edge: a siding without trains to board (goes), a track whose trains stop at another platform (fence, stays as an edge with a mark)
NOEDGE={1236898267:(3374,'西国立: siding'),179944777:(322,'奥沢: siding of the depot')}
FENCE={144430695:(139,'原宿 1: the other side is closed since the platform for track 2 opened (2020)'),144655465:(47,'千駄ケ谷 2: closed since the new platform 1 opened (2020)'),249149451:(53,'水道橋 1: the rapid line passes behind it'),746757840:(114,'代々木 4: the rapid line passes behind it')}
for i,(c,why) in NOEDGE.items():
    p=byid[i]; m=p['S'][p['main']]; S=[a for a in p['S'] if T[a['t']]['id']!=c]; n_=len(p['S'])
    if not S or len(S)==n_ or m not in S: print('no edge: nothing done',i,why); continue
    if p['g'].geom_type=='LineString':
        p['S']=S; p['main']=S.index(m); p['shape']=[dict(P=o,E=e,Y=heights(o,e,S),H=[],valid=Polygon(o).is_valid) for o,e,H in shape_line(p,S,m)]
    else: finish(p,S)
    print('no edge:',i,why,[(T[a['t']]['id'],a['s'],a['n']*2) for a in p['S']]); stat['no edge']+=1
for i,(c,why) in FENCE.items():
    n_=0
    for a in byid[i].get('S',[]):
        if T[a['t']]['id']==c: a['fence']=1; n_+=1
    print('fence:',i,why,n_); stat['fence']+=n_
print(stat); pickle.dump((P,T),open(ME+'work/st2d.pkl','wb'))
