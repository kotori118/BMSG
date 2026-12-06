#!/usr/bin/env node
/**
 * BE:STATS の画面確認用サンプル（作り物のデータ）を web/bestats-sample/ に書く。
 * 形は docs の BE:STATS 指示書 2-4 の JSON と同じ。本物のデータは GitHub Actions が R2 に置く（このサンプルは本番では使わない）。
 *   node scripts/make-bestats-sample.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import {buildEvents, buildAnniversaries, buildParts, titleMembers, addSnsTotal} from './bestats/lib/transform.mjs';
import {SNS_TOTAL} from './bestats/config.mjs';

const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'web', 'bestats-sample');
const DATA_END = '2026-11-29';
const day = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return day(d); };

const METRICS = [
  {id: 'spotify_monthly_listeners', name: 'Spotify 月間リスナー', media: 'spotify', unit: '人', start: 1500000, perDay: 1800},
  {id: 'youtube_total_views', name: 'YouTube 総再生', media: 'youtube', unit: '回', start: 1500000000, perDay: 330000},
  {id: 'spotify_followers', name: 'Spotify フォロワー', media: 'spotify', unit: '人', start: 100000, perDay: 90},
  {id: 'youtube_subscribers', name: 'YouTube 登録者', media: 'youtube', unit: '人', start: 2300000, perDay: 330, step: 10000},
  {id: 'instagram_followers_official', name: 'Instagram フォロワー', media: 'instagram', unit: '人', start: 1000000, perDay: 280},
  {id: 'x_followers_official', name: 'X フォロワー', media: 'x', unit: '人', start: 1100000, perDay: 120},
  {id: 'tiktok_followers_official', name: 'TikTok フォロワー', media: 'tiktok', unit: '人', start: 700000, perDay: 3000},
];
const DAYS = 700;
// 画面確認用：節目への到達（最後の7日以内）と、30日で3%以上の伸びがホームに出るように作る
const CROSS = {instagram_followers_official: {value: 1500000, daysAgo: 3}, youtube_subscribers: {value: 2500000, daysAgo: 1}};
const startDate = addDays(DATA_END, -(DAYS - 1));
const daily = [];
for (let i = 0; i < DAYS; i++) {
  const row = {date: addDays(startDate, i)};
  for (const m of METRICS) {
    if (i < 30 && m.id === 'tiktok_followers_official') { row[m.id] = null; continue; } // 欠測のサンプル
    if ((i >= 640 && i <= 644 && m.id === 'spotify_monthly_listeners') || ((i === 660 || i === 661) && m.id === 'spotify_followers')) { row[m.id] = null; continue; } // 途中の欠測（点線で埋めるところ）
    let v = m.start + Math.round(m.perDay * i + Math.sin(i / 9) * m.perDay * 6);
    const cross = CROSS[m.id];
    if (cross) { // crossIndex の日に初めて cross.value 以上になる直線
      const crossIndex = DAYS - 1 - cross.daysAgo;
      v = cross.value + Math.round(m.perDay * (i - crossIndex));
    }
    if (m.step) v = Math.floor(v / m.step) * m.step; // 登録者は1,000人単位でしか変わらない
    if (m.id === 'youtube_total_views') v = m.start + Math.floor(i / 7) * m.perDay * 7; // 更新日以外は同じ値
    row[m.id] = v;
  }
  daily.push(row);
}

const songs = Array.from({length: 12}, (_, i) => ({
  SongID: String(1001 + i), Title: `サンプル曲${i + 1}`, ArtistID: 'G1', ReleaseDate: addDays('2025-01-10', i * 45), Form: Math.floor(i / 3) % 2 ? 'アルバム' : 'シングル', CDTitle: i === 11 ? '' : `サンプルCD${Math.floor(i / 3) + 1}`, IsTitleTrack: i % 3 === 0,
}));

// 決まった並びの疑似乱数（毎回同じサンプルになる）
let seed = 12345;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const dateIn = (from, days) => addDays(from, Math.floor(rand() * days));

const programs = [
  {programId: 'PG001', name: 'サンプル歌謡祭', station: 'サンプルテレビ系', category: '年末特番'},
  {programId: 'PG002', name: 'サンプルベストアーティスト', station: 'サンプルテレビ系', category: '年末特番'},
  {programId: 'PG003', name: 'サンプル紅白', station: 'サンプルテレビ系', category: '年末特番'},
  {programId: 'PG010', name: 'サンプル夏フェス', station: 'サンプルテレビ系', category: '夏特番'},
  {programId: 'PG011', name: 'サンプル音楽の日', station: 'サンプルテレビ系', category: '夏特番'},
  {programId: 'PG020', name: 'サンプルミュージック', station: 'サンプルテレビ系', category: 'レギュラー'},
  {programId: 'PG021', name: 'サンプルライブショー', station: 'サンプルテレビ系', category: 'レギュラー'},
  {programId: 'PG030', name: 'サンプルスペシャル', station: 'サンプルテレビ系', category: '特番・その他'},
];
const appearances = [];
for (let i = 0; i < 46; i++) {
  const date = dateIn('2023-01-05', 1420);
  if (date > DATA_END) continue;
  const prog = pick(programs);
  const count = 1 + Math.floor(rand() * 3);
  appearances.push({appearanceId: 'AP' + String(i + 1).padStart(4, '0'), programId: prog.programId, date,
    songs: Array.from({length: count}, (_, k) => { const sg = pick(songs); return {order: k + 1, songId: sg.SongID, title: sg.Title}; })});
}
appearances.sort((a, b) => a.date.localeCompare(b.date));
const years = [2023, 2024, 2025, 2026];
const matrix = programs.map((p) => ({programId: p.programId, years: Object.fromEntries(years.map((y) => {
  const has = appearances.some((a) => a.programId === p.programId && a.date.startsWith(String(y)));
  return [y, y === 2026 && p.category === '年末特番' ? (p.programId === 'PG002' ? '予' : '？') : (has ? '○' : '×')];
}))}));

const regions = ['東京都', '大阪府', '愛知県', '福岡県', '北海道', '宮城県'];
const tours = [
  {tourId: 'TR001', name: 'サンプルツアー 2025', start: '2025-04-01', end: '2025-07-31'},
  {tourId: 'TR002', name: 'サンプルアリーナツアー 2026', start: '2026-03-01', end: '2026-06-30'},
  {tourId: 'TR003', name: 'サンプルファンミーティング', start: '2026-09-01', end: '2026-10-31'},
  {tourId: 'TR004', name: 'サンプル年末ライブ', start: '2026-12-20', end: '2026-12-20'},
];
const shows = [];
let showNo = 1;
tours.forEach((t, ti) => {
  const n = ti === 3 ? 1 : 6 + ti * 2;
  for (let k = 0; k < n; k++) {
    const date = ti === 3 ? t.start : addDays(t.start, Math.floor(k * (bsDays(t.start, t.end) / Math.max(n - 1, 1))));
    const hasSetlist = ti !== 3 && !(ti === 2 && k % 3 === 2);
    const setCount = 14 + Math.floor(rand() * 5);
    const setlist = hasSetlist ? Array.from({length: setCount}, (_, o) => {
      const song = pick(songs);
      return {order: o + 1, songId: song.SongID, title: song.Title, section: o >= setCount - 3 ? 'ENCORE' : 'MAIN', counted: true};
    }) : [];
    shows.push({eventId: 'EVT' + String(showNo++).padStart(3, '0'), date, tourId: t.tourId, title: t.name, venue: 'サンプル会場' + (k + 1), region: pick(regions), slot: k % 2 ? '夜公演' : '昼公演', setlist});
  }
});
// フェス（単独とは別。FesID）。乱数は使わない（ほかのサンプルの並びを変えないため）
const fes = [['2025-08-16', 'サンプルフェス 2025', '大阪府'], ['2025-09-13', 'サンプルロックフェス 2025', '千葉県'], ['2026-08-15', 'サンプルフェス 2026', '千葉県']]
  .map(([date, title, region], i) => ({eventId: 'FES' + String(i + 1).padStart(3, '0'), date, title, venue: 'サンプル野外会場', region, slot: '通常',
    setlist: songs.slice(i, i + 5).map((song, o) => ({order: o + 1, songId: song.SongID, title: song.Title, section: 'MAIN', counted: true}))}));
function bsDays(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000); }
tours.forEach((t) => {
  const own = shows.filter((x) => x.tourId === t.tourId);
  t.shows = own.length; t.showsWithSetlist = own.filter((x) => x.setlist.length).length;
});

const genres = ['MV・パフォーマンス', 'Vlog', 'Behind', 'ダンス', 'テレビ歌唱', 'ライブ本編', 'バラエティ', '告知・Teaser'];
const shortGenres = ['楽曲関連Short', 'その他Short', 'ダンスShort', 'ライブ関連Short'];
const members = ['SOTA', 'SHUNTO', 'MANATO', 'RYUHEI', 'JUNON', 'LEO'];
const videos = [];
let vn = 0;
const addVideo = (v) => {
  const songIds = v.songIds || (v.songId ? [String(v.songId)] : []);
  videos.push({videoId: 'SAMPLE' + String(++vn).padStart(6, '0'), liveRef: null, tvRef: null, ...v, songId: songIds[0] ?? null, songIds});
};
// ふつうの動画（ジャンルは年によって偏らせる：バラエティは2024年に多い）
for (let i = 0; i < 110; i++) {
  const date = dateIn('2023-02-01', 1390);
  if (date > DATA_END) continue;
  const genre = date.startsWith('2024') && rand() < 0.4 ? 'バラエティ' : pick(genres);
  const linkable = !['MV・パフォーマンス', 'ダンス', 'Behind'].includes(genre); // MV・ダンス・Behind は下の曲ごとの流れで作る
  addVideo({date, title: `サンプル動画 ${i + 1}`, type: 'normal', genre, songId: linkable && rand() < 0.5 ? pick(songs).SongID : null});
}
// 曲ごとの動画の流れ：MV→ダンス→Behind→Short。曲ごとに日数を変える（全曲まとめのランキング用）。
// songs[4] と songs[10] はダンス3日後・Short が長く続く。1曲はダンスが MV より先、1曲は MV なし
songs.forEach((song, i) => {
  const mv = song.ReleaseDate;
  if (mv > DATA_END) return;
  const long = i === 4 || i === 10;
  if (i !== 7) addVideo({date: mv, title: `${song.Title} -Music Video-`, type: 'normal', genre: 'MV・パフォーマンス', songId: song.SongID});
  const dance = long ? 3 : i === 2 ? -2 : 1 + Math.floor(rand() * 20);
  if (i !== 5) addVideo({date: addDays(mv, dance), title: `${song.Title} -Dance Practice-`, type: 'normal', genre: 'ダンス', songId: song.SongID});
  addVideo({date: addDays(mv, long ? 6 : 4 + Math.floor(rand() * 30)), title: `${song.Title} -Behind The Scenes-`, type: 'normal', genre: 'Behind', songId: song.SongID});
  if (long) addVideo({date: addDays(mv, 40), title: `${song.Title} -Behind The Scenes #2-`, type: 'normal', genre: 'Behind', songId: song.SongID});
  const shortCount = long ? 14 : 2 + Math.floor(rand() * 5);
  for (let k = 0; k < shortCount; k++) {
    const date = addDays(mv, 1 + k * 28);
    if (date > DATA_END) break;
    addVideo({date, title: `${song.Title} #${members[k % 6]} #BF_SAMPLE #BEFIRST`, type: 'shorts', genre: '楽曲関連Short', songId: song.SongID});
  }
});
// 曲IDが2つ入った動画（「1001 / 1002」のような欄）
addVideo({date: addDays(songs[1].ReleaseDate, 10), title: `${songs[0].Title} & ${songs[1].Title} -Behind-`, type: 'normal', genre: 'Behind', songIds: [songs[0].SongID, songs[1].SongID]});
// ショート：必ずハッシュタグ付き（メンバー名・曲・共演者）。1本には隠す名前のタグも入れて、出ないことを確かめる
for (let i = 0; i < 160; i++) {
  const date = dateIn('2023-02-01', 1390);
  if (date > DATA_END) continue;
  const m = members[Math.floor(rand() * 6)];
  const m2 = rand() < 0.3 ? ` #${members[Math.floor(rand() * 6)]}` : '';
  const hidden = i === 7 ? ' #RYOKI' : '';
  const tags = date.startsWith('2025') && rand() < 0.5 ? `#${members[0]}` : `#${m}`;
  addVideo({date, title: `サンプル Short ${i + 1} ${tags}${m2}${hidden} #BEFIRST`, type: 'shorts', genre: pick(shortGenres), songId: rand() < 0.5 ? pick(songs).SongID : null});
}
videos.sort((a, b) => b.date.localeCompare(a.date));
// ショートは TikTok が主（配信の buildYoutube と同じ形）。2024年5月から、5本のうち3本は TikTok と YouTube の両方、1本は TikTok だけ、ほかは YouTube だけ
videos.forEach((v, i) => {
  const tt = v.type === 'shorts' && v.date >= '2024-05-01' && i % 5 < 4;
  const id = '7' + String((i % 5 === 3 ? 200000000000000000 : 100000000000000000) + i);
  Object.assign(v, tt ? {tiktokId: id, url: 'https://www.tiktok.com/@befirst_official/video/' + id, ytTitle: i % 5 === 3 ? null : v.title, platforms: i % 5 === 3 ? ['tiktok'] : ['tiktok', 'youtube']} : {tiktokId: null, url: null, ytTitle: null, platforms: ['youtube']});
  if (tt && i % 5 === 3) v.videoId = null;
  v.hidden = false;
  v.members = titleMembers([v.title, v.ytTitle], members);
});

// 出来事は配信側と同じ作り方（CDごと・先行・年末特番と夏特番は入れない）。CD の発売日は、その CD の最後の曲の日
const releaseDates = new Map();
for (const sg of songs) if (sg.CDTitle && (!releaseDates.has(sg.CDTitle) || sg.ReleaseDate > releaseDates.get(sg.CDTitle))) releaseDates.set(sg.CDTitle, sg.ReleaseDate);
const events = buildEvents({songs}, {programs, appearances}, daily[0].date, DATA_END, releaseDates).json.events;

const anniversaries = buildAnniversaries({songs}, {videos}, {programs, appearances}, {shows, fes}, {events}).json.items;

// 歌割り：配信と同じ関数で、作り物のシートから作る（最後の曲は歌割りのデータなし）。他のサンプルを変えないよう、乱数はここで最後に使う
const memberSheet = [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder', 'RecordStatus'],
  ...['#00AFCC', '#868686', '#948BDB', '#00552E', '#E60033', '#EE7800'].map((c, i) => [`M10${i + 1}`, 'G1', members[i], c, String(i + 1), 'ACTIVE'])];
const ids = memberSheet.slice(1).map((r) => r[0]);
const creators = {lyricists: ['作詞者A', '作詞者B', '作詞者C', members[0], members[2]], composers: ['作曲者A', '作曲者B', '作曲者C', members[1]], choreographers: ['振付A', '振付B', members[0], members[4]]};
const creditSheet = [['SongID', 'Lyricists', 'Composers', 'Choreographers']];
const lyricSheet = [['SongID', 'PartOrder', 'Singer', 'Lyrics']];
const perfSheet = [['SongID', '歌唱秒数', '', '', '', '', '', 'センター秒数'], ['', ...ids, ...ids]];
const words = ['夢', '君', '光', '未来', '明日', '僕ら', 'Dance', 'ここ', 'いま'];
songs.slice(0, 11).forEach((sg, n) => {
  const two = (list) => [...new Set([pick(list), pick(list)])].join(', ');
  creditSheet.push([sg.SongID, two(creators.lyricists), two(creators.composers), pick(creators.choreographers)]);
  const lead = n % 4 === 1 ? Math.floor(rand() * 6) : -1; // 4曲に1曲は1人が多い曲
  const weight = ids.map((_, i) => (i === lead ? 4 : 1) + rand());
  const choose = () => { let r = rand() * weight.reduce((a, b) => a + b, 0); for (let i = 0; i < 6; i++) { r -= weight[i]; if (r <= 0) return i; } return 5; };
  const sing = Array(6).fill(0);
  const center = ids.map(() => Math.round(10 + rand() * 40));
  for (let k = 0; k < 30; k++) {
    const roll = rand();
    const a = choose();
    let singer = ids[a];
    if (roll < 0.12) singer = '99';
    else if (roll < 0.14) singer = '109';
    else if (roll < 0.2) singer = `${ids[a]},${ids[(a + 1 + Math.floor(rand() * 5)) % 6]}_down`;
    if (singer !== '99') sing[a] += 3 + Math.round(rand() * 6);
    lyricSheet.push([sg.SongID, String(k + 1), singer, `${pick(words)}の歌詞 ${k + 1}`]);
  }
  if (lead >= 0) center[lead] += 40;
  perfSheet.push([sg.SongID, ...sing.map((v) => v.toFixed(1)), ...center.map((v) => v.toFixed(1))]);
});
const parts = buildParts({songs}, memberSheet, creditSheet, lyricSheet, perfSheet, new Map(songs.map((sg, i) => [sg.SongID, i === 4 ? 'ユニット' : i === 9 ? 'コラボ' : '6人'])));

const files = {
  'metrics.json': {metrics: [...METRICS, SNS_TOTAL].map(({id, name, media, unit}) => ({id, name, media, unit})), daily: addSnsTotal(daily)},
  'youtube.json': {videos, members},
  'tv.json': {programs, appearances, matrix},
  'live.json': {tours, shows, fes},
  'songs.json': {songs},
  'events.json': {events},
  'anniversaries.json': {items: anniversaries},
  'parts.json': parts.json,
};
const rows = {'metrics.json': daily.length, 'youtube.json': videos.length, 'tv.json': appearances.length, 'live.json': shows.length + fes.length, 'songs.json': songs.length, 'events.json': events.length, 'anniversaries.json': anniversaries.length, 'parts.json': parts.rows};

fs.mkdirSync(OUT, {recursive: true});
for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), JSON.stringify(body) + '\n');
const manifest = {version: `${DATA_END}T22:30:00+09:00`, generatedAt: `${DATA_END}T22:30:12+09:00`, dataEnd: DATA_END, files: Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, {rows: v}]))};
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('wrote', Object.keys(files).length + 1, 'files to', OUT);
