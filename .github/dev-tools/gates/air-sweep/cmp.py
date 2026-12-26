# air sweep before/after on the places both have: python3 -I cmp.py <before.ndjson> <after.ndjson>
import json,sys,subprocess,os,shutil
D=os.path.dirname(os.path.abspath(__file__))+'/'
aft={json.loads(l)['place'] for l in open(sys.argv[2])}
bef=[l for l in open(sys.argv[1]) if json.loads(l)['place'] in aft]
open(D+'res/before_same.ndjson','w').writelines(bef)
def run(f):
    subprocess.run(['python3','-I',D+'agg.py',f],stdout=subprocess.DEVNULL,check=True)
    return json.load(open(D+'res/kinds.json'))
B=run(D+'res/before_same.ndjson'); A=run(sys.argv[2]); shutil.copy(D+'res/kinds.json',D+'res/kinds_after.json')
print('places',len(aft),'of them in the first file',len(bef))
def s(K,k):
    v=K.get(k); 
    if not v: return (0,0,0)
    return (v['cases'],v['places'],round(v['total']))
for k in sorted(set(A)|set(B)):
    b,a=s(B,k),s(A,k); print('%-88s | %5d %4d %8d | %5d %4d %8d'%(k[:88],*b,*a))
