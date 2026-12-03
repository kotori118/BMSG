import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

// 画面に触らない計算（web/partials/BeStatsCalc.html の <script>）をそのまま動かす
const file = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'web', 'partials', 'BeStatsCalc.html');
const source = fs.readFileSync(file, 'utf8').replace(/^<script>\n?/, '').replace(/<\/script>\s*$/, '');
const names = ['bsAddDays', 'bsDaysBetween', 'bsSeries', 'bsValueOn', 'bsFormatCount', 'bsFormatSigned', 'bsFormatPercent', 'bsMilestonesUpTo', 'bsMilestoneLabel', 'bsNotableMoves', 'bsRange', 'bsLast30', 'bsDayChange', 'bsAfter30', 'bsSeasonStats', 'bsYearlyAverages', 'bsEventsInRange', 'bsActivityItems', 'bsContentRange', 'bsBucketize', 'bsBucketLabel', 'bsCountBy', 'bsTvSongRanking', 'bsLiveSongRanking', 'bsSetlistMarks', 'bsGenreStats', 'bsMatrixSymbol', 'bsNormalizeRows', 'bsSongExposures', 'bsExposureCount', 'bsAfterRelease', 'bsSongWindows', 'bsLongTerm', 'bsSelectionStats', 'bsSongRecords', 'bsSongJourney', 'bsSongYearly', 'bsSongRanks', 'bsSongList', 'bsExtractTags', 'bsIsHiddenVideo', 'bsShortTagStats', 'bsGenreOrder', 'bsDaysText', 'bsSpanText', 'bsLinkCheck', 'bsMemberPairs', 'bsAnniversariesOn', 'bsSongRankings', 'bsVideoSongIds', 'bsPartTargets', 'bsEvenness', 'bsFormMatch', 'bsSongRows', 'bsSongShortTags', 'bsMemberTagYears', 'bsMemberSummary', 'bsEvenType', 'bsSongParts', 'bsPartPairs', 'bsReleasePeriods', 'bsCreators', 'bsShareGap', 'bsOverviewUnits', 'bsOverviewRange', 'bsMonthList', 'bsActivityDates', 'bsMonthlyCounts', 'bsRangeCounts', 'bsMonthEndValues', 'bsValueAtOrBefore', 'bsMetricChange', 'bsMetricAroundReleases', 'bsSongFilter', 'bsPeriodSongs', 'bsPartsAverage', 'bsLastPerformed', 'bsShareAndStage', 'bsPartSongsIn', 'bsPartsByPeriod', 'bsEvenPoints', 'bsOpeningGrid', 'bsSongKind', 'bsCreatorsIn', 'bsCreatorSummary', 'bsMemberCredits'];
const context = vm.createContext({});
vm.runInContext(source + `\nthis.api = {${names.join(',')}};`, context);
const api = context.api;

const daily = (id, start, values) => values.map((v, i) => ({date: api.bsAddDays(start, i), [id]: v}));

test('数の出し方：万・億・桁区切り・符号・率', () => {
  assert.equal(api.bsFormatCount(1805124481), '18.1億');
  assert.equal(api.bsFormatCount(1204000), '120.4万');
  assert.equal(api.bsFormatCount(9999), '9,999');
  assert.equal(api.bsFormatCount(null), '0');
  assert.equal(api.bsFormatSigned(1234), '+1,234');
  assert.equal(api.bsFormatSigned(-567), '−567');
  assert.equal(api.bsFormatSigned(33000), '+3.3万');
  assert.equal(api.bsFormatPercent(0.0833), '+8.33%');
  assert.equal(api.bsFormatPercent(-0.05), '−5.00%');
});

test('節目：人は10万・50万・100万のあと50万ごと、回は1,000万・5,000万・1億のあと1億ごと', () => {
  assert.deepEqual(Array.from(api.bsMilestonesUpTo('人', 2600000)), [100000, 500000, 1000000, 1500000, 2000000, 2500000]);
  assert.deepEqual(Array.from(api.bsMilestonesUpTo('回', 220000000)), [10000000, 50000000, 100000000, 200000000]);
  assert.equal(api.bsMilestoneLabel(2500000, '人'), '250万人');
  assert.equal(api.bsMilestoneLabel(10000000, '回'), '1,000万回');
  assert.equal(api.bsMilestoneLabel(1800000000, '回'), '18億回');
});

const people = {id: 'subs', name: '登録者', media: 'youtube', unit: '人'};

test('注目の動き：7日以内に初めて節目を越えたものだけ', () => {
  // 7日の窓は 2026-11-23〜2026-11-29。11-25 に 100万人を越える
  const d = daily('subs', '2026-11-23', [990000, 995000, 1000500, 1002000, 1003000, 1004000, 1005000]);
  const moves = api.bsNotableMoves([people], d, '2026-11-29');
  assert.equal(moves.length, 1);
  assert.equal(moves[0].headline, '100万人に到達');
  assert.equal(moves[0].date, '2026-11-25');
});

test('注目の動き：窓の外・最初の観測日・一度越えたあと戻って再び越えた場合は入れない', () => {
  const old = daily('subs', '2026-11-01', [990000, 1001000, 1002000, 1003000, 1004000, 1005000, 1006000, 1007000, 1008000, 1009000, 1010000, 1011000, 1012000, 1013000, 1014000, 1015000, 1016000, 1017000, 1018000, 1019000, 1020000, 1021000, 1022000, 1023000, 1024000, 1025000, 1026000, 1027000, 1028000]);
  assert.equal(api.bsNotableMoves([people], old, '2026-11-29').filter((m) => m.kind === 'milestone').length, 0);
  const first = daily('subs', '2026-11-29', [1500000]);
  assert.equal(api.bsNotableMoves([people], first, '2026-11-29').length, 0);
  const dip = daily('subs', '2026-11-20', [1001000, 999000, 998000, 997000, 996000, 995000, 994000, 1002000, 1003000, 1004000]);
  assert.equal(api.bsNotableMoves([people], dip, '2026-11-29').filter((m) => m.kind === 'milestone').length, 0);
});

test('注目の動き：30日で3%以上の伸び。30日前の値が無ければ対象外。増加率の高い順', () => {
  const a = {id: 'a', name: 'A', media: 'x', unit: '人'};
  const b = {id: 'b', name: 'B', media: 'x', unit: '人'};
  const c = {id: 'c', name: 'C', media: 'x', unit: '人'};
  const rows = [];
  for (let i = 0; i <= 30; i++) {
    const row = {date: api.bsAddDays('2026-10-30', i)};
    row.a = i === 0 ? 100000 : 100000 + i * 100;       // +3.0%
    row.b = i === 0 ? 100000 : 100000 + i * 200;       // +6.0%
    row.c = i === 0 ? null : 100000 + i * 50;          // 30日前が欠測
    rows.push(row);
  }
  const moves = api.bsNotableMoves([a, b, c], rows, '2026-11-29');
  assert.deepEqual(Array.from(moves.map((m) => m.metric.id)), ['b', 'a']);
  assert.equal(moves[0].headline, '直近30日で +6.00%');
});

test('注目の動き：最大5件、節目が先', () => {
  const metrics = Array.from({length: 7}, (_, i) => ({id: 'm' + i, name: 'M' + i, media: 'x', unit: '人'}));
  const rows = [];
  for (let i = 0; i <= 30; i++) {
    const row = {date: api.bsAddDays('2026-10-30', i)};
    metrics.forEach((m, k) => { row[m.id] = 730000 + i * 10000 + k * 1000; }); // 100万人を 11-26 ごろに越える
    rows.push(row);
  }
  const moves = api.bsNotableMoves(metrics, rows, '2026-11-29');
  assert.ok(moves.length <= 5);
  assert.equal(moves.filter((m) => m.kind === 'milestone').length > 0, true);
  const firstGrowth = moves.findIndex((m) => m.kind === 'growth');
  if (firstGrowth >= 0) assert.ok(moves.slice(0, firstGrowth).every((m) => m.kind === 'milestone'));
});

test('期間：年を選ぶとその年の範囲、期間ボタンは最終日から', () => {
  assert.deepEqual({...api.bsRange('2024-01-01', '2026-11-29', '90', '')}, {from: '2026-09-01', to: '2026-11-29'});
  assert.deepEqual({...api.bsRange('2024-01-01', '2026-11-29', 'all', '')}, {from: '2024-01-01', to: '2026-11-29'});
  assert.deepEqual({...api.bsRange('2024-01-01', '2026-11-29', '30', '2025')}, {from: '2025-01-01', to: '2025-12-31'});
  assert.deepEqual({...api.bsRange('2024-01-01', '2026-11-29', '30', '2026')}, {from: '2026-01-01', to: '2026-11-29'});
  assert.deepEqual({...api.bsRange('2026-11-20', '2026-11-29', '90', '')}, {from: '2026-11-20', to: '2026-11-29'});
});

test('増減：直近30日・前日比・後30日。欠測は補わない', () => {
  const rows = [];
  for (let i = 0; i <= 60; i++) rows.push({date: api.bsAddDays('2026-10-01', i), v: 1000 + i * 10});
  const s = api.bsSeries(rows, 'v');
  assert.deepEqual({...api.bsLast30(s)}, {delta: 300, rate: 300 / 1300});
  assert.equal(api.bsDayChange(s), 10 / 1590);
  // 出来事の日 d：V(d+29) − V(d−1)
  assert.deepEqual({...api.bsAfter30(s, '2026-10-11')}, {delta: (1000 + 39 * 10) - (1000 + 9 * 10), rate: 300 / 1090, partial: false, days: 30});
  // 30日たっていない：最終日まで、途中の日数つき（最終日の出来事は1日）
  assert.deepEqual({...api.bsAfter30(s, '2026-11-30')}, {delta: 10, rate: 10 / 1590, partial: true, days: 1});
  assert.equal(api.bsAfter30(s, '2026-12-05'), null);
  // 最終日を超える出来事は最終日まで
  assert.equal(api.bsAfter30(s, '2026-11-20').delta, (1000 + 60 * 10) - (1000 + 49 * 10));
  // 前日が欠測なら null
  const gap = rows.filter((r) => r.date !== '2026-10-10');
  assert.equal(api.bsAfter30(api.bsSeries(gap, 'v'), '2026-10-11'), null);
});

test('年ごとの平均と出来事の一覧', () => {
  const rows = [{date: '2025-12-30', v: 10}, {date: '2025-12-31', v: 20}, {date: '2026-01-01', v: 100}];
  assert.deepEqual(Array.from(api.bsYearlyAverages(api.bsSeries(rows, 'v')), (y) => ({...y})), [{year: '2025', avg: 15}, {year: '2026', avg: 100}]);
  const events = [{date: '2026-01-10', kind: 'release', name: 'A'}, {date: '2025-11-10', end: '2026-01-05', kind: 'year_end', name: '年末'}, {date: '2026-03-01', kind: 'tv', name: 'B'}];
  assert.deepEqual(Array.from(api.bsEventsInRange(events, '2026-01-01', '2026-02-01'), (e) => e.name), ['A', '年末']);
});

test('直近の活動：Shorts は入れない。今日より後が予定', () => {
  const data = {
    tv: {programs: [{programId: 'P', name: '番組'}], appearances: [{date: '2026-11-01', programId: 'P'}]},
    live: {shows: [{date: '2026-12-10', title: 'ツアー', venue: '会場'}]},
    youtube: {videos: [{date: '2026-11-10', title: '動画', type: 'normal'}, {date: '2026-11-11', title: 'ショート', type: 'shorts'}]},
  };
  const r = api.bsActivityItems(data, '2026-11-28');
  assert.deepEqual(Array.from(r.planned, (i) => i.type), ['LIVE']);
  assert.deepEqual(Array.from(r.done, (i) => i.title), ['動画', '番組']);
});

test('コンテンツ：期間の範囲と月ごと・年ごとの棒', () => {
  assert.deepEqual({...api.bsContentRange('all', '2026-11-29', '2025-11-05')}, {from: '2025-11-05', to: '2026-11-29'});
  assert.deepEqual({...api.bsContentRange('365', '2026-11-29', '2021-01-01')}, {from: '2025-11-30', to: '2026-11-29'});
  assert.deepEqual({...api.bsContentRange('2026', '2026-11-29', '2021-01-01')}, {from: '2026-01-01', to: '2026-11-29'});
  const items = [{date: '2025-12-31'}, {date: '2026-01-02'}, {date: '2026-01-20'}, {date: '2026-03-05'}, {date: '2027-01-01'}];
  const m = api.bsBucketize(items, '2025-12-01', '2026-03-31', 'month');
  assert.deepEqual(Array.from(m.months), ['2025-12', '2026-01', '2026-02', '2026-03']);
  assert.deepEqual(Array.from(m.totals), [1, 2, 0, 1]);
  assert.equal(m.total, 4);
  const y = api.bsBucketize(items, '2025-01-01', '2026-12-31', 'year');
  assert.deepEqual(Array.from(y.totals), [1, 3]);
  assert.equal(api.bsBucketLabel('2026', 'year', '2026-11-29'), '2026（11月まで）');
  assert.equal(api.bsBucketLabel('2025', 'year', '2026-11-29'), '2025');
  assert.equal(api.bsBucketLabel('2026-01', 'month', '2026-11-29'), '26/01');
});

test('コンテンツ：積み上げ（通常動画とShorts）', () => {
  const items = [{date: '2026-01-02', type: 'normal'}, {date: '2026-01-03', type: 'shorts'}, {date: '2026-01-04', type: 'shorts'}];
  const m = api.bsBucketize(items, '2026-01-01', '2026-01-31', 'month', (v) => v.type);
  assert.deepEqual(Array.from(m.keys), ['normal', 'shorts']);
  assert.deepEqual(Array.from(m.counts.normal), [1]);
  assert.deepEqual(Array.from(m.counts.shorts), [2]);
});

test('コンテンツ：TV・ライブの披露曲ランキングは期間内、ライブは披露集計対象のみ・同じ公演は1回', () => {
  const apps = [{date: '2026-01-01', songs: [{songId: '1'}, {songId: '2'}]}, {date: '2026-02-01', songs: [{songId: '1'}]}, {date: '2020-01-01', songs: [{songId: '9'}]}];
  const tv = api.bsTvSongRanking(apps, '2026-01-01', '2026-12-31', (id) => '曲' + id);
  assert.deepEqual(Array.from(tv, (r) => [r.title, r.count]), [['曲1', 2], ['曲2', 1]]);
  const shows = [
    {date: '2026-05-01', setlist: [{songId: '1', title: 'A', counted: true}, {songId: '1', title: 'A', counted: true}, {songId: '2', title: 'B', counted: false}]},
    {date: '2026-05-02', setlist: [{songId: '1', title: 'A', counted: true}]},
  ];
  const live = api.bsLiveSongRanking(shows, '2026-01-01', '2026-12-31');
  assert.deepEqual(Array.from(live, (r) => [r.title, r.count]), [['A', 2]]);
});

test('コンテンツ：曲順（OP・MAINラスト・アンコール）', () => {
  const setlist = [
    {order: 3, title: 'C', section: 'MAIN'}, {order: 1, title: 'A', section: 'MAIN'}, {order: 2, title: 'B', section: 'MAIN'},
    {order: 4, title: 'E1', section: 'ENCORE'}, {order: 5, title: 'E2', section: 'ENCORE'},
  ];
  const marks = api.bsSetlistMarks(setlist);
  assert.equal(marks.op, 'A'); assert.equal(marks.mainLast, 'C'); assert.deepEqual(Array.from(marks.encore), ['E1', 'E2']);
  assert.equal(api.bsSetlistMarks([]), null);
  assert.deepEqual(Array.from(api.bsSetlistMarks([{order: 1, title: 'A', section: 'MAIN'}]).encore), []);
});

test('コンテンツ：ジャンル別と出演履歴の記号', () => {
  const videos = [
    {genre: 'Vlog', type: 'normal', date: '2025-01-01'}, {genre: 'Vlog', type: 'normal', date: '2026-01-01'},
    {genre: '楽曲関連Short', type: 'shorts', date: '2026-02-01'},
  ];
  const stats = api.bsGenreStats(videos);
  assert.deepEqual(Array.from(stats, (g) => [g.genre, g.total, g.normal, g.shorts]), [['Vlog', 2, 2, 0], ['楽曲関連Short', 1, 0, 1]]);
  assert.equal(Math.round(stats[0].share * 100), 67);
  assert.deepEqual({...stats[0].byYear}, {2025: 1, 2026: 1});
  assert.deepEqual(['○', '×', '予', '？', ''].map(api.bsMatrixSymbol), ['○', '×', '予', '－', '－']);
});

test('つながり：範囲の最初の日を100にそろえる（最初が欠測なら最初に値がある日）', () => {
  const rows = [{a: 200, b: null}, {a: 220, b: 50}, {a: null, b: 100}];
  const round = (list) => Array.from(list, (v) => (v === null ? null : Math.round(v * 100) / 100));
  assert.deepEqual(round(api.bsNormalizeRows(rows, 'a')), [100, 110, null]);
  assert.deepEqual(round(api.bsNormalizeRows(rows, 'b')), [null, 100, 200]);
  assert.deepEqual(Array.from(api.bsNormalizeRows([{a: null}], 'a')), [null]);
});

const songsList = [
  {SongID: '1', Title: 'A', ReleaseDate: '2025-01-01'},
  {SongID: '2', Title: 'B', ReleaseDate: '2026-11-20'},
  {SongID: '3', Title: 'C', ReleaseDate: '2025-06-01'},
];
const exposureData = {
  tv: {appearances: [{date: '2025-01-10', songs: [{songId: '1'}]}, {date: '2026-03-01', songs: [{songId: '1'}, {songId: '9'}]}]},
  live: {shows: [{date: '2025-01-20', setlist: [{songId: '1', counted: true}, {songId: '1', counted: true}, {songId: '3', counted: false}]}]},
  youtube: {videos: [{date: '2025-01-05', songId: '1', type: 'normal'}, {date: '2025-01-06', songId: '1', type: 'shorts'}, {date: '2025-06-02', songId: '3', type: 'normal'}]},
};

test('つながり：曲ごとの露出（ライブは同じ公演で1回、対象の曲だけ）', () => {
  const ex = api.bsSongExposures(songsList, exposureData);
  assert.deepEqual({...api.bsExposureCount(ex['1'], '2025-01-01', '2025-12-31')}, {tv: 1, live: 1, normal: 1, shorts: 1, total: 4});
  assert.equal(ex['9'], undefined);
  assert.equal(api.bsExposureCount(ex['3'], '2025-06-01', '2025-12-31').live, 0);
});

test('つながり：発売後の順位は期間が終わった曲だけ。終わっていない曲は pending', () => {
  const ex = api.bsSongExposures(songsList, exposureData);
  const r = api.bsAfterRelease(songsList, ex, 30, '2026-11-29');
  assert.deepEqual(Array.from(r.ranked, (x) => x.song.Title), ['A', 'C']);
  assert.equal(r.ranked[0].counts.total, 4);
  assert.deepEqual(Array.from(r.pending), ['B']);
  const w = api.bsSongWindows(songsList[1], ex['2'], [30, 90, 365], '2026-11-29');
  assert.deepEqual(Array.from(w, (x) => x.complete), [false, false, false]);
});

test('つながり：長期は2年目以降が来た曲だけ。選曲は組み合わせ・多い順・ご無沙汰・未披露', () => {
  const ex = api.bsSongExposures(songsList, exposureData);
  const rows = api.bsLongTerm(songsList, ex, '2026-11-29');
  assert.deepEqual(Array.from(rows, (r) => [r.song.Title, r.first, r.later]), [['A', 2, 1], ['C', 0, 0]]);
  const sel = JSON.parse(JSON.stringify(api.bsSelectionStats(songsList, ex, '0000-01-01', '2026-11-29', '2026-11-29', 90)));
  const titles = (list) => list.map((x) => x.song.Title);
  assert.deepEqual(titles(sel.buckets.both), ['A']);
  assert.deepEqual(titles(sel.buckets.none), ['B', 'C']);
  assert.deepEqual(sel.top.map((x) => [x.song.Title, x.tv, x.live]), [['A', 2, 1]]);
  assert.deepEqual(sel.dormant, [{song: songsList[0], last: '2026-03-01', kind: 'tv', days: 273}]);
  assert.deepEqual(sel.never.map((x) => [x.song.Title, x.days]), [['B', 9], ['C', 546]]);
  // 期間を絞ると件数と組み合わせが変わる。まだ発売していない曲は入らない。ご無沙汰は minGap 日以上だけ
  const later = JSON.parse(JSON.stringify(api.bsSelectionStats(songsList, ex, '2026-01-01', '2026-11-29', '2026-11-29', 300)));
  assert.deepEqual(titles(later.buckets.tvOnly), ['A']);
  assert.deepEqual(later.dormant, []);
  assert.equal(JSON.parse(JSON.stringify(api.bsSelectionStats(songsList, ex, '0000-01-01', '2026-11-01', '2026-11-01', 0))).rows.length, 2);
});

const songData = {
  tv: {programs: [{programId: 'P', name: '番組'}], appearances: [{date: '2025-02-01', programId: 'P', songs: [{songId: '1'}]}, {date: '2025-09-01', programId: 'P', songs: [{songId: '1'}]}]},
  live: {shows: [{date: '2025-03-01', title: 'ツアー', slot: '昼公演', venue: '会場', setlist: [{songId: '1', counted: true}, {songId: '1', counted: true}]}, {date: '2025-04-01', title: 'ツアー', setlist: [{songId: '1', counted: false}]}]},
  youtube: {videos: [
    {date: '2025-01-05', songId: '1', type: 'normal', genre: 'MV・パフォーマンス', title: 'MV'}, {date: '2025-01-03', songId: '1', type: 'normal', genre: 'Behind', title: 'BTS'},
    {date: '2025-01-04', songId: '1', type: 'normal', genre: 'MV・パフォーマンス', title: 'MV2'}, {date: '2025-01-06', songId: '1', type: 'shorts', genre: '楽曲関連Short', title: 'S'},
    {date: '2025-01-06', songId: '2', type: 'normal', genre: 'Vlog', title: '別の曲'},
  ]},
};

test('楽曲：記録・あゆみ・年ごとの数', () => {
  const r = api.bsSongRecords('1', songData);
  assert.deepEqual(Array.from(r.tv, (x) => x.date), ['2025-09-01', '2025-02-01']);
  assert.equal(r.tv[0].title, '番組');
  assert.equal(r.live.length, 1);
  assert.equal(r.live[0].detail, '昼公演　会場');
  assert.deepEqual([r.normal.length, r.shorts.length], [3, 1]);
  const j = JSON.parse(JSON.stringify(api.bsSongJourney({ReleaseDate: '2025-01-03'}, r, '2025-12-31', 9)));
  assert.equal(j.base, '2025-01-04');
  assert.equal(j.baseKind, 'MV');
  assert.deepEqual(j.steps.map((x) => [x.days, x.label]), [[-1, '発売'], [-1, 'Behind'], [0, 'MV公開'], [2, 'Short スタート'], [28, 'TV初披露'], [56, 'ライブ初披露'], [240, '最新']]);
  assert.equal(j.steps.at(-1).note, 'TV　番組');
  const cut = JSON.parse(JSON.stringify(api.bsSongJourney({ReleaseDate: '2025-01-03'}, r, '2025-12-31', 6)));
  assert.deepEqual(cut.steps.map((x) => x.label), ['発売', 'MV公開', 'Short スタート', 'TV初披露', 'ライブ初披露', '最新']);
  assert.equal(api.bsSongJourney({ReleaseDate: ''}, {tv: [], live: [], normal: [], shorts: []}, '2025-12-31', 9), null);
  const y = JSON.parse(JSON.stringify(api.bsSongYearly(r, '2026-03-01')));
  assert.deepEqual(y, {years: ['2025', '2026'], tv: [2, 0], live: [1, 0], video: [4, 0]});
});

test('楽曲：全曲の中での順位（同じ数は同じ順位、0 件は数えない）', () => {
  const songs = [{SongID: '1', Title: 'A'}, {SongID: '2', Title: 'B'}, {SongID: '3', Title: 'C'}];
  const data = {
    tv: {appearances: [{date: '2025-01-01', songs: [{songId: '1'}, {songId: '2'}]}, {date: '2025-02-01', songs: [{songId: '1'}]}, {date: '2027-01-01', songs: [{songId: '3'}]}]},
    live: {shows: []},
    youtube: {videos: [{date: '2025-01-01', songIds: ['2'], type: 'normal', genre: 'MV・パフォーマンス'}, {date: '2025-01-03', songIds: ['2'], type: 'normal', genre: 'ダンス'}, {date: '2025-01-04', songIds: ['3'], type: 'shorts', genre: '楽曲関連Short'}]}
  };
  const r = JSON.parse(JSON.stringify(api.bsSongRanks(songs, data, '2026-01-01')));
  assert.deepEqual(r['1'].tv, {value: 2, rank: 1, of: 2});
  assert.deepEqual(r['2'].tv, {value: 1, rank: 2, of: 2});
  assert.deepEqual(r['3'].tv, {value: 0});
  assert.deepEqual(r['2'].video, {value: 2, shorts: 0, rank: 1, of: 2});
  assert.deepEqual(r['3'].video, {value: 1, shorts: 1, rank: 2, of: 2});
  assert.deepEqual(r['2'].mvDance, {value: 2, rank: 1, of: 1});
  assert.equal(r['1'].mvDance, null);
});

test('楽曲：一覧は選んだ媒体の合計で並べる', () => {
  const songs = [{SongID: '1', Title: 'A'}, {SongID: '2', Title: 'B'}];
  const ex = api.bsSongExposures(songs, songData);
  const all = api.bsSongList(songs, ex, {tv: true, live: true, normal: true, shorts: true});
  assert.deepEqual(Array.from(all, (x) => [x.song.Title, x.sum]), [['A', 7], ['B', 1]]);
  const onlyTv = api.bsSongList(songs, ex, {tv: true, live: false, normal: false, shorts: false});
  assert.deepEqual(Array.from(onlyTv, (x) => [x.song.Title, x.sum]), [['A', 2], ['B', 0]]);
  const none = api.bsSongList(songs, ex, {tv: false, live: false, normal: false, shorts: false});
  assert.deepEqual(Array.from(none, (x) => x.sum), [0, 0]);
});

test('年末・夏：期間の合計（途中は最終日まで）と終了後30日', () => {
  const rows = [];
  for (let i = 0; i <= 120; i++) rows.push({date: api.bsAddDays('2025-11-01', i), v: 1000 + i});
  const s = api.bsSeries(rows, 'v'); // 最終日 2026-03-01
  const done = api.bsSeasonStats(s, {date: '2025-11-10', end: '2026-01-05', kind: 'year_end'});
  assert.equal(done.ongoing, false);
  assert.equal(done.total.delta, 65 - 8);                  // V(1/5)=1065, V(11/9)=1008
  assert.deepEqual({...done.after}, {state: 'ok', delta: 30, rate: 30 / 1065, partial: false, days: 30});
  const going = api.bsSeasonStats(s, {date: '2026-02-01', end: '2026-03-31', kind: 'summer'});
  assert.equal(going.ongoing, true);
  assert.equal(going.total.delta, 120 - 91);               // 最終日 3/1 まで
  assert.equal(going.after.state, 'notyet');
  const halfAfter = api.bsSeasonStats(s, {date: '2026-01-01', end: '2026-02-20', kind: 'year_end'});
  assert.deepEqual({...halfAfter.after}, {state: 'ok', delta: 9, rate: 9 / 1111, partial: true, days: 9});
});

test('ハッシュタグ：取り出し・重複なし・隠すタグは出さない', () => {
  assert.deepEqual(Array.from(api.bsExtractTags("BE:FIRST 'NOW U KNOW' #SOTA w/ #K #andTEAM #BF_NOWUKNOW #BEFIRST")), ['SOTA', 'K', 'andTEAM', 'BF_NOWUKNOW', 'BEFIRST']);
  assert.deepEqual(Array.from(api.bsExtractTags('#BEFIRST #befirst ＃LEO #豆原一成 text')), ['BEFIRST', 'LEO', '豆原一成']);
  assert.deepEqual(Array.from(api.bsExtractTags('x #RYOKI #ryoki #SOTA')), ['SOTA']);
  assert.deepEqual(Array.from(api.bsExtractTags('')), []);
});

test('ハッシュタグ：ショートだけ数える。メンバー別は渡したメンバーだけ（隠す名前は渡されても出ない）', () => {
  const videos = [
    {type: 'shorts', date: '2025-01-01', title: 'a #SOTA #BEFIRST'}, {type: 'shorts', date: '2025-02-01', title: 'b #sota #BEFIRST'},
    {type: 'shorts', date: '2026-01-01', title: 'c #LEO'}, {type: 'shorts', date: '2026-01-02', title: 'e #RYOKI #LEO'}, {type: 'normal', date: '2026-02-01', title: 'd #SOTA'},
  ].filter((v) => !api.bsIsHiddenVideo(v));
  assert.equal(videos.length, 4);
  const r = api.bsShortTagStats(videos, ['SOTA', 'SHUNTO', 'LEO', 'RYOKI']);
  assert.deepEqual(Array.from(r.tags, (t) => [t.tag, t.count]), [['BEFIRST', 2], ['SOTA', 2], ['LEO', 1]]);
  assert.deepEqual(Array.from(r.memberTags, (m) => [m.name, m.count]), [['SOTA', 2], ['SHUNTO', 0], ['LEO', 1]]);
  assert.equal(JSON.stringify(r).toUpperCase().includes('RYOKI'), false);
});

test('曲のジャンルを出た順に・日数と期間の言い方', () => {
  const v = (date, genre, type = 'normal') => ({date, genre, type, title: genre});
  const videos = [v('2025-01-16', 'Behind'), v('2025-01-10', 'MV・パフォーマンス'), v('2025-01-13', 'ダンス'), v('2025-03-20', 'Behind'), v('2025-01-11', '楽曲関連Short', 'shorts')];
  assert.deepEqual(JSON.parse(JSON.stringify(api.bsGenreOrder(videos))), [{genre: 'MV・パフォーマンス', count: 1}, {genre: '楽曲関連Short', count: 1}, {genre: 'ダンス', count: 1}, {genre: 'Behind', count: 2}]);
  assert.deepEqual(JSON.parse(JSON.stringify(api.bsGenreOrder([]))), []);
  assert.deepEqual([0, 3, -2].map(api.bsDaysText), ['同日', '3日後', '2日前']);
  assert.deepEqual([12, 456, 400, 60].map(api.bsSpanText), ['12日', '1年3か月', '1年1か月', '2か月']);
});

test('楽曲：曲とのつながりチェック', () => {
  const data = {
    songs: {songs: [{SongID: '1', Title: 'A', ReleaseDate: '2025-01-01'}, {SongID: '2', Title: 'B', ReleaseDate: '2025-02-01'}, {SongID: '3', Title: 'C', ReleaseDate: '2027-01-01'}]},
    youtube: {videos: [
      {videoId: 'a', date: '2025-01-02', genre: 'MV', type: 'normal', songId: '1', title: 'x'},
      {videoId: 'b', date: '2025-01-03', genre: 'MV', type: 'normal', songId: null, title: 'y'},
      {videoId: 'c', date: '2025-01-04', genre: 'Vlog', type: 'normal', songId: null, title: 'z'},
      {videoId: 'd', date: '2025-01-05', genre: 'Vlog', type: 'normal', songId: null, title: 'w'},
      {videoId: 'e', date: '2025-01-06', genre: 'MV', type: 'shorts', songId: '99', title: 'v'},
      {videoId: 'f', date: '2026-12-01', genre: 'MV', type: 'normal', songId: null, title: 'future'}]},
    tv: {programs: [{programId: 'P', name: '番組'}], appearances: [
      {date: '2025-03-01', programId: 'P', songs: []},
      {date: '2025-03-02', programId: 'P', songs: [{songId: '1', title: 'A'}, {songId: '77', title: ''}, {songId: '88', title: '他の曲'}]}]},
    live: {shows: [{date: '2025-04-01', title: 'L', venue: 'V', slot: '', setlist: []}, {date: '2025-04-02', title: 'L', venue: 'V', setlist: [{songId: '55', title: ''}, {songId: '2', title: 'B'}]}]}
  };
  const r = JSON.parse(JSON.stringify(api.bsLinkCheck(data, '2026-11-29')));
  assert.equal(r.videoTotal, 5);
  assert.equal(r.noSongTotal, 3);
  assert.deepEqual(r.noSong.map((g) => [g.genre, g.videos.length, g.total]), [['Vlog', 2, 2], ['MV', 1, 3]]);
  assert.deepEqual(r.unknownVideo.map((v) => v.videoId), ['e']);
  assert.deepEqual(r.unknownTv.map((x) => x.songId), ['77']);
  assert.deepEqual(r.tvNoSongs.map((x) => x.date), ['2025-03-01']);
  assert.deepEqual(r.unknownLive.map((x) => x.songId), ['55']);
  assert.deepEqual(r.liveNoSetlist.map((x) => x.detail), ['V']);
  assert.deepEqual(r.songsNoVideo.map((s) => s.SongID), ['2']);
});

test('ハッシュタグ：一緒にタグが付いたメンバーの組み合わせ（隠す名前は数えない）', () => {
  const v = (title, type = 'shorts') => ({title, type, date: '2026-01-01'});
  const r = JSON.parse(JSON.stringify(api.bsMemberPairs([
    v('a #SOTA #LEO'), v('b #leo #sota #JUNON'), v('c #SOTA #RYOKI'), v('d #SOTA #LEO', 'normal'), v('e #MANATO')
  ], ['SOTA', 'SHUNTO', 'MANATO', 'RYUHEI', 'JUNON', 'LEO', 'RYOKI'])));
  assert.deepEqual(r.map((p) => [p.a, p.b, p.count]), [['SOTA', 'LEO', 2], ['SOTA', 'JUNON', 1], ['JUNON', 'LEO', 1]]);
});

test('ホーム：今日は何の日（当日だけ・1 年以上・うるう日）', () => {
  const items = [{from: '2024-12-03', kind: 'MV', label: '「A」MV公開'}, {from: '2022-12-03', kind: 'TV', label: '「B」TV初披露'}, {from: '2026-12-03', kind: 'リリース', label: '今年の分'},
    {from: '2024-12-04', kind: 'MV', label: '明日'}, {from: '2024-02-29', kind: 'リリース', label: 'うるう'}];
  const r = JSON.parse(JSON.stringify(api.bsAnniversariesOn(items, '2026-12-03')));
  assert.deepEqual(r.map((x) => [x.label, x.years]), [['「B」TV初披露', 4], ['「A」MV公開', 2]]);
  assert.deepEqual(JSON.parse(JSON.stringify(api.bsAnniversariesOn(items, '2027-02-28'))).map((x) => x.label), ['うるう']);
  assert.deepEqual(JSON.parse(JSON.stringify(api.bsAnniversariesOn(items, '2028-02-28'))).map((x) => x.label), []);
  assert.deepEqual(JSON.parse(JSON.stringify(api.bsAnniversariesOn(items, '2028-02-29'))).map((x) => x.label), ['うるう']);
  assert.deepEqual(Array.from(api.bsAnniversariesOn(items, '2026-12-05')), []);
});

test('曲別：全曲まとめのランキング（複数の曲ID・MVより前・対象外・同じ数字は発売が新しい順）', () => {
  const songs = [{SongID: '1', Title: 'A', ReleaseDate: '2024-01-01'}, {SongID: '2', Title: 'B', ReleaseDate: '2025-01-01'}, {SongID: '3', Title: 'C', ReleaseDate: '2025-06-01'}, {SongID: '4', Title: 'D', ReleaseDate: '2025-07-01'}];
  const v = (date, genre, ids, type = 'normal') => ({date, genre, songIds: ids, type, title: ''});
  const videos = [
    v('2024-01-01', 'MV・パフォーマンス', ['1']), v('2024-01-04', 'ダンス', ['1']), v('2024-01-10', 'Behind', ['1']),
    v('2024-01-02', '楽曲関連Short', ['1'], 'shorts'), v('2025-11-20', '楽曲関連Short', ['1'], 'shorts'),
    v('2025-01-10', 'MV・パフォーマンス', ['2']), v('2025-01-08', 'ダンス', ['2', '4']), v('2025-03-01', 'Behind', ['2']),
    v('2025-06-01', 'MV・パフォーマンス', ['3']), v('2025-06-04', 'ダンス', ['3']),
    v('2025-07-01', 'バラエティ', ['4']),
    {date: '2025-01-15', genre: 'ダンス', songId: '2', type: 'normal', title: ''},
    v('2027-01-01', 'ダンス', ['4'])
  ];
  const r = JSON.parse(JSON.stringify(api.bsSongRankings(songs, videos, '2025-12-01', 90)));
  assert.equal(r.songCount, 4);
  assert.deepEqual(r.mvDance.rows.map((x) => [x.song.Title, x.value]), [['B', -2], ['C', 3], ['A', 3]]);
  assert.equal(r.mvDance.excluded, 1);
  assert.deepEqual(r.mvBehind.rows.map((x) => [x.song.Title, x.value]), [['A', 9], ['B', 50]]);
  assert.deepEqual(r.shortSpan.rows.map((x) => [x.song.Title, x.count, x.ongoing]), [['A', 2, true]]);
  assert.deepEqual(r.total.rows.map((x) => [x.song.Title, x.value]), [['A', 5], ['B', 4], ['D', 2], ['C', 2]]);
  assert.deepEqual(r.after30.rows.map((x) => [x.song.Title, x.value]), [['A', 4], ['C', 2], ['B', 2]]);
  assert.deepEqual(Array.from(api.bsVideoSongIds({songId: 7})), ['7']);
  assert.deepEqual(Array.from(api.bsVideoSongIds({songId: null})), []);
});

// ---- 歌割り ----
const plain = (x) => JSON.parse(JSON.stringify(x));
const M = ['M101', 'M102', 'M103'];

test('均等度：全員同じ 100、1人だけ 0、型の境目は 80・60', () => {
  assert.equal(api.bsEvenness([10, 10, 10, 10, 10, 10]), 100);
  assert.equal(api.bsEvenness([60, 0, 0, 0, 0, 0]), 0);
  assert.equal(api.bsEvenness([0, 0, 0]), null);
  assert.equal(api.bsEvenness([]), null);
  const mid = api.bsEvenness([30, 20, 10, 10, 5, 5]);
  assert.ok(mid > 0 && mid < 100);
  assert.deepEqual([80, 79, 60, 59, null].map(api.bsEvenType), ['バランス型', '特化型', '特化型', '超特化型', '']);
});

test('1曲の歌割り：割合・いちばん多い人・最初と最後（ゲストは入れない）', () => {
  const r = plain(api.bsSongParts({sing: {M101: 10, M102: 30}, center: null, lines: [['GUEST'], ['M102'], ['ALL'], ['M101', 'M103', 'GUEST'], ['GUEST']]}, M));
  assert.deepEqual(r.sing.members.map((m) => m.share), [25, 75, 0]);
  assert.equal(r.sing.top, 'M102');
  assert.equal(r.sing.total, 40);
  assert.equal(r.center, null);
  assert.deepEqual(r.first, ['M102']);
  assert.deepEqual(r.last, ['M101', 'M103']);
  assert.deepEqual(plain(api.bsSongParts(null, M)), {sing: null, center: null, first: [], last: []});
});

test('受け渡し：パスと掛け合い（A→B→A は続いても1回）、全員は数えない', () => {
  const r = plain(api.bsPartPairs([{lines: [['M101'], ['M102'], ['M101'], ['M102'], ['ALL'], ['M103'], ['M103', 'M101', 'GUEST']]}], M));
  const get = (a, b) => r.find((p) => p.a === a && p.b === b);
  assert.equal(r.length, 3);
  assert.deepEqual([get('M101', 'M102').pass, get('M101', 'M102').trade], [3, 1]);
  assert.deepEqual([get('M101', 'M103').pass, get('M101', 'M103').trade], [1, 0]);
  assert.deepEqual([get('M102', 'M103').pass, get('M102', 'M103').trade], [0, 0]);
  assert.equal(r[0].a + r[0].b, 'M101M102');
});

test('リリース期：先行は区切りにしない・同じ日はまとめる・最後は dataEnd まで', () => {
  const r = plain(api.bsReleasePeriods([
    {date: '2024-01-10', kind: 'release', name: 'CD1（シングル）'}, {date: '2024-03-01', kind: 'release', name: '曲A（先行）', pre: true},
    {date: '2024-04-01', kind: 'release', name: 'CD2'}, {date: '2024-04-01', kind: 'release', name: '曲B'}, {date: '2024-05-01', kind: 'tv', name: 'TV'},
    {date: '2027-01-01', kind: 'release', name: '未来'},
  ], '2024-12-31'));
  assert.deepEqual(r, [{name: 'CD1（シングル）', from: '2024-01-10', to: '2024-03-31'}, {name: 'CD2・曲B', from: '2024-04-01', to: '2024-12-31'}]);
});

test('制作者：役割ごとの曲と、関わった曲での歌割りの平均と全曲平均との差', () => {
  const songs = [
    {SongID: '1', sing: {M101: 60, M102: 20, M103: 20}, lyricists: ['A'], composers: ['A', 'B'], choreographers: ['M']},
    {SongID: '2', sing: {M101: 20, M102: 40, M103: 40}, lyricists: ['B'], composers: [], choreographers: ['M']},
    {SongID: '3', sing: null, lyricists: ['A'], composers: [], choreographers: []},
  ];
  const c = plain(api.bsCreators(songs));
  assert.deepEqual(c.map((x) => [x.name, x.songIds.length]), [['A', 2], ['B', 2], ['M', 2]]);
  assert.deepEqual(c[0].composers, ['1']);
  assert.deepEqual(c[0].lyricists, ['1', '3']);
  const g = plain(api.bsShareGap(songs, ['1', '3'], M, 'sing'));
  assert.equal(g.songs, 1);
  assert.deepEqual(g.members.map((m) => [m.avg, m.overall, m.diff]), [[60, 40, 20], [20, 30, -10], [20, 30, -10]]);
  const none = plain(api.bsShareGap(songs, [], M, 'center'));
  assert.deepEqual([none.songs, none.members[0].avg, none.members[0].diff], [0, null, null]);
});

test('歌割りの分析に入れる曲：区分が 6人 だけ', () => {
  const r = plain(api.bsPartTargets([{SongID: '1', analysis: '6人'}, {SongID: '2', analysis: 'ユニット'}, {SongID: '3', analysis: 'コラボ'}, {SongID: '4', analysis: ''}]));
  assert.deepEqual(r.map((s) => s.SongID), ['1']);
  assert.deepEqual(plain(api.bsPartTargets(null)), []);
});

test('楽曲の一覧：形態・曲名・制作者で絞り、回数・発売日・均等度で並べる', () => {
  const songs = [
    {SongID: '1', Title: 'Alpha', ReleaseDate: '2024-01-01', Form: 'シングル', IsTitleTrack: true},
    {SongID: '2', Title: 'Beta', ReleaseDate: '2025-01-01', Form: 'アルバム', IsTitleTrack: false},
    {SongID: '3', Title: 'Gamma', ReleaseDate: '', Form: 'デジタルリリース', IsTitleTrack: false},
  ];
  const ex = (tv) => ({tv: Array(tv).fill('2024-05-01'), live: [], normal: [], shorts: []});
  const exposures = {1: ex(1), 2: ex(3), 3: ex(2)};
  const parts = {songs: [{SongID: '1', analysis: '6人', sing: {M101: 10, M102: 10, M103: 10}, lines: [['M101']], lyricists: ['A']}, {SongID: '2', analysis: 'ユニット', sing: {M101: 30, M102: 0, M103: 0}, lines: [], composers: ['A']}]};
  const media = {tv: true, live: true, normal: true, shorts: true};
  const ids = (rows) => rows.map((r) => r.song.SongID);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {})), ['2', '3', '1']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {sort: 'date'})), ['2', '1', '3']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {sort: 'even'})), ['1', '2', '3']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {form: 'title'})), ['1']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {form: 'album'})), ['2']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {form: 'digital'})), ['3']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {q: 'et'})), ['2']);
  assert.deepEqual(ids(api.bsSongRows(songs, exposures, media, parts, M, {creator: 'A'})), ['2', '1']);
  const r = plain(api.bsSongRows(songs, exposures, media, parts, M, {}));
  assert.equal(r[0].analysis, 'ユニット');
  assert.equal(r[1].part, null);
  assert.equal(r[2].part.sing.evenness, 100);
  assert.equal(plain(api.bsSongRows(songs, exposures, media, null, M, {}))[0].part, null);
});

test('1曲の Shorts のメンバーのタグ、メンバーのタグの年ごとの本数', () => {
  const v = (title, date, songId, type = 'shorts') => ({title, date, songId, songIds: songId ? [songId] : [], type});
  const videos = [v('a #SOTA #leo', '2023-02-01', '1'), v('b #SOTA', '2025-03-01', '1'), v('c #SOTA', '2025-03-01', '2'), v('d #SOTA', '2025-03-01', '1', 'normal'), v('e', '2024-01-01', '')];
  assert.deepEqual(plain(api.bsSongShortTags(videos, '1', ['SOTA', 'LEO', 'JUNON'])), {total: 2, counts: [2, 1, 0]});
  assert.deepEqual(plain(api.bsMemberTagYears(videos, 'SOTA')), [{year: '2023', count: 1}, {year: '2024', count: 0}, {year: '2025', count: 2}]);
  assert.deepEqual(plain(api.bsMemberTagYears([], 'SOTA')), []);
});

test('メンバーのまとめ：割合の平均・歌い出し・相手・言葉・いちばんの曲', () => {
  const targets = [
    {SongID: '2', sing: {M101: 30, M102: 10, M103: 20}, center: {M101: 10, M102: 10, M103: 0}, lines: [['M101'], ['M102'], ['M101']], phrases: {'夢': {M101: 2, M102: 1}}},
    {SongID: '1', sing: {M101: 10, M102: 10, M103: 20}, center: null, lines: [['M103'], ['M101']], phrases: {'君': {M101: 1}}},
    {SongID: '3', sing: null, center: null, lines: [['M102'], ['M101']], phrases: {}},
  ];
  const songs = [{SongID: '1', Title: 'A', ReleaseDate: '2024-01-01'}, {SongID: '2', Title: 'B', ReleaseDate: '2025-01-01'}, {SongID: '3', Title: 'C', ReleaseDate: ''}];
  const r = plain(api.bsMemberSummary(targets, M, 'M101', songs, [{name: '夢・未来', words: ['夢']}, {name: '仲間', words: ['君', '仲間']}]));
  assert.deepEqual(r.songs.map((x) => [x.SongID, x.share, x.first, x.last]), [['1', 25, false, true], ['2', 50, true, true], ['3', null, false, true]]);
  assert.equal(r.avgShare, 37.5);
  assert.equal(r.avgCenter, 50);
  assert.deepEqual([r.firstCount, r.lastCount], [1, 3]);
  assert.deepEqual(r.partners.map((p) => [p.id, p.pass]), [['M102', 3], ['M103', 1]]);
  assert.deepEqual(r.phrases.map((p) => [p.theme, p.total]), [['夢・未来', 2], ['仲間', 1]]);
  assert.deepEqual(r.phrases[1].words, [{word: '君', count: 1}, {word: '仲間', count: 0}]);
  assert.equal(r.best.share.SongID, '2');
  assert.equal(r.best.sec.SongID, '2');
});

test('総合分析：期間の単位と範囲（前の同じ長さ）', () => {
  const events = [{kind: 'release', date: '2023-03-01', name: 'A'}, {kind: 'release', date: '2024-02-01', name: 'B'}, {kind: 'release', date: '2024-01-15', name: 'X', pre: true}];
  const u = plain(api.bsOverviewUnits(events, '2022-05-10', '2024-06-30'));
  assert.deepEqual(u.year.map((y) => [y.key, y.from, y.to]), [['2022', '2022-01-01', '2022-12-31'], ['2023', '2023-01-01', '2023-12-31'], ['2024', '2024-01-01', '2024-06-30']]);
  assert.deepEqual(u.release.map((r) => [r.name, r.from, r.to]), [['A期', '2023-03-01', '2024-01-31'], ['B期', '2024-02-01', '2024-06-30']]);
  const all = plain(api.bsOverviewRange([], '', '', '2022-05-10', '2024-06-30'));
  assert.deepEqual([all.from, all.to, all.label, all.prev], ['2022-05-10', '2024-06-30', '全期間', null]);
  const y = plain(api.bsOverviewRange(u.year, '2024', '2023', '2022-05-10', '2024-06-30'));
  assert.deepEqual([y.from, y.to, y.label], ['2023-01-01', '2024-06-30', '2023年〜2024年']);
  assert.deepEqual(y.prev, {from: '2022-05-10', to: '2022-12-31', partial: true});
  const one = plain(api.bsOverviewRange(u.year, '2023', '2023', '2022-05-10', '2024-06-30'));
  assert.deepEqual([one.label, one.prev.from, one.prev.to, one.prev.partial], ['2023年', '2022-05-10', '2022-12-31', true]);
  const r = plain(api.bsOverviewRange(u.release, '2024-02-01', '2024-02-01', '2022-05-10', '2024-06-30'));
  assert.deepEqual([r.from, r.to, r.prev.from, r.prev.to, r.prev.partial], ['2024-02-01', '2024-06-30', '2023-09-03', '2024-01-31', false]);
});

test('総合分析：月の一覧・月ごとの回数・範囲の回数', () => {
  assert.deepEqual(plain(api.bsMonthList('2023-11-20', '2024-02-01')), ['2023-11', '2023-12', '2024-01', '2024-02']);
  const data = {tv: {appearances: [{date: '2024-01-02'}, {date: '2024-01-20'}]}, live: {shows: [{date: '2024-02-01'}]},
    youtube: {videos: [{date: '2023-12-01', type: 'normal'}, {date: '2024-01-05', type: 'shorts'}]}};
  const dates = plain(api.bsActivityDates(data));
  assert.deepEqual(dates, {tv: ['2024-01-02', '2024-01-20'], live: ['2024-02-01'], normal: ['2023-12-01'], shorts: ['2024-01-05']});
  assert.deepEqual(plain(api.bsMonthlyCounts(dates, ['2023-12', '2024-01', '2024-02'])), {tv: [0, 2, 0], live: [0, 0, 1], normal: [1, 0, 0], shorts: [0, 1, 0]});
  assert.deepEqual(plain(api.bsRangeCounts(dates, '2024-01-01', '2024-01-31')), {tv: 2, live: 0, normal: 0, shorts: 1, video: 1});
});

test('総合分析：数字の月末・変化・発売の前後', () => {
  const s = [{date: '2024-01-01', value: 100}, {date: '2024-01-31', value: 120}, {date: '2024-03-10', value: 150}, {date: '2024-03-31', value: 160}];
  assert.deepEqual(plain(api.bsMonthEndValues(s, ['2024-01', '2024-02', '2024-03'])), [120, null, 160]);
  assert.equal(api.bsValueAtOrBefore(s, '2024-02-15').value, 120);
  assert.equal(api.bsValueAtOrBefore(s, '2023-12-31'), null);
  const c = plain(api.bsMetricChange(s, '2024-01-15', '2024-03-31'));
  assert.deepEqual([c.delta, c.rate], [40, 40 / 120]);
  assert.equal(api.bsMetricChange(s, '2024-02-01', '2024-02-28'), null);
  const daily = [];
  for (let i = 0; i < 90; i++) daily.push({date: api.bsAddDays('2024-01-01', i), value: 1000 + i * (i >= 45 ? 3 : 1)});
  const r = plain(api.bsMetricAroundReleases(daily, [{name: 'A', from: '2024-02-15'}, {name: 'B', from: '2024-03-20'}, {name: 'C', from: '2023-12-01'}], 10, '2024-03-25'));
  assert.equal(r[0].before, daily[44].value - daily[35].value);
  assert.equal(r[0].after, daily[54].value - daily[44].value);
  assert.equal(r[1].after, null);
  assert.deepEqual([r[2].before, r[2].after], [null, null]);
});

test('総合分析：範囲の曲（発売・披露・新旧・表題曲で絞る）', () => {
  const songs = [{SongID: '1', Title: 'A', ReleaseDate: '2023-05-01', IsTitleTrack: true}, {SongID: '2', Title: 'B', ReleaseDate: '2024-03-01', IsTitleTrack: true},
    {SongID: '3', Title: 'C', ReleaseDate: '2024-04-01', IsTitleTrack: false}];
  const exposures = {'1': {tv: ['2024-02-01', '2024-05-01'], live: ['2024-06-01'], normal: [], shorts: []}, '2': {tv: ['2024-03-05'], live: [], normal: [], shorts: []},
    '3': {tv: [], live: [], normal: [], shorts: []}};
  const r = plain(api.bsPeriodSongs(songs, exposures, '2024-01-01', '2024-12-31', 'all'));
  assert.deepEqual(r.released.map((x) => x.SongID), ['2', '3']);
  assert.equal(r.titleCount, 1);
  assert.deepEqual(r.performed.map((x) => [x.song.SongID, x.count, x.isNew]), [['1', 3, false], ['2', 1, true]]);
  assert.deepEqual([r.newCount, r.oldCount], [1, 1]);
  assert.deepEqual(plain(api.bsPeriodSongs(songs, exposures, '2024-01-01', '2024-12-31', 'other')).released.map((x) => x.SongID), ['3']);
  assert.deepEqual(plain(api.bsPeriodSongs(songs, exposures, '2024-01-01', '2024-12-31', 'title')).performed.length, 2);
});

test('総合分析：歌割りの平均・最後の披露・割合と披露', () => {
  const targets = [{SongID: '1', sing: {M101: 30, M102: 10, M103: 20}, center: null}, {SongID: '2', sing: {M101: 10, M102: 10, M103: 10}, center: null}, {SongID: '3', sing: null}];
  const a = plain(api.bsPartsAverage(targets, M, null, 'sing'));
  assert.equal(a.songs, 2);
  assert.deepEqual(a.members.map((m) => m.share), [41.7, 25, 33.3]);
  assert.equal(plain(api.bsPartsAverage(targets, M, ['2'], 'sing')).evenness, 100);
  assert.equal(plain(api.bsPartsAverage(targets, M, ['3'], 'sing')).evenness, null);
  const exposures = {'1': {tv: ['2024-01-01', '2024-03-01'], live: ['2024-02-01'], normal: [], shorts: []}, '2': {tv: [], live: [], normal: [], shorts: []}};
  const songs = [{SongID: '1', ReleaseDate: '2023-01-01'}, {SongID: '2', ReleaseDate: '2024-01-01'}, {SongID: '9', ReleaseDate: '2025-01-01'}];
  assert.deepEqual(plain(api.bsLastPerformed(songs, exposures, '2024-03-11')).map((x) => [x.song.SongID, x.last, x.days]), [['1', '2024-03-01', 10], ['2', null, 70]]);
  const st = plain(api.bsShareAndStage(targets, M, exposures, '2024-01-01', '2024-12-31'));
  assert.deepEqual(st[0], {id: 'M101', high: {songs: 1, avg: 3}, low: {songs: 1, avg: 0}});
  assert.deepEqual(st[1], {id: 'M102', high: {songs: 0, avg: null}, low: {songs: 2, avg: 1.5}});
});

test('総合分析：歌割りの対象・期間ごと・均等度・歌い出しの表', () => {
  const songs = [{SongID: '1', Title: 'A', ReleaseDate: '2024-05-01', IsTitleTrack: true}, {SongID: '2', Title: 'B', ReleaseDate: '2024-01-01'}, {SongID: '3', Title: 'C', ReleaseDate: '2025-02-01'}, {SongID: '4', Title: 'D', ReleaseDate: ''}];
  const targets = [
    {SongID: '1', sing: {M101: 30, M102: 10, M103: 20}, center: {M101: 10, M102: 10, M103: 10}, lines: [['M102'], ['M101', 'M103']]},
    {SongID: '2', sing: {M101: 10, M102: 10, M103: 10}, center: null, lines: [['ALL'], ['M103']]},
    {SongID: '3', sing: {M101: 90, M102: 0, M103: 0}, center: null, lines: []},
    {SongID: '4', sing: {M101: 1}, center: null, lines: [['M101']]},
  ];
  const list = api.bsPartSongsIn(targets, songs, '2024-01-01', '2025-12-31', 'all');
  assert.deepEqual(list.map((x) => x.part.SongID), ['2', '1', '3']);
  assert.deepEqual(api.bsPartSongsIn(targets, songs, '2024-01-01', '2025-12-31', 'title').map((x) => x.part.SongID), ['1']);
  const per = plain(api.bsPartsByPeriod(list, M, [{name: 'X期', from: '2024-01-01', to: '2024-12-31'}, {name: 'Y期', from: '2025-01-01', to: '2025-12-31'}, {name: 'Z期', from: '2026-01-01', to: '2026-12-31'}], 'sing'));
  assert.deepEqual(per.map((r) => [r.name, r.avg.songs]), [['X期', 2], ['Y期', 1]]);
  assert.deepEqual(per[0].types, {'バランス型': 1, '特化型': 1, '超特化型': 0});
  assert.deepEqual(per[1].types, {'バランス型': 0, '特化型': 0, '超特化型': 1});
  const pts = plain(api.bsEvenPoints(list, M, 'center'));
  assert.deepEqual(pts.map((p) => [p.SongID, p.evenness]), [['1', 100]]);
  const g = plain(api.bsOpeningGrid(list, M, 'first'));
  assert.deepEqual(g.songs.map((x) => x.SongID), ['2', '1']);
  assert.deepEqual(g.rows.map((r) => [r.id, r.cells, r.count]), [['M101', [true, false], 1], ['M102', [true, true], 2], ['M103', [true, false], 1]]);
  const last = plain(api.bsOpeningGrid(list, M, 'last'));
  assert.deepEqual(last.rows.map((r) => r.count), [1, 0, 2]);
});

test('総合分析：制作（曲の形・期間の制作者・1人のまとめ・メンバーの制作）', () => {
  assert.equal(api.bsSongKind({IsTitleTrack: true, Form: 'シングル'}), '表題曲');
  assert.equal(api.bsSongKind({Form: 'シングル'}), 'カップリング');
  assert.equal(api.bsSongKind({Form: 'フルアルバム'}), 'アルバム曲');
  assert.equal(api.bsSongKind({Form: 'デジタルリリース'}), 'デジタル');
  assert.equal(api.bsSongKind({Form: ''}), 'その他');
  const songs = [{SongID: '1', Title: 'A', ReleaseDate: '2023-05-01', IsTitleTrack: true, Form: 'シングル'}, {SongID: '2', Title: 'B', ReleaseDate: '2024-01-01', Form: 'アルバム'},
    {SongID: '3', Title: 'C', ReleaseDate: '2024-06-01', Form: 'シングル'}, {SongID: '4', Title: 'D', ReleaseDate: '2024-07-01', Form: 'デジタルリリース'}];
  const parts = [
    {SongID: '1', analysis: '6人', sing: {M101: 30, M102: 10, M103: 20}, lines: [], lyricists: ['X'], composers: ['Y'], choreographers: ['M1']},
    {SongID: '2', analysis: '6人', sing: {M101: 10, M102: 10, M103: 10}, lines: [], lyricists: ['X', 'M1'], composers: ['Z'], choreographers: []},
    {SongID: '3', analysis: '6人', sing: {M101: 0, M102: 30, M103: 30}, lines: [], lyricists: ['W'], composers: ['Z'], choreographers: ['M1']},
    {SongID: '4', analysis: 'ユニット', sing: {M101: 10}, lines: [], lyricists: ['X'], composers: [], choreographers: []},
  ];
  const all = plain(api.bsCreatorsIn(parts, songs, '2023-01-01', '2024-12-31', 'all'));
  assert.deepEqual(all.slice(0, 2).map((c) => [c.name, c.songIds.length]), [['M1', 3], ['X', 3]]);
  assert.deepEqual(plain(api.bsCreatorsIn(parts, songs, '2024-01-01', '2024-12-31', 'all', 'composers')).map((c) => [c.name, c.songIds.length]), [['Z', 2]]);
  assert.deepEqual(plain(api.bsCreatorsIn(parts, songs, '2023-01-01', '2024-12-31', 'title')).map((c) => c.name), ['M1', 'X', 'Y']);
  const exposures = {'1': {tv: ['2024-02-01'], live: ['2024-03-01'], normal: [], shorts: []}, '2': {tv: [], live: [], normal: [], shorts: []},
    '3': {tv: ['2024-08-01'], live: [], normal: [], shorts: []}, '4': {tv: [], live: [], normal: [], shorts: []}};
  const r = plain(api.bsCreatorSummary(parts, songs, exposures, M, 'X', '2023-01-01', '2024-12-31'));
  assert.deepEqual(r.songs.map((x) => x.SongID), ['1', '2', '4']);
  assert.deepEqual(r.roles, {lyricists: 3, composers: 0, choreographers: 0});
  assert.deepEqual(r.years, [{year: '2023', count: 1}, {year: '2024', count: 2}]);
  assert.deepEqual(r.kinds, {'表題曲': 1, 'カップリング': 0, 'アルバム曲': 1, 'デジタル': 1, 'その他': 0});
  assert.equal(r.stage.mine, 0.7);
  assert.equal(r.stage.all, 0.8);
  assert.equal(r.gap.songs, 2);
  assert.deepEqual(r.gap.members.map((m) => m.diff), [13.9, -8.3, -5.6]);
  const mc = plain(api.bsMemberCredits(parts, songs, M, ['M1', 'M2', 'M3'], '2023-01-01', '2024-12-31'));
  assert.deepEqual(mc[0], {id: 'M101', songs: 3, roles: {lyricists: 1, composers: 0, choreographers: 2}, mine: 27.8, all: 27.8});
  assert.deepEqual([mc[1].songs, mc[1].mine], [0, null]);
});
