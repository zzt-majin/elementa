// engine/pinball.js
// 守護神彈珠台（2026-12-28 家長 ok，v5.71.0）：台面在哪裡、球怎麼滾、加分、歐巴幣、每個週末幾局。
// 純計算，不碰 DOM、不碰 three.js。畫面在 games/pinball/，模型在 world/pinball3d.js，數字在 config/gameworld.json 的 pinball。
// 座標：x 左右 ±5，z 上下 -9（最上面）～9（最下面），球往 +z 滾。角度：擋板往上打是負的。
// 物理自己寫，固定 1/240 秒算一次，不管平板快慢，結果都一樣。
// 紀錄：kind 'place'，key 'gw-pb-YYYYMMDD-<局次>-<難度>-s<分數>'，coins 是得到幾枚（免費玩，不會扣）。
import { createRng } from './rng.js';
import { effectiveBuilds } from './build.js';

export const PIN_PREFIX = 'gw-pb-';
export const PIN_LEVELS = ['easy', 'medium', 'hard'];
export const STEP = 1 / 240;
export const BALL_R = 0.3;
export const ZODIAC_N = 12;
export const SCORE_MAX = 9999999;

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, def, min, max) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= min && n <= max ? n : def; };
const int = (...a) => Math.round(num(...a));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const LEVEL_DEFAULTS = {
  easy: { max: 6, per: 12000, gravity: 9.5, flipper: 1.54, save: 15, guard: 'ball' },
  medium: { max: 8, per: 8000, gravity: 12, flipper: 1.46, save: 10, guard: 'ball' },
  hard: { max: 10, per: 3200, gravity: 14.5, flipper: 1.38, save: 5, guard: 'game' },
};
const SCORE_DEFAULTS = { bumper: 100, small: 200, sling: 20, lane: 100, lanes: 1000, spin: 50, ramp: 1000, card: 200, cards: 2000, zodiac: 100, hole: 500 };

/** 整理 config/gameworld.json 的 pinball */
export function pinballRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const levels = {};
  for (const k of PIN_LEVELS) {
    const s = isObj(r.levels?.[k]) ? r.levels[k] : {};
    const d = LEVEL_DEFAULTS[k];
    levels[k] = {
      key: k, max: int(s.max, d.max, 1, 100), per: int(s.per, d.per, 1, 1e6), gravity: num(s.gravity, d.gravity, 5, 24),
      flipper: num(s.flipper, d.flipper, 1.2, 1.6), save: num(s.save, d.save, 0, 60), guard: ['ball', 'game', 'off'].includes(s.guard) ? s.guard : d.guard, desc: typeof s.desc === 'string' ? s.desc : '',
    };
  }
  const score = {};
  for (const k of Object.keys(SCORE_DEFAULTS)) score[k] = int(r.score?.[k], SCORE_DEFAULTS[k], 0, 1e5);
  return {
    from: DAY.test(r.from) ? r.from : '',
    weekendMax: int(r.weekendMax, 5, 0, 100),
    balls: int(r.balls, 3, 1, 9),
    revives: int(r.revives, 1, 0, 9),
    double: num(r.double, 30, 5, 300),
    stuck: num(r.stuck, 5, 1, 30),
    levels,
    score,
  };
}

// ---------- 台面（畫面照這裡的位置擺，改了要跑 tests/pinball.test.mjs） ----------
const MID = -0.5; // 左右擋板的正中間（右邊有發射道，所以偏左）
const both = (f) => [-1, 1].map((s) => f(s, (x) => MID + s * x));
export const TABLE = {
  mid: MID,
  arc: { x: 0, z: -4.3, a: 5, b: 4.6 }, // 上面的弧形牆
  lane: { x: 4.05, top: -3.9, r: 0.08, ball: { x: 4.53, z: 6.65 } }, // 發射道
  gate: [[4.05, -3.9], [5, -4.95]], // 球出去以後關起來的小門
  bumpers: [
    { id: 'rabbit', x: -2.05, z: -4.9, r: 0.98, color: '#ff7bb0' }, { id: 'tiger', x: 1.35, z: -4.9, r: 0.98, color: '#ff9d3c' },
    { id: 'dragon', x: -0.35, z: -2.75, r: 0.98, color: '#3fc58f' }, { id: 'pig', x: -0.35, z: -6.05, r: 0.62, color: '#5cb8f5', small: true },
  ],
  posts: [-2.1, -0.95, 0.25, 1.4].map((x) => ({ x, z: -7.6, half: 0.32, r: 0.11 })), // 星星道的柱子
  lanes: [-1.52, -0.35, 0.83].map((x) => ({ x, z: -7.6 })),
  wheel: { x: -0.35, z: 1.2, r: 1.96, hub: 0.55 },
  spinner: { x: -3.5, z: 2.5, half: 0.75 },
  cards: [0, 1, 2, 3, 4].map((i) => ({ x: 2.3, z: -2.3 + i * 0.78, half: 0.3 })),
  hole: { x: 2, z: 2.55, r: 0.5 },
  /** 彩虹滑道：球走的路 [x, 高度, z]；入口在左下，出口在右邊擋板上面 */
  ramp: [[-3.5, 0, 0.35], [-3.65, 0.45, -1], [-3.9, 1.3, -3], [-3.7, 1.85, -5.2], [-2.6, 2.1, -6.9], [-0.35, 2.2, -7.7], [1.9, 2.1, -6.9], [3.05, 1.9, -5], [3.2, 1.65, -2.6], [3.3, 1.35, 0], [3.2, 1.1, 2.2], [2.72, 0.85, 3.9]],
  mouth: { left: [[-4.25, 1.2], [-4.02, 0.4], [-4.17, -1.5]], roof: [-3.74, -2.15], right: [[-2.72, 1.2], [-2.98, 0.4], [-3.17, -1.5]] },
  slings: both((s, X) => ({ side: s, top: [X(2.72), 4.2], low: [X(2.72), 5.6], tip: [X(1.95), 6.2] })),
  guides: both((s, X) => ({ side: s, pts: [[X(3.72), 4.4], [X(3.72), 6.3], [X(2.1), 7.27]] })),
  wedges: [[[-5, 2.5], [-4.3, 3.3], [-5, 3.9]], [[3.97, 2.4], [3.28, 3.2], [3.97, 3.8]]], // 旁邊的小山坡：把球推回中間
  guards: [{ id: 'rat', side: -1, x: -4.58, z: 7.4 }, { id: 'monkey', side: 1, x: 3.6, z: 7.4 }], // 兩邊的守門員：球掉到旁邊時踢回去
  flippers: both((s, X) => ({ side: s, x: X(1.95), z: 7.55, r0: 0.27, r1: 0.16 })),
  flip: { rest: 0.42, up: -0.5, speed: 17 }, // 擋板放下、打上去的角度（弧度），一秒轉多少
  drain: 9.1,
};

/** 不會動的牆：線段和圓 */
function solids() {
  const seg = [];
  const line = (pts, r, e, more = {}) => { for (let i = 1; i < pts.length; i++) seg.push({ ax: pts[i - 1][0], az: pts[i - 1][1], bx: pts[i][0], bz: pts[i][1], r, e, ...more }); };
  const A = TABLE.arc;
  const arc = [];
  for (let i = 0; i <= 48; i++) { const a = Math.PI * (1 - i / 48); arc.push([A.x + Math.cos(a) * A.a, A.z - Math.sin(a) * A.b]); }
  line([[-5, 12], ...arc, [5, 12]], 0, 0.3);
  line([[TABLE.lane.x, TABLE.lane.top], [TABLE.lane.x, 12]], TABLE.lane.r, 0.35);
  line(TABLE.gate, 0.04, 0.3, { gate: true });
  for (const p of TABLE.posts) line([[p.x, p.z - p.half], [p.x, p.z + p.half]], p.r, 0.5);
  const m = TABLE.mouth;
  line([...m.left, m.roof, ...[...m.right].reverse()], 0.05, 0.25);
  for (const s of TABLE.slings) { line([s.top, s.low, s.tip], 0.1, 0.4); line([s.tip, s.top], 0.1, 0.4, { sling: s.side }); }
  for (const g of TABLE.guides) line(g.pts, 0.1, 0.2);
  for (const w of TABLE.wedges) line(w, 0, 0.3);
  const round = [
    ...TABLE.bumpers.map((b, i) => ({ x: b.x, z: b.z, r: b.r, e: 0.6, bumper: i })),
    { x: TABLE.wheel.x, z: TABLE.wheel.z, r: TABLE.wheel.hub, e: 0.55 },
  ];
  return { seg, round };
}
const SOLID = solids();

// ---------- 彩虹滑道：先切成一小段一小段 ----------
function spline(P, n) {
  const at = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
  const out = [];
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) {
    const t = k / n;
    out.push([0, 1, 2].map((c) => { const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]]; return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); }));
  }
  out.push([...P[P.length - 1]]);
  return out;
}
export const RAMP = (() => {
  const pts = spline(TABLE.ramp, 12);
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(...pts[i].map((v, c) => v - pts[i - 1][c])));
  return { pts, s, length: s[s.length - 1] };
})();
/** 滑道上第 d 公尺在哪裡 */
export function rampAt(d) {
  const { pts, s } = RAMP;
  const x = Math.max(0, Math.min(RAMP.length, d));
  let i = 1;
  while (i < s.length - 1 && s[i] < x) i++;
  const k = (x - s[i - 1]) / (s[i] - s[i - 1] || 1);
  const [a, b] = [pts[i - 1], pts[i]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l, dz: (b[2] - a[2]) / l };
}

// ---------- 一局 ----------
const TOP_SPEED = 27;
/** 發射：拉多少（0～1）→ 多快。拉一點點也一定上得去，不會白按 */
export function launchSpeed(power, g) { const need = Math.sqrt(2 * g * (TABLE.lane.ball.z - TABLE.gate[1][1] + 1.2)); return Math.min(TOP_SPEED, need * (1.04 + 0.42 * Math.max(0, Math.min(1, power)))); }

export function createPinball(levelKey, seed, rules = pinballRules({})) {
  const level = rules.levels[levelKey] || rules.levels.easy;
  const g = {
    rules, level, rng: createRng(seed), acc: 0, time: 0,
    mode: 'ready', // ready 等發射、play 球在跑、ask 等答題、over 結束
    score: 0, balls: rules.balls, used: 0, revives: rules.revives, extra: false,
    ball: null, charge: 0, charging: false,
    flippers: TABLE.flippers.map((f) => ({ ...f, len: level.flipper, on: false, a: TABLE.flip.rest, w: 0 })),
    lanes: [false, false, false], cards: [true, true, true, true, true], cardBack: 0,
    zodiac: Array(ZODIAC_N).fill(false), double: 0, doubles: 0, inWheel: false, guards: [level.guard !== 'off', level.guard !== 'off'],
    save: 0, saved: false, still: null, ramps: 0, holeWait: 0,
  };
  newBall(g);
  return g;
}
function newBall(g, again = false) {
  g.ball = { x: TABLE.lane.ball.x, z: TABLE.lane.ball.z, y: 0, vx: 0, vz: 0, lane: true, ramp: -1, rv: 0, hole: 0 };
  g.mode = 'ready';
  g.charge = 0; g.charging = false;
  if (!again) { g.saved = false; g.used += 1; g.balls -= 1; if (g.level.guard === 'ball') g.guards.fill(true); }
  g.save = 0; g.inWheel = false; g.still = null; g.holeWait = 0;
}
/** 按鍵：'left'、'right' 擋板，'launch' 拉彈簧（按住、放開）。on：按下還是放開 */
export function control(g, key, on) {
  const ev = [];
  if (key === 'left' || key === 'right') {
    const f = g.flippers[key === 'left' ? 0 : 1];
    if (on && !f.on) ev.push({ type: 'flip', side: f.side });
    f.on = !!on;
  } else if (key === 'launch' && g.mode === 'ready' && g.ball.z > TABLE.lane.ball.z - 0.05) {
    if (on) { if (!g.charging) { g.charging = true; g.charge = 0; } } else if (g.charging) {
      g.charging = false;
      g.ball.vz = -launchSpeed(g.charge, g.level.gravity) * (0.985 + g.rng.next() * 0.03);
      g.mode = 'play';
      ev.push({ type: 'launch', power: g.charge });
      g.charge = 0;
    }
  }
  return ev;
}
/** 放掉全部的鍵（暫停、切到別的畫面） */
export function letGo(g) { for (const f of g.flippers) f.on = false; g.charging = false; g.charge = 0; }

export const timesNow = (g) => (g.double > 0 ? 2 : 1);
function add(g, ev, kind, points, more = {}) { const n = points * timesNow(g); g.score = Math.min(SCORE_MAX, g.score + n); ev.push({ type: kind, points: n, ...more }); }

/** 往前算 dt 秒，回傳發生的事 */
export function stepPinball(g, dt) {
  const ev = [];
  g.acc += Math.max(0, Math.min(0.1, dt));
  while (g.acc >= STEP) { g.acc -= STEP; tick(g, ev); }
  return ev;
}

function tick(g, ev) {
  const h = STEP;
  g.time += h;
  for (const f of g.flippers) {
    const to = f.on ? TABLE.flip.up : TABLE.flip.rest;
    const d = to - f.a;
    const most = TABLE.flip.speed * h * (f.on ? 1 : 0.6);
    const go = Math.max(-most, Math.min(most, d));
    f.a += go;
    f.w = go / h;
  }
  if (g.charging) g.charge = Math.min(1, g.charge + h / 1.1);
  if (g.mode !== 'play') return;
  if (g.double > 0) { g.double = Math.max(0, g.double - h); if (g.double === 0) ev.push({ type: 'double-end' }); }
  if (g.save > 0) g.save = Math.max(0, g.save - h);
  if (g.holeWait > 0) g.holeWait -= h;
  const b = g.ball;
  if (g.cardBack > 0) { g.cardBack -= h; if (g.cardBack <= 0) { if (Math.abs(b.x - 2.3) < 0.6 && b.z > -3.2 && b.z < 1.7) g.cardBack = 0.2; else { g.cards.fill(true); ev.push({ type: 'cards-up' }); } } }
  if (b.hole > 0) { b.hole -= h; if (b.hole <= 0) spit(g, ev); return; }
  if (b.ramp >= 0) { onRamp(g, ev, h); return; }

  b.vz += g.level.gravity * h;
  const drag = 1 - 0.08 * h;
  b.vx *= drag; b.vz *= drag;
  const v = Math.hypot(b.vx, b.vz);
  if (v > TOP_SPEED) { b.vx *= TOP_SPEED / v; b.vz *= TOP_SPEED / v; }
  const pz = b.z;
  b.x += b.vx * h; b.z += b.vz * h;

  if (b.lane) {
    if (b.x < 3.75 || b.z < -5.6) { b.lane = false; if (!g.saved) g.save = g.level.save; }
    else if (b.z >= TABLE.lane.ball.z && b.vz > 0) { b.z = TABLE.lane.ball.z; b.vx = b.vz = 0; b.x = TABLE.lane.ball.x; g.mode = 'ready'; return; }
  }
  for (const s of SOLID.seg) if (!(s.gate && b.lane)) hitSeg(g, ev, b, s);
  for (const c of SOLID.round) hitRound(g, ev, b, c);
  TABLE.cards.forEach((c, i) => {
    if (!g.cards[i]) return;
    if (!bounce(b, ...nearest(b, c.x, c.z - c.half, c.x, c.z + c.half), 0.08, 0.45)) return;
    g.cards[i] = false;
    add(g, ev, 'card', g.rules.score.card, { i });
    if (g.cards.some(Boolean)) return;
    const extra = !g.extra;
    if (extra) { g.extra = true; g.balls += 1; }
    g.cardBack = 1.6;
    add(g, ev, 'cards', g.rules.score.cards, { extra });
  });
  for (const f of g.flippers) hitFlipper(b, f);

  // 星星道
  if ((pz + 7.6) * (b.z + 7.6) <= 0 && pz !== b.z) TABLE.lanes.forEach((l, i) => {
    if (Math.abs(b.x - l.x) > 0.5) return;
    if (g.lanes[i]) { add(g, ev, 'lane', g.rules.score.lane / 2, { i, again: true }); return; }
    g.lanes[i] = true;
    add(g, ev, 'lane', g.rules.score.lane, { i });
    if (g.lanes.every(Boolean)) { g.lanes.fill(false); add(g, ev, 'lanes', g.rules.score.lanes); }
  });
  // 摩天輪
  const S = TABLE.spinner;
  if ((pz - S.z) * (b.z - S.z) < 0 && Math.abs(b.x - S.x) < S.half) { const n = Math.max(1, Math.min(8, Math.round(Math.abs(b.vz) / 2.5))); add(g, ev, 'spin', g.rules.score.spin * n, { n, dir: Math.sign(b.vz) }); }
  // 十二生肖轉盤：每進來一次點亮一隻
  const W = TABLE.wheel;
  const wd = Math.hypot(b.x - W.x, b.z - W.z);
  if (!g.inWheel && wd < W.r - 0.1) { g.inWheel = true; lightZodiac(g, ev, Math.round(Math.atan2(b.x - W.x, W.z - b.z) / (Math.PI * 2) * ZODIAC_N)); } else if (g.inWheel && wd > W.r + 0.15) g.inWheel = false;
  // 星星洞
  const H = TABLE.hole;
  if (g.holeWait <= 0 && Math.hypot(b.x - H.x, b.z - H.z) < 0.34 && Math.hypot(b.vx, b.vz) < 13) { b.x = H.x; b.z = H.z; b.vx = b.vz = 0; b.hole = 1.3; ev.push({ type: 'hole' }); return; }
  // 滑道入口
  if (b.vz < 0 && b.z < 0.35 && b.z > -1.4 && b.x > -4.05 && b.x < -2.95) { b.ramp = 0; b.rv = Math.hypot(b.vx, b.vz); ev.push({ type: 'ramp-in' }); return; }

  // 守門員：球掉到左右兩邊，踢回去（初級、中級每顆球各 1 次，高級一局各 1 次）
  if (b.z > 6.9 && b.z < 8.2 && b.vz > 0) { const i = b.x < TABLE.guides[0].pts[1][0] ? 0 : b.x > TABLE.guides[1].pts[1][0] && b.x < TABLE.lane.x ? 1 : -1; if (i >= 0 && g.guards[i]) { g.guards[i] = false; b.vz = -Math.sqrt(2 * g.level.gravity * 6.5); b.vx = 0; g.still = null; ev.push({ type: 'guard', i }); } }

  if (b.z > TABLE.drain) { drain(g, ev); return; }
  // 卡住了：自己彈開（擋板托著球等時機，不算卡住）
  if (!g.still || Math.hypot(b.x - g.still.x, b.z - g.still.z) > 0.4) g.still = { x: b.x, z: b.z, t: 0 };
  else { g.still.t += h; if (g.still.t > g.rules.stuck && !(b.z > 6.6 && g.flippers.some((f) => f.on))) { b.vx = (g.rng.next() - 0.5) * 9; b.vz = -7 - g.rng.next() * 4; g.still = null; ev.push({ type: 'kick' }); } }
}

/** 點亮第 i 隻；已經亮了就點下一隻還沒亮的 */
function lightZodiac(g, ev, i) {
  let k = ((i % ZODIAC_N) + ZODIAC_N) % ZODIAC_N;
  for (let n = 0; n < ZODIAC_N && g.zodiac[k]; n++) k = (k + 1) % ZODIAC_N;
  g.zodiac[k] = true;
  add(g, ev, 'zodiac', g.rules.score.zodiac, { i: k, lit: g.zodiac.filter(Boolean).length });
  if (g.zodiac.every(Boolean)) { g.zodiac.fill(false); g.double = g.rules.double; g.doubles += 1; ev.push({ type: 'double' }); }
}
/** 星星洞吐球：小驚喜（分數、或一次點亮 2 隻守護神） */
function spit(g, ev) {
  const b = g.ball;
  const k = g.rng.next();
  const S = g.rules.score.hole;
  if (k < 0.34) { ev.push({ type: 'prize', kind: 'zodiac' }); for (let i = 0; i < 2; i++) lightZodiac(g, ev, Math.floor(g.rng.next() * ZODIAC_N)); } else add(g, ev, 'prize', k < 0.75 ? S : S * 3, { kind: 'points' });
  b.hole = 0;
  b.vx = -3 - g.rng.next() * 3.5;
  b.vz = -9 - g.rng.next() * 4;
  g.holeWait = 1;
  g.still = null;
}
function onRamp(g, ev, h) {
  const b = g.ball;
  const p = rampAt(b.ramp);
  b.rv += (g.level.gravity * 0.42 * p.dz - 6 * p.dy) * h;
  b.ramp += b.rv * h;
  const q = rampAt(b.ramp);
  b.x = q.x; b.z = q.z; b.y = q.y;
  if (b.ramp >= RAMP.length) {
    b.ramp = -1; b.y = 0; b.vx = 0; b.vz = 3.2;
    g.ramps += 1; g.still = null;
    add(g, ev, 'ramp', g.rules.score.ramp);
  } else if (b.ramp < 0) { b.ramp = -1; b.y = 0; b.x = TABLE.ramp[0][0]; b.z = 0.4; b.vx = 0; b.vz = Math.max(2, -b.rv); ev.push({ type: 'ramp-back' }); }
}
function drain(g, ev) {
  if (g.save > 0) { g.saved = true; newBall(g, true); ev.push({ type: 'save' }); return; }
  ev.push({ type: 'drain' });
  if (g.balls > 0) { newBall(g); return; }
  g.mode = g.revives > 0 ? 'ask' : 'over';
  g.ball.lane = false;
  ev.push({ type: g.mode });
}
/** 答對了：多 1 顆球 */
export function revivePinball(g) {
  if (g.mode !== 'ask' || g.revives <= 0) return false;
  g.revives -= 1;
  g.balls += 1;
  newBall(g);
  return true;
}

// ---------- 撞到東西 ----------
function nearest(b, ax, az, bx, bz) { const dx = bx - ax; const dz = bz - az; const l = dx * dx + dz * dz; const t = l ? Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.z - az) * dz) / l)) : 0; return [ax + dx * t, az + dz * t, t]; }
/** 球碰到一個點（半徑 r）：推出來、彈開。回傳撞得多大力（沒碰到是 0；輕輕靠著也算碰到，回傳很小的數） */
function bounce(b, x, z, _t, r, e) {
  const dx = b.x - x; const dz = b.z - z;
  const d = Math.hypot(dx, dz);
  const R = r + BALL_R;
  if (d >= R || d === 0) return 0;
  const nx = dx / d; const nz = dz / d;
  b.x = x + nx * R; b.z = z + nz * R;
  const vn = b.vx * nx + b.vz * nz;
  if (vn >= 0) return 0;
  const k = -vn < 0.6 ? 1 : 1 + e; // 輕輕靠著就不要一直抖
  b.vx -= k * vn * nx; b.vz -= k * vn * nz;
  return -vn;
}
function hitSeg(g, ev, b, s) {
  if (b.z + 1 < Math.min(s.az, s.bz) || b.z - 1 > Math.max(s.az, s.bz)) return;
  const [x, z, t] = nearest(b, s.ax, s.az, s.bx, s.bz);
  const f = bounce(b, x, z, t, s.r, s.e);
  if (s.sling && f > 1.2 && t > 0.08 && t < 0.92) {
    const l = Math.hypot(b.x - x, b.z - z) || 1;
    const up = 6.5 + g.level.gravity * 0.12;
    b.vx += (b.x - x) / l * up; b.vz += (b.z - z) / l * up;
    add(g, ev, 'sling', g.rules.score.sling, { side: s.sling });
  }
}
function hitRound(g, ev, b, c) {
  const f = bounce(b, c.x, c.z, 0, c.r, c.e);
  if (!f || c.bumper === undefined) return;
  const l = Math.hypot(b.x - c.x, b.z - c.z) || 1;
  const turn = (g.rng.next() - 0.5) * 0.3; // 每次彈的方向差一點點，才不會一直重複
  const nx = (b.x - c.x) / l; const nz = (b.z - c.z) / l;
  const kick = Math.max(0, 8.5 - (b.vx * nx + b.vz * nz));
  b.vx += (nx - nz * turn) * kick; b.vz += (nz + nx * turn) * kick;
  const B = TABLE.bumpers[c.bumper];
  add(g, ev, 'bumper', B.small ? g.rules.score.small : g.rules.score.bumper, { i: c.bumper, id: B.id });
}
/** 擋板尖端在哪裡 */
export const flipperTip = (f) => ({ x: f.x - f.side * Math.cos(f.a) * f.len, z: f.z + Math.sin(f.a) * f.len });
function hitFlipper(b, f) {
  if (b.z < 5.8) return;
  const T = flipperTip(f);
  const [x, z, t] = nearest(b, f.x, f.z, T.x, T.z);
  const r = f.r0 + (f.r1 - f.r0) * t;
  const dx = b.x - x; const dz = b.z - z;
  const d = Math.hypot(dx, dz);
  if (d >= r + BALL_R || d === 0) return;
  const nx = dx / d; const nz = dz / d;
  b.x = x + nx * (r + BALL_R); b.z = z + nz * (r + BALL_R);
  // 擋板在那一點的速度：尖端最快
  const reach = t * f.len;
  const sx = f.side * Math.sin(f.a) * reach * f.w;
  const sz = Math.cos(f.a) * reach * f.w;
  const vn = (b.vx - sx) * nx + (b.vz - sz) * nz;
  if (vn >= 0) return;
  const k = -vn < 0.8 ? 1 : f.w ? 1.12 : 1.3;
  b.vx -= k * vn * nx; b.vz -= k * vn * nz;
}

// ---------- 分數換歐巴幣、紀錄、局數 ----------
export function pinCoins(score, levelKey, rules) {
  const L = rules.levels[levelKey] || rules.levels.easy;
  return Math.min(L.max, Math.floor(Math.max(0, Number(score) || 0) / L.per));
}
const RE = /^gw-pb-(\d{8})-(\d+)-(easy|medium|hard)-s(\d+)$/;
export function pinRecord({ id, at, day, round, level, score = 0, coins, rules }) {
  const c8 = String(day || '').replace(/[^0-9]/g, '').slice(0, 8);
  if (!rules.levels[level] || !/^[\w-]{1,40}$/.test(String(id || '')) || c8.length !== 8) return null;
  const s = Math.max(0, Math.min(SCORE_MAX, Math.floor(Number(score)) || 0));
  return { id, at, kind: 'place', key: `${PIN_PREFIX}${c8}-${Math.max(1, Math.floor(Number(round)) || 1)}-${level}-s${s}`, coins: coins ?? pinCoins(s, level, rules), gems: {} };
}
export function parsePin(b) {
  const m = b && b.kind === 'place' && typeof b.key === 'string' ? RE.exec(b.key) : null;
  if (!m) return null;
  const c = m[1];
  return { id: b.id, at: Number(b.at) || 0, day: `${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}`, round: Number(m[2]) || 1, level: m[3], score: Number(m[4]), coins: Math.max(0, Math.min(1000, Math.floor(Number(b.coins)) || 0)) };
}
/** 全部紀錄（新的在前）和每一種難度最高分的一次 */
export function pinRecords(builds) {
  const records = effectiveBuilds(builds).map(parsePin).filter(Boolean).sort((a, b) => b.at - a.at || b.round - a.round);
  const best = {};
  for (const r of records) if (!best[r.level] || r.score > best[r.level].score) best[r.level] = r;
  return { records, best };
}
/** 收支明細的收入 */
export const pinBonuses = (builds) => pinRecords(builds).records.filter((r) => r.coins > 0).map((r) => ({ id: r.id, at: r.at, type: 'gwPin', diff: r.level, score: r.score, coins: r.coins }));
/** 這個週末還能玩幾局。inWeek(day)：是不是這個週末的開放日；open：今天有沒有開 */
export function pinWeek(builds, { day, open, inWeek, rules }) {
  const { records } = pinRecords(builds);
  const played = records.filter((r) => inWeek(r.day)).length;
  const nextRound = records.filter((r) => r.day === day).reduce((m, r) => Math.max(m, r.round), 0) + 1;
  return { open, played, max: rules.weekendMax, left: open ? Math.max(0, rules.weekendMax - played) : 0, nextRound };
}
