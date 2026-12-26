# throwaway copy with counters: triangles by part of the wall
import re,sys
p='/tmp/claude-0/s/543019230490/scratchpad/ws/snap2/js/wallfaces.js';s=open(p).read()
for f in ['board','posts','plants','face']:
    m=re.search(r"\n(export )?function\*? ?%s\(([^)]*)\) \{\n"%f,s)
    if not m: print('no',f); continue
    s=s.replace(m.group(0),"\nfunction %s(...a) { const n0 = a[0].ni; const r = %s_(...a); (globalThis.__pt ||= {}).%s = (globalThis.__pt.%s || 0) + (a[0].ni - n0) / 3; return r; }\nfunction %s_(%s) {\n"%(f,f,f,f,f,m.group(2)),1)
open(p,'w').write(s)
