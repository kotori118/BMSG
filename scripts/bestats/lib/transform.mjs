// シートの値（2次元配列。1行目が見出し）から、BE:STATS の JSON を作る。画面に出す形は「BE:STATS 実装指示書」2-4。
// ネットワークにも時刻にも触らない関数だけ（tests/bestats-build.test.mjs が確かめる）。
import {METRICS, SNS_TOTAL, SEASONS, BEFIRST_ARTIST_ID, HIDDEN_MEMBER_NAMES, HIDDEN_TITLE_WORDS, PHRASE_THEMES, PHRASE_TRIAL, ALL_SINGER_ID, PART_ANALYSIS_TYPES, PART_ANALYSIS_DEFAULT} from '../config.mjs';

const pad2 = (n) => String(n).padStart(2, '0');

/** 日付を 'YYYY-MM-DD' にする（2026-11-10 / 2026/11/10 / 2026/1/5 に対応）。読めなければ null */
export function normDate(value) {
  const m = String(value ?? '').trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  return m ? `${m[1]}-${pad2(m[2])}-${pad2(m[3])}` : null;
}

/** 数値にする（「10,300」のカンマを取る）。空・数でないものは null */
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const s = String(value ?? '').replace(/[,\s]/g, '');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const text = (v) => String(v ?? '').trim();
const orNull = (v) => (text(v) === '' ? null : text(v));
const isTrue = (v) => v === true || ['true', '1', 'yes'].includes(text(v).toLowerCase());

/** 2次元配列 → 見出しをキーにした行（末尾が空で短い行も扱える。全部空の行は捨てる） */
export function rowsToObjects(values) {
  const [head = [], ...rest] = values || [];
  const headers = head.map((h) => text(h));
  return rest.map((row) => {
    const o = {};
    headers.forEach((h, i) => { if (h) o[h] = row[i] === undefined || row[i] === null ? '' : row[i]; });
    return o;
  }).filter((o) => Object.values(o).some((v) => text(v) !== ''));
}

// ---- 指標 ----
/** daily の各日に SNS の総フォロワー（SNS_TOTAL.parts の合計）を足す。無い日は前の日の値で、4つそろうまでは null */
export function addSnsTotal(daily) {
  const last = {};
  for (const row of daily) {
    for (const id of SNS_TOTAL.parts) if (row[id] !== null && row[id] !== undefined) last[id] = row[id];
    row[SNS_TOTAL.id] = SNS_TOTAL.parts.every((id) => last[id] !== undefined) ? SNS_TOTAL.parts.reduce((a, id) => a + last[id], 0) : null;
  }
  return daily;
}

export function buildMetrics(values) {
  const known = new Map(METRICS.map((m) => [m.id, m]));
  const byDate = new Map();
  const unknown = new Set();
  for (const row of rowsToObjects(values)) {
    const date = normDate(row.date);
    const id = text(row.metric);
    if (!date || !id) continue;
    if (!known.has(id)) { unknown.add(id); continue; }
    const value = toNumber(row.value);
    if (!byDate.has(date)) byDate.set(date, {});
    byDate.get(date)[id] = value;
  }
  const dates = [...byDate.keys()].sort();
  const daily = dates.map((date) => {
    const row = {date};
    for (const m of METRICS) row[m.id] = byDate.get(date)[m.id] ?? null;
    return row;
  });
  addSnsTotal(daily);
  return {
    json: {metrics: [...METRICS, SNS_TOTAL].map(({id, name, media, unit}) => ({id, name, media, unit})), daily},
    rows: daily.length, dataEnd: dates.length ? dates[dates.length - 1] : null, firstDate: dates[0] ?? null, unknownMetrics: [...unknown],
  };
}

// ---- YouTube ----
/** 題名に、隠す名前（表記ゆれも）が入っているか */
export function isHiddenTitle(title) {
  const t = String(title || '').toUpperCase();
  return HIDDEN_TITLE_WORDS.some((w) => t.includes(w.toUpperCase()));
}

/** SongID の欄は「1065 / 1064」のように複数のことがある。「/」「／」「,」「、」で分ける */
export function splitSongIds(value) {
  return String(value ?? '').split(/[/／,、]/).map((s) => s.trim()).filter(Boolean);
}

/** 題名から、隠す名前を消す（# 付きも）。公開するデータに名前を残さないため。余った空白は詰める */
export function stripHiddenName(title) {
  let t = String(title ?? '');
  for (const w of HIDDEN_TITLE_WORDS) t = t.replace(new RegExp(`[#＃]?${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'gi'), '');
  return t.replace(/\s{2,}/g, ' ').trim();
}

// 隠す名前が題名に入っている動画は、数には入れるが名前は消し、hidden: true を付ける（画面は一覧に出さない）
function youtubeRows(values, type) {
  return rowsToObjects(values).map((r) => {
    const raw = text(r['タイトル']);
    return {
      videoId: text(r['動画ID']), date: normDate(r['公開日']), title: stripHiddenName(raw), type, genre: text(r['分類']), hidden: isHiddenTitle(raw),
      ...songFields(r.SongID), liveRef: orNull(r['ライブID']), tvRef: orNull(r['出演ID']),
    };
  }).filter((v) => v.videoId && v.date && v.genre); // 分類が空欄の行は「要確認」なので入れない
}

/** songIds＝全部の曲ID、songId＝最初の1つ（前の画面との互換のため残す） */
function songFields(value) {
  const songIds = splitSongIds(value);
  return {songId: songIds[0] ?? null, songIds};
}

/** BE:FIRST のメンバー（02_Members の G1・ACTIVE）。DisplayOrder の順。隠す名前は入れない。[{id, name, color}] */
export function buildMemberList(memberValues) {
  return rowsToObjects(memberValues)
    .filter((r) => text(r.GroupID) === BEFIRST_ARTIST_ID && text(r.RecordStatus || 'ACTIVE') !== 'ARCHIVED')
    .sort((a, b) => (toNumber(a.DisplayOrder) ?? 999) - (toNumber(b.DisplayOrder) ?? 999))
    .map((r) => ({id: text(r.MemberID), name: text(r.DisplayName), color: text(r.ColorHex)}))
    .filter((m) => m.id && m.name && !isHiddenName(m.name));
}

/** メンバーの名前だけ（youtube.json の members） */
export function buildMembers(memberValues) {
  return buildMemberList(memberValues).map((m) => m.name);
}

/** 隠す名前か（メンバー名・制作者名。表記ゆれも） */
function isHiddenName(name) {
  const t = text(name).toUpperCase();
  return HIDDEN_MEMBER_NAMES.includes(t) || HIDDEN_TITLE_WORDS.some((w) => t.includes(w.toUpperCase()));
}

/** 題名に出てくるメンバー（#SOTA のタグも、「SOTA & JUNON w/ …」のような # なしの名前も。英字の単語として探し、大文字・小文字は区別しない） */
export function titleMembers(titles, names) {
  const t = titles.filter(Boolean).join(' ');
  return names.filter((n) => new RegExp(`(^|[^A-Za-z0-9_])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_])`, 'i').test(t));
}

/**
 * ショート動画は TikTok を主にする。TikTok の行に「YouTube動画ID」があれば同じ動画として1本にまとめ（題名・日付・曲は TikTok を使い、
 * 曲が空なら YouTube の分を使う）、TikTok に無い YouTube のショートは「YouTube だけ」として足す。
 * 1本ごとに platforms（tiktok / youtube）と members（題名から見つけたメンバー名）を付ける。
 */
export function buildYoutube(normalValues, shortValues, memberValues = [], tiktokValues = []) {
  const names = buildMembers(memberValues);
  const normal = youtubeRows(normalValues, 'normal').map((v) => ({...v, tiktokId: null, url: null, ytTitle: null, platforms: ['youtube'], members: titleMembers([v.title], names)}));
  const ytShorts = youtubeRows(shortValues, 'shorts');
  const ytById = new Map(ytShorts.map((v) => [v.videoId, v]));
  const used = new Set();
  const tiktok = rowsToObjects(tiktokValues).map((r) => {
    const ytId = text(r['YouTube動画ID']);
    const yt = ytId ? ytById.get(ytId) : null;
    if (yt) used.add(ytId);
    const own = songFields(r.SongID);
    const rawTitle = text(r['タイトル']);
    const v = {
      videoId: yt ? yt.videoId : null, tiktokId: text(r['動画ID']), url: text(r.URL) || null, date: normDate(r['公開日']), title: stripHiddenName(rawTitle),
      ytTitle: yt ? yt.title : null, type: 'shorts', genre: text(r['分類']) || (yt ? yt.genre : ''), hidden: isHiddenTitle(rawTitle) || (yt ? yt.hidden : false),
      ...(own.songIds.length || !yt ? own : {songId: yt.songId, songIds: yt.songIds}),
      liveRef: orNull(r['ライブID']) ?? (yt ? yt.liveRef : null), tvRef: orNull(r['出演ID']) ?? (yt ? yt.tvRef : null),
      platforms: yt ? ['tiktok', 'youtube'] : ['tiktok'],
    };
    return v;
  }).filter((v) => v.tiktokId && v.date && v.genre);
  const ytOnly = ytShorts.filter((v) => !used.has(v.videoId)).map((v) => ({...v, tiktokId: null, url: null, ytTitle: null, platforms: ['youtube']}));
  const shorts = [...tiktok, ...ytOnly].map((v) => ({...v, members: titleMembers([v.title, v.ytTitle], names)}));
  const videos = [...normal, ...shorts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const skipped = rowsToObjects(normalValues).length + rowsToObjects(shortValues).length + rowsToObjects(tiktokValues).length - normal.length - ytShorts.length - tiktok.length; // 分類が空欄・隠す名前の動画の数
  const tiktokLinked = tiktok.filter((v) => v.platforms.length > 1).length;
  const hiddenCount = videos.filter((v) => v.hidden).length;
  return {json: {videos, members: names}, rows: videos.length, skippedUnclassified: skipped, hiddenCount,
    shortsCount: {tiktok: tiktok.length, both: tiktokLinked, youtubeOnly: ytOnly.length}};
}

// ---- 楽曲 ----
export function buildSongs(values) {
  const titleMap = new Map();
  const partAnalysis = new Map(); // SongID → 06_Songs の PartAnalysis（そのまま。空欄は ''）
  const songs = [];
  for (const r of rowsToObjects(values)) {
    const id = text(r.SongID);
    if (!id) continue;
    titleMap.set(id, text(r.Title));
    if (text(r.ArtistID) !== BEFIRST_ARTIST_ID) continue;
    partAnalysis.set(id, text(r.PartAnalysis));
    songs.push({
      SongID: id, Title: text(r.Title), ArtistID: BEFIRST_ARTIST_ID, ReleaseDate: normDate(r.ReleaseDate),
      Form: text(r.Form), CDTitle: text(r.CDTitle), IsTitleTrack: isTrue(r.IsTitleTrack),
    });
  }
  return {json: {songs}, rows: songs.length, titleMap, partAnalysis};
}

// ---- TV ----
export function buildTv(appearanceValues, songValues, programValues, matrixValues, titleMap) {
  const programs = rowsToObjects(programValues).map((r) => ({programId: text(r['番組ID']), name: text(r['番組名']), station: text(r['放送局']), category: text(r['区分'])})).filter((p) => p.programId);
  const songsByAppearance = new Map();
  for (const r of rowsToObjects(songValues)) {
    const aid = text(r['出演ID']);
    if (!aid) continue;
    if (!songsByAppearance.has(aid)) songsByAppearance.set(aid, []);
    const songId = text(r['楽曲ID']);
    songsByAppearance.get(aid).push({order: toNumber(r['披露順']) ?? 0, songId, title: titleMap?.get(songId) ?? ''});
  }
  const appearances = rowsToObjects(appearanceValues).map((r) => {
    const appearanceId = text(r.ID);
    return {appearanceId, programId: text(r['番組ID']), date: normDate(r['放送日']),
      songs: (songsByAppearance.get(appearanceId) || []).slice().sort((a, b) => a.order - b.order)};
  }).filter((a) => a.appearanceId && a.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const matrix = rowsToObjects(matrixValues).map((r) => {
    const years = {};
    for (const [k, v] of Object.entries(r)) if (/^\d{4}$/.test(k)) years[k] = text(v);
    return {programId: text(r['番組ID']), years};
  }).filter((m) => m.programId);
  return {json: {programs, appearances, matrix}, rows: appearances.length};
}

// ---- ライブ ----
// BF_記録の「公演一覧」（公演ID・単独／フェス…）に単独（EVT…）とフェス（FES…）がまとまっている。セトリは公演別セトリ（公演ID）。
// 列名・値は日本語（セクションは 本編・アンコール）。配信の JSON は今までと同じ形（section は MAIN・ENCORE）。
// ツアーの公演数・セトリ済公演数は、シートに持たず、ここで公演一覧と公演別セトリから数える。
const LIVE_SECTIONS = {'本編': 'MAIN', 'アンコール': 'ENCORE'};
export function buildLive(tourValues, showValues, setlistValues, titleMap) {
  const warnings = new Set();
  const setlistByEvent = new Map();
  for (const r of rowsToObjects(setlistValues)) {
    const eventId = text(r['公演ID']);
    if (!eventId) continue;
    if (!setlistByEvent.has(eventId)) setlistByEvent.set(eventId, []);
    const songId = text(r['楽曲ID']);
    // 曲マスターにないカバー曲は 楽曲ID を空にして、曲名を注記に書く
    const title = songId ? (titleMap?.get(songId) ?? '') : text(r['注記']);
    if (songId && !title) warnings.add(songId);
    const section = LIVE_SECTIONS[text(r['セクション'])] || 'MAIN';
    setlistByEvent.get(eventId).push({order: toNumber(r['曲順']) ?? 0, songId, title, section, counted: isTrue(r['披露集計対象'])});
  }
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const setlistOf = (id) => (setlistByEvent.get(id) || []).slice().sort((a, b) => a.order - b.order);
  const rows = rowsToObjects(showValues).map((r) => ({kind: text(r['単独／フェス']), r}));
  const shows = rows.filter((x) => x.kind !== 'フェス').map(({r}) => ({
    eventId: text(r['公演ID']), date: normDate(r['公演日']), tourId: text(r['ツアーID']), title: text(r['公演名']),
    venue: text(r['会場']), region: text(r['地域']), slot: text(r['区分']), setlist: setlistOf(text(r['公演ID'])),
  })).filter((s) => s.eventId && s.date).sort(byDate);
  const fes = rows.filter((x) => x.kind === 'フェス').map(({r}) => ({
    eventId: text(r['公演ID']), date: normDate(r['公演日']), title: text(r['公演名']),
    venue: text(r['会場']), region: text(r['地域']), slot: text(r['区分']), setlist: setlistOf(text(r['公演ID'])),
  })).filter((s) => s.eventId && s.date).sort(byDate);
  const tours = rowsToObjects(tourValues).map((r) => {
    const tourId = text(r['ツアーID']);
    const own = shows.filter((s) => s.tourId === tourId);
    return {tourId, name: text(r['ツアー・公演名']), start: normDate(r['開始日']), end: normDate(r['終了日']),
      shows: own.length, showsWithSetlist: own.filter((s) => s.setlist.length).length};
  }).filter((t) => t.tourId);
  return {json: {tours, shows, fes}, rows: shows.length + fes.length, songsWithoutTitle: [...warnings]};
}

// ---- 出来事 ----
// 年末特番・夏特番の番組は、個別の出来事にしない（「年末 ○○」「夏 ○○」の期間の中に含める）
const SEASON_PROGRAM_CATEGORIES = ['年末特番', '夏特番'];

/** BE:FIRST のリリース（Universe DB の 12_Releases：CDTitle・ReleaseDate）を読む。返り値 Map<CDタイトル, 発売日> */
export function readReleaseDates(values) {
  const map = new Map();
  for (const r of rowsToObjects(values)) {
    const cd = text(r.CDTitle);
    const date = normDate(r.ReleaseDate);
    if (cd && date) map.set(cd, date);
  }
  return map;
}

/**
 * リリースの出来事：CD（CDタイトル）ごとに1つ。発売日は 12_Releases（BE:FIRSTのリリース）から。
 * CD の発売日より前に公開された曲は「曲名（先行）」として別に出す。CDタイトルが空の曲は、その曲1つで1リリース。
 */
function buildReleaseEvents(songs, releaseDates) {
  const events = [];
  const warnings = [];
  const groups = new Map();
  for (const s of songs) {
    if (!s.ReleaseDate && !s.CDTitle) continue;
    if (!s.CDTitle) { events.push({date: s.ReleaseDate, kind: 'release', name: s.Title, songIds: [String(s.SongID)]}); continue; }
    if (!groups.has(s.CDTitle)) groups.set(s.CDTitle, []);
    groups.get(s.CDTitle).push(s);
  }
  for (const [cd, list] of groups) {
    const forms = new Map();
    for (const s of list) if (s.Form) forms.set(s.Form, (forms.get(s.Form) || 0) + 1);
    const form = [...forms.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    let date = releaseDates.get(cd);
    if (!date) {
      const title = list.find((s) => s.IsTitleTrack && s.ReleaseDate);
      date = title ? title.ReleaseDate : list.map((s) => s.ReleaseDate).filter(Boolean).sort()[0];
      warnings.push(`BE:FIRSTのリリースに無い CD「${cd}」は、仮に ${date || '日付なし'} にしています（管理画面の BE:FIRSTのリリースに足してください）`);
    }
    if (!date) continue;
    events.push({date, kind: 'release', name: form ? `${cd}（${form}）` : cd, songIds: list.map((s) => String(s.SongID))});
    for (const s of list) {
      if (s.ReleaseDate && s.ReleaseDate < date) events.push({date: s.ReleaseDate, kind: 'release', name: `${s.Title}（先行）`, pre: true, songIds: [String(s.SongID)]});
    }
  }
  for (const cd of releaseDates.keys()) if (!groups.has(cd)) warnings.push(`BE:FIRSTのリリースの「${cd}」に当たる曲がありません（CDタイトルの書き方を確認してください）`);
  return {events, warnings};
}

export function buildEvents(songsJson, tvJson, firstDate, dataEnd, releaseDates = new Map()) {
  const release = buildReleaseEvents(songsJson.songs, releaseDates);
  const events = [...release.events];
  const programName = new Map(tvJson.programs.map((p) => [p.programId, p.name]));
  const seasonal = new Set(tvJson.programs.filter((p) => SEASON_PROGRAM_CATEGORIES.includes(p.category)).map((p) => p.programId));
  const tvByDate = new Map();
  for (const a of tvJson.appearances) {
    if (seasonal.has(a.programId)) continue;
    const name = programName.get(a.programId) || a.programId;
    if (!tvByDate.has(a.date)) tvByDate.set(a.date, []);
    if (!tvByDate.get(a.date).includes(name)) tvByDate.get(a.date).push(name);
  }
  for (const [date, names] of tvByDate) events.push({date, kind: 'tv', name: names.join('・')});
  if (firstDate && dataEnd) {
    for (let y = Number(firstDate.slice(0, 4)); y <= Number(dataEnd.slice(0, 4)); y++) {
      for (const [kind, s] of Object.entries(SEASONS)) {
        const start = `${y}-${s.start}`;
        if (start > dataEnd) continue;
        const end = s.end < s.start ? `${y + 1}-${s.end}` : `${y}-${s.end}`;
        events.push({date: start, end, kind, name: `${s.label} ${y}`});
      }
    }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return {json: {events}, rows: events.length, warnings: release.warnings};
}

// ---- 歌割り ----
/**
 * 歌詞の Singer 欄（「M104」「99」「M105,M103_down」「M106,M104_sub」「109」）を、歌った人の ID にする。
 * 99 は 'ALL'。6人と ALL 以外（ゲスト・ほかのグループの人）は 'GUEST'（表示だけ。分析には入れない）。
 * _up / _down（ハモリ）は歌った人に入れ、_sub（後ろで重ねる声）は入れない。
 */
export function parseSingers(value, memberIds) {
  const out = [];
  for (const part of String(value ?? '').split(',')) {
    const m = part.trim().match(/^(.+?)(?:_(up|down|sub))?$/i);
    if (!m || (m[2] || '').toLowerCase() === 'sub') continue;
    const id = m[1] === ALL_SINGER_ID ? 'ALL' : memberIds.has(m[1]) ? m[1] : 'GUEST';
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** Singer 欄で、ハモリ（_up / _down）だけで入っている人の ID（同じ行で主に歌っていれば入れない） */
export function parseHarmony(value, memberIds) {
  const main = [], harm = [];
  for (const part of String(value ?? '').split(',')) {
    const m = part.trim().match(/^(.+?)(?:_(up|down|sub))?$/i);
    if (!m || (m[2] || '').toLowerCase() === 'sub') continue;
    const id = m[1] === ALL_SINGER_ID ? 'ALL' : memberIds.has(m[1]) ? m[1] : 'GUEST';
    (m[2] ? harm : main).push(id);
  }
  return [...new Set(harm.filter((id) => !main.includes(id)))];
}

/** 10_PerformanceMetrics（1行目「歌唱秒数」「センター秒数」、2行目メンバー ID）→ Map<SongID, {sing, center}> */
export function readPerformance(values, memberIds) {
  const [groups = [], ids = [], ...rows] = values || [];
  let mode = '';
  const cols = ids.map((id, i) => {
    const g = text(groups[i]);
    if (g) mode = g === '歌唱秒数' ? 'sing' : g === 'センター秒数' ? 'center' : '';
    return {i, mode, id: text(id)};
  }).filter((c) => c.i > 0 && c.mode && memberIds.has(c.id));
  const map = new Map();
  for (const row of rows) {
    const songId = text(row[0]);
    if (!songId) continue;
    const entry = {sing: {}, center: {}};
    for (const c of cols) {
      const v = toNumber(row[c.i]);
      if (v !== null) entry[c.mode][c.id] = v;
    }
    map.set(songId, {sing: Object.keys(entry.sing).length ? entry.sing : null, center: Object.keys(entry.center).length ? entry.center : null});
  }
  return map;
}

/** 制作者の欄（「SKY-HI, SOTA, その他」）→ 名前の配列。「その他」と隠す名前は入れない */
export function splitCredit(value) {
  return String(value ?? '').split(/[,、]/).map((s) => s.trim()).filter((s) => s && s !== 'その他' && !isHiddenName(s));
}

/** 言葉が行に入っているか。英語は単語の頭から（大文字・小文字は区別しない）、日本語はどこにあっても */
export function phraseMatcher(word) {
  if (/^[A-Za-z]/.test(word)) {
    const re = new RegExp(`(^|[^A-Za-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    return (line) => re.test(line);
  }
  return (line) => String(line).includes(word);
}

/**
 * parts.json：BE:FIRST の曲ごとの歌割り・制作。歌詞の本文は入れない。
 * {members: [{id, name, color}], themes: [{name, words}], songs: [{SongID, analysis, sing, center, lines, lyricists, composers, choreographers, phrases}]}
 *   analysis … 歌割りの分析の区分（6人・ユニット・コラボ。06_Songs の PartAnalysis。空欄は 6人）。分析に入れるのは 6人 だけ
 *   sing / center … {メンバーID: 秒}（無ければ null）
 *   lines … 歌詞の行の順に、歌った人の ID の配列（'ALL' は全員、'GUEST' はゲスト）
 *   harmony … {行の番号: [ハモリだけで入っている人の ID]}（パートの順番の表示で外す）
 *   phrases … {言葉: {メンバーID か ALL: その言葉が入った行を歌った回数}}（1回以上のものだけ。ゲストは数えない）
 * warnings … 区分が空欄・知らない値の曲
 * wordStats（配信しない。ログ用）… {言葉: {lines: 入った行の数, songs: 入った曲の数}}（試しの言葉 PHRASE_TRIAL も）
 */
export function buildParts(songsJson, memberValues, creditValues, lyricValues, performanceValues, partAnalysis = new Map()) {
  const blank = [], unknown = [];
  const members = buildMemberList(memberValues);
  const memberIds = new Set(members.map((m) => m.id));
  const credits = new Map(rowsToObjects(creditValues).map((r) => [text(r.SongID), r]));
  const performance = readPerformance(performanceValues, memberIds);
  const lyricRows = new Map();
  for (const r of rowsToObjects(lyricValues)) {
    const id = text(r.SongID);
    if (!id) continue;
    if (!lyricRows.has(id)) lyricRows.set(id, []);
    lyricRows.get(id).push({order: toNumber(r.PartOrder) ?? 0, singers: parseSingers(r.Singer, memberIds), harmony: parseHarmony(r.Singer, memberIds), text: String(r.Lyrics ?? '')});
  }
  const words = PHRASE_THEMES.flatMap((t) => t.words);
  const counted = [...words, ...PHRASE_TRIAL.filter((w) => !words.includes(w))];
  const wordStats = Object.fromEntries(counted.map((w) => [w, {lines: 0, songs: 0}]));
  const songs = songsJson.songs.map((song) => {
    const id = String(song.SongID);
    const c = credits.get(id) || {};
    const p = performance.get(id) || {sing: null, center: null};
    const lines = (lyricRows.get(id) || []).slice().sort((a, b) => a.order - b.order);
    const phrases = {};
    for (const word of counted) {
      const match = phraseMatcher(word);
      const trial = !words.includes(word);
      let hit = 0;
      for (const line of lines) {
        if (!match(line.text)) continue;
        hit++;
        if (trial) continue;
        for (const who of line.singers) {
          if (who === 'GUEST') continue;
          phrases[word] = phrases[word] || {};
          phrases[word][who] = (phrases[word][who] || 0) + 1;
        }
      }
      if (hit) { wordStats[word].lines += hit; wordStats[word].songs++; }
    }
    let analysis = text(partAnalysis.get(id));
    if (!analysis) { blank.push(id); analysis = PART_ANALYSIS_DEFAULT; } else if (!PART_ANALYSIS_TYPES.includes(analysis)) unknown.push(`${id}（${analysis}）`);
    const harmony = {};
    lines.forEach((l, i) => { if (l.harmony.length) harmony[i] = l.harmony; });
    return {SongID: id, analysis, sing: p.sing, center: p.center, lines: lines.map((l) => l.singers), harmony,
      lyricists: splitCredit(c.Lyricists), composers: splitCredit(c.Composers), choreographers: splitCredit(c.Choreographers), phrases};
  });
  const rows = songs.filter((s) => s.sing || s.lines.length).length;
  const warnings = [];
  if (blank.length) warnings.push(`歌割りの区分（06_Songs の PartAnalysis）が空欄の曲は「${PART_ANALYSIS_DEFAULT}」として扱っています: ${blank.join(', ')}`);
  if (unknown.length) warnings.push(`歌割りの区分が ${PART_ANALYSIS_TYPES.join('・')} 以外の曲（分析には入れない）: ${unknown.join(', ')}`);
  return {json: {members, themes: PHRASE_THEMES, songs}, rows, wordStats, warnings};
}

// ---- 全部 ----
const jstIso = (date) => {
  const j = new Date(date.getTime() + 9 * 3600 * 1000);
  return `${j.toISOString().slice(0, 19)}+09:00`;
};

/**
 * 記念日のもとになる日（Universe のホームの「今日は何の日」用）。今日に当たるかは画面で見る。
 * リリース（events の release）と、曲ごとの MV 公開（通常動画の MV・パフォーマンスの最初）・TV 初披露・ライブ初披露（集計対象の曲）。
 * {items: [{from, kind, label}]}（from の古い順）
 */
export function buildAnniversaries(songsJson, youtubeJson, tvJson, liveJson, eventsJson) {
  const title = new Map(songsJson.songs.map((s) => [String(s.SongID), s.Title]));
  const items = eventsJson.events.filter((e) => e.kind === 'release').map((e) => ({from: e.date, kind: 'リリース', label: e.name}));
  const firstOf = (list, kind, suffix) => {
    const seen = new Set();
    [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).forEach((r) => {
      if (seen.has(r.songId) || !title.has(r.songId)) return;
      seen.add(r.songId);
      items.push({from: r.date, kind, label: `「${title.get(r.songId)}」${suffix}${r.where ? `（${r.where}）` : ''}`});
    });
  };
  firstOf(youtubeJson.videos.filter((v) => v.type !== 'shorts' && v.genre === 'MV・パフォーマンス').flatMap((v) => v.songIds.map((id) => ({date: v.date, songId: String(id)}))), 'MV', 'MV公開');
  const programName = new Map(tvJson.programs.map((p) => [p.programId, p.name]));
  firstOf(tvJson.appearances.flatMap((a) => a.songs.map((sg) => ({date: a.date, songId: String(sg.songId), where: programName.get(a.programId) || ''}))), 'TV', 'TV初披露');
  firstOf(liveJson.shows.concat(liveJson.fes || []).flatMap((sh) => sh.setlist.filter((sg) => sg.counted).map((sg) => ({date: sh.date, songId: String(sg.songId), where: sh.title}))), 'ライブ', 'ライブ初披露');
  items.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return {json: {items}, rows: items.length};
}

/** sheets: {metrics, youtubeNormal, youtubeShorts, tvAppearances, tvSongs, tvPrograms, tvMatrix, liveTours, liveShows, liveSetlist, releases, songs, members, credits, lyrics, performance} それぞれ2次元配列 */
export function buildAll(sheets, now = new Date()) {
  const releaseDates = readReleaseDates(sheets.releases || []);
  const songs = buildSongs(sheets.songs);
  const metrics = buildMetrics(sheets.metrics);
  const youtube = buildYoutube(sheets.youtubeNormal, sheets.youtubeShorts, sheets.members || [], sheets.youtubeTiktok || []);
  const tv = buildTv(sheets.tvAppearances, sheets.tvSongs, sheets.tvPrograms, sheets.tvMatrix, songs.titleMap);
  const live = buildLive(sheets.liveTours, sheets.liveShows, sheets.liveSetlist, songs.titleMap);
  const events = buildEvents(songs.json, tv.json, metrics.firstDate, metrics.dataEnd, releaseDates);
  const anniversaries = buildAnniversaries(songs.json, youtube.json, tv.json, live.json, events.json);
  const parts = buildParts(songs.json, sheets.members || [], sheets.credits || [], sheets.lyrics || [], sheets.performance || [], songs.partAnalysis);
  const files = {'metrics.json': metrics.json, 'youtube.json': youtube.json, 'tv.json': tv.json, 'live.json': live.json, 'songs.json': songs.json, 'events.json': events.json, 'anniversaries.json': anniversaries.json, 'parts.json': parts.json};
  const rows = {'metrics.json': metrics.rows, 'youtube.json': youtube.rows, 'tv.json': tv.rows, 'live.json': live.rows, 'songs.json': songs.rows, 'events.json': events.rows, 'anniversaries.json': anniversaries.rows, 'parts.json': parts.rows};
  const manifest = {
    version: jstIso(now), generatedAt: jstIso(now), dataEnd: metrics.dataEnd,
    files: Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, {rows: v}])),
  };
  const warnings = [];
  if (metrics.unknownMetrics.length) warnings.push(`指標 ${metrics.unknownMetrics.join(', ')} は使わない（7つの外）`);
  if (youtube.hiddenCount) warnings.push(`外す名前が題名に入っていた ${youtube.hiddenCount} 本は、名前を消して数に入れた（画面の一覧には出さない）`);
  if (youtube.skippedUnclassified) warnings.push(`YouTube の分類が空欄（または日付・IDが無い）の ${youtube.skippedUnclassified} 行は入れていない`);
  warnings.push(...events.warnings, ...parts.warnings);
  if (!parts.rows) warnings.push('歌割り（parts.json）が0曲です（07_SongCredits・08_LyricsParts・10_PerformanceMetrics を確認してください）');
  if (live.songsWithoutTitle.length) warnings.push(`曲名が見つからない SongID（ライブ）: ${live.songsWithoutTitle.join(', ')}`);
  return {files, manifest, warnings, wordStats: parts.wordStats};
}

/** 配信してよい中身か。だめなら理由の配列を返す（空なら OK） */
export function checkBuild({files, manifest}) {
  const problems = [];
  if (!manifest.dataEnd) problems.push('dataEnd が決まらない（指標_日次が空？）');
  // 記念日・歌割りは 0 件でも配信を止めない（ほかの画面は動くので。歌割りは注意を出す）
  for (const [name, info] of Object.entries(manifest.files)) if (!info.rows && name !== 'anniversaries.json' && name !== 'parts.json') problems.push(`${name} の件数が0`);
  if (files['metrics.json'].daily.length < 30) problems.push('指標の日数が少なすぎる');
  return problems;
}
