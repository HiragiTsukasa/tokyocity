# terrain-verify — release gate of roadmap items 3-4 (hand-over log)

Scratch: `/tmp/claude-0/s/543019230490/scratchpad/tv/` (tools, out), pictures in `scratchpad/shots/final-b/`.

- [x] A1 (2026-12-25 08:40): branch = 1bf1f7c, all four wt-fix-* branches contained and clean, 0 conflict markers, node --check ok on 35 files.
- [x] A2: ?v=4 -> ?v=5, 85 references in 23 files, 0 left in shipped files, no other version form.
- [x] A3 (08:47): 17 boots (iPhone mid and desktop high at 6 places, iPhone low at 3, data saver at 2): 0 errors, 0 warnings, 0 failed requests; every module, worker and style sheet asked for under one address, ?v=5. Logs `tv/out/tv_*.log`, `gate/out/tv_*.json`, pictures `gate/shots/tv_*.png`.
- [ ] A4 street bot (`tv/tools/a4.sh`), A5 critical/major findings, A6 walks/travel/ride/save/failures, A7 pictures
- [ ] B memory, load numbers, heights and water levels, README
- [ ] README roadmap items 3-4 ☑, verify-b.md, final push

## Notes
- The scratch tools of the gate and of the fixers read the version now (`globalThis.VQ` / `window.VQ`, from index.html of ROOT): Node programs need `NODE_OPTIONS="--require <scratch>/tv/ver.cjs"`; env in `tv/tools/env.sh`.
- A5, Node part (`tv/tools/a5node.sh`, logs `tv/out/n_*.log`), before -> now on b37f250: cross slope > 10/20/30 % 6,852/2,832/1,348 -> 904/324/172 m, humps 1,872 -> 60 m; pavement bends > 0.35 m
  5,592 -> 1,084 m; false pits > 1 m 1,933 -> 392, mounds > 1 m 1,479 -> 607 (> 2 m 250 -> 250); 大坂橋 carriageway 16.9-17.0 m; 職安通り 30.4-30.9 m over 32 m; free height of the six JR spots 3.45-5.68 m;
  piers: 0 in a carriageway, 0 on a track, 0 close a pavement (3 of 469 leave less than 0.5 m); through a bridge after a rebuild 0 of 1,842 / 0 of 1,666.
