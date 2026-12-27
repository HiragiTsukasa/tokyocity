// ask.js <place> <file with page function body>: evaluates it (async, has G,W,T) and prints JSON. ROOT
const L = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js'), G = L.G, P = require('./places.json'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => { for (const n of a[0].split(',')) { const p = P[n] || n.split(':').map(Number), H = await G.start({ viewport: { width: +opt('w', 800), height: +opt('h', 500) } });
  try { await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${p[0]}&lon=${p[1]}`, 230000); await H.settle(200000, 4); await H.page.evaluate(L.SURF);
    const r = await H.page.evaluate(new Function('return (async()=>{const G=window.__tw,W=G.world,T=G.traffic;' + fs.readFileSync(a[1], 'utf8') + '})()')); console.log(n, typeof r === 'string' ? r : JSON.stringify(r));
    if (opt('shot')) await H.page.screenshot({ path: opt('shot') }); console.log('errors', H.errs().length, H.errs().slice(0, 3).join(' | ')); } catch (e) { console.log(n, 'FAILED', e.stack.slice(0, 400)); } await H.close(); } process.exit(0); })();
