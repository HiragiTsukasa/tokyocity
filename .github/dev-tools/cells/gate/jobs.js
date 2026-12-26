// cost of the questions to the helper worker about the real models. usage: ROOT=… node jobs.js lat lon
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon] = process.argv.slice(2);
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 }, init: `
    window.__J = []; const it = setInterval(() => { const pl = window.__tw && window.__tw.plateau; if (!pl || !pl._survey) return; clearInterval(it);
      const o = pl._survey; pl._survey = function (t, L, ask, on, rails) { const q = performance.now(), r = o.call(this, t, L, ask, on, rails); window.__J.push([t.key, on ? (rails.some((v) => v !== undefined) ? 3 : 2) : 1, ask.length / 2, +(performance.now() - q).toFixed(1), t.hm.data.length, t.segs.length, L.ways.length, L.ways.houses.length, on ? on.reduce((s, m) => s + (m ? m.on.length + (m.up === m.on ? 0 : m.up.length) : 0), 0) : 0]); return r; };
      const l = pl._late; window.__L = []; pl._late = function (t) { if (!t.late || !t.late.length) return false; const q = performance.now(), r = l.call(this, t); window.__L.push(+(performance.now() - q).toFixed(1)); return r; };
    }, 5);` });
  await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 240000); await H.settle(120000, 6);
  const J = await H.page.evaluate(() => [window.__J, window.__L]);
  const s = {}; for (const j of J[0]) { const r = s[j[1]] || (s[j[1]] = [0, 0, 0]); r[0]++; r[1] = +(r[1] + j[3]).toFixed(1); r[2] = Math.max(r[2], j[3]); }
  console.log(process.env.ROOT.split('/').pop(), 'round: [questions, ms, longest]', JSON.stringify(s), 'late', J[1].length, 'ms', J[1].reduce((a, b) => a + b, 0).toFixed(1), 'longest', Math.max(0, ...J[1]));
  for (const j of J[0].sort((a, b) => b[3] - a[3]).slice(0, 5)) console.log('  ', JSON.stringify(j));
  await H.close(); process.exit(0);
})();
