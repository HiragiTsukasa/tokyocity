**st-bridges: finished.** The repository is untouched and no job of mine is running. 97.1 % of 1,830.5 km now has a deck height.

The brid models alone cover only 23 % of motorway, 23 % of road, 10 % of rail and 20 % of foot length, and their tops are 0.66–0.85 m off (median). Most heights therefore come from Tokyo's laser scan, merged with st-viaducts' rail and expressway readings of the same scan.

Input: 43 brid sets (1,022 different bridges, none LOD1 only) and 23 tran LOD3 sets, no failed download. tran adds about 17 km of motorway, 3 km of road and 2 km of footway that brid lacks.

## Coverage, % of length
| class | km | with height | scan | LOD2/3 | interpolated | estimated | none |
|---|---|---|---|---|---|---|---|
| motorway | 361.6 | 98.9 | 90.5 | 0.7 | 6.6 | 1.0 | 1.1 |
| ramp | 124.2 | 98.1 | 84.7 | 2.7 | 10.1 | 0.6 | 1.9 |
| road | 310.9 | 97.3 | 70.6 | 5.1 | 6.3 | 15.3 | 2.7 |
| rail | 705.9 | 99.0 | 90.2 | 1.2 | 7.1 | 0.4 | 1.0 |
| foot | 295.8 | 92.7 | 66.0 | 6.1 | 5.6 | 15.0 | 7.3 |
| steps | 32.1 | 71.5 | 54.5 | 8.4 | 0.6 | 8.0 | 28.5 |
| all | 1,830.5 | 97.1 | 82.0 | 2.8 | 6.7 | 5.6 | 2.9 |

- A further 176.7 km of motorway is not flagged as bridge: 96.5 % has a height.
- **Pedestrian-deck polygons are weak:** only 2,289 of 6,430 grid points (36 %) have a height. Bridge outlines: 85 %.

By ward, motorway/road/rail/foot (km in `/tmp/claude-0/s/543019230490/scratchpad/st/st-bridges/notes/cover2.txt`):
千代田 100/96/100/89; 中央 100/99/100/99; 港 100/99/100/94; 新宿 99/99/100/90; 文京 100/100/97/85; 台東 100/100/99/97; 墨田 100/100/100/98; 江東 99/99/99/97; 品川 91/99/92/95; 目黒 98/94/100/82; 大田 100/98/100/91; 世田谷 99/93/99/88; 渋谷 100/99/98/90; 中野 –/99/100/81; 杉並 100/99/100/75; 豊島 99/98/100/93; 北 100/99/100/91; 荒川 –/99/99/93; 板橋 99/97/100/86; 練馬 99/99/100/89; 足立 96/99/99/91; 葛飾 100/99/100/96; 江戸川 100/99/100/98; 八王子 100/96/99/89; 立川 –/98/100/83; 武蔵野 –/92/100/63; 三鷹 100/99/100/83; 青梅 97/85/67/74; 府中 100/100/100/92; 昭島 –/97/100/83; 調布 100/98/100/87; 町田 83/96/100/79; 小金井 –/93/100/70; 小平 –/93/100/68; 日野 100/99/100/90; 東村山 –/99/98/86; 国分寺 –/97/100/94; 国立 100/99/100/90; 福生 –/100/100/95; 狛江 –/98/100/99; 東大和 –/91/98/68; 清瀬 100/99/100/79; 東久留米 –/79/100/65; 武蔵村山 –/92/–/92; 多摩 –/99/100/87; 稲城 –/98/100/92; 羽村 100/100/–/90; あきる野 100/93/88/89; 西東京 –/95/100/62; 瑞穂 –/98/89/87; 日の出 100/93/–/87; 檜原 –/68/3/54; 奥多摩 –/83/23/48.

Ten largest gaps (km):
- 東京モノレール 品川 3.0 and 首都高1号羽田線 品川 1.9 (both 京浜運河, a hole in the scan)
- 首都高川口線 足立 1.06; 立川 pedestrian ways 0.85; motorway links 足立 0.52; 保土ヶ谷バイパス 町田 0.50
- steps 大田 0.39; links 加平 0.34; 小林家住宅モノレール 檜原 0.30; links 町田 0.30

## Accuracy, metres
| | motorway | ramp | road | rail | foot | steps |
|---|---|---|---|---|---|---|
| scan vs tran LOD3, error p50/p90 | 0.17/0.51 | 0.22/0.88 | 0.27/1.02 | – | 0.34/1.53 | 0.35/5.39 |
| within 1 m | 96 % | 92 % | 89 % | – | 84 % | 75 % |
| raw brid LOD2 vs scan, p50/p90 | 0.76/2.87 | 0.73/2.74 | 0.85/2.45 | 0.72/2.00 | 0.66/1.66 | 0.70/2.31 |
| filled heights, scan sheets hidden, p50/p90 | 0.15/1.24 | 0.28/1.91 | 0.40/2.04 | 0.12/0.99 | 0.45/2.21 | 0.54/3.15 |
| within 1 m | 88 % | 78 % | 75 % | 90 % | 73 % | 69 % |

- Scan ground against the game's elevation: median 0.000, p50 0.03, p90 0.15 (114,976 points).
- LOD3 agreement also helped choose between two scan readings, so row 1 is not fully independent. The figures before that choice were nearly the same.
- The hidden-sheet test ran before the last corrections.
- LOD2 tops are flat, so they fail at bridge ends. Model / deck / ground beyond: 永代橋 5.94/3.83/3.12, 勝鬨橋 8.88/5.48/5.00, 日本橋 4.89/4.92/4.61.
- 首都高 above 日本橋: model 13.9, scan 14.1–14.2.
- レインボーブリッジ mid-span: upper deck 67.8, lower 59.75. The model's lower deck is up to 11.5 m too low.
- Crossings where the upper way is not at least 1.5 m above the lower: motorway/motorway 1.9 %, rail/rail 1.1 %, foot/motorway 16 %, **foot/foot 42 %**. Do not trust stacked footways.

## The game today (game minus measured, metres)
| | motorway | ramp | road | rail | foot | steps |
|---|---|---|---|---|---|---|
| median | −1.97 | −1.50 | −2.28 | −6.70 | −2.19 | −3.25 |
| error p50/p90 | 2.8/11.1 | 3.4/12.2 | 2.3/8.6 | 6.7/12.8 | 2.3/8.9 | 3.3/10.4 |
| within 1 m | 20 % | 18 % | 37 % | 13 % | 35 % | 31 % |

## Typical dimensions, metres
| | motorway | road | rail | footbridge |
|---|---|---|---|---|
| deck width p10/50/90 | 7/16/30.5 | 8.5/17.5/35 | 4.5/10.5/45.5 | 2/5/23 |
| pier spacing p10/50/90 | 21/41/87 | 12/31/64 | 19/39/66 | 9/23/48 |
| structure depth, upper bound | 2.2–3.2 | 1.1–2.2 | 0.5–1.6 | 0.55–0.9 |
| parapet (scan) | 0.84 | 1.00 | 1.04 | 1.10 |
| one/two columns per bent, % | 72/26 | 57/36 | 93/– | 68/24 |
| pier hammerhead/rectangular/round/wall, % | 40/31/20/10 | 28/25/39/8 | 37/36/16/11 | 33/51/12/4 |
| column section | 2.0×1.9 | 1.9×1.6 | 1.0×1.0 | 0.46×0.45 |
| deck top above crossed road p5/25/50 | 6.7/7.7/8.5 | 4.8/6.7/7.7 | 5.0/6.1/7.5 | 5.2/5.6/6.5 |

Model deck thickness is a nominal 1.0/1.5/2.0 m, so `th` is not a measurement. The depth row assumes 4.5 m clearance (footbridges 4.7).

## Files
`…` = `/tmp/claude-0/s/543019230490/scratchpad/st/st-bridges`

| file | content | bytes (gzip) |
|---|---|---|
| `…/decks.ndjson` | 310,526 samples, common format plus s, L, gs, wet, lv | 59,655,550 (8,466,933) |
| `…/landmarks/landmarks.bin`, `.json` | 62 bridges with a model, 136,573 triangles | 1,281,348 (986,542) |
| `…/landmarks/superstructures.bin`, `.json` | 69 trusses, arches and stays rebuilt for bridges without a complete model, 65,308 triangles | 738,312 (476,235) |
| `…/bridges/<x>_<y>.bin`, `index.json` | 948 bridges in 66 z14 tiles, 432,006 triangles | 4,330,628 (2,964,059) |
| `…/bridges/bridges.ndjson` | inventory with piers | 582,941 |
| `…/double_decks.json` | 9 double-deck sections | 2,165 |
| `…/LOG.md`, `…/scripts/final.sh` | method, full height chain | |

**Mesh format:** little-endian. Per part: Int16 x,y,z at byte `vo` (`nv` vertices), Uint16 indices at `io` (`nt` triangles, counter-clockwise from outside). World = (x+vx·step, y0+vy·step, z+vz·step). No normals, so use flat shading. Landmark and superstructure parts carry role (deck, pier, superstructure, roof, cable), material, colour and `colorFrom`; parts in `bridges/` carry only the role. Tile files: 'TWB1', Uint32 header length J, J bytes JSON, then data; offsets count from byte 8+J.

At most 6,000 triangles per bridge, except 竹芝デッキ 13,850 and 総武線荒川 6,072. I checked renders by eye; nothing has been loaded in the game.

**Colours:** 45 landmarks and 56 superstructures come from the scan's RGB, with saturation raised ×1.8 (my choice). Examples: レインボーブリッジ #a7a7a2, 永代橋 #b6c3c8, 清洲橋 #869fb3. The rest use default colours. `girderPaint` on five 隅田川 bridges is general knowledge.

**Assumed shapes:**
- 東京ゲートブリッジ entirely, heights too (conf 0.35), and most of 海の森大橋
- the stays of かつしかハープ橋, 中央大橋 and 清砂大橋
- web patterns and member sizes of all 45 trusses

Trusses over border rivers end where the scan ends.

## Recommendations
1. Match by position, direction and layer; way ids change with the map version.
2. Bake y(s) per way at 0.10 m tolerance: about 80,000 nodes, 205 KB (154 KB gzip) for all Tokyo, without way keys.
3. Take meshes from `bridges/` and `landmarks/`, which are already bent to the measured heights.
4. Where no value exists: straight line between the ground 10 m beyond both ends, plus k·L·4t(1−t).
   - Road k: 0.012 (≤30 m), 0.022 (≤60), 0.024 (≤90), 0.016 beyond. Foot 0.016–0.027, rail 0.002.
   - Roads are within 1 m in 92–95 % of cases up to 60 m, but only 59 % above 120 m.
5. Footway beside a road deck (≤12 m, same layer): road + 0.15 m.
6. Rail y is the track bed; rail top is +0.17 m.
7. conf 0.9 was within 1 m in 100 % of test cases, 0.8 in 93 %, lower values in 72–91 %.
8. Lower decks below the upper: 五色桜大橋 12.0 m, 熊野町–滝野川 7.1–10.4, 加平 9.5, 京急蒲田 8.1, レインボーブリッジ 8.0.
9. ゆりかもめ has shelter roofs 4.6–5.2 m above the track on both レインボーブリッジ approaches; do not take them as deck.
10. Use this file for heights and st-viaducts' for cross-sections. Their script reads `…/data/fused.ndjson`, so do not delete it.

**Filling gaps:**
- 22.8 km lie in 811 published sheets I did not read (`…/data/unread.json`); the best 100 give about 9 km.
- 31.2 km lie in sheets I read, where the deck stayed hidden or ambiguous.
- 4.7 km lie in unpublished sheets.

## Licences
- PLATEAU, PDL1.0 (CC BY 4.0 compatible): 「「3D都市モデル（Project PLATEAU）○○区（2025年度）」（国土交通省）（URL）を加工して作成」
- Laser scan, CC BY (version not stated): 東京都デジタルツイン実現プロジェクト 区部点群データ／多摩地域点群データ, 東京都デジタルサービス局
- Map: © OpenStreetMap contributors (ODbL), © OpenMapTiles, via OpenFreeMap
- Elevation: 出典：国土地理院「地理院タイル」を加工して作成
