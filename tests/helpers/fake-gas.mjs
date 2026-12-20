// テスト・点検用：Apps Script のスプレッドシートなどを、メモリの中で動く代わりのもので置きかえる。
// シートに書いたときの「数字に見える文字は数字になる」「TRUE は真偽になる」も、書式なしテキスト（@）でなければまねる。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const blank = (v) => v === '' || v === null || v === undefined;

function pad(n, w = 2) { return String(n).padStart(w, '0'); }
export function formatDate(d, _tz, fmt) {
  const map = { yyyy: d.getFullYear(), MM: pad(d.getMonth() + 1), dd: pad(d.getDate()), HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()) };
  return fmt.replace(/yyyy|MM|dd|HH|mm|ss/g, (k) => String(map[k])).replace(/'T'/g, 'T');
}

function parseLikeSheets(v) {
  if (typeof v !== 'string') return v;
  const s = v.trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^(TRUE|FALSE)$/i.test(s)) return s.toUpperCase() === 'TRUE';
  return v;
}
function display(v) {
  if (blank(v)) return '';
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  if (Object.prototype.toString.call(v) === '[object Date]') return formatDate(v, '', 'yyyy-MM-dd');
  return String(v);
}

export class FakeSheet {
  constructor(book, name, values) {
    this.book = book; this.name = name;
    this.cells = (values || []).map((r) => r.slice());
    this.text = new Set(); // "r,c" の書式なしテキスト
    this.writes = 0;
  }
  getName() { return this.name; }
  getSheetName() { return this.name; }
  getParent() { return this.book; }
  width() { return this.cells.reduce((m, r) => Math.max(m, r.length), 0); }
  getLastRow() { let n = this.cells.length; while (n > 0 && this.cells[n - 1].every(blank)) n--; return n; }
  getLastColumn() {
    let last = 0;
    for (const r of this.cells) for (let c = r.length; c > last; c--) if (!blank(r[c - 1])) { last = c; break; }
    return last;
  }
  getMaxRows() { return Math.max(this.cells.length, 1000); }
  getMaxColumns() { return Math.max(this.width(), 26); }
  ensure(row, col) {
    while (this.cells.length < row) this.cells.push([]);
    for (let r = 0; r < row; r++) while (this.cells[r].length < col) this.cells[r].push('');
  }
  getRange(row, col, nr = 1, nc = 1) {
    if (typeof row === 'string') throw new Error('A1 notation is not supported in the fake');
    if (!(row >= 1 && col >= 1 && nr >= 1 && nc >= 1)) throw new Error(`bad range ${row},${col},${nr},${nc}`);
    return new FakeRange(this, row, col, nr, nc);
  }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(values) { const at = this.getLastRow() + 1; this.getRange(at, 1, 1, values.length).setValues([values]); return this; }
  insertRowsAfter(after, n = 1) { this.cells.splice(after, 0, ...Array.from({ length: n }, () => [])); return this; }
  insertRowAfter(after) { return this.insertRowsAfter(after, 1); }
  deleteRows(row, n = 1) { this.cells.splice(row - 1, n); this.writes++; return this; }
  deleteRow(row) { return this.deleteRows(row, 1); }
  insertColumnsAfter(col, n = 1) { for (const r of this.cells) r.splice(col, 0, ...new Array(n).fill('')); return this; }
  insertColumnAfter(col) { return this.insertColumnsAfter(col, 1); }
  deleteColumn(col) { for (const r of this.cells) r.splice(col - 1, 1); return this; }
  getFilter() { return null; }
  setFrozenRows() { return this; }
  getFrozenRows() { return 1; }
  getRowHeight() { return 21; }
  setRowHeight() { return this; }
  getColumnWidth() { return 100; }
  setColumnWidth() { return this; }
  getSheetId() { return this.name; }
  // テストで見る用：見出し＋中身（空の末尾は除く）
  dump() { return this.cells.slice(0, this.getLastRow()).map((r) => r.slice(0, Math.max(1, this.getLastColumn()))); }
}

class FakeRange {
  constructor(sheet, row, col, nr, nc) { Object.assign(this, { sheet, row, col, nr, nc }); }
  getRow() { return this.row; }
  getColumn() { return this.col; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  getLastRow() { return this.row + this.nr - 1; }
  getLastColumn() { return this.col + this.nc - 1; }
  read(fn) {
    const out = [];
    for (let r = 0; r < this.nr; r++) {
      const src = this.sheet.cells[this.row - 1 + r] || [];
      const line = [];
      for (let c = 0; c < this.nc; c++) { const v = src[this.col - 1 + c]; line.push(fn(blank(v) ? '' : v)); }
      out.push(line);
    }
    return out;
  }
  getValues() { const D = this.sheet.book.DateCtor || Date; return this.read((v) => (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]' ? new D(v.getTime()) : v)); }
  getDisplayValues() { return this.read(display); }
  getValue() { return this.getValues()[0][0]; }
  getDisplayValue() { return this.getDisplayValues()[0][0]; }
  getFormulas() { return this.read(() => ''); }
  getFormula() { return ''; }
  setValues(values) {
    if (values.length !== this.nr || values.some((r) => r.length !== this.nc)) throw new Error('setValues size mismatch');
    this.sheet.ensure(this.row + this.nr - 1, this.col + this.nc - 1);
    for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) {
      const rr = this.row - 1 + r, cc = this.col - 1 + c;
      const v = values[r][c];
      const isDate = Object.prototype.toString.call(v) === '[object Date]';
      this.sheet.cells[rr][cc] = this.sheet.text.has(`${rr},${cc}`) ? (blank(v) ? '' : (isDate ? v : String(v))) : parseLikeSheets(v);
    }
    this.sheet.writes++;
    return this;
  }
  setValue(v) { return this.setValues(Array.from({ length: this.nr }, () => new Array(this.nc).fill(v))); }
  clearContent() { return this.setValue(''); }
  clear() { return this.setValue(''); }
  setNumberFormat(f) {
    for (let r = 0; r < this.nr; r++) for (let c = 0; c < this.nc; c++) {
      const key = `${this.row - 1 + r},${this.col - 1 + c}`;
      if (f === '@') this.sheet.text.add(key); else this.sheet.text.delete(key);
    }
    return this;
  }
  copyTo() { return this; }
  createFilter() { return null; }
  getA1Notation() { return `R${this.row}C${this.col}`; }
}

export class FakeSpreadsheet {
  constructor(id, tabs) {
    this.id = id; this.sheets = [];
    for (const [name, values] of Object.entries(tabs || {})) this.sheets.push(new FakeSheet(this, name, values));
  }
  getId() { return this.id; }
  getName() { return this.id; }
  getUrl() { return 'https://example.invalid/' + this.id; }
  getSheetByName(name) { return this.sheets.find((s) => s.name === name) || null; }
  getSheets() { return this.sheets.slice(); }
  insertSheet(name) { if (this.getSheetByName(name)) throw new Error('exists ' + name); const s = new FakeSheet(this, name, []); this.sheets.push(s); return s; }
  tab(name) { const s = this.getSheetByName(name); if (!s) throw new Error('no tab ' + name); return s; }
}

class MemoryCache {
  constructor() { this.m = new Map(); }
  get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  put(k, v) { this.m.set(k, String(v)); }
  getAll(keys) { const o = {}; keys.forEach((k) => { if (this.m.has(k)) o[k] = this.m.get(k); }); return o; }
  putAll(o) { Object.keys(o).forEach((k) => this.m.set(k, String(o[k]))); }
  remove(k) { this.m.delete(k); }
  removeAll(keys) { keys.forEach((k) => this.m.delete(k)); }
}

class MemoryProps {
  constructor(init) { this.m = new Map(Object.entries(init || {})); }
  getProperty(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setProperty(k, v) { this.m.set(k, String(v)); return this; }
  deleteProperty(k) { this.m.delete(k); return this; }
  getProperties() { return Object.fromEntries(this.m); }
}

const emptyIterator = () => ({ hasNext: () => false, next: () => { throw new Error('empty'); } });

// gas/ の全部の .gs を1つの場所に読み込む。books は {スプレッドシートID: FakeSpreadsheet}
export function loadGas({ root, books, prefix = '', writeFreeze = false, props = {}, now = null } = {}) {
  let uuid = 0;
  const cache = new MemoryCache();
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    SpreadsheetApp: {
      openById(id) { if (!books[id]) throw new Error('no spreadsheet ' + id); return books[id]; },
      flush() {},
      CopyPasteType: { PASTE_FORMAT: 'format', PASTE_DATA_VALIDATION: 'validation' },
    },
    Utilities: {
      formatDate,
      getUuid: () => `uuid-${++uuid}`,
      sleep() {},
      base64Decode: (s) => Array.from(Buffer.from(String(s), 'base64')),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      newBlob: (bytes, type, name) => ({ getBytes: () => bytes, getContentType: () => type, getName: () => name, setName() { return this; } }),
    },
    Session: { getScriptTimeZone: () => 'Asia/Tokyo', getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => '' }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {}, hasLock: () => true }) },
    CacheService: { getScriptCache: () => cache },
    PropertiesService: { getScriptProperties: () => new MemoryProps(props) },
    DriveApp: {
      getFolderById: (id) => ({ getId: () => id, getFiles: emptyIterator, searchFiles: emptyIterator, getFoldersByName: emptyIterator, createFile(blob) { return { getId: () => 'file-' + (++uuid), setTrashed() {}, getName: () => blob.getName && blob.getName() }; } }),
      getFileById: (id) => ({ getId: () => id, getName: () => id, setTrashed() {}, isTrashed: () => false, getMimeType: () => 'image/jpeg' }),
      searchFiles: emptyIterator,
    },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ nearMinute: () => ({ inTimezone: () => ({ create() {} }) }) }) }) }) }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' }) },
    HtmlService: {},
    Logger: { log() {} },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) { return { text, setMimeType() { return this; } }; },
    },
  };
  vm.createContext(ctx);
  // now を渡したら、読み込んだコードの「いま」をその時刻に止め、くじも決まった並びにする（2回動かして比べるとき、ずれないように）
  if (now != null) {
    vm.runInContext(`(function (n) {
      const Real = Date;
      function Fixed(...a) { if (!new.target) return new Real(n).toString(); return a.length ? new Real(...a) : new Real(n); }
      Fixed.prototype = Real.prototype; Fixed.now = () => n; Fixed.UTC = Real.UTC; Fixed.parse = Real.parse;
      Date = Fixed;
      // くじ（Math.random）も毎回同じ並びにする
      let seed = 12345;
      Math.random = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    })(${Number(now)})`, ctx);
  }
  // 日付は、読み込んだコードの側の Date で返す（instanceof Date が効くように）
  const DateCtor = vm.runInContext('Date', ctx);
  Object.values(books).forEach((b) => { b.DateCtor = DateCtor; });
  const files = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p); else if (d.name.endsWith('.gs')) files.push(p);
  });
  walk(path.join(root, 'gas'));
  files.sort();
  for (const f of files) {
    let src = fs.readFileSync(f, 'utf8').replace(/WRITE_FREEZE: (true|false)/, `WRITE_FREEZE: ${writeFreeze}`);
    if (f.endsWith('SchemaLayer.gs')) src = src.replace("var UNIVERSE_TAB_PREFIX_ = '';", `var UNIVERSE_TAB_PREFIX_ = ${JSON.stringify(prefix)};`);
    vm.runInContext(src, ctx, { filename: path.relative(root, f) });
  }
  // 1回の実行ごとに本を開き直す（Apps Script は要求ごとに新しく始まる）
  ctx.__newExecution = () => vm.runInContext('Object.keys(universeBooks_).forEach(function(k){delete universeBooks_[k];}); universeRequestContext_.read = false;', ctx);
  ctx.__call = (action, ...args) => {
    ctx.__newExecution();
    const res = vm.runInContext('universeApiHandle_', ctx)('POST', { postData: { contents: JSON.stringify({ action, args }) } });
    return JSON.parse(JSON.stringify(res));
  };
  return ctx;
}
