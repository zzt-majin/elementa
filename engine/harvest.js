// engine/harvest.js
// 砍樹、撿粉紅石頭、木材和石材、樹和石頭長回來（2026-11-29 家長決定）。純邏輯，不碰畫面、不含小孩名字。
//
// 木材和石材記在建設本（engine/build.js）：
//   kind 'harvest'：撿到的，gems 是 { wood: 30, stone: 10 }（這裡的 gems 是「拿到」，不是花掉），coins 0，key 'harvest-<編號>'。
//     每砍一棵、撿一顆不各記一筆（試算表會太多列）：先放在這台裝置的「袋子」（bag），滿 flushCount 次或過了 flushSeconds 秒再記成一筆。
//   kind 'craft'：之後用魔杖蓋建築花掉的，gems 是 { wood: 500, stone: 500 }。
//   這兩種都不算進歐巴幣和寶石（world/main.js 算錢包時跳過），木材和石材由 materialsOf 另外算。
//
// 樹和石頭哪些被砍掉了、玩了多久，只記在這台裝置（nature 狀態），不上傳：換裝置的話樹都在。
// 「有在玩」= 網頁在最前面，而且最近 activeWindow 秒內有按鍵盤、滑鼠或觸控（掛著不動、切到別的分頁、拜訪對方都不算）。
import { edgeK } from './island-shape.js';

export const MATERIALS = ['wood', 'stone'];
export const NOT_MONEY = new Set(['harvest', 'craft', 'place']); // 這幾種不算歐巴幣和寶石
/** 三樣工具都拿到才能用魔杖蓋建築 */
export const TOOLS = ['axe', 'shovel', 'wand'];

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** config/toys.json 的 harvest → 規則；數字不合理就用預設 */
export function harvestRules(raw = {}) {
  const h = isObj(raw) ? raw : {};
  return {
    hits: Math.round(num(h.hits, 3, 1, 10)), // 砍幾下樹才倒
    hitSeconds: num(h.hitSeconds, 0.45, 0.1, 3), // 一下多久
    wood: Math.round(num(h.wood, 10, 1, 1000)),
    stone: Math.round(num(h.stone, 10, 1, 1000)),
    cap: Math.round(num(h.cap, 2000, 0, 1000000)), // 木材、石材各自的上限（0 = 不限）
    stonesPerIsland: Math.round(num(h.stonesPerIsland, 6, 0, 30)),
    reach: num(h.reach, 1.4, 0.3, 5), // 離樹（石頭）邊緣多近會跳「砍樹」
    treeEvery: num(h.treeEvery, 120, 5, 86400), // 每玩幾秒長回一棵樹
    stoneEvery: num(h.stoneEvery, 180, 5, 86400),
    treeDaily: Math.round(num(h.treeDaily, 20, 0, 1000)), // 一天最多長回幾棵
    stoneDaily: Math.round(num(h.stoneDaily, 15, 0, 1000)),
    activeWindow: num(h.activeWindow, 60, 5, 3600),
    growSeconds: num(h.growSeconds, 10, 0.5, 120), // 小樹苗長大要幾秒
    flushCount: Math.round(num(h.flushCount, 10, 1, 200)),
    flushSeconds: num(h.flushSeconds, 120, 5, 3600),
  };
}

/**
 * 木材（kind 'tree'）或石材（kind 'stone'）是不是已經到上限，不能再砍、再撿了（2026-12-10）。
 * mats：materialsOf 的 { wood, stone }（現在有的，含袋子、扣過海洋寵物的飯）。cap 0 = 不限。
 */
export function harvestFull(mats, kind, rules) {
  const cap = Number(rules?.cap) || 0;
  if (cap <= 0) return false;
  const mat = kind === 'tree' || kind === 'wood' ? 'wood' : 'stone';
  return (Number(mats?.[mat]) || 0) >= cap;
}

/** 撿到的木材石材：建設本的一筆（數字都是 0 就回傳 null） */
export function harvestRecord({ id, at, wood = 0, stone = 0 }) {
  const gems = {};
  const w = Math.max(0, Math.round(Number(wood) || 0));
  const s = Math.max(0, Math.round(Number(stone) || 0));
  if (w) gems.wood = w;
  if (s) gems.stone = s;
  if (!w && !s || !/^[\w-]{1,40}$/.test(String(id || ''))) return null;
  return { id, at, kind: 'harvest', key: 'harvest-' + String(id).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 50), coins: 0, gems };
}

/**
 * 現在有多少木材、石材：建設本裡撿到的 − 蓋建築花掉的，再加上袋子裡還沒記的。
 * builds：effectiveBuilds()；bag：{ wood, stone }。回傳 { wood, stone }
 */
export function materialsOf(builds, bag = null) {
  const out = { wood: 0, stone: 0 };
  for (const b of Array.isArray(builds) ? builds : []) {
    const sign = b?.kind === 'harvest' ? 1 : b?.kind === 'craft' ? -1 : 0;
    if (!sign) continue;
    for (const m of MATERIALS) out[m] += sign * Math.max(0, Math.floor(Number(b.gems?.[m])) || 0);
  }
  for (const m of MATERIALS) out[m] += Math.max(0, Math.floor(Number(bag?.[m])) || 0);
  return out;
}

/** 斧頭、鏟子、魔杖是不是都拿到了（owned：engine/toys.js 的 ownedItems） */
export const toolsReady = (owned) => TOOLS.every((t) => (owned || []).includes(t));

/**
 * 日記：三樣都拿到的那一刻（最後一樣收下的時間）。回傳 { at } 或 null。
 * builds：effectiveBuilds()
 */
export function wandReadyAt(builds) {
  let at = 0;
  for (const t of TOOLS) {
    const b = (builds || []).find((x) => x.kind === 'item' && x.key === 'item-' + t);
    if (!b) return null;
    at = Math.max(at, b.at);
  }
  return { at };
}

/** 袋子：還沒記到建設本的木材石材。{ wood, stone, n（幾次）, since（第一次放進去的時間，毫秒） } */
export function cleanBag(raw) {
  const b = isObj(raw) ? raw : {};
  const n = (v) => Math.max(0, Math.floor(Number(v)) || 0);
  return { wood: n(b.wood), stone: n(b.stone), n: n(b.n), since: n(b.since) };
}
/** 放進袋子；回傳新的袋子 */
export function addToBag(bag, kind, amount, now) {
  const b = cleanBag(bag);
  if (!MATERIALS.includes(kind)) return b;
  b[kind] += Math.max(0, Math.floor(Number(amount)) || 0);
  b.n += 1;
  if (!b.since) b.since = now;
  return b;
}
/** 袋子要不要記成一筆了（滿 flushCount 次、或放了 flushSeconds 秒） */
export function bagDue(bag, now, rules) {
  const b = cleanBag(bag);
  if (!b.wood && !b.stone) return false;
  return b.n >= rules.flushCount || now - b.since >= rules.flushSeconds * 1000;
}

/**
 * 樹和石頭：哪些被砍掉、玩了多久。state（存在這台裝置）：
 *   { day: '2026-11-29', grown: { tree: 3, stone: 1 }（今天長回幾個）, clock: { tree: 秒, stone: 秒 },
 *     cut: [{ id, kind: 'tree'|'stone', at }]（被砍掉的，照順序） }
 */
export function cleanNature(raw) {
  const s = isObj(raw) ? raw : {};
  const n = (v) => Math.max(0, Number(v) || 0);
  const cut = (Array.isArray(s.cut) ? s.cut : [])
    .filter((c) => isObj(c) && /^[\w:.-]{1,60}$/.test(String(c.id || '')) && (c.kind === 'tree' || c.kind === 'stone'))
    .map((c) => ({ id: String(c.id), kind: c.kind, at: n(c.at) }));
  const seen = new Set();
  return {
    day: typeof s.day === 'string' ? s.day : '',
    grown: { tree: n(s.grown?.tree), stone: n(s.grown?.stone) },
    clock: { tree: n(s.clock?.tree), stone: n(s.clock?.stone) },
    cut: cut.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true))),
  };
}

/** 砍掉／撿走一個：回傳新的狀態（已經砍掉的不重複） */
export function cutOne(state, id, kind, now) {
  const s = cleanNature(state);
  if (!s.cut.some((c) => c.id === id)) s.cut.push({ id, kind, at: now });
  return s;
}

/**
 * 玩了 dt 秒：有在玩（active）才算。每滿 treeEvery 秒長回最早被砍的一棵樹（石頭一樣），
 * 一天最多 treeDaily 棵。沒有被砍掉的就不累積（不會一砍就馬上長回來）。換一天重新算今天長了幾個。
 * blocked(id)：那個位置現在不能長（之後蓋了建築），就換下一個。
 * 回傳 { state, grew: [{ id, kind }] }
 */
export function tickNature(state, { dt, active, day, rules, blocked = () => false }) {
  const s = cleanNature(state);
  if (s.day !== day) { s.day = day; s.grown = { tree: 0, stone: 0 }; }
  const grew = [];
  if (!active || !(dt > 0)) return { state: s, grew };
  const step = Math.min(dt, 5); // 分頁睡著再醒來，一次最多算 5 秒
  for (const kind of ['tree', 'stone']) {
    const every = kind === 'tree' ? rules.treeEvery : rules.stoneEvery;
    const daily = kind === 'tree' ? rules.treeDaily : rules.stoneDaily;
    const waiting = s.cut.filter((c) => c.kind === kind && !blocked(c.id));
    if (!waiting.length || s.grown[kind] >= daily) { s.clock[kind] = 0; continue; }
    s.clock[kind] += step;
    if (s.clock[kind] >= every) {
      s.clock[kind] -= every;
      const c = waiting[0];
      s.cut = s.cut.filter((x) => x.id !== c.id);
      s.grown[kind] += 1;
      grew.push({ id: c.id, kind });
    }
  }
  return { state: s, grew };
}

/** 現在算不算「有在玩」：網頁在最前面，而且最近 activeWindow 秒內有動作（now、lastInput 都是毫秒） */
export const isActive = ({ visible, now, lastInput, rules }) => !!visible && now - lastInput <= rules.activeWindow * 1000;

/**
 * 粉紅石頭放哪裡（島自己的座標）：散在草地上，不放在小村子裡、不擋橋要接過來的路、不和樹疊在一起。
 * 照島的代號算，每次都一樣。shape：島的形狀（engine/island-shape.js，沒有就是圓）。avoid：[{ x, z, r }]；paths：[{ x, z, half }]（和 world/islands.js 一樣）
 * 回傳 [{ x, z, k（大小） }]
 */
export function stoneSpots({ code, grassR, shape = null, count, village = 6, avoid = [], paths = [] }) {
  const out = [];
  let seed = 7;
  for (const ch of String(code)) seed = (seed * 31 + ch.charCodeAt(0)) % 100003;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let tries = 0; out.length < count && tries < 400; tries++) {
    const a = rand() * Math.PI * 2;
    const d = grassR * (0.3 + 0.5 * rand()) * edgeK(shape, Math.sin(a), Math.cos(a)); // 島的形狀（2026-12-12）
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    if (Math.hypot(x, z) < village) continue;
    if (paths.some((p) => { const t = x * p.x + z * p.z; return t > 0 && Math.abs(-x * p.z + z * p.x) < p.half + 2; })) continue;
    if (avoid.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.6)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
    out.push({ x, z, k: 0.8 + 0.4 * rand() });
  }
  return out;
}

/**
 * 平板／滑鼠點擊自動砍樹或挖石頭（2026-12-03 家長需求）：
 * 依手上拿的工具（axe → 樹、shovel → 石頭）、直接點到的目標 id（hitId）或點擊地面座標（point），
 * 從可採集目標清單（targets）挑出對應的樹或石頭；不符條件時回傳 null。
 */
export function pickTapHarvest({ held, hitId = '', point = null, targets = [], snapRadius = 1.0 } = {}) {
  const want = held === 'axe' ? 'tree' : held === 'shovel' ? 'stone' : '';
  if (!want || !Array.isArray(targets) || !targets.length) return null;
  if (hitId) {
    const exact = targets.find((t) => t && t.id === hitId && t.kind === want);
    if (exact) return exact;
  }
  if (point && Number.isFinite(point.x) && Number.isFinite(point.z)) {
    let best = null;
    let bestD = Infinity;
    for (const t of targets) {
      if (!t || t.kind !== want) continue;
      const d = Math.hypot(t.x - point.x, t.z - point.z);
      const maxD = (Number(t.r) || 0.5) + snapRadius;
      if (d <= maxD && d < bestD) { best = t; bestD = d; }
    }
    if (best) return best;
  }
  return null;
}
