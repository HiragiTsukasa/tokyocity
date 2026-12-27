# rec.json (measured houses) + lm.json (footprints on the piers of landmarks) -> js/housedata.js
import json,base64
F='/tmp/claude-0/s/543019230490/scratchpad/fs/';OUT='/tmp/claude-0/s/543019230490/scratchpad/wt/struct-fix-shapes/js/housedata.js'
R=json.load(open(F+'rec.json'));L=json.load(open(F+'lm.json'));B=bytearray()
def u(v):
    v=int(v);assert v>=0,v
    while v>127:B.append(v&127|128);v>>=7
    B.append(v)
def s(v):v=int(round(v));u(v*2 if v>=0 else -v*2-1)
E=[]
seen=set()
for o in L:
    # on a tower, a pier or an anchorage: most of it over the body that stands on the ground
    if o['f']>=.75 and (o['pier']>=.5 or (o['lo']<6 and o['m']>=20)) and o['a']<5000:E.append((o['x'],o['z'],0,o));
# a building whose roof climbs round a court: [angle (degrees, from +x to +z), height T.P.] along it. Ohashi junction with 目黒天空庭園 on its roof:
# measured from 200 to 340 degrees; the ends are the published 11 m and 35 m above the street, the part between the low end and 200 degrees is a straight line
RAMP=[dict(x=-7197.45,z=3351.09,a=9711,r=[45,25.4,200,35,210,36.5,225,38,239,38.5,241,44,250,45,265,46.5,285,48.5,315,49,340,50,405,49.4])]
R=[r for r in R if not any(abs(r['x']-q['x'])<1 and abs(r['z']-q['z'])<1 for q in RAMP)]
for r in RAMP:E.append((r['x'],r['z'],4,r))
for r in R:E.append((r['x'],r['z'],2 if 'p' in r else 1,r))
E.sort(key=lambda e:(int(e[0]//256),e[1]));q=(0,0);n=0;cnt=[0]*5
KIND={'H':0,'D':1,'B':2,'O':3}
for x,z,k,r in E:
    key=(round(x*2),round(z*2),k,round(r['a']))
    if key in seen:continue
    seen.add(key);n+=1;cnt[k]+=1
    a=(round(x*2),round(z*2));s(a[0]-q[0]);s(a[1]-q[1]);q=a;u(k)
    if k==1:s(r['t']*4)                     # in 25 cm
    if k==4:
        u(len(r['r'])//2)
        for i in range(0,len(r['r']),2):u(r['r'][i]);s(r['r'][i+1]*4)
    if k==2:
        u(len(r['p']))
        for m,ring,holes in r['p']:
            u(KIND[m[0]]);s(m[1]*4)
            if m[0]=='O':u(max(0,(m[2] or m[1])-m[1])*4);u(max(0,(m[3] or m[1])-m[1])*4)
            rings=[ring]+holes if ring else [];u(len(rings))
            for g in rings:
                u(len(g)//2);c=[round(x*2),round(z*2)]
                for i in range(0,len(g),2):
                    p=[round(g[i]*2),round(g[i+1]*2)];s(p[0]-c[0]);s(p[1]-c[1]);c=p
T=base64.b64encode(bytes(B)).decode()
open(OUT,'w').write("""// Heights of houses whose height the map does not know, read from the laser scan of Tokyo beside the raised railways, roads and bridges
// (js/housetops.js reads it and says what it is). Made by .github/dev-tools/structures/houses/ : not to be edited by hand.
// Source: 東京都デジタルツイン実現プロジェクト 区部点群データ・多摩地域点群データ (CC BY 4.0), processed; outlines © OpenStreetMap contributors (ODbL 1.0)
export const COUNT = %d;
export const HOUSES = '%s';
"""%(n,T));print(n,cnt,len(B),len(T))
