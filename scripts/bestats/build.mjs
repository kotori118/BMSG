#!/usr/bin/env node
/**
 * BE:STATS のデータ配信：正本のスプレッドシートを読み、JSON と manifest.json を作って R2 に置く。
 *
 *   node scripts/bestats/build.mjs --dry-run      … 作るだけ（bestats-out/ に書く。何も送らない）
 *   node scripts/bestats/build.mjs --upload       … 作って R2 に置く（GitHub Actions はこれ）
 *
 * 必要な環境変数（GitHub の Secrets）：
 *   GOOGLE_SERVICE_ACCOUNT_JSON  サービスアカウントの鍵（JSON の中身そのまま）
 *   R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY  （--upload のときだけ）
 * 失敗したら何も上書きしない。データは a・b の2つの置き場所を交互に使い、今の manifest が指していないほうに全部置いてから、
 * 最後に manifest.json を置きかえて切り替える（途中で止まっても、画面は前回のそろったデータを読む。lib/publish.mjs）。
 * 置いたファイルは読み直して確かめてから切り替える。前回の manifest.json がつながらない・形がおかしいときは置かない。
 * R2 に無いと確かめられたとき（HTTP 404）だけ、最初の1回として BESTATS_ALLOW_NO_PREVIOUS=1 で通す。
 */
import fs from 'node:fs';
import path from 'node:path';
import {SOURCES, BUCKET, PUBLIC_URL, FILES, PHRASE_TRIAL} from './config.mjs';
import {getAccessToken, readSheets, listSheetTitles} from './lib/sheets.mjs';
import {coreTabs, tabsToRead, sheetsFrom} from './lib/sources.mjs';
import {putObject} from './lib/sigv4.mjs';
import {buildAll, checkBuild} from './lib/transform.mjs';
import {nextDir, objectKey, compareWithCurrent, readCurrentManifest, verifyUploaded} from './lib/publish.mjs';

const args = new Set(process.argv.slice(2));
const upload = args.has('--upload');
const outDir = path.resolve(process.env.BESTATS_OUT_DIR || 'bestats-out');

function need(name) {
  const v = process.env[name];
  if (!v) throw new Error(`環境変数 ${name} がありません（GitHub の Secrets に入れてください）`);
  return v;
}

// BF_記録は今の形だけを読む。Core は形（旧・新しい形）を見てから読む。BESTATS_NEW_PREFIX=新_ のときは、Core の切り替え前の新しいタブで作る
async function readAll(token) {
  const prefix = process.env.BESTATS_NEW_PREFIX || '';
  const [kTitles, cTitles] = await Promise.all([listSheetTitles(token, SOURCES.kiroku.id), listSheetTitles(token, SOURCES.songs.id)]);
  const corePlan = coreTabs(cTitles, prefix);
  const want = tabsToRead(corePlan, kTitles);
  const [kiroku, core] = await Promise.all([readSheets(token, SOURCES.kiroku.id, want.kiroku), readSheets(token, SOURCES.songs.id, want.core)]);
  console.log(`読んだ形: BF_記録 ${want.kiroku.length} タブ / Core=${corePlan.format}${prefix ? `（${prefix}）` : ''}`);
  return sheetsFrom({kiroku, core, corePlan, prefix});
}

async function main() {
  const serviceAccount = JSON.parse(need('GOOGLE_SERVICE_ACCOUNT_JSON'));
  const token = await getAccessToken(serviceAccount);
  const {sheets, warnings, problems: sheetProblems} = await readAll(token);
  if (sheetProblems.length) throw new Error(`シートの形が合わないので配信しません: ${sheetProblems.join(' / ')}`);
  const result = buildAll(sheets);
  for (const w of [...warnings, ...result.warnings]) console.warn(`注意: ${w}`);

  const problems = checkBuild(result);
  if (problems.length) throw new Error(`配信しません: ${problems.join(' / ')}`);

  fs.mkdirSync(outDir, {recursive: true});
  const bodies = {};
  for (const name of FILES) bodies[name] = JSON.stringify(result.files[name]) + '\n';
  bodies['manifest.json'] = JSON.stringify(result.manifest, null, 2) + '\n';
  for (const [name, body] of Object.entries(bodies)) fs.writeFileSync(path.join(outDir, name), body);
  console.log(`作りました（${outDir}）。データの最終日 ${result.manifest.dataEnd}`);
  for (const [name, info] of Object.entries(result.manifest.files)) console.log(`  ${name}: ${info.rows} 件, ${Buffer.byteLength(bodies[name])} バイト`);

  // 歌割りの言葉ごとの回数（歌詞の本文は出さない。言葉を見直すとき用）
  console.log('言葉の回数（入った行・曲。「試し」は配信に入れていない言葉）:');
  for (const [word, st] of Object.entries(result.wordStats || {})) console.log(`  ${word}: ${st.lines} 行, ${st.songs} 曲${PHRASE_TRIAL.includes(word) ? '（試し）' : ''}`);

  if (!upload) { console.log('--upload が無いので、R2 には送っていません。'); return; }

  const publicUrl = process.env.R2_PUBLIC_URL || PUBLIC_URL;
  const current = await readCurrentManifest(`${publicUrl}/manifest.json`, {files: FILES});
  console.log(`前回の manifest.json: ${current.status === 'ok' ? `置き場所 ${current.manifest.dir || '（一番上）'}・最終日 ${current.manifest.dataEnd}` : current.status === 'missing' ? 'R2 に無い' : current.reason}`);
  // 今の manifest が指していないほうの置き場所にデータを全部置き、読み直して確かめてから、最後に manifest で切り替える
  const dir = nextDir(current.manifest);
  const manifest = {...result.manifest, dir};
  const guard = compareWithCurrent(current, manifest, {allowNoPrevious: process.env.BESTATS_ALLOW_NO_PREVIOUS === '1', files: FILES});
  if (guard.length) throw new Error(`上書きしません（今のデータはそのまま）: ${guard.join(' / ')}`);

  const common = {accountId: need('R2_ACCOUNT_ID'), bucket: BUCKET, accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY'),
    contentType: 'application/json; charset=utf-8', cacheControl: 'public, max-age=300'};
  for (const name of FILES) {
    const key = objectKey(dir, name);
    await putObject({...common, key, body: bodies[name]});
    const bad = await verifyUploaded(`${publicUrl}/${key}`, bodies[name]);
    if (bad) throw new Error(`${key} を${bad}ので、切り替えません（画面は前回のデータのまま）`);
    console.log(`置いて確かめました: ${key}`);
  }
  const manifestBody = JSON.stringify(manifest, null, 2) + '\n';
  await putObject({...common, key: 'manifest.json', body: manifestBody, cacheControl: 'no-cache'});
  const bad = await verifyUploaded(`${publicUrl}/manifest.json`, manifestBody);
  if (bad) throw new Error(`manifest.json を${bad}（置き場所 ${dir} のデータはそろっています。もう一度動かしてください）`);
  console.log(`置いて確かめました: manifest.json（置き場所 ${dir} に切り替え）`);
  console.log('完了');
}

main().catch((error) => { console.error(`失敗: ${error.message}`); process.exit(1); });
