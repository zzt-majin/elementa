// engine/playground.js
// 三個遊樂設施怎麼玩（2026-11-29 家長決定，第 3 段）。純邏輯，不碰畫面、不含小孩名字。
//   盪鞦韆（節奏版）：坐上去自己小小地盪；盪到後面最高點（亮黃圈）按空白鍵越盪越高，太早太晚加得少；
//     高度 = 鞦韆最高點比最低點高幾公分。最高紀錄、破紀錄跳「新紀錄！」。
//   溜滑梯：爬梯子、溜下來，可以一直溜；附近自己的狗（不是貓、肚子不餓）跑到底下等（world/main.js 做）。
//   溜索：走到任一頭的高台，溜到對面，比走路快 3 倍。
// 玩不花也不給歐巴幣。
//
// 記在建設本（engine/build.js，送到試算表「建設」工作表的「擺放」類型），不用改 Apps Script：
//   第一次玩：kind 'place'、key 'play-<swing|slide|zipline>'（同一個 key 只算第一筆 → 日記「第一次玩盪鞦韆！」）。
//   盪鞦韆最高紀錄：kind 'place'、key 'best-swing-<公分>'，最高紀錄 = 這種紀錄裡最大的數字（換裝置也看得到）。
//   這兩種 key 不是 'place-' 開頭，engine/craft.js 的 parsePlace 不會當成調整位置。

import { rideRules } from './rides.js';

export const PLAY_TYPES = ['swing', 'slide', 'zipline', 'gondola', 'cannon', 'portal']; // 後三個是橋旁邊的新設施（2026-12-23）
const FIRST = new RegExp('^play-(' + PLAY_TYPES.join('|') + ')$');
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
/** 鏡頭：{ distance, height, lookHeight }（公尺） */
const camOf = (v, def) => {
  const c = isObj(v) ? v : {};
  return { distance: num(c.distance, def.distance, 1, 20), height: num(c.height, def.height, -2, 10), lookHeight: num(c.lookHeight, def.lookHeight, 0, 4) };
};

const DEFAULTS = {
  swing: { period: 2.4, start: 14, min: 10, max: 80, great: 0.16, good: 0.36, boostGreat: 8, boostGood: 4, decay: 1, rope: 1.92,
    // 按 C 換鏡頭（2026-12-16 家長試玩意見）：正面鏡頭、公主的眼睛（eye：眼睛離腳底多高、在臉前面多遠、往前看多遠）
    camFront: { distance: 3.2, height: 0.35, lookHeight: 1.1 }, eye: { up: 1.35, ahead: 0.3, look: 4 } },
  slide: {
    walk: 2.6, climb: 1.6, slide: 1.1, land: 0.7, dogRange: 15, dogStay: 12, pan: 1.4, wave: 1.8,
    camBack: { distance: 3.6, height: 0.9, lookHeight: 1.1 },
    camFront: { distance: 2.6, height: 0.25, lookHeight: 1.5 },
  },
  zipline: {
    times: 3, climb: 2.2, down: 1.6, pan: 1.0,
    camBack: { distance: 3.6, height: 0.9, lookHeight: 1.1 },
    camFront: { distance: 2.6, height: 0.25, lookHeight: 1.5 },
    closeAt: 0.4, closeMeters: 2, closeSec: 1.5,
    close: { distance: 2.6, height: 0.15, lookHeight: 1.7 },
    arriveTurn: 2.3, arriveMin: 1.2,
    arrive: { distance: 5.5, height: 1.6, lookHeight: 1.2 },
    jump: 0.6, jumpSec: 0.55,
  },
};

/** config/toys.json 的 play → 規則；數字不合理就用預設 */
export function playRules(raw = {}) {
  const c = isObj(raw) ? raw : {};
  const s = isObj(c.swing) ? c.swing : {};
  const l = isObj(c.slide) ? c.slide : {};
  const z = isObj(c.zipline) ? c.zipline : {};
  const D = DEFAULTS;
  const swing = {
    period: num(s.period, D.swing.period, 0.8, 8),
    start: num(s.start, D.swing.start, 0, 60),
    min: num(s.min, D.swing.min, 0, 60),
    max: num(s.max, D.swing.max, 20, 89),
    great: num(s.great, D.swing.great, 0.02, 1),
    good: num(s.good, D.swing.good, 0.02, 1.5),
    boostGreat: num(s.boostGreat, D.swing.boostGreat, 0, 40),
    boostGood: num(s.boostGood, D.swing.boostGood, 0, 40),
    decay: num(s.decay, D.swing.decay, 0, 20),
    rope: num(s.rope, D.swing.rope, 0.3, 6),
    camFront: camOf(s.camFront, D.swing.camFront),
    eye: {
      up: num(s.eye?.up, D.swing.eye.up, 0.3, 3),
      ahead: num(s.eye?.ahead, D.swing.eye.ahead, 0, 2),
      look: num(s.eye?.look, D.swing.eye.look, 1, 20),
    },
  };
  if (swing.good < swing.great) swing.good = swing.great;
  if (swing.min > swing.max) swing.min = swing.max;
  swing.start = Math.min(swing.max, Math.max(swing.min, swing.start));
  return {
    rides: rideRules(c),
    swing,
    slide: {
      walk: num(l.walk, D.slide.walk, 0.5, 10),
      climb: num(l.climb, D.slide.climb, 0.2, 10),
      slide: num(l.slide, D.slide.slide, 0.2, 10),
      land: num(l.land, D.slide.land, 0, 5),
      dogRange: num(l.dogRange, D.slide.dogRange, 0, 100),
      dogStay: num(l.dogStay, D.slide.dogStay, 1, 120),
      pan: num(l.pan, D.slide.pan, 0.2, 10),
      wave: num(l.wave, D.slide.wave, 0, 10),
      camBack: camOf(l.camBack, D.slide.camBack),
      camFront: camOf(l.camFront, D.slide.camFront),
    },
    zipline: {
      times: num(z.times, D.zipline.times, 1, 10),
      climb: num(z.climb, D.zipline.climb, 0.2, 10),
      down: num(z.down, D.zipline.down, 0.2, 10),
      // 鏡頭和動作（2026-12-12 家長試玩意見）
      pan: num(z.pan, D.zipline.pan, 0.2, 10),
      camBack: camOf(z.camBack, D.zipline.camBack),
      camFront: camOf(z.camFront, D.zipline.camFront),
      closeAt: num(z.closeAt, D.zipline.closeAt, 0.05, 0.8),
      closeMeters: num(z.closeMeters, D.zipline.closeMeters, 0.5, 10),
      closeSec: num(z.closeSec, D.zipline.closeSec, 0.3, 6),
      close: camOf(z.close, D.zipline.close),
      arriveTurn: num(z.arriveTurn, D.zipline.arriveTurn, -Math.PI, Math.PI),
      arriveMin: num(z.arriveMin, D.zipline.arriveMin, 0.3, 6),
      arrive: camOf(z.arrive, D.zipline.arrive),
      jump: num(z.jump, D.zipline.jump, 0, 3),
      jumpSec: num(z.jumpSec, D.zipline.jumpSec, 0.2, 3),
    },
  };
}

// ---------- 盪鞦韆 ----------
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
/**
 * 一個盪鞦韆的狀態。角度 = amp × sin(phase)，amp 是度數；phase 每秒走 2π / period。
 * 正的角度往前（小公主面對的方向），後面最高點在 phase = 3π/2。
 */
export function swingStart(rules) {
  return { amp: rules.swing.start, phase: 0, cycle: cycleOf(0), pumped: -99, top: 0, last: '' };
}
/** 第幾輪：每過一次前面最高點（phase = π/2 + 2πk）算新的一輪；後面最高點在一輪的正中間 */
export const cycleOf = (phase) => Math.floor((phase - Math.PI / 2) / TAU);
/** 現在的角度（弧度） */
export const swingAngle = (s) => s.amp * RAD * Math.sin(s.phase);
/** 擺到 amp 度時，鞦韆比最低點高幾公分 */
export const heightOf = (amp, rope) => Math.round(rope * (1 - Math.cos(amp * RAD)) * 100);
/** 離最近一次「後面最高點」還有幾秒（負的是已經過了） */
export function toBackPeak(s, rules) {
  const per = rules.swing.period;
  let d = (3 * Math.PI) / 2 - (((s.phase % TAU) + TAU) % TAU);
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return (d / TAU) * per;
}
/** 黃圈亮不亮：離後面最高點在 good 秒內 */
export const ringOn = (s, rules) => Math.abs(toBackPeak(s, rules)) <= rules.swing.good;
/** 每一格：自己慢慢變小（不會小於 min）、往前走 */
export function swingStep(s, dt, rules) {
  const r = rules.swing;
  s.phase += (dt / r.period) * TAU;
  s.cycle = cycleOf(s.phase); // 過了前面最高點：新的一輪，又可以按一次
  s.amp = Math.max(r.min, s.amp - r.decay * dt);
  s.top = Math.max(s.top, heightOf(s.amp, r.rope));
  return s;
}
/**
 * 按空白鍵（點畫面）用力盪。每一輪只算第一次按。
 * 回傳 'great'（剛好在黃圈）、'early'／'late'（早了、晚了一點，加得少）、'miss'（離太遠，不加）、'wait'（這一輪按過了）
 */
export function swingPump(s, rules) {
  const r = rules.swing;
  if (s.pumped === s.cycle) return 'wait';
  const d = toBackPeak(s, rules);
  const a = Math.abs(d);
  let res = 'miss';
  if (a <= r.great) res = 'great';
  else if (a <= r.good) res = d > 0 ? 'early' : 'late';
  if (res !== 'miss') {
    s.pumped = s.cycle;
    s.amp = Math.min(r.max, s.amp + (res === 'great' ? r.boostGreat : r.boostGood));
    s.top = Math.max(s.top, heightOf(s.amp, r.rope));
  }
  s.last = res;
  return res;
}

// ---------- 溜索 ----------
/** 溜過去要幾秒：鋼索長 len 公尺、小公主走路每秒 speed 公尺，快 times 倍 */
export const zipSeconds = (len, speed, rules) => Math.max(0.5, len / (Math.max(0.1, speed) * rules.zipline.times));

// ---------- 紀錄 ----------
/** 第一次玩的紀錄（不花、不給歐巴幣） */
export function playRecord({ id, at, type }) {
  if (!PLAY_TYPES.includes(type)) return null;
  return { id, at, kind: 'place', key: 'play-' + type, coins: 0, gems: {} };
}
/** 盪鞦韆的最高紀錄（公分，1～100000） */
export function bestRecord({ id, at, cm }) {
  const n = Math.round(Number(cm));
  if (!(n >= 1 && n <= 100000)) return null;
  return { id, at, kind: 'place', key: 'best-swing-' + n, coins: 0, gems: {} };
}
/** 從建設本算：哪幾種玩過了（type → 第一次的時間）、盪鞦韆最高紀錄幾公分 */
export function playsOf(builds) {
  const first = {};
  let best = 0;
  for (const b of Array.isArray(builds) ? builds : []) {
    if (b?.kind !== 'place' || typeof b.key !== 'string') continue;
    let m = FIRST.exec(b.key);
    if (m) { if (!(m[1] in first) || b.at < first[m[1]]) first[m[1]] = b.at; continue; }
    m = /^best-swing-(\d{1,6})$/.exec(b.key);
    if (m) best = Math.max(best, Number(m[1]));
  }
  return { first, best };
}
/** 日記：哪一筆是第一次玩（回傳種類或 ''） */
export function firstPlayType(b) {
  if (b?.kind !== 'place') return '';
  const m = FIRST.exec(b.key || '');
  return m ? m[1] : '';
}

// ---------- 遊戲世界旋轉木馬：隨機轉頭面對鏡頭並揮手（2026-12-03 家長定） ----------
const GREET_MAX_YAW = 1.36; // 約 ±78°，自然轉頭不扭脖子
const GREET_MAX_PITCH = 0.22;
const GREET_FADE = 0.45;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => {
  let d = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return d;
};

/** 建立旋轉木馬隨機打招呼狀態 */
export function carouselGreetStart(rand = Math.random) {
  return {
    wait: 2.0 + rand() * 2.4,
    active: false,
    t: 0,
    dur: 0,
    blend: 0,
    yaw: 0,
    pitch: 0,
    side: 1, // +1 = 靠 +x 側（armR）、-1 = 靠 -x 側（armL）
    defer: 0,
  };
}

/**
 * 推進旋轉木馬打招呼動畫。
 * relYaw：鏡頭相對於小公主面向的水平角度（弧度，0 = 正前方、>0 = +x 側、<0 = -x 側）
 * pitch：鏡頭相對於小公主頭部的俯仰角（弧度，正 = 向下看、負 = 向上看）
 */
export function carouselGreetStep(g, dt, { relYaw = 0, pitch = 0 } = {}, rand = Math.random) {
  const stepDt = Math.max(0, Number(dt) || 0);
  const rel = wrapAngle(Number(relYaw) || 0);
  const targetYaw = clamp(rel, -GREET_MAX_YAW, GREET_MAX_YAW);
  const targetPitch = clamp(Number(pitch) || 0, -GREET_MAX_PITCH, GREET_MAX_PITCH);

  let startedNow = false;
  if (!g.active) {
    g.wait -= stepDt;
    g.blend = Math.max(0, g.blend - stepDt / GREET_FADE);
    if (g.wait <= 0) {
      // 若鏡頭剛好在正背後且還沒延後太多次，稍微等木馬轉到側邊／正面再揮手更自然
      if (Math.abs(rel) > 2.25 && g.defer < 3) {
        g.defer += 1;
        g.wait = 0.45;
      } else {
        g.active = true;
        g.t = 0;
        g.defer = 0;
        g.dur = 2.6 + rand() * 1.1;
        g.side = rel >= 0 ? 1 : -1;
        g.yaw = targetYaw;
        g.pitch = targetPitch;
        startedNow = true;
      }
    }
  }

  if (g.active) {
    if (!startedNow) g.t += stepDt;
    const inK = clamp(g.t / GREET_FADE, 0, 1);
    const outK = clamp((g.dur - g.t) / GREET_FADE, 0, 1);
    const raw = Math.min(inK, outK);
    g.blend = raw * raw * (3 - 2 * raw);
    const track = 1 - Math.exp(-8 * stepDt);
    g.yaw += (targetYaw - g.yaw) * track;
    g.pitch += (targetPitch - g.pitch) * track;
    if (g.t >= g.dur) {
      g.active = false;
      g.blend = 0;
      g.wait = 4.0 + rand() * 4.2;
    }
  }

  const k = g.blend;
  return {
    active: g.active,
    blend: k,
    headY: g.yaw * k,
    headX: g.pitch * k,
    headZ: (g.yaw >= 0 ? -0.09 : 0.09) * k,
    side: g.side,
    wavePhase: g.t * 8.2,
  };
}
