// Where do the standing props stand? For every prop of the loaded cells: its base height (taken from the vertices in the
// drawn geometry) against world.groundY at its foot and against the surface that is drawn there; tilt of its top; wires.
// On the baseline (no rec.items) the builder calls are recorded while all cells are regenerated.
// usage: node t_props.js place[,place…] [--q high] [--plateau 0|1] [--mobile] [--list]     (ROOT=… for the baseline)
const { args, boot } = require('./lib.js');
const o = args(process.argv);
(async () => {
  for (const name of o.pos[0].split(',')) {
    let H;
    try {
      H = await boot(name, o);
      const r = await H.page.evaluate(async (list) => {
        const G = window.__tw, W = G.world, P = G.props, S = window.__surf, K = ['?', 'signal', 'lamp', 'pole', 'vending', 'sign/box', 'tree', 'pylon', 'rail', 'hedge', 'wall'];
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        while (P.queue.length || P._job) await wait(200);
        await wait(300);
        const rows = [], res = {}, wires = { n: 0, low: [], end: [], thr: [] };
        const cells = [...W.cells.values()].filter((c) => P.recs.has(c.key));
        const isNew = !!(P.recs.values().next().value || {}).items;
        if (isNew) {
          // rec.items: { t (kind), x, z, y (base), n0, n1 (vertices in the solid mesh), top (height of the highest vertex over the base) }
          for (const c of cells) {
            const rec = P.recs.get(c.key), sm = rec.solid, p = sm ? sm.geometry.attributes.position.array : null;
            const TOP = { 1: [6.6, 3.2], 3: [9.2], 4: [1.83], 6: null };      // (nominal height of the highest vertex over the base, to read the base from the drawn vertices)
            const I = rec.items;
            for (let o = 0; o < I.length; o += 11) {
              const t = I[o]; let hi = -Infinity, lo = Infinity, cyl = NaN;
              for (let i = I[o + 5]; i < I[o + 6]; i++) { const y = p[i * 3 + 1]; if (y > hi) hi = y; if (y < lo) lo = y; }
              const T = TOP[t]; let base = I[o + 3];
              if (T) { let bd = Infinity; for (const h of T) { const d = Math.abs(hi - h - I[o + 3]); if (d < bd) { bd = d; base = hi - h; } } if (t === 1 && bd > 0.2) base = I[o + 3]; }
              if (t === 1 && lo > I[o + 3] + 1) base = hi - 3.102;      // (the head of a pedestrian signal on somebody else's pole)
              rows.push({ t, x: I[o + 1], z: I[o + 2], base, y: I[o + 3], lo, tilt: 0, deck: I[o + 4], cell: c.key });
            }
          }
        } else {
          // regenerate with recorders on the builder
          const M = Object.getPrototypeOf(P.S), rec = [], org = { cyl: M.cyl, hbox: M.hbox, tpl: M.tpl };
          const ys = (mb, a, b, f) => { let s = 0, n = 0, lo = Infinity, hi = -Infinity; for (let i = a; i < b; i++) { if (f && !f(i - a)) continue; const y = mb.pos[i * 3 + 1]; s += y; n++; if (y < lo) lo = y; if (y > hi) hi = y; } return { m: s / n, lo, hi }; };
          M.cyl = function (x, y0, z, r0, r1, h, sides) { const a = this.n; org.cyl.call(this, x, y0, z, r0, r1, h, sides); if (this !== P.S || y0 > 0.01) return; const top = ys(this, a, this.n, (i) => i & 1), bot = ys(this, a, this.n, (i) => !(i & 1));
            rec.push({ t: h === 6.6 ? 1 : h === 3.2 ? 1 : h === 8.2 ? 2 : h === 9.2 ? 3 : 0, x, z, base: top.m - h, y: top.m - h, lo: bot.hi, tilt: top.hi - top.lo }); };
          M.hbox = function (x, y0, z, tx, tz, hw, h, hd, nb) { const a = this.n; org.hbox.call(this, x, y0, z, tx, tz, hw, h, hd, nb); if (this !== P.S || y0 > 0.01) return; const q = ys(this, a, this.n, (i) => this.pos[(a + i) * 3 + 1] > -1e9);
            const t = h === 1.83 ? 4 : h === 0.86 ? 8 : h === 0.22 ? 9 : 5; rec.push({ t, x, z, base: (q.lo + q.hi - h) / 2, y: (q.lo + q.hi - h) / 2, lo: q.lo, tilt: q.hi - q.lo - h }); };
          M.tpl = function (T, x, y, z, s, sy, rot, tint) { const a = this.n; org.tpl.call(this, T, x, y, z, s, sy, rot, tint); if (this !== P.S) return; const b = this.pos[a * 3 + 1]; rec.push({ t: 6, x, z, base: b, y: b, lo: b, tilt: 0 }); };
          for (const c of cells) P.regenerate(c);
          while (P.queue.length || P._job) await wait(200);
          Object.assign(M, org);
          rows.push(...rec);
        }
        for (const q of rows) {
          const g = W.groundY(q.x, q.z, q.deck === undefined || q.deck !== q.deck ? W.terrainY(q.x, q.z) : q.y), d = S.at(q.x, q.z, q.y - 3, q.y + 1.2);
          const k = K[q.t] || q.t, R = res[k] || (res[k] = { n: 0, base: [], drawn: [], sunk: [], tilt: [], bad: [] });
          R.n++; R.base.push(q.base - g); if (d === d) R.drawn.push(q.base - d); R.sunk.push(q.lo - g); R.tilt.push(q.tilt);
          if (Math.abs(q.base - g) > 0.03 && R.bad.length < 12) R.bad.push([+q.x.toFixed(1), +q.z.toFixed(1), +(q.base - g).toFixed(3), +(q.base - d).toFixed(3)]);
        }
        const out = { cells: cells.length, props: rows.length }; let ok = 0, all = 0;
        for (const k in res) { const R = res[k], p = (a) => { const q = S.pct(a); return [q.min, q.p5, q.p50, q.p95, q.max]; }; const in3 = R.base.filter((v) => Math.abs(v) <= 0.03).length; ok += in3; all += R.n; out[k] = { n: R.n, within3cm: +(in3 / R.n * 100).toFixed(1), base_minus_groundY: p(R.base), base_minus_drawn: p(R.drawn), lowest_minus_groundY: p(R.sunk), tilt: p(R.tilt) }; if (list) out[k].bad = R.bad; }
        out.within3cm = +(ok / all * 100).toFixed(1);
        // vertices of all solid props that lie below / above the drawn ground
        return out;
      }, o.flag('list'));
      console.log(name, 'cells', r.cells, 'props', r.props, 'within 3 cm of groundY:', r.within3cm + ' %');
      for (const k in r) if (typeof r[k] === 'object') console.log('   ', k.padEnd(9), JSON.stringify(r[k]));
      const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 3).join(' | '));
    } catch (e) { console.log(name, 'FAILED', e.stack || e.message, H ? H.errs().slice(0, 4).join('\n') : ''); }
    if (H) await H.close();
  }
})();
