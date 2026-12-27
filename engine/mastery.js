// engine/mastery.js
// 熟練度（2026-12-01 家長決定）：一關一個熟練度，看最近 3 次的作答紀錄。純計算，不碰畫面、不含小孩名字。
//
//   還沒練 none   ：沒寫過
//   不熟   weak   ：最近 3 次平均答對不到 7 成，或常常時間到（最近 3 次有 2 次以上）
//   練習中 learning：平均 7～9 成
//   熟練   good   ：平均 9 成以上
//   精通   master ：最近 3 次都全對，而且時間都用不到限時的 7 成
//   熟練、精通 14 天沒寫 → 降一級，stale = true（畫面寫「該複習了」）
//
// 一筆紀錄（engine/economy.js 的 cleanEntry）：{ at, score, total, timeUp, used?, limit? }
// used（用了幾秒）：這台裝置交的卷有；從試算表合併來的舊紀錄可能沒有（Apps Script 換新版以後就有）。
// 沒有 used 時，「時間用不到 7 成」改成只看「沒有時間到」。
// limit（限時幾秒）：沒有時由外面的 limitOf(entry, 前面的紀錄) 算（關卡的限時 × 那一次的折扣）。

export const RANKS = ['none', 'weak', 'learning', 'good', 'master'];

export const MASTERY_DEFAULTS = {
  recent: 3, // 看最近幾次
  weakBelow: 0.7, // 平均不到 7 成：不熟
  goodFrom: 0.9, // 平均 9 成以上：熟練
  timeUpWeak: 2, // 最近幾次裡時間到幾次以上：不熟
  masterTime: 0.7, // 精通：用時不到限時的幾成
  staleDays: 14, // 熟練、精通幾天沒寫降一級
  bonus: 10, // 不熟、該複習了：正常歐巴幣以外多給
  perfectBonus: 10, // 全對再多給
  recommend: 3, // 每天推薦幾關
};

/** 把 config/economy.json 的 mastery 讀成規則；亂填就用預設 */
export function masteryRules(raw = {}) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const D = MASTERY_DEFAULTS;
  const num = (v, min, max, d) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
  const out = {
    recent: Math.round(num(r.recent, 1, 20, D.recent)),
    weakBelow: num(r.weakBelow, 0, 1, D.weakBelow),
    goodFrom: num(r.goodFrom, 0, 1, D.goodFrom),
    timeUpWeak: Math.round(num(r.timeUpWeak, 0, 20, D.timeUpWeak)),
    masterTime: num(r.masterTime, 0, 1, D.masterTime),
    staleDays: num(r.staleDays, 0, 3650, D.staleDays),
    bonus: Math.round(num(r.bonus, 0, 1000, D.bonus)),
    perfectBonus: Math.round(num(r.perfectBonus, 0, 1000, D.perfectBonus)),
    recommend: Math.round(num(r.recommend, 0, 20, D.recommend)),
  };
  if (out.goodFrom < out.weakBelow) { out.weakBelow = D.weakBelow; out.goodFrom = D.goodFrom; }
  return out;
}

/** 比較等級：weak < learning < good < master（none 最低） */
export const rankIndex = (rank) => Math.max(0, RANKS.indexOf(rank));

/**
 * 一關的熟練度。list：這一關的作答（只要測驗，不含錯題重練、搶答賽），舊到新排好，只看 at 在 now 以前的。
 * limitOf(entry, before)：這一次的限時（秒）；before 是它前面的紀錄。不給就只用 entry.limit。
 * 回傳 { rank, base, stale, avg, n, last }：rank 是畫面顯示的等級（14 天沒寫已經降一級），base 是沒降之前的。
 */
export function masteryOf(list, { now = Date.now(), rules, limitOf } = {}) {
  const R = rules || MASTERY_DEFAULTS;
  const all = (Array.isArray(list) ? list : []).filter((e) => e && Number.isFinite(e.at) && e.at <= now && e.total > 0);
  if (!all.length) return { rank: 'none', base: 'none', stale: false, avg: 0, n: 0, last: 0 };
  const recent = all.slice(-R.recent);
  const avg = recent.reduce((s, e) => s + Math.min(1, e.score / e.total), 0) / recent.length;
  const timeUps = recent.filter((e) => e.timeUp).length;
  let base;
  if (avg < R.weakBelow || (R.timeUpWeak > 0 && timeUps >= R.timeUpWeak)) base = 'weak';
  else if (avg < R.goodFrom) base = 'learning';
  else base = 'good';
  if (base === 'good' && recent.length >= R.recent && recent.every((e) => e.score >= e.total && fast(e, all, R, limitOf))) base = 'master';
  const last = all[all.length - 1].at;
  const stale = (base === 'good' || base === 'master') && R.staleDays > 0 && now - last >= R.staleDays * 86400000;
  const rank = stale ? RANKS[rankIndex(base) - 1] : base;
  return { rank, base, stale, avg, n: all.length, last };
}

/** 這一次的時間有沒有用不到限時的 7 成；不知道用時就看有沒有時間到 */
function fast(e, all, R, limitOf) {
  if (e.timeUp) return false;
  if (!Number.isFinite(e.used)) return true;
  let limit = Number.isFinite(e.limit) && e.limit > 0 ? e.limit : NaN;
  if (!Number.isFinite(limit) && limitOf) limit = Number(limitOf(e, all.slice(0, all.indexOf(e))));
  if (!Number.isFinite(limit) || limit <= 0) return true;
  return e.used < limit * R.masterTime;
}

/**
 * 想升到精通要多快（2026-12-24）：開始寫之前寫給小孩看。limit 是這一次的限時（秒）。
 * 回傳 { sec: 不到幾秒就寫完, left: 照這樣再寫幾次 }；已經精通了回傳 null
 */
export function masterGoal(list, { now = Date.now(), rules, limitOf, limit } = {}) {
  const R = rules || MASTERY_DEFAULTS;
  if (!(limit > 0) || masteryOf(list, { now, rules: R, limitOf }).rank === 'master') return null;
  const all = (Array.isArray(list) ? list : []).filter((e) => e && Number.isFinite(e.at) && e.at <= now && e.total > 0);
  let ok = 0;
  while (ok < all.length && ok < R.recent - 1 && all[all.length - 1 - ok].score >= all[all.length - 1 - ok].total && fast(all[all.length - 1 - ok], all, R, limitOf)) ok += 1;
  return { sec: Math.ceil(Math.round(limit * R.masterTime * 1000) / 1000), left: R.recent - ok };
}

/**
 * 同一關今天寫了好幾次還沒熟練：成績畫面建議先看學習卡、明天再寫（2026-12-25，只是建議，不會擋）。
 * today：今天寫了幾次（含這一次）；after：寫滿幾次才提醒（0 = 不提醒）；rank：寫完以後的等級；perfect：這次全對
 * 回傳 ''（不用提醒）、'cards'（先看學習卡）、'perfect'（這次全對，明天再寫一次）
 */
export function restKind({ today = 0, after = 0, rank = 'none', perfect = false } = {}) {
  if (!(after > 0) || today < after || rankIndex(rank) >= rankIndex('good')) return '';
  return perfect ? 'perfect' : 'cards';
}

/**
 * 這一關是不是「已經全對了，不用再寫」（2026-12-26 家長要的提醒）：最後一次全對，而且已經熟練；或今天才剛全對過。
 * 該複習了（14 天沒寫）的不算，要讓小孩複習。list 是這一關的作答（舊到新），m 是 masteryOf 的結果，dayStart 是今天一早。
 */
export function alreadyPerfect({ list = [], m = null, dayStart = Infinity } = {}) {
  const last = list[list.length - 1];
  if (!last || !(last.total > 0) || last.score < last.total || !m || m.stale) return false;
  return rankIndex(m.rank) >= rankIndex('good') || last.at >= dayStart;
}

/** 這個等級寫「不熟」或「該複習了」：做這一關會多給歐巴幣 */
export const needsBonus = (m) => !!m && (m.rank === 'weak' || m.stale);

/**
 * 每天推薦幾關最弱的。items：[{ id, m: masteryOf() 的結果（用「今天一早」算，整天不變） }]，照關卡清單的順序。
 * 順序：不熟／該複習了（平均低的先）→ 練習中（平均低的先）→ 還沒練。熟練、精通不推薦。
 * keepNew（2026-12-04 探險新關卡）：至少留幾個名額給還沒寫過的關（排最前面，回傳多 isNew: true）。
 * 回傳 [{ id, bonus: 會不會多給錢 }]
 */
export function recommend(items, rules, { keepNew = 0 } = {}) {
  const R = rules || MASTERY_DEFAULTS;
  const order = (x) => (needsBonus(x.m) ? 0 : x.m.rank === 'learning' ? 1 : x.m.rank === 'none' ? 2 : 9);
  const sorted = (Array.isArray(items) ? items : [])
    .map((x, i) => ({ ...x, i }))
    .filter((x) => order(x) < 9)
    .sort((a, b) => order(a) - order(b) || (order(a) < 2 ? a.m.avg - b.m.avg : 0) || a.i - b.i);
  const n = R.recommend;
  let pick = sorted.slice(0, n);
  // 探險新關卡（2026-12-04）：至少留 keepNew 個名額給還沒寫過的關，而且放在最前面
  const want = Math.min(Math.max(0, keepNew), n);
  if (want > 0) {
    const isNew = (x) => x.m.rank === 'none';
    const newsIn = pick.filter(isNew);
    const extra = want > newsIn.length ? sorted.filter((x) => isNew(x) && !pick.includes(x)).slice(0, want - newsIn.length) : [];
    const olds = pick.filter((x) => !isNew(x)).slice(0, n - newsIn.length - extra.length);
    pick = [...newsIn, ...extra, ...olds];
  }
  return pick.map((x) => (want > 0 && x.m.rank === 'none' ? { id: x.id, bonus: needsBonus(x.m), isNew: true } : { id: x.id, bonus: needsBonus(x.m) }));
}

/** 測驗塔關卡排序權重（2026-12-01 家長決定）：今天推薦 → 練習中 → 還沒做 → 不熟 → 熟練 → 精通 */
const TOWER_RANK_ORDER = { learning: 1, none: 2, weak: 3, good: 4, master: 5 };

/**
 * 依測驗塔優先順序排列關卡清單（純計算，不更動原陣列）。
 * 順序：今天推薦（依 recommend 順序，不熟／該複習了最前）→ 練習中 → 還沒做 → 不熟 → 熟練 → 精通 → 尚未出題（ready: false）。
 * 同一區內保留原本的單元與關卡順序。
 * @param {Array<{ id: string, m?: { rank?: string, stale?: boolean }, ready?: boolean }>} items
 * @param {Array<string | { id: string }>} recList recommend() 回傳的今天推薦清單
 */
export function sortTowerLevels(items, recList = []) {
  const recIndex = new Map();
  for (let i = 0; i < (Array.isArray(recList) ? recList.length : 0); i++) {
    const x = recList[i];
    const id = typeof x === 'string' ? x : x?.id;
    if (id && !recIndex.has(id)) recIndex.set(id, i);
  }
  const bucket = (x) => {
    if (x?.ready === false) return 9;
    if (recIndex.has(x?.id)) return 0;
    const rank = x?.m?.rank || 'none';
    return TOWER_RANK_ORDER[rank] ?? 6;
  };
  return (Array.isArray(items) ? items : [])
    .map((item, idx) => ({ item, idx, b: bucket(item) }))
    .sort((a, b) => {
      if (a.b !== b.b) return a.b - b.b;
      if (a.b === 0) return recIndex.get(a.item.id) - recIndex.get(b.item.id);
      return a.idx - b.idx;
    })
    .map((x) => x.item);
}

/**
 * 升級的時刻（給日記和祝賀）：依序看每一次作答，等級比前一次高就記一筆（從「還沒練」升上來的不算）。
 * 同一關升到同一個等級只記第一次。from：這個時間以前的升級不算（新功能上線以前的不跳祝賀）。
 * levels：[{ id, name, list, limitOf }]；回傳 [{ id: 'mastery-<關卡>-<等級>', level, name, rank, at }]
 */
export function masteryUps(levels, { rules, from = 0 } = {}) {
  const out = [];
  for (const lv of Array.isArray(levels) ? levels : []) {
    const list = (lv.list || []).filter((e) => e && Number.isFinite(e.at)).slice().sort((a, b) => a.at - b.at);
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const before = i ? masteryOf(list.slice(0, i), { now: e.at - 1, rules, limitOf: lv.limitOf }) : null;
      const after = masteryOf(list.slice(0, i + 1), { now: e.at, rules, limitOf: lv.limitOf });
      if (!before || before.rank === 'none') { seen.add(after.rank); continue; } // 第一次寫不算升級
      if (rankIndex(after.rank) > rankIndex(before.rank) && !seen.has(after.rank)) {
        seen.add(after.rank);
        if (e.at >= from) out.push({ id: 'mastery-' + lv.id + '-' + after.rank, level: lv.id, name: lv.name || '', rank: after.rank, at: e.at });
      } else seen.add(after.rank);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * 測驗塔「關卡」分頁分三塊（2026-12-04 家長決定，探險新關卡）：
 *   rec：今天推薦（照 recommend 的順序）
 *   others：其他關卡，順序是 還沒寫過的新關卡 → 練習中 → 不熟 → 該複習了 → 還沒出題
 *   folded：已熟練、精通（不是「該複習了」）的關，預設收起來放最下面
 * items：[{ id, m, ready }]，同一塊裡保留原本的單元和關卡順序。
 */
export function towerSections(items, recList = []) {
  const recIds = (Array.isArray(recList) ? recList : []).map((x) => (typeof x === 'string' ? x : x?.id)).filter(Boolean);
  const list = Array.isArray(items) ? items : [];
  const byId = new Map(list.map((x) => [x.id, x]));
  const rec = recIds.map((id) => byId.get(id)).filter((x) => x && x.ready !== false);
  const inRec = new Set(rec.map((x) => x.id));
  const order = (x) => {
    if (x.ready === false) return 9;
    const m = x.m || { rank: 'none' };
    if (m.stale) return 4;
    return { none: 1, learning: 2, weak: 3 }[m.rank] ?? 8;
  };
  const rest = list.filter((x) => !inRec.has(x.id)).map((item, idx) => ({ item, idx, b: order(item) }));
  const others = rest.filter((x) => x.b !== 8).sort((a, b) => a.b - b.b || a.idx - b.idx).map((x) => x.item);
  const folded = rest.filter((x) => x.b === 8).map((x) => x.item);
  return { rec, others, folded };
}

/**
 * 各科學習進度（2026-12-10 家長要的，每日登入視窗下面的進度條）。
 * subjects：[{ code, subject }]（照島的順序）；items：[{ subject, rank }]（每一關現在的熟練度，rank 照 masteryOf）。
 * 回傳 { rows: [{ code, subject, counts: { master, good, learning, weak, none }, total, good（熟練以上） }], total, good }
 * 沒有關卡的科目不列。
 */
export function subjectProgress(subjects = [], items = []) {
  const rows = [];
  for (const s of Array.isArray(subjects) ? subjects : []) {
    const mine = (Array.isArray(items) ? items : []).filter((x) => x && x.subject === s.subject);
    if (!mine.length) continue;
    const counts = { master: 0, good: 0, learning: 0, weak: 0, none: 0 };
    for (const x of mine) counts[RANKS.includes(x.rank) ? x.rank : 'none'] += 1;
    rows.push({ code: s.code, subject: s.subject, counts, total: mine.length, good: counts.master + counts.good });
  }
  return { rows, total: rows.reduce((a, r) => a + r.total, 0), good: rows.reduce((a, r) => a + r.good, 0) };
}

/** 這一關有沒有「熟練」過（2026-12-23，小木屋改變設計）：每次寫完那時候的等級到過熟練就算，之後 14 天沒寫降級也算 */
export function everGood(list, { rules, limitOf } = {}) {
  const all = (Array.isArray(list) ? list : []).filter((e) => e && Number.isFinite(e.at) && e.total > 0);
  return all.some((e, i) => rankIndex(masteryOf(all.slice(0, i + 1), { now: e.at, rules, limitOf }).rank) >= rankIndex('good'));
}
