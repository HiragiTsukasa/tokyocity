# python3 -I cmp.py before.txt after.txt  : table of the traffic runs
import re,json,sys
def load(f):
    d={}
    for l in open(f,encoding='utf-8',errors='replace'):
        m=re.match(r'(\w+) (ROAD|RAIL) (\{.*\})',l)
        if m:
            try: d[(m[1],m[2])]=json.loads(m[3])
            except Exception as e: print('bad',l[:80],e)
        m=re.match(r'(\w+) errors (\d+)',l)
        if m and m[2]!='0': print(l.strip())
        if 'FAILED' in l: print(l.strip())
    return d
sets=[(a.split('/')[-1][8:-4],load(a)) for a in sys.argv[1:]]
keys=sorted(set(k for _,d in sets for k in d))
for k in keys:
    for n,d in sets:
        if k not in d: continue
        r=d[k]
        if k[1]=='ROAD':
            c,p=r['car'],r['ped']
            print(f"{k[0]:14s} {n:7s} car >5cm {c['over5']:6.2f}% [{c['gap']['min']:.2f}..{c['gap']['max']:.2f}] pit {c['pitStep']['max']:.2f} rol {c['rolStep']['max']:.2f} dy {c['yStep']['max']:.3f} wet {c['water']} miss {c['miss']} | ped {p['over5']:5.2f}% [{p['gap']['min']:.2f}..{p['gap']['max']:.2f}] dy {p['yStep']['max']:.3f} wet {p['water']} | ms {r['ms']['mean']}")
        else:
            t=r['train']
            if t['gap']['n']: print(f"{k[0]:14s} {n:7s} RAIL >5cm {t['over5']:6.2f}% [{t['gap']['min']:.2f}..{t['gap']['max']:.2f}] med {t['gap']['p50']:.3f} pit {t['pitStep']['max']:.2f} dy {t['yStep']['max']:.3f} yaw {t['yawStep']['max']:.2f} | ms {r['ms']['mean']}")
