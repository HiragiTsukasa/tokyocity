// node sigtiles.mjs : of the signals of js/signals.js, how many lie in a map tile that has structure shapes (only there the span builder runs and draws them)
import fs from 'fs';
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(ROOT + 'js/' + f + '.js');
const { SIGNALS } = await import(ROOT + 'js/signals.js?v=7');
const S = globalThis.TWStruct, disk = p => Promise.resolve(fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null);
const store = new S.Store({ base: ROOT + 'data/struct/', fetch: disk, keep: 400 });
let withT = 0, none = 0; const out = [];
for (const s of SIGNALS) { const t = S.tileAt(s[0], s[1]), T = await store.load(Math.floor(t[0]), Math.floor(t[1])); if (T && T.shapes) withT++; else { none++; out.push([Math.round(s[0]), Math.round(s[1])]); } }
console.log('signals', SIGNALS.length, 'in a tile with shapes', withT, 'without', none, JSON.stringify(out).slice(0, 900));
