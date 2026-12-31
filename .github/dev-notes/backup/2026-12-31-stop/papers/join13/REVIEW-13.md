# REVIEW-13 notes (Wed Dec 30 20:28:49 UTC 2026)
## Read (git diff 6c572ad..HEAD, 3cdd9f1..HEAD for shared files, dense.js, denseroom.js, camera.js)
- hooks all reached: camera _limit/_near/_reach/_rise/_nearFor/_way/_pick/_far(under)/update(draw), player floor/hop/loose, plateau take/ready/placed/dropped/cleared/hides, props keep(2)/before(2)/owns/bare, main update. Guarded has no _aloft/_around -> camera guards both. No fault found by reading so far.
- suspicion to try: travel out of a shop (tile evicted while Rooms.at still set -> `lost` -> _put); order in ui.travel seems safe. rec order of small things after button.
## Own runs (review/rev.js on|off; logs review/on.log, off.log)
- things within 60 m: button twice -> list identical to before; published look by button = list without the switch (55 = 55); travel out of a shop to Ebisu and back -> identical 49 = 49; Ebisu with = without switch (13 = 13); memory back to start (geo 157 vs 160, tex 52 vs 53, buf 33.8 vs 34.0 MB), rooms/live released at Ebisu (0/0). 0 errors.
- 18 fronts walked, 3 crossing lines: same end points, same kerb steps with and without switch, stuck 0, hidden 0.
- entering 2102-2: lens jumps 2.32 m in one frame (1695-5: 1.26). comparing with ref12: jump_rally-13.log, jump_ref12.log
- fail (data/dense 404): things list = without switch, 0 page errors (3x 404 only), travel ok.
- walkin all low walk,camera (my run, final commit; wlow.log): 108/108/108, 0 height/under/solid/wall, step 3.9 cm, 24,000 lens places 0 behind/ceiling/inThing; walk: 129 of 20,279 frames wall between him and lens. roomsee on low (not run by builder): 0 of 18,756 hidden, 706 thin.
- jump of the lens at doors: jump.js was spoilt by my own turning of the view; jump2.js counts only frames without turning (j2_*.log)
- thlow failed?
- jump2: in/out frames >0.5 m 52/59, >1 m 18/5, max 2.3 m: the same numbers on ref12 (52/59, 18/5, 2.32) -> not from the join; hidden 0 (ref12 99).
- things.js low (final commit): as builder: 0/0/0/0 on.
RESULT: no blocker, no major. Minor: 2.3 m lens jump entering 2102-2 (already published); door/room lens etc fine.
