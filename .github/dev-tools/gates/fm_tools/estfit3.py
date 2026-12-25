import json, glob, math, re, numpy as np
O='/tmp/claude-0/s/543019230490/scratchpad/fm/out/'
G=re.compile(r'official_residence|park|garden|wood|forest|cemetery|flowerbed|recreation|village|zoo|theme|playground|meadow|grass|shrub|scrub')
R=[]
for f in sorted(glob.glob(O+'est_base_*.json')):
    p=re.search('est_base_(.*).json',f).group(1)
    for d in json.load(open(f)):
        if not d.get('rh') or d['rh']<=2 or 'bu' not in d: continue
        n=len(d['near']); m=sorted(h for e,h,a in d['near'])[n//2] if n else 9
        d['e']=math.exp(1.635+.256*math.log(min(2500,max(20,d['a']))/100)+.564*n/(n+4)*math.log(min(60,max(3,m))/9)+1.154*d['bu']); d['p']=p; R.append(d)
def row(nm,T):
    if not T: return
    r=sorted(d['rh'] for d in T); e=sorted(d['e'] for d in T); h=sorted(d['h'] for d in T); q=lambda v,f:v[min(len(v)-1,int(len(v)*f))]
    print('%-34s n %4d real p20 %5.1f p50 %5.1f p80 %5.1f | new rule p50 %5.1f | now %5.1f | area p50 %d'%(nm,len(T),q(r,.2),q(r,.5),q(r,.8),q(e,.5),q(h,.5),q(sorted(d['a'] for d in T),.5)))
W=('shinto','buddhist')
for lo,hi in((0,6),(6,12),(12,20),(20,30),(30,45)):
    for w in W: row(f'{w} point {lo}-{hi} m',[d for d in R if d['poi'] is not None and lo<=d['poi']<hi and d.get('wn')==w])
rad=lambda d:math.sqrt(d['a']/math.pi)
for w in W: row(f'{w} point inside the building',[d for d in R if d['poi'] is not None and d['poi']<rad(d)*.9 and d.get('wn')==w])
ks={}
for d in R:
    for k in d['land']: ks.setdefault(k,[]).append(d)
for k in sorted(ks,key=lambda k:-len(ks[k])): row(k,ks[k])
row('no land class',[d for d in R if not d['land']])
print('green by area');
for lo,hi in((5,45),(45,160),(160,400),(400,1000),(1000,1e9)): row(f'green {lo}-{hi}',[d for d in R if lo<=d['a']<hi and any(G.search(k) for k in d['land'])])
print([ (d['p'],d['a'],d['rh'],round(d['e'],1),d['land'],d['at']) for d in R if d['a']>400 and any(G.search(k) for k in d['land'])])
print('small ones, not green')
for lo,hi in((5,8),(8,12),(12,16),(16,20),(20,30),(30,45),(45,60)): row(f'{lo}-{hi}',[d for d in R if lo<=d['a']<hi and not any(G.search(k) for k in d['land'])])
print('small ones outside the centre (built < .5, no mapped heights near)')
for lo,hi in((5,8),(8,12),(12,16),(16,20),(20,30),(30,45),(45,60)): row(f'{lo}-{hi}',[d for d in R if lo<=d['a']<hi and len(d['near'])<4 and not any(G.search(k) for k in d['land'])])
