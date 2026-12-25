// Evaluates a script file in the running game: node probe.js <place[,place…]> <file.js> [--q high] [--plateau 0|1] [--mobile]
// The file holds the body of an async function (G, W, P, T, S, wait) that returns something printable.
const { args, boot } = require('./lib.js');
const fs = require('fs'), o = args(process.argv), src = (o.opt('lines', '') ? 'window.__lines = ' + JSON.stringify(o.opt('lines', '')) + ';\n' : '') + (o.opt('pts', '') ? 'const PTS = ' + JSON.stringify(o.opt('pts', '').split(';').map((q) => q.split(',').map(Number))) + ';\n' : '') + fs.readFileSync(o.pos[1], 'utf8');
(async () => {
  for (const name of o.pos[0].split(',')) {
    let H;
    try {
      H = await boot(name, o);
      const r = await H.page.evaluate(async (src) => {
        const G = window.__tw, wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const f = new Function('G', 'W', 'P', 'T', 'S', 'wait', 'return (async () => {' + src + '})()');
        return f(G, G.world, G.props, G.traffic, window.__surf, wait);
      }, src);
      console.log(name, typeof r === 'string' ? r : JSON.stringify(r, null, o.flag('verbose') ? 1 : 0));
      const e = H.errs(); if (e.length) console.log(name, 'errors', e.length, e.slice(0, 3).join(' | '));
    } catch (e) { console.log(name, 'FAILED', e.stack || e.message, H ? H.errs().slice(0, 4).join('\n') : ''); }
    if (H) await H.close();
  }
})();
