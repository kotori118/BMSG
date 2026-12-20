// 読んだシートの値から、buildAll に渡す表をそろえる。
//   BF_記録：今の形だけを読む（2026-12 に移し終えた。旧の short・TikTok・マトリクス・旧の公演一覧は読まない）。
//     「動画」1つ（媒体 YouTube / TikTok）、「番組の年別状態」、「公演一覧」（公演種別）。要る列・決まった値でなければ配信を止める。
//   Core：新しい形は 01_アーティスト〜12_画像（読みかえは core-tables.mjs）。旧の形も読める（Core の互換は別に見直す）。
// prefix は、Core を切り替える前に新しいタブ（「新_」つき）で試すときだけ使う。
import {corePhysicalTabs, legacyTablesFromNew} from './core-tables.mjs';

const text = (v) => String(v ?? '').trim();
const CORE_LEGACY = ['06_Songs', '02_Members', '07_SongCredits', '08_LyricsParts', '10_PerformanceMetrics', '12_Releases'];
const KIROKU_SAME = ['指標_日次', '出演明細', '披露曲明細', '番組マスター', 'ツアー一覧', '公演別セトリ'];
export const TIKTOK_URL = (id) => `https://www.tiktok.com/@befirst_official/video/${id}`;
// 番組の年別状態の言葉 → 前からの表の印（画面の凡例：○ 出演　× 記録なし　予 出演予定　－ 発表前。番組が無い年は空）
export const YEAR_STATE_SYMBOL = {'出演': '○', '出演なし': '×', '放送前': '予', '未定': '－', '番組なし': ''};

const header = (values) => (values?.[0] || []).map(text);
const objects = (values) => {
  const h = header(values);
  return (values || []).slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))).filter((o) => Object.values(o).some((v) => text(v) !== ''));
};
const table = (head, rows) => [head, ...rows.map((o) => head.map((k) => o[k] ?? ''))];

/** 新しい形の「動画」→ 前からの 動画 / short / TikTok の3つ。YouTube の分類が「…Short」のものがショート */
export function splitVideos(values) {
  const yt = ['動画ID', 'タイトル', '公開日', '分類', '楽曲ID', 'ライブID', '出演ID'];
  const tk = [...yt, 'YouTube動画ID', 'URL'];
  const rows = objects(values);
  const unknown = new Set();
  const normal = [], shorts = [], tiktok = [];
  for (const r of rows) {
    const media = text(r['媒体']);
    if (media === 'TikTok') tiktok.push({...r, URL: text(r['動画ID']) ? TIKTOK_URL(text(r['動画ID'])) : ''});
    else if (media === 'YouTube') (/Short$/i.test(text(r['分類'])) ? shorts : normal).push(r);
    else unknown.add(media || '（空）');
  }
  return {normal: table(yt, normal), shorts: table(yt, shorts), tiktok: table(tk, tiktok), unknownMedia: [...unknown]};
}

/** 番組の年別状態（番組ID・年・状態）→ 前からのマトリクス（番組ID と年の列） */
export function matrixFromYearStates(values) {
  const rows = objects(values);
  const years = [...new Set(rows.map((r) => text(r['年'])).filter((y) => /^\d{4}$/.test(y)))].sort();
  const unknown = new Set();
  const byProgram = new Map();
  for (const r of rows) {
    const id = text(r['番組ID']), y = text(r['年']), state = text(r['状態']);
    if (!id || !/^\d{4}$/.test(y)) continue;
    if (!(state in YEAR_STATE_SYMBOL)) unknown.add(state || '（空）');
    if (!byProgram.has(id)) byProgram.set(id, {});
    byProgram.get(id)[y] = YEAR_STATE_SYMBOL[state] ?? '';
  }
  return {values: [['番組ID', ...years], ...[...byProgram].map(([id, ys]) => [id, ...years.map((y) => ys[y] ?? '')])], unknownStates: [...unknown]};
}

/** 新しい形の公演一覧 → 前からの形（単独／フェス・区分の列） */
export function showsFromNew(values) {
  const head = ['公演ID', '単独／フェス', '公演日', 'ツアーID', '公演名', '会場', '地域', '区分'];
  return table(head, objects(values).map((r) => ({...r, '単独／フェス': text(r['公演種別']) === 'フェス' ? 'フェス' : '単独', '区分': r['昼夜']})));
}

/** BF_記録で読むタブ（どれか無ければ配信を止める） */
export const KIROKU_TABS = [...KIROKU_SAME, '動画', '番組の年別状態', '公演一覧'];

/** Core で読むタブ。新しい形のタブがそろっていれば新しい形、1つも無ければ旧の形、途中なら止める */
export function coreTabs(titles, prefix = '') {
  const want = corePhysicalTabs(prefix);
  const n = want.filter((t) => titles.includes(t)).length;
  if (n === want.length) return {format: 'new', tabs: want};
  if (n === 0) return {format: 'legacy', tabs: CORE_LEGACY};
  throw new Error(`Universe Core のシートが切り替えの途中です（ない: ${want.filter((t) => !titles.includes(t)).join('、')}）`);
}

// BF_記録のタブに要る列と、決まった値（どれか合わなければ配信を止める）
export const KIROKU_COLUMNS = {
  '動画': ['動画ID', '媒体', 'タイトル', '公開日', '分類', '楽曲ID', 'ライブID', '出演ID', 'YouTube動画ID'],
  '番組の年別状態': ['番組ID', '年', '状態'],
  '公演一覧': ['公演ID', '公演日', 'ツアーID', '公演名', '公演種別', '会場', '地域', '昼夜'],
};
export const MEDIA = ['YouTube', 'TikTok'];
export const SHOW_KINDS = ['ツアー', '特別公演', 'ファンミーティング', 'フェス'];
const missing = (values, cols) => cols.filter((c) => !header(values).includes(c));

/**
 * 読んだ値 → buildAll に渡す表。kiroku・core は {タブ名: 値}
 * problems：タブ・列が足りない、知らない媒体・状態・公演種別がある（あれば配信しない）
 */
export function sheetsFrom({kiroku, core, corePlan, prefix = ''}) {
  const warnings = [], problems = [];
  for (const name of KIROKU_TABS) if (!kiroku[name]) problems.push(`BF_記録に「${name}」タブがない`);
  for (const [name, cols] of Object.entries(KIROKU_COLUMNS)) {
    const lack = kiroku[name] ? missing(kiroku[name], cols) : [];
    if (lack.length) problems.push(`「${name}」に列がない: ${lack.join('、')}`);
  }
  if (problems.length) return {sheets: null, warnings, problems};
  const v = splitVideos(kiroku['動画']);
  if (v.unknownMedia.length) problems.push(`動画の媒体が ${MEDIA.join('・')} 以外: ${v.unknownMedia.join(', ')}`);
  const m = matrixFromYearStates(kiroku['番組の年別状態']);
  if (m.unknownStates.length) problems.push(`番組の年別状態に知らない言葉: ${m.unknownStates.join(', ')}`);
  const kinds = [...new Set(objects(kiroku['公演一覧']).map((r) => text(r['公演種別'])).filter((k) => !SHOW_KINDS.includes(k)))];
  if (kinds.length) problems.push(`公演一覧に知らない公演種別: ${kinds.map((k) => k || '（空）').join(', ')}`);
  const c = corePlan.format === 'new' ? legacyTablesFromNew(core, CORE_LEGACY, prefix) : core;
  return {
    sheets: {
      metrics: kiroku['指標_日次'], youtubeNormal: v.normal, youtubeShorts: v.shorts, youtubeTiktok: v.tiktok,
      tvAppearances: kiroku['出演明細'], tvSongs: kiroku['披露曲明細'], tvPrograms: kiroku['番組マスター'], tvMatrix: m.values,
      liveTours: kiroku['ツアー一覧'], liveShows: showsFromNew(kiroku['公演一覧']), liveSetlist: kiroku['公演別セトリ'],
      releases: c['12_Releases'], songs: c['06_Songs'], members: c['02_Members'], credits: c['07_SongCredits'], lyrics: c['08_LyricsParts'], performance: c['10_PerformanceMetrics'],
    },
    warnings,
    problems,
  };
}

/** 読むタブの一覧。BF_記録はブックにあるものだけ（無いタブは sheetsFrom が止める） */
export function tabsToRead(corePlan, kirokuTitles) {
  return {kiroku: KIROKU_TABS.filter((t) => kirokuTitles.includes(t)), core: corePlan.tabs};
}
