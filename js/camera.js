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
const CAM_MIN_Y = 0.35;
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
const RAMP = 0.25;            // a bridge the player walks down may rise this steeply behind him and still be the floor, not a roof
const LIFT_MAX = 2.2, LIFT_PER = 0.9;   // the camera is lifted over rising ground by at most this, and this much per metre of boom; beyond it the boom shortens

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
function wrapPi(a) { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; }

export class FollowCamera {
  constructor(G) {
    this.G = G;
    this.yaw = Math.PI;        // default looks south; player.teleport(x, z, heading) re-aims it
    this.pitch = 0.2;
    this.dist = 5.4;           // desired boom length (user zoom)
    this._cur = 5.4;           // actual boom length after collision
    this._px = 0; this._py = PIVOT_H; this._pz = 0;
    this._idle = 0;            // seconds since the last look input
    this._fov = 0; this._aspect = 0;
    this._inited = false;
    this._fit = { d: 0, need: 0, side: false };
  }

  /** Jump straight to the ideal position (after teleports). */
  snap() {
    const p = this.G.player;
    if (p) { this._px = p.pos.x; this._pz = p.pos.z; this._py = PIVOT_H + (p.groundY || 0); }
    this._cur = this._limit(this._distNow());
    this._idle = 0;
    this._inited = true;
    this._lift = 0;
    this._apply();
  }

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
    const w = (this.G.dense && this.G.dense.eyes) || this.G.world;
    if (!w || typeof w.isBlocked !== 'function') return want;
    const cp = Math.cos(this.pitch);
    const hx = -Math.sin(this.yaw) * cp, hz = Math.cos(this.yaw) * cp; // horizontal boom per metre of length
    const hl = want * cp;
    if (hl < 0.05) return want;
    const N = Math.max(2, Math.ceil(hl / PROBE_STEP));
    let free = 0, hit = -1;
    const floor = this._py - PIVOT_H, sp = Math.sin(this.pitch);
    const shut = (x, z, t) => w.isBlocked(x, z, PROBE_R, false, floor) || (w.roofY && w.roofY(x, z, floor + t * RAMP) < this._py + sp * t + ROOF_CLEAR) || (w.wallAt && w.wallAt(x, z, PROBE_R, this._py + sp * t));
    try {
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
    } catch (e) { return want; }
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
    // squeezed boom: lift the camera so it looks over the character's head instead of into the back
    const ideal = (len) => this._py + sp * len + 0.12 + RAISE * smooth(0.15, 0.8, len) * (1 - smooth(1.0, 2.3, len));
    const fit = this._reach(dx, dz, d, ideal);
    d = fit.d;
    if (d < this._cur) this._cur = d;
    let y = ideal(d);
    // the lift is eased so walking over rough ground does not shake the view; it is never less than what is needed (and
    // never more than the length of the boom allows)
    const lift = fit.need > y ? fit.need - y : 0;
    this._lift = Math.max(lift, Math.min(Math.min(LIFT_MAX, d * LIFT_PER), (this._lift || 0) + (lift - (this._lift || 0)) * 0.12));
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
    if (!this._inited) { this.snap(); }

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
    if (ex * ex + ez * ez > 400) { this._px = tx; this._pz = tz; this._py = ty; this._cur = this._limit(this._distNow()); }
    else {
      const k = 1 - Math.exp(-14 * dt);
      this._px += ex * k; this._pz += ez * k;
      // (a jump in height is the ground itself being replaced by better elevation data: follow at once)
      if (Math.abs(ty - this._py) > 3) this._py = ty; else this._py += (ty - this._py) * (1 - Math.exp(-8 * dt));
    }

    // boom length with collision: pull in at once, ease back out slowly
    const lim = this._limit(this._distNow());
    if (lim < this._cur) this._cur = this.G.dense && this.G.dense.eyes ? this.G.dense.eyes.draw(this._cur, lim, dt) : lim;      // never leave the camera behind a wall, not even for a frame
    else this._cur += (lim - this._cur) * (1 - Math.exp(-3.2 * dt));

    this._apply();
  }
}
