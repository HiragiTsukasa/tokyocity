const fs=require('fs');const f=process.argv[2];const mc=+(process.argv[3]||4000);
const lines=fs.readFileSync(f,'utf8').split('\n').filter(Boolean);let i=0;
for(const l of lines){i++;let j;try{j=JSON.parse(l)}catch(e){continue}
  const m=j.message||j;if(!m||m.role!=='assistant'||!Array.isArray(m.content))continue;
  for(const c of m.content){if(c.type==='text'&&c.text.trim())console.log(`#${i} [text] `+c.text.trim().slice(0,mc)+'\n-----');
    else if(c.type==='tool_use'&&/^Task(Create|Update)$/.test(c.name))console.log(`#${i} [task] `+JSON.stringify(c.input)+'\n-----');}}
