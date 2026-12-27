# BMSG UNIVERSE デザインシステム（新デザイン・モノトーン）

このファイルが統一の指標。画面を作る・直すときは、ここにある値と部品だけを使う。
数値の正本は `web/partials/UniverseTokens.html` の `:root` 変数（ここと一致させる）。

## 0. CSSの持ち方（いちばん大事な決まり）
見た目は部品ファイルにだけ書く。画面ごとのCSSは並べ方だけ。`npm test`（`tests/css-structure.test.mjs`）が毎回検査する。

| ファイル | 書くもの | 書かないもの |
| :- | :- | :- |
| `UniverseTokens.html` | 値（色・書体・文字の大きさ・角丸・高さ）。白い画面の値（`body.ui-light`）もここ | 部品 |
| `Styles.html` | 画面の枠：上のバー・下のメニュー・左のメニュー・検索・設定・通知の置き場所 | 画面ごとのもの |
| `UniverseTheme.html` | 部品：ボタン・戻る・入力欄・見出し・面・一覧・タブ・切り替え・写真・窓・読み込み中など（16章） | 画面の名前のついたクラス |
| 画面ごとのファイル（`KaraokeStyles.html` など） | 並べ方：display・grid・flex・gap・幅・高さ・余白・位置・重なり・動き | 色・背景・枠線・角丸・文字（書体・大きさ・太さ・字間）・影 |
| `<style data-content>` | 中身の見た目（トレカ・ポーカーのカードの絵柄、レア度の色、メンバーカラーの帯、ソングガチャの演出）。`CardStyles` `PokerStyles` `CoverStyles` `SongGacha` だけ | ボタン・入力欄・戻る |

- 画面のHTMLには部品の名前をつける：`class="ui-btn ui-btn-solid karaoke-start"`。`karaoke-start` は並べ方（位置・幅）だけに使う。名前のないボタン・入力欄に見た目をつける受け皿は無い（テスト「画面のボタン・入力欄は部品の名前つき」で止まる）。例外は枠（閉じる・設定の行・ユーザー選択・検索結果）とポーカーの札だけ。
- 見た目が足りないときは、画面のCSSではなく `UniverseTheme.html` に部品として足し、16章に書く。
- 色は直接書かない（`#fff` や `rgba()` は不可）。メンバーカラーのように色を渡すときは、部品（`ui-accent-left` `ui-dot` `ui-progress-fill` など）に使わせるなら `--accent`、文字の色なら `ui-member-text` と `--member-color`、カードの中身などそれ以外は `--member-color` に入れる。名前はこの3つだけ。色が無いときの代わりはトークン（`#…` は書かない）。
- 色の種類は2つだけ：黒基調（`v2`）と白基調（`v2-light`：歌詞・カラオケ）。部品は同じで、トークンの値だけが変わる。
- 検査を手元で見る：`node scripts/css-rules.mjs`（ファイルごとの件数）／`node scripts/css-rules.mjs KaraokeStyles.html`（中身）。
- 上書きしない：同じファイルで同じセレクタの同じ性質を二度書かない（直すときは元の行を直す）。画面幅などの `@media` の中だけは例外。
- `!important` は使わない。例外は `Styles.html` の2か所だけ：`[hidden]`（hidden 属性はどの表示指定より勝つ）と、動きを減らす設定。部品より強くしたいときは `.ui-btn.pt-member` のように部品のクラスと組む。
- 要素を隠すときは HTML の `hidden` 属性を使う（CSS で個別に `display:none` を足さない）。
- 動き（animation）は `@media (prefers-reduced-motion: no-preference)` の中に書く（動きを減らす設定の人には付けない）。

## 1. 色
| 名前 | 値 | 使い道 |
| :- | :- | :- |
| 背景 | `#0e0e0e` | 画面全体 |
| 面（パネル） | `#181818` | タイル・一覧の行・カード |
| 面（押したとき・2段目） | `#1f1f1f` | ホバー・押下・アイコンの台 |
| 線 | `rgba(255,255,255,.12)` | 区切り・枠（普通） |
| 線（強い） | `rgba(255,255,255,.42)` | ボタンの枠・強調の枠 |
| 文字（本文・見出し） | `#ffffff` | 見出し・名前・ボタン |
| 文字（補足） | `rgba(255,255,255,.56)` | 説明・日付・ラベル |
| 選択中（白い塗り） | 背景 `#f2f2f2` / 文字 `#111` | 下のメニュー・メニューの選択中 |
| 危険（削除・不正解） | `#e5484d` | 削除ボタン・不正解・残りわずか |
| メンバーカラー | メンバーごとの色 | 部品へは `--accent`、文字は `ui-member-text`＋`--member-color`。線・点・帯・名前の文字だけに使う |

色はこの表以外使わない。白・灰・黒だけ。白い画面（歌詞・カラオケ）は同じ名前のトークンが白基調の値に変わる。

## 2. 文字（フォント）
| 役割 | フォント | 例 |
| :- | :- | :- |
| 英字の大見出し（画面名・サイト名） | Inter 900 | DATA / LAB / BMSG UNIVERSE |
| 英字の小ラベル（見出しの上・番号） | Inter 800、大文字、字間 .2em | TODAY'S SONG / 01 |
| 日本語 | Noto Sans JP（700・500） | プロフィール / 歌詞 |
| 数字 | Inter 800 | 数値の大きな表示 |

## 3. 文字の大きさ（この段階だけ使う）
| 名前 | サイズ | 字間 | 使い道 |
| :- | :- | :- | :- |
| display | 56〜96px（画面幅に合わせる） | -.045em | DATA / LAB / HOME の大見出し |
| title | 22px | 0 | 曲名などの主役 |
| heading | 17px（太字） | .04em | タイル・行の名前 |
| body | 15px | .02em | 本文・ボタンの文字 |
| body-sm | 13px | 0 | 説明文 |
| label | 11px（大文字） | .2em | 小さなラベル・番号・ボタン内の英字 |

上の6種類以外のサイトは使わない。
日本語の見出し（画面名の下の小見出し）は 14px・字間 .22em。

## 4. 形と間隔
- 角丸：6px（全部これに統一）。例外は「枠のない画像」だけ。
- 間隔：4 / 8 / 12 / 16 / 20 / 24 / 32px のどれか。
- 画面の左右の余白：16px。

## 5. ボタン（3種類・高さは48px1つだけ）
| 種類 | 見た目 | 使い道 |
| :- | :- | :- |
| 枠（主） | 白い1pxの枠、文字白、透明 | 再生・保存・次へ |
| 白（強い） | 白い塗り、文字 `#111` | 下のメニューの選択中・決定のボタン |
| 削除 | 赤の枠（`--ui-danger`）、文字赤 | 削除だけ（`ui-btn-danger`） |

- 高さ 48px、左右の余白 24px、字間 .16em、文字 15px 太字。
- 押したとき：背景を `#1f1f1f` にする。アニメーションは 150ms まで。
- 無効：不透明度 .4。

## 6. タイル（データ・ラボ・ホームのカード）
- 面 `#181818`、1pxの線、角丸6px。
- 上：方眼の背景、ひし形の枠、2トーンのアイコン（四隅の照準枠つき）。
- 下：番号（label）、名前（heading）、説明（body-sm）。
- 押したとき：枠が強い線になり、面が少し明るくなる。

## 7. 一覧の行
- 高さ 60px 以上、面 `#181818`、区切りの線、右に「›」。

## 8. タブ・切り替え
- 外枠は細い線でつながった枠、選択中は塗る（`ui-tabs` + `ui-tab`）。
- 高さ 46px。

## 9. 上のバー・下のメニュー
- 上のバー：左にメニュー（☰）、真ん中にサイト名（英字・label）、右に検索。
- 下のメニュー：3項目（HOME・DATA・LAB）、アイコン＋英字（label）、選択中は白い塗り。
- 全ページの本文末尾には `--ui-end-gap`（36px）を1回だけ置く。通常のページに個別の下余白を足さない。
- 外枠は下メニューがあるときに `--ui-nav-total`（72px＋端末の下部安全領域＋ウェブアプリ時12px）、ないときに30pxと下部安全領域の大きい方を確保する。
- カバー編集では固定保存バーが本文に重なる幅だけ、その高さを追加する。独立してスクロールするモーダルは自身の安全領域を確保する。

## 10. 通知・読み込み・エラー
- 通知：白い塗り、文字 `#111`、角丸6px、短く出て消える。
- 読み込み中：「読み込み中…」（日本語）。
- エラー：「エラー」（見出し）＋理由（body-sm）＋「もう一度読み込む」（枠のボタン）。

## 11. 文言
- 画面の名前・見出し・ボタンは日本語。英字は大見出しと小ラベルだけ。
- 「LOADING」「ERROR」「RETRY」などの英語の表示は使わない。

## 12. 作るときのチェック
- [ ] 色は1章の表だけ使っている
- [ ] 文字の大きさは3章の6種類だけ
- [ ] 字間は3章の値だけ
- [ ] ボタンは5章の3種類・高さ48px
- [ ] 角丸は6px、間隔は4の倍数
- [ ] 英語の表示は大見出しと小ラベルだけ

## 13. 戻る・タブ・読み込み・ポップアップ（分析で確定）
- 戻る：15章の `.ui-back`（枠なし・矢印と BACK・下に細い線）。
- タブ：ラベルは短く（トップ／メンバー／楽曲／時系列／その他）。幅は均等（flex 1 1 0）。
- 読み込み中：ホームと同じ面（`#181818` → `#1f1f1f`）の帯が流れる表示（スケルトン）。文字だけの「読み込み中」は使わない。
- ポップアップ：黒の半透明の背景、`#111` の面、1pxの線、見出しは日本語の見出しサイズ、閉じるは枠のボタン。
- 数字カード：ラベル（英字・大文字）の下に数字（タイトルサイズ）。横に並べない。
- 見出し「分析」など英字の画面名は、左寄せ。

## 14. 共通部品（クラス名）
- 入力欄・選択欄 `.ui-input`（input と select の両方）：高さ48px、枠線（強い）、面 `#1f1f1f`、角丸6px、文字は本文サイズ。選択中は白い枠。
- ボタン `.ui-btn`：枠の白いボタン、高さ48px、英字の大文字（ラベルサイズ）。`.ui-btn-icon` は正方形（×など）。
- 読み込み中：実際に出る行と同じ形・同じ本数の帯を出す（番号つきの行は `renderUniverseIndexSkeleton()`。17章）。
- 「さらに表示」など一覧の下のボタンは `.ui-btn` を使い、横いっぱいにする。
- 曲名などの一覧（ポップアップ内）：行の内側に 14px / 18px の余白。枠線に文字が寄らないようにする。
- 表示の切り替えが5つ以上のとき：幅を均等（grid の列数で割る）。アイコンを上、短い日本語（2〜3文字）を下に置く。英字の長い名前は使わない。（プロフィールの HOME/MAP/SEARCH/CHEMISTRY/DISCOVER で確定）
- グループの切り替え（プロフィール上部）：G（グループ）だけを並べる。U（ユニット）は出さない。
- 分析へのリンク（プロフィール）：BE:FIRST のメンバーだけに出す。

## 14.1 グループの決まり（ID で判定する）
- グループの名前は DB で変えられるので、決まりは ID で判定する。ID と名前は1か所だけに書く。
  - 画面：`AppHelpers.html` の `UNIVERSE_BEFIRST_ID`（G1）、`UNIVERSE_ALLSTARS_ID`（U8）、`UNIVERSE_ALLSTARS_NAME`。判定は `isUniverseAllstars()`、`isUniverseBeFirst()`、`isUniverseUnitGroup()`。
  - GAS：`Config.gs` の `UNIVERSE_CONFIG.GROUP_IDS`。判定は `universeIsMainGroup_()`（G）、`universeIsUnitGroup_()`（U。ALLSTARS を除く）、`universeIsAllstarsGroup_()`、`universeIsListedGroup_()`（G と ALLSTARS）、`universeIsActiveGroup_()`。
- 選ぶ画面（歌詞・トレカ・カバー・クイズ）に出すのは G のグループと BMSG ALLSTARS。ユニットの曲は ALLSTARS の中に入れる。
- グループ写真を登録できるのは G のグループと BMSG ALLSTARS だけ。ユニットは ALLSTARS の写真を使う。
- BE:FIRST だけ、楽曲の形態・CDタイトル・表題曲・クレジットを入力する（ほかのグループ・ユニットでは欄を出さない）。分析も BE:FIRST が基準。

## 14.2 管理画面の入力チェック
- 必須の欄が空のとき・同じ曲名がすでにあるとき：メッセージを「次へ」のすぐ上に赤で出し、通知（トースト）も出して、その欄へスクロールして入力できる状態にする。
- 同じ曲名（全角半角・大文字小文字・空白の違いは同じとみなす）は、アーティストが違っても登録できない。サーバー側でも同じ曲名＋アーティストは断る。

## 15. 戻るボタン・変更ボタン（全画面で共通）
- 戻る（文字つき）`.ui-back`：高さ48px、枠なし、矢印（線）と「BACK」、下に細い線。
- 戻るは `.ui-back`（BACK つき）の1種類だけ。矢印だけの戻るは使わない（テストで検査）。
- 戻るは1画面に1つ。画面上部の BACK に `data-page-back` をつけ、`onclick="if(!universeInnerBack())…"` にする。中の画面に BACK（戻り先）があれば上の BACK がそれを押して1段だけ戻り、中の BACK は見せない（Styles.html）。重ねて出す画面の BACK は `data-keep-back` で残す。
- 変更など小さなボタン `.ui-btn.ui-btn-compact`：高さ40px。
- 写真は枠いっぱいに表示する。写真がないときは何も出さない（頭文字は出さない）。
- メンバーの名前とグループの間は 2px。


## 16. 部品の一覧（`UniverseTheme.html`）
画面ではこの名前だけで見た目を決める。

| 種類 | クラス | 中身 |
| :- | :- | :- |
| 文字 | `ui-display` | HOME・DATA・LAB の大見出し |
| | `ui-title`（`ui-title-sm`） | 画面名（英字・大文字） |
| | `ui-heading` / `ui-heading-lg` | 日本語の見出し（17px）／曲名など大きめ |
| | `ui-name`（`ui-name-lg`） | メンバー名・歌唱者（英字・大文字） |
| | `ui-label` | 小さなラベル（英字・大文字・字間） |
| | `ui-text` / `ui-muted` / `ui-strong` | 本文／補足／太字 |
| | `ui-num`（`ui-num-xl`）/ `ui-num-hollow` | 数字／大きな数字／線だけの数字 |
| | `ui-link` / `ui-mark` / `ui-text-danger` | 下線（`button` に付けると文中の文字ボタン：枠と背景なし）／文中の強調／赤字 |
| | `ui-panel`（`button`） | 押せるパネル（押すと窓や別の画面が開くカードなど） |
| 面 | `ui-panel` / `ui-panel-sunken` / `ui-frame` | 面（線つき）／一段沈んだ面／強い線の枠 |
| | `ui-card` | 押せる面（ホバーで明るくなる）。`is-selected` で白い枠 |
| | `ui-divider` / `ui-divider-top` | 下の線／上の線 |
| | `ui-empty` | 何もないときの点線の枠 |
| | `ui-surface` / `ui-stage` | 画面と同じ地／画面いっぱいの面 |
| 写真 | `ui-avatar` / `ui-thumb` / `ui-media` | 丸／角丸／角なし（写真は枠いっぱい） |
| | `ui-photo-tile` / `ui-photo-banner` | 写真の上に名前（`--ui-photo` に `url()`）／写真の帯 |
| | `ui-group-tiles` + `ui-group-tile` | グループのタイル（歌詞・カバー・トレカ）。並べるのは G のグループと BMSG ALLSTARS（ユニットは ALLSTARS の中にまとめる）。描画は `renderUniverseGroupTile()`、写真は `universeGroupPhotoUrl()`（AppHelpers。DB の 09_Images から `getGroupPhotos` で読む。ユニットに写真がなければ ALLSTARS の写真） |
| | `ui-photo-tile` + `ui-photo-toggle` | 写真で選ぶタイル（カバーメーカーの参加メンバー）。選んでいないものは白黒で薄く（`aria-pressed`） |
| 色の受け渡し | `ui-accent-left` / `ui-accent-bottom` / `ui-dot` | `--accent` の色で線・点 |
| | `ui-member-text` | `--member-color` の色の文字（歌い手・担当の名前。色が無ければ控えめの色） |
| | `ui-spark` | 小さな推移線（svg の polyline。色は `--accent`。BE:STATS の数字の図鑑） |
| | `--ui-metric-*` | 指標の色（BE:STATS の 7 つの指標に 1 色ずつ）。グラフの線と小さな点だけに使う。値は UniverseTokens |
| 文字 | `ui-num-unit` | 数字の右の単位（人・回）。`ui-num` の中に置く |
| 表 | `ui-dl` | 項目と値（dt / dd） |
| | `ui-table` | 表（数字の列は `.num`） |
| | `ui-progress` + `ui-progress-fill` | 割合の帯（`is-danger` で赤） |
| ボタン | `ui-btn` | 枠線のボタン（48px） |
| | `ui-btn-solid` | 主な操作（塗り）。`aria-pressed="true"`・`is-active`・`is-selected`・`is-on`・`is-open`・`active` も塗り |
| | `ui-btn-wide` / `ui-btn-compact` / `ui-btn-icon` | 横いっぱい／40px／正方形（×・☆） |
| | `ui-btn-text`（`ui-btn-quiet`）/ `ui-btn-plain` / `ui-btn-ghost` / `ui-btn-danger` | 文字だけ（下線）／日本語の太字／枠なし／赤 |
| | `is-wrong` | 不正解（赤） |
| | `ui-back` | 戻る（矢印と BACK。全画面この1種類） |
| | `ui-plain` | 見た目のないボタン（中身だけ押せる） |
| 入力 | `ui-input` | 入力欄・選択欄・複数行。検索の枠 `ui-search` の中の入力欄だけは名前なしでよい |
| | `ui-search` | 虫めがねつきの入力欄 |
| | `ui-field` | ラベル（最初の span）と入力欄の組 |
| | `ui-code` | 等幅の記録 |
| 選ぶ | `ui-chip` | 丸い切り替え（ON は塗り。中に checkbox を入れてもよい） |
| | `ui-badge`（`ui-badge-solid`） | 小さな札 |
| | `ui-tabs` + `ui-tab` | つながった枠のタブ（選択中は塗り） |
| 一覧 | `ui-list` + `ui-row`（`ui-row-plain`） | 行（右に矢印）／矢印なし |
| | `ui-list-box` | 枠の中に行を並べる |
| | `ui-index-row`（`ui-num-hollow` `ui-index-copy` `ui-index-arrow`） | 番号つきの大きな行（分析のトップ・カバーメーカーのトップ）。描画は `renderUniverseIndexRows()`（AppHelpers） |
| | `ui-menu-tiles` + `ui-menu-tile`（`-symbol` `-meta` `-name`） | DATA・LAB の入口のタイル |
| 窓 | `ui-modal` + `ui-modal-card`（`-head` `-body`） | 画面の中から開く窓 |
| 状態 | `ui-skeleton`（`ui-skeleton-card`・`ui-skeleton-stack`）、番号つきの行は `renderUniverseIndexSkeleton()`、行の一覧は `renderUniverseRowsSkeleton()`、カードの並びは `renderUniverseCardsSkeleton()` | 読み込み中の帯 |
| | `ui-loading` / `universe-loading` | くるくる（本当に待つときだけ） |
| | `universe-toast` / `universe-recovery-state` | 通知／読み込みに失敗したとき（`renderUniverseRecoveryState(文, 再試行の処理)` で出す。画面ごとに作らない） |

## 17. 読み込み中（2種類だけ）
| 場面 | 使うもの | 見た目 |
| :- | :- | :- |
| 中身の形が分かる（一覧・カード・見出し・写真） | `ui-skeleton`（本物と同じ部品と並べてつける。例：`ui-avatar ui-skeleton`） | 本物と同じ形の面がゆっくり光る |
| 形が分からない短い待ち（保存中・準備中・設定の読み込み） | `renderUniverseLoading('〜中…')`（`ui-loading`） | 細い線のくるくると日本語の文（省略時は「読み込み中…」） |

- 番号つきの行（`renderUniverseIndexRows`）を待つ間は `renderUniverseIndexSkeleton(本数)`：行と同じ並び（番号・見出し・説明）の帯。
- 行の一覧（`ui-row`）を待つ間は `renderUniverseRowsSkeleton(本数)`、カードの並びを待つ間は `renderUniverseCardsSkeleton(枚数)`。
- 英語の「LOADING」は出さない。色は指定しない（くるくるは白黒）。
- 文字だけの読み込み表示を置くときも `class="ui-loading"` をつける（くるくるが自動でつく）。
- テスト（`tests/css-structure.test.mjs`）が、古いスケルトン・英語の LOADING・色つきの呼び出しを検査する。
