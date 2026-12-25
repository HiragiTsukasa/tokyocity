# stations, step 6: final geometry of every platform -> work/st6.json (metres of the world frame; packst.mjs packs it)
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from floor import *; from ringfix import clean; import re
P,T=pickle.load(open(ME+'work/st5.pkl','rb')); st2.TRK=Tr(T); ok=[p for p in P if 'S' in p]; VB=4.0
DOOR_LINES=re.compile('山手線|東急|東横|田園都市|目黒線|大井町|南北線|三田線|ゆりかもめ|舎人|つくば|東京モノレール|多摩都市モノレール|都営|東京メトロ|りんかい|臨海')
NO_DOOR=re.compile('池上|多摩川線|世田谷|荒川')
def rdp(A,tol,fix=()): # Douglas-Peucker on scaled columns; tol per column
    A=np.asarray(A,float); S=A/np.asarray(tol,float); n=len(A); keep=np.zeros(n,bool); keep[[0,n-1]]=True; keep[list(fix)]=True; st=[]; k=np.nonzero(keep)[0]; st+=list(zip(k[:-1],k[1:]))
    while st:
        a,b=st.pop()
        if b-a<2: continue
        # position along the chord by true distance in plan
        d=S[b]-S[a]; q=S[a+1:b]-S[a]; pl=(A[a+1:b,:2]-A[a,:2])@(A[b,:2]-A[a,:2])/(((A[b,:2]-A[a,:2])**2).sum()+1e-12); pl=np.clip(pl,0,1)[:,None]; r=q-pl*d
        e=np.maximum(np.hypot(r[:,0],r[:,1]),np.abs(r[:,2:]).max(1) if A.shape[1]>2 else 0); k=int(e.argmax())
        if e[k]>1: k+=a+1; keep[k]=True; st+=[(a,k),(k,b)]
    return np.nonzero(keep)[0]
def ring_out(o,E,lev): # closed outline (first point not repeated), E of the segment i -> i+1; lev(places) = level
    o=np.asarray(o,float); E=np.asarray(E); Y=lev(o); n=len(o)
    if n<3: return None
    E=np.where(E==np.roll(E,-1),E,-1)                                    # from points to pieces: a piece is an edge when both its ends are
    # start at a vertex where the kind of edge changes or at the sharpest corner
    a=np.roll(o,1,0)-o; b=np.roll(o,-1,0)-o; c=(a*b).sum(1)/(np.hypot(*a.T)*np.hypot(*b.T)+1e-9); ch=np.nonzero(E!=np.roll(E,1))[0]; s=int(ch[0]) if len(ch) else int(c.argmax()); o=np.roll(o,-s,0); E=np.roll(E,-s); Y=np.roll(Y,-s)
    A=np.concatenate([np.concatenate([o,o[:1]]),np.concatenate([Y,Y[:1]])[:,None]],1); fix=[i for i in range(1,n) if E[i]!=E[i-1]]; k=rdp(A,(0.06,0.06,0.03),fix); k=k[:-1]
    if len(k)<3: return None
    return dict(p=[[round(float(v),3) for v in A[i]] for i in k],e=[int(E[i]) for i in k])
def doors(F,a,s0,near): # half-height platform doors: a row of points 1.05-1.5 m above the platform within 0.6 m of the edge
    if not len(F['v']): return 0,0,0,0
    v,u,r=F['v'],F['u'],F['r']; I=F['I']*2.0
    if len(v)==0 or len(I)<4: return 0,0,0,0
    e=np.interp(v,I,F['e0'] if near else F['e1']); w=(u-e) if near else (e-u); m=(v>I[0]-1)&(v<I[-1]+1)&(w>-0.05)&(w<0.6); bn=np.floor((v[m]-I[0])/4).astype(int); rr=r[m]; nb=int((I[-1]-I[0])/4)+1; q=lambda z:len(np.unique(bn[z&(bn>=0)&(bn<nb)]))
    z=(rr>1.05)&(rr<1.5); return q((rr>-0.3)&(rr<2.3)),q(z),int(z.sum()),float(np.median(rr[z])) if z.any() else 0
out=[]; stat=collections.Counter(); hits=collections.defaultdict(lambda:[0,0])
for p in ok:
    q=p['Q']; F=frame(p); a=p['S'][p['main']]; t=T[a['t']]; I=F['I']*2.0; v0,v1=(q['v0'],q['v1']) if q['n'] else (2.0*a['lo'],2.0*a['hi']); vq=np.linspace(v0,v1,max(3,int((v1-v0)/4)+1)); yn,yf,r=level(p,F,vq); p['lev']=(vq,yn,yf,r); D=[]
    if r['n']+r['f']>0: stat['level seen in the scan']+=1
    if r.get('guess',0)>0.25: stat['two sides differ, mean taken']+=1
    for j,b in enumerate(p['S']):
        near=b['s']==a['s']
        if near and b is not a: D.append((0,0,0,0)); continue
        D.append(doors(F,b,0,near) if b['kind'] not in('tram','setagaya') else (0,0,0,0))
    p['D']=D
    for b,d in zip(p['S'],D):
        if d[0]>=5: h=hits[b['name']]; h[0]+=1; h[1]+=(d[1]>=4 and d[1]>=0.2*d[0])
print('doors seen by line',{k:v for k,v in sorted(hits.items()) if v[0]>=2})
for p in ok:
    q=p['Q']; a=p['S'][p['main']]; t=T[a['t']]; D0m=D0[a['kind']]; S=[]
    for b,d in zip(p['S'],p['D']):
        nm=b['name'] or ''; seen=d[1]>=4 and d[1]>=0.2*d[0]
        if b['kind'] in('tram','setagaya','funicular'): dr=0
        elif seen: dr=1
        elif d[0]>=12 and d[1]<=0.05*d[0]: dr=2                      # looked at, none there
        else: h=hits.get(nm,[0,0]); like=DOOR_LINES.search(nm) and not NO_DOOR.search(nm); dr=3 if (like or (h[0]>=3 and h[1]>0.5*h[0])) else 4   # 3 likely, 4 likely none: rule by line
        if b.get('fence'): dr=5                                                     # closed by a fence: trains of this track stop at another platform or pass
        stat['door '+str(dr)]+=1
        S.append(dict(line=nm,chain=int(T[b['t']]['id']),side=int(b['s']),s0=round(float(T[b['t']]['s0'] if 's0' in T[b['t']] else 0)+2*b['lo']),s1=round(float(T[b['t']].get('s0',0))+2*b['hi']),kind=b['kind'],door=dr,doorh=round(d[3],2) if seen else 0,ref=None,d=round(float(b['d']),2),y=round(float(b['y']),2),serv=T[b['t']]['v'] or ''))
    for j,r in p.get('tref',{}).items(): S[j]['ref']=r
    R=[]; vq,yn,yf,lr=p['lev']; Ib=np.array([]) if not q['n'] else q['v0']+(np.arange(q['n'])+.5)*(q['v1']-q['v0'])/q['n']; E0q=np.interp(vq,Ib,np.asarray(q['e0'],float)) if len(Ib) else np.full(len(vq),D0m); E1q=np.interp(vq,Ib,np.asarray(q['e1'],float)) if len(Ib) else np.full(len(vq),D0m+3.0)
    def lev(o): # level at places: along the main track the curve of the near edge, across towards the far edge
        f,sd,d,ov=foot(t,o[:,0],o[:,1],int(vq[0]/2)-3,int(vq[-1]/2)+4); v=np.clip(f*2,vq[0],vq[-1]); w=np.clip((sd*a['s']-np.interp(v,vq,E0q))/np.maximum(np.interp(v,vq,E1q)-np.interp(v,vq,E0q),0.5),0,1); return np.interp(v,vq,yn)*(1-w)+np.interp(v,vq,yf)*w
    for s in p['shape']:
        o=ring_out(s['P'],s['E'],lev)
        if o is None: continue
        R.append(dict(o,hole=0))
        for h in s['H']:
            c=ring_out(h[0],h[1],lev)
            if c is not None and abs(Polygon([v[:2] for v in c['p']]).area)>0.4: R.append(dict(c,hole=1))
    R,d_=clean(R); stat['outline made simple']+=d_['slim']>0 or d_['cross']>0
    if not R: stat['no outline']+=1; continue
    # base line: the edge beside the main track, with the level and the far edge
    n=q['n']; v0,v1=(q['v0'],q['v1']) if n else (2*a['lo'],2*a['hi']); m=max(2,int(round((v1-v0)/2))+1); v=np.linspace(v0,v1,m); f=v/2; nx=at(t,'uz',f)*a['s']; nz=-at(t,'ux',f)*a['s']; X=at(t,'X',f)+nx*D0m; Z=at(t,'Z',f)+nz*D0m; y=np.interp(v,vq,yn); y2=np.interp(v,vq,yf)-y; ref=at(t,'Y',f)+H0[a['kind']]
    if n: c=q['v0']+(np.arange(n)+.5)*(q['v1']-q['v0'])/n; w0=np.interp(v,c,np.asarray(q['e0'],float))-D0m; w1=np.interp(v,c,np.asarray(q['e1'],float))-D0m
    else: w0=np.zeros(m); w1=np.full(m,3.0)
    # level of the outline where it differs from the main track's (other side higher or lower): the mean over the ring wins
    A=np.stack([X,Z,y,w0,w1,y2],1); k=rdp(A,(0.06,0.06,0.03,0.25,0.25,0.05)); base=[[round(float(z),3) for z in A[i]] for i in k]; sc=float(np.median(ref-y))      # heights of the scan were counted from bed + H0
    L=float(v1-v0); RF=[]
    for r in p.get('roof',[]):
        a0=r['a']*L/n; b0=r['b']*L/n; RF.append(dict(a=round(a0,1),b=round(b0,1),w=round(r['w'],2),pts=[[x,h+sc] for x,h in r['pts']],n=r['n']))
    out.append(dict(id=p['id'],name=p['nm'],ref=p['k'].get('ref') or '/'.join(str(z) for z in dict.fromkeys(p.get('tref',{}).values()) if z) or '',kind=a['kind'],how=p.get('how',''),hand=bool(p.get('hand')),long=bool(p.get('long')),line=p['g'].geom_type=='LineString',ward=p.get('ward',''),private=p['k'].get('access') in('private','no','depot'),layer=p['k'].get('layer'),level=p['k'].get('level'),S=S,main=p['main'],R=R,base=base,L=round(L,1),roof=RF,st=p['st5'],cov=p.get('cov',''),bw=p.get('bw'),ty=int(a['ty']),top=[None if not np.isfinite(z) else round(float(z)+sc,1) for z in (q['top'] if q.get('top') is not None else [])],nh=lr['n']+lr['f'],two=lr['two'],guess=lr.get('guess',0),bedm=lr['bedm']))
# two platforms of one storey over each other (halves of one island, each with its own track): the smaller one keeps clear of the other
PG=[shapely.union_all([Polygon([v[:2] for v in r['p']]).buffer(0) for r in o['R'] if not r['hole']]) for o in out]; LV=[float(np.mean([v[2] for r in o['R'] for v in r['p']])) for o in out]; tr=shapely.STRtree(PG)
for i in range(len(out)):
    for j in tr.query(PG[i]):
        if j<=i or abs(LV[i]-LV[j])>0.6: continue
        w=PG[i].intersection(PG[j]).area
        if w<1: continue
        a,b=(i,int(j)) if PG[i].area>PG[j].area else (int(j),i); N,d_=clean(out[b]['R'],minus=PG[a].buffer(0.01))
        if N: print('over each other: %.1f m2'%w,out[a]['name'],out[a]['ref'],out[a]['id'],'|',out[b]['name'],out[b]['ref'],out[b]['id'],'cut off'); out[b]['R']=N; PG[b]=PG[b].difference(PG[a])
# Raised since the scan: the map draws these tracks on a new viaduct, the scan still shows the old stations on the ground. The platforms follow the level lines (sd-levels: 8 m above the
# old bed, assumed), at the same place; roofs, walls and what is above are unknown there
RAISED={504128807:93328187,747274810:93328187,822873820:777012690,747274809:777012690}; LINES=(ST+'/sd-levels/lines.ndjson'); up={}
if os.path.exists(LINES):
    for l in open(LINES):
        if '"id":93328187,' in l or '"id":777012690,' in l: o=json.loads(l); up[o['id']]=np.array(o['p'],float)
for o in out:
    q=up.get(RAISED.get(o['id'],0))
    if o['id'] in RAISED and q is None: print('no raised line for',o['id'],o['name'])
    if q is None: continue
    def yl(x,z): # level of the line beside a place
        a=q[:-1]; d=q[1:]-a; t=np.clip(((x-a[:,0])*d[:,0]+(z-a[:,2])*d[:,2])/(d[:,0]**2+d[:,2]**2+1e-9),0,1); k=int(np.hypot(a[:,0]+d[:,0]*t-x,a[:,2]+d[:,2]*t-z).argmin()); return float(a[k,1]+d[k,1]*t[k])
    was=o['base'][0][2]
    for r in o['R']:
        for v in r['p']: v[2]=round(yl(v[0],v[1])+H0['rail'],3)
    for v in o['base']: v[2]=round(yl(v[0],v[1])+H0['rail'],3); v[5]=0.0
    o['roof']=[]; o['st']='?'*len(o['st']); o['top']=[None]*len(o['top']); o['bw']=None; o['hand']=True; o['nh']=0; o['guess']=0; stat['raised since the scan']+=1; print('raised',o['name'],o['id'],'from',was,'to',o['base'][0][2])
json.dump(out,open(ME+'work/st6.json','w'),ensure_ascii=False,separators=(',',':')); print(len(out),stat); nr=[sum(len(r['p']) for r in o['R']) for o in out]; print('outline points: sum',sum(nr),'median',np.median(nr),'base points',sum(len(o['base']) for o in out),'roof stretches',sum(len(o['roof']) for o in out),'json MB',round(len(json.dumps(out))/1e6,2))
sp=[max(v[2] for r in o['R'] for v in r['p'])-min(v[2] for r in o['R'] for v in r['p']) for o in out]; print('level range in one platform p50 p90 max',np.percentile(sp,[50,90,99,100]).round(2),[(o['name'],o['ref'],round(s,1)) for o,s in zip(out,sp) if s>2.5][:20])
