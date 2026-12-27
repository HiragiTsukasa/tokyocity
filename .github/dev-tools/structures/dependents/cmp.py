import json,sys,glob,collections
def load(fs):
    r=[];S={}
    for f in fs:
        for l in open(f):
            try:d=json.loads(l)
            except:continue
            (S.__setitem__(d['nm'],d) if d['k']=='SUM' else r.append(d))
    return r,S
a,A=load(glob.glob(sys.argv[1]));b,B=load(glob.glob(sys.argv[2]))
c=set(A)&set(B); print(len(A),len(B),'common',len(c), 'missing', sorted(set(A)-set(B))[:20])
ks=collections.OrderedDict()
for S in(A,B):
    for n in c:
        for k in S[n]:
            if k not in('k','nm'): ks[k]=1
for k in sorted(ks): print(f"{k:16s} {sum(A[n].get(k,0) for n in c):9.0f} {sum(B[n].get(k,0) for n in c):9.0f}")
