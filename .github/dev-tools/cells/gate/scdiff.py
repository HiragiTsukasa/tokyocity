import json,sys
a,b=[json.load(open(f)) for f in sys.argv[1:3]]
f=lambda d,F:(d.get('n',0),d.get('vis',0),d.get('tris',0),round(d.get('drawn',0)/F,1),round(d.get('dt',0)/F))
for k in sorted(set(a['out'])|set(b['out'])):
    x,y=f(a['out'].get(k,{}),a['frames']),f(b['out'].get(k,{}),b['frames'])
    if x!=y: print(k[:100],x,y)
