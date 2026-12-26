# struct-levels: walking on several levels (footbridges, decks, stairs, underpasses, tunnels)

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (26 Dec 01:16 JST), checked in the transcript.
Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-levels`, branch wt-struct-levels, from 044b96f. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/slv/`.

## Log
- 2026-12-26 02:50 UTC started; notes read, no code yet.
- 03:10 design decided (below).

## Design
- ONE floor system stays: `cell.decks`. New kinds of entry: stairs (line = path of the stair in the data, `stair: 1`) and LOW floors (`low: 1`: ramps of underpasses, tunnels,
  stairs that go down). `World.floorY` takes a low floor when the ground lies more than a step above the feet; sides of a low floor are walls by themselves (`_keep`).
- The ground opens (mask: js/opening.js) over open ramps and over stairs; walls from the floor up to the ground. Where a tunnel is covered the ground stays; where the smeared
  elevation dips into the tunnel it is cut and a lid is laid.
- Which tunnels are open: kind 7 with `src` below 3 (both mouths known, floor interpolated); it is a rule of the place, so both map tiles decide the same. Others: a dark closed portal.
- Bodies of footbridges, stairs, lifts: a writer of my own into the mesh `elevated` (no draw call more), from `t.shapes`. js/cellmesh.js `buildSpan` stays the affair of struct-shapes for everything but paths.
- 04:00 stairs (js/stairs.js), girders and columns of footbridges (js/footways.js), ways below the ground (js/lowways.js: ramps, tunnels with both mouths known, portals) work in Node and in the browser; first commit.
  Crossing test with a search for a way round (slv/tools/xpass.mjs), 上野: 762 walks, 6 blocked.
