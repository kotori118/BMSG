/** SETTINGS > 管理 > 楽曲・歌詞 > CDの一覧（12_Releases）
 * CDタイトル・形態・発売日を1行ずつ持つ。06_Songs の CDTitle はこの一覧の CDタイトルから選ぶ。
 * CDタイトルを変えたときは、同じロックの中で 06_Songs の CDTitle も同じ名前に直す。
 */
const BU_RELEASE_FORMS_ = Object.freeze(['シングル','アルバム','デジタルリリース']);
const BU_RELEASE_COLUMNS_ = Object.freeze(['CDTitle','Form','ReleaseDate']);

function universeReleaseTable_(ss) {
  const sheet = requireSheet_(ss, UNIVERSE_CONFIG.SHEETS.RELEASES);
  const table = readTable_(sheet);
  requireColumns_(table, BU_RELEASE_COLUMNS_);
  return table;
}

function universeReleaseRowsByTitle_(table, title) {
  return table.rows.filter(function(r){ return clean_(r.values[table.map.CDTitle]) === title; });
}

function normalizeUniverseRelease_(input) {
  input = input || {};
  const cdTitle = clean_(input.cdTitle), form = clean_(input.form), releaseDate = clean_(input.releaseDate);
  if (!cdTitle) throw new Error('CDタイトルを入力してください。');
  if (cdTitle.length > 150) throw new Error('CDタイトルが長すぎます。');
  if (BU_RELEASE_FORMS_.indexOf(form) < 0) throw new Error('形態を選んでください。');
  return { cdTitle:cdTitle, form:form, releaseDate:releaseDate, releaseDateValue: releaseDate ? normalizeDateForSheet_(releaseDate) : '' };
}

/** 曲の保存のとき：CDタイトルが入っていれば、CDの一覧にあることを確かめる */
function universeServiceRequireRelease_(ss, cdTitle) {
  cdTitle = clean_(cdTitle);
  if (!cdTitle) return;
  if (!ss.getSheetByName(UNIVERSE_CONFIG.SHEETS.RELEASES)) return;
  const table = universeReleaseTable_(ss);
  if (!universeReleaseRowsByTitle_(table, cdTitle).length) {
    throw new Error('CDタイトル「' + cdTitle + '」はCDの一覧にありません。先に「CDの一覧」で登録してください。');
  }
}

/** CDを追加する（originalTitle が空）か、直す（originalTitle に今のCDタイトル） */
function saveReleaseForUniverse(payload) {
  payload = payload || {};
  requireUniverseServiceUser_(payload.userId);
  const release = normalizeUniverseRelease_(payload.release);
  const originalTitle = clean_(payload.originalTitle);
  return withSharedWriterLock_('CDの一覧の保存', function() {
    const ss = openCoreSpreadsheet_();
    const table = universeReleaseTable_(ss);
    const sheet = table.sheet;
    const sameName = universeReleaseRowsByTitle_(table, release.cdTitle);
    let rowNumber = 0, before = null;
    if (originalTitle) {
      const target = universeReleaseRowsByTitle_(table, originalTitle);
      if (target.length !== 1) throw new Error('CDの一覧で「' + originalTitle + '」を1行に確認できません。');
      if (sameName.some(function(r){ return r.rowNumber !== target[0].rowNumber; })) throw new Error('「' + release.cdTitle + '」はもうCDの一覧にあります。');
      rowNumber = target[0].rowNumber;
      before = sheet.getRange(rowNumber, 1, 1, table.header.length).getValues()[0];
    } else if (sameName.length) {
      throw new Error('「' + release.cdTitle + '」はもうCDの一覧にあります。');
    }
    const after = before ? before.slice() : new Array(table.header.length).fill('');
    after[table.map.CDTitle] = release.cdTitle;
    after[table.map.Form] = release.form;
    after[table.map.ReleaseDate] = release.releaseDateValue;

    // CDタイトルを変えるときは、そのCDに入っている曲の CDTitle も直す
    const renamed = [];
    let songsSheet = null, cdColumn = 0;
    if (originalTitle && originalTitle !== release.cdTitle) {
      songsSheet = requireSheet_(ss, UNIVERSE_CONFIG.SHEETS.SONGS);
      const songs = readTable_(songsSheet);
      requireColumns_(songs, ['SongID','CDTitle']);
      cdColumn = songs.map.CDTitle + 1;
      songs.rows.forEach(function(r){
        if (clean_(r.values[songs.map.CDTitle]) === originalTitle) renamed.push({ rowNumber:r.rowNumber, songId:id_(r.values[songs.map.SongID]), before:r.values[songs.map.CDTitle] });
      });
    }

    let appended = false;
    const written = [];
    try {
      if (rowNumber) sheet.getRange(rowNumber, 1, 1, after.length).setValues([after]);
      else { rowNumber = appendStyledRow_(sheet, after); appended = true; }
      renamed.forEach(function(item){ songsSheet.getRange(item.rowNumber, cdColumn).setValue(release.cdTitle); written.push(item); });
      SpreadsheetApp.flush();
      assertUniverseServiceRow_(sheet, rowNumber, after, [table.map.CDTitle, table.map.Form, table.map.ReleaseDate], 'CDの一覧');
      renamed.forEach(function(item){
        if (!sameUniverseServiceValue_(songsSheet.getRange(item.rowNumber, cdColumn).getValue(), release.cdTitle)) throw new Error('06_Songs の CDタイトルの保存後照合に失敗しました（SongID ' + item.songId + '）。');
      });
      return { ok:true, cdTitle:release.cdTitle, renamedSongs:renamed.length };
    } catch (error) {
      const rollbackErrors = [];
      written.forEach(function(item){
        try { songsSheet.getRange(item.rowNumber, cdColumn).setValue(item.before); } catch (e) { rollbackErrors.push(e.message); }
      });
      try {
        if (appended && rowNumber && rowNumber <= sheet.getLastRow()) sheet.deleteRow(rowNumber);
        else if (before) sheet.getRange(rowNumber, 1, 1, before.length).setValues([before]);
      } catch (e) { rollbackErrors.push(e.message); }
      SpreadsheetApp.flush();
      throw universeServiceRollbackError_(error, rollbackErrors);
    }
  });
}

/** CDを一覧から消す。曲が1曲でもそのCDを使っていたら消さない */
function deleteReleaseForUniverse(payload) {
  payload = payload || {};
  requireUniverseServiceUser_(payload.userId);
  const cdTitle = clean_(payload.cdTitle);
  if (!cdTitle) throw new Error('消すCDを選んでください。');
  return withSharedWriterLock_('CDの一覧から削除', function() {
    const ss = openCoreSpreadsheet_();
    const table = universeReleaseTable_(ss);
    const target = universeReleaseRowsByTitle_(table, cdTitle);
    if (target.length !== 1) throw new Error('CDの一覧で「' + cdTitle + '」を1行に確認できません。');
    const songs = readTable_(requireSheet_(ss, UNIVERSE_CONFIG.SHEETS.SONGS));
    requireColumns_(songs, ['CDTitle']);
    const used = songs.rows.filter(function(r){ return clean_(r.values[songs.map.CDTitle]) === cdTitle; }).length;
    if (used) throw new Error('「' + cdTitle + '」には曲が' + used + '曲入っているので消せません。先に曲のCDタイトルを変えてください。');
    table.sheet.deleteRow(target[0].rowNumber);
    SpreadsheetApp.flush();
    if (universeReleaseRowsByTitle_(universeReleaseTable_(ss), cdTitle).length) throw new Error('CDの一覧からの削除を確認できませんでした。');
    return { ok:true, cdTitle:cdTitle };
  });
}
