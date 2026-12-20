#!/usr/bin/env node
/**
 * シートの旧の形と新しい形の点検（読むだけ。何も書かない・何も送らない）。
 * 本物のシートで、旧のタブ（切り替えのあとは「旧_」つき）と新しいタブを読み、次を比べて結果の数だけを出す（値そのものはログに出さない）。
 * 旧のタブを消したら、このスクリプトも消す。
 *   1. Universe Core：新しいタブから作った旧の名前の表（サイトと同じ読みかえ）と、旧のタブ
 *   2. Log：旧のタブと、名前と言葉を読みかえた新しいタブ（サービスアカウントが読めるときだけ）
 *   3. BE:STATS：旧のタブから作った配信データと、新しいタブから作った配信データ
 *
 *   GOOGLE_SERVICE_ACCOUNT_JSON=... node scripts/schema-check.mjs
 *   名前の前につく字：SCHEMA_CHECK_OLD_PREFIX（旧のタブ、ふだんは「旧_」）・SCHEMA_CHECK_PREFIX（新しいタブ、ふだんは無し）
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {SOURCES} from './bestats/config.mjs';
import {getAccessToken, readSheets, listSheetTitles} from './bestats/lib/sheets.mjs';
import {corePhysicalTabs, legacyTablesFromNew} from './bestats/lib/core-tables.mjs';
import {kirokuTabs, coreTabs, tabsToRead, sheetsFrom} from './bestats/lib/sources.mjs';
import {buildAll} from './bestats/lib/transform.mjs';

const PREFIX = process.env.SCHEMA_CHECK_PREFIX ?? '';
const OLD = process.env.SCHEMA_CHECK_OLD_PREFIX ?? '旧_';
const LOG_ID = '10vDKc_Q431iMDTTqB2A16i-Yp28oXSInoKiJXZtonRQ';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 新しいタブには入れていない人（数えない・比べない）
const LEFT_OUT = new Set(['M107']);

function layer() {
  const ctx = {Session: {getScriptTimeZone: () => 'Asia/Tokyo'}, Utilities: {formatDate: () => ''}, console};
  vm.createContext(ctx);
  for (const f of ['gas/pj/Config.gs', 'gas/pj/SchemaLayer.gs']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
  return ctx;
}

// 比べる前にそろえる：前後の空白、日付の書き方（2021/8/16 → 2021-08-16）、TRUE/FALSE、改行
const cell = (v) => {
  const s = String(v ?? '').replace(/\r\n/g, '\n').trim();
  const d = s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (d) return `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}`;
  if (/^(true|false)$/i.test(s)) return s.toUpperCase();
  return s;
};
const trimRows = (rows) => {
  const out = (rows || []).map((r) => { const x = r.map(cell); while (x.length && x[x.length - 1] === '') x.pop(); return x; });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
};
const leftOut = (r) => r.some((v) => LEFT_OUT.has(v));

// 値の形だけ（数字→9、英字→a、そのほかの字→*。記号はそのまま）。値そのものはログに出さない
const shape = (v) => (v === '' ? '（空）' : v.replace(/[0-9]/g, '9').replace(/[A-Za-z]/g, 'a').replace(/[^9a\s\-/:.,_+()#&'!?]/gu, '*').slice(0, 40));
// 値そのものを出してよい列（ID・印だけ）
const SHOW_VALUE = new Set(['GroupID', 'MemberID', 'GuestID', 'SongID', 'ImageID', 'IssuedID', 'Singer', 'IsTitleTrack', 'Rarity', 'IsProfileMain', 'Form', 'EntityType', 'Status', 'RecordStatus']);
// ゲストの ID は新しい形で M がつく（901 → M901）。同じ人としてそろえる
const keyNorm = (v) => String(v).replace(/^M(9\d\d)$/, '$1');

/** 2つの表を、ID（最初の列。重なるときは2つ目・3つ目の列も）でそろえて比べる。違う所の数と場所（ID と列の名前、値の形）を返す */
function compareTable(oldRows, newRows, headerRows = 1) {
  const a = trimRows(oldRows).filter((r, i) => i < headerRows || (r.length && !leftOut(r)));
  const b = trimRows(newRows).filter((r, i) => i < headerRows || r.length);
  const head = a[0] || [];
  const byCol = {}, where = [];
  let cells = 0;
  const note = (id, col, x, y) => {
    cells++; byCol[col] = (byCol[col] || 0) + 1;
    if (where.length < 10) where.push(`${id} ${col}: ${SHOW_VALUE.has(col) ? `${JSON.stringify(x)} → ${JSON.stringify(y)}` : `${shape(x)} → ${shape(y)}`}`);
  };
  for (let i = 0; i < headerRows; i++) {
    const x = a[i] || [], y = b[i] || [];
    for (let j = 0; j < Math.max(x.length, y.length); j++) if ((x[j] ?? '') !== (y[j] ?? '')) note('見出し', `列${j + 1}`, x[j] ?? '', y[j] ?? '');
  }
  const ra = a.slice(headerRows), rb = b.slice(headerRows);
  let k = 1;
  const keyOf = (r) => r.slice(0, k).map(keyNorm).join('|');
  while (k < 3 && new Set(ra.map(keyOf)).size < ra.length) k++;
  const unique = new Set(ra.map(keyOf)).size === ra.length && new Set(rb.map(keyOf)).size === rb.length;
  const mb = new Map(rb.map((r, i) => [unique ? keyOf(r) : String(i), r]));
  let onlyOld = 0, onlyOldBlank = 0, moved = 0;
  ra.forEach((x, i) => {
    const key = unique ? keyOf(x) : String(i);
    const y = mb.get(key);
    if (!y) { onlyOld++; if (x.slice(k).every((v) => v === '')) onlyOldBlank++; return; }
    if (unique && rb.indexOf(y) !== i) moved++;
    mb.delete(key);
    for (let j = 0; j < Math.max(x.length, y.length); j++) if ((x[j] ?? '') !== (y[j] ?? '')) note(x[0], head[j] || `列${j + 1}`, x[j] ?? '', y[j] ?? '');
  });
  const onlyNew = mb.size;
  return {rowsOld: ra.length, rowsNew: rb.length, cells, byCol, where, onlyOld, onlyOldBlank, onlyNew, moved: unique ? moved : null, keyCols: unique ? k : 0};
}

function report(title, results) {
  console.log(`\n== ${title}`);
  let bad = 0;
  for (const [name, r] of Object.entries(results)) {
    if (r.error) { console.log(`  ${name}: 読めない（${r.error}）`); continue; }
    const order = r.moved ? `、並びの違い ${r.moved} 行` : '';
    const rows = r.onlyOld || r.onlyNew ? `、旧だけの行 ${r.onlyOld}（うち中身が空 ${r.onlyOldBlank}）・新だけの行 ${r.onlyNew}` : '';
    if (!r.cells && !r.onlyOld && !r.onlyNew) { console.log(`  ${name}: 同じ（${r.rowsOld} 行${order}）`); continue; }
    bad++;
    console.log(`  ${name}: 値の違い ${r.cells} か所（旧 ${r.rowsOld} 行 / 新 ${r.rowsNew} 行${rows}${order}）${r.keyCols ? '' : '［行の順で比較］'} 列ごと ${Object.entries(r.byCol).map(([c, n]) => `${c}=${n}`).join(' ')}`);
    for (const w of r.where) console.log(`      ${w}`);
  }
  return bad;
}

async function checkCore(token) {
  const ctx = layer();
  const logical = vm.runInContext('Object.keys(schemaVirtualByName_())', ctx);
  const headerRows = Object.fromEntries(logical.map((n) => [n, vm.runInContext(`(UNIVERSE_VIRTUAL_TABLES_[schemaVirtualByName_()[${JSON.stringify(n)}]].headerRows||1)`, ctx)]));
  const titles = await listSheetTitles(token, SOURCES.songs.id);
  const newTabs = corePhysicalTabs(PREFIX);
  const missing = newTabs.filter((t) => !titles.includes(t));
  if (missing.length) throw new Error(`Core に新しいタブがありません: ${missing.join('、')}`);
  const [oldValues, newValues] = await Promise.all([
    readSheets(token, SOURCES.songs.id, logical.filter((n) => titles.includes(OLD + n)).map((n) => OLD + n)),
    readSheets(token, SOURCES.songs.id, newTabs),
  ]);
  const converted = legacyTablesFromNew(newValues, logical, PREFIX);
  const out = {};
  for (const n of logical) out[n] = oldValues[OLD + n] ? compareTable(oldValues[OLD + n], converted[n], headerRows[n]) : {error: '旧のタブが無い'};
  return report('Universe Core（旧のタブ ↔ 新しいタブを読みかえたもの）', out);
}

async function checkLog(token) {
  const ctx = layer();
  const tabs = vm.runInContext('JSON.parse(JSON.stringify(UNIVERSE_LOG_TABS_))', ctx);
  const maps = vm.runInContext('JSON.parse(JSON.stringify(UNIVERSE_LOG_VALUE_MAPS_))', ctx);
  let titles;
  try { titles = await listSheetTitles(token, LOG_ID); } catch (e) { console.log(`\n== Log\n  読めない（サービスアカウントに共有されていない？）: ${e.message.slice(0, 80)}`); return 0; }
  const pairs = Object.entries(tabs).filter(([o, [n]]) => titles.includes(OLD + o) && titles.includes(PREFIX + n));
  const oldValues = await readSheets(token, LOG_ID, pairs.map(([o]) => OLD + o));
  const newValues = await readSheets(token, LOG_ID, pairs.map(([, [n]]) => PREFIX + n));
  const out = {};
  for (const [o, [n, cols]] of pairs) {
    const rename = Object.fromEntries(Object.entries(cols).map(([a, b]) => [b, a]));
    const back = Object.fromEntries(Object.entries(maps[o] || {}).map(([col, m]) => [col, Object.fromEntries(Object.entries(m).map(([a, b]) => [b, a]))]));
    const rows = newValues[PREFIX + n] || [];
    const head = (rows[0] || []).map((h) => rename[String(h).trim()] || String(h).trim());
    const body = rows.slice(1).map((r) => r.map((v, j) => (back[head[j]] && back[head[j]][v] !== undefined ? back[head[j]][v] : v)));
    out[`${o} ↔ ${n}`] = compareTable(oldValues[OLD + o], [head, ...body]);
  }
  const absent = Object.entries(tabs).filter(([o, [n]]) => !(titles.includes(OLD + o) && titles.includes(PREFIX + n))).map(([o]) => o);
  if (absent.length) console.log(`\n(Log で片方しかないタブ: ${absent.join('、')})`);
  return report('Log（旧のタブ ↔ 名前と言葉を読みかえた新しいタブ）', out);
}

function diffJson(a, b, p = '', out = []) {
  if (out.length >= 8) return out;
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diffJson(a[k], b[k], `${p}.${k}`, out);
    return out;
  }
  out.push(`${p || '(全体)'}（${shape(String(a ?? ''))} → ${shape(String(b ?? ''))}）`);
  return out;
}

async function checkBestats(token) {
  const [kTitles, cTitles] = await Promise.all([listSheetTitles(token, SOURCES.kiroku.id), listSheetTitles(token, SOURCES.songs.id)]);
  // 旧の形：旧のタブ（「旧_」つきがあればそれ、無ければ同じ名前のまま使っているタブ）を、旧の名前で読む
  const buildOld = async () => {
    const physical = (titles, t) => (titles.includes(OLD + t) ? OLD + t : t);
    const kVirtual = [...new Set([...kTitles.filter((t) => t.startsWith(OLD)).map((t) => t.slice(OLD.length)), ...kTitles])];
    const kp = kirokuTabs([], ''), cp = coreTabs([]);
    const want = tabsToRead(kp, cp, kVirtual);
    const read = async (id, titles, names) => {
      const v = await readSheets(token, id, names.map((t) => physical(titles, t)));
      return Object.fromEntries(names.map((t) => [t, v[physical(titles, t)]]));
    };
    const [kiroku, core] = await Promise.all([read(SOURCES.kiroku.id, kTitles, want.kiroku), read(SOURCES.songs.id, cTitles, want.core)]);
    const s = sheetsFrom({kiroku, core, kirokuPlan: kp, corePlan: cp, prefix: ''});
    return {plan: `動画=${kp.video} 番組=${kp.matrix} 公演=${kp.shows} Core=${cp.format}`, warnings: s.warnings, result: buildAll(s.sheets, new Date('2026-01-01T00:00:00Z'))};
  };
  const buildNew = async () => {
    const kp = kirokuTabs(kTitles, PREFIX), cp = coreTabs(cTitles, PREFIX);
    const want = tabsToRead(kp, cp, kTitles);
    const [kiroku, core] = await Promise.all([readSheets(token, SOURCES.kiroku.id, want.kiroku), readSheets(token, SOURCES.songs.id, want.core)]);
    const s = sheetsFrom({kiroku, core, kirokuPlan: kp, corePlan: cp, prefix: PREFIX});
    return {plan: `動画=${kp.video} 番組=${kp.matrix} 公演=${kp.shows} Core=${cp.format}`, warnings: s.warnings, result: buildAll(s.sheets, new Date('2026-01-01T00:00:00Z'))};
  };
  const a = await buildOld(), b = await buildNew();
  console.log(`\n== BE:STATS の配信データ（旧: ${a.plan} ↔ 新: ${b.plan}）`);
  let bad = 0;
  for (const name of Object.keys(a.result.files)) {
    const d = diffJson(a.result.files[name], b.result.files[name]);
    const rows = `${a.result.manifest.files[name].rows} / ${b.result.manifest.files[name].rows} 件`;
    if (!d.length) console.log(`  ${name}: 同じ（${rows}）`);
    else { bad++; console.log(`  ${name}: 違う（${rows}） 場所 ${d.join(' , ')}`); }
  }
  const wa = new Set(a.result.warnings), wb = new Set(b.result.warnings);
  const onlyNew = [...b.warnings, ...[...wb].filter((w) => !wa.has(w))];
  if (onlyNew.length) console.log(`  新しい形だけの注意 ${onlyNew.length} 件`);
  return bad;
}

async function main() {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON がありません');
  const token = await getAccessToken(JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON));
  const bad = (await checkCore(token)) + (await checkLog(token)) + (await checkBestats(token));
  console.log(`\n点検おわり：違いのある表 ${bad} 個（読むだけで、何も書いていません）`);
}

main().catch((e) => { console.error(`失敗: ${e.message}`); process.exit(1); });
