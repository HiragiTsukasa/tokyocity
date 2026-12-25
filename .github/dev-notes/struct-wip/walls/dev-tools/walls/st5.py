# stations, step 5: names, refs, lines, roofs of the map where the scan is silent, back walls, completeness -> work/st5.pkl
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0]); from where import ST,WD,HERE
import sys; sys.path.insert(0,HERE); from st3 import *; import re
P,T=pickle.load(open(ME+'work/st4.pkl','rb')); ok=[p for p in P if 'S' in p]; STOPS=json.load(open((ST+'/st-viaducts/stops.json')))
byid=collections.defaultdict(list)
for i,t in enumerate(T): byid[t['id']].append(i)
at_=collections.defaultdict(list)
for s in STOPS:
    x=(s['lon']-LON0)*MX; z=-(s['lat']-LAT0)*MZ
    for i in byid.get(s['chain'],[]):
        t=T[i]; d=np.hypot(t['X']-x,t['Z']-z); k=int(d.argmin())
        if d[k]<6: at_[i].append((k,s))
nodes=[]; stn=[]
for l in open(ME+'work/osm/node.ndjson'):
    o=json.loads(l); k=o['k']; p=W(o['p'])[0]
    if k.get('railway') in('station','halt','tram_stop') and k.get('name'): nodes.append((p[0],p[1],k['name'],k.get('railway'),k.get('station')))
    if (k.get('public_transport')=='stop_position' or k.get('railway')=='stop') and k.get('name'): stn.append((p[0],p[1],k['name'],k.get('ref') or k.get('local_ref') or k.get('railway:track_ref')))
NK=cKDTree([(a[0],a[1]) for a in nodes]); SK=cKDTree([(a[0],a[1]) for a in stn])
def clean(n): return re.sub(r'(駅|停留場|停留所)$','',re.sub(r'[（(].*?[)）]$','',(n or '').strip())).strip()
src=collections.Counter()
for p in ok:
    c=collections.Counter(); refs={}
    for j,a in enumerate(p['S']):
        for k,s in at_[a['t']]:
            if a['lo']-25<=k<=a['hi']+25 and s['station'] not in('?',''): c[clean(s['station'])]+=1; refs[j]=s.get('track') or refs.get(j)
    if p.get('name'): p['nm']=clean(p['name']); src['made']+=1
    elif c: p['nm']=c.most_common(1)[0][0]; src['stop on the track']+=1
    else:
        g=p['g'].centroid; near=[(math.hypot(nodes[i][0]-g.x,nodes[i][1]-g.y),nodes[i]) for i in NK.query_ball_point((g.x,g.y),350)]; near2=[(math.hypot(stn[i][0]-g.x,stn[i][1]-g.y),stn[i]) for i in SK.query_ball_point((g.x,g.y),60)]
        if near2: p['nm']=clean(min(near2)[1][2]); src['stop node']+=1
        elif near: p['nm']=clean(min(near)[1][2]); src['station node']+=1
        else: p['nm']=''; src['none']+=1
    # platforms in a depot (no number, only yard tracks without a line beside them: 13 at the depot of 尾久, 2 at 新木場): no station, no name
    if not p['k'].get('ref') and not p.get('name') and all(T[a['t']]['v']=='yard' and not T[a['t']]['n'] for a in p['S']): p['k']=dict(p['k'],access='depot'); p['nm']=''; src['depot']+=1
    p['tref']=refs
print(src); print('no name',[(p['id'],p['ward']) for p in ok if not p['nm']])
# ---- roofs and buildings of the map over the platforms
RO=[]
for l in open(ME+'work/osm/station.ndjson'):
    o=json.loads(l); k=o['k']
    if 'p' not in o or len(o['p'])<8 or not k.get('building'): continue
    w=W(o['p'])
    if w[:,0].min()<-60000 or w[:,0].max()>30000: continue
    g=Polygon(w)
    if not g.is_valid: g=g.buffer(0)
    if g.area>8: RO.append((o['id'],k['building'],k,g))
for l in open(ME+'work/osm/platform.ndjson'):
    o=json.loads(l); k=o['k']
    if o.get('rel') or 'p' not in o or len(o['p'])<8 or not k.get('building'): continue
    g=Polygon(W(o['p'])); g=g if g.is_valid else g.buffer(0)
    if g.area>8: RO.append((o['id'],k['building'],k,g))
RT=shapely.STRtree([r[3] for r in RO]); st2.TRK=Tr(T); add=collections.Counter()
def frame_line(p): # the near edge of the main track along the platform: base line of the roofs
    F=p['S'][p['main']]; t=T[F['t']]; return t
for p in ok:
    q=p['Q']; n=q['n']; s=list(p['st'])
    if n<1: continue
    a=p['S'][p['main']]; t=T[a['t']]; v=q['v0']+(np.arange(n)+.5)*(q['v1']-q['v0'])/n; e0=np.asarray(q['e0']); e1=np.asarray(q['e1']); f=v/2; n_=len(t['X'])
    u=(e0+e1)/2; X=at(t,'X',f)+at(t,'uz',f)*a['s']*u; Z=at(t,'Z',f)-at(t,'ux',f)*a['s']*u; pts=shapely.points(X,Z); over=[None]*n
    for i,j in zip(*RT.query(pts,predicate='within')):
        b=RO[j][1]; over[i]='m' if b in('roof','canopy') or over[i]=='m' else 's'
    p['cov']=''.join(o or '-' for o in over)
    for i in range(n):
        if s[i]=='?' and over[i]: s[i]=over[i]; add[over[i]]+=1
        elif s[i]=='?' and p['k'].get('covered')=='yes': s[i]='m'; add['covered=yes']+=1
    p['st5']=''.join(s)
print('unknown 4 m pieces filled by the map',add,collections.Counter(c for p in ok for c in p['st5']))
# ---- back wall: far side without a track
wl=[]; 
for p in ok:
    q=p['Q']; b=np.asarray(q['back'],float) if q['back'] is not None else np.zeros(0); bn=np.asarray(q['backn']) if q['backn'] is not None else np.zeros(0)
    island=len({a['s'] for a in p['S']})>1; kn=np.isfinite(b); p['bw']=None
    if len(b) and not island:
        good=kn&(bn>=3); wl.append((len(b),int(kn.sum()),int(good.sum()),float(np.median(b[good])) if good.any() else np.nan,p['nm']))
        if good.sum()>=max(3,0.12*len(b)): p['bw']=(float(np.median(b[good])),float(good.mean()),float(np.percentile(b[good],25)),float(np.percentile(b[good],75)))
print('side platforms',len(wl),'with back wall in the scan',sum(1 for p in ok if p['bw']),'median height',np.median([p['bw'][0] for p in ok if p['bw']]).round(2)); print(np.histogram([p['bw'][0] for p in ok if p['bw']],bins=[0,.8,1.2,1.6,2,2.4,2.8,3.2])[0])
print([ (p['nm'],round(p['bw'][0],1),round(p['bw'][1],2)) for p in ok if p['bw']][:60])
pickle.dump((P,T),open(ME+'work/st5.pkl','wb'))
c=collections.Counter()
for p in ok:
    s=p['st5']; k=sum(ch!='?' for ch in s)/max(1,len(s)); c['>=80%' if k>=.8 else '50-80%' if k>=.5 else '10-50%' if k>=.1 else '<10%']+=1
print('share of the length whose roof state is known',c)
