# fix-ground — progress log (fixes of the review of items 3-4: the ground under streets and pavements)

Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground` (branch `wt-fix-ground`, never pushed under that name; pushes go to
`claude/dazzling-albattani-mkq9ta`, fast-forward only). Started from c2b7037 on 2026-12-25 04:24 UTC.
Files: js/streets.js (new), js/world.js (`_bedOf`, `_trackBeds`, `_atGrade`), js/lattice.js, js/drape.js, js/opening.js (one line).
Scratch: `/tmp/claude-0/s/543019230490/scratchpad/fg/{base,tools,out,shots}` (base = frozen c2b7037 for the numbers "before").

## The rule (js/streets.js)

A street is level across up to its own edge: carriageway and pavements lie at the height of the centre line (mean of ±8 m, on wide streets
the middle one of three lines), and the ground for one smallest block beyond. Behind that the ground is the data; what differs by no more
than its noise (0.35 … 1.1 m) is evened out, all else begins at once, as a bank. Where footprints overlap (the drawn widths are estimates):
carriageway before pavement before rim, surface street before ramp / cutting / motorway, and among equals the height nearer to the data.
- Ramps that end at a tunnel mouth within 200 m (full to 120 m) beside a surface street, in a trench: raised to that street (until item 5).
- Below a bridge, railway or expressway a street goes on as it comes and goes (only taken down, never up; up to 90 m); of two carriageways
  side by side the one the data shows low decides.
- Tracks move the ground inside a street only at a crossing at grade; a railway bridge is never one (`_atGrade`).

Blocks: the small blocks at such edges are divided to 3.9 / 1.9 m (`Streets.divide` → js/lattice.js `latticeSteps(…, divide)`), every block
has the diagonal that fits (`Lattice.dg`). All of it is a pure function of the place: `fg/tools/border.mjs` compares the ground of neighbouring
cells along every border (0 differences wanted).
