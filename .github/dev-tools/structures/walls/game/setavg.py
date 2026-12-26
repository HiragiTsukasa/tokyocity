import json,re
o=json.loads(open('/tmp/claude-0/s/543019230490/scratchpad/ws/out/avg.txt').read().strip().split('\n')[-1])['avg'][14:]
p='/tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls/js/surfaces.js';s=open(p).read()
s,n=re.subn(r"(walls: js/walltextures.js\)\n  ).*?\]\];",lambda m:m.group(1)+', '.join(json.dumps(a) for a in o)+'];',s,count=1,flags=re.S);print(n,o);open(p,'w').write(s)
