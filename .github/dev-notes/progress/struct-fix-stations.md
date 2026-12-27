# struct-fix-stations: fix round, roofs on posts and buildings over tracks, ways and models
Checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-fix-stations`, branch wt-struct-fix-stations, start 1dd8440. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/fs2`. Go-ahead: `../decisions.md`.
Findings: (1) roof posts down to the street, platform missing over the road (錦糸町, 渋谷); (2) 日暮里: roof on stilts instead of a closed station; (3) decks inside real models, walker deep in the roof.
## Log
- 2026-12-27 14:42 UTC started.
- 15:15 (1) js/platforms.js `gapsUnder`, `platformBridges`, `bridges`: a platform on the ground that crosses a street below it goes on over the street as a slab one can walk on (cell.halls with `over`, H = 0). js/plateau.js `_frame`: every post
  of an opened model stands on the platform or railway deck that lies more than 2 m over the ground there (`POST_UP`), columns of storeys too. Seen right at 錦糸町 and 渋谷.
- 15:20 (2) cause at 日暮里: the opening over the tracks took its height from the highest ground under the station, a corner on the hillside (13 m; rails 8.3 m), so that only the roof was left. js/plateau.js `_levels` (`BANK`),
  `_underFloor`: the storey begins below the measured walkways in it. A storey with walkways inside is a hall now: floor, ceiling, inner walls (`C.flat`), doors where a walkway comes in (js/deckcut.js `doorsAt`).
- Tools in scratch `fs2`: job.sh/repl.js (one page, pictures and an evaluated file), posts.js, wade.js, both.js (both), sweep.js + pts.json/ptw.json (46 + 10 places), sum.py; base/ = tree 1dd8440, results base*.ndjson.
- 15:20-15:40: my first sweeps were useless (phone screen: models came late, wade 0 everywhere; matrices of the tiles not updated in wade.js; two runs wrote one file). wade.js proved on tree 1286ce8 at 府中: 468 of 960. New clean runs base.ndjson, n2.ndjson.
- 15:45 (3) the lids of 府中 and 田町 were gone already (struct-fix-levels `lidRuns`); 新宿大ガード and 両国 were not: `bandsStep` left the rest of a piece out after `walkwayPiece`. Fixed: 新宿 90 -> 0.
- 15:49 merged the shared branch (62253a1), halls get openings for stairs and a ceiling 4 m over the highest walkway; commit 3554be4. Running: sweep of snap2 (n2.ndjson) against base. Then: pictures, bot, air sweep, boots, push.
- 16:10 roofs on posts are cut along walkways as well (`_lidsOut`): 両国 79 -> 0, 上野 83 -> 1. Then final runs on snap4: n4.ndjson (61 places), air sweep of 90 places base/new (fs2/air/res), boots, street bot. Left: push, open-issues, report.
- 16:15 comparison on snap4: air sweep of 90 places equal to the base but for 渋谷 (door lining 3.7 m over a track), ride test: 11 posts too near a track at 大崎, lining touched by a train at 高輪ゲートウェイ, 代々木, 大崎, 渋谷. Fixed: `_doors` (door only at the height of the storey), `_trackFree`, tracks passed to
  the lining in `_lidsOut`; all of them 0 again in runs few, few2, few3.
- 16:27 merged the shared branch (station signs removed). Final runs on snap7: air/res/fin.ndjson, n7.ndjson, boots4.txt, bot/*.log. Then push and report.
- 16:55 final air sweep: no kind worse; ride test better than the base. Street bot at 錦糸町: real steps as in the base. Walking the slabs found a pit at their ends (0.8 m, no way out): slabs reach 1.2 m farther (`BRIDGE_ON`), 24 of 24 walks at 錦糸町, 32 of 32 at 新小岩. Merged version 8. Then boots, push, report.
- 17:20 the door at 日暮里 had been shut by the door filter of 16:15; doors now begin at the underside of the storey (`DOOR_LOW` 1 m). Ride test at 16 stations: 0 or as the base. Boots 0 errors. DONE; left: see progress/open-issues.md.
