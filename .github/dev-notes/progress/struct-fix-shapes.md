# struct-fix-shapes: hand-over log
Checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-fix-shapes` (branch wt-struct-fix-shapes), scratch `/tmp/claude-0/s/543019230490/scratchpad/fs`.
Findings: the 12 of the task (Manseibashi, Kinshicho, Hakozaki, Ohashi JCT, Rainbow Bridge, Shimbashi, Akabane, Nihonbashi, Kanda, J05/J06, triangles, late structure files).
- 2026-12-27 09:50 UTC started. Plan for the guessed houses (Manseibashi, Kinshicho, Hakozaki, Shimbashi): the tops of every footprint without a mapped height that the laser scan covers
  are measured offline and shipped as one small table; the cell worker uses them instead of the guess (js/tops.js).
- 10:35 done and tested, in this commit (tests in scratch `fs/`, `repl.js` + `pic.sh` for pictures, `st.js` for late files):
  - Guessed houses: `js/housedata.js` (made by `.github/dev-tools/structures/houses/`), `js/housetops.js` (measureHouses, keepOff), railhouses.js and clearhouses.js no longer lift a guess over a deck.
    Check `houses/overlap.mjs`, samples of a deck inside a house, before → after: Hakozaki 516 → 0, Ohashi 107 → 0, 18 other places 0 → 0.
  - Rainbow Bridge and two others: 17 outlines on piers are not built. Ohashi junction: concrete ring with a climbing planted roof (`buildRise` in js/cellmesh.js).
  - Akabane: `_sunk` in js/plateau.js. Late or failed structure files: `owe` in js/tileworker.js, `_onLate` in js/cellbuilder.js (Ueno: same decks and same ground as a normal start).
- Next: Nihonbashi ends and statues, Kanda vault corners, steps between decks, triangles by quality, then README and notes.

11:20 UTC: all 12 findings worked off.
- Nihonbashi: ends of landmark slabs go below the street (`_lay` in js/structures.js), new statues in nihonbashi.bin. Arch piers reach up to the slab (js/spans.js).
- Triangles: rungs and posts of railings, treads and risers, fittings lie in the last part of the mesh "elevated", in squares; js/structures.js draws them within `detail` of js/config.js (40/55/70 m).
  A ramp stands for the steps from afar (js/stairs.js). Faces beside the tracks are joined (`joined` in js/cellmesh.js). `skyline` in js/config.js leaves out small far towers.
- 24 stations on or beside viaducts scanned for sheets of real models at knee height: none under a viaduct; what is left are low plinths and sheds of the models.
- Late or failed files at 秋葉原 and 箱崎: after 45 s the same decks and ground as a normal start.
- Left: open-issues.md, "From struct-fix-shapes".
