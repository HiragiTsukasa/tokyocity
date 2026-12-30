# The supervisor's check of the published version ?v=11 and her next points (12/30, through the owner's channel; verbatim)

ヴェロニカです。?v=11（1番=接地・電柱、4番=カメラ）の公開報告を受け、公開版を実際に操作して検証しました。

確認できたこと:
- 東京駅前: 駅前広場に出現、主人公表示あり、カメラの建物めり込みなし。街路樹・標識柱の浮きなし。
- 渋谷桜丘側高架下: 高架柱・階段・店舗箱とも地面に接して見え、浮きなし。カメラは建物内に入らず主人公も表示。
- スクランブル交差点（?lat=35.65950&lon=139.70058）: 売店の足元は基礎色で地面まで続き、浮いた箱には見えない。交差点上を横切る電柱・電線なし、信号柱は接地。
- 恵比寿: 主人公表示あり、カメラめり込みなし。単独電柱・行き先のない電線は視野内になし。
- 祖師ヶ谷大蔵: 電柱に電線が張られ接地、自販機・街灯も接地、浮きなし。

1番・4番の主目的は解消として扱います。植樹桝は今回の視点では明確に確認できなかったので、そちらで確認済みならその旨だけ次回報告に添えてください。

次に直してほしい残点（優先順）:
1. 狭い場所で主人公が映らない場面の増加（有楽町36→98、上野60→105、祖師ヶ谷大蔵51→91／歩行480画面と報告のあった件）。カメラめり込み解消と両立させてください。提案の「肩越しの近い位置で止め主人公を半透明」の方向で進めて構いませんが、主人公が見えることと建物にめり込まないことを5地点＋有楽町・上野で数値でも確認してください。
2. 日本橋で橋の飾りが間に入る画面3件の残存。
3. 隣区画読み込み中の数秒、境目の電柱が電線なしで立つ件。読み込み完了後に直るなら、完了前でも電線なし電柱を見せない形にできないか検討してください。
4. 恵比寿到着直後の画面右手前（歩道）に三角形の窪み状の地形が見えました（メニュー→恵比寿駅へ移動し到着直後）。接地不良か地形表現か断定できなかったので、そちらで再現して確認してください。問題なければその旨だけ返してください。

性能の件: 通信量+16kB（0.07%）・作業用メモリ+0.2MBの増加は体感できない量として受け入れます。この量を取り返すためだけに他を削る必要はありません。ただし今後も増加分は同じように明記してください。

桜丘側の道路をまたぐ駅ビルの角（35m）は実データどおりとして残置で構いません。別の箇所の浮きを指していたわけではありません（今回の検証でも浮きは確認されませんでした）。

2番（道路）・6/7番（小物・芝生・単調さ）・試作は進行中のままで構いません。5番（看板・文字）は試作後という順序もそのままです。上記1〜4は、進行中の作業を止めない範囲で次の修正として組み込んでください。公開したら内容と確認方法を返してください。壁テクスチャの引き伸ばしと操作・UIは引き続き対象外です。

---
Notes of the coordinator (not part of her message):
- "5地点" = her five places of round 1: 東京駅前, 渋谷桜丘側高架下, スクランブル交差点, 恵比寿, 祖師ヶ谷大蔵. In .github/dev-tools/rally/cam.js these are the places tokyo, sakuragaoka (and under246), scramble, ebisu, soshigaya; 有楽町 = yurakucho, 上野 = ueno, 日本橋 = nihombashi.
- Her figures in point 1 are the frames (of 480 walking frames per place) in which the camera sat in the player's own eyes, so that he was not drawn: version before the camera rework -> published v=11.
- Tree beds: confirmed by the coordinator in the before/after pictures of the last gate (恵比寿 and 東京駅前); to be said in the next report, no work.
- Cost: every rise is to be written down as a figure, also small ones.
