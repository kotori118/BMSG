# BMSG Universe 説明書（AI に読ませる用）

この資料は、ファンサイト「BMSG Universe」の全体を、ほかの AI（ChatGPT など）が理解するためのもの。
スプレッドシートの形、何をどこで管理しているか、仕組み、守るルールをまとめる。2026-12-20 時点。

---

## 0. いちばん大事なルール（必ず守る）

1. **BE:FIRST は6人**：SOTA・SHUNTO・MANATO・RYUHEI・JUNON・LEO（人ID M101〜M106）。分析・集計・表示は、この6人だけを BE:FIRST として扱う。ほかの人を BE:FIRST のメンバーとして数えない・出さない。
   - 動画の題名に、隠すと決めた名前が入っていることがある。その動画は**本数には数えるが、一覧（押すと開く所）には出さない**。題名からはその名前を消す。
2. **事実の置き場所を混ぜない**：変わらない事実は Universe DB、遊んだ結果と運営の記録は Log、毎日手で入れる活動の記録は BF_記録（下の 1 章）。
3. **データを消すときは、必ず持ち主の OK をとる**。毎月の自動バックアップがある。
4. **数字や事実は2つ以上の情報源で確かめてから入れる**。
5. 画面のデザイン：白黒（モノクロ）、共通の部品（ui-*）だけで作る、1画面に置く項目は3〜4つまで、画面に説明の文は出さない。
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
- main ブランチに入れると、自動でサイト（Cloudflare Pages）と GAS が更新される。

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

- 入口は `gas/Dispatcher.gs` の `doGet`／`doPost`。操作の一覧は `gas/ApiActions.gs`（約60個。`read: true` が読むだけの操作）。
- シートの ID とタブ名は `gas/pj/Config.gs` の `UNIVERSE_CONFIG` だけに書く。
- 主な仕事：
  - 読む：歌詞の一覧と本文、プロフィール、検索、トレカ、カバーの作品など
  - 書く：管理ページ（曲・メンバー・グループ・画像の登録や変更）、歌詞・歌割りの編集、ゲームの記録
  - 書いた操作は Log の「共通_変更履歴」に残す
  - 毎月2日に3冊のバックアップを Google Drive にコピーする（`gas/pj/BackupApi.gs`。同じ月には2回作らない）
  - 毎日22時台に、GitHub に「記録のデータを作り直して」と頼む（`gas/pj/BeStatsDailyTrigger.gs`）
- **読みかえの層（`gas/pj/SchemaLayer.gs`）**：コードの中では昔の英語の表の名前と列（06_Songs、02_Members、SongID、Singer など）で読み書きしている。シートとの間でこの層が日本語の新しい形へ読みかえる。
  - 書き込みは1回の操作の最後にまとめて書く。読んだあとに誰かがシートを手で直していたら、上書きせずに保存をやめる。途中で失敗した操作は何も書かない。
- 速くするしくみ：読んだシートの中身はサーバーに10分保存する。シートを手で直すと、最長10分でサイトに出る。
- 書き込み停止のスイッチ：`Config.gs` の `WRITE_FREEZE` を true にすると、サイトからの保存を全部断る（シートを整理する時だけ使う）。
- 鍵（ログイン）はない。各操作がユーザーID を確かめるだけ。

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
- 毎日22時台に GAS が頼んで作り直す。手で動かすこともできる（作るだけの試し実行もある）。
- **歌詞の本文は配信しない**（言葉の回数などの数だけ）。

### JSON のファイル

| ファイル | 中身（形） |
| :- | :- |
| manifest.json | `{version, generatedAt, dataEnd, files:{ファイル名:{rows}}}` 作った日時と各ファイルの件数 |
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

## 8. 運用の決まり

- 画面を直したら `node scripts/build-web.mjs` → `npm test` → `npm run test:screens` で確かめてから入れる。
- 本番に出す（デプロイ）のは、持ち主が「デプロイ」と言ったときだけ。
- GAS が返す中身の形を変えたら、`web/js/gas-shim.js` の `CACHE_VERSION` を1つ上げる（上げないと、端末に残った古い結果が最大24時間使われる）。
- シートの形を変えるときは、先にサイトの書き込みを止め、コード（SchemaLayer.gs と scripts/bestats）を合わせてから切り替える。
- 古いバックアップは自動では消さない（消すときは持ち主の OK をとる）。
- 有料のプランは使わない（Cloudflare・GAS・GitHub とも無料の範囲）。
