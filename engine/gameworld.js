// engine/gameworld.js
// 遊戲世界（任意門、每日門票）與小遊戲（大老二）帳本、額度、成績計算（2026-12-03 家長決定）。
// 純計算，不碰 DOM、不碰 three.js，Node 可以直接測試。
//
// 雲端相容設計（免改 backend/Code.gs）：
//   - 首次解鎖：kind 'item'，key 'gw-unlock'，2026-12-27 起免費（以前是 coins 100，gems { math:5, english:5, chinese:5 }，已退還）
//   - 每日門票：kind 'item'，key 'gw-day-YYYYMMDD'，coins 50，gems { math:5, english:5 }（同一天同小孩自動去重，每天只扣一次）
//   - 大老二對戰紀錄：kind 'place'，key 'gw-b2-YYYYMMDD-<局次>-<難度>-<win|lose>-b<下注>-r<剩餘張數>'
//   - 撿紅點（2026-12-28）：kind 'place'，key 'gw-rd-YYYYMMDD-<局次>-<難度>-<win|lose>-b<下注>-s<分數>'，局數和大老二合起來算
//   - 德州撲克（2026-12-28）：kind 'place'，key 'gw-th-…-b<下注>-s<剩下的遊戲籌碼>'，其他和撿紅點一樣
//   - 抓鬼牌（2026-12-28）：kind 'place'，key 'gw-om-YYYYMMDD-<局次>-<難度>-<win|back|lose>-b<下注>-s<第幾名>'，back 是第 2、3 名退回下注（coins 0）
//   - 雲端快跑（2026-12-28）：kind 'place'，key 'gw-cr-…'，自己算局數，見 engine/cloudrun.js
//   - 守護神彈珠台（2026-12-28）：kind 'place'，key 'gw-pb-…'，自己算局數，見 engine/pinball.js
//     （因為 kind 'place' 在 NOT_MONEY 裡，不會被舊花費誤算；由 gameWorldWalletAdjust 統一轉成歐巴幣收入 bonus 或輸掉 spend）
import { guardianRules } from './guardians.js';
import { holdemRules } from './holdem.js';
import { cloudRunRules, runBonuses, runWeek } from './cloudrun.js';
import { pinballRules, pinBonuses, pinWeek } from './pinball.js';
import { effectiveBuilds } from './build.js';
import { localDay } from './economy.js';
import { dayOf as tzDay } from './exam.js';
import { masteryOf, rankIndex } from './mastery.js';

export const GW_UNLOCK_KEY = 'gw-unlock';
export const GW_DAY_PREFIX = 'gw-day-';
export const GW_B2_PREFIX = 'gw-b2-';
export const GW_RD_PREFIX = 'gw-rd-';
export const GW_TH_PREFIX = 'gw-th-';
export const GW_OM_PREFIX = 'gw-om-';

/** 後來加的撲克牌代號（大老二是 'bigtwo'，另外寫） */
export const CARD_GAMES = ['reddots', 'holdem', 'oldmaid'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const cleanGems = (raw, fallback) => {
  const src = isObj(raw) ? raw : fallback;
  const out = {};
  for (const [k, v] of Object.entries(src || {})) {
    const n = Math.floor(Number(v));
    if (n > 0) out[k] = n;
  }
  return out;
};

/** 整理 config/gameworld.json 成規則物件 */
export function gameWorldRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const u = isObj(r.unlock) ? r.unlock : {};
  const d = isObj(r.dailyEntry) ? r.dailyEntry : {};
  const b = isObj(r.bigTwo) ? r.bigTwo : {};
  const op = isObj(r.open) ? r.open : {};
  const days = (Array.isArray(op.weekdays) ? op.weekdays : []).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  const refundAt = Date.parse(r.refund?.at);
  const defs = {
    easy: { label: '初級', icon: '🌱', mult: 1.5, desc: '' },
    medium: { label: '中級', icon: '⭐', mult: 2.0, desc: '' },
    hard: { label: '高級', icon: '🔥', mult: 3.0, desc: '' },
  };
  const difficulties = {};
  for (const key of ['easy', 'medium', 'hard']) {
    const src = isObj(b.difficulties?.[key]) ? b.difficulties[key] : {};
    difficulties[key] = {
      key,
      label: typeof src.label === 'string' && src.label ? src.label : defs[key].label,
      icon: typeof src.icon === 'string' && src.icon ? src.icon : defs[key].icon,
      mult: num(src.mult, defs[key].mult, 1.1, 10),
      desc: typeof src.desc === 'string' ? src.desc : defs[key].desc,
    };
  }
  // 後來加的撲克牌（2026-12-28）：哪一天開放、每一種難度的說明；下注、局數、對手和大老二共用，賠率寫了 mult 就用自己的
  const cards = {};
  for (const id of CARD_GAMES) {
    const src = isObj(r.cards?.[id]) ? r.cards[id] : {};
    const pace = isObj(src.pace) ? src.pace : {};
    const mult = {};
    for (const key of Object.keys(difficulties)) mult[key] = num(src.mult?.[key], difficulties[key].mult, 1.1, 10);
    cards[id] = {
      mult,
      from: DAY.test(src.from) ? src.from : '',
      desc: { easy: String(src.desc?.easy || ''), medium: String(src.desc?.medium || ''), hard: String(src.desc?.hard || '') },
      pace: { think: num(pace.think, 700, 0, 5000), show: num(pace.show, 1200, 0, 8000), flip: num(pace.flip, 800, 0, 5000), fast: num(pace.fast, 0.5, 0.1, 1) },
    };
  }
  cards.holdem.play = holdemRules(r.cards?.holdem?.play);
  const minBet = Math.round(num(b.minBet, 100, 10, 10000));
  const betStep = Math.round(num(b.betStep, 100, 10, 5000));
  const maxBet = Math.max(minBet, Math.round(num(b.maxBet, 500, minBet, 50000)));
  const betOptions = [];
  for (let x = minBet; x <= maxBet; x += betStep) betOptions.push(x);
  return {
    unlock: {
      coins: Math.round(num(u.coins, 100, 0, 100000)),
      gems: cleanGems(u.gems, { math: 5, english: 5, chinese: 5 }),
    },
    dailyEntry: {
      coins: Math.round(num(d.coins, 50, 0, 100000)),
      gems: cleanGems(d.gems, { math: 5, english: 5 }),
    },
    refund: { on: r.refund?.on === true && Number.isFinite(refundAt), at: Number.isFinite(refundAt) ? refundAt : 0 },
    open: { weekdays: days.length ? [...new Set(days)] : [6, 0], closedDays: (Array.isArray(op.closedDays) ? op.closedDays : []).filter((d) => DAY.test(d)) },
    portal: {
      reach: num(r.portal?.reach, 2.8, 1, 8),
      offsetFromEdge: num(r.portal?.offsetFromEdge, 2.2, 0.5, 8),
    },
    guardians: guardianRules(r.guardians), // 十二生肖守護神（2026-12-28）
    park: {
      radius: num(r.park?.radius, 25.5, 12, 60),
      grassR: num(r.park?.grassR, 21.8, 10, 55),
      beachWalk: num(r.park?.beachWalk, 0.94, 0.8, 0.99),
    },
    run: cloudRunRules(r.cloudRun), // 雲端快跑（2026-12-28）
    pin: pinballRules(r.pinball), // 守護神彈珠台（2026-12-28）
    cards,
    bigTwo: {
      weekendMax: Math.round(num(b.weekendMax, 10, 0, 100)),
      perGood: Math.round(num(b.perGood, 1, 0, 20)),
      minBet,
      maxBet,
      betStep,
      betOptions,
      defaultDifficulty: difficulties[b.defaultDifficulty] ? b.defaultDifficulty : 'medium',
      difficulties,
      opponents: Array.isArray(b.opponents) && b.opponents.length >= 3
        ? b.opponents.slice(0, 3)
        : [
          { id: 'bunny', name: '魔術兔', avatar: '🐰' },
          { id: 'bear', name: '熊熊船長', avatar: '🐻' },
          { id: 'fox', name: '狐狸博士', avatar: '🦊' },
        ],
    },
  };
}

const compactDay = (day) => String(day || '').replace(/[^0-9]/g, '').slice(0, 8);
const formatDay = (c8) => (c8.length === 8 ? `${c8.slice(0, 4)}-${c8.slice(4, 6)}-${c8.slice(6, 8)}` : c8);

/** 每日門票代號：'2026-12-03' → 'gw-day-20261203' */
export const dailyEntryKey = (day) => GW_DAY_PREFIX + compactDay(day);

/** 是否已解鎖遊戲世界；有解鎖回傳那一筆建設紀錄，否則 null */
export function unlockBuildOf(builds) {
  return effectiveBuilds(builds).find((b) => b.kind === 'item' && b.key === GW_UNLOCK_KEY) || null;
}
export const isGameWorldUnlocked = (builds) => !!unlockBuildOf(builds);

/**
 * 檢查這個小孩今天能不能直接進入遊戲世界：
 * - 'locked'：還沒開通遊戲世界（第一次要付 unlock 費用）
 * - 'free'：已經開通，而且（今天就是開通當天，或今天已經付過每日門票）
 * - 'needTicket'：隔天以後今天第一次進場，要付每日門票
 */
export function entryStateOf({ builds = [], now = Date.now(), day = '', dayOf = localDay } = {}) {
  const today = day || dayOf(now);
  const unlock = unlockBuildOf(builds);
  if (!unlock) return { state: 'locked', today, unlockDay: '' };
  const unlockDay = dayOf(unlock.at);
  if (unlockDay === today) return { state: 'free', today, unlockDay, reason: 'unlockDay' };
  const key = dailyEntryKey(today);
  const paid = effectiveBuilds(builds).some((b) => b.kind === 'item' && b.key === key);
  if (paid) return { state: 'free', today, unlockDay, reason: 'paidToday' };
  return { state: 'needTicket', today, unlockDay };
}

/** 檢查錢包夠不夠付某筆費用（歐巴幣＋各科寶石） */
export function canAffordCost(wallet = { coins: 0, gems: {} }, cost = { coins: 0, gems: {} }) {
  const haveCoins = Math.floor(Number(wallet?.coins)) || 0;
  const needCoins = Math.max(0, Math.floor(Number(cost?.coins)) || 0);
  const shortCoins = Math.max(0, needCoins - haveCoins);
  const shortGems = {};
  for (const [code, rawNeed] of Object.entries(cost?.gems || {})) {
    const need = Math.max(0, Math.floor(Number(rawNeed)) || 0);
    if (!need) continue;
    const have = Math.floor(Number(wallet?.gems?.[code])) || 0;
    if (have < need) shortGems[code] = need - have;
  }
  return { ok: shortCoins === 0 && Object.keys(shortGems).length === 0, shortCoins, shortGems };
}

/** 產生首次開啟遊戲世界的建設紀錄 */
export function unlockRecord({ id, at, rules }) {
  const r = rules || gameWorldRules({});
  if (!/^[\w-]{1,40}$/.test(String(id || ''))) return null;
  return { id, at, kind: 'item', key: GW_UNLOCK_KEY, coins: r.unlock.coins, gems: { ...r.unlock.gems } };
}

/** 產生每日門票的建設紀錄 */
export function dailyEntryRecord({ id, at, day, rules }) {
  const r = rules || gameWorldRules({});
  const key = dailyEntryKey(day);
  if (!/^[\w-]{1,40}$/.test(String(id || '')) || key.length !== GW_DAY_PREFIX.length + 8) return null;
  return { id, at, kind: 'item', key, coins: r.dailyEntry.coins, gems: { ...r.dailyEntry.gems } };
}

/** 算撲克牌下注與獲勝獎金（payout = 領回總額、netGain = 淨賺歐巴幣）；game 是哪一種牌，不寫就是大老二 */
export function bigTwoPayout(bet, diff, rules, game = 'bigtwo') {
  const r = rules || gameWorldRules({});
  const d = r.bigTwo.difficulties[diff] || r.bigTwo.difficulties[r.bigTwo.defaultDifficulty];
  const b = Math.max(r.bigTwo.minBet, Math.min(r.bigTwo.maxBet, Math.round(Number(bet) / r.bigTwo.betStep) * r.bigTwo.betStep || r.bigTwo.minBet));
  const mult = r.cards[game]?.mult[d.key] ?? d.mult;
  const payout = Math.round(b * mult);
  const netGain = Math.max(0, payout - b);
  return { bet: b, diff: d.key, mult, payout, netGain };
}

/**
 * 產生一局大老二的建設紀錄（kind 'place'，寫進試算表「建設」工作表，跨裝置同步）：
 * key 格式：gw-b2-<YYYYMMDD>-<round>-<diff>-<win|lose>-b<bet>-r<remaining>
 */
export function bigTwoResultRecord({ id, at, day, round, diff, won, bet, remaining = 0, rules }) {
  const r = rules || gameWorldRules({});
  const c8 = compactDay(day);
  const rd = Math.max(1, Math.floor(Number(round)) || 1);
  if (!/^[\w-]{1,40}$/.test(String(id || '')) || c8.length !== 8) return null;
  const p = bigTwoPayout(bet, diff, r);
  const rem = won ? 0 : Math.max(1, Math.min(13, Math.floor(Number(remaining)) || 1));
  const key = `${GW_B2_PREFIX}${c8}-${rd}-${p.diff}-${won ? 'win' : 'lose'}-b${p.bet}-r${rem}`;
  return {
    id,
    at,
    kind: 'place',
    key,
    coins: won ? p.netGain : p.bet,
    gems: {},
  };
}

const B2_RE = /^gw-b2-(\d{8})-(\d+)-(easy|medium|hard)-(win|lose)-b(\d+)-r(\d+)$/;

/** 解析一筆大老二紀錄；不是大老二紀錄回傳 null */
export function parseBigTwoRecord(b, rules) {
  if (!b || b.kind !== 'place' || typeof b.key !== 'string') return null;
  const m = B2_RE.exec(b.key);
  if (!m) return null;
  const r = rules || gameWorldRules({});
  const [, c8, roundStr, diff, outcome, betStr, remStr] = m;
  const bet = Math.max(1, Number(betStr) || 0);
  const won = outcome === 'win';
  const remaining = Number(remStr) || 0;
  const d = r.bigTwo.difficulties[diff] || r.bigTwo.difficulties.medium;
  const netGain = won ? (Math.floor(Number(b.coins)) || Math.round(bet * (d.mult - 1))) : 0;
  const payout = won ? bet + netGain : 0;
  return {
    id: b.id,
    at: Number(b.at) || 0,
    day: formatDay(c8),
    round: Number(roundStr) || 1,
    game: 'bigtwo',
    diff,
    diffLabel: d.label,
    diffIcon: d.icon,
    won,
    bet,
    payout,
    netGain,
    remaining,
    delta: won ? netGain : -bet,
    key: b.key,
  };
}

/** 這一種牌開放了沒：設定檔的 from 那一天起（大老二一直都開） */
export function cardGameOpen(id, day, rules) {
  const c = (rules || gameWorldRules({})).cards[id];
  return !c || !c.from || day >= c.from;
}

/** 結束時記一個數字的牌：prefix 是紀錄代號開頭，max 是數字的上限（撿紅點記分數、德州撲克記剩下的遊戲籌碼、抓鬼牌記第幾名，中途離開是 0） */
const SCORE_GAMES = {
  reddots: { prefix: GW_RD_PREFIX, max: 240 },
  holdem: { prefix: GW_TH_PREFIX, max: 39996 },
  oldmaid: { prefix: GW_OM_PREFIX, max: 4 },
};

/** 產生一局的建設紀錄（和大老二一樣是 kind 'place'）；back 是不輸不贏、退回下注 */
export function scoreResultRecord({ game, id, at, day, round, diff, won, back = false, bet, score = 0, rules }) {
  const r = rules || gameWorldRules({});
  const G = SCORE_GAMES[game];
  const c8 = compactDay(day);
  if (!G || !/^[\w-]{1,40}$/.test(String(id || '')) || c8.length !== 8) return null;
  const p = bigTwoPayout(bet, diff, r, game);
  const pts = Math.max(0, Math.min(G.max, Math.floor(Number(score)) || 0));
  const key = `${G.prefix}${c8}-${Math.max(1, Math.floor(Number(round)) || 1)}-${p.diff}-${won ? 'win' : back ? 'back' : 'lose'}-b${p.bet}-s${pts}`;
  return { id, at, kind: 'place', key, coins: won ? p.netGain : back ? 0 : p.bet, gems: {} };
}
export const redDotsResultRecord = (opt) => scoreResultRecord({ ...opt, game: 'reddots' });

/** 從紀錄代號看是哪一種牌；其他的當成大老二 */
export const cardGameOfKey = (key) => CARD_GAMES.find((id) => String(key || '').startsWith(SCORE_GAMES[id].prefix)) || 'bigtwo';

const SCORE_RE = /^(\d{8})-(\d+)-(easy|medium|hard)-(win|back|lose)-b(\d+)-s(\d+)$/;

/** 解析一筆「記一個數字」的紀錄；不是就回傳 null */
export function parseScoreRecord(b, rules) {
  if (!b || b.kind !== 'place' || typeof b.key !== 'string') return null;
  const game = CARD_GAMES.find((id) => b.key.startsWith(SCORE_GAMES[id].prefix));
  const m = game ? SCORE_RE.exec(b.key.slice(SCORE_GAMES[game].prefix.length)) : null;
  if (!m) return null;
  const r = rules || gameWorldRules({});
  const d = r.bigTwo.difficulties[m[3]];
  const bet = Math.max(1, Number(m[5]) || 0);
  const won = m[4] === 'win';
  const back = m[4] === 'back';
  const netGain = won ? (Math.floor(Number(b.coins)) || Math.round(bet * (r.cards[game].mult[m[3]] - 1))) : 0;
  return {
    id: b.id, at: Number(b.at) || 0, day: formatDay(m[1]), round: Number(m[2]) || 1, game,
    diff: m[3], diffLabel: d.label, diffIcon: d.icon, won, back, bet, payout: won ? bet + netGain : back ? bet : 0, netGain,
    score: Number(m[6]) || 0, delta: won ? netGain : back ? 0 : -bet, key: b.key,
  };
}

/** 解析任何一種撲克牌的紀錄 */
export const parseCardRecord = (b, rules) => parseBigTwoRecord(b, rules) || parseScoreRecord(b, rules);

/** 讀取這個小孩的所有遊戲世界對戰成績（最新在前）與統計摘要 */
export function gameWorldRecords(builds, rules) {
  const r = rules || gameWorldRules({});
  const list = [];
  for (const b of effectiveBuilds(builds)) {
    const rec = parseCardRecord(b, r);
    if (rec) list.push(rec);
  }
  list.sort((a, b) => b.at - a.at || b.round - a.round);
  const total = list.length;
  const wins = list.filter((x) => x.won).length;
  const backs = list.filter((x) => x.back).length; // 抓鬼牌第 2、3 名：退回下注，不算輸
  const losses = total - wins - backs;
  const netCoins = list.reduce((s, x) => s + x.delta, 0);
  return {
    records: list,
    summary: {
      total,
      wins,
      losses,
      backs,
      winRate: total ? Math.round((wins / total) * 100) : 0,
      netCoins,
    },
  };
}

// ---------- 週末才開放（2026-12-27 家長決定）----------
const dayMs = (day) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
const addDays = (day, n) => new Date(dayMs(day) + n * 86400000).toISOString().slice(0, 10);
const weekdayOf = (day) => new Date(dayMs(day)).getUTCDay();

/** 這一天有沒有開放：{ open, why: '' | 'weekday'（平日）| 'closed'（特別不開放）, next: 下一個開放的日子 } */
export function openStateOf(day, rules) {
  const O = (rules || gameWorldRules({})).open;
  const why = (d) => (!O.weekdays.includes(weekdayOf(d)) ? 'weekday' : O.closedDays.includes(d) ? 'closed' : '');
  let next = day;
  for (let i = 0; i < 60 && why(next); i++) next = addDays(next, 1);
  // 平日的話，看接下來最近的那個週末是不是特別不開放
  let soon = day;
  while (why(soon) === 'weekday') soon = addDays(soon, 1);
  return { open: !why(day), why: why(day) && why(soon) === 'closed' ? 'closed' : why(day), next };
}

/** 這一天是哪一週：星期一到星期日 { from, to } */
export function weekOf(day) {
  const from = addDays(day, -((weekdayOf(day) + 6) % 7));
  return { from, to: addDays(from, 6) };
}

/** 這一週「第一次」變成熟練的關卡有幾關。levels：[{ list（作答，只要整關）, limitOf }]（和聖誕禮物一樣，以前熟練過又掉下去的不算） */
export function weekGoods(levels, { day, rules, timeZone = 'Asia/Taipei' }) {
  const { from, to } = weekOf(day);
  const inWeek = (at) => { const d = tzDay(at, timeZone); return d >= from && d <= to; };
  let n = 0;
  for (const lv of Array.isArray(levels) ? levels : []) {
    const list = (lv.list || []).filter((e) => e && Number.isFinite(e.at) && e.total > 0).slice().sort((a, b) => a.at - b.at);
    if (!list.some((e) => inWeek(e.at))) continue;
    const i = list.findIndex((e, k) => rankIndex(masteryOf(list.slice(0, k + 1), { now: e.at, rules, limitOf: lv.limitOf }).rank) >= rankIndex('good'));
    if (i >= 0 && inWeek(list[i].at)) n += 1;
  }
  return n;
}

/**
 * 這個週末的撲克牌：玩了幾局、還能玩幾局（跨裝置統計，每一種牌合起來算，2026-12-28 家長決定）。goods 是 weekGoods 的結果。
 * 只算這一週裡開放日（星期六、日）玩的；nextRound 是今天的第幾局（紀錄代號用）
 */
export function bigTwoWeekStatus(builds, { day, goods = 0, rules } = {}) {
  const r = rules || gameWorldRules({});
  const { from, to } = weekOf(day);
  const { records } = gameWorldRecords(builds, r);
  const played = records.filter((x) => x.day >= from && x.day <= to && r.open.weekdays.includes(weekdayOf(x.day))).length;
  const nextRound = records.filter((x) => x.day === day).reduce((mx, x) => Math.max(mx, x.round), 0) + 1;
  const base = r.bigTwo.weekendMax;
  const extra = goods * r.bigTwo.perGood;
  const max = base + extra;
  const open = openStateOf(day, r).open;
  return { today: day, open, played, base, goods, extra, max, left: open ? Math.max(0, max - played) : 0, nextRound };
}

/** 雲端快跑開放了沒（考完才開放，和撲克牌一樣） */
export const cloudRunOpen = (day, rules) => !rules.run.from || String(day) >= rules.run.from;
/** 這個週末的雲端快跑：和撲克牌分開算 */
export function cloudRunWeek(builds, { day, rules }) {
  const { from, to } = weekOf(day);
  return runWeek(builds, { day, open: openStateOf(day, rules).open, inWeek: (x) => x >= from && x <= to && rules.open.weekdays.includes(weekdayOf(x)), rules: rules.run });
}

/** 守護神彈珠台開放了沒 */
export const pinballOpen = (day, rules) => !rules.pin.from || String(day) >= rules.pin.from;
/** 這個週末的彈珠台：和撲克牌、雲端快跑分開算 */
export function pinballWeek(builds, { day, rules }) {
  const { from, to } = weekOf(day);
  return pinWeek(builds, { day, open: openStateOf(day, rules).open, inWeek: (x) => x >= from && x <= to && rules.open.weekdays.includes(weekdayOf(x)), rules: rules.pin });
}

/** 退還以前花的開通費：從 gw-unlock 那一筆算，當時花多少退多少；沒花過就沒有 */
export function unlockRefund(builds, rules) {
  const r = rules || gameWorldRules({});
  const b = r.refund.on ? unlockBuildOf(builds) : null;
  if (!b || !(b.coins > 0 || Object.keys(b.gems || {}).length)) return [];
  return [{ id: b.id + '-refund', at: Math.max(b.at, r.refund.at), type: 'gwRefund', coins: b.coins, gems: { ...b.gems } }];
}

/**
 * 算出遊戲世界對歐巴幣錢包與收支明細的影響：
 * - bonuses：大老二獲勝的淨賺歐巴幣（正數）、退還的開通費（2026-12-27）、雲端快跑和彈珠台（2026-12-28）
 * - spends：大老二輸掉的下注歐巴幣（正數花費）
 * （首次解鎖 gw-unlock 與每日門票 gw-day-* 本身是 kind:'item'，已經在一般 spends 裡計算）
 */
export function gameWorldWalletAdjust(builds, rules) {
  const r = rules || gameWorldRules({});
  const bonuses = [...unlockRefund(builds, r), ...runBonuses(builds, r.run), ...pinBonuses(builds)];
  const spends = [];
  for (const b of effectiveBuilds(builds)) {
    const rec = parseCardRecord(b, r);
    if (!rec || rec.back) continue;
    if (rec.won) {
      bonuses.push({
        id: rec.id,
        at: rec.at,
        type: 'gwWin',
        game: rec.game,
        diff: rec.diff,
        diffLabel: rec.diffLabel,
        bet: rec.bet,
        payout: rec.payout,
        coins: rec.netGain,
      });
    } else {
      spends.push({
        id: rec.id,
        at: rec.at,
        kind: 'gwLose',
        game: rec.game,
        key: rec.key,
        name: rec.diffLabel,
        bet: rec.bet,
        remaining: rec.remaining,
        coins: rec.bet,
        gems: {},
      });
    }
  }
  return { bonuses, spends };
}
