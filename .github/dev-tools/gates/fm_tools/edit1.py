# replaces the opening code of js/plateau.js (survey, passages, raise, cut, lining) by the one that cuts cleanly
import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:120])
    s = s.replace(a, b)

rep("""import { initMeshers, applyHiddenBuildings, buildingMaterial, facadeSpec } from './meshers.js?v=4';
""", """import { initMeshers, applyHiddenBuildings, buildingMaterial, facadeSpec } from './meshers.js?v=4';
import { stamp, fill, rasterize, planOpening, planMargin, wallCuts, closings, clip, split } from './cutout.js?v=4';
""")
rep("""const OPEN_PAD = 0.8;                  // m: reach of an opening beyond its own cells (the wall line at its mouth)
""", "")
# --- comment and constants of the openings
a = s.index("// Roofs over streets and tracks. PLATEAU models")
b = s.index("const LOADING = 1, PREPARING = 2, SHOWN = 3;")
s = s[:a] + """// Roofs over streets and tracks. PLATEAU models shopping-street arcades, platform sheds, pedestrian decks and station
// buildings over the tracks as solid blocks from the ground up. Where such a model stands on a street or a railway
// line of the map instead of on a building footprint, it is opened below. A low roof over tracks, or a long, low roof
// along a street, is opened as a whole: its lower corners are raised to the clearance height, and nothing blocks there.
// Of any other model up to CANOPY_MAX_H the part over the carriageway (with the pavements beside it) or the tracks is cut
// away up to the clearance height, along a clean line, and closed again by a ceiling and walls (js/cutout.js): what
// remains stands, and blocks, where it is drawn.
// (real heights: an arcade roof up to 8.4 m, a platform shed up to 11.6 m, anything else up to 32 m)
// A model that cuts a street off completely (its cells bar the carriageway from one edge to the other, at whatever
// angle: a bridge between two buildings, a deck, a gate, a building the street passes through) is opened along that
// street in the same way: LOD2 models are solid down to the ground and carry no underside. This is done where the map has
// a street and no building, if the model is lower than CANOPY_CUT_H over the street (a tower there has more likely
// replaced a street that the map still shows), and where the map itself draws a public street through a building,
// whatever the height (see _passages). The height of the real underside is not in the data: the way through is
// CANOPY_CLEAR high, or lower under a lower roof.
const CANOPY_ROAD_H = 8.4 * HS, CANOPY_SHED_H = 11.6 * HS, CANOPY_MAX_H = 32 * HS, CANOPY_SLAB = 0.45, CANOPY_CLEAR = 4.6, CANOPY_LEAST = 2.4, CANOPY_PART_M2 = 60;
const CANOPY_CUT_H = 48 * HS, CANOPY_CUT_RUN = 2.25;   // (CANOPY_CUT_RUN: the end of a street reaching less than this into a model is no way through)
const CANOPY_SIDE = 5;                 // m: a way takes in what belongs to the street this far beside its carriageway or the tracks
const CUT_RES = 0.95, CUT_CELLS = 120000;   // cells of a way: at most this large (m), and at most so many over one model
const LINER_DEEP = 0.6;                // m: the walls along a way through a building begin this far under the lowest ground of the way
const STREET = 1, TRACKS = 2, CARRIAGE = 4, FOOTWAY = 8, TRACKBED = 16, HOUSE = 32, MAPPED = 64;   // what the map has in a cell (see _survey)
const ALL = 65535;
""" + s[b:]
rep("""    this._anyOpen = false;             // some tile has had a model opened below (see openNear)
""", """    this._cellRev = 0;                 // counts the map cells that have come in (see _refreshWalls)
""")
rep("G.world.onCellBuilt((cell) => { this._cellDirty.add(cell.key);", "G.world.onCellBuilt((cell) => { this._cellRev++; this._cellDirty.add(cell.key);")
rep("if (G.world.setSolid) G.world.setSolid((x, z) => this.solidAt(x, z), (x, z) => this.escape(x, z), (x, z) => this.openNear(x, z));",
    "if (G.world.setSolid) G.world.setSolid((x, z) => this.solidAt(x, z), (x, z) => this.escape(x, z));")
# --- a tile on screen (again)
rep("t.skirt = B.skirt; t.seat = null; t.undo = null; t.y0 = null; t.yg = null;", "t.skirt = B.skirt; t.seat = null;")
rep("""      t.cv = null; t.open = null; t.mouths = null;
      this._wallDirty.add(t);
    }
""", """      t.cv = null; t.seen = null; t.open = null; t.foot = null; t.cut = null; t.wi = 0;
      this._wallDirty.add(t);
    }
""")
a = s.index("    if (t.cv) { // roofs over streets found before the rebuild")
b = s.index("    this.group.add(B.group);\n    S.tris += t.tris;")
s = s[:a] + """    if (t.cut) this._openAgain(t);   // roofs over streets found before the rebuild
""" + s[b:]
rep("""    if (t.skirt) { S.skirts -= t.skirt.used; t.skirt = null; }
    t.undo = null;
  }
""", """    if (t.skirt) { S.skirts -= t.skirt.used; t.skirt = null; }
    t.tix = null; t.stale = null;
  }
""")
rep("t.state = 0; t.hm = null; t.bld = null; t.segs = null; t.segb = null; t.skc = null; t.cv = null; t.open = null; t.mouths = null;",
    "t.state = 0; t.hm = null; t.bld = null; t.segs = null; t.segb = null; t.skc = null; t.cv = null; t.seen = null; t.open = null; t.foot = null; t.cut = null; t.wW = null;")
rep("t.seat = t.how = t.glo = t.dip = t.runLo = t.runHi = t.sd = t.ns = t.y0 = t.yg = t.wS = t.pre = null;", "t.seat = t.how = t.glo = t.dip = t.runLo = t.runHi = t.sd = t.ns = t.wS = t.pre = null;")
# --- queries
a = s.index("  /** True within a step of where a real model on screen has been opened below: its wall lines do not block there. */")
b = s.index("  /** True where a real model on screen has been opened below (a roof over a street or over tracks: see CANOPY_*). */")
s = s[:a] + s[b:]
rep("""      const B = t.bld, sg = t.segs, cv = t.cv, lx = x - t.ox, lz = z - t.oz;
      for (let o = 0; o < B.length; o += BST) {
        if (!B[o + 9] || (cv && cv[o / BST] === 2) || x < B[o] - maxD || x > B[o + 2] + maxD || z < B[o + 1] - maxD || z > B[o + 3] + maxD) continue;
        for (let k = B[o + 8] * 4, e = k + B[o + 9] * 4; k < e; k += 4) {
""", """      const B = t.bld, cut = t.cut, lx = x - t.ox, lz = z - t.oz;
      for (let o = 0; o < B.length; o += BST) {
        if (!B[o + 9] || x < B[o] - maxD || x > B[o + 2] + maxD || z < B[o + 1] - maxD || z > B[o + 3] + maxD) continue;
        const C = cut && cut.get(o / BST), sg = C ? C.lines : t.segs;   // (of a model that has been opened: what still stands)
        for (let k = C ? 0 : B[o + 8] * 4, e = C ? C.nStand * 4 : k + B[o + 9] * 4; k < e; k += 4) {
""")
# --- seating
rep("const D = new Float32Array(nb), did = !first && t.undo ? new Uint8Array(nb) : null;", "const D = new Float32Array(nb), did = !first && t.cut ? new Uint8Array(nb) : null;")
rep("t.dip[i] = dip; if (t.cv && t.cv[i] === 1) t.cv[i] = 0; this._wallDirty.add(t); }", "t.dip[i] = dip; if (t.cv && t.cv[i] < 2) { t.cv[i] = 0; t.seen[i] = 0; t.wRev = -1; } this._wallDirty.add(t); }")
a = s.index("    if (did) {   // what was opened below: again, from the ground as it is now (unless nothing has changed for it)")
b = s.index("    this._skirt(t);\n    const ms = performance.now() - tA, kind = first ?")
s = s[:a] + """    if (did) {   // what was opened below: again, from the ground as it is now (unless nothing has changed for it)
      let anew = false;
      for (const [i, C] of t.cut) if (did[i] && (this._levels(t, i, C) || D[i] !== 0)) { if (C.plan) { this._cut(t, i, C); anew = true; } else this._raise(t, i, C); S.reopened++; }
      if (anew) { this._compile(t); this._line(t); }
    }
""" + s[b:]
open(p, 'w', encoding='utf8').write(s)
print('ok')
