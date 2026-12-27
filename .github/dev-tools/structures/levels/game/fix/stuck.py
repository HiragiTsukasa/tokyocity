import json,sys
n=a=f=0
for l in open(sys.argv[1]):
    o=json.loads(l);T=o['T'];w=sum(T.get(k,0) for k in T if k.split()[0] in('stair','low','deck') and k.split()[1] in('walk','run'));n+=w;a+=T.get('arrive',0)
    print(o['name'],w,'arrive',T.get('arrive',0),'fall',T.get('fall',0),'climb',T.get('climb',0),'nosurf',T.get('no surface',0),'mw',T.get('on motorway',0))
    for e in o['ev']:
        if e[0] in('stuck','wrong level'):print('    ',*e)
        elif e[0] in ('fall','climb') and len(sys.argv)>2:print('    ',*e)
print(n,a)
