# fix-loading: hand-over log (findings of the review of items 3–4: loading, start cost, player, water, README)

Checkout: scratchpad/wt/fix-loading (branch wt-fix-loading, never pushed itself). Scratch tools, logs, pictures: scratchpad/fl/{tools,out,shots}.
Started 04:24 UTC 2026-12-25 on c2b7037.

## State

| # | Finding | State |
|---|---|---|
| 8 | 夢の大橋 / 和田倉橋 under water | done (05:10) |
| 9 | fall through a bridge after a rebuild | open |
| 3 | elevation cut off after 15 s on a slow link | open |
| 5 | arrival gives up after 75 s | open |
| 7 | stalled map tile never given up | open |
| 6 | real buildings take bandwidth from the first ground | open |
| 4 | cost of the start | open |
| 10 | real ground late after an outage | open |
| 12 | stone walls at every small still water | open |
| 13 | level of a pond depends on the order of visits | open |
| 14 | licence text of three.js | open |
| 15 | shared gate scripts | open |
| 11 | README costs, fine print | open |
| 2 | mountain forest, dam face (simple half) | open |
| 1 | mountain brooks beside their valley | open |

## Finding 8: bridges mapped as a paved area (done)

- js/tileworker.js decides once for the whole outline (areaBridge): at least 30 % over water and most of the over-water length of a way deck runs
  inside it → flag −2 − d (d = that deck; lx, lz are then the arc lengths along it between which the area is over water). −1 = a pier, or more than
  80 % over water: level plate as before, now in all its cells. 1 = a small part over water: follows the ground beside it, as before.
- js/water.js: carried() gives the part of the area in a cell that the bridge carries, at the height of deck d (level across, cut into plane pieces),
  plateAt() its height at a place; beside() knows it, so no railing is drawn between the footway and the area.
- js/world.js: such plates are ring decks with a height function (d.at); _decksAt, _deckNear, bridgeOver use it; the deck is among the cell's
  probes, so better elevation data moves the plate with it. js/meshers.js: buildPlate draws it with sides, underside and railings, the part on land is
  also paving on the ground; the footway on it has no slab of its own (onPlate).
- Found by the same rule and right now: the footways of two high bridges over the 多摩川 in 青梅 (they lay 17–22 m below the bridge, in the river),
  辰巳桜橋, a square on a street bridge at 戸田.
- Numbers: 和田倉橋 8 jumps in 98,054 steps → 0 in 207,927; 夢の大橋 4 jumps + 2 falls → 0 in 144,000 + 108,000 steps; tap on the map: feet
  −0.43 / −0.49 / −0.45 → 7.56 / 9.60 / 7.95 (deck). 9 tiles searched again: no paved area below the water level any more.
- Pictures: fl/shots/wadaOld_*.png, yumeOld_*.png (before), wadaN_*.png, yumeN_*.png (after).
- Not real yet: the height of the bridge is the string between the ground at the ends of its footway (5.6 m at the 有明 end; the abutment of the
  real one stands 20 m further back at about 9.5 m). Roadmap item 5 brings the measured heights.
