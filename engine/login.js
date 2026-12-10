// engine/login.js
// 每日登入獎勵和累計登入成就。純計算，不碰畫面、不含小孩名字。
//
// 那一天有沒有來玩（小公主走動、點島或建築）記成建設本的一筆 { kind: 'login', key: 'login-20261128', coins: 0 }，
// 和橋、寵物一樣存到試算表「建設」工作表（類型「登入」），換裝置也看得到；同一天只記一筆。
// 歐巴幣不另外記：每次都從這些紀錄照 config/economy.json 的 login 重新算。
//
// 每日獎勵（2026-11-28 家長定）：一輪 7 天，第 1～5 天各 10、第 6 天 50、第 7 天 100，然後再從第 1 天開始。
//   中間有一天沒來，就從第 1 天重來。
// 累計登入成就：有來玩的天數加總（斷掉不歸零）。50 天、100 天、200 天，之後每 100 天一次，
//   跳出祝賀、寫進日記、給歐巴幣（50 天 100，之後每次 200）。
//
// 先不領（2026-12-01 家長決定）：領獎視窗按叉叉 → 記一筆 { kind: 'login', key: 'login-wait-20261201' }，
//   那一天照算登入（連續不斷），但歐巴幣先存著。之後按「領取」記 'login-20261203'：那一天以前（含）
//   所有沒領的每日獎勵和累計成就一次領完。一輪的最後一天（第 7 天）沒有叉叉，一定要領。
//   'login-YYYYMMDD' 一直都是「那天有來＋領到那天為止」，所以以前的紀錄照舊算。
import { localDate } from './lunar.js';

export const LOGIN_PREFIX = 'login-';
export const WAIT_PREFIX = 'login-wait-';
const isWait = (b) => typeof b?.key === 'string' && b.key.startsWith(WAIT_PREFIX);

export const LOGIN_DEFAULTS = {
  cycle: [10, 10, 10, 10, 10, 50, 100],
  milestones: [{ days: 50, coins: 100 }, { days: 100, coins: 200 }],
  every: 100,
  everyCoins: 200,
};

/** 把 config/economy.json 的 login 讀成規則；數字不合理就用預設 */
export function loginRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const D = LOGIN_DEFAULTS;
  const n = (v, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : null);
  const cycle = Array.isArray(r.cycle) && r.cycle.length >= 1 && r.cycle.length <= 31 && r.cycle.every((v) => n(v, 0, 10000) !== null)
    ? r.cycle.map((v) => n(v, 0, 10000)) : D.cycle.slice();
  let milestones = Array.isArray(r.milestones)
    ? r.milestones.map((m) => ({ days: n(m?.days, 1, 100000), coins: n(m?.coins, 0, 100000) })).filter((m) => m.days !== null && m.coins !== null)
    : null;
  if (!milestones || !milestones.length) milestones = D.milestones.map((m) => ({ ...m }));
  milestones.sort((a, b) => a.days - b.days);
  milestones = milestones.filter((m, i) => i === 0 || m.days !== milestones[i - 1].days);
  return {
    cycle,
    milestones,
    every: n(r.every, 0, 100000) ?? D.every, // 0 = 最後一個成就以後就沒有了
    everyCoins: n(r.everyCoins, 0, 100000) ?? D.everyCoins,
  };
}

const pad = (v) => String(v).padStart(2, '0');
/** 某個時間是哪一天：{ day: '2026-11-28', num: 從 1970-01-01 起第幾天, m, d } */
function dayOf(ms, timeZone) {
  const d = localDate(ms, timeZone);
  return { day: d.year + '-' + pad(d.month) + '-' + pad(d.day), num: Math.round(Date.UTC(d.year, d.month - 1, d.day) / 86400000), m: d.month, d: d.day };
}

/** 那一天的代號：login-20261128 */
export function loginKey(ms, timeZone = 'Asia/Taipei') {
  return LOGIN_PREFIX + dayOf(ms, timeZone).day.replace(/-/g, '');
}

/** 今天來玩、領了的紀錄（放進建設本） */
export function loginRecord({ id, at, timeZone = 'Asia/Taipei' }) {
  return { id, at, kind: 'login', key: loginKey(at, timeZone), coins: 0, gems: {} };
}

/** 那一天「先不領」的代號：login-wait-20261201 */
export function waitKey(ms, timeZone = 'Asia/Taipei') {
  return WAIT_PREFIX + dayOf(ms, timeZone).day.replace(/-/g, '');
}

/** 今天來玩、按叉叉先不領的紀錄（照算登入，錢先存著） */
export function waitRecord({ id, at, timeZone = 'Asia/Taipei' }) {
  return { id, at, kind: 'login', key: waitKey(at, timeZone), coins: 0, gems: {} };
}

/** 累計第幾天要給成就：回傳 { days, coins } 或 null */
export function milestoneAt(count, rules) {
  const r = rules || loginRules({});
  const m = r.milestones.find((x) => x.days === count);
  if (m) return { days: m.days, coins: m.coins };
  const last = r.milestones[r.milestones.length - 1];
  if (r.every > 0 && last && count > last.days && (count - last.days) % r.every === 0) return { days: count, coins: r.everyCoins };
  return null;
}

/**
 * builds：這個小孩的建設紀錄（只看 kind 'login'）。
 * 回傳 {
 *   days: [{ id, key, day, at, n 這一輪第幾天, coins 每日獎勵 }]（照日期排）,
 *   count 累計來玩幾天, streak 最後一天是這一輪第幾天,
 *   milestones: [{ id: 'login-50', days, coins, day, at, m, d }],
 *   coins 全部獎勵加起來, bonuses: [{ id, coins }]（給 economy.computeWallet）
 * }
 */
export function loginSummary({ builds = [], rules, timeZone = 'Asia/Taipei' } = {}) {
  const r = rules || loginRules({});
  const seen = new Map(); // 同一天只算最早的一筆
  let paidTo = -Infinity; // 領到哪一天為止（最後一筆「領取」的那一天）
  for (const b of Array.isArray(builds) ? builds : []) {
    if (!b || b.kind !== 'login' || !Number.isFinite(Number(b.at))) continue;
    const at = Number(b.at);
    const d = dayOf(at, timeZone);
    if (!isWait(b)) paidTo = Math.max(paidTo, d.num);
    const old = seen.get(d.day);
    if (!old || at < old.at) seen.set(d.day, { id: String(b.id || ''), at, ...d });
  }
  const list = [...seen.values()].sort((a, b) => a.num - b.num);
  const days = [];
  const milestones = [];
  const bonuses = [];
  let pending = 0; // 有來、還沒領的
  let n = 0;
  let prev = null;
  for (const x of list) {
    n = prev !== null && x.num === prev + 1 ? (n % r.cycle.length) + 1 : 1; // 斷掉一天就從第 1 天重來
    prev = x.num;
    const coins = r.cycle[n - 1] || 0;
    const paid = x.num <= paidTo;
    days.push({ id: x.id, key: LOGIN_PREFIX + x.day.replace(/-/g, ''), day: x.day, at: x.at, n, coins, paid });
    if (paid) bonuses.push({ id: 'login-day-' + x.day, coins }); else pending += coins;
    const ms = milestoneAt(days.length, r);
    if (ms) {
      milestones.push({ id: 'login-' + ms.days, days: ms.days, coins: ms.coins, day: x.day, at: x.at, m: x.m, d: x.d, paid });
      if (paid) bonuses.push({ id: 'login-' + ms.days, coins: ms.coins }); else pending += ms.coins;
    }
  }
  return {
    days,
    count: days.length,
    streak: n,
    milestones,
    coins: bonuses.reduce((s, b) => s + b.coins, 0),
    bonuses,
    pending,
  };
}

/** 明天再來會拿多少（今天是這一輪第 n 天） */
export function nextReward(n, rules) {
  const r = rules || loginRules({});
  return r.cycle[(Math.max(0, n) % r.cycle.length)] || 0;
}

/**
 * 今天的登入狀態（日曆那一行、領獎視窗用）。builds 同 loginSummary；now 現在的時間。
 * 回傳 {
 *   claimed 今天領過了沒, count 累計幾天（含今天，有領才算）, streak 連續第幾天（這一輪 1～7；斷掉了是 0）,
 *   today: { n 今天領的話是第幾天, coins 領多少, next 明天再來拿多少 }, cycle 一輪每天給幾枚, milestone 今天領了會不會剛好達成累計成就
 * }
 */
export function loginStatus({ builds = [], rules, now = Date.now(), timeZone = 'Asia/Taipei' } = {}) {
  const r = rules || loginRules({});
  const key = loginKey(now, timeZone);
  const sum = loginSummary({ builds, rules: r, timeZone });
  const last = sum.days[sum.days.length - 1] || null;
  const todayNum = dayOf(now, timeZone).num;
  const lastNum = last ? dayOf(last.at, timeZone).num : null;
  const here = !!last && last.key === key; // 今天已經記過有來（領了或先不領）
  const claimed = here && !!last.paid;
  const waited = here && !claimed;
  // 如果今天領：照建設本加一筆假的算
  const after = claimed ? sum : loginSummary({ builds: [...builds, loginRecord({ id: 'preview', at: now, timeZone })], rules: r, timeZone });
  const t = after.days.find((d) => d.key === key) || { n: 1, coins: r.cycle[0] || 0 };
  const streak = here ? sum.streak : lastNum !== null && lastNum === todayNum - 1 ? sum.streak : 0;
  const ms = claimed ? null : after.milestones.find((m) => m.day === t.day) || null;
  // 現在按「領取」拿多少：前面沒領的＋今天的（claim）；其中前面沒領的（before）
  const claim = claimed ? 0 : after.coins - sum.coins;
  const todayAll = t.coins + (ms ? ms.coins : 0);
  return {
    claimed,
    waited,
    count: sum.count,
    countAfter: after.count, // 今天算進去以後累計幾天
    streak,
    today: { n: t.n, coins: t.coins, next: nextReward(t.n, r) },
    claim,
    before: Math.max(0, claim - todayAll),
    // 2026-12-10 家長改：最後一天（第 7 天）也有叉叉可以先不領（錢存著），明天照樣從第 1 天開始（本來就是一輪 7 天）
    forced: false,
    lastDay: t.n === r.cycle.length, // 一輪的最後一天：畫面提醒「明天從第 1 天重新算」
    cycle: r.cycle.slice(),
    milestone: ms ? { days: ms.days, coins: ms.coins } : null,
  };
}
