// BE:STATS：シートの形（旧・新しい形）のどちらから読んでも、同じ配信データになるか
import test from 'node:test';
import assert from 'node:assert/strict';
import {splitVideos, matrixFromYearStates, showsFromNew, kirokuTabs, coreTabs, tabsToRead, sheetsFrom, TIKTOK_URL} from '../scripts/bestats/lib/sources.mjs';
import {buildAll} from '../scripts/bestats/lib/transform.mjs';
import * as fx from './fixtures/schema-books.mjs';

const ytHead = ['動画ID', 'タイトル', '公開日', '分類', '楽曲ID', 'ライブID', '出演ID'];
const oldNormal = [ytHead, ['BKXA1s0fmL0', 'BE:FIRST / Shining One -from CDTV-', '2021-09-14', 'テレビ歌唱', '1001', '', 'AP0001'], ['AqZHoimtSNs', 'Shining One -Music Video-', '2021-08-16', 'MV', '1001 / 1002']];
const oldShort = [ytHead, ['3V4nqc8nyqo', 'POV #MANATO', '2021-12-14', 'その他Short'], ['R4OGrIP8QdQ', 'dance #BEFIRST', '2021-12-13', '楽曲関連Short', '1002']];
const oldTiktok = [[...ytHead, 'YouTube動画ID', 'URL'], ['7719', 'dance #BEFIRST', '2021-12-13', '楽曲関連Short', '1002', '', '', 'R4OGrIP8QdQ', TIKTOK_URL('7719')]];
const newVideo = [['動画ID', '媒体', 'タイトル', '公開日', '分類', '楽曲ID', 'ライブID', '出演ID', 'YouTube動画ID'],
  ['BKXA1s0fmL0', 'YouTube', 'BE:FIRST / Shining One -from CDTV-', '2021-09-14', 'テレビ歌唱', '1001', '', 'AP0001'],
  ['AqZHoimtSNs', 'YouTube', 'Shining One -Music Video-', '2021-08-16', 'MV', '1001 / 1002'],
  ['3V4nqc8nyqo', 'YouTube', 'POV #MANATO', '2021-12-14', 'その他Short'],
  ['R4OGrIP8QdQ', 'YouTube', 'dance #BEFIRST', '2021-12-13', '楽曲関連Short', '1002'],
  ['7719', 'TikTok', 'dance #BEFIRST', '2021-12-13', '楽曲関連Short', '1002', '', '', 'R4OGrIP8QdQ']];
const oldMatrix = [['番組ID', '2021', '2022'], ['PG001', '○', '予'], ['PG007', '', '－'], ['PG002', '×', '○']];
const newStates = [['番組ID', '年', '状態'], ['PG001', '2021', '出演'], ['PG001', '2022', '放送前'], ['PG007', '2021', '番組なし'], ['PG007', '2022', '未定'], ['PG002', '2021', '出演なし'], ['PG002', '2022', '出演']];
const oldShows = [['公演ID', '単独／フェス', '公演日', '開演日時', 'ツアーID', '公演名', 'タイプ', '会場形式', '会場', '地域', '区分'],
  ['EVT001', '単独', '2021-11-05', '', 'TR001', 'One Man Show', '特別公演', 'その他', 'TACHIKAWA', '東京都', '昼公演'],
  ['FES001', 'フェス', '2022-05-01', '', '', 'Some Fes', 'フェス', '', 'Makuhari', '千葉県', '']];
const newShows = [['公演ID', '公演日', '開演時刻', '開場時刻', 'ツアーID', '公演名', '公演種別', '会場種別', '会場', '地域', '昼夜'],
  ['EVT001', '2021-11-05', '', '', 'TR001', 'One Man Show', '特別公演', 'ホール', 'TACHIKAWA', '東京都', '昼公演'],
  ['FES001', '2022-05-01', '', '', '', 'Some Fes', 'フェス', '野外', 'Makuhari', '千葉県', '']];
const metrics = [['日付', '指標', '値'], ...Array.from({length: 40}, (_, i) => [`2021-09-${String(i % 30 + 1).padStart(2, '0')}`, 'spotify_followers', String(100 + i)])];
const same = {
  '指標_日次': metrics,
  '出演明細': [['出演ID', '番組ID', '放送日'], ['AP0001', 'PG001', '2021-09-14']],
  '披露曲明細': [['出演ID', '披露順', '楽曲ID'], ['AP0001', '1', '1001']],
  '番組マスター': [['番組ID', '番組名', '放送局', '区分'], ['PG001', 'CDTV', 'TBS', '年末特番'], ['PG002', 'Mステ', 'EX', '夏特番'], ['PG007', 'X', 'NTV', '年末特番']],
  'ツアー一覧': [['ツアーID', 'ツアー・公演名', '開始日', '終了日'], ['TR001', 'One Man Show', '2021-11-05', '2021-11-05']],
  '公演別セトリ': [['公演ID', '曲順', '楽曲ID', 'セクション', '披露集計対象', '注記'], ['EVT001', '1', '1001', '本編', 'TRUE', ''], ['FES001', '1', '1002', '本編', 'TRUE', '']],
};

test('新しい形の動画は、媒体と分類で 通常・ショート・TikTok に分かれ、TikTok の URL は動画 ID から作る', () => {
  const v = splitVideos(newVideo);
  const trim = (rows) => rows.map((r) => { const x = r.slice(); while (x.length && x[x.length - 1] === '') x.pop(); return x; });
  assert.deepEqual(trim(v.normal), oldNormal);
  assert.deepEqual(trim(v.shorts), oldShort);
  assert.deepEqual(trim(v.tiktok), oldTiktok);
  assert.deepEqual(v.unknownMedia, []);
});

test('番組の年別状態は、前からのマトリクスの印になる', () => {
  const m = matrixFromYearStates(newStates);
  assert.deepEqual(m.values, oldMatrix);
  assert.deepEqual(matrixFromYearStates([...newStates, ['PG003', '2021', 'なぞ']]).unknownStates, ['なぞ']);
});

test('新しい形の公演一覧は、公演種別が「フェス」のものだけがフェスになる', () => {
  const rows = showsFromNew(newShows);
  assert.deepEqual(rows.map((r) => r[1]), ['単独／フェス', '単独', 'フェス']);
  assert.deepEqual(rows.map((r) => r[7]), ['区分', '昼公演', '']);
});

test('読むタブ：新しいタブがあればそれを、無ければ旧のタブを読む', () => {
  const oldTitles = ['指標_日次', '動画', 'short', 'TikTok', 'マトリクス', '公演一覧'];
  assert.deepEqual(kirokuTabs(oldTitles), {same: kirokuTabs([]).same, video: '動画', oldShort: 'short', oldTiktok: 'TikTok', matrix: 'マトリクス', shows: '公演一覧'});
  const trial = kirokuTabs([...oldTitles, '新_動画', '新_番組の年別状態', '新_公演一覧'], '新_');
  assert.deepEqual([trial.video, trial.matrix, trial.shows], ['新_動画', '新_番組の年別状態', '新_公演一覧']);
  assert.equal(coreTabs(['06_Songs']).format, 'legacy');
  assert.equal(coreTabs(Object.keys(fx.newCoreTabs())).format, 'new');
  assert.equal(coreTabs(Object.keys(fx.newCoreTabs('新_')), '新_').format, 'new');
  assert.throws(() => coreTabs(['06_曲']), /切り替えの途中/);
  const after = kirokuTabs(['動画', '番組の年別状態', '公演一覧']);
  assert.deepEqual(tabsToRead(after, coreTabs(['06_曲', ...Object.keys(fx.newCoreTabs())]), ['動画']).kiroku.filter((t) => ['short', 'TikTok'].includes(t)), []);
});

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plain = (v) => (v instanceof Date ? ymd(v) : v === true ? 'TRUE' : v === false ? 'FALSE' : String(v ?? ''));
const asText = (tabs) => Object.fromEntries(Object.entries(tabs).map(([k, rows]) => [k, rows.map((r) => r.map(plain))]));

test('旧の形と新しい形のシートから、同じ配信データができる', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  const oldK = {...same, '動画': oldNormal, short: oldShort, TikTok: oldTiktok, 'マトリクス': oldMatrix, '公演一覧': oldShows};
  const oldTitles = Object.keys(oldK);
  const legacy = sheetsFrom({kiroku: oldK, core: asText(fx.oldCoreTabs()), kirokuPlan: kirokuTabs(oldTitles), corePlan: coreTabs(Object.keys(fx.oldCoreTabs()))});
  const newK = {...same, '動画': newVideo, '番組の年別状態': newStates, '公演一覧': newShows};
  const coreNew = asText(fx.newCoreTabs());
  const modern = sheetsFrom({kiroku: newK, core: coreNew, kirokuPlan: kirokuTabs(Object.keys(newK)), corePlan: coreTabs(Object.keys(coreNew))});
  assert.deepEqual(modern.warnings, []);
  assert.deepEqual(modern.problems, []);
  assert.deepEqual(legacy.problems, []);
  const a = buildAll(legacy.sheets, now), b = buildAll(modern.sheets, now);
  assert.ok(a.files['youtube.json'].videos.length === 4 && a.files['live.json'].fes.length === 1);
  assert.deepEqual(b.files, a.files);
  assert.deepEqual(b.warnings, a.warnings);
});

test('シートの形が新しい形にも旧の形にも合わないときは、配信を止める', () => {
  const coreNew = asText(fx.newCoreTabs());
  const corePlan = coreTabs(Object.keys(coreNew));
  const run = (k) => sheetsFrom({kiroku: k, core: coreNew, kirokuPlan: kirokuTabs(Object.keys(k)), corePlan}).problems;
  const good = {...same, '動画': newVideo, '番組の年別状態': newStates, '公演一覧': newShows};
  assert.deepEqual(run(good), []);
  const renamed = newVideo.map((r, i) => (i === 0 ? r.map((h) => (h === '媒体' ? 'メディア' : h)) : r));
  assert.match(run({...good, '動画': renamed}).join(), /旧の short・TikTok タブもない/);
  assert.match(run({...good, '動画': [...newVideo, ['x1', 'Instagram', 't', '2021-12-01', 'MV']]}).join(), /Instagram/);
  const noKind = newShows.map((r) => r.filter((_, i) => i !== 6));
  assert.match(run({...good, '公演一覧': noKind}).join(), /公演種別/);
  assert.match(run({...good, '番組の年別状態': [...newStates, ['PG009', '2022', 'なぞ']]}).join(), /なぞ/);
  const {['番組の年別状態']: _drop, ...noStates} = good;
  assert.match(run(noStates).join(), /マトリクス/);
});
