import json,re,sys
D={};v=None
for l in open('../out/cost.txt'):
    m=re.match(r'== (\w+) (\d)',l)
    if m: v=m[1]; continue
    m=re.match(r'(\S+) (\{.*)',l)
    if m: D.setdefault(m[1],{}).setdefault(v,[]).append(json.loads(m[2]))
for p in D:
    for v in D[p]:
        R=D[p][v]; f=lambda k,i:'/'.join(str(r['T'].get(k,[0,0,0])[i]) for r in R)
        print(p,v,'meshes',R[0]['meshes'],'tris',R[0]['tris'],'cell',R[0]['cellMeshes'],R[0]['cellTris'],'| decide sum',f('_decide',1),'max',f('_decide',2),'| cut',f('_cut',1),f('_cut',2),'| bands',f('_bands',1),f('_bands',2),'| line max',f('_line',2),'frame',f('_frame',2),'| walls sum',f('_refreshWalls',1),'max',f('_refreshWalls',2))
