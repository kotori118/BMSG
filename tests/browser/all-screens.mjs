// 全画面テスト：作った web/ をブラウザで開き、全部の画面と BE:STATS の全タブを順に表示して、
// スクリプトのエラーが1つも出ないことを確かめる。デプロイ前に `npm run test:screens` で動かす。
// API（GAS）は空の返事を返す偽物にする（データが無いときの表示も確かめられる）。BE:STATS は web/bestats-sample/ のサンプルを読む。
// Chart.js は CDN から読めないことがあるので、npm install で入る node_modules の版（サイトと同じ 4.4.7）を使う（CHART_JS=パスでも指定できる）。無ければグラフを描かずに進める。
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web');
const PORT = 8767;
const API = 'https://api.example.test/exec';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(WEB, p);
  if (!file.startsWith(WEB) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

let chartJs = process.env.CHART_JS || '';
if (!chartJs) { const local = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../node_modules/chart.js/dist/chart.umd.js'); if (fs.existsSync(local)) chartJs = local; }

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bmsgUniverseUserId', 'U001'); } catch (e) {} });
await ctx.route('**/*', (route) => {
  const url = route.request().url();
  if (url.endsWith('/config.js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: `window.BMSG_API_URL = '${API}';` });
  if (url.startsWith(API)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: null }) });
  if (/chart(\.umd)?(\.min)?\.js/.test(url) && chartJs) return route.fulfill({ path: chartJs, contentType: 'application/javascript' });
  if (url.startsWith(`http://localhost:${PORT}`)) return route.continue();
  return route.abort(); // フォント・R2 など外のものは読まない
});
const page = await ctx.newPage();
let errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const results = [];
const check = async (name, fn) => {
  errors = [];
  let thrown = '';
  try { await fn(); } catch (e) { thrown = e.message.split('\n')[0]; }
  const empty = await page.evaluate(() => (document.body.innerText || '').trim().length === 0).catch(() => true);
  const problems = [...new Set(errors)].concat(thrown ? ['テストの操作に失敗: ' + thrown] : [], empty ? ['画面が空です'] : []);
  results.push({ name, problems });
};
const open = async (route) => { await page.goto(`http://localhost:${PORT}/?${route}`, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500); };
const run = async (js, arg) => { await page.evaluate(js, arg); await page.waitForTimeout(150); };

// 1. ルートの画面すべて（AppCore.html の ROUTES から読む）
const core = fs.readFileSync(path.join(WEB, '../web/partials/AppCore.html'), 'utf8');
const block = core.slice(core.indexOf('const ROUTES'), core.indexOf('});', core.indexOf('const ROUTES')));
const routes = [...block.matchAll(/^\s{6}([a-zA-Z]+): \{/gm)].map((m) => m[1]);
if (routes.length < 5) throw new Error('ROUTES が読めません');
for (const r of routes) await check('画面 ' + r, () => open('page=' + r));

// 2. BE:STATS（サンプルデータ）の全タブ
await check('BE:STATS 読み込み', async () => {
  await open('page=bestats&sample=1');
  await page.waitForFunction(() => window.beStatsState === undefined ? false : !!beStatsState.data, null, { timeout: 15000 }).catch(() => {});
  const ok = await page.evaluate(() => typeof beStatsState !== 'undefined' && !!beStatsState.data);
  if (!ok) throw new Error('サンプルデータが読めません');
});
for (const view of ['songs', 'members', 'activity', 'metrics']) {
  await check('記録 ' + view, () => run((v) => selectBeStatsView(v), view));
}
const tags = await page.evaluate(() => JSON.parse(JSON.stringify(BS_CONTENT_TAGS)));
for (const media of Object.keys(tags)) {
  for (const [tag] of tags[media]) {
    for (const [period, agg] of [['all', 'month'], ['all', 'year'], ['365', 'month']]) {
      await check(`活動 ${media}/${tag} ${period}/${agg}`, () => run(([m, t, p, a]) => {
        selectBeStatsView('activity'); const s = bsContentState_();
        // fes はライブ披露の「フェス」側（媒体は live）
        s.seg.live = m === 'fes' ? 'fes' : 'solo'; if (m === 'fes') m = 'live';
        s.media = m; s.tag[m] = t; s.period = p; s.agg = a; renderBeStatsView();
        document.querySelectorAll('#beStatsPanel .bestats-acc-head[aria-expanded="false"]').forEach((b) => b.click());
      }, [media, tag, period, agg]));
    }
  }
}
await check('活動 選ぶ・開く・曲へ', () => run(() => {
  selectBeStatsView('activity');
  const s = bsContentState_(); s.media = 'youtube'; s.period = 'all';
  // ジャンル・ハッシュタグの切り替えと、画面にあるチップ・行をすべて押す
  [['genre', 'genre', ['normal', 'shorts']], ['hashtag', 'tag', ['member', 'tag']]].forEach(([tag, seg, modes]) => {
    modes.forEach((mode) => {
      s.tag.youtube = tag; s.seg[seg] = mode; renderBeStatsView();
      document.querySelectorAll('#beStatsPanel .ui-chip[onclick*="toggleBeStatsPick"], #beStatsPanel .bestats-acc-head').forEach((b) => b.click());
    });
  });
  // TV の番組別を開いて、曲名を押すと楽曲のページへ
  s.media = 'tv'; s.tag.tv = 'program'; renderBeStatsView();
  document.querySelectorAll('#beStatsPanel .bestats-acc-head').forEach((b) => b.click());
  const link = document.querySelector('#beStatsPanel .ui-link[onclick*="openBeStatsSongPage"]');
  if (link) { link.click(); if (beStatsState.view !== 'songs' || !bsSongsState_().song) throw new Error('曲名から楽曲のページへ移れません'); }
}));
const songIds = await page.evaluate(() => beStatsState.data.songs.songs.map((x) => String(x.SongID)));
for (const id of songIds) {
  await check('曲のページ ' + id, () => run((i) => {
    // 楽曲の詳細（記録をすべて開く）
    selectBeStatsView('songs'); bsSongsState_().song = i; const s = bsContentState_();
    s.open['story-all-' + i] = true; renderBeStatsView();
    document.querySelectorAll('#beStatsPanel .bestats-acc-head[aria-expanded="false"]').forEach((b) => b.click());
  }, id));
}
await check('楽曲 一覧（並べ替え・形態・検索・制作者）とつながりチェック', () => run(() => {
  const s = bsSongsState_(); s.song = ''; s.check = false; selectBeStatsView('songs');
  ['tv', 'live', 'normal', 'shorts'].forEach((k) => toggleBeStatsSongMedia(k));
  ['tv', 'live', 'normal', 'shorts'].forEach((k) => toggleBeStatsSongMedia(k));
  BS_SONG_SORTS.forEach((x) => setBeStatsSongSort(x[0]));
  BS_SONG_FORMS.forEach((x) => setBeStatsSongForm(x[0]));
  setBeStatsSongForm('all'); setBeStatsSongSort('count');
  searchBeStatsSongs('a'); searchBeStatsSongs('');
  const chip = (() => { selectBeStatsView('songs'); s.song = String(beStatsState.data.songs.songs[0].SongID); renderBeStatsView(); return document.querySelector('#beStatsPanel [data-name]'); })();
  if (chip) chip.click();
  s.creator = ''; s.song = '';
  s.check = true; renderBeStatsView();
  document.querySelectorAll('#beStatsPanel .bestats-acc-head').forEach((b) => b.click());
  s.check = false; renderBeStatsView();
}));
const memberIds = await page.evaluate(() => { const info = bsPartInfo_(); return info ? info.ids : []; });
if (!memberIds.length) await check('メンバー 歌割りデータ', () => { throw new Error('サンプルの parts.json が読めません'); });
for (const id of memberIds) {
  await check('メンバー ' + id, () => run((i) => {
    selectBeStatsView('members'); selectBeStatsMember(i);
    if (!document.getElementById('beStatsMemberChart')) throw new Error('推移のグラフがありません');
    ['trade', 'shorts', 'parts'].forEach((k) => setBeStatsMemberPartner(k));
    if (!/渡した[\s\S]*もらった/.test(document.getElementById('beStatsView')?.textContent || document.body.textContent)) throw new Error('相手の受け渡しが向きで分かれていません');
    if (beStatsChart && beStatsChart.data.datasets[0].data.length) beStatsChart.options.onClick({}, [{datasetIndex: 0, index: 0}]);
    if (beStatsState.view !== 'songs') throw new Error('グラフの点から曲へ移れません');
  }, id));
}

// 3. 総合分析（サンプルデータ）：タブ × 期間の単位、絞り込み・ランキング・数字の切り替え、曲へのリンク
await check('総合分析 読み込み', async () => {
  await open('page=overview&sample=1');
  await page.waitForFunction(() => typeof beStatsState !== 'undefined' && !!beStatsState.data && !!document.getElementById('overviewPanel'), null, { timeout: 15000 }).catch(() => {});
  const ok = await page.evaluate(() => !!document.querySelector('#overviewPanel .bestats-section'));
  if (!ok) throw new Error('総合分析が出ません');
});
for (const [tab, sub] of [['summary'], ['activity', 'trend'], ['activity', 'songs'], ['parts', 'share'], ['parts', 'links'], ['credits', 'creators'], ['credits', 'members'], ['compare']]) {
  for (const unit of ['all', 'year', 'release']) {
    await check(`総合分析 ${tab}${sub ? '/' + sub : ''} ${unit}`, () => run(([t, sb, u]) => {
      selectOverviewTab(t); if (sb) setOverviewSub(t, sb); setOverviewUnit(u);
      const list = u === 'all' ? [] : ovBase_().units[u];
      if (list.length > 1) { setOverviewFrom(list[0].key); setOverviewTo(list[list.length - 1].key); setOverviewTo(list[0].key); }
    }, [tab, sub, unit]));
  }
}
await check('動画の一覧：hidden の動画は出さない', () => run(() => {
  const v = {videoId: 'X1', date: '2026-01-01', title: '見えてはいけない', type: 'shorts', hidden: true, platforms: ['youtube']};
  const html = bsVideoLinks_([v, {...v, videoId: 'X2', title: '見える', hidden: false}], 30);
  if (html.includes('見えてはいけない') || !html.includes('見える')) throw new Error('hidden の動画の扱いが違います');
  if (!bsVideoLinks_([v], 30).includes('記録はありません')) throw new Error('hidden だけのときの表示が違います');
}));
await check('総合分析 範囲は逆になったら合わせる', () => run(() => {
  selectOverviewTab('summary'); setOverviewUnit('year');
  const keys = ovBase_().units.year.map((x) => x.key);
  if (keys.length < 2) return;
  const [y1, y2] = [keys[keys.length - 2], keys[keys.length - 1]];
  setOverviewFrom(y2); setOverviewTo(y1);
  if (overviewState.from !== y1 || overviewState.to !== y1) throw new Error('「まで」を前にしても「から」が合いません');
  setOverviewTo(y2);
  if (overviewState.from !== y1 || overviewState.to !== y2) throw new Error('逆でないのに「から」が動きました');
  setOverviewTo(y1); setOverviewFrom(y2);
  if (overviewState.from !== y2 || overviewState.to !== y2) throw new Error('「から」を後にしても「まで」が合いません');
}));
await check('総合分析 歌割りの切り替え', () => run(() => {
  selectOverviewTab('parts'); setOverviewUnit('all');
  ['share', 'links'].forEach((v) => {
    setOverviewSub('parts', v);
    OVERVIEW_FILTERS.forEach((f) => setOverviewFilter(f[0])); setOverviewFilter('all');
  });
  setOverviewSub('parts', 'share'); setOverviewPartKind('center'); setOverviewPartKind('sing');
  if (!/型 \d/.test(document.querySelector('#overviewPanel .overview-period-head')?.textContent || '')) throw new Error('リリース期の行に曲の型の数がありません');
  setOverviewSub('parts', 'links'); setOverviewGrid('last'); setOverviewGrid('first');
  setOverviewWeb('shorts'); setOverviewWebFocus(bsPartInfo_().ids[0]); setOverviewWeb('trade'); setOverviewWeb('parts');
  if (!/渡した[\s\S]*もらった/.test(document.getElementById('overviewPanel').textContent)) throw new Error('受け渡しの向きが分かれていません');
  setOverviewWebFocus(bsPartInfo_().ids[0]);
  if (!document.querySelector('#overviewPanel .overview-web line')) throw new Error('関係図の線がありません');
}));
await check('総合分析 制作の切り替え', () => run(() => {
  selectOverviewTab('credits'); setOverviewUnit('all'); setOverviewSub('credits', 'creators'); setOverviewCreator('');
  ['composers', 'choreographers', 'lyricists', 'all'].forEach((r) => setOverviewCreatorRole(r));
  document.querySelectorAll('#overviewPanel .bestats-more').forEach((b) => b.click());
  const row = document.querySelector('#overviewPanel button.ui-row[onclick*="setOverviewCreator"]');
  if (!row) throw new Error('制作者の行がありません');
  row.click();
  if (!overviewState.creator || !document.querySelector('#overviewPanel .overview-gap, #overviewPanel .ui-empty')) throw new Error('クリエイターの中身が出ません');
  OVERVIEW_FILTERS.forEach((f) => setOverviewFilter(f[0])); setOverviewFilter('all');
  setOverviewCreator('');
  setOverviewSub('credits', 'members');
  const member = document.querySelector('#overviewPanel .ui-link[onclick*="setOverviewCreator"]');
  if (member) { member.click(); if (overviewState.sub.credits !== 'creators' || !overviewState.creator) throw new Error('メンバー制作からクリエイターへ移れません'); }
}));
await check('総合分析 比べるの切り替え', () => run(() => {
  selectOverviewTab('compare');
  ['a', 'b'].forEach((k) => ['release', 'all', 'year'].forEach((u) => {
    setOverviewCompareUnit(k, u);
    const list = u === 'all' ? [] : ovBase_().units[u];
    if (list.length > 1) { setOverviewCompareFrom(k, list[0].key); setOverviewCompareTo(k, list[1].key); }
  }));
  if (document.querySelectorAll('#overviewPanel .overview-cmp-table tbody tr').length < 15) throw new Error('比べる行が足りません');
}));
await check('総合分析 数字を窓で選ぶ（2つ以上は増え方）', () => run(() => {
  selectOverviewTab('activity'); setOverviewUnit('all'); setOverviewSub('activity', 'trend');
  const ids = beStatsState.data.metrics.metrics.map((m) => m.id);
  openOverviewMetricPicker('multi');
  ids.forEach((id) => { if (ovMetrics_().every((m) => m.id !== id)) pickOverviewMetric('multi', id); });
  if (ovMetrics_().length !== Math.min(OVERVIEW_METRIC_MAX, ids.length)) throw new Error('選べる数が違います');
  if (document.querySelectorAll('#beStatsModalOverlay .ui-row[aria-pressed="true"]').length !== ovMetrics_().length) throw new Error('窓の印が合いません');
  const chart = overviewCharts.find((c) => c.canvas && c.canvas.id === 'overviewMetricChart');
  if (!chart || chart.data.datasets.length !== ovMetrics_().length) throw new Error('数字の線の数が違います');
  ovMetrics_().slice(1).forEach((m) => pickOverviewMetric('multi', m.id));
  ovMetrics_().forEach((m) => pickOverviewMetric('multi', m.id));
  if (ovMetrics_().length !== 1) throw new Error('最後の1つは外せないはずです');
  closeBeStatsModal();
}));
await check('総合分析 切り替え・もっと見る・曲へ', () => run(() => {
  selectOverviewTab('activity'); setOverviewUnit('all'); setOverviewSub('activity', 'songs');
  OVERVIEW_FILTERS.forEach((f) => setOverviewFilter(f[0]));
  BS_SONG_RANKS.forEach((r) => setOverviewRank(r[0]));
  beStatsState.data.metrics.metrics.forEach((m) => { openOverviewMetricPicker('single'); pickOverviewMetric('single', m.id); });
  if (document.getElementById('beStatsModalOverlay')) throw new Error('カードの数字を選んでも窓が閉じません');
  document.querySelectorAll('#overviewPanel .bestats-more').forEach((b) => b.click());
  const map = overviewCharts.find((c) => c.config.type === 'scatter');
  if (map) map.options.onClick({}, [{index: 0}]);
  const link = document.querySelector('#overviewPanel .ui-link[onclick*="openOverviewSong"]');
  if (!link) throw new Error('曲のリンクがありません');
  link.click();
  if (currentRoute !== 'bestats' || !bsSongsState_().song) throw new Error('総合分析から曲のページへ移れません');
}));

await browser.close();
server.close();

let failed = 0;
for (const r of results) {
  if (r.problems.length) { failed++; console.log('FAIL ' + r.name + '\n  ' + r.problems.slice(0, 5).join('\n  ')); }
}
console.log(`${results.length} 画面・操作を確認、問題 ${failed} 件${chartJs ? '' : '（Chart.js なし：グラフは描いていません）'}`);
process.exit(failed ? 1 : 0);
