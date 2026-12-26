// node t_signals.mjs : known answers for js/signals.js (the mast beside its track, clear of the next one, the head towards the train that comes)
const ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes/';
const { SIGNALS, buildSignals } = await import(ROOT + 'js/signals.js?v=7');
const mk = () => { const F = []; let c = ''; return { F, ink(k) { c = k; return this; }, face(P, nx, ny, nz) { F.push({ c, P, n: [nx, ny, nz] }); }, both(P, nx, ny, nz) { F.push({ c, P, n: [nx, ny, nz], both: 1 }); }, bar(a, b, w, h, f) { F.push({ c, bar: [a, b, w, h, f] }); } }; };
const INK = { pole: 'pole', board: 'board', dark: 'dark', green: 'green', white: 'white', plate: 'plate' };
let bad = 0; const ok = (t, c) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', t); };
// 1. one track running east at y = 10, a signal on it that governs the travel east: mast 2.35 m north (left), head looks west
const s0 = SIGNALS.length; SIGNALS.push([100, 50, 90, -1, 0, 4, 0], [100, 80, 270, -1, 0, 3, 0], [300, 50, 90, 0, 0, 0, 0], [300, 80, -1, -1, 0, 0, 1], [100, 120, 90, -1, 0, 0, 0]);
const track = (z, y, tunnel) => ({ cls: 'rail', tunnel: !!tunnel, pts: [0, z, 400, z], line: { pts: [0, z, 200, z, 400, z], y: [y, y, y] } });
const cell = { x0: 0, z0: 0, x1: 400, z1: 400, roads: [track(50, 10), track(80, 20), track(83.8, 20), track(120, 5, true), { cls: 'minor', pts: [0, 60, 400, 60] }] };
let p = mk(), n = buildSignals(p, cell, INK);
ok('four signals built, none in the tunnel: ' + n, n === 4);
const masts = p.F.filter((f) => f.bar && f.c === 'pole' && f.bar[0][0] === f.bar[1][0] && f.bar[0][2] === f.bar[1][2] && f.bar[2] === 0.17).map((f) => f.bar);
ok('mast 1 at (100, 47.65), foot 9.6, top 15.5: ' + JSON.stringify(masts[0].slice(0, 2)), Math.abs(masts[0][0][0] - 100) < 1e-6 && Math.abs(masts[0][0][2] - 47.65) < 1e-6 && Math.abs(masts[0][0][1] - 9.6) < 1e-6 && Math.abs(masts[0][1][1] - 15.5) < 1e-6);
const boards = p.F.filter((f) => f.c === 'board' && f.both && f.P.length !== 4 ? false : f.c === 'board' && f.both && Math.abs(f.n[1]) < 0.5);
ok('head 1 looks west (towards the train that comes from there): ' + JSON.stringify(boards[0].n), boards[0].n[0] === -1 && Math.abs(boards[0].n[2]) < 1e-9);
const greens = p.F.filter((f) => f.c === 'green');
ok('one green lamp each for the three main signals: ' + greens.length, greens.length === 3);
const lens = (f) => f.P.reduce((a, q) => a + q[1] / f.P.length, 0);
ok('four lamps (yellow, red, yellow, green): the green one is the lowest, at ' + lens(greens[0]).toFixed(2), Math.abs(lens(greens[0]) - (10 + 4.75 - 1.5 * 0.27)) < 1e-6);
// 2. the travel west on the track at z = 80: left is south, where the next track lies 3.8 m away: the mast goes beyond it
ok('mast 2 beyond the neighbouring track, at z = 86.15: ' + masts[1][0][2].toFixed(2), Math.abs(masts[1][0][2] - 86.15) < 1e-6 && Math.abs(masts[1][0][1] - 19.6) < 1e-6);
ok('three lamps (green, yellow, red): the green one is the highest, at ' + lens(greens[1]).toFixed(2), Math.abs(lens(greens[1]) - (20 + 4.75 + 0.27)) < 1e-6);
// 3. over the track: an arm, the head 1.25 m left of the middle of the track
const arm = p.F.find((f) => f.bar && f.bar[2] === 0.14);
ok('signal bridge: an arm from the mast to 1.25 m left of the track: ' + JSON.stringify(arm && arm.bar.slice(0, 2)), !!arm && Math.abs(arm.bar[1][2] - 48.75) < 1e-6 && Math.abs(arm.bar[0][2] - 47.65) < 1e-6);
// 4. the repeater: a disc with three white lamps, no green one
ok('repeater: three white lamps', p.F.filter((f) => f.c === 'white').length === 3 && p.F.some((f) => f.c === 'board' && f.both && f.P.length === 8));
// 5. a cell without tracks, and one whose track is too far
p = mk(); ok('no track in the cell: nothing', buildSignals(p, { x0: 0, z0: 0, x1: 400, z1: 400, roads: [] }, INK) === 0 && p.F.length === 0);
p = mk(); ok('the track 4 m away: nothing', buildSignals(p, { x0: 0, z0: 0, x1: 400, z1: 400, roads: [track(54, 10)] }, INK) === 0);
SIGNALS.length = s0;
// 6. the table: every record whole
let whole = true; for (const s of SIGNALS) if (s.length !== 7 || s.some((v) => typeof v !== 'number' || v !== v) || ![-1, 0, 1].includes(s[3]) || !(s[2] >= -1 && s[2] < 360) || ![0, 3, 4, 14, 5].includes(s[5])) whole = false;
ok('the table: ' + SIGNALS.length + ' records, all whole', whole && SIGNALS.length > 50);
console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
