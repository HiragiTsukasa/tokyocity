import re,glob,collections,json,sys
def sums(p):
    c=collections.Counter();per={}
    for f in glob.glob(f'../out/{p}_[0-9].log'):
        for l in open(f):
            m=re.match(r'^(\S+)\s+(\{.*\})\s*$',l)
            if not m: continue
            try:d=json.loads(m.group(2))
            except: continue
            per[m.group(1)]=d
            for k,v in d.items():c[k.split()[0]]+=v
    return c,per
a,pa=sums(sys.argv[1]);b,pb=sums(sys.argv[2]);print(len(pa),dict(a));print(len(pb),dict(b))
bad=lambda d:sum(v for k,v in d.items() if k.split()[0] in('blocked','jump','lift'))
for n in pb:
    if n in pa and bad(pa[n])!=bad(pb[n]):print(n,bad(pa[n]),'->',bad(pb[n]),{k:v for k,v in pb[n].items() if k.split()[0] in('blocked','jump','lift')},'before',{k:v for k,v in pa[n].items() if k.split()[0] in('blocked','jump','lift')})
