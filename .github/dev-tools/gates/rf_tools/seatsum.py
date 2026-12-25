import json,sys
d=json.load(open(sys.argv[1])); o=d['out']; print(sys.argv[1].split('/')[-1], d['tally'])
import statistics as st
def q(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else float('nan')
e=[b['seat']-b['tp'] for b in o if b['how']]; 
print(' seat - true elevation: median %.2f p5 %.2f p95 %.2f max|.| %.2f'%(q(e,.5),q(e,.05),q(e,.95),max(map(abs,e)) if e else 0))
f=[b['tp']-b['d'][0] for b in o]; print(' true floor - lowest DEM ground at its walls: median %.2f p5 %.2f p95 %.2f'%(q(f,.5),q(f,.05),q(f,.95)))
g=[b['seat']-b['g'][0] for b in o]; print(' seat - lowest drawn ground at its walls: median %.2f p5 %.2f p95 %.2f'%(q(g,.5),q(g,.05),q(g,.95)))
h=[b['g'][2]-b['seat'] for b in o]; print(' highest drawn ground above the floor: median %.2f p95 %.2f max %.2f'%(q(h,.5),q(h,.95),max(h) if h else 0))
bad=sorted([b for b in o if b['worst']>=0.6],key=lambda b:-b['worst'])
print(' buildings with a gap under a wall >= 0.6 m:',len(bad),'of',len(o))
for b in bad[:12]: print('   gap',b['worst'],'x,z',b['x'],b['z'],b['ll'],'area',b['area'],'top',b['top'],'seat',b['seat'],'tp',b['tp'],'how',b['how'],'ground',b['g'],'dem',b['d'],'walls',b['ng'],'/',b['nw'],'at',b['w'])
fl=sorted([b for b in o if b['seat']-b['g'][2]>0.8],key=lambda b:-(b['seat']-b['g'][2]))
print(' floor > 0.8 m above ALL the ground around it:',len(fl))
for b in fl[:6]: print('   ',round(b['seat']-b['g'][2],2),'x,z',b['x'],b['z'],b['ll'],'area',b['area'],'top',b['top'],'seat',b['seat'],'tp',b['tp'],'how',b['how'],'ground',b['g'],'dem',b['d'])
bu=sorted([b for b in o if b['g'][0]-b['seat']>1.0],key=lambda b:-(b['g'][0]-b['seat']))
print(' floor > 1 m below ALL the ground around it:',len(bu))
for b in bu[:6]: print('   ',round(b['g'][0]-b['seat'],2),'x,z',b['x'],b['z'],b['ll'],'area',b['area'],'top',b['top'],'seat',b['seat'],'tp',b['tp'],'how',b['how'],'ground',b['g'],'dem',b['d'])

fr=[b for b in o if b.get('fr')]
if fr:
  v=[b['fr'][0] for b in fr]; n=len(v)
  print(' FRONTS (middle of the wall that faces the nearest street, %d buildings): ground - floor median %.2f p5 %.2f p95 %.2f | within 0.3 m %.0f %%, 0.6 m %.0f %%, ground > 1 m above the floor %d, > 1 m below %d'%(n,q(v,.5),q(v,.05),q(v,.95),100*sum(abs(x)<=.3 for x in v)/n,100*sum(abs(x)<=.6 for x in v)/n,sum(x>1 for x in v),sum(x<-1 for x in v)))
  for b in sorted(fr,key=lambda b:-abs(b['fr'][0]))[:8]: print('    front',b['fr'],'x,z',b['x'],b['z'],b['ll'],'area',b['area'],'top',b['top'],'seat',b['seat'],'tp',b['tp'],'how',b['how'],'ground',b['g'],'dem',b['d'])
if fr:
  w=[b['fr'][0]-max(b['fr'][1],0) for b in fr]; n=len(w)
  print(' FRONTS against the real ground line: median %.2f p5 %.2f p95 %.2f | sunk > 0.3 m %.1f %%, > 0.5 %.1f %%, > 1 m %.1f %% | sill above > 0.3 m %.1f %%, > 0.5 %.1f %%, > 1 m %.1f %%'%(q(w,.5),q(w,.05),q(w,.95),100*sum(x>.3 for x in w)/n,100*sum(x>.5 for x in w)/n,100*sum(x>1 for x in w)/n,100*sum(x<-.3 for x in w)/n,100*sum(x<-.5 for x in w)/n,100*sum(x<-1 for x in w)/n))

if 'poke' in d: print(' POKE',json.dumps(d['poke'],ensure_ascii=False)[:900])

if 'veh' in d: print(' VEH',json.dumps(d['veh'],ensure_ascii=False)[:1200])

if 'props' in d: print(' PROPS',json.dumps(d['props'],ensure_ascii=False)[:1500])

if 'slant' in d: print(' SLANT',json.dumps(d['slant'],ensure_ascii=False)[:2200])

if 'walk' in d: print(' WALK',json.dumps(d['walk'],ensure_ascii=False)[:1700])
