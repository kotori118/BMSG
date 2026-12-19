# BE:STATS データ配信のセットアップ手順書

BE:STATS の数字は、毎日 22 時台（日本時間）に、GitHub が「正本のスプレッドシート」を読んで JSON にして、Cloudflare R2 に置きます。
この手順書は、そのために **ご自身で 1 回だけやる作業** です（全部で 4 つ、30〜40 分ほど）。

- 費用はかかりません（Google・GitHub・Cloudflare とも無料の範囲です）。
- 画面の文言は、サービス側の更新で少し違うことがあります。近い名前のボタンを選んでください。
- **鍵（JSON ファイル）や「シークレットアクセスキー」は、チャットやメールに貼らないでください。** GitHub の Secrets に入れるだけです。

必要な物：

| 何を | どこで使う |
| :- | :- |
| サービスアカウントの鍵（JSON ファイル） | 手順 A でできる → 手順 D で GitHub に入れる |
| サービスアカウントのメールアドレス | 手順 A で控える → 手順 B で使う |
| R2 の アカウントID | 手順 C で控える → 手順 D |
| R2 の アクセスキーID と シークレットアクセスキー | 手順 C でできる → 手順 D |

---

## A. Google：スプレッドシートを読むための「ロボット用アカウント」を作る

1. ブラウザで https://console.cloud.google.com/ を開き、Google アカウントでログインします。（利用規約の画面が出たら同意します。）
2. 画面の一番上にあるプロジェクト名のところ（「プロジェクトを選択」）を押し、右上の **「新しいプロジェクト」** を押します。
   - プロジェクト名：`bmsg-bestats`（なんでも構いません）→ **「作成」**。
   - 作成されたら、もう一度上のプロジェクト名を押して、`bmsg-bestats` を選びます。
3. 左上のメニュー（≡）→ **「API とサービス」→「ライブラリ」** を押します。
   - 検索欄に `Google Sheets API` と入れて、出てきた「Google Sheets API」を押し、**「有効にする」** を押します。
4. 左上のメニュー（≡）→ **「API とサービス」→「認証情報」** を押します。
   - 上の **「＋ 認証情報を作成」→「サービス アカウント」** を押します。
   - サービス アカウント名：`bestats-reader` → **「作成して続行」**。
   - 「このサービス アカウントにプロジェクトへのアクセスを許可する」は、何も選ばず **「続行」**。
   - 次の画面も何も入れず **「完了」**。
5. 認証情報の一覧に、`bestats-reader@…iam.gserviceaccount.com` というメールアドレスができています。
   - **このメールアドレスを控えてください**（手順 B で使います）。
   - そのメールアドレスを押します。
6. 上のタブから **「キー」** を押し、**「鍵を追加」→「新しい鍵を作成」** を押します。
   - 形式は **「JSON」** → **「作成」**。
   - `bmsg-bestats-….json` というファイルが、パソコンにダウンロードされます。**これがサービスアカウントの鍵です。** 手順 D で使うまで、大事に取っておいてください。

> もし「鍵の作成が組織のポリシーで禁止されています」と出たら、そこで止めて、その画面を教えてください。

## B. Google：5 つのスプレッドシートを、ロボットに共有する

次の 5 つのスプレッドシートを、1 つずつ開いて、手順 A-5 で控えたメールアドレスに **「閲覧者」** で共有します。

| スプレッドシート | 開くリンク |
| :- | :- |
| BE:FIRST｜指標データDB | https://docs.google.com/spreadsheets/d/1a-ueC2ucNf_kUBd8flv0gVc__oIo4KuKDDgXSg5x4mw/edit |
| BE:FIRST｜YouTube | https://docs.google.com/spreadsheets/d/1xrhycLduVLkyNE7RbmP0iJfua4a6c7ygfctUWD6hWiU/edit |
| BE:FIRST｜TV番組 | https://docs.google.com/spreadsheets/d/1yqWMx4VEMHrWtEfgph0-h13bxZ7tMKUbJIQtpLNGtGY/edit |
| BF_記録（ライブ。2026-12-19 に BE:FIRST｜ライブ から移した） | https://docs.google.com/spreadsheets/d/1COEhyVsl34l8y1i5xf-DqoOk7i10FldKNGnOizvLckI/edit |
| BMSG _Universe_DB（Universe Core） | https://docs.google.com/spreadsheets/d/1-1AY6-BACOaGW3HIgYS0UjFMPSh-cjvYMMnJ_UYoRFY/edit |

それぞれ、次のようにします。

1. リンクを開き、右上の **「共有」** を押します。
2. 「ユーザーやグループを追加」の欄に、控えたメールアドレスを貼ります。
3. 右側の権限が **「閲覧者」** になっていることを確認します。（「編集者」にはしないでください。）
4. **「通知」のチェックを外します**（ロボットにはメールが届かないため）。
5. **「共有」**（または「送信」）を押します。

> 5 つ目（Universe Core）は、ファイル全体が見える共有になります。ロボットは `06_Songs` の曲名と発売日だけを読みます（読み取り専用）。

## C. Cloudflare：R2 に書き込むための鍵を作る

1. https://dash.cloudflare.com/ にログインし、左のメニューから **「R2 オブジェクト ストレージ」**（R2）を押します。
2. 右側に **「アカウント ID」** が出ています。**これを控えてください**（32 文字ほどの英数字）。
   - 見つからないときは、バケット `bmsg-bestats-json` を開き、「設定」にある **S3 API** の URL `https://【ここ】.r2.cloudflarestorage.com` の【ここ】の部分です。
3. R2 の画面の右側（または上）にある **「API を管理」**（「R2 API トークンを管理」）を押します。
4. **「API トークンを作成」** を押します。
   - トークン名：`bestats-writer`
   - 権限：**「オブジェクトの読み取りと書き込み」**（Object Read & Write）
   - 対象バケット：**「特定のバケットのみに適用」→ `bmsg-bestats-json`** を選びます。
   - 下の **「API トークンを作成」** を押します。
5. 次の画面に、次の 2 つが出ます。**この画面を閉じると二度と表示されません。** 先に手順 D の画面を別のタブで開いておくと安心です。
   - **アクセス キー ID**
   - **シークレット アクセス キー**
   - （「トークンの値」や「エンドポイント URL」は使いません。）

> ここで「Workers Paid」などの有料プランへの案内が出ても、**押さないでください。** 無料のままで動きます。

## D. GitHub：鍵を「Secrets」に入れる

1. https://github.com/kotori118/BMSG/settings/secrets/actions を開きます。
2. **「New repository secret」** を押します。
3. 次の 4 つを、**名前は一字一句そのまま**、1 つずつ登録します（Name に名前、Secret に値を貼り、「Add secret」）。

| Name（そのまま） | Secret（貼る値） |
| :- | :- |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | 手順 A-6 でダウンロードした JSON ファイルを、メモ帳（Mac ならテキストエディット）で開き、**中身を全部**コピーして貼る |
| `R2_ACCOUNT_ID` | 手順 C-2 のアカウント ID |
| `R2_ACCESS_KEY_ID` | 手順 C-5 のアクセス キー ID |
| `R2_SECRET_ACCESS_KEY` | 手順 C-5 のシークレット アクセス キー |

4. 4 つ並んだら完了です。登録後は、ダウンロードした JSON ファイルを削除して構いません（必要になれば、手順 A-6 で作り直せます）。

---

## E. 動かして確かめる

> この作業は、コード（`.github/workflows/bestats.yml` など）が `main` に入ってからになります。まだなら、私に「main に入れて」と伝えてください。

### E-1. まず「作るだけ」で試す（R2 には送りません）

1. https://github.com/kotori118/BMSG/actions を開きます。
2. 左の一覧から **「BE:STATS data」** を押します。
3. 右側の **「Run workflow」** を押します。
4. **「作るだけで、R2 には送らない」にチェックが入ったまま**、緑の **「Run workflow」** を押します。
5. 数十秒後に、一覧に黄色（実行中）→ 緑のチェック（成功）が出ます。
6. その実行の名前を押し、**「build」→「Build and upload」** を押すと、次のような表示があります。

```
作りました（…/bestats-out）。データの最終日 2026-11-28
  metrics.json: 1950 件, … バイト
  youtube.json: … 件
  …
--upload が無いので、R2 には送っていません。
```

   「注意:」で始まる行が出たら、そのまま私に見せてください（データの小さな不整合のお知らせです）。

### E-2. 本番：R2 に置く

1. 同じように **「Run workflow」** を押し、今度は **チェックを外して** 実行します。
2. 緑になったら、ブラウザで次を開きます。

   https://pub-8a6efe7a6b2148ea98d189fb30dce283.r2.dev/manifest.json

   `version`・`dataEnd`・`files` が書かれた文字が出れば成功です。
3. アプリ（https://bmsg-8sc.pages.dev/?page=bestats）を開くと、本物のデータで表示されます。（画面の側が `main` に入っている必要があります。）

### E-3. 毎日の自動実行

- 毎日 22 時台（日本時間）に、GAS の時間トリガーが GitHub に実行を頼みます（準備は下の **F**）。GitHub 自身の予定実行は、混むと遅れたり飛ばされたりするので使いません。**F の準備が済むまでは、毎日の自動実行はありません**（手動の「Run workflow」で dry_run を外せば、いつでも作れます）。
- **失敗したときにメールで知らせてもらう設定**（おすすめ）：https://github.com/settings/notifications を開き、「Actions」のところで **「Send notifications for failed workflows only」**（失敗したときだけ通知）にチェックを入れます。

---

## F. 毎日の実行を GAS から頼む（1 回だけ。デプロイのあと）

GitHub の予定実行は当てにならない（12 月初めは 1 日 2 回のはずが数日に 1 回だった）ので、GAS の時間トリガーから頼みます。コードは `gas/pj/BeStatsDailyTrigger.gs`。

1. https://github.com/settings/personal-access-tokens/new を開きます（「Fine-grained token」）。
2. 次のように入れて、一番下の「Generate token」を押します。
   - **Token name**：`BMSG 毎日の記録データ`
   - **Expiration**：選べるいちばん長い期間（切れたら作り直して 4 を繰り返します）
   - **Repository access**：「Only select repositories」→ `kotori118/BMSG` だけ
   - **Permissions** → Repository permissions → **Actions** を「**Read and write**」（ほかは触らない）
3. 出てきたトークン（`github_pat_` で始まる文字）をコピーします。**この画面を閉じると二度と見られません。チャットには貼らないでください。**
4. GAS のエディタを開き、左の歯車「プロジェクトの設定」→ 一番下「スクリプト プロパティ」→「スクリプト プロパティを追加」。
   - プロパティ：`BESTATS_DISPATCH_TOKEN`
   - 値：3 でコピーしたトークン →「スクリプト プロパティを保存」
5. エディタの左「エディタ」で `BeStatsDailyTrigger.gs` を開き、上の関数の選び欄で **`setupBeStatsDailyTrigger`** を選んで「実行」。権限の確認が出たら、自分のアカウントを選んで許可します（「外部サービスへの接続」「トリガーの管理」）。
6. 確かめ：同じ欄で **`runBeStatsDaily`** を選んで「実行」。GitHub の Actions 画面に、新しい「BE:STATS data」の実行（手動・`main`）が出れば完了です。左の時計「トリガー」に `runBeStatsDaily`（日タイマー・午後 10 時〜11 時）が 1 つあることも確認します。

> 失敗したとき（トークンの期限切れなど）は、GAS から「トリガーの失敗」のメールが届きます。そのときは 1〜4 でトークンを作り直して、値を入れ替えます。

## うまくいかないとき（よくある原因）

実行が赤（失敗）になったら、その実行の「Build and upload」を開き、一番下の「失敗: …」の行を見ます。

| 表示 | 原因と直し方 |
| :- | :- |
| `環境変数 … がありません` | 手順 D の名前の打ち間違い。Secret の名前を確認します。 |
| `Google の認証に失敗` | `GOOGLE_SERVICE_ACCOUNT_JSON` の貼り付けが途中で切れている。JSON の `{` から最後の `}` まで全部です。 |
| `シートを読めませんでした … 403` / `404`（閲覧者…） | そのスプレッドシートが、ロボットに共有されていません。手順 B をやり直します（メールアドレスの打ち間違いにも注意）。 |
| `Google Sheets API has not been used … disabled` | 手順 A-3 の「有効にする」を押していません。 |
| `R2 への書き込みに失敗 … 403` | R2 のトークンの権限かバケットが違います。手順 C-4 をやり直します。 |
| `配信しません: … の件数が0` | 正本のシートの中身が空、またはシート名・列名が変わっています。私に見せてください。 |
| `前回と比べて不自然なので、上書きしません` | データが急に半分以下になった等の安全装置です。シートの状態を確認し、問題なければ私に伝えてください。 |

> 失敗しても、R2 の前日のデータはそのまま残ります（画面が壊れることはありません）。

## 新しい CD が出たとき（BE:FIRSTのリリース）

- CD の一覧は Universe DB のタブ「12_Releases」です（CDTitle・Form・ReleaseDate）。Universe の管理ページ「楽曲・歌詞 ＞ BE:FIRSTのリリース」で追加・修正できます。
- BE:FIRST の曲を登録するとき、CD を一覧から選ぶと形態・リリース日が入ります。一覧に無いときは「新しいCD」を選ぶと、曲と一緒に CD も足されます。
- 出来事の「リリース」は、CD ごとに 1 つです。CD の発売日より前に公開された曲は「曲名（先行）」として別に出ます。
- 足し忘れても止まりません。仮に表題曲の日付で表示し、毎日の実行のログに「BE:FIRSTのリリースに足してください」と出ます。

## しないこと

- R2 や Cloudflare の **有料プランへの変更**（Workers Paid など）。
- 鍵（JSON ファイル・シークレットアクセスキー・GitHub のトークン）を、チャット・メール・GitHub のコードに貼ること。
- スプレッドシートを「編集者」で共有すること（必ず「閲覧者」）。

## 仕組み（メモ）

- 実行するコード：`scripts/bestats/build.mjs`（変換は `scripts/bestats/lib/transform.mjs`）。自動実行の設定：`.github/workflows/bestats.yml`（毎日の頼み役は GAS の `gas/pj/BeStatsDailyTrigger.gs`）。
- 7 つのデータ（`metrics` `youtube` `tv` `live` `songs` `events` `anniversaries`）を先に置き、最後に `manifest.json` を置きます。途中で止まっても、前日の版が見えます。
- 置き場の URL を変える（カスタムドメインにする）ときは、`web/config.js` の `BMSG_BESTATS_URL` の 1 行と、`scripts/bestats/config.mjs` の `PUBLIC_URL` を直します。
