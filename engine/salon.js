// engine/salon.js
// 商店「造型室」純規則（2026-12-03 家長決定）：
//   - 不碰 DOM、不碰 three.js，可用 Node 直接測。
//   - 臉部 6 項（眼睛、眉毛、鼻子、嘴巴、臉型、髮型，初始各 20 種，眼睛與髮型可自訂顏色）
//   - 服裝 6 項（套裝、上衣、褲子、眼鏡、帽子、鞋子，初始各 20 種）
//   - 套裝 = 上衣 + 褲子：穿套裝時自動卸下上衣與褲子；穿套裝時再選上衣或褲子會自動卸下套裝並補上預設另一件。
//   - 每次換裝消耗 config/salon.json 的 coins（50 歐巴幣）＋ gemCount（5 顆）隨機寶石（gemPool），不限每日次數。
//   - 免改後台（backend/Code.gs）：沿用 builds 的 kind = 'look'，把整套造型壓縮進 key（45 字元，小於 60 字元上限）。
import { canAfford } from './economy.js';

export const SALON_KEY_PREFIX = 'sty-';

export const FACE_CATEGORIES = Object.freeze(['eye', 'brow', 'nose', 'mouth', 'faceShape', 'hair']);
export const CLOTH_CATEGORIES = Object.freeze(['outfit', 'top', 'bottom', 'glasses', 'hat', 'shoes']);
export const ALL_CATEGORIES = Object.freeze([...FACE_CATEGORIES, ...CLOTH_CATEGORIES]);
export const OPTIONAL_CATEGORIES = Object.freeze(['outfit', 'glasses', 'hat']);

const HEX_RE = /^#?([0-9a-f]{6})$/i;
const B36_RE = /^[0-9a-z]+$/;

const DEFAULTS = Object.freeze({
  coins: 50,
  gemCount: 5,
  gemPool: Object.freeze(['math', 'english']),
  dailyMax: 0,
  defaults: Object.freeze({
    eye: 1,
    brow: 1,
    nose: 1,
    mouth: 1,
    faceShape: 1,
    hair: 1,
    eyeColor: '#4a3343',
    hairColor: '#7a4a32',
    outfit: 0,
    top: 1,
    bottom: 1,
    glasses: 0,
    hat: 1,
    shoes: 1,
  }),
});

function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }

/** 整理 #rrggbb 顏色（小寫），不合法時回傳預設值 */
export function cleanHex(v, fallback = '#4a3343') {
  const m = HEX_RE.exec(String(v ?? '').trim());
  if (m) return '#' + m[1].toLowerCase();
  const fm = HEX_RE.exec(String(fallback ?? '').trim());
  return fm ? '#' + fm[1].toLowerCase() : '#4a3343';
}

/** 讀取並整理 config/salon.json */
export function salonRules(raw = {}) {
  const r = obj(raw);
  const p = obj(r.price);
  const num = (v, min, max, d) => {
    const n = Number(v);
    return v !== '' && v !== null && v !== undefined && Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : d;
  };
  const poolRaw = Array.isArray(p.gemPool) ? p.gemPool : DEFAULTS.gemPool;
  const gemPool = [...new Set(poolRaw.map((x) => String(x || '').trim()).filter((x) => /^[a-z0-9-]{1,30}$/.test(x)))];
  const price = {
    coins: num(p.coins, 0, 100000, DEFAULTS.coins),
    gemCount: num(p.gemCount, 0, 10000, DEFAULTS.gemCount),
    gemPool: gemPool.length ? gemPool : [...DEFAULTS.gemPool],
    dailyMax: num(p.dailyMax, 0, 1000, DEFAULTS.dailyMax),
  };

  const catRaw = obj(r.catalog);
  const catalog = {};
  for (const k of ALL_CATEGORIES) {
    const list = Array.isArray(catRaw[k]) ? catRaw[k] : [];
    const cleaned = [];
    for (let i = 0; i < list.length; i++) {
      const it = obj(list[i]);
      const id = num(it.id, 1, 1295, i + 1);
      cleaned.push({ ...it, id, name: String(it.name || `#${id}`) });
    }
    if (!cleaned.length) {
      for (let i = 1; i <= 20; i++) cleaned.push({ id: i, name: `#${i}` });
    }
    catalog[k] = cleaned;
  }

  const presetRaw = obj(r.colorPresets);
  const cleanPresets = (arr) => (Array.isArray(arr) ? arr : [])
    .map((x) => ({ name: String(x?.name || ''), hex: cleanHex(x?.hex, '') }))
    .filter((x) => HEX_RE.test(x.hex));
  const colorPresets = {
    eye: cleanPresets(presetRaw.eye),
    hair: cleanPresets(presetRaw.hair),
  };

  const dRaw = obj(r.defaults);
  const defaults = {
    eye: num(dRaw.eye, 1, catalog.eye.length, DEFAULTS.defaults.eye),
    brow: num(dRaw.brow, 1, catalog.brow.length, DEFAULTS.defaults.brow),
    nose: num(dRaw.nose, 1, catalog.nose.length, DEFAULTS.defaults.nose),
    mouth: num(dRaw.mouth, 1, catalog.mouth.length, DEFAULTS.defaults.mouth),
    faceShape: num(dRaw.faceShape, 1, catalog.faceShape.length, DEFAULTS.defaults.faceShape),
    hair: num(dRaw.hair, 1, catalog.hair.length, DEFAULTS.defaults.hair),
    eyeColor: cleanHex(dRaw.eyeColor, DEFAULTS.defaults.eyeColor),
    hairColor: cleanHex(dRaw.hairColor, DEFAULTS.defaults.hairColor),
    outfit: num(dRaw.outfit, 0, catalog.outfit.length, DEFAULTS.defaults.outfit),
    top: num(dRaw.top, 0, catalog.top.length, DEFAULTS.defaults.top),
    bottom: num(dRaw.bottom, 0, catalog.bottom.length, DEFAULTS.defaults.bottom),
    glasses: num(dRaw.glasses, 0, catalog.glasses.length, DEFAULTS.defaults.glasses),
    hat: num(dRaw.hat, 0, catalog.hat.length, DEFAULTS.defaults.hat),
    shoes: num(dRaw.shoes, 1, catalog.shoes.length, DEFAULTS.defaults.shoes),
  };

  return { price, catalog, colorPresets, defaults };
}

function maxIdOf(rules, category) {
  const list = rules?.catalog?.[category];
  if (!Array.isArray(list) || !list.length) return 20;
  let max = 0;
  for (const it of list) if (it.id > max) max = it.id;
  return max || list.length;
}

function clampItem(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/** 預設小公主造型（可帶入 config/world.json 的 avatar 顏色覆蓋預設瞳色與髮色） */
export function defaultStyle(rules, avatarColors = {}) {
  const r = rules || salonRules({});
  const d = r.defaults;
  return normalizeStyle({
    ...d,
    eyeColor: avatarColors.eye || d.eyeColor,
    hairColor: avatarColors.hair || d.hairColor,
  }, r);
}

/**
 * 整理造型物件並強制維持「套裝 ⇔ (上衣＋褲子)」互斥不變量：
 * - 若 outfit > 0：自動把 top = 0、bottom = 0
 * - 若 outfit === 0：確保 top >= 1 且 bottom >= 1（未選時補上預設值）
 */
export function normalizeStyle(raw, rules) {
  const r = rules || salonRules({});
  const d = r.defaults;
  const s = obj(raw);

  const out = {
    eye: clampItem(s.eye, 1, maxIdOf(r, 'eye'), d.eye),
    brow: clampItem(s.brow, 1, maxIdOf(r, 'brow'), d.brow),
    nose: clampItem(s.nose, 1, maxIdOf(r, 'nose'), d.nose),
    mouth: clampItem(s.mouth, 1, maxIdOf(r, 'mouth'), d.mouth),
    faceShape: clampItem(s.faceShape, 1, maxIdOf(r, 'faceShape'), d.faceShape),
    hair: clampItem(s.hair, 1, maxIdOf(r, 'hair'), d.hair),
    eyeColor: cleanHex(s.eyeColor, d.eyeColor),
    hairColor: cleanHex(s.hairColor, d.hairColor),
    outfit: clampItem(s.outfit, 0, maxIdOf(r, 'outfit'), d.outfit),
    top: clampItem(s.top, 0, maxIdOf(r, 'top'), d.top),
    bottom: clampItem(s.bottom, 0, maxIdOf(r, 'bottom'), d.bottom),
    glasses: clampItem(s.glasses, 0, maxIdOf(r, 'glasses'), d.glasses),
    hat: clampItem(s.hat, 0, maxIdOf(r, 'hat'), d.hat),
    shoes: clampItem(s.shoes, 1, maxIdOf(r, 'shoes'), d.shoes),
  };

  if (out.outfit > 0) {
    out.top = 0;
    out.bottom = 0;
  } else {
    if (out.top < 1) out.top = Math.max(1, d.top || 1);
    if (out.bottom < 1) out.bottom = Math.max(1, d.bottom || 1);
  }
  return out;
}

/**
 * 在造型室點選某一個分類或顏色後的新造型（純函式）。
 * memory 可記住上次穿的上衣／褲子（{ top, bottom }），從套裝切回上衣或褲子時優先補回上次那一件。
 */
export function applyChoice(current, category, value, rules, memory = {}) {
  const r = rules || salonRules({});
  const base = normalizeStyle(current, r);
  const mem = obj(memory);
  const next = { ...base };

  if (category === 'eyeColor') {
    next.eyeColor = cleanHex(value, base.eyeColor);
    return normalizeStyle(next, r);
  }
  if (category === 'hairColor') {
    next.hairColor = cleanHex(value, base.hairColor);
    return normalizeStyle(next, r);
  }
  if (!ALL_CATEGORIES.includes(category)) return base;

  const max = maxIdOf(r, category);
  const min = OPTIONAL_CATEGORIES.includes(category) ? 0 : 1;
  const val = clampItem(value, min, max, base[category]);

  if (category === 'outfit') {
    if (val > 0) {
      // 穿上套裝：自動卸下上衣與褲子
      next.outfit = val;
      next.top = 0;
      next.bottom = 0;
    } else {
      // 卸下套裝：補回上衣與褲子
      next.outfit = 0;
      next.top = clampItem(mem.top, 1, maxIdOf(r, 'top'), Math.max(1, r.defaults.top || 1));
      next.bottom = clampItem(mem.bottom, 1, maxIdOf(r, 'bottom'), Math.max(1, r.defaults.bottom || 1));
    }
    return normalizeStyle(next, r);
  }

  if (category === 'top') {
    // 選上衣時若原本穿套裝，自動卸下套裝並補上褲子
    next.outfit = 0;
    next.top = clampItem(val, 1, max, Math.max(1, r.defaults.top || 1));
    if (next.bottom < 1) {
      next.bottom = clampItem(mem.bottom, 1, maxIdOf(r, 'bottom'), Math.max(1, r.defaults.bottom || 1));
    }
    return normalizeStyle(next, r);
  }

  if (category === 'bottom') {
    // 選褲子時若原本穿套裝，自動卸下套裝並補上上衣
    next.outfit = 0;
    next.bottom = clampItem(val, 1, max, Math.max(1, r.defaults.bottom || 1));
    if (next.top < 1) {
      next.top = clampItem(mem.top, 1, maxIdOf(r, 'top'), Math.max(1, r.defaults.top || 1));
    }
    return normalizeStyle(next, r);
  }

  next[category] = val;
  return normalizeStyle(next, r);
}

/** 比較兩套造型有哪些欄位不同（空陣列表示完全一樣） */
export function diffStyle(a, b, rules) {
  const r = rules || salonRules({});
  const sa = normalizeStyle(a, r);
  const sb = normalizeStyle(b, r);
  const keys = [...ALL_CATEGORIES, 'eyeColor', 'hairColor'];
  return keys.filter((k) => sa[k] !== sb[k]);
}

export function sameStyle(a, b, rules) {
  return diffStyle(a, b, rules).length === 0;
}

/**
 * 把造型壓縮成符合 backend/Code.gs key 規則（^[a-z0-9-]{1,60}$）的字串：
 * 格式：sty-<ts36>-<6位臉部base36><12位服裝base36(每項2碼)>-<眼色6碼>-<髮色6碼>
 * 長度約 45 字元（< 60），臉部每項可擴充到 35 款、服裝每項可擴充到 1,295 款，不需修改 Apps Script！
 */
export function encodeStyleKey({ at = Date.now(), style, rules, seq = 0 } = {}) {
  const r = rules || salonRules({});
  const s = normalizeStyle(style, r);
  const stamp = Math.max(1, Math.floor(Number(at)) || Date.now());
  const ts = stamp.toString(36) + (seq > 0 ? Math.floor(seq).toString(36) : '');
  const f6 = FACE_CATEGORIES.map((k) => Math.min(35, Math.max(0, s[k])).toString(36)).join('');
  const c12 = CLOTH_CATEGORIES.map((k) => Math.min(1295, Math.max(0, s[k])).toString(36).padStart(2, '0')).join('');
  const eyeHex = cleanHex(s.eyeColor, r.defaults.eyeColor).slice(1);
  const hairHex = cleanHex(s.hairColor, r.defaults.hairColor).slice(1);
  return `${SALON_KEY_PREFIX}${ts}-${f6}${c12}-${eyeHex}-${hairHex}`;
}

/** 從建設本的 key 解碼回造型物件；不是造型室紀錄就回傳 null */
export function decodeStyleKey(key, rules) {
  const str = String(key || '');
  if (!str.startsWith(SALON_KEY_PREFIX)) return null;
  const parts = str.split('-');
  if (parts.length !== 5 || parts[0] !== 'sty') return null;
  const [, ts, packed, eyeHex, hairHex] = parts;
  if (!B36_RE.test(ts) || !B36_RE.test(packed) || packed.length !== 18) return null;
  if (!/^[0-9a-f]{6}$/.test(eyeHex) || !/^[0-9a-f]{6}$/.test(hairHex)) return null;

  const raw = { eyeColor: '#' + eyeHex, hairColor: '#' + hairHex };
  for (let i = 0; i < FACE_CATEGORIES.length; i++) {
    raw[FACE_CATEGORIES[i]] = parseInt(packed[i], 36);
  }
  for (let i = 0; i < CLOTH_CATEGORIES.length; i++) {
    const start = 6 + i * 2;
    raw[CLOTH_CATEGORIES[i]] = parseInt(packed.slice(start, start + 2), 36);
  }
  return normalizeStyle(raw, rules);
}

/** 這筆建設紀錄是不是造型室的換裝紀錄 */
export function isSalonBuild(b) {
  return !!b && b.kind === 'look' && typeof b.key === 'string' && b.key.startsWith(SALON_KEY_PREFIX);
}

/** 從建設本（effective builds）挑出全部造型室換裝紀錄，照時間由舊到新排好 */
export function salonHistory(builds = [], rules) {
  const r = rules || salonRules({});
  const out = [];
  for (const b of Array.isArray(builds) ? builds : []) {
    if (!isSalonBuild(b)) continue;
    const style = decodeStyleKey(b.key, r);
    if (style) out.push({ build: b, style });
  }
  out.sort((a, b) => (a.build.at - b.build.at) || (a.build.id < b.build.id ? -1 : a.build.id > b.build.id ? 1 : 0));
  return out;
}

/** 這個小孩目前的造型（最後一次在造型室換好的；還沒換過就回傳預設小公主造型） */
export function currentStyle(builds = [], rules, avatarColors = {}) {
  const r = rules || salonRules({});
  const hist = salonHistory(builds, r);
  if (!hist.length) return defaultStyle(r, avatarColors);
  return hist[hist.length - 1].style;
}

/** FNV-1a 32-bit 穩定雜湊（決定性抽出本次隨機寶石，重開視窗也不會洗掉） */
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 決定下一次換裝要消耗哪一種隨機寶石（綁定小孩＋累計換裝次數，換完一次後下一次重新抽） */
export function nextGemForSalon({ kid = '', count = 0, rules } = {}) {
  const r = rules || salonRules({});
  const pool = r.price.gemPool;
  if (!pool.length) return 'math';
  if (pool.length === 1) return pool[0];
  const idx = hashStr(`${kid}|salon-gem|${Math.max(0, Math.floor(Number(count) || 0))}`) % pool.length;
  return pool[idx];
}

/** 算出這次換裝的價格：{ coins, gems: { [code]: n }, gemCode, gemCount, count } */
export function salonPrice({ kid = '', builds = [], rules } = {}) {
  const r = rules || salonRules({});
  const count = salonHistory(builds, r).length;
  const gemCode = nextGemForSalon({ kid, count, rules: r });
  const gemCount = r.price.gemCount;
  const gems = gemCount > 0 && gemCode ? { [gemCode]: gemCount } : {};
  return {
    coins: r.price.coins,
    gems,
    gemCode,
    gemCount,
    count,
  };
}

/**
 * 造型室目前能不能結帳換裝：
 * - 沒登入：state = 'locked'
 * - 資源夠：state = 'ready'
 * - 歐巴幣或隨機寶石不夠：state = 'short'（回傳 short: { coins, gems }）
 */
export function salonState({ kid = '', wallet = { coins: 0, gems: {} }, builds = [], rules } = {}) {
  const r = rules || salonRules({});
  const price = salonPrice({ kid, builds, rules: r });
  if (!kid) return { state: 'locked', price, short: { coins: 0, gems: {} } };
  const check = canAfford({ coins: wallet?.coins || 0, gems: wallet?.gems || {} }, price);
  return {
    state: check.ok ? 'ready' : 'short',
    price,
    short: check.short,
  };
}

/** 產生一筆造型室換裝的建設本紀錄（可直接送進 builds.add 與 backend/Code.gs） */
export function salonRecord({ id, at = Date.now(), style, price, rules, existing = [] } = {}) {
  const r = rules || salonRules({});
  const used = new Set((Array.isArray(existing) ? existing : []).map((b) => b?.key));
  let seq = 0;
  let key = encodeStyleKey({ at, style, rules: r, seq });
  while (used.has(key) && seq < 35) {
    seq += 1;
    key = encodeStyleKey({ at, style, rules: r, seq });
  }
  const gems = {};
  for (const [k, v] of Object.entries(obj(price?.gems))) {
    const n = Math.floor(Number(v));
    if (n > 0) gems[k] = n;
  }
  return {
    id: String(id || ''),
    at: Math.floor(Number(at)) || Date.now(),
    kind: 'look',
    key,
    coins: Math.max(0, Math.floor(Number(price?.coins)) || 0),
    gems,
  };
}

/** 產生一套和諧可愛的隨機試搭造型（50% 穿套裝、50% 穿上衣＋褲子） */
export function randomStyle(rules, rand = Math.random) {
  const r = rules || salonRules({});
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const pickId = (cat) => pick(r.catalog[cat]).id;
  const useOutfit = rand() < 0.45;
  const wearGlasses = rand() < 0.35;
  const wearHat = rand() < 0.65;
  const eyeColor = r.colorPresets.eye.length ? pick(r.colorPresets.eye).hex : r.defaults.eyeColor;
  const hairColor = r.colorPresets.hair.length ? pick(r.colorPresets.hair).hex : r.defaults.hairColor;
  return normalizeStyle({
    eye: pickId('eye'),
    brow: pickId('brow'),
    nose: pickId('nose'),
    mouth: pickId('mouth'),
    faceShape: pickId('faceShape'),
    hair: pickId('hair'),
    eyeColor,
    hairColor,
    outfit: useOutfit ? pickId('outfit') : 0,
    top: useOutfit ? 0 : pickId('top'),
    bottom: useOutfit ? 0 : pickId('bottom'),
    glasses: wearGlasses ? pickId('glasses') : 0,
    hat: wearHat ? pickId('hat') : 0,
    shoes: pickId('shoes'),
  }, r);
}

/** 找出某分類指定 id 的項目資料 */
export function itemOf(rules, category, id) {
  const list = rules?.catalog?.[category];
  if (!Array.isArray(list)) return null;
  return list.find((x) => x.id === Number(id)) || null;
}
