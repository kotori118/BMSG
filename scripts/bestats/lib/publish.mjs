// 配信の安全のしくみ（R2 に置く前の確かめと、置き場所の切り替え）。
//
// 置き場所は2つ（a・b）を交互に使う：今の manifest が指していないほうにデータを全部置き、
// 最後に manifest を置きかえて切り替える。途中で止まっても、画面は前の manifest が指す、そろった前回のデータを読む。

/** 次に置く場所。今の manifest が a を指していれば b、それ以外（b・無し）は a */
export const nextDir = (current) => (current && current.dir === 'a' ? 'b' : 'a');

/** R2 の中の置き場所（dir が空なら一番上＝前のしくみ） */
export const objectKey = (dir, name) => (dir ? `${dir}/${name}` : name);

/**
 * 今 R2 にある manifest（current）と、これから置く manifest を比べて、おかしなところを返す。
 * current が読めないとき（null）は、確かめられないので止める。最初の1回だけ allowNoPrevious で通す。
 */
export function compareWithCurrent(current, manifest, {allowNoPrevious = false} = {}) {
  if (!current) return allowNoPrevious ? [] : ['前回の manifest.json を読めないので、件数を比べられません（最初の配信だけ BESTATS_ALLOW_NO_PREVIOUS=1 で通す）'];
  const problems = [];
  for (const [name, info] of Object.entries(current.files || {})) {
    const now = manifest.files[name]?.rows ?? 0;
    if (info.rows >= 10 && now < info.rows * 0.5) problems.push(`${name}: 前回 ${info.rows} 件 → 今回 ${now} 件（半分未満）`);
  }
  if (current.dataEnd && manifest.dataEnd && manifest.dataEnd < current.dataEnd) problems.push(`dataEnd が戻っている: ${current.dataEnd} → ${manifest.dataEnd}`);
  return problems;
}
