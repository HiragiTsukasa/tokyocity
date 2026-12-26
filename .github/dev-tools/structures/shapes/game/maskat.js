// node maskat.js <lat> <lon> <x> <z> [r] : the mask of the opened ground around a place (# open, . land) and every record of the cell
// that has a point within r of it (which list, which fields): whose opening is it?
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z, R0] = process.argv.slice(2).map(Number), R = R0 || 8, H = await G.start({ dpr: 1 });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await H.page.waitForTimeout(2000); await H.settle(200000, 4);
    const out = await H.page.evaluate(([X, Z, R]) => {
      const G = window.__tw, w = G.world, c = w.cellAt(X, Z), res = { cell: c ? c.key : null, rows: [], near: [] };
      if (!c) return res;
      const t = c.cutMat && c.cutMat.cut.tex.value, d = t && t.image.data, S = t ? t.image.width : 0;
      res.S = S; res.rect = [c.x0, c.z0, c.x1, c.z1];
      if (d) {
        const hx = (c.x1 - c.x0) / (S - 1), hz = (c.z1 - c.z0) / (S - 1);
        for (let z = Z - R; z <= Z + R + 1e-6; z += 0.5) { let s = ''; for (let x = X - R; x <= X + R + 1e-6; x += 0.5) { const i = Math.round((x - c.x0) / hx), j = Math.round((z - c.z0) / hz), v = i < 0 || j < 0 || i >= S || j >= S ? 255 : d[j * S + i]; s += v < 128 ? '#' : v < 140 ? ':' : '.'; } res.rows.push(s + ' z=' + z.toFixed(1)); }
      }
      const seen = new Set(), nearPts = (p) => { if (!p || !(p.length >= 2) || typeof p[0] !== 'number') return false; for (let k = 0; k + 1 < p.length; k += 2) if (Math.abs(p[k] - X) < R && Math.abs(p[k + 1] - Z) < R) return true; return false; };
      const brief = (o) => { const b = {}; for (const k in o) { const v = o[k]; if (typeof v === 'number') b[k] = +v.toFixed(2); else if (typeof v === 'string' || typeof v === 'boolean') b[k] = v; else if (v && v.length !== undefined && typeof v[0] === 'number') b[k] = 'n' + v.length; else if (v && typeof v === 'object') b[k] = '{' + Object.keys(v).slice(0, 6).join(',') + '}'; } return b; };
      const walk = (o, path, depth) => {
        if (!o || typeof o !== 'object' || seen.has(o) || depth > 3) return; seen.add(o);
        if (Array.isArray(o)) { for (let i = 0; i < o.length && i < 4000; i++) walk(o[i], path + '[' + i + ']', depth + 1); return; }
        if (ArrayBuffer.isView(o)) return;
        let hit = false;
        for (const k of ['pts', 'p', 'ring', 'poly', 'outline']) if (nearPts(o[k])) hit = true;
        if (typeof o.x === 'number' && typeof o.z === 'number' && Math.abs(o.x - X) < R && Math.abs(o.z - Z) < R) hit = true;
        if (hit && res.near.length < 60) res.near.push([path, brief(o)]);
        for (const k in o) { const v = o[k]; if (v && typeof v === 'object' && !ArrayBuffer.isView(v) && k !== 'lat' && k !== 'group' && k !== 'meshes' && k !== 'cutMat' && k !== 'bldMesh') walk(v, path + '.' + k, depth + 1); }
      };
      walk(c, 'cell', 0);
      res.keys = Object.keys(c).filter((k) => c[k] && (c[k].length || typeof c[k] === 'object')).map((k) => k + (c[k].length !== undefined ? ':' + c[k].length : ''));
      res.floor = [w.floorY(X, Z, 100), w.terrainY ? w.terrainY(X, Z) : null, w.groundY(X, Z)];
      return res;
    }, [X, Z, R]);
    console.log('cell', out.cell, 'S', out.S, 'rect', JSON.stringify(out.rect), 'floor/terrain/ground', JSON.stringify(out.floor)); console.log(out.rows.join('\n')); console.log((out.keys || []).join(' '));
    for (const n of out.near) console.log(n[0], JSON.stringify(n[1]));
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 500)); }
  await H.close(); process.exit(0);
})();
