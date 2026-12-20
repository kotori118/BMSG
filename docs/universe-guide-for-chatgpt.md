# BMSG Universe 説明書（AI に読ませる用）

この資料は、ファンサイト「BMSG Universe」の全体を、ほかの AI（ChatGPT など）が理解して、**サイトとスプレッドシートを直せるようになる**ためのもの。
スプレッドシートの形、何をどこで管理しているか、仕組み、コードとデザインの決まり、直すときの手順をまとめる。2026-12-20 時点。

- 1〜7章：今どうなっているか（シート・GAS・サイト・JSON）
- 8〜12章：直すときの決まりと手順（デザイン・CSS・コード・シート・確かめ方）
- デザインの細かい値と部品の一覧は、リポジトリの `docs/design/universe-design-system.md` が正本。サイトを直すときは、それも一緒に読む。

---

## 0. いちばん大事なルール（必ず守る）

1. **BE:FIRST は6人**：SOTA・SHUNTO・MANATO・RYUHEI・JUNON・LEO（人ID M101〜M106）。分析・集計・表示は、この6人だけを BE:FIRST として扱う。ほかの人を BE:FIRST のメンバーとして数えない・出さない。
   - 動画の題名に、隠すと決めた名前が入っていることがある。その動画は**本数には数えるが、一覧（押すと開く所）には出さない**。題名からはその名前を消す。
2. **事実の置き場所を混ぜない**：変わらない事実は Universe DB、遊んだ結果と運営の記録は Log、毎日手で入れる活動の記録は BF_記録（下の 1 章）。
3. **データを消すときは、必ず持ち主の OK をとる**。毎月の自動バックアップがある。
4. **数字や事実は2つ以上の情報源で確かめてから入れる**。
5. 画面のデザイン：白黒（モノクロ）、共通の部品（ui-*）だけで作る、1画面に置く項目は3〜4つまで、画面に説明の文は出さない。デザインを新しく決めるとき（並べ方・見せ方を変える）は、作る前に持ち主に聞く。細かい決まりは 9・10 章。
6. 鍵（APIキー・トークン）をチャットや資料に貼らない。スプレッドシートは閲覧者としてだけ共有する。

---

## 1. 全体の地図

```
[スマホのブラウザ]
      │  画面（HTML・CSS・JavaScript）
      ▼
Cloudflare Pages（サイトの置き場。無料）
      │                      │
      │ 読み書き（JSON）     │ 記録・分析のデータ（JSON を読むだけ）
      ▼                      ▼
Google Apps Script（GAS）   Cloudflare R2（JSON の置き場）
  JSON API                    ▲
      │                      │ 毎日作り直して置く
      ▼                      │
スプレッドシート3冊 ──────► GitHub Actions（scripts/bestats）
 ・Universe DB（Core）
 ・Log
 ・BF_記録
```

| 置き場所 | 置くもの | サイトから |
| :- | :- | :- |
| **Universe DB（Core）** | 変わらない事実：アーティスト・人・所属・プロフィール・曲・CD・クレジット・歌詞と歌割り・歌唱秒数・画像 | 読む・書く（管理ページ・歌詞編集） |
| **Log** | Universe で遊んだ結果と運営の記録：ユーザー、変更履歴、ID の発行記録、カラオケ・クイズ・トレカ・ポーカー・カバーの記録。事実ではない | 読む・書く |
| **BF_記録** | BE:FIRST の毎日の活動の記録（指標・動画・TV・ライブ）。人（Muse）が毎日手で入れる | 読むだけ（記録・分析のデータ作成） |

- プログラムの正本は GitHub のリポジトリ「BMSG」。サイトの画面も GAS のコードもここにある。
- main ブランチに入れると、サイト（Cloudflare Pages）は毎回自動で更新される。GAS は `gas/` などが変わったときだけ自動で更新される（8章）。記録のデータは自動では作り直さない（毎日22時台の定期実行か、手で動かす）。

---

## 2. Universe DB（Core）のシート

タブは12枚。列の名前は日本語。**ID と日付の列は「書式なしテキスト」**（数字や日付に化けないように）。日付は `yyyy-MM-dd`。

| タブ | 列 | 中身 |
| :- | :- | :- |
| 01_アーティスト | アーティストID・名前・種別・色・表示順・状態 | グループ・ユニット・ソロ。種別は「グループ／ユニット／ソロ」。状態は「有効／アーカイブ」 |
| 02_人 | 人ID・名前・区分・色・表示順・状態 | メンバー・ソロアーティスト・ゲスト。区分は「メンバー／ソロ／ゲスト」 |
| 03_所属 | アーティストID・人ID・表示順 | 誰がどのグループ・ユニットにいるか（1人が複数に入れる） |
| 04_プロフィール項目 | 項目ID・項目名・データ型・複数値・表示グループ・比較対象・表示順・有効 | プロフィールの項目の定義。データ型は「数値／文字／日付」 |
| 05_プロフィール | 人ID・項目ID・値・表示順 | 1人1項目1行（複数値の項目は複数行） |
| 06_曲 | 曲ID・曲名・アーティストID・配信日・歌割り区分・配信形態 | 曲。歌割り区分は BE:FIRST の曲だけ「6人／ユニット／コラボ」。配信形態は CD に入っていない曲だけ書く |
| 07_CD | CD ID・CD名・形態・発売日 | CD（形態は「シングル／アルバム／デジタルリリース」など） |
| 08_収録 | 曲ID・CD ID・表題曲 | どの曲がどの CD に入っているか。表題曲は TRUE/FALSE |
| 09_クレジット | 曲ID・役割・名前・表示順 | 役割は「作詞／作曲／振付」。1人1行 |
| 10_歌唱パート | 曲ID・パート順・歌唱者ID・役割・状態・歌詞 | 歌割り。1パートの1人ごとに1行。役割は「メイン／上ハモ／下ハモ／サブ」 |
| 11_歌唱秒数 | 曲ID・人ID・歌唱秒数・センター秒数 | 曲ごとの各メンバーの秒数（分析に使う） |
| 12_画像 | 画像ID・対象ID・種類・レアリティ・DriveファイルID・主画像 | 種類「カード」＝メンバーの画像（レアリティ N/R/SR/SSR。トレカ・プロフィールに使う）、種類「ロゴ」＝グループ写真（対象ID はアーティストID）。画像そのものは Google Drive にあり、ここには Drive のファイルID だけ書く |

### ID のルール

| ID | 形 | 例 |
| :- | :- | :- |
| アーティストID | G＋番号＝グループ、U＋番号＝ユニット。ソロは人ID と同じ | G1 = BE:FIRST、G2 = MAZZEL、G3 = STARGLOW、G4 = HANA、G6 = ShowMinorSavage、U7〜U17 = BMSG のユニット（U8 = BMSG ALLSTARS、U17 = その他ユニット） |
| 人ID | M＋3桁。百の位がグループ | M101〜M106 = BE:FIRST、M2xx = MAZZEL、M3xx = STARGLOW、M4xx = HANA、M5xx = SKY-HI などソロ、**M9xx = ゲスト**（次に登録するゲストは M916） |
| 曲ID | 4桁の数字 | 1001 = Shining One |
| CD ID | CD＋3桁 | CD001 |
| 項目ID | P＋3桁 | P000 = 呼ばれ順、P001 = 本名、P002 = 誕生日 |
| 画像ID | 数字 | 4 |

- 新しい ID は GAS が発行し、Log の「共通_ID発行」に記録する（同じ番号を2回出さないため）。

### 歌唱パートの特別な歌唱者ID

- `99`：全員（ALL）
- `109`：未定（状態の列も「未定」）
- 役割の「上ハモ・下ハモ」はハモリ。分析では「サブ」は数えない。

---

## 3. Log のシート

| タブ | 中身 |
| :- | :- |
| 共通_ユーザー | サイトの利用者（3人：ももたん・みおたん・りおたん。ユーザーID U001〜U003）と推しメン |
| 共通_変更履歴 | Universe DB を変えた操作の記録（変更前・変更後の JSON、日時） |
| 共通_ID発行 | 発行した ID の記録（種類：曲・画像・ゲスト・人・アーティスト・プロフィール。状態：確定・基準・取消・予約） |
| カラオケ_room ／ カラオケ_シャッフル結果 ／ カラオケ_推しセット | カラオケの部屋（24時間で期限切れ）、誰がどのメンバーを歌うかの振り分け結果、グループごとのいつもの担当 |
| クイズ_room ／ クイズ_問題 ／ クイズ_roomの結果 ／ クイズ_得点 | クイズ |
| カード_所持 | トレカで引いた画像（ユーザーID・画像ID） |
| ポーカー_room ／ ポーカー_参加者 ／ ポーカー_投票 ／ ポーカー_ハイライト | トレカを使ったポーカー |
| カバー_企画 ／ カバー_歌割り ／ カバー_原曲の控え ／ カバー_メンバー | 「この曲を別のグループが歌ったら」の歌割りを作る遊び |

---

## 4. BF_記録のシート（毎日手で入れる）

| タブ | 列 | 中身 |
| :- | :- | :- |
| 指標_日次 | 日付・指標・値 | 毎日の数字。指標は7つ：Spotify 月間リスナー、YouTube 総再生、Spotify フォロワー、YouTube 登録者、Instagram・X・TikTok のフォロワー。「SNS 総フォロワー」は4つの合計として作る |
| 動画 | 動画ID・媒体・タイトル・公開日・分類・楽曲ID・ライブID・出演ID・YouTube動画ID | 媒体は「YouTube／TikTok」。YouTube で分類が「…Short」で終わるものはショート。TikTok の行に YouTube動画ID があれば同じ動画として1本にまとめる |
| 番組マスター | 番組ID・番組名・放送局・区分 | TV 番組の一覧 |
| 出演明細 | 出演ID・番組ID・放送日 | TV に出た回 |
| 披露曲明細 | 出演ID・披露順・楽曲ID | TV で歌った曲 |
| 番組の年別状態 | 番組ID・年・状態 | 年末特番などに毎年出たか。状態は「出演／出演なし／放送前／未定／番組なし」 |
| ツアー一覧 | ツアーID・ツアー・公演名・開始日・終了日 | ツアー |
| 公演一覧 | 公演ID・公演日・開演時刻・開場時刻・ツアーID・公演名・公演種別・会場種別・会場・地域・昼夜 | ライブ1回ずつ。公演種別が「フェス」ならフェス、それ以外は単独 |
| 公演別セトリ | 公演ID・曲順・楽曲ID・セクション・バージョン・アレンジ・披露集計対象・披露種類・メドレー組・注記 | セットリスト |
| 座席履歴 | 公演ID・席種・座席・使用日時・備考 | 個人の記録（サイトでは使わない） |

- 曲は Universe DB の **曲ID（06_曲）** で書く。1つの動画に複数の曲がある時は「1065 / 1064」のように書く。

---

## 5. GAS（Google Apps Script）がしていること

GAS は**サイトとスプレッドシートの間の窓口（JSON API）**。

- 入口は `gas/Dispatcher.gs` の `doGet`／`doPost`。操作の一覧は `gas/ApiActions.gs`（**100個**。そのうち `read: true`＝読むだけの操作が45個、書く操作が55個）。
- シートの ID を書く場所は**2つ**：GAS は `gas/pj/Config.gs` の `UNIVERSE_CONFIG`、記録のデータ作り（GitHub Actions）は `scripts/bestats/config.mjs` の `SOURCES`。シートを作り直して ID が変わったら、**両方**を直す。タブ名は `Config.gs` だけ。
- 主な仕事：
  - 読む：歌詞の一覧と本文、プロフィール、検索、トレカ、カバーの作品など
  - 書く：管理ページ（曲・メンバー・グループ・画像の登録や変更）、歌詞・歌割りの編集、ゲームの記録
  - 書いた操作は Log の「共通_変更履歴」に残す
  - 毎月2日に3冊のバックアップを Google Drive にコピーする（`gas/pj/BackupApi.gs`。同じ月には2回作らない）
  - 毎日22時台に、GitHub に「記録のデータを作り直して」と頼む（`gas/pj/BeStatsDailyTrigger.gs`）
- **読みかえの層（`gas/pj/SchemaLayer.gs`）**：コードの中では昔の英語の表の名前と列（06_Songs、02_Members、SongID、Singer など）で読み書きしている。シートとの間でこの層が日本語の新しい形へ読みかえる。
  - 書き込みはまとめて書く（1回の「保存」で、変わったタブだけを書く）。
  - 1回の保存で複数のタブを書くとき：書く前に全部のタブを読み直し、どれか1つでも誰かが手で直していたら、**どのタブも書かずに**やめる。2つ目からのタブは、書く直前にもう一度確かめる。
  - 書くのは**変わった行だけ**（行を足した・消したときは、最初の変わり目から最後まで）。変わっていない行には触らない。
  - 書くときは、続いている行のまとまりごとに書き、すぐ読み直して「書けた」と確かめる。どの行を書こうとしたか・書けたと確かめたかを覚えておく。
  - 書いている途中で失敗したら、それまでに書いたタブを元に戻してからエラーを返す。元に戻すときは、**行番号ではなく、編集で変わらない ID のまとまりで照合する**（`SchemaLayer.gs` の `UNIVERSE_CORE_ROW_KEYS_`。06_曲は曲ID、02_人は人ID など。1つの ID に何行もあって、編集で歌唱者ID・名前・値が変わる 05_プロフィール（人ID・項目ID）・08_収録・09_クレジット・10_歌唱パート（曲ID）は、そのまとまりごと）。行の足し・消しで番号がずれても取り違えない。
    - **未着手**のまとまり（まだ書こうとしていない）：触らない。今の値がたまたま予定の値と同じでも戻さない
    - **書けたと確かめた**まとまり：今も自分が書いたとおりなら、読んだときの行へ戻す（自分が足した行は消し、消した行は元の並びの位置へ戻す）
    - **書けたか分からない**まとまり（書いている最中に失敗した）：今の値が読んだときのままなら何もしない。違えば上書きせず、エラーに「○○ の 曲ID=1005（書けたか分からないので、そのままにしました。今の値を確かめてください）」と出す
    - そのあいだにほかの人が直したまとまり（照合する列の値が変わった場合も）：**無理に戻さず、元の行を足し直さない**。エラーに「○○ の 曲ID=1001（ほかで直されていたので、そのままにしました）」のように表と ID が出る
    - 末尾の消去が中断したときだけ、移動確認済みの同一内容の余分な行を整理する。移動した ID の重複や欠落は表と ID を知らせる。内容が異なる行は残す。元に戻している間にも表が直されたときは、その表は戻さずに知らせる
    - 元に戻す書き込み自体が失敗したときも、表の名前がエラーに出る
  - Google のシートには、複数のタブをまとめて取り消せる形で書くしくみがない。そのため、確かめてから書くまでのほんの短い間に手で直された行は、こちらの値になることがある（変更履歴で分かる）。
  - 失敗した操作は画面に失敗として返し（成功とは出さない）、サーバーに保存した読み取りも捨てる。
  - ただし、1つの操作の中で何回か保存する操作（曲の登録で ID を出してから書く、画像を Drive に置いてから表に書く など）は、前の回の保存はもう書かれている。こうした操作は、失敗したときに自分で元に戻す処理（catch の中の後片づけ）を持っている。**「失敗したら全部なかったことになる」とは限らない**。
  - Log（変更履歴・ゲームの記録・ID 発行）は、その場で1行ずつ足す。元に戻す対象ではない。
  - 失敗のあとに表がおかしいとき（エラーに「元に戻せなかったところ」が出たとき）：①直す間は `WRITE_FREEZE` で書き込みを止める ②エラーに出た表と行を、共通_変更履歴（何をいつ書いたか）と毎月のバックアップ（Drive）の同じタブと比べる ③その行だけを手で直す（ほかの人の直しを消さないように、表ごと写さない） ④書き込み停止を外す。
- 速くするしくみ：読んだシートの中身はサーバーに10分保存する。シートを手で直すと、最長10分でサイトに出る。
- 書き込み停止のスイッチ：`Config.gs` の `WRITE_FREEZE` を true にすると、サイトからの保存を全部断る（シートを整理する時だけ使う）。
- **公開のしかた**：`gas/appsscript.json` で「デプロイした人として動く（USER_DEPLOYING）」「だれでも呼べる（ANYONE_ANONYMOUS）」にしている。つまり URL を知っていればだれでも API を呼べ、シートへは持ち主の権限で書く。
  - 鍵（ログイン）はない。ユーザー（U001〜U003）は画面で選ぶだけで、本人かどうかは確かめていない。各操作は「正しいユーザーID か」を確かめるだけ。
  - 管理ページの操作（曲・メンバー・画像の登録や変更）も同じ。サーバー側で「管理する人か」を確かめるしくみは、まだない（持ち主が確認中）。
  - 新しく書く操作を足すときは、だれが呼んでも困らない作りにする（消す・まとめて変える操作は特に注意し、足す前に持ち主に聞く）。

### GAS のファイル一覧（45ファイル）

GAS は `gas/` の中身がそのまま1つのプロジェクトになる（GitHub の main に入ると自動で上書きされるので、GAS の画面で直接直さない）。`pj/` は画面から呼ばれる操作、`db/` は Universe DB に書く下請け（昔は別のプロジェクトだったものを取り込んだ）。

| ファイル | していること |
| :- | :- |
| `appsscript.json` | GAS の設定（誰として動くか・誰でも呼べる公開設定） |
| `Dispatcher.gs` | API の入口（doGet／doPost）。操作を探して呼び、JSON で返す。書き込み停止、保存の捨て方（Log だけに書く操作の一覧）もここ |
| `ApiActions.gs` | 画面から呼べる操作の一覧（100個）。ここに無い操作は呼べない |
| `DbBridge.gs` | `pj/` から `db/` の書き込み関数を名前で呼ぶための橋 |
| **pj/** | |
| `pj/Config.gs` | シートの ID・タブ名・グループの ID・書き込み停止など、全体の設定（ここだけに書く） |
| `pj/SchemaLayer.gs` | 読みかえの層。コードの英語の表 ⇔ シートの日本語の新しい形 |
| `pj/CoreRepository.gs` | Universe DB を読む（10分の保存つき） |
| `pj/LogRepository.gs` | Log を読む・書くための道具 |
| `pj/CacheInvalidation.gs` | 管理の書き込みのあと、どの保存を捨てるか |
| `pj/IdRegistry.gs` | 画像の ID を出す（Log の 共通_ID発行 に記録） |
| `pj/LyricsApi.gs` | 歌詞：一覧（軽い）と本文、歌唱者の選択肢、歌詞・歌割りの保存 |
| `pj/KaraokeApi.gs` | カラオケ：部屋を作る・入る・出る、振り分けの保存、履歴 |
| `pj/KaraokeFavoriteApi.gs` | カラオケの推しセット（グループごとのいつもの担当） |
| `pj/ProfileApi.gs` | プロフィールを読む（読むだけ） |
| `pj/SearchApi.gs` | サイト全体の検索（読むだけ） |
| `pj/CrossLinksApi.gs` | 画面をまたぐつながり（プロフィール・歌詞・記録・トレカの相互リンク） |
| `pj/UserStateApi.gs` | HOME：今日の曲、ラッキーメンバー、誕生日（日付で決まる選び方） |
| `pj/UserPreferencesApi.gs` | 設定：推しメンの保存 |
| `pj/CardApi.gs` | トレカ：引く、持っているカード、リセット |
| `pj/PokerApi.gs` | ポーカー：部屋・参加・手札の交換・確定・投票・ハイライト |
| `pj/QuizApi.gs` | クイズ：作る・参加・結果の送信・得点表 |
| `pj/QuizRepository.gs` | クイズの記録を読む道具 |
| `pj/QuizLyricsGenerator.gs` | 歌詞やメンバーからクイズの問題を作る |
| `pj/CoverApi.gs` | カバーメーカー：作品の作成・保存・共有・削除 |
| `pj/PerformanceTimerApi.gs` | 歌唱・ダンス秒数計測（設定のツール） |
| `pj/ManagementPageApi.gs` | 管理ページの入口（準備ができているかを読む） |
| `pj/CatalogManagementApi.gs` | 管理：グループ・メンバー・ユニットの所属・プロフィール項目の登録や変更、点検 |
| `pj/SongLyricsManagementApi.gs` | 管理：曲の登録・編集、歌詞の取り込み、BE:FIRST のリリース（書き込みは db/ に任せる） |
| `pj/ImageManagementApi.gs` | 管理：メンバー画像とグループ写真の登録・変更 |
| `pj/ProfileManagementApi.gs` | 管理：プロフィールの値の編集 |
| `pj/ManagementOperationsApi.gs` | 管理：変更履歴を見る、元に戻すなどの保守の操作 |
| `pj/BackupApi.gs` | 毎月のバックアップ（3冊を Drive にコピー） |
| `pj/BeStatsDailyTrigger.gs` | 毎日22時台に、GitHub に記録のデータの作り直しを頼む |
| **db/** | |
| `db/Code.gs` | 書き込みの共通の道具：鍵、シートを開く・読む、列の確認、番号の発行（共通_ID発行） |
| `db/UniverseService.gs` | 曲・歌詞・ゲストを書く本体（確かめる・番号を出す・失敗したら戻す・変更履歴） |
| `db/Lyrics.gs` | 貼り付けた歌詞の文を、パートと歌唱者に分けて読む |
| `db/CatalogManagement.gs` | グループ・メンバーの登録や変更を書く本体と、変更履歴 |
| `db/CatalogMemberMaintenance.gs` | メンバーの並び替え・削除などの保守 |
| `db/CatalogUnitMembership.gs` | ユニットの所属（03_所属）を書く |
| `db/CatalogMaintenance.gs` | 管理の保守の共通部分：鍵、同時に直されたかの確認、元に戻す、変更履歴を読む |
| `db/CatalogDbAudit.gs` | データの点検（読むだけ） |
| `db/ProfileFieldManagement.gs` | プロフィールの項目（04_プロフィール項目）の追加・表示の切り替え |
| `db/Profiles.gs` | プロフィールの読み書きの下請け |
| `db/ReleaseMaintenance.gs` | BE:FIRST のリリース（CD）の登録・変更。CD名を変えると曲側もそろえる |
| `db/MetricsTransfers.gs` | 新しい曲を登録したとき、歌唱秒数の表に1行足す |

- 多くのファイルの先頭に「Originally imported from kotori118/BMSG-DB / BMSG-PJ（2026-11-21）」という注記がある。これは取り込んだときの記録で、**今の正本は GitHub の BMSG リポジトリ**。

### API の形（JSON）

- 読む：`GET <API の URL>?action=操作の名前&args=[引数のJSON配列]`
- 書く：`POST <API の URL>`、本文 `{"action":"操作の名前","args":[...]}`。`Content-Type: text/plain` で送る（`application/json` だとブラウザの事前確認に GAS が答えられず失敗する）。
- 返事：成功 `{"ok":true,"data":...}`、失敗 `{"ok":false,"error":{"code":"...","message":"..."}}`

---

## 6. サイトのプログラム

| 場所 | 中身 |
| :- | :- |
| `web/partials/*.html` | **画面の正本**。画面ごとの部品（HTML・CSS・JavaScript）。例：Home.html、LyricsView.html、KaraokeScripts.html、BeStats*.html（記録）、Overview*.html（総合分析）、Management*.html（管理ページ） |
| `web/src/index.template.html` | 部品を並べる台紙 |
| `web/index.html` | 組み立てたもの（`node scripts/build-web.mjs` で作る。手で直さない） |
| `web/js/gas-shim.js` | 画面から GAS を呼ぶ道具。読んだ結果を端末に24時間保存して、裏で新しくする |
| `web/js/vendor/` | グラフの部品（Chart.js） |
| `web/config.js` | GAS の API の URL と、記録のデータ（R2）の URL |
| `web/partials/UniverseTokens.html`・`UniverseTheme.html`・`Styles.html` | デザインの正本（色・文字・ボタン）。画面ごとの CSS は並べ方だけ |
| `docs/design/universe-design-system.md` | デザインの決まり |

### 画面の構成

- **HOME**：今日の曲、今日のラッキーメンバー、今日は何の日
- **DATA**：プロフィール、歌詞（LYRICS）とカラオケ、記録、総合分析
- **LAB**：クイズ、トレカ、ポーカー、カバーメーカー
- 左のメニューと設定：ユーザー選択、推しメン、歌詞編集の ON/OFF、歌唱・ダンス秒数計測、カラオケの推しセット、管理ページ
- **管理ページ**：楽曲・歌詞、メンバー・プロフィール、グループ・ユニット、画像、データ点検・保守（点検・変更履歴・バックアップ）

---

## 7. 記録・総合分析のデータ（BE:STATS）

- GitHub Actions の「BE:STATS data」が `scripts/bestats/build.mjs` を動かす。BF_記録と Universe DB を読み、JSON を作って Cloudflare R2 に置く。
- サイトの「記録」「総合分析」は R2 の JSON だけを読む（GAS は使わない）。
- **置き方（途中で止まっても混ざらない）**：R2 の中に置き場所を2つ（`a/` と `b/`）持ち、交互に使う。今の manifest.json が指していないほう（画面が読んでいないほう）に JSON を全部置き、1つずつ読み直して置いたとおりか確かめてから、**最後に** manifest.json を置きかえる（`dir` に置き場所が入る）。画面は manifest の `dir` の中を読むので、途中で止まっても前回のそろったデータが出る。（`dir` が無い manifest は、前のしくみで一番上に置いた JSON を読む。一番上の JSON は消さない。）
- **配信を止める条件**（どれかなら何も切り替えず、今のデータのまま。`scripts/bestats/lib/publish.mjs`）：
  - 今の manifest.json につながらない・HTTP のエラー（404 以外）・JSON でない・形がおかしい（`version`・`generatedAt`・`dataEnd`（年-月-日）・8つのファイルの件数・`dir`（a か b）のどれかがない・おかしい）
  - 今の manifest.json が R2 に無い（HTTP 404）。最初の1回だけ、Actions の「Run workflow」で `allow_no_previous` を入れれば通す（中では `BESTATS_ALLOW_NO_PREVIOUS=1`）。404 以外の失敗は、これを入れても通さない
  - これから置く manifest の形がおかしい・件数が前回の半分未満のファイルがある（前回10件以上のもの）・`dataEnd` が前回より前・今の置き場所に上書きしようとしている
  - 置いたファイルを読み直して、置いた中身と違う・読めない
  - BF_記録の形が合わない（下）
- **失敗したとき**：Actions のログで理由を見る。データ（シート）がおかしければシートを直して動かし直す。件数が本当に減ったのなら、理由を確かめてから持ち主の OK をとって直す。置き場所が途中までのときは、もう一度動かせば同じ置き場所に置き直してから切り替わる。manifest を置いたあとの読み直しだけが失敗したときは、データはそろっているので、もう一度動かす。
- **a／b のしくみへ移すときの順番**：画面（manifest の `dir` を読む）を先に本番に出し、そのあとで新しい配信を動かす。main に入れると画面はすぐ出て、配信は毎日の実行か手動のときだけ動くので、デプロイすればこの順になる。新しい配信の最初の1回は `a/` に置き、そのあと b・a… と交互になる。前のしくみの一番上の JSON は、古い画面（端末に残った古い版）のために残しておく。
- 毎日22時台に GAS が頼んで作り直す（`gas/pj/BeStatsDailyTrigger.gs` が `dry_run=false` で頼む）。
- 手で動かすときは Actions の「BE:STATS data」→「Run workflow」。**`dry_run` は最初からオン**（作って確かめるだけで、R2 には置かない）。本当に置くときはオフにする。
- 置いたあとの確かめ：`（R2 の URL）/manifest.json` を開き、`generatedAt`（作った日時）・`dataEnd`（最後の日）・`dir`・各ファイルの `rows`（件数）が前回から見ておかしくないかを見る。
- **BF_記録は今の形だけを読む**（旧の short・TikTok・マトリクスのタブや、旧の公演一覧の形は読まない）。次のどれかなら配信を止める（`lib/sources.mjs` の `KIROKU_TABS`・`KIROKU_COLUMNS`・`MEDIA`・`SHOW_KINDS`）：
  - タブがない：指標_日次・出演明細・披露曲明細・番組マスター・ツアー一覧・公演別セトリ・動画・番組の年別状態・公演一覧
  - 列がない：動画（動画ID・媒体・タイトル・公開日・分類・楽曲ID・ライブID・出演ID・YouTube動画ID）、番組の年別状態（番組ID・年・状態）、公演一覧（公演ID・公演日・ツアーID・公演名・公演種別・会場・地域・昼夜）
  - 決まった値でない：媒体（YouTube・TikTok）、状態（出演・出演なし・放送前・未定・番組なし）、公演種別（ツアー・特別公演・ファンミーティング・フェス）
- **BF_記録のタブ・列の名前や、決まった値を変える・足すときは、先に Universe 側（`lib/sources.mjs` とテスト）を直してから、シートを変える**。逆の順にすると、その日から配信が止まる（今のデータはそのまま残る）。
- **歌詞の本文は配信しない**（言葉の回数などの数だけ）。

### JSON のファイル

| ファイル | 中身（形） |
| :- | :- |
| manifest.json | `{version, generatedAt, dataEnd, dir, files:{ファイル名:{rows}}}` 作った日時・置き場所（a／b）・各ファイルの件数。R2 の一番上に置く |
| metrics.json | `{metrics:[{id,name,media,unit}], daily:[{date, 指標ID:値, ...}]}` 毎日の数字 |
| youtube.json | `{videos:[{videoId, date, title, type, genre, songId, songIds, tiktokId, url, platforms, members, hidden}], members}` 動画。type は普通の動画・ショートなど、platforms は tiktok／youtube、hidden は一覧に出さない動画 |
| tv.json | `{programs:[{programId,name,station,category}], appearances:[{appearanceId,programId,date,songs}], matrix:[{programId,years}]}` TV 出演 |
| live.json | `{tours:[...], shows:[{eventId,date,tourId,title,venue,region,slot,setlist}], fes:[...]}` 単独公演とフェス |
| songs.json | `{songs:[{SongID,Title,ArtistID,ReleaseDate,Form,CDTitle,IsTitleTrack}]}` 曲 |
| events.json | `{events:[{date,kind,name}]}` 出来事（リリース・年末と夏の特番の期間など） |
| anniversaries.json | `{items:[{from,kind,label}]}` 今日は何の日（リリース・MV公開・TV初披露・ライブ初披露の日） |
| parts.json | `{members, themes, songs:[{SongID, analysis, sing, center, lines, harmony, lyricists, composers, choreographers, phrases}]}` 歌割りの分析用 |

### 分析の決まり

- 歌割りの分析（割合・均等度・受け渡し・歌い出し・言葉）に入れるのは、**歌割り区分が「6人」の BE:FIRST の曲だけ**。ユニット・コラボの曲は表示だけで、分析に入れない。区分が空の曲は「6人」として扱う。
- 均等度：100 は6人が同じ割合。80以上をバランス型、60以上を特化型、それより下を超特化型と呼ぶ。
- TV・ライブ・動画の活動の集計には、歌割り区分に関係なく全部の曲を入れる。
- 6人以外の歌唱者（ゲスト）は表示だけして、分析に入れない。
- 「並べるだけで、原因（関係）は書かない」。数字の理由をサイトが言い切らない。
- 年末（11/10〜1/5）・夏（7/20〜8/31）の特番は、出来事では1つの期間にまとめる。

---

## 8. 直すときの流れ

1. **何を直すか決める**：画面だけか、GAS（データの読み書き）もか、シートの形もか。
2. **作業はブランチ `redesign` で**。main には直接入れない。
3. **画面を直す**：`web/partials/` の部品を直す → `node scripts/build-web.mjs` で `web/index.html` を組み立てる（`web/index.html` は手で直さない）。
4. **確かめる**（12章）：`npm test` が「# fail 0」、`npm run test:screens` が「問題 0 件」。見た目の変更は、スマホの幅（390px）で画面を撮って確かめる。
5. **本番に出す（デプロイ）のは、持ち主が「デプロイ」と言ったときだけ**。`redesign` を main に入れると、
   - サイト：main に入るたびに、Cloudflare Pages が `web/` をそのまま配信する（ビルドなし）
   - GAS：`gas/**`・`tests/gas-sources.test.mjs`・`tests/fixtures/gas-import-report.json`・`package.json`・`package-lock.json`・`.github/workflows/deploy.yml` のどれかが変わったときだけ、GitHub Actions（deploy.yml）がテストのあと GAS に送って公開する。手で動かすこともできる
   - 記録のデータ：main に入れても自動では作り直さない。scripts/bestats を変えたときは、Actions の「BE:STATS data」を手で動かす（毎日22時台の定期実行でも作り直される）
6. コミットのメッセージは日本語で、何をなぜ変えたかを短く書く。

## 9. デザインの決まり（画面を直すとき）

### 9.1 色
- 白・灰・黒だけ。色は直接書かない（`#fff` や `rgba()` は書かない）。全部 `UniverseTokens.html` の変数（`--ui-bg`・`--ui-panel`・`--ui-line`・`--ui-text`・`--ui-text-sub`・`--ui-danger` など）を使う。
- 画面の地は2種類だけ：黒基調（`v2`）と白基調（`v2-light`：歌詞・カラオケ）。部品は同じで、変数の値だけが変わる。
- メンバーカラーは、線・点・帯・名前の文字だけに使う。部品には `--accent`、文字は `ui-member-text` に `--member-color` で渡す。
- 赤（`--ui-danger`）は削除・不正解・残りわずかだけ。

### 9.2 文字（フォント）
- 読み込むフォントは4つだけ：**Inter**（英字の見出し・数字）、**Noto Sans JP**（日本語）、Manrope と Zen Kaku Gothic New（日本語の予備）。ほかのフォントは足さない（足すと表示が遅くなる）。
- 書体は変数で指定する：`--ui-font`（本文）、`--ui-font-display`（英字の大見出し）、`--ui-font-num`（数字）。

### 9.3 文字の大きさ（この6段階だけ）
| 変数 | 大きさ | 使い道 |
| :- | :- | :- |
| `--ui-fs-display` | 56〜96px（画面幅に合わせる） | HOME・DATA・LAB の大見出し（部品 `ui-display`） |
| `--ui-fs-title` | 22px | 曲名などの主役。ほかの画面の画面名は `ui-title` |
| `--ui-fs-heading` | 17px | タイル・行の名前（`ui-heading`） |
| `--ui-fs-body` | 15px | 本文・ボタンの文字 |
| `--ui-fs-body-sm` | 13px | 補足 |
| `--ui-fs-label` | 11px | 小さな英字のラベル（大文字・字間 .2em） |

- 字間も変数だけ（`--ui-ls-display`・`--ui-ls-heading`・`--ui-ls-body`・`--ui-ls-label`・`--ui-ls-button`）。
- 同じ役割の見出しは同じ部品にする。例：HOME・DATA・LAB は入口の画面なので、3つとも `<h1 class="category-title"><span class="ui-display">…</span></h1>`。LYRICS・PROFILE などの中の画面は `ui-title`。
- 英字は大見出しと小ラベルだけ。画面の名前・見出し・ボタンは日本語。「LOADING」「ERROR」「RETRY」は使わない。

### 9.4 形・ボタン
- 角丸は 6px だけ。間隔は 4・8・12・16・20・24・32px のどれか。画面の左右の余白は 16px。
- ボタンは高さ 48px（小さいボタンは `ui-btn-compact` の 40px）。種類は 枠（`ui-btn`）・塗り（`ui-btn-solid`）・削除（`ui-btn-danger`）。
- 戻るボタンは `ui-back`（矢印と BACK）の1種類だけ。1画面に1つ。
- 写真は枠いっぱいに出す。写真がないときは何も出さない（頭文字などを代わりに出さない）。

### 9.5 読み込み中（スケルトン）
- 中身の形が分かるとき（一覧・カード・見出し・写真）は **スケルトン**：本物と同じ部品に `ui-skeleton` をつけて、同じ形・同じ本数の帯を出す。
  - 番号つきの行は `renderUniverseIndexSkeleton(本数)`、行の一覧は `renderUniverseRowsSkeleton(本数)`、カードの並びは `renderUniverseCardsSkeleton(枚数)`。
- 形が分からない短い待ち（保存中など）だけ `renderUniverseLoading('保存中…')`（くるくると日本語の文）。
- 文字だけの「読み込み中」は出さない。
- 読み込みに失敗したときは `renderUniverseRecoveryState(文, もう一度の処理)`。画面ごとに作らない。

### 9.6 画面の中身
- 1画面に置く項目は3〜4つまで。超えるときはタブや切り替えで分ける。
- 画面に説明の文を出さない（使い方の説明、注意書きなど）。
- 数字や分析は「並べるだけ」。原因や関係を言い切る文は書かない。

## 10. CSS の決まり（npm test が毎回検査する）

| ファイル | 書くもの | 書かないもの |
| :- | :- | :- |
| `UniverseTokens.html` | 値（色・書体・文字の大きさ・角丸・高さ） | 部品 |
| `Styles.html` | 画面の枠（上のバー・下のメニュー・左のメニュー・検索・設定・通知） | 画面ごとのもの |
| `UniverseTheme.html` | 部品（`ui-*`。ボタン・入力欄・見出し・面・一覧・タブ・窓・スケルトンなど） | 画面の名前のついたクラス |
| 画面ごとの CSS（`KaraokeStyles.html` など） | **並べ方だけ**：display・grid・flex・gap・幅・高さ・余白・位置・重なり・動き | 色・背景・枠線・角丸・文字（書体・大きさ・太さ・字間）・影 |
| `<style data-content>` | 中身の見た目（トレカ・ポーカーの絵柄、レア度の色、ソングガチャの演出）。Card・Poker・Cover・SongGacha だけ | ボタン・入力欄 |

- **上書き禁止**：同じセレクタの同じ性質を二度書かない。直すときは元の行を直す（画面幅の `@media` の中だけは例外）。
- **`!important` は使わない**（例外は `Styles.html` の `[hidden]` と、動きを減らす設定の2か所だけ）。部品より強くしたいときは `.ui-btn.karaoke-start` のように部品のクラスと重ねる。
- 画面の HTML には部品の名前をつける：`class="ui-btn ui-btn-solid karaoke-start"`。`karaoke-start` は位置・幅だけに使う。
- 見た目が足りないときは、画面の CSS ではなく `UniverseTheme.html` に部品として足し、`docs/design/universe-design-system.md` の部品の一覧（16章）にも書く。
- 隠すときは HTML の `hidden` 属性を使う（CSS で `display:none` を足さない）。
- 動き（animation）は `@media (prefers-reduced-motion: no-preference)` の中に書く。
- **ボタンを動かすときに `transform` を使わない**：ボタンは押すと `transform: scale(.985)` で少し縮む決まりなので、`transform: translateX(-50%)` などで位置を決めると、押した瞬間に位置がずれて押せなくなる。真ん中に置くのは `left:0; right:0; margin:0 auto; width:fit-content`、少し動かすのは `translate`（別の性質）を使う。
- 検査を手元で見る：`node scripts/css-rules.mjs`。

## 11. コードの決まり

### 11.1 画面（web/partials）
- 関数は全部の部品で1つの名前空間を使う。同じ名前の関数を2つ作らない（画面ごとの頭文字をつける：`lyx`・`karaoke`・`bs`・`slm` など）。
- GAS は `google.script.run.withSuccessHandler(…).withFailureHandler(…).操作の名前(引数)` で呼ぶ（`gas-shim.js` が JSON API に変える）。
- 画面に出す文字は必ず変換する（`escapeHtml`・`escapeLyrics` など）。データの文字をそのまま `innerHTML` に入れない。
- 端末に保存するのは `universeStoreGet_`／`universeStoreSet_` を使う（保存が使えない端末でも止まらないように）。`localStorage` を直接使わない。
- グループの判定は名前でなく ID で：画面は `isUniverseBeFirst()`・`isUniverseAllstars()`・`isUniverseUnitGroup()`（`AppHelpers.html`）。ID を画面のあちこちに書かない。
- 選ぶ画面（歌詞・トレカ・カバー・クイズ）に出すのは G のグループと BMSG ALLSTARS。ユニットの曲は ALLSTARS の中に入れる。
- 同じメンバーを並べるときは番号順（人ID 順）。

### 11.2 GAS（gas/）
- 新しい操作を足すとき：
  1. `gas/pj/` に関数を書く
  2. `gas/ApiActions.gs` に `{ fn: 関数, read: true/false }` で足す（読むだけなら read: true）
  3. Log だけに書く操作（ゲームの記録など）は、`gas/Dispatcher.gs` の `UNIVERSE_LOG_ONLY_ACTIONS_` にも足す（足さないと、書くたびに Universe DB の保存がまとめて捨てられて遅くなる）
  4. 返す中身の形を変えたら、`web/js/gas-shim.js` の `CACHE_VERSION` を1つ上げる
- シートのタブ名・ID は `gas/pj/Config.gs` の `UNIVERSE_CONFIG` に書く（シートの ID は `scripts/bestats/config.mjs` の `SOURCES` にもある。変えるときは両方）。コードの中では昔の英語の名前（`06_Songs`、`SongID` など）で読み書きし、`SchemaLayer.gs` が日本語のシートへ読みかえる。
- 読む：Core は `readCoreSheetObjects_(UNIVERSE_CONFIG.SHEETS.名前)`（保存つき）。Log は `getLogSheet_(名前)` と `readSheetObjects_(sheet)`。
- 新しい ID は決まった仕組みで出す（どれも Log の 共通_ID発行 に残る。自分で最大値＋1 を計算しない）：画像は `pj/IdRegistry.gs` の `reserveUniverseId_()`、曲・ゲスト・人・グループなどは `db/` の書き込み（`db/Code.gs` の番号の発行）。
- Universe DB を変えたら、変更履歴（共通_変更履歴）に残す（管理の操作は `catalogAudit_` など既存の書き方に合わせる）。
- 同時に書かれても壊れないよう、書く操作は鍵（LockService）の中で行う（既存の `with…Lock_` に合わせる）。
- ユーザーID（U001〜U003）を受け取る操作は、最初に正しいユーザーか確かめる。

### 11.3 記録のデータ（scripts/bestats）
- シートの読み方は `scripts/bestats/lib/sources.mjs`、JSON の作り方は `lib/transform.mjs`、設定（指標・隠す名前・言葉のテーマ）は `config.mjs`。
- JSON の形を変えたら、画面側（`BeStats*.html`・`Overview*.html`）とテスト（`tests/bestats-build.test.mjs`）も直す。

## 12. シートを直すときの決まり

### 12.1 手で値を入れる・直すとき
- ID・日付の列は「書式なしテキスト」のまま。日付は `2026-12-20` の形（`2026/12/20` にしない）。
- ID は決まった形（2章）で、番号を飛ばさず続ける。同じ ID を2回使わない。サイトの管理ページから登録すると、GAS が正しく ID を出すので、できるだけ管理ページを使う。
- 曲は必ず曲ID（06_曲）で書く。曲名で書かない。
- 行の途中に空の行を入れない。
- 状態を消すときは行を消さずに「アーカイブ」にする（ほかの表から参照されているため）。
- 手で直すと、最長10分でサイトに出る（すぐ出したいときは、管理ページで何か保存すると保存がまとめて作り直される）。
- 2つ以上の情報源で確かめてから入れる。

### 12.2 シートの形（タブ・列）を変えるとき
1. 持ち主の OK をとる。
2. サイトの書き込みを止める：`gas/pj/Config.gs` の `WRITE_FREEZE: true` にしてデプロイ。
3. コードを合わせる：
   - Core・Log：`gas/pj/SchemaLayer.gs`（タブ名・列名・読みかえ）
   - 記録のデータ：`scripts/bestats/lib/sources.mjs`・`core-tables.mjs`
   - テスト：`tests/schema-layer.test.mjs`・`tests/bestats-sources.test.mjs` と、お手本のデータ `tests/fixtures/schema-books.mjs`
4. 新しいタブを作って値を写し、古いタブは消さずに名前を変えて残す。
5. コードを出して、書き込み停止を外す（`WRITE_FREEZE: false`）。画面がいつもどおり出るか確かめる。
6. しばらく問題がなければ、持ち主の OK をとって古いタブを消す。
- 列は名前で探しているので、列の並びを入れかえても動く。列の名前を変えるときは、必ずコードも直す。
- Universe DB（Core）と Log のタブは「全部そろっていれば新しい形、1つもなければ旧の形」で判定する。一部だけ作るとサイトが止まる（切り替えの途中とみなす。`SchemaLayer.gs`）。
- BF_記録は、今の形だけを読む（旧の形への切り替えはしない）。タブ・列・決まった値が合わなければ配信を止める（7章）。BF_記録の列や値を変えるときは、**先に Universe 側を直す**。

### 12.3 確かめ方（テスト）
```sh
node scripts/build-web.mjs   # 画面を組み立てる（画面を直したら必ず）
npm test                     # GAS・画面・CSS の決まり・シートの読みかえ・記録のデータ。「# fail 0」なら合格
npm run test:screens         # 全画面を開いて、エラーがないか。「問題 0 件」なら合格
```
- `test:screens` には Chromium と Playwright が要る（package.json には入っていない。入っている場所を `PLAYWRIGHT_MODULE` で指定できる）。
- テストで確かめられる範囲：GAS はにせものの Google（`tests/helpers/fake-gas.mjs`）の上で動かす。全画面テストは、API が空の返事を返すにせもの、記録・総合分析は `web/bestats-sample/` の見本を読み、外への通信はしない。**本番のシート・GAS・R2 につながるかは確かめていない**。本番はデプロイのあとに画面を開いて確かめる。
- 日付をあつかうテストは、日本時間（`TZ=Asia/Tokyo npm test`）と UTC の両方で通ること。
- テストを消したり、通らないテストを飛ばしたりしない。テストが落ちたら、直すのはコードのほう（テストの決まりが古くなったときだけテストを直し、理由を書く）。

## 13. 運用の決まり（まとめ）

- 画面を直したら `node scripts/build-web.mjs` → `npm test` → `npm run test:screens` で確かめてから入れる。
- 本番に出す（デプロイ）のは、持ち主が「デプロイ」と言ったときだけ。
- GAS が返す中身の形を変えたら、`web/js/gas-shim.js` の `CACHE_VERSION` を1つ上げる（上げないと、端末に残った古い結果が最大24時間使われる）。
- シートの形を変えるときは、先にサイトの書き込みを止め、コード（SchemaLayer.gs と scripts/bestats）を合わせてから切り替える。
- 古いバックアップは自動では消さない（消すときは持ち主の OK をとる）。
- 毎月のバックアップ（`gas/pj/BackupApi.gs`）は3冊（Core DB・Log DB・BF_記録）を1冊ずつコピーする。その月の分がもうある冊はとばす。どれかが失敗すると、作れた冊と失敗した冊をエラーに書いて返すので、もう一度動かせば失敗した冊だけ作られる。
- バックアップから戻すとき：①`WRITE_FREEZE` で書き込みを止める ②バックアップの同じタブと今のタブを比べ、変更履歴（共通_変更履歴）でそのあとの変更を確かめる ③直したいところだけを今のシートへ写す（ファイルごと差しかえると、シートの ID が変わってしまう） ④書き込み停止を外す。
- シートの ID は2か所（`gas/pj/Config.gs` と `scripts/bestats/config.mjs`）。変えるときは両方。
- 失敗したときの戻し方：サイトの保存 → 5章（変更履歴・毎月のバックアップ・WRITE_FREEZE）。記録のデータ → 7章（置き場所 a／b と manifest、`BESTATS_ALLOW_NO_PREVIOUS`）。
- 有料のプランは使わない（Cloudflare・GAS・GitHub とも無料の範囲）。
