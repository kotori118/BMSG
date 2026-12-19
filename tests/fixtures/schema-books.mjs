// 新しいシートの形（日本語の列）と、それと同じ中身の旧の形の、小さなお手本。
// 同じ操作をしたときに、サイトの返す値とシートに残る中身が、どちらの形でも同じになるかを確かめるのに使う。
// ゲストは新しい ID（M901）で両方そろえてある（番号の付け替えはシート側で済んでいる）。
export const CORE_ID = '1-1AY6-BACOaGW3HIgYS0UjFMPSh-cjvYMMnJ_UYoRFY';
export const LOG_ID = '10vDKc_Q431iMDTTqB2A16i-Yp28oXSInoKiJXZtonRQ';

const d = (y, m, day) => new Date(y, m - 1, day);

const people = [
  ['M101', 'SOTA', 'メンバー', '#00AFCC', 1, '有効'], ['M102', 'SHUNTO', 'メンバー', '#868686', 2, '有効'],
  ['M103', 'MANATO', 'メンバー', '#948BDB', 3, '有効'], ['M104', 'RYUHEI', 'メンバー', '#00552E', 4, '有効'],
  ['M105', 'JUNON', 'メンバー', '#E60033', 5, '有効'], ['M106', 'LEO', 'メンバー', '#EE7800', 6, '有効'],
  ['M201', 'KAIRYU', 'メンバー', '#334080', 7, '有効'], ['M202', 'NAOYA', 'メンバー', '#FF037C', 8, '有効'],
  ['M501', 'SKY-HI', 'ソロ', '#E6B422', 9, '有効'],
  ['M901', 'JIMMY', 'ゲスト', '', 10, '有効'], ['M913', 'BIA', 'ゲスト', '', 11, '有効'],
];
const membership = [
  ['G1', 'M101', 1], ['G1', 'M102', 2], ['G1', 'M103', 3], ['G1', 'M104', 4], ['G1', 'M105', 5], ['G1', 'M106', 6],
  ['G2', 'M201', 1], ['G2', 'M202', 2], ['G6', 'M101', 1], ['U9', 'M101', 1], ['U9', 'M201', 2], ['U9', 'M501', 3], ['G6', 'M501', 2],
];
const artists = [
  ['G1', 'BE:FIRST', 'グループ', '#0000FF', 1, '有効'], ['G2', 'MAZZEL', 'グループ', '#FF0000', 2, '有効'],
  ['G6', 'ShowMinorSavage', 'グループ', '#000080', 3, '有効'], ['U8', 'BMSG ALLSTARS', 'ユニット', '#333333', 4, '有効'],
  ['U9', 'BMSG EAST', 'ユニット', '#FFA500', 5, '有効'], ['M105', 'JUNON', 'ソロ', '#E60033', 6, '有効'],
  ['M501', 'SKY-HI', 'ソロ', '#E6B422', 7, '有効'],
];
const fields = [
  ['P000', '呼ばれ順', '数値', false, '基本', true, 0, true],
  ['P001', '本名', '文字', false, '基本', false, 1, true],
  ['P002', '誕生日', '日付', false, '基本', true, 2, true],
  ['P009', '好きなもの', '文字', true, '好み', true, 3, true],
];
const profileValues = [
  ['M101', 'P000', 1, 1], ['M101', 'P001', '島雄壮大', 1], ['M101', 'P002', '2001-01-18', 1], ['M101', 'P009', 'ハンバーグ', 1], ['M101', 'P009', 'おいなりさん', 2],
  ['M102', 'P000', 2, 1], ['M102', 'P001', '久保舜斗', 1],
  ['M201', 'P000', 1, 1],
];
const songs = [
  ['1001', 'Shining One', 'G1', '2021-08-16', '6人', ''],
  ['1002', 'Kick Start', 'G1', '2021-10-06', '6人', ''],
  ['1005', "Don't Wake Me Up", 'G1', '2022-01-07', '6人', 'デジタルリリース'],
  ['1070', 'Nova Flame', 'M105', '2024-04-24', '', ''],
  ['2001', 'MISSION', 'G2', '2023-03-31', '', ''],
  ['5003', 'No Cap Navy', 'G6', '2023-02-22', '', ''],
];
const cds = [
  ['CD001', 'Shining One', 'シングル', '2021-08-16'], ['CD002', 'Gifted.', 'シングル', '2021-11-03'], ['CD007', 'Masterplan', 'シングル', '2024-04-24'],
];
const tracks = [['1001', 'CD001', true], ['1002', 'CD002', false], ['1070', 'CD007', false]];
const credits = [
  ['1001', '作詞', 'Satoru Kurihara', 1], ['1001', '作詞', 'SKY-HI', 2], ['1001', '作曲', '☆Taku Takahashi', 1], ['1001', '振付', 'NOPPO', 1],
  ['1002', '作詞', 'SOTA', 1], ['1002', '作詞', 'SHUNTO', 2],
];
const parts = [
  ['1001', 1, 'M101', 'メイン', '', 'いち'],
  ['1001', 2, 'M102', '下ハモ', '', 'に'], ['1001', 2, 'M105', '上ハモ', '', 'に'],
  ['1001', 3, '', 'メイン', '全員', 'さん'],
  ['1001', 4, 'M103', 'メイン', '', 'よん'], ['1001', 4, '', 'メイン', '未定', 'よん'],
  ['1001', 5, 'M901', 'メイン', '', 'ご'],
  ['1002', 1, 'M106', 'メイン', '', 'ひとつ'],
];
const seconds = [
  ['1001', 'M101', 19.3, 71], ['1001', 'M102', 25.7, 46], ['1001', 'M103', 29.6, 11],
  ['1001', 'M104', 23.1, 42], ['1001', 'M105', 28.5, 12], ['1001', 'M106', 26.4, 13],
];
const images = [
  ['1', 'M101', 'カード', 'SSR', 'fileA', true], ['2', 'M101', 'カード', 'N', 'fileB', false],
  ['3', 'M201', 'カード', 'SSR', 'fileC', true], ['140', 'G6', 'ロゴ', '', 'fileG', false],
];

export function newCoreTabs(prefix = '') {
  const t = (name, header, rows) => [prefix + name, [header, ...rows.map((r) => r.slice())]];
  return Object.fromEntries([
    t('01_アーティスト', ['アーティストID', '名前', '種別', '色', '表示順', '状態'], artists),
    t('02_人', ['人ID', '名前', '区分', '色', '表示順', '状態'], people),
    t('03_所属', ['アーティストID', '人ID', '表示順'], membership),
    t('04_プロフィール項目', ['項目ID', '項目名', 'データ型', '複数値', '表示グループ', '比較対象', '表示順', '有効'], fields),
    t('05_プロフィール', ['人ID', '項目ID', '値', '表示順'], profileValues),
    t('06_曲', ['曲ID', '曲名', 'アーティストID', '配信日', '歌割り区分', '配信形態'], songs),
    t('07_CD', ['CD ID', 'CD名', '形態', '発売日'], cds),
    t('08_収録', ['曲ID', 'CD ID', '表題曲'], tracks),
    t('09_クレジット', ['曲ID', '役割', '名前', '表示順'], credits),
    t('10_歌唱パート', ['曲ID', 'パート順', '歌唱者ID', '役割', '状態', '歌詞'], parts),
    t('11_歌唱秒数', ['曲ID', '人ID', '歌唱秒数', 'センター秒数'], seconds),
    t('12_画像', ['画像ID', '対象ID', '種類', 'レアリティ', 'DriveファイルID', '主画像'], images),
  ]);
}

export function oldCoreTabs() {
  const back = { '有効': 'ACTIVE' };
  const primary = { M101: 'G1', M102: 'G1', M103: 'G1', M104: 'G1', M105: 'G1', M106: 'G1', M201: 'G2', M202: 'G2' };
  const members = people.filter((p) => p[2] !== 'ゲスト').map((p) => [p[0], primary[p[0]] || '', p[1], p[3], p[4], back[p[5]]]);
  const profile = (pid, fid) => profileValues.filter((v) => v[0] === pid && v[1] === fid).map((v) => v[2]);
  return {
    '01_Groups': [['GroupID', 'GroupName', 'ColorHex', 'DisplayOrder', 'RecordStatus'],
      ...artists.filter((a) => a[2] !== 'ソロ').map((a) => [a[0], a[1], a[3], a[4], back[a[5]]])],
    '02_Members': [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder', 'RecordStatus'], ...members],
    '03_Guests': [['GuestID', 'DisplayName'], ...people.filter((p) => p[2] === 'ゲスト').map((p) => [p[0], p[1]])],
    '04_GroupMembers': [['GroupID', 'MemberID', 'DisplayOrder'], ...membership.map((r) => r.slice())],
    '05_Profiles': [['MemberID', ...fields.map((f) => f[0])],
      ...members.map((m) => [m[0], ...fields.map((f) => { const v = profile(m[0], f[0]); return v.length === 1 ? v[0] : v.join('\n'); })])],
    '06_Songs': [['SongID', 'Title', 'ArtistID', 'ReleaseDate', 'Form', 'CDTitle', 'IsTitleTrack', 'PartAnalysis'],
      ['1001', 'Shining One', 'G1', d(2021, 8, 16), 'シングル', 'Shining One', true, '6人'],
      ['1002', 'Kick Start', 'G1', d(2021, 10, 6), 'シングル', 'Gifted.', false, '6人'],
      ['1005', "Don't Wake Me Up", 'G1', d(2022, 1, 7), 'デジタルリリース', '', '', '6人'],
      ['1070', 'Nova Flame', 'M105', d(2024, 4, 24), 'シングル', 'Masterplan', false, ''],
      ['2001', 'MISSION', 'G2', d(2023, 3, 31), '', '', '', ''],
      ['5003', 'No Cap Navy', 'G6', d(2023, 2, 22), '', '', '', '']],
    '07_SongCredits': [['SongID', 'Lyricists', 'Composers', 'Choreographers'],
      ['1001', 'Satoru Kurihara, SKY-HI', '☆Taku Takahashi', 'NOPPO'], ['1002', 'SOTA, SHUNTO', '', '']],
    '08_LyricsParts': [['SongID', 'PartOrder', 'Singer', 'Lyrics'],
      ['1001', 1, 'M101', 'いち'], ['1001', 2, 'M102_down,M105_up', 'に'], ['1001', 3, '99', 'さん'],
      ['1001', 4, 'M103,109', 'よん'], ['1001', 5, 'M901', 'ご'], ['1002', 1, 'M106', 'ひとつ']],
    '09_Images': [['ImageID', 'MemberID', 'Rarity', 'DriveFileID', 'IsProfileMain'],
      ['1', 'M101', 'SSR', 'fileA', true], ['2', 'M101', 'N', 'fileB', false], ['3', 'M201', 'SSR', 'fileC', true],
      ['140', 'GROUP:ShowMinorSavage', 'GROUP', 'fileG', false]],
    '10_PerformanceMetrics': [
      ['SongID', '歌唱秒数', '', '', '', '', '', 'センター秒数', '', '', '', '', ''],
      ['', 'M101', 'M102', 'M103', 'M104', 'M105', 'M106', 'M101', 'M102', 'M103', 'M104', 'M105', 'M106'],
      ['1001', ...seconds.map((s) => s[2]), ...seconds.map((s) => s[3])]],
    '12_Releases': [['CDTitle', 'Form', 'ReleaseDate'], ...cds.map((c) => [c[1], c[2], d(...c[3].split('-').map(Number))])],
    'ProfileSettings': [['ProfileID', 'FieldName', 'DataType', 'IsMultiValue', 'DisplayGroup', 'IsCompareTarget', 'DisplayOrder', 'IsActive'],
      ...fields.map((f) => [f[0], f[1], { '数値': 'NUMBER', '文字': 'TEXT', '日付': 'DATE' }[f[2]], ...f.slice(3)])],
  };
}

const LOG_TABLES = [
  ['Users', '共通_ユーザー', ['UserID', 'DisplayName', 'FavoriteMemberID'], ['ユーザーID', '表示名', '推しの人ID'],
    [['U001', 'ももたん', 'M101'], ['U002', 'みおたん', ''], ['U003', 'りおたん', '']]],
  ['CATALOG_Audit', '共通_変更履歴', ['AuditID', 'EntityType', 'EntityID', 'Action', 'BeforeJSON', 'AfterJSON', 'ActorEmail', 'OccurredAt', 'Source'],
    ['履歴ID', '種類', '対象ID', '操作', '変更前JSON', '変更後JSON', '操作した人', '日時', '記録元'], []],
  ['IDRegistry', '共通_ID発行', ['EntityType', 'Scope', 'IssuedID', 'NumericValue', 'Status', 'RequestID', 'Source', 'IssuedAt', 'UpdatedAt', 'Note'],
    ['種類', '範囲', '発行ID', '番号', '状態', '依頼ID', '発行元', '発行日時', '更新日時', 'メモ'],
    [['GUEST', 'GLOBAL', 'M913', 913, 'COMMITTED', 'r1', 'BMSG-DB', '', '', ''], ['MEMBER', 'GLOBAL', 'M501', 501, 'BASELINE', 'r2', 'BMSG-DB', '', '', '']]],
  ['KARAOKE_Rooms', 'カラオケ_room', ['RoomID', 'CreatedAt', 'CreatedByUserID', 'ExpiresAt'], ['roomID', '作成日時', '作成ユーザーID', '期限日時'], []],
  ['KARAOKE_ShuffleResults', 'カラオケ_シャッフル結果', ['ShuffleID', 'RoomID', 'SongID', 'CreatedAt', 'CreatedByUserID', 'ResultJSON'], ['シャッフルID', 'roomID', '曲ID', '作成日時', '作成ユーザーID', '結果JSON'], []],
  ['KARAOKE_FavoriteSets', 'カラオケ_推しセット', ['GroupID', 'UserID', 'MemberID'], ['アーティストID', 'ユーザーID', '人ID'], [['G1', 'U001', 'M101']]],
  ['QuizRooms', 'クイズ_room', ['QuizGameID', 'RoomID', 'Mode', 'Genre', 'Course', 'Difficulty', 'CreatorUserID', 'CreatedAt', 'ExpiresAt', 'CandidatePoolJSON'], ['クイズID', 'roomID', 'モード', 'ジャンル', 'コース', '難易度', '作成ユーザーID', '作成日時', '期限日時', '出題候補JSON'], []],
  ['QuizQuestions', 'クイズ_問題', ['QuizGameID', 'QuestionNo', 'QuestionType', 'QuestionText', 'SourceRefJSON', 'ChoicesJSON', 'CorrectAnswerJSON'], ['クイズID', '問題番号', '問題の種類', '問題文', '出題元JSON', '選択肢JSON', '正解JSON'], []],
  ['QuizRoomResults', 'クイズ_roomの結果', ['QuizGameID', 'UserID', 'Score', 'TotalAnswerTimeMs', 'AnswerDetailsJSON', 'AnsweredAt'], ['クイズID', 'ユーザーID', '得点', '回答時間合計（ミリ秒）', '回答詳細JSON', '回答日時'], []],
  ['QuizScores', 'クイズ_得点', ['QuizScoreID', 'SourceGameID', 'UserID', 'Mode', 'Genre', 'Course', 'Difficulty', 'Score', 'PlayedAt'], ['得点ID', '元のクイズID', 'ユーザーID', 'モード', 'ジャンル', 'コース', '難易度', '得点', 'プレイ日時'], []],
  ['CardCollections', 'カード_所持', ['UserID', 'ImageID'], ['ユーザーID', '画像ID'], [['U001', '1']]],
  ['PokerRooms', 'ポーカー_room', ['PokerGameID', 'RoomID', 'RuleType', 'CreatorUserID', 'Status', 'CreatedAt', 'ExpiresAt'], ['ポーカーID', 'roomID', 'ルール', '作成ユーザーID', '状態', '作成日時', '期限日時'], []],
  ['PokerPlayers', 'ポーカー_参加者', ['PokerGameID', 'UserID', 'JoinOrder', 'HandImageIDsJSON', 'DrawnImageIDsJSON', 'ExchangeCount', 'IsFinalized', 'FinalizedAt', 'UpdatedAt'], ['ポーカーID', 'ユーザーID', '参加順', '手札の画像IDJSON', '引いた画像IDJSON', '交換回数', '確定済み', '確定日時', '更新日時'], []],
  ['PokerVotes', 'ポーカー_投票', ['PokerGameID', 'VoterUserID', 'VotedUserID', 'VotedAt'], ['ポーカーID', '投票したユーザーID', '投票されたユーザーID', '投票日時'], []],
  ['PokerHighlights', 'ポーカー_ハイライト', ['PokerHighlightID', 'FinalHandsJSON', 'SavedByUserID', 'SavedAt'], ['ハイライトID', '最終手札JSON', '保存ユーザーID', '保存日時'], []],
  ['COVER_Projects', 'カバー_企画', ['CoverProjectID', 'CreatorUserID', 'SourceSongID', 'CoverGroupID', 'Title', 'CreatedAt', 'IsShared', 'SharedAt'], ['カバー企画ID', '作成ユーザーID', '原曲ID', 'カバーするアーティストID', 'タイトル', '作成日時', '共有中', '共有日時'], []],
  ['COVER_Assignments', 'カバー_歌割り', ['CoverProjectID', 'Order', 'MemberID'], ['カバー企画ID', 'パート順', '歌唱者ID'], []],
  ['COVER_SourceSnapshots', 'カバー_原曲の控え', ['CoverProjectID', 'SourceTitle', 'SourceArtist', 'Order', 'OriginalSingerKey', 'OriginalSingerLabel', 'Lyrics'], ['カバー企画ID', '原曲名', '原曲アーティスト', 'パート順', '元の歌唱者キー', '元の歌唱者名', '歌詞'], []],
  ['COVER_ProjectMembers', 'カバー_メンバー', ['CoverProjectID', 'DisplayOrder', 'MemberID'], ['カバー企画ID', '表示順', '人ID'], []],
];

export function oldLogTabs() { return Object.fromEntries(LOG_TABLES.map(([o, , h, , rows]) => [o, [h, ...rows.map((r) => r.slice())]])); }
export function newLogTabs(prefix = '') {
  const back = { GUEST: 'ゲスト', MEMBER: '人', COMMITTED: '確定', BASELINE: '基準' };
  return Object.fromEntries(LOG_TABLES.map(([, n, , h, rows]) => [prefix + n, [h, ...rows.map((r) => r.map((v) => back[v] || v))]]));
}
export const LOG_TABLE_NAMES = LOG_TABLES.map((t) => [t[0], t[1]]);
