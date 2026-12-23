// engine/home-fun.js
// 小木屋的家具可以玩（2026-12-23 家長 ok，看過示意圖）。純計算，不碰畫面、不碰 three.js。
//   床（隨機）：跳跳床、躺大字滑手滑腳、一字型滾來滾去。沙發（隨機）：側躺撐著頭、跳一跳、坐著揮揮手。
//   這裡算：可以按空白鍵的地方、下一個動作、每一個動作在第 t 秒的位置和手腳角度、裙子怎麼壓、鏡頭從哪裡看。
// 數字在 config/home.json 的 fun，文字在 text.json 的 home.fun，怎麼玩在 world/play-home.js，家具的樣子在 world/furniture.js（尺寸照下面的 FUN_GEO）。
// 座標：家具自己的座標（公尺，原點在地上中間，+z 是正面）；角度是弧度，手腳 [x, y, z]，左手左腳在 -x。
import { SEAT_UP } from './headroom.js';

const TAU = Math.PI * 2;
const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => { const q = clamp01(k); return q * q * (3 - 2 * q); };

/** 家具上可以踩、可以坐的高度（world/furniture.js 照這個做） */
export const FUN_GEO = { bed: { top: 0.64 }, sofa: { seat: 0.52 } };

/** 可以玩的家具。front：只能從正面按（廚房靠著牆煮東西） */
export const FUN_FURN = { bed: {}, sofa: {}, kitchen: { front: true }, bath: { front: true } };
/** 隨機做動作的家具 */
export const FUN_ACTS = { bed: ['jump', 'angel', 'roll'], sofa: ['lounge', 'jump', 'wave'] };
const CAM = { turn: 20, distance: 4, height: 1.5, x: 0, y: 1, z: 0 };
export const FUN_DEFAULTS = {
  blend: 0.4,
  jump: { period: 0.95, high: { bed: 0.6, sofa: 0.42 } },
  angel: { period: 2.4 },
  roll: { period: 5.5, side: 0.78 },
  wave: { period: 0.8 },
};

/** config/home.json 的 fun → 規則；亂填就用預設 */
export function funRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const D = FUN_DEFAULTS;
  const cam = (c, d = CAM) => ({
    turn: num(c?.turn, d.turn, -180, 180), distance: num(c?.distance, d.distance, 0.2, 14), height: num(c?.height, d.height, -1, 14),
    x: num(c?.x, d.x, -3, 3), y: num(c?.y, d.y, 0, 4), z: num(c?.z, d.z, -3, 3),
  });
  const cams = {};
  for (const [k, acts] of Object.entries(FUN_ACTS)) {
    cams[k] = {};
    for (const a of acts) { const c = r.cams?.[k]?.[a]; cams[k][a] = { main: cam(c?.main), face: cam(c?.face, { ...CAM, distance: 1.8, height: 0.3, y: 0 }) }; }
  }
  return {
    blend: num(r.blend, D.blend, 0.05, 3),
    jump: { period: num(r.jump?.period, D.jump.period, 0.3, 5), high: { bed: num(r.jump?.high?.bed, D.jump.high.bed, 0.05, 1.5), sofa: num(r.jump?.high?.sofa, D.jump.high.sofa, 0.05, 1.5) } },
    angel: { period: num(r.angel?.period, D.angel.period, 0.5, 20) },
    roll: { period: num(r.roll?.period, D.roll.period, 1, 30), side: num(r.roll?.side, D.roll.side, 0.1, 1) },
    wave: { period: num(r.wave?.period, D.wave.period, 0.2, 5) },
    cams,
    top: cam(r.cams?.top, { turn: 0, distance: 0.8, height: 6, x: 0, y: 0.6, z: 0 }),
  };
}

/** 隨機選一個動作，不會跟上一次一樣 */
export function nextAct(furn, last = '', rand = Math.random) {
  const list = (FUN_ACTS[furn] || []).filter((a) => a !== last);
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))] || '';
}

/** 可以按空白鍵的地方：家具四邊、每隔 1 公尺一個（家具自己的座標） */
export function funSpots(size, { front = false, gap = 0.5 } = {}) {
  const out = [];
  const nx = Math.max(1, Math.round(size.w));
  const nz = Math.max(1, Math.round(size.d));
  for (let i = 0; i < nx; i++) for (const s of [1, -1]) out.push([-size.w / 2 + (size.w / nx) * (i + 0.5), s * (size.d / 2 + gap)]);
  for (let i = 0; i < nz; i++) for (const s of [1, -1]) out.push([s * (size.w / 2 + gap), -size.d / 2 + (size.d / nz) * (i + 0.5)]);
  return front ? out.filter(([, z]) => z > size.d / 2) : out;
}

const REST = () => ({ legL: [0, 0, 0], legR: [0, 0, 0], kneeL: [0.05, 0, 0], kneeR: [0.05, 0, 0], armL: [0, 0, -0.2], armR: [0, 0, 0.2], elbowL: [0, 0, 0], elbowR: [0, 0, 0], head: [0, 0, 0] });
const HAPPY = { eyeShape: 'smileArc', mouthShape: 'openHappy' };

/** 跳：在床上（沙發上）蹲一下 → 跳起來張開手、縮腳 → 落下；每 4 下轉一圈 */
function jumpAt(furn, t, R) {
  const T = R.jump.period;
  const n = Math.floor(t / T);
  const u = t / T - n;
  const G = 0.26; // 前面這一段踩在床上
  const down = u < G ? Math.sin((u / G) * Math.PI) : 0;
  const a = u < G ? 0 : (u - G) / (1 - G);
  const up = Math.sin(a * Math.PI);
  const base = furn === 'bed' ? FUN_GEO.bed.top : FUN_GEO.sofa.seat;
  const p = REST();
  const m = n % 2 ? 1 : 0; // 左右腳輪流縮高
  p.armL = [-0.3 * up, 0, -(0.75 + 1.6 * up)];
  p.armR = [-0.3 * up, 0, 0.75 + 1.6 * up];
  p.legL = [-0.55 * down - (m ? 0.8 : 0.35) * up, 0, -0.24 * up];
  p.legR = [-0.55 * down - (m ? 0.35 : 0.8) * up, 0, 0.24 * up];
  p.kneeL = [0.05 + 1.0 * down + (m ? 1.25 : 1.05) * up, 0, 0];
  p.kneeR = [0.05 + 1.0 * down + (m ? 1.05 : 1.25) * up, 0, 0];
  p.elbowL = [-0.25 * (1 - up), 0, 0];
  p.elbowR = [-0.25 * (1 - up), 0, 0];
  return { pos: [0, base + R.jump.high[furn] * 4 * a * (1 - a) - 0.07 * down, furn === 'bed' ? 0.3 : 0.25], rot: [0, n % 4 === 3 ? smooth(a) * TAU : 0, 0], limbs: p, skirt: '', look: HAPPY, hat: true };
}
/** 躺大字：手和腳在棉被上滑來滑去 */
function angelAt(t, R) {
  const s = -Math.cos((t / R.angel.period) * TAU);
  const p = REST();
  p.armL = [0, 0, -(1.5 + 0.78 * s)];
  p.armR = [0, 0, 1.5 + 0.78 * s];
  p.legL = [0, 0, -(0.27 + 0.19 * s)];
  p.legR = [0, 0, 0.27 + 0.19 * s];
  p.head = [0, 0, 0.1 * Math.sin((t / R.angel.period) * Math.PI)];
  return { pos: [0, FUN_GEO.bed.top + 0.16, 0.95], rot: [-Math.PI / 2, 0, 0], limbs: p, skirt: 'back', look: HAPPY, hat: false };
}
/** 一字型滾：手伸直舉過頭，滾過去一圈、再滾回來 */
function rollAt(t, R) {
  const c = Math.cos((t / R.roll.period) * TAU);
  const p = REST();
  p.armL = [0, 0, -2.78];
  p.armR = [0, 0, 2.78];
  p.kneeL = [0, 0, 0];
  p.kneeR = [0, 0, 0];
  return { pos: [-R.roll.side * c, FUN_GEO.bed.top + 0.27, 0.95], rot: [-Math.PI / 2, Math.PI * (1 - c), 0], limbs: p, skirt: 'round', look: HAPPY, hat: false };
}
/** 側躺在沙發上，左手撐著頭，上面那隻腳偶爾抬一抬 */
function loungeAt(t) {
  const p = REST();
  const kick = Math.max(0, Math.sin(t * 1.5)) ** 2;
  p.armL = [-0.35, 0, -1.75];
  p.elbowL = [-0.2, 0, -1.0];
  p.armR = [0, 0, 0.12 + 0.03 * Math.sin(t * 2)];
  p.legR = [0, 0, 0.32 * kick];
  p.head = [0, 0.12 * Math.sin(t * 0.8), -0.12 + 0.04 * Math.sin(t * 1.6)];
  return { pos: [0.98, FUN_GEO.sofa.seat + 0.13, 0.29], rot: [0, 0, Math.PI / 2 - 0.2], limbs: p, skirt: 'side', look: { eyeShape: 'smileArc', mouthShape: 'classic' }, hat: false };
}
/** 坐在沙發邊邊，兩隻手一起揮、小腿晃一晃 */
function waveAt(t, R) {
  const p = REST();
  const s = Math.sin((t / R.wave.period) * TAU);
  const q = Math.sin((t / R.wave.period) * TAU - 0.5);
  p.legL = [-1.45, 0, 0];
  p.legR = [-1.45, 0, 0];
  p.kneeL = [1.2 - 0.25 * Math.sin(t * 3), 0, 0];
  p.kneeR = [1.2 + 0.25 * Math.sin(t * 3), 0, 0];
  p.armL = [-0.3, 0, -(2.15 + 0.2 * s)];
  p.armR = [-0.3, 0, 2.15 + 0.2 * s];
  p.elbowL = [0, 0, 0.25 + 0.3 * q];
  p.elbowR = [0, 0, -(0.25 + 0.3 * q)];
  p.head = [0, 0, 0.07 * Math.sin(t * 2.2)];
  return { pos: [0, FUN_GEO.sofa.seat - SEAT_UP, 0.68], rot: [0, 0, 0], limbs: p, skirt: 'sit', look: HAPPY, hat: true };
}

/**
 * 第 t 秒的樣子：{ pos: 腳底在哪裡, rot: [x, y, z] 身體怎麼轉（先轉這個，再照家具的方向轉）, limbs: 手腳, skirt: 裙子怎麼壓, look: 表情, hat: 要不要戴帽子 }
 * 躺下的動作先拿掉帽子，才不會插進床墊
 */
export function funPose(furn, act, t, rules) {
  if (act === 'jump') return jumpAt(furn, t, rules);
  if (act === 'angel') return angelAt(t, rules);
  if (act === 'roll') return rollAt(t, rules);
  if (act === 'lounge') return loungeAt(t);
  return waveAt(t, rules);
}
/** 上去以後先站在哪裡（家具自己的座標），再慢慢變成動作 */
export function funStand(furn, act, rules) {
  const p = funPose(furn, act, 0, rules).pos;
  const top = furn === 'bed' ? FUN_GEO.bed.top : FUN_GEO.sofa.seat;
  if (act === 'wave') return [0, top, 0.3];
  if (act === 'lounge') return [0.6, top, p[2]];
  return [act === 'roll' ? p[0] : 0, top, 0.3];
}

/**
 * 躺下時裙子怎麼壓（小公主自己的座標：y 往上、腰在 WAIST）：腰的地方不動，越靠近裙襬壓越扁，不會露出縫。
 *   back 仰躺：前後壓扁；round 滾：四周都收起來；side 側躺：左右壓扁、前後收一點；tub 坐在浴缸裡：四周收起來、變短，才不會從浴缸底下露出來
 */
export const WAIST = 0.96;
const FLAT = { back: [1.1, 0.42], round: [0.52, 0.52], side: [0.45, 0.7], tub: [0.52, 0.52, 0.5] };
export function lieSkirt(mode, x, y, z) {
  const f = FLAT[mode];
  if (!f) return [x, y, z];
  const k = smooth((WAIST - 0.06 - y) / 0.34);
  const top = WAIST - 0.06;
  return [x * (1 + (f[0] - 1) * k), f[2] && y < top ? top - (top - y) * f[2] : y, z * (1 + (f[1] - 1) * k)];
}
