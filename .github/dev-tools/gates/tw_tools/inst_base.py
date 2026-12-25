# makes tw/instbase: the working copy with every step of a cell build labelled (file and line at which it resumes)
import re, shutil, os
S='/tmp/claude-0/s/543019230490/scratchpad/tw/instbase'; R='/tmp/claude-0/s/543019230490/scratchpad/tw/freeze'
shutil.rmtree(S, ignore_errors=True); os.makedirs(S)
for n in os.listdir(R):
    if n in ('.git','.github'): continue
    a=os.path.join(R,n); b=os.path.join(S,n)
    shutil.copytree(a,b) if os.path.isdir(a) else shutil.copy(a,b)
for f,t in (('world','w'),('meshers','m'),('water','h'),('tracks','t'),('beds','b'),('drape','d'),('lattice','l')):
    p=S+'/js/'+f+'.js'; L=open(p).read().split('\n')
    for i in range(len(L)):
        if L[i].lstrip().startswith('//') or L[i].lstrip().startswith('*'): continue
        L[i]=re.sub(r'(?<![\w*])yield;', lambda m: "{ yield; self.__ph = '%s%d'; }"%(t,i+1), L[i])
    open(p,'w').write('\n'.join(L))
p=S+'/js/world.js'; s=open(p).read()
a="const q0 = now(); begin(); done = b.gen.next().done; const q = now() - q0;"
assert s.count(a)==1
s=s.replace(a,"const q0 = now(); begin(); self.__ph = 'start'; done = b.gen.next().done; const q = now() - q0; (self.__st || (self.__st = [])).push([+q.toFixed(1), self.__ph, b.cell.gx, b.cell.gy]);")
open(p,'w').write(s); print('ok')
