# Station name signs removed (owner, 2026-12-28 00:25 JST)

- Branch wt-no-station-signs, checkout wt/no-station-signs; tools, logs and pictures: `/tmp/claude-0/s/543019230490/scratchpad/nss/` (`tools/run.sh <checkout> <before|after> [stations]`, `before/` = the branch as it was found, 1dd8440).
- [x] code: js/props.js (signs and what only they used), js/ui.js (heading on arrival), js/signs.js; README.md, decisions.md; dev-tools that read `props.pylons`; `cells/gate/signs.js` is gone. Kind 7 in the lists of prop kinds of the tools ('pylon') no longer occurs; the numbers of the other kinds are as before.
- [x] browser, before / after at 渋谷, 東京, 久我山, 赤坂見附: no sign in the scene, the other props within 150 m identical (97, 113, 142, 195), no errors; fast travel to 渋谷 and 久我山, a ride 久我山 → 吉祥寺, away and back (`tools/cmp.py before.json after.json`).
- [x] merged with the shared branch (61b5c8f or later); the same browser run on the merged state: no errors, no sign.
