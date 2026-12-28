import * as C from './cells.mjs';import fs from 'fs';
const P=await C.setup(process.argv[2]);fs.writeSync(1,'\n@@MARK\n');C.build(P,(c,p)=>p(c));fs.writeSync(1,'\n@@END\n');
