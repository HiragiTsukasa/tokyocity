import sys
p, core, cut = sys.argv[1:4]
s = open(p, encoding='utf8').read()
core = open(core, encoding='utf8').read(); cut = open(cut, encoding='utf8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:140])
    s = s.replace(a, b)
a = s.index("  // Collision for one tile: the ground-level wall lines of every real building in it (never a simplified stand-in).")
b = s.index("  // The streets that building i of a tile cuts off: → the cells of the height map to open along them, or null.")
s = s[:a] + core + s[b:]
a = s.index("  // open building i of a tile below: its vertices under the clearance height are lifted up to it (cv 2: everywhere,")
b = s.index("// How far a model leaves its true elevation. X: drawn ground")
s = s[:a] + cut + s[b:]
# --- the passages look at the model's own cells
rep("  // The streets that building i of a tile cuts off: → the cells of the height map to open along them, or null.",
    "  // The streets that building i of a tile cuts off: → the cells to open along them, or null. w: a window over the model\n  // (tile coordinates, see js/cutout.js), own: its cells there, G: what the map has in them, at(cell): height of the model.")
a = s.index("  _passages(t, i, ways, lim) {")
b = s.index("    let out = null;\n    for (let w = 0; w < ways.lines.length; w++) {")
s = s[:a] + """  _passages(t, i, ways, w, own, G, at) {
    const B = t.bld, o = i * BST, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
    const x0 = w.x0 + t.ox, z0 = w.z0 + t.oz, nx = w.nx, nz = w.nz, res = w.res, STEP = 0.5, dip = t.dip ? t.dip[i] : 0, lowModel = B[o + 4] - dip < CANOPY_CUT_H;
    const cell = (x, z) => {   // the cell of the model under (x,z), or -1
      const c = Math.floor((x - x0) / res), r = Math.floor((z - z0) / res);
      return c >= 0 && r >= 0 && c < nx && r < nz && own[r * nx + c] ? r * nx + c : -1;
    };
""" + s[b:]
rep("    for (let w = 0; w < ways.lines.length; w++) {\n      const L = ways.lines[w], p = L[0]", "    for (const L of ways.lines) {\n      const p = L[0]")
rep("      const G = new Int32Array(ns * nl).fill(-1);   // the cell of the model under every sample", "      const M = new Int32Array(ns * nl).fill(-1);   // the cell of the model under every sample")
rep("if (q >= 0) { G[a * nl + l] = q; any = true; }", "if (q >= 0) { M[a * nl + l] = q; any = true; }")
rep("for (let a = 0; a < ns; a++) if (G[a * nl + l0] >= 0) {", "for (let a = 0; a < ns; a++) if (M[a * nl + l0] >= 0) {")
rep("if (D[k2] >= 0 || G[k2] < 0) continue;", "if (D[k2] >= 0 || M[k2] < 0) continue;")
rep("if (inC[k2] || G[k2] < 0) continue;", "if (inC[k2] || M[k2] < 0) continue;")
rep("""          const hs = e.map((k) => d[G[k]] & 32767).sort((x, y) => x - y);
          let nm = 0, nc = 0;
          for (let u = 0, every = Math.max(1, Math.round(e.length / 5)); u < e.length; u += every) {
            const f = -tg + (e[u] - a * nl) * dl;
            nc++; if (world.inFootprint(S[a * 4] - S[a * 4 + 3] * f, S[a * 4 + 1] + S[a * 4 + 2] * f, 0)) nm++;
          }
""", """          const hs = e.map((k) => at(M[k])).sort((x, y) => x - y), nc = e.length;
          let nm = 0;
          for (const k of e) if (G[M[k]] & HOUSE) nm++;
""")
rep("if (a >= b1 && a <= b2 && !seen.has(G[k])) { seen.add(G[k]); Q.push(G[k]); } }", "if (a >= b1 && a <= b2 && !seen.has(M[k])) { seen.add(M[k]); Q.push(M[k]); } }")
rep("const q2 = r2b * nx + c2, x = h.x0 + (c2 + 0.5) * res, z = h.z0 + (r2b + 0.5) * res;\n              if (seen.has(q2) || cell(x, z) < 0 || !along(x, z, s1, s2)) continue;",
    "const q2 = r2b * nx + c2;\n              if (seen.has(q2) || !own[q2] || !along(x0 + (c2 + 0.5) * res, z0 + (r2b + 0.5) * res, s1, s2)) continue;")
# --- foundation walls
rep("const PP = PLAIN_P || (PLAIN_P = facadeSpec().plain), h = t.hm, open = t.open;", "const PP = PLAIN_P || (PLAIN_P = facadeSpec().plain);")
a = s.index("    for (let i = 0; i < nb; i++) {\n      const c = cv ? cv[i] : 0, o = i * BST;\n      if (c === 2) continue;   // a roof: it has been lifted off the ground")
b = s.index("    const used = sk.cap - v / 6;")
s = s[:a] + """    for (let i = 0; i < nb; i++) {
      const o = i * BST, C = cv && cv[i] >= 2 ? t.cut.get(i) : null;
      const wall = (k, ax, az, bx, bz, s0) => { if (gap(i, k) > min) put(ax, az, bx, bz, seat[i] + sb[k], rl[k] - SKIRT_FOLD * (rh[k] - rl[k]) - SKIRT_DEEP, i, s0); };
      // (of a model that has been opened below: under what still stands)
      if (C) for (let j = 0, L = C.lines; j < C.nStand; j++) wall(C.from[j * 2], L[j * 4], L[j * 4 + 1], L[j * 4 + 2], L[j * 4 + 3], C.from[j * 2 + 1]);
      else for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) wall(k, sg[k * 4], sg[k * 4 + 1], sg[k * 4 + 2], sg[k * 4 + 3], 0);
    }
""" + s[b:]
# --- housekeeping
rep("""    for (let k = 0; k < 2 && this._wallDirty.size && performance.now() - t0 < 3; k++) {
      const t = this._wallDirty.values().next().value;
      this._wallDirty.delete(t);
      if (t.state === SHOWN) this._refreshWalls(t);
    }
""", """    // (behind a loading screen there is more time)
    const until = t0 + (this.G.paused || this.G.noRender ? 10 : 3);
    while (this._wallDirty.size && performance.now() < until) {
      const t = this._wallDirty.values().next().value;
      if (t.state !== SHOWN || !this._refreshWalls(t, until)) this._wallDirty.delete(t);
    }
""")
rep("if (hit >= tot * COVER) return foot * 2 >= hit ? 2 : open * 2 >= hit ? 3 : 1;", "if (hit >= tot * COVER) return foot * 2 >= hit ? 2 : (foot + open) * 2 >= hit ? 3 : 1;")
open(p, 'w', encoding='utf8').write(s)
print('ok')
