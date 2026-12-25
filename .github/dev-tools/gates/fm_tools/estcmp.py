# guessed against real heights, before → after: python3 -I estcmp.py base e1
import json, glob, math, re, sys
O='/tmp/claude-0/s/543019230490/scratchpad/fm/out/'; a,b=sys.argv[1:3]; med=lambda v:sorted(v)[len(v)//2] if v else float('nan'); S={a:[],b:[]}
def st(T): e=[math.log(d['h']/d['rh']) for d in T]; return 'err %.2f bias %+.2f >2x high %4.1f%% low %4.1f%%'%(med([abs(x) for x in e]),med(e),100*sum(x>math.log(2) for x in e)/len(e),100*sum(x<-math.log(2) for x in e)/len(e))
for f in sorted(glob.glob(O+f'est_{b}_*.json')):
    p=re.search(f'est_{b}_(.*).json',f).group(1); r=[]; ex=[]
    for t in (a,b):
        try: D=json.load(open(O+f'est_{t}_{p}.json'))
        except Exception: r=None; break
        T=[d for d in D if d['hidden'] and d.get('rh') and d['rh']>2]; S[t]+=T; r.append(st(T) if len(T)>5 else '-'); V=[d for d in D if not d['hidden']]; ex.append('on screen %d, >20 m %d, >31 m %d'%(len(V),sum(d['h']>20 for d in V),sum(d['h']>31.5 for d in V)))
    if r: print('%-12s n %4d %s  →  %s   | %s → %s'%(p,len(T),r[0],r[1],ex[0],ex[1]))
for t in (a,b): print(t,len(S[t]),st(S[t]))
