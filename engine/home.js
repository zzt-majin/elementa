// engine/home.js
// 小木屋和房間家具（2026-12-16 家長決定）。純計算，不碰畫面、不含小孩名字。
//
// 解鎖：不花歐巴幣、寶石、木材、石材，只看「期末考範圍內熟練或精通的關卡佔幾成」（所有科目合起來算，
//   engine/exam.js 的 examProgress 回傳的 rows：[{ subject, total, good }]）。
//   達到一次就永遠解鎖（熟練 14 天沒寫會降級，但已經解鎖的不會再鎖回去）：
//   記在建設本 kind 'item'、key 'home-unlock-<代號>'、coins 0、gems {}（不用改 Apps Script；toys.js 只認 'item-' 開頭當裝備）。
// 門檻在 config/home.json 的 unlocks（share 是比例 0～1），名字在 config/text.json 的 home。
// 一個解鎖代號可以開好幾樣家具（sofa 開沙發和沙發桌）：config/home.json 的 furniture.<家具>.unlock。

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const int = (v, d, min, max) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const CODE = /^[a-z0-9]{1,20}$/;

export const UNLOCK_PREFIX = 'home-unlock-';

export const HOME_DEFAULTS = {
  unlocks: [
    { code: 'cabin', share: 0.15 },
    { code: 'desk', share: 0.25 },
    { code: 'bed', share: 0.35 },
    { code: 'sofa', share: 0.5 },
    { code: 'kitchen', share: 0.65 },
    { code: 'bath', share: 0.8 },
  ],
  cabin: { w: 4, h: 4 },
  room: { cell: 1, w: 8, h: 8 },
  furniture: {
    desk: { unlock: 'desk', w: 2, h: 2 },
    bed: { unlock: 'bed', w: 2, h: 3 },
    sofa: { unlock: 'sofa', w: 3, h: 1 },
    coffee: { unlock: 'sofa', w: 2, h: 1 },
    kitchen: { unlock: 'kitchen', w: 3, h: 1 },
    bath: { unlock: 'bath', w: 3, h: 2 },
  },
};

/** config/home.json → 規則；亂填就用預設。unlocks 照 share 由小到大排 */
export function homeRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const D = HOME_DEFAULTS;
  const src = Array.isArray(r.unlocks) && r.unlocks.length ? r.unlocks : D.unlocks;
  const seen = new Set();
  const unlocks = src
    .filter((u) => isObj(u) && CODE.test(String(u.code)) && !seen.has(u.code) && seen.add(u.code))
    .map((u) => ({ code: u.code, share: num(u.share, 1, 0, 1) }))
    .sort((a, b) => a.share - b.share);
  const codes = new Set(unlocks.map((u) => u.code));
  const fsrc = isObj(r.furniture) ? r.furniture : D.furniture;
  const furniture = {};
  for (const [k, f] of Object.entries(fsrc)) {
    if (!CODE.test(k) || !isObj(f) || !codes.has(f.unlock)) continue;
    furniture[k] = { code: k, unlock: f.unlock, w: int(f.w, 1, 1, 8), h: int(f.h, 1, 1, 8) };
  }
  const c = isObj(r.cabin) ? r.cabin : {};
  const room = isObj(r.room) ? r.room : {};
  return {
    unlocks,
    cabin: { w: int(c.w, D.cabin.w, 1, 10), h: int(c.h, D.cabin.h, 1, 10) },
    room: { cell: num(room.cell, D.room.cell, 0.25, 4), w: int(room.w, D.room.w, 2, 30), h: int(room.h, D.room.h, 2, 30) },
    furniture,
  };
}

/** 期末考範圍合起來：{ good: 熟練＋精通幾關, total: 範圍內共幾關, share: 比例 } */
export function homeShare(rows = []) {
  let good = 0;
  let total = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const t = Math.max(0, Math.floor(Number(r?.total) || 0));
    total += t;
    good += Math.min(t, Math.max(0, Math.floor(Number(r?.good) || 0)));
  }
  return { good, total, share: total ? good / total : 0 };
}

/** 要熟練幾關才到比例 share（範圍有 total 關），還差幾關 */
export function needFor(share, { good = 0, total = 0 } = {}) {
  if (!total) return Infinity;
  return Math.max(0, Math.ceil(share * total - 1e-9) - good);
}

/** 已經解鎖的代號（建設本裡的 home-unlock-*） */
export function unlockedCodes(builds = []) {
  const out = new Set();
  for (const b of Array.isArray(builds) ? builds : []) {
    if (b && b.kind === 'item' && typeof b.key === 'string' && b.key.startsWith(UNLOCK_PREFIX)) out.add(b.key.slice(UNLOCK_PREFIX.length));
  }
  return out;
}

/** 現在達到、但還沒記進建設本的解鎖代號（照門檻由小到大） */
export function newUnlocks(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  if (!s.total) return [];
  return rules.unlocks.filter((u) => !have.has(u.code) && needFor(u.share, s) === 0).map((u) => u.code);
}

/** 建設本的一筆解鎖紀錄 */
export function unlockRecord({ code, at = Date.now(), id } = {}) {
  if (!CODE.test(String(code))) return null;
  return { id: id || 'home-' + code + '-' + Math.floor(at).toString(36), at, kind: 'item', key: UNLOCK_PREFIX + code, coins: 0, gems: {} };
}

/** 下一個目標：{ code, share, need: 還差幾關 }；全部解鎖了回傳 null */
export function nextGoal(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  const u = rules.unlocks.find((x) => !have.has(x.code));
  if (!u) return null;
  return { code: u.code, share: u.share, need: needFor(u.share, s) };
}

/** 每一個解鎖的狀態（魔杖選單、倒數卡用）：[{ code, share, open, need }] */
export function unlockList(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  return rules.unlocks.map((u) => ({ code: u.code, share: u.share, open: have.has(u.code), need: have.has(u.code) ? 0 : needFor(u.share, s) }));
}

/** 這樣家具能不能放（它的解鎖代號開了沒）；小木屋要先開 cabin */
export function furnitureOpen(code, builds, rules = homeRules()) {
  const f = rules.furniture[code];
  const have = unlockedCodes(builds);
  return !!f && have.has('cabin') && have.has(f.unlock);
}
