// The retaining walls around a cell that is being built, and the ground between them (in the cell worker).
//
// What is known: the walls of the real city (js/walldata.js, 0.8 m and higher, from the survey with 0.5 m), one file per map tile. The
// elevation data has 3.9 m and shows each of them as a slope. field() of walldata.js takes the walls out of that again: level lots that
// end at the wall. js/wallground.js cuts the surface along them. This module says for the cell where they count, and answers for
// js/streets.js and js/cellbuilder.js what the ground is there.
//
// Everything is a pure function of the place, of the wall files and of the elevation data: two cells agree on their common border.
import './structdata.js?v=10';         // (first: the others hang themselves up in it)
import './walldata.js?v=10';
import './wallground.js?v=10';
import { attach } from './wallsquares.js?v=10';

const HOT = 8, NEAR = 9;       // m: side of the squares in which it is noted whether a wall is near; nearer than this to a wall the ground is worked out with it
const SIDE = 32;               // squares with triangles of their own along a cell (7.75 m)

/** Is the part p of a tile's walls one of ours? Those of rivers and of tracks (marks 1, 2) are made with their beds. (Expressways in a cut, mark 3, have no bed of their own.) */
export const stands = (T, p) => T.mark[p] !== 1 && T.mark[p] !== 2;
export const hasWalls = () => !!(globalThis.TWWalls && globalThis.TWWallGround);

const NO_MARKS = new Uint8Array(SIDE * SIDE);
export class CellWalls {
  /** tiles: the wall files that are here around the cell; win: its elevation window; rect: of the cell; R: how far around it questions are asked (m) */
  constructor(tiles, win, rect, R) {
    this.found = new Map();
    this.tiles = tiles; this.rect = rect; this.win = win;
    this.F = globalThis.TWWalls.field(tiles, { i0: win.i0, j0: win.j0, w: win.w, h: win.h, data: win.data }, stands);
    this.street = this.F.tiles.map((t, q) => this.F._notHouse(q));
    this.x0 = rect.x0 - R; this.z0 = rect.z0 - R; this.w = Math.ceil((rect.x1 - rect.x0 + 2 * R) / HOT); this.h = Math.ceil((rect.z1 - rect.z0 + 2 * R) / HOT);
    this.near = new Uint8Array(this.w * this.h);
    this.any = false;
    this.F.tiles.forEach((T, q) => {
      const ok = this.F.ok[q], P = T.P;
      let i0 = 0, i1 = -1, j0 = 0, j1 = -1;
      T.pieces(this.x0 - NEAR, this.z0 - NEAR, this.x0 + this.w * HOT + NEAR, this.z0 + this.h * HOT + NEAR, (k, p) => {
        if (!ok(p)) return;
        const ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, m = Math.max(1, Math.ceil(Math.sqrt(ex * ex + ez * ez) / 4)), r = NEAR + 2 + T.run[p] / 2;
        for (let s = 0; s <= m; s++) {
          const x = ax + ex * s / m - this.x0, z = az + ez * s / m - this.z0;
          const a0 = Math.max(0, Math.floor((x - r) / HOT)), a1 = Math.min(this.w - 1, Math.floor((x + r) / HOT)), b0 = Math.max(0, Math.floor((z - r) / HOT)), b1 = Math.min(this.h - 1, Math.floor((z + r) / HOT));
          if (a0 === i0 && a1 === i1 && b0 === j0 && b1 === j1) continue;      // (the same squares as a moment ago)
          i0 = a0; i1 = a1; j0 = b0; j1 = b1;
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { this.near[j * this.w + i] = 1; this.any = true; }
        }
      });
    });
  }
  /** Can a wall be nearer than NEAR? (cheap) */
  hot(x, z) {
    const i = Math.floor((x - this.x0) / HOT), j = Math.floor((z - this.z0) / HOT);
    return i >= 0 && j >= 0 && i < this.w && j < this.h && this.near[j * this.w + i] === 1;
  }
  /** The ground at a place, walls taken out of the elevation data; y: what that says itself, returned where no wall is near. */
  at(x, z, y) { return this.hot(x, z) ? this.F.at(x, z) : y; }
  /** … as a node of the surface: a step at the upper edge of a wall, a slope on a bank */
  node(x, z, y) { if (!this.hot(x, z)) return y; const n = this.F.wall(x, z, NEAR); return n ? globalThis.TWWallGround.level(this.F, x, z, n) : y; }      // (NEAR is as far as level() looks, too)
  /** Does a wall stand between two places? (one inside of a building does not count) */
  between(ax, az, bx, bz) {
    if (!this.hot(ax, az) && !this.hot(bx, bz)) return false;
    const T = this.F.tiles;
    for (let q = 0; q < T.length; q++) {
      if (Math.max(ax, bx) < T[q].x0 || Math.min(ax, bx) > T[q].x1 || Math.max(az, bz) < T[q].z0 || Math.min(az, bz) > T[q].z1) continue;
      if (T[q].cross(ax, az, bx, bz, this.street[q])) return true;
    }
    return false;
  }
  /** Marks the squares of a cell (its rectangle; SIDE of them along its side) that need triangles of their own; → the marks, or null */
  squares(rect, into) {
    let M = this.found.get(rect);      // (asked for twice: for the division into blocks, and for the marks)
    if (M === undefined) { M = globalThis.TWWallGround.touch(this.F, rect, SIDE); if (!M.includes(1)) M = null; this.found.set(rect, M); }
    if (M && into) for (let k = 0; k < M.length; k++) if (M[k]) into[k] = 1;
    return M;
  }
  /** Gives the finished surface of the cell its steps. adjust: (x, z, y) → height of the ground where a street goes through the end of a wall. */
  * steps(lat, adjust) {
    if (lat.n < SIDE) return;
    const M = this.marks ? this.marks[0] && this.marks[0].slice() : this.squares(this.rect, null);      // (marks: js/cellbuilder.js _surface, the cell first)
    if (!M) return;
    // (the corners of the squares: every wz-th node of the lattice)
    const z = lat.n / SIDE, N = SIDE + 1, h = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = lat.h[j * z * (lat.n + 1) + i * z];
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) if (M[j * SIDE + i] && lat.lv[j * z * lat.n + i * z] !== z) M[j * SIDE + i] = 0;
    const g = globalThis.TWWallGround.steps(this.F, { n: SIDE, x0: this.rect.x0, z0: this.rect.z0, x1: this.rect.x1, z1: this.rect.z1, h }, M, adjust || undefined, 1, this.marks ? this.marks.slice(1, 5).map((m) => m || NO_MARKS) : null);
    attach(lat, yield* g);
  }
}
