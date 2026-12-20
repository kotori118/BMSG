# BMSG

BMSG Universe の移行先リポジトリ。フロントを Cloudflare Pages、データ API を Google Apps Script（JSON API）で動かす。

- 移行仕様書：https://docs.google.com/document/d/1gZl984HQkgk6r5XnxlxwjKedccoFV7lb_CcDMKFsGjc/edit
- Universe の仕様正本：https://docs.google.com/document/d/1pgttqIlZ8pZtBNBpKt90U_nr4ZVZyeCtJyYvBhu8QFk/edit
- 移行元：kotori118/BMSG-PJ、kotori118/BMSG-DB（main）。元のリポジトリ・スプレッドシートは変更しない。

## 構成

| パス | 内容 |
| :- | :- |
| `gas/` | Apps Script プロジェクト（clasp の rootDir）。ここにあるものだけが GAS に push される |
| `gas/Dispatcher.gs` | `doGet`／`doPost`。JSON API の入口（手で管理） |
| `gas/appsscript.json` | マニフェスト：`executeAs=USER_DEPLOYING`、`access=ANYONE_ANONYMOUS`（手で管理） |
| `gas/ApiActions.gs`、`gas/DbBridge.gs`、`gas/pj/`、`gas/db/` | GAS のコード（このリポジトリが正本）。API を増減したら `ApiActions.gs` も直す。DBのID・シート名は `gas/pj/Config.gs` の `UNIVERSE_CONFIG` だけに書く |
| `web/` | フロント（Cloudflare Pages の出力ディレクトリ）。`index.html` は生成物 |
| `web/partials/` | 画面の部品（正本）。ここを直して `web/index.html` を組み立てる |
| `web/js/gas-shim.js` | `google.script` の代替。画面のコードは変えずに JSON API を呼ぶ（手で管理） |
| `web/js/vendor/` | 外の部品をサイトと一緒に置く（グラフの Chart.js 4.4.7。外のサイトが止まってもグラフが出るように）。版を上げるときは `node_modules/chart.js/dist/chart.umd.js` を写し、ファイル名と `web/src/index.template.html` を合わせる |
| `web/config.js` | API の URL（`/exec` で終わる Apps Script の URL）。デプロイ後に設定（手で管理） |
| `scripts/build-web.mjs` | `web/index.html` を組み立てる |
| `scripts/css-rules.mjs` | CSS の持ち方の検査（`npm test` で実行） |
| `tests/` | GAS・画面・CSS の検査（`npm test`）。`tests/fixtures/` は移行時の API 一覧（検査の基準）。ブラウザの確認は `npm run test:browser`、全画面を開いてエラーが無いかは `npm run test:screens`（デプロイ前に実行） |

## データの置き場所

| 場所 | 置くもの | Universe から |
| :- | :- | :- |
| Universe DB（Core） | 変わらない事実（メンバー・曲・歌詞・画像・プロフィール・BE:FIRSTのリリースなど）。サイトから書き込む。点検・復元・変更履歴の対象 | 読む・書く |
| Log DB | Universe で遊んだ結果と、運営の記録（カバー企画、推しセット、トレカ、ゲームの部屋・結果、変更履歴）。事実ではない | 読む・書く |
| BF_記録 | 毎日手で入れる活動の記録（指標・YouTube・TV・ライブ）。曲は 06_Songs の SongID で書く | 読むだけ（記録のデータ作成） |

### シートの形（2026-12 の作り直し）

- 2026-12-19 に本番を新しい形へ切り替えた。旧のタブ（「旧_」つき）と切り替え前の控えは、シートの側で消した。
- Core・Log のタブは日本語の新しい形（Core は 01_アーティスト〜12_画像、Log は 共通_ユーザー など）。このREADMEやコードに出てくる 06_Songs・02_Members などは、コードの中の表の名前（シートのタブの名前ではない）。コードは前からの名前の表（06_Songs など）のまま書き、シートとの間で `gas/pj/SchemaLayer.gs` が読みかえる。
  - Core：新しいタブから前の形の表を作って渡し、書き込みは1回の操作の最後にまとめて新しいタブへ書く。1回の保存で複数のタブを書くときは、書く前に全部を読み直し、どれかが手で直されていたらどれも書かない。書くのは変わった行だけ。書く途中で失敗したら、行番号ではなく編集で変わらない ID のまとまり（`UNIVERSE_CORE_ROW_KEYS_`）で照合し、書けたと確かめたまとまりのうち今も自分の値のままのものだけを元に戻す。未着手のまとまりは触らず、書けたか分からないまとまりとほかで直されたまとまりは上書きせず、エラーに表と ID を出す（`SchemaLayer.gs` の `flush`）。1つの操作の中で何回か保存する操作は、前の回の分は書かれているので、その操作の catch で後片づけする。Log は1行ずつその場で足す。ID と日付の列は文字の書式で書く。
  - Log：タブと列の名前、ID発行の言葉（GUEST↔ゲスト など）だけを読みかえる。
  - ブックごとに、新しいタブがそろっていれば新しい形、1つも無ければ旧の形のまま動く。途中（一部だけある）なら止める。
  - 新しく登録するゲストの ID は M をつける（M916 から）。
- BE:STATS のデータ作成（`scripts/bestats/lib/sources.mjs`）も、BF_記録の 動画（媒体 YouTube／TikTok）・番組の年別状態・公演一覧（公演種別）と、Core の新しいタブを、前と同じ形にそろえて読む。
- テストは `tests/schema-layer.test.mjs`（旧の形と新しい形で、読み書きが同じ結果になるか）・`tests/bestats-sources.test.mjs`。

## API

- 読み取り：`GET <exec URL>?action=<名前>&args=<JSON配列>`（`ApiActions.gs` で `read: true` のものだけ）
- 書込み：`POST <exec URL>`、`Content-Type: text/plain`、本文 `{"action":"<名前>","args":[...]}`。`application/json` にするとブラウザがプリフライトを送り、GAS が応答しないため失敗する。
- 応答：`{"ok":true,"data":...}` または `{"ok":false,"error":{"code":"...","message":"..."}}`
- 引数は `google.script.run` のときと同じ並びで渡す。認証はなし（各 action の既存の userId 検査はそのまま）。

## フロント（画面）の編集

画面の正本は `web/partials/` と `web/src/index.template.html`。編集したら `web/index.html` を組み立て直してコミットする（Cloudflare Pages はビルドせずに `web/` をそのまま配信する）。

```sh
node scripts/build-web.mjs          # web/index.html を作る
npm test                            # 組み立て忘れもここで検出
npm run test:browser                # Chromium が必要
npm run test:screens                # 全画面と BE:STATS の全タブを開き、スクリプトのエラーが無いか確かめる（Chromium が必要）
node tests/browser/screens.mjs <出力先> data lab   # 実データで画面を撮る（確認用）
```

- 見た目は部品ファイルだけに書く（値は `UniverseTokens.html`、画面の枠は `Styles.html`、部品は `UniverseTheme.html`）。画面ごとの CSS は並べ方だけ。詳しくは下の「デザインの指標」。

## デザインの指標

画面の色・文字・ボタン・間隔は、必ず `docs/design/universe-design-system.md` に従う。数値の正本は `web/partials/UniverseTokens.html`（`--ui-*` 変数）。新しい画面を作るときは、トークンの変数だけを使い、直接の数値は書かない。

## 廃止した機能

- お気に入り・履歴（2026-11-22）：画面、API（`getUniverseFavorites`、`setUniverseFavorite`、`recordUniverseActivity`）、カード・カバー・ポーカー・クイズでの履歴の書き込み、全画面を監視していた処理を削除。Log DB の `UserFavorites`、`RecentActivities` シートは 2026-11-26 に削除（中身は `docs/archive/log-sheets-removed-2026-11-26.md`）。
- メンバーカラー・推しグループから始める（2026-11-26）：設定は推しメンを選んで保存するだけ。Users シートの `MemberColorMode`、`FavoriteGroupStartMode` 列は 2026-11-26 に削除（中身は同じ記録に残した）。

## 速さのしくみ

- 読み取りの API は、DB のシートの中身と、重い結果（歌詞の一覧・歌詞本文・分析）をサーバーに保存して使う（`gas/pj/CoreRepository.gs` の `universeCoreCached_`）。保存は10分で切れる。
- DB を変える書き込み（管理画面など）が終わると、保存はまとめて作り直しになる（`gas/Dispatcher.gs`）。ログだけに書く操作は `UNIVERSE_LOG_ONLY_ACTIONS_` に並べる。新しい書き込みの操作を足すとき、DB を変えないならここに足す。
- スプレッドシートを直接編集したときは、最長10分で画面に反映される。
- Log DB（カバーの作品一覧など）の読み取りも同じ。書き込みの操作が始まる・終わる・失敗したときに保存を捨てる（`universeLogCached_` / `invalidateLogReadCache_`）。トレカの所持データは、引く・リセットのときにその場で更新する控え（6時間）を先に見る。
- 歌詞は一覧（軽い）と本文（`getLyricsParts`）を分けて読む。本文は一覧を出した後に裏で読む。
- 画面側は読み取りの結果を端末に24時間保存し、裏で新しくする（`web/js/gas-shim.js`）。
- GAS の返す内容を変えたとき（項目を足す・形を変える）は、`web/js/gas-shim.js` の `CACHE_VERSION` を1つ上げる。上げないと、端末に残った古い保存結果が最大24時間使われる。
- Drive の画像は `universeImageUrl(id, 幅)`（`web/partials/AppHelpers.html`）で、大きさを指定した小さい版だけを読む。

## 自動バックアップ

- 毎月2日 3:00（日本時間）に、`.github/workflows/backup.yml` が GAS の `runMonthlyBackup` を呼ぶ。
- Core DB・Log DB・BF_記録を、Drive「バックアップ」＞「BMSG Universe」＞「月次自動」へコピーする（`gas/pj/BackupApi.gs`）。名前は `YYYY-MM-DD_HHMM｜Core DB｜BACKUP｜月次自動｜…`。
- 同じ月にすでにあれば作らない（何度呼んでも1か月に1回分）。古いバックアップは自動では消さない（整理は個別に承認してから）。
- 今すぐ取りたいときは、GitHub の Actions 画面の「Monthly backup」から「Run workflow」。失敗すると、そのワークフローが失敗になる（GitHub から通知が届く）。

## デプロイ

- 書き込み停止：`gas/pj/Config.gs` の `WRITE_FREEZE` を `true` にしてデプロイすると、サイトからの保存（DB・Log）を全部断る（読むのは今まで通り。月次バックアップは動く）。シートの形を整理するあいだだけ使い、終わったら `false` に戻してデプロイする。

`main` への push で、Cloudflare Pages は毎回 `web/` を配信する。GAS は `gas/**`・`tests/gas-sources.test.mjs`・`tests/fixtures/gas-import-report.json`・`package*.json`・`deploy.yml` が変わったときだけ、`.github/workflows/deploy.yml` がテストを実行し、`gas/` を clasp で push・deploy する。記録のデータは自動では作り直さない（Actions の「BE:STATS data」を手で動かすか、毎日の実行を待つ）。シートの ID は `gas/pj/Config.gs` と `scripts/bestats/config.mjs` の2か所にある。Secrets `CLASPRC_JSON_KEY`、`SCRIPT_ID`、`DEPLOYMENT_ID` には新しい GAS プロジェクトの値を設定する。

初回デプロイ前に、旧 BMSG-DB プロジェクトの Script Properties（`UNIVERSE_CATALOG_BACKUP_ID`、`UNIVERSE_CATALOG_LOG_BACKUP_ID`、`UNIVERSE_CATALOG_BACKUP_HISTORY`）を新プロジェクトへ写す。

## BE:STATS（活動分析）

- DATA 画面の「記録」（曲・メンバー・活動・数字を1つずつ調べる）。上のタブ 4 つ（楽曲 / メンバー / 活動 / 指標。古い URL の `view=content` は活動、`home`・`links` は楽曲へ）。歌割り（`parts.json`）は manifest にあるときだけ読む（無くても他のタブは出る）。画面は `web/partials/BeStats*.html`、計算（画面に触らない関数）は `BeStatsCalc.html`（`tests/bestats-calc.test.mjs` が同じものを動かす）。
- DATA 画面の「総合分析」（`page=overview`。画面は `OverviewPage.html`・`OverviewScripts.html`。データは記録と同じ R2 の JSON）。タブは まとめ / 活動 / 歌割り / 制作 / 比べる。1画面に置く項目は3〜4つまでにして、超えるタブは中で切り替える（活動＝活動と数字／曲、歌割り＝割合／つながり、制作＝クリエイター／メンバー制作）。期間は 全期間／年／リリース期（`bsReleasePeriods`。ユニット曲・コラボ曲だけの発売は区切りにしない＝`bsSixReleaseEvents`。配信の出来事の `songIds` で判定）を選び、「から」「まで」で範囲にする。増減は前の同じ長さの期間（`bsOverviewRange`）との差。
  - まとめ：活動の量・発売（平均の発売間隔＝`bsReleaseGap`。同じ日の発売は1回）・披露した曲（新曲と前からの曲。全期間では出さない）・歌割り（期間に出た6人の曲の平均）・数字の増え方・いちばん披露された曲のカード。
  - 活動「活動と数字」：月ごとの活動の量（選んだ期間に色、発売に短い線）、数字の月末の線（記録の無い月は点線）、発売の前後30日の数字。「曲」：全曲マップ、最後に披露した日、発売後30日の露出、曲ごとの動画の動き。
  - 歌割り（6人の曲で、選んだ期間に発売したもの）「割合」：リリース期ごとの6人の割合（歌唱／センター。曲数と曲の型の数＝バランス型・特化型・超特化型を添える）、歌唱とセンター。「つながり」：歌い出し／歌い終わりの表、6人の関係図（受け渡し／掛け合い／Shorts で一緒。受け渡しはメンバーを選ぶと、相手ごとに渡した・もらったを色分けして並べる）。
  - 制作（範囲の曲。ユニット・コラボも入れ、歌割りは6人の曲だけ）「クリエイター」：関わった曲の多い順の一覧（役割で絞れる）。押すと、その人の関わった曲、6人の歌割りの全曲平均との差（左右の棒）、年ごとの曲数、曲の形（表題曲・カップリング・アルバム曲・デジタル）、曲の型（バランス型・特化型・超特化型）の数と1曲あたりの披露を全曲と並べる。「メンバー制作」：メンバーが制作に関わった曲での本人の歌唱の割合と、全曲での割合。
  - 比べる：2つの期間（単位と「から」「まで」）を選び、活動・曲・歌割り（曲の型の数と6人の割合）・数字の増え方を、期間の名前を見出しにした左右2列の表で並べる。長さが違う期間はそう書く。
  - 曲で見る所は 全曲／表題曲／表題曲以外 で絞れる。曲名や点を押すと記録の曲のページへ。並べるだけで、関係（原因）は書かない。
- データは Cloudflare R2 の JSON（`manifest.json` と 8 つのファイル）だけを読む。置き場の URL は `web/config.js` の `BMSG_BESTATS_URL`。GAS は使わない。
- 画面の確認用に、`?page=bestats&sample=1` で `web/bestats-sample/`（作り物のデータ）を読む。作り方は `node scripts/make-bestats-sample.mjs`。
- 配信側：`.github/workflows/bestats.yml` が `scripts/bestats/build.mjs` を動かし、正本のスプレッドシート（BF_記録の 動画・番組の年別状態・公演一覧 などと、Core DB の新しいタブ。コードの中では 06_Songs・02_Members・07・08・10・12_Releases の形に読みかえる）から JSON を作って R2 に置く。置き場所は `a/`・`b/` を交互に使い、今の manifest が指していないほうに全部置いてから、最後に一番上の `manifest.json`（`dir` に置き場所）を置きかえる。置いたファイルは読み直して確かめてから切り替える。今の manifest につながらない・形がおかしい・件数が半分未満・dataEnd が戻る、のときは置かない（R2 に無いと確かめられた最初の1回だけ Run workflow の `allow_no_previous`＝`BESTATS_ALLOW_NO_PREVIOUS=1`。`scripts/bestats/lib/publish.mjs`）BF_記録は今の形だけを読み、タブ・要る列・媒体・状態・公演種別が合わないときは置かない（`lib/sources.mjs`。BF_記録の列を変えるときは先にここを直す）（変換は `scripts/bestats/lib/transform.mjs`、テストは `tests/bestats-build.test.mjs`）。毎日の実行は GAS の時間トリガー（`gas/pj/BeStatsDailyTrigger.gs`、22 時台）が GitHub に頼む。GitHub の予定実行は遅れたり飛ばされたりするので使わない。手動実行は Actions 画面の「Run workflow」（`dry_run` で作るだけ）。最初のセットアップ（Google のサービスアカウント、R2 のトークン、GitHub の Secrets）は `docs/bestats-setup.md`。
- 画面をまたいで使う部品（グラフ・出来事・開閉する行・動画の一覧・1曲のページ）は `BeStatsShared.html`。
- 楽曲：一覧（歌割りの帯、並べ替え＝披露・露出の多い順／発売の新しい順／歌割りのバランスの良い順、形態＝表題曲・シングル・アルバム・デジタル、曲名検索、制作者で絞る）。1曲のページ：順位つきの数字・歌割り（曲の型・割合の帯・パートの順番・歌い出し／歌い終わり・Shorts のメンバータグ）・この曲のあゆみ・年ごとの露出・作詞／作曲／振付（押すとその人の曲の一覧）・同じ CD の曲・記録の一覧・歌詞ページへ。
- メンバー：1人を選ぶと、歌唱・センターの平均割合、歌い出し／歌い終わりの曲数、曲ごとの割合の推移（点線＝6人同じ。点を押すと曲へ）、割合の高い曲、よく一緒になる相手（受け渡し＝渡した・もらった／掛け合い／Shorts で一緒を切り替え）、年ごとの Shorts タグ、記録、よく歌う言葉、本人が制作に関わった曲、プロフィールへ（`bsMemberSummary`）。
- 活動：TV出演・ライブ披露・動画（投稿本数 / ジャンル / ハッシュタグ）。番組別は棒つき。出演・セトリ・披露曲の曲名を押すと楽曲のページへ。
- YouTube の補足：動画の楽曲ID の欄が「1065 / 1064」のように複数のときは、配信で分けて `songIds` にし、それぞれの曲に数える。メンバーは Core DB 02_Members の BE:FIRST（G1）の 6 人で、名簿にない名前や、`scripts/bestats/config.mjs` の `HIDDEN_*` に当たる動画は配信の時点で除く（画面側でも除く）。
- ショート：BF_記録「動画」の媒体 TikTok を主にする（旧の形の `TikTok`・`short` タブにあたる。分類が …Short の YouTube は short として読む）。TikTok の行に「YouTube動画ID」があれば同じ動画として1本にまとめ（題名・日付・曲は TikTok、曲が空なら YouTube の分）、TikTok に無い `short` の行は「YouTube だけ」として足す（`buildYoutube`）。題名に隠す名前が入っている動画（HIDDEN_TITLE_WORDS）も数には入れるが、配信の題名からは名前を消して `hidden: true` を付ける。画面の一覧（押すとリンクが開く所）には出さない。1本ごとに `platforms`（tiktok / youtube）と `members`（題名の #SOTA も「SOTA & JUNON w/ …」の # なしの名前も）を付ける。画面のメンバーの数（関係図・相手・年ごとの本数・1曲のページ・ハッシュタグのメンバー）は `members` で数える。動画の一覧は TikTok にあれば TikTok を開く。
- 前のパート分析（`page=analysis`）と、記録の前のホーム・つながりは 2026-12-03 に外した。古い URL は、メンバー・曲を指定したものは記録のそのページ、それ以外は総合分析の歌割りへ移る（`Router.html`）。プロフィールと歌詞ページの「記録」ボタン、検索のメンバー結果も記録へ行く。GAS の `getAnalysisBootstrap` も外した（デプロイ後に反映）。
- 「今日は何の日」は Universe 全体のホームに出す：配信の `anniversaries.json`（リリース・曲ごとの MV 公開・TV 初披露・ライブ初披露の日）から、今日と同じ月日で 1 年以上たったものだけ。無い日は何も出さない。楽曲の「曲とのつながりチェック」：曲が付いていない動画、曲名の分からない曲ID、披露曲なしの出演、セットリストの無い公演、動画が無い曲（シートの直し漏れ探し）。
- 歌割り（`parts.json`）：Core DB の 07_SongCredits・08_LyricsParts・10_PerformanceMetrics から、BE:FIRST の曲ごとに 6 人の歌唱秒数・センター秒数、歌詞の行ごとに歌った人の ID（99＝ALL。ハモリ `_up`/`_down` は入れ、`_sub` は入れない。6 人以外は `GUEST` で、表示だけして分析には入れない）、作詞・作曲・振付（「その他」は除く）、テーマ別の言葉（`config.mjs` の `PHRASE_THEMES`。英語は単語の頭から探す）を歌った回数。試し実行のログに言葉ごとの回数が出る（`PHRASE_TRIAL` は数えるだけで配信しない）。**歌詞の本文は配信しない。** 0 曲でも配信は止めない（注意を出す）。画面の計算は `BeStatsCalc.html` の `bsEvenness`（均等度：100＝6人同じ。画面には型＝80以上バランス型・60以上特化型・それ未満超特化型として出す）・`bsSongParts`・`bsPartPairs`（パス・掛け合い）・`bsReleasePeriods`・`bsCreators`・`bsShareGap`。
- 歌割りの区分：06_Songs の `PartAnalysis`（BE:FIRST の曲だけ。`6人`・`ユニット`・`コラボ`）。歌割りの分析（割合・均等度・パス・歌い出し・言葉）に入れるのは `6人` だけ（画面の `bsPartTargets`）。ユニット・コラボは曲のページで表示だけ。TV・ライブ・YouTube の活動の集計には区分に関係なく入れる。管理画面の楽曲登録・楽曲情報の編集で、BE:FIRST の曲は区分を選ばないと保存できない。空欄の曲は配信で `6人` として扱い、注意を出す。秒数が空の曲はその時点で分析に入らないだけで、入れれば次の配信から自動で入る。
- 出来事：リリースは CD（06_Songs の CDタイトル）ごと。CD の発売日は Universe DB の「12_Releases」（管理ページの BE:FIRSTのリリース）から読み、それより前に出た曲は「（先行）」として別に出す。年末特番・夏特番の TV 出演は、個別に出さず「年末 ○○」「夏 ○○」の期間に含める。
