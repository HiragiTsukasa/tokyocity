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
- 11:50 Merged dd582f6 (shapes). `leadsOn` alone had made new false flights at 町田 and 新宿 (83 floor samples without a body): a flight beside another gets a landing only. Back to 1 sample; 三鷹 32 of 32 walks arrive (29 before).
- 11:55 Street bots: 丸の内, 銀座, 世田谷, 八王子 0; 渋谷 1 (allowed 3), 奥多摩 1 (allowed 1), 西新宿 and 歌舞伎町 1 each: 中央通り, the underpass that bot A asks for without a height. The B runs as on the tree of the wall fixes. Cell building 13 to 25 % more CPU than that tree (with the shapes merge).
- 12:05 "no surface" in wk.js at 新宿西口, 新宿南口 and 四ツ谷 is a false alarm of its probe: what.js finds the tread within 0.03 m of the feet. DONE.


## Run 2 (2026-12-27, from 12:02 UTC)
- New tool `nwalk.mjs` (scratch `sfl/tools`, `nw.sh <name> [root]`): the real Player on the real World in Node, no browser, along EVERY stair, deck and low way of the 40 places in 75 s, both directions, with the
  cause of every stop. Without real models. Baseline (1dd8440): 1,740 walks, 94 end early (30 of them at a guessed house that a real model replaces in the browser, about 25 at the door of a lift). `near.mjs x,z,R` lists all that is built near a point.
- In work: js/leads.js (slope from the end of a raised footway to the ground), js/stairs.js `toTunnel` (a stair down to a passage is not led up again: 蒲田, 新宿西口) and `overStair` (map way over a measured stair is that stair:
  秋葉原, 四ツ谷), js/wallways.js and js/world.js `_fencePush` (walls across the mouth of a way below the ground).
- 12:55 Complete browser run (wk.js, 40 places, real models) on the new code: 724 walks along lines, 703 arrive, 21 end early (run 1: 794 walks, 36). 9 of the 21 end at the shaft of a lift, as meant. No console errors. Boots 5 of 5 clean.
- F4: rays into nothing 8 in about 109,000 (6 places with mouths of tunnels), the same before and after the change of js/wallways.js.
- F6: 箱崎: lanes with the name of an expressway but of class service or minor opened its strip to walkers; 国分寺: a piece of a station path along the track did. Both FIXED in js/shutways.js (flood of 国分寺: rail 200 samples -> 0).
- js/stairfeet.js `follow`: from the foot of a stair the walkway of the map is followed 16 m through the wall of a real model (豊洲, 府中).
- 赤坂見附 (-2736.3,457.6): not a fault: the stair leads one metre down to the door of the station.
- 13:33 Crossing test, 110 tiles: 28,927 walks, blocked 111 (93 before), jumps 81 (89). The new ones: side streets that carry the name of an expressway in the map (中央自動車道) were closed. Changed: such a street opens no way across the lanes, but is not
  closed itself. The 12 tiles again: blocked 18.
- 13:50 F8: the mesh before the lens is named now (whonear.js, wkw.js): sides of stairs, parapets of viaducts, retaining walls beside or above the walker, and only at a few places the real model. js/world.js `wallAt`, asked by js/camera.js: 新宿南口 of about
  1,110 samples: near 21 -> 13, player hidden 73 -> 27, short view 52 -> 118; 西日暮里 11 -> 10, 国分寺 4 -> 5.

## Run 3 (2026-12-27, from 14:40 UTC): closing checks on the code of d05fe38 (snapshot `sfl/snap/s29`)
- Crossing test, all 110 tiles (xp29): 28,927 walks, blocked 93 (93 after run 1), jumps 81 (89), lift 6. Walks in the browser, 40 places (wkF1, wkF2): 752 walks along lines, 729 arrive, 23 end early, 0 console errors.
- The bot runs in `sfl/bot_s29` used other start points than the gate (西新宿, 歌舞伎町, 渋谷, 八王子): not comparable with `sfl/bot_old`; repeated with the points of fxt/tools/pass_all.sh.
- **The bot must wait for the models**: with the machine loaded it began while real models still waited for their openings (`hid` 0 in its first line) and told of 9 false stalls at 渋谷 and 3 at 歌舞伎町. `settle` in gate/tools/g.js (copy: gates/gate_tools/g.js)
  now waits until the queues of js/plateau.js are empty too. With it, stalled streets (rule A): 丸の内 0, 渋谷 1, 歌舞伎町 1, 西新宿 1; 銀座 0, 世田谷 0, 八王子 0, 奥多摩 1. The one at 歌舞伎町 and 西新宿 is 中央通り, an underpass that rule A asks for without a height (rule B with real steps passes).
- Floods on the final code: 国分寺 and 蒲田 no rail, お台場 4 samples of motorway. 箱崎: the ramp itself is closed; left are its junction with the street (1990,-181), where the street crosses, and the first metres at its foot (1932,-105).
- Walkable floors with nothing drawn: 7 of 73,132 samples at 40 places; opened ground without anything below: 9 of 291,381. Rays into nothing: 15 of 6,789 open samples at 6 places (新宿 5, 五反田 10).
- Boots 6 of 6 clean (東京, 新宿, 渋谷, 赤坂見附, 飯田橋, 蒲田). No game code changed in run 3. DONE.
