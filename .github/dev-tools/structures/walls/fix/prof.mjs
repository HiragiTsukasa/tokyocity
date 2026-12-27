// self time by function of the cell building (tiles not counted): node prof.mjs place [R]; env N = top
import inspector from 'inspector';const H=await import(process.env.ROOT+'/.github/dev-tools/structures/levels/game/h.mjs');
const s=new inspector.Session();s.connect();const post=(m,p)=>new Promise((r,j)=>s.post(m,p,(e,v)=>e?j(e):r(v)));
const nm=process.argv[2],R=+(process.argv[3]||250);await H.place(nm,R);await H.place(nm,R);   // warm
await post('Profiler.enable');await post('Profiler.setSamplingInterval',{interval:200});await post('Profiler.start');const P=await H.place(nm,R);const {profile:p}=await post('Profiler.stop');
const by=new Map(),id=new Map(p.nodes.map(n=>[n.id,n]));let tot=0;p.samples.forEach((x,i)=>{const n=id.get(x),d=p.timeDeltas[i]/1000;if(n.callFrame.functionName==='(idle)')return;tot+=d;const k=n.callFrame.url.split('/').pop().split('?')[0]+' '+n.callFrame.functionName+':'+(n.callFrame.lineNumber+1);by.set(k,(by.get(k)||0)+d);});
const f=new Map();for(const [k,v] of by){const q=k.split(' ')[0];f.set(q,(f.get(q)||0)+v);}
console.log(nm,'cells',P.cells.length,'total ms',tot.toFixed(0),'longest cell',Math.max(...P.cells.map(c=>c.ms)).toFixed(0));console.log([...f].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>k+' '+(v/tot*100).toFixed(1)+'%').join('  '));for(const [k,v] of [...by].sort((a,b)=>b[1]-a[1]).slice(0,+(process.env.N||16)))console.log('  '+(v/tot*100).toFixed(1).padStart(5)+'%',v.toFixed(0).padStart(6),k);process.exit(0)
