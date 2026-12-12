// engine/dragon.js
// 黑龍（2026-12-10 家長決定）怎麼飛：純計算，不碰畫面、不碰 three.js，可以用 Node 測。
//   - 停下來時的動作「起飛」：從站的地方飛上去，在那座島的上空繞一圈，再飛回原地降落（islandFlight）。
//   - 搖鈴：不跑過來，飛到小公主頭上繞一圈、吼一聲，再飛回原地降落（bellFlight，roarAt 是吼的時候）。
//   - 肚子餓：走到最近的島邊趴著（edgeSpot）。
// 一趟飛行（plan）是一串點（x, y 是離起飛地面多高, z），用固定速度沿著點飛；flightAt 算第幾秒在哪裡。
// 方向和 avatar/walk.js 一樣：往前是 (sin heading, cos heading)。數字在 config/pets.json 的 dragon。
import { edgeR, toEdge, maxK } from './island-shape.js';

const TAU = Math.PI * 2;

/** 把一串點做成一趟飛行：算每一段多長 */
function makePlan(points, speed, marks = {}) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    lens.push(lens[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const total = lens[lens.length - 1];
  const v = speed > 0 ? speed : 1;
  const out = { points, lens, total, speed: v, duration: total / v };
  for (const [k, d] of Object.entries(marks)) out[k] = d / v;
  return out;
}

/** 圓上的一個點：角度 a（和 heading 同一套：x = sin、z = cos） */
const onCircle = (c, r, a, y) => ({ x: c.x + Math.sin(a) * r, y, z: c.z + Math.cos(a) * r });

/**
 * 繞一圈的點：從 from（地上，y 0）斜斜飛上去到圈上最近的地方，繞一整圈（逆時針），再斜斜飛回 from 降落。
 * 回傳 { points, circleFrom, circleTo }（circleFrom、circleTo 是圈開始、結束在第幾個點）
 */
function loopPoints(from, center, radius, height, steps = 36) {
  const a0 = Math.atan2(from.x - center.x, from.z - center.z) || 0;
  const pts = [{ x: from.x, y: 0, z: from.z }];
  // 起飛：先往上、再往外（中間加一個點，看起來比較像爬升）
  const start = onCircle(center, radius, a0, height);
  pts.push({ x: from.x + (start.x - from.x) * 0.35, y: height * 0.55, z: from.z + (start.z - from.z) * 0.35 });
  const circleFrom = pts.length;
  for (let i = 0; i <= steps; i++) pts.push(onCircle(center, radius, a0 + (i / steps) * TAU, height));
  const circleTo = pts.length - 1;
  pts.push({ x: from.x + (start.x - from.x) * 0.35, y: height * 0.55, z: from.z + (start.z - from.z) * 0.35 });
  pts.push({ x: from.x, y: 0, z: from.z });
  return { points: pts, circleFrom, circleTo };
}

/**
 * 起飛繞島一圈：island 是站的那座島 { cx, cz, r }，conf 是 dragonConf().fly。
 * 圈的半徑 = 島的半徑 + out（最少 3 公尺）。
 */
export function islandFlight(from, island, conf = {}) {
  const center = { x: island.cx, z: island.cz };
  const radius = Math.max(3, (island.r || 0) * maxK(island.shape) + (Number(conf.out) || 0)); // 島的形狀（2026-12-12）：照最凸出去的地方繞
  const { points } = loopPoints(from, center, radius, Number(conf.height) || 9);
  return { ...makePlan(points, Number(conf.speed) || 7), kind: 'island' };
}

/**
 * 搖鈴：飛到 target（小公主）頭上繞一圈、吼一聲，再飛回 from 降落。conf 是 dragonConf().bell。
 * roarAt：飛到圈上（開始繞圈）的那一秒。
 */
export function bellFlight(from, target, conf = {}) {
  const { points, circleFrom } = loopPoints(from, { x: target.x, z: target.z }, Number(conf.radius) || 6, Number(conf.height) || 7);
  const speed = Number(conf.speed) || 8;
  const plan = makePlan(points, speed);
  return { ...plan, kind: 'bell', roarAt: plan.lens[circleFrom] / plan.speed };
}

/**
 * 飛到第 t 秒在哪裡：回傳 { x, y（離起飛的地面多高）, z, heading, done, lift（0～1，飛多高的比例，給翅膀和腳用） }
 * 降落時面向的方向照最後一段飛的方向。
 */
export function flightAt(plan, t) {
  const P = plan.points;
  const maxY = Math.max(1e-6, ...P.map((p) => p.y));
  if (!(t > 0)) return { ...P[0], heading: headingOf(P[0], P[1] || P[0]), done: false, lift: 0 };
  const d = t * plan.speed;
  if (d >= plan.total) {
    const n = P.length;
    return { ...P[n - 1], heading: headingOf(P[n - 2] || P[n - 1], P[n - 1]), done: true, lift: 0 };
  }
  let i = 1;
  while (i < plan.lens.length - 1 && plan.lens[i] < d) i++;
  const a = P[i - 1], b = P[i];
  const seg = plan.lens[i] - plan.lens[i - 1] || 1e-9;
  const k = (d - plan.lens[i - 1]) / seg;
  const y = a.y + (b.y - a.y) * k;
  return { x: a.x + (b.x - a.x) * k, y, z: a.z + (b.z - a.z) * k, heading: headingOf(a, b), done: false, lift: Math.max(0, Math.min(1, y / maxY)) };
}

/** 從 a 飛到 b 面向哪裡（只看水平；正上正下就照 a 原本的） */
function headingOf(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  return Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(dx, dz);
}

/** 站的地方在哪一座島：在圓裡的那一座；都不在（在橋上）就是最近的那一座。circles：[{ cx, cz, r }] */
export function islandOf(circles, p) {
  let best = null;
  let bestD = Infinity;
  for (const c of circles || []) {
    const d = Math.hypot(p.x - c.cx, p.z - c.cz);
    const e = edgeR(c, p.x, p.z); // 島的形狀（2026-12-12）
    if (d <= e) return c;
    if (d - e < bestD) { bestD = d - e; best = c; }
  }
  return best;
}

/** 肚子餓要去趴的地方：站的那座島，往外最近的邊緣，再往裡 inset 公尺 */
export function edgeSpot(circles, p, inset = 1) {
  const c = islandOf(circles, p);
  if (!c) return { x: p.x, z: p.z };
  return toEdge(c, p.x, p.z, -inset); // 島的形狀（2026-12-12）：照那個方向的岸邊
}
