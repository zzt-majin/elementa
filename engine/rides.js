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
};
export function rideRules(raw = {}) {
  const c = isObj(raw) ? raw : {};
  const out = {};
  for (const [k, D] of Object.entries(DEF)) {
    const r = isObj(c[k]) ? c[k] : {};
    out[k] = {};
    for (const [f, d] of Object.entries(D)) {
      if (f.startsWith('cam')) out[k][f] = cam(r[f], d);
      else if (isObj(d)) out[k][f] = Object.fromEntries(Object.entries(d).map(([q, v]) => [q, num(r[f]?.[q], v, 0, 20)]));
      else out[k][f] = num(r[f], d, 0.1, 20);
    }
  }
  return out;
}
