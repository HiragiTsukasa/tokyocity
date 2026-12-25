// usage: node dump_agent.js <agent.jsonl> <out.txt> [maxIn] [maxOut]
const fs=require('fs');const f=process.argv[2];const out=process.argv[3];const mi=+(process.argv[4]||3000);const mo=+(process.argv[5]||2500);
const lines=fs.readFileSync(f,'utf8').split('\n').filter(Boolean);const o=[];let i=0;
function trunc(s,n){s=String(s);return s.length>n?s.slice(0,n)+`\n...[+${s.length-n} chars]`:s}
for(const l of lines){i++;let j;try{j=JSON.parse(l)}catch(e){continue}
  const m=j.message||j;if(!m||!Array.isArray(m.content)){ if(m&&typeof m.content==='string')o.push(`#${i} [${m.role}] ${trunc(m.content,mi)}`);continue}
  for(const c of m.content){
    if(c.type==='text'&&c.text.trim())o.push(`#${i} [${m.role} text] ${trunc(c.text.trim(),mi)}`);
    else if(c.type==='thinking'&&c.thinking&&c.thinking.trim())o.push(`#${i} [thinking] ${trunc(c.thinking.trim(),1500)}`);
    else if(c.type==='tool_use'){let inp=c.input;let s;if(c.name==='Bash')s=inp.command;else if(c.name==='Edit')s=`FILE ${inp.file_path}\n--- OLD\n${inp.old_string}\n+++ NEW\n${inp.new_string}`;else if(c.name==='Write')s=`FILE ${inp.file_path}\n${inp.content}`;else s=JSON.stringify(inp);o.push(`#${i} [tool_use ${c.name}] ${trunc(s,mi)}`)}
    else if(c.type==='tool_result'){let s=c.content;if(Array.isArray(s))s=s.map(x=>x.type==='text'?x.text:`[${x.type}]`).join('\n');o.push(`#${i} [tool_result] ${trunc(s,mo)}`)}
  }}
fs.writeFileSync(out,o.join('\n=====\n'));console.log('blocks',o.length,'bytes',fs.statSync(out).size);
