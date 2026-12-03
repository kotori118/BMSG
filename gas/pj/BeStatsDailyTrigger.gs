/**
 * 記録・総合分析のデータ（R2 の JSON）を毎日作り直すための、GAS の時間トリガー。
 * GitHub の予定実行は混むと遅れたり飛ばされたりするので、GAS から決まった時刻に
 * .github/workflows/bestats.yml を「手動実行」（workflow_dispatch）で頼む。GitHub の予定実行は使わない（ワークフローから外した）。
 *
 * 準備（1回だけ。docs/bestats-setup.md の F）：
 *   1. GitHub で、このリポジトリの「Actions：Read and write」だけを持つトークンを作る
 *   2. GAS の「プロジェクトの設定 > スクリプト プロパティ」に BESTATS_DISPATCH_TOKEN として入れる（チャット・コードには書かない）
 *   3. GAS のエディタで setupBeStatsDailyTrigger を1回実行する（権限の確認が出たら許可）
 * 失敗したとき（トークンの期限切れなど）はエラーにするので、GAS からトリガー失敗のメールが届く。
 */
const BESTATS_DISPATCH_ = Object.freeze({
  REPO: 'kotori118/BMSG',
  WORKFLOW: 'bestats.yml',
  REF: 'main',
  TOKEN_PROPERTY: 'BESTATS_DISPATCH_TOKEN',
  HANDLER: 'runBeStatsDaily',
  // 22 時台（GAS の時間トリガーは指定した1時間のどこかで動く）。Muse の定例（21:37）のあと
  HOUR: 22
});

// トリガーから毎日呼ばれる。手動で実行してもよい（同じデータを作り直すだけ）
function runBeStatsDaily() {
  const token = PropertiesService.getScriptProperties().getProperty(BESTATS_DISPATCH_.TOKEN_PROPERTY);
  if (!token) throw new Error('スクリプト プロパティ ' + BESTATS_DISPATCH_.TOKEN_PROPERTY + ' がありません（docs/bestats-setup.md の F）');
  const url = 'https://api.github.com/repos/' + BESTATS_DISPATCH_.REPO + '/actions/workflows/' + BESTATS_DISPATCH_.WORKFLOW + '/dispatches';
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'},
    // 手動実行の dry_run は既定が true（作るだけ）。毎日の分は R2 に置くので false を渡す
    payload: JSON.stringify({ref: BESTATS_DISPATCH_.REF, inputs: {dry_run: 'false'}}),
    muteHttpExceptions: true
  });
  const code = response.getResponseCode();
  if (code !== 204) throw new Error('GitHub に実行を頼めませんでした（' + code + '）：' + response.getContentText().slice(0, 300));
  return {ok: true, requestedAt: new Date().toISOString()};
}

// 毎日のトリガーを作る（前のものは消してから作るので、何度実行しても1つだけ）
function setupBeStatsDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === BESTATS_DISPATCH_.HANDLER) ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger(BESTATS_DISPATCH_.HANDLER).timeBased().everyDays(1).atHour(BESTATS_DISPATCH_.HOUR).inTimezone('Asia/Tokyo').create();
  return {ok: true, hour: BESTATS_DISPATCH_.HOUR};
}
