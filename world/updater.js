// world/updater.js
// 網站有新版時自己更新（2026-12-23 家長 ok）。規則在 engine/updater.js，說明在 docs/網站自動更新.md。
// index.html 自己先跑這個檔，不靠 world/main.js：就算主程式載入失敗，也有機會換成新版救回來。
// 群島畫好以後，main.js 用 setUpdateHost 告訴這裡「現在可不可以重新整理」「提示怎麼跳」。
import { VERSION } from '../engine/version.js';
import { fetchRetry } from '../engine/fetch-retry.js';
import { siteFetch } from '../engine/pack.js'; // 這裡最早跑，合併檔會跟主程式同時下載
import { updaterRules, versionIn, isNewer, refreshAll, nextTry, updateMode, whyLoaded, pageMark, addLoadLog, readLoadLog } from '../engine/updater.js';

const KEY = 'elementa.updater';
const PAGE_KEY = 'elementa.page'; // sessionStorage：這個分頁還開著嗎
const LOG_KEY = 'elementa.loadLog'; // localStorage：這台裝置重新整理的原因
const TICK = 1000; // 有新版在等的時候，多久看一次可不可以換（毫秒）
const BEAT = 10000; // 多久記一次「網頁還開著」（毫秒）
// 主程式還沒好：還沒開始玩，可以直接換。started()：按過「出發」；button(狀態, 按了做什麼)：有新版的按鈕，狀態 '' 藏起來、'on'、'busy'
let host = { ready: () => true, started: () => false, say: () => {}, button: () => {}, fail: () => {} };
let running = false;

/** ready()：現在重新整理會不會打斷小孩；say(秒數)：跳提示；started、button、fail 見上面 */
export function setUpdateHost(h) { host = { ...host, ...h }; }

const session = {
  get() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  /** 記不下來就回傳 false：不能數次數就不自己重新整理 */
  set(v) { try { sessionStorage.setItem(KEY, v); return sessionStorage.getItem(KEY) === v; } catch { return false; } },
};

/** 記下「為什麼重新整理」（2026-12-29）。回傳 leaving()：網站自己要重新整理以前叫一次 */
function watchPage(max) {
  const now = Date.now();
  let end = '';
  const mark = () => { try { sessionStorage.setItem(PAGE_KEY, pageMark({ from: now, at: Date.now(), version: VERSION, hidden: document.hidden, end })); } catch { /* 不能記就算了 */ } };
  try {
    const prev = sessionStorage.getItem(PAGE_KEY);
    const why = whyLoaded(prev, performance.getEntriesByType?.('navigation')?.[0]?.type);
    if (why) localStorage.setItem(LOG_KEY, addLoadLog(localStorage.getItem(LOG_KEY), { at: now, why, prev }, max));
  } catch { /* 不能記就算了 */ }
  mark();
  setInterval(mark, BEAT);
  document.addEventListener('visibilitychange', mark);
  window.addEventListener('pagehide', () => { end = end || 'bye'; mark(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) { end = ''; mark(); } });
  return () => { end = 'update'; mark(); };
}
/** 給「更新公告」最下面看的紀錄，最新的在前面 */
export function loadLog() { try { return readLoadLog(localStorage.getItem(LOG_KEY)); } catch { return []; } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startUpdater({ configPath = 'config/' } = {}) {
  if (running) return;
  running = true;
  document.documentElement.dataset.version = VERSION;
  let conf = {};
  try { const r = await siteFetch(configPath + 'updates.json', { cache: 'no-cache' }); if (r.ok) conf = await r.json(); } catch { /* 用預設 */ }
  const rules = updaterRules(conf);
  const leaving = watchPage(rules.logMax);
  if (!rules.on) return;

  const page = location.origin + location.pathname;
  const versionUrl = new URL('../engine/version.js', import.meta.url).href;
  let last = 0;
  let busy = false; // 正在看版號
  let swapping = false; // 正在換
  let next = ''; // 等著換的新版
  let hiddenAt = 0;
  let awayMs = 0; // 離開多久才回來；回來以後一碰畫面就歸零，之後只放按鈕
  const mode = () => {
    try { return document.hidden ? '' : updateMode({ ready: !!host.ready(), started: !!host.started(), awayMs }, rules); } catch { return ''; }
  };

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
      if (isNewer(to, VERSION) && nextTry(session.get(), to, rules.maxTries)) { next = to; step(); }
    } catch { /* 沒有網路：下次再看 */ } finally { busy = false; }
  }
  /** 有新版在等：看現在要自己換、放按鈕，還是先不動 */
  function step() {
    if (!next || swapping) return;
    const m = mode();
    host.button(m === 'button' ? 'on' : '', () => { if (mode()) swap(true); });
    if (m === 'swap') swap(false);
  }
  /** byKid：小孩自己按的，不用再等提示。全部的檔都拿到新的才重新整理 */
  async function swap(byKid) {
    if (swapping) return;
    swapping = true;
    const to = next;
    if (byKid) host.button('busy');
    const still = () => (byKid ? !!mode() : mode() === 'swap');
    try {
      const got = await refreshAll({ page, versionUrl, read });
      if (got.version !== to) throw new Error('version'); // 線上又換了一版，或還沒發佈完：下次再看
      if (!byKid && host.started()) {
        host.say(rules.noticeSec);
        const until = Date.now() + rules.noticeSec * 1000; // 看真的時間，不數次數：慢的平板才不會等很久
        while (still() && Date.now() < until) await wait(200);
      }
      if (still() && session.set(nextTry(session.get(), to, rules.maxTries))) { leaving(); location.reload(); return; }
    } catch {
      next = ''; // 下次看版號時再試
      if (byKid) host.fail();
    }
    swapping = false;
    host.button('');
  }

  setInterval(step, TICK);
  setInterval(check, rules.everyMin * 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else { awayMs = hiddenAt ? Date.now() - hiddenAt : 0; hiddenAt = 0; }
  });
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { awayMs = 0; }, true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last >= rules.backMin * 60000) check(); });
  check();
}
