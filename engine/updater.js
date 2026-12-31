// engine/updater.js
// 網站有新版時自己更新：純計算和讀檔順序，不碰畫面（2026-12-23）。畫面和時間在 world/updater.js。
//
// 為什麼要這個：GitHub Pages 的程式檔會在瀏覽器留 10 分鐘，平板的分頁也常常開好幾天都沒關。
// 做法：看線上的 engine/version.js，比較新就把所有程式和樣式重新問一次（沒變的檔案伺服器只回「沒變」，很快），
// 全部成功才重新整理。有一個失敗就先不換，等一下再試，不會變成一半新一半舊。

const num = (v, d, min, max) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== '' ? Math.min(max, Math.max(min, n)) : d; };

/** config/updates.json 的 auto；沒寫或亂寫就用預設 */
export function updaterRules(conf) {
  const a = conf?.auto || {};
  return {
    on: a.on !== false,
    everyMin: num(a.everyMin, 10, 1, 1440),
    backMin: num(a.backMin, 1, 0, 60),
    noticeSec: num(a.noticeSec, 4, 0, 30),
    maxTries: Math.round(num(a.maxTries, 2, 1, 5)),
    awayMin: num(a.awayMin, 5, 1, 1440),
    logMax: Math.round(num(a.logMax, 20, 1, 100)),
  };
}

/** 'v5.29.0' → [5, 29, 0]；看不懂回傳 null */
export function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
/** 從 engine/version.js 的內容找版號 */
export function versionIn(src) {
  const m = /VERSION\s*=\s*['"]([^'"]+)['"]/.exec(String(src ?? ''));
  return m && parseVersion(m[1]) ? m[1] : '';
}
/** live 比 running 新嗎？（比較舊或看不懂都算沒有） */
export function isNewer(live, running) {
  const a = parseVersion(live);
  const b = parseVersion(running);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** 一個 .js（或 index.html 裡的程式）import 了哪些自己網站的檔案 */
export function importsIn(src) {
  const out = [];
  for (const m of String(src).matchAll(/^\s*(?:import|export)\s(?:[^'";]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/gm)) out.push(m[1]);
  return out;
}
/** index.html 用到的樣式檔（自己網站的） */
export function stylesIn(html) {
  const out = [];
  for (const m of String(html).matchAll(/<link\b[^>]*>/gi)) {
    const href = /\bhref="([^"]+)"/i.exec(m[0])?.[1];
    if (/\brel="stylesheet"/i.test(m[0]) && href && !/^(?:[a-z]+:)?\/\//i.test(href)) out.push(href);
  }
  return out;
}

/**
 * 把整個網站的程式和樣式重新問一次。
 * read(url)：讀檔案的文字，而且要更新瀏覽器留著的那一份；讀不到要丟出錯誤。
 * page：網頁的網址；versionUrl：版號檔，最後才讀（前面有一個失敗，瀏覽器裡的版號就還是舊的，下次會再試）。
 * 回傳 { files, version }；有任何一個檔案失敗就丟出錯誤。
 */
export async function refreshAll({ page, versionUrl, read, parallel = 8 }) {
  const origin = new URL(page).origin;
  const html = await read(page);
  const seen = new Set([page, versionUrl]);
  const queue = [];
  const add = (path, from) => {
    const url = new URL(path, from).href;
    if (new URL(url).origin === origin && !seen.has(url)) { seen.add(url); queue.push(url); }
  };
  for (const s of stylesIn(html)) add(s, page);
  for (const s of importsIn(html)) add(s, page);
  while (queue.length) {
    const batch = queue.splice(0, parallel);
    const texts = await Promise.all(batch.map((u) => read(u)));
    batch.forEach((u, i) => { if (/\.js$/.test(new URL(u).pathname)) for (const s of importsIn(texts[i])) add(s, u); });
  }
  const version = versionIn(await read(versionUrl));
  return { files: seen.size, version };
}

/**
 * 同一個新版最多自己重新整理幾次，避免一直重新整理停不下來。
 * saved：上次記的字（{ to, n }）。回傳要記的新字；已經試滿了回傳 ''。
 */
export function nextTry(saved, to, maxTries) {
  let s = null;
  try { s = JSON.parse(saved); } catch { /* 沒記過 */ }
  const n = s?.to === to ? Number(s.n) || 0 : 0;
  return n >= maxTries ? '' : JSON.stringify({ to, n: n + 1 });
}

// ---------- 什麼時候換、為什麼重新整理（2026-12-29 家長 ok：走路走到一半不可以自己重新整理）----------

/**
 * 有新版時，現在怎麼做：'swap' 自己換、'button' 放按鈕讓小孩自己按、'' 先不動。
 * ready：現在重新整理不會打斷小孩；started：按過「出發」；awayMs：離開分頁多久才回來（回來以後一碰畫面就變回 0）。
 */
export function updateMode({ ready, started, awayMs = 0 }, rules) {
  if (!ready) return '';
  if (!started) return 'swap';
  return awayMs >= rules.awayMin * 60000 ? 'swap' : 'button';
}

const json = (s) => { try { return JSON.parse(s); } catch { return null; } };

/**
 * 這次打開網頁是怎麼來的？prev：這個分頁上一次留下的字（分頁關掉就沒有了）。
 *   'update' 網站自己換新版；'reload' 有人重新整理（按鈕、往下拉、F5）；
 *   'killed' 玩到一半網頁突然不見，不是網站做的（常常是記憶體不夠）；'sleep' 放在背景被瀏覽器收掉（正常）；'' 第一次打開或從別頁回來。
 */
export function whyLoaded(prev, navType = '') {
  const p = json(prev);
  if (!p || !Number.isFinite(p.from)) return '';
  if (p.end === 'update') return 'update';
  if (p.end === 'bye') return navType === 'reload' ? 'reload' : '';
  return p.hidden ? 'sleep' : 'killed';
}
/** 這個分頁現在的樣子；at 是最後一次還活著的時間 */
export function pageMark({ from, at, version, hidden = false, end = '' }) {
  return JSON.stringify({ from, at, v: version, hidden, end });
}
/** 加一筆紀錄 { at, why, v, min }，最新的在最前面，只留 max 筆；min：上一次開著幾分鐘 */
export function addLoadLog(saved, { at, why, prev }, max) {
  const p = json(prev) || {};
  const min = Math.max(0, Math.round((Number(p.at) - Number(p.from)) / 60000)) || 0;
  return JSON.stringify([{ at, why, v: String(p.v || ''), min }, ...readLoadLog(saved)].slice(0, max));
}
export function readLoadLog(saved) {
  const list = json(saved);
  return Array.isArray(list) ? list.filter((x) => x && Number.isFinite(x.at) && typeof x.why === 'string') : [];
}
