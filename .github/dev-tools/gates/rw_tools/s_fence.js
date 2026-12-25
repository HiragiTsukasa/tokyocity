// fences and decks near a place, and pictures of it. args: x,z[,r]
module.exports = async (H, page, u, args) => {
  for (const s of args.filter((v) => /^-?[\d.]+,-?[\d.]+/.test(v))) {
    const [x, z, r] = s.split(',').map(Number);
    const q = await page.evaluate(([x, z, R]) => {
      const W = window.__tw.world, out = { terr: +W.terrainY(x, z).toFixed(2), fences: [], decks: [], tracks: [] };
      const D = (p, i) => { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = ex * ex + ez * ez || 1; let t = ((x - ax) * ex + (z - az) * ez) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(ax + ex * t - x, az + ez * t - z); };
      for (const c of W.cells.values()) {
        for (const [nm, L] of [['fence', c.fences], ['barrier', c.barriers.filter((b) => !c.fences.includes(b))], ['maybe', c.maybe]]) for (const f of L) { const p = f.pts; if (!p || p.length < 4) continue; let b = 1e9; for (let i = 0; i + 3 < p.length; i += 2) b = Math.min(b, D(p, i)); if (b < R) out.fences.push([nm, +b.toFixed(2), 'di', f.di, 'guard', !!f.guard, 'on', f.on ? f.on.map((k) => { try { const q = c.tw.crossing(k); return k + (q.apart ? ':apart' : ':level') + JSON.stringify(q).slice(0, 140); } catch (e) { return k + '?'; } }) : null, 'y', f.y ? [Math.min(...f.y).toFixed(2), Math.max(...f.y).toFixed(2)] : null, 'n', p.length / 2, 'from', p[0].toFixed(1) + ',' + p[1].toFixed(1), 'to', p[p.length - 2].toFixed(1) + ',' + p[p.length - 1].toFixed(1)]); }
        for (const d of c.decks) { if (d.ring) continue; const p = d.pts; let b = 1e9, at = 0; for (let i = 0; i + 3 < p.length; i += 2) { const q = D(p, i); if (q < b) { b = q; at = i / 2; } } if (b < R) out.decks.push([+b.toFixed(1), d.rail ? 'rail' : d.path ? 'path' : 'road', (d.rd.name || d.rd.cls || ''), 'y', d.ey[at].toFixed(2), 'th', d.th.toFixed(2), 'l/r', d.l.toFixed(1), d.r.toFixed(1)]); }
        for (const rd of c.roads) { if (rd.cls !== 'rail' && rd.cls !== 'transit') continue; const p = rd.pts; let b = 1e9, at = 0; for (let i = 0; i + 3 < p.length; i += 2) { const q = D(p, i); if (q < b) { b = q; at = i / 2; } } if (b < R) out.tracks.push([+b.toFixed(1), rd.cls, rd.name || '', 'bridge', rd.bridge, 'tunnel', rd.tunnel, 'layer', rd.layer, 'di', rd.di, 'on', rd.on ? rd.on[at] : null, 'line', rd.line ? rd.line.y[Math.min(rd.line.y.length - 1, at)].toFixed(2) : null]); }
      }
      out.decks.sort((a, b) => a[0] - b[0]); out.fences.sort((a, b) => a[1] - b[1]); out.tracks.sort((a, b) => a[0] - b[0]);
      return out;
    }, [x, z, r || 6]);
    console.log(s, 'terrain', q.terr); for (const k of ['fences', 'decks', 'tracks']) for (const e of q[k].slice(0, 14)) console.log('   ', k, JSON.stringify(e));
  }
};
