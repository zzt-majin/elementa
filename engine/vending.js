// engine/vending.js
// 商店「販賣機」和三種飲料（2026-12-05 家長定案，事件 2）：純計算，不碰畫面、不含小孩名字。
//
// 買販賣機：100 歐巴幣＋100 黃金（數字在 config/toys.json 的 vending.price），每個小孩 1 台，不需要魔杖。
//   買了馬上放在自己的島上（和魔杖蓋建築一樣：方向鍵移動、R 轉向、空白鍵確定），之後可以用「調整位置」移動。
// 買飲料：走到販賣機前按「買飲料」，一瓶 30 歐巴幣，沒有每天上限。效果 20 分鐘，一次只有一種，效果還在不能再買。
//   草莓：走路快 3 倍；葡萄：漂浮在空中移動（過海時女神阻止，還是要走橋）；蘋果：長出會擺動的天使翅膀（只有外觀）。
//   蘇打餅乾（2026-12-10，一樣 30 幣、20 分鐘、算一種效果）：寵物隨機排成一直線跟在小公主後面走（engine/parade.js）。
//
// 紀錄（建設本，不用換 Apps Script）：
//   販賣機：kind 'item'，key 'item-vending'，coins 100，gems { english: 100 }。
//   放在哪裡：kind 'place'，key 'place-vending-<島>--<編號>'（engine/craft.js 的 placeRecord，target 'vending-<島>'），
//     和魔杖蓋的建築一樣，同一台有好幾筆就用最晚的那一筆（調整位置也是記這個）。
//   每一瓶：kind 'item'，key 'drink-<s|g|a>-<買的時間（毫秒，36 進位）>'，coins 30。效果從這一筆的時間算 20 分鐘。
import { effectiveBuilds } from './build.js';
import { paradeRules } from './parade.js';

export const VENDING_CODE = 'vending';
export const VENDING_KEY = 'item-vending';
export const DRINK_PREFIX = 'drink-';
const EFFECTS = ['fast', 'float', 'wings', 'parade']; // parade：蘇打餅乾，寵物排隊跟著走（2026-12-10）

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

const DEFAULT_DRINKS = [
  { code: 's', name: '草莓飲料', effect: 'fast', times: 3 },
  { code: 'g', name: '葡萄飲料', effect: 'float' },
  { code: 'a', name: '蘋果飲料', effect: 'wings' },
];

/** config/toys.json 的 vending → 規則；數字不合理就用預設 */
export function vendingRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const p = isObj(r.price) ? r.price : {};
  const gems = {};
  for (const [k, v] of Object.entries(isObj(p.gems) ? p.gems : { english: 100 })) {
    const n = Math.round(num(v, 0, 0, 100000));
    if (/^[a-z0-9-]{1,30}$/.test(k) && n > 0) gems[k] = n;
  }
  const list = Array.isArray(r.drinks) && r.drinks.length ? r.drinks : DEFAULT_DRINKS;
  const drinks = list
    .filter((d) => isObj(d) && /^[a-z]$/.test(String(d.code || '')) && EFFECTS.includes(d.effect))
    .filter((d, i, a) => a.findIndex((x) => x.code === d.code) === i)
    .map((d) => ({
      code: d.code,
      name: String(d.name || d.code),
      flavor: String(d.flavor || ''),
      icon: String(d.icon || ''),
      effect: d.effect,
      times: num(d.times, 3, 1, 10), // 草莓：走路快幾倍
      blurb: String(d.blurb || ''),
      colors: isObj(d.colors) ? { ...d.colors } : {},
    }));
  return {
    price: { coins: Math.round(num(p.coins, 100, 0, 100000)), gems },
    drinkCoins: Math.round(num(r.drinkCoins, 30, 0, 100000)),
    minutes: num(r.minutes, 20, 0.1, 24 * 60),
    drinkSeconds: num(r.drinkSeconds, 3, 0.5, 20),
    float: { height: num(r.float?.height, 0.45, 0, 3), bob: num(r.float?.bob, 0.12, 0, 1), speed: num(r.float?.speed, 2.2, 0.1, 20) },
    sea: { look: num(r.sea?.look, 0.8, 0.1, 5), talkSeconds: num(r.sea?.talkSeconds, 2.6, 0.5, 20), cooldown: num(r.sea?.cooldown, 6, 0, 120) },
    wings: { flap: num(r.wings?.flap, 3.2, 0.1, 20), size: num(r.wings?.size, 1, 0.2, 3) },
    fireworks: Math.round(num(r.fireworks, 6, 0, 30)),
    parade: paradeRules(r.parade),
    colors: isObj(r.colors) ? { ...r.colors } : {},
    drinks,
  };
}

/** 有沒有販賣機 */
export function hasVending(builds) {
  return effectiveBuilds(builds).some((b) => b.kind === 'item' && b.key === VENDING_KEY);
}

/** 買販賣機：建設本的一筆（coins、gems 照規則） */
export function vendingRecord({ id, at, rules }) {
  return { id, at, kind: 'item', key: VENDING_KEY, coins: rules.price.coins, gems: { ...rules.price.gems } };
}

/** 擺放紀錄用的 target：'vending-<島>' */
export const vendingTarget = (island) => (/^[a-z0-9]{1,20}$/.test(String(island || '')) ? VENDING_CODE + '-' + island : '');

/**
 * 商店裡販賣機的狀態：{ state: 'owned'|'ready'|'short'|'locked', coins: 還差幾枚, gems: { english: 還差多少 } }
 * wallet：{ coins, gems }
 */
export function vendingShopState({ kid, wallet, builds, rules }) {
  if (hasVending(builds)) return { state: 'owned', coins: 0, gems: {} };
  if (!kid) return { state: 'locked', coins: 0, gems: {} };
  const coins = Math.max(0, rules.price.coins - Math.floor(Number(wallet?.coins) || 0));
  const gems = {};
  for (const [k, n] of Object.entries(rules.price.gems)) {
    const lack = Math.max(0, n - Math.floor(Number(wallet?.gems?.[k]) || 0));
    if (lack) gems[k] = lack;
  }
  return { state: coins || Object.keys(gems).length ? 'short' : 'ready', coins, gems };
}

/** 買一瓶飲料：建設本的一筆。口味不對回傳 null */
export function drinkRecord({ id, at, code, rules }) {
  const d = rules.drinks.find((x) => x.code === code);
  const t = Math.floor(Number(at));
  if (!d || !(t > 0)) return null;
  return { id, at: t, kind: 'item', key: DRINK_PREFIX + code + '-' + t.toString(36), coins: rules.drinkCoins, gems: {} };
}

/** 一筆建設是不是飲料：{ code, at, key } 或 null */
export function parseDrink(b) {
  if (b?.kind !== 'item') return null;
  const m = /^drink-([a-z])-([a-z0-9]{1,12})$/.exec(String(b.key || ''));
  return m ? { code: m[1], at: Number(b.at) || 0, key: b.key } : null;
}

/** 買過的飲料（照時間排好） */
export function drinksOf(builds) {
  return effectiveBuilds(builds).map(parseDrink).filter(Boolean);
}

/**
 * 現在有沒有飲料的效果：最後一瓶還沒過 minutes 分鐘就有。
 * 回傳 { code, drink（規則裡那一種）, at, ends, left（還剩幾毫秒） } 或 null
 */
export function activeDrink(builds, now, rules) {
  const list = drinksOf(builds).filter((d) => d.at <= now + 60 * 1000); // 別台裝置時間快一點點也算
  const last = list[list.length - 1];
  if (!last) return null;
  const drink = rules.drinks.find((x) => x.code === last.code);
  if (!drink) return null;
  const ends = last.at + rules.minutes * 60 * 1000;
  if (now >= ends) return null;
  return { code: last.code, drink, at: last.at, ends, left: ends - Math.max(now, last.at) };
}

/**
 * 能不能買這一瓶：{ state: 'ready'|'busy'（效果還在）|'short'（錢不夠）|'none'（沒有販賣機）|'locked', short, left }
 */
export function drinkState({ kid, coins, builds, now, rules }) {
  if (!kid) return { state: 'locked', short: 0, left: 0 };
  if (!hasVending(builds)) return { state: 'none', short: 0, left: 0 };
  const a = activeDrink(builds, now, rules);
  if (a) return { state: 'busy', short: 0, left: a.left, code: a.code };
  const short = Math.max(0, rules.drinkCoins - Math.floor(Number(coins) || 0));
  return { state: short ? 'short' : 'ready', short, left: 0 };
}

/** 還剩多久：毫秒 → '18:32'（不到 1 秒也算 1 秒，滿一小時寫 '1:05:00'） */
export function formatLeft(ms) {
  const s = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n) => String(n).padStart(2, '0');
  return h ? h + ':' + two(m) + ':' + two(sec) : two(m) + ':' + two(sec);
}

/** 走路快幾倍（草莓才有，其他是 1） */
export const walkTimes = (active) => (active?.drink?.effect === 'fast' ? active.drink.times : 1);

/**
 * 漂浮的高度：t 秒時比平常高多少（輕輕上下飄）。start 是喝完的那一刻，0.6 秒慢慢浮上去
 */
export function floatLift(t, rules, start = -Infinity) {
  const f = rules.float;
  const k = Math.max(0, Math.min(1, (t - start) / 0.6));
  return (f.height + Math.sin(t * f.speed) * f.bob) * k;
}

/**
 * 喝飲料的動作（約 drinkSeconds 秒）：0～20% 轉身舉起來、20～75% 喝、75～100% 高高舉起慶祝。
 * 回傳 { phase: 'raise'|'drink'|'cheer'|'done', k: 這一段走了多少（0～1）, tilt: 瓶子傾斜幾度 }
 */
export function drinkPhase(t, rules) {
  const total = rules.drinkSeconds;
  const p = (Number(t) || 0) / total;
  if (p >= 1) return { phase: 'done', k: 1, tilt: 0 };
  if (p < 0.2) return { phase: 'raise', k: p / 0.2, tilt: 0 };
  if (p < 0.75) {
    const k = (p - 0.2) / 0.55;
    return { phase: 'drink', k, tilt: 40 + 60 * Math.min(1, k * 1.4) };
  }
  return { phase: 'cheer', k: (p - 0.75) / 0.25, tilt: 0 };
}
