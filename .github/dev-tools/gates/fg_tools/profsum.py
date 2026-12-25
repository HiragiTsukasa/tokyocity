import json,glob,collections,sys
f=sorted(glob.glob(sys.argv[1]+'/*.cpuprofile'))[-1]
p=json.load(open(f)); nodes={n['id']:n for n in p['nodes']}; dt=p['timeDeltas']; s_=collections.Counter()
for s,d in zip(p['samples'],dt): s_[s]+=d
file_=collections.Counter(); fn=collections.Counter()
for i,n in nodes.items():
    c=n['callFrame']; u=c['url'].split('/')[-1].split('?')[0]; file_[u]+=s_[i]
    if u in ('streets.js','lattice.js','world.js'): fn[(u,c['functionName'],c['lineNumber']+1)]+=s_[i]
cells=float(sys.argv[2])
print({k:round(v/1000/cells,2) for k,v in file_.items() if k in('streets.js','lattice.js','world.js','terrain.js')})
for k,v in fn.most_common(16): print('  %6.2f ms/cell %s'%(v/1000/cells,k))
