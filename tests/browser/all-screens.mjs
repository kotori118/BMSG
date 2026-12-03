// 全画面テスト：作った web/ をブラウザで開き、全部の画面と BE:STATS の全タブを順に表示して、
// スクリプトのエラーが1つも出ないことを確かめる。デプロイ前に `npm run test:screens` で動かす。
// API（GAS）は空の返事を返す偽物にする（データが無いときの表示も確かめられる）。BE:STATS は web/bestats-sample/ のサンプルを読む。
// Chart.js は CDN から読めないことがあるので、ローカルにあれば使う（CHART_JS=パス）。無ければグラフを描かずに進める。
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
if (!chartJs) { try { chartJs = require.resolve('chart.js/dist/chart.umd.js'); } catch {} }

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
for (const view of ['home', 'metrics', 'content', 'links', 'songs']) {
  await check('BE:STATS ' + view, () => run((v) => selectBeStatsView(v), view));
}
for (const [tag, extra] of [['trend'], ['after'], ['activity'], ['long'], ['select', 'all'], ['select', '365']]) {
  await check(`つながり ${tag}${extra ? ' ' + extra : ''}`, () => run(([g, p]) => {
    selectBeStatsView('links'); const s = bsLinksState_(); s.tag = g; if (p) s.selPeriod = p; renderBeStatsView();
    if (g === 'select' && beStatsChart && beStatsChart.data.datasets[0].data.length) beStatsChart.options.onClick({}, [{index: 0}]);
    document.querySelectorAll('#beStatsPanel .bestats-acc-head').forEach((b) => b.click());
  }, [tag, extra]));
}
const tags = await page.evaluate(() => JSON.parse(JSON.stringify(BS_CONTENT_TAGS)));
for (const media of Object.keys(tags)) {
  for (const [tag] of tags[media]) {
    for (const [period, agg] of [['all', 'month'], ['all', 'year'], ['365', 'month']]) {
      await check(`コンテンツ ${media}/${tag} ${period}/${agg}`, () => run(([m, t, p, a]) => {
        selectBeStatsView('content'); const s = bsContentState_();
        s.media = m; s.tag[m] = t; s.period = p; s.agg = a; renderBeStatsView();
      }, [media, tag, period, agg]));
    }
  }
}
await check('コンテンツ 選ぶ・開く', () => run(() => {
  const s = bsContentState_(); s.media = 'youtube'; s.period = 'all';
  // ジャンル・ハッシュタグの切り替えと、画面にあるチップ・行をすべて押す
  [['genre', 'genre', ['normal', 'shorts']], ['hashtag', 'tag', ['member', 'tag']]].forEach(([tag, seg, modes]) => {
    modes.forEach((mode) => {
      s.tag.youtube = tag; s.seg[seg] = mode; renderBeStatsView();
      document.querySelectorAll('#beStatsPanel .ui-chip[onclick*="toggleBeStatsPick"], #beStatsPanel .bestats-acc-head').forEach((b) => b.click());
    });
  });
  s.tag.youtube = 'song'; s.song = ''; renderBeStatsView();
  BS_SONG_RANKS.forEach((r) => { s.rank = r[0]; renderBeStatsView(); });
}));
const songIds = await page.evaluate(() => beStatsState.data.songs.songs.map((x) => String(x.SongID)));
for (const id of songIds) {
  await check('曲のページ ' + id, () => run((i) => {
    // 楽曲の詳細（記録をすべて開く）と、YouTube の曲別
    selectBeStatsView('songs'); bsSongsState_().song = i; const s = bsContentState_();
    s.open['story-all-' + i] = true; renderBeStatsView();
    document.querySelectorAll('#beStatsPanel .bestats-acc-head[aria-expanded="false"]').forEach((b) => b.click());
    selectBeStatsView('content'); s.media = 'youtube'; s.tag.youtube = 'song'; s.song = i; renderBeStatsView();
  }, id));
}
await check('楽曲 一覧とつながりチェック', () => run(() => {
  const s = bsSongsState_(); s.song = ''; s.check = false; selectBeStatsView('songs');
  ['tv', 'live', 'normal', 'shorts'].forEach((k) => toggleBeStatsSongMedia(k));
  ['tv', 'live', 'normal', 'shorts'].forEach((k) => toggleBeStatsSongMedia(k));
  s.check = true; renderBeStatsView();
  document.querySelectorAll('#beStatsPanel .bestats-acc-head').forEach((b) => b.click());
  s.check = false; renderBeStatsView();
}));

await browser.close();
server.close();

let failed = 0;
for (const r of results) {
  if (r.problems.length) { failed++; console.log('FAIL ' + r.name + '\n  ' + r.problems.slice(0, 5).join('\n  ')); }
}
console.log(`${results.length} 画面・操作を確認、問題 ${failed} 件${chartJs ? '' : '（Chart.js なし：グラフは描いていません）'}`);
process.exit(failed ? 1 : 0);
