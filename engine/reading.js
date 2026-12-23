// engine/reading.js
// 坐在小木屋的書桌看書（2026-12-23 家長 ok）。純計算，不碰畫面。
//   什麼時候翻頁、往前還是往回翻、什麼時候點點頭、雙手和頭的姿勢、鏡頭從哪一邊看。
// 數字在 config/home.json 的 reading，書和書桌的樣子在 world/room3d.js，怎麼玩在 world/play-mode.js。

const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const span = (v, d) => (Array.isArray(v) && num(v[0], NaN, 0.2, 120) <= num(v[1], NaN, 0.2, 120) ? [Number(v[0]), Number(v[1])] : d);
export const READ_DEFAULTS = {
  page: [3, 7], turn: 0.9, back: 0.2, nod: [5, 11], pick: 0.8, sit: 0.5,
  cams: [{ turn: 52, distance: 3.1, height: 1, lookHeight: 1.15 }],
};
/** 書桌的尺寸（公尺，書桌自己的座標：+z 是椅子那一邊）。world/room3d.js 照這個做，小公主照這個坐 */
export const DESK_GEO = { chairZ: 0.4, seat: 0.47, top: 0.84, edgeZ: -0.1, book: { y: 1.13, z: 0.44 } };

export function readRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const D = READ_DEFAULTS;
  const cams = (Array.isArray(r.cams) && r.cams.length ? r.cams : D.cams).map((c) => ({
    page: !!c?.page, turn: num(c?.turn, 0, -180, 180), distance: num(c?.distance, 2, 0.2, 12), height: num(c?.height, 0.5, -1, 8), lookHeight: num(c?.lookHeight, 1.2, 0, 3),
  }));
  return { page: span(r.page, D.page), turn: num(r.turn, D.turn, 0.1, 5), back: num(r.back, D.back, 0, 1), nod: span(r.nod, D.nod), pick: num(r.pick, D.pick, 0, 5), sit: num(r.sit, D.sit, 0.05, 5), cams };
}

const between = (rand, [a, b]) => a + (b - a) * rand();
/** 剛拿起書：從第 1 頁開始 */
export function readStart(rules, rand = Math.random) {
  return { rand, page: 1, wait: between(rand, rules.page), flip: null, nodWait: between(rand, rules.nod), nodT: -1 };
}
/** 每一格。回傳 'flip' 開始翻、'done' 翻好了，其他 '' */
export function readStep(s, dt, rules) {
  if (s.nodT >= 0) { s.nodT += dt; if (s.nodT > 0.9) { s.nodT = -1; s.nodWait = between(s.rand, rules.nod); } } else if ((s.nodWait -= dt) <= 0) s.nodT = 0;
  if (s.flip) {
    s.flip.k = Math.min(1, s.flip.k + dt / rules.turn);
    if (s.flip.k < 1) return '';
    s.page += s.flip.dir;
    s.flip = null;
    s.wait = between(s.rand, rules.page);
    return 'done';
  }
  if ((s.wait -= dt) > 0) return '';
  s.flip = { dir: s.page > 1 && s.rand() < rules.back ? -1 : 1, k: 0 };
  return 'flip';
}
/** 點頭：0～1 */
export const nodOf = (s) => (s.nodT < 0 ? 0 : Math.sin((s.nodT / 0.9) * Math.PI * 2) ** 2);

/** 坐著看書的姿勢（弧度）。hold 0～1：手伸出去拿書 → 拿到面前；翻頁時右手跟著書頁動一下 */
export function readPose(s, hold = 1) {
  const flip = s?.flip ? Math.sin(s.flip.k * Math.PI) * s.flip.dir : 0;
  const nod = s ? nodOf(s) : 0;
  const reach = 1 - hold;
  return {
    leg: -1.45, knee: 1.35,
    armLX: -0.55 - reach * 0.4, armRX: -0.55 - reach * 0.4 - Math.abs(flip) * 0.12,
    armLZ: -0.14, armRZ: 0.14 - Math.max(0, flip) * 0.12,
    elbowX: -0.92 + reach * 0.7, elbowLZ: 0.1, elbowRZ: -0.1 - Math.abs(flip) * 0.4,
    headX: 0.3 + nod * 0.09, headY: s ? (s.flip ? -0.1 * flip : 0) : 0,
  };
}

/** 從 p 往 yaw 那個方向，走多遠會碰到牆（half：房間一半的寬和深） */
export function wallDist(p, yaw, half) {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  let d = Infinity;
  if (Math.abs(dx) > 1e-6) d = Math.min(d, (dx > 0 ? half.w - p.x : p.x + half.w) / Math.abs(dx));
  if (Math.abs(dz) > 1e-6) d = Math.min(d, (dz > 0 ? half.h - p.z : p.z + half.h) / Math.abs(dz));
  return Math.max(0, d);
}
/** 手機直著拿時畫面窄，鏡頭要離遠一點：aspect 是畫面寬÷高 */
export const camWide = (aspect) => (aspect > 0 && aspect < 1.1 ? Math.min(2, 1.1 / aspect) : 1);
/** 這個鏡頭從左邊還是右邊看：選比較空的那一邊。回傳方向 yaw */
export function camYaw(p, heading, cam, half) {
  const t = (cam.turn * Math.PI) / 180;
  const a = heading + t;
  const b = heading - t;
  return wallDist(p, b, half) > wallDist(p, a, half) + 0.05 ? b : a;
}
/** 鏡頭跑到哪幾面牆的外面（要先藏起來）：{ n, s, e, w } */
export function wallsHid(p, yaw, distance, half, gap = 0.15) {
  const x = p.x + Math.sin(yaw) * distance;
  const z = p.z + Math.cos(yaw) * distance;
  return { n: z < -half.h + gap, s: z > half.h - gap, e: x > half.w - gap, w: x < -half.w + gap };
}

/** 書桌旁邊可以按「看書」的地方（書桌自己的座標）：椅子後面、左邊、右邊 */
export const readSpots = (size) => [[0, size.d / 2 + 0.5], [-size.w / 2 - 0.5, DESK_GEO.chairZ], [size.w / 2 + 0.5, DESK_GEO.chairZ]];
