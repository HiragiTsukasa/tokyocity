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
- 11:07 F1 whole city: 711 surfaces measured, 118 are terraces (105,037 m²): they meet a footway, stair or street of the map at its height. Dropped: wide places of expressways (fo 0), roofs over tracks and Sunshine City (nothing walkable meets them). Lawns of the map are drawn on them.
- F4: js/skirts.js; a tunnel that goes on into an unknown one is dark at that end (js/lowways.js `end2`) instead of a mouth into nothing. F5: lifts stand beside walkways that lead past (js/stairs.js `aside`), columns of viaducts keep out of stairs into the ground (js/cellmesh.js `lowerDecks`, js/spans.js `centreLines`), retaining walls open where a stair or low way crosses (js/wallways.js), the last metres in front of a stair foot are opened in real models (js/stairfeet.js), boxes of houses do not stop who is on a stair (js/clearhouses.js). F9: js/player.js `_hop`: no half step into the gap between two decks.
- Snapshot walks (tools/wk.js, 18 places): 434 of 458 arrive (first review: 677 of 754); the rest mostly ends at the door of a lift.
- 11:24 Merged 697d965 (shapes) and a9cf842 (walls). 11:26 Walks of the real player: 852 samples stood up to 1.3 m deep in the lid of a real model (府中, 田町, 聖蹟桜ヶ丘): js/deckcut.js `lidRuns`: what lies lower over a way than a head is taken out.
- 11:35 三鷹: heads of two flights side by side took each other for the way on and got no landing (js/stairs.js `leadsOn`). 五反田: the roof over a stair into the ground was a hanging block, now a roof on posts (js/clearhouses.js `shelter`).
- 11:38 Crossing test before/after: 28,730 walks both, blocked 89 -> 93, jumps 89 -> 89. The new ones: flood of 四面道 the same as before (1,696 m2).
- 11:42 Camera (F8): tried, measured, no gain, taken back. Open.
- 11:45 Steps in roads, 119 places: along 3,470, across 9,640, bridge ends 18 of 473 (before the round 3,502 / 9,664 / 26). Walks: 794, arrived 758 (audit 677 of 754).

