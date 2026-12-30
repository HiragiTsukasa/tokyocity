// What the browser tests here have in common: a checkout on the local servers, an emulated phone, the game settled at a place
//   const { pg, errs, end, T } = await open(<root dir under perfab>, [lat, lon], <low|mid>, { scale, extra })
const PA = process.env.PERFAB || '/tmp/claude-0/s/543019230490/scratchpad/perfab/', TO = PA + 'tools/', fs = require('fs'), { startNet } = require(TO + 'net.js'), { STAT } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { chromium, devices } = require('playwright');
exports.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
exports.PL = { tokyo: [35.6812, 139.7671], shibuya: [35.6580, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], setagaya: [35.6460, 139.6530], okutama: [35.8090, 139.0960], nihombashi: [35.6840, 139.7744], tachikawa: [35.6980, 139.4137], rainbow: [35.6390, 139.7605], daiba: [35.6325, 139.7735], hakozaki: [35.6822, 139.7870], ohashi: [35.6520, 139.6880], asukayama: [35.7505, 139.7385], tamacenter: [35.6250, 139.4240], shinagawa: [35.6285, 139.7388], kinshicho: [35.6967, 139.8140], mejirodai: [35.7170, 139.7230] };
exports.settle = async (pg, most, quiet) => { let last = '', since = Date.now(); const t0 = Date.now(); while (Date.now() - t0 < most) { await exports.sleep(400); const s = await pg.evaluate(STAT).catch(() => null); if (!s) continue; const key = [s.cells, s.loading, s.pl && [s.pl.loaded, s.pl.rebuilt, s.pl.tris]].join('|'); if (key !== last || s.loading || !s.cells) { last = key; since = Date.now(); } else if (Date.now() - since > quiet) return true; } return false; };
exports.open = async (root, L, q, o = {}) => {
  const N = await startNet({ root: PA + root, kbps: o.kbps || 200000, rtt: o.rtt || 1 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(TO + 'spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: o.scale || 1 }), pg = await ctx.newPage(), errs = []; await ctx.addInitScript({ path: TO + 'init.js' });
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${q}&lat=${L[0]}&lon=${L[1]}${o.extra || ''}`);
  await exports.settle(pg, o.most || 110000, o.quiet || 6000);
  return { pg, errs, N, end: async () => { await br.close(); N.close(); process.exit(0); } };
};
