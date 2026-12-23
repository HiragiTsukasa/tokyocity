ROADMAP ITEM 2 (fast travel by picking any point on a map): FINISHED AND VERIFIED ON THE FINAL CODE. Not committed, not pushed. .github/ and CLAUDE.md untouched. Nothing outside my files was changed.

All results below were produced after the last code change (js/mapstyle.js 15:04, js/mapview.js 15:06; runs 15:12-15:47). The checksums of js/mapview.js, js/mapstyle.js, js/ui.js, index.html and css/style.css were identical before and after the runs.

## 1. What was built

- Entry points: a 「地図」 button beside the search field in メニュー > ファストトラベル (search and list unchanged), and a 「全体地図」 button on the enlarged minimap. Both open the same full-screen map.
- Map: north-up, flat, all of Tokyo, Japanese labels drawn with device fonts (no glyph server), smooth drag / pinch / wheel / double tap. One-handed extras: 「＋」「－」「現在地」 at the lower right, and tap-then-slide zoom with one finger. Opens centred on the player at zoom 12.8.
- Shown on the map: current position with heading, all stations (line colours; dots below zoom 11.5), the 50 landmarks, visited ✓ marks, ward/city borders. Everything outside the 53 mainland municipalities is dimmed. The credit line (© OpenStreetMap contributors, © OpenMapTiles, OpenFreeMap) is always visible.
- Choosing: tap, long press (500 ms), click or right click drops a pin. The sheet shows 区市町村 (js/places.js), 町名 once street-level tiles are loaded, and the nearest station with distance (data/rail.json). Tapping a station or landmark symbol or name selects that station or landmark. 「ここへ移動」 goes through the existing travel flow (dark screen with 「◯◯ へ移動しています…」, loading, error/retry dialog).
- Arrival for a free point (`_pointSpot` in js/ui.js):
  - on or beside a street: that street's pavement side;
  - open ground that is not walled in: the point itself;
  - inside a building, on water, rail land, or a main-road/expressway carriageway: the nearest pavement, path or open ground;
  - never outside Tokyo; a toast gives the distance when the spot moved 50 m or more.
- Refusals: outside the 53 municipalities gives 「東京都の外です」 with the button disabled as 「ここへは移動できません」. Water with no walkable ground within 700 m gives 「ここは水の上で、まわりに歩ける場所が見つかりません。岸の近くをえらんでください。」. Water near land gives 「ここは水の上です。近くの歩ける場所（約 N m先）へ移動します。」. `travelToPoint` refuses out-of-Tokyo points a second time.
- Lifecycle: the library and both map modules load only on first open. While the map is open the 3D view is not drawn (existing `G.noRender` in js/main.js, which I did not modify). On close: `map.remove()`, the map's workers and message channels are terminated, and the library script and global are removed.
- Failure handling:
  - module or library fetch failure, WebGL start failure, context lost: a panel with 「再試行」 and 「一覧からえらぶ」; the list keeps working;
  - offline or tile errors while open: a note with 「再試行」; the loaded area, stations, landmarks and borders stay usable;
  - transfers that hang without an error: 「地図の読み込みに時間がかかっています…」 with 「再試行」 after 25 s of nothing arriving; it clears itself if the data arrives.
- Persistence: nothing new is stored. A free-point trip marks no station or landmark. A station or landmark chosen on the map is marked visited exactly as from the list.
- Help text (index.html 操作説明, phone and PC), 出典 tab and README (controls, 全体地図 section, licence list, roadmap item 2) are updated.

## 2. Resume review of the previous agent's partial work

I reviewed every file it wrote or touched and reworked or finished these parts:
- Metres-per-degree was hard-coded; it now comes from js/geo.js and `CONFIG.WORLD_SCALE` at call time (world-scale rule).
- Library loader: 40 s timeout, cleanup of half-loaded nodes, retry.
- Module-load failure path: only the failed module is re-requested, under `&r=n`; a module that loaded is never loaded twice.
- Tap / double-tap / long-press / tap-slide handling; pausing tile fetches during the view's own camera glides.
- Travel flow for free points; wide-window layout; safe-area handling; help text; README.

**Defect found late and fixed (root cause):** the map could redraw forever and never report rest, leaving the 「地図を読み込み中…」 pill stuck and the 町名 never resolved. It happened roughly once in 7-9 runs under CPU load, at map zoom 11-11.5 or after zooming out.
- Cause: MapLibre counts never-placed symbols of layers using the legacy `icon-allow-overlap` as shown. The station layer (minzoom 11.5) has symbol buckets but is not placed between zoom 11 and 11.5, so every placement commit differed from the last.
- Fix: `'icon-overlap': 'always'` on the station and landmark layers (js/mapstyle.js). Placement is identical; no livelock.
- Second line of defence in js/mapview.js: the view no longer depends solely on MapLibre's `idle` event; 1.5 s after frames were drawn it checks `map.loaded() && !map.isMoving()` itself.
- Confirmed by a dedicated test: before the fix 6 of 18 camera changes never came to rest at CPU x6; after it all do.

## 3. Files

| File | Status |
| --- | --- |
| /home/user/tokyocity/js/mapview.js | new, 766 lines, 41,955 B: map view, selection, lookups, teardown |
| /home/user/tokyocity/js/mapstyle.js | new, 358 lines, 26,399 B: style, station/landmark symbols, Tokyo outline |
| /home/user/tokyocity/lib/maplibre/maplibre-gl.js, maplibre-gl.css, LICENSE.txt | new, vendored unmodified |
| /home/user/tokyocity/js/ui.js | edited: buttons, `openMap` / `_closeMap` / `_mapModules` / `mapStatus`, `_pointSpot`, `travelToPoint`, travel-flow overlay text |
| /home/user/tokyocity/index.html | edited: map markup, both buttons, help text, licence line, fade box |
| /home/user/tokyocity/css/style.css | edited: map UI rules, safe-area, landscape, wide windows |
| /home/user/tokyocity/README.md | edited: only the fast-travel, controls and licence parts, plus roadmap item 2 |

For the verifier's v=4 bump, the new references carrying `?v=3` are:
- js/ui.js line 763: `import('./mapview.js?v=3' + …)` and `import('./mapstyle.js?v=3' + …)`;
- js/mapview.js lines 7, 8, 10, 11: config.js, geo.js, `../lib/maplibre/maplibre-gl.js?v=3`, `../lib/maplibre/maplibre-gl.css?v=3`;
- js/mapstyle.js lines 5, 6: config.js, geo.js.

## 4. Library

- MapLibre GL JS 5.24.2, BSD-3-Clause. LICENSE.txt also carries the Mapbox GL JS BSD-3, glfx.js MIT and d3-color BSD-3 notices.
- Sizes: maplibre-gl.js 1,060,736 B (gzip -9: 276,242 B); maplibre-gl.css 70,024 B (gzip: 10,059 B); LICENSE.txt 5,984 B.
- Provenance: the npm tarball's sha512 integrity and shasum match the registry metadata, and the three vendored files are byte-identical to `package/dist/maplibre-gl.js`, `package/dist/maplibre-gl.css` and `package/LICENSE.txt`.
- 6.x was not used because it is ESM-only with a separate module worker, which does not fit lazy script loading without a build step.
- No CDN at runtime. Tiles come from the TileJSON the game already uses (https://tiles.openfreemap.org/planet); CORS is `*`, and Japanese names render.

## 5. Tests

Environment: headless Chromium via Playwright, software GL, the "iPhone 13" device descriptor with CDP touch events, and desktop 1280x720 with the mouse.

| Suite | Result | Covers |
| --- | --- | --- |
| Boot, phone + desktop | 8/8 | plain boot; library not loaded before opening; map opens with stations and Japanese labels; close leaves one WebGL context and no library; 0 console/page errors, 0 failed requests |
| No rendering behind the map (phone) | 4/4 | 0 frames and 0 draw calls on the game's WebGL context while the map is open, including during drag and pinch; drawing resumes after close |
| Touch gestures, 390x664 and 390x844 | 22/22 each | minimap 「全体地図」; opens centred; drag; pinch in/out; double tap; tap gives pin + sheet; tap-slide zoom; two-finger tap; sheet ×; ＋/－; 現在地; long press; game position/heading/camera/stick untouched; 一覧; reopen; ×; walking afterwards |
| Long press | 8/8 | long-press variants |
| Desktop mouse and keys | 15/15 | drag, wheel, click, double click, right click, Esc / M, buttons |
| Selection: phone portrait, phone landscape, desktop | 3 runs, 0 errors | point / station / landmark selection and sheet contents |
| Safe-area insets | 28/28 | controls, sheet and credits inside the insets, portrait and landscape |
| Wide windows | 18/18 | 6 window sizes x 3 states: no overlaps, credits visible, pin in view |
| Fallbacks | 32/32 | module fetch failure (each module, both); library fetch failure (list still travels); WebGL start failure; context lost while open; offline while open; offline trip then retry; back online |
| Stalled transfers | 11/11 | note after 25 s; 「再試行」; self-clearing; no false note when four tiles arrive 8 s apart; a point can still be chosen meanwhile |
| Comes to rest | 5/5 | 27 camera changes at CPU x6 all settle (worst 5.3 s); 0 frames in 3 s at rest at zoom 11.2; settles after every pinch/drag; sheet lookup works with `idle` suppressed |
| Lifecycle and memory | 10/10 | contexts 1 > 2 > 1; workers 2 > 4 > 2; library dropped; 10 open/close cycles; storage; free-point trip marks nothing; station chosen on map marked visited, ✓ shown |
| Leak check | pass | nothing of the map alive after forced GC |
| Transfer volume | 6/6 | see below |
| Whole trip by touch only | 4/4 | minimap > 全体地図 > drags > pinches > tap > 「ここへ移動」 > arrival 14 m from the tap, HUD 「文京区 大塚四丁目」, one context, walking works |
| Screenshots and rotation | pass | phone and desktop shots; portrait/landscape rotation with a selection |
| Travel, phone 390x844, 25 destinations | 25/25 | includes the 12 required points |
| Travel, desktop 1280x720, 25 destinations | 25/25 | same set, mouse |
| Travel, phone, 実在建物 on, 画質 中, 6 destinations | 6/6 | subset with real buildings |
| Travel, phone, 16 seeded random points | 16/16 | 13 trips, 3 correct refusals; sheet name equals HUD 13/13 |

Totals: 193 PASS and 0 FAIL in the check-based suites, and 72/72 travel cases. Console errors, page errors and warnings were empty in every suite.

- **10 open/close cycles:** 11 map contexts created and 11 lost; JS heap 11.4 > 12.1 MB, flat over the last three samples; DOM nodes 1693 and listeners 112, both flat.
- **Transfer (gzip):** opening at 東京駅 takes two z12 tiles, 325 KB. Choosing a point there takes two z14 tiles, 835 KB. An overview of western Tokyo takes three z11 tiles, 217 KB. 「現在地」 from 40 km away takes four z14 tiles, about 1.5 MB.
- **Open time here:** 3.5-6.0 s per cycle including the library load. This is software GL, so it says nothing about a real phone.

### The 12 required points (phone; desktop gave the same sheet, HUD and distances)

| # | Point | Sheet | Result |
| --- | --- | --- | --- |
| 1 | 練馬区 residential street | 練馬区 向山三丁目, 豊島園駅 約 270 m | arrived 2 m from tap, HUD 練馬区 向山三丁目 |
| 2 | 立川市 昭和記念公園 | 立川市, 西立川駅 約 1.4 km | 2 m, HUD 立川市 上砂町一丁目 (sheet had no 町名) |
| 3 | 奥多摩町 mountain road | 奥多摩町 境, 奥多摩駅 約 2.9 km | 1 m, HUD 奥多摩町 境 |
| 4 | 江東区 waterfront (豊洲) | 江東区 豊洲六丁目, 市場前駅 約 100 m | 39 m, HUD 江東区 豊洲六丁目; 市場前駅 and 豊洲市場 "discovered" by proximity |
| 5 | Middle of 東京湾 | 江戸川区 + water message, button disabled | refused, player stays |
| 6 | Inside 丸ビル | 千代田区 丸の内二丁目, 二重橋前〈丸の内〉駅 約 220 m | pavement 49 m away, HUD 千代田区 丸の内二丁目 |
| 7 | 皇居 inner grounds (吹上) | 千代田区 半蔵門, 半蔵門駅 約 610 m | 8 m, HUD 千代田区 半蔵門 |
| 8 | 川崎市 | 「東京都の外です」 | refused, player stays |
| 9 | 高尾山 summit | 八王子市, 高尾山口駅 約 2.5 km | 11 m, HUD 八王子市 |
| 10 | 羽田空港 第1ターミナル | the tap hits the station symbol: 羽田空港第1ターミナル駅 | 3 m, HUD 大田区 羽田空港三丁目, station marked visited |
| 11 | 町田市 residential | 町田市 森野二丁目, 町田駅 約 780 m | 20 m, HUD 町田市 森野二丁目 |
| 12 | 葛飾区 柴又 | 葛飾区 柴又三丁目, 柴又駅 約 230 m | 0 m, HUD 葛飾区 柴又三丁目 |

The other 13 destinations: a free point on the 羽田 apron (22 m, HUD 大田区, nothing marked), the bay 120 m off 若洲 (moved 127 m, with the toast), an expressway deck, a main-road carriageway, harbour water, お台場海浜公園, 新宿御苑, forest in 檜原村, 和光市 (refused), 隅田川, and three rail-land cases.

Every arrival was unblocked with zero collision push-out and 16/16 walking directions free, except the 晴海 quay tip (6/16). After each trip only the game's WebGL context remained.

## 6. Known defects and limits

1. **No real device.** Only headless Chromium with emulated touch and software GL was used; no iOS Safari or Android phone. Fonts, frame rates and open times on real phones are unverified.
2. **Dependence on MapLibre 5.24.2 internals.** Re-check all three on any library upgrade:
   - the livelock fix relies on `icon-overlap` versus legacy allow-overlap behaviour;
   - `map.style.tileManagers[src].pause/resume` is used during glides; it is type-checked and falls back to normal loading;
   - workers and message channels are captured during `new Map()` so they can be terminated on close. A version that starts workers later would leave them alive.
3. **町名 is a heuristic,** the same nearest-label rule as the HUD, not 町丁目 polygons.
   - Sheet and arrival HUD agreed in 20 of 21 trips on each of phone and desktop; the miss was 昭和記念公園, where the sheet showed only 「立川市」.
   - 皇居 吹上 reads 「千代田区 半蔵門」, which is not the real address.
   - Points with no label within 700 m show only the municipality.
4. **Bay centre reads 「江戸川区」** on the sheet, because the ward polygons include the administrative sea area. It is refused; water is only moved to land within 700 m.
5. **Moves under 50 m are silent** (丸ビル 49 m, 豊洲 39 m, 晴海 40 m, 大井 rail yard 43 m). That is the specified threshold, but 49 m without a remark is borderline.
6. **Proximity discovery still applies.** A free-point trip marks nothing itself, but arriving within a station's or landmark's radius triggers the game's normal 「発見」, as in row 4. Suppressing that would need a rule change in the game's update loop. Documented in the README.
7. **Access restrictions are not modelled.** 皇居 inner grounds and the airport apron are reachable if the map has ground there. Building interiors are never destinations.
8. **Facing and camera room** were checked from arrival screenshots and the free-direction count, not asserted numerically. The 晴海 quay arrival is unblocked but tight.
9. **Library is re-evaluated on every open,** as the price for releasing its memory and workers on close.
10. **Central z14 tiles are heavy** (300-600 KB each); they share the browser cache with the 3D world.
11. **One-handed reach is partial.** Zoom, 現在地, the sheet and 「ここへ移動」 are in thumb reach, but 「一覧」 and × sit at the top, as in the game's other menus. There is no Android back-button integration.
12. **Landscape phone:** the sheet becomes a left card and works, but the credit line is tight.
13. **Stall note threshold of 25 s** is a judgement value.
14. **Station symbols of newly loaded tiles** now appear with the next placement pass (a short fade-in) instead of instantly, as a side effect of the livelock fix.
15. **Out of scope:** islands are excluded, and stations outside Tokyo are reachable only as stations.
16. **Test method.** The travel suites bring the destination into view programmatically and then do a real tap and a real button press; a trip driven by gestures alone was run once. The 25-point and random sets ran at 画質 低 with 実在建物 off; only the 6-point subset had it on.
17. The storage key `tokyo-walk-v1:lite-hint` seen on phone boot belongs to another agent's feature, not this one.

## 7. Artefacts (scratch only, not in the repo; the scratchpad can be cleared)

- Test tools: /tmp/claude-0/s/543019230490/scratchpad/mapft/tools/ (h.js, the t_*.js scripts, run_final2.sh, run_final2b.sh)
- Logs: /tmp/claude-0/s/543019230490/scratchpad/mapft/final2_suite.log, /tmp/claude-0/s/543019230490/scratchpad/mapft/final2_travel.log, and travel_m7.log, travel_d7.log, travel_mp7.log, travel_rand4.log in the same folder
- Screenshots in /tmp/claude-0/s/543019230490/scratchpad/shots/mapft/:
  - phone: final_phone_1_menu.png to final_phone_10_landscape.png;
  - desktop: final_desk_1_open.png, final_desk_2_point.png, final_desk_3_tokyo.png;
  - contact sheets: contact_final_phone_a.png, contact_final_phone_b.png, contact_final_arr_a.png, contact_final_arr_b.png, contact_fall.png, contact_stall.png;
  - the stuck state before the fix: final_FAILED.png.