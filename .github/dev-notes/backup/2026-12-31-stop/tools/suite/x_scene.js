const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
(async () => {
  const H = await start({ viewport: { width: 640, height: 360 } });
  const pg = H.page;
  await H.boot(process.argv[2] || 'autostart=1&nosave=1&q=low'); await H.settle(240000, 4);
  const info = await pg.evaluate(() => { const G = window.__tw; const out = [];
    const walk = (o, d) => { if (d > 3) return; const g = o.geometry; out.push('  '.repeat(d) + (o.type || '?') + ' name=' + (o.name || '') + ' vis=' + o.visible + (g ? ' tris=' + ((g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3 | 0) + ' side=' + (Array.isArray(o.material) ? o.material.map((m) => m.side).join('/') : o.material && o.material.side) : '') + ' kids=' + o.children.length + (o.userData && Object.keys(o.userData).length ? ' ud=' + Object.keys(o.userData).join(',') : '')); if (out.length < 140) for (const c of o.children) walk(c, d + 1); };
    walk(G.scene, 0);
    const p = G.plateau; const keys = Object.keys(p).filter((k) => p[k] && p[k].isObject3D);
    const t = [...p.tiles.values()].find((t) => t.state === 3);
    const cell = [...G.world.cells.values()][0];
    return { tree: out, plateauObjs: keys, tileKeys: t ? Object.keys(t) : null, tileMeshes: t && t.meshes ? t.meshes.length : null, cellKeys: Object.keys(cell), cellMeshes: cell.meshes ? (Array.isArray(cell.meshes) ? cell.meshes.map((m) => m.name || m.type) : Object.keys(cell.meshes)) : null }; });
  console.log(info.tree.join('\n')); console.log(JSON.stringify({ plateauObjs: info.plateauObjs, tileKeys: info.tileKeys, tileMeshes: info.tileMeshes, cellKeys: info.cellKeys, cellMeshes: info.cellMeshes }));
  await H.close();
})();
