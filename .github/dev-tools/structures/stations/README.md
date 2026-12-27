# Real station buildings: posts, halls, lids

`node sweep.js <checkout> <out.ndjson> pts.json all.js [from-to]` goes to 61 places in a browser of its own (no drawing, about 25 s each, 8 places
per page) and evaluates `all.js` there; it starts again where it stopped. `python3 -I sum.py out.ndjson` prints a line per place. `G_JS`: the
harness if not `../../gates/gate_tools/g.js`. ONE process per result file, and quality "mid" on a desktop screen: a phone screen opens the
models later, and the numbers are all 0 then.

| File | Measures |
|---|---|
| `posts.js` | posts of opened models whose foot is more than 2 m below a railway deck or platform within 3.5 m, though they rise above it |
| `wade.js` | places on raised footways (every 1 m) where a surface of a real model lies 0.2 to 1.5 m over the floor: whoever walks there stands in it. Known answer: the tree 1286ce8 at 府中 gives 468 of 960 |
| `hall.js` | the storeys over tracks: underside, ceiling (0: no walkway in it), highest rail, doors, corners drawn |
| `both.js`, `all.js` | the first two, all three |
| `over.mjs <from> <to>` | (Node, no browser) where platforms go on as slabs over a street |
| `plat.mjs <x,z,r>` | (Node) the platform data around a place |
| `walk.js` | every platform slab over a street within 150 m, walked with the steps of the player both ways, four lines each; it lists the walks that stop |
