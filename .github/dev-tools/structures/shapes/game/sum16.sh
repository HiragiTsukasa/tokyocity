#!/bin/bash
# sum16.sh <root> [x0 z0]: triangles of the spans module over 16 fake cells around 東京駅 (or around x0 z0)
R=$1; X0=${2:--477}; Z0=${3:--402}
for i in 0 1 2 3; do for j in 0 1 2 3; do x=$((X0 + 248 * j)); z=$((Z0 + 248 * i)); ROOT=$R NODE_NO_WARNINGS=1 node /tmp/claude-0/s/543019230490/scratchpad/ss/tools/t_rooms.mjs $x $z 2>&1 | sed -n 1,2p | tr '\n' ' '; echo; done; done | python3 -c "
import sys,re,json
tot={'cells':0,'tris':0,'body':0,'detail':0,'columns':0,'barriers':0,'carry':0,'cols':0}
for l in sys.stdin:
    m=re.search(r'barriers (\d+) carry (\d+) carry cols (\d+).*columns (\d+) tris (\d+) spans (\{.*?\})',l)
    if not m: print('?',l.strip()[:200]); continue
    s=json.loads(m.group(6)); tot['cells']+=1; tot['tris']+=int(m.group(5)); tot['body']+=s['tris']; tot['detail']+=s['detail']; tot['columns']+=int(m.group(4)); tot['barriers']+=int(m.group(1)); tot['carry']+=int(m.group(2)); tot['cols']+=int(m.group(3))
print(tot)"
