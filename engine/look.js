// engine/look.js
// 畫面的樣子（2026-12-22 家長 ok：光影、天空、霧、草、海邊）。純計算，不碰畫面、不碰 three.js。
//   lookConf      config/world.json 的 look 讀成規則（少寫、亂寫都有預設值）
//   noiseTile     雲和水波用的花紋：四邊接得起來，自己算的，不用圖檔
//   grassSpots    草長在哪裡：照島的形狀，避開建築、石板、橋頭
//   grassShare    離島越遠，草畫越少（省力氣）
//   calmAt        靠近島的海浪比較小
//   snapTo        陰影一格一格移動，走路時影子邊邊才不會一直抖
import { edgeK } from './island-shape.js';

const n01 = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const col = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? v : d);

/** 一種天空的顏色和亮度（之後天氣、日夜每種各一份） */
export function moodOf(raw) {
  const m = raw || {};
  return {
    zenith: col(m.zenith, '#4fa8ee'),
    horizon: col(m.horizon, '#e2f4ff'),
    cloud: col(m.cloud, '#ffffff'),
    cloudShade: col(m.cloudShade, '#c6daf0'),
    clouds: n01(m.clouds, 0.45, 0, 1),
    sun: col(m.sun, '#fff1d8'),
    sunPower: n01(m.sunPower, 2.4, 0, 6),
    ambientSky: col(m.ambientSky, '#e4f0ff'),
    ambientGround: col(m.ambientGround, '#efe0bd'),
    ambientPower: n01(m.ambientPower, 1.1, 0, 4),
    reflect: n01(m.reflect, 0.4, 0, 2),
    exposure: n01(m.exposure, 1, 0.2, 3),
    // 天氣和日夜（2026-12-22）：太陽或月亮在哪邊、多明顯，星星、燈、霧
    sunAt: Array.isArray(m.sunAt) && m.sunAt.length === 3 && m.sunAt.every(Number.isFinite) && m.sunAt[1] > 0 ? [...m.sunAt] : [25, 40, 18],
    disc: n01(m.disc, 1, 0, 1),
    moon: n01(m.moon, 0, 0, 1),
    stars: n01(m.stars, 0, 0, 1),
    lamps: n01(m.lamps, 0, 0, 1),
    water: n01(m.water, 1, 0, 1.5),
    fogNear: n01(m.fogNear, 1, 0.01, 2),
    fogFar: n01(m.fogFar, 1, 0.05, 2),
  };
}

const rgb = (hex) => { const v = parseInt(String(hex).slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const hex = (a) => '#' + a.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

/** 顏色變灰一點：t 0 不變、1 全灰（帶一點點藍） */
export function grey(color, t) {
  const c = rgb(color);
  const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return hex([l * 0.97, l, l * 1.04].map((g, i) => c[i] + (g - c[i]) * t));
}

/** 顏色變暗：k 1 不變、0 全黑 */
export const shade = (color, k) => hex(rgb(color).map((v) => v * k));

/** 兩種天空中間的樣子（t 0～1），慢慢變天氣用。顏色、數字、方向都一起變；不是數字的照後面那個 */
export function mixMood(a, b, t) {
  const out = {};
  for (const k of Object.keys(b)) {
    const x = a[k];
    const y = b[k];
    if (typeof y === 'number') out[k] = (typeof x === 'number' ? x : y) * (1 - t) + y * t;
    else if (typeof y === 'string' && y[0] === '#') { const p = rgb(x || y); out[k] = hex(rgb(y).map((v, i) => p[i] + (v - p[i]) * t)); }
    else if (Array.isArray(y)) out[k] = y.map((v, i) => (x?.[i] ?? v) * (1 - t) + v * t);
    else out[k] = y;
  }
  return out;
}

export function lookConf(raw) {
  const c = raw || {};
  const g = c.grass || {};
  const s = c.shadow || {};
  const w = c.sea || {};
  return {
    mood: moodOf(c.day),
    cloudSpeed: n01(c.cloudSpeed, 0.004, 0, 0.1),
    shadow: { soft: n01(s.soft, 2, 0, 6), normalBias: n01(s.normalBias, 0.03, 0, 0.3) },
    grass: {
      count: Math.round(n01(g.count, 5200, 0, 20000)),
      height: n01(g.height, 0.2, 0.02, 1),
      sway: n01(g.sway, 0.05, 0, 0.5),
      patch: n01(g.patch, 0.45, 0, 1),
      near: n01(g.near, 6, 0, 500),
      far: n01(g.far, 70, 1, 1000),
      least: n01(g.least, 0.12, 0, 1),
    },
    sea: {
      ripple: n01(w.ripple, 0.35, 0, 2),
      calm: n01(w.calm, 0.15, 0, 1),
      calmWidth: n01(w.calmWidth, 26, 1, 200),
      shine: n01(w.shine, 0.2, 0.02, 1),
    },
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

/** 四邊接得起來的雜訊（0～1），幾層大小不同的疊在一起 */
function tileFbm(size, cells, octaves, seed) {
  const out = new Float32Array(size * size);
  let amp = 0.5;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const grid = new Float32Array(n * n);
    let s = (seed + o * 7919) >>> 0;
    for (let i = 0; i < grid.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; grid[i] = ((s >>> 8) & 0xffff) / 65535; }
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      const r0 = (y0 % n) * n;
      const r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const a = x0 % n;
        const b = (x0 + 1) % n;
        const top = grid[r0 + a] + (grid[r0 + b] - grid[r0 + a]) * tx;
        const bot = grid[r1 + a] + (grid[r1 + b] - grid[r1 + a]) * tx;
        out[y * size + x] += amp * (top + (bot - top) * ty);
      }
    }
    amp *= 0.5;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / span;
  return out;
}

/**
 * 花紋圖（size × size，每點 4 個 0～255 的數字，size 要是 2 的次方）：
 *   紅＝雲的濃淡、綠＝小顆粒（沙子、草地深淺）、藍和透明＝水波往哪邊斜（128 是平的）
 */
export function noiseTile(size = 256, seed = 20261222) {
  const cloud = tileFbm(size, 4, 6, seed);
  const grain = tileFbm(size, 32, 3, seed + 1);
  const water = tileFbm(size, 8, 3, seed + 2);
  const data = new Uint8Array(size * size * 4);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = water[y * size + ((x + 1) % size)] - water[y * size + ((x + size - 1) % size)];
      const dy = water[((y + 1) % size) * size + x] - water[((y + size - 1) % size) * size + x];
      data[i * 4] = byte(cloud[i] * 255);
      data[i * 4 + 1] = byte(grain[i] * 255);
      data[i * 4 + 2] = byte(128 + dx * 900);
      data[i * 4 + 3] = byte(128 + dy * 900);
    }
  }
  return data;
}

/**
 * 草長在哪裡（島自己的座標）：[{ x, z, s（大小）, a（轉幾弧度）, c（顏色 0～1）}]
 *   rand 固定的亂數；blocked(x, z) 這裡不能長（建築、石板、橋頭）；patch 0 整片平均、1 一叢一叢。
 *   前面幾個就平均分在整座島，所以只畫前 N 個（離得遠的時候）看起來還是整座島都有草。
 */
export function grassSpots({ grassR, shape = null, count, patch = 0.45, rand, blocked = () => false }) {
  const out = [];
  const max = count * 4;
  for (let i = 0; i < max && out.length < count; i++) {
    const th = rand() * Math.PI * 2;
    const x0 = Math.cos(th);
    const z0 = Math.sin(th);
    const d = Math.sqrt(rand()) * (grassR - 0.35) * edgeK(shape, x0, z0);
    const x = x0 * d;
    const z = z0 * d;
    const lump = 0.5 + 0.25 * (Math.sin(x * 0.55 + z * 0.21) + Math.sin(z * 0.62 - x * 0.33 + 1.7));
    const pick = rand();
    const s = 0.7 + rand() * 0.6;
    const a = rand() * Math.PI * 2;
    const c = rand();
    if (pick > 1 - patch + patch * lump * 1.4 || blocked(x, z)) continue;
    out.push({ x, z, s: s * (0.8 + 0.4 * lump), a, c });
  }
  return out;
}

/** 離島邊 dist 公尺（在島上是負的）時，草要畫幾成 */
export function grassShare(dist, { near = 6, far = 70, least = 0.12 } = {}) {
  if (dist <= near) return 1;
  if (dist >= far) return least;
  const t = (dist - near) / (far - near);
  return Math.max(least, (1 - t) ** 2);
}

/** 海浪的大小（calm～1）：islands = [{ x, z, r }]，離岸邊 width 公尺以外才是最大的浪 */
export function calmAt(x, z, islands, { calm = 0.15, calmWidth = 26 } = {}) {
  let near = Infinity;
  for (const g of islands || []) near = Math.min(near, Math.hypot(x - g.x, z - g.z) - g.r);
  if (near >= calmWidth) return 1;
  if (near <= 0) return calm;
  return calm + (1 - calm) * smooth(near / calmWidth);
}

/** 對齊到 step 的格子 */
export const snapTo = (v, step) => (step > 0 ? Math.round(v / step) * step : v);
