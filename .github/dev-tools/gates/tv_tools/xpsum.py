# python3 -I xpsum.py <prefix> … : totals of the crossing test (three logs each), and which places changed
import re,sys
def load(pre):
    tot={}; rows=set()
    for k in [q for q in range(3) if __import__("os").path.exists(f"{pre}_{q}.log")]:
        t=open(f'{pre}_{k}.log',encoding='utf-8',errors='replace').read()
        i=t.rfind('\n{')
        for m in re.finditer(r"'?([\w +]+)'?: (\d+)",t[i:]): tot[m[1]]=tot.get(m[1],0)+int(m[2])
        for l in t[:i].split('\n'):
            m=re.search(r'layer .*?(\w[\w-]*)\s+(\w[\w+]*)\s+(-?\d+\.\d) (-?\d+\.\d) y (\S+) -> (\S+)\s+(STOP|\S+)',l)
            if m: rows.add((m[3],m[4],m[7],m[5],m[6]))
    return tot,rows
a=[load(p) for p in sys.argv[1:]]
for p,(t,r) in zip(sys.argv[1:],a): print(p.split('/')[-1],{k:t[k] for k in sorted(t) if not k.startswith('blocked ')},'listed',len(r))
if len(a)==2:
    A={(x[0],x[1]):x for x in a[0][1]}; B={(x[0],x[1]):x for x in a[1][1]}
    print('only before:',len(set(A)-set(B)),sorted(A[k] for k in set(A)-set(B))[:14]); print('only after:',len(set(B)-set(A)),sorted(B[k] for k in set(B)-set(A))[:14])
