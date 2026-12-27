# struct-fix-levels: fixes of the review round, area "levels" (stairs, decks, underpasses, walking, camera)

Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-fix-levels`, branch wt-struct-fix-levels, from 1286ce8. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/sfl/`. Go-ahead: `../decisions.md`.

## Log
- 2026-12-27 09:29 UTC started; ten findings to work on (list in the task).

## Log (UTC)
- 10:25 F10 `stairUp` reads the structure tile itself. F3 stairs in houses are drawn wherever they are walked (js/stairs.js `level`, `st.indoors`).
- F2 js/streets.js `_leads`: a street without known height is led to the known height of the bridge it ends at.
- F7 js/world.js `_onWay(…, below)`: under a deck without head room only a way that goes on below it counts.
- F6 js/shutways.js: expressway lanes and rail beds on the ground are closed, open at crossings.
- F1 js/terraces.js + js/terracedata.js: artificial ground measured by laser (Shinjuku first; the city follows from the scan in scratch `sfl/out/regs.json`).
- F4 js/skirts.js: earth down along the rim of every opening of the ground; js/cellmesh.js `underDecks`: no opening beyond the end of a deck.
- Tools in scratch `sfl/tools` (air, void, step, fl, wk, terrace pipeline); they go to `.github/dev-tools/structures/levels/` at the end.
- Open: F5 (walks that end at a column, model, house, fence), F8, F9, the city-wide terraces, regression runs.
