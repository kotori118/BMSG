// Google スプレッドシートを、サービスアカウントで読む（読み取り専用）。Node 標準の機能だけ。
import crypto from 'node:crypto';

const b64url = (data) => Buffer.from(data).toString('base64url');

/** サービスアカウントの鍵（JSON）から、読み取り専用のアクセストークンを得る */
export async function getAccessToken(serviceAccount, fetchImpl = fetch, nowSeconds = Math.floor(Date.now() / 1000)) {
  const tokenUri = serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';
  const header = b64url(JSON.stringify({alg: 'RS256', typ: 'JWT'}));
  const claim = b64url(JSON.stringify({
    iss: serviceAccount.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: tokenUri, iat: nowSeconds, exp: nowSeconds + 3600,
  }));
  const signature = crypto.createSign('RSA-SHA256').update(`${header}.${claim}`).sign(serviceAccount.private_key, 'base64url');
  const res = await fetchImpl(tokenUri, {
    method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${signature}`}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error(`Google の認証に失敗: ${res.status} ${json.error_description || json.error || ''}`);
  return json.access_token;
}

/** 1つのスプレッドシートから、シートごとの値（2次元配列）をまとめて読む。返り値 {シート名: 値} */
export async function readSheets(token, spreadsheetId, sheetNames, fetchImpl = fetch) {
  const query = sheetNames.map((n) => `ranges=${encodeURIComponent(`'${n}'`)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${query}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;
  const res = await fetchImpl(url, {headers: {authorization: `Bearer ${token}`}});
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const hint = res.status === 403 || res.status === 404 ? '（サービスアカウントに「閲覧者」で共有されていますか？）' : '';
    throw new Error(`シートを読めませんでした: ${spreadsheetId} ${res.status} ${json.error?.message || ''}${hint}`);
  }
  const out = {};
  (json.valueRanges || []).forEach((vr, i) => { out[sheetNames[i]] = vr.values || []; });
  return out;
}

/** スプレッドシートにあるタブの名前 */
export async function listSheetTitles(token, spreadsheetId, fetchImpl = fetch) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`;
  const res = await fetchImpl(url, {headers: {authorization: `Bearer ${token}`}});
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`シートの一覧を読めませんでした: ${spreadsheetId} ${res.status} ${json.error?.message || ''}`);
  return (json.sheets || []).map((s) => s.properties.title);
}
