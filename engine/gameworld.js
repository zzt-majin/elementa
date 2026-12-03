// engine/gameworld.js
// 遊戲世界（任意門、每日門票）與小遊戲（大老二）帳本、額度、成績計算（2026-12-03 家長決定）。
// 純計算，不碰 DOM、不碰 three.js，Node 可以直接測試。
//
// 雲端相容設計（免改 backend/Code.gs）：
//   - 首次解鎖：kind 'item'，key 'gw-unlock'，coins 100，gems { math:5, english:5, chinese:5 }
//   - 每日門票：kind 'item'，key 'gw-day-YYYYMMDD'，coins 50，gems { math:5, english:5 }（同一天同小孩自動去重，每天只扣一次）
//   - 大老二對戰紀錄：kind 'place'，key 'gw-b2-YYYYMMDD-<局次>-<難度>-<win|lose>-b<下注>-r<剩餘張數>'
//     （因為 kind 'place' 在 NOT_MONEY 裡，不會被舊花費誤算；由 gameWorldWalletAdjust 統一轉成歐巴幣收入 bonus 或輸掉 spend）
import { effectiveBuilds } from './build.js';
import { localDay } from './economy.js';

export const GW_UNLOCK_KEY = 'gw-unlock';
export const GW_DAY_PREFIX = 'gw-day-';
export const GW_B2_PREFIX = 'gw-b2-';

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
    portal: {
      reach: num(r.portal?.reach, 2.8, 1, 8),
      offsetFromEdge: num(r.portal?.offsetFromEdge, 2.2, 0.5, 8),
    },
    park: {
      radius: num(r.park?.radius, 25.5, 12, 60),
      grassR: num(r.park?.grassR, 21.8, 10, 55),
      beachWalk: num(r.park?.beachWalk, 0.94, 0.8, 0.99),
    },
    bigTwo: {
      dailyMax: Math.round(num(b.dailyMax, 3, 1, 50)),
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

/** 算大老二下注與獲勝獎金（payout = 領回總額、netGain = 淨賺歐巴幣） */
export function bigTwoPayout(bet, diff, rules) {
  const r = rules || gameWorldRules({});
  const d = r.bigTwo.difficulties[diff] || r.bigTwo.difficulties[r.bigTwo.defaultDifficulty];
  const b = Math.max(r.bigTwo.minBet, Math.min(r.bigTwo.maxBet, Math.round(Number(bet) / r.bigTwo.betStep) * r.bigTwo.betStep || r.bigTwo.minBet));
  const payout = Math.round(b * d.mult);
  const netGain = Math.max(0, payout - b);
  return { bet: b, diff: d.key, mult: d.mult, payout, netGain };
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

/** 讀取這個小孩的所有遊戲世界對戰成績（最新在前）與統計摘要 */
export function gameWorldRecords(builds, rules) {
  const r = rules || gameWorldRules({});
  const list = [];
  for (const b of effectiveBuilds(builds)) {
    const rec = parseBigTwoRecord(b, r);
    if (rec) list.push(rec);
  }
  list.sort((a, b) => b.at - a.at || b.round - a.round);
  const total = list.length;
  const wins = list.filter((x) => x.won).length;
  const losses = total - wins;
  const netCoins = list.reduce((s, x) => s + x.delta, 0);
  return {
    records: list,
    summary: {
      total,
      wins,
      losses,
      winRate: total ? Math.round((wins / total) * 100) : 0,
      netCoins,
    },
  };
}

/** 今天玩了幾局大老二（跨裝置統計） */
export function bigTwoTodayStatus(builds, { now = Date.now(), day = '', dayOf = localDay, rules } = {}) {
  const r = rules || gameWorldRules({});
  const today = day || dayOf(now);
  const { records } = gameWorldRecords(builds, r);
  const todayList = records.filter((x) => x.day === today);
  const played = todayList.length;
  const max = r.bigTwo.dailyMax;
  const nextRound = todayList.reduce((mx, x) => Math.max(mx, x.round), 0) + 1;
  return { today, played, max, left: Math.max(0, max - played), nextRound };
}

/**
 * 算出遊戲世界對歐巴幣錢包與收支明細的影響：
 * - bonuses：大老二獲勝的淨賺歐巴幣（正數）
 * - spends：大老二輸掉的下注歐巴幣（正數花費）
 * （首次解鎖 gw-unlock 與每日門票 gw-day-* 本身是 kind:'item'，已經在一般 spends 裡計算）
 */
export function gameWorldWalletAdjust(builds, rules) {
  const r = rules || gameWorldRules({});
  const bonuses = [];
  const spends = [];
  for (const b of effectiveBuilds(builds)) {
    const rec = parseBigTwoRecord(b, r);
    if (!rec) continue;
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
