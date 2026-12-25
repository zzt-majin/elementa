// engine/cloud.js
// 和進度後台（Google Apps Script，見 backend/Code.gs）溝通：登入、讀進度、存成績。
// 純邏輯，不碰畫面、不含網址和小孩資料：網址從 config/backend.json 來，
// fetch 和存放位置都由外面傳進來（瀏覽器用 fetch＋localStorage，測試用假的）。
//
// 成績先排進「待存清單」再送出：沒網路、還沒登入、後台忙的時候都不會掉，
// 下次登入或連上網路時會自動補存。

export const DEFAULTS = {
  api: '',
  timeoutMs: 15000,
  queueMax: 200,
};

/** 只接受 Google Apps Script 網頁應用程式的網址，避免把成績送到別的地方 */
export function validApi(url) {
  return typeof url === 'string' && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim());
}

export function cloudSettings(raw = {}) {
  const s = { ...DEFAULTS };
  if (raw && validApi(raw.api)) s.api = raw.api.trim();
  const n = (v, min, max, d) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
  s.timeoutMs = n(raw?.timeoutMs, 2000, 60000, DEFAULTS.timeoutMs);
  s.queueMax = n(raw?.queueMax, 10, 1000, DEFAULTS.queueMax);
  return s;
}

/**
 * store：{ get(key) → 物件或 null, set(key, 物件) }
 * fetchFn：和瀏覽器 fetch 一樣的函式
 * onStatus(kid, status, extra)：狀態改變時呼叫，status 是
 *   'saving' 正在存、'saved' 已存好、'offline' 連不上、'relogin' 密碼改過要重新登入、
 *   'rejected' 後台不收這筆（只留在這台裝置）、
 *   'oldBackend' 後台還是舊版、不認得建設（建設留在待存清單，換新版後補存）
 * onProgress(kid, progress, settings)：後台回傳進度時呼叫，外面拿去合併
 * onHistory(kid, history)：後台回傳作答紀錄時呼叫（歐巴幣、寶石用），格式見 engine/economy.js
 * onBuilds(kid, builds)：後台回傳建設（蓋好的橋）時呼叫，格式見 engine/build.js
 * onFamilyBuilds(family)：後台回傳家裡其他小孩的建設（{ 妹妹: [...] }）時呼叫：公路兩人共有、對方的橋畫在對方的群島上
 */
export function createCloud({ settings, store, fetchFn, onStatus = () => {}, onProgress = () => {}, onHistory = () => {}, onBuilds = () => {}, onFamilyBuilds = () => {}, onNotes = () => {}, now = () => Date.now() }) {
  const enabled = !!settings.api;
  const SES = 'session', QUE = 'queue', SET = 'settings';
  let flushing = null;

  const sessions = () => obj(store.get(SES));
  const queue = () => (Array.isArray(store.get(QUE)) ? store.get(QUE) : []);

  async function call(body) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), settings.timeoutMs) : null;
    try {
      // 不加 Content-Type：瀏覽器用 text/plain 送，Apps Script 才不會擋跨網域
      const res = await fetchFn(settings.api, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', signal: ctrl?.signal });
      const r = await res.json();
      return r && typeof r === 'object' ? r : { ok: false, error: 'net' };
    } catch {
      return { ok: false, error: 'net' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function setSession(kid, token) {
    const s = sessions();
    if (token) s[kid] = token; else delete s[kid];
    store.set(SES, s);
  }

  function got(kid, r) {
    if (r.settings && typeof r.settings === 'object') {
      const all = obj(store.get(SET));
      all[kid] = r.settings;
      store.set(SET, all);
    }
    if (r.progress && typeof r.progress === 'object') onProgress(kid, r.progress, r.settings || null);
    if (Array.isArray(r.history)) onHistory(kid, r.history);
    if (Array.isArray(r.builds)) onBuilds(kid, r.builds);
    if (r.family && typeof r.family === 'object' && !Array.isArray(r.family)) {
      const fam = {};
      for (const [k, v] of Object.entries(r.family)) if (k !== kid && Array.isArray(v)) fam[k] = v;
      if (Object.keys(fam).length) onFamilyBuilds(fam);
    }
    if (Array.isArray(r.notes)) onNotes(r.notes);
  }

  const api = {
    enabled,
    loggedIn: (kid) => enabled && !!sessions()[kid],
    /** 家長在試算表「設定」填的規則（學習卡開放時機、搶答賽秒數…），還沒登入過就是 null */
    settingsOf: (kid) => obj(store.get(SET))[kid] || null,
    pending: (kid) => queue().filter((x) => x.kid === kid).length,
    pendingBuilds: (kid) => queue().filter((x) => x.kid === kid && x.type === 'build').length,

    /** 回傳 { ok } 或 { ok:false, error:'auth'|'nopw'|'net'|'off' } */
    async login(kid, password) {
      if (!enabled) return { ok: false, error: 'off' };
      const r = await call({ action: 'login', name: kid, password: String(password || '') });
      if (r.ok && typeof r.token === 'string') {
        setSession(kid, r.token);
        got(kid, r);
        api.flush();
        return { ok: true };
      }
      return { ok: false, error: ['auth', 'nopw'].includes(r.error) ? r.error : 'net' };
    },

    logout(kid) { setSession(kid, null); },

    /** 驗證試算表「帳號」工作表裡的「家長」驗證碼（國語造詞／造句檢核用，2026-12-02） */
    async verifyParent(password) {
      if (!enabled) return { ok: false, error: 'off' };
      const r = await call({ action: 'verifyParent', password: String(password || '').trim() });
      if (r.ok) return { ok: true };
      return { ok: false, error: ['auth', 'nopw'].includes(r.error) ? r.error : 'net' };
    },

    /** 重新讀一次試算表的進度（換裝置、別台寫過的成績會合併回來） */
    async load(kid) {
      const token = sessions()[kid];
      if (!enabled || !token) return { ok: false, error: 'off' };
      const r = await call({ action: 'load', name: kid, token });
      if (r.ok) { got(kid, r); return { ok: true }; }
      if (r.error === 'auth') { setSession(kid, null); onStatus(kid, 'relogin'); }
      return { ok: false, error: r.error === 'auth' ? 'auth' : 'net' };
    },

    /** 交卷後呼叫，summary 是 resultSummary() 的格式 */
    enqueue(summary) {
      if (!enabled || !/^[a-z0-9-]{1,60}$/.test(summary.level || '')) return false;
      // 搶答賽（kind: 'game'）的代號一定是 game- 開頭，後台也這樣檢查
      const game = summary.kind === 'game';
      if (game !== /^game-/.test(summary.level)) return false;
      // 錯題小怪（2026-12-07 模組 B）：代號是 mon-題型，後台也這樣檢查
      const monster = summary.kind === 'monster';
      if (monster !== /^mon-/.test(summary.level)) return false;
      // 編號：交卷時給的 summary.id（帳本用同一個），沒有才自己編
      const item = {
        t: /^[\w-]{1,40}$/.test(summary.id || '') ? summary.id : now() + '-' + Math.random().toString(36).slice(2, 8),
        kid: summary.kid,
        level: summary.level,
        levelName: summary.levelName || '',
        score: summary.score,
        total: summary.total,
        used: summary.used,
        timeUp: !!summary.timeUp,
        ...(game || monster || !Number.isInteger(summary.blanks) ? {} : { blanks: summary.blanks }),
        retry: !game && !monster && !!summary.retry,
        ...(game ? { kind: 'game' } : monster ? { kind: 'monster' } : {}),
        // 題型對錯（2026-12-07 弱點題型）：整關和綜合練習；搶答賽是弱點題型的對錯（模組 E）；錯題重練不送
        ...(!summary.retry && summary.skills && Object.keys(summary.skills).length ? { skills: summary.skills } : {}),
        // 錯題本（2026-12-25）：錯的是哪一題（整關、綜合練習、錯題重練）；舊版後台不認得，會照樣存成績
        ...(!game && !monster && Array.isArray(summary.wrongs) && summary.wrongs.length ? { wrongs: summary.wrongs } : {}),
      };
      push(item);
      api.flush();
      return true;
    },

    /** 蓋橋後呼叫：build 是 engine/build.js 的格式，存到試算表「建設」工作表 */
    enqueueBuild(kid, build) {
      if (!enabled || !kid || !build || !/^[\w-]{1,40}$/.test(build.id || '') || !/^[a-z0-9-]{1,60}$/.test(build.key || '')) return false;
      const item = { t: build.id, kid, type: 'build', kind: build.kind, key: build.key, keyName: build.name || '', coins: build.coins, gems: build.gems || {}, at: build.at };
      // 建設不能因為待存清單太長被擠掉（擠掉的話別台裝置就看不到這座橋）
      push(item);
      api.flush();
      return true;
    },

    /** 故事島家庭留言板：存到試算表「留言板」工作表（2026-12-03） */
    enqueueNote(kid, note) {
      if (!enabled || !kid || !note || !/^[\w-]{1,40}$/.test(note.id || '') || !/^\d{4}-\d{2}-\d{2}$/.test(note.day || '')) return false;
      if (!note.author || (!note.text && !note.ink)) return false;
      const item = {
        t: note.id,
        kid,
        type: 'note',
        at: note.at,
        day: note.day,
        author: note.author,
        role: note.role === 'parent' ? 'parent' : 'kid',
        text: note.text || '',
        ink: note.ink || null,
      };
      push(item);
      api.flush();
      return true;
    },

    /** 一筆一筆送出已登入小孩的待存成績和建設。同時只會跑一個。 */
    flush() {
      if (!enabled) return Promise.resolve();
      if (!flushing) flushing = run().finally(() => { flushing = null; });
      return flushing;
    },
  };

  async function run() {
    const skip = new Set();
    const later = new Set(); // 這一輪先跳過的建設（後台還是舊版、不認得「建設」時，留著下次再送）
    for (;;) {
      const s = sessions();
      const item = queue().find((x) => s[x.kid] && !skip.has(x.kid) && !later.has(x.t));
      if (!item) return;
      onStatus(item.kid, 'saving');
      const { t, kid, type, ...rest } = item;
      const action = type === 'build' ? 'build' : type === 'note' ? 'note' : 'save';
      const r = await call({ action, name: kid, token: s[kid], id: t, ...rest });
      if (r.ok) {
        drop(t);
        got(kid, r);
        if (!queue().some((x) => x.kid === kid)) onStatus(kid, 'saved');
      } else if (r.error === 'auth') {
        setSession(kid, null);
        skip.add(kid);
        onStatus(kid, 'relogin');
      } else if (r.error === 'bad' && (type === 'build' || type === 'note')) {
        later.add(t); // 不丟掉：家長換上新版 Apps Script 後就會補存
        onStatus(kid, 'oldBackend');
      } else if (r.error === 'bad') {
        drop(t);
        onStatus(kid, 'rejected');
      } else {
        onStatus(kid, 'offline');
        return; // 連不上就先停，等下次再試
      }
    }
  }

  /** 排進待存清單；太長時先丟最舊的成績，建設不丟（丟了別台裝置就看不到那座橋） */
  function push(item) {
    const q = queue();
    const over = Math.max(0, q.length + 1 - settings.queueMax);
    const gone = new Set(q.filter((x) => x.type !== 'build' && x.type !== 'note').slice(0, over));
    store.set(QUE, [...q.filter((x) => !gone.has(x)), item]);
  }

  function drop(t) { store.set(QUE, queue().filter((x) => x.t !== t)); }

  return api;
}

function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }

/** 瀏覽器用：存在 localStorage，鍵名加上 prefix；不能用時退回記憶體 */
export function localStore(prefix) {
  const mem = {};
  return {
    get(k) {
      try { const s = globalThis.localStorage.getItem(prefix + k); if (s) return JSON.parse(s); } catch { /* 用記憶體 */ }
      return mem[k] ?? null;
    },
    set(k, v) {
      mem[k] = v;
      try { globalThis.localStorage.setItem(prefix + k, JSON.stringify(v)); } catch { /* 只留在記憶體 */ }
    },
  };
}

export function memoryStore() {
  const d = {};
  return { get: (k) => (k in d ? JSON.parse(JSON.stringify(d[k])) : null), set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); } };
}
