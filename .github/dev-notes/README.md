# 開発メモ（デプロイ対象外）

このフォルダーは `.github/` 配下にあるため、FTP デプロイの対象から除外されます（公開サイトには置かれません）。

- `terrain-data.md` — 標高データ（地理院タイル）の調査結果と `js/terrain.js` / `js/terrainworker.js` / `data/dem.json` の仕様。ロードマップ 3〜5 の入力
- `data-survey.md` — 公開データの調査結果（PLATEAU の橋梁・道路・都市設備・水部・地下街、建物属性、屋内地図、街路樹など）。ロードマップ 5〜14 の入力
- `../dev-tools/` — ヘッドレス Chromium での確認用スクリプト（`shot.js` ほか）。使い方は各ファイルの先頭コメント
- `progress/struct-levels.md` — 歩道橋・デッキ・階段・地下道・トンネル（`js/stairs.js`、`js/entrances.js`、`js/footways.js`、`js/lowways.js`、`js/plates.js`）の作り、歩くときの段差の規則、検証結果、残った制限。確認ツールは `../dev-tools/structures/levels/game/`
