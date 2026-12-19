import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {titleMembers, stripHiddenName, phraseMatcher, buildMembers, buildMemberList, parseSingers, parseHarmony, addSnsTotal, readPerformance, splitCredit, buildParts, isHiddenTitle, splitSongIds, buildAnniversaries, normDate, toNumber, rowsToObjects, buildMetrics, buildYoutube, buildSongs, buildTv, buildLive, buildEvents, buildAll, checkBuild, readReleaseDates} from '../scripts/bestats/lib/transform.mjs';
import {signingKey, signRequest, putObject} from '../scripts/bestats/lib/sigv4.mjs';
import {getAccessToken, readSheets} from '../scripts/bestats/lib/sheets.mjs';

// 実物のシートの先頭の行（2026-11-29 に確認したもの）と、壊れやすい場合を足した小さな表
const songs06 = [
  ['SongID', 'Title', 'ArtistID', 'ReleaseDate', 'Form', 'CDTitle', 'IsTitleTrack', 'PartAnalysis'],
  ['1001', 'Shining One', 'G1', '2021-08-16', 'シングル', 'Shining One', 'TRUE', '6人'],
  ['2036', 'Touch', 'G2', '2026/10/21'],
  [],
  ['1061', 'NOW U KNOW', 'G1', '2026/11/02'],
  ['5032', 'To The First', 'M501'],
  ['1075', 'Royal', 'G1', '', 'シングル', '', 'FALSE', 'コラボ'],
];
const metricsValues = [
  ['date', 'metric', 'value'],
  ['2021-08-17', 'spotify_monthly_listeners', '10,300'],
  ['2021-08-18', 'spotify_monthly_listeners', '10,300'],
  ['2021-08-18', 'youtube_total_views', '1805124481'],
  ['2021-08-19', 'youtube_subscribers', ''],
  ['2021-08-19', 'unknown_metric', '5'],
];
const ytNormal = [
  ['動画ID', 'タイトル', '公開日', '分類', 'SongID', 'ライブID', '出演ID'],
  ['VkX3oC6g3h4', 'BE:FIRST / NOW U KNOW -from TBS系「CDTVライブ！ライブ！」-', '2026-11-10', 'テレビ歌唱', '1061', '', 'AP0185'],
  ['FZPAd4q63ps', 'Vlog #29', '2026-11-06', 'Vlog', '', 'TR013'],
  ['XXXXXXXXXXX', '要確認の動画', '2026-11-01', ''],
];
const ytShort = [
  ['動画ID', 'タイトル', '公開日', '分類', 'SongID', 'ライブID', '出演ID'],
  ['VUJDBi5PyBA', 'NOW U KNOW #SOTA', '2026-11-17', '楽曲関連Short', '1061'],
];
const tvAppearances = [['ID', '番組ID', '放送日'], ['AP0005', 'PG001', '2021-11-11'], ['AP0006', 'PG002', '2021/11/17']];
const tvSongs = [['出演ID', '披露順', '楽曲ID'], ['AP0005', '2', '1061'], ['AP0005', '1', '1001'], ['AP0006', '1', '1001']];
const tvPrograms = [['番組ID', '番組名', '放送局', '区分'], ['PG001', 'ベストヒット歌謡祭', '読売テレビ・日本テレビ系', '年末特番'], ['PG002', 'ベストアーティスト', '日本テレビ系', '年末特番']];
const tvMatrix = [['番組ID', '2021', '2022', '2026'], ['PG001', '○', '×', '予'], ['PG002', '○', '？', '？']];
const liveTours = [['TourID', 'ツアー・公演名', 'タイプ', '開始日', '終了日', '既定時刻', 'ReleaseIDs(JSON)', 'Revision', '公演数', 'セトリ済公演数'], ['TR001', '"FIRST" One Man Show', 'SPECIAL', '2021-11-05', '2021-11-05', '', '[]', '0', '2', '2']];
const liveShows = [
  ['EventID', '公演日', '開演日時', 'TourID', '公演名', 'タイプ', '会場形式', '会場', '地域', '区分'],
  ['EVT001', '2021-11-05', '', 'TR001', '"FIRST" One Man Show', 'SPECIAL', 'OTHER', 'TACHIKAWA STAGE GARDEN', '東京都', '昼公演'],
  ['EVT002', '2021-11-05', '', 'TR001', '"FIRST" One Man Show', 'SPECIAL', 'OTHER', 'TACHIKAWA STAGE GARDEN', '東京都', '夜公演'],
];
const liveSetlist = [
  ['EventID', '曲順', 'SongID', 'セクション', 'バージョン', 'アレンジ', '披露集計対象', '披露種類', 'メドレーGroup', '注記'],
  ['EVT001', '3', '5032', 'MAIN', 'FULL', 'NORMAL', 'TRUE', 'COVER'],
  ['EVT001', '1', '1001', 'MAIN', 'FULL', 'NORMAL', 'TRUE', 'ORIGINAL'],
  ['EVT001', '9', '1075', 'ENCORE', 'FULL', 'NORMAL', 'FALSE', 'ORIGINAL'],
  ['EVT001', '10', '7777', 'ENCORE', 'FULL', 'NORMAL', 'TRUE', 'ORIGINAL'],
  ['EVT001', '11', '', 'ENCORE', 'FULL', 'NORMAL', 'FALSE', 'COVER', '', '在るべき形'],
  ['FES001', '1', '1001', 'MAIN', 'FULL', 'NORMAL', 'TRUE', 'ORIGINAL'],
];
const liveFes = [
  ['FesID', '公演日', '開演日時', '公演名', '会場', '地域', '区分'],
  ['FES001', '2021-09-18', '', 'SUPERSONIC 2021', 'ZOZOマリンスタジアム', '千葉県', '通常'],
];

test('日付と数の読み取り：スラッシュ区切り・カンマ・空', () => {
  assert.equal(normDate('2026/6/5'), '2026-06-05');
  assert.equal(normDate('2026-11-10'), '2026-11-10');
  assert.equal(normDate(''), null);
  assert.equal(normDate('abc'), null);
  assert.equal(toNumber('10,300'), 10300);
  assert.equal(toNumber(' 1805124481 '), 1805124481);
  assert.equal(toNumber(''), null);
  assert.equal(toNumber('x'), null);
  assert.deepEqual(rowsToObjects([['a', 'b'], ['1'], [], ['', '']]), [{a: '1', b: ''}]);
});

test('指標：日ごとに横に並べる。カンマを取る。欠測は null。7つの外は無視', () => {
  const r = buildMetrics(metricsValues);
  assert.deepEqual(r.json.daily.map((d) => d.date), ['2021-08-17', '2021-08-18', '2021-08-19']);
  assert.equal(r.json.daily[0].spotify_monthly_listeners, 10300);
  assert.equal(r.json.daily[0].youtube_total_views, null);
  assert.equal(r.json.daily[1].youtube_total_views, 1805124481);
  assert.equal(r.json.daily[2].youtube_subscribers, null);
  assert.equal(r.json.metrics.length, 8);
  assert.equal(r.json.metrics.at(-1).id, 'sns_followers_total');
  assert.deepEqual(r.unknownMetrics, ['unknown_metric']);
  assert.equal(r.dataEnd, '2021-08-19');
});

test('SNS の総フォロワー：4つの合計。無い日は前の日の値、4つそろうまでは null', () => {
  const ids = ['youtube_subscribers', 'instagram_followers_official', 'x_followers_official', 'tiktok_followers_official'];
  const row = (date, vals) => Object.fromEntries([['date', date], ...ids.map((id, i) => [id, vals[i]])]);
  const daily = addSnsTotal([row('d1', [10, 20, 30, null]), row('d2', [11, 20, 30, 5]), row('d3', [12, null, 31, 6])]);
  assert.deepEqual(daily.map((d) => d.sns_followers_total), [null, 66, 69]);
});

test('YouTube：分類が空欄の行は入れない。通常動画と Shorts を区別。末尾が空で短い行も読める', () => {
  const r = buildYoutube(ytNormal, ytShort);
  assert.equal(r.rows, 3);
  assert.equal(r.skippedUnclassified, 1);
  const byId = Object.fromEntries(r.json.videos.map((v) => [v.videoId, v]));
  assert.equal(byId.VkX3oC6g3h4.type, 'normal');
  assert.equal(byId.VkX3oC6g3h4.tvRef, 'AP0185');
  assert.equal(byId.FZPAd4q63ps.songId, null);
  assert.equal(byId.FZPAd4q63ps.liveRef, 'TR013');
  assert.equal(byId.VUJDBi5PyBA.type, 'shorts');
  assert.equal(r.json.videos[0].date >= r.json.videos[1].date, true);
});

test('ショート：TikTok を主に、同じ動画は1本にまとめ、YouTube だけのものを足す。メンバーは # なしの名前も見る', () => {
  const head = ['動画ID', 'タイトル', '公開日', '分類', 'SongID'];
  const members = [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder'], ['M101', 'G1', 'SOTA', '', '1'], ['M106', 'G1', 'LEO', '', '6'], ['M105', 'G1', 'JUNON', '', '5']];
  const yt = [head, ['Y1', 'Missing #BEFIRST', '2026-07-01', '楽曲関連Short', '1065'], ['Y2', 'old short #SOTA', '2023-01-01', 'その他Short', ''], ['Y3', 'no date', '', 'その他Short', '']];
  const tt = [[...head, 'ライブID', '出演ID', 'YouTube動画ID', 'URL'],
    ['T1', 'Missing #LEO', '2026-07-02', '楽曲関連Short', '', '', '', 'Y1', 'https://www.tiktok.com/@x/video/T1'],
    ['T2', 'SOTA & JUNON w/ KEIGO', '2026-07-04', '楽曲関連Short', '1065', '', '', '', 'https://www.tiktok.com/@x/video/T2'],
    ['T3', 'Leon と Jsota', '2026-07-05', 'その他Short', '', '', '', '', ''],
    ['T4', '分類なし', '2026-07-06', '', '', '', '', '', '']];
  const r = buildYoutube([head], yt, members, tt);
  const shorts = r.json.videos.filter((v) => v.type === 'shorts');
  assert.deepEqual(shorts.map((v) => [v.tiktokId, v.videoId, v.platforms.join('+')]), [['T3', null, 'tiktok'], ['T2', null, 'tiktok'], ['T1', 'Y1', 'tiktok+youtube'], [null, 'Y2', 'youtube']]);
  const t1 = shorts.find((v) => v.tiktokId === 'T1');
  assert.equal(t1.date, '2026-07-02');
  assert.deepEqual(t1.songIds, ['1065']);
  assert.deepEqual(t1.members, ['LEO']);
  assert.deepEqual(shorts.find((v) => v.tiktokId === 'T2').members, ['SOTA', 'JUNON']);
  assert.deepEqual(shorts.find((v) => v.tiktokId === 'T3').members, []);
  assert.deepEqual(shorts.find((v) => v.videoId === 'Y2').members, ['SOTA']);
  assert.deepEqual(r.shortsCount, {tiktok: 3, both: 1, youtubeOnly: 1});
  assert.deepEqual(titleMembers(['#Leo と #sota'], ['SOTA', 'LEO']), ['SOTA', 'LEO']);
});

test('隠す名前の動画：数には入れるが、題名から名前を消して hidden を付ける（表記ゆれも）', () => {
  assert.equal(isHiddenTitle('x #RYOKI y'), true);
  assert.equal(isHiddenTitle('ryoki'), true);
  assert.equal(isHiddenTitle('リョウキの動画'), true);
  assert.equal(isHiddenTitle('BE:FIRST / NOW U KNOW'), false);
  assert.equal(stripHiddenName('Blissful #RYOKI w/ #小瀧望'), 'Blissful w/ #小瀧望');
  assert.equal(stripHiddenName('#BF_Sailing #BEFIRST #MANATO #ryoki'), '#BF_Sailing #BEFIRST #MANATO');
  const head = ['動画ID', 'タイトル', '公開日', '分類', 'SongID'];
  const members = [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder'], ['M101', 'G1', 'SOTA', '', '1'], ['M107', 'G1', 'RYOKI', '', '7']];
  const r = buildYoutube([head, ['A1', '普通の動画', '2026-01-01', 'Vlog', ''], ['A2', 'RYOKI の動画 #SOTA', '2026-01-02', 'Vlog', '']], [head, ['S1', 'ショート #SOTA', '2026-01-03', '楽曲関連Short', ''], ['S2', 'ショート #RYOKI #SOTA', '2026-01-04', '楽曲関連Short', '']], members);
  const byId = Object.fromEntries(r.json.videos.map((v) => [v.videoId, v]));
  assert.deepEqual(Object.keys(byId).sort(), ['A1', 'A2', 'S1', 'S2']);
  assert.deepEqual([byId.A1.hidden, byId.A2.hidden, byId.S1.hidden, byId.S2.hidden], [false, true, false, true]);
  assert.equal(byId.S2.title, 'ショート #SOTA');
  assert.deepEqual(byId.S2.members, ['SOTA']);
  assert.equal(r.hiddenCount, 2);
  assert.equal(JSON.stringify(r.json).toUpperCase().includes('RYOKI'), false);
  const t = buildYoutube([head], [head], members, [[...head, 'ライブID', '出演ID', 'YouTube動画ID', 'URL'], ['T9', 'リョウキ #SOTA', '2026-02-01', 'その他Short', '', '', '', '', '']]);
  assert.deepEqual(t.json.videos.map((v) => [v.tiktokId, v.hidden, v.title]), [['T9', true, '#SOTA']]);
});

test('メンバー：G1 の ACTIVE だけ。表示順。隠す名前は入れない', () => {
  const values = [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder', 'RecordStatus'],
    ['M102', 'G1', 'SHUNTO', '', '2', 'ACTIVE'], ['M101', 'G1', 'SOTA', '', '1', 'ACTIVE'], ['M107', 'G1', 'RYOKI', '', '7', 'ACTIVE'], ['M108', 'G1', 'OLD', '', '8', 'ARCHIVED'], ['M201', 'G2', 'KAIRYU', '', '1', 'ACTIVE']];
  assert.deepEqual(buildMembers(values), ['SOTA', 'SHUNTO']);
  assert.deepEqual(buildMembers([]), []);
});

// ---- 歌割り（parts.json） ----
const members02 = [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder', 'RecordStatus'],
  ['M101', 'G1', 'SOTA', '#00AFCC', '1', 'ACTIVE'], ['M102', 'G1', 'SHUNTO', '#868686', '2', 'ACTIVE'], ['M107', 'G1', 'RYOKI', '#000000', '7', 'ACTIVE'], ['M201', 'G2', 'KAIRYU', '#334080', '7', 'ACTIVE']];

test('歌割り：メンバーは ID・名前・色。隠す名前は入れない', () => {
  assert.deepEqual(buildMemberList(members02), [{id: 'M101', name: 'SOTA', color: '#00AFCC'}, {id: 'M102', name: 'SHUNTO', color: '#868686'}]);
});

test('歌割り：歌った人の読み方（99 は ALL、6人以外は GUEST、ハモリは入れる、_sub は入れない）', () => {
  const ids = new Set(['M101', 'M102', 'M103']);
  assert.deepEqual(parseSingers('M101', ids), ['M101']);
  assert.deepEqual(parseSingers('99', ids), ['ALL']);
  assert.deepEqual(parseSingers('M102,M103_down', ids), ['M102', 'M103']);
  assert.deepEqual(parseSingers('M102_down,M101_up', ids), ['M102', 'M101']);
  assert.deepEqual(parseSingers('99,M101_sub', ids), ['ALL']);
  assert.deepEqual(parseSingers('M103,109_up', ids), ['M103', 'GUEST']);
  assert.deepEqual(parseSingers('M107', ids), ['GUEST']);
  assert.deepEqual(parseSingers('903,904_up', ids), ['GUEST']);
  assert.deepEqual(parseSingers('M201,M101', ids), ['GUEST', 'M101']);
  assert.deepEqual(parseSingers('M101,905_sub', ids), ['M101']);
  assert.deepEqual(parseSingers('', ids), []);
  assert.deepEqual(parseHarmony('M102,M103_down', ids), ['M103']);
  assert.deepEqual(parseHarmony('M102,M101', ids), []);
  assert.deepEqual(parseHarmony('M101,M101_up,M104_sub', ids), []);
});

test('歌割り：歌唱秒数・センター秒数（見出し2行）。空の曲は null', () => {
  const values = [['SongID', '歌唱秒数', '', 'センター秒数', ''], ['', 'M101', 'M102', 'M101', 'M102'], ['1001', '19.3', '25.7', '71.0', ''], ['1002'], ['1003', '1,000', 'x', '', '']];
  const r = readPerformance(values, new Set(['M101', 'M102']));
  assert.deepEqual(r.get('1001'), {sing: {M101: 19.3, M102: 25.7}, center: {M101: 71}});
  assert.deepEqual(r.get('1002'), {sing: null, center: null});
  assert.deepEqual(r.get('1003'), {sing: {M101: 1000}, center: null});
});

test('言葉の探し方：英語は単語の頭から（大文字・小文字は区別しない）、日本語はどこでも', () => {
  assert.equal(phraseMatcher('Fly')('fly high'), true);
  assert.equal(phraseMatcher('Fly')('FLYING'), true);
  assert.equal(phraseMatcher('Fly')('butterfly'), false);
  assert.equal(phraseMatcher('Go')('good'), true);
  assert.equal(phraseMatcher('Go')('ego'), false);
  assert.equal(phraseMatcher('First')('BE:FIRST'), true);
  assert.equal(phraseMatcher('輝')('輝きを'), true);
});

test('歌割り：制作者は「その他」と隠す名前を入れない', () => {
  assert.deepEqual(splitCredit('SOTA, SHUNTO, その他, Matt Cab'), ['SOTA', 'SHUNTO', 'Matt Cab']);
  assert.deepEqual(splitCredit('RYOKI, SKY-HI'), ['SKY-HI']);
  assert.deepEqual(splitCredit(''), []);
});

test('歌割り：parts.json（BE:FIRST の曲だけ・行の順・言葉の回数・歌詞の本文は入れない）', () => {
  const songs = buildSongs(songs06).json;
  const credits = [['SongID', 'Lyricists', 'Composers', 'Choreographers'], ['1001', 'SKY-HI', 'SKY-HI, ☆Taku Takahashi', 'NOPPO'], ['2036', 'X', 'X', 'X']];
  const lyrics = [['SongID', 'PartOrder', 'Singer', 'Lyrics'],
    ['1001', '2', 'M102,M101_up', '僕らの夢'], ['1001', '1', 'M101', '君と夢を見る'], ['1001', '3', '99', '夢 LOVE'], ['1001', '4', 'M107', '秘密の歌詞 夢'], ['2036', '1', 'M201', 'ちがうグループ']];
  const performance = [['SongID', '歌唱秒数', '', 'センター秒数', ''], ['', 'M101', 'M102', 'M101', 'M102'], ['1001', '10', '20', '5', '5']];
  const r = buildParts(songs, members02, credits, lyrics, performance, buildSongs(songs06).partAnalysis);
  assert.deepEqual(r.json.members.map((m) => m.id), ['M101', 'M102']);
  assert.deepEqual(r.json.songs.map((s) => s.SongID), ['1001', '1061', '1075']);
  const s = r.json.songs[0];
  assert.deepEqual(s.lines, [['M101'], ['M102', 'M101'], ['ALL'], ['GUEST']]);
  assert.deepEqual(s.harmony, {1: ['M101']});
  assert.deepEqual(s.sing, {M101: 10, M102: 20});
  assert.deepEqual(s.center, {M101: 5, M102: 5});
  assert.deepEqual([s.lyricists, s.composers, s.choreographers], [['SKY-HI'], ['SKY-HI', '☆Taku Takahashi'], ['NOPPO']]);
  assert.deepEqual(s.phrases['夢'], {M101: 2, M102: 1, ALL: 1});
  assert.deepEqual(s.phrases['君'], {M101: 1});
  assert.deepEqual(s.phrases.Love, {ALL: 1});
    assert.deepEqual(r.wordStats['夢'], {lines: 4, songs: 1});
  assert.deepEqual(r.wordStats['光'], {lines: 0, songs: 0});
  assert.deepEqual(r.json.themes[0], {name: '夢・未来', words: ['夢', '未来', '明日']});
  assert.deepEqual(r.json.songs.map((x) => x.analysis), ['6人', '6人', 'コラボ'], '空欄は 6人');
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /1061/);
  const odd = buildParts(songs, members02, credits, lyrics, performance, new Map([['1001', 'ソロ'], ['1061', '6人'], ['1075', 'ユニット']]));
  assert.match(odd.warnings[0], /1001（ソロ）/);
  assert.deepEqual(r.json.songs[1], {SongID: '1061', analysis: '6人', sing: null, center: null, lines: [], harmony: {}, lyricists: [], composers: [], choreographers: [], phrases: {}});
  assert.equal(r.rows, 1);
  const out = JSON.stringify(r.json);
  for (const word of ['君と夢を見る', '秘密の歌詞', 'ちがうグループ', 'RYOKI', 'M107', 'M201']) assert.equal(out.includes(word), false, word);
});

test('楽曲：BE:FIRST（G1）だけ。発売日を直す。空行は飛ばす。曲名は全曲ぶん引ける', () => {
  const r = buildSongs(songs06);
  assert.deepEqual(r.json.songs.map((s) => s.SongID), ['1001', '1061', '1075']);
  assert.equal(r.json.songs[1].ReleaseDate, '2026-11-02');
  assert.equal(r.json.songs[2].ReleaseDate, null);
  assert.equal(r.json.songs[0].IsTitleTrack, true);
  assert.equal(r.json.songs[2].IsTitleTrack, false);
  assert.equal(r.titleMap.get('5032'), 'To The First');
  assert.equal(r.titleMap.get('2036'), 'Touch');
});

test('TV：披露順に並べ、曲名を付ける。マトリクスの記号はそのまま', () => {
  const titleMap = buildSongs(songs06).titleMap;
  const r = buildTv(tvAppearances, tvSongs, tvPrograms, tvMatrix, titleMap);
  assert.equal(r.rows, 2);
  assert.deepEqual(r.json.appearances[0].songs.map((s) => [s.order, s.songId, s.title]), [[1, '1001', 'Shining One'], [2, '1061', 'NOW U KNOW']]);
  assert.equal(r.json.appearances[1].date, '2021-11-17');
  assert.deepEqual(r.json.matrix[1].years, {2021: '○', 2022: '？', 2026: '？'});
  assert.equal(r.json.programs[0].category, '年末特番');
});

test('ライブ：セトリは曲順。披露集計対象は真偽値。曲名はカバー曲も（曲マスターにない曲は注記の曲名）。公演種別・会場形式は入れない', () => {
  const titleMap = buildSongs(songs06).titleMap;
  const r = buildLive(liveTours, liveShows, liveFes, liveSetlist, titleMap);
  const show = r.json.shows[0];
  assert.deepEqual(show.setlist.map((s) => [s.order, s.songId, s.title, s.section, s.counted]), [
    [1, '1001', 'Shining One', 'MAIN', true], [3, '5032', 'To The First', 'MAIN', true], [9, '1075', 'Royal', 'ENCORE', false], [10, '7777', '', 'ENCORE', true], [11, '', '在るべき形', 'ENCORE', false],
  ]);
  assert.deepEqual(r.songsWithoutTitle, ['7777']);
  assert.equal(r.json.shows[1].setlist.length, 0);
  assert.equal(r.json.tours[0].shows, 2);
  assert.equal(r.json.tours[0].showsWithSetlist, 2);
  // フェスは別（単独の数には入らない）。セトリは公演別セトリの FesID の行
  assert.equal(r.json.shows.length, 2);
  assert.deepEqual(r.json.fes.map((x) => [x.eventId, x.date, x.title, x.setlist.map((s) => s.songId)]), [['FES001', '2021-09-18', 'SUPERSONIC 2021', ['1001']]]);
  assert.equal(r.rows, 3);
  const keys = new Set([...Object.keys(show), ...Object.keys(r.json.tours[0]), ...Object.keys(show.setlist[0])]);
  for (const banned of ['タイプ', 'type', 'format', 'kind', 'version', 'arrangement']) assert.equal(keys.has(banned), false, banned);
});

test('出来事：TV出演（同じ日はまとめる。年末特番・夏特番は入れない）・年末と夏を毎年', () => {
  const songs = buildSongs(songs06);
  const programs = [...tvPrograms, ['PG020', 'CDTVライブ!ライブ!', 'TBS系', 'レギュラー'], ['PG021', 'ミュージックステーション', 'テレビ朝日系', 'レギュラー'], ['PG030', '音楽の日', 'TBS系', '夏特番']];
  const tv = buildTv([['ID', '番組ID', '放送日'], ['AP1', 'PG001', '2025-12-31'], ['AP2', 'PG020', '2025-12-31'], ['AP3', 'PG021', '2025-12-31'], ['AP4', 'PG030', '2025-07-20']], [['出演ID', '披露順', '楽曲ID']], programs, tvMatrix, songs.titleMap);
  const r = buildEvents(songs.json, tv.json, '2024-03-01', '2026-11-29');
  const byKind = (k) => r.json.events.filter((e) => e.kind === k);
  assert.deepEqual(byKind('tv').map((e) => [e.date, e.name]), [['2025-12-31', 'CDTVライブ!ライブ!・ミュージックステーション']]);
  assert.deepEqual(byKind('year_end').map((e) => [e.date, e.end, e.name]), [['2024-11-10', '2025-01-05', '年末 2024'], ['2025-11-10', '2026-01-05', '年末 2025'], ['2026-11-10', '2027-01-05', '年末 2026']]);
  assert.deepEqual(byKind('summer').map((e) => [e.date, e.end]), [['2024-07-20', '2024-08-31'], ['2025-07-20', '2025-08-31'], ['2026-07-20', '2026-08-31']]);
  const dates = r.json.events.map((e) => e.date);
  assert.deepEqual(dates, [...dates].sort());
});

test('出来事：リリースは CD ごとに1つ。発売日は 12_Releases。CD より前に出た曲は「先行」。CDタイトルが空の曲は1曲で1つ', () => {
  const songs = {songs: [
    {SongID: '1', Title: 'A', ReleaseDate: '2025-01-10', Form: 'シングル', CDTitle: 'CD1', IsTitleTrack: true},
    {SongID: '2', Title: 'B', ReleaseDate: '2025-02-01', Form: 'シングル', CDTitle: 'CD1', IsTitleTrack: false},
    {SongID: '3', Title: 'C', ReleaseDate: '2025-03-01', Form: 'アルバム', CDTitle: 'AL', IsTitleTrack: true},
    {SongID: '4', Title: 'D', ReleaseDate: '2025-03-20', Form: 'アルバム', CDTitle: 'AL', IsTitleTrack: false},
    {SongID: '5', Title: 'E', ReleaseDate: '2025-04-01', Form: 'デジタルリリース', CDTitle: '', IsTitleTrack: false},
    {SongID: '6', Title: 'F', ReleaseDate: '2025-05-01', Form: 'シングル', CDTitle: 'NEW', IsTitleTrack: true},
  ]};
  const releaseDates = readReleaseDates([['CDTitle', 'Form', 'ReleaseDate'], ['CD1', 'シングル', '2025/02/01'], ['AL', 'アルバム', '2025-03-20'], ['GHOST', '', '2025-01-01']]);
  const tv = {programs: [], appearances: []};
  const r = buildEvents(songs, tv, '2025-01-01', '2025-06-01', releaseDates);
  const rel = r.json.events.filter((e) => e.kind === 'release').map((e) => [e.date, e.name, !!e.pre]);
  assert.deepEqual(rel, [
    ['2025-01-10', 'A（先行）', true], ['2025-02-01', 'CD1（シングル）', false], ['2025-03-01', 'C（先行）', true],
    ['2025-03-20', 'AL（アルバム）', false], ['2025-04-01', 'E', false], ['2025-05-01', 'NEW（シングル）', false],
  ]);
  assert.equal(r.warnings.some((w) => w.includes('NEW')), true);
  assert.equal(r.warnings.some((w) => w.includes('GHOST')), true);
});

function fakeSheets() {
  const many = [['date', 'metric', 'value']];
  for (let i = 0; i < 40; i++) many.push([new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), 'spotify_followers', String(1000 + i)]);
  return {metrics: many, youtubeNormal: ytNormal, youtubeShorts: ytShort, tvAppearances, tvSongs, tvPrograms, tvMatrix, liveTours, liveShows, liveFes, liveSetlist, releases: [['CDTitle', 'Form', 'ReleaseDate'], ['Shining One', 'シングル', '2021-08-16']], songs: songs06,
    members: members02, credits: [['SongID', 'Lyricists']], lyrics: [['SongID', 'PartOrder', 'Singer', 'Lyrics'], ['1001', '1', 'M101', 'a']], performance: []};
}

test('全部：manifest（日本時間の version・dataEnd・件数）と、配信してよいかの確認', () => {
  const r = buildAll(fakeSheets(), new Date('2026-11-29T13:30:12Z'));
  assert.equal(r.manifest.version, '2026-11-29T22:30:12+09:00');
  assert.equal(r.manifest.dataEnd, '2026-11-09');
  assert.equal(r.manifest.files['metrics.json'].rows, 40);
  assert.equal(r.manifest.files['songs.json'].rows, 3);
  assert.deepEqual(Object.keys(r.files), ['metrics.json', 'youtube.json', 'tv.json', 'live.json', 'songs.json', 'events.json', 'anniversaries.json', 'parts.json']);
  assert.equal(r.manifest.files['parts.json'].rows, 1);
  assert.deepEqual(checkBuild(r), []);
  assert.deepEqual(checkBuild(buildAll({...fakeSheets(), lyrics: []})), [], '歌割りが0曲でも配信は止めない');
  assert.equal(r.warnings.length >= 1, true);
  const broken = buildAll({...fakeSheets(), metrics: [['date', 'metric', 'value']]});
  assert.equal(checkBuild(broken).length > 0, true);
});

test('出力は画面（BE:STATS）が読む形：サンプルと同じキー', () => {
  const r = buildAll(fakeSheets());
  const sample = (name) => JSON.parse(fs.readFileSync(new URL(`../web/bestats-sample/${name}`, import.meta.url), 'utf8'));
  for (const name of ['metrics.json', 'youtube.json', 'tv.json', 'live.json', 'songs.json', 'events.json', 'parts.json']) {
    assert.deepEqual(Object.keys(r.files[name]).sort(), Object.keys(sample(name)).sort(), name);
  }
  assert.deepEqual(Object.keys(r.files['metrics.json'].daily[0]).sort(), Object.keys(sample('metrics.json').daily[0]).sort());
  assert.deepEqual(Object.keys(r.files['youtube.json'].videos[0]).sort(), Object.keys(sample('youtube.json').videos[0]).sort());
  assert.deepEqual(Object.keys(r.files['live.json'].shows[0]).sort(), Object.keys(sample('live.json').shows[0]).sort());
  assert.deepEqual(Object.keys(r.files['songs.json'].songs[0]).sort(), Object.keys(sample('songs.json').songs[0]).sort());
  assert.deepEqual(Object.keys(r.files['parts.json'].songs[0]).sort(), Object.keys(sample('parts.json').songs[0]).sort());
  assert.deepEqual(Object.keys(r.files['parts.json'].members[0]).sort(), Object.keys(sample('parts.json').members[0]).sort());
});

// ---- R2 の署名（AWS の公開されている例と同じ結果になるか） ----
test('署名：AWS ドキュメントの署名キーの例と一致する', () => {
  const key = signingKey('wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', '20120215', 'us-east-1', 'iam');
  assert.equal(key.toString('hex'), 'f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d');
});

test('署名：AWS S3 ドキュメントの GET の例（Range つき）と一致する', () => {
  const r = signRequest({
    method: 'GET', path: '/test.txt', query: '',
    headers: {host: 'examplebucket.s3.amazonaws.com', range: 'bytes=0-9', 'x-amz-content-sha256': 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'x-amz-date': '20130524T000000Z'},
    payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', region: 'us-east-1', service: 's3', amzDate: '20130524T000000Z',
  });
  assert.equal(r.signature, 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
});

test('R2 に置く：PUT・署名つき・正しい場所とヘッダー', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({url, init}); return {ok: true, text: async () => ''}; };
  await putObject({accountId: 'acct123', bucket: 'bmsg-bestats-json', key: 'metrics.json', body: '{"a":1}\n', accessKeyId: 'AK', secretAccessKey: 'SK',
    contentType: 'application/json; charset=utf-8', cacheControl: 'public, max-age=300', fetchImpl, now: new Date('2026-11-29T13:30:00Z')});
  assert.equal(calls[0].url, 'https://acct123.r2.cloudflarestorage.com/bmsg-bestats-json/metrics.json');
  assert.equal(calls[0].init.method, 'PUT');
  assert.match(calls[0].init.headers.authorization, /^AWS4-HMAC-SHA256 Credential=AK\/20261129\/auto\/s3\/aws4_request, SignedHeaders=cache-control;content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
  assert.equal(calls[0].init.headers['x-amz-date'], '20261129T133000Z');
  assert.equal(calls[0].init.headers['cache-control'], 'public, max-age=300');
  await assert.rejects(putObject({accountId: 'a', bucket: 'b', key: 'k', body: 'x', accessKeyId: 'AK', secretAccessKey: 'SK', contentType: 'x', cacheControl: 'y', fetchImpl: async () => ({ok: false, status: 403, text: async () => 'denied'})}), /403/);
});

test('Google：サービスアカウントの署名つきトークン要求と、シートの読み取り', async () => {
  const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
  const account = {client_email: 'bot@example.iam.gserviceaccount.com', private_key: privateKey.export({type: 'pkcs8', format: 'pem'}), token_uri: 'https://oauth2.googleapis.com/token'};
  let sent;
  const token = await getAccessToken(account, async (url, init) => { sent = {url, init}; return {ok: true, status: 200, json: async () => ({access_token: 'TOKEN'})}; }, 1700000000);
  assert.equal(token, 'TOKEN');
  const form = new URLSearchParams(sent.init.body);
  assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
  const [h, c, s] = form.get('assertion').split('.');
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).scope, 'https://www.googleapis.com/auth/spreadsheets.readonly');
  assert.equal(JSON.parse(Buffer.from(c, 'base64url')).iss, account.client_email);
  assert.equal(crypto.createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(s, 'base64url')), true);
  await assert.rejects(getAccessToken(account, async () => ({ok: false, status: 400, json: async () => ({error: 'invalid_grant'})})), /認証に失敗/);

  let urlSeen;
  const out = await readSheets('TOKEN', 'SHEETID', ['指標_日次', '動画'], async (url, init) => { urlSeen = {url, init}; return {ok: true, status: 200, json: async () => ({valueRanges: [{values: [['a']]}, {}]})}; });
  assert.deepEqual(out, {'指標_日次': [['a']], '動画': []});
  assert.match(urlSeen.url, /spreadsheets\/SHEETID\/values:batchGet\?ranges='%E6%8C%87%E6%A8%99_%E6%97%A5%E6%AC%A1'&ranges='/);
  assert.equal(urlSeen.init.headers.authorization, 'Bearer TOKEN');
  await assert.rejects(readSheets('T', 'ID', ['x'], async () => ({ok: false, status: 403, json: async () => ({error: {message: 'forbidden'}})})), /閲覧者/);
});

test('ワークフロー：手動実行だけ（毎日の分は GAS の時間トリガーが頼む。GitHub の予定実行は使わない）、秘密情報の名前', () => {
  const yml = fs.readFileSync(new URL('../.github/workflows/bestats.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(yml, /^\s*schedule:/m);
  assert.match(yml, /workflow_dispatch:/);
  for (const name of ['GOOGLE_SERVICE_ACCOUNT_JSON', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']) assert.match(yml, new RegExp(`secrets\\.${name}`));
});

test('YouTube：SongID の欄が複数（「/」区切り）のときは分けて、どの曲にもつなぐ', () => {
  assert.deepEqual(splitSongIds('1065 / 1064 / 1063'), ['1065', '1064', '1063']);
  assert.deepEqual(splitSongIds('1013／1007'), ['1013', '1007']);
  assert.deepEqual(splitSongIds(''), []);
  assert.deepEqual(splitSongIds(null), []);
  const head = ['動画ID', 'タイトル', '公開日', '分類', 'SongID'];
  const r = buildYoutube([head, ['A1', 'a', '2026-01-01', 'Behind', '1065 / 1064'], ['A2', 'b', '2026-01-02', 'Vlog', '']], [head]);
  const byId = Object.fromEntries(r.json.videos.map((v) => [v.videoId, v]));
  assert.deepEqual(byId.A1.songIds, ['1065', '1064']);
  assert.equal(byId.A1.songId, '1065');
  assert.deepEqual(byId.A2.songIds, []);
  assert.equal(byId.A2.songId, null);
});

test('記念日のもと：リリース・曲ごとの MV 公開／TV 初披露／ライブ初披露（最初の1回だけ、曲一覧にある曲だけ）', () => {
  const songs = {songs: [{SongID: '1', Title: 'A'}, {SongID: '2', Title: 'B'}]};
  const youtube = {videos: [
    {date: '2024-03-01', type: 'normal', genre: 'MV・パフォーマンス', songIds: ['1', '2']},
    {date: '2024-02-01', type: 'normal', genre: 'MV・パフォーマンス', songIds: ['1']},
    {date: '2024-01-01', type: 'shorts', genre: 'MV・パフォーマンス', songIds: ['2']}]};
  const tv = {programs: [{programId: 'P', name: '番組'}], appearances: [{date: '2024-05-01', programId: 'P', songs: [{songId: '2'}, {songId: '9'}]}, {date: '2024-06-01', programId: 'P', songs: [{songId: '2'}]}]};
  const live = {shows: [{date: '2024-07-01', title: 'L', setlist: [{songId: '1', counted: false}]}, {date: '2024-08-01', title: 'L2', setlist: [{songId: '1', counted: true}]}]};
  const events = {events: [{date: '2024-01-10', kind: 'release', name: 'CD'}, {date: '2024-01-11', kind: 'tv', name: 'x'}]};
  const r = buildAnniversaries(songs, youtube, tv, live, events);
  assert.deepEqual(r.json.items.map((x) => [x.from, x.kind, x.label]), [
    ['2024-01-10', 'リリース', 'CD'], ['2024-02-01', 'MV', '「A」MV公開'], ['2024-03-01', 'MV', '「B」MV公開'],
    ['2024-05-01', 'TV', '「B」TV初披露（番組）'], ['2024-08-01', 'ライブ', '「A」ライブ初披露（L2）']]);
  assert.equal(r.rows, 5);
});
