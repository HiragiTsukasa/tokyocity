# terrain-dependents — progress log (roadmap items 3-5, everything that stands or moves on the ground)

Status: IN PROGRESS on branch `claude/dazzling-albattani-mkq9ta`, started from 7f1f767 (work branch only, never main).

Files of this step: js/props.js, js/traffic.js, js/trainride.js, js/ui.js (arrival spots), js/minimap.js if needed, small
hooks in js/world.js / js/meshers.js. README where it speaks about props, vehicles and trains.

## State

| part | state |
|---|---|
| 1. Baseline copy, measuring tools, "before" numbers | done |
| 2. js/props.js | done (see below) |
| 3. js/traffic.js: cars, pedestrians, trains | open |
| 4. js/ui.js: arrival spots | open |
| 5. Pictures at all places, boot matrix, timings, README | open |

## Findings before the work (reading of 7f1f767)

- js/props.js lifted EVERY vertex by the ground under it (`MB.v`, `LIFT`), templates by the ground under their foot: wires followed
  the ground instead of hanging between pole tops, poles leaned, props on pavements stood on the ground under the kerb (15 cm too
  low), shop signs used heights above the ground under the sign, not the floor of the building.
- js/traffic.js: heading + pitch only, no roll; pitch from ±1.4 m differences, eased; pedestrians' height sampled every 4th
  frame and eased (lag up to 8 cm on slopes); trains stand on the ground under the track, not on the drawn track level
  (`cell.tracks`), both bogies clamped to one segment.
- js/trainride.js draws a procedural 2D scene and samples nothing of the world: no change needed.

## Hooks added to other modules

- js/world.js `_finishBuild`: a rebuilt cell is announced to the disposed callbacks as `old.next = cell`, so that what stands in
  the old one can move over instead of vanishing until it is made again. `world.shoreDist(x, z, reach)`: distance to the nearest
  real shore. Roads carry `rd.line` (the drawn level of a track: `{pts, y, s, air, paved}`) and `rd.deckLine` (the drawn level of
  an elevated carriageway).
- js/meshers.js `buildDeck`: writes `rd.deckLine`.

## js/props.js: how it works now

- Every prop has ONE foot: `_foot(x, z, ref)` = `world.groundY` (ground + kerb) or, on a bridge, the height of the deck. All its
  heights count from there (`stand()` / `stood()`), vertical things stay vertical, bases reach 0.1 – 0.7 m into the ground.
- Rails and hedges are cut where the ground bends (`footBends`) and drawn as sloped bars; wires hang between the real pole tops;
  a service drop ends at the real wall; wall signs count from the floor of the building they hang on.
- Crosswalks and stop lines are laid on the ground along its lattice (`world.drape`), on a street bridge in pieces of 0.55 m
  (`_bridgeY`: only the carriageway of a street bridge counts, not a path deck that touches it). Nothing is painted or put up
  over open water beside a bridge that is narrower than its street.
- `firm()`: no foot on a brink (cutting, retaining wall, shore), inside a railway opening, or on ground steeper than its kind allows.
- The record of a cell keeps where each prop stands (`rec.items`, `rec.wires`, `rec.paint`). When the ground of a cell or of its
  neighbour changes, `_reseat` moves the vertices by the difference and `_repaint` lays the paint again; only then is the cell
  queued for a full regeneration. Nothing disappears in between.

Measured (q = high, desktop, about 26 cells per place; props within 3 cm of `world.groundY`, before → after): okutamaeki 100 → 100 %
(2,660 props) · takaosanguchi 100 → 100 % · dogenzaka 62.4 → 100 % · kudan 69.6 → 100 % · kagurazaka 66.6 → 100 % · tamacenter
65.6 → 100 % · chidori 75.3 → 100 % · nihonbashi 53.5 → 100 %. Ground of a cell exchanged while its props stand (elevation host
down and back): dogenzaka 14 of 14 cells kept their props, nihonbashi 12 of 12, foot error at that moment 0, no orphans, errors 0.
Generation per cell 3.4 – 4.4 ms (before 3.3 – 4.5), longest single step 1.4 ms, idle `update()` about 1 µs, triangles unchanged.

Known defects of this part
- Crosswalk paint at the very ends of three low bridges is off by up to 0.17 m (nakameguro (-5982, 4156): 24 of 3,940 triangles;
  nihonbashi (128, -564): 19 of 8,799; kagurazaka (-1993, -2401), where the 飯田橋 junction lies over the moat: 8 of 5,286).
- A crosswalk that is crossed by a path deck lies partly under that deck (dogenzaka (-6010, 2633)).

## Scratch tools (…/scratchpad/td, not in the repo)

`base/` frozen copy of 7f1f767 (`ROOT=…/td/base`), `tools/`: lib.js, t_props.js (foot test), t_rebuild.js, t_traffic.js,
look.js (contact sheets), viewat.js (pictures from given positions), probe.js + `probes/*.js`; `out/*_before.txt`.
