# Tokyo Walk（東京をあるく）

実在の東京を三人称視点で歩くウォーキングシミュレーションです。ブラウザだけで動きます（HTML / JavaScript、ビルド工程なし）。

公開先: https://laxiel.com/tokyo-walk/

## 概要

- OpenStreetMap の実データ（道路・交差点・建物の形と高さ・水域・緑地・鉄道・地名・駅・店舗名）から街を生成します。対象は東京都全域（23区と多摩地域）で、縮尺は実寸です。
- 現在地のまわりだけを随時読み込み、離れた場所は破棄します。スタート地点は東京駅 丸の内側で、銀座・有楽町・新橋・秋葉原・上野・池袋・新宿・渋谷などへ実在の道を歩いて行けます。
- 歩道・横断歩道・信号・街路樹・自動販売機・看板・電柱と電線・街灯、走行する車・歩行者・電車、空・雲・太陽光・影を描画します。建物や水域には衝突判定があります。
- 画面左上に現在地の区市町村名と町名を表示します。
- 駅に近づくと「乗車」でき、実在の路線・駅順（JR・東京メトロ・都営・私鉄ほか 74 路線・約 680 駅）から行き先を選んで移動します。訪れた駅と主要スポット（50 か所）にはメニューからファストトラベルできます。
- 訪れた場所・現在地・画質設定は端末の localStorage に自動保存されます。
- 地図データの取得に失敗した場合は、メッセージと「再試行」ボタンを表示します。

## 操作方法

### スマートフォン

| 操作 | 内容 |
| --- | --- |
| 画面の左半分をドラッグ | 移動（大きく倒すと走る） |
| 画面の右半分をドラッグ | カメラの回転 |
| 2本指でピンチ | カメラの距離 |
| 「走る」ボタン | 走る／歩くの切り替え |
| 「乗車」ボタン | 駅の近くで表示。路線と行き先を選んで電車で移動 |
| 地図をタップ | ミニマップの拡大／縮小 |
| 「メニュー」 | ファストトラベル・操作説明・画質（低／中／高）・出典 |

### パソコン

| 操作 | 内容 |
| --- | --- |
| W A S D ／ 矢印キー | 移動 |
| マウスドラッグ | カメラの回転 |
| マウスホイール | カメラの距離 |
| Shift | 押している間は走る |
| E | 駅の近くで乗車 |
| M ／ Esc | メニューを開く／閉じる |

## 構成

静的ファイルのみで動作します。リポジトリのルートがそのまま `/tokyo-walk/` に対応します。

```
index.html        入口
css/style.css     画面まわりのスタイル
js/               ゲーム本体（ES Modules）
lib/              three.js r160（同梱）
data/             路線・駅（rail.json）、区市町村境界（wards.json）、主要スポット（landmarks.json）
```

手元で確認するときは、ルートを任意の静的サーバーで配信して `index.html` を開きます（例: `python3 -m http.server`）。
URL パラメータ: `?lat=..&lon=..`（開始位置）、`?q=low|mid|high`（画質）、`?nosave=1`（保存を使わない）。

## 公開

`main` ブランチへ push すると、GitHub Actions（`.github/workflows/deploy.yml`）が FTP でデプロイします。
この `README.md` と `CLAUDE.md` はデプロイ対象から除外されています。

## データ出典・ライセンス

- 地図データ: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors（Open Database License, ODbL 1.0）
- ベクタータイルの配信: [OpenFreeMap](https://openfreemap.org/)（実行時に取得）
- タイルのスキーマ: [OpenMapTiles](https://openmaptiles.org/)（© OpenMapTiles）
- 区市町村境界（`data/wards.json`）: OpenStreetMap のデータを [Nominatim](https://nominatim.org/) 経由で取得（© OpenStreetMap contributors, ODbL）
- 路線・駅・主要スポットの位置（`data/rail.json`, `data/landmarks.json`）: OpenStreetMap のデータにもとづく（© OpenStreetMap contributors, ODbL）
- 3D 描画: [three.js](https://threejs.org/) r160（MIT License, © three.js authors）

ゲーム画面の右下には「© OpenStreetMap contributors / OpenFreeMap」を常時表示しています。
