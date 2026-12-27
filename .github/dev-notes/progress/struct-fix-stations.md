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
