import sys,json
n=bad=0
for l in sys.stdin:
    try: r=json.loads(l)
    except Exception: print(l[:200].rstrip()); continue
    n+=1; e=r.get('errors'); bad+= (e!=0)
    print(f"{r['dev']:8s}{r['q']:5s}{r['place']:14s}{'FAILED ' if 'FAILED' in r else ''}errors {e} warns {r.get('warns')} calls {r.get('calls')} tris {r.get('tris')} heap {r.get('heapMB')} step {(r.get('build') or {}).get('step')} {r.get('err','')}")
print(n,'boots,',bad,'with errors')
