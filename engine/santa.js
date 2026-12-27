// engine/santa.js
// 會發禮物的聖誕老人（2026-12-24 家長決定）。純計算，不碰 DOM、不碰 three.js。數字在 config/santa.json，說明在 docs/聖誕老人.md。
//   什麼時候在：days 那幾天的 fromHour～toHour（臺灣時間）是聖誕老人；spans 是一直連著的活動，例如羊年小天使（2026-12-27）。
//   發什麼：活動時間裡「第一次」變成熟練（或精通）的關卡，每一關 gift.count 個禮物。第一次寫就熟練也算（和日記的「升級」不一樣）。
//   「第一次」升到精通再發 gift.masterCount 個（2026-12-24，v5.47.0），代號是關卡後面加 -master。extra 是家長補發的，代號 extra-<id>。
//   禮物不另外存：該有幾個從作答紀錄算出來，扣掉打開過的（建設本 kind 'place'、key 'xmas-<關卡>-<第幾個>'）就是還沒撿的，
//   所以撿完以前不會不見，換一台裝置也還在。開到什麼照關卡和第幾個固定算出來，兩台裝置一起開也一樣。
//   特殊服裝（2026-12-24，v5.45.0）：每個禮物 gift.costumeShare 的機會開到，紀錄的歐巴幣和寶石都是 0；是哪一套在 engine/costume.js。
import { dayOf } from './exam.js';
import { masteryOf, rankIndex } from './mastery.js';
import { effectiveBuilds } from './build.js';

const KEY = /^xmas-([a-z0-9-]{1,48})-(\d{1,2})$/;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
const pair = (v, lo, hi, d) => (Array.isArray(v) && v.length === 2 && num(v[0], lo, hi, null) !== null && num(v[1], lo, hi, null) !== null && Number(v[0]) <= Number(v[1]) ? [Number(v[0]), Number(v[1])] : [...d]);

export function santaRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const f = isObj(r.fly) ? r.fly : {};
  const g = isObj(r.gift) ? r.gift : {};
  const l = isObj(r.look) ? r.look : {};
  const days = (Array.isArray(r.days) ? r.days : []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const since = Date.parse(r.since);
  const spans = (Array.isArray(r.spans) ? r.spans : []).filter((s) => isObj(s) && /^[a-z]{1,20}$/.test(s.who)).map((s) => ({ who: s.who, from: Date.parse(s.from), to: Date.parse(s.to) })).filter((s) => s.from < s.to);
  const min = Math.round(num(g.min, 1, 1000, 5));
  const low = num(f.low, 1, 10, 1);
  return {
    on: r.on === true && days.length + spans.length > 0,
    days,
    spans,
    fromHour: num(r.fromHour, 0, 24, 8),
    toHour: num(r.toHour, 0, 24, 22),
    since: Number.isFinite(since) ? since : 0,
    fly: { wide: num(f.wide, 5, 100, 34), deep: num(f.deep, 5, 100, 24), lapSec: num(f.lapSec, 8, 300, 30), low, high: Math.max(low, num(f.high, 1, 10, 4)), scale: num(f.scale, 0.5, 5, 2) },
    gift: {
      count: Math.round(num(g.count, 1, 20, 10)), masterCount: Math.round(num(g.masterCount, 0, 20, 0)), spread: pair(g.spread, 0, 60, [5, 10]), near: pair(g.near, 0, 60, [5, 24]),
      min, most: Math.max(min, Math.round(num(g.most, 1, 1000, 15))), gemShare: num(g.gemShare, 0, 1, 0.5), costumeShare: num(g.costumeShare, 0, 1, 0),
      touch: num(g.touch, 0.5, 5, 1.5), body: Math.min(num(g.body, 0, 4, 0), num(g.touch, 0.5, 5, 1.5) - 0.1), catch: num(g.catch, 0, 10, 0), fallFrom: num(g.fallFrom, 2, 80, 26), fallSpeed: num(g.fallSpeed, 0.5, 30, 5), gap: num(g.gap, 0, 10, 2.4),
    },
    look: { drop: num(l.drop, 0, 30, 5), button: num(l.button, 1, 60, 9) },
    extra: (Array.isArray(r.extra) ? r.extra : []).filter((x) => isObj(x) && /^[a-z0-9]{1,20}$/.test(x.id) && x.kid && Number.isFinite(Date.parse(x.at)))
      .map((x) => ({ id: x.id, kid: String(x.kid), count: Math.round(num(x.count, 1, 20, 1)), at: Date.parse(x.at) })),
    colors: (Array.isArray(r.colors) ? r.colors : []).filter((c) => Array.isArray(c) && c.length === 2 && c.every((x) => /^#[0-9a-f]{6}$/i.test(x))),
  };
}

/** 這個時間誰在發禮物：'santa' 聖誕老人、'lamb' 羊年小天使…；沒有人是 '' */
export function santaWho(now, R, timeZone = 'Asia/Taipei') {
  if (!R?.on) return '';
  const span = (R.spans || []).find((s) => now >= s.from && now < s.to);
  return span ? span.who : onDays(now, R, timeZone) ? 'santa' : '';
}
/** 這個時間有沒有人在發禮物 */
export const santaTime = (now, R, timeZone) => !!santaWho(now, R, timeZone);

function onDays(now, R, timeZone) {
  if (!R.days.includes(dayOf(now, timeZone))) return false;
  const p = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now));
  const h = Number(p.find((x) => x.type === 'hour').value) + Number(p.find((x) => x.type === 'minute').value) / 60;
  return h >= R.fromHour && h < R.toHour;
}

/**
 * 活動時間裡第一次變成熟練的關卡。levels：[{ id, name, list（作答，只要整關）, limitOf }]
 * 回傳 [{ level, name, at, who（誰發的）, count（幾個禮物）, first（第一次寫就熟練：日記的「升級」不會有這一關） }]，照時間排。
 * 第一次升到精通另外算一筆，level 是「關卡代號-master」；和熟練各發一次，不管之前有沒有熟練過。
 */
export function santaLevels(levels, { R, rules, timeZone = 'Asia/Taipei' } = {}) {
  if (!R?.on) return [];
  const hit = (at) => at >= R.since && santaTime(at, R, timeZone);
  const out = [];
  for (const lv of Array.isArray(levels) ? levels : []) {
    const list = (lv.list || []).filter((e) => e && Number.isFinite(e.at) && e.total > 0).slice().sort((a, b) => a.at - b.at);
    if (!list.some((e) => hit(e.at))) continue;
    let good = false; // 熟練、精通都只看第一次
    for (let i = 0; i < list.length; i++) {
      const at = list[i].at;
      const rank = rankIndex(masteryOf(list.slice(0, i + 1), { now: at, rules, limitOf: lv.limitOf }).rank);
      if (!good && rank >= rankIndex('good')) {
        good = true;
        if (hit(at)) out.push({ level: lv.id, name: lv.name || '', at, who: santaWho(at, R, timeZone), count: R.gift.count, first: i === 0 });
      }
      if (rank < rankIndex('master')) continue;
      if (R.gift.masterCount && hit(at)) out.push({ level: lv.id + '-master', name: lv.name || '', at, who: santaWho(at, R, timeZone), count: R.gift.masterCount, first: false });
      break;
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** 家長補發給這個小孩的禮物，格式和 santaLevels 一樣 */
export const santaExtra = (kid, R) => (R?.on ? R.extra : []).filter((x) => x.kid === kid).map((x) => ({ level: 'extra-' + x.id, name: '', at: x.at, who: 'santa', count: x.count, first: false }));

/** 是不是聖誕禮物的紀錄代號 */
export const isGiftKey = (key) => KEY.test(String(key || ''));
export const giftKey = (level, i) => 'xmas-' + level + '-' + i;

/** 還沒打開的禮物 [{ level, i, key }]；won 是 santaLevels 的結果 */
export function giftsLeft(won, builds, R) {
  const open = new Set((Array.isArray(builds) ? builds : []).filter((b) => b?.kind === 'place' && KEY.test(b.key)).map((b) => b.key));
  const out = [];
  for (const w of won || []) for (let i = 0; i < (w.count ?? R.gift.count); i++) { const key = giftKey(w.level, i); if (!open.has(key)) out.push({ level: w.level, i, key }); }
  return out;
}

/** 禮物是實心的：離禮物不到 body 公尺，就退到剛好 body 公尺的地方；沒有碰到回傳 null。gifts：[{ x, z }] */
export function keepOut(me, gifts, body) {
  let out = null;
  for (const g of gifts) {
    const p = out || me;
    const dx = p.x - g.x;
    const dz = p.z - g.z;
    const d = Math.hypot(dx, dz);
    if (d >= body) continue;
    out = d < 1e-6 ? { x: g.x + body, z: g.z } : { x: g.x + (dx / d) * body, z: g.z + (dz / d) * body };
  }
  return out;
}

/** 用文字當種子的亂數：同樣的字每次都一樣 */
export function seeded(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h = (h + 0x6d2b79f5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * 打開禮物拿到什麼：{ coins, gems }；開到特殊服裝是 { coins: 0, gems: {}, costume: true }。
 * gemKeys 是這個小孩用得到的寶石（沒有木材、石材）；costumesLeft 還有幾套特殊服裝沒開到，全部都有了就不會再開到
 */
export function openGift({ kid = '', level, i, at = 0, R, gemKeys = [], costumesLeft = 0 }) {
  if (costumesLeft > 0 && seeded(['costume', kid, level, i, at].join('|'))() < R.gift.costumeShare) return { coins: 0, gems: {}, costume: true };
  const rand = seeded([kid, level, i, at].join('|'));
  const G = R.gift;
  const n = G.min + Math.min(G.most - G.min, Math.floor(rand() * (G.most - G.min + 1)));
  const keys = gemKeys.filter((k) => /^[a-z0-9-]{1,30}$/.test(k) && k !== 'wood' && k !== 'stone');
  if (keys.length && rand() < G.gemShare) return { coins: 0, gems: { [keys[Math.min(keys.length - 1, Math.floor(rand() * keys.length))]]: n } };
  return { coins: n, gems: {} };
}

export function giftRecord({ id, at = Date.now(), level, i, coins = 0, gems = {} }) {
  const key = giftKey(level, i);
  return KEY.test(key) ? { id, at, kind: 'place', key, coins, gems: { ...gems } } : null;
}

/** 打開過的禮物 → 錢包的收入 */
export function santaBonuses(builds = []) {
  return effectiveBuilds(builds).filter((b) => b.kind === 'place' && KEY.test(b.key) && (b.coins > 0 || Object.keys(b.gems).length)) // 開到服裝的沒有錢，不列在收支明細
    .map((b) => ({ id: b.id, at: b.at, type: 'santaGift', coins: Math.max(0, Math.floor(Number(b.coins) || 0)), gems: { ...(b.gems || {}) } }));
}

/** 10 個禮物各在第幾秒放出來：整批花 spread 秒（隨機），第一個馬上放 */
export function dropTimes(n, R, rand = Math.random) {
  const [a, b] = R.gift.spread;
  const span = a + (b - a) * rand();
  return Array.from({ length: n }, (_, k) => (k === 0 ? 0 : k === n - 1 ? span : span * rand())).sort((x, y) => x - y);
}

/**
 * 禮物掉在哪裡：小公主（或那座島的村子）附近，ok(x, z) 說那裡是不是空的草地（不是海、建築、橋）。
 * 附近找不到就越找越遠；同一關每次算都一樣。回傳 { x, z } 或 null
 */
export function giftSpot({ seed, at, ok, taken = [], R }) {
  const rand = seeded(seed);
  const [a, b] = R.gift.near;
  for (let k = 0; k < 400; k++) {
    const far = b * (1 + Math.floor(k / 80) * 0.35);
    const th = rand() * Math.PI * 2;
    const d = Math.sqrt(a * a + (far * far - a * a) * rand());
    const p = { x: at.x + Math.sin(th) * d, z: at.z + Math.cos(th) * d };
    if (taken.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < R.gift.gap)) continue;
    if (ok(p.x, p.z)) return p;
  }
  return null;
}

const smooth = (k) => k * k * (3 - 2 * k);
/**
 * 天空繞 8 字：第 t 秒在哪裡（以島中心為原點，y 是世界高度）。base 地面高度、tower 測驗塔多高。
 * 每 1/4 圈換一個隨機高度，慢慢升降，一定在 low～high 倍之間。
 */
export function flyAt(t, { R, base = 0, tower = 10, seed = 'santa' } = {}) {
  const F = R.fly;
  const u = t / F.lapSec;
  const a = u * Math.PI * 2;
  const q = Math.floor(u * 4);
  const h = (k) => seeded(seed + k)();
  const k = h(q) + (h(q + 1) - h(q)) * smooth(u * 4 - q);
  return { x: Math.sin(a) * F.wide, y: base + tower * (F.low + (F.high - F.low) * k), z: Math.sin(a * 2) * F.deep };
}
