# Notes of the join (rally-13)
Wed Dec 30 19:48:29 UTC 2026 start. Checkout wt/rally-13 from 362b16f.
- query raised to v=12 (70 files), own commit; then merge of 0de9849: 7 files in conflict: cellbuilder, cellmesh, meshers, traffic, world, props(1): only import lines (candidate's line is a superset; world's drapePolygon stays out, World.drape is gone); props(2): tree loop: candidate's block + prototype's bare() test before it; camera: under() moved into _far().
- lost.py (every added line of either side): 13,025 lines checked, 1 differs: the under() line of js/camera.js (its two arguments are written out). parse ok, hints ok 42, vercheck v=12 PASS.
- plan: camera _way/_pick must ask the room (Eyes.shuts/hangs); doors of the prototype -> occ keep-outs in props _gen.
- camera: _way and _pick of js/camera.js ask the room (Eyes.shuts, Eyes.hangs, guarded in dense.js); props: Dense.keep(cell, occ) puts circles before every door (closed ones too) of the dressed buildings into the occupancy list, in _gen and smallThings.
- walkin mid (tests walk,camera; out/wm1.log): 15 rooms open, 108 of 108 in and out, camera 24,000 places: behind 0, ceiling 0, low 0, inThing 0. No baking needed: heights of doors are fitted at load (js/denseroom.js _fit).
- tool: dense/things.js (door, room, cut, shed; with rule, without, published look). cam.js has --extra.
- drawdoor.mjs: drawn surface before all 23 doors (0..4 m): worst 2 cm from the walked ground, no kerb/slope/blocks there (bare, square, foot only). So raised pavements do not reach the doors.
- things.js q=mid and q=high, switch on / rule off / published look: door 0, room 0, shed 0, cut 0 (published look 4 of its own wall signs at high, not there with the switch). Rule moves 1 bollard (1.7 m before a door of 1695). Control: 19 of 20 things put before a door and 18 of 20 put into a front are found.
- underfoot 11 places: output identical to join12/b/uf_me.txt.
- running: node.sh (things 30, wires), chainA.sh (cam.js on/off, start.js, behave, limits), walkin low / random / rebuild
- things.js low: 0 door / room / cut / shed as well. walkin low lite (random, front, camera, walk) rc 0; mid random/front/look rc 0: button: back:true, height 0.
- roomsee.js (15,696 stood views + 3,060 walked, in rooms and at doors), joined / prototype alone: hidden 0 / 1,914; translucent 604+43+0 / 1,434+136+33; over-the-shoulder view 2,351+165+56 / 0. (The candidate's camera search with the room's walls.)
- cam.js scramble low walk 6: on and off the same: standing not shown 1, walking 0.
- things.mjs 29 places (DRAWN=1): identical to join12/b. wires 12 of 13 cases identical, sakura differs in order: being repeated twice on both trees (w2.sh). cam.mjs: n/cam_me.txt
- program text +2,392 bytes without the switch (gz +710 file by file).
- finished Wed Dec 30 20:28:15 UTC 2026; STAGE-13.md written
