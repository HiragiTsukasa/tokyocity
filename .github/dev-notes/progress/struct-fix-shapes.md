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
