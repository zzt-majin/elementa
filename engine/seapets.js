// engine/seapets.js
// 收服錯題小怪當海洋寵物（2026-12-09 家長決定）。純計算，不碰畫面；數字在 config/monsters.json 的 species、sea，
// 顏色在 config/pets.json 的 palettes.sea。
//
//   五種小怪：章魚、烏賊、水母、海星、海鰻。每一種題型固定是其中一種（speciesOf，照題型代號算）。
//   題型學會（不同 3 天答對，engine/skills.js 的 skillStatus().learned）以後，小怪在牠那座島的岸邊等：
//     點牠可以「收服」（取名字）或「下次再說」（今天回海裡，明天再來）。要先有斧頭和鏟子（needItems）。
//   收服的紀錄借用建設本的「寵物」（kind: 'pet'），key 是 pet-sea-<第幾次>-<題型>，name 是取的名字，不花歐巴幣。
//   放回大海：kind: 'pet'，key 是 pet-seaoff-<第幾次>-<題型>。放回去以後，這種題型的小怪又會在岸邊等，可以再收服（第 2 次）。
//   每隻每天扣 fee 的木材和石材：收服的那天不扣，隔天開始，放回大海那天為止。不存餘額，每次照建設本重算。
//   不用改 Apps Script（kind 'pet' 本來就有）。
import { effectiveBuilds, cleanName } from './build.js';
import { dayNumber, PET_PREFIX } from './pets.js';

export const SEA_PREFIX = PET_PREFIX + 'sea-';
export const SEA_OFF_PREFIX = PET_PREFIX + 'seaoff-';
const CODE = /^[a-z0-9-]{1,40}$/;
export const SEA_DEFAULTS = Object.freeze({
  species: [{ code: 'octopus', name: '章魚' }, { code: 'squid', name: '烏賊' }, { code: 'jelly', name: '水母' }, { code: 'star', name: '海星' }, { code: 'eel', name: '海鰻' }],
  fee: { wood: 30, stone: 30 },
  needItems: ['axe', 'shovel'],
  nameMax: 16,
  size: 0.9,
  seaSpeed: 1,
  landSpeed: 0.5,
  swim: [3, 9],
  say: '咕嚕～',
  voice: 'bubble',
});

/** 把 config/monsters.json（整份）讀成海洋寵物的規則；亂填就用預設 */
export function seaRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const s = r.sea && typeof r.sea === 'object' ? r.sea : {};
  const D = SEA_DEFAULTS;
  const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
  const species = Array.isArray(r.species) ? r.species.filter((x) => x && /^[a-z]{1,12}$/.test(x.code) && x.name).map((x) => ({ code: x.code, name: String(x.name) })) : [];
  const swim = Array.isArray(s.swim) && s.swim.length === 2 && s.swim.every((x) => Number(x) >= 0) && Number(s.swim[1]) >= Number(s.swim[0]) ? s.swim.map(Number) : D.swim.slice();
  return {
    species: species.length ? species : D.species.map((x) => ({ ...x })),
    fee: { wood: num(s.fee?.wood, 0, 10000, D.fee.wood), stone: num(s.fee?.stone, 0, 10000, D.fee.stone) },
    needItems: Array.isArray(s.needItems) ? s.needItems.filter((x) => typeof x === 'string') : D.needItems.slice(),
    nameMax: Math.floor(num(s.nameMax, 1, 40, D.nameMax)),
    size: num(s.size, 0.2, 5, D.size),
    seaSpeed: num(s.seaSpeed, 0.05, 10, D.seaSpeed),
    landSpeed: num(s.landSpeed, 0.05, 10, D.landSpeed),
    swim,
    say: typeof s.say === 'string' ? s.say : D.say,
    voice: typeof s.voice === 'string' && s.voice ? s.voice : D.voice,
  };
}

/** 題型代號 → 固定的整數（同一種題型永遠一樣） */
function hashCode(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** 這種題型是哪一種動物：回傳 { code, name } */
export function speciesOf(code, rules = seaRules({})) {
  const list = rules.species;
  // 2026-12-12 起收服的是「哪一種小怪」（連勝 3 次），代號就是動物代號
  const own = list.find((x) => x.code === code);
  if (own) return own;
  return list[hashCode(code) % list.length];
}

/** 收服的 key：pet-sea-<第幾次>-<題型> */
export const seaKey = (n, code) => SEA_PREFIX + n + '-' + code;
/** 拆開 key：{ n, code, off（是不是放回大海） } 或 null */
export function parseSeaKey(key) {
  const k = String(key || '');
  const off = k.startsWith(SEA_OFF_PREFIX);
  if (!off && !k.startsWith(SEA_PREFIX)) return null;
  const m = /^(\d{1,3})-([a-z0-9-]{1,40})$/.exec(k.slice((off ? SEA_OFF_PREFIX : SEA_PREFIX).length));
  if (!m || !(Number(m[1]) >= 1)) return null;
  return { n: Number(m[1]), code: m[2], off };
}
export const isSeaKey = (key) => !!parseSeaKey(key);

/**
 * 這個小孩收服過的海洋寵物。builds：建設本。
 * 回傳 { active: [{ key, code, n, name, at, species }], released: [{ key, code, n, name, at, offAt, species }] }（照收服時間排）
 */
export function seaPets(builds, rules = seaRules({})) {
  const catches = new Map();
  const offs = new Map();
  for (const b of effectiveBuilds(builds)) {
    if (b.kind !== 'pet') continue;
    const k = parseSeaKey(b.key);
    if (!k) continue;
    const id = k.n + '-' + k.code;
    if (k.off) { if (!offs.has(id)) offs.set(id, b.at); continue; }
    catches.set(id, { key: b.key, code: k.code, n: k.n, name: b.name || '', at: b.at, species: speciesOf(k.code, rules) });
  }
  const active = [];
  const released = [];
  for (const [id, p] of catches) {
    if (offs.has(id) && offs.get(id) >= p.at) released.push({ ...p, offAt: offs.get(id) });
    else active.push(p);
  }
  active.sort((a, b) => a.at - b.at);
  released.sort((a, b) => a.at - b.at);
  return { active, released };
}

/** 下一次收服這種題型用第幾次（放回大海以後再收服就是 2、3…） */
export function nextSeaN(code, builds) {
  let n = 0;
  for (const b of effectiveBuilds(builds)) {
    const k = b.kind === 'pet' ? parseSeaKey(b.key) : null;
    if (k && !k.off && k.code === code) n = Math.max(n, k.n);
  }
  return n + 1;
}

/**
 * 收服的一筆（給建設本）：kind 'pet'，不花錢。題型代號不合格、名字是空的回傳 null。
 * 這種題型現在已經有一隻（還沒放回大海）也回傳 null。
 */
export function catchRecord({ id, at, code, name, builds = [], rules = seaRules({}) }) {
  if (!CODE.test(String(code || ''))) return null;
  const nm = cleanName(name).slice(0, rules.nameMax);
  if (!nm) return null;
  // 舊的（照題型）同一種題型只能養一隻；2026-12-12 起照動物收服，同一種可以收服好幾隻
  const bySpecies = rules.species.some((x) => x.code === code);
  if (!bySpecies && seaPets(builds, rules).active.some((p) => p.code === code)) return null;
  const key = seaKey(nextSeaN(code, builds), code);
  if (key.length > 60) return null;
  return { id, at, kind: 'pet', key, coins: 0, gems: {}, name: nm };
}

/** 放回大海的一筆：pet 是 seaPets().active 的一隻 */
export function releaseRecord({ id, at, pet }) {
  const k = parseSeaKey(pet?.key);
  if (!k || k.off) return null;
  return { id, at, kind: 'pet', key: SEA_OFF_PREFIX + k.n + '-' + k.code, coins: 0, gems: {}, name: pet.name || '' };
}

/**
 * 到 now 為止，每隻海洋寵物吃了幾天、共多少木材石材。收服那天不扣，隔天開始；放回大海那天為止。
 * 回傳 { wood, stone, pets: [{ key, name, code, days, wood, stone }] }
 */
export function seaFees({ builds = [], rules = seaRules({}), now = Date.now(), timeZone = 'Asia/Taipei' } = {}) {
  const { active, released } = seaPets(builds, rules);
  const today = dayNumber(now, timeZone);
  let wood = 0;
  let stone = 0;
  const pets = [];
  for (const p of [...active, ...released]) {
    const end = p.offAt ? Math.min(today, dayNumber(p.offAt, timeZone)) : today;
    const days = Math.max(0, end - dayNumber(p.at, timeZone));
    const w = days * rules.fee.wood;
    const s = days * rules.fee.stone;
    wood += w;
    stone += s;
    pets.push({ key: p.key, name: p.name, code: p.code, days, wood: w, stone: s, at: p.at });
  }
  return { wood, stone, pets };
}

/** 木材或石材是負的：海洋寵物沒力氣 */
export const seaHungry = (materials) => Number(materials?.wood) < 0 || Number(materials?.stone) < 0;

/** 可以收服嗎：道具夠不夠（owned：engine/toys.js 的 ownedItems）。回傳 'ready' 或 'tools' */
export function catchState(owned, rules = seaRules({})) {
  return rules.needItems.every((x) => (owned || []).includes(x)) ? 'ready' : 'tools';
}

/**
 * 這座島在岸邊等著被收服的小怪。status：skillStatus(history, { island })；
 * from：小怪開始的時間（monsterRulesFrom，這以前學會的不算）；later(code)：今天按過「下次再說」嗎。
 * 回傳 [{ code, learnedAt, species }]（最近學會的在前面），最多 max 隻。
 */
export function waitingSea(status, { builds = [], rules = seaRules({}), from = 0, later = () => false, max = 5, canShow = () => true } = {}) {
  const have = new Set(seaPets(builds, rules).active.map((p) => p.code));
  const out = [];
  for (const l of status?.learned || []) {
    if (out.length >= max) break;
    if (!(l.learnedAt >= from) || have.has(l.code) || !CODE.test(l.code)) continue;
    let ok = false;
    try { ok = !later(l.code) && !!canShow(l.code); } catch { ok = false; }
    if (!ok) continue;
    out.push({ code: l.code, learnedAt: l.learnedAt, species: speciesOf(l.code, rules) });
  }
  return out;
}
