# fix-ground — progress log (fixes of the review of items 3-4: the ground under streets and pavements)

Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground` (branch `wt-fix-ground`, never pushed under that name; pushes go to
`claude/dazzling-albattani-mkq9ta`, fast-forward only). Started from c2b7037 on 2026-12-25 04:24 UTC.
Files: js/streets.js (new), js/world.js (`_bedOf`, `_trackBeds`, `_atGrade`), js/lattice.js, js/drape.js, js/opening.js (one line).
Outside of my files, small: js/tileworker.js (corridor pass of divided roads), js/meshers.js (one line of the ground shader),
js/plateau.js (a comment), README.md (three passages of 地形).
Scratch: `/tmp/claude-0/s/543019230490/scratchpad/fg/{base,snap,tools,out,shots}` (base = frozen c2b7037 for the numbers "before").

## The rule (js/streets.js)

A street is level across up to its own edge: carriageway and pavements lie at the height of the centre line (mean of ±8 m, on wide streets
the middle one of three lines), and the ground for one smallest block beyond. Behind that the ground is the data; what differs by no more
than its noise (0.35 … 1.1 m) is evened out, all else begins at once, as a bank that rises or falls evenly over its first 3 m. Where footprints overlap (the drawn widths are estimates):
carriageway before pavement before rim, surface street before ramp / cutting / expressway, and among equals the height nearer to the data.
- Ramps to a tunnel (map layer below 0, or up to 200 m from a mouth) that leave no room for a bank (gap to the street below 2 … 6 m) and lie
  in a trench are raised to that street, evenly along their length, both carriageways of an underpass alike. Until item 5.
- Below a bridge, railway or expressway a street goes on as it comes and goes (only taken down, never up; up to 90 m); of two carriageways
  side by side the one the data shows low decides. The last 14 m before a tunnel mouth and the last 12 m before a bridge stay on the line on
  which the street comes.
- Tracks move the ground inside a street only at a crossing at grade; a railway bridge is never one (`_atGrade`).

Blocks: the small blocks at such edges are divided to 3.9 / 1.9 m (`Streets.divide` → js/lattice.js `latticeSteps(…, divide)`), every block
has the diagonal that fits (`Lattice.dg`). All of it is a pure function of the place, and no cell looks further than its eight neighbours
(that is why ramps end at 200 m): `fg/tools/border.mjs` compares the ground of neighbouring cells along every border (0 differences wanted).

## Decisions

- One street level instead of zones of 8 + 8 m: a zone wider than the street takes the neighbour's height away; a zone as wide as the street
  needs blocks smaller than 7.75 m at the edge (cost below).
- No walls (as js/beds.js has at tracks) but steep grass banks: a wall needs the real retaining walls, which come with item 5.
- The bank is spread over 3 m (SLOPE), not put between one node and the next: the step ran from node to node and stood as a row of green
  teeth beside every street that does not run along the grid (`wave_off.mjs`, 2 m beyond the edge, two tiles, bends > 0.3 / > 0.6 / > 1 m
  that the data has not: before all of this 5,670 / 2,063 / 674 m, with the step 11,247 / 4,130 / 1,436 m, spread 3,156 / 357 / 165 m).
- Filled ramps only where the drawn widths leave no room: elsewhere the data shows a cutting and the cutting stays.
- js/tileworker.js widened the halves of a divided road over ramps and frontage roads of their own direction; now up to the middle between.
- Steep ground is textured from above: the mapping for walls (normal × position) drew rings on it, because its normals turn within a face.
