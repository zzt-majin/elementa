// engine/diving.js
// 潛水衣（2026-12-17 家長 ok）。純計算，不碰畫面、不碰 three.js；數字在 config/toys.json 的 diving，文字在 text.json 的 dive。
//
//   開放：期末考範圍「熟練或精通」的關卡佔所有科目合起來 share（0.5）以上（和蓋房子同一個算法 engine/home.js 的 homeShare），
//     達到一次就永遠開放。跳祝賀卡按「認領」→ 建設本 kind 'item'、key 'item-diving'（和寶箱裡的道具一樣，coins 0，不用錢）。
//   玩法：在沙灘邊按快捷列（type 'dive'）下水，穿蛙鏡、潛水衣、氧氣筒在海上游；游到沙灘自動上岸。
//     潛水時不能用其他道具、小怪不出現；海洋寵物跟在後面游。
//   氧氣：有上線的那一天才加 perDay 秒（180＝3 分鐘），沒用完的留著，最多存 cap 秒（900＝5 天份）。
//     認領那一天也算（領了馬上可以玩）。只有在水裡才扣。
//     紀錄：建設本 kind 'place'、key 'dive-o2-YYYYMMDD-<base36時間>'、gems { s: 用掉幾秒 }（place 不算錢；水裡每 saveEvery 秒記一筆，上岸再記剩下的）。
//     「有上線的那一天」＝建設本有 login-YYYYMMDD／login-wait-YYYYMMDD，或有用氧氣的紀錄，再加上今天（正在玩）。
//   先練習再潛水（2027-01-01 家長）：每天（台灣時間）先通過 practice.levels 關才能下水。答對 practice.pass 以上算通過，
//     同一關只算 1 次；看作答紀錄算（practiceToday），不另外記。
//   寶箱：海上隨機浮出（最多 chest.max 個），碰到就打開，一半機率歐巴幣、一半寶石（五種平均），數量 chest.min～chest.max 之間。
//     紀錄：kind 'place'、key 'dive-box-<base36時間>'、coins 或 gems 是拿到的數量 → diveBonuses() 轉成錢包的收入。
//   日記：第一次潛水 kind 'place'、key 'play-diving'；第一次開寶箱看第一筆 dive-box-。
//   換顏色（2026-12-17 家長 ok）：造型室「🤿 潛水衣」頁，palettes 12 組（suit、stripe、tank、goggle），要先領潛水衣。
//     價錢和換公主造型一樣（salon.json 的 price：coins 歐巴幣＋gemCount 顆隨機寶石）。
//     紀錄：kind 'look'、key 'suit-<base36時間>-<第幾組>'（和滑板的 sk8- 一樣，不用改 Apps Script）。
import { dayOf } from './exam.js';
import { homeShare, needFor } from './home.js';
import { effectiveBuilds } from './build.js';
import { edgeR } from './island-shape.js';
import { canAfford } from './economy.js';
import { salonRules, nextGemForSalon } from './salon.js';

export const DIVE_CODE = 'diving';
export const FIRST_DIVE_KEY = 'play-diving';
export const O2_PREFIX = 'dive-o2-';
export const BOX_PREFIX = 'dive-box-';
const O2_KEY = /^dive-o2-(\d{8})-[0-9a-z]{1,12}$/;
const BOX_KEY = /^dive-box-[0-9a-z]{1,12}$/;
const LOGIN_KEY = /^login-(?:wait-)?(\d{8})$/;
export const SUIT_KEY_PREFIX = 'suit-';
const SUIT_KEY = /^suit-([0-9a-z]{1,10})-(\d{1,2})$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_SUIT = Object.freeze({ name: '海洋藍', suit: '#1e6fd9', stripe: '#ff8fb1', tank: '#ffd166', goggle: '#7fd8ff' });

export const DIVE_DEFAULTS = Object.freeze({
  share: 0.5, perDay: 180, cap: 900, warnAt: 30, saveEvery: 30, swim: 1.2,
  shoreIn: 0.95, edge: 1.35, enterOut: 7, landOut: 3.5, deepOut: 8, swimY: -1.05, resetAt: 0,
  practice: Object.freeze({ levels: 3, pass: 0.7 }),
  rescue: Object.freeze({ rise: 0.7, lift: 0.9, carry: 2.2, down: 0.7 }),
  chest: Object.freeze({ max: 3, every: Object.freeze([25, 40]), near: Object.freeze([8, 22]), min: 5, most: 15, gemShare: 0.5, touch: 1.8, firstAfter: 6, show: 5 }),
});

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, d, lo, hi) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
const int = (v, d, lo, hi) => Math.round(num(v, d, lo, hi));
const pair = (v, d, lo, hi) => {
  const a = Array.isArray(v) ? v.map((x) => num(x, NaN, lo, hi)) : [];
  return a.length === 2 && a.every(Number.isFinite) ? [Math.min(a[0], a[1]), Math.max(a[0], a[1])] : [...d];
};
const compact = (s) => String(s).replace(/-/g, '');

/** config/toys.json 的 diving → 規則 */
export function diveRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const c = isObj(r.chest) ? r.chest : {};
  const D = DIVE_DEFAULTS;
  const C = D.chest;
  const perDay = int(r.perDay, D.perDay, 10, 3600);
  const min = int(c.min, C.min, 1, 1000);
  return {
    share: num(r.share, D.share, 0, 1),
    perDay,
    cap: Math.max(perDay, int(r.cap, D.cap, 10, 36000)),
    warnAt: int(r.warnAt, D.warnAt, 0, 600),
    saveEvery: int(r.saveEvery, D.saveEvery, 5, 600),
    swim: num(r.swim, D.swim, 0.2, 5),
    shoreIn: num(r.shoreIn, D.shoreIn, 0.5, 1.2),
    edge: num(r.edge, D.edge, 1, 5),
    enterOut: num(r.enterOut, D.enterOut, 0.5, 30),
    landOut: num(r.landOut, D.landOut, 0, 20),
    deepOut: num(r.deepOut, D.deepOut, 0.5, 40),
    resetAt: Date.parse(r.resetAt) || D.resetAt, // 這個時間以前用掉的氧氣都不算（2027-01-01 手機游不出去，還給小孩）
    swimY: num(r.swimY, D.swimY, -3, 0),
    practice: { levels: int(r.practice?.levels, D.practice.levels, 0, 20), pass: num(r.practice?.pass, D.practice.pass, 0, 1) }, // levels 0 = 不用先練習
    rescue: (() => {
      const q = isObj(r.rescue) ? r.rescue : {};
      const Q = D.rescue;
      return { rise: num(q.rise, Q.rise, 0.1, 10), lift: num(q.lift, Q.lift, 0.1, 10), carry: num(q.carry, Q.carry, 0.2, 20), down: num(q.down, Q.down, 0.1, 10) };
    })(),
    chest: {
      max: int(c.max, C.max, 0, 10),
      every: pair(c.every, C.every, 1, 600),
      near: pair(c.near, C.near, 1, 200),
      min,
      most: Math.max(min, int(c.most, C.most, 1, 1000)),
      gemShare: num(c.gemShare, C.gemShare, 0, 1),
      touch: num(c.touch, C.touch, 0.3, 10),
      firstAfter: num(c.firstAfter, C.firstAfter, 0, 600),
      show: num(c.show, C.show, 1, 30), // 「你得到什麼」的卡片顯示幾秒
    },
    palettes: (() => {
      const list = (Array.isArray(r.palettes) ? r.palettes : [])
        .filter((p) => isObj(p) && HEX.test(String(p.suit)))
        .slice(0, 40)
        .map((p) => ({
          name: String(p.name || ''),
          suit: p.suit,
          stripe: HEX.test(String(p.stripe)) ? p.stripe : DEFAULT_SUIT.stripe,
          tank: HEX.test(String(p.tank)) ? p.tank : DEFAULT_SUIT.tank,
          goggle: HEX.test(String(p.goggle)) ? p.goggle : DEFAULT_SUIT.goggle,
        }));
      return list.length ? list : [{ ...DEFAULT_SUIT }];
    })(),
  };
}

/** 有沒有領潛水衣 */
export function hasSuit(builds = []) {
  return effectiveBuilds(builds).some((b) => b.kind === 'item' && b.key === 'item-' + DIVE_CODE);
}

/**
 * 能不能領：rows 是 examProgress() 的結果（所有科目）。
 * 回傳 { claimed, ready（達到門檻、還沒領）, share, good, total, need（還差幾關）, pct（現在幾 %，整數） }
 */
export function suitState(rows, builds, rules = diveRules()) {
  const s = homeShare(rows);
  const claimed = hasSuit(builds);
  const need = needFor(rules.share, s);
  return { claimed, ready: !claimed && s.total > 0 && need === 0, share: s.share, good: s.good, total: s.total, need, pct: Math.floor(s.share * 100 + 1e-9) };
}

/** 認領的建設紀錄（不用錢） */
export function claimRecord({ id, at = Date.now() } = {}) {
  return { id: id || 'dive-' + Math.floor(at).toString(36), at, kind: 'item', key: 'item-' + DIVE_CODE, coins: 0, gems: {} };
}

/** 第一次潛水（日記） */
export function firstDiveRecord({ id, at = Date.now() } = {}) {
  return { id: id || 'divefirst-' + Math.floor(at).toString(36), at, kind: 'place', key: FIRST_DIVE_KEY, coins: 0, gems: {} };
}

/** 用掉氧氣的紀錄（sec 秒，四捨五入；0 秒不用記，回傳 null） */
export function o2Record({ id, at = Date.now(), sec, timeZone = 'Asia/Taipei' } = {}) {
  const s = Math.round(Number(sec) || 0);
  if (s <= 0) return null;
  const t36 = Math.floor(at).toString(36);
  return { id: id || 'o2-' + t36, at, kind: 'place', key: O2_PREFIX + compact(dayOf(at, timeZone)) + '-' + t36, coins: 0, gems: { s: Math.min(s, 100000) } };
}

/**
 * 氧氣還有幾秒：照日子從早到晚算——有上線的那天先加 perDay（最多到 cap），再扣那天用掉的。
 * 認領那天以前的日子不算。回傳 { left, cap, perDay, full, todayUsed }
 */
export function o2Status({ builds = [], rules = diveRules(), now = Date.now(), timeZone = 'Asia/Taipei' } = {}) {
  const list = effectiveBuilds(builds);
  const claim = list.filter((b) => b.kind === 'item' && b.key === 'item-' + DIVE_CODE).map((b) => Number(b.at) || 0).sort((a, b) => a - b)[0];
  const out = { left: 0, cap: rules.cap, perDay: rules.perDay, full: false, todayUsed: 0 };
  if (claim === undefined) return out;
  const from = compact(dayOf(claim, timeZone));
  const today = compact(dayOf(now, timeZone));
  const online = new Set([today]);
  const used = new Map();
  for (const b of list) {
    if (b.kind === 'login') { const m = LOGIN_KEY.exec(b.key); if (m) online.add(m[1]); continue; }
    if (b.kind !== 'place') continue;
    const m = O2_KEY.exec(b.key);
    if (!m) continue;
    online.add(m[1]);
    if ((Number(b.at) || 0) < rules.resetAt) continue; // 有上線照樣加氧氣，用掉的還回去
    used.set(m[1], (used.get(m[1]) || 0) + Math.max(0, Math.floor(Number(b.gems?.s) || 0)));
  }
  let left = 0;
  for (const d of [...online].filter((x) => x >= from && x <= today).sort()) {
    left = Math.min(rules.cap, left + rules.perDay);
    left = Math.max(0, left - (used.get(d) || 0));
  }
  return { ...out, left, full: left >= rules.cap, todayUsed: used.get(today) || 0 };
}

/**
 * 今天通過幾關了（2027-01-01 家長：先練習再潛水）。history 是作答紀錄 [{ level, at, score, total, kind }]，
 * 只算測驗（kind 'level'，錯題重練、搶答賽、小怪不算），同一關只算 1 次。
 * 回傳 { need, done, left（還差幾關）, ok（可以下水） }
 */
export function practiceToday({ history = [], rules = diveRules(), now = Date.now(), timeZone = 'Asia/Taipei' } = {}) {
  const P = rules.practice;
  const today = dayOf(now, timeZone);
  const passed = new Set();
  for (const e of Array.isArray(history) ? history : []) {
    if (!e || e.kind !== 'level' || !(e.total > 0) || !(e.at <= now) || e.score / e.total < P.pass - 1e-9) continue;
    if (dayOf(e.at, timeZone) === today) passed.add(e.level);
  }
  const left = Math.max(0, P.levels - passed.size);
  return { need: P.levels, done: passed.size, left, ok: left === 0 };
}

/** 氧氣顯示成「2:05」 */
export function clockText(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/**
 * 寶箱裡有什麼：一半機率歐巴幣、一半寶石（gemKeys 五種平均），數量 min～most。
 * rand 是 0～1 的亂數（測試可以換）。回傳 { coins, gems }（其中一個有數字）
 */
export function rollChest(rand = Math.random, rules = diveRules(), gemKeys = []) {
  const C = rules.chest;
  const n = C.min + Math.min(C.most - C.min, Math.floor(rand() * (C.most - C.min + 1)));
  const keys = (Array.isArray(gemKeys) ? gemKeys : []).filter((k) => /^[a-z0-9-]{1,30}$/.test(k));
  if (keys.length && rand() < C.gemShare) {
    const k = keys[Math.min(keys.length - 1, Math.floor(rand() * keys.length))];
    return { coins: 0, gems: { [k]: n } };
  }
  return { coins: n, gems: {} };
}

/** 打開寶箱的建設紀錄 */
export function boxRecord({ id, at = Date.now(), coins = 0, gems = {} } = {}) {
  const t36 = Math.floor(at).toString(36);
  const g = {};
  for (const [k, v] of Object.entries(isObj(gems) ? gems : {})) { const n = Math.floor(Number(v)); if (/^[a-z0-9-]{1,30}$/.test(k) && n > 0) g[k] = n; }
  return { id: id || 'box-' + t36, at, kind: 'place', key: BOX_PREFIX + t36, coins: Math.max(0, Math.floor(Number(coins) || 0)), gems: g };
}

/** 寶箱紀錄 → 錢包的收入 [{ id, at, type: 'diveChest', coins, gems }] */
export function diveBonuses(builds = []) {
  return effectiveBuilds(builds)
    .filter((b) => b.kind === 'place' && BOX_KEY.test(b.key))
    .map((b) => ({ id: b.id, at: b.at, type: 'diveChest', coins: Math.max(0, Math.floor(Number(b.coins) || 0)), gems: { ...(b.gems || {}) } }));
}

/** 有沒有潛水過、開過寶箱（日記用） */
export function diveFirsts(builds = []) {
  const list = effectiveBuilds(builds).filter((b) => b.kind === 'place');
  const first = (test) => list.filter(test).sort((a, b) => a.at - b.at)[0] || null;
  return { dive: first((b) => b.key === FIRST_DIVE_KEY), box: first((b) => BOX_KEY.test(b.key)) };
}

/**
 * 在水裡的計時：每一格畫面叫 tick(dt)。
 * 回傳 { left（剩幾秒）, save（這次要記幾秒，0 就不用記）, warn（最後 warnAt 秒）, out（用完了，女神送回岸上） }
 * 上岸時叫 flush() 拿到還沒記的秒數。
 */
export function createO2Clock(startLeft, rules = diveRules()) {
  let left = Math.max(0, Number(startLeft) || 0);
  let unsaved = 0;
  return {
    get left() { return left; },
    tick(dt) {
      const d = Math.max(0, Math.min(left, Number(dt) || 0));
      left -= d;
      unsaved += d;
      let save = 0;
      if (unsaved >= rules.saveEvery || (left <= 0 && unsaved > 0)) { save = Math.round(unsaved); unsaved -= save; if (unsaved < 0) unsaved = 0; }
      return { left, save, warn: left > 0 && left <= rules.warnAt, out: left <= 0 };
    },
    flush() { const s = Math.round(unsaved); unsaved = 0; return s; },
  };
}

/**
 * 寶箱什麼時候出現：createChestTimer(rand) → tick(dt, open) 回傳要不要多放一個（open 是現在海上有幾個）。
 * 第一個在下水 firstAfter 秒後，之後每 every 秒（隨機）一個，最多 max 個。
 */
export function createChestTimer(rand = Math.random, rules = diveRules()) {
  const C = rules.chest;
  const gap = () => C.every[0] + rand() * (C.every[1] - C.every[0]);
  let wait = C.firstAfter;
  return {
    tick(dt, open = 0) {
      if (open >= C.max) return false;
      wait -= Math.max(0, Number(dt) || 0);
      if (wait > 0) return false;
      wait = gap();
      return true;
    },
  };
}

/**
 * 寶箱放哪裡：在小公主周圍 near 公尺之內、是海（isSea(x, z) 由畫面給）、不要太靠近別的寶箱。
 * 試 tries 次都找不到回傳 null。
 */
export function chestSpot({ x = 0, z = 0, isSea = () => true, others = [], rand = Math.random, rules = diveRules(), tries = 24 } = {}) {
  const [n0, n1] = rules.chest.near;
  for (let i = 0; i < tries; i++) {
    const a = rand() * Math.PI * 2;
    const d = n0 + rand() * (n1 - n0);
    const p = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
    if (!isSea(p.x, p.z)) continue;
    if (others.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < rules.chest.touch * 3)) continue;
    return p;
  }
  return null;
}

/** 碰到寶箱了嗎（回傳碰到的那一個的索引，沒有就 -1） */
export function touchedChest(x, z, chests = [], rules = diveRules()) {
  return chests.findIndex((c) => Math.hypot(c.x - x, c.z - z) <= rules.chest.touch);
}

/** 游泳速度：走路的 swim 倍（不跟滑板、飲料疊加） */
export const swimSpeed = (walk, rules = diveRules()) => Math.max(0, Number(walk) || 0) * rules.swim;

// ---------- 第二段（畫面用的計算，2026-12-17） ----------
// 島的寫法和 avatar/walk.js 的 grounds 一樣：{ cx, cz, r（走路範圍的半徑）, shape }，邊緣 = edgeR(g, x, z)。

/** 群島中心（所有島的平均位置）和最遠能游到多遠：最外面那座島的距離 + 島半徑 × edge */
export function seaBounds(islands = [], rules = diveRules()) {
  const list = (Array.isArray(islands) ? islands : []).filter((g) => g && Number.isFinite(g.cx) && Number.isFinite(g.cz) && g.r > 0);
  if (!list.length) return { cx: 0, cz: 0, r: 0 };
  const cx = list.reduce((a, g) => a + g.cx, 0) / list.length;
  const cz = list.reduce((a, g) => a + g.cz, 0) / list.length;
  const r = Math.max(...list.map((g) => Math.hypot(g.cx - cx, g.cz - cz) + g.r * rules.edge));
  return { cx, cz, r };
}

/** 游到哪座島的岸邊了（離走路範圍的邊 pad 公尺以內）：回傳那座島，沒有就 null */
export function shoreHit(p, islands = [], pad = 0) {
  for (const g of islands) if (g && Math.hypot(p.x - g.cx, p.z - g.cz) <= edgeR(g, p.x, p.z) + pad) return g;
  return null;
}

const towards = (g, p) => {
  const dx = p.x - g.cx;
  const dz = p.z - g.cz;
  const d = Math.hypot(dx, dz);
  return d > 1e-6 ? { x: dx / d, z: dz / d } : { x: 0, z: 1 };
};
/** 從島中心往 p 的方向、離中心 edgeR × k + add 的點 */
function alongEdge(g, p, k, add = 0) {
  const u = towards(g, p);
  const e = edgeR(g, g.cx + u.x, g.cz + u.z);
  return { x: g.cx + u.x * (e * k + add), z: g.cz + u.z * (e * k + add), heading: Math.atan2(-u.x, -u.z) };
}
/** 上岸站的地方：走路範圍邊緣 × shoreIn（臉朝島中間） */
export const landSpot = (p, g, rules = diveRules()) => alongEdge(g, p, rules.shoreIn);
/** 下水的地方：沙灘邊再往外 enterOut 公尺（臉朝海） */
export function waterSpot(p, g, rules = diveRules()) {
  const s = alongEdge(g, p, 1, rules.enterOut);
  return { x: s.x, z: s.z, heading: s.heading + Math.PI };
}
/** 最近的沙灘（女神送回去）：回傳 { g, land（上岸的點）, sea（女神站的海上，水線外 1 公尺）, dist } 或 null */
export function nearestShore(p, islands = [], rules = diveRules()) {
  let best = null;
  for (const g of islands) {
    if (!g) continue;
    const dist = Math.hypot(p.x - g.cx, p.z - g.cz) - edgeR(g, p.x, p.z);
    if (!best || dist < best.dist) best = { g, dist };
  }
  if (!best) return null;
  return { ...best, land: landSpot(p, best.g, rules), sea: alongEdge(best.g, p, 1, rules.landOut + 1) };
}
/** 離走路範圍的邊 edge 公尺時，小公主的高度：水線（landOut）浮在水面，越往外越深，deepOut 以外是 swimY（2027-01-01，以前會埋在沙子裡） */
export function swimHeight(edge, rules = diveRules()) {
  const span = Math.max(0.5, rules.deepOut - rules.landOut);
  return rules.swimY * Math.max(0, Math.min(1, (edge - rules.landOut) / span));
}
/** 在不在外圈邊界裡面（寶箱只放在海上、群島範圍內） */
export const insideSea = (x, z, bounds, margin = 0) => Math.hypot(x - bounds.cx, z - bounds.cz) <= bounds.r - margin;

/** 女神送回岸上的進度：t 秒 → { phase: 'rise'|'lift'|'carry'|'down'|'done', k（這一段 0～1）, carry（搬運 0～1） } */
export function rescuePhase(t, rules = diveRules()) {
  const R = rules.rescue;
  const ends = [['rise', R.rise], ['lift', R.lift], ['carry', R.carry], ['down', R.down]];
  let at = Math.max(0, Number(t) || 0);
  for (const [phase, len] of ends) {
    if (at < len) return { phase, k: at / len, carry: phase === 'carry' ? at / len : phase === 'down' ? 1 : 0 };
    at -= len;
  }
  return { phase: 'done', k: 1, carry: 1 };
}

/** 游泳的動作狀態 */
export const createSwimState = () => ({ t: 0, moving: 0 });
/**
 * 游泳姿勢（和 avatar/princess.js 的 animate(dt, speed, pose) 一樣的欄位）：
 * 游的時候手往前划、腳往後上下踢；停著的時候手往兩邊輕輕撥水、腳慢慢踢（踩水）。
 */
export function swimPose(state, dt, speed = 0) {
  const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
  state.t += step;
  state.moving += (((Number(speed) || 0) > 0.2 ? 1 : 0) - state.moving) * Math.min(1, step * 5);
  const m = state.moving;
  const t = state.t;
  const kick = Math.sin(t * (4 + m * 6));
  const paddle = Math.sin(t * (2.2 + m * 3));
  const mix = (a, b) => a + (b - a) * m;
  return {
    bodyY: Math.sin(t * 2.2) * 0.02,
    headX: mix(-0.05, -0.18),
    headZ: Math.sin(t * 1.3) * 0.03,
    hairBackX: mix(0.15, 0.4),
    hairBackZ: 0,
    skirtZ: 0,
    legLX: mix(0.15, 0.55) + kick * mix(0.2, 0.35),
    legRX: mix(0.15, 0.55) - kick * mix(0.2, 0.35),
    kneeLX: mix(0.2, 0.15) + Math.max(0, kick) * 0.25,
    kneeRX: mix(0.2, 0.15) + Math.max(0, -kick) * 0.25,
    armLX: mix(-0.35, -1.35) + paddle * mix(0.15, 0.4),
    armRX: mix(-0.35, -1.35) - paddle * mix(0.15, 0.4),
    armLZ: mix(-0.95, -0.3) + paddle * mix(0.18, 0.05),
    armRZ: mix(0.95, 0.3) + paddle * mix(0.18, 0.05),
    elbowLX: mix(-0.4, -0.55),
    elbowRX: mix(-0.4, -0.55),
    elbowLZ: 0.1,
    elbowRZ: -0.1,
    blink: false,
  };
}

// ---------- 潛水衣顏色（造型室，2026-12-17） ----------
/** 建設本的一筆是不是換潛水衣顏色；是的話回傳第幾組，不是回傳 -1 */
export function suitColorOf(b) {
  if (!b || b.kind !== 'look' || typeof b.key !== 'string') return -1;
  const m = SUIT_KEY.exec(b.key);
  return m ? Number(m[2]) : -1;
}
/** 換過幾次潛水衣顏色（照時間） */
export function suitColorHistory(builds) {
  return effectiveBuilds(Array.isArray(builds) ? builds : []).filter((b) => suitColorOf(b) >= 0).sort((a, b) => a.at - b.at);
}
/** 現在是第幾組（最後一次換的；沒換過是 0；超過組數也回 0） */
export function currentSuitColor(builds, rules = diveRules()) {
  const h = suitColorHistory(builds);
  const n = h.length ? suitColorOf(h[h.length - 1]) : 0;
  return n >= 0 && n < rules.palettes.length ? n : 0;
}
/** 現在穿的顏色（給 3D 和小圖用）：{ suit, stripe, tank, goggle } */
export function suitColors(builds, rules = diveRules()) {
  const { name, ...c } = rules.palettes[currentSuitColor(builds, rules)] || DEFAULT_SUIT; // eslint-disable-line no-unused-vars
  return c;
}
/** 換一次顏色的價錢：和換公主造型一樣，隨機寶石照換潛水衣顏色的次數輪 */
export function suitColorPrice({ kid = '', builds = [], salon } = {}) {
  const r = salon || salonRules({});
  const count = suitColorHistory(builds).length;
  const gemCode = nextGemForSalon({ kid: kid + '|suit', count, rules: r });
  const gemCount = r.price.gemCount;
  return { coins: r.price.coins, gems: gemCount > 0 && gemCode ? { [gemCode]: gemCount } : {}, gemCode, gemCount, count };
}
/** 造型室「潛水衣」能不能換：'locked'（沒登入）、'notOwned'（還沒領潛水衣）、'ready'、'short'（short 是還差多少） */
export function suitColorState({ kid = '', wallet = { coins: 0, gems: {} }, builds = [], salon } = {}) {
  const price = suitColorPrice({ kid, builds, salon });
  if (!kid) return { state: 'locked', price, short: { coins: 0, gems: {} } };
  if (!hasSuit(builds)) return { state: 'notOwned', price, short: { coins: 0, gems: {} } };
  const check = canAfford({ coins: wallet?.coins || 0, gems: wallet?.gems || {} }, price);
  return { state: check.ok ? 'ready' : 'short', price, short: check.short };
}
/** 換潛水衣顏色的建設本紀錄；existing 裡有同樣的 key 就把時間往後挪 1 毫秒 */
export function suitColorRecord({ id, at = Date.now(), palette, price, rules = diveRules(), existing = [] } = {}) {
  const n = Math.floor(Number(palette));
  if (!(n >= 0 && n < rules.palettes.length && n < 100)) return null;
  const used = new Set((Array.isArray(existing) ? existing : []).map((b) => b?.key));
  let t = Math.floor(Number(at)) || Date.now();
  let key = SUIT_KEY_PREFIX + t.toString(36) + '-' + n;
  while (used.has(key)) { t += 1; key = SUIT_KEY_PREFIX + t.toString(36) + '-' + n; }
  const gems = {};
  for (const [k, v] of Object.entries(isObj(price?.gems) ? price.gems : {})) { const g = Math.floor(Number(v)); if (g > 0) gems[k] = g; }
  return { id: String(id || ''), at: t, kind: 'look', key, coins: Math.max(0, Math.floor(Number(price?.coins)) || 0), gems };
}
