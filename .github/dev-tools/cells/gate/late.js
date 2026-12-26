// cost of the questions to the helper worker about the real models. usage: ROOT=… node jobs.js lat lon
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon] = process.argv.slice(2);
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 }, init: `
    window.__J = []; const it = setInterval(() => { const pl = window.__tw && window.__tw.plateau; if (!pl || !pl._survey) return; clearInterval(it);
      const l = pl._late; window.__L = []; pl._late = function (t) { if (!t.late || !t.late.length) return false; const q = performance.now(), w = t.late[t.late.length - 1][1].late ? 1 : 0, r = l.call(this, t); window.__L.push([w + ' ' + t.key, +(performance.now() - q).toFixed(1)]); return r; };
    }, 5);` });
  await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 240000); await H.settle(120000, 6);
  const J = await H.page.evaluate(() => [window.__J, window.__L]);
  console.log(process.env.ROOT.split('/').pop(), 'late', J[1].length, 'ms', J[1].reduce((a, b) => a + b[1], 0).toFixed(1), JSON.stringify(J[1].sort((a, b) => b[1] - a[1]).slice(0, 8)));
  await H.close(); process.exit(0);
})();
