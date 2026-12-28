# self ms by function, side by side with another tag: self.py tagA tagB n
import json,glob,sys,collections,os
def f(tag):
    R=collections.Counter()
    for f in glob.glob(f'out/{tag}_*.cpuprofile'):
        d=json.load(open(f));N={n['id']:n['callFrame'] for n in d['nodes']}
        for s,t in zip(d['samples'],d['timeDeltas']):
            c=N[s];R[os.path.basename(c['url']).split('?')[0].replace('.js','')+':'+(c['functionName'] or '@')+':%d'%(c['lineNumber']+1)]+=t
    return R
A=f(sys.argv[1]);n=int(sys.argv[2]);L=['%d %s'%(v/1000,k) for k,v in A.most_common(n)];h=(n+2)//3
for i in range(h):print(' | '.join(x.ljust(44) for x in L[i::h]))
