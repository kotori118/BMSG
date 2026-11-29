// AWS Signature V4（R2 の S3 互換 API 用）。Node 標準の crypto だけで署名する。
import crypto from 'node:crypto';

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const sha256Hex = (data) => crypto.createHash('sha256').update(data).digest('hex');
const encodeSegment = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function signingKey(secret, dateStamp, region, service) {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, dateStamp), region), service), 'aws4_request');
}

/**
 * 署名つきのヘッダーを作る。
 * headers には host / x-amz-date / x-amz-content-sha256 など署名する物を全部入れる（小文字の名前）。
 */
export function signRequest({method, path, query = '', headers, payloadHash, accessKeyId, secretAccessKey, region, service, amzDate}) {
  const dateStamp = amzDate.slice(0, 8);
  const names = Object.keys(headers).map((k) => k.toLowerCase()).sort();
  const canonicalHeaders = names.map((n) => `${n}:${String(headers[Object.keys(headers).find((k) => k.toLowerCase() === n)]).trim()}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalPath = path.split('/').map((seg) => encodeSegment(decodeURIComponent(seg))).join('/');
  const canonicalRequest = [method, canonicalPath, query, canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signature = crypto.createHmac('sha256', signingKey(secretAccessKey, dateStamp, region, service)).update(stringToSign).digest('hex');
  return {
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    signature, signedHeaders, canonicalRequest, stringToSign,
  };
}

/** R2 に1つのファイルを置く（PUT）。body は文字列 */
export async function putObject({accountId, bucket, key, body, accessKeyId, secretAccessKey, contentType, cacheControl, fetchImpl = fetch, now = new Date()}) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const path = `/${bucket}/${key}`;
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const payloadHash = sha256Hex(body);
  const headers = {host, 'content-type': contentType, 'cache-control': cacheControl, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate};
  const {authorization} = signRequest({method: 'PUT', path, headers, payloadHash, accessKeyId, secretAccessKey, region: 'auto', service: 's3', amzDate});
  const res = await fetchImpl(`https://${host}${path}`, {method: 'PUT', headers: {...headers, authorization}, body});
  if (!res.ok) throw new Error(`R2 への書き込みに失敗: ${key} ${res.status} ${(await res.text()).slice(0, 200)}`);
}
