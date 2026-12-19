/** 12_Releases：BE:FIRST のリリース（CDTitle・Form・ReleaseDate）。
 * 曲（06_Songs）とは CDTitle の名前でつながる。名前を変えると曲の CDTitle もそろえる。
 */
const BU_RELEASE_HEADERS_ = Object.freeze(['CDTitle','Form','ReleaseDate']);
const BU_RELEASE_FORMS_ = Object.freeze(['シングル','アルバム','デジタルリリース']);

function releaseKey_(value) { const text = clean_(value); return (typeof text.normalize === 'function' ? text.normalize('NFKC') : text).toLowerCase(); }
function releaseTable_(ss) { return catalogTable_(ss, UNIVERSE_CONFIG.SHEETS.RELEASES, BU_RELEASE_HEADERS_); }
function releaseRows_(t) { return t.rows.filter(function(r){ return clean_(r.values[t.map.CDTitle]); }); }
function releaseFind_(t, title) {
  const key = releaseKey_(title);
  return key ? releaseRows_(t).filter(function(r){ return releaseKey_(r.values[t.map.CDTitle]) === key; }) : [];
}
function releaseNormalize_(input) {
  input = input || {};
  const cdTitle = catalogRequiredString_(input.cdTitle, 'CDタイトル', 150);
  const form = clean_(input.form);
  if (BU_RELEASE_FORMS_.indexOf(form) < 0) throw new Error('形態を選んでください。');
  if (!clean_(input.releaseDate)) throw new Error('発売日を入力してください。');
  return { cdTitle:cdTitle, form:form, releaseDate:normalizeDateForSheet_(input.releaseDate) };
}
function releaseRecord_(release) { return { CDTitle:release.cdTitle, Form:release.form, ReleaseDate:release.releaseDate }; }

/** 管理画面の一覧用。曲の数は CDTitle が同じ曲を数える。 */
function listBeFirstReleasesForUniverse_() {
  const ss = openCoreSpreadsheet_(), t = releaseTable_(ss);
  const songs = catalogTable_(ss, UNIVERSE_CONFIG.SHEETS.SONGS, ['CDTitle']), counts = Object.create(null);
  songs.rows.forEach(function(r){ const key = releaseKey_(r.values[songs.map.CDTitle]); if (key) counts[key] = (counts[key] || 0) + 1; });
  return releaseRows_(t).map(function(r){
    const raw = r.values[t.map.ReleaseDate], date = raw instanceof Date && !isNaN(raw.getTime()) ? raw : null;
    const title = clean_(r.values[t.map.CDTitle]);
    return { cdTitle:title, form:clean_(r.values[t.map.Form]),
      releaseDate:date ? Utilities.formatDate(date, 'Asia/Tokyo', 'yyyy-MM-dd') : clean_(raw),
      songCount:counts[releaseKey_(title)] || 0, revision:catalogRowRevision_(t, r) };
  }).sort(function(a, b){ return String(a.releaseDate).localeCompare(String(b.releaseDate)) || a.cdTitle.localeCompare(b.cdTitle, 'ja'); });
}

/** ロックの中で呼ぶ。行を足し、取り消し用の情報を返す。 */
function releaseAppendInLock_(ss, release) {
  const t = releaseTable_(ss);
  if (releaseFind_(t, release.cdTitle).length) throw new Error('「' + release.cdTitle + '」はすでにあります。');
  const values = new Array(t.header.length).fill('');
  values[t.map.CDTitle] = release.cdTitle; values[t.map.Form] = release.form; values[t.map.ReleaseDate] = release.releaseDate;
  const rowNumber = appendStyledRow_(t.sheet, values);
  SpreadsheetApp.flush();
  assertUniverseServiceRow_(t.sheet, rowNumber, values, [t.map.CDTitle, t.map.Form, t.map.ReleaseDate], 'リリース');
  return { sheet:t.sheet, rowNumber:rowNumber, width:values.length };
}
function releaseUndoAppend_(added) {
  if (!added) return;
  try { added.sheet.getRange(added.rowNumber, 1, 1, added.width).clearContent(); SpreadsheetApp.flush(); } catch (e) {}
}

/** 曲の保存と一緒に新しいリリースを足す。曲の CDタイトル・形態・リリース日はリリースに合わせる。 */
function releaseForNewSong_(payload, song) {
  if (!payload || !payload.newRelease) return null;
  const release = releaseNormalize_(payload.newRelease);
  song.cdTitle = release.cdTitle; song.form = release.form; song.releaseDateValue = release.releaseDate;
  return release;
}

function maintainBeFirstReleaseForUniverse(payload) {
  payload = payload || {};
  const actor = catalogRequireUser_(payload), action = String(payload.action || '');
  return withSharedWriterLock_('リリース管理', function() {
    const ss = openCoreSpreadsheet_(), t = releaseTable_(ss);
    if (action === 'ADD') {
      const release = releaseNormalize_(payload.release);
      releaseAppendInLock_(ss, release);
      catalogAudit_('RELEASE', release.cdTitle, 'CREATE', null, releaseRecord_(release), actor);
      return { ok:true, cdTitle:release.cdTitle };
    }
    const found = releaseFind_(t, payload.cdTitle);
    if (found.length !== 1) throw new Error('リリースを特定できません。再読み込みしてください。');
    const row = found[0], before = catalogRec_(t, row), oldTitle = clean_(row.values[t.map.CDTitle]);
    catalogExpectRevision_(t, row, payload.expectedRevision);
    const songs = catalogTable_(ss, UNIVERSE_CONFIG.SHEETS.SONGS, ['SongID','CDTitle','Form','ReleaseDate']);
    const linked = songs.rows.filter(function(r){ return releaseKey_(r.values[songs.map.CDTitle]) === releaseKey_(oldTitle); });
    if (action === 'DELETE') {
      if (linked.length) throw new Error('このCDの曲が' + linked.length + '曲あります。曲のCDタイトルを先に変えてください。');
      pfMgmtBackupGate_();
      return catalogCommitCells_(catalogClearRowCells_(t, row), 'RELEASE', oldTitle, 'DELETE', before, null, actor);
    }
    if (action !== 'EDIT') throw new Error('この操作には対応していません。');
    const next = releaseNormalize_(payload.release);
    if (releaseFind_(t, next.cdTitle).some(function(r){ return r.rowNumber !== row.rowNumber; })) throw new Error('「' + next.cdTitle + '」はすでにあります。');
    const edits = catalogEditCells_(t, row, { CDTitle:next.cdTitle, Form:next.form, ReleaseDate:next.releaseDate });
    // 曲側は、リリースと同じ値だったところだけ合わせる（先行配信などで日付が違う曲はそのまま）
    const oldForm = clean_(row.values[t.map.Form]), oldDate = row.values[t.map.ReleaseDate];
    linked.forEach(function(r){
      const change = { CDTitle:next.cdTitle };
      if (clean_(r.values[songs.map.Form]) === oldForm) change.Form = next.form;
      if (sameUniverseServiceValue_(r.values[songs.map.ReleaseDate], oldDate)) change.ReleaseDate = next.releaseDate;
      edits.push.apply(edits, catalogEditCells_(songs, r, change));
    });
    const result = catalogCommitCells_(edits, 'RELEASE', oldTitle, 'EDIT', before, Object.assign(releaseRecord_(next), { songs:linked.length }), actor);
    return Object.assign({}, result, { cdTitle:next.cdTitle, songs:linked.length });
  });
}
