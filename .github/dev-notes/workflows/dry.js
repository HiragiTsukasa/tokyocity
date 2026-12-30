// dry run of a workflow script with stub agents: prints label:model:length:hash of every call
const fs=require('fs'), crypto=require('crypto');
const [file, argsJson] = process.argv.slice(2);
const run = async (path) => { const s=fs.readFileSync(path,'utf8').replace('export const meta','const meta'); const calls=[];
  const agent=async(p,o)=>{ calls.push(o.label+':'+(o.model||'inherit')+':'+p.length+':'+crypto.createHash('md5').update(p+JSON.stringify(Object.keys(o).sort())+(o.model||'')).digest('hex').slice(0,8));
    if(/fidelity|^rooms|safety|cost|review/.test(o.label)) return {findings:[{id:'X1',where:'w',what:'x',evidence:'e',severity:'high',repair:'r'}],right:'r',not_checked:'n',summary:'s'};
    if(/verify/.test(o.label)) return {commit:'c',verdict:'release',finished:true}; return {commit:'c'.repeat(40),report:'r',summary:'s',open:'o',finished:true}; };
  const parallel=async(ts)=>Promise.all(ts.map(t=>Promise.resolve().then(t).catch(e=>{console.log('ERR',e.message);return null})));
  const f=new Function('args','agent','parallel','phase','log','return (async()=>{'+s+'\n})()'); const r=await f(JSON.parse(argsJson),agent,parallel,()=>{},()=>{}); return {calls,keys:Object.keys(r||{})}; };
run(file).then(r=>{ console.log(r.calls.join('\n')); console.log('returns:',r.keys.join(',')); }).catch(e=>console.log('FAIL',e.message));
