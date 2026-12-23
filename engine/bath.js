// engine/bath.js
// 小木屋的浴室：小公主洗澡（2026-12-23 家長 ok，看過示意圖）。純計算，不碰畫面、不碰 three.js。
//   跳進浴缸 → 揮揮手 → 門簾自動拉起來，把小公主和浴缸都遮住 → 上面冒水蒸氣和泡泡 → 門簾打開，頭上有泡泡 → 跳出來。衣服不換。
// 這裡算：浴缸和門簾的尺寸（world/furniture.js 照這個做）、每一步幾秒、門簾拉多少、手腳角度、水花。
// 座標：浴室自己的座標，原點在地上中間、+z 是正面，單位公尺。
const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const ease = (k) => { const q = clamp01(k); return q * q * (3 - 2 * q); };

/** 浴缸、門簾桿在哪裡。size：{ w, d } 公尺（沒轉之前）；low：鄉村造型的浴缸沒有腳，比較矮 */
export function bathGeo({ w, d }, low = false) {
  const bw = w * 0.55;
  const bd = d * 0.46;
  const bx = -w / 2 + bw / 2 + 0.1;
  const bz = -d / 2 + bd / 2 + 0.1;
  const y = low ? 0.02 : 0.12;
  return {
    bw, bd, bx, bz, y, rim: y + 0.53, water: y + 0.535,
    // 門簾桿：四邊圍住浴缸
    rail: { top: 2.62, x0: bx - bw / 2 - 0.08, x1: bx + bw / 2 + 0.08, z0: bz - bd / 2 - 0.07, z1: bz + bd / 2 + 0.1 },
    stand: [bx, bz + bd / 2 + 0.62], // 跳進去以前站的地方
    seat: [bx, -0.25, bz - 0.04], // 坐在水裡，腳底的高度
  };
}
/** 門簾收起來的時候還有多寬（0～1） */
export const GATHER = 0.13;

export const BATH_STEPS = ['ready', 'jump', 'wave', 'close', 'bath', 'open', 'foam', 'out'];
export const BATH_DEFAULTS = { ready: 0.4, jump: 0.75, wave: 1.8, close: 1.8, bath: 7, open: 1.4, foam: 2.4, out: 0.75 };
const CAM = { turn: 14, distance: 4.4, height: 0.9, x: -0.4, y: 1.3, z: -0.2 };
export function bathRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const [k, d] of Object.entries(BATH_DEFAULTS)) out[k] = num(r[k], d, 0.2, 60);
  const cam = (c) => ({ turn: num(c?.turn, CAM.turn, -180, 180), distance: num(c?.distance, CAM.distance, 0.3, 14), height: num(c?.height, CAM.height, -1, 8), x: num(c?.x, CAM.x, -3, 3), y: num(c?.y, CAM.y, 0, 4), z: num(c?.z, CAM.z, -3, 3) });
  out.cams = { near: cam(r.cams?.near), all: cam(r.cams?.all) };
  return out;
}

/** 門簾拉起來多少（0 收著～1 全部遮住）：先拉旁邊和後面，再拉前面 */
export const curtainAt = (k) => ({ side: ease(k / 0.55), front: ease((k - 0.15) / 0.85) });

/**
 * 第幾步、做到幾成 k、這一步過了 t 秒：
 * { curtain: 0～1, tuck: 腳縮起來 0～1, sit: 坐在水裡 0～1, wave: 揮手 0～1, steam: 水蒸氣 0～1, foam: 頭上泡泡 0～1, hat: 戴帽子, splash: 水花過了幾秒（null 沒有）, happy }
 */
export function bathAt(step, k, t) {
  const s = { curtain: 0, tuck: 0, sit: 1, wave: 0, steam: 0, foam: 0, hat: false, splash: null, happy: true };
  if (step === 'ready') { s.sit = 0; s.hat = k < 0.5; }
  else if (step === 'jump') { s.tuck = Math.sin(clamp01(k * 1.15) * Math.PI); s.sit = ease((k - 0.6) / 0.4); }
  else if (step === 'wave') { s.wave = ease(k * 5); s.splash = t; }
  else if (step === 'close') { s.curtain = k; s.wave = 1 - ease(k * 2); s.steam = ease((k - 0.7) / 0.3) * 0.5; }
  else if (step === 'bath') { s.curtain = 1; s.steam = 0.5 + 0.5 * ease(k * 6); s.foam = ease(k * 3); }
  else if (step === 'open') { s.curtain = 1 - k; s.steam = 1 - ease(k * 1.4); s.foam = 1; }
  else if (step === 'foam') { s.foam = 1 - ease((k - 0.85) / 0.15); s.wave = ease(k * 5) * (1 - ease((k - 0.8) / 0.2)); }
  else if (step === 'out') { s.tuck = Math.sin(clamp01(k) * Math.PI); s.sit = 1 - ease(k / 0.35); s.splash = t; s.hat = k > 0.95; }
  return s;
}
/** 坐在水裡的手腳（弧度）；t 秒，wave 0～1 揮手 */
export function bathLimbs(s, t) {
  const w = Math.sin(t * 8);
  const q = Math.sin(t * 8 - 0.5);
  const leg = -1.9 * s.sit - 1.3 * s.tuck * (1 - s.sit);
  const knee = 3.3 * s.sit + 1.8 * s.tuck * (1 - s.sit);
  const up = s.wave;
  const out = Math.max(s.tuck, 0);
  return {
    legL: [leg, 0, 0], legR: [leg, 0, 0], kneeL: [knee, 0, 0], kneeR: [knee, 0, 0],
    armL: [-0.45 * s.sit * (1 - up) - 0.3 * up, 0, -(0.35 + 1.0 * out + (1.85 + 0.2 * w) * up)],
    armR: [-0.45 * s.sit * (1 - up) - 0.3 * up, 0, 0.35 + 1.0 * out + (1.85 + 0.2 * w) * up],
    elbowL: [-0.4 * s.sit * (1 - up), 0, (0.2 + 0.3 * q) * up], elbowR: [-0.4 * s.sit * (1 - up), 0, -(0.2 + 0.3 * q) * up],
    head: [0, 0, 0.05 * Math.sin(t * 2.4)],
  };
}
/** 第 i 滴水花（共 n 滴）在第 t 秒的位置（從水面中間噴出來）；掉下去了回傳 null */
export function dropAt(i, n, t, G) {
  const a = (i / n) * Math.PI * 2 + i;
  const v = 1.9 + ((i * 7) % 5) * 0.28;
  const y = G.water + v * t - 4.9 * t * t;
  if (t < 0 || y < G.water - 0.3) return null;
  const r = 0.28 + t * (0.55 + ((i * 3) % 4) * 0.14);
  return [G.bx + Math.cos(a) * r * 1.3, y, G.bz + Math.sin(a) * r * 0.75];
}
