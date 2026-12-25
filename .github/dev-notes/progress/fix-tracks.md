# fix-tracks — hand-over log (railways, their fences and bridges, piers)

Started 2026-12-25 04:25 UTC on c2b7037. Go-ahead: `.github/dev-notes/decisions.md`. Checkout: scratchpad `wt/fix-tracks` (branch wt-fix-tracks,
pushed only to claude/dazzling-albattani-mkq9ta). Scratch tools, logs, pictures: scratchpad `fxt/{tools,out,shots}`.
Files: js/beds.js, js/tracks.js, js/meshers.js (tracks, decks, piers, portals), fences / levels in js/world.js, collision of new solid things.

| # | Finding | State |
|---|---|---|
| 1 | critical: fences on the streets below JR bridges | fixed in the code (survey below); street bot at the 8 areas still to run |
| 2 | major: expressway piers are not solid, one stands on a pavement | open |
| 3 | major: JR bridge at chest height over 玉川通り (minimum clearance) | open |
| 4 | minor: 上野駅公園口 sinks into the bed of a track | open |
| 5 | minor: black pane on the open track under 新見附橋 | open |
| 6 | minor: slit in the west pavement of 日本橋 | open |
| 7 | minor: tram ballast through 明治通り at 王子 | open |
| 8 | minor: abrupt steps at low decks | open |

## Log
- 04:50 **Fences (1).** Cause: `fenceOn` (js/beds.js) put a fence on the terrain — the street — wherever neither a deck nor a bed gave a height;
  that is every stretch where a street passes below a track that the map knows no deck for ("air"), and `_levels` closes the gap of the fence there
  because track and street are apart. Now the fence keeps to the level of its own track (`cell.beds.level`: the nearest track 2.3 m beside it, js/beds.js):
  where the ground is lower than that it stands up there on the edge of the bridge slab, where a street covers the track it is interrupted. The slab of
  such a stretch got the 0.4 m edge that decks have (js/meshers.js: RAIL_LIP), its ballast lies flat on it ('flat' pieces in cell.tracks, js/world.js).
  `World._fencePush`: a fence 1 m or more above the feet does not stop who passes below, and a caller that gives no height counts as somebody
  who walks there (floorY) — before, a fence on a bridge 6 m up stopped such callers (かえで通り, 明治通り, 旧大山街道).
  Survey in Node over the 39 map tiles of the reviewer's 48 places (`fxt/tools/crossall.sh <root> <tag>`, real steps of the player along every way across a
  track, centre and both pavements, 2,660 walks; `sum.py`): fences across a street that passes above / below 94 → 2, across paths 60 → 5; walks stopped by a
  fence on streets 111 → 27, on paths 65 → 19. Fences drawn 8,715 → 8,714 pieces, 329.7 → 329.6 km. What is left stands at tracks 0.3–1.6 m above a street (finding 3).
