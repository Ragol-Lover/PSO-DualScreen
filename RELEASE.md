# PSO-DualScreen Ver.1.2.0

GC版『ファンタシースターオンライン エピソード1＆2 Plus』をDolphin-LNKでプレイしながら、EmuLnkの下画面にマップ、ステータス、武器のお気に入りと10枠のパレットを表示します。パレットには所持品の使用、武器の切り替え、習得済みテクニックの発動、アンドロイドのトラップ設置を割り当てられます。

Ver.1.2.0では、地図に未回収の赤箱を表示し、**Utility** でレアドロップ検索、討伐対象の設定とマテリアル使用数を確認できます。クリーン版と改造済み版にそれぞれ対応するVer.1.2.0のISOを使用します。

## 対象環境

- 使用ソフトはGC日本版Plus `DOL-GPOJ-0-05`、ゲームID `GPOJ8P`、ディスクリビジョン `05` です。クリーンなディスクイメージと、下表の従来の改造済み構成に対応します。
- Retroid Pocket Duoでは、前の配布版Ver.1.0.2で両方の構成を確認済みです。Ver.1.2.0は、両構成のパッチを組み立て、PowerPCの追加処理とブラウザの模擬メモリで検証しています。Ver.1.2.0の実機確認はこれからです。
- 実機で使用した構成はEmuLnk v0.5.10とDolphin-LNK v2603a-lnk3です。下画面をEmuLnkの `Secondary Screen` に設定します。 [EmuLnk v0.5.10](https://github.com/EmuLnk/emulnk/releases/tag/v0.5.10) · [Dolphin-LNK v2603a-lnk3](https://github.com/EmuLnk/dolphin-lnk/releases/tag/v2603a-lnk3)

| 入力ISO | ISOの対応条件 | 入力 `PsoV3.dol` のSHA-1 |
|---|---|---|
| クリーン版 | ISO全体のSHA-1が `33616332f2be3ef1538fe488f6bcdbd3c368d041` | `19db3fc79c31a467c044e8ed6f5681727dbb783b` |
| 従来の改造済み版 | 右欄のDOLと起動用DOLが一致し、`PsoV3.dol` の直後に拡張に必要なゼロ埋め領域がある | `e3fba7ff26adf4708a9285ffd8d04bc4a503999b` |

起動用DOLのMD5は両構成とも `ef763f4d6bd496e803d11b357a7b74e0` です。ワイド画面化などの別の改造を加えたISOは、ディスクリビジョンが同じ場合でも `check` で対応条件を照合してください。

## 利用上の注意

利用・改造は自己責任で行ってください。本パッケージの利用により生じた損害等について、開発者は一切の責任を負いません。

パッチの変更箇所は `PsoV3.dol` の実行コードと連携用メモリです。アイテム使用、武器装備、テクニックの実行、トラップ設置、セーブデータやアイテム定義の管理はPSOの通常処理に委ねます。実行コードの改変や外部アプリからの操作がチートとみなされる場合があります。**オフライン1人プレイでの利用を推奨します。**

## パッケージの内容

- クリーン版用の `patch/palette-jp05-v1.2.0-clean.ips` と改造済み版用の `patch/palette-jp05-v1.2.0-modified.ips` が入っています。`palette-jp05.s` は共通のPowerPCソース、`build_patch.py` はパッチとISOの再ビルドに使うスクリプトです。 [パッチ技術資料](patch/PROTOCOL.md)
- `profiles/GPOJ05.json` と `themes/PsoHp/` がEmuLnk用のプロファイルおよびHTML・CSS・JavaScriptソースです。白地図はFujikkoの利用条件に沿って収録しています。 [Fujikkoの白地図](https://www3.big.or.jp/~fujikko/pso/bb/areamap.html)
- ゲームISOと実行ファイル本体は各自で用意してください。公開版の既定表示は単色背景と共通アイコンです。所持している背景やアイコンを追加する場合は後述のファイル名を使います。

## ISOの確認と再ビルド

ZIPを展開し、そのフォルダをWindowsのPowerShellで開きます。Python 3.11以上を用意してください。以下の `pso-source.iso` は、手元のディスクを基にした未圧縮のGameCube ISOのパスに置き換えます。クリーン版と従来の改造済み版で同じコマンドを使います。

```powershell
python -m pip install keystone-engine==0.9.2
python patch/build_patch.py check 'pso-source.iso'
python patch/build_patch.py iso 'pso-source.iso' 'PSO-Plus-JP05-DualScreen-v1.2.0.iso'
```

`check` が成功した場合に `iso` を実行してください。`check` は入力の種類、ハッシュ、拡張した実行ファイルの配置先を検証します。`iso` はパッチを適用したコピーを新しいファイル名で出力します。出力先にはISO一枚分の空き容量が必要です。

### パッチやDOLだけを再ビルドする場合

抽出した `PsoV3.dol` を `Get-FileHash .\PsoV3.dol -Algorithm SHA1` で照合し、上の表のいずれかと一致したら次のコマンドを実行します。`dol` は修正済みDOLを、`ips` は同梱のIPSと同じ差分パッチを生成します。

```powershell
python patch/build_patch.py dol PsoV3.dol PsoV3-palette.dol
python patch/build_patch.py ips PsoV3.dol palette-jp05-v1.2.0.ips
```

同梱IPSを直接適用する場合も、対象のDOLを同じ方法で照合してください。ISOへの組み込みは上の `iso` コマンドが配置とファイルテーブルの更新まで行います。 [出力DOLのSHA-256と配置の詳細](patch/PROTOCOL.md)

## Androidへの導入

1. EmuLnkの初期設定でストレージへのアクセスを許可し、`Root Folder` に端末の `Documents/EmuLink/` を指定します。ZIPの `profiles` と `themes` をフォルダごとその場所にコピーします。
2. Dolphin-LNKの `General` で `EmuLink UDP Server` を有効にします。修正済みISOを端末へコピーし、Dolphin-LNKで起動します。パッチ適用前に作ったステートセーブは当時の実行コードも復元します。初回はオフライン1人プレイを選び、通常のゲーム内セーブから開始してください。
3. EmuLnkの `PSO ステータス` を開き、`Secondary Screen` に選んで `Launch` します。上画面でDolphin-LNKのゲームを操作します。
4. `Map & Equip` の `持ち物・登録` または空き枠をタップします。`パレット枠` をタップすると、登録済みも含む全10枠が表示されます。枠を選んで対象を登録してください。登録済みの枠は短くタップして実行し、3秒間長押しして解除します。登録画面の `枠を空ける` からも解除できます。

旧版から更新するときは、端末の `profiles` と `themes` をVer.1.2.0で上書きし、EmuLnkを再起動します。キャラクターごとの登録は端末のWebViewに保存されています。Dolphin-LNKではVer.1.2.0のISOを選び、ゲーム内セーブから再開します。

## Utilityと赤箱

- **レアドロップ**は、現在のEpisode・難易度・セクションIDを初期条件にします。パイオニア2では同じ条件の全エリアを検索できます。条件欄をタップすると、別の条件を参照できます。クリーン版には提供の表の名称・エリア分類を使い、差分や表にない品目は各ISOのデータで照合・補完しています。確率には敵のアイテムドロップ率を反映します。 [提供されたドロップ表](https://docs.google.com/spreadsheets/d/1Hm-oPjasYrusBupXKasn6vqbmFv8pNbEbojoWLrmBgQ/edit)
- **周回**は、敵が落とすアイテムをタップして1件設定します。設定時点の討伐を差し引き、以降に同じEpisode・難易度・セクションIDで敵の通常ドロップ判定に進んだ回数を数えます。箱は一覧で参照できます。選択と累計はキャラクター・ISOの構成ごとに端末へ保存され、全3種類のマップ画面で確認できます。件数をタップするとUtilityが開きます。
- **赤箱**は、現在のフロアにある、ゲームが赤箱として描くアイテムを表示します。拾ったアイテムや別のフロアのアイテムは地図から消えます。
- **マテリアル**は、育成済みキャラクターを含め、種類ごとの使用数と共通枠の残りを表示します。HPとTPは装備の補正分を引いて別枠で表示します。あわせて持ち物の空きと現在のフロアの赤箱数を確認できます。

### ドロップ表の再生成

提供されたGoogle SheetsをExcel形式でダウンロードし、クリーン版と改造済み版の元ISOとnewservを用意します。生成したJavaScriptをテーマに含めると、Androidではオフラインで検索できます。 [newserv](https://github.com/fuzziqersoftware/newserv#non-server-features)

```powershell
python patch/build_drop_catalog.py 'drops.xlsx' 'clean.iso' 'modified.iso' 'newserv-windows.exe' 'themes/PsoHp/drop-catalog.js'
```

## キャラクター別パレットと地図

- パレットとお気に入りの武器は、キャラクターのセーブ枠、クラス、名前で区別し、端末のWebViewに保存します。キャラクターを選び直すと自動で切り替わります。旧版の登録がある場合は、登録画面の `旧パレットを引き継ぐ` を押すと、表示中のキャラクターの空き枠にコピーできます。
- アンドロイドには `トラップ` タブが表示されます。ダメージ、フリーズ、コンフューズを登録できます。パレットには残数が表示されます。テクニックを使えるキャラクターでは、習得済みのテクニックが登録候補です。
- 黄色の丸が現在地、赤い丸が出現中の敵、青い星が開始地点、赤い星が次のエリアなどへ進むゴール、緑の星がそのフロアに配置されたストーリー用モニュメントです。地点はプレイ中の地形やクエストに応じて更新します。白地図がない地形でも、取得できた座標を足跡と一緒に表示します。
- ゾンデやラフォイエなどをタップすると、ゲーム標準の照準処理で対象を探します。ゲーム内のアクションパレットへの登録は不要です。範囲と向きはPSOの通常ルールに従います。対象が見つからない場合は発動を見送り、下画面に表示します。

## 背景とアイコンを追加する場合

背景は `themes/PsoHp/PSO.png` に置きます。アイコンは `themes/PsoHp/icons/` に置き、対応ファイル名は [パレット定義](themes/PsoHp/palette-catalog.js) を参照してください。テクニックは `tech-<名前>.png`、消費アイテムは `item-<名前>.png` の形式です。たとえばフォイエは `tech-foie.png`、モノメイトは `item-monomate.png` です。画像を配布する場合は、配布できる素材を使用してください。
