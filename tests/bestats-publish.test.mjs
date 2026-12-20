import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDir, objectKey, compareWithCurrent} from '../scripts/bestats/lib/publish.mjs';

test('置き場所は a と b を交互に使う（前のしくみの manifest からは a）', () => {
  assert.equal(nextDir({dir: 'a'}), 'b');
  assert.equal(nextDir({dir: 'b'}), 'a');
  assert.equal(nextDir({version: 'old'}), 'a');
  assert.equal(nextDir(null), 'a');
  assert.equal(objectKey('a', 'songs.json'), 'a/songs.json');
  assert.equal(objectKey('', 'songs.json'), 'songs.json');
});

test('前回の manifest を読めないときは止める（許可したときだけ通す）', () => {
  const manifest = {files: {'songs.json': {rows: 100}}};
  assert.equal(compareWithCurrent(null, manifest).length, 1);
  assert.deepEqual(compareWithCurrent(null, manifest, {allowNoPrevious: true}), []);
});

test('件数が半分未満に減ったときと、dataEnd が戻ったときは止める', () => {
  const current = {dataEnd: '2026-12-19', files: {'songs.json': {rows: 100}, 'tiny.json': {rows: 4}}};
  assert.deepEqual(compareWithCurrent(current, {dataEnd: '2026-12-20', files: {'songs.json': {rows: 60}, 'tiny.json': {rows: 0}}}), []);
  assert.equal(compareWithCurrent(current, {dataEnd: '2026-12-20', files: {'songs.json': {rows: 49}}}).length, 1);
  assert.equal(compareWithCurrent(current, {dataEnd: '2026-12-18', files: {'songs.json': {rows: 100}}}).length, 1);
});
