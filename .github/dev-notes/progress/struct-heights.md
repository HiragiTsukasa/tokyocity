# struct-heights: every way off the ground at its real height

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (23 Dec 07:18, 26 Dec 01:16).

## Design
- The structure data (`js/structdata.js`, `js/structlevels.js`) is matched against the ways of a map tile in the tile worker, before anything else is
  worked out from them (`js/waysplit.js`: `TWWays.byData`). A way is cut where the data says that its kind changes: raised / ground / tunnel. Where the data
  knows nothing the map counts, as before.
- ONE deck system: `cell.decks`. An expressway is a deck like every other; the fixed height above the ground is only used where a file is missing.
- Measured heights are not supports among others, they ARE the profile. The taut string of `js/water.js` only fills the pieces between.
- Real models: `js/deckcut.js` takes the room of the trains and cars out of a model that a raised way passes (js/plateau.js `_bands`, `_cut`, `_line`).

## State
- 19:33 UTC first milestone 231abcc; 19:59 second a72da29 (stairs begin at the edge of their footbridge, streets under decks, 千歳烏山 on the ground).
- 20:27–20:45 work on models and decks (js/deckcut.js, js/openings.js `ways.up`): written, not yet committed. The machine restarted at 20:46.
- 20:50 taken up again by a second run.

## Scratch tools (`/tmp/claude-0/s/543019230490/scratchpad/sh/tools`)
`acc.mjs` drawn height against the data · `at.mjs` everything at a place · `slope.mjs` steepest places · `isect.js` models against decks (browser) · `pics.js` + `views.js`
pictures · `xpall.sh` crossings over 110 map tiles · `h.mjs` cells in Node. Checkouts to compare: `sh/base` (before this step), `sh/prev` (a72da29).

## Second run (from 20:50 UTC)
- Room for trains and cars in real models committed; `wt-cell-worker` as of 227c27e merged.
- CORRECTION: `isect.js` left the z offset of the model tile out of its sample points until 22:40 UTC. Every figure it gave before (also "0 models" in the commit messages and the 12 models at 東京)
  is worthless. Measured again with the tool mended, m² of models inside the room over a deck: 東京 34 (3 models), 上野 16 (2), 渋谷 18 (2), 蒲田 4 (1), 有楽町, 秋葉原, 中目黒, 高円寺, 錦糸町 0.
- Streets that the map calls a tunnel and the data puts on the ground are `covered` again (bit 64 of the flags, js/waysplit.js, js/cellbuilder.js): 玉川通り was shut by a model at 渋谷駅.
  js/plateau.js `joined`: pieces of one street are one line again for the test whether a model cuts it off (SAKURAストリート).
- `js/waysplit.js` new: `passOver` also cuts railways that the map has on a bridge and the data on a bank (streets without a height below them); `runOut` (a dug-in street keeps its
  level RUN metres beyond the stretch of the data, and as far as further tracks cross it); `overStreets` (no abutment in the drawn carriageway of the street below: the bridge begins
  behind it); `openEnds` (where the knowledge about a street ends: `tails`, table `water.tl`; the street goes over into the elevation data at 6 %, over several pieces); `WRONG` (one place
  where the scan is wrong).
- `js/streets.js` new: `_beneath` (a street along below or beside a viaduct that the elevation data holds as ground, any length), `_tail`/`_known` use the tails, `dug` (a ramp whose lower
  end is known to be open is not filled up to the street beside it). `js/water.js` `_under`: a viaduct whose own deck is the ground of the data takes the ground beside it.
- Steepest 8 m of streets within 250 m, before this step → now: 錦糸町 53.0 → 8.3 % (四ツ目通り), 代田橋 44.1 → 30.4 (a service lane; 甲州街道 west-bound is level at 37 m now), 上野 64.5 → 10.8,
  日本橋 38.7 → 18.6. 目黒 42.3 → 42.7 (10 m where the 2号線 comes down between the carriageways and the drawn widths overlap).

## State at the end (23:20 UTC)
Heights, crossings, lines and traffic were measured on 6c9a31c; after it only the openings in real models changed (4ae367e), which street bot, boots and `isect.js` were run on again.
- Heights against the data, 62 places, every 8 m: 28,791 of 29,272 within 0.3 m (98.4 %). Off on purpose: 100 at 千歳烏山. Off: underpasses, stairs at their ends, footpaths; 76 at 中野 that the map does not have.
- Crossings over 110 tiles: 26,697, blocked 150 (27 on streets), 71 with a step.
- Street bot: 渋谷 2, 奥多摩 1, others 0, as at the last release. 16 boots (8 places, phone and desktop): 0 errors.
- Trains (6 places, 60 s): wheels within 5 cm of the rail 99.99 to 100 %. Cars more than 5 cm off: 0.05 % at 東京, 上野, 多摩センター; 1.7 % at 道玄坂 (mouth of a tunnel ramp that is not dug, (−6250, 2604)), 0.85 % at 日本橋.
- Data late (30 s) or refused: the tile is built by the old rules and stays so until it is loaded again; the ground under the player did not move.

## For the next agents
- struct-shapes: piers are the old rule (js/cellmesh.js), only the decks are measured. 箱崎 (1811, −105): the deck at 27 m runs through a building made from the map (T-CAT), its portal frames stand free in front of it.
- struct-levels: `wt.low`, `W.dug`, profiles of kind 5 and 6 with `open` are there; ramps to closed tunnels beside a street are still filled up (代田橋 east-bound, 道玄坂 (−6250, 2604), 目黒).
- struct-walls: abutments at 駒込, 池袋, (−4842, −4182), 中川 (9284, −5282).
- Real models still in the room over a deck: 東京 34 m², 上野 16, 渋谷 18, 蒲田 4.
- Tools: `.github/dev-tools/structures/heights/` (they need the scratch checkout of the test page).
