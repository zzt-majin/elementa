// engine/toys.js
// 寶箱和裝備（飛盤）：純邏輯，不碰畫面、不含小孩名字。
// 拿到的裝備記在建設本（engine/build.js，kind 'item'，key 'item-<代號>'，coins 0），會存到試算表「建設」工作表，
// 換裝置也看得到。寶箱在不在：蓋好第一座橋、還沒拿過寶箱裡的東西，就在。
// 「拿在手上」（使用中）只記在這台裝置，不上傳。手上一次只拿一樣。
// 商店也賣裝備（2026-11-29 寵物鈴鐺）：items 寫了 price 的就放在商店「道具」，買的那一筆 coins 是價錢。
import { effectiveBuilds } from './build.js';

export const ITEM_PREFIX = 'item-';

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** 把 config/toys.json 讀成規則；數字不合理就用預設 */
export function toyRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const c = isObj(r.chest) ? r.chest : {};
  const f = isObj(r.frisbee) ? r.frisbee : {};
  const g = isObj(r.goddess) ? r.goddess : {};
  const items = (Array.isArray(r.items) ? r.items : [])
    .filter((i) => isObj(i) && /^[a-z0-9-]{1,30}$/.test(String(i.code || '')))
    .map((i) => ({ code: i.code, name: String(i.name || i.code), blurb: String(i.blurb || ''), shopBlurb: String(i.shopBlurb || ''), price: Math.round(num(i.price, 0, 0, 100000)), colors: isObj(i.colors) ? { ...i.colors } : {}, type: itemType(i), fly: flyOf(i) }));
  const bl = isObj(r.bell) ? r.bell : {};
  const minD = num(f.minDistance, 3, 0.5, 100);
  const has = (code) => items.some((i) => i.code === code);
  const firstItem = has(c.item) ? c.item : items[0]?.code || '';
  // 寶箱（2026-11-29）：第 1 座橋飛盤、第 2 座斧頭、第 3 座鏟子、第 4 座魔杖。沒寫 chests 就只有 chest 那一個
  const chests = (Array.isArray(r.chests) && r.chests.length ? r.chests : [{ item: firstItem, bridge: c.afterBridges }])
    .filter((x) => isObj(x) && has(x.item))
    .map((x) => ({ item: x.item, bridge: Math.round(num(x.bridge, 1, 1, 20)) }))
    .filter((x, i, a) => a.findIndex((y) => y.item === x.item) === i);
  return {
    chests,
    slots: Math.round(num(r.slots, 4, 1, 12)),
    items,
    chest: {
      item: firstItem,
      afterBridges: Math.round(num(c.afterBridges, 1, 1, 20)),
      forward: num(c.forward, 1.8, 0, 20),
      side: num(c.side, 2.6, -20, 20),
      reach: num(c.reach, 2.2, 0.5, 10),
      openSeconds: num(c.openSeconds, 1.6, 0.2, 10),
    },
    frisbee: {
      chargeSeconds: num(f.chargeSeconds, 1.5, 0.1, 10),
      minDistance: minD,
      maxDistance: Math.max(minD, num(f.maxDistance, 20, 0.5, 200)),
      flySpeed: num(f.flySpeed, 13, 1, 100),
      height: num(f.height, 1.4, 0, 20),
      dogRange: num(f.dogRange, 15, 0, 200),
      catchRadius: num(f.catchRadius, 0.9, 0.1, 5),
      returnDistance: num(f.returnDistance, 1.1, 0.2, 5),
      pickupRadius: num(f.pickupRadius, 1, 0.2, 5),
      giveUp: num(f.giveUp, 8, 1, 60),
      // 銀飛盤先繞小公主一圈、金飛盤丟之前鏡頭特寫、多出來的假飛盤往兩邊偏幾度（2026-12-05）
      orbitSeconds: num(f.orbitSeconds, 0.9, 0.1, 10),
      orbitRadius: num(f.orbitRadius, 1.3, 0.3, 10),
      closeUpSeconds: num(f.closeUpSeconds, 1.4, 0.1, 10),
      decoyDegrees: num(f.decoyDegrees, 22, 1, 90),
    },
    bell: {
      ringSeconds: num(bl.ringSeconds, 1.2, 0.1, 10),
      radius: num(bl.radius, 1.6, 0.5, 10),
      stay: num(bl.stay, 10, 0, 120),
      hurry: num(bl.hurry, 1.6, 1, 5),
      follow: num(bl.follow, 2.5, 0.5, 30),
      giveUp: num(bl.giveUp, 40, 5, 300),
    },
    goddess: {
      bubbleSeconds: num(g.bubbleSeconds, 0.4, 0, 10),
      riseSeconds: num(g.riseSeconds, 0.6, 0.05, 10),
      talkSeconds: num(g.talkSeconds, 1.5, 0.1, 20),
      sinkSeconds: num(g.sinkSeconds, 0.6, 0.05, 10),
      rippleSeconds: num(g.rippleSeconds, 0.6, 0, 10),
      out: num(g.out, 3.2, 0.5, 30),
      size: num(g.size, 1.15, 0.2, 5),
      colors: isObj(g.colors) ? { ...g.colors } : {},
    },
  };
}

/** 裝備是哪一類：寫了 type 就照寫的；舊設定沒寫，代號是 frisbee 的就是飛盤 */
function itemType(i) {
  const t = String(i.type || '');
  if (/^[a-z]{1,20}$/.test(t)) return t;
  return i.code === 'frisbee' ? 'frisbee' : '';
}
/**
 * 飛盤怎麼飛（2026-12-05 銀飛盤、金飛盤）：times 距離幾倍、orbit 先繞小公主一圈、closeUp 丟之前高舉特寫、decoys 多丟幾個假的（落地就消失）
 */
function flyOf(i) {
  const f = isObj(i.fly) ? i.fly : {};
  return { times: num(f.times, 1, 0.1, 5), orbit: !!f.orbit, closeUp: !!f.closeUp, decoys: Math.round(num(f.decoys, 0, 0, 4)) };
}

/** 這個代號是不是飛盤（飛盤、銀飛盤、金飛盤都是） */
export const isFrisbee = (rules, code) => !!code && (rules?.items || []).some((i) => i.code === code && i.type === 'frisbee');

/** 裝備的代號 → 建設本的 key：frisbee → item-frisbee */
export const itemKey = (code) => ITEM_PREFIX + code;

/** 收下寶箱裡的東西（coins 0）、或在商店買的（coins 是價錢）：建設本的一筆 */
export function itemRecord({ id, at, code, coins = 0 }) {
  if (!/^[a-z0-9-]{1,30}$/.test(String(code || ''))) return null;
  return { id, at, kind: 'item', key: itemKey(code), coins: Math.max(0, Math.round(Number(coins) || 0)), gems: {} };
}

/** 商店賣的裝備（price 大於 0 的） */
export const shopItems = (rules) => (rules?.items || []).filter((i) => i.price > 0);

/** 商店裡一樣裝備的狀態：'owned' 已經有了、'ready' 可以買、'short' 錢不夠、'locked' 沒登入。回傳 { state, short } */
export function itemShopState(item, { kid, coins, builds }) {
  if (ownedItems(builds).includes(item.code)) return { state: 'owned', short: 0 };
  if (!kid) return { state: 'locked', short: 0 };
  const short = Math.max(0, item.price - (Number(coins) || 0));
  return { state: short ? 'short' : 'ready', short };
}

/**
 * 搖鈴：每隻寵物要圍在小公主旁邊的哪裡。n 隻排成一圈（半徑 radius ＋ 身體大小），從小公主面前開始。
 * pets：[{ id, body }]；回傳 Map(id → { x, z, face（面向小公主） })
 */
export function gatherSpots(center, heading, pets, rules) {
  const R = rules?.bell?.radius ?? 1.6;
  const out = new Map();
  const n = pets.length;
  pets.forEach((p, i) => {
    const a = (heading || 0) + (n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(1.1, (Math.PI * 2) / n));
    const r = R + (p.body || 0.3);
    const x = center.x + Math.sin(a) * r;
    const z = center.z + Math.cos(a) * r;
    out.set(p.id, { x, z, face: Math.atan2(center.x - x, center.z - z) });
  });
  return out;
}

/** 不是拿在手上的裝備：販賣機（放在島上，2026-12-05） */
const NOT_EQUIP = new Set(['vending']);
/** 這個小孩有哪些裝備（代號，照拿到的順序） */
export function ownedItems(builds) {
  return effectiveBuilds(builds).filter((b) => b.kind === 'item' && b.key.startsWith(ITEM_PREFIX)).map((b) => b.key.slice(ITEM_PREFIX.length)).filter((c) => !NOT_EQUIP.has(c));
}

/**
 * 寶箱在不在：蓋好 rules.chest.afterBridges 座橋、還沒拿過寶箱裡的東西。
 * 回傳 { show, bridge（第一座橋的建設紀錄，放寶箱用）, item }
 */
export function chestState(builds, rules) {
  const list = effectiveBuilds(builds);
  const bridges = list.filter((b) => b.kind === 'bridge');
  const item = rules?.chest?.item || '';
  const have = item && list.some((b) => b.kind === 'item' && b.key === itemKey(item));
  const show = !!item && !have && bridges.length >= (rules?.chest?.afterBridges || 1);
  return { show, bridge: bridges[0] || null, item };
}

/**
 * 現在島上有哪些寶箱（2026-11-29 起不只一個）：蓋好第 n 座橋，那座橋另一頭就有第 n 個寶箱，收下就不見。
 * 回傳 [{ item, nth, bridge（第 n 座橋的建設紀錄） }]
 */
export function chestStates(builds, rules) {
  const list = effectiveBuilds(builds);
  const bridges = list.filter((b) => b.kind === 'bridge');
  const out = [];
  for (const c of rules?.chests || []) {
    if (list.some((b) => b.kind === 'item' && b.key === itemKey(c.item))) continue;
    const bridge = bridges[c.bridge - 1];
    if (bridge) out.push({ item: c.item, nth: c.bridge, bridge });
  }
  return out;
}

/**
 * 寶箱放哪裡：line 是第一座橋（world/bridges.js 的 bridgeLine，a 在數學島那一頭、b 在另一頭、u 從 a 指向 b），
 * reachFrom 是那座橋有沒有從 a 那一頭走過去（一般是 true）。下橋往前 forward、往右邊 side，箱子面向橋。
 * 回傳 { x, z, face }
 */
export function chestSpot(line, rules, fromA = true) {
  const c = rules?.chest || {};
  const end = fromA ? line.b : line.a;
  const u = fromA ? line.u : { x: -line.u.x, z: -line.u.z };
  const right = { x: u.z, z: -u.x };
  const x = end.x + u.x * (c.forward ?? 1.8) + right.x * (c.side ?? 2.6);
  const z = end.z + u.z * (c.forward ?? 1.8) + right.z * (c.side ?? 2.6);
  return { x, z, face: Math.atan2(-u.x, -u.z) };
}

/** 按住 T 幾秒 → 蓄力（0～1） */
export function chargeOf(held, rules) {
  const s = rules?.frisbee?.chargeSeconds || 1.5;
  return Math.max(0, Math.min(1, (Number(held) || 0) / s));
}

/** 蓄力 → 丟多遠（公尺）。item 是拿著的飛盤：銀飛盤 1.2 倍、金飛盤 1.5 倍（config/toys.json 的 fly.times） */
export function throwDistance(charge, rules, item = null) {
  const f = rules?.frisbee || {};
  const lo = f.minDistance ?? 3;
  const hi = f.maxDistance ?? 20;
  const k = Math.max(0, Math.min(1, Number(charge) || 0));
  const times = Number(item?.fly?.times) > 0 ? Number(item.fly.times) : 1;
  return (lo + (hi - lo) * k) * times;
}
