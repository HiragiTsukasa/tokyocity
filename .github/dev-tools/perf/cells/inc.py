# inclusive ms by function, side by side: inc.py tagA tagB [names…]
import json,glob,sys,collections,os
def inc(tag):
    R=collections.Counter()
    for f in glob.glob(f'out/{tag}_*.cpuprofile')+glob.glob(f'out/{tag}-*.cpuprofile'):
        d=json.load(open(f));N={n['id']:n for n in d['nodes']};self=collections.Counter()
        for s,t in zip(d['samples'],d['timeDeltas']):self[s]+=t
        def nm(n):c=n['callFrame'];return os.path.basename(c['url']).split('?')[0].replace('.js','')+':'+(c['functionName'] or '@%d'%(c['lineNumber']+1))
        def go(i,st):
            n=N[i];k=nm(n);v=self[i];new=k not in st
            if new:st.add(k)
            for c in n.get('children',[]):v+=go(c,st)
            if new:st.discard(k);R[k]+=v
            return v
        sys.setrecursionlimit(9999);go(d['nodes'][0]['id'],set())
    return R
A,B=inc(sys.argv[1]),inc(sys.argv[2])
for k,v in sorted(set((k,A[k]-B[k]) for k in list(A)+list(B)),key=lambda q:-q[1])[:int(sys.argv[3])]:print(k,round(A[k]/1000),round(B[k]/1000),round(v/1000))
