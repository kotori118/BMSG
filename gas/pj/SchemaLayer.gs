/**
 * シートの形の切り替え層（2026-12 の整理のあと）
 *
 * シートは日本語の列名・新しい形（例: 02_人、10_歌唱パート は1人1行）になった。
 * コードはこれまで通り英語の列名・旧の形（02_Members、Singer が「M102_down,M105_up」）で読み書きする。
 * その間をここで訳す。
 *
 * - Core DB：構造が変わった表は「仮の表」（VirtualSheet）として旧の形で見せる。
 *   書き込みはまず仮の表にためて、処理が成功したときにまとめて新しい形へ書き戻す（universeFlushBooks_）。
 *   失敗したときは、まだ書いていない分を捨てる（universeDiscardBooks_）。
 *   書き戻す前に、変わった表を全部、読んだときから手で変わっていないか確かめ、1つでも変わっていたら何も書かずにやめる。
 *   書くのは変わった行だけ（行を足した・消したときは最初の変わり目から最後まで）。2つ目からの表は書く直前にもう一度確かめる。
 *   書いたあとに読み直して確かめ、途中の表で失敗したら、それまでに書いた表を元に戻す。
 *   元に戻すときは、行番号ではなく編集で変わらない ID（UNIVERSE_CORE_ROW_KEYS_）のまとまりで照合する。書けたと確かめたまとまりだけを、
 *   今も自分が書いたとおりのときだけ戻す。未着手のまとまりは触らない。書けたか分からないまとまり・ほかで直されたまとまりは触らず、
 *   エラーの文にその ID を出す。
 *   ※ Google のシートには、複数のタブをまとめて1回で書くしくみ（取り消せる書き込み）がない。確かめてから書いても、
 *     書いているほんの短い間に手で直されると、その行はこちらの値になることがある（変更履歴で分かる）。
 *   ※ 1つの操作が途中で universeSaveNow_ を呼んで何回かに分けて書くときは、その回ごとに上の通り。
 *     前の回に書いた分は、その操作の中の元に戻す処理（UniverseService などの rollback）で戻す。
 * - Log DB：列名と表の名前が変わっただけなので、列名（と ID発行の種類・状態の値）だけ訳して、そのまま読み書きする。
 * - どちらの本も、新しいタブが全部あれば新しい形、ひとつもなければ旧の形（切り替え前・控え）としてそのまま使う。
 *   一部だけあるときは、切り替えの途中なので止める。
 */

// 切り替え前に本番のシートで確かめるときだけ '新_' にする（テストで使う）。本番は ''
var UNIVERSE_TAB_PREFIX_ = '';

const UNIVERSE_CORE_TABS_ = Object.freeze({
  ARTISTS: '01_アーティスト', PEOPLE: '02_人', MEMBERSHIP: '03_所属', FIELDS: '04_プロフィール項目',
  PROFILE_VALUES: '05_プロフィール', SONGS: '06_曲', CDS: '07_CD', TRACKS: '08_収録', CREDITS: '09_クレジット',
  PARTS: '10_歌唱パート', SECONDS: '11_歌唱秒数', IMAGES: '12_画像'
});

// 新しいタブの列（この順で作る。読むときは列名で探す）
const UNIVERSE_CORE_COLUMNS_ = Object.freeze({
  ARTISTS: ['アーティストID', '名前', '種別', '色', '表示順', '状態'],
  PEOPLE: ['人ID', '名前', '区分', '色', '表示順', '状態'],
  MEMBERSHIP: ['アーティストID', '人ID', '表示順'],
  FIELDS: ['項目ID', '項目名', 'データ型', '複数値', '表示グループ', '比較対象', '表示順', '有効'],
  PROFILE_VALUES: ['人ID', '項目ID', '値', '表示順'],
  SONGS: ['曲ID', '曲名', 'アーティストID', '配信日', '歌割り区分', '配信形態'],
  CDS: ['CD ID', 'CD名', '形態', '発売日'],
  TRACKS: ['曲ID', 'CD ID', '表題曲'],
  CREDITS: ['曲ID', '役割', '名前', '表示順'],
  PARTS: ['曲ID', 'パート順', '歌唱者ID', '役割', '状態', '歌詞'],
  SECONDS: ['曲ID', '人ID', '歌唱秒数', 'センター秒数'],
  IMAGES: ['画像ID', '対象ID', '種類', 'レアリティ', 'DriveファイルID', '主画像']
});

// 文字として書く列（ID・日付）。数値に化けないように、書くときに書式を「書式なしテキスト」にする
const UNIVERSE_CORE_TEXT_COLUMNS_ = Object.freeze({
  ARTISTS: ['アーティストID'], PEOPLE: ['人ID'], MEMBERSHIP: ['アーティストID', '人ID'], FIELDS: ['項目ID'],
  PROFILE_VALUES: ['人ID', '項目ID'], SONGS: ['曲ID', 'アーティストID', '配信日'], CDS: ['CD ID', '発売日'],
  TRACKS: ['曲ID', 'CD ID'], CREDITS: ['曲ID'], PARTS: ['曲ID', '歌唱者ID'], SECONDS: ['曲ID', '人ID'],
  IMAGES: ['画像ID', '対象ID', 'DriveファイルID']
});

// 行のまとまりを見分ける、編集で変わらない列（ID）。元に戻すときは、行番号ではなくこの値で照合する（行の足し・消しで番号がずれても取り違えない）。
// 05_プロフィール・08_収録・09_クレジット・10_歌唱パートは、1つの ID に何行もあり、編集で値（歌唱者ID・名前など）が変わるので、
// 「人と項目」「曲」ごとのまとまりで照合する（まとまりが自分の書いたとおりのときだけ戻す。違えば競合として止める）
const UNIVERSE_CORE_ROW_KEYS_ = Object.freeze({
  ARTISTS: ['アーティストID'], PEOPLE: ['人ID'], MEMBERSHIP: ['アーティストID', '人ID'], FIELDS: ['項目ID'],
  PROFILE_VALUES: ['人ID', '項目ID'], SONGS: ['曲ID'], CDS: ['CD ID'], TRACKS: ['曲ID'],
  CREDITS: ['曲ID'], PARTS: ['曲ID'], SECONDS: ['曲ID', '人ID'], IMAGES: ['画像ID']
});

const UNIVERSE_STATUS_TO_SHEET_ = Object.freeze({ ACTIVE: '有効', ARCHIVED: 'アーカイブ' });
const UNIVERSE_DATATYPE_TO_SHEET_ = Object.freeze({ NUMBER: '数値', TEXT: '文字', DATE: '日付' });
const UNIVERSE_ROLE_SUFFIX_ = Object.freeze({ 'メイン': '', '上ハモ': '_up', '下ハモ': '_down', 'サブ': '_sub' });
const UNIVERSE_CREDIT_ROLES_ = Object.freeze([['Lyricists', '作詞'], ['Composers', '作曲'], ['Choreographers', '振付']]);
const UNIVERSE_ALL_SINGERS_TOKEN_ = '99';
const UNIVERSE_UNDECIDED_SINGER_TOKEN_ = '109';

// ---- Log DB：旧の表の名前・列名 ⇔ 新しい表の名前・列名（列は同じ並び） ----
const UNIVERSE_LOG_TABS_ = Object.freeze({
  'Users': ['共通_ユーザー', {UserID: 'ユーザーID', DisplayName: '表示名', FavoriteMemberID: '推しの人ID'}],
  'CATALOG_Audit': ['共通_変更履歴', {AuditID: '履歴ID', EntityType: '種類', EntityID: '対象ID', Action: '操作', BeforeJSON: '変更前JSON', AfterJSON: '変更後JSON', ActorEmail: '操作した人', OccurredAt: '日時', Source: '記録元'}],
  'IDRegistry': ['共通_ID発行', {EntityType: '種類', Scope: '範囲', IssuedID: '発行ID', NumericValue: '番号', Status: '状態', RequestID: '依頼ID', Source: '発行元', IssuedAt: '発行日時', UpdatedAt: '更新日時', Note: 'メモ'}],
  'KARAOKE_Rooms': ['カラオケ_room', {RoomID: 'roomID', CreatedAt: '作成日時', CreatedByUserID: '作成ユーザーID', ExpiresAt: '期限日時'}],
  'KARAOKE_ShuffleResults': ['カラオケ_シャッフル結果', {ShuffleID: 'シャッフルID', RoomID: 'roomID', SongID: '曲ID', CreatedAt: '作成日時', CreatedByUserID: '作成ユーザーID', ResultJSON: '結果JSON'}],
  'KARAOKE_FavoriteSets': ['カラオケ_推しセット', {GroupID: 'アーティストID', UserID: 'ユーザーID', MemberID: '人ID'}],
  'QuizRooms': ['クイズ_room', {QuizGameID: 'クイズID', RoomID: 'roomID', Mode: 'モード', Genre: 'ジャンル', Course: 'コース', Difficulty: '難易度', CreatorUserID: '作成ユーザーID', CreatedAt: '作成日時', ExpiresAt: '期限日時', CandidatePoolJSON: '出題候補JSON'}],
  'QuizQuestions': ['クイズ_問題', {QuizGameID: 'クイズID', QuestionNo: '問題番号', QuestionType: '問題の種類', QuestionText: '問題文', SourceRefJSON: '出題元JSON', ChoicesJSON: '選択肢JSON', CorrectAnswerJSON: '正解JSON'}],
  'QuizRoomResults': ['クイズ_roomの結果', {QuizGameID: 'クイズID', UserID: 'ユーザーID', Score: '得点', TotalAnswerTimeMs: '回答時間合計（ミリ秒）', AnswerDetailsJSON: '回答詳細JSON', AnsweredAt: '回答日時'}],
  'QuizScores': ['クイズ_得点', {QuizScoreID: '得点ID', SourceGameID: '元のクイズID', UserID: 'ユーザーID', Mode: 'モード', Genre: 'ジャンル', Course: 'コース', Difficulty: '難易度', Score: '得点', PlayedAt: 'プレイ日時'}],
  'CardCollections': ['カード_所持', {UserID: 'ユーザーID', ImageID: '画像ID'}],
  'PokerRooms': ['ポーカー_room', {PokerGameID: 'ポーカーID', RoomID: 'roomID', RuleType: 'ルール', CreatorUserID: '作成ユーザーID', Status: '状態', CreatedAt: '作成日時', ExpiresAt: '期限日時'}],
  'PokerPlayers': ['ポーカー_参加者', {PokerGameID: 'ポーカーID', UserID: 'ユーザーID', JoinOrder: '参加順', HandImageIDsJSON: '手札の画像IDJSON', DrawnImageIDsJSON: '引いた画像IDJSON', ExchangeCount: '交換回数', IsFinalized: '確定済み', FinalizedAt: '確定日時', UpdatedAt: '更新日時'}],
  'PokerVotes': ['ポーカー_投票', {PokerGameID: 'ポーカーID', VoterUserID: '投票したユーザーID', VotedUserID: '投票されたユーザーID', VotedAt: '投票日時'}],
  'PokerHighlights': ['ポーカー_ハイライト', {PokerHighlightID: 'ハイライトID', FinalHandsJSON: '最終手札JSON', SavedByUserID: '保存ユーザーID', SavedAt: '保存日時'}],
  'COVER_Projects': ['カバー_企画', {CoverProjectID: 'カバー企画ID', CreatorUserID: '作成ユーザーID', SourceSongID: '原曲ID', CoverGroupID: 'カバーするアーティストID', Title: 'タイトル', CreatedAt: '作成日時', IsShared: '共有中', SharedAt: '共有日時'}],
  'COVER_Assignments': ['カバー_歌割り', {CoverProjectID: 'カバー企画ID', Order: 'パート順', MemberID: '歌唱者ID'}],
  'COVER_SourceSnapshots': ['カバー_原曲の控え', {CoverProjectID: 'カバー企画ID', SourceTitle: '原曲名', SourceArtist: '原曲アーティスト', Order: 'パート順', OriginalSingerKey: '元の歌唱者キー', OriginalSingerLabel: '元の歌唱者名', Lyrics: '歌詞'}],
  'COVER_ProjectMembers': ['カバー_メンバー', {CoverProjectID: 'カバー企画ID', DisplayOrder: '表示順', MemberID: '人ID'}]
});
// 列の中の値も訳すもの（ID発行の種類・状態）
const UNIVERSE_LOG_VALUE_MAPS_ = Object.freeze({
  'IDRegistry': {
    EntityType: {SONG: '曲', IMAGE: '画像', GUEST: 'ゲスト', MEMBER: '人', GROUP: 'アーティスト', PROFILE: 'プロフィール', TRANSFER: '移行'},
    Status: {COMMITTED: '確定', BASELINE: '基準', ABORTED: '取消', RESERVED: '予約'}
  }
});

// ---------------------------------------------------------------- 小さな道具

function schemaTab_(key) { return UNIVERSE_TAB_PREFIX_ + UNIVERSE_CORE_TABS_[key]; }
function schemaLogTab_(oldName) { const def = UNIVERSE_LOG_TABS_[oldName]; return def ? UNIVERSE_TAB_PREFIX_ + def[0] : ''; }
function schemaBlank_(v) { return v === '' || v === null || typeof v === 'undefined'; }
function schemaRowBlank_(row) { return !row || row.every(schemaBlank_); }
function schemaId_(v) { return schemaBlank_(v) ? '' : String(v).trim().replace(/\.0$/, ''); }
function schemaText_(v) { return schemaBlank_(v) ? '' : String(v).replace(/\r\n?/g, '\n').trim(); }
function schemaInvert_(map) { const out = {}; Object.keys(map).forEach(function(k) { out[map[k]] = k; }); return out; }
function schemaMapValue_(map, v) { const key = schemaBlank_(v) ? '' : String(v).trim(); return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : v; }

function schemaTimeZone_() {
  try { return Session.getScriptTimeZone() || 'Asia/Tokyo'; } catch (e) { return 'Asia/Tokyo'; }
}

// 日付（Date）⇔ 'yyyy-MM-dd'。シートは文字、コードは Date で扱ってきた
function schemaDateToText_(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]' || isNaN(v.getTime())) return schemaBlank_(v) ? '' : String(v).trim();
  return Utilities.formatDate(v, schemaTimeZone_(), 'yyyy-MM-dd');
}
function schemaTextToDate_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v;
  const m = String(v == null ? '' : v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return schemaBlank_(v) ? '' : v;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

// 比べるための正規化（シートが文字の '71' を 71 に、'TRUE' を true に変えても同じとみなす）
function schemaCellKey_(v) {
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    const tz = schemaTimeZone_();
    const time = Utilities.formatDate(v, tz, 'HH:mm:ss');
    return Utilities.formatDate(v, tz, 'yyyy-MM-dd') + (time === '00:00:00' ? '' : ' ' + time);
  }
  const s = schemaBlank_(v) ? '' : String(v).replace(/\r\n?/g, '\n');
  if (/^(TRUE|FALSE)$/i.test(s.trim())) return s.trim().toUpperCase();
  if (/^-?\d+(\.\d+)?$/.test(s.trim())) return String(Number(s.trim()));
  return s;
}
function schemaRowsEqual_(a, b, width) {
  for (let i = 0; i < width; i++) if (schemaCellKey_(a[i]) !== schemaCellKey_(b[i])) return false;
  return true;
}

// ---------------------------------------------------------------- 物理の表（新しいタブ）

// { key, name, header, col{列名:番号}, rows[[...]], original[[...]], sheet }
function schemaReadPhysical_(real, key) {
  const name = schemaTab_(key);
  const sheet = real.getSheetByName(name);
  if (!sheet) throw new Error('Core DB にシート「' + name + '」がありません');
  const lastRow = sheet.getLastRow(), lastCol = Math.max(1, sheet.getLastColumn());
  const values = lastRow >= 1 ? sheet.getRange(1, 1, lastRow, lastCol).getValues() : [[]];
  const header = (values[0] || []).map(function(h) { return String(h || '').trim(); });
  const col = {};
  header.forEach(function(h, i) { if (h && col[h] == null) col[h] = i; });
  UNIVERSE_CORE_COLUMNS_[key].forEach(function(h) {
    if (col[h] == null) throw new Error(name + ' に列「' + h + '」がありません');
  });
  const rows = values.slice(1).map(function(r) { return r.slice(); });
  // loaded：読んだときの行（仮の表の「元の情報」はこの番号）。rows は書き換えで並びが変わる
  return { key: key, name: name, sheet: sheet, header: header, col: col, width: header.length,
    rows: rows, loaded: rows.slice(), original: rows.map(function(r) { return r.slice(); }), touched: false };
}

function schemaGet_(t, row, name) { return row[t.col[name]]; }
function schemaMakeRow_(t, record, base) {
  const row = base ? base.slice() : new Array(t.width).fill('');
  while (row.length < t.width) row.push('');
  Object.keys(record).forEach(function(h) { if (t.col[h] != null) row[t.col[h]] = record[h]; });
  return row;
}

// 持ち分の行（読んだときの番号 ownedIndexes）だけを新しい行で入れ替える。並びは保ち、余れば消し、足りなければ末尾へ足す。
// 同じタブを2つの仮の表が分け合う（02_人 は MEMBERS と GUESTS）ので、番号ではなく行そのもので見分ける
function schemaSlotMerge_(t, ownedIndexes, newRows) {
  const owned = new Set(ownedIndexes.map(function(i) { return t.loaded[i]; }));
  const out = [];
  let next = 0;
  t.rows.forEach(function(row) {
    if (!owned.has(row)) { out.push(row); return; }
    if (next < newRows.length) out.push(newRows[next++]);
  });
  while (next < newRows.length) out.push(newRows[next++]);
  return out;
}

function schemaMaxNumber_(t, name) {
  return t.rows.reduce(function(max, r) { const n = Number(r[t.col[name]]); return Number.isFinite(n) ? Math.max(max, n) : max; }, 0);
}

// ---------------------------------------------------------------- 仮の表の定義（旧の形 ⇔ 新しい形）
// forward(book) は { header:[[...]], rows:[{v:[...], o:元の情報}] } を返す
// inverse(book, rows) は物理の表（book.phys(key)）を書き換える

const UNIVERSE_VIRTUAL_TABLES_ = {};

function schemaArtistKindForGroupId_(id) { return /^U/i.test(id) ? 'ユニット' : 'グループ'; }

UNIVERSE_VIRTUAL_TABLES_.GROUPS = {
  deps: ['ARTISTS'],
  forward: function(book) {
    const t = book.phys('ARTISTS');
    const back = schemaInvert_(UNIVERSE_STATUS_TO_SHEET_);
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r) || schemaText_(schemaGet_(t, r, '種別')) === 'ソロ') return;
      rows.push({ o: i, v: [schemaId_(schemaGet_(t, r, 'アーティストID')), schemaGet_(t, r, '名前'), schemaGet_(t, r, '色'),
        schemaGet_(t, r, '表示順'), schemaMapValue_(back, schemaGet_(t, r, '状態'))] });
    });
    return { header: [['GroupID', 'GroupName', 'ColorHex', 'DisplayOrder', 'RecordStatus']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('ARTISTS');
    const owned = sheet.ownedOrigins();
    const out = rows.map(function(row) {
      const id = schemaId_(sheet.cell(row, 'GroupID'));
      const base = row.o != null ? t.loaded[row.o] : null;
      const kind = base && schemaText_(schemaGet_(t, base, '種別')) ? schemaGet_(t, base, '種別') : schemaArtistKindForGroupId_(id);
      return schemaMakeRow_(t, { 'アーティストID': id, '名前': sheet.cell(row, 'GroupName'), '種別': kind, '色': sheet.cell(row, 'ColorHex'),
        '表示順': sheet.cell(row, 'DisplayOrder'), '状態': schemaMapValue_(UNIVERSE_STATUS_TO_SHEET_, sheet.cell(row, 'RecordStatus')) }, base);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
  }
};

// 人の主な所属：03_所属 の並びで、最初に出てくる「グループ」
function schemaPrimaryGroups_(book) {
  const a = book.phys('ARTISTS'), m = book.phys('MEMBERSHIP');
  const isGroup = {};
  a.rows.forEach(function(r) { if (schemaText_(schemaGet_(a, r, '種別')) === 'グループ') isGroup[schemaId_(schemaGet_(a, r, 'アーティストID'))] = true; });
  const primary = {};
  m.rows.forEach(function(r) {
    const gid = schemaId_(schemaGet_(m, r, 'アーティストID')), pid = schemaId_(schemaGet_(m, r, '人ID'));
    if (pid && isGroup[gid] && !primary[pid]) primary[pid] = gid;
  });
  return primary;
}

UNIVERSE_VIRTUAL_TABLES_.MEMBERS = {
  deps: ['PEOPLE', 'ARTISTS', 'MEMBERSHIP'],
  forward: function(book) {
    const t = book.phys('PEOPLE'), primary = schemaPrimaryGroups_(book);
    const back = schemaInvert_(UNIVERSE_STATUS_TO_SHEET_);
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r) || schemaText_(schemaGet_(t, r, '区分')) === 'ゲスト') return;
      const id = schemaId_(schemaGet_(t, r, '人ID'));
      // 主グループ：区分が「ソロ」の人は持たない（グループの所属があっても。前の 02_Members と同じ）
      const group = schemaText_(schemaGet_(t, r, '区分')) === 'ソロ' ? '' : (primary[id] || '');
      rows.push({ o: i, v: [id, group, schemaGet_(t, r, '名前'), schemaGet_(t, r, '色'), schemaGet_(t, r, '表示順'),
        schemaMapValue_(back, schemaGet_(t, r, '状態'))] });
    });
    return { header: [['MemberID', 'GroupID', 'DisplayName', 'ColorHex', 'DisplayOrder', 'RecordStatus']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('PEOPLE');
    const owned = sheet.ownedOrigins();
    const out = rows.map(function(row) {
      const base = row.o != null ? t.loaded[row.o] : null;
      const kind = base && schemaText_(schemaGet_(t, base, '区分')) ? schemaGet_(t, base, '区分') : (schemaId_(sheet.cell(row, 'GroupID')) ? 'メンバー' : 'ソロ');
      return schemaMakeRow_(t, { '人ID': schemaId_(sheet.cell(row, 'MemberID')), '名前': sheet.cell(row, 'DisplayName'), '区分': kind,
        '色': sheet.cell(row, 'ColorHex'), '表示順': sheet.cell(row, 'DisplayOrder'),
        '状態': schemaMapValue_(UNIVERSE_STATUS_TO_SHEET_, sheet.cell(row, 'RecordStatus')) }, base);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
  }
};

UNIVERSE_VIRTUAL_TABLES_.GUESTS = {
  deps: ['PEOPLE'],
  forward: function(book) {
    const t = book.phys('PEOPLE');
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r) || schemaText_(schemaGet_(t, r, '区分')) !== 'ゲスト') return;
      rows.push({ o: i, v: [schemaId_(schemaGet_(t, r, '人ID')), schemaGet_(t, r, '名前')] });
    });
    return { header: [['GuestID', 'DisplayName']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('PEOPLE');
    const owned = sheet.ownedOrigins();
    let order = schemaMaxNumber_(t, '表示順');
    const out = rows.map(function(row) {
      const base = row.o != null ? t.loaded[row.o] : null;
      const record = { '人ID': schemaId_(sheet.cell(row, 'GuestID')), '名前': sheet.cell(row, 'DisplayName'), '区分': 'ゲスト' };
      if (!base) { record['表示順'] = ++order; record['状態'] = UNIVERSE_STATUS_TO_SHEET_.ACTIVE; }
      return schemaMakeRow_(t, record, base);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
  }
};

// 名前だけ変わった表（行は1対1、並びもそのまま）
function schemaRenameTable_(key, pairs, valueMaps) {
  valueMaps = valueMaps || {};
  return {
    deps: [key],
    forward: function(book) {
      const t = book.phys(key);
      const rows = [];
      t.rows.forEach(function(r, i) {
        if (schemaRowBlank_(r)) return;
        rows.push({ o: i, v: pairs.map(function(p) {
          const v = schemaGet_(t, r, p[1]);
          return valueMaps[p[0]] ? schemaMapValue_(schemaInvert_(valueMaps[p[0]]), v) : (p[2] === 'id' ? schemaId_(v) : v);
        }) });
      });
      return { header: [pairs.map(function(p) { return p[0]; })], rows: rows };
    },
    inverse: function(book, rows, sheet) {
      const t = book.phys(key);
      const owned = sheet.ownedOrigins();
      const out = rows.map(function(row) {
        const record = {};
        pairs.forEach(function(p) {
          const v = sheet.cell(row, p[0]);
          record[p[1]] = valueMaps[p[0]] ? schemaMapValue_(valueMaps[p[0]], v) : (p[2] === 'id' ? schemaId_(v) : v);
        });
        return schemaMakeRow_(t, record, row.o != null ? t.loaded[row.o] : null);
      });
      t.rows = schemaSlotMerge_(t, owned, out);
    }
  };
}

UNIVERSE_VIRTUAL_TABLES_.GROUP_MEMBERS = schemaRenameTable_('MEMBERSHIP',
  [['GroupID', 'アーティストID', 'id'], ['MemberID', '人ID', 'id'], ['DisplayOrder', '表示順']]);

UNIVERSE_VIRTUAL_TABLES_.PROFILE_SETTINGS = schemaRenameTable_('FIELDS',
  [['ProfileID', '項目ID', 'id'], ['FieldName', '項目名'], ['DataType', 'データ型'], ['IsMultiValue', '複数値'],
   ['DisplayGroup', '表示グループ'], ['IsCompareTarget', '比較対象'], ['DisplayOrder', '表示順'], ['IsActive', '有効']],
  { DataType: UNIVERSE_DATATYPE_TO_SHEET_ });

UNIVERSE_VIRTUAL_TABLES_.RELEASES = {
  deps: ['CDS'],
  forward: function(book) {
    const t = book.phys('CDS');
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r)) return;
      rows.push({ o: i, v: [schemaGet_(t, r, 'CD名'), schemaGet_(t, r, '形態'), schemaTextToDate_(schemaGet_(t, r, '発売日'))] });
    });
    return { header: [['CDTitle', 'Form', 'ReleaseDate']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('CDS');
    const owned = sheet.ownedOrigins();
    let max = t.rows.reduce(function(m, r) { const x = String(schemaGet_(t, r, 'CD ID') || '').match(/^CD(\d+)$/); return x ? Math.max(m, Number(x[1])) : m; }, 0);
    const out = rows.map(function(row) {
      const base = row.o != null ? t.loaded[row.o] : null;
      const id = base ? schemaId_(schemaGet_(t, base, 'CD ID')) : 'CD' + String(++max).padStart(3, '0');
      return schemaMakeRow_(t, { 'CD ID': id, 'CD名': schemaText_(sheet.cell(row, 'CDTitle')), '形態': sheet.cell(row, 'Form'),
        '発売日': schemaDateToText_(sheet.cell(row, 'ReleaseDate')) }, base);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
  }
};

UNIVERSE_VIRTUAL_TABLES_.SONGS = {
  deps: ['SONGS', 'TRACKS', 'CDS', 'ARTISTS', 'PEOPLE'],
  after: ['RELEASES', 'GROUPS', 'MEMBERS'],
  forward: function(book) {
    const t = book.phys('SONGS'), tr = book.phys('TRACKS'), cd = book.phys('CDS');
    const cds = {};
    cd.rows.forEach(function(r) { const id = schemaId_(schemaGet_(cd, r, 'CD ID')); if (id) cds[id] = r; });
    const track = {};
    tr.rows.forEach(function(r) { const sid = schemaId_(schemaGet_(tr, r, '曲ID')); if (sid && !track[sid]) track[sid] = r; });
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r)) return;
      const id = schemaId_(schemaGet_(t, r, '曲ID'));
      const tk = track[id], disc = tk ? cds[schemaId_(schemaGet_(tr, tk, 'CD ID'))] : null;
      rows.push({ o: i, v: [id, schemaGet_(t, r, '曲名'), schemaId_(schemaGet_(t, r, 'アーティストID')),
        schemaTextToDate_(schemaGet_(t, r, '配信日')),
        disc ? schemaGet_(cd, disc, '形態') : schemaGet_(t, r, '配信形態'),
        disc ? schemaGet_(cd, disc, 'CD名') : '',
        tk ? schemaGet_(tr, tk, '表題曲') : '',
        schemaGet_(t, r, '歌割り区分')] });
    });
    return { header: [['SongID', 'Title', 'ArtistID', 'ReleaseDate', 'Form', 'CDTitle', 'IsTitleTrack', 'PartAnalysis']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('SONGS'), tr = book.phys('TRACKS'), cd = book.phys('CDS');
    const cdByName = {};
    cd.rows.forEach(function(r) { const name = schemaText_(schemaGet_(cd, r, 'CD名')); if (name && !cdByName[name]) cdByName[name] = schemaId_(schemaGet_(cd, r, 'CD ID')); });
    const owned = sheet.ownedOrigins();
    const wanted = {}; // 曲ID → {cd, title}
    const order = [];
    const out = rows.map(function(row) {
      const id = schemaId_(sheet.cell(row, 'SongID'));
      const cdTitle = schemaText_(sheet.cell(row, 'CDTitle'));
      let cdId = '';
      if (cdTitle) {
        cdId = cdByName[cdTitle];
        if (!cdId) throw new Error('CD「' + cdTitle + '」が ' + cd.name + ' にありません（曲 ' + id + '）');
      }
      if (id) { wanted[id] = { cd: cdId, title: sheet.cell(row, 'IsTitleTrack') }; order.push(id); }
      const base = row.o != null ? t.loaded[row.o] : null;
      return schemaMakeRow_(t, { '曲ID': id, '曲名': sheet.cell(row, 'Title'), 'アーティストID': schemaId_(sheet.cell(row, 'ArtistID')),
        '配信日': schemaDateToText_(sheet.cell(row, 'ReleaseDate')), '歌割り区分': sheet.cell(row, 'PartAnalysis'),
        '配信形態': cdId ? '' : sheet.cell(row, 'Form') }, base);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
    // 08_収録：曲ごとの最初の行だけを扱う（あとから入ったアルバムの行などはそのまま残す）
    const seen = {};
    const kept = [];
    tr.rows.forEach(function(r) {
      const sid = schemaId_(schemaGet_(tr, r, '曲ID'));
      if (!sid || seen[sid]) { kept.push(r); return; }
      seen[sid] = true;
      const w = wanted[sid];
      if (!w || !w.cd) return; // 曲が消えた・CDから外れた
      kept.push(schemaMakeRow_(tr, { '曲ID': sid, 'CD ID': w.cd, '表題曲': w.title === '' ? false : w.title }, r));
    });
    order.forEach(function(sid) {
      const w = wanted[sid];
      if (seen[sid] || !w.cd) return;
      const row = schemaMakeRow_(tr, { '曲ID': sid, 'CD ID': w.cd, '表題曲': w.title === '' ? false : w.title });
      // 同じCDの最後の行のあとへ（なければ末尾）
      let at = -1;
      kept.forEach(function(r, i) { if (schemaId_(schemaGet_(tr, r, 'CD ID')) === w.cd) at = i; });
      if (at < 0) kept.push(row); else kept.splice(at + 1, 0, row);
      seen[sid] = true;
    });
    tr.rows = kept;
    // ソロの曲：01_アーティスト に本人の行がなければ足す
    const a = book.phys('ARTISTS'), p = book.phys('PEOPLE');
    const artists = {};
    a.rows.forEach(function(r) { artists[schemaId_(schemaGet_(a, r, 'アーティストID'))] = true; });
    let orderNo = schemaMaxNumber_(a, '表示順');
    rows.forEach(function(row) {
      const aid = schemaId_(sheet.cell(row, 'ArtistID'));
      if (!/^M\d+$/.test(aid) || artists[aid]) return;
      const person = p.rows.find(function(r) { return schemaId_(schemaGet_(p, r, '人ID')) === aid; });
      if (!person) throw new Error('曲のアーティスト ' + aid + ' が ' + p.name + ' にいません');
      a.rows.push(schemaMakeRow_(a, { 'アーティストID': aid, '名前': schemaGet_(p, person, '名前'), '種別': 'ソロ',
        '色': schemaGet_(p, person, '色'), '表示順': ++orderNo, '状態': UNIVERSE_STATUS_TO_SHEET_.ACTIVE }));
      a.touched = true;
      artists[aid] = true;
    });
  }
};

UNIVERSE_VIRTUAL_TABLES_.SONG_CREDITS = {
  deps: ['CREDITS'],
  forward: function(book) {
    const t = book.phys('CREDITS');
    const bySong = {}, order = [];
    t.rows.forEach(function(r) {
      if (schemaRowBlank_(r)) return;
      const id = schemaId_(schemaGet_(t, r, '曲ID'));
      if (!id) return;
      if (!bySong[id]) { bySong[id] = {}; order.push(id); }
      const role = schemaText_(schemaGet_(t, r, '役割'));
      (bySong[id][role] = bySong[id][role] || []).push({ name: schemaText_(schemaGet_(t, r, '名前')), n: Number(schemaGet_(t, r, '表示順')) || 0 });
    });
    const rows = order.map(function(id) {
      return { o: null, v: [id].concat(UNIVERSE_CREDIT_ROLES_.map(function(role) {
        return (bySong[id][role[1]] || []).slice().sort(function(a, b) { return a.n - b.n; }).map(function(x) { return x.name; }).filter(Boolean).join(', ');
      })) };
    });
    return { header: [['SongID'].concat(UNIVERSE_CREDIT_ROLES_.map(function(r) { return r[0]; }))], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('CREDITS');
    const out = [];
    const merged = {}, order = [];
    rows.forEach(function(row) {
      const id = schemaId_(sheet.cell(row, 'SongID'));
      if (!id) return;
      if (!merged[id]) { merged[id] = {}; order.push(id); }
      UNIVERSE_CREDIT_ROLES_.forEach(function(role) {
        const v = schemaText_(sheet.cell(row, role[0]));
        if (v) merged[id][role[0]] = v;
      });
    });
    order.forEach(function(id) {
      UNIVERSE_CREDIT_ROLES_.forEach(function(role) {
        String(merged[id][role[0]] || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean).forEach(function(name, i) {
          out.push(schemaMakeRow_(t, { '曲ID': id, '役割': role[1], '名前': name, '表示順': i + 1 }));
        });
      });
    });
    t.rows = out;
  }
};

function schemaSingerToken_(t, r) {
  const status = schemaText_(schemaGet_(t, r, '状態'));
  const suffix = UNIVERSE_ROLE_SUFFIX_[schemaText_(schemaGet_(t, r, '役割'))] || '';
  if (status === '全員') return UNIVERSE_ALL_SINGERS_TOKEN_ + suffix;
  if (status === '未定') return UNIVERSE_UNDECIDED_SINGER_TOKEN_ + suffix;
  const id = schemaId_(schemaGet_(t, r, '歌唱者ID'));
  return id ? id + suffix : '';
}

function schemaParseSingerToken_(token) {
  const m = String(token).trim().match(/^(.*?)(_up|_down|_sub)?$/i);
  const base = m ? m[1].trim() : '';
  const suffix = m && m[2] ? m[2].toLowerCase() : '';
  const role = { '': 'メイン', '_up': '上ハモ', '_down': '下ハモ', '_sub': 'サブ' }[suffix];
  if (base === UNIVERSE_ALL_SINGERS_TOKEN_) return { id: '', role: role, status: '全員' };
  if (base === UNIVERSE_UNDECIDED_SINGER_TOKEN_) return { id: '', role: role, status: '未定' };
  return { id: base, role: role, status: '' };
}

UNIVERSE_VIRTUAL_TABLES_.LYRICS_PARTS = {
  deps: ['PARTS'],
  forward: function(book) {
    const t = book.phys('PARTS');
    const rows = [];
    let cur = null;
    t.rows.forEach(function(r) {
      if (schemaRowBlank_(r)) { cur = null; return; }
      const sid = schemaId_(schemaGet_(t, r, '曲ID')), order = schemaGet_(t, r, 'パート順');
      if (!cur || cur.sid !== sid || schemaCellKey_(cur.order) !== schemaCellKey_(order)) {
        cur = { sid: sid, order: order, tokens: [], lyrics: schemaGet_(t, r, '歌詞') };
        rows.push(cur);
      }
      const token = schemaSingerToken_(t, r);
      if (token) cur.tokens.push(token);
    });
    return { header: [['SongID', 'PartOrder', 'Singer', 'Lyrics']],
      rows: rows.map(function(p) { return { o: null, v: [p.sid, p.order, p.tokens.join(','), p.lyrics] }; }) };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('PARTS');
    const out = [];
    rows.forEach(function(row) {
      const sid = schemaId_(sheet.cell(row, 'SongID'));
      if (!sid) return;
      const tokens = String(sheet.cell(row, 'Singer') == null ? '' : sheet.cell(row, 'Singer')).split(',').map(function(s) { return s.trim(); }).filter(Boolean);
      const base = { '曲ID': sid, 'パート順': sheet.cell(row, 'PartOrder'), '歌詞': sheet.cell(row, 'Lyrics') };
      if (!tokens.length) { out.push(schemaMakeRow_(t, Object.assign({ '歌唱者ID': '', '役割': 'メイン', '状態': '' }, base))); return; }
      tokens.forEach(function(token) {
        const p = schemaParseSingerToken_(token);
        out.push(schemaMakeRow_(t, Object.assign({ '歌唱者ID': p.id, '役割': p.role, '状態': p.status }, base)));
      });
    });
    t.rows = out;
  }
};

// 10_PerformanceMetrics：見出しが2行（1行目「歌唱秒数」「センター秒数」、2行目 人ID）
function schemaMetricMembers_(book) {
  const m = book.phys('MEMBERSHIP'), s = book.phys('SECONDS');
  const ids = [];
  m.rows.forEach(function(r) {
    if (schemaId_(schemaGet_(m, r, 'アーティストID')) === UNIVERSE_CONFIG.GROUP_IDS.BE_FIRST) {
      const pid = schemaId_(schemaGet_(m, r, '人ID'));
      if (pid && ids.indexOf(pid) < 0) ids.push(pid);
    }
  });
  s.rows.forEach(function(r) { const pid = schemaId_(schemaGet_(s, r, '人ID')); if (pid && ids.indexOf(pid) < 0) ids.push(pid); });
  return ids;
}

UNIVERSE_VIRTUAL_TABLES_.PERFORMANCE_METRICS = {
  deps: ['SECONDS', 'MEMBERSHIP'],
  headerRows: 2,
  forward: function(book) {
    const t = book.phys('SECONDS'), members = schemaMetricMembers_(book);
    const bySong = {}, order = [];
    t.rows.forEach(function(r) {
      if (schemaRowBlank_(r)) return;
      const sid = schemaId_(schemaGet_(t, r, '曲ID')), pid = schemaId_(schemaGet_(t, r, '人ID'));
      if (!sid || !pid) return;
      if (!bySong[sid]) { bySong[sid] = {}; order.push(sid); }
      bySong[sid][pid] = [schemaGet_(t, r, '歌唱秒数'), schemaGet_(t, r, 'センター秒数')];
    });
    const top = ['SongID'], second = [''];
    members.forEach(function(pid, i) { top.push(i === 0 ? '歌唱秒数' : ''); second.push(pid); });
    members.forEach(function(pid, i) { top.push(i === 0 ? 'センター秒数' : ''); second.push(pid); });
    const rows = order.map(function(sid) {
      const v = [sid];
      members.forEach(function(pid) { v.push(bySong[sid][pid] ? bySong[sid][pid][0] : ''); });
      members.forEach(function(pid) { v.push(bySong[sid][pid] ? bySong[sid][pid][1] : ''); });
      return { o: null, v: v };
    });
    return { header: [top, second], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('SECONDS');
    const top = sheet.headerRow(0), second = sheet.headerRow(1);
    // 列ごとに（何の秒数か, 人ID）
    let section = '';
    const cols = [];
    for (let c = 1; c < Math.max(top.length, second.length); c++) {
      const label = schemaText_(top[c]);
      if (label) section = label;
      const pid = schemaId_(second[c]);
      if (pid && (section === '歌唱秒数' || section === 'センター秒数')) cols.push({ c: c, kind: section, pid: pid });
    }
    const out = [];
    rows.forEach(function(row) {
      const sid = schemaId_(row.v[0]);
      if (!sid) return;
      const per = {}, order = [];
      cols.forEach(function(col) {
        if (!per[col.pid]) { per[col.pid] = { '歌唱秒数': '', 'センター秒数': '' }; order.push(col.pid); }
        const v = row.v[col.c];
        if (!schemaBlank_(v)) per[col.pid][col.kind] = v;
      });
      order.forEach(function(pid) {
        if (schemaBlank_(per[pid]['歌唱秒数']) && schemaBlank_(per[pid]['センター秒数'])) return;
        out.push(schemaMakeRow_(t, { '曲ID': sid, '人ID': pid, '歌唱秒数': per[pid]['歌唱秒数'], 'センター秒数': per[pid]['センター秒数'] }));
      });
    });
    t.rows = out;
  }
};

UNIVERSE_VIRTUAL_TABLES_.IMAGES = {
  deps: ['IMAGES', 'ARTISTS'],
  after: ['GROUPS'],
  forward: function(book) {
    const t = book.phys('IMAGES'), a = book.phys('ARTISTS');
    const names = {};
    a.rows.forEach(function(r) { names[schemaId_(schemaGet_(a, r, 'アーティストID'))] = schemaText_(schemaGet_(a, r, '名前')); });
    const rows = [];
    t.rows.forEach(function(r, i) {
      if (schemaRowBlank_(r)) return;
      const target = schemaId_(schemaGet_(t, r, '対象ID'));
      const logo = schemaText_(schemaGet_(t, r, '種類')) === 'ロゴ';
      rows.push({ o: i, v: [schemaId_(schemaGet_(t, r, '画像ID')), logo ? 'GROUP:' + (names[target] || target) : target,
        logo ? 'GROUP' : schemaGet_(t, r, 'レアリティ'), schemaGet_(t, r, 'DriveファイルID'), schemaGet_(t, r, '主画像')] });
    });
    return { header: [['ImageID', 'MemberID', 'Rarity', 'DriveFileID', 'IsProfileMain']], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('IMAGES'), a = book.phys('ARTISTS');
    const ids = {};
    a.rows.forEach(function(r) { const name = schemaText_(schemaGet_(a, r, '名前')); if (name && !ids[name]) ids[name] = schemaId_(schemaGet_(a, r, 'アーティストID')); });
    const owned = sheet.ownedOrigins();
    const out = rows.map(function(row) {
      const member = schemaText_(sheet.cell(row, 'MemberID'));
      const logo = /^GROUP:/.test(member);
      let target = member;
      if (logo) {
        const name = member.slice(6);
        target = ids[name] || (/^[GU]\d+$/.test(name) ? name : '');
        if (!target) throw new Error('グループ画像の「' + name + '」が ' + a.name + ' にありません');
      }
      return schemaMakeRow_(t, { '画像ID': schemaId_(sheet.cell(row, 'ImageID')), '対象ID': target, '種類': logo ? 'ロゴ' : 'カード',
        'レアリティ': logo ? '' : sheet.cell(row, 'Rarity'), 'DriveファイルID': sheet.cell(row, 'DriveFileID'),
        '主画像': sheet.cell(row, 'IsProfileMain') }, row.o != null ? t.loaded[row.o] : null);
    });
    t.rows = schemaSlotMerge_(t, owned, out);
  }
};

// 05_Profiles：横持ち（1人1行、項目ごとの列、複数値は改行でつなぐ）⇔ 1値1行
UNIVERSE_VIRTUAL_TABLES_.PROFILES = {
  deps: ['PROFILE_VALUES', 'FIELDS', 'PEOPLE'],
  forward: function(book) {
    const t = book.phys('PROFILE_VALUES'), f = book.phys('FIELDS'), p = book.phys('PEOPLE');
    const fields = [];
    f.rows.forEach(function(r) { const id = schemaId_(schemaGet_(f, r, '項目ID')); if (id && fields.indexOf(id) < 0) fields.push(id); });
    const people = [];
    p.rows.forEach(function(r) {
      if (schemaRowBlank_(r) || schemaText_(schemaGet_(p, r, '区分')) === 'ゲスト') return;
      const id = schemaId_(schemaGet_(p, r, '人ID'));
      if (id && people.indexOf(id) < 0) people.push(id);
    });
    const values = {};
    t.rows.forEach(function(r) {
      if (schemaRowBlank_(r)) return;
      const pid = schemaId_(schemaGet_(t, r, '人ID')), fid = schemaId_(schemaGet_(t, r, '項目ID'));
      if (!pid || !fid) return;
      if (people.indexOf(pid) < 0) people.push(pid);
      if (fields.indexOf(fid) < 0) fields.push(fid);
      const key = pid + '\u0000' + fid;
      (values[key] = values[key] || []).push({ v: schemaGet_(t, r, '値'), n: Number(schemaGet_(t, r, '表示順')) || 0 });
    });
    const rows = people.map(function(pid) {
      return { o: null, v: [pid].concat(fields.map(function(fid) {
        const list = (values[pid + '\u0000' + fid] || []).slice().sort(function(a, b) { return a.n - b.n; });
        if (list.length === 1) return list[0].v;
        return list.map(function(x) { return schemaBlank_(x.v) ? '' : String(x.v); }).filter(Boolean).join('\n');
      })) };
    });
    return { header: [['MemberID'].concat(fields)], rows: rows };
  },
  inverse: function(book, rows, sheet) {
    const t = book.phys('PROFILE_VALUES');
    const header = sheet.headerRow(0);
    const out = [];
    const merged = {}, order = [];
    rows.forEach(function(row) {
      const pid = schemaId_(row.v[0]);
      if (!pid) return;
      if (!merged[pid]) { merged[pid] = {}; order.push(pid); }
      for (let c = 1; c < header.length; c++) {
        const fid = schemaId_(header[c]);
        if (!fid || schemaBlank_(row.v[c])) continue;
        merged[pid][c] = row.v[c];
      }
    });
    order.forEach(function(pid) {
      for (let c = 1; c < header.length; c++) {
        const fid = schemaId_(header[c]);
        const v = merged[pid][c];
        if (!fid || schemaBlank_(v)) continue;
        const parts = typeof v === 'string' && v.indexOf('\n') >= 0 ? v.split('\n').map(function(s) { return s.trim(); }).filter(Boolean) : [v];
        parts.forEach(function(value, i) { out.push(schemaMakeRow_(t, { '人ID': pid, '項目ID': fid, '値': value, '表示順': i + 1 })); });
      }
    });
    t.rows = out;
  }
};

// コードが使う旧の名前（UNIVERSE_CONFIG.SHEETS の値）→ 仮の表の定義
function schemaVirtualByName_() {
  const s = UNIVERSE_CONFIG.SHEETS, out = {};
  out[s.GROUPS] = 'GROUPS'; out[s.MEMBERS] = 'MEMBERS'; out[s.GUESTS] = 'GUESTS'; out[s.GROUP_MEMBERS] = 'GROUP_MEMBERS';
  out[s.PROFILES] = 'PROFILES'; out[s.SONGS] = 'SONGS'; out[s.SONG_CREDITS] = 'SONG_CREDITS'; out[s.RELEASES] = 'RELEASES';
  out[s.LYRICS_PARTS] = 'LYRICS_PARTS'; out[s.IMAGES] = 'IMAGES'; out[s.PERFORMANCE_METRICS] = 'PERFORMANCE_METRICS';
  out[s.PROFILE_SETTINGS] = 'PROFILE_SETTINGS';
  return out;
}
// 書き戻す順（あとの表が前の表の結果を使う：曲は CD の ID、画像はグループの ID）
const UNIVERSE_VIRTUAL_FLUSH_ORDER_ = Object.freeze(['GROUPS', 'MEMBERS', 'GUESTS', 'GROUP_MEMBERS', 'PROFILE_SETTINGS', 'RELEASES',
  'SONGS', 'SONG_CREDITS', 'LYRICS_PARTS', 'PERFORMANCE_METRICS', 'IMAGES', 'PROFILES']);

// ---------------------------------------------------------------- 仮の表（旧の形のシートのふり）

class UniverseVirtualSheet {
  constructor(book, name, key) {
    this.book_ = book; this.name_ = name; this.key_ = key; this.data_ = null; this.dirty_ = false;
  }
  load_() {
    if (this.data_) return this.data_;
    const def = UNIVERSE_VIRTUAL_TABLES_[this.key_];
    const built = def.forward(this.book_);
    const width = Math.max.apply(null, built.header.map(function(h) { return h.length; }).concat([1]));
    this.data_ = {
      header: built.header.map(function(h) { const r = h.slice(); while (r.length < width) r.push(''); return r; }),
      rows: built.rows.map(function(r) { const v = r.v.slice(); while (v.length < width) v.push(''); return { v: v, o: r.o }; }),
      origins: built.rows.map(function(r) { return r.o; }).filter(function(o) { return o != null; }),
      width: width
    };
    return this.data_;
  }
  headerRows_() { return this.load_().header.length; }
  // 1始まりの行番号 → { kind:'header'|'row', index }
  cellRow_(row) {
    const d = this.load_();
    if (row <= d.header.length) return d.header[row - 1];
    const i = row - d.header.length - 1;
    while (d.rows.length <= i) d.rows.push({ v: new Array(d.width).fill(''), o: null });
    return d.rows[i].v;
  }
  ensureWidth_(width) {
    const d = this.load_();
    if (width <= d.width) return;
    d.header.forEach(function(h) { while (h.length < width) h.push(''); });
    d.rows.forEach(function(r) { while (r.v.length < width) r.v.push(''); });
    d.width = width;
  }
  touch_() { this.dirty_ = true; this.book_.dirty_ = true; }
  // 定義から使う道具
  headerRow(i) { return this.load_().header[i] || []; }
  cell(row, name) { const i = this.load_().header[0].indexOf(name); return i < 0 ? '' : row.v[i]; }
  ownedOrigins() { return this.load_().origins.slice().sort(function(a, b) { return a - b; }); }
  liveRows() { return this.load_().rows.filter(function(r) { return !schemaRowBlank_(r.v); }); }

  getName() { return this.name_; }
  getSheetName() { return this.name_; }
  getLastRow() {
    const d = this.load_();
    let last = d.rows.length;
    while (last > 0 && schemaRowBlank_(d.rows[last - 1].v)) last--;
    return d.header.length + last;
  }
  getLastColumn() {
    const d = this.load_();
    let last = 0;
    d.header.concat(d.rows.map(function(r) { return r.v; })).forEach(function(r) {
      for (let c = r.length; c > last; c--) if (!schemaBlank_(r[c - 1])) { last = c; break; }
    });
    return Math.max(last, 1);
  }
  getMaxRows() { const d = this.load_(); return Math.max(d.header.length + d.rows.length, this.getLastRow()) + 1000; }
  getMaxColumns() { return Math.max(this.load_().width, this.getLastColumn()); }
  getRange(row, col, numRows, numCols) {
    if (typeof row === 'string') throw new Error('仮の表では A1 形式の範囲は使えません: ' + row);
    return new UniverseVirtualRange(this, row, col, numRows || 1, numCols || 1);
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), this.getLastColumn()); }
  appendRow(values) {
    const at = this.getLastRow() + 1;
    this.getRange(at, 1, 1, values.length).setValues([values]);
    return this;
  }
  insertRowsAfter(after, count) {
    const d = this.load_();
    const index = Math.max(0, after - d.header.length);
    const add = [];
    for (let i = 0; i < (count || 1); i++) add.push({ v: new Array(d.width).fill(''), o: null });
    Array.prototype.splice.apply(d.rows, [Math.min(index, d.rows.length), 0].concat(add));
    this.touch_();
    return this;
  }
  insertRowAfter(after) { return this.insertRowsAfter(after, 1); }
  deleteRows(row, count) {
    const d = this.load_();
    if (row <= d.header.length) throw new Error('見出しの行は消せません');
    d.rows.splice(row - d.header.length - 1, count || 1);
    this.touch_();
    return this;
  }
  deleteRow(row) { return this.deleteRows(row, 1); }
  insertColumnsAfter(col, count) {
    const d = this.load_();
    const add = new Array(count || 1).fill('');
    d.header.forEach(function(h) { Array.prototype.splice.apply(h, [col, 0].concat(add)); });
    d.rows.forEach(function(r) { Array.prototype.splice.apply(r.v, [col, 0].concat(add)); });
    d.width += add.length;
    this.touch_();
    return this;
  }
  insertColumnAfter(col) { return this.insertColumnsAfter(col, 1); }
  deleteColumns(col, count) {
    const d = this.load_();
    d.header.forEach(function(h) { h.splice(col - 1, count || 1); });
    d.rows.forEach(function(r) { r.v.splice(col - 1, count || 1); });
    d.width = Math.max(1, d.width - (count || 1));
    this.touch_();
    return this;
  }
  deleteColumn(col) { return this.deleteColumns(col, 1); }
  getFilter() { return null; }
  getFrozenRows() { return this.headerRows_(); }
  setFrozenRows() { return this; }
  getRowHeight() { return 21; }
  setRowHeight() { return this; }
  getColumnWidth() { return 100; }
  setColumnWidth() { return this; }
  getParent() { return this.book_; }
}

class UniverseVirtualRange {
  constructor(sheet, row, col, numRows, numCols) {
    if (!(row >= 1) || !(col >= 1)) throw new Error('範囲の指定が正しくありません');
    this.sheet_ = sheet; this.row_ = row; this.col_ = col; this.numRows_ = numRows; this.numCols_ = numCols;
  }
  getRow() { return this.row_; }
  getColumn() { return this.col_; }
  getNumRows() { return this.numRows_; }
  getNumColumns() { return this.numCols_; }
  getLastRow() { return this.row_ + this.numRows_ - 1; }
  getLastColumn() { return this.col_ + this.numCols_ - 1; }
  getSheet() { return this.sheet_; }
  read_(display) {
    const out = [];
    const d = this.sheet_.load_();
    for (let r = 0; r < this.numRows_; r++) {
      const rowNo = this.row_ + r;
      const i = rowNo - d.header.length - 1;
      const src = rowNo <= d.header.length ? d.header[rowNo - 1] : (i < d.rows.length ? d.rows[i].v : []);
      const line = [];
      for (let c = 0; c < this.numCols_; c++) {
        const v = src[this.col_ - 1 + c];
        line.push(display ? schemaDisplay_(v) : (schemaBlank_(v) ? '' : v));
      }
      out.push(line);
    }
    return out;
  }
  getValues() { return this.read_(false); }
  getDisplayValues() { return this.read_(true); }
  getValue() { return this.read_(false)[0][0]; }
  getDisplayValue() { return this.read_(true)[0][0]; }
  getFormulas() { return this.read_(false).map(function(r) { return r.map(function() { return ''; }); }); }
  getFormula() { return ''; }
  setValues(values) {
    if (!values || values.length !== this.numRows_ || values.some(function(r, i) { return !r || r.length !== this.numCols_; }, this))
      throw new Error('書く値の大きさが範囲と合いません');
    this.sheet_.ensureWidth_(this.col_ - 1 + this.numCols_);
    for (let r = 0; r < this.numRows_; r++) {
      const target = this.sheet_.cellRow_(this.row_ + r);
      for (let c = 0; c < this.numCols_; c++) target[this.col_ - 1 + c] = values[r][c];
    }
    this.sheet_.touch_();
    return this;
  }
  setValue(value) {
    const grid = [];
    for (let r = 0; r < this.numRows_; r++) grid.push(new Array(this.numCols_).fill(value));
    return this.setValues(grid);
  }
  clearContent() { return this.setValue(''); }
  clear() { return this.setValue(''); }
  setNumberFormat() { return this; }
  copyTo() { return this; }
  getA1Notation() { return 'R' + this.row_ + 'C' + this.col_ + ':R' + this.getLastRow() + 'C' + this.getLastColumn(); }
}

function schemaDisplay_(v) {
  if (schemaBlank_(v)) return '';
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  if (Object.prototype.toString.call(v) === '[object Date]') return schemaDateToText_(v);
  return String(v);
}

// ---------------------------------------------------------------- Core の本（仮の表と、そのままの表）

class UniverseCoreBook {
  constructor(real) {
    this.real_ = real; this.phys_ = {}; this.sheets_ = {}; this.dirty_ = false;
    this.byName_ = schemaVirtualByName_();
  }
  getId() { return this.real_.getId(); }
  getName() { return this.real_.getName(); }
  getUrl() { return this.real_.getUrl(); }
  phys(key) {
    if (!this.phys_[key]) this.phys_[key] = schemaReadPhysical_(this.real_, key);
    return this.phys_[key];
  }
  getSheetByName(name) {
    const key = this.byName_[name];
    if (!key) {
      // 新しいタブの名前で直接は触らせない（仮の表と食い違わないように）
      if (schemaCorePhysicalNames_().indexOf(name) >= 0) return null;
      return this.real_.getSheetByName(name);
    }
    if (!this.sheets_[key]) this.sheets_[key] = new UniverseVirtualSheet(this, name, key);
    return this.sheets_[key];
  }
  getSheets() {
    const self = this;
    const logical = Object.keys(this.byName_).map(function(name) { return self.getSheetByName(name); });
    const hidden = schemaCorePhysicalNames_();
    const others = this.real_.getSheets().filter(function(sh) { return hidden.indexOf(sh.getName()) < 0 && !self.byName_[sh.getName()]; });
    return logical.concat(others);
  }
  insertSheet(name) { return this.real_.insertSheet(name); }
  // 仮の表を新しい形に直してシートへ書く
  flush() {
    if (!this.dirty_) return { written: [] };
    const self = this;
    // 1) 仮の表 → 物理の表（メモリの中）
    UNIVERSE_VIRTUAL_FLUSH_ORDER_.forEach(function(key) {
      const sheet = self.sheets_[key];
      if (!sheet || !sheet.dirty_) return;
      const def = UNIVERSE_VIRTUAL_TABLES_[key];
      def.deps.forEach(function(dep) { self.phys(dep); });
      def.inverse(self, sheet.liveRows(), sheet);
      def.deps.forEach(function(dep) { self.phys(dep).touched = true; });
    });
    // 2) 変わった物理の表だけ書く。全部の表を先に確かめてから書き、途中で失敗したら書いた表を元に戻す（一部だけ保存されないように）
    const plans = [];
    try {
      Object.keys(this.phys_).forEach(function(key) {
        const t = self.phys_[key];
        if (!t.touched) return;
        const plan = schemaPlanPhysical_(t, key);
        if (plan) plans.push(plan);
      });
      // 書く前に、どの表も手で変わっていないかを全部確かめる
      plans.forEach(schemaCheckUnchanged_);
    } catch (error) {
      this.reset_();
      throw error;
    }
    const done = [];
    try {
      plans.forEach(function(plan) {
        // 書く直前にもう一度確かめる（先の表を書いているあいだに、この表が手で直されていないか）
        if (done.length) schemaCheckUnchanged_(plan);
        done.push(plan);
        schemaApplyPlan_(plan);
      });
    } catch (error) {
      // 書いた表を元に戻す。ID のまとまりで照合し、書けたと確かめた分だけを、今も自分の値のままなら戻す（ほかの人の直しは消さない）
      const notes = [];
      done.reverse().forEach(function(plan) {
        try {
          const r = schemaRollbackPlan_(plan);
          if (r.conflicts.length) notes.push(plan.t.name + ' の ' + r.conflicts.join(' ／ ') + '（ほかで直されていたので、そのままにしました）');
          if (r.unknown.length) notes.push(plan.t.name + ' の ' + r.unknown.join(' ／ ') + '（書けたか分からないので、そのままにしました。今の値を確かめてください）');
          r.notes.forEach(function(n) { notes.push(plan.t.name + '（' + n + '）'); });
        } catch (e) { notes.push(plan.t.name + '（元に戻す書き込みが失敗: ' + ((e && e.message) || e) + '）'); }
      });
      this.reset_();
      const message = (error && error.message) || String(error);
      throw new Error(message + (notes.length
        ? '（元に戻せなかったところ: ' + notes.join(' / ') + '。共通_変更履歴と月次バックアップで確かめて、手で直してください）'
        : '（ほかの表に書いた分は元に戻しました）'));
    }
    const written = plans.map(function(plan) { plan.t.original = plan.after.map(function(r) { return r.slice(); }); return plan.t.name; });
    this.reset_();
    return { written: written };
  }
  reset_() {
    this.phys_ = {};
    Object.keys(this.sheets_).forEach(function(k) { this.sheets_[k].data_ = null; this.sheets_[k].dirty_ = false; }, this);
    this.dirty_ = false;
  }
}

function schemaCorePhysicalNames_() { return Object.keys(UNIVERSE_CORE_TABS_).map(schemaTab_); }

// 書く計画：読んだときの行（before）と書く行（after）、書く行のまとまり（runs）と消す行。変わっていなければ null
//   行数が同じとき：変わった行だけを書く（変わっていない行は触らない）
//   行数が違うとき（足した・消した）：最初の変わり目から最後までを書き、余った行を消す
function schemaPlanPhysical_(t, key) {
  const width = t.width;
  const before = t.original, after = t.rows.map(function(r) { const x = r.slice(0, width); while (x.length < width) x.push(''); return x; });
  let first = 0;
  while (first < before.length && first < after.length && schemaRowsEqual_(before[first], after[first], width)) first++;
  if (first === before.length && first === after.length) return null;
  const runs = [];
  if (before.length === after.length) {
    let start = -1;
    for (let i = first; i <= after.length; i++) {
      const changed = i < after.length && !schemaRowsEqual_(before[i], after[i], width);
      if (changed && start < 0) start = i;
      if (!changed && start >= 0) { runs.push([start, i]); start = -1; }
    }
  } else if (first < after.length) runs.push([first, after.length]);
  const clear = after.length < before.length ? [after.length, before.length] : null;
  return { t: t, key: key, before: before, after: after, first: first, runs: runs, clear: clear };
}

// 自分が書く（書いた）行の番号（0 から。2行目＝0）
function schemaPlanRows_(plan) {
  const rows = [];
  plan.runs.forEach(function(run) { for (let i = run[0]; i < run[1]; i++) rows.push(i); });
  if (plan.clear) for (let i = plan.clear[0]; i < plan.clear[1]; i++) rows.push(i);
  return rows;
}

// 手で変わっていないか（読んだときと今を比べる）
function schemaCheckUnchanged_(plan) {
  const t = plan.t, width = t.width, before = plan.before, sheet = t.sheet;
  const lastRow = sheet.getLastRow();
  const now = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, width).getValues() : [];
  const sameLength = now.length === before.length || (now.length < before.length && before.slice(now.length).every(schemaRowBlank_));
  if (!sameLength || now.some(function(r, i) { return !schemaRowsEqual_(r, before[i] || [], width); }))
    throw new Error(t.name + ' が読んだあとに変わったため、保存をやめました。もう一度ためしてください。');
}

// 0 からの行番号の並び → 続いているまとまり [[start, end), ...]
function schemaRowBlocks_(rows) {
  const blocks = [];
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (j + 1 < rows.length && rows[j + 1] === rows[j] + 1) j++;
    blocks.push([rows[i], rows[j] + 1]);
    i = j + 1;
  }
  return blocks;
}

// rows が want(i) のとおりになっているか
function schemaVerifyRows_(t, rows, want) {
  if (!rows.length) return;
  const width = t.width, lo = rows[0], hi = rows[rows.length - 1];
  const now = t.sheet.getRange(lo + 2, 1, hi - lo + 1, width).getValues();
  rows.forEach(function(i) {
    if (!schemaRowsEqual_(now[i - lo] || [], want(i), width)) throw new Error(t.name + ' の ' + (i + 2) + ' 行目が書いた通りになっていません。');
  });
}

function schemaBlankRow_(width) { return new Array(width).fill(''); }

// 計画どおりに書く（変わった行だけ）。まとまりごとに書いて、すぐ読み直して確かめる。
// plan.attempted：書こうとした行（書けたか分からない行も入る）／ plan.confirmed：書けたと確かめた行（どちらも 0 からの行番号）
function schemaApplyPlan_(plan) {
  const t = plan.t, width = t.width, after = plan.after, sheet = t.sheet;
  plan.attempted = {}; plan.confirmed = {};
  const target = function(i) { return i < after.length ? after[i] : schemaBlankRow_(width); };
  const mark = function(map, start, end) { for (let i = start; i < end; i++) map[i] = true; };
  const range = function(start, end) { const list = []; for (let i = start; i < end; i++) list.push(i); return list; };
  plan.runs.forEach(function(run) {
    schemaRowBlocks_(range(run[0], run[1])).forEach(function(block) {
      const start = block[0], end = block[1], values = [];
      for (let i = start; i < end; i++) values.push(target(i));
      mark(plan.attempted, start, end);
      (UNIVERSE_CORE_TEXT_COLUMNS_[plan.key] || []).forEach(function(name) {
        const c = t.col[name];
        if (c != null) sheet.getRange(start + 2, c + 1, end - start, 1).setNumberFormat('@');
      });
      sheet.getRange(start + 2, 1, end - start, width).setValues(values);
      schemaVerifyRows_(t, range(start, end), target);
      mark(plan.confirmed, start, end);
    });
  });
  if (plan.clear) {
    const start = plan.clear[0], end = plan.clear[1];
    mark(plan.attempted, start, end);
    sheet.getRange(start + 2, 1, end - start, width).clearContent();
    schemaVerifyRows_(t, range(start, end), target);
    mark(plan.confirmed, start, end);
  }
}

// 行のまとまりの ID（UNIVERSE_CORE_ROW_KEYS_ の列をつないだもの）。空の行は null
function schemaRowKey_(t, row) {
  if (schemaRowBlank_(row)) return null;
  return UNIVERSE_CORE_ROW_KEYS_[t.key].map(function(name) { return schemaCellKey_(row[t.col[name]]); }).join('\u241f');
}

// ID を人が読める形に（エラーの文に出す）
function schemaKeyLabel_(t, k) {
  const parts = k.split('\u241f');
  return UNIVERSE_CORE_ROW_KEYS_[t.key].map(function(name, i) { return name + '=' + (parts[i] || '（空）'); }).join('・');
}

// ID ごとの行（並び順のまま）
function schemaGroupRows_(t, rows) {
  const map = {};
  rows.forEach(function(r) { const k = schemaRowKey_(t, r); if (k === null) return; (map[k] = map[k] || []).push(r); });
  return map;
}

// 書いた表を元に戻す。今のシートを読み、自分が変えた ID のまとまりだけを照合する。
//   書こうとしていない（未着手の）まとまり … 触らない（今の値がたまたま予定の値と同じでも）
//   書いたと確かめられたまとまり … 今も自分が書いたとおりなら、読んだときの行へ戻す。読んだときのままなら何もしない。
//                                   どちらとも違えば、ほかで直されたので競合として触らない
//   書けたか分からないまとまり（書いている最中に失敗した） … 触らずに、確かめるよう知らせる
// 返す値：{ conflicts: [ID], unknown: [ID], notes: [文] }
function schemaRollbackPlan_(plan) {
  const t = plan.t, width = t.width, sheet = t.sheet, before = plan.before, after = plan.after;
  const out = { conflicts: [], unknown: [], notes: [] };
  const attempted = plan.attempted || {}, confirmed = plan.confirmed || {};
  if (!Object.keys(attempted).length) return out;
  const lastRow = sheet.getLastRow();
  const now = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, width).getValues() : [];
  const same = function(x, y) { return schemaRowsEqual_(x, y, width); };
  const sameList = function(x, y) { return x.length === y.length && x.every(function(r, i) { return same(r, y[i]); }); };
  const Bg = schemaGroupRows_(t, before), Ag = schemaGroupRows_(t, after);
  // 自分が変えたまとまり
  const changed = [];
  Object.keys(Bg).concat(Object.keys(Ag)).forEach(function(k) {
    if (changed.indexOf(k) >= 0) return;
    if (!sameList(Bg[k] || [], Ag[k] || [])) changed.push(k);
  });
  // まとまりごとに、自分が書く予定の行（0 からの行番号）
  const planned = {};
  schemaPlanRows_(plan).forEach(function(i) {
    [i < after.length ? after[i] : null, i < before.length ? before[i] : null].forEach(function(r) {
      const k = r ? schemaRowKey_(t, r) : null;
      if (k !== null) (planned[k] = planned[k] || {})[i] = true;
    });
  });
  // 行をずらして書いている途中で止まると、同じ行が並ぶ。読んだとき・書く予定より多く並んでいる同じ行は、1つにする
  // 物理的な移動も追う。行数の変化に巻き込まれていない ID は整理しない。
  const shifted = Object.create(null);
  Object.keys(attempted).forEach(function(index) {
    const i = Number(index);
    const oldKey = before[i] ? schemaRowKey_(t, before[i]) : null;
    const newKey = after[i] ? schemaRowKey_(t, after[i]) : null;
    if (oldKey === newKey) return;
    if (oldKey !== null) shifted[oldKey] = true;
    if (newKey !== null) shifted[newKey] = true;
  });

  // 末尾の消去に失敗した時だけ、確認済みの移動先と消去予定の元行の重なりを扱う。
  // 異なる値の行はどちらも残す。無関係な同一行や未着手の行は消さない。
  const extra = Object.create(null);
  if (plan.clear) {
    for (let i = plan.clear[0]; i < plan.clear[1]; i++) {
      if (!attempted[i] || confirmed[i]) continue;
      const k = schemaRowKey_(t, before[i]);
      if (k === null || !shifted[k] || !Ag[k]) continue;
      if (after.some(function(r, j) { return confirmed[j] && same(r, before[i]); })) {
        (extra[k] = extra[k] || []).push(before[i]);
      }
    }
  }
  let result = now.map(function(r) { return r.slice(); });
  Object.keys(extra).forEach(function(k) {
    const indices = [];
    result.forEach(function(r, i) { if (schemaRowKey_(t, r) === k) indices.push(i); });
    const surplus = indices.length - Ag[k].length;
    if (surplus <= 0 || surplus > extra[k].length) return;
    const remove = indices.slice(-surplus);
    if (!remove.every(function(i, j) {
      return same(result[i], extra[k][j]) &&
        indices.slice(0, -surplus).some(function(pos) { return same(result[pos], result[i]); });
    })) return;
    remove.reverse().forEach(function(i) { result.splice(i, 1); });
  });
  const checkMoved = function(rows) {
    const groups = schemaGroupRows_(t, rows);
    Object.keys(shifted).forEach(function(k) {
      if (changed.indexOf(k) >= 0 || out.conflicts.indexOf(k) >= 0) return;
      const expected = (Bg[k] || []).length;
      if ((groups[k] || []).length !== expected) out.conflicts.push(k);
    });
  };
  checkMoved(result);
  changed.forEach(function(k) {
    const rows = Object.keys(planned[k] || {}).map(Number);
    const tried = rows.filter(function(i) { return attempted[i]; });
    if (!tried.length) return;                                   // 未着手
    const cur = result.filter(function(r) { return schemaRowKey_(t, r) === k; });
    const mine = Ag[k] || [], orig = Bg[k] || [];
    if (sameList(cur, orig)) return;                             // もう元のまま（書けていなかった）
    if (!rows.every(function(i) { return confirmed[i]; })) { out.unknown.push(k); return; }
    if (!sameList(cur, mine)) { out.conflicts.push(k); return; } // ほかで直された
    let at;
    if (cur.length) {
      at = result.findIndex(function(r) { return schemaRowKey_(t, r) === k; });
      result = result.filter(function(r) { return schemaRowKey_(t, r) !== k; });
    } else {
      // 自分が消したまとまり：元の並びで直前にあったまとまりのうしろへ
      at = 0;
      const first = before.findIndex(function(r) { return schemaRowKey_(t, r) === k; });
      for (let i = first - 1; i >= 0; i--) {
        const pk = schemaRowKey_(t, before[i]);
        if (pk === null || pk === k) continue;
        let last = -1;
        result.forEach(function(r, j) { if (schemaRowKey_(t, r) === pk) last = j; });
        if (last >= 0) { at = last + 1; break; }
      }
    }
    result.splice.apply(result, [at, 0].concat(orig.map(function(r) { return r.slice(); })));
  });
  while (result.length && schemaRowBlank_(result[result.length - 1])) result.pop();
  const label = function(k) { return schemaKeyLabel_(t, k); };
  const finish = function() { out.conflicts = out.conflicts.map(label); out.unknown = out.unknown.map(label); return out; };
  // 今のシートと違う行だけを書く。書く直前に、読んだときから変わっていないか確かめる
  const fix = schemaPlanPhysical_({ width: width, original: now, rows: result }, t.key);
  if (!fix) return finish();
  try { schemaCheckUnchanged_({ t: t, before: now }); }
  catch (e) { out.notes.push('元に戻している間にも表が直されたので、戻していません'); return finish(); }
  fix.t = t;
  try { schemaApplyPlan_(fix); }
  catch (error) {
    out.notes.push('元に戻す書き込みが失敗。確認対象: ' +
      Object.keys(planned).filter(function(k) {
        return Object.keys(planned[k]).some(function(i) { return attempted[i]; });
      }).map(label).join(' ／ '));
    return finish();
  }
  const n = sheet.getLastRow() - 1;
  const verified = n > 0 ? sheet.getRange(2, 1, n, width).getValues() : [];
  checkMoved(verified);
  const finalGroups = schemaGroupRows_(t, verified);
  changed.forEach(function(k) {
    if (out.conflicts.includes(k) || out.unknown.includes(k)) return;
    if (!Object.keys(planned[k] || {}).some(function(i) { return attempted[i]; })) return;
    if (!sameList(finalGroups[k] || [], Bg[k] || [])) out.conflicts.push(k);
  });
  return finish();
}

// ---------------------------------------------------------------- Log の本（列名だけ訳す）

class UniverseLogBook {
  constructor(real) { this.real_ = real; this.sheets_ = {}; }
  getId() { return this.real_.getId(); }
  getName() { return this.real_.getName(); }
  getUrl() { return this.real_.getUrl(); }
  getSheetByName(name) {
    if (this.sheets_[name]) return this.sheets_[name];
    const physical = schemaLogTab_(name);
    if (!physical) {
      if (schemaLogPhysicalNames_().indexOf(name) >= 0) return null;
      return this.real_.getSheetByName(name);
    }
    const real = this.real_.getSheetByName(physical);
    if (!real) return null;
    return (this.sheets_[name] = new UniverseAliasSheet(real, name));
  }
  getSheets() {
    const self = this;
    const back = {};
    Object.keys(UNIVERSE_LOG_TABS_).forEach(function(old) { back[schemaLogTab_(old)] = old; });
    return this.real_.getSheets().map(function(sh) {
      const old = back[sh.getName()];
      return old ? self.getSheetByName(old) : sh;
    });
  }
  insertSheet(name) {
    const physical = schemaLogTab_(name);
    if (!physical) return this.real_.insertSheet(name);
    this.real_.insertSheet(physical);
    return this.getSheetByName(name);
  }
}

function schemaLogPhysicalNames_() { return Object.keys(UNIVERSE_LOG_TABS_).map(schemaLogTab_); }

class UniverseAliasSheet {
  constructor(real, name) {
    this.real_ = real; this.name_ = name;
    this.toSheet_ = UNIVERSE_LOG_TABS_[name][1];
    this.toCode_ = schemaInvert_(this.toSheet_);
    this.values_ = UNIVERSE_LOG_VALUE_MAPS_[name] || {};
    this.header_ = null;
  }
  // 列番号（1始まり）→ コードの列名
  codeHeader_() {
    if (!this.header_) {
      const width = Math.max(1, this.real_.getLastColumn());
      const raw = this.real_.getRange(1, 1, 1, width).getValues()[0];
      this.header_ = raw.map(function(h) { const k = String(h || '').trim(); return this.toCode_[k] || k; }, this);
    }
    return this.header_;
  }
  toCodeValue_(col, row, v) {
    if (row === 1) { const k = String(v == null ? '' : v).trim(); return this.toCode_[k] || v; }
    const map = this.values_[this.codeHeader_()[col - 1]];
    return map ? schemaMapValue_(schemaInvert_(map), v) : v;
  }
  toSheetValue_(col, row, v) {
    if (row === 1) { const k = String(v == null ? '' : v).trim(); this.header_ = null; return this.toSheet_[k] || v; }
    const map = this.values_[this.codeHeader_()[col - 1]];
    return map ? schemaMapValue_(map, v) : v;
  }
  getName() { return this.name_; }
  getSheetName() { return this.name_; }
  getRange(row, col, numRows, numCols) {
    if (typeof row === 'string') throw new Error('Log の表では A1 形式の範囲は使えません: ' + row);
    return new UniverseAliasRange(this, this.real_.getRange(row, col, numRows || 1, numCols || 1), row, col);
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.real_.getLastRow()), Math.max(1, this.real_.getLastColumn())); }
  appendRow(values) {
    const self = this;
    this.real_.appendRow(values.map(function(v, i) { return self.toSheetValue_(i + 1, 2, v); }));
    return this;
  }
  getLastRow() { return this.real_.getLastRow(); }
  getLastColumn() { return this.real_.getLastColumn(); }
  getMaxRows() { return this.real_.getMaxRows(); }
  getMaxColumns() { return this.real_.getMaxColumns(); }
  deleteRow(r) { this.real_.deleteRow(r); return this; }
  deleteRows(r, n) { this.real_.deleteRows(r, n); return this; }
  insertRowsAfter(r, n) { this.real_.insertRowsAfter(r, n); return this; }
  getFilter() { return this.real_.getFilter(); }
  setFrozenRows(n) { this.real_.setFrozenRows(n); return this; }
  getRowHeight(r) { return this.real_.getRowHeight(r); }
  setRowHeight(r, h) { this.real_.setRowHeight(r, h); return this; }
  getColumnWidth(c) { return this.real_.getColumnWidth(c); }
  setColumnWidth(c, w) { this.real_.setColumnWidth(c, w); return this; }
}

class UniverseAliasRange {
  constructor(sheet, real, row, col) { this.sheet_ = sheet; this.real_ = real; this.row_ = row; this.col_ = col; }
  map_(grid, fn) {
    const self = this;
    return grid.map(function(r, i) { return r.map(function(v, j) { return fn.call(self.sheet_, self.col_ + j, self.row_ + i, v); }); });
  }
  getValues() { return this.map_(this.real_.getValues(), this.sheet_.toCodeValue_); }
  getDisplayValues() { return this.map_(this.real_.getDisplayValues(), this.sheet_.toCodeValue_); }
  getValue() { return this.getValues()[0][0]; }
  getDisplayValue() { return this.getDisplayValues()[0][0]; }
  setValues(values) { this.real_.setValues(this.map_(values, this.sheet_.toSheetValue_)); return this; }
  setValue(value) {
    const grid = [];
    for (let r = 0; r < this.real_.getNumRows(); r++) grid.push(new Array(this.real_.getNumColumns()).fill(value));
    return this.setValues(grid);
  }
  getRow() { return this.real_.getRow(); }
  getColumn() { return this.real_.getColumn(); }
  getNumRows() { return this.real_.getNumRows(); }
  getNumColumns() { return this.real_.getNumColumns(); }
  getLastRow() { return this.real_.getLastRow(); }
  getLastColumn() { return this.real_.getLastColumn(); }
  clearContent() { this.real_.clearContent(); return this; }
  setNumberFormat(f) { this.real_.setNumberFormat(f); return this; }
  copyTo(dest, a, b) { this.real_.copyTo(dest && dest.real_ ? dest.real_ : dest, a, b); return this; }
  createFilter() { return this.real_.createFilter(); }
  getFormulas() { return this.real_.getFormulas(); }
  getFormula() { return this.real_.getFormula(); }
}

// ---------------------------------------------------------------- 本を開く（1回の実行で同じものを使う）

const universeBooks_ = {};

// 'new'：新しいタブが全部ある／'legacy'：ひとつもない（切り替え前・控え）
function schemaBookFormat_(real, kind) {
  const names = kind === 'core' ? schemaCorePhysicalNames_() : schemaLogPhysicalNames_();
  const present = {};
  real.getSheets().forEach(function(sh) { present[sh.getName()] = true; });
  const count = names.filter(function(n) { return present[n]; }).length;
  if (count === names.length) return 'new';
  if (count === 0) return 'legacy';
  const missing = names.filter(function(n) { return !present[n]; });
  throw new Error((kind === 'core' ? 'Core DB' : 'Log DB') + ' のシートが切り替えの途中です（ない: ' + missing.slice(0, 5).join('、') + (missing.length > 5 ? ' ほか' : '') + '）');
}

function universeOpenBook_(id, kind) {
  const key = kind + ':' + id;
  if (universeBooks_[key]) return universeBooks_[key];
  const real = SpreadsheetApp.openById(id);
  const format = schemaBookFormat_(real, kind);
  const book = format === 'legacy' ? real : (kind === 'core' ? new UniverseCoreBook(real) : new UniverseLogBook(real));
  universeBooks_[key] = book;
  return book;
}

function universeOpenCore_() { return universeOpenBook_(UNIVERSE_CONFIG.CORE_DB_ID, 'core'); }
function universeOpenLog_() { return universeOpenBook_(UNIVERSE_CONFIG.LOG_DB_ID, 'log'); }
function universeIsNewFormatBook_(book) { return book instanceof UniverseCoreBook || book instanceof UniverseLogBook; }

// 成功したときに呼ぶ：ためた Core の書き込みをシートへ
function universeFlushBooks_() {
  const written = [];
  Object.keys(universeBooks_).forEach(function(key) {
    const book = universeBooks_[key];
    if (book instanceof UniverseCoreBook) written.push.apply(written, book.flush().written);
  });
  return written;
}

// 失敗したときに呼ぶ：ためた書き込みを捨てる
function universeDiscardBooks_() {
  Object.keys(universeBooks_).forEach(function(key) {
    const book = universeBooks_[key];
    if (book instanceof UniverseCoreBook) book.reset_();
  });
}

// 鍵をかけた書き込みのあとに使う：成功なら書き、失敗なら捨てる
function universeCommitAfter_(fn) {
  let result;
  try { result = fn(); }
  catch (error) { universeDiscardBooks_(); throw error; }
  universeFlushBooks_();
  return result;
}

// これまで SpreadsheetApp.flush() を呼んでいたところ：ためた書き込みを今すぐシートへ書く
function universeSaveNow_() {
  universeFlushBooks_();
  SpreadsheetApp.flush();
}
