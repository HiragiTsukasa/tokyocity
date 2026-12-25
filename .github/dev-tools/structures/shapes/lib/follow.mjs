// Flights and landings from a height profile (scan points of an open stair, ground grid under the others).
// segments(h, L): where the flat pieces are.   follow(h, L, ya, yb, bends): pieces with heights that stay on the ground.
const S = .5; // distance of the samples of a profile (m)
const fill = (h, part) => { const n = h.length, v = h.slice(); let known = 0; for (const x of v) if (x !== null) known++; if (known < n * part) return null; for (let i = 0; i < n; i++) if (v[i] === null) { let a = i - 1, b = i + 1; while (a >= 0 && v[a] === null) a--; while (b < n && v[b] === null) b++; v[i] = a < 0 ? v[b] : b >= n ? v[a] : v[a] + (v[b] - v[a]) * (i - a) / (b - a); } return v; };
/** flights and landings of a height profile h (every 0.5 m, null = unknown): [[s0, s1, flat?], ...] or null */
export function segments(h, L) {
  const v = h.length < 5 ? null : fill(h, .6); if (!v) return null; const n = v.length;
  const sg = Math.sign(v[n - 1] - v[0]) || 1, d = []; for (let i = 0; i < n - 1; i++) d.push((v[i + 1] - v[i]) / S * sg); const m = d.map((_, i) => { const w = d.slice(Math.max(0, i - 1), i + 2).sort((a, b) => a - b); return w[w.length >> 1]; }), top = [...m].sort((a, b) => a - b)[Math.floor(m.length * .7)]; if (top < .18) return null;
  const flat = m.map(x => x < top * .4), out = []; for (let i = 0; i < flat.length;) { let j = i; while (j < flat.length && flat[j] === flat[i]) j++; out.push([i * S, Math.min(L, j * S), flat[i]]); i = j; }
  for (let ch = true; ch;) { ch = false; for (let i = 0; i < out.length; i++) { const l = out[i][1] - out[i][0]; if (out.length > 1 && (out[i][2] ? l < .95 : l < .7)) { if (i) out[i - 1][1] = out[i][1]; else out[i + 1][0] = out[i][0]; out.splice(i, 1); for (let k = 1; k < out.length; k++) if (out[k][2] === out[k - 1][2]) { out[k - 1][1] = out[k][1]; out.splice(k, 1); k--; } ch = true; break; } } }
  out[out.length - 1][1] = L; return out; }
/** A stair that lies on the ground. h = ground every 0.5 m along the path, ya and yb = heights of its ends, bends = [[place, length of the landing], ...].
 *  -> {seg: [[s0, s1, level?, y0, y1], ...], off: largest distance from the ground, seen: a landing shows} or null: ground not known, ends not on it, or a wall in the way (off > limit).
 *  Works over an embankment too: up one side, down the other. */
export function follow(h, L, ya, yb, bends = [], limit = .6) {
  const n = h.length, v = n < 5 ? null : fill(h, .7); if (!v) return null; const e0 = ya - v[0], e1 = yb - v[n - 1]; if (Math.abs(e0) > .8 || Math.abs(e1) > .8) return null;
  const F = Math.min(3, L / 2), g = v.map((x, i) => (i && i < n - 1 ? [v[i - 1], x, v[i + 1]].sort((a, b) => a - b)[1] : x) + e0 * Math.max(0, 1 - i * S / F) + e1 * Math.max(0, 1 - (L - i * S) / F));
  // never steeper than a stair: the middle between the two envelopes of that slope leaves the ground as little as possible
  const st = Math.max(.9, Math.abs(yb - ya) / L * 1.2), u = g.slice(), w = g.slice(); for (let i = 1; i < n; i++) { u[i] = Math.min(u[i], u[i - 1] + st * S); w[i] = Math.max(w[i], w[i - 1] - st * S); } for (let i = n - 2; i >= 0; i--) { u[i] = Math.min(u[i], u[i + 1] + st * S); w[i] = Math.max(w[i], w[i + 1] - st * S); }
  let off = 0; const y = g.map((x, i) => { const s = i * S, a = (u[i] + w[i]) / 2, q = Math.min(Math.max(a, ya - st * s, yb - st * (L - s)), ya + st * s, yb + st * (L - s)); off = Math.max(off, Math.abs(q - x)); return q; }); if (off > limit) return null;
  const at = s => { const i = Math.min(n - 1, Math.floor(s / S)), f = s / S - i; return i >= n - 1 ? y[n - 1] + (yb - y[n - 1]) * Math.min(1, (s - (n - 1) * S) / (L - (n - 1) * S || 1)) : y[i] + (y[i + 1] - y[i]) * f; };
  // tops and hollows part the way into pieces that only rise or only fall
  const cut = [0, n - 1], split = (a, b) => { const lo = Math.min(y[a], y[b]), hi = Math.max(y[a], y[b]); let m = .6, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.max(y[i] - hi, lo - y[i]); if (d > m) { m = d; k = i; } } if (k < 0) return; const q = y[k] > hi ? 1 : -1; let p = k, r = k; while (p - 1 > a && (y[k] - y[p - 1]) * q < .15) p--; while (r + 1 < b && (y[k] - y[r + 1]) * q < .15) r++; k = (p + r) >> 1; cut.push(k); split(a, k); split(k, b); }; split(0, n - 1); cut.sort((a, b) => a - b);
  const out = []; for (let c = 0; c + 1 < cut.length; c++) { const a = cut[c], b = cut[c + 1], end = b === n - 1 ? L : b * S, q = segments(y.slice(a, b + 1), end - a * S) || [[0, end - a * S, false]]; for (const [p, r, f] of q) { const l = out[out.length - 1]; if (l && l[2] && f) l[1] = a * S + r; else out.push([a * S + p, a * S + r, f]); } }
  const seen = out.some(q => q[2]); for (const [c, l] of bends) { const i = out.findIndex(q => !q[2] && c - l / 2 > q[0] + .3 && c + l / 2 < q[1] - .3); if (i >= 0) { const [a, b] = out[i]; out.splice(i, 1, [a, c - l / 2, false], [c - l / 2, c + l / 2, true], [c + l / 2, b, false]); } }
  // heights: a short flat piece is level, the flights between them follow the ground in pieces of one slope
  const mean = (a, b) => { let t = 0, k = 0; for (let s = a; s <= b + 1e-6; s += Math.max(.1, (b - a) / 8)) { t += at(Math.min(b, s)); k++; } return t / k; };
  for (const q of out) { const a = q[0] < .01 ? ya : at(q[0]), b = q[1] > L - .01 ? yb : at(q[1]); if (q[2] && Math.abs(b - a) < .1 * (q[1] - q[0]) + .05 && q[1] - q[0] < 8) { const m = q[0] < .01 ? ya : q[1] > L - .01 ? yb : mean(q[0], q[1]); q[3] = q[4] = m; } else { q[3] = a; q[4] = b; if (Math.abs(b - a) > .1 * (q[1] - q[0]) + .05) q[2] = false; } }
  for (let i = 1; i < out.length; i++) if (!out[i][2] && !out[i - 1][2]) { out[i - 1][1] = out[i][1]; out[i - 1][4] = out[i][4]; out.splice(i--, 1); }
  for (let i = 0; i < out.length; i++) if (!out[i][2]) { if (i) out[i][3] = out[i - 1][4]; if (i + 1 < out.length) out[i][4] = out[i + 1][3]; }
  const R = []; const flight = (a, b, y0, y1) => { let m = 1, k = 0; for (let s = Math.ceil(a / S) * S; s < b; s += S) { const e = Math.min(s - a, b - s); if (e < .9) continue; const d = Math.abs(at(s) - y0 - (y1 - y0) * (s - a) / (b - a)) / (e < 1.6 ? .4 : .22); if (d > m) { m = d; k = s; } } if (k) { flight(a, k, y0, at(k)); flight(k, b, at(k), y1); } else R.push([a, b, Math.abs(y1 - y0) < .1 || Math.abs(y1 - y0) < .1 * (b - a), y0, y1]); };
  for (const q of out) if (q[2]) R.push(q); else flight(q[0], q[1], q[3], q[4]);
  for (let i = 1; i < R.length; i++) if (R[i][2] && R[i - 1][2] && Math.abs(R[i][3] - R[i][4]) < .02 && Math.abs(R[i - 1][3] - R[i - 1][4]) < .02) { R[i - 1][1] = R[i][1]; R[i - 1][4] = R[i][4]; R.splice(i--, 1); }
  return { seg: R, off, seen }; }
