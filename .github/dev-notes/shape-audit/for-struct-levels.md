# Audit: what belongs to struct-levels

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 6. J09 Station stairs, lifts, subway entrances and kiosks drawn as mini towers or closed huts (class A, 16 points)

**Wrong:** Slim towers of two to four storeys with shutters and doors stand on the pavement where stairs or lifts are. Subway entrances are closed kiosks with a shop door.

**How often:** 新宿西口 17 guessed small footprints over 6 m, 汐留 4, 銀座 5, 新宿南口 1, 赤羽 shelters; probably also the row of 6 to 8 slabs at 毛利庭園; elsewhere 0 to 7 per place, many of them real small houses. All Tokyo: practically all of the several hundred subway entrances; towers at most big station squares.

**Where:**
- 新宿駅西口広場 35.69091, 139.69813 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/shinjukuwest_2.png
- 汐留駅 35.66305, 139.75989 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/shiodome_0.png
- 銀座四丁目 35.67153, 139.76521 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/ginza4_0.png

**Cause:** js/tileworker.js guessHeights: under 16 m2 → 3 to 4.2 m, larger → height guessed from the neighbourhood (up to 26 m). The map tile has no building type. js/meshers.js then adds doors, shutters, windows.

**Data:** `t.shapes` stairs and lifts (place, width, steps, `covered`, `name`), the exits in the station data; OSM extract: `railway=subway_entrance`, `building=roof`. Rule: a small guessed footprint within 3 m of a stair or lift is not a house.

**In reality:** Subway entrance: a low open roof or glass box over stairs going down, with the station name in a lit sign. Lift: a glass shaft one storey high.

**Gone when:** Count guessed footprints under 45 m2 and over 6 m within 220 m of 新宿西口, 汐留, 銀座四丁目: 0. Eye: the three cameras; an opening with stairs must be seen.

**Note:** I attribute the slabs at 毛利庭園 to this kind because they carry generated windows also when the photos of PLATEAU are shown; not proved. What stands there really was not checked.
