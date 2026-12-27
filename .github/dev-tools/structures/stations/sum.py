import json,sys
for f in sys.argv[1:]:
    print(f); T=[0]*4
    for l in open(f):
        d=json.loads(l);p=d['R']['posts'];w=d['R']['wade'];b=sum(x['bad'] for x in p);T[0]+=b;T[1]+=w['n'];T[2]+=w['bad'];T[3]+=d['errs']
        print(d['n'],'posts',b,[(x['id'],x['bad'],x['mode']) for x in p][:6],'wade',w['bad'],'/',w['n'],w['places'][:6],'errs',d['errs'])
    print('SUM posts',T[0],'samples',T[1],'wade',T[2],'errs',T[3])
