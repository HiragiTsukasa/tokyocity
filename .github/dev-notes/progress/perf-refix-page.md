# perf-refix-page: 軽くする作業の見直しで見つかった違いを直す(ページ側)

基準: 246ce21(now)、軽くした版 = 99ce5d6(fix)。直すのは js/structures.js、js/traffic.js、js/world.js だけ。
番号は見直しの一覧のもの(PAGE-A1〜A5)。

## 1. 直したこと
- A1 手すり・段・壁の金物が、セルの作り直しの後に最大0.25秒消える
  → `js/structures.js` `_cellBuilt`: 次の `update` で必ず見直す(`_dx = NaN`)。世界の更新の後、描く前に走るので、最初の1枚から見える。
- A2 霧の向こうの断片が、後ろの雲・遠い塔・遠い橋を隠さなくなった
  → `js/structures.js` `_beyond`: 省くのは「霧の終わりより遠く」かつ「上端がカメラの高さより0.5 m以上低い」断片だけ。描く直前(`scene.onBeforeRender`)に毎回決める。
  その断片を通る視線は下向きで、後ろにあるものも全部、地平線の色になる。霧の向こうに独自の霧を持つ橋(ランドマーク)が見えている間は何も省かない。
- A3 待っている車が、待つ間に届いた橋脚をよけない。急に止まった車は前の速さで決めたよけ方のまま
  → `js/traffic.js` `_updCars`: `world._bars` と車の高さで判断し、動いている間は覚えない。
- A5 `_fencePush` が、隣のセルの柵に押し出された後、自分のセルの柵を飛ばすことがある
  → `js/world.js`: 自分のセルは距離を問わず見る(昔の決まりのまま)。
- 駅の屋根の並べ替え(`reorder`)の前提「屋根が索引の先頭に隙間なく並ぶ」
  → `js/platforms.js` `platformRoofs` は1つの屋根を書き終えてから `S.roofs` に入れ、次の屋根まで何も書かない。`js/spans.js` `buildSpans` はその塊を先頭へ移すだけ。数でも確かめた(下の一括比較の「roofs/gaps」)。

## 2. 道具(`.github/dev-tools/perf/`)
- `lookups.mjs`: でたらめに作った柵・壁・床・柱・部屋で、`js/world.js` の問い合わせを旧版と比べる
- `traffic.mjs`: `PIERS=1` で信号と、待っている車の所に来ては消える橋脚を足した。`exact` は丸めない合計
- `sweep.mjs`: 地図タイル丸ごと(64セル)を2版で比べる。`pick` でタイルを選ぶ
- `near.js`(A1)、`haze.js`(A2)、`ring.js`(A4): ブラウザで確かめる

## 3. 結果
