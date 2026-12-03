import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// gas/pj/BeStatsDailyTrigger.gs：GAS の時間トリガーから GitHub の bestats.yml を手動実行で頼む
const src = fs.readFileSync(new URL('../gas/pj/BeStatsDailyTrigger.gs', import.meta.url), 'utf8');

function load({ token = 'TOKEN', code = 204, triggers = [] } = {}) {
  const calls = { fetch: [], deleted: [], created: [] };
  const builder = {
    _: {},
    timeBased() { return this; },
    everyDays(n) { this._.days = n; return this; },
    atHour(h) { this._.hour = h; return this; },
    inTimezone(z) { this._.tz = z; return this; },
    create() { calls.created.push({ ...this._ }); return {}; }
  };
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'BESTATS_DISPATCH_TOKEN' ? token : null) }) },
    UrlFetchApp: { fetch(url, opt) { calls.fetch.push({ url, opt }); return { getResponseCode: () => code, getContentText: () => 'Bad credentials' }; } },
    ScriptApp: {
      getProjectTriggers: () => triggers.map((h) => ({ getHandlerFunction: () => h, h })),
      deleteTrigger: (t) => calls.deleted.push(t.h),
      newTrigger: (h) => { builder._ = { handler: h }; return builder; }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, calls };
}

test('毎日の実行：main で dry_run を false にして bestats.yml を頼む（トークンは見出しで送る）', () => {
  const { ctx, calls } = load();
  assert.equal(ctx.runBeStatsDaily().ok, true);
  assert.equal(calls.fetch.length, 1);
  const { url, opt } = calls.fetch[0];
  assert.equal(url, 'https://api.github.com/repos/kotori118/BMSG/actions/workflows/bestats.yml/dispatches');
  assert.equal(opt.method, 'post');
  assert.equal(opt.headers.Authorization, 'Bearer TOKEN');
  assert.deepEqual(JSON.parse(opt.payload), { ref: 'main', inputs: { dry_run: 'false' } });
});

test('毎日の実行：トークンが無い・GitHub が断ったときはエラー（GAS から失敗のメールが届く）', () => {
  assert.throws(() => load({ token: null }).ctx.runBeStatsDaily(), /BESTATS_DISPATCH_TOKEN/);
  assert.throws(() => load({ code: 401 }).ctx.runBeStatsDaily(), /401/);
});

test('トリガーの準備：前の分だけ消して、毎日 22 時台（日本時間）のものを1つ作る', () => {
  const { ctx, calls } = load({ triggers: ['runBeStatsDaily', 'otherJob', 'runBeStatsDaily'] });
  ctx.setupBeStatsDailyTrigger();
  assert.deepEqual(calls.deleted, ['runBeStatsDaily', 'runBeStatsDaily']);
  assert.deepEqual(calls.created, [{ handler: 'runBeStatsDaily', days: 1, hour: 22, tz: 'Asia/Tokyo' }]);
});

test('トークンはコードに書かない', () => {
  assert.doesNotMatch(src, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_/);
});
