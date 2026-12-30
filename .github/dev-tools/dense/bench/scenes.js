// The test walls, written by hand after INTERFACES 3 (table rows, boards, small parts). All walls face south (+z), so u runs with +x.
import { ZONE, MAT, DOOR, SMALL, BOARD, TEXELS, SMALL_N, rgb } from '../../../../js/densemake.js?v=11';

/** One scene: collects quads, rows, boards and small parts, and gives them in the form of make(). */
export class Set_ {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.zone = []; this.rows = [new Float32Array(TEXELS * 4)]; this.b = []; this.s = []; this.doorRows = []; const r = this.rows[0]; r.set([0.4, 0.4, 0.4, -1], 16); }
  row(o) {
    const { k = 'blank', m = 'plain', x0 = 0, v0 = 0, x1 = 1, v1 = 1, cell = [1e4, 1e4], w = [0, 0], sill = 0, deep = 0.18, fw = 0.05, panes = [2, 1], mod = [0, 0], jw = 0, seed = 0.3, c = '#cccccc', room = -1, j = '#777777', blinds = 0,
      frame = '#40444a', lit = 0.3, tint = '#31485a', rd = 5, doors = null, foot = [0, 0], sp = 0, spc = '#445566', src = 0, sh = 0, dir = 0, off = 0, tone = 0.2, st = 0 } = o;
    const r = new Float32Array(TEXELS * 4);
    r.set([ZONE[k], MAT[m], x0, v0, ...cell, ...w, sill, deep, fw, panes[0] + panes[1] / 16, ...mod, jw, seed, ...rgb(c), room, ...rgb(j), blinds, ...rgb(frame), lit, ...rgb(tint), rd, 0, 0, foot[0], foot[1], x1, v1, sp, src, ...rgb(spc), st, sh, dir, off, tone]);
    this.rows.push(r);
    if (doors) this.doorRows.push([r, doors]);
    return this.rows.length - 1;
  }
  quad(a, b, c, d, n, uv, z) { for (const i of [0, 1, 2, 0, 2, 3]) { this.pos.push(...[a, b, c, d][i]); this.nrm.push(...n.map((v) => Math.round(v * 127))); this.uv.push(...uv[i]); this.zone.push(z); } }
  /** A wall zone x0 … x1, v0 … v1 at depth z. */
  wall(o, z = 0) { const i = this.row(o), { x0, x1, v0, v1 } = o; this.quad([x0, v0, z], [x1, v0, z], [x1, v1, z], [x0, v1, z], [0, 0, 1], [[x0, v0], [x1, v0], [x1, v1], [x0, v1]], i); return i; }
  /** A large part: a box standing out from the wall (x0 … x1, y0 … y1, 0 … depth). under: options of its underside. */
  box(x0, x1, y0, y1, d, c, under, z = 0, front) {
    const i = this.row({ c, m: 'plain' }), u = under ? this.row({ c, x0: 0, v0: 0, ...under }) : i, f = front ? this.row({ c, x0: 0, v0: 0, x1: x1 - x0, v1: y1 - y0, ...front }) : i, w = x1 - x0, h = y1 - y0, e = z + d;
    this.quad([x0, y0, e], [x1, y0, e], [x1, y1, e], [x0, y1, e], [0, 0, 1], [[0, 0], [w, 0], [w, h], [0, h]], f);
    this.quad([x0, y0, z], [x1, y0, z], [x1, y0, e], [x0, y0, e], [0, -1, 0], [[0, 0], [w, 0], [w, d], [0, d]], u);
    this.quad([x0, y1, e], [x1, y1, e], [x1, y1, z], [x0, y1, z], [0, 1, 0], [[0, 0], [w, 0], [w, d], [0, d]], i);
    this.quad([x1, y0, e], [x1, y0, z], [x1, y1, z], [x1, y1, e], [1, 0, 0], [[0, 0], [d, 0], [d, h], [0, h]], front && front.k === 'bars' ? f : i);
    this.quad([x0, y0, z], [x0, y0, e], [x0, y1, e], [x0, y1, z], [-1, 0, 0], [[0, 0], [d, 0], [d, h], [0, h]], front && front.k === 'bars' ? f : i);
  }
  board(x, y, w, h, o) { this.b.push({ x, y, w, h, z: 0.12, t: [], d: 'h', fg: '#ffffff', bg: '#c22222', lit: 1, kind: 'board', p: 0, ...o }); }
  part(k, x, y, z, size, c, tilt = 0, seen = 80) { this.s.push([x, y, z, 0, 1, tilt, ...size, ...rgb(c), SMALL[k], (this.s.length * 0.37) % 1, seen, 0]); }
  result() {
    const rows = this.rows.slice();
    for (const [r, doors] of this.doorRows) { r[32] = rows.length; r[33] = doors.length; for (const D of doors) { const q = new Float32Array(TEXELS * 4); q.set([D.x, D.y, D.w, D.h, DOOR[D.k], D.n || 2, D.fw || 0.06, 0, ...rgb(D.c || '#50555a'), 0, ...rgb(D.g || '#8a9096'), 0]); rows.push(q); } }
    const data = new Float32Array(rows.length * TEXELS * 4); rows.forEach((r, i) => data.set(r, i * TEXELS * 4));
    const n = this.zone.length, B = this.b.length ? this.boards() : { boards: null, plan: null };
    return { body: { n, pos: new Float32Array(this.pos), nrm: new Int8Array(this.nrm), uv: new Float32Array(this.uv), zone: new Uint16Array(this.zone) }, table: { w: TEXELS, h: rows.length, data },
      small: { n: this.s.length, data: Float32Array.from(this.s.flat()) }, ...B };
  }
  boards() {
    // letters 32 … 128 px high per line, shelf after shelf into the picture
    const W = 2048, items = [], N = this.b.length, A = { n: N * 4, pos: [], nrm: [], uv: [], at: [], fg: [], bg: [], kind: [], index: [] }; let x = 8, y = 8, sh = 0;
    for (const b of this.b) {
      const n = Math.max(b.t.length, 1), px = Math.max(32, Math.min(128, (b.d === 'v' ? b.w : b.h) / n * 90)) * n / (b.d === 'v' ? b.w : b.h);
      let it = null;
      if (b.t.length) {
        const w = Math.min(Math.ceil(b.w * px / 4) * 4, W - 16), h = Math.ceil(b.h * px / 4) * 4;
        if (x + w + 4 > W) { x = 8; y += sh + 4; sh = 0; }
        it = { x, y, w, h, lines: b.t, dir: b.d, f: b.f || 'b' }; items.push(it); x += w + 4; sh = Math.max(sh, h);
      }
      b.it = it;
    }
    const H = y + sh + 8 <= 1024 ? 1024 : 2048;
    this.b.forEach((b, i) => {
      const { x, y, w, h, z, it } = b, L = it ? [it.x / W, (it.x + it.w) / W, (it.y + it.h) / H, it.y / H] : [2 / W, 2 / W, 2 / H, 2 / H];
      A.pos.push(x, y, z, x + w, y, z, x + w, y + h, z, x, y + h, z); A.uv.push(L[0], L[2], L[1], L[2], L[1], L[3], L[0], L[3]); A.at.push(0, 0, w, h, w, 0, w, h, w, h, w, h, 0, h, w, h);
      for (let k = 0; k < 4; k++) { A.nrm.push(0, 0, 127); A.fg.push(...rgb(b.fg)); A.bg.push(...rgb(b.bg)); A.kind.push(BOARD[b.kind], b.lit, b.p, (i * 0.29) % 1); }
      A.index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const F = (a) => new Float32Array(a);
    return { boards: { n: N * 4, pos: F(A.pos), nrm: new Int8Array(A.nrm), uv: F(A.uv), at: F(A.at), fg: F(A.fg), bg: F(A.bg), kind: F(A.kind), index: new Uint16Array(A.index) }, plan: { w: W, h: H, items } };
  }
}

const S = {};
/** Every material, 6 × 6 m each: plain, glass_curtain, metal_panel, tile, brick, stone · concrete, stucco, louver, fins, mesh, shutter. */
S.materials = () => {
  const s = new Set_(), z = (i, o) => { const x = (i % 6) * 6.5 - 19.25, y = i < 6 ? 6.5 : 0; s.wall({ x0: x, x1: x + 6, v0: y, v1: y + 6, seed: i / 13, ...o }); };
  z(0, { m: 'plain', c: '#b9b4aa' });
  z(1, { m: 'glass_curtain', c: '#7d8a94', j: '#3a3f45', mod: [1.5, 3], jw: 0.05, tone: 0.3 });
  z(2, { m: 'metal_panel', c: '#aab0b6', j: '#666b70', mod: [1.2, 0.9], jw: 0.02, tone: 0.2 });
  z(3, { m: 'tile', c: '#b08a6a', j: '#d0c8bc', mod: [0.235, 0.068], jw: 0.008, off: 0, tone: 0.5 });
  z(4, { m: 'brick', c: '#8a4a34', j: '#b5aa9c', mod: [0.22, 0.075], jw: 0.01, off: 0.5, tone: 0.7 });
  z(5, { m: 'stone', c: '#a39b8f', j: '#6f6a62', mod: [0.9, 0.6], jw: 0.008, tone: 0.3 });
  z(6, { m: 'concrete', c: '#a7a49d', j: '#7c7a75', mod: [1.8, 0.9], jw: 0.012, tone: 0.15 });
  z(7, { m: 'stucco', c: '#d9cfb8' });
  z(8, { m: 'louver', c: '#9aa0a4', j: '#33363a', mod: [0, 0.2], sh: 0.55, dir: 0 });
  z(9, { m: 'fins', c: '#c9cdd0', j: '#30353a', mod: [0.4, 0], sh: 0.25, dir: 1 });
  z(10, { m: 'mesh', c: '#b8bcc0', j: '#2c2f33', mod: [0.12, 0.12], sh: 0.6 });
  z(11, { m: 'shutter', c: '#b4b7b4', mod: [0, 0.09] });
  return s;
};
/** 9 × 7 windows in a tiled wall, offices behind them. */
S.windows = (o) => { const s = new Set_(); s.wall({ k: 'grid', m: 'tile', c: '#c3b8a5', j: '#9c9486', mod: [0.3, 0.15], jw: 0.008, tone: 0.3, x0: -14.4, x1: 14.4, v0: 0, v1: 27.3, cell: [3.2, 3.9], w: [0.72, 0.55], sill: 0.24, room: 0, blinds: 0.3, lit: 0.5, foot: [0.01, 0.01], ...o }); return s; };
S.flat = () => S.windows({ k: 'blank', m: 'plain', w: [0, 0] });
/** A glass front of 30 × 40 m with closed bands in front of the floors. */
S.curtain = () => { const s = new Set_(); s.wall({ k: 'grid', m: 'glass_curtain', c: '#8f979d', x0: -15, x1: 15, v0: 0, v1: 40, cell: [1.5, 4], w: [0.955, 0.985], sill: 0.0075, deep: 0.08, fw: 0.03, frame: '#8f979d', panes: [1, 2], sp: 0.9, spc: '#5b7280', tint: '#4a6878', room: 0, blinds: 0.12, lit: 0.55, foot: [0.01, 0.01] }); return s; };
/** A shop front on ground that rises by 1 m, two doors; tiles above; a canopy and a fascia. */
S.shop = () => {
  const s = new Set_(), g = (x) => 0.1 + (x + 10) * 0.05;
  s.wall({ k: 'shop', m: 'metal_panel', c: '#4a4d50', x0: -10, x1: 2, v0: 0, v1: 4.4, cell: [2.4, 4.4], w: [0.95, 0.74], sill: 0.05, deep: 0.1, frame: '#2e3134', panes: [1, 1], tint: '#5a6a70', room: 5, lit: 1, foot: [g(-10), g(2)], doors: [{ x: -4, y: g(-4), w: 2.4, h: 2.5, k: 'glass_auto', c: '#3a3d40' }] });
  s.wall({ k: 'shop', m: 'stone', c: '#8a8278', x0: 2, x1: 10, v0: 0, v1: 4.4, cell: [2, 4.4], w: [0.86, 0.62], sill: 0.18, deep: 0.16, frame: '#5a3a24', fw: 0.07, panes: [1, 1], tint: '#5a6a60', room: 2, lit: 1, foot: [g(2), g(10)], doors: [{ x: 7, y: g(7), w: 1.7, h: 2.2, k: 'glass_swing', c: '#5a3a24' }] });
  s.wall({ k: 'grid', m: 'tile', c: '#cfc6b4', j: '#aaa294', mod: [0.3, 0.1], jw: 0.008, tone: 0.3, x0: -10, x1: 10, v0: 4.4, v1: 15.2, cell: [2.5, 3.6], w: [0.8, 0.5], sill: 0.28, room: 0, blinds: 0.35, lit: 0.5 });
  s.box(-10, 2, 3.7, 4.0, 1.5, '#70757a', { k: 'soffit', cell: [1.5, 0.75], x1: 12, v1: 1.5 });
  s.board(2.4, 3.75, 7.2, 0.95, { t: ['喫茶 テスト COFFEE'], bg: '#5a2e1c', fg: '#f4e8d0' });
  s.board(-9.6, 4.35, 7, 0.9, { t: ['見本の店 SAMPLE'], bg: '#f4f4f2', fg: '#1a1a1a', z: 0.3 });
  return s;
};
/** The six kinds of doors. */
S.doors = () => {
  const s = new Set_(), D = ['glass_auto', 'glass_swing', 'solid', 'shutter', 'open', 'stair_down'];
  D.forEach((k, i) => { const x = i * 4 - 12; s.wall({ k: 'blank', m: 'concrete', c: '#b5b1a8', mod: [2, 1], jw: 0.01, x0: x, x1: x + 4, v0: 0, v1: 3.8, room: k === 'stair_down' ? -1 : 1, seed: i / 7, foot: [0.05 + i * 0.05, 0.1 + i * 0.05], doors: [{ x: x + 2, y: 0.075 + i * 0.05, w: k === 'solid' ? 0.95 : 2.2, h: 2.3, k, n: k === 'solid' ? 1 : 2, g: k === 'solid' ? '#4f6a5c' : '#a9adad' }] }); });
  return s;
};
/** The ten kinds of rooms behind the same glass, 6 m wide each: 0 … 4 below, 5 … 9 above. */
S.rooms = () => { const s = new Set_(); for (let i = 0; i < 10; i++) { const x = (i % 5) * 6.4 - 16, y = i < 5 ? 0 : 4; s.wall({ k: i === 0 || i > 7 ? 'grid' : 'shop', m: 'stucco', c: '#d8d4cc', x0: x, x1: x + 6, v0: y, v1: y + 3.8, cell: [2, 3.8], w: [0.94, 0.72], sill: 0.06, deep: 0.1, frame: '#33363a', panes: [1, 1], tint: '#50606a', room: i, lit: 1, seed: i / 11, foot: y ? [0, 0] : [0.01, 0.01] }); } return s; };
/** Boards: Japanese and Latin, across and down, one to three lines, without a board, without letters. */
S.boards = () => {
  const s = new Set_(); s.wall({ m: 'concrete', c: '#a7a49d', mod: [1.8, 0.9], jw: 0.012, x0: -15, x1: 15, v0: 0, v1: 14 });
  s.board(-14, 11.6, 9, 1.8, { t: ['東京見本百貨店'], bg: '#1d3f8f' });
  s.board(-14, 10, 9, 1.2, { t: ['コンタクトレンズ見本センター渋谷駅前店'], bg: '#2f8fcb' });
  s.board(-14, 7.2, 5, 2.4, { t: ['見本クリニック', '内科・眼科 5F'], bg: '#f4f4f2', fg: '#b23a70' });
  s.board(-8.6, 7.2, 3.6, 2.4, { t: ['OPEN 7:30～', 'Tax-free', 'お薬・化粧品'], bg: '#24302a', lit: 0 });
  s.board(-14, 5.2, 6, 1.2, { t: ['SAMPLE STORE'], bg: '#111111' }); s.board(-7.6, 5.2, 2.6, 1.2, { t: ['7F'], bg: '#c22222' });
  s.board(-14, 3.4, 9, 0.9, { t: ['Café Sample Tokyo'], bg: '#ffffff', fg: '#333333', f: 'r', kind: 'letters', z: 0.1 });
  s.board(-14, 1.6, 9, 1.1, { t: ['看板見本 LETTERS'], fg: '#c22222', kind: 'letters', z: 0.1, lit: 0 });
  s.board(-3.5, 2, 1.1, 11, { t: ['コンタクトのアイ見本'], d: 'v', bg: '#1c6fd0' });
  s.board(-1.6, 2, 1.1, 11, { t: ['居酒屋「見本」・焼き鳥、しゃぶしゃぶ'], d: 'v', bg: '#c22222' });
  s.board(0.3, 7, 1, 6, { t: ['MIHON'], d: 'v', bg: '#f0d020', fg: '#111111' });
  s.board(1.8, 7, 1, 6, { t: ['Sample Building'], d: 'v', bg: '#333333' });
  s.board(3.3, 7, 2.2, 6, { t: ['東京見本銀行', '渋谷支店 2階'], d: 'v', bg: '#006a4a' });
  s.board(0.3, 2, 1, 4.4, { t: ['薬'], d: 'v', bg: '#ffffff', fg: '#c8323a' });
  s.board(1.8, 2, 3.7, 4.4, { bg: '#e6e3e2' });
  s.board(6.5, 12, 8, 1.2, { t: ['高さ1.2mの看板'], bg: '#ffffff', fg: '#222222' });
  s.board(6.5, 10, 4, 0.7, { t: ['出口専用 EXIT ONLY'], bg: '#eef0f4', fg: '#a83a45' });
  s.board(6.5, 6, 8, 3.3, { t: ['品質見本スキンケア'], bg: '#b8457f', fg: '#f3dce6' });
  s.board(6.5, 2, 8, 3.3, { t: ['薬 DRUG & COSMETIC', 'ドラッグ見本'], bg: '#b81f30' });
  return s;
};
S.screens = () => { const s = new Set_(); s.wall({ m: 'metal_panel', c: '#50555a', j: '#303336', mod: [2, 1.5], jw: 0.02, x0: -15, x1: 15, v0: 0, v1: 20 }); [[-14, 10], [1, 10], [-14, 1], [1, 1]].forEach(([x, y], p) => s.board(x, y, 13, 8, { kind: 'screen', p })); return s; };
/** Small parts, each kind twice, on a wall. */
S.parts = () => {
  const s = new Set_(); s.wall({ m: 'stucco', c: '#cfc8ba', x0: -9, x1: 9, v0: 0, v1: 8 });
  for (const [i, t] of [[0, 0], [1, 0.12]]) { const x = i * 1.6 - 8, z = 0; s.part('ac_unit', x + 0.4, 5.8, 0.2, [0.85, 0.6, 0.32], '#d8d8d4', t); }
  s.part('frame', -4, 5.8, 0.06, [1.6, 1.2, 0.12], '#3a3d40'); s.part('frame', -2, 5.8, 0.06, [1.2, 1.6, 0.12], '#e8e4da');
  s.part('rail', 0.6, 5.6, 0.5, [2.6, 1.1, 0.04], '#4a4f54'); s.part('rail', 3.6, 5.6, 0.5, [2.6, 1.1, 0.04], '#d8d8d4', 0.25);
  s.part('pipe', 5.6, 4, 0.08, [0.12, 7.6, 0.12], '#b8b4a8'); s.part('pipe', 6, 4, 0.12, [0.2, 7.6, 0.2], '#7a7f84');
  for (let i = 0; i < 5; i++) s.part('lamp', -8 + i * 1.5, 3.6, 0.15, [0.35, 0.12, 0.3], '#303336');
  s.part('handle', -7, 1.1, 0.06, [0.04, 0.6, 0.06], '#b0b4b8'); s.part('handle', -6.2, 1.1, 0.06, [0.5, 0.04, 0.06], '#b0b4b8');
  for (let i = 0; i < 8; i++) s.part('fin', -4.5 + i * 0.4, 1.8, 0.15, [0.06, 3, 0.3], '#c9cdd0');
  s.part('box', 0.4, 1, 0.25, [1, 1.4, 0.5], '#8a5a3a'); s.part('box', 2, 1, 0.25, [1, 1.4, 0.5], '#4f6a5c', 0.2);
  s.part('antenna', 7.4, 6.5, 0.4, [1.2, 3, 0.4], '#c0c4c8'); s.part('antenna', 4, 1.6, 0.4, [0.8, 2.4, 0.3], '#303336');
  // the railing of a balcony as a large part
  s.box(6.4, 8.8, 2.6, 3.7, 1, '#d8d4ca', null, 0, { k: 'bars', m: 'plain', c: '#50555a', j: '#8a8a86', mod: [0.12, 0], sh: 0.2, v1: 1.04, v0: 1.04 });
  return s;
};
/** Other kinds of zones: an open storey, a stair down as a zone, a soffit from below. */
S.others = () => {
  const s = new Set_(); s.wall({ k: 'open', m: 'concrete', c: '#a7a49d', x0: -12, x1: 0, v0: 0, v1: 3.6, cell: [4, 3.6], w: [0.9, 0.8], sill: 0, room: 9, foot: [0.01, 0.01] });
  s.wall({ k: 'stair_down', m: 'tile', c: '#d8d4cc', j: '#a8a49c', mod: [0.2, 0.2], jw: 0.006, x0: 0, x1: 3, v0: 0, v1: 3.6, cell: [3, 3.6], w: [0.8, 0.72], sill: 0, foot: [0.01, 0.01] });
  s.wall({ k: 'open', m: 'metal_panel', c: '#6a6f74', x0: 3, x1: 12, v0: 0, v1: 3.6, cell: [9, 3.6], w: [0.94, 0.85], sill: 0, room: 3, lit: 1, foot: [0.01, 0.01] });
  s.box(-12, 12, 3.6, 4.2, 3, '#d8d6d0', { k: 'soffit', cell: [1.5, 1.5], x1: 24, v1: 3 });
  return s;
};
/** A building with all of it, 22 × 34 m. */
S.house = () => {
  const s = new Set_(), g = (x) => 0.2 + (x + 11) * 0.03;
  s.wall({ k: 'shop', m: 'metal_panel', c: '#e8e8e4', x0: -11, x1: 3, v0: 0, v1: 4.6, cell: [2.8, 4.6], w: [0.95, 0.7], sill: 0.05, deep: 0.1, frame: '#55595d', panes: [1, 1], tint: '#5a6a70', room: 3, lit: 1, foot: [g(-11), g(3)], doors: [{ x: -4, y: g(-4), w: 2.6, h: 2.5, k: 'glass_auto', c: '#a0a4a8' }] });
  s.wall({ k: 'blank', m: 'stone', c: '#6a645c', j: '#4a463f', mod: [0.6, 0.6], jw: 0.006, tone: 0.3, x0: 3, x1: 11, v0: 0, v1: 4.6, room: 7, foot: [g(3), g(11)], doors: [{ x: 6, y: g(6), w: 1.8, h: 2.4, k: 'glass_swing', c: '#303336' }, { x: 9.4, y: g(9.4), w: 1.6, h: 2.4, k: 'stair_down', c: '#303336' }] });
  s.wall({ k: 'grid', m: 'tile', c: '#b9b2a6', j: '#8f897e', mod: [0.3, 0.1], jw: 0.008, tone: 0.35, x0: -11, x1: 5, v0: 4.6, v1: 30.6, cell: [3.2, 3.714], w: [0.86, 0.5], sill: 0.27, deep: 0.2, frame: '#3a3e42', panes: [3, 1], room: 0, blinds: 0.35, lit: 0.5 });
  s.wall({ k: 'grid', m: 'glass_curtain', c: '#70777d', x0: 5, x1: 11, v0: 4.6, v1: 30.6, cell: [1.5, 3.714], w: [0.95, 0.98], sill: 0.01, deep: 0.08, fw: 0.03, frame: '#70777d', panes: [1, 1], sp: 0.8, spc: '#38505e', tint: '#4a6878', room: 2, lit: 0.7 });
  s.wall({ m: 'louver', c: '#9aa0a4', j: '#33363a', mod: [0, 0.25], sh: 0.55, x0: -11, x1: 11, v0: 30.6, v1: 34 });
  s.box(-11, 3, 4.3, 5.4, 0.5, '#c8ccd0'); s.board(-10.8, 4.35, 13.6, 1.0, { t: ['薬 ドラッグ見本 渋谷店'], bg: '#d8b020', fg: '#b01818', z: 0.56 });
  s.box(3.4, 10.6, 3.4, 3.6, 1.4, '#50555a', { k: 'soffit', cell: [1.4, 0.7], x1: 7.2, v1: 1.4 });
  s.board(3.8, 6, 1.0, 20, { t: ['見本歯科クリニック 5F'], d: 'v', bg: '#1c6fd0' });
  s.board(-10.6, 24.6, 9, 3.1, { t: ['SAMPLE BLDG'], bg: '#f2f2f0', fg: '#1d3f8f' });
  s.board(-0.6, 23.4, 4.2, 5, { t: ['居酒屋', '見本亭 6F'], bg: '#1a1a1a', fg: '#ffd9a0' });
  for (let r = 0; r < 5; r++) for (let i = 0; i < 5; i++) if ((r * 5 + i) % 3 === 0) s.part('ac_unit', -9.4 + i * 3.2, 5.0 + r * 3.714, 0.2, [0.8, 0.55, 0.3], '#d8d8d4');
  s.part('pipe', 4.6, 17, 0.08, [0.14, 25, 0.14], '#a8a498');
  return s;
};
/** The shop turned to the east by so many degrees, until the sun only just reaches the wall: do shadows stay clean? */
const turned = (deg) => () => { const s = S.shop(), a = deg * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), out = s.result(); for (const g of [out.body, out.boards]) for (const A of [g.pos, g.nrm]) for (let i = 0; i < A.length; i += 3) { const x = A[i], z = A[i + 2]; A[i] = x * c + z * n; A[i + 2] = z * c - x * n; } return { result: () => out }; };
S.turned20 = turned(20); S.turned40 = turned(40);
export const SCENES = S;
