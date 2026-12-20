// 読んだシートの値から、buildAll に渡す表をそろえる。シートの形が旧でも新しい形でも、同じ形にする。
//   BF_記録：新しい形は「動画」1つ（媒体 YouTube / TikTok）、「番組の年別状態」、「公演一覧」（公演種別）。
//   Core：新しい形は 01_アーティスト〜12_画像（読みかえは core-tables.mjs）。
// prefix は、切り替えの前に新しいタブ（「新_」つき）で試すときだけ使う。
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

/** BF_記録の「動画」が新しい形か（媒体の列がある） */
export const isNewVideoTab = (values) => header(values).includes('媒体');
/** 「公演一覧」が新しい形か（公演種別の列がある） */
export const isNewShowTab = (values) => header(values).includes('公演種別');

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

/** BF_記録で読むタブ（titles＝そのブックにあるタブの名前） */
export function kirokuTabs(titles, prefix = '') {
  const has = (n) => titles.includes(n);
  const pick = (name, old) => (has(prefix + name) ? prefix + name : old);
  return {
    same: KIROKU_SAME,
    video: pick('動画', '動画'), oldShort: 'short', oldTiktok: 'TikTok',
    matrix: has(prefix + '番組の年別状態') ? prefix + '番組の年別状態' : 'マトリクス',
    shows: pick('公演一覧', '公演一覧'),
  };
}

/** Core で読むタブ。新しい形のタブがそろっていれば新しい形、1つも無ければ旧の形、途中なら止める */
export function coreTabs(titles, prefix = '') {
  const want = corePhysicalTabs(prefix);
  const n = want.filter((t) => titles.includes(t)).length;
  if (n === want.length) return {format: 'new', tabs: want};
  if (n === 0) return {format: 'legacy', tabs: CORE_LEGACY};
  throw new Error(`Universe Core のシートが切り替えの途中です（ない: ${want.filter((t) => !titles.includes(t)).join('、')}）`);
}

// 新しい形のタブに要る列（どれか無ければ、形が変わったとみなして配信を止める）
const NEW_VIDEO_COLUMNS = ['動画ID', '媒体', 'タイトル', '公開日', '分類'];
const NEW_SHOW_COLUMNS = ['公演ID', '公演日', '公演種別', '公演名'];
const YEAR_STATE_COLUMNS = ['番組ID', '年', '状態'];
const OLD_SHOW_COLUMNS = ['公演ID', '単独／フェス', '公演日'];
const missing = (values, cols) => cols.filter((c) => !header(values).includes(c));

/**
 * 読んだ値 → buildAll に渡す表。kiroku・core は {タブ名: 値}
 * problems：シートの形が新しい形にも旧の形にも合わない・知らない媒体や状態がある（あれば配信しない）
 */
export function sheetsFrom({kiroku, core, kirokuPlan, corePlan, prefix = ''}) {
  const warnings = [], problems = [];
  const videoValues = kiroku[kirokuPlan.video];
  let normal, shorts, tiktok;
  if (!videoValues) problems.push(`BF_記録に「${kirokuPlan.video}」タブがない`);
  else if (isNewVideoTab(videoValues)) {
    const lack = missing(videoValues, NEW_VIDEO_COLUMNS);
    if (lack.length) problems.push(`動画タブに列がない: ${lack.join('、')}`);
    const v = splitVideos(videoValues);
    ({normal, shorts, tiktok} = v);
    if (v.unknownMedia.length) problems.push(`動画の媒体が YouTube・TikTok 以外: ${v.unknownMedia.join(', ')}`);
  } else {
    normal = videoValues; shorts = kiroku[kirokuPlan.oldShort]; tiktok = kiroku[kirokuPlan.oldTiktok];
    if (!shorts || !tiktok) problems.push('動画タブに「媒体」の列がなく、旧の short・TikTok タブもない（形が分からない）');
  }
  let tvMatrix = kiroku[kirokuPlan.matrix];
  if (!tvMatrix) problems.push(`BF_記録に「${kirokuPlan.matrix}」タブがない`);
  else if (kirokuPlan.matrix !== 'マトリクス') {
    const lack = missing(tvMatrix, YEAR_STATE_COLUMNS);
    if (lack.length) problems.push(`番組の年別状態に列がない: ${lack.join('、')}`);
    const m = matrixFromYearStates(tvMatrix);
    tvMatrix = m.values;
    if (m.unknownStates.length) problems.push(`番組の年別状態に知らない言葉: ${m.unknownStates.join(', ')}`);
  }
  const showValues = kiroku[kirokuPlan.shows];
  let liveShows = showValues;
  if (!showValues) problems.push(`BF_記録に「${kirokuPlan.shows}」タブがない`);
  else if (isNewShowTab(showValues)) {
    const lack = missing(showValues, NEW_SHOW_COLUMNS);
    if (lack.length) problems.push(`公演一覧に列がない: ${lack.join('、')}`);
    liveShows = showsFromNew(showValues);
  } else if (missing(showValues, OLD_SHOW_COLUMNS).length) problems.push('公演一覧に「公演種別」の列がなく、旧の「単独／フェス」の列もない（形が分からない）');
  for (const name of KIROKU_SAME) if (!kiroku[name]) problems.push(`BF_記録に「${name}」タブがない`);
  const c = corePlan.format === 'new' ? legacyTablesFromNew(core, CORE_LEGACY, prefix) : core;
  return {
    sheets: {
      metrics: kiroku['指標_日次'], youtubeNormal: normal, youtubeShorts: shorts, youtubeTiktok: tiktok,
      tvAppearances: kiroku['出演明細'], tvSongs: kiroku['披露曲明細'], tvPrograms: kiroku['番組マスター'], tvMatrix,
      liveTours: kiroku['ツアー一覧'], liveShows, liveSetlist: kiroku['公演別セトリ'],
      releases: c['12_Releases'], songs: c['06_Songs'], members: c['02_Members'], credits: c['07_SongCredits'], lyrics: c['08_LyricsParts'], performance: c['10_PerformanceMetrics'],
    },
    warnings,
    problems,
  };
}

/** 読むタブの一覧（同じ名前は1回） */
export function tabsToRead(kirokuPlan, corePlan, kirokuTitles) {
  // 旧の形の short / TikTok は、まだブックにあるときだけ読む（動画が旧の形のときに使う）
  const old = [kirokuPlan.oldShort, kirokuPlan.oldTiktok].filter((t) => kirokuTitles.includes(t));
  const k = [...new Set([...kirokuPlan.same, kirokuPlan.video, kirokuPlan.matrix, kirokuPlan.shows, ...old])];
  return {kiroku: k, core: corePlan.tabs};
}
