# PSOのマップ・ステータス・パレットをEmuLnkに表示する

<!-- discovery-overview:start -->
# PSO-DualScreen

**A second-screen companion for Phantasy Star Online Episode I & II Plus (GameCube) on Android.**

PSO-DualScreen works with **Dolphin-LNK** and **EmuLnk** to show useful game information and controls on a secondary screen while you play.

### Features

- Area map, player position, and map navigation
- HP, TP, character level, experience, Meseta, attributes, and resistances
- Favorite weapons and a customizable 10-slot action palette
- Item use, weapon switching, learned techniques, and Android traps
- Rare-drop lookup, material usage tracking, and uncollected red-box display

### Requirements

- An Android device
- [Dolphin-LNK](https://github.com/EmuLnk/dolphin-lnk)
- [EmuLnk](https://github.com/EmuLnk/emulnk)
- A compatible Japanese GameCube copy of **Phantasy Star Online Episode I & II Plus** (the game/ISO is not included)

### Compatibility note

The repository documents multiple versions. For **v1.2.0**, patch generation and browser-based/memory-simulation checks are documented; Android device verification is still pending. Check [RELEASE.md](RELEASE.md) for the exact supported configurations and current test status before installing.

[Installation guide and technical details](RELEASE.md) · [Releases](https://github.com/Ragol-Lover/PSO-DualScreen/releases)

---

### 日本語

GameCube版『ファンタシースターオンライン エピソード1＆2 Plus』（日本版）を、Android版Dolphin-LNKでプレイする際のセカンドスクリーン補助ツールです。EmuLnkを使用して、マップ・現在地・HP/TP・キャラクターステータス・武器のお気に入り・10枠のアクションパレットなどを別画面に表示します。

**必要なもの:** Android端末、Dolphin-LNK、EmuLnk、対応するGC日本版PSO Plusのゲームデータ（ゲーム本体・ISOは同梱していません）。

**Ver.1.2.0の注意:** パッチ生成とブラウザ上の模擬メモリ検証は行っていますが、Ver.1.2.0のAndroid実機確認は未完了です。対応構成と検証状況を [RELEASE.md](RELEASE.md) で確認してください。

[導入・再ビルド手順](RELEASE.md)

---

<!-- discovery-overview:end -->


## Ver.1.2.0 をAndroidで使う

対応するVer.1.2.0のISOをDolphin-LNKで起動し、`PSO-HP-Android-v1.2.0.zip` の `profiles` と `themes` を端末に入れます。**Utility** でドロップ検索、討伐対象の設定、マテリアル使用数、持ち物の空き枠を確認できます。地面のレアは地図上に赤箱画像で表示されます。 [使い方・導入・再ビルド手順](RELEASE.md)

## Ver.1.1.1 をAndroidで使う

クリーン版と従来の改造済み版どちらのVer.1.1.0 ISOでも使えます。端末の `profiles` と `themes` を共通の `PSO-HP-Android-v1.1.1.zip` で上書きし、EmuLnkを再起動します。 [導入・再ビルド手順](RELEASE.md)

## Ver.1.0.1 をAndroidで使う

既存の環境から更新する場合は、下の手順1でZIPを更新します。動作確認済みの修正済みISOを引き続き使用できます。

1. `PSO-HP-Android.zip` を展開し、`profiles` と `themes` を端末の `Documents/EmuLink/` に上書きします。既存の下画面を終了し、EmuLnkを再起動します。
2. Dolphin-LNKで前回作成したパレット用の修正済みISOを起動します。オフライン1人プレイに入り、EmuLnkの `PSO ステータス` を下画面に表示します。パッチ適用前のステートセーブは実行コードも当時の状態に戻すため、初回は通常のゲーム内セーブから再開します。
3. `Map & Equip` で `持ち物・登録` を開きます。`武器` タブで `☆` を押すと右側の武器欄に入り、名前のタップで装備できます。装備中の武器には印がつきます。
4. 上の空きパレット枠をタップするか、`持ち物・登録` を開いて枠を選びます。所持している開封済みの武器、GC版のパレット対象の消費アイテム、習得済みテクニックが登録候補に表示されます。枠は `1`～`9` と `0` です。登録後は上段の枠をタップして使います。登録画面からも使用・装備・発動できます。下画面の登録内容は端末のWebViewに保存します。
5. `Map & Status` と `Map Only` でもパレットが使えます。ステータスだけを表示する場合は `Map & Status` を開いて `ステータスのみ` を押します。
6. 登録済みの枠を3秒間長押しすると、その枠の登録を解除できます。登録画面の `パレット枠` からも全10枠を選び、`枠を空ける` で解除できます。

修正済みISOの作成方法、対象のハッシュ、変更箇所は [パッチ技術資料](patch/PROTOCOL.md) にあります。下画面のソースは `themes/PsoHp/` にHTML・CSS・JavaScriptとして保存しています。背景は提供された `PSO.png` です。

提供された `resized` からテクニック19種と消費アイテム11種のアイコンを収録しています。武器、スターアトマイザー、トラップビジョンには共通の記号を使います。対応付けは [パレットの対象とアイコン](themes/PsoHp/palette-catalog.js) にあります。

Windows版Dolphinのオフライン1人プレイで、日本語の持ち物一覧と武器の切り替えを確認しました。森1でシフタを発動するとTPが減り、フルイドでTPと持ち物の個数が更新されました。Ver.0.7のAndroid動作はユーザー確認済みです。Ver.1.0のアイコン表示、登録対象の絞り込み、登録の引き継ぎはブラウザで確認しました。

旧配布版Ver.1.0.2のクリーン版と従来の改造済み版は、両構成のパレット適用済みISOをRetroid Pocket Duoで確認済みです。

## HP・TPとマップの調査記録

対象はGC日本版 Plus 1.05（`DOL-GPOJ-0-05`、ゲームID `GPOJ8P`）のオフライン1人プレイです。Androidの上画面でPSOを動かし、下画面は `マップのみ`、`ステータスのみ`、`同時表示` から選べます。ステータスにはHP・TP、Lv・累積EXP・メセタ、ATP・DFP・MST・ATA・EVP・LCK、5属性の耐性が表示されます。

## 1. PCで現在HPを探す

1. Windows版Dolphinで `PHANTASY STAR ONLINE EPISODE I&II Plus.iso` を起動し、オフライン1人プレイでパイオニア2に入ります。現時点のHPを読めるようにしてから Dolphin Memory Engine（DME）を起動します。自動接続しない場合は `Hook` を押します。 [Dolphin](https://dolphin-emu.org/download/) · [DMEのWindows版](https://github.com/aldelaro5/dolphin-memory-engine/releases/tag/2026.06.25)
2. HPが満タンのうちに、DMEのスキャンで型を `2 bytes (Halfword)`、数値の基数を `Decimal`、条件を `Exact value` にします。ゲーム画面の現在HPを入力し、`First scan` を押します。アラインメントは既定のオンのままで構いません。
3. 森などで被弾し、画面に出た現在HPを入力して `Next scan` を押します。回復後にもその値で `Next scan` を押します。できれば全回復する前の異なる値も使うと、候補が絞れます。値の読み取りだけで検証できるので、DMEの値の編集や固定は使用しません。 [DMEのスキャン実装](https://github.com/aldelaro5/dolphin-memory-engine/blob/2026.06.25/Source/GUI/MemScanner/MemScanWidget.cpp)

## 2. ポインタ監視で現在HPと最大HPを確かめる

手元のISOを読み取り、ゲームID `GPOJ8P` とディスクリビジョン `05` を確認しました。ISO内の `PsoV3.dol` は抽出済みの `root/PsoV3.dol` とバイト単位で一致しました。その日本版実行ファイルのHP表示処理は、プレイヤー構造体の `+0x32C` と `+0x2B8` から2バイトずつ読みます。プレイヤー検索処理が参照するスロット表は `0x8050F110` から始まります。オフライン1人プレイでは先頭スロットを使います。 [HP表示処理の読み方](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/ui/window/TWindowStatus.cpp) · [オフライン時のローカルID](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/system/scene/OfflineGameScene.cpp)

| DMEの監視項目 | `Address` | ポインタの `Level 1` | 型 |
|---|---|---|---|
| 現在HP | `8050F110` | `32C` | `2 bytes (Halfword)` |
| 最大HP | `8050F110` | `2B8` | `2 bytes (Halfword)` |
| 現在TP | `8050F110` | `32E` | `2 bytes (Halfword)` |
| 最大TP | `8050F110` | `2BA` | `2 bytes (Halfword)` |

1. DMEで `Add watch` を押し、表のアドレスと型を入力します。`This is a pointer` にチェックを入れ、`Level 1` に表のオフセットを16進数で入力します。表示を `Decimal` にして、2項目とも追加します。現在HPのポインタが指す最終アドレスは、手順1のスキャン結果と照合できます。 [DMEの監視項目ダイアログ](https://github.com/aldelaro5/dolphin-memory-engine/blob/2026.06.25/Source/GUI/MemWatcher/Dialogs/DlgAddWatchEntry.cpp)
2. 被弾すると現在HPが下がり、回復すると上がることを確かめます。最大HPはその間一定で、全回復時には両者が一致するはずです。最大HPを変える装備が手元にあれば着脱し、ゲーム内の最大HPと連動することも確認できます。
3. DolphinでPSOを完全に停止してから、同じISOを起動し直して照合します。監視先が解決するかはキャラクターを選んでゲームに入ってから確認します。

### 両方の監視項目が `-32550` の場合

PCで起動中のPSOでは、`8050F110` の4バイトは `80DA69A0` でした。先頭の2バイト `80 DA` を符号付き16ビット整数として表示すると `-32550` になります。DMEの各監視項目で `This is a pointer` と `Level 1` を確認し、右側の矢印に最終アドレスが表示されることを確かめます。 [DMEのポインタ解決処理](https://github.com/aldelaro5/dolphin-memory-engine/blob/2026.06.25/Source/MemoryWatch/MemWatchEntry.cpp)

確認したセッションでは、`80DA69A0 + 32C = 80DA6CCC` が現在HP、`80DA69A0 + 2B8 = 80DA6C58` が最大HPで、どちらも `416` でした。最終アドレスは起動状況によって変わり得るため、監視設定には `8050F110` とオフセットを使います。

アドレスの根拠を追う場合、日本版DOLの `0x80270D78` がプレイヤー検索を呼び、検索先 `0x801BA6E8` の処理がスロット表からポインタを取得します。`0x80270DE0` が現在HPのロードで、`0x80270DD0` から呼ばれる `0x80076960` が最大HPのロードです。

現在TPは `0x80270E80` で、最大TPは `0x80270E70` から呼ばれる `0x80019370` で読み取られます。ステータス画面は `0x80280968` から主な能力値、`0x80280D60` からLv・経験値・メセタ、`0x80280750` から属性耐性を更新します。テーマのATPは、これらの画面と同じく、プレイヤーのATPと攻撃力の幅に攻撃パラメータの最低ATPを足した値です。 [HP・TPの表示処理](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/ui/window/TWindowStatus.cpp) · [ステータス画面の表示処理](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/ui/window/TWindowSubStatusDisp.cpp)

## 3. Androidにプロファイルとテーマを入れる

1. Androidに Dolphin-LNK と EmuLnk を入れ、EmuLnkの初期設定を済ませます。`Storage Access` を許可し、`Root Folder` で内部共有ストレージの `Documents/EmuLink/` を指定します。EmuLnk v0.5.10 と Dolphin-LNK v2603a-lnk3 を前提にしています。 [Dolphin-LNKのAPK](https://github.com/EmuLnk/dolphin-lnk/releases/tag/v2603a-lnk3) · [EmuLnkのAPK](https://github.com/EmuLnk/emulnk/releases/tag/v0.5.10)
2. PCで `PSO-HP-Android.zip` を展開します。端末をUSBでつなぎ、端末のUSB設定を「ファイル転送」にすると、Windowsのエクスプローラーで内部共有ストレージを開けます。展開した `profiles` と `themes` の中身を `Documents/EmuLink/` にコピーし、同名のファイルを置き換えます。`themes/PsoHp/maps/` もフォルダごとコピーします。初期設定で別のフォルダを指定した場合は、そちらを使います。試作に使ったISOも、端末内のDolphin-LNKから選べるフォルダへコピーします。 [EmuLnkのファイル配置](https://github.com/EmuLnk/emulnk-repo/wiki/Getting-Started)

   ```text
   Documents/EmuLink/
   ├── profiles/
   │   └── GPOJ05.json
   └── themes/
       └── PsoHp/
           ├── index.html
           ├── map-atlas.js
           ├── map.js
           ├── maps/
           │   └── 37枚のGIF画像
           └── theme.json
   ```

3. 旧版からの更新時は、Androidのアプリ情報でEmuLnkを強制停止してから開き直します。起動時のリポジトリ同期が終わるまで待ちます。Dolphin-LNKでPCと同じISOを起動し、上画面でオフライン1人プレイに入ります。ゲームを動かしたままEmuLnkを開き、`PSO ステータス` のカードを選びます。`Secondary Screen` が `PSO ステータス`、`Primary Screen` が空欄になっていることを確認し、`None (standalone)` の状態で再生ボタン `Launch` を押します。上下が逆なら `Swap` で入れ替えます。権限を求められたら他のアプリの上に表示する権限を許可します。 [EmuLnkの画面選択](https://github.com/EmuLnk/emulnk/blob/v0.5.10/app/src/main/java/com/emulnk/ui/components/PairingBottomSheet.kt)
4. 初期表示は `同時表示` です。森1に入り、地図画像が切り替わって赤い現在地マーカーが移動に追従することを確認します。`全体` の選択を外すと、現在地周辺を拡大します。上部のボタンで `マップのみ`、`ステータスのみ`、`同時表示` を切り替えられます。

## マップ表示

地図画像は Fujikko の『PSO BB エリアマップ 白地図』からお借りしています。配布ページに画像の利用を認める記載があり、元のGIF 37枚を同梱しています。画像の上に赤い現在地と移動軌跡を重ねます。パイオニア2や公開画像と対応しない地形では、エリア名・座標・足跡を表示します。 [画像提供元](https://www3.big.or.jp/~fujikko/pso/bb/areamap.html)

日本版DOLでは、プレイヤーの `+0x38` がワールド座標、`0x805D66B0` からの3ワードが現在フロア・エリア・地形番号です。抽出済みのGC版レーダー形状と白地図を照合し、`map-atlas.js` で地形と画像、およびゲーム内座標と画像座標の対応を設定しています。配布ページのA・B・CとGC内部の地形順は、照合した結果に沿って対応付けています。 [レーダーの地形選択](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/ui/hud/TRaderMapCore.cpp) · [フロアのリソース一覧](https://github.com/zeroz41/pso-decomp/blob/master/src/pso/map/FloorWaveEvents.cpp)

## ファイルの中身と切り分け

- `GPOJ05.json` はDMEの監視と同じプレイヤーポインタをたどり、HP・TPと能力値を含むメモリをまとめて読みます。Lv・経験値・メセタなどはステータス構造体、攻撃力の加算分は攻撃パラメータから読みます。 `theme.json` はそのプロファイルと下画面を指定し、 `index.html` が `updateData()` で受け取ったバイト列をビッグエンディアンの数値に変換します。 [プロファイル仕様](https://github.com/EmuLnk/emulnk-repo/wiki/Profile-Format) · [テーマAPI](https://github.com/EmuLnk/emulnk-repo/wiki/Theme-API)
- EmuLnk v0.5.10は起動時の同期で `hashes.json` を上書きします。テーマは `Unknown ROM variant` でも読み取りを続け、Dolphin-LNKから届く起動用DOLのハッシュが `ef763f4d6bd496e803d11b357a7b74e0` と一致したときにHPを表示します。 [EmuLnkの同期処理](https://github.com/EmuLnk/emulnk/blob/v0.5.10/app/src/main/java/com/emulnk/ui/viewmodel/MainViewModel.kt) · [Dolphin-LNKのハッシュ計算](https://github.com/EmuLnk/dolphin-lnk/blob/v2603a-lnk3/Source/Core/Core/EmuLinkServer.cpp)
- `PSOのメモリに接続できていません` が続く場合は、Dolphin-LNKの `General` で `EmuLink UDP Server` がオンか確認します。設定を変えた場合はゲームを再起動します。 `ISOを照合できません` の場合は、画面に出たハッシュを上の値と比較します。 [Dolphin-LNKの設定画面](https://github.com/EmuLnk/dolphin-lnk/blob/v2603a-lnk3/Source/Android/app/src/main/java/org/dolphinemu/dolphinemu/features/settings/ui/SettingsFragmentPresenter.kt)
- オフライン1人プレイでパイオニア2に入った状態でもHPが出なければ、下画面の `DISC`、`DOL`、`SLOTS` を確認します。`DISC` はゲームRAM内のディスク情報、`DOL` はスロット表を読む命令、`SLOTS` はスロット0と値の入った他のスロットです。このISOをPCでプレイしたときは `DISC 47504F4A38500005`、`DOL 3C8080515460103A3864F1107C63002E`、`SLOTS 0=0x80DA69A0` でした。SLOTSのアドレスは起動状況によって変わります。

### パイオニア2でHPが一瞬表示されて消える場合

EmuLnk v0.5.10は同期が完了するとHPの読み取りを停止し、ゲーム検出を再開します。表示中のテーマを選び直すと、HPの読み取りも開始されます。 [EmuLnkの同期完了処理](https://github.com/EmuLnk/emulnk/blob/v0.5.10/app/src/main/java/com/emulnk/ui/viewmodel/MainViewModel.kt#L1278-L1291)

1. パイオニア2に入ったまま、HPテーマだけを終了してEmuLnkのホームに戻ります。画面に `Syncing Repository` が残っていたら、完了して表示が消えるまで待ちます。
2. EmuLnkのプロセスを終了せず、同じ `PSO ステータス` カードから `Secondary Screen` に再度 `Launch` します。Dolphin-LNKのゲーム画面に戻り、数値が持続するか確かめます。
3. また消えた場合は、上画面でPSOを操作できるか、EmuLnkのホームにPSOのタイトルが出続けるかを確認します。Dolphin-LNKはAndroidでゲーム画面が一時停止されるとエミュレーションも一時停止します。 `プレイヤー1の参照が空です` と表示される場合は、パイオニア2での `DISC`、`DOL`、`SLOTS` を控えます。 [Dolphin-LNKの一時停止処理](https://github.com/EmuLnk/dolphin-lnk/blob/v2603a-lnk3/Source/Android/app/src/main/java/org/dolphinemu/dolphinemu/fragments/EmulationFragment.kt#L97-L114)

v0.4.0のHP・TP・ステータスはAndroid実機で確認済みです。v0.6.0では日本版DOL・抽出データと白地図を照合し、ブラウザの模擬メモリで地図、現在地、表示モードを検証しました。v0.6.0のAndroid実機での確認は未実施です。
