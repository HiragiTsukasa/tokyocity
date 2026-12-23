RELEASE GATE — TRUE SCALE + MAP TRAVEL: PASS (ship), after the fixes listed in section 3.
Nothing committed or pushed (HEAD still f8b6332). .github/ and CLAUDE.md untouched. No scratch files in the repo. No process of mine left running.

Test conditions: headless Chromium with software GL (2–7 fps: frame times not representative; draw calls, triangles, memory and bytes are). Desktop 1280x720 and iPhone 13 emulation with CDP touch. Remote responses were replayed from an on-disk cache of the real responses, with real wire sizes; one uncached live boot confirmed the same result. "Final code" = after my fixes; "pre-fix" = after the v=4 bump but before them.

## 1. Version bump ?v=3 -> ?v=4: PASS
- 48 references in 15 files: index.html 2, js/geo 1, main 14, mapstyle 2, mapview 4 (incl. the lazily injected script and css), meshers 2, minimap 1, places 1, plateau 4 (incl. `const VER = '?v=4'`, appended to data/plateau.json, the PLATEAU worker and Draco), props 2, rail 1, save 1, traffic 1, ui 5, world 6.
- Static scan of every relative import, dynamic import, Worker URL and injected script/css: one version per target, no `?v=3` left in any file the game loads. three.js is referenced 8 times without a query (one URL).
- Runtime: boot and map opening request each module under exactly one address (map: /js/mapview.js?v=4, /js/mapstyle.js?v=4, /lib/maplibre/maplibre-gl.js?v=4, /lib/maplibre/maplibre-gl.css?v=4). Module-abort and retry tests never produced a second address.
- `node --check`: 26 js files pass.
- Deliberately not bumped: js/terrain.js (4 x `?v=3`), which nothing loads.

## 2. Regression

**Boot, 0 console errors / 0 page errors / 0 warnings / 0 failed requests in every boot**
- Final code: 36 boots (東京駅, 歌舞伎町, 渋谷, 世田谷 x low/mid/high x desktop / iPhone saver off / iPhone default).
- Pre-fix: 48 boots, the same plus 銀座四丁目 and 八王子.
- Live uncached boot at 東京駅 low: 0 errors, in-game data counter 30.9 MB, identical to the cached run.

**Load per preset (final code).** Draw calls and triangles are desktop / iPhone; download is the in-game PLATEAU counter, normal -> data saver.

| Place | Preset | Draw calls | Triangles | PLATEAU tiles (photo/shape) | Texture MB | Download MB |
|---|---|---|---|---|---|---|
| 東京駅丸の内 | low | 84 / 70 | 127,786 / 93,719 | 28 (26/2) | 37.9 | 30.9 -> 11.1 |
| | mid | 103 / 87 | 199,946 / 149,802 | 38 (33/5) | 90.1 | 45.6 -> 16.0 |
| | high | 155 / 116 | 327,033 / 233,561 | 48 (48/0) | 262.5 | 77.2 -> 26.3 |
| 新宿 歌舞伎町 | low | 75 / 63 | 211,604 / 170,726 | 20 (20/0) | 30.8 | 46.2 -> 12.7 |
| | mid | 88 / 74 | 234,956 / 193,634 | 23 (23/0) | 77.7 | 52.9 -> 13.3 |
| | high | 128 / 104 | 329,179 / 257,208 | 43 (40/3) | 245.6 | 72.9 -> 15.9 |
| 渋谷 | low | 82 / 67 | 172,232 / 153,340 | 21 (16/5) | 29.5 | 48.8 -> 19.9 |
| | mid | 106 / 89 | 250,455 / 204,114 | 33 (26/7) | 85.7 | 74.6 -> 28.7 |
| | high | 142 / 109 | 342,930 / 262,343 | 50 (48/2) | 289.4 | 105.5 -> 36.2 |
| 世田谷 | low | 66 / 54 | 119,531 / 88,478 | 9 (0/9) | 0 | 5.3 -> 5.3 |
| | mid | 83 / 63 | 176,957 / 138,570 | 15 (0/15) | 0 | 9.5 -> 9.5 |
| | high | 106 / 78 | 217,505 / 166,772 | 22 (0/22) | 0 | 14.3 -> 14.3 |

- Saver texture memory is 6.7–32.2 MB. Peak triangles 359,393. JS heap 56–128 MB. Map tiles are 3–5 z14 tiles, 0.57–1.5 MB per place.
- Pre-fix, mid: 銀座四丁目 90 calls, 293,231 triangles, 28 tiles, 85.7 MB textures, 83.3 -> 43.6 MB; 八王子 70 calls, 155,765 triangles, 15 tiles, 42.9 MB, 31.7 -> 18.0 MB.

**Controls (final code)**
- Desktop 23 PASS / 0 FAIL: W 1.40 m/s, Shift+W 4.2 m/s by the game clock, S/A/D/arrows, mouse drag, wheel zoom to the 2.4 m limit, M/Esc menu, E boarding. One wall-clock speed check was skipped because a frame exceeded 250 ms.
- Mobile 19 / 0: stick 1.35 m/s, rim run 4.21 m/s, camera drag while walking, pinch, 走る toggle with a second finger, minimap.

**Collision, 10 buildings rammed per run, 12 PASS / 0 FAIL each**
- 東京駅, 銀座 (generated buildings), 世田谷 pre-fix; 歌舞伎町 on final code.
- Never inside a generated footprint (0 m), 0 rendered walls crossed, camera never inside.
- Deepest inside a real-model ground raster: 0.75 m at a Tokyo Station platform shed, within the raster tolerance.

**Street passability bot, mid, final code**

| Area | Streets | km | Stalled | No way within 12 m |
|---|---|---|---|---|
| 丸の内 | 257 | 16.13 | 0 | 0 |
| 銀座 | 664 | 33.5 | 0 | 0 |
| 西新宿 | 682 | 31.05 | 0 (was 9) | 0 (was 8) |
| 歌舞伎町 | 654 | 28.83 | 0 (was 1) | 0 |
| 渋谷 | 615 | 28.0 | 3 | 0 |
| 世田谷 | 297 | 17.59 | 0 | 0 |
| 八王子 | 533 | 26.88 | 0 | 0 |

**Fast travel**
- List: mobile 23 / 0 on final code, desktop 23 / 0 pre-fix. Count line reads 「全 681 駅・スポット 50 か所」. Quick access 銀座 arrives 14 m from the station, search しぶや 47 m, hachiouji 63 m, line list 田無 32 m, 東京タワー 1 m, 奥多摩 15 m; visited marks and 乗車 offer correct.
- Map: mobile 81 / 0 and desktop 62 / 0, both final code, 11 points. Distance from the tapped point: road 6 m, inside a building 51.3 m, on rails 111.1 m, 中野駅 43.3 m (marked visited), 東京タワー 0.6 m, water near land 152.8 m with the announced remark, park 9.7 m, house block 23.4 m, mountain 檜原村 上元郷 0 m. Open bay and a point outside Tokyo are refused with an explanation and the button does nothing.

**Train ride through 乗車**
- Mobile 24 / 0 on final code: 丸ノ内線 東京 -> 赤坂見附 (tunnel view, arrived 12 m from the station), 銀座線 with スキップ -> 渋谷 (47 m), 山手線 渋谷 -> 新宿 (surface view, 79 m).
- Desktop 26 / 0 pre-fix, including the E and Esc keys.

**Save / restore, final code: mobile 24 / 0, desktop 24 / 0**
- Autosave works; 続きから resumes 0.00 m off with heading and place name; 東京駅から keeps settings; quality, PLATEAU and saver persist; `?nosave=1` leaves the stored save untouched.
- An old-format save without the PLATEAU keys resumes 11.8 m from the saved point (nearest free ground), ignores ids that no longer exist, and is rewritten in the current format.
- Broken saves (not JSON, null, array, wrong types) give a clean start.

**Failure injection, mobile, final code: all PASS after two corrections to my own test**
- Map tiles down at boot (abort, HTTP 500): dialog 「地図データの取得に失敗しました」 with 再試行 after 2.6 s; the game does not start behind it and starts once the network is back.
- During travel: dialog with 再試行 / やめる. やめる returns 0.00 m from the origin with nothing marked visited; retry arrives.
- During play: non-blocking banner, cleared by retry.
- PLATEAU host down (abort, 500, hang): nothing shown, game starts in 2.3–7.4 s, all 233 generated buildings stay, travel still works, real models appear by themselves when the host returns.
- Map library (js abort, 404, css abort, mapview.js abort, mapstyle.js 500): panel 「地図を読み込めませんでした」 with 再試行 and 一覧からえらぶ; list travel keeps working; the map opens once loadable.
- Map open with tiles failing: error note with 再試行. 「地図の読み込みに時間がかかっています」 appears after 24.0–24.1 s and goes away when data arrives.
- Map WebGL unavailable: panel 「この端末では地図を表示できません」; the game continues.

**Memory, mobile mid, saver off, final code: 31 / 0**
- 8 travels (新宿, 渋谷, 世田谷, 東京, twice): the second visit has identical geometries, textures, scene objects and PLATEAU texture MB. JS heap +0.1 to +1.7 MB, array buffers 0 to +9 MB with no trend, listeners 101 -> 101, always 1 WebGL context and 2 workers.
- 10 map open/close cycles: after every close 1 context, 2 workers, library unloaded. Between cycle 2 and cycle 10: heap 17.7 -> 18.2 MB, DOM nodes 994 -> 996, listeners 112 -> 112; the 3D scene is untouched.

**Distances, game vs GRS80 geodesic (WORLD_SCALE 1)**

| Pair | Game m | Real m | Difference |
|---|---|---|---|
| 東京〜有楽町 | 773.6 | 773.6 | 0 |
| 東京〜新宿 | 6,074.8 | 6,074.5 | +0.3 m |
| 東京〜渋谷 | 6,416.7 | 6,417.4 | -0.8 m |
| 東京〜池袋 | 7,400.1 | 7,399.0 | +1.0 m |
| 新宿〜八王子 | 32,912.1 | 32,915.5 | -3.4 m |
| 東京〜奥多摩 | 62,292.9 | 62,245.6 | +47.3 m (0.076 %) |
| 池袋〜八広 | 10,604.3 | 10,598.0 | +6.3 m |

- All 210,900 station pairs: worst 0.189 % (南町田グランベリーパーク〜新整備場, -54.5 m). Lon/lat round trip 0.00 mm.

**Attribution, help, licences, static rules: PASS**
- 「© OpenStreetMap contributors / OpenFreeMap ・ 国土交通省 PLATEAU」 on the game and 「© OpenStreetMap contributors ・ © OpenMapTiles ・ OpenFreeMap」 on the map, both seen in the screenshots. Help covers 全体地図 for phone and PC.
- lib/maplibre: all three files are sha256-identical to npm maplibre-gl@5.24.2 (BSD-3-Clause, LICENSE.txt shipped and linked). gzip sizes 276 KB js, 10 KB css.
- No TODO / 準備中 / placeholder text. Runtime hosts are only tiles.openfreemap.org and assets.cms.plateau.reearth.io; no CDN and no font or sprite server.
- The deploy workflow uploads the whole repo except .git*, node_modules, CLAUDE.md and README.md, so lib/maplibre and the new js files deploy once committed.

**README accuracy: PASS after the corrections in section 3**
- Confirmed against my measurements or the code: per-arrival ranges (low 31–50, mid 46–83, high 73–124 MB; saver 11–35 / 13–44 / 16–53; 世田谷 5–14; 八王子 21–51, saver 16–25), radii, fog, photo radius, texture caps, cache sizes, the 60 m saver radius, 74 lines / 650 stations / 53 municipalities / 50 landmarks, library size.
- The README's own three walks reproduce on final code (arrival + 600 m, normal -> saver): 銀座 129.9 -> 75.7 MB, 歌舞伎町 62.4 -> 32.8 MB, 渋谷 saver 54.5 MB.
- Not checked separately: "形状の通信量が約 3 割減" for the no-texture sets. "交差点を囲む 4 タイルで 24 MB" is only indirectly consistent with my numbers.

## 3. What I changed
These go beyond one-line edits in files owned by the two change agents; they are the gate's defect fixes. Backups of the two code files before my edit are in /tmp/claude-0/s/543019230490/scratchpad/gate/out/ (tileworker.before-gatefix.js, meshers.before-gatefix.js).

1. **Version bump** as in section 1. js/main.js, places.js, props.js, rail.js and save.js carry only this change from me.
2. **js/tileworker.js, new pass "structures over a street" (about 70 lines; medium defect, pre-existing).**
   - Defect: the map has a ring-shaped building outline 0.8 m wide and 55 m across, with no height, over the crossing of 北通り and 東通り in 西新宿六丁目 (139.69444, 35.69256), and a 6 m² strip for the 歌舞伎町一番街 arch (139.70104, 35.69388). Both were drawn as ground-standing walls with shopfronts, blocked the streets and narrowed 東通り from 10 m to 3 m.
   - Fix: a ground-standing footprint with mean width under 1.5 m that a street centre line crosses in and out is no longer a frontage and is raised to 4.5–5.5 m, so it has no collision.
   - Differential, old vs new worker: roads and buildings identical in 丸の内 (3162 / 740), 銀座 (2967 / 2647), 渋谷 (2260 / 2818), 世田谷 (1313 / 6471), 八王子 (1811 / 2889). In 西新宿 and 歌舞伎町 only the ring, the arch and the adjoining street segments changed (北通り 5.5 -> 10 m, 東通り 3 -> 10 m).
3. **js/meshers.js (2 lines):** a raised slab thinner than 0.6 storey gets the plain wall instead of a row of windows.
4. **js/ui.js `_townOk` (1 line plus comment):** a place label equal to the municipality's own name is not a town in it. At (139.15, 35.726) the map sheet said 「檜原村 上元郷」 while the HUD and toast said only 「檜原村」; all three now agree.
5. **README.md, documentation corrected to measurements:**
   - Distance: "都心部では差 1 m 未満" was false (池袋〜八広 +6.3 m); now gives the measured figures above.
   - New bullet describing the over-the-street rule and stating that its height and thickness are assumed and no posts are drawn.
   - Licence line: the stale "縮尺の変更" removed; says the scale is true size.
   - Map tile download on a 390x844 phone: 0.7 MB / 4 tiles on opening at 東京駅 and a further 2.8 MB / 6 tiles after choosing a point (README had 0.3 MB / 2 and 0.8 MB / 2); 八王子 0.2 + 0.2 MB.
   - Walking volume: now says it depends on direction, 8–76 MB/km at mid and 7–52 MB/km with the saver (README had 15–75 and 32–52 from three walks; 歌舞伎町 heading east gives 8.3 and 6.5). "節約時のほうが多くなります" became "ことがあります". Totals now 銀座 130 -> 76, 歌舞伎町 62 -> 33, 渋谷 92 -> 59 MB.
6. **index.html (1 line, credits):** the same stale "縮尺の変更" wording replaced.

## 4. Remaining known issues (none blocking)
1. **渋谷, three street segments blocked on the centre line by the real PLATEAU model**, each with a way round:
   - 玉川通り at 139.70222, 35.65768, within 3 m.
   - SAKURAストリート at 139.70276, 35.65604, within 12 m.
   - An unnamed minor street at 139.70531, 35.66049, within 3 m.
   These are disagreements between the model and the map, not fixable by a general rule at this size.
2. **Limits of the over-the-street rule.** Only strips under 1.5 m wide qualify; a wider building mapped across a street with no PLATEAU model replacing it still stands as a wall. The raised band's height is assumed and it floats without posts. A strip cut by a tile border is judged per tile; that case is untested.
3. **Map 再試行 on a stalled tile.** It does not re-issue a request still pending without an answer; the "taking long" note covers this and clears when data arrives. Aborted or failed requests do retry correctly.
4. **Frame rate on real phones not measured.** The wall-clock walking speed check only runs when no frame exceeds 250 ms.
5. **Walking download volume is route-dependent**, 7–76 MB/km as measured. The in-game counter was validated against a live network only at 東京駅 low.
6. **Unwired research files.** js/terrain.js still imports with `?v=3`; it must be bumped before anyone wires it in, or it will create duplicate module instances. It, js/terrainworker.js and data/dem.json are not part of this release.

## 5. Files to ship
Modified (19):
- README.md
- css/style.css
- data/plateau.json
- index.html
- js/config.js
- js/geo.js
- js/main.js
- js/meshers.js
- js/minimap.js
- js/places.js
- js/plateau.js
- js/plateauworker.js
- js/props.js
- js/rail.js
- js/save.js
- js/tileworker.js
- js/traffic.js
- js/ui.js
- js/world.js

Untracked, to add (5):
- js/mapview.js
- js/mapstyle.js
- lib/maplibre/maplibre-gl.js
- lib/maplibre/maplibre-gl.css
- lib/maplibre/LICENSE.txt

Do not ship (other agents' unwired work in progress): js/terrain.js, js/terrainworker.js, data/dem.json.

## 6. Final screenshots
iPhone 13 emulation, 390x664 CSS px at dpr 2, 画質 中; 0 errors and 0 warnings in every capture.
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/01_tokyo-marunouchi_data-saver-on.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/01_tokyo-marunouchi_data-saver-off.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/02_ginza-4chome_data-saver-on.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/02_ginza-4chome_data-saver-off.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/03_shibuya_data-saver-on.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/03_shibuya_data-saver-off.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/04_setagaya_data-saver-on.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/04_setagaya_data-saver-off.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/05_map-picker_open.png
- /tmp/claude-0/s/543019230490/scratchpad/shots/final-a/05_map-picker_point-chosen.png

Test tools, logs and the download cache are under /tmp/claude-0/s/543019230490/scratchpad/gate/ (tools/, out/, shots/, cache/).