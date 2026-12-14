// engine/skateboard.js
// 滑板（2026-12-13 家長 ok）。純計算，不碰畫面、不碰 three.js；數字在 config/toys.json 的 skateboard，價錢照 config/salon.json 的 price。
//
//   商店「道具」買一次（toys.json items 的 skateboard，type 'board'）。按快捷列（預設第 6 格）踩上、再按一次下來。
//   滑板在腳下，不佔手：手上還能拿飛盤、鈴鐺。速度是走路的 times（2）倍；喝草莓飲料時照快的那個算，不疊加。
//   站在板子上膝蓋微彎，每隔 pushEvery 秒用右腳往後蹬一下；停下來就不蹬，板子停住。
//   溜滑板時不能砍樹、撿石頭、蓋東西（要先下來）；過橋、走公路都可以。
//   造型室換板面和輪子顏色（palettes 12 組）：一次 salon.json 的 coins 歐巴幣＋gemCount 顆隨機寶石。
//     紀錄：建設本 kind 'look'、key 'sk8-<base36時間>-<第幾組>'（不用改 Apps Script）。
//   第一次溜：建設本 kind 'place'、key 'play-skateboard' → 日記「第一次溜滑板！」。
import { canAfford } from './economy.js';
import { effectiveBuilds } from './build.js';
import { salonRules, nextGemForSalon } from './salon.js';

export const SKATE_CODE = 'skateboard';
export const BOARD_KEY_PREFIX = 'sk8-';
export const FIRST_RIDE_KEY = 'play-skateboard';
const BOARD_KEY = /^sk8-([0-9a-z]{1,10})-(\d{1,2})$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export const SKATE_DEFAULTS = Object.freeze({ times: 2, lift: 0.13, pushEvery: 1.5, pushTime: 0.55, crouch: 0.32 });
const DEFAULT_PALETTE = Object.freeze({ name: '粉紅', deck: '#ff8fb1', stripe: '#ffffff', wheel: '#ffd166' });

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, d, lo, hi) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);

/** config/toys.json 的 skateboard → 規則 */
export function skateRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const palettes = (Array.isArray(r.palettes) ? r.palettes : [])
    .filter((p) => isObj(p) && HEX.test(String(p.deck)) && HEX.test(String(p.wheel)))
    .slice(0, 40)
    .map((p) => ({ name: String(p.name || ''), deck: p.deck, stripe: HEX.test(String(p.stripe)) ? p.stripe : '#ffffff', wheel: p.wheel }));
  return {
    code: /^[a-z0-9-]{1,30}$/.test(String(r.code || '')) ? r.code : SKATE_CODE,
    times: num(r.times, SKATE_DEFAULTS.times, 1, 10),
    lift: num(r.lift, SKATE_DEFAULTS.lift, 0, 1),
    pushEvery: num(r.pushEvery, SKATE_DEFAULTS.pushEvery, 0.4, 10),
    pushTime: num(r.pushTime, SKATE_DEFAULTS.pushTime, 0.1, 3),
    crouch: num(r.crouch, SKATE_DEFAULTS.crouch, 0, 1.2),
    palettes: palettes.length ? palettes : [{ ...DEFAULT_PALETTE }],
  };
}

/** 這個道具是不是踩在腳下的（滑板） */
export const isBoard = (items, code) => !!code && (items || []).some((i) => i && i.code === code && i.type === 'board');

/** 溜滑板時走路快幾倍：和草莓飲料比，照快的那個（不疊加） */
export const rideBoost = (boost, times) => Math.max(Number(boost) > 0 ? Number(boost) : 1, Number(times) > 0 ? Number(times) : 1);

// ---------- 板子顏色（造型室） ----------
/** 建設本的一筆是不是換滑板顏色；是的話回傳第幾組，不是回傳 -1 */
export function boardPaletteOf(b) {
  if (!b || b.kind !== 'look' || typeof b.key !== 'string') return -1;
  const m = BOARD_KEY.exec(b.key);
  return m ? Number(m[2]) : -1;
}
/** 換過幾次滑板顏色（照時間） */
export function boardHistory(builds) {
  return effectiveBuilds(Array.isArray(builds) ? builds : []).filter((b) => boardPaletteOf(b) >= 0).sort((a, b) => a.at - b.at);
}
/** 現在是第幾組顏色（最後一次換的；沒換過是 0；超過組數也回 0） */
export function currentBoard(builds, rules = skateRules({})) {
  const h = boardHistory(builds);
  const n = h.length ? boardPaletteOf(h[h.length - 1]) : 0;
  return n >= 0 && n < rules.palettes.length ? n : 0;
}
/** 換一次顏色的價錢：和換公主造型一樣（salon.json 的 price），隨機寶石照換滑板的次數輪 */
export function boardPrice({ kid = '', builds = [], salon } = {}) {
  const r = salon || salonRules({});
  const count = boardHistory(builds).length;
  const gemCode = nextGemForSalon({ kid: kid + '|board', count, rules: r });
  const gemCount = r.price.gemCount;
  return { coins: r.price.coins, gems: gemCount > 0 && gemCode ? { [gemCode]: gemCount } : {}, gemCode, gemCount, count };
}
/**
 * 造型室「滑板」能不能換：state 'locked'（沒登入）、'notOwned'（還沒買滑板）、'ready'、'short'（不夠，short 是還差多少）
 */
export function boardState({ kid = '', wallet = { coins: 0, gems: {} }, builds = [], salon, owned = false } = {}) {
  const price = boardPrice({ kid, builds, salon });
  if (!kid) return { state: 'locked', price, short: { coins: 0, gems: {} } };
  if (!owned) return { state: 'notOwned', price, short: { coins: 0, gems: {} } };
  const check = canAfford({ coins: wallet?.coins || 0, gems: wallet?.gems || {} }, price);
  return { state: check.ok ? 'ready' : 'short', price, short: check.short };
}
/** 換滑板顏色的建設本紀錄；existing 裡有同樣的 key 就把時間往後挪 1 毫秒 */
export function boardRecord({ id, at = Date.now(), palette, price, rules = skateRules({}), existing = [] } = {}) {
  const n = Math.floor(Number(palette));
  if (!(n >= 0 && n < rules.palettes.length && n < 100)) return null;
  const used = new Set((Array.isArray(existing) ? existing : []).map((b) => b?.key));
  let t = Math.floor(Number(at)) || Date.now();
  let key = BOARD_KEY_PREFIX + t.toString(36) + '-' + n;
  while (used.has(key)) { t += 1; key = BOARD_KEY_PREFIX + t.toString(36) + '-' + n; }
  const gems = {};
  for (const [k, v] of Object.entries(isObj(price?.gems) ? price.gems : {})) { const g = Math.floor(Number(v)); if (g > 0) gems[k] = g; }
  return { id: String(id || ''), at: t, kind: 'look', key, coins: Math.max(0, Math.floor(Number(price?.coins)) || 0), gems };
}

// ---------- 第一次溜（日記） ----------
export const hasRidden = (builds) => effectiveBuilds(Array.isArray(builds) ? builds : []).some((b) => b.kind === 'place' && b.key === FIRST_RIDE_KEY);
export function firstRideRecord({ id, at = Date.now() } = {}) {
  return { id: String(id || ''), at: Math.floor(Number(at)) || Date.now(), kind: 'place', key: FIRST_RIDE_KEY, coins: 0, gems: {} };
}
/** 日記：這一筆是不是第一次溜滑板 */
export const isFirstRide = (b) => !!b && b.kind === 'place' && b.key === FIRST_RIDE_KEY;

// ---------- 溜滑板的姿勢（純計算，和 avatar/slots.js 的 stepPrincessPose 回傳一樣的欄位） ----------
export function createSkateState() { return { t: 0, push: -1, coast: 0, idle: 0, moving: 0 }; }
/**
 * 每一格的關節角度。座標和 stepPrincessPose 一樣：rotation.x > 0 往後擺、膝蓋往後彎。
 *   滑行：兩腳膝蓋微彎（crouch）、身體低一點、手往外張平衡。
 *   在動的時候每 pushEvery 秒蹬一次：右腳往後伸、碰地再收回來（pushTime 秒），左腳膝蓋多彎一點。
 *   停下來：不蹬（正在蹬的那一下做完）。
 * 回傳 { ...pose, pushing（0～1，正在蹬的程度） }
 */
export function skatePose(state, dt, speed = 0, rules = skateRules({})) {
  const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
  const moving = (Number(speed) || 0) > 0.2;
  state.t += step;
  state.idle += step;
  state.moving += ((moving ? 1 : 0) - state.moving) * Math.min(1, step * 6);
  if (state.push >= 0) {
    state.push += step;
    if (state.push >= rules.pushTime) { state.push = -1; state.coast = 0; }
  } else if (moving) {
    state.coast += step;
    if (state.coast >= rules.pushEvery) state.push = 0;
  } else state.coast = rules.pushEvery * 0.6; // 停下來再出發時，很快就蹬第一下
  const k = state.push >= 0 ? Math.sin(Math.PI * Math.min(1, state.push / rules.pushTime)) : 0;
  const c = rules.crouch;
  const breathe = Math.sin(state.idle * 2.1) * 0.01;
  return {
    bodyY: -0.04 - c * 0.06 - k * 0.04 + breathe,
    headX: -0.04 + k * 0.05,
    headZ: 0,
    hairBackX: 0.1 + state.moving * 0.18,
    hairBackZ: 0,
    skirtZ: 0,
    legLX: -c * 0.55 - k * 0.15,
    legRX: -c * 0.55 + k * 1.15,
    kneeLX: c + k * 0.3,
    kneeRX: c + k * 0.1,
    armLX: 0.1 - k * 0.25,
    armRX: 0.1 + k * 0.25,
    armLZ: -0.55,
    armRZ: 0.55,
    elbowLX: -0.3,
    elbowRX: -0.3,
    elbowLZ: 0.08,
    elbowRZ: -0.08,
    blink: false,
    pushing: k,
  };
}

// ── 沙灘上的輪子痕跡（2026-12-13 家長試玩意見） ──
// 踩著滑板在沙灘上動，左右兩排輪子各留一條細細的線，停留 stay 秒後在 fade 秒內慢慢消失。數字在 config/toys.json 的 skateboard.tracks。
export const TRACK_DEFAULTS = Object.freeze({ step: 0.18, gauge: 0.108, width: 0.035, jump: 1.5, stay: 3, fade: 1.5, max: 160, color: '#b8915a', opacity: 0.6 });

/** config/toys.json 的 skateboard.tracks → 規則；亂填用預設 */
export function trackRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const d = TRACK_DEFAULTS;
  return {
    step: num(r.step, d.step, 0.05, 2),
    gauge: num(r.gauge, d.gauge, 0, 1),
    width: num(r.width, d.width, 0.005, 0.3),
    jump: num(r.jump, d.jump, 0.2, 10),
    stay: num(r.stay, d.stay, 0, 60),
    fade: num(r.fade, d.fade, 0.1, 30),
    max: Math.round(num(r.max, d.max, 2, 600)),
    color: HEX.test(String(r.color)) ? r.color : d.color,
    opacity: num(r.opacity, d.opacity, 0.05, 1),
  };
}

/**
 * 輪子痕跡的下一段。last：上一次留痕跡的位置 { x, z }（null = 剛開始）；p：現在的位置；heading：面向（往前是 (sin, cos)）；
 * scale：小公主（和板子）的大小。走不到 step 公尺不留；一下跳太遠（jump，例如傳送）只記位置不畫。
 * 回傳 { last（新的位置）, segs: [左、右兩段 { x, z（中點）, len, angle（Y 軸轉角，往前是 (sin, cos)）, width }] }
 */
export function trackStep(last, p, heading, rules = trackRules({}), scale = 1) {
  const here = { x: Number(p?.x) || 0, z: Number(p?.z) || 0 };
  if (!last) return { last: here, segs: [] };
  const dx = here.x - last.x;
  const dz = here.z - last.z;
  const len = Math.hypot(dx, dz);
  if (len < rules.step) return { last, segs: [] };
  if (len > rules.jump) return { last: here, segs: [] };
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const angle = Math.atan2(dx, dz);
  const h = Number.isFinite(Number(heading)) ? Number(heading) : angle;
  // 左右兩排輪子：往面向的左右各偏 gauge（和沙灘腳印一樣的左右方向）
  const ox = Math.cos(h) * rules.gauge * s;
  const oz = -Math.sin(h) * rules.gauge * s;
  const mx = (here.x + last.x) / 2;
  const mz = (here.z + last.z) / 2;
  const w = rules.width * s;
  return { last: here, segs: [ { x: mx + ox, z: mz + oz, len, angle, width: w }, { x: mx - ox, z: mz - oz, len, angle, width: w } ] };
}
