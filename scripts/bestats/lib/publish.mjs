// 配信の安全のしくみ（R2 に置く前の確かめと、置き場所の切り替え）。
//
// 置き場所は2つ（a・b）を交互に使う：今の manifest が指していないほうにデータを全部置き、
// 置いた中身を読み直して確かめてから、最後に manifest を置きかえて切り替える。
// 途中で止まっても、画面は前の manifest が指す、そろった前回のデータを読む。
//
// 前回の manifest は、次のどれかとして扱う：
//   ok      … 読めて、形も正しい（これと比べる）
//   missing … R2 に無いと確かめられた（HTTP 404）。最初の配信だけ、allowNoPrevious で通す
//   error   … つながらない・404 以外の HTTP・JSON でない・形がおかしい。いつでも止める（今のデータを守る）
import crypto from 'node:crypto';

export const DIRS = ['a', 'b'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

/** 次に置く場所。今の manifest が a を指していれば b、それ以外（b・無し）は a */
export const nextDir = (current) => (current && current.dir === 'a' ? 'b' : 'a');

/** R2 の中の置き場所（dir が空なら一番上＝前のしくみ） */
export const objectKey = (dir, name) => (dir ? `${dir}/${name}` : name);

export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

/**
 * manifest の形を確かめる。おかしなところを返す（空なら OK）
 * files：あるべきファイルの名前。requireDir：dir（a／b）が要るか（これから置く manifest は要る。前のしくみの manifest には無い）
 */
export function validateManifest(m, {files, requireDir = false} = {}) {
  const problems = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['manifest が JSON のオブジェクトでない'];
  if (typeof m.version !== 'string' || !ISO.test(m.version)) problems.push('version がない・形がおかしい');
  if (typeof m.generatedAt !== 'string' || !ISO.test(m.generatedAt)) problems.push('generatedAt がない・形がおかしい');
  if (typeof m.dataEnd !== 'string' || !DATE.test(m.dataEnd)) problems.push('dataEnd がない・形がおかしい');
  if ('dir' in m ? !DIRS.includes(m.dir) : requireDir) problems.push(`dir が a・b でない: ${JSON.stringify(m.dir)}`);
  if (!m.files || typeof m.files !== 'object' || Array.isArray(m.files)) problems.push('files がない');
  else for (const name of files || []) {
    const info = m.files[name];
    if (!info || !Number.isInteger(info.rows) || info.rows < 0) problems.push(`files の ${name} がない・件数がおかしい`);
  }
  return problems;
}

/** 今 R2 にある manifest を読む（fetchImpl はテスト用） */
export async function readCurrentManifest(url, {files, fetchImpl = fetch} = {}) {
  let res;
  try { res = await fetchImpl(`${url}?t=${Date.now()}`, {cache: 'no-store'}); }
  catch (error) { return {status: 'error', reason: `つながらない: ${error.message}`}; }
  if (res.status === 404) return {status: 'missing'};
  if (!res.ok) return {status: 'error', reason: `HTTP ${res.status}`};
  let manifest;
  try { manifest = JSON.parse(await res.text()); }
  catch { return {status: 'error', reason: 'JSON として読めない'}; }
  const problems = validateManifest(manifest, {files});
  if (problems.length) return {status: 'error', reason: `形がおかしい（${problems.join('、')}）`};
  return {status: 'ok', manifest};
}

/**
 * 今 R2 にある manifest（readCurrentManifest の結果）と、これから置く manifest を比べて、止める理由を返す（空なら置いてよい）
 */
export function compareWithCurrent(current, manifest, {allowNoPrevious = false, files} = {}) {
  const own = validateManifest(manifest, {files, requireDir: true});
  if (own.length) return own.map((p) => `これから置く manifest: ${p}`);
  if (current.status === 'error') return [`前回の manifest.json を確かめられないので置きません（${current.reason}）`];
  if (current.status === 'missing') return allowNoPrevious ? [] : ['前回の manifest.json が R2 にありません（最初の配信だけ allow_no_previous で通す）'];
  const prev = current.manifest;
  const problems = [];
  for (const [name, info] of Object.entries(prev.files || {})) {
    const now = manifest.files[name]?.rows ?? 0;
    if (info.rows >= 10 && now < info.rows * 0.5) problems.push(`${name}: 前回 ${info.rows} 件 → 今回 ${now} 件（半分未満）`);
  }
  if (manifest.dataEnd < prev.dataEnd) problems.push(`dataEnd が戻っている: ${prev.dataEnd} → ${manifest.dataEnd}`);
  if (manifest.dir === prev.dir) problems.push(`今の置き場所（${prev.dir}）に上書きしようとしている`);
  return problems;
}

/** 置いた中身を読み直し、置いたとおりか確かめる（違えば理由を返す） */
export async function verifyUploaded(url, body, {fetchImpl = fetch} = {}) {
  let res;
  try { res = await fetchImpl(`${url}?check=${Date.now()}`, {cache: 'no-store'}); }
  catch (error) { return `読み直せない: ${error.message}`; }
  if (!res.ok) return `読み直せない: HTTP ${res.status}`;
  const text = await res.text();
  return sha256(text) === sha256(body) ? '' : '置いた中身と違う';
}
