// 旧の形と新しい形で、同じ操作をしたときにサイトの返す値と、シートに残る中身（旧の形で見たもの）が同じかを比べる。
// テスト（お手本のデータ）と、本番のデータでの点検（scripts/schema-check.mjs）の両方で使う。
import vm from 'node:vm';
import { loadGas } from './fake-gas.mjs';

const TS = /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z\b/g;
// 毎回変わるもの（時刻・自動の ID）をそろえてから比べる
export function normalizeForCompare(value) {
  return JSON.parse(JSON.stringify(value, (k, v) => {
    if (v instanceof Date || (typeof v === 'string' && TS.test(v))) { TS.lastIndex = 0; return typeof v === 'string' ? v.replace(TS, '<time>') : '<date>'; }
    return v;
  }));
}

export const READ_SCENARIOS = (u, ids) => [
  ['getUniverseHomeBootstrap', u], ['getUniverseSettingsBootstrap', u], ['getManagementPageAccess', u],
  ['getProfileMembers'], ['getProfileMemberDetail', ids.member], ['getProfileSearchData'], ['getProfileMapData'],
  ['getUniverseMemberCreativeCredits', ids.member], ['getUniverseSearchResults', 'SO'], ['getUniverseSearchResults', 'Shining'],
  ['getLyricsCatalog'], ['getLyricsParts'], ['getLyricsSingerOptions'], ['getLyricsSong', ids.song],
  ['getSongLyricsManagementBootstrap', u], ['getSongLyricsManagementSong', u, ids.song],
  ['getCatalogManagementBootstrap', u], ['getCatalogManagementProfileFields', u],
  ['getCatalogManagementDeletePreview', { userId: u, songId: ids.song }],
  ['getCatalogManagementMemberDeletePreview', { userId: u, memberId: ids.member }],
  ['getManagementOperationsBootstrap', u], ['getManagementAuditHistory', { userId: u }],
  ['getImageManagementBootstrap'], ['getImageManagementStatus', ids.member, 'SSR'], ['getGroupPhotos'],
  ['getProfileManagementBootstrap'], ['getProfileManagementMember', ids.member],
  ['getPerformanceTimerBootstrap'], ['getPerformanceTimerSnapshot', ids.song],
  ['getKaraokeBootstrap', u, ''], ['getKaraokeFavoriteSettings'], ['getKaraokeFavoriteSet', ids.group],
  ['getTradingCardBootstrap', u], ['getPokerBootstrap', u, ''], ['getPokerHighlights', u],
  ['getQuizBootstrap', u, ''], ['getRecentQuizRooms', u],
  ['getCoverMakerBootstrap', u], ['getCoverLibrary', u], ['getCoverProjects', u], ['getCoverSourceSongs', 'BE:FIRST'],
];

// 書き込みの筋書き。前の結果を使うものは関数にする（res は今までの結果の一覧）
export const WRITE_SCENARIOS = (u, ids) => [
  ['saveSongLyricsManagementLyrics', { userId: u, songId: ids.song, parts: [{ singer: ids.member + '_up,' + ids.member2, lyrics: 'あたらしい' }, { singer: '99', lyrics: 'みんな' }, { singers: [{ id: ids.guest, role: 'MAIN' }], lyrics: 'ゲスト' }] }],
  ['saveSongLyricsManagementCredits', { userId: u, songId: ids.song, credits: { lyricists: 'SKY-HI, A', composers: 'B', choreographers: '' } }],
  ['saveSongLyricsManagementInfo', { userId: u, songId: ids.song, song: { title: 'Shining One (改)', artist: ids.group, releaseDate: '2021-08-17', form: 'シングル', cdTitle: ids.cd, isTitleTrack: true, partAnalysis: '6人' } }],
  ['registerSongLyricsGuest', { userId: u, name: 'NEW GUEST' }],
  ['saveNewSongLyricsManagement', { userId: u, song: { title: 'New Song', artist: ids.group, releaseDate: '2026-12-01', form: 'デジタルリリース', cdTitle: '', partAnalysis: '6人' }, credits: { lyricists: 'X', composers: 'Y', choreographers: 'Z' }, rawLyrics: '[' + ids.memberName + ']\nうた\n\n[ALL]\nみんな' }],
  ['saveSongLyricsManagementRelease', { userId: u, action: 'ADD', release: { cdTitle: 'Brand New CD', form: 'アルバム', releaseDate: '2026-12-24' } }],
  ['catalogManagementCreateGroup', { userId: u, kind: 'UNIT', name: 'BMSG TEST', color: '#123456' }],
  ['catalogManagementCreateMember', { userId: u, name: 'NEWBIE', color: '#654321', primaryGroupId: ids.group2 }],
  ['catalogManagementUpdateMember', { userId: u, memberId: ids.member, name: 'SOTA', color: '#00AFCD' }],
  ['catalogManagementUpdateGroup', { userId: u, groupId: ids.group2, name: 'MAZZEL', color: '#FF0001' }],
  ['catalogManagementAddUnitMember', { userId: u, groupId: ids.unit, memberId: ids.member2 }],
  (ctx) => ['catalogManagementRemoveUnitMember', { userId: u, groupId: ids.unit, memberId: ids.member2, expectedOrder: peek(ctx, `catalogUnitMembershipContext_(openCoreSpreadsheet_(),${JSON.stringify(ids.unit)}).rows.find(function(r){return r.memberId===${JSON.stringify(ids.member2)};}).order`) }],
  ['catalogManagementMoveMemberOrder', { userId: u, memberId: ids.member2, direction: 'UP' }],
  ['saveProfileManagementMember', { userId: u, memberId: ids.member, groupName: ids.groupName, values: { P001: '新しい本名', P009: 'カレー\nラーメン' } }],
  ['savePerformanceTimer', { userId: u, songId: ids.song2, type: 'SING', values: ids.timerValues, overwriteConfirmed: true }],
  (ctx) => ['saveKaraokeFavoriteSet', { userId: u, groupId: ids.group, assignments: Object.fromEntries(peek(ctx, `getKaraokeFavoriteMembersForGroup_(${JSON.stringify(ids.group)},getKaraokeFavoriteCoreSnapshot_()).map(function(m){return m.memberId;})`).map((m, i) => [m, ['U001', 'U002', 'U003'][i % 3]])) }],
  ['saveUniverseUserPreferences', { userId: u, favoriteMemberId: ids.member2 }],
  ['drawTradingCard', u],
  ['catalogManagementCreateProfileField', { userId: u, name: '好きな色', dataType: 'TEXT', isMultiValue: false, displayGroup: '好み', isCompareTarget: true }],
  (ctx) => ['runManagementOperation', { userId: u, operation: 'guest', action: 'RENAME', guestId: ids.guest, name: 'JIMMY!', expectedRevision: peek(ctx, `(function(){var t=catalogTable_(openCoreSpreadsheet_(),UNIVERSE_CONFIG.SHEETS.GUESTS,['GuestID']);return catalogRowRevision_(t,catalogRow_(t,'GuestID',${JSON.stringify(ids.guest)}));})()`) }],
  (ctx) => ['saveCoverProject', { userId: u, songId: ids.song, coverGroupId: ids.group2, assignments: ctx.__call('getCoverEditorData', { userId: u, songId: ids.song, coverGroupId: ids.group2 }).data.assignments, confirmIncomplete: true }],
];

// その場の中身から値を読む（版の印・表示順など）。読むだけで書き込まない
function peek(ctx, expr) { return vm.runInContext(expr, ctx); }

// 1つの形で、筋書きを順に動かす。返り値：{results:[...], state:{表の名前: 値}}
// 旧の形と新しい形で同じ「いま」を使う（秒をまたぐと記録の日時がずれて、比べられないため）
const SCENARIO_NOW = Date.now();
export function runScenario({ root, makeBooks, prefix, steps, logicalNames, props }) {
  const ctx = loadGas({ root, books: makeBooks(), prefix, props, now: SCENARIO_NOW });
  const results = steps.map((step) => {
    if (typeof step === 'function') { ctx.__newExecution(); step = step(ctx); ctx.__newExecution(); }
    const [action, ...args] = step;
    return normalizeForCompare(ctx.__call(action, ...args));
  });
  ctx.__newExecution();
  const state = {};
  for (const [book, name] of logicalNames) {
    const opener = book === 'core' ? 'universeOpenCore_()' : 'universeOpenLog_()';
    state[name] = normalizeForCompare(vm.runInContext(`(function(){const s=${opener}.getSheetByName(${JSON.stringify(name)});return s?s.getDataRange().getValues().map(function(r){return r.map(schemaCellKey_);}):null;})()`, ctx));
  }
  return { results, state, ctx };
}

export function diffParity(a, b) {
  const out = [];
  a.results.forEach((r, i) => { if (JSON.stringify(r) !== JSON.stringify(b.results[i])) out.push({ step: i, legacy: r, modern: b.results[i] }); });
  Object.keys(a.state).forEach((name) => { if (JSON.stringify(a.state[name]) !== JSON.stringify(b.state[name])) out.push({ table: name, legacy: a.state[name], modern: b.state[name] }); });
  return out;
}
