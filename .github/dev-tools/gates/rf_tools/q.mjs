// client: q.mjs step step …   step = a:<area> | t:<name>:<lat>,<lon> | s:<name>  (area pictures, tour pictures, seating probe)
import fs from 'fs';
const B = '/tmp/claude-0/s/543019230490/scratchpad/rf/', post = async (o) => { const r = await fetch('http://127.0.0.1:7391/', { method: 'POST', body: JSON.stringify(o), signal: AbortSignal.timeout(900000) }); const t = await r.text(); try { return JSON.parse(t); } catch (e) { return t; } };
const seat = async (nm) => { const t = Date.now(), r = await post({ op: 'evalfile', file: B + 'tools/seat.js', arg: { r: 300 } }); fs.writeFileSync(B + 'out/seat_' + nm + '.json', typeof r === 'string' ? r : JSON.stringify(r)); console.log('  seat', nm, r.tally ? JSON.stringify(r.tally) : String(r).slice(0, 300), ((Date.now() - t) / 1000).toFixed(0) + ' s'); };
const quiet = (on) => post({ op: 'eval', src: `clearInterval(window.__nr); if (${on}) window.__nr = setInterval(() => { window.__tw.noRender = true; }, 50); else window.__tw.noRender = false; return 1;` });
const areas = (await import('node:module')).createRequire(import.meta.url)('./areas.js');
for (const s of process.argv.slice(2)) {
  const [k, nm, ll] = s.split(':'), t0 = Date.now();
  if (k === 'a') { await quiet(true); const g = await post({ op: 'go', at: areas[nm].at }); await quiet(false); await post({ op: 'settle', quiet: 2 }); console.log(nm, 'go', JSON.stringify(g).slice(0, 100), ((Date.now() - t0) / 1000).toFixed(0) + ' s'); const r = await post({ op: 'area', name: nm, sw: 900, stay: true }); console.log(new Date().toISOString().slice(11, 19), nm, 'settled', r.settled, ((Date.now() - t0) / 1000).toFixed(0) + ' s', typeof r === 'string' ? r.slice(0, 400) : JSON.stringify(r.shots)); await seat(nm); }
  else if (k === 't') { const at = ll.split(',').map(Number); await quiet(true); const g = await post({ op: 'go', at }); await quiet(false); await post({ op: 'settle', quiet: 2 }); const y = await post({ op: 'evalfile', file: B + 'tools/yaw.js' }); if (typeof y === 'string') { console.log(nm, y.slice(0, 300)); continue; }
    const r = await post({ op: 'shots', prefix: 't_' + nm + '_', sheet: '_t_' + nm, sw: 900, cols: 2, shots: [{ n: 'g0', player: y.p, toward: y.g0 }, { n: 'g1', player: y.p, toward: y.g1 }, { n: 'o', cam: [...y.ob, 55], look: [...y.p, 4] }] }); console.log(new Date().toISOString().slice(11, 19), 't', nm, 'settled', g.settled, ((Date.now() - t0) / 1000).toFixed(0) + ' s', JSON.stringify(y), typeof r === 'string' ? r.slice(0, 400) : ''); await seat(nm); }
  else if (k === 's') await seat(nm);
}
