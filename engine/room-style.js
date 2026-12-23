// engine/room-style.js
// 小木屋「改變設計」（2026-12-23 家長 ok）。純計算，不碰畫面。
//
// 每一項（牆壁、地板…）有好幾種樣式：前 free 種一開始就能用，其他的要自己選來解鎖。
//   期末考範圍內每熟練過 perPick 關，可以選 1 種（engine/mastery.js 的 everGood：熟練過就算，之後降級不收回）。不花歐巴幣、寶石。
// 紀錄（建設本 kind 'look'、coins 0，不用改 Apps Script，不寫日記）：
//   解鎖：key 'room-open-<項目>-<樣式>'（兩台裝置都按了同一種，只算一次）
//   換上：key 'room-set-<編號>-<項目>-<樣式>'，每一項用最晚的那一筆；沒換過就是第 1 種。
// 樣式清單在 config/home.json 的 styles，名字在 config/text.json 的 home.style。

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const int = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
const CODE = /^[a-z0-9]{1,14}$/;
const OPEN_KEY = /^room-open-([a-z0-9]{1,14})-([a-z0-9]{1,14})$/;
const SET_KEY = /^room-set-([a-z0-9]{1,14})-([a-z0-9]{1,14})-([a-z0-9]{1,14})$/;
const listOf = (b) => (Array.isArray(b) ? b : []);

/** config/home.json 的 styles → { free, perPick, items: { 項目: [{ code, … }] } }；代號亂寫、重複的拿掉，空的項目不要。furniture＋furnitureItems 是家具共用的清單 */
export function styleRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const items = {};
  const { furniture, furnitureItems, ...own } = r;
  for (const it of listOf(furnitureItems)) if (!own[it]) own[it] = furniture; // 每一樣家具用同一份清單，但分開選、分開解鎖
  for (const [item, list] of Object.entries(own)) {
    if (!CODE.test(item) || !Array.isArray(list)) continue;
    const seen = new Set();
    const ok = list.filter((s) => isObj(s) && CODE.test(String(s.code)) && !seen.has(s.code) && seen.add(s.code));
    if (ok.length) items[item] = ok;
  }
  return { free: int(r.free, 4, 1, 100), perPick: int(r.perPick, 1, 1, 100), items };
}

/** 這一種的設定；沒有這一種就回傳 null */
export const styleOf = (item, code, rules) => rules.items[item]?.find((s) => s.code === code) || null;

/** 選來解鎖的：Set('wall-stars')（清單裡沒有的、一開始就能用的不算） */
export function pickedStyles(builds, rules) {
  const out = new Set();
  for (const b of listOf(builds)) {
    const m = b?.kind === 'look' && typeof b.key === 'string' ? OPEN_KEY.exec(b.key) : null;
    if (m && (rules.items[m[1]] || []).findIndex((s) => s.code === m[2]) >= rules.free) out.add(m[1] + '-' + m[2]);
  }
  return out;
}

/** 這一種能不能用 */
export function styleOpen(item, code, builds, rules) {
  const i = (rules.items[item] || []).findIndex((s) => s.code === code);
  return i >= 0 && (i < rules.free || pickedStyles(builds, rules).has(item + '-' + code));
}

/**
 * 還可以選幾種。good：範圍內熟練過幾關、total：範圍內共幾關。
 * 回傳 { used, left, need }：left 是 0 時 need 是再熟練幾關能再選 1 種；關卡全部熟練過、沒得再選了 need 是 0
 */
export function stylePicks({ good = 0, total = 0 } = {}, builds, rules) {
  const used = pickedStyles(builds, rules).size;
  const left = Math.max(0, Math.floor(good / rules.perPick) - used);
  const goal = (used + 1) * rules.perPick;
  return { used, left, need: left > 0 || goal > total ? 0 : goal - good };
}

/** 現在用的樣式：{ wall: 'cream', floor: 'oak', … }（不能用的、清單裡沒有的不算） */
export function currentStyles(builds, rules) {
  const out = {};
  const at = {};
  for (const item of Object.keys(rules.items)) out[item] = rules.items[item][0].code;
  for (const b of listOf(builds)) {
    const m = b?.kind === 'look' && typeof b.key === 'string' ? SET_KEY.exec(b.key) : null;
    if (!m || !styleOpen(m[2], m[3], builds, rules)) continue;
    const old = at[m[2]];
    if (old && (b.at < old.at || (b.at === old.at && String(b.id) < String(old.id)))) continue;
    at[m[2]] = b;
    out[m[2]] = m[3];
  }
  return out;
}

/** 選一種來解鎖的紀錄；不能選（沒有這一種、已經能用、沒有次數）回傳 null */
export function openStyleRecord({ id, at, item, code, progress, builds, rules }) {
  if (!styleOf(item, code, rules) || styleOpen(item, code, builds, rules) || !stylePicks(progress, builds, rules).left) return null;
  return { id, at, kind: 'look', key: 'room-open-' + item + '-' + code, coins: 0, gems: {} };
}
/** 換上一種的紀錄；還不能用的回傳 null。seq 每次都要不一樣 */
export function setStyleRecord({ id, at, item, code, seq, builds, rules }) {
  const s = String(seq || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
  if (!s || !styleOpen(item, code, builds, rules)) return null;
  return { id, at, kind: 'look', key: 'room-set-' + s + '-' + item + '-' + code, coins: 0, gems: {} };
}
