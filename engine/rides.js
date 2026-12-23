// engine/rides.js
// 橋旁邊的設施是哪一種、多快、尺寸（2026-12-23 家長 ok）。純邏輯，不碰畫面。
//   第 1 座蓋的是溜索，第 2 座觀光纜車，第 3 座人體大砲，第 4 座傳送門：照「蓋的先後」算，不看是哪一座橋。
//   以前蓋好的第 2～4 座溜索也自動換成新的，不用再花材料。順序寫在 config/toys.json 的 craft.rides。
//   建設本的紀錄還是 'craft-zipline-<橋>'，不用改試算表；一座橋一座，兩頭都能玩。
// 速度：過海那一段比小公主走路快幾倍（溜索 3 倍；纜車多 15%、大砲多 30%、傳送門多 45%），在 toys.json 的 play。
import { ROOMS } from './headroom.js';

const num = (v, def, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : def);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** 照蓋的先後排第幾座（0 開始）：回傳 Map（橋的 key → 第幾座）。ziplines：engine/craft.js 的 layoutOf */
export function rideOrder(ziplines) {
  const list = [...(Array.isArray(ziplines) ? ziplines : [])].sort((a, b) => (a.at - b.at) || (a.bridge < b.bridge ? -1 : 1));
  return new Map(list.map((z, i) => [z.bridge, i]));
}
/** 第 n 座（0 開始）是哪一種：{ code, name, tip, colors }；清單排完了就再蓋第 1 種 */
export const rideAt = (n, rules) => rules.rides[n] || rules.rides[0];

/** 過海要幾秒：len 公尺、走路每秒 speed 公尺、快 times 倍 */
export const rideSeconds = (len, speed, times) => Math.max(0.5, len / (Math.max(0.1, speed) * times));

// ---------- 觀光纜車 ----------
/** 尺寸（公尺，高台自己的座標：原點在地上中間、+z 朝海）。world/rides3d.js 照這個做，小公主照這個走 */
export const GONDOLA = {
  H: 4.2, floor: 4.32, cableUp: ROOMS.gondola + 1.75, // 高台、地板、鋼索在車廂地板往上多高
  L: 2.7, W: 2.3, T: ROOMS.gondola + 0.03, // 車廂長、寬、裡面高
  bench: { x: -0.7, y: 0.05 }, // 坐著時小公主在車廂裡的位置
};
export function gondolaGeo(d = 8) {
  const deck = d / 2 - 1.8;
  return { ...GONDOLA, deck, stairTop: deck - 1.35, stairBottom: -d / 2 + 0.4, edge: deck + 1.05, dock: deck + 1.5 + GONDOLA.L / 2 + 0.07, wheel: deck - 0.6 };
}

// ---------- 人體大砲 ----------
/** 尺寸：左邊大砲（x）、右邊彈簧墊和體操墊（px）；對面那一頭轉 180 度，這邊的大砲剛好對到那邊的彈簧墊 */
export const CANNON = {
  x: -1.45, px: 1.45, pivotY: 1.5, pivotZ: 0.7, muzzle: 2.45, // 大砲和彈簧墊離中間多遠、砲管轉的地方、砲口離轉的地方多遠
  up: 1.32, aim: 0.8, // 砲管和地面的角度（弧度）：直起來讓小公主跳進去、瞄準
  peek: 1.25, hide: 0.5, // 小公主的腳在砲管裡多深：探頭、躲好
  deck: 3.09, stairTop: -1.35, stairBottom: -3.7, stand: -0.62, // 站台高度、樓梯上下兩頭、跳之前站的地方
  bounceY: 0.98, bounceZ: 2.2, matY: 0.31, matZ: -1.6, // 彈簧墊、體操墊
  waist: 0.95, // 翻跟斗的中心離腳底多高
};
/** 砲管裡離轉的地方 s 公尺的點（大砲那一頭自己的座標） */
export const inBarrel = (tilt, s) => ({ x: CANNON.x, y: CANNON.pivotY + Math.sin(tilt) * s, z: CANNON.pivotZ + Math.cos(tilt) * s });
/** 照砲管的方向飛出去，拋物線要多高（公尺）：len 水平距離、drop 砲口比落地點高多少 */
export const arcHigh = (len, drop, tilt = CANNON.aim) => Math.max(3, (Math.tan(tilt) * len + drop) / 4);
/** 拋物線上的一點 */
export const arcAt = (p, q, high, k) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k + 4 * high * k * (1 - k), z: p.z + (q.z - p.z) * k });
/** 飛的時候身體往前傾幾弧度（0 站著、π/2 趴著飛）：跟著砲管出去、趴著飛、快到了站直 */
export function flyLean(k, tilt = CANNON.aim) {
  const s = (a, b) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
  const from = Math.PI / 2 - tilt;
  return (from + (Math.PI / 2 - from) * s(0.05, 0.4)) * (1 - s(0.72, 0.97));
}

// ---------- 傳送門 ----------
/** 尺寸：水晶台站的高度、台階、光圈上下掃的範圍、最上面的金圈、光點從哪裡飛出去 */
export const PORTAL = { floor: 0.6, step: { y: 0.3, z: -2.95 }, brim: -2.2, back: -3.8, ringLow: 0.8, ringHigh: 3.4, crown: 0.6 + ROOMS.portal + 0.13, gem: 4.65, high: 7 };
/** 光圈現在多高：e 0～1 掃 times 趟，從上面開始、停在上面 */
export const ringY = (e, times = 2) => PORTAL.ringLow + (PORTAL.ringHigh - PORTAL.ringLow) * (0.5 + 0.5 * Math.cos(e * times * Math.PI * 2));
/** 小公主看得到多少：先慢慢變透明，e 1 就全部變成光點 */
export const fade = (e) => { const t = Math.min(1, Math.max(0, (e - 0.15) / 0.8)); return 1 - t * t * (3 - 2 * t); };

// ---------- 規則（config/toys.json 的 play） ----------
const cam = (v, d) => { const c = isObj(v) ? v : {}; return { distance: num(c.distance, d.distance, 0.5, 40), height: num(c.height, d.height, -3, 20), lookHeight: num(c.lookHeight, d.lookHeight, -2, 5), turn: num(c.turn, d.turn, -Math.PI, Math.PI) }; };
const DEF = {
  gondola: {
    times: 3.45, climb: 2.2, down: 1.6, door: 0.6, sit: 0.5,
    camBack: { distance: 3.6, height: 0.9, lookHeight: 1.1, turn: 0 },
    camDoor: { distance: 4.6, height: 1.5, lookHeight: 1.3, turn: 3.05 },
    camRide: { distance: 9, height: 2.6, lookHeight: 1.2, turn: 0.5 },
    camClose: { distance: 1.6, height: 0.1, lookHeight: 1.5, turn: 0.12 },
    eye: { up: 1.6, ahead: 0.34, look: 5 },
  },
  cannon: {
    times: 3.9, climb: 1.8, helmet: 0.8, jump: 0.7, wave: 1.5, aim: 1, count: 0.7, bounce: 1, bounceUp: 2.3, pose: 2,
    party: { curls: 26, flakes: 90, trail: 65, life: 2.8, speed: 30 },
    camBack: { distance: 4, height: 1, lookHeight: 1.1, turn: 0 },
    camPeek: { distance: 4.6, height: 1.1, lookHeight: 1.6, turn: 2.5 },
    camAim: { distance: 8.5, height: 1.2, lookHeight: 0.4, turn: 1.75 },
    camFly: { distance: 7.5, height: 1.6, lookHeight: 0.6, turn: 2.35 },
    camFace: { distance: 3.4, height: 0, lookHeight: 0.4, turn: 0.3 },
    camLand: { distance: 6, height: 1, lookHeight: 1.3, turn: 0.4 },
    eye: { up: 0.75, ahead: 0.3, look: 6 },
  },
  portal: {
    times: 4.35, power: 0.9, beam: 1.7, appear: 1.5, spin: 1.2,
    camBack: { distance: 4.6, height: 1.5, lookHeight: 1.2, turn: 0 },
    camGate: { distance: 6.6, height: 1, lookHeight: 1.4, turn: 2.7 },
    camFly: { distance: 10.5, height: 2, lookHeight: 0, turn: 1.9 },
    camTail: { distance: 4.5, height: 0.9, lookHeight: 0, turn: 3.0 },
    eye: { up: 0, ahead: 0, look: 6 },
  },
};
export function rideRules(raw = {}) {
  const c = isObj(raw) ? raw : {};
  const out = {};
  for (const [k, D] of Object.entries(DEF)) {
    const r = isObj(c[k]) ? c[k] : {};
    out[k] = {};
    for (const [f, d] of Object.entries(D)) {
      if (f.startsWith('cam')) out[k][f] = cam(r[f], d);
      else if (isObj(d)) out[k][f] = Object.fromEntries(Object.entries(d).map(([q, v]) => [q, num(r[f]?.[q], v, 0, f === 'party' ? 200 : 20)]));
      else out[k][f] = num(r[f], d, 0.1, 20);
    }
  }
  return out;
}
