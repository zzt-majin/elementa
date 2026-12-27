// world/updater.js
// 網站有新版時自己更新（2026-12-23 家長 ok）。規則在 engine/updater.js，說明在 docs/網站自動更新.md。
// index.html 自己先跑這個檔，不靠 world/main.js：就算主程式載入失敗，也有機會換成新版救回來。
// 群島畫好以後，main.js 用 setUpdateHost 告訴這裡「現在可不可以重新整理」「提示怎麼跳」。
import { VERSION } from '../engine/version.js';
import { fetchRetry } from '../engine/fetch-retry.js';
import { siteFetch } from '../engine/pack.js'; // 這裡最早跑，合併檔會跟主程式同時下載
import { updaterRules, versionIn, isNewer, refreshAll, nextTry } from '../engine/updater.js';

const KEY = 'elementa.updater';
const TICK = 2000; // 有新版在等的時候，多久看一次可不可以換（毫秒）
let host = { ready: () => true, say: () => {} }; // 主程式還沒好：還沒開始玩，可以直接換
let running = false;

/** ready()：現在重新整理會不會打斷小孩；say(秒數)：跳提示 */
export function setUpdateHost(h) { host = { ...host, ...h }; }

const session = {
  get() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  /** 記不下來就回傳 false：不能數次數就不自己重新整理 */
  set(v) { try { sessionStorage.setItem(KEY, v); return sessionStorage.getItem(KEY) === v; } catch { return false; } },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startUpdater({ configPath = 'config/' } = {}) {
  if (running) return;
  running = true;
  document.documentElement.dataset.version = VERSION;
  let conf = {};
  try { const r = await siteFetch(configPath + 'updates.json', { cache: 'no-cache' }); if (r.ok) conf = await r.json(); } catch { /* 用預設 */ }
  const rules = updaterRules(conf);
  if (!rules.on) return;

  const page = location.origin + location.pathname;
  const versionUrl = new URL('../engine/version.js', import.meta.url).href;
  const ready = () => { try { return !document.hidden && !!host.ready(); } catch { return false; } };
  let last = 0;
  let busy = false;

  async function read(url) {
    const r = await fetchRetry(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(url + ' ' + r.status);
    return r.text();
  }
  async function check() {
    if (busy) return;
    busy = true;
    last = Date.now();
    try {
      // no-store：只偷看，不可以動到瀏覽器留著的那一份，不然下次會以為自己已經是新版
      const r = await fetch(versionUrl, { cache: 'no-store' });
      const to = r.ok ? versionIn(await r.text()) : '';
      if (isNewer(to, VERSION) && nextTry(session.get(), to, rules.maxTries)) await update(to);
    } catch { /* 沒有網路：下次再看 */ } finally { busy = false; }
  }
  async function update(to) {
    for (;;) {
      while (!ready()) await wait(TICK);
      const got = await refreshAll({ page, versionUrl, read });
      if (got.version !== to) return; // 線上又換了一版，或還沒發佈完：下次再看
      if (!ready()) continue;
      host.say(rules.noticeSec);
      let ok = true;
      const until = Date.now() + rules.noticeSec * 1000; // 看真的時間，不數次數：慢的平板才不會等很久
      while (ok && Date.now() < until) { await wait(200); ok = ready(); }
      if (!ok) continue; // 剛好開始寫測驗：先不換，等一下再說
      if (session.set(nextTry(session.get(), to, rules.maxTries))) location.reload();
      return;
    }
  }

  setInterval(check, rules.everyMin * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last >= rules.backMin * 60000) check(); });
  check();
}
