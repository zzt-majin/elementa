// engine/cook.js
// 小木屋的廚房：小公主煎蛋（2026-12-23 家長 ok，看過示意圖）。純計算，不碰畫面、不碰 three.js。
//   照順序：開冰箱拿蛋 → 打蛋 → 平底鍋、鍋鏟煎蛋 → 放到盤子 → 叉子吃 → 特寫開心的臉。
// 這裡算：廚房的尺寸（world/furniture.js 照這個做）、每一步幾秒、手要伸到哪裡、手臂怎麼彎、蛋和鍋鏟的位置。
// 座標：「廚房的」原點在地上中間、+z 是正面；「小公主的」腳底是原點、+z 是臉的方向、她的左手在 -x。單位公尺。
const TAU = Math.PI * 2;
const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const lerp = (a, b, k) => a + (b - a) * k;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
export const ease = (k) => { const q = clamp01(k); return q * q * (3 - 2 * q); };
/** k 從 a 到 b 的那一段：0～1 */
const part = (k, a, b) => ease((k - a) / (b - a));

/** 廚房各部分在哪裡。size：{ w, d } 公尺（沒轉之前） */
export function kitchenGeo({ w, d }) {
  const kw = w * 0.96;
  const kd = d * 0.7;
  const kz = -d / 2 + kd / 2;
  const fw = 0.75; // 冰箱寬
  const cw = kw - fw - 0.05;
  const cx = -kw / 2 + cw / 2;
  const front = kz + kd / 2;
  const fx = kw / 2 - fw / 2;
  const sx = cx + cw * 0.38;
  return {
    kw, kd, kz, cw, cx, front, top: 0.91,
    fridge: { x: fx, w: fw, h: 1.78, y: 0.95, hinge: fx + fw / 2, open: 1.5, handle: fx - fw / 2 + 0.13 },
    pot: { x: cx + cw * 0.12, z: kz + 0.12 },
    stove: { x: sx, z: kz + 0.12 }, // 平底鍋放這裡
    plate: { x: sx - 0.44, z: kz + 0.17 },
    egg: { x: fx - 0.2, y: 1.29, z: front - 0.07 }, // 冰箱裡最左邊那顆，拿走的就是它
    // 小公主站的地方：開冰箱、拿蛋、爐子前面、轉過來吃
    stand: { open: [fx - 0.68, front + 0.3], take: [fx - 0.55, front + 0.28], stove: [sx, front + 0.25], eat: [sx, front + 0.62] },
  };
}

export const COOK_STEPS = ['open', 'take', 'carry', 'crack', 'fry', 'plate', 'turn', 'eat', 'yum'];
export const COOK_DEFAULTS = {
  open: 1.0, take: 1.2, carry: 0.9, crack: 2.6, fry: 5, plate: 1.8, turn: 0.8, bites: 4, bite: 1.5, yum: 4,
};
const CAM = { turn: 0, distance: 3, height: 0.6, x: 0, y: 1.2, z: 0.3 };
export function cookRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const [k, d] of Object.entries(COOK_DEFAULTS)) out[k] = num(r[k], d, k === 'bites' ? 1 : 0.2, k === 'bites' ? 4 : 20);
  out.bites = Math.round(out.bites);
  const cam = (c) => ({ turn: num(c?.turn, CAM.turn, -180, 180), distance: num(c?.distance, CAM.distance, 0.3, 12), height: num(c?.height, CAM.height, -1, 8), x: num(c?.x, CAM.x, -3, 3), y: num(c?.y, CAM.y, 0, 3), z: num(c?.z, CAM.z, -3, 3) });
  out.cams = Object.fromEntries(['fridge', 'stove', 'eat', 'yum', 'all'].map((k) => [k, cam(r.cams?.[k])]));
  return out;
}
/** 這一步用哪個鏡頭 */
export const camOf = (step) => ({ open: 'fridge', take: 'fridge', carry: 'fridge', crack: 'stove', fry: 'stove', plate: 'stove', turn: 'eat', eat: 'eat', yum: 'yum' }[step] || 'all');

// ---------- 手臂：手要伸到哪裡，肩膀和手肘就怎麼彎 ----------
export const ARM = { x: 0.215, y: 1.3, upper: 0.22, fore: 0.225 };
/**
 * side：-1 左手、1 右手；target：手掌要到的地方（小公主的座標）。太遠就伸直指著那裡。
 * 回傳 { q: 肩膀的四元數 [x, y, z, w], elbow: 手肘的 rotation.x }
 */
export function armTo(side, target, A = ARM) {
  const v = [target[0] - side * A.x, target[1] - A.y, target[2]];
  const len = Math.max(1e-6, Math.hypot(...v));
  const max = (A.upper + A.fore) * 0.995;
  const min = Math.abs(A.upper - A.fore) + 0.06;
  const L = Math.min(max, Math.max(min, len));
  const cos = (L * L - A.upper * A.upper - A.fore * A.fore) / (2 * A.upper * A.fore);
  const elbow = -Math.acos(Math.max(-1, Math.min(1, cos)));
  // 手肘彎好、肩膀還沒轉的時候，手在哪個方向
  const h = [0, -A.upper - A.fore * Math.cos(elbow), -A.fore * Math.sin(elbow)];
  const hl = Math.hypot(...h);
  const a = h.map((x) => x / hl);
  const b = v.map((x) => x / len);
  // 從 a 轉到 b 最短的轉法
  let w = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let q;
  if (w < 1e-6) { w = 0; q = [1, 0, 0]; } else q = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const n = Math.hypot(q[0], q[1], q[2], w);
  return { q: [q[0] / n, q[1] / n, q[2] / n, w / n], elbow };
}
/** 廚房的座標 ↔ 小公主的座標。me：{ x, z, f }（站在哪裡、面向哪裡，廚房的座標） */
export const toMe = (me, p) => { const c = Math.cos(me.f), s = Math.sin(me.f), x = p[0] - me.x, z = p[2] - me.z; return [x * c - z * s, p[1], x * s + z * c]; };
export const fromMe = (me, p) => { const c = Math.cos(me.f), s = Math.sin(me.f); return [me.x + p[0] * c + p[2] * s, p[1], me.z - p[0] * s + p[2] * c]; };

// ---------- 每一步：手在哪裡、東西在哪裡（k：這一步做到幾成 0～1） ----------
const HOLD = [-0.1, 1.12, 0.34]; // 拿著蛋走路
/** 盤子（小公主的座標）和嘴巴 */
export const DISH = [-0.05, 1.04, 0.36];
export const MOUTH = [0, 1.545, 0.31];
const FORK = 0.2; // 叉子從手到尖尖
const along = (tip, dir) => { const n = Math.hypot(...dir); return tip.map((v, i) => v + (dir[i] / n) * FORK); };

/**
 * 回傳（座標都是廚房的，hand 開頭的 null 是手放下）：
 *   door 冰箱門開多少 0～1、took 蛋拿走了沒、egg 手上的蛋、tap 敲一下的角度、shell 蛋殼打開多少（null 沒有）、drop 蛋掉下去多少（null 沒有）、
 *   pan／spat／dish／fork 有沒有這些東西、white 蛋白煎好多少 0～1、fried 煎蛋在哪裡、flip 翻面轉多少、steam 有沒有熱氣、
 *   left／right 兩隻手、tip 鍋鏟或叉子的尖尖、eaten 吃掉幾口、onFork 叉子上有沒有蛋、headX 低頭多少、happy 開心
 */
export function cookAt(step, k, t, G, me, R) {
  const s = { door: 0, took: true, egg: null, tap: 0, shell: null, drop: null, pan: true, spat: false, dish: 'counter', fork: false, white: 0, fried: null, flip: 0, steam: false, left: null, right: null, tip: null, eaten: 0, onFork: false, headX: 0, happy: false };
  const E = [G.egg.x, G.egg.y, G.egg.z];
  const F = G.fridge;
  const P = [G.stove.x, G.top + 0.045, G.stove.z]; // 鍋子裡
  const D = [G.plate.x, G.top + 0.03, G.plate.z]; // 檯面上的盤子裡
  const grip = [G.stove.x + 0.23, G.top + 0.11, G.stove.z + 0.36]; // 平底鍋的把手
  const over = [G.stove.x, G.top + 0.27, G.stove.z + 0.08]; // 打蛋的地方
  if (step === 'open') {
    s.took = false;
    s.door = part(k, 0.25, 1);
    const a = s.door * F.open;
    const r = F.hinge - F.handle;
    // 左手抓著把手，拉開一點以後放手
    if (k < 0.55) s.left = [F.hinge - Math.cos(a) * r, 1.2, G.front + 0.06 + Math.sin(a) * r];
  } else if (step === 'take') {
    s.took = k > 0.5;
    s.door = 1;
    s.left = k < 0.5 ? mix(fromMe(me, HOLD), [E[0], E[1] + 0.02, E[2] + 0.05], part(k, 0, 0.45)) : mix([E[0], E[1] + 0.02, E[2] + 0.05], fromMe(me, HOLD), part(k, 0.55, 1));
    if (s.took) s.egg = [s.left[0], s.left[1] + 0.03, s.left[2] - 0.02];
  } else if (step === 'carry') {
    s.door = 1 - part(k, 0, 0.7);
    s.left = fromMe(me, HOLD);
    s.egg = fromMe(me, [HOLD[0], HOLD[1] + 0.05, HOLD[2] + 0.04]);
  } else if (step === 'crack') {
    // 敲兩下 → 蛋殼打開 → 蛋掉進鍋子
    const tap = k < 0.36 ? Math.abs(Math.sin((k / 0.36) * TAU)) : 0;
    s.tap = tap;
    const open = part(k, 0.42, 0.6);
    const y = over[1] - tap * 0.12;
    if (k < 0.42) s.egg = [over[0], y, over[2]];
    else if (k < 0.92) s.shell = open;
    const half = 0.045 + open * 0.07;
    s.left = [over[0] + half, y + 0.02, over[2] + 0.02];
    s.right = [over[0] - half, y + 0.02, over[2] + 0.02];
    s.at = [over[0], y, over[2]];
    if (k > 0.52) { s.drop = clamp01((k - 0.52) / 0.16) ** 2; s.white = 0.35 * part(k, 0.68, 0.9); }
    if (k > 0.68) s.fried = P;
    s.headX = 0.32;
  } else if (step === 'fry') {
    s.white = lerp(0.35, 1, part(k, 0, 0.45));
    s.steam = true;
    s.spat = true;
    s.left = grip;
    const up = clamp01((k - 0.6) / 0.14); // 翻面
    const h = Math.sin(up * Math.PI);
    s.flip = ease(up) * TAU;
    s.fried = [P[0], P[1] + h * 0.34, P[2]];
    const stir = Math.sin(t * 5) * (k < 0.6 ? Math.min(1, (0.6 - k) * 20) : k > 0.76 ? Math.min(1, (k - 0.76) * 20) * Math.min(1, (1 - k) * 20) : 0);
    s.tip = [P[0] - 0.09 + stir * 0.05, P[1] + 0.015 + Math.sin(Math.min(1, up * 2) * Math.PI) * 0.09, P[2] + 0.05 + stir * 0.02];
    s.right = [G.stove.x - 0.18 + stir * 0.03, G.top + 0.34 + (up > 0 && up < 1 ? h * 0.06 : 0), G.front + 0.02];
    s.headX = 0.32 - h * 0.25;
  } else if (step === 'plate') {
    s.white = 1;
    s.spat = k < 0.9;
    s.steam = k < 0.3;
    s.left = k < 0.6 ? grip : null;
    const m = part(k, 0.25, 0.65);
    s.fried = [lerp(P[0], D[0], m), lerp(P[1], D[1], m) + Math.sin(m * Math.PI) * 0.14, lerp(P[2], D[2], m)];
    const go = mix([s.fried[0] + 0.02, s.fried[1] - 0.006, s.fried[2] + 0.03], [D[0] + 0.05, D[1] + 0.12, D[2] + 0.12], part(k, 0.7, 0.88));
    s.tip = go;
    s.right = [lerp(G.stove.x - 0.18, G.stove.x - 0.27, m), G.top + 0.36, G.front + 0.02];
    s.headX = 0.3;
  } else {
    // 轉過來、吃、開心：盤子在左手上
    s.white = 1;
    s.dish = 'hand';
    s.fork = true;
    s.left = fromMe(me, [DISH[0] - 0.09, DISH[1] - 0.045, DISH[2] - 0.05]);
    s.fried = fromMe(me, [DISH[0], DISH[1] + 0.02, DISH[2]]);
    const down = [DISH[0] + 0.03, DISH[1] + 0.04, DISH[2] + 0.02];
    const rest = [DISH[0] + 0.2, DISH[1] + 0.14, DISH[2] + 0.02];
    let tip = rest;
    let hand = along(rest, [0.6, 0.1, -0.1]);
    if (step === 'eat') {
      const n = Math.min(R.bites - 1, Math.floor(k * R.bites));
      const u = k * R.bites - n;
      const up = part(u, 0.3, 0.55) * (1 - part(u, 0.75, 1));
      tip = mix(down, MOUTH, up);
      hand = along(tip, mix([0.6, 0.55, 0.25], [0.62, -0.38, 0.4], up));
      s.eaten = n + (u > 0.3 ? 1 : 0);
      s.onFork = u > 0.3 && u < 0.62;
      s.headX = u < 0.3 || u > 0.9 ? 0.14 : 0;
      s.happy = true;
    } else if (step === 'yum') { // 叉子舉在臉旁邊
      const w = Math.sin(t * 4) * 0.02;
      hand = [0.36, 1.36 + w, 0.26];
      tip = [0.4, 1.56 + w, 0.28];
      s.eaten = R.bites;
      s.happy = true;
    }
    s.right = fromMe(me, hand);
    s.tip = fromMe(me, tip);
  }
  return s;
}

/** 站在櫃子前面時，裙子前面往裡收，才不會插進櫃子（max：前面最多離身體多遠） */
export function frontSkirt(z, max = 0.2) {
  const low = max - 0.1;
  return z <= low ? z : low + 0.1 * (1 - Math.exp(-(z - low) / 0.1));
}
