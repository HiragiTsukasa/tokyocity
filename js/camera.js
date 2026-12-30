// Third-person follow camera: orbits behind/above the player, avoids clipping into buildings and stays above the
// terrain: the boom is lifted over the ground between the camera and the player (and shortened where that is not enough).
// Over a river or a moat the ground counts as going on at the height of the bank, so the camera never dips into the channel;
// a bridge carries it like the ground when the player stands on it, and keeps it below when he walks underneath.
// Angles: yaw = compass direction the camera looks (0 = north / -z, +π/2 = east / +x),
//         pitch = downward tilt in radians (positive looks down, negative looks up).
const PITCH_MIN = -0.62, PITCH_MAX = 1.25;
const DIST_MIN = 2.4, DIST_MAX = 13;
const SENS = 0.0052;          // rad per dragged px
const PIVOT_H = 1.5;          // m above the player's feet
const CAM_MIN_Y = 0.5;         // … and above the ground (kerbs, low walls and the edges of track beds are lower)
const PROBE_R = 0.32;         // clearance kept between the boom and walls (player radius is 0.35)
const PROBE_STEP = 0.5;       // horizontal march step; with PROBE_R the samples overlap, so no wall is skipped
const NEAR_FAR = 0.3;         // near plane in the open
const NEAR_TIGHT = 0.14;      // near plane when a wall is within reach of the near-plane corners
const NEAR_CLEAR = 0.5;       // clearance needed around the camera for NEAR_FAR
const HIDE_AT = 0.75, FADE_AT = 1.25;   // boom lengths: avatar hidden below / fully opaque above
const RAISE = 0.42;           // extra camera height when the boom is squeezed (look over the head)
const TERRAIN_CLEAR = 0.3;    // clearance kept between the boom and the ground along its whole run
const SIDE = 0.45, SIDE_LEAST = 0.2;   // … and it is kept above the ground this far to its left and right, too (higher ground beside it: at least this far away)
const ROOF_CLEAR = 0.3;       // clearance kept below a bridge overhead
const FACE = 0.3;             // … and off the faces of the real models, along the boom
const PUSH = 0.2;             // m by which it is pushed in at once: something has come into the way
const HOLD = 0.5, HOLD_ROW = 1.5;     // s that the boom stays as short as it had to be, before it gets longer again; the latter when it was pushed in twice within ROW s:
const ROW = 2.5, ROW_ON = 3;          // … he walks past a row of beams or posts, and it stays in between them (for ROW_ON s after the last one)
const HOLD_EYES = 0.9, OUT = 1.5;     // with less room than HIDE_AT he sees with his own eyes, until there have been OUT m of it for HOLD_EYES s
const OUT_V = 5;              // m/s: no faster than this does it get longer
const SLOT = 0.1, SLOTS = 16;         // (what is remembered of that: the least room in each of the last tenths of a second)
const RAMP = 0.25;            // a bridge the player walks down may rise this steeply behind him and still be the floor, not a roof
const LIFT_MAX = 2.2, LIFT_PER = 0.9;   // the camera is lifted over rising ground by at most this, and this much per metre of boom; beyond it the boom shortens

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function wrapPi(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }

/**
 * The faces around the player, of the real building models (js/plateau.js keeps them, by building) and of the raised structures (js/world.js facesNear),
 * for the question how far a line gets before it meets one: what hangs over the way (a canopy, an upper floor, the beam of a viaduct, a stair) has no
 * wall on the ground that would tell. They are gathered anew when he has walked some metres or something there has changed, into one list that is used
 * again and again.
 */
const NEAR_STEP = 5, NEAR_ZOOM = 3, LENS = 0.24;       // m he walks, and zooms out, before they are gathered again; how far beside its middle the lens still looks
const NONE = [];
class Faces {
  constructor() { this.hung = []; this.P = new Float32Array(9 * 1024); this.n = 0; this.x = this.z = Infinity; this.y = 0; this.R = 0; this.rev = -1; this.t = 0; }
  clear() { this.n = 0; this.hung.length = 0; this.x = this.z = Infinity; }
  /** Those within R of the point. (All of it is there ready made: it came with the cell or the tile.) */
  gather(pl, W, S, x, y, z, R, now) {
    const shown = pl && pl._shown && pl._tris ? pl._shown : NONE;
    let rev = W._wrev + W._rev + (S && S.heldRev || 0) + shown.length * 4096 + (pl ? (pl._coverRev | 0) + (pl._passRev | 0) : 0) * 1048576;
    for (let i = 0; i < shown.length; i++) rev += (shown[i].rev | 0) * 64;
    const moved = Math.abs(x - this.x) > NEAR_STEP || Math.abs(z - this.z) > NEAR_STEP || R > this.R || Math.abs(y - this.y) > 2;
    if (!moved && (rev === this.rev || now - this.t < 250)) return;       // (while the models around him arrive: four times a second at most)
    this.x = x; this.y = y; this.z = z; this.R = R; this.rev = rev; this.t = now; this.n = 0;
    R += NEAR_STEP;
    if (W.hungNear) W.hungNear(x, z, R, this.hung);
    if (W.facesNear) W.facesNear(x, z, R, (Q, from, to, mx, my, mz) => {
      const lx = (x - mx) * 64, ly = (y - my) * 64, lz = (z - mz) * 64, r = R * 64;
      for (let o = from; o < to; o += 12) {
        const ax = Q[o] - lx, bx = Q[o + 3] - lx, cx = Q[o + 6] - lx, dx = Q[o + 9] - lx;
        if ((ax > r && bx > r && cx > r && dx > r) || (ax < -r && bx < -r && cx < -r && dx < -r)) continue;
        this._put(Q, o / 3, o / 3 + 1, o / 3 + 2, lx, ly, lz, r, 1 / 64);
        if (cx !== dx || Q[o + 8] !== Q[o + 11] || Q[o + 7] !== Q[o + 10]) this._put(Q, o / 3, o / 3 + 2, o / 3 + 3, lx, ly, lz, r, 1 / 64);
      }
    });
    for (const t of shown) {
      if (t.dress) t.dress.faces(t, this, x, y, z, R);      // (?dense=1: walls that are drawn anew stand where they stood)
      const B = t.bld, h = t.hm;
      if (!t.group || !B || x + R < h.x0 || x - R > h.x1 || z + R < h.z0 || z - R > h.z1) continue;
      const lx = x - t.ox, lz = z - t.oz, cut = t.cut && t.cut.size ? t.cut : null;
      for (let o = 0, i = 0; o < B.length; o += 12, i++) {
        if (B[o] > x + R || B[o + 2] < x - R || B[o + 1] > z + R || B[o + 3] < z - R) continue;
        const C = cut && cut.get(i);
        for (let k = 0; k < t.meshes.length; k++) {
          if (C && C.res && C.res.get(k)) continue;
          const X = pl._tris(t, k), Q = t.meshes[k].geometry.attributes.position.array;
          for (let u = X.off[i]; u < X.off[i + 1]; u++) { const f = u * 3; if (X.I) this._put(Q, X.I[f], X.I[f + 1], X.I[f + 2], lx, y, lz, R); else this._put(Q, f, f + 1, f + 2, lx, y, lz, R); }
        }
      }
      if (cut) for (let k = 0; k < t.meshes.length; k++) {      // (what is left of the models that have been opened stands at the end of the mesh: js/plateau.js _compileStep)
        const g = t.meshes[k].geometry, I = g.index && g.index.array, Q = g.attributes.position.array, bid = t.bids[k];
        for (let f = I ? I.length - 3 : -1; f >= 0; f -= 3) { const b = bid[I[f]], C = cut.get(b); if (!C || !C.res || !C.res.get(k)) break; this._put(Q, I[f], I[f + 1], I[f + 2], lx, y, lz, R); }
      }
      if (t.liner) {      // (the ceilings and walls of the ways through them)
        const g = t.liner.geometry, I = g.index && g.index.array, Q = g.attributes.position.array;
        for (let f = 0, e = I ? I.length : Q.length / 3; f < e; f += 3) if (I) this._put(Q, I[f], I[f + 1], I[f + 2], lx, y, lz, R); else this._put(Q, f, f + 1, f + 2, lx, y, lz, R);
      }
    }
  }
  // one triangle, if it reaches into the box of half size R around (x, y, z): a corner relative to the middle, and the two edges from it
  _put(Q, a, b, c, x, y, z, R, s = 1) {
    a *= 3; b *= 3; c *= 3;
    const ax = Q[a] - x, bx = Q[b] - x, cx = Q[c] - x;
    if ((ax < -R && bx < -R && cx < -R) || (ax > R && bx > R && cx > R)) return;
    const az = Q[a + 2] - z, bz = Q[b + 2] - z, cz = Q[c + 2] - z;
    if ((az < -R && bz < -R && cz < -R) || (az > R && bz > R && cz > R)) return;
    const ay = Q[a + 1] - y, by = Q[b + 1] - y, cy = Q[c + 1] - y;
    if ((ay > R && by > R && cy > R) || (ay < -R && by < -R && cy < -R)) return;
    if (this.n * 9 + 9 > this.P.length) { const P = new Float32Array(this.P.length * 2); P.set(this.P); this.P = P; }
    const P = this.P, w = this.n++ * 9;
    P[w] = ax * s; P[w + 1] = ay * s; P[w + 2] = az * s; P[w + 3] = (bx - ax) * s; P[w + 4] = (by - ay) * s; P[w + 5] = (bz - az) * s; P[w + 6] = (cx - ax) * s; P[w + 7] = (cy - ay) * s; P[w + 8] = (cz - az) * s;
  }
  /** How far (0 … 1) does the way from A to B get, and four more beside it that end at the corners of the lens, before one of them meets a face? */
  reach(ax, ay, az, bx, by, bz) {
    if (!this.n) return 1;
    ax -= this.x; ay -= this.y; az -= this.z; bx -= this.x; by -= this.y; bz -= this.z;
    const P = this.P, dx = bx - ax, dy = by - ay, dz = bz - az, h = Math.sqrt(dx * dx + dz * dz), sx = h > 1e-6 ? dz / h * LENS : LENS, sz = h > 1e-6 ? -dx / h * LENS : 0;
    const x0 = Math.min(ax, bx) - 0.4, x1 = Math.max(ax, bx) + 0.4, y0 = Math.min(ay, by) - 0.4, y1 = Math.max(ay, by) + 0.4, z0 = Math.min(az, bz) - 0.4, z1 = Math.max(az, bz) + 0.4;
    let best = 1;
    for (let w = 0, e = this.n * 9; w < e; w += 9) {
      const px = P[w], py = P[w + 1], pz = P[w + 2], ux = P[w + 3], uy = P[w + 4], uz = P[w + 5], vx = P[w + 6], vy = P[w + 7], vz = P[w + 8];
      if ((px > x1 && px + ux > x1 && px + vx > x1) || (px < x0 && px + ux < x0 && px + vx < x0) || (pz > z1 && pz + uz > z1 && pz + vz > z1) || (pz < z0 && pz + uz < z0 && pz + vz < z0)
        || (py > y1 && py + uy > y1 && py + vy > y1) || (py < y0 && py + uy < y0 && py + vy < y0)) continue;
      const tx = ax - px, ty = ay - py, tz = az - pz, qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, num = vx * qx + vy * qy + vz * qz;
      for (let k = 0; k < 5; k++) {
        const s = k === 0 ? 0 : k < 3 ? 1 : -1, ex = dx + sx * s, ey = dy + (k === 0 ? 0 : k & 1 ? LENS : -LENS), ez = dz + sz * s;
        const hx = ey * vz - ez * vy, hy = ez * vx - ex * vz, hz = ex * vy - ey * vx, det = ux * hx + uy * hy + uz * hz;
        if (det < 1e-9 && det > -1e-9) continue;
        const a = (tx * hx + ty * hy + tz * hz) / det;
        if (a < 0 || a > 1) continue;
        const b = (ex * qx + ey * qy + ez * qz) / det;
        if (b < 0 || a + b > 1) continue;
        const t = num / det;
        if (t > 0 && t < best) best = t;
      }
    }
    return best;
  }
}

export class FollowCamera {
  constructor(G) {
    this.G = G;
    this.yaw = Math.PI;        // default looks south; player.teleport(x, z, heading) re-aims it
    this.pitch = 0.2;
    this.dist = 5.4;           // desired boom length (user zoom)
    this._cur = 5.4;           // actual boom length after collision
    this._px = 0; this._py = PIVOT_H; this._pz = 0;
    this._idle = 0;            // seconds since the last look input
    this._room = new Float32Array(SLOTS); this._slot = 0; this._slotT = 0;      // the room of late, see _calm
    this._since = 9; this._row = 0; this._eyes = false; this._dark = false;
    this._fov = 0; this._aspect = 0;
    this._inited = false;
    this._faces = new Faces();
    this._fit = { d: 0, need: 0, side: false };
    this._cut = { x: Infinity, y: 0, z: 0, yaw: 0, pitch: 0, d: 0 };
  }

  /**
   * Jump straight to the ideal position (after teleports). While nobody sees anything, what stands around is not looked at: it is not all there yet, and
   * the start and the trips have other things to do. The first frame that is drawn does it (update).
   */
  snap() {
    const p = this.G.player;
    if (p) { this._px = p.pos.x; this._pz = p.pos.z; this._py = PIVOT_H + (p.groundY || 0); }
    this._dark = !!this.G.noRender;
    if (this._dark) this._faces.clear(); else this._near();
    this._cur = this._limit(this._distNow());
    this._forget();
    this._idle = 0;
    this._inited = true;
    this._lift = 0;
    this._apply();
  }
  _forget() { this._cut.x = Infinity; this._room.fill(this._cur); this._since = 9; this._row = 0; this._eyes = this._cur < HIDE_AT; }
  // The length the boom may have now, when lim is what there is room for: as long as there was room for all the time of late
  _calm(lim, dt) {
    const R = this._room, was = this._cur;
    for (this._slotT += dt; this._slotT >= SLOT; this._slotT -= SLOT) { this._slot = (this._slot + 1) % SLOTS; R[this._slot] = lim; }
    if (lim < R[this._slot]) R[this._slot] = lim;
    this._since += dt; this._row -= dt;
    if (was - lim > PUSH) { if (this._since > 0.15 && this._since < ROW) this._row = ROW_ON; this._since = 0; }
    if (lim < HIDE_AT) this._eyes = true;
    const least = (s) => { let m = lim; for (let k = 0, n = Math.round(s / SLOT); k <= n; k++) m = Math.min(m, R[(this._slot + SLOTS - k) % SLOTS]); return m; };
    if (this._eyes && least(HOLD_EYES) < OUT) return Math.min(lim, was);
    this._eyes = false;
    return least(this._row > 0 ? HOLD_ROW : HOLD);
  }

  /** Height of the lens at the end of a boom of the length len (sp: the sine of the pitch): a squeezed boom is raised, so that it looks over the character's head instead of into the back. */
  _ideal(len, sp) { return this._py + sp * len + 0.12 + RAISE * smooth(0.15, 0.8, len) * (1 - smooth(1.0, 2.3, len)); }

  _distNow() {
    const cam = this.G.camera;
    const portrait = cam && cam.aspect < 1;
    return this.dist * (portrait ? 1.14 : 1);
  }

  /**
   * Longest boom length ≤ want whose whole run from the pivot keeps PROBE_R clearance from buildings
   * (world.isBlocked probes) and passes below a bridge the player walks under. Returns 0 when there is no room at all: the
   * view then becomes first-person.
   */
  _limit(want) {
    if (this.G.dense && this.G.dense.eyes) return this.G.dense.eyes.limit(this, want);      // (?dense=1: he is in a shop, js/denseroom.js)
    const sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), d = this._clear(want), k = this._short(d, sp, cp, 0);
    if (k >= d || k < 0.05) return k;
    const c = this._clear(k);       // (ends now where nothing was asked before: not in the corner of a house)
    return c < k ? this._short(c, sp, cp, 0) : k;
  }
  // The same length, or as much of it as keeps clear of the faces of the real models by FACE (up: the lens is lifted by this much). The line goes on behind
  // the lens by as much: so the length changes evenly while he walks towards a face, and a boom that gets longer stops in front of one.
  _short(d, sp, cp, up) {
    const F = this._faces, hx = -Math.sin(this.yaw) * cp, hz = Math.cos(this.yaw) * cp;
    if (!F.n) return d;
    for (let i = 0; i < 8 && d > 0.05; i++) {
      const L = d + FACE, k = L / d, f = F.reach(this._px, this._py, this._pz, this._px + hx * L, this._py + (this._ideal(d, sp) + up - this._py) * k, this._pz + hz * L);
      if (f >= 1 || L * f - FACE > d - 0.01) return d;
      d = Math.max(0, L * f - FACE);      // (shorter, it runs a little differently: once more)
      up = Math.min(up, d * LIFT_PER);
    }
    return d > 0.05 && F.reach(this._px, this._py, this._pz, this._px + hx * d, this._ideal(d, sp) + up, this._pz + hz * d) < 1 ? 0 : d;
  }
  // (as far as the boom may get, in steps: while he zooms out they are gathered a few times and not in every frame)
  _near() { const G = this.G; if (G.dense) G.dense.seen(this); this._faces.gather(G.plateau, G.world, G.structures, this._px, this._py, this._pz, Math.ceil((this._distNow() + 1.5) / NEAR_ZOOM) * NEAR_ZOOM, performance.now()); }
  _clear(want) {
    const w = this.G.world;
    if (!w || typeof w.isBlocked !== 'function') return want;
    const cp = Math.cos(this.pitch);
    const hx = -Math.sin(this.yaw) * cp, hz = Math.cos(this.yaw) * cp; // horizontal boom per metre of length
    const hl = want * cp;
    if (hl < 0.05) return want;
    const N = Math.max(2, Math.ceil(hl / PROBE_STEP));
    let free = 0, hit = -1;
    const floor = this._py - PIVOT_H, sp = Math.sin(this.pitch), H = this._faces.hung;
    // (the height is that of the lens at the end of a boom of this length, or of the line to it, whichever is worse: a short boom is raised, see _ideal)
    const shut = (x, z, t) => {
      const g = w.floorY ? w.floorY(x, z, floor + t * RAMP) + CAM_MIN_Y : -Infinity, line = Math.max(g, this._py + sp * t), top = Math.max(g, this._ideal(t, sp)), roof = w.roofY ? w.roofY(x, z, floor + t * RAMP) : Infinity;
      if (roof < top + ROOF_CLEAR || (H.length && (w.hangs(H, x, z, line, ROOF_CLEAR) || w.hangs(H, x, z, top, ROOF_CLEAR)))) return true;
      return w.shuts(x, z, PROBE_R, line, floor, high) || (top > line + 0.2 && w.shuts(x, z, PROBE_R, top, floor, high));
    };
    // (on a raised way the houses beside it count; not if he stands so close to one of them, or in the room it has been given, that there is no telling)
    let high = false;
    try {
      high = !!w._aloft && w._aloft(this._px, this._pz, floor) && !w.shuts(this._px, this._pz, PROBE_R, this._py, floor, true);
      // the pivot trails the player slightly; if that lag put it against a wall, use the player's own spot
      if (w.isBlocked(this._px, this._pz, PROBE_R, false, floor)) {
        const p = this.G.player;
        if (!p || w.isBlocked(p.pos.x, p.pos.z, PROBE_R, false, floor)) return 0;
        this._px = p.pos.x; this._pz = p.pos.z;
      }
      for (let i = 1; i <= N; i++) {
        const t = want * i / N;
        if (shut(this._px + hx * t, this._pz + hz * t, t)) { hit = t; break; }
        free = t;
      }
      if (hit < 0) return want;
      for (let i = 0; i < 5; i++) {
        const m = (free + hit) * 0.5;
        if (shut(this._px + hx * m, this._pz + hz * m, m)) hit = m; else free = m;
      }
    } catch (e) { if (!this._told) { this._told = true; console.error(e); } return want; }
    return free;                 // a probed, free position
  }

  /**
   * How far the ground lets the boom reach (≤ want) and how high the camera has to be there → this._fit = { d, need, side }.
   * need: the lowest height from which the straight line to the pivot clears the ground by TERRAIN_CLEAR everywhere (and the
   * camera itself stays CAM_MIN_Y above the ground under it, and above the ground beside it). A bank or a hillside behind
   * the player is looked over, with a lift of at most LIFT_MAX and of no more than LIFT_PER per metre of boom; a step of the
   * ground that would take more (an abutment, a retaining wall at his back) ends the boom in front of it, like the wall of
   * a building, down to the first-person view. Nor is the camera lifted into a bridge overhead.
   * side: higher ground stands close beside the camera (it is not looked over: the near plane is pulled in instead).
   */
  _reach(dx, dz, want, ideal) {
    const w = (this.G.dense && this.G.dense.eyes) || this.G.world, floor = this._py - PIVOT_H, py = this._py, out = this._fit;
    out.d = want; out.need = floor + CAM_MIN_Y; out.side = false;
    if (!w || typeof w.floorY !== 'function') return out;
    // (a sample every third of a metre: with TERRAIN_CLEAR, no crest between two samples reaches the line on slopes up to 180 %)
    const n = Math.max(2, Math.min(48, Math.ceil(want * 3)));
    let rise = -Infinity, roof = Infinity, roofs = 0, good = 0, need = floor + CAM_MIN_Y, side = false;
    // the camera at the length l, with the steepest rise of the ground up to there: does it fit?
    const fits = (l, steep, i) => {
      const x = this._px - dx * l, z = this._pz - dz * l, up = floor + l * RAMP, base = ideal(l), most = base + Math.min(LIFT_MAX, l * LIFT_PER);
      need = Math.max(py + steep * l, w.floorY(x, z, up) + CAM_MIN_Y);
      if (need > most) return false;
      side = false;
      for (let s = -1; s < 2; s += 2) {
        const h = w.floorY(x - dz * SIDE * s, z + dx * SIDE * s, up) + CAM_MIN_Y / 2;
        if (h <= need) continue;
        if (h <= most) { need = h; continue; }
        side = true;
        if (w.floorY(x - dz * SIDE_LEAST * s, z + dx * SIDE_LEAST * s, up) + CAM_MIN_Y / 2 > most) return false;
      }
      if (need > base && w.wallAt && w.wallAt(x, z, PROBE_R, need)) return false;      // (nor into a wall beside or behind the ground it looks over)
      if (need > base && w.roofY) {   // lifted: not into a bridge above the camera, or above the line to it
        for (; roofs < i; roofs++) { const t = want * (roofs + 1) / n; roof = Math.min(roof, (w.roofY(this._px - dx * t, this._pz - dz * t, floor + t * RAMP) - ROOF_CLEAR - py) / t); }
        if (need > py + roof * l) return false;
      }
      return true;
    };
    try {
      for (let i = 1; i <= n; i++) {
        const l = want * i / n, was = rise, g = w.floorY(this._px - dx * l, this._pz - dz * l, floor + l * RAMP);
        rise = Math.max(rise, (g + TERRAIN_CLEAR - py) / l);
        // (only the ends of the boom that can be the last one are looked at closely)
        if (py + rise * l <= ideal(l) + Math.min(LIFT_MAX, l * LIFT_PER) && (i < n || fits(l, rise, i))) { good = l; continue; }
        let lo = good, hi = l;
        for (let k = 0; k < 5; k++) {
          const m = (lo + hi) * 0.5, h = w.floorY(this._px - dx * m, this._pz - dz * m, floor + m * RAMP);
          if (fits(m, Math.max(was, (h + TERRAIN_CLEAR - py) / m), i)) lo = m; else hi = m;
        }
        // (the place in front of the obstacle may itself be no place for the camera: closer then)
        for (; lo > 0.02 && !fits(lo, this._rise(dx, dz, lo, floor), Math.ceil(lo / want * n)); lo = lo > 0.4 ? lo - 0.33 : 0);
        if (lo <= 0.02) { lo = 0; need = floor + CAM_MIN_Y; side = false; }
        out.d = lo; out.need = need; out.side = side;
        return out;
      }
    } catch (e) { out.d = want; out.need = floor + CAM_MIN_Y; out.side = false; return out; }
    out.d = want; out.need = need; out.side = side;
    return out;
  }
  // the steepest rise of the line from the pivot over the ground (with TERRAIN_CLEAR) along the first l metres of the boom
  _rise(dx, dz, l, floor) {
    const w = (this.G.dense && this.G.dense.eyes) || this.G.world, n = Math.max(1, Math.ceil(l * 3));
    let r = -Infinity;
    for (let i = 1; i <= n; i++) { const t = l * i / n, g = w.floorY(this._px - dx * t, this._pz - dz * t, floor + t * RAMP); r = Math.max(r, (g + TERRAIN_CLEAR - this._py) / t); }
    return r;
  }

  /** Near plane: as far as the surroundings allow so its corners never cut a wall beside the camera. */
  _nearFor(x, z) {
    const w = (this.G.dense && this.G.dense.eyes) || this.G.world;
    if (!w || typeof w.isBlocked !== 'function') return NEAR_FAR;
    try { return w.isBlocked(x, z, NEAR_CLEAR, false, this._py - PIVOT_H) ? NEAR_TIGHT : NEAR_FAR; } catch (e) { return NEAR_FAR; }
  }

  _apply() {
    const cam = this.G.camera;
    if (!cam) return;
    // lens: wider on portrait phones so the character and the street are well framed
    if (cam.isPerspectiveCamera && cam.aspect !== this._aspect) {
      this._aspect = cam.aspect;
      const a = cam.aspect;
      const fov = a >= 1.3 ? 56 : a >= 1 ? 56 + (1.3 - a) / 0.3 * 6 : Math.min(72, 62 + (1 - a) * 18);
      if (Math.abs(fov - this._fov) > 0.01) { this._fov = fov; cam.fov = fov; cam.updateProjectionMatrix(); }
    }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = Math.sin(this.yaw) * cp, dz = -Math.cos(this.yaw) * cp; // look direction (horizontal part)
    let d = this._cur;
    const ideal = (len) => this._ideal(len, sp);
    const fit = this._reach(dx, dz, d, ideal);
    d = fit.d;
    if (d < this._cur) this._cur = d;
    let y = ideal(d);
    // the lift is eased so walking over rough ground does not shake the view; it is never less than what is needed (and
    // never more than the length of the boom allows)
    const lift = fit.need > y ? fit.need - y : 0;
    this._lift = Math.max(lift, Math.min(Math.min(LIFT_MAX, d * LIFT_PER), (this._lift || 0) + (lift - (this._lift || 0)) * 0.12));
    // (lifted over a bank, or by what is left of an earlier lift: not into the faces of a model above)
    if (this._lift > 0.01) {
      const k = this._short(d, sp, cp, this._lift);
      if (k < d) { d = this._cur = k; y = ideal(d); this._lift = Math.min(this._lift, d * LIFT_PER); }
    }
    y += this._lift;
    const cx = this._px - dx * d, cz = this._pz - dz * d;
    if (this.G.dense && this.G.dense.eyes) y = this.G.dense.eyes.under(cx, cz, y);      // (?dense=1: not into the ceiling of a shop)
    cam.position.set(cx, y, cz);
    cam.rotation.order = 'YXZ';
    // a lifted camera looks down a little more, so the character stays where it was in the frame
    cam.rotation.set(-(this.pitch + Math.atan2(this._lift, Math.max(1.2, d)) * 0.7), -this.yaw, 0);
    if (cam.isPerspectiveCamera) {
      const near = fit.side ? NEAR_TIGHT : this._nearFor(cx, cz);
      if (near !== cam.near) { cam.near = near; cam.updateProjectionMatrix(); }
    }
    // the avatar fades out as the camera closes in and is hidden in first-person range
    const p = this.G.player;
    if (p) {
      const op = d <= HIDE_AT ? 0 : smooth(HIDE_AT, FADE_AT, d);
      if (typeof p.setOpacity === 'function') p.setOpacity(op);
      else if (p.object3D) p.object3D.visible = op > 0;
    }
  }

  update(dt) {
    const G = this.G, p = G.player, inp = G.input;
    if (!p) return;
    dt = Math.min(dt || 0, 0.1);
    if (!this._inited || (this._dark && !G.noRender)) { const i = this._idle; this.snap(); this._idle = i; }

    // look / zoom input
    this._idle += dt;
    if (inp) {
      const l = inp.consumeLook();
      if (l.dx !== 0 || l.dy !== 0) {
        this.yaw = wrapPi(this.yaw + l.dx * SENS);
        this.pitch += l.dy * SENS;
        this._idle = 0;
      }
      const z = inp.consumeZoom ? inp.consumeZoom() : 0;
      if (z) this.dist *= Math.exp(z * 0.0011);
    }
    if (this.pitch < PITCH_MIN) this.pitch = PITCH_MIN; else if (this.pitch > PITCH_MAX) this.pitch = PITCH_MAX;
    if (this.dist < DIST_MIN) this.dist = DIST_MIN; else if (this.dist > DIST_MAX) this.dist = DIST_MAX;

    // gentle auto-align behind the player while walking without touching the camera
    const mv = inp ? inp.move : null;
    if (this._idle > 2.2 && p.speed > 0.6 && (!mv || (mv.y > 0.5 && Math.abs(mv.x) < 0.3))) {
      const diff = wrapPi(p.heading - this.yaw);
      const ad = Math.abs(diff);
      if (ad > 0.02 && ad < 2.5) {
        const ease = Math.min(1, (this._idle - 2.2) / 1.8);
        this.yaw = wrapPi(this.yaw + diff * (1 - Math.exp(-0.75 * ease * dt)));
      }
    }

    // follow the player (slight lag for a soft feel; large jumps snap)
    const tx = p.pos.x, tz = p.pos.z, ty = PIVOT_H + (p.groundY || 0);
    const ex = tx - this._px, ez = tz - this._pz;
    if (ex * ex + ez * ez > 400) { this._px = tx; this._pz = tz; this._py = ty; this._near(); this._cur = this._limit(this._distNow()); this._forget(); }
    else {
      const k = 1 - Math.exp(-14 * dt);
      this._px += ex * k; this._pz += ez * k;
      // (a jump in height is the ground itself being replaced by better elevation data: follow at once)
      if (Math.abs(ty - this._py) > 3) this._py = ty; else this._py += (ty - this._py) * (1 - Math.exp(-8 * dt));
    }

    // boom length with collision: pull in at once, ease back out slowly
    this._near();
    const lim = this._lim = this._limit(this._distNow()); let to = this._calm(lim, dt);
    // (what the ground and the lift over it took off its length in the last frame is not tried again before he moves or looks elsewhere: it would go to and fro)
    const c = this._cut;
    if (Math.abs(c.x - this._px) + Math.abs(c.z - this._pz) + Math.abs(c.y - this._py) < 0.03 && Math.abs(c.yaw - this.yaw) + Math.abs(c.pitch - this.pitch) < 0.01) { if (c.d < to) to = c.d; } else c.x = Infinity;
    if (to < this._cur) this._cur = this.G.dense && this.G.dense.eyes ? this.G.dense.eyes.draw(this._cur, to, dt) : to;      // never leave the camera behind a wall, not even for a frame
    else this._cur += Math.min((to - this._cur) * (1 - Math.exp(-3.2 * dt)), OUT_V * dt);

    const was = this._cur;
    this._apply();
    if (this._cur < was - 0.01) { c.d = this._cur; if (c.x === Infinity) { c.x = this._px; c.y = this._py; c.z = this._pz; c.yaw = this.yaw; c.pitch = this.pitch; } }
  }
}
