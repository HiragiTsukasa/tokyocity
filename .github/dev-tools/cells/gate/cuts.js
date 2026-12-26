// What is opened below in the real models around a place, as numbers. usage: ROOT=… node cuts.js <out.json> lat lon [query]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [out, lat, lon, q = 'q=low'] = process.argv.slice(2);
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 }, init: process.env.NOHELP ? 'const OW = Worker; window.Worker = function (u, o) { if (/helperworker/.test(String(u))) throw new Error("no helper"); return new OW(u, o); };' : undefined });
  await H.boot(`autostart=1&nosave=1&${q}&lat=${lat}&lon=${lon}`, 240000);
  const D = await H.page.evaluate(async (RE) => {
    const G = window.__tw, pl = G.plateau, t0 = performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rest = async () => {     for (let same = 0; performance.now() - t0 < 200000 && same < 10;) { await sleep(500); same = pl._queue.length || pl.jobs.size || pl._wallDirty.size || pl._seatDirty.size || pl._shown.some((t) => t.look || (t.late && t.late.length)) || pl._shown.length < 3 ? 0 : same + 1; } };
    await rest();
    // decided anew with all of the map there (the order in which it came in no longer matters)
    if (RE) { for (const t of pl._shown) if (t.seen) { t.seen.fill(0); t.wRev = -1; if (t.wi !== undefined) t.wi = 0; pl._wallDirty.add(t); } await sleep(300); await rest(); }
    const o = { wait: Math.round(performance.now() - t0), tiles: {} }, r2 = (v) => v === undefined || v === null ? null : Math.round(v * 100) / 100, ar = (a) => a ? Array.from(a, r2) : null;
    const h = (a) => { let H = 2166136261; for (const v of a) H = Math.imul(H ^ Math.round(v * 20), 16777619) >>> 0; return H; };
    for (const t of pl._shown) {
      const T = o.tiles[t.key] = { n: t.cv ? t.cv.length : -1, cv: t.cv ? Array.from(t.cv).map((v, i) => v > 1 ? i + ':' + v : '').filter(Boolean).join(' ') : '', seat: h(t.seat || []), cut: {}, tris: t.meshes.reduce((s, m) => s + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count), 0), liner: t.liner ? t.liner.geometry.attributes.position.count : 0 };
      if (t.cut) for (const [i, C] of t.cut) T.cut[i] = { kind: C.kind, lim: C.lim, nc: C.cells.length, cells: h(C.cells), seat: r2(t.seat[i]), rails: r2(C.rails), bed: C.bed ? C.bed.length / 3 : 0, slid: ar(C.slid), y0: C.plan ? C.plan.ways.map((W) => r2(W.y0)) : [r2(C.y0)], floor: r2(C.floor), lines: ar(C.lines), lids: C.lids ? C.lids.length : 0, posts: C.roof ? ar(C.roof.posts) : null, beams: C.roof ? ar(C.roof.beams) : null, geo: C.roof && C.roof.geo ? ar(C.roof.geo.pos) : null, box: Array.from(t.bld.slice(i * 12, i * 12 + 5), r2), late: !!C.late, lifts: C.lifts ? C.lifts.reduce((s, v, k) => s + (k & 1 ? v.length / 2 : 0), 0) : 0, plain: C.plain ? C.plain.reduce((s, v, k) => s + (k & 1 ? v.length / 4 : 0), 0) : 0 };
    }
    return o;
  }, !!process.env.RE);
  D.errors = H.log.errors; D.warns = H.log.warns;
  fs.writeFileSync(out, JSON.stringify(D)); console.log(out.replace(/.*\//, ''), 'tiles', Object.keys(D.tiles).length, 'cuts', Object.values(D.tiles).reduce((s, t) => s + Object.keys(t.cut).length, 0), 'errors', D.errors.length, D.errors.slice(0, 2), 'warnings', D.warns.length, 'wait', D.wait);
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', out, e.message.slice(0, 300)); process.exit(1); });
