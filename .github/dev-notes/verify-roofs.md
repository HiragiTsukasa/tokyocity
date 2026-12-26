# Release gate of the "roofs" release (2026-12-25, branch wt-roofs, query v=6)

Independent review and release check in one. origin/main had not moved (29bf321), nothing to merge. One query version: 87 × `?v=6`.

## Faults found and mended

| Where | What a visitor saw | Cause and cure |
|---|---|---|
| 東村山, 上石神井 | posts and beams up to 2.1 m above the roof | a post at the edge of a roof stood over a cell of the height map with no roof in it and took the highest point of the model; now the roof beside it counts (`roofAt` in `_frame`) |
| 仙川 (station in a cutting) | six posts 1.56 m through the roof, the roof without thickness | the headroom over the highest ground under the model won over the roof; the roof keeps 0.15 m at least and posts end under it (`CANOPY_THIN`) |
| 小岩, also 大森 | beams up to 17 m long over the carriageway, reaching from a pavement arcade to nothing | the portal "across the way" was built for roofs that lie beside the way; now only where the roof reaches over about half of it (`across` in `roofPlan`) |

## Looked at

49 places of my own choice (39 stations, 10 arcades, decks and buildings a street passes through), 18 more for the claims of the audit list: up to four
pictures each, from outside and from under the roof, on sheets. Every post within reach was measured without the code of the game.

| | 49 places | 18 places of the claims |
|---|---|---|
| posts measured | 2,750 | 1,397 |
| nearer than 1.9 m to a track centre | 19 | 0 |
| on a carriageway | 0 | 0 |
| near the middle of a footway | 46 | 15 |
| inside a generated building | 28 | 0 |
| foot more than 0.1 m off the ground | 0 | 2 |
| top not at the roof above it (portal posts beside the roof included) | 132 | 28 |
| does not stop a walker | 0 | 0 |

Compared with photographs (Wikimedia Commons, categories of the stations): 久我山, 東村山, 沼袋, 上石神井, 武蔵関, 田無, 仙川, 目白, 国立, 立川, 竹ノ塚,
秋葉原, 町屋駅前. The search gave no usable photograph for the others; they were judged by the type of building and the map only.
- Fits: 武蔵関 (two side platforms, posts at the back), 田無 (one row down each platform), 久我山 (shed under a station building on columns).
- Does not fit: 国立 and other viaduct stations: the platform deck is missing, posts run past the viaduct down to the ground (item 5). 町屋駅前: the real tram
  shelters are low and stand beside the track; the game puts these two 4.7 to 5.1 m high because the map's outline reaches over the cars.
  久我山: in reality some frames of the shed span the tracks.
- Colour and material of roofs, posts and undersides are one plain grey and brown everywhere.

## Nothing hangs in the air: the audit's detector, my own runs at all 438 places

| Kind: cases / places / sum | before (v5) | now |
|---|---|---|
| blocked: elevated track runs into a closed generated building | 51 / 28 / 4,778 | 49 / 25 / 4,504 |
| blocked: elevated track runs into a closed real building | 111 / 89 / 14,587 | 2 / 2 / 42 |
| blocked: public street runs into a closed real building | 31 / 29 / 286 | 27 / 27 / 226 |
| blocked: track on the ground runs into a closed generated building | 21 / 23 / 3,082 | 15 / 18 / 2,963 |
| blocked: track on the ground runs into a closed real building | 33 / 33 / 4,014 | 15 / 15 / 142 |
| low: underside of an opened model too low over a track | 87 / 81 / 7,512 | 1 / 1 / 16 |
| plate: part of a real model a street passes through — nobody carries it | 7 / 7 / 230 | 6 / 6 / 149 |
| plate: part of a real model cut along a street or tracks — hardly carried | 19 / 20 / 4,342 | 16 / 17 / 7,565 |
| plate: part of a real model cut along a street or tracks — nobody carries it | 47 / 54 / 10,289 | 37 / 41 / 5,624 |
| plate: real model opened as a whole — hardly carried | 31 / 28 / 19,466 | 5 / 5 / 2,272 |
| plate: real model opened as a whole — nobody carries it | 484 / 269 / 217,929 | 8 / 9 / 1,236 |

Two runs, before and after my changes: the same in every line shown. All other kinds are in `.github/dev-tools/gates/air-sweep/README.md`.

## The claims of the audit list

- J01 gone, but for ends of roofs: confirmed (table above).
- J14 (東京, 上野, 下高井戸, 国分寺, 町田, 駒込, 三鷹): confirmed, the next platforms are visible between columns.
- J22 (葛西臨海公園, 新高島平, 旗の台): confirmed; one case is left at 中板橋, a generated building.
- J23: confirmed. 町屋駅前: two houses 10 m high are roofs on posts now; 福生 3, 赤羽 5 shelters.
- J05, J17, J24 "partly", J06, J15, J26, J31 "not in this release": the numbers in `roofs.md` are the ones I measured, and it says what is left.

## Nothing broken

All on the final code (commit 801185c for `js/`), phone unless noted, passed / failed.

| Check | Result | Last gate |
|---|---|---|
| boots, photo models, 6 places, phone (mid) and desktop (high) | 12 of 12: 0 errors, 0 warnings, 0 failed requests | the same |
| controls, phone / desktop | 19 / 0, 23 / 0 | |
| ramming walls (歌舞伎町) | 12 / 0 | 12 / 0 |
| travel by list / by map | 23 / 0, 81 / 0 | 23 / 0, 81 / 0 |
| train ride / saving | 24 / 0, 24 / 0 | 24 / 0, 24 / 0 |
| outages (models, tiles, elevation missing) | 89 / 0 | 89 / 0 |
| memory over 8 travels | 31 / 0 | 31 / 0 |
| street bot, stalled streets: 丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩 | 0, 0, 0, 0, 2, 0, 0, 1 | 0, 0, 0, 0, 2, 0, 0, 1 |
| elevation 25 s late (渋谷 connection cut, 奥多摩 error 500) | all cells rebuilt, 0 errors | the same |
| walks under 14 roofs at 8 stations | 14 arrived, 14 stopped by a post, 0 errors | |
| trains through 28 stations, 81,381 points on the tracks | 0 touch an opened model; 36 touch closed buildings beside the track (上野 21): J05 | |
| can a walker get inside the closed part of an opened model (東京, 三鷹, 蒲田, 小岩, 田無, 桜上水, 高幡不動) | 0 leaks | |

| Costs, published → now | |
|---|---|
| draw calls, 12 boots | −2 to +3 |
| triangles in the picture, 12 boots (cars and people included) | −2 % to +5 %; those of the real buildings are the same |
| longest step for one model, warm, ms | 久我山 0.5 → 2.1, 中野 2.6 → 2.6, 大森 1.9 → 3.6, 東京 6.4 → 9.0 |
| all models of a place surveyed once, ms | 久我山 1.4 → 3.0, 中野 6.7 → 5.7, 大森 6.0 → 8.7, 東京 44 → 51 |

(Costs measured on a busy machine, the fastest of 30; 東京 is over the 8 ms aimed at, once per model.)

## Left

- J05, J06, J15, J17, J24, J26, J31 as listed in `roofs.md`.
- 19 posts stand 1.70 to 1.89 m from a track centre (荒川車庫前 14, a depot shed; 秋葉原 4, 立川 1): inside the structure gauge of 1.9 m, 0.14 m and more
  clear of the cars (1.45 m plus half a post).
- 46 of 2,750 posts stand near the middle of a footway of the map, nearly all of them paths along platforms; there is room to pass beside them.
- 小岩: 25 posts of the platform roof stand inside the generated building that stands for the station under the viaduct.
- At a few steps of a roof a post ends up to 0.5 m inside the slab or under it (東村山, 田無, 田端, 立川, 小岩); not visible from below in the pictures.
- The minimap keeps a tram shelter that was moved off the track (`slid`) at its old place.
- The pictures of the first 27 stations were taken before the last two of my three changes; the places those changes concern (小岩, 仙川) were taken again,
  and the air sweep, the posts of 28 stations and the regression ran on the final code.
- Nothing was measured on a real phone.
