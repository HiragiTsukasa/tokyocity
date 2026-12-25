// usage: node digest.js <agent.jsonl> [mode] [from] [to] [maxChars]
// mode: texts | calls | all ; from/to: index range of events
const fs=require('fs');const f=process.argv[2];const mode=process.argv[3]||'texts';
const from=+(process.argv[4]||0);const to=+(process.argv[5]||1e9);const mc=+(process.argv[6]||1500);
const lines=fs.readFileSync(f,'utf8').split('\n').filter(Boolean);
let i=0;
for(const l of lines){let o;try{o=JSON.parse(l)}catch(e){continue}
  const m=o.message||o;if(!m||!Array.isArray(m.content)){ if(m&&typeof m.content==='string'&&m.role==='user'){ if(i>=from&&i<=to&&mode!=='calls') console.log(`#${i} [user-str ${o.timestamp||''}] `+m.content.slice(0,mc)); i++;} continue;}
  for(const c of m.content){
    const idx=i++; if(idx<from||idx>to)continue;
    if(c.type==='text'&&c.text.trim()){ if(mode!=='calls') console.log(`#${idx} [${m.role}-text ${o.timestamp||''}] `+c.text.trim().slice(0,mc)); }
    else if(c.type==='tool_use'){ if(mode==='texts')continue; const inp=c.input||{}; let s='';
      if(c.name==='Bash')s=(inp.description||'')+' :: '+(inp.command||'');
      else if(c.name==='Edit')s=inp.file_path+' :: OLD '+String(inp.old_string||'').slice(0,200)+' :: NEW '+String(inp.new_string||'').slice(0,mode==='all'?mc:300);
      else if(c.name==='Write')s=inp.file_path+' :: ('+String(inp.content||'').length+' chars)';
      else s=JSON.stringify(inp);
      console.log(`#${idx} [call ${c.name} ${o.timestamp||''}] `+s.slice(0,mc)); }
    else if(c.type==='tool_result'){ if(mode!=='all')continue; let t='';
      if(typeof c.content==='string')t=c.content;else if(Array.isArray(c.content))t=c.content.map(x=>x.type==='text'?x.text:'['+x.type+']').join('\n');
      console.log(`#${idx} [result] `+t.slice(0,mc)); }
  }}
console.log('TOTAL events',i);
