// usage: node tail_agent.js <agent.jsonl> [nTexts] [maxChars] — prints the last assistant text blocks (and TaskCreate/TaskUpdate calls) of an agent transcript
const fs=require('fs');const f=process.argv[2];const n=+(process.argv[3]||12);const mc=+(process.argv[4]||1800);
const lines=fs.readFileSync(f,'utf8').split('\n').filter(Boolean);const out=[];
for(const l of lines){let o;try{o=JSON.parse(l)}catch(e){continue}
  const m=o.message||o;if(!m||m.role!=='assistant'||!Array.isArray(m.content))continue;
  for(const c of m.content){if(c.type==='text'&&c.text.trim())out.push('[text] '+c.text.trim());
    else if(c.type==='tool_use'&&/^Task(Create|Update)$/.test(c.name))out.push('[task] '+JSON.stringify(c.input));}}
console.log('total blocks',out.length);for(const t of out.slice(-n))console.log('-----\n'+t.slice(0,mc));
