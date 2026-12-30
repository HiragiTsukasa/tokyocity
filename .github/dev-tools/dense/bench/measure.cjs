// Flicker and cost (see calm and cost in bench.js). The times are those of a software renderer: only the ratios mean something.
module.exports = async (pg, save, log) => {
  const E = (f, a) => pg.evaluate(f, a);
  for (const [n, o] of [['windows', {}], ['curtain', {}], ['house', {}], ['materials', { at: [0, 6] }]]) for (const d of [60, 150]) for (const more of [{}, { fine: 4 }, { raw: true }, { q: 'low' }]) {
    // the box of pixels that lies on the wall: phone picture, lens 71.7 degrees, looked at the middle of the wall
    const H = { windows: [28, 27], curtain: [28, 40], house: [21, 34], materials: [38, 12] }[n], px = 844 / (2 * Math.tan(71.7 / 360 * Math.PI) * d), hw = Math.min(0.45, H[0] * px / 390 * 0.4), hh = H[1] * px / 844 * 0.4;
    const r = await E(([a, b, c]) => window.bench.calm(a, b, c), [n, d, { at: [0, H[1] / 2], box: [0.5 - hw, 0.5 + hw, 0.5 - hh, 0.5 + hh], ...o, ...more }]);
    log('calm', n, d + ' m', JSON.stringify(more), JSON.stringify(r));
  }
  const near = { d: 9, at: [0, 9], nopost: true }, c = { full: ['windows', near], 'the plain material of three.js': ['windows', near, ['LAMBERT']], 'no room': ['windows', near, ['TW_NOROOM']], 'no depth': ['windows', near, ['TW_NODEPTH']], 'no noise': ['windows', near, ['TW_NONOISE']], 'none of the three': ['windows', near, ['TW_NOROOM', 'TW_NODEPTH', 'TW_NONOISE']], low: ['windows', { ...near, q: 'low' }], 'flat wall': ['flat', near], 'flat wall low': ['flat', { ...near, q: 'low' }] };
  log('cost windows', JSON.stringify(await E((l) => window.bench.cost(l), c)));
  const shop = { d: 4.5, at: [0, 2.2], x: 0, w: 900, h2: 506, nopost: true };
  log('cost shop front', JSON.stringify(await E((l) => window.bench.cost(l), { full: ['rooms', shop], 'no room': ['rooms', shop, ['TW_NOROOM']], 'no depth': ['rooms', shop, ['TW_NODEPTH']], low: ['rooms', { ...shop, q: 'low' }], flat: ['flat', shop] })));
  log('cost curtain wall', JSON.stringify(await E((l) => window.bench.cost(l), { full: ['curtain', near], 'no room': ['curtain', near, ['TW_NOROOM']], low: ['curtain', { ...near, q: 'low' }], flat: ['flat', near] })));
  await E(() => window.bench.coming()); log('programs', await E(() => window.bench.programs()));
  log('memory after dropping all', JSON.stringify(await E(() => { let m; for (const n of window.bench.names) { window.bench.look(n); m = window.bench.drop(n); } return m; })));
};
