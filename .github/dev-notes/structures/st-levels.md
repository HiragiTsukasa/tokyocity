# st-levels: footbridges, decks, stairs, underpasses, retaining walls

All six parts are measured and the data files are ready to use. Two things are open: the wall lines are baked for sample areas only (the script for all of Tokyo is tested on two map tiles), and about 40 % of the footbridge length over roads still has no height. The repository was only read.

Truth throughout is Tokyo's laser scan (0.5 m ground grid and full points). It agrees with the GSI elevation tiles to 0.10–0.16 m rms. "z15" below means the GSI tiles the game already loads (3.9 m per pixel), "z17" the 1 m tiles.

**Before merging:** the footway heights in st-bridges' `data/fused.ndjson` (14:37 version) need three corrections, see section 2.

## Files (below `/tmp/claude-0/s/543019230490/scratchpad/st/st-levels/`)

| File | Content |
|---|---|
| `places.json`, 38 KB | 79 test places with heights and what a walker should be able to do |
| `tunnels_open.ndjson`, 0.83 MB | all 3,339 tunnels: verdict, mouths (floor, top), map ids `tx/ty/feature/part` |
| `foot_levels.ndjson`, 0.59 MB | 2,508 deck samples in the common format, plus `roof` and `rail` |
| `walls/<x>_<y>.bin`, 392 KB | baked wall lines (foot and top height per point), 33 z14 tiles, 245 km |
| `walls/walls.mjs` | JavaScript decoder for them, and a wall finder for the z15 grid |
| `tools/bake_all.py` | wall bake for all of Tokyo, resumable; test output in `walls_all/` |
| `data/stairs30.json` | 33 real stairs |
| `LOG.md`, `notes/` | log and result tables |

## 1. Inventory (map tiles, 53 municipalities)

| | Parts | km |
|---|---|---|
| Steps, all | 17,646 | 266 |
| Steps on bridges | 1,975 | 31 |
| Walking ways on bridges | 6,702 | 288 |
| Walking ways in tunnels | 3,216 | 125 |
| Motorway tunnels | 256 | 97 |
| Other road tunnels | 1,090 | 100 |
| Pedestrian areas above layer 0 | 309 | 0.62 km² |

- **Connections:** elevated stairs end on an elevated way (49 %), a ground path (37 %), other stairs (6 %), a road (1 %) or nothing mapped (7 %). Some decks, such as 立川 and 汐留, are lines without a polygon.
- **Lost against raw OSM** (compared with a full extract instead of eight API boxes): hardly any geometry (99.5 % of the stair length is there), but step counts (mapped for 15 % of stairs), incline (36 %), widths, handrails, `covered`, `foot=no`, and the mark on 906 escalators.
- **Worker:** `layer` reaches world.js, but nothing uses it there. `ramp` only narrows roads. The test `sub === 'alley'` never matches, because the tiles put "alley" in `service`. Paths and railways with layer < 0 count as tunnels. This hides 27 km of paths without a tunnel flag (等々力渓谷) and 19 km of railway, 15 km of it in open cuttings.

## 2. Footbridges and decks

| 歩道橋 | Median (p10–p90) | Sample |
|---|---|---|
| Deck above ground | 5.57 m (4.5–6.8) | 84 named bridges |
| Floor width | 2.1 m (range 1.3–3.5) | 9 bridges |
| Railing above floor | 1.21 m (1.1–1.55) | 16 decks |
| Flight | 18 steps, 2.99 m rise, slope 0.49 | 87 flights |
| Riser / tread | 16.6 / 34 cm | 54 counted flights |

A typical bridge has two stairs, each with two flights and a landing of about 1 m.

| Deck | Level (m T.P.) | Ground | Below |
|---|---|---|---|
| 立川 north / south | 90.2–90.7 / 89.8 | 83 | buses, roads |
| 多摩センター | 93.2–95.3, rising to 105.6 | 87–100 | buses, roads |
| 八王子 | 115.6–116.7 | 110 | buses, roads |
| 上野 front / パンダ橋 | 9.4–9.9 / 18.4 | 3 | roads / tracks |
| 新宿サザンテラス | 42.8–43.3 | 37 | tracks, roads |
| 汐留 | 10.6–12.2 | 3.5 | roads |
| 大崎 | 13.1–13.7 | 4.7 | tracks, roads |
| 品川港南口 | 9.5 (roof 12.8–14.7) | 0–3 | roads |
| 北千住 | 5.7–6.4 | 0.6 | buses |

**Coverage in the st-bridges file** (flat length with a height): over roads 61 %, over road and railway 69 %, over railway 48 %, over water 71 %, beside road bridges 88 %.

**Its errors.** On open decks it agrees with mine (median +0.01 m, half within 0.03 m), but:
- Roofs were taken as decks, about 4 m too high. At least 14 % of the deck length I checked is roofed.
- Samples with source `tran` give the street below, about 6 m too low (立川, 多摩センター, 八王子, 汐留).
- 21 % of the heights over roads lie outside 4–9.5 m.

**Building models:** 55 % of the samples on the nine decks lie under a PLATEAU building. Of 37 such models, 19 are the deck itself, 13 are roofs over it and 5 are buildings.

## 3. Underpasses and tunnels

In all 69 places I looked at, the open ramps are present in z15, z17 and the 0.5 m grid. Only the covered part has to be interpolated.

**Rule:** within ±50 m of the tunnel's end on the map, find the largest rise over 6 m along the centre line. A rise of at least 1.8 m (paths 1.5 m) is the mouth. The floor is the lowest of the 5 m outside it.

**Accuracy** (141 random tunnels, 365 mouths): 98.9 % classified correctly, position within 3 m for 90 %, floor within 0.5 m for 89 %.

| Verdict | Roads (km) | Paths (km) | Treatment |
|---|---|---|---|
| `open` | 398 (25.5) | 243 (14.3) | walk through |
| `drive` (foot=no) | 55 (5.8) | – | cars only |
| `long`, over 300 m | 57 (47.3) | 13 (8.2) | close, or open later |
| `ground` | 648 (23.9) | 872 (42.3) | stays on the ground, something crosses above |
| `stairs` | – | 68 (6.2) | reached by stairs only; depth estimated from them |
| `one mouth`, `closed` | 108 (25.0) | 475 (140.7) | dark, closed mouth |

`ground` was right in 53 of 54 samples. Of the motorway tunnels, 74 are for cars only. 172 railway tunnels have portals, to be shown dark.

## 4. Retaining walls

17 hilly areas hold 18.8 km of real walls per km², 12.2 km of them at least 2 m high. 40 % of the length lies within 5 m of a road edge, 57 % within 5 m of a house.

| Way (11 areas) | Precision* | Recall | Recall ≥ 2 m | Player's data per km² |
|---|---|---|---|---|
| (a) from the z15 grid | 68 / 89 % | 84 % | 92 % | 0 |
| (a) within 4 m of roads and houses | 79 / 93 % | 65 % | 68 % | 0 |
| (b) z17 tiles | 74 / 96 % | 88 % | 99 % | 743 KB |
| (c) baked lines | 100 / 100 % | 98 % | 98 % | 29 KB |

*Steep walls / any real step. Tolerance 3 m, for (c) 1 m.

Work: (a) takes 300–340 ms per km² here in JavaScript (phone not measured). (c) decodes 245 km of lines in 50 ms.

**(c) for all of Tokyo, estimated:** 393 tiles with buildings, 1.8 h of one core, up to 12 GB streamed, 20 MB baked (15 MB gzip). That is about 30 KB per tile in the wards and 100 KB in built-up Tama.

**Today's ground** is off by 0.82 m rms outdoors and 1.57 m within 4 m of walls. z15 pixels at full resolution give 0.33 and 0.76 m; with baked lines, 0.64 m at walls. Today 32 % of buildings are over 1 m off somewhere along their outline; full z15 pixels bring that to 18 %.

## 5. Stairs on the ground

At 33 real stairs, the rise from z15 differs from the laser grid by −0.07 m (median), 90 % within 0.60 m. The map line is mostly within 1 m. Example: 出世の石段, 86 steps, 19.7 m. Risers are 18 cm on 14 old stairs and 14.6 cm over all of Tokyo.

## 6. Recommendations

1. **Hidden ways:** treat only `brunnel=tunnel` or `indoor` as a tunnel. Draw other ways with layer < 0 if they join an open way.
2. **Ground:** keep all z15 pixels beside roads and level only the road itself. Draw baked lines as vertical faces and blend to z15 over 4 m. Use (a) where no file exists.
3. **Footbridge height:** `foot_levels.ndjson` first, then st-bridges without `tran` and only 4–9.5 m above the road, else highest road below + 5.7 m (typical error 0.4 m, 90 % within 1.5 m).
4. **Elevated stairs:** riser 16.6 cm, tread 34 cm, landing halfway. A ground-tagged stair that touches an elevated way usually (85 %) climbs to the deck, so end it there.
5. **Ground stairs:** mapped count, else rise / 0.16, tread at least 28 cm.
6. **Tunnels:** read `tunnels_open.ndjson`; `foot=no` is not in the tiles.
7. **Building models:** hide those whose top is within 1.5 m of the deck; cut roofs free up to 2.5 m above it.

## Missing

- Undersides are invisible from the air. Assumption: 0.9 m structure depth for footbridges.
- Deck polygons were measured along lines only, station interiors not at all.
- Remaining footbridge heights: st-bridges was still collecting.
- Wall bake: run `tools/bake_all.py` with `nice -n 15`.

## Licences

- Laser scan: 東京都, CC BY. I found no fixed credit line; suggested: 「東京都デジタルツイン実現プロジェクト 区部点群データ／多摩地域点群データ（東京都）を加工して作成」
- 「国土地理院 地理院タイル（標高タイル）」
- © OpenStreetMap contributors, ODbL (also `tunnels_open.ndjson`)
- 国土交通省 PLATEAU, CC BY 4.0
