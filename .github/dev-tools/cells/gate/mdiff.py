# compare old methods with new ones wherever they went
import re,sys,subprocess,difflib
def methods(src):
    out={};cur=None
    lines=src.split('\n')
    i=0
    while i<len(lines):
        l=lines[i]
        m=re.match(r'^(  (?:\* ?|get |async )?([A-Za-z_$][\w$]*)\s*\(.*\{|(?:export )?(?:async )?function\*? ?([\w$]+)\s*\(.*)',l)
        if m and not re.match(r'^  (if|for|while|switch)\b',l):
            name=m.group(2) or m.group(3); ind='  ' if m.group(2) else ''
            j=i
            if not (l.rstrip().endswith('}') and l.count('{')==l.count('}')):
                j=i+1
                while j<len(lines) and not re.match('^'+ind+r'\}',lines[j]): j+=1
            out.setdefault(name,'\n'.join(lines[i:j+1])); i=j+1
        else: i+=1
    return out
import os
R=sys.argv[1]
old={}
for f in sys.argv[2].split(','): 
    for k,v in methods(open(f).read()).items(): old.setdefault(k,[]).append(v)
new={}
for f in sys.argv[3].split(','):
    for k,v in methods(open(os.path.join(R,f)).read()).items(): new.setdefault(k,[]).append((f,v))
miss=[];same=[]
norm=lambda s:[re.sub(r'\s*//.*$','',x).strip() for x in s.split('\n') if re.sub(r'\s*//.*$','',x).strip()]
for k,vs in old.items():
    for v in vs:
        if k not in new: miss.append(k); continue
        best=min(new[k],key=lambda n:0 if norm(n[1])==norm(v) else 1-difflib.SequenceMatcher(None,v,n[1]).quick_ratio())
        if norm(best[1])==norm(v): same.append(k); continue
        print('#####',k,'->',best[0])
        for d in list(difflib.unified_diff(norm(v),norm(best[1]),lineterm='',n=0))[2:]: 
            if not d.startswith('@@'): print(d[:420])
print('MISSING',miss); print('SAME',len(same)); print('NEW',[ (f,k) for k,v in new.items() for f,_ in v if k not in old])
