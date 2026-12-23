OPEN-DATA SURVEY FOR ROADMAP 5 / 6-9 / 11-14 (research only)

Status: all four parts (A-D) are surveyed. Nothing in the repo was edited, committed or pushed. Every figure below was measured on downloaded samples unless tagged [unverified] or [metadata only]. Samples, scripts and notes are under /tmp/claude-0/s/543019230490/scratchpad/survey/ (about 0.8 GB).

Open gaps, stated up front:
- No Overpass mirror answered. overpass-api.de reset the connection, kumi.systems returned 500, maps.mail.ru 504, overpass.osm.jp 502, overpass.openstreetmap.fr timed out, overpass.nchc.org.tw failed to connect, and overpass.private.coffee returned HTTP 200 carrying a server database error. taginfo.geofabrik.de also reset. Raw OSM was instead sampled through the OSM API 0.6 `map` call on six boxes of about 0.42-0.46 km2.
- Sumida LOD3 buildings were not located in four sampled spots.
- Not downloaded: Port City Takeshiba LOD4 CityGML, uc23-05 Tokyo Station underground CityGML, Tokyo Metro ODPT data (needs a key), Tokyo point-cloud files, Suginami street-tree CSV.

## 0. Facts common to all PLATEAU data
- Licence (read from https://www.mlit.go.jp/plateau/site-policy/): 公共データ利用規約 第1.0版 (PDL1.0), stated compatible with CC BY 4.0; ODC BY / ODbL use is also allowed. Copyright of the 3D city models belongs to each municipality.
- Attribution example from the policy: 「出典：国土交通省 PLATEAUウェブサイト（URL）」; when edited: 「「3D都市モデル（Project PLATEAU）○○区（2025年度）」（国土交通省）（URL）を加工して作成」.
- Hosting: `https://assets.cms.plateau.reearth.io/assets/..../tileset.json`, CORS `*`, range requests accepted, served uncompressed. Exact URLs for every Tokyo dataset are in column 11 of /tmp/claude-0/s/543019230490/scratchpad/survey/notes/cat_*.tsv.
- Catalogue "size" is the zipped archive; bytes on the wire are 1.3-5x larger.
- Formats:
  - 3D Tiles 1.0 b3dm: buildings and bridges are Draco plus WebP atlases, the flavour js/plateauworker.js already reads. Roads, furniture, water, underground malls and untextured vegetation are plain non-indexed POSITION+NORMAL glb at about 72 bytes per triangle.
  - 3D Tiles 1.1 glb: 台東区 and some others.
  - MVT: `{z}/{x}/{y}.mvt`, z8-16, plain protobuf, readable with js/mvt.js.
- Heights: all PLATEAU geometry is ellipsoidal, so buildings, bridges, roads, furniture and water agree with each other. GSI DEM is elevation; the measured difference is +36.63 to +36.68 m in central Tokyo and +38.3 m at 奥多摩湖. Building batch-table `_zmin` (4.8-5.1 at Marunouchi) is elevation, not ellipsoidal.

## A. PLATEAU datasets other than buildings

Catalogue (Tokyo; MB = archive size). There are no rwy, tun, squr, cons or dem 3D Tiles for Tokyo.

| Type | Format / LOD | Sets | Total MB | Where |
|---|---|---|---|---|
| brid | 3D Tiles LOD1 | 16 | 2.9 | |
| brid | 3D Tiles LOD2 | 22 | 447.8 | 千代田 33.2, 中央 63.4, 港 65.6, 新宿 6.6, 文京 2.7, 台東 4.3, 墨田 1.9, 江東 71.8, 品川 6.9, 大田 17.9, 世田谷 0.2, 渋谷 10.6, 杉並 <0.1, 豊島 6.5, 北 1.2, 板橋 1.2, 葛飾 1.0, 江戸川 9.4, 八王子 0.6, 東村山 <0.1, 多摩 0.1, plus prefecture-wide 2023 set 142.7 |
| brid | 3D Tiles LOD3 | 5 | 6.0 | 中央, 港, 杉並, 東村山, prefecture 2023 |
| tran | 3D Tiles LOD3 | 23 | 68.1 | 千代田 8.6, 中央 11.8, 港 21.6, 江東 5.3, 新宿 4.1, 渋谷 3.6, 品川 2.6, 文京 2.4, 豊島 1.9, 台東 1.5, 中野 1.2; the rest are demo areas of 0.7 or less |
| tran | MVT LOD1 `Road` | 62 | 672.4 | every municipality including islands |
| tran | MVT LOD2 | 45 | 136.6 | all 23 wards plus 22 Tama cities |
| trk | 3D Tiles LOD3 | 4 | 0.1 | 台東, 八王子, 立川, 多摩 (demo areas); MVT only for 立川, 多摩 and islands |
| frn | 3D Tiles LOD3 | 15 | 324.5 | 千代田 29.8, 中央 33.0, 港 52.2, 新宿 9.5, 台東 84.3, 墨田 15.6, 江東 14.3, 品川 8.3, 渋谷 5.9, 杉並 7.7, 豊島 13.6, 八王子 16.3, 立川 14.0, 町田 10.8, 多摩 9.2 |
| frn | 3D Tiles LOD1 | 13 | 36.2 | same objects as boxes |
| veg | 3D Tiles, LOD1-3 | 57 | 266 | 13 municipalities |
| wtr | 3D Tiles LOD1 | 53 | 299.4 | all 53 mainland municipalities (千代田 2.3, 八王子 20.3, 奥多摩 9.2) |
| wtr | MVT LOD0 | 53 | 174.4 | same |
| ubld | 3D Tiles LOD4 | 6 | 21.1 | 千代田, 中央, 新宿, 台東, 渋谷, 豊島 (plus LOD1, 2.0 MB) |

### A1. Bridges (roadmap 5)
- Example URL: https://assets.cms.plateau.reearth.io/assets/2f/77dc90-7824-4349-924a-f5f862c430d4/13102_chuo-ku_pref_2025_citygml_1_op_brid_3dtiles_lod2/tileset.json
- 中央区 LOD2 is 55 tiles, 80.7 MB on the wire, 272 features; about 70% of bytes are textures (2048-8192 px WebP aerial atlases).
- **首都高 viaducts: yes.** The C1 deck over 日本橋 is one feature (377x117 m, 1,020 triangles), 13-14 m above ground. It is a thick slab with baked aerial texture, smeared sides, and no piers or underside.
- **Railway viaducts: only coarsely.** The Tokyo Station track deck is a single slab (286x520 m, 214 triangles), with function 不明.
- **River bridges: yes.**
  - 日本橋 is a plain slab (130 triangles).
  - 勝鬨橋 has arches, piers and control towers (two features, about 4,200 triangles each).
  - レインボーブリッジ has towers, cables, hangers and approach piers (801x336 m, 5,486 triangles) and is clearly recognisable.
- **歩道橋 and decks: yes.** `brid:function` 横断歩道橋 appears in 千代田 (6), 中央 (9), 渋谷 (7), 八王子 (7); ペデストリアンデッキ in 八王子 (6).
- LOD3 exists only as one very detailed untextured pedestrian deck at 竹芝 (52,715 triangles), one 水路橋 in 杉並, and three small bridges in 東村山.
- Attributes are thin: 23-ward sets have no `gml:name`, and `brid:class` / `brid:function` are mostly 不明. Only 東村山 has names and structure attributes.
- The road LOD3 surface lies exactly on the decks (41.61 on 日本橋, 50.52 on the viaduct).
- Recommendation: stream LOD2 through the existing loader for landmark bridges and expressway decks; add procedural piers and undersides; identify bridges by position.

### A2. Roads (roadmap 7-8)
- **LOD3 3D Tiles** (e.g. https://assets.cms.plateau.reearth.io/assets/c6/9e8877-46d9-45a4-aebf-aa8d6105d698/13101_chiyoda-ku_pref_2025_citygml_1_op_tran_3dtiles_lod3/tileset.json):
  - Polygons carry `tran:function` 車道部 / 歩道部 / 車道交差部 / 島, the road class, route names (19-68% filled) and section type (高架橋 / 橋梁 / トンネル).
  - `uro:lodType` is LOD3.0: carriageway, intersection, median and sidewalk are separated, but height is uniform across the road.
  - So there are real longitudinal heights and slopes, but **no lane markings, no kerb step and no crosswalks** in tran.
  - Untextured. A 900 m radius at Tokyo Station is 114 files, 20.6 MB, 185,820 triangles; 34% of bytes are batch table.
  - Only 千代田, 中央 and 港 have wide coverage.
- **LOD2 MVT** (https://assets.cms.plateau.reearth.io/assets/70/2b93ce-79cf-4a0d-8601-b94f9d02d893/13101_chiyoda-ku_pref_2025_citygml_1_op_tran_mvt_lod2/{z}/{x}/{y}.mvt):
  - The same carriageway / sidewalk / intersection / island split, as 2D polygons, for 45 municipalities.
  - LOD1-only municipalities: 瑞穂, 奥多摩, 日の出, あきる野, 武蔵村山, 檜原, 東大和, 東村山 and the islands.
  - Tiles are heavy because each feature carries an `attributes` JSON string: the Tokyo Station tile is 4.08 MB at z14, 1.30 MB at z15, 0.33 MB at z16.
- **LOD1 MVT `Road`**: whole road-surface polygons for all 62 municipalities (z16 tile about 130 KB).
- Recommendation: use LOD2 MVT for real sidewalk and carriageway outlines, either re-encoded offline to geometry plus a function code, or fetched at z16 only. Use LOD3 tiles only for road heights on viaducts and bridges in the three central wards.
- trk (paths) is demo-only: skip.

### A3. 都市設備 frn (roadmap 8)
- These are positioned 3D models, not points.
- 千代田 LOD3 within 500 m of Tokyo Station: 471 files, 27.7 MB, 216,710 triangles, 4,181 features.
- Main `frn:function` counts:

| Function | Count |
|---|---|
| 柵・壁 | 2,459 |
| 照明施設 | 444 |
| マンホール | 190 |
| 規制標示 | 179 |
| 柱 | 127 |
| 車線境界線 | 75 |
| 規制標識 | 71 |
| 横断歩道 | 68 |
| 交通信号機 | 50 |
| 停止線 | 42 |
| 看板 | 42 |
| 点字ブロック | 27 |
| 地下出入口 | 23 |
| 案内標識 | 21 |
| 停留所 | 19 |
| 郵便ポスト | 5 |

- Road markings are textured flat polygons. Signals are heads at 6-8 m; lights have poles up to 12 m; underground entrances are canopies of about 10x7x3 m.
- Utility poles are essentially absent (1 in 台東, 2 in 多摩).
- **Coverage is narrow corridors only** (外堀通り and 八重洲通り are dense; elsewhere only lane lines). It is very heavy: 台東 is 47.6 MB for 9 files.
- Recommendation: do not stream city-wide. Use it as ground truth for a few showcase streets and to calibrate procedural spacing and heights of lights, signals and signs.

### A4. 植生 veg
- Individual trees exist, but coverage is negligible.
- 千代田 LOD3, the whole dataset: 30 tiles, 64.6 MB, **108 trees**. 98 are textured (median 690 triangles, about 3.3 m crown, 8.5 m tall) with `veg:height` -9999; 10 are simple, with heights of 3.25-12.38 m.
- 台東 LOD2: 381 untextured trees in 7.7 MB; 5% have species (クスノキ, サクラ), height and trunk diameter.
- 立川 LOD2: 392 trees, no attributes.
- PlantCover is hedge volumes with class and average height (112 in 千代田).
- Recommendation: skip; use the 都道の街路樹 CSV (D1).

### A5. 水部 wtr
- URLs: https://assets.cms.plateau.reearth.io/assets/02/6d1a2e-629e-4dd1-83c2-baf5b491ae15/13101_chiyoda-ku_pref_2025_citygml_1_op_wtr_3dtiles_lod1/tileset.json and the 奥多摩 set at .../assets/35/4fb6bf-9384-4e45-a03f-7794b551b887/13308_okutama-machi_pref_2025_citygml_1_op_wtr_3dtiles_lod1/tileset.json
- Untextured triangulated polygons with `wtr:class` (river/stream, lake/pond, reservoir) and `gml:name` (many Null).
- **They do carry water-surface height:**

| Water body | Ellipsoidal height (m) | Note |
|---|---|---|
| 隅田川 | 36.45-36.70 | about T.P. -0.2 to +0.05 |
| 日本橋川 | 36.56-36.89 | |
| 馬場先濠 | 36.69-36.71 | flat |
| 不忍池 | 36.86-36.88 | flat |
| 奥多摩湖 | 563.2-563.6 | GSI DEM 525 |
| 多摩川 at 奥多摩 | 331 to 520 | continuous slope |
| 浅川 | 90.9 to 175.5 | continuous slope |
| 千鳥ヶ淵 | 44.4-52.0 | slopes within one feature, so not levelled |

- Each ward's set spans whole rivers far outside the ward (千代田's reaches 葛飾), so sets overlap: dedupe by `gml_id`. Each feature repeats at 2-3 detail levels.
- Samples: 千代田 7.7 MB / 88 files; 八王子 20.2 MB / 79 files; 奥多摩 13.1 MB / 38 files.
- The MVT LOD0 set is shoreline **lines**, not polygons (one tile inspected, 41.7 KB at z14).
- Recommendation: use it for real surface levels (level each lake at its minimum; keep river slopes). Biggest gain is in 奥多摩 and Tama rivers and under bridges.

### A6. 地下街 ubld (roadmap 13)
- Areas: 八重洲地下街 (千代田 and 中央 share it), 新宿駅周辺, 渋谷駅周辺, 池袋, 台東 (上野 to 浅草, 11 objects).
- LOD4.1 from LiDAR: public corridors with rooms, floors, ceilings, interior walls, doors, stairs and pillars. There are no shop interiors, no room names and no textures.
- Bytes on the wire:

| Set | MB | Files | Triangles |
|---|---|---|---|
| 千代田 | 7.8 | 36 | 100,682 |
| 新宿 | 56.6 | 160 | 176,229 (77% is batch table) |
| 渋谷 | 15.7 | | |
| 豊島 | 11.3 | | |
| 台東 | 24.9 | 297 glb | |

- Example URL: https://assets.cms.plateau.reearth.io/assets/7d/d6f2c5-80ca-4c58-ac34-a67de3786d04/13104_shinjuku-ku_pref_2025_citygml_1_op_ubld_3dtiles_lod4/tileset.json
- Recommendation: the best real 3D interior shells available. Load with the existing loader, skipping batch tables, and combine with the MLIT floor plans (C1) for shop cells and names.

## B. Building attributes for exterior generation (roadmap 6)

Measured on leaf tiles of the LOD2 no-texture sets (奥多摩 is LOD1). Table: /tmp/claude-0/s/543019230490/scratchpad/survey/notes/battr_table.txt. Buildings sampled: 千代田 1,388, 中央 2,202, 新宿 3,465, 渋谷 2,329, 台東 1,637, 世田谷 9,804, 八王子 6,886, 奥多摩 4,235.

Valid fill (%), i.e. excluding sentinels -9999 / 9999 / 不明:

| Key | 千代田 | 中央 | 新宿 | 渋谷 | 台東 | 世田谷 | 八王子 | 奥多摩 |
|---|---|---|---|---|---|---|---|---|
| `bldg:measuredHeight` | 97 | 96 | 95 | 96 | 98 | 100 | 97 | 93 |
| `bldg:class` | 92 | 92 | 91 | 87 | 99 | 100 | 67 | 100 |
| `bldg:usage` (+`_code`) | 90 | 90 | 87 | 85 | 90 | 92 | 84 | 58 |
| `uro:BuildingDetailAttribute[].uro:detailedUsage` | 90 | 90 | 87 | 85 | 90 | 92 | 89 | 58 |
| `bldg:storeysAboveGround` | 89 | 90 | 87 | 83 | 90 | 92 | 80 | 58 |
| `...uro:fireproofStructureType` | 89 | 90 | 87 | 83 | 90 | 92 | 80 | 58 |
| `bldg:address` (町丁目 level) | 90 | 90 | 87 | 86 | 90 | 92 | 84 | 58 |
| `gml:name` | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 0 |
| has LOD2 geometry (`uro:lodType`) | 100 | 100 | 75 | 92 | 100 | 4 | 68 | 0 |

- Code lists seen in the samples:
  - `bldg:class`: 普通建物 3001, 堅ろう建物 3002, 普通無壁舎 3003, 堅ろう無壁舎.
  - `bldg:usage`: 業務施設 401, 商業施設 402, 宿泊施設 403, 住宅 411, 共同住宅 412, 店舗等併用住宅 413, 作業所併用住宅 415, 官公庁施設 421, 文教厚生施設 422, 運輸倉庫施設 431, その他 454, 不明 461. 工場, 供給処理施設 and 農林漁業用施設 were seen as names; their codes were not recorded.
  - `detailedUsage`: 官公庁施設 1110, 教育施設 1121, 事務所建築物 1210, 商業施設 1221, 住商併用建物 1230, 宿泊施設 1241, 遊興施設 1242, 独立住宅 1310, 集合住宅 1320, 住居併用工場 1420, 運輸施設等 1431.
  - `fireproofStructureType`: 耐火 1001, 準耐火造 1002, その他 1003, 不明 1011.
- `bldg:storeysBelowGround` has the same presence; it is 1 or more in about 25% of central-ward buildings.
- `gml:name` covers only stations, police boxes, post offices, schools and landmark towers.
- Also 100% filled: zoning, coverage and floor-area ratios, survey year (2021/2022), flood-risk attributes.
- **Absent in all eight samples:** `bldg:yearOfConstruction`, `bldg:roofType`, `uro:buildingStructureType`, total floor area.
- **Per-surface information: none usable.** There is one feature per building with no roof/wall features. Primitives split only into textured and untextured. Textured buildings share one aerial atlas for roof and walls (e.g. 4096x8192); untextured ones are plain white. Roof and wall must be separated by face normal, and colour sampled from the atlas.
- **Cost:** batch tables are 24-28% of tile bytes in central wards and 60-75% in residential and LOD1 areas, about 4.5-4.9 KB of JSON per building, uncompressed.
- Recommendation: do not fetch batch tables at runtime. Build an offline sidecar per tile in feature order (usage, storeys above and below, class, fireproof type, height; my estimate is about 8 bytes per building) and ship it as static files. It should drive facade archetype, window rows from storeys, ground-floor shop fronts, material and basements.

**LOD3 / LOD4 building datasets** (each is the whole ward at its highest available LOD):
- 港: LOD3 around 虎ノ門ヒルズ and 新虎通り (139.7455-139.7573, 35.6623-35.6705). 74 of 1,294 sampled buildings are LOD3, with modelled window recesses and facade textures, no interiors. One textured tile is 4.2 MB. Set size 369.2 MB (63.9 without textures).
- 台東: LOD3 is five buildings at 上野駅 and one at 浅草. **LOD4 is a single building, 浅草駅**, with only facade openings (4,902 against 2,896 triangles) and no usable interior. Set size 454 MB (81.6 without textures).
- 墨田: the package says LOD3.0 exists, but I found only LOD1-2.1 at 錦糸町, スカイツリー, 両国 and 京島. [unverified location]
- ポートシティ竹芝 LOD4 (BIM-derived) is CityGML only, in zips of 61,421,393 and 303,123,599 bytes at https://gsic-opendata.s3.ap-northeast-1.amazonaws.com/national-gov/mlit/city-bureau/3d-city-model/2022/plateau-tokyo23ku-2023-lod4/receive/13100_tokyo23-ku_2022_citygml_2_lod4-1_op.zip and ..._lod4-2_op.zip. [not downloaded]
- Recommendation: point the loader at the lod3 tileset inside the 虎ノ門 box only.

## C. Indoor data (roadmap 12-14)

### C1. MLIT 屋内地図オープンデータ (G空間情報センター)
- Licence and attribution, read from the bundled licence file: 政府標準利用規約 2.0 (CC BY 4.0 compatible). 「出典：国土交通省 高精度測位社会プロジェクト」; when edited: 「「東京駅周辺屋内地図データ」（国土交通省）（https://www.geospatial.jp/ckan/dataset/mlit-indoor-tokyo-r2）を加工して作成」. Logos are excluded.
- Format: zipped Shapefiles in JGD2011 lon/lat, no heights, floors by `ordinal`. Layers are Space, Floor, Fixture, Opening, Drawing, Facility, Segment, tactile paving, and a link/node network.
- No login is needed. The URL redirects to a signed S3 link, so convert offline to static JSON per floor.

| Area | Zip | Coverage | Content |
|---|---|---|---|
| 東京駅周辺 R2 | 2.59 MB, 345 shp | 139.75729-139.77064, 35.66853-35.68851; 17 facilities (JR東京駅 floors B1/0/1, 地下鉄 公共通路, 丸ビル, KITTE, 東京国際フォーラム ...) | 2,433 spaces (699 shops, 459 stairs, 296 escalators, 295 corridors, 236 lifts), 932 openings (105 named gates), 1,271 facility points (164 named exits), 1,029 pillars, 3,798 links |
| 新宿駅周辺 R2 | 1.39 MB, 241 shp | 139.69643-139.70442, 35.68716-35.69530; 16 facilities (JR, 小田急, 京王, メトロ, 都営, サブナード, 京王モール, ルミネ, NEWoMan, バスタ新宿), floors B3 to 4 | 1,153 spaces, 639 facility points, 608 fixtures, 2,541 links |
| 成田空港 R2 | 1.60 MB, 130 shp | Terminals 1-3 (outside Tokyo) | 1,154 spaces |

- URLs:
  - Tokyo: https://www.geospatial.jp/ckan/dataset/eb79c194-3f26-4c41-9b48-6664f4684ebc/resource/d441c885-6a15-476b-836d-cddd9a5fa006/download/shapefile.zip
  - Shinjuku: https://www.geospatial.jp/ckan/dataset/ecabe2e2-21a9-4a72-8dee-0b34e2c34fb6/resource/f78d039e-7bb6-4b6a-9f5f-2b5a39e309d6/download/shapefile.zip
  - Narita: https://www.geospatial.jp/ckan/dataset/29932d3c-4b58-49ed-812c-18c77c308ed3/resource/fd298023-506b-42b2-a567-03be4cc0a4d6/download/shapefile.zip
- Limits: only 6% of spaces are named and there are no tenant names; **no platform polygons**; 2D only; data are from about 2020.
- **There is no 渋谷駅 or 池袋駅 package** (searches returned nothing). Other packages are 新横浜, 横浜アリーナ and older Tokyo/Shinjuku editions.
- Recommendation: the only open real floor plans. Extrude walls from Space polygons per floor; place gates, exits, stairs, escalators, lifts and pillars from the other layers.

### C2. 歩行空間ネットワークデータ (G空間 package `0401`)
- Licence: 政府標準利用規約. Attribution: 「出典：歩行者移動支援サービスに関するデータサイト（URL）」, plus 「…を加工して作成」 when edited.
- Format: GeoJSON links and nodes, EPSG:6668, with a floor on each node.
- Tokyo sets: 東京駅周辺, 新宿駅周辺 (2018 and 2020), 渋谷南部, 渋谷地区, 池袋駅周辺, 上野駅周辺, 大門駅周辺, 千駄ヶ谷駅周辺, 千代田区, 皇居外苑・日本武道館周辺, 港区, 品川区, 台東区.
- Downloaded (base https://www.geospatial.jp/ckan/dataset/12fed482-7b89-4441-90ab-dcef0b753b7b/resource/):
  - 東京駅 link `1e1e2208-0b2b-4038-ac04-9c0ac011eacf/download/link.geojson`: 2.64 MB, 4,947 links, bbox 139.74365-139.77482, 35.66767-35.69617.
  - 東京駅 node `4b783ac2-fe76-4894-81e9-069223f7cc95/download/node.geojson`: 4,161 nodes.
  - 新宿 2020 link `4bd832d4-f915-4bbf-a338-ae11ab8a32d3/download/link.geojson`: 1,866 links.
  - 渋谷南部 link `1ca71883-fc76-4256-b6f9-dc7d5983ae18/download/link.geojson`: 1,823 links.
  - 池袋, 上野 and 大門 were not downloaded.
- Codes, confirmed from the 2018-03 specification PDF:
  - `rt_struct`: 1 車道と歩道の物理的な分離あり, 2 分離なし, 3 横断歩道, 4 標示の無い横断部, 5 地下通路, 6 歩道橋, 7 施設内通路, 8 その他, 99 不明.
  - `route_type`: 2 動く歩道, 3 踏切, 4 エレベーター, 5 エスカレーター, 6 階段, 7 スロープ.
  - `width`: four classes (<1, 1-2, 2-3, >=3 m). Also roof, pedestrian signal type, tactile paving, step and slope.
- The Tokyo Station set has 842 crosswalk links, 21 footbridge links and 560 in-facility links.
- Recommendation: real crosswalk positions, signalised crossings, footbridges and sidewalk width class (roadmap 8); station-to-street vertical connections (roadmap 12).

### C3. PLATEAU use-case models
- 渋谷駅西口地下歩道 (uc24-13): https://assets.cms.plateau.reearth.io/assets/ae/508f8a-0e19-4be2-bdcc-a21483d44575/uc24-13_shibuyaku_chikagai.zip
  - 1,172,724 bytes; 59 b3dm, 5.65 MB unzipped; 45,311 triangles, 343 features; untextured.
  - Covers only about 60x65 m (139.7006-139.7013, 35.6571-35.6577).
- 上野 and 浅草 (uc25-16): .../assets/71/b7504a-d3f0-4d69-8bf5-354e0ea5e1b5/uc25-16_13106_taito-ku_city_2025_3Dtiles_1_ueno_3Dtiles.zip (25.0 MB) and .../assets/8e/064777-640c-422c-a03e-6951446f06c0/uc25-16_13106_taito-ku_city_2025_3Dtiles_1_asakusa_3Dtiles.zip (23.0 MB).
  - Each is a single b3dm: 39.7 MB with 1.28 M triangles and 376 textures; 34.9 MB with 1.72 M triangles.
  - They use meshopt and KTX2 compression, have no per-feature attributes, and would need two extra decoders. Header only was inspected; not rendered.
- uc23-05 東京駅周辺地下街 CityGML: 35.3 MB, package licence unspecified. [not downloaded]

### C4. Stations, exits and platforms
- **国土数値情報 has no exit dataset**: none of the 145 dataset names contains 出入口.
- N02 鉄道 (CC BY 4.0 from 2020 on): https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-25/N02-25_GML.zip
  - 14.9 MB; the Station GeoJSON inside is 3.26 MB, 10,234 stations nationwide.
  - Each station is a **platform-centre line per line** (median 158 m), with line, operator, station name and code. 東京 has 12 entries; 1,231 entries fall in the Tokyo bounding box.
- S12 駅別乗降客数 (CC BY 4.0): https://nlftp.mlit.go.jp/ksj/gml/data/S12/S12-25/S12-25_GML.zip
  - 6.9 MB; 10,534 stations with yearly passengers 2011-2024. JR East values are 0 in places.
- KSJ attribution, from its terms: 「出典：国土交通省国土数値情報ダウンロードサイト（URL）」, plus 「「国土数値情報（鉄道データ）」（国土交通省）（URL）をもとに○○作成」 when edited. There is no CORS header, so convert offline.
- ODPT, 都営 (CC BY 4.0, no key, CORS `*`):
  - `https://api-public.odpt.org/api/v4/odpt:Station?odpt:operator=odpt.Operator:Toei` returns 149 stations with coordinates and codes, **no exit or platform geometry**.
  - Credit: 東京都交通局・公共交通オープンデータ協議会.
- 東京メトロ station data needs developer registration (`api.odpt.org` returns 403 without `acl:consumerKey`) and is under 公共交通オープンデータ基本ライセンス, not CC BY. [content unverified]
- Recommendation: N02 for platform position and orientation; S12 to scale concourses and gate counts.

### C5. Tokyo digital-twin point clouds
- Packages `tokyopc-23ku-2024`, `tokyopc-tama-2023`, `tokyopc-shima-2023`, CC BY.
- Airborne LiDAR at 16 points/m2 or more, as LAS, 0.25 m GeoTIFF and 0.5 m DEM, about 200 MB per sheet.
- **No indoor or underground data.** Offline use only. [metadata only]

### C6. OSM indoor tagging
- Raw OSM (ODbL), six boxes, in /tmp/claude-0/s/543019230490/scratchpad/survey/notes/osm_raw_stats.txt:

| Tag count | 東京駅 | 新宿駅 | 渋谷駅 | 池袋駅 |
|---|---|---|---|---|
| `indoor=room` | 0 | 250 | 10 | 0 |
| `indoor=corridor` | 0 | 167 | 36 | 1 |
| `indoor=wall` | 0 | 1,596 | 0 | 0 |
| indoor or tunnel footways | 375 | 404 | 97 | 107 |
| rail platforms (with ref) | 16 (13) | 26 (24) | 11 (10) | 20 (20) |
| `railway=subway_entrance` (with ref) | 25 (21) | 80 (64) | 27 (24) | 39 (33) |
| ticket gates | 24 | 46 | 18 | 15 |
| steps (escalators) | 228 (46) | 346 (88) | 123 (38) | 41 (0) |
| lifts | 25 | 38 | 36 | 1 |
| shops with `level` | 35 of 83 | 133 of 358 | 113 of 316 | 89 of 201 |

- Only 新宿 has real room and wall mapping. Elsewhere there are corridor centre-lines, platforms, exits with numbers, gates and stairs.
- OpenFreeMap tiles carry part of this (`indoor`, `level`, platforms, steps, entrance POIs) but **not exit refs, rooms or walls**.

## D. Street-level objects (roadmap 8) and unused OpenFreeMap content

### D1. 都道の街路樹 (東京都建設局, CC BY 4.0)
- URLs: https://www.opendata.metro.tokyo.lg.jp/kensetsu/tokyo_gairoju.csv (13.0 MB, CP932) and https://www.opendata.metro.tokyo.lg.jp/kensetsu/tokyo_tama_gairoju.csv (8.6 MB, UTF-8 with BOM).
- 144,183 trees in the 23 wards and 83,875 in Tama.
- Columns: species, 高木/中木, height (m), crown spread (m), trunk girth (cm), ward, route, lon/lat.
- 407 species; the top are イチョウ 17,216, トキワマンサク 11,286, ハナミズキ 7,406, スズカケノキ 6,049, ケヤキ 3,996, サクラ 3,547. Median height is 4 m.
- 2,483 trees lie within 1 km of Tokyo Station.
- Limits: metropolitan roads only (plus a few national); no ward roads or parks. The host sends no CORS header.
- Recommendation: convert offline to a compact per-tile binary (my estimate is 2-3 MB in total). Suggested credit: 「都道の街路樹」（東京都建設局）CC BY 4.0 を加工して作成.

### D2. Other position data
- 町田市 街路灯 (CC BY): https://www.city.machida.tokyo.jp/shisei/opendata/chizujoho/gairotou.files/gairotou.csv, 31,695 points in plane-rectangular coordinates. It is the only street-light dataset found.
- 警視庁 音響式信号機: https://www.keishicho.metro.tokyo.lg.jp/kotsu/jikoboshi/koreisha/basho/index.files/accessibility.csv, 2,885 rows with **no coordinates**.
- 都営バス poles (ODPT, CC BY 4.0, no key): `https://api-public.odpt.org/api/v4/odpt:BusstopPole?odpt:operator=odpt.Operator:Toei`, 3,692 poles with coordinates, names and pole numbers, 6.1 MB JSON.
- KSJ P11 バス停留所 2022 (CC BY 4.0; the 2010 edition is non-commercial): https://nlftp.mlit.go.jp/ksj/gml/data/P11/P11-22/P11-22_13_GML.zip, 0.44 MB, 12,389 Tokyo stops with name, operator and routes.
- 杉並区 街路樹 (CC BY) is only reachable through a web-map page. [not downloaded]
- The Tokyo catalogue has no city-wide open positions for signals, street lights, guard rails, utility poles or signs.

Raw OSM does have these; the OpenFreeMap tiles do not (none of the 253 POI subclasses in nine central tiles is a signal, crossing, lamp or tree):

| Raw OSM count per box | 東京駅 | 新宿 | 渋谷 | 池袋 | 世田谷 (住宅地) | 八王子駅 |
|---|---|---|---|---|---|---|
| `highway=traffic_signals` | 54 | 60 | 54 | 56 | 24 | 39 |
| `highway=crossing` | 127 | 194 | 156 | 263 | 120 | 154 |
| `natural=tree` | 152 | 130 | 24 | 26 | 0 | 34 |
| `highway=street_lamp` | 0 | 119 | 5 | 0 | 0 | 0 |
| footbridge ways | 6 | 34 | 78 | 10 | 0 | 52 |
| `highway=bus_stop` | 38 | 50 | 43 | 47 | 13 | 26 |
| `building:levels` (of buildings) | 38/105 | 464/643 | 444/634 | 317/767 | 110/1,842 | 58/685 |
| `building:colour` | 1 | 6 | 24 | 18 | 0 | 121 |

- `barrier=guard_rail` is 0-2 and `power=pole` 0-1 per box: effectively unmapped.
- Production use needs an offline extract; the derived database is share-alike under ODbL.

### D3. OpenFreeMap z14 content the game already downloads but does not use
Measured on nine central tiles (6.9 MB) plus 羽田, 奥多摩, 雲取山, 世田谷 and 新宿; notes in /tmp/claude-0/s/543019230490/scratchpad/survey/notes/ofm_central9.txt and ofm_poi_classes.txt.
- **Layers the 3D worker does not request** (`WANTED` in js/tileworker.js lists ten layers; js/mapstyle.js uses some for the 2D map only):
  - `aeroway`: the 羽田 tile has 1 runway, 165 taxiway lines, 5 aprons and 49 gates with refs; central tiles have 63 rooftop helipads.
  - `aerodrome_label`: 東京国際空港, HND, elevation 6.
  - `mountain_peak`: 雲取山 2017 m, 小雲取山 1937 m, 愛宕山 26 m.
  - `water_name`: 61 named moats and ponds.
  - `housenumber`: 425 sparse points.
  - `boundary`: admin levels 7, 9 and 10.
- **Attributes dropped** (js/tileworker.js line 1592 keeps only name, class, subclass and rank for POIs; grep finds no use of `.level`, `route_1`, `.toll` or `agg_stop`):
  - POI `level` on 23% of 60,419 POIs (-1 on 1,612), plus `layer` and `indoor`.
  - `transportation.level` (5.2%), `toll`, `foot`, `access`.
  - `transportation_name.ref` (28%: 405, C1, 1, 246), with `route_1_network` (JP:national, JP:prefectural:tokyo, 首都高速道路), `route_1_ref` and `route_1_colour`.
- **POI subclasses with no handler found by grep:** gate 771, telephone 773, bollard 364, waste_basket 299, recycling 159, toll_booth 111, taxi 107, lift_gate 80, cycle_barrier 72, bicycle_rental 870, board 1,839, map 769, guidepost 477, artwork 602. Entrance POIs (subway_entrance 1,493; train_station_entrance 95) and bus stops (1,553) do have class handlers in js/props.js.
- Building `colour` is on 27-43% of building features in the tiles, but those features are merged by attribute; the raw per-building rate is 0-18%.

## Ranked list: real-world fidelity per unit of effort and download

1. **Unused OpenFreeMap content (D3).** Zero extra bytes, low effort. Gives 羽田 runways, taxiways and gates, POI floor levels, route shields, peaks and water names.
2. **都道の街路樹 CSV (D1).** About 2-3 MB derived. Gives 228,058 real trees with species, height and crown. Low effort; a one-off offline conversion.
3. **PLATEAU building attribute sidecar (B).** About 8 bytes per building (estimate). Gives usage, storeys, class and fireproof type at 80-100% fill (58% in 奥多摩) for every building. Medium effort; this is the core input for roadmap 6.
4. **MLIT 屋内地図, 東京駅 and 新宿駅 (C1).** 4 MB of source. The only real floor plans. Medium effort.
5. **PLATEAU ubld LOD4 (A6).** About 8-25 MB per area with batch tables skipped. Real 3D underground corridors in five areas; reuses the loader.
6. **PLATEAU bridges LOD2 (A1).** Streamed, 60-80 MB per central ward if fully loaded. Landmark bridges and expressway decks; needs procedural piers.
7. **歩行空間ネットワーク (C2).** 1-3 MB per area. Real crosswalks, signalised crossings, footbridges and station links.
8. **PLATEAU road LOD2 MVT (A2).** Real sidewalk and carriageway polygons for 45 municipalities. Heavy tiles, so re-encode offline; medium-high effort.
9. **KSJ N02 and S12 (C4).** About 1 MB derived for Tokyo. Platform lines and ridership for station sizing.
10. **PLATEAU wtr LOD1 (A5).** 2-20 MB per municipality. Real water levels and named polygons.
11. **Raw OSM extract (C6, D2).** Signals, crossings, lamps, exit numbers and 新宿 indoor rooms. Offline pipeline with share-alike obligations.
12. **PLATEAU LOD3 buildings at 虎ノ門 (B).** A tileset switch in one box.
13. **Bus stops (ODPT 都営 poles, KSJ P11).** Marginal, since the tiles already carry 1,553 bus stops in nine central tiles.
14. **PLATEAU frn LOD3 (A3).** Showcase corridors and calibration only; too heavy and narrow to stream.
15. **Skip:** PLATEAU veg and trk, the 上野/浅草 use-case tiles, point clouds, and the 警視庁 signal list.

## Files
- Scripts: /tmp/claude-0/s/543019230490/scratchpad/survey/scripts/ (PLATEAU fetch and inspection, MVT inspector, raw-OSM tag counter, shapefile and zip readers, height sampler).
- Textured viewer and screenshot harness: /tmp/claude-0/s/543019230490/scratchpad/survey/viewer/
- Notes and tables: /tmp/claude-0/s/543019230490/scratchpad/survey/notes/
- Screenshots (bridges, roads, furniture, 浅草 LOD4, 港 LOD3, indoor plans): /tmp/claude-0/s/543019230490/scratchpad/survey/img/
- Samples: /tmp/claude-0/s/543019230490/scratchpad/survey/ subfolders plateau, mvt, indoor, hokou, street, odpt, ksj, osm/api, uc, ofm, ckan, lic.