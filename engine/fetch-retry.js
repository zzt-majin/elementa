// engine/fetch-retry.js
// 讀網站上的檔案，失敗時自動再試（2026-12-05）。
// 一打開網站會同時讀一百多個關卡檔和教材檔，GitHub Pages 偶爾會回 503（伺服器忙碌）、429（太多要求），
// 或手機網路一時斷掉。這些等一下再讀通常就好了，所以先等一下再試，最多再試 3 次；404（檔案真的不存在）不重試。
// 純邏輯，不碰畫面；fetchFn、sleep 可以換掉，方便 Node 測試。

export const RETRY_DELAYS = [500, 1200, 2500]; // 第 1、2、3 次重試前各等幾毫秒

/** 這個狀態碼值不值得再試一次 */
export const shouldRetry = (status) => status === 408 || status === 429 || status >= 500;

/**
 * 像 fetch 一樣用，回傳 Response；伺服器忙碌或網路斷掉時自動重試。
 * 最後還是失敗：有回應就回傳那個回應（res.ok 是 false），連不上就丟出錯誤。
 */
export async function fetchRetry(url, init, { delays = RETRY_DELAYS, fetchFn = (...a) => fetch(...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 0; ; i++) {
    let res = null;
    let err = null;
    try { res = await fetchFn(url, init); } catch (e) { err = e; }
    const again = err ? true : !res.ok && shouldRetry(res.status);
    if (!again || i >= delays.length) {
      if (err) throw err;
      return res;
    }
    await sleep(delays[i]);
  }
}
