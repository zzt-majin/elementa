// engine/pack.js
// 一次拿好全部的關卡、教材和設定（2026-12-27）。說明在 docs/網站載入變快.md。
// 發佈時 tools/pack.mjs 把約 300 個檔合成 content/pack.json 一個檔，網站先讀它；
// 沒有這個檔、壞掉、比程式還舊，或裡面找不到要的檔，就照舊一個一個讀。原本的 .md 和 .json 不變。
// 純邏輯，不碰畫面；fetchFn 可以換掉，方便 Node 測試。
import { fetchRetry } from './fetch-retry.js';
import { isNewer } from './updater.js';
import { VERSION } from './version.js';

export const PACK_URL = 'content/pack.json';

/** 檢查合併檔能不能用；可以就回傳 { 路徑: 文字 }，不行回傳 null */
export function packFiles(data, version = VERSION) {
  if (!data || typeof data !== 'object' || !data.files || typeof data.files !== 'object' || Array.isArray(data.files)) return null;
  if (typeof data.version !== 'string' || isNewer(version, data.version)) return null; // 合併檔比程式舊：不用
  return data.files;
}

/** 做一個像 fetch 的讀檔函式：合併檔裡有就直接給，沒有就去網站讀 */
export function createSiteFetch({ url = PACK_URL, version = VERSION, fetchFn = fetchRetry } = {}) {
  let pack = null;
  const load = () => (pack ||= (async () => {
    try {
      const res = await fetchFn(url, { cache: 'no-cache' });
      return res.ok ? packFiles(await res.json(), version) : null;
    } catch { return null; }
  })());
  return async function siteFetch(path, init = { cache: 'no-cache' }) {
    const files = await load();
    if (files && Object.hasOwn(files, path) && typeof files[path] === 'string') {
      const body = files[path];
      return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
    }
    return fetchFn(path, init);
  };
}

/** 整個網站共用這一個，合併檔只會讀一次 */
export const siteFetch = createSiteFetch();
