// prints the last N real user-typed messages of a session JSONL (text only, truncated)
const fs=require('fs');const readline=require('readline');
const f=process.argv[2];const N=+(process.argv[3]||12);
const out=[];
const rl=readline.createInterface({input:fs.createReadStream(f),crlfDelay:Infinity});
rl.on('line',l=>{let o;try{o=JSON.parse(l)}catch(e){return}
  if(o.type!=='user'||o.isSidechain)return;const m=o.message;if(!m)return;
  let t='';if(typeof m.content==='string')t=m.content;else if(Array.isArray(m.content)){for(const c of m.content){if(c.type==='text')t+=c.text+'\n';}}
  t=t.trim();if(!t)return;if(o.isMeta)return;
  out.push({ts:o.timestamp,t:t.slice(0,700)});});
rl.on('close',()=>{for(const o of out.slice(-N))console.log('---',o.ts,'\n'+o.t)});
