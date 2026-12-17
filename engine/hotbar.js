// engine/hotbar.js
// 快捷列和道具輪盤（2026-12-13 家長定）：純邏輯，不碰畫面、不含小孩名字。
//   快捷列 10 格，鍵盤 1～9、0（數字鍵盤也可以）；按數字拿出那一格的道具，同一個數字再按一次收起來。
//   飛盤、銀飛盤、金飛盤共用一格（存成第一種飛盤的代號）：拿著飛盤再按一次，依序換成下一種「有的」飛盤，換到最後一種再按就收起來。
//   預設排法寫在 config/toys.json 的 hotbar.defaults；小孩在「裝備」裡把道具放進格子。排法只記在這台裝置（和「拿在手上」一樣，不上傳）。
//   道具輪盤：按住 E（平板按快捷列最後的「全部」）列出全部有的道具，選一個拿出來。

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** 鍵盤代碼 → 第幾格（0～9）；不是數字鍵回傳 -1 */
export function keyToSlot(code) {
  const m = /^(?:Digit|Numpad)([0-9])$/.exec(String(code || ''));
  if (!m) return -1;
  const n = Number(m[1]);
  return n === 0 ? 9 : n - 1;
}
/** 第幾格（0～9）顯示的數字 */
export const slotLabel = (i) => String((i + 1) % 10);

/** 飛盤類（type 'frisbee'）的代號，照 config 的順序 */
export function frisbeeCodes(items = []) {
  return items.filter((i) => i && i.type === 'frisbee').map((i) => i.code);
}
/** 存在格子裡的代號：飛盤類都存成第一種飛盤；不認識的回傳 '' */
export function slotCode(code, items = []) {
  const c = String(code || '');
  if (!c || !items.some((i) => i.code === c)) return '';
  const fr = frisbeeCodes(items);
  return fr.includes(c) ? fr[0] : c;
}

/** config/toys.json 的 hotbar → { size, defaults } */
export function hotbarRules(raw = {}, items = []) {
  const r = isObj(raw) ? raw : {};
  const size = 10;
  const defaults = normalizeBar(Array.isArray(r.defaults) ? r.defaults : [], items, size);
  return { size, defaults };
}

/** 整理成 size 格：不認識的變空的、飛盤類合成一格、重複的只留第一個 */
export function normalizeBar(list, items = [], size = 10) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < size; i++) {
    const c = slotCode(Array.isArray(list) ? list[i] : '', items);
    if (c && !seen.has(c)) { seen.add(c); out.push(c); } else out.push('');
  }
  return out;
}

/** 讀這台裝置存的排法（JSON 字串或陣列）；沒存過或壞掉就用預設 */
export function loadBar(saved, rules, items = []) {
  let list = saved;
  if (typeof saved === 'string') { try { list = JSON.parse(saved); } catch { list = null; } }
  if (!Array.isArray(list)) return rules.defaults.slice();
  return normalizeBar(list, items, rules.size);
}

/** 這個道具在第幾格（飛盤類找飛盤那一格）；沒有回傳 -1 */
export function slotOf(bar, code, items = []) {
  const c = slotCode(code, items);
  return c ? bar.indexOf(c) : -1;
}

/**
 * 在「裝備」裡把道具放進第 idx 格：原本在別格的搬過來；已經在這一格就拿掉（再按一次取消）。
 * 回傳新的排法（不改原本的陣列）
 */
export function assignSlot(bar, idx, code, items = []) {
  const c = slotCode(code, items);
  const next = bar.slice();
  if (!c || idx < 0 || idx >= next.length) return next;
  if (next[idx] === c) { next[idx] = ''; return next; }
  const old = next.indexOf(c);
  if (old >= 0) next[old] = '';
  next[idx] = c;
  return next;
}

/**
 * 按下某一格：回傳要做什麼
 *   { act: 'use', code }      拿出來（手上原本的自動收起來）
 *   { act: 'putAway' }        收起來
 *   { act: 'none', why }      why = 'empty'（空的格子）或 'notOwned'（還沒有這個道具）
 *   { act: 'ride', code }     腳下的道具（type 'board'，滑板，2026-12-13）：踩上去（手上拿的不動）
 *   { act: 'getOff' }         腳下的道具：已經踩著，下來
 *   { act: 'dive', code }     潛水衣（type 'dive'，2026-12-17）：下水
 *   { act: 'surface' }        潛水衣：已經在水裡，上岸
 */
export function pressSlot(code, { held = '', owned = [], items = [], riding = false, diving = false } = {}) {
  const c = slotCode(code, items);
  if (!c) return { act: 'none', why: 'empty' };
  if (items.some((i) => i.code === c && i.type === 'dive')) {
    if (!owned.includes(c)) return { act: 'none', why: 'notOwned' };
    return diving ? { act: 'surface' } : { act: 'dive', code: c };
  }
  if (diving) return { act: 'none', why: 'diving' }; // 潛水時不能用其他道具
  if (items.some((i) => i.code === c && i.type === 'board')) {
    if (!owned.includes(c)) return { act: 'none', why: 'notOwned' };
    return riding ? { act: 'getOff' } : { act: 'ride', code: c };
  }
  const fr = frisbeeCodes(items);
  if (fr.includes(c)) {
    const mine = fr.filter((x) => owned.includes(x));
    if (!mine.length) return { act: 'none', why: 'notOwned' };
    const at = mine.indexOf(held);
    if (at < 0) return { act: 'use', code: mine[0] };
    return at + 1 < mine.length ? { act: 'use', code: mine[at + 1] } : { act: 'putAway' };
  }
  if (!owned.includes(c)) return { act: 'none', why: 'notOwned' };
  return held === c ? { act: 'putAway' } : { act: 'use', code: c };
}

/**
 * 快捷列每一格畫什麼：{ code（格子存的）, show（要畫哪一個道具的圖）, owned, held }
 *   飛盤那一格：拿著哪一種就畫那一種，沒拿就畫第一種有的
 *   滑板（腳下的道具）那一格：踩著的時候 held
 */
export function barView(bar, { held = '', owned = [], items = [], riding = false, diving = false } = {}) {
  const fr = frisbeeCodes(items);
  return bar.map((code) => {
    if (!code) return { code: '', show: '', owned: false, held: false };
    if (items.some((i) => i.code === code && i.type === 'dive')) return { code, show: code, owned: owned.includes(code), held: !!diving && owned.includes(code) };
    if (items.some((i) => i.code === code && i.type === 'board')) return { code, show: code, owned: owned.includes(code), held: !!riding && owned.includes(code) };
    if (fr.includes(code)) {
      const mine = fr.filter((x) => owned.includes(x));
      const isHeld = fr.includes(held) && mine.includes(held);
      return { code, show: isHeld ? held : (mine[0] || code), owned: mine.length > 0, held: isHeld };
    }
    return { code, show: code, owned: owned.includes(code), held: held === code };
  });
}

/** 道具輪盤：全部有的道具（照 config 的順序，每種飛盤分開列） */
export function wheelList(owned = [], items = []) {
  return items.filter((i) => owned.includes(i.code)).map((i) => i.code);
}
