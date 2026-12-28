# pf.py <n> profiles…: CPU by file and by function (inclusive, own), from node --cpu-prof --cpu-prof-interval 250 w.cjs …
import json,sys,re,glob,collections
def load(fs):
    inc=collections.Counter();sf=collections.Counter();fl=collections.Counter()
    for fn in fs:
        p=json.load(open(fn));N={n['id']:n for n in p['nodes']};par={}
        for n in p['nodes']:
            for c in n.get('children',[]):par[c]=n['id']
        lab=lambda n:(n['callFrame']['functionName'] or 'anon')+'@'+n['callFrame']['url'].split('/')[-1]+':'+str(n['callFrame']['lineNumber']+1)
        L={i:lab(n) for i,n in N.items()}
        for i,d in zip(p['samples'],p['timeDeltas']):
            d/=1000*len(fs);sf[L[i]]+=d;q=i;seen=set();f=None
            while q is not None:
                k=L[q]
                if f is None and '/js/' in N[q]['callFrame']['url']: f=k.split('@')[1].split(':')[0]
                if k not in seen:seen.add(k);inc[k]+=d
                q=par.get(q)
            fl[f or L[i].split('@')[0]]+=d
    return inc,sf,fl
a=load(sys.argv[2:]);n=int(sys.argv[1])
print('FILE',', '.join('%s %.0f'%x for x in a[2].most_common(16)))
print('INC');print('\n'.join('  %6.0f %6.0f %s'%(v,a[1][k],k) for k,v in a[0].most_common(n) if '.js:' in k or 'garbage' in k))
