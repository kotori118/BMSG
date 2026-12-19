// Universe Core の新しい形のタブ（01_アーティスト〜12_画像）を、BE:STATS が前から読む旧の名前の表
// （06_Songs・02_Members・07_SongCredits・08_LyricsParts・10_PerformanceMetrics・12_Releases）にする。
// 読みかえはサイトと同じもの（gas/pj/SchemaLayer.gs の forward）をそのまま使う。読むだけで、書き込みはしない。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const pad2 = (n) => String(n).padStart(2, '0');
const isDate = (v) => Object.prototype.toString.call(v) === '[object Date]';
// 出す値はシートの表示の文字にそろえる（日付は YYYY-MM-DD）
const display = (v) => (isDate(v) ? `${v.getFullYear()}-${pad2(v.getMonth() + 1)}-${pad2(v.getDate())}` : v === true ? 'TRUE' : v === false ? 'FALSE' : v == null ? '' : String(v));

function loadLayer() {
  const ctx = {
    Session: {getScriptTimeZone: () => 'Asia/Tokyo'},
    Utilities: {formatDate: (d) => display(d)},
    console,
  };
  vm.createContext(ctx);
  for (const f of ['gas/pj/Config.gs', 'gas/pj/SchemaLayer.gs']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, {filename: f});
  return ctx;
}

// シートの値（2次元配列）を、SchemaLayer が読む形（getSheetByName / getRange().getValues()）に見せる
function bookFrom(values) {
  const sheet = (name, rows) => ({
    getName: () => name,
    getLastRow: () => { let n = rows.length; while (n > 0 && (rows[n - 1] || []).every((v) => v === '' || v == null)) n--; return n; },
    getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
    getRange: (r, c, nr, nc) => ({getValues: () => Array.from({length: nr}, (_, i) => Array.from({length: nc}, (_, j) => { const v = (rows[r - 1 + i] || [])[c - 1 + j]; return v == null ? '' : v; }))}),
  });
  const sheets = Object.entries(values).map(([n, rows]) => sheet(n, rows || []));
  return {getSheetByName: (n) => sheets.find((s) => s.getName() === n) || null, getSheets: () => sheets.slice(), getId: () => 'core', getName: () => 'core', getUrl: () => ''};
}

/** 新しい形で読むタブの名前（prefix は切り替え前に試すときの「新_」） */
export function corePhysicalTabs(prefix = '') {
  const ctx = loadLayer();
  return vm.runInContext('schemaCorePhysicalNames_()', ctx).map((n) => prefix + n);
}

/**
 * values: {タブ名: 2次元配列}（corePhysicalTabs(prefix) のタブ）。names: 欲しい旧の名前の表。
 * 返り値 {旧の名前: 2次元配列（文字）}
 */
export function legacyTablesFromNew(values, names, prefix = '') {
  const ctx = loadLayer();
  if (prefix) vm.runInContext(`UNIVERSE_TAB_PREFIX_ = ${JSON.stringify(prefix)};`, ctx);
  ctx.__real = bookFrom(values);
  const out = {};
  for (const name of names) {
    const rows = vm.runInContext(`(function(){var s=new UniverseCoreBook(__real).getSheetByName(${JSON.stringify(name)});if(!s)throw new Error('読みかえの表がありません: '+${JSON.stringify(name)});return s.getDataRange().getValues();})()`, ctx);
    out[name] = rows.map((r) => r.map(display));
  }
  return out;
}
