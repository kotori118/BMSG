// シートの形の切り替え（旧の形 ↔ 新しい形）を、サイトの側から確かめる。
// 新しい形のシートを、コードが前から使っている「旧の名前の表」に見せる層（gas/pj/SchemaLayer.gs）が、
// 読み・書きのどちらでも旧の形と同じ結果になるか、書き込みが安全かを見る。
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGas, FakeSpreadsheet } from './helpers/fake-gas.mjs';
import { READ_SCENARIOS, WRITE_SCENARIOS, runScenario, diffParity } from './helpers/schema-parity.mjs';
import * as fx from './fixtures/schema-books.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ids = {
  member: 'M101', member2: 'M102', memberName: 'SOTA', guest: 'M901', group: 'G1', group2: 'G2', groupName: 'BE:FIRST', unit: 'U9',
  song: '1001', song2: '1002', cd: 'Shining One',
  timerValues: { M101: 1, M102: 2, M103: 3, M104: 4, M105: 5, M106: 6 },
};
const props = { UNIVERSE_CATALOG_BACKUP_ID: 'BK_CORE', UNIVERSE_CATALOG_LOG_BACKUP_ID: 'BK_LOG' };
const book = (id, tabs) => new FakeSpreadsheet(id, tabs);
const legacyBooks = () => ({
  [fx.CORE_ID]: book(fx.CORE_ID, fx.oldCoreTabs()), [fx.LOG_ID]: book(fx.LOG_ID, fx.oldLogTabs()),
  BK_CORE: book('BK_CORE', fx.oldCoreTabs()), BK_LOG: book('BK_LOG', fx.oldLogTabs()),
});
const modernBooks = () => ({
  [fx.CORE_ID]: book(fx.CORE_ID, fx.newCoreTabs()), [fx.LOG_ID]: book(fx.LOG_ID, fx.newLogTabs()),
  BK_CORE: book('BK_CORE', fx.newCoreTabs()), BK_LOG: book('BK_LOG', fx.newLogTabs()),
});
const logicalNames = [...Object.keys(fx.oldCoreTabs()).map((n) => ['core', n]), ...fx.LOG_TABLE_NAMES.map(([o]) => ['log', o])];
const run = (src, ctx) => vm.runInContext(src, ctx);
const physicalWrites = (b) => b.sheets.reduce((n, s) => n + s.writes, 0);

test('新しい形のシートから作った旧の名前の表は、旧の形のシートと同じ中身になる', () => {
  const legacy = loadGas({ root, books: legacyBooks() });
  const modern = loadGas({ root, books: modernBooks() });
  const names = run('Object.keys(schemaVirtualByName_())', modern);
  assert.ok(names.length >= 12);
  const read = (ctx, n) => JSON.stringify(run(`universeOpenCore_().getSheetByName(${JSON.stringify(n)}).getDataRange().getValues().map(function(r){return r.map(schemaCellKey_);})`, ctx));
  for (const n of names) assert.equal(read(modern, n), read(legacy, n), n);
});

test('読んでそのまま保存しても、新しい形のシートは1か所も書きかわらない', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run('(function(){var b=universeOpenCore_();Object.keys(schemaVirtualByName_()).forEach(function(n){var s=b.getSheetByName(n);s.load_();s.touch_();});universeFlushBooks_();})()', ctx);
  assert.equal(physicalWrites(books[fx.CORE_ID]), 0);
});

test('読むだけの操作は、旧の形と新しい形で同じ値を返す', () => {
  const steps = READ_SCENARIOS('U001', ids);
  const a = runScenario({ root, makeBooks: legacyBooks, steps, logicalNames, props });
  const b = runScenario({ root, makeBooks: modernBooks, steps, logicalNames, props });
  a.results.forEach((r, i) => assert.ok(r.ok, `${steps[i][0]}: ${r.error && r.error.message}`));
  assert.deepEqual(diffParity(a, b), []);
});

// 旧と新で、わざと違うところ（見た目にもサイトの動きにも出ない）
//  - 新しく登録するゲストの ID は、新しい形では M をつける（M914）
//  - CD に入っていない曲の表題曲の印は、旧は FALSE、新は空（どちらも「表題曲ではない」）
//  - 歌唱秒数の表に、値のない曲の空の行を作らない
function alignKnownDifferences(state) {
  const s = JSON.parse(JSON.stringify(state));
  const guestId = (v) => (typeof v === 'string' && /^9\d\d$/.test(v) ? 'M' + v : v);
  for (const name of ['03_Guests', 'CATALOG_Audit', 'IDRegistry']) s[name] = s[name].map((r) => r.map(guestId));
  const songs = s['06_Songs'], h = songs[0];
  const cd = h.indexOf('CDTitle'), title = h.indexOf('IsTitleTrack');
  s['06_Songs'] = songs.map((r, i) => (i && !r[cd] && r[title] === 'FALSE' ? Object.assign(r.slice(), { [title]: '' }) : r));
  const m = s['10_PerformanceMetrics'];
  s['10_PerformanceMetrics'] = m.filter((r, i) => i < 2 || r.slice(1).some((v) => v !== ''));
  s['10_PerformanceMetrics'] = s['10_PerformanceMetrics'].slice(0, 2).concat(s['10_PerformanceMetrics'].slice(2).sort((x, y) => String(x[0]).localeCompare(String(y[0]))));
  return s;
}

test('書き込む操作は、旧の形と新しい形で同じ結果になり、そのあと読んでも同じ', () => {
  const steps = [...WRITE_SCENARIOS('U001', ids), ...READ_SCENARIOS('U001', ids)];
  const a = runScenario({ root, makeBooks: legacyBooks, steps, logicalNames, props });
  const b = runScenario({ root, makeBooks: modernBooks, steps, logicalNames, props });
  a.results.forEach((r, i) => assert.ok(r.ok, `step ${i}: ${r.error && r.error.message}`));
  b.results.forEach((r, i) => assert.ok(r.ok, `step ${i}: ${r.error && r.error.message}`));
  // 旧の形では、書き直した行の ID が数として入る（列が文字の書式でないため）。新しい形は文字のまま。
  const guest = (x) => JSON.parse(JSON.stringify(x, (k, v) => {
    if (/ID$/.test(k) && typeof v === 'number') return String(v);
    if (k === 'IsTitleTrack' && v === false) return '';
    return v;
  }).replace(/\\"(\w*ID)\\":(\d+)/g, '\\"$1\\":\\"$2\\"').replace(/(\\?)"9(1[4-9])\1"/g, '$1"M9$2$1"'));
  a.results.forEach((r, i) => assert.deepEqual(guest(b.results[i]), guest(r), `step ${i}`));
  assert.deepEqual(alignKnownDifferences(b.state), alignKnownDifferences(a.state));
});

test('新しい形への書き込み：ID と日付は文字で入り、新しい CD は CD の ID をもらう', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books, props });
  const rel = ctx.__call('saveSongLyricsManagementRelease', { userId: 'U001', action: 'ADD', release: { cdTitle: 'Brand New CD', form: 'アルバム', releaseDate: '2026-12-24' } });
  assert.ok(rel.ok, rel.error && rel.error.message);
  const song = ctx.__call('saveNewSongLyricsManagement', { userId: 'U001', song: { title: 'New Song', artist: 'G1', releaseDate: '2026-12-24', form: 'アルバム', cdTitle: 'Brand New CD', partAnalysis: '6人' }, credits: { lyricists: 'X', composers: 'Y', choreographers: '' }, rawLyrics: '[ALL]\nみんな' });
  assert.ok(song.ok, song.error && song.error.message);
  const core = books[fx.CORE_ID];
  const cds = core.tab('07_CD').dump();
  const cd = cds.find((r) => r[1] === 'Brand New CD');
  assert.match(cd[0], /^CD\d{3}$/);
  assert.equal(cd[3], '2026-12-24');
  const songs = core.tab('06_曲').dump();
  const row = songs.find((r) => r[1] === 'New Song');
  assert.equal(typeof row[0], 'string');
  assert.equal(row[3], '2026-12-24');
  const track = core.tab('08_収録').dump().find((r) => r[0] === row[0]);
  assert.deepEqual([track[1], typeof track[0]], [cd[0], 'string']);
  const part = core.tab('10_歌唱パート').dump().find((r) => r[0] === row[0]);
  assert.ok(part.includes('全員'));
});

test('読んだあとにシートが変わっていたら、保存をやめる', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run("universeOpenCore_().getSheetByName('02_Members').getDataRange().getValues()", ctx);
  const people = books[fx.CORE_ID].tab('02_人');
  people.cells[1][1] = 'ほかの人が直した';
  const before = people.writes;
  const msg = run("(function(){var s=universeOpenCore_().getSheetByName('02_Members');s.getRange(2,s.getDataRange().getValues()[0].indexOf('DisplayName')+1).setValue('X');try{universeFlushBooks_();return '';}catch(e){return e.message;}})()", ctx);
  assert.match(msg, /保存をやめました/);
  assert.equal(people.writes, before);
  assert.equal(people.cells[1][1], 'ほかの人が直した');
});

// 2つの表（02_人 と 06_曲）を変える書き込みを用意する
const editTwoTables = "(function(){var m=universeOpenCore_().getSheetByName('02_Members');var mh=m.getDataRange().getValues()[0];m.getRange(2,mh.indexOf('DisplayName')+1).setValue('名前X');var s=universeOpenCore_().getSheetByName('06_Songs');var sh=s.getDataRange().getValues()[0];s.getRange(2,sh.indexOf('Title')+1).setValue('曲名X');})()";
const flushMessage = "(function(){try{universeFlushBooks_();return '';}catch(e){return e.message;}})()";
const snapshot = (sheet) => JSON.stringify(sheet.cells);

test('2つの表を書くとき、どちらかが手で変わっていたら、どちらも書かない', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editTwoTables, ctx);
  const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
  songs.cells[2][1] = 'ほかの人が直した';
  const pw = people.writes, sw = songs.writes;
  assert.match(run(flushMessage, ctx), /保存をやめました/);
  assert.equal(people.writes, pw);
  assert.equal(songs.writes, sw);
});

test('2つ目の表を書くのに失敗したら、1つ目の表を元に戻す', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editTwoTables, ctx);
  const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
  const before = { people: snapshot(people), songs: snapshot(songs) };
  // 2回目の書き込み（2つ目の表）だけ失敗させる。元に戻す書き込みは通す
  let calls = 0;
  for (const sheet of [people, songs]) {
    const real = sheet.getRange.bind(sheet);
    sheet.getRange = (...a) => {
      const range = real(...a);
      const set = range.setValues.bind(range);
      range.setValues = (v) => { calls++; if (calls === 2) throw new Error('書き込みの失敗（テスト）'); return set(v); };
      return range;
    };
  }
  const msg = run(flushMessage, ctx);
  assert.match(msg, /書き込みの失敗（テスト）/);
  assert.match(msg, /元に戻しました/);
  assert.ok(calls >= 3, '1つ目の表を書いて、元に戻す書き込みもした');
  assert.equal(snapshot(people), before.people);
  assert.equal(snapshot(songs), before.songs);
});

// failAt 回目（ふつうは2回目）の setValues で失敗させる。失敗の前に hook を呼ぶ（ほかの人が直したことにする）
const failSecondWrite = (sheets, hook, failAt = 2) => {
  let calls = 0;
  for (const sheet of sheets) {
    const real = sheet.getRange.bind(sheet);
    sheet.getRange = (...a) => {
      const range = real(...a);
      const set = range.setValues.bind(range);
      range.setValues = (v) => { calls++; if (calls === failAt) { if (hook) hook(); throw new Error('書き込みの失敗（テスト）'); } return set(v); };
      return range;
    };
  }
  return () => calls;
};

test('元に戻すとき、自分が書いたあとにほかで直された行は上書きしない', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editTwoTables, ctx);
  const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
  const original = people.cells.map((r) => r.slice());
  let edited = -1;
  failSecondWrite([people, songs], () => {
    // 自分が書いた行（名前X の行）を、ほかの人がさらに直した
    edited = people.cells.findIndex((r) => r.includes('名前X'));
    people.cells[edited] = people.cells[edited].map((v) => (v === '名前X' ? 'ほかの人の直し' : v));
  });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /元に戻せなかったところ/);
  assert.match(msg, /人ID=/);
  assert.ok(people.cells[edited].includes('ほかの人の直し'), 'ほかの人の直しは残る');
  people.cells.forEach((r, i) => { if (i !== edited) assert.deepEqual(r.slice(0, original[i].length), original[i]); });
});

test('元に戻すとき、自分が書いていない行は触らない（その間のほかの人の直しも残る）', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editTwoTables, ctx);
  const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
  const last = people.getLastRow() - 1;
  failSecondWrite([people, songs], () => { people.cells[last][1] = '別の行の直し'; });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /元に戻しました/);
  assert.equal(people.cells[last][1], '別の行の直し');
  assert.ok(!people.cells.some((r) => r.includes('名前X')), '自分が書いた分は戻っている');
});

test('行を足したあとに失敗したら、足した行を消して戻す', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  const core = books[fx.CORE_ID];
  const songs = core.tab('06_曲'), parts = core.tab('10_歌唱パート');
  const rowsBefore = songs.getLastRow();
  const partsBefore = JSON.stringify(parts.cells.slice(0, parts.getLastRow()));
  // 曲の表に1行足し（先に書かれる）、歌詞の表も変える（あとに書かれる。ここで失敗させる）
  run("(function(){var s=universeOpenCore_().getSheetByName('06_Songs');var h=s.getDataRange().getValues()[0];var row=s.getRange(2,1,1,h.length).getValues()[0].slice();row[h.indexOf('SongID')]='9999';row[h.indexOf('Title')]='足した曲';s.appendRow(row);var p=universeOpenCore_().getSheetByName('08_LyricsParts');var ph=p.getDataRange().getValues()[0];p.getRange(2,ph.indexOf('Lyrics')+1).setValue('歌詞X');})()", ctx);
  let songsWritten = false;
  failSecondWrite([songs, parts], () => { songsWritten = songs.cells.some((r) => r.includes('足した曲')); });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /書き込みの失敗（テスト）/);
  assert.match(msg, /元に戻しました/);
  assert.ok(songsWritten, '曲の表に行を足したあとで失敗した');
  assert.equal(songs.getLastRow(), rowsBefore);
  assert.equal(JSON.stringify(parts.cells.slice(0, parts.getLastRow())), partsBefore);
});

test('元に戻すのは ID で照合する：その間にほかの人が上に行を足した・消しても、取り違えない', () => {
  for (const change of ['insert', 'delete']) {
    const books = modernBooks();
    const ctx = loadGas({ root, books });
    run(editTwoTables, ctx);
    const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
    const width = people.cells[0].length;
    let other;
    failSecondWrite([people, songs], () => {
      if (change === 'insert') { other = ['P999', 'ほかの人が足した人', '', '', '', '']; people.cells.splice(1, 0, other.slice(0, width)); }
      else { other = people.cells[people.getLastRow() - 1]; people.cells.splice(people.getLastRow() - 1, 1); }
    });
    const msg = run(flushMessage, ctx);
    assert.match(msg, /元に戻しました/, change);
    const rows = people.cells.slice(1, people.getLastRow());
    assert.ok(!rows.some((r) => r.includes('名前X')), `${change}: 自分が書いた分は戻っている`);
    const ids = rows.map((r) => r[0]);
    assert.equal(new Set(ids).size, ids.length, `${change}: 行が重なっていない`);
    if (change === 'insert') assert.ok(ids.includes('P999'), 'ほかの人が足した行は残る');
    else assert.ok(!ids.includes(other[0]), 'ほかの人が消した行は消えたまま');
  }
});

test('自分が消した行は、失敗したら元の位置に戻す（表の途中まで書いて止まっても、ほかの人が足した行は残す）', () => {
  // failAt=2：曲の表を行をずらして書いたあと、余った行を消すところで失敗（同じ行が2つ並んだまま）
  // failAt=3：曲の表は書き終わり、歌詞の表で失敗。その間にほかの人が曲を1行足した
  for (const failAt of [2, 3]) {
    const books = modernBooks();
    const ctx = loadGas({ root, books });
    const core = books[fx.CORE_ID];
    const songs = core.tab('06_曲'), parts = core.tab('10_歌唱パート');
    const before = songs.cells.slice(1, songs.getLastRow()).map((r) => r.slice());
    run("(function(){var s=universeOpenCore_().getSheetByName('06_Songs');s.deleteRow(2);var p=universeOpenCore_().getSheetByName('08_LyricsParts');var ph=p.getDataRange().getValues()[0];p.getRange(2,ph.indexOf('Lyrics')+1).setValue('歌詞X');})()", ctx);
    failSecondWrite([songs, parts], failAt === 3 ? () => { songs.cells.push(['9998', 'ほかの人の曲', 'G1', '', '', '']); } : null, failAt);
    const msg = run(flushMessage, ctx);
    assert.match(msg, /元に戻しました/, `failAt=${failAt}: ${msg}`);
    const after = songs.cells.slice(1, songs.getLastRow()).filter((r) => r.some((v) => v !== '')).map((r) => r.slice(0, before[0].length));
    assert.deepEqual(after.slice(0, before.length), before, `failAt=${failAt}`);
    assert.equal(after.length, before.length + (failAt === 3 ? 1 : 0), `failAt=${failAt}: 欠けも重なりもない`);
    if (failAt === 3) assert.equal(after[after.length - 1][0], '9998');
  }
});

test('同じ ID で中身の違う行が並んで照合できないときは、そのまとまりを戻さずに知らせる', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editTwoTables, ctx);
  const people = books[fx.CORE_ID].tab('02_人'), songs = books[fx.CORE_ID].tab('06_曲');
  let snap;
  failSecondWrite([people, songs], () => {
    const r = people.cells[1].slice(); r[1] = 'ちがう名前'; people.cells.push(r);
    snap = JSON.stringify(people.cells);
  });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /02_人 の 人ID=.*ほかで直されていた/);
  assert.equal(JSON.stringify(people.cells), snap, '表には触っていない');
});

test('いろいろな組み合わせ（自分が変える・足す・消す × 失敗する場所 × その間のほかの人の足し・消し・直し）でも、欠けも重なりもなく戻す', () => {
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const ops = {
    edit: "var s=universeOpenCore_().getSheetByName('06_Songs');var h=s.getDataRange().getValues()[0];s.getRange(ROW,h.indexOf('Title')+1).setValue('曲名X');",
    append: "var s=universeOpenCore_().getSheetByName('06_Songs');var h=s.getDataRange().getValues()[0];var row=s.getRange(2,1,1,h.length).getValues()[0].slice();row[h.indexOf('SongID')]='9999';row[h.indexOf('Title')]='足した曲';s.appendRow(row);",
    delete: "var s=universeOpenCore_().getSheetByName('06_Songs');s.deleteRow(ROW);",
  };
  for (let round = 0; round < 60; round++) {
    const books = modernBooks();
    const ctx = loadGas({ root, books });
    const core = books[fx.CORE_ID];
    const songs = core.tab('06_曲'), parts = core.tab('10_歌唱パート');
    const width = songs.cells[0].length;
    const base = songs.cells.slice(1, songs.getLastRow()).map((r) => r.slice(0, width));
    const op = Object.keys(ops)[rand(3)], row = 2 + rand(base.length), failAt = 2 + rand(2);
    const mine = op === 'append' ? '9999' : base[row - 2][0];
    run(`(function(){${ops[op].replace('ROW', row)}var p=universeOpenCore_().getSheetByName('08_LyricsParts');var ph=p.getDataRange().getValues()[0];p.getRange(2,ph.indexOf('Lyrics')+1).setValue('歌詞X');})()`, ctx);
    // ほかの人の変更：自分が触っていない曲だけ
    const other = ['insert', 'remove', 'rename'][rand(3)];
    const others = base.filter((r) => r[0] !== mine);
    const target = others[rand(others.length)][0];
    const pos = 1 + rand(base.length);
    failSecondWrite([songs, parts], () => {
      const rows = songs.cells;
      if (other === 'insert') rows.splice(pos, 0, ['8888', 'ほかの人の曲', 'G1', '', '', ''].slice(0, width));
      else {
        const hits = rows.map((r, i) => (r[0] === target ? i : -1)).filter((i) => i >= 0);
        if (other === 'remove') for (const i of hits.reverse()) rows.splice(i, 1);
        else for (const i of hits) rows[i][1] = 'ほかの人の直し';
      }
    }, failAt);
    const msg = run(flushMessage, ctx);
    const label = `round ${round}: ${op} row=${row} failAt=${failAt} other=${other} ${target}: ${msg}`;
    const removedMoved = op === 'delete' && other === 'remove' &&
      base.findIndex(r => r[0] === target) > row - 2;
    if (removedMoved) assert.ok(msg.includes('曲ID=' + target), label);
    else assert.match(msg, /元に戻しました/, label);
    let want = base.map((r) => r.slice());
    if (other === 'insert') want.push(['8888', 'ほかの人の曲', 'G1', '', '', ''].slice(0, width));
    if (other === 'remove') want = want.filter((r) => r[0] !== target);
    if (other === 'rename') want.forEach((r) => { if (r[0] === target) r[1] = 'ほかの人の直し'; });
    const got = songs.cells.slice(1, songs.getLastRow()).filter((r) => r.some((v) => v !== '')).map((r) => r.slice(0, width));
    const ids = got.map((r) => r[0]);
    assert.equal(new Set(ids).size, ids.length, `重なり ${label}`);
    const sort = (rows) => rows.map((r) => JSON.stringify(r)).sort();
    assert.deepEqual(sort(got), sort(want), `欠け・残り ${label}`);
  }
});

// sheet だけを、n 回目の setValues で失敗させる（hook は失敗の直前に呼ぶ）
const failAtCall = (sheet, n, hook) => {
  let calls = 0;
  const real = sheet.getRange.bind(sheet);
  sheet.getRange = (...a) => {
    const range = real(...a);
    const set = range.setValues.bind(range);
    range.setValues = (v) => { calls++; if (calls === n) { if (hook) hook(); throw new Error('書き込みの失敗（テスト）'); } return set(v); };
    return range;
  };
};
const editThreeTitles = "(function(){var s=universeOpenCore_().getSheetByName('06_Songs');var h=s.getDataRange().getValues()[0];[2,4,6].forEach(function(r,i){s.getRange(r,h.indexOf('Title')+1).setValue('予定'+(i+1));});})()";
const titleOf = (songs, id) => songs.cells.find((r) => r[0] === id)[1];

test('未着手の行は戻さない：最初の書き込みで失敗し、ほかの人があとの行を偶然同じ予定の値にしても、その直しは残る', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editThreeTitles, ctx);   // 曲 1001・1005・2001 の曲名（離れた3行 → 3回に分けて書く）
  const songs = books[fx.CORE_ID].tab('06_曲');
  // 1回目（1001）で失敗。その直前に、ほかの人が 2001（未着手）を、こちらの予定と同じ値に直した
  failAtCall(songs, 1, () => { songs.cells.find((r) => r[0] === '2001')[1] = '予定3'; });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /書き込みの失敗（テスト）/);
  assert.equal(titleOf(songs, '2001'), '予定3', 'ほかの人の直しは残る');
  assert.equal(titleOf(songs, '1001'), 'Shining One');
  assert.equal(titleOf(songs, '1005'), "Don't Wake Me Up");
});

test('未着手の行は戻さない：途中の書き込みで失敗したら、書けた行だけを戻し、未着手の行のほかの人の直しは残す', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editThreeTitles, ctx);
  const songs = books[fx.CORE_ID].tab('06_曲');
  // 1回目（1001）は書けた。2回目（1005）で失敗。その直前に、ほかの人が 2001（未着手）を予定と同じ値に直した
  failAtCall(songs, 2, () => { songs.cells.find((r) => r[0] === '2001')[1] = '予定3'; });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /書き込みの失敗（テスト）/);
  assert.equal(titleOf(songs, '1001'), 'Shining One', '書けた行は戻る');
  assert.equal(titleOf(songs, '1005'), "Don't Wake Me Up");
  assert.equal(titleOf(songs, '2001'), '予定3', 'ほかの人の直しは残る');
});

test('書けたか分からない行は上書きせず、確かめるよう知らせる（書いている最中に失敗し、今の値が予定の値）', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  run(editThreeTitles, ctx);
  const songs = books[fx.CORE_ID].tab('06_曲');
  failAtCall(songs, 2, () => { songs.cells.find((r) => r[0] === '1005')[1] = '予定2'; });
  const msg = run(flushMessage, ctx);
  assert.match(msg, /06_曲 の 曲ID=1005（書けたか分からないので、そのままにしました/);
  assert.equal(titleOf(songs, '1005'), '予定2');
  assert.equal(titleOf(songs, '1001'), 'Shining One');
});

// 照合する列の値（歌唱者ID・名前・値）が変わる表：自分が直したあとに、ほかの人がその列をさらに直した
const keyEditCases = [
  { name: '10_歌唱パート', script: "var p=universeOpenCore_().getSheetByName('08_LyricsParts');var h=p.getDataRange().getValues()[0];var v=p.getDataRange().getValues();var r=v.findIndex(function(x){return String(x[0])==='1002';});p.getRange(r+1,h.indexOf('Singer')+1).setValue('M101');",
    find: (r) => r[0] === '1002', col: 2, old: 'M106', mine: 'M101', other: 'M102', group: '曲ID=1002' },
  { name: '09_クレジット', script: "var c=universeOpenCore_().getSheetByName('07_SongCredits');var h=c.getDataRange().getValues()[0];c.getRange(2,h.indexOf('Choreographers')+1).setValue('NEW');",
    find: (r) => r[0] === '1001' && r[1] === '振付', col: 2, old: 'NOPPO', mine: 'NEW', other: 'OTHER', group: '曲ID=1001' },
  { name: '05_プロフィール', script: "var p=universeOpenCore_().getSheetByName('05_Profiles');var h=p.getDataRange().getValues()[0];var v=p.getDataRange().getValues();var r=v.findIndex(function(x){return String(x[0])==='M102';});p.getRange(r+1,h.indexOf('P001')+1).setValue('名前X');",
    find: (r) => r[0] === 'M102' && r[1] === 'P001', col: 2, old: '久保舜斗', mine: '名前X', other: 'OTHER', group: '人ID=M102・項目ID=P001' },
];

for (const c of keyEditCases) {
  test(`${c.name}：途中で失敗したあと、ほかの人が照合する列を直していたら、元の行を足し直さず競合として知らせる`, () => {
    const books = modernBooks();
    const ctx = loadGas({ root, books });
    const core = books[fx.CORE_ID];
    const target = core.tab(c.name), songs = core.tab('06_曲');
    // 先に c.name を書き（書けた）、あとの 06_曲 で失敗させる
    run(`(function(){${c.script}var s=universeOpenCore_().getSheetByName('06_Songs');var h=s.getDataRange().getValues()[0];s.getRange(2,h.indexOf('Title')+1).setValue('曲名X');})()`, ctx);
    failAtCall(songs, 1, () => {
      const row = target.cells.find(c.find);
      assert.equal(row[c.col], c.mine, '自分の直しは書けている');
      row[c.col] = c.other;
    });
    const msg = run(flushMessage, ctx);
    assert.match(msg, new RegExp(`${c.name} の ${c.group}.*ほかで直されていた`));
    const rows = target.cells.filter(c.find);
    assert.equal(rows.length, 1, '元の行が足し直されていない');
    assert.equal(rows[0][c.col], c.other, 'ほかの人の直しは残る');
    assert.ok(!target.cells.some((r) => c.find(r) && r[c.col] === c.old), '元の値の行は復活しない');
  });

  test(`${c.name}：最初の書き込みで失敗したあと、ほかの人が照合する列を直していたら、そのままにして知らせる`, () => {
    const books = modernBooks();
    const ctx = loadGas({ root, books });
    const target = books[fx.CORE_ID].tab(c.name);
    run(`(function(){${c.script}})()`, ctx);
    failAtCall(target, 1, () => { target.cells.find(c.find)[c.col] = c.other; });
    const msg = run(flushMessage, ctx);
    assert.match(msg, new RegExp(`${c.name} の ${c.group}（書けたか分からない`));
    const rows = target.cells.filter(c.find);
    assert.equal(rows.length, 1);
    assert.equal(rows[0][c.col], c.other, 'ほかの人の直しは残る');
  });
}

test('途中でうまくいかなかった操作は、シートに何も残さない', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books, props });
  const res = ctx.__call('saveSongLyricsManagementInfo', { userId: 'U001', songId: '1001', song: { title: 'X', artist: 'G1', releaseDate: '2021-08-17', form: 'シングル', cdTitle: 'ない CD', isTitleTrack: true, partAnalysis: '6人' } });
  assert.equal(res.ok, false);
  assert.equal(physicalWrites(books[fx.CORE_ID]), 0);
  const again = ctx.__call('getLyricsSong', '1001');
  assert.ok(again.ok);
  assert.equal(again.data.song ? again.data.song.title || again.data.song.Title : 'Shining One', 'Shining One');
});

test('新しいタブがそろっていないときは、切り替えの途中として止まる', () => {
  const tabs = fx.newCoreTabs();
  delete tabs['11_歌唱秒数'];
  const ctx = loadGas({ root, books: { [fx.CORE_ID]: book(fx.CORE_ID, tabs), [fx.LOG_ID]: book(fx.LOG_ID, fx.newLogTabs()) } });
  const res = ctx.__call('getLyricsCatalog');
  assert.equal(res.ok, false);
  assert.match(res.error.message, /切り替えの途中/);
});

test('切り替える前の控えからは、新しい形のシートへ戻さない', () => {
  const books = { ...modernBooks(), OLD_CORE: book('OLD_CORE', fx.oldCoreTabs()), OLD_LOG: book('OLD_LOG', fx.oldLogTabs()) };
  const ctx = loadGas({ root, books });
  const msg = run("(function(){try{catalogMasterSnapshot_('OLD_CORE','OLD_LOG');return '';}catch(e){return e.message;}})()", ctx);
  assert.match(msg, /切り替える前のもの/);
});

test('Log の名前と値の読みかえ：旧の名前で書くと、新しい名前と言葉で入る', () => {
  const books = modernBooks();
  const ctx = loadGas({ root, books });
  const res = ctx.__call('registerSongLyricsGuest', { userId: 'U001', name: 'NEW GUEST' });
  assert.ok(res.ok, res.error && res.error.message);
  assert.equal(res.data.guestId, 'M914');
  const reg = books[fx.LOG_ID].tab('共通_ID発行').dump();
  const row = reg.find((r) => r.includes('M914'));
  assert.ok(row.includes('ゲスト') && row.includes('確定'), JSON.stringify(row));
  assert.ok(!row.includes('GUEST') && !row.includes('COMMITTED'));
  const people = books[fx.CORE_ID].tab('02_人').dump().find((r) => r[0] === 'M914');
  assert.equal(people[2], 'ゲスト');
});

for (const offset of [1, 2]) {
  test('曲削除の末尾消去失敗：移動' + (offset === 1 ? '元' : '先') + 'の編集を残し重複 ID を知らせる', () => {
    const books = modernBooks(), ctx = loadGas({root, books});
    const songs = books[fx.CORE_ID].tab('06_曲'), n = songs.getLastRow();
    const id = songs.cells[n - 1][0];
    run("universeOpenCore_().getSheetByName('06_Songs').deleteRow(2)", ctx);
    failAtCall(songs, 2, () => { songs.cells[n - offset][1] = 'manual'; });
    const msg = run(flushMessage, ctx);
    assert.ok(msg.includes('06_曲 の 曲ID=' + id));
    assert.doesNotMatch(msg, /元に戻しました/);
    const copies = songs.cells.filter(r => r[0] === id);
    assert.equal(copies.length, 2);
    assert.equal(copies.filter(r => r[1] === 'manual').length, 1);
  });
}
test('未着手の別グループに同一行が追加されても整理しない', () => {
  const books = modernBooks(), ctx = loadGas({root, books});
  const songs = books[fx.CORE_ID].tab('06_曲');
  run(editThreeTitles, ctx);
  const copy = songs.cells[5].slice();
  failAtCall(songs, 1, () => songs.cells.push(copy));
  run(flushMessage, ctx);
  assert.equal(songs.cells.filter(r => r[0] === copy[0]).length, 2);
  assert.equal(songs.writes, 0);
});
test('削除後に移動した曲が消えたときは勝手に追加せず欠落を知らせる', () => {
  const books = modernBooks(), ctx = loadGas({root, books});
  const songs = books[fx.CORE_ID].tab('06_曲'), id = songs.cells[2][0];
  run("universeOpenCore_().getSheetByName('06_Songs').deleteRow(2);universeOpenCore_().getSheetByName('08_LyricsParts').getRange(2,universeOpenCore_().getSheetByName('08_LyricsParts').getDataRange().getValues()[0].indexOf('Lyrics')+1).setValue('X')",ctx);
  const parts = books[fx.CORE_ID].tab('10_歌唱パート');
  failSecondWrite([songs,parts],()=>songs.cells.splice(1,1),3);
  const msg = run(flushMessage,ctx);
  assert.ok(msg.includes('曲ID=' + id), msg);
  assert.ok(!songs.cells.some(r=>r[0]===id));
});
