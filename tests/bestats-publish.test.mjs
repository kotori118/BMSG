import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDir, objectKey, compareWithCurrent, validateManifest, readCurrentManifest, verifyUploaded} from '../scripts/bestats/lib/publish.mjs';

const FILES = ['songs.json', 'tiny.json'];
const good = (over = {}) => ({version: '2026-12-19T22:00:00+09:00', generatedAt: '2026-12-19T22:00:00+09:00', dataEnd: '2026-12-19',
  files: {'songs.json': {rows: 100}, 'tiny.json': {rows: 4}}, ...over});
const ok = (m) => ({status: 'ok', manifest: m});
const fakeFetch = (status, text) => async () => ({status, ok: status >= 200 && status < 300, text: async () => text});

test('置き場所は a と b を交互に使う（前のしくみの manifest からは a）', () => {
  assert.equal(nextDir({dir: 'a'}), 'b');
  assert.equal(nextDir({dir: 'b'}), 'a');
  assert.equal(nextDir({version: 'old'}), 'a');
  assert.equal(nextDir(undefined), 'a');
  assert.equal(objectKey('a', 'songs.json'), 'a/songs.json');
  assert.equal(objectKey('', 'songs.json'), 'songs.json');
});

test('manifest の形：要る項目・件数・日付・置き場所がそろっていないものは通さない', () => {
  assert.deepEqual(validateManifest(good(), {files: FILES}), []);
  assert.deepEqual(validateManifest(good({dir: 'b'}), {files: FILES, requireDir: true}), []);
  assert.ok(validateManifest({}, {files: FILES}).length >= 4, '空の JSON');
  assert.ok(validateManifest([], {files: FILES}).length);
  assert.ok(validateManifest(null, {files: FILES}).length);
  assert.ok(validateManifest(good({dataEnd: '12/19'}), {files: FILES}).length);
  assert.ok(validateManifest(good({files: {'songs.json': {rows: 100}}}), {files: FILES}).length, 'ファイルが足りない');
  assert.ok(validateManifest(good({files: {'songs.json': {rows: '100'}, 'tiny.json': {rows: 4}}}), {files: FILES}).length, '件数が数でない');
  assert.ok(validateManifest(good({dir: 'c'}), {files: FILES}).length);
  assert.ok(validateManifest(good(), {files: FILES, requireDir: true}).length, '置く manifest に dir がない');
});

test('前回の manifest：無いと確かめられた（404）ときと、読めないときを分ける', async () => {
  assert.equal((await readCurrentManifest('u', {files: FILES, fetchImpl: fakeFetch(200, JSON.stringify(good()))})).status, 'ok');
  assert.equal((await readCurrentManifest('u', {files: FILES, fetchImpl: fakeFetch(404, '')})).status, 'missing');
  for (const [status, text] of [[500, ''], [403, ''], [200, 'not json'], [200, '{}'], [200, '[]'], [200, 'null']])
    assert.equal((await readCurrentManifest('u', {files: FILES, fetchImpl: fakeFetch(status, text)})).status, 'error', `${status} ${text}`);
  const down = async () => { throw new Error('network down'); };
  assert.equal((await readCurrentManifest('u', {files: FILES, fetchImpl: down})).status, 'error');
});

test('前回を確かめられないときは止める。最初の配信の例外は「無い」と確かめられたときだけ', () => {
  const next = good({dir: 'a'});
  assert.equal(compareWithCurrent({status: 'error', reason: 'x'}, next, {files: FILES, allowNoPrevious: true}).length, 1);
  assert.equal(compareWithCurrent({status: 'missing'}, next, {files: FILES}).length, 1);
  assert.deepEqual(compareWithCurrent({status: 'missing'}, next, {files: FILES, allowNoPrevious: true}), []);
});

test('件数が半分未満・dataEnd が戻る・今の置き場所への上書き・置く manifest の形がおかしい、は止める', () => {
  const prev = ok(good({dir: 'a'}));
  assert.deepEqual(compareWithCurrent(prev, good({dir: 'b', dataEnd: '2026-12-20', files: {'songs.json': {rows: 60}, 'tiny.json': {rows: 0}}}), {files: FILES}), []);
  assert.equal(compareWithCurrent(prev, good({dir: 'b', files: {'songs.json': {rows: 49}, 'tiny.json': {rows: 4}}}), {files: FILES}).length, 1);
  assert.equal(compareWithCurrent(prev, good({dir: 'b', dataEnd: '2026-12-18'}), {files: FILES}).length, 1);
  assert.equal(compareWithCurrent(prev, good({dir: 'a'}), {files: FILES}).length, 1);
  assert.ok(compareWithCurrent(prev, good(), {files: FILES}).length, 'dir のない manifest は置かない');
  // 前のしくみ（dir 無し）の manifest からは a へ
  assert.deepEqual(compareWithCurrent(ok(good()), good({dir: 'a'}), {files: FILES}), []);
});

test('置いた中身を読み直して、違えば切り替えない', async () => {
  assert.equal(await verifyUploaded('u', 'abc', {fetchImpl: fakeFetch(200, 'abc')}), '');
  assert.match(await verifyUploaded('u', 'abc', {fetchImpl: fakeFetch(200, 'abd')}), /違う/);
  assert.match(await verifyUploaded('u', 'abc', {fetchImpl: fakeFetch(503, '')}), /503/);
});
