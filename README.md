# PSO Plus JP05 EmuLnk 下画面パレット Ver.1.0.1

GC版『ファンタシースターオンライン エピソード1＆2 Plus』をDolphin-LNKでプレイしながら、EmuLnkの下画面にマップ、ステータス、武器のお気に入りと10枠のパレットを表示します。パレットには所持品の使用、武器の切り替え、習得済みテクニックの発動を割り当てられます。

## 対象環境

- Android端末はRetroid Pocket Duo。Ver.1.0のゲーム連携は同端末で確認済みです。Ver.1.0.1の長押しと枠選択はPCのブラウザでタッチ入力を使って確認しました。
- 使用ソフトはGC日本版Plus `DOL-GPOJ-0-05`、ゲームID `GPOJ8P`、ディスクリビジョン `05` です。
- 確認に使用した構成はEmuLnk v0.5.10とDolphin-LNK v2603a-lnk3です。下画面をEmuLnkの `Secondary Screen` に設定します。 [EmuLnk v0.5.10](https://github.com/EmuLnk/emulnk/releases/tag/v0.5.10) · [Dolphin-LNK v2603a-lnk3](https://github.com/EmuLnk/dolphin-lnk/releases/tag/v2603a-lnk3)
- パッチ対象は開発に使用した `PsoV3.dol` のバイト列です。ディスクリビジョンとあわせて、入力DOLのSHA-1が `e3fba7ff26adf4708a9285ffd8d04bc4a503999b` と一致する必要があります。別のパッチ構成や同リビジョンの別の実行ファイルは `check` で照合してください。

## 利用上の注意

利用・改造は自己責任で行ってください。本パッケージの利用により生じた損害等について、開発者は一切の責任を負いません。

パッチの変更箇所は `PsoV3.dol` の実行コードと連携用メモリです。アイテム使用、武器装備、テクニックの実行、セーブデータやアイテム定義の管理はPSOの通常処理に委ねます。実行コードの改変や外部アプリからの操作がチートとみなされる場合があります。**オフライン1人プレイでの利用を推奨します。**

## パッケージの内容

- `patch/palette-jp05.ips` は抽出した `PsoV3.dol` 用の差分パッチです。`palette-jp05.s` はPowerPCソース、`build_patch.py` はパッチとISOの再ビルドに使うスクリプトです。 [パッチ技術資料](patch/PROTOCOL.md)
- `profiles/GPOJ05.json` と `themes/PsoHp/` がEmuLnk用のプロファイルおよびHTML・CSS・JavaScriptソースです。白地図はFujikkoの利用条件に沿って収録しています。 [Fujikkoの白地図](https://www3.big.or.jp/~fujikko/pso/bb/areamap.html)
- ゲームISOと実行ファイル本体は各自で用意してください。公開版の既定表示は単色背景と共通アイコンです。所持している背景やアイコンを追加する場合は後述のファイル名を使います。

## ISOの確認と再ビルド

WindowsのPowerShellで、展開したZIPのフォルダを開きます。PythonとKeystoneを用意し、自分のディスクから作成した未圧縮のGameCube ISOを照合してから、別名で出力します。以下の `pso-source.iso` は自分のISOのパスに置き換えてください。

```powershell
python -m pip install keystone-engine==0.9.2
python patch/build_patch.py check 'pso-source.iso'
python patch/build_patch.py iso 'pso-source.iso' 'PSO-Plus-JP05-Palette.iso'
```

`check` が成功した場合に `iso` を実行してください。`check` はISO内の `PsoV3.dol` を読み取ります。`iso` は別ファイルを作り、ISO内の `PsoV3.dol` とファイルテーブルのサイズ項目を更新します。前の版で作ったパレット用ISOを使える場合は、そのISOで下の導入手順へ進めます。

抽出済みDOLから作業する場合は `Get-FileHash .\PsoV3.dol -Algorithm SHA1` で照合し、`python patch/build_patch.py dol PsoV3.dol PsoV3-palette.dol` で修正済みDOLを生成します。IPSパッチ自体を再生成する場合は `python patch/build_patch.py ips PsoV3.dol palette-jp05.ips` を使います。修正済みDOLのSHA-256は `4683c80bfa49c4d66d7b3b8b84ac503d7941b2238727ff081cf4e090690d13b6` です。ISOに組み込む場合は、出力DOLをディスク内で `PsoV3.dol` として配置し、ファイルテーブルを更新してください。

## Androidへの導入

1. EmuLnkの初期設定でストレージへのアクセスを許可し、`Root Folder` に端末の `Documents/EmuLink/` を指定します。ZIPの `profiles` と `themes` をフォルダごとその場所にコピーします。
2. Dolphin-LNKの `General` で `EmuLink UDP Server` を有効にします。修正済みISOを端末へコピーし、Dolphin-LNKで起動します。パッチ適用前に作ったステートセーブは当時の実行コードも復元します。初回はオフライン1人プレイを選び、通常のゲーム内セーブから開始してください。
3. EmuLnkの `PSO ステータス` を開き、`Secondary Screen` に選んで `Launch` します。上画面でDolphin-LNKのゲームを操作します。
4. `Map & Equip` の `持ち物・登録` または空き枠をタップします。`パレット枠` をタップすると、登録済みも含む全10枠が表示されます。枠を選んで対象を登録してください。登録済みの枠は短くタップして実行し、3秒間長押しして解除します。登録画面の `枠を空ける` からも解除できます。

既存ユーザーは手順1でファイルを上書きし、EmuLnkを再起動してください。登録内容は端末のWebViewで維持されます。

## 背景とアイコンを追加する場合

背景は `themes/PsoHp/PSO.png` に置きます。アイコンは `themes/PsoHp/icons/` に置き、対応ファイル名は [パレット定義](themes/PsoHp/palette-catalog.js) を参照してください。テクニックは `tech-<名前>.png`、消費アイテムは `item-<名前>.png` の形式です。たとえばフォイエは `tech-foie.png`、モノメイトは `item-monomate.png` です。画像を配布する場合は、配布できる素材を使用してください。
