# Dressed buildings (`?dense=1`)

Some real models are drawn anew from generic materials and parts instead of their photographs. In the page: `js/dense.js` (switch, tiles, compare
button), `js/densemake.js` (calculation), `js/denseworker.js`, `js/densetext.js` (letters), `js/densemat.js` (materials), `js/denseplan.js` (calculation of the rooms), `js/denseroom.js` (rooms: drawing, walking, camera), data in `data/dense/`.
Without the switch none of it is loaded. This folder is not published with the game.

| Tool | What it does | State |
|---|---|---|
| `walls.mjs` | real wall triangles out of a dump of the page, for tests | there |
| `stub.test.mjs` | the form of what the files hand each other | there |
| `test-make.mjs` | the pack on the real walls: area before = after cutting, no triangle lost, shared cut points, u to the right, faces against the inventory | there |
| `freeze.mjs`, `block-shibuya.json` | the measured walls of the block, numbers only | there |
| `bake.mjs` | facade sheets and inventory → `data/dense/*.json`; stops with building and face named when a rule is broken; `bake.log` lists every value made by rule | there |
| `fixes-shibuya.json` | decisions by hand for each building: level of the sheet, rooms, corrections, each with its reason; only buildings named here are baked | there |
| `look.py` | each baked face drawn straight on, beside the cut-out of the model's own photo | there |
| `bench/` | a page by itself for materials and letters, without the game: `node bench/shoot.cjs <folder> bench/pictures.cjs bench/measure.cjs` (pictures; flicker and cost) | there |
| `units-shibuya.json`, `units.mjs` | the ground-floor rooms one can walk into: whose front, what trade, which door, and from where each is known; `bake.mjs` puts them into the pack (`--bare` leaves them out) | there |
| `test-units.mjs` | the rooms on the real walls: doors, glass, floors, ways between the furniture. Needs a pack without rooms: `bake.mjs <sheets> --bare --out <folder>`, then `DENSE_PACK=<folder>/16_58199_25811.json`; run it after every change of a door or front | there |
| `walkin.js` | walks through every door in the game, in and out, and takes pictures; its head lists the options | there |
| `shot.js` | pictures of the game with and without the switch, from fixed places; its head lists the options | there |
| `pose.js` | the game seen from where photographs were taken (`poses-shibuya.json`: place, direction and lens of 75 of them, numbers only) | there |

Sheets, photographs and cut-outs are working material: they stay outside the repository. Only numbers and texts derived from them are in `data/dense/`.

Fields of `fixes-shibuya.json` beyond the corrections: `sheds` (glass houses over the stairs of the underground on the square in front of a building, world x, z, y;
the map houses standing there are left out while that building is dressed), `ring` (a glazed deck in front of the walls), `bars` (slabs repeated at given places, as
red window bars), `high` (another finish for walls on no face above a height). A board with `p: 1` is a place for advertisements: quiet fields of colour, no word.
