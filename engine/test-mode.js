// engine/test-mode.js
// 隱藏「測試模式」純邏輯（2026-12-03 家長定）：
//   1. createSecretTrigger：按「視角重置」後於時限內以實體鍵盤連續輸入 BABA（不分大小寫、注音輸入法下依 keyCode 亦有效）
//   2. createMemoryStorage：純記憶體暫存，與 localStorage 完全隔離（離開或重整即清空）
//   3. buildTestModeBuilds：在記憶體沙盒補齊所有橋樑、裝備道具與遊戲世界任意門，且不扣款、不上傳雲端
//   4. applyTestWallet / applyTestMaterials：提供充裕測試資源（+99999 歐巴幣、+999 各科寶石、+999 木材石材），消費時仍可觀察增減

export const TEST_MODE_DEFAULTS = {
  code: 'BABA',
  windowMs: 8000,
  bonusCoins: 99999,
  bonusGems: 999,
  bonusWood: 999,
  bonusStone: 999,
};

/** 從鍵盤事件抽出大寫英文字母：優先看實體鍵位 code（避免注音輸入法輸出 Process 或注音符號），再退回 key */
export function letterFromKeyEvent(ev = {}) {
  const code = typeof ev.code === 'string' ? ev.code : '';
  const m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  const key = typeof ev.key === 'string' ? ev.key : '';
  if (/^[a-zA-Z]$/.test(key)) return key.toUpperCase();
  return '';
}

/**
 * 隱藏密語偵測器：
 * - 先呼叫 arm(now)（按下「↺ 視角重置」按鈕時）
 * - 接著在 windowMs 內連續輸入目標字母（預設 BABA）即回傳 { matched: true, consume: true }
 * - 輸入非目標字母、逾時、或非實體鍵盤輸入時自動取消
 */
export function createSecretTrigger({ code = TEST_MODE_DEFAULTS.code, windowMs = TEST_MODE_DEFAULTS.windowMs } = {}) {
  const target = String(code || 'BABA').toUpperCase();
  let armedAt = -1;
  let pos = 0;

  function reset() {
    armedAt = -1;
    pos = 0;
  }

  function isArmed(now = Date.now()) {
    return armedAt >= 0 && now - armedAt <= windowMs;
  }

  function arm(now = Date.now()) {
    armedAt = now;
    pos = 0;
  }

  function feed(ev = {}, now = Date.now()) {
    if (!isArmed(now)) {
      reset();
      return { matched: false, consume: false };
    }
    if (ev.isKeyboard === false || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
      return { matched: false, consume: false };
    }
    const ch = letterFromKeyEvent(ev);
    if (!ch) {
      // Shift / CapsLock 等修飾鍵不中斷輸入
      const c = String(ev.code || '');
      if (/^(Shift|CapsLock)/.test(c)) return { matched: false, consume: false };
      reset();
      return { matched: false, consume: false };
    }
    if (ch === target[pos]) {
      pos += 1;
      if (pos >= target.length) {
        reset();
        return { matched: true, consume: true };
      }
      return { matched: false, consume: true };
    }
    // 允許重複按第一個字重試（例如 BBABA）
    if (ch === target[0]) {
      pos = 1;
      return { matched: false, consume: true };
    }
    reset();
    return { matched: false, consume: false };
  }

  return { arm, reset, isArmed, feed, target };
}

/** 純記憶體版 Storage（介面與 localStorage 相同，絕不寫入瀏覽器本機儲存） */
export function createMemoryStorage(initial = {}) {
  const map = new Map();
  if (initial && typeof initial === 'object') {
    for (const [k, v] of Object.entries(initial)) {
      if (v !== undefined && v !== null) map.set(k, String(v));
    }
  }
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    snapshot() { return Object.fromEntries(map); },
  };
}

/** 給 createProgress / createLedger / createBuildBook 用的純記憶體 storage（介面 { load, save }） */
export function createMemoryBookStorage(rawJson = null) {
  let data = {};
  if (typeof rawJson === 'string' && rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
    } catch { /* 略過損壞資料 */ }
  } else if (rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)) {
    data = JSON.parse(JSON.stringify(rawJson));
  }
  return {
    load() { return data; },
    save(next) { data = next; },
  };
}

/** 產出測試模式專用的記憶體解鎖建設紀錄（選項 A：全部橋樑、道具與任意門開通，金額皆為 0） */
export function buildTestModeBuilds({ plan = [], items = [], existing = [], now = Date.now(), day = '' } = {}) {
  const have = new Set((existing || []).map((b) => b?.key).filter(Boolean));
  const out = [];
  let seq = 0;
  const push = (kind, key, name = '') => {
    if (!key || have.has(key)) return;
    have.add(key);
    seq += 1;
    out.push({ id: `test-${now}-${seq}`, at: now, kind, key, coins: 0, gems: {}, name });
  };
  for (const b of plan) push('bridge', b.key, '測試橋樑');
  for (const it of items) push('item', 'item-' + it.code, it.name || it.code);
  push('item', 'gw-unlock', '測試開啟遊戲世界');
  const d = String(day || '').replace(/-/g, '');
  if (/^\d{8}$/.test(d)) push('item', 'gw-day-' + d, '測試每日門票');
  return out;
}

/** 在測試模式為錢包疊加充裕的歐巴幣與各科寶石（消費時仍能看到即時扣款） */
export function applyTestWallet(wallet, gemCodes = [], opts = {}) {
  const bonusCoins = opts.bonusCoins ?? TEST_MODE_DEFAULTS.bonusCoins;
  const bonusGems = opts.bonusGems ?? TEST_MODE_DEFAULTS.bonusGems;
  const base = wallet || { coins: 0, gems: {}, earned: {}, spent: {} };
  const gems = { ...(base.gems || {}) };
  for (const code of gemCodes) gems[code] = (gems[code] || 0) + bonusGems;
  return {
    ...base,
    coins: (base.coins || 0) + bonusCoins,
    gems,
  };
}

/** 在測試模式為木材與石材疊加充裕數量 */
export function applyTestMaterials(mats, opts = {}) {
  const bonusWood = opts.bonusWood ?? TEST_MODE_DEFAULTS.bonusWood;
  const bonusStone = opts.bonusStone ?? TEST_MODE_DEFAULTS.bonusStone;
  return {
    wood: (mats?.wood || 0) + bonusWood,
    stone: (mats?.stone || 0) + bonusStone,
  };
}
