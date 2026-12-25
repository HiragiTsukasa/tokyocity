const TW = require('/tmp/claude-0/s/543019230490/scratchpad/ts/tools/tw.js'), { list } = require('./watertiles.js');
const B = TW.load({});
for (const t of list) B.tile(t.tx, t.ty);
