# cmp.sh lat lon q : photos on the GPU, new code against snapshot s14 (whole uploads)
S=/tmp/claude-0/s/543019230490/scratchpad
(W=60000 bash $S/cw/tools/run.sh chk_new "autostart=1&nosave=1&q=$3&lat=$1&lon=$2" 60000 --mobile --eval "$(cat $S/cw3/chk.txt)" > $S/cw3/chk_new.log) &
(ROOT=$S/cw/snap/s14 W=60000 bash $S/cw/tools/run.sh chk_base "autostart=1&nosave=1&q=$3&lat=$1&lon=$2" 60000 --mobile --eval "$(cat $S/cw3/chk.txt)" > $S/cw3/chk_base.log) &
wait; grep -h "^\[" $S/cw3/chk_*.log | grep -v "^\[eval\]"
python3 - <<'P'
import re,json
def L(f):
    m=re.search(r'\[eval\] (.*)',open(f).read()); return json.loads(json.loads(m.group(1)))
a,b=[L(f'/tmp/claude-0/s/543019230490/scratchpad/cw3/chk_{k}.log') for k in('new','base')]
print('new photos',a['n'],'in strips',a['fb'],'unfinished',a['row'],'| base',b['n'],b['fb'])
A=set(map(tuple,a['hash']));B=set(map(tuple,b['hash']));print('identical',len(A&B),'only new',sorted(A-B)[:6],'only base',sorted(B-A)[:6])
P
