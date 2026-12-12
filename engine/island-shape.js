// engine/island-shape.js
// 島的形狀（2026-12-12 家長看示意圖決定）：島不再是正圓，邊緣有凸有凹，每座島一個開口的海灣。
// 純計算，不碰畫面、不碰 three.js。形狀的數字在 config/world.json 的 island.shapes（key 是島的代號）。
//
//   形狀 = 從島中心往某個方向，邊緣離中心是「半徑 × k」，k 照方向變：
//     k(θ) = (1 + Σ a·cos(n·θ + p) − depth·e^(−(Δθ/width)²)) ÷ norm
//     waves：[[n, a, p], …] 幾個波浪（n 是一圈有幾個凸起）；bay：[方向, 深度, 寬度] 海灣（Δθ 是離海灣方向幾弧度）
//     norm 讓整座島的面積和半徑一樣的圓一樣大（所以面積只看 radius）。
//   方向 θ = atan2(dz, dx)：dx 往東（+x）、dz 往南（+z，鏡頭那邊）。俯視地圖上北（−z）在上面。
//   沒寫形狀（或寫錯）的島 k 永遠是 1，就是原本的圓。
//   草地、沙灘、走路範圍都照同一個 k 縮放：草地邊緣 = grassR × k，沙灘邊 = radius × k。

const TAU = Math.PI * 2;
const SAMPLES = 720;

const num = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);

/** 把 config 的一筆形狀讀成規則；亂填的就回傳 null（圓的） */
export function shapeOf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const waves = [];
  for (const w of Array.isArray(raw.waves) ? raw.waves : []) {
    if (!Array.isArray(w) || w.length < 3) continue;
    const n = num(w[0], 1, 12);
    const a = num(w[1], 0, 0.3);
    const p = num(w[2], -100, 100);
    if (n === null || a === null || p === null || !Number.isInteger(n)) continue;
    waves.push([n, a, p]);
  }
  let bay = null;
  if (Array.isArray(raw.bay) && raw.bay.length >= 3) {
    const at = num(raw.bay[0], -100, 100);
    const depth = num(raw.bay[1], 0, 0.45);
    const width = num(raw.bay[2], 0.05, 1.5);
    if (at !== null && depth !== null && width !== null) bay = [at, depth, width];
  }
  if (!waves.length && !bay) return null;
  const s = { waves, bay, norm: 1, min: 1, max: 1 };
  let sq = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const k = rawK(s, (i / SAMPLES) * TAU);
    sq += k * k;
    lo = Math.min(lo, k);
    hi = Math.max(hi, k);
  }
  s.norm = Math.sqrt(sq / SAMPLES);
  s.min = lo / s.norm;
  s.max = hi / s.norm;
  return Object.freeze(s);
}

/** config 的 island.shapes 整包讀成 { 島代號: 形狀 } */
export function shapesOf(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [code, v] of Object.entries(raw)) {
    if (code.startsWith('_')) continue;
    const s = shapeOf(v);
    if (s) out[code] = s;
  }
  return out;
}

function rawK(s, th) {
  let k = 1;
  for (const [n, a, p] of s.waves) k += a * Math.cos(n * th + p);
  if (s.bay) {
    const [at, depth, width] = s.bay;
    const d = Math.atan2(Math.sin(th - at), Math.cos(th - at));
    k -= depth * Math.exp(-((d / width) ** 2));
  }
  return k;
}

/** 方向 θ（弧度）的 k */
export function kAt(shape, th) {
  if (!shape) return 1;
  return rawK(shape, th) / shape.norm;
}

/** 從島中心往 (dx, dz) 那個方向的 k（dx、dz 是離島中心的位移，不用是長度 1） */
export function edgeK(shape, dx, dz) {
  if (!shape) return 1;
  if (Math.abs(dx) < 1e-12 && Math.abs(dz) < 1e-12) return 1;
  return kAt(shape, Math.atan2(dz, dx));
}

/** 最凸出去的地方是半徑的幾倍（畫霧、飛一圈、找最遠會到哪裡用） */
export const maxK = (shape) => (shape ? shape.max : 1);
/** 最凹進來的地方是半徑的幾倍（海灣最裡面） */
export const minK = (shape) => (shape ? shape.min : 1);

/**
 * 一塊圓形的地 g（{ cx, cz, r, grassR?, slopeR?, shape? }，世界座標）往 (x, z) 方向的邊緣離中心多遠。
 * field：'r'（走得到的最外面）、'grassR'（草地邊緣）、'slopeR'（草坡腳）。
 */
export function edgeR(g, x, z, field = 'r') {
  const base = Number(g?.[field]) || 0;
  return base * edgeK(g?.shape, x - (g?.cx || 0), z - (g?.cz || 0));
}

/** (x, z) 在不在 g 裡面（離邊緣至少 pad 公尺） */
export function inside(g, x, z, field = 'r', pad = 0) {
  return Math.hypot(x - (g?.cx || 0), z - (g?.cz || 0)) <= Math.max(0, edgeR(g, x, z, field) - pad);
}

/** 離邊緣多遠：負的在裡面、正的在外面（公尺，沿著從中心出來的那條線量） */
export function outside(g, x, z, field = 'r') {
  return Math.hypot(x - (g?.cx || 0), z - (g?.cz || 0)) - edgeR(g, x, z, field);
}

/** 從 g 的中心往 (x, z) 的方向，離邊緣 off 公尺的點（off 負的在陸地上、正的在海裡） */
export function toEdge(g, x, z, off = 0, field = 'r') {
  let dx = x - (g?.cx || 0);
  let dz = z - (g?.cz || 0);
  let d = Math.hypot(dx, dz);
  if (d < 1e-9) { dx = 0; dz = 1; d = 1; }
  const R = Math.max(0, edgeR(g, (g?.cx || 0) + dx, (g?.cz || 0) + dz, field) + off);
  return { x: (g?.cx || 0) + (dx / d) * R, z: (g?.cz || 0) + (dz / d) * R };
}

/** 一圈的邊緣點（島自己的座標）：n 個點、半徑 radius（給畫線、檢查用） */
export function outline(shape, radius, n = 96) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * TAU;
    const r = radius * kAt(shape, th);
    pts.push({ x: Math.cos(th) * r, z: Math.sin(th) * r });
  }
  return pts;
}

/** 形狀的面積 ÷ 同半徑圓的面積（測試用，應該是 1） */
export function areaRatio(shape, n = 2000) {
  if (!shape) return 1;
  let sq = 0;
  for (let i = 0; i < n; i++) sq += kAt(shape, (i / n) * TAU) ** 2;
  return sq / n;
}

/**
 * 把一個點挪回島裡（島自己的座標）：在 radius × k − pad 以外的，沿著往中心的那條線拉進來。
 * 回傳 { x, z, moved }。已經擺好的建築剛好落在新海灣裡時用。
 */
export function pullInside(shape, radius, x, z, pad = 0) {
  const d = Math.hypot(x, z);
  const max = Math.max(0, radius * edgeK(shape, x, z) - pad);
  if (d <= max) return { x, z, moved: false };
  if (d < 1e-9) return { x: 0, z: 0, moved: false };
  return { x: (x / d) * max, z: (z / d) * max, moved: true };
}

/**
 * 幾何的頂點照形狀往外推（three.js 的 BufferGeometry 或假的 three.js 都可以）：
 * 每個頂點 (x, z) 乘上那個方向的 k。yIsMinusZ：平面還沒轉平（RingGeometry 在 x-y 平面、轉 −90° 後 y 變成 −z）。
 * 回傳同一個 geo。
 */
export function warpPositions(geo, shape, yIsMinusZ = false) {
  if (!shape || !geo) return geo;
  const pos = geo.attributes?.position || geo.getAttribute?.('position');
  if (!pos || typeof pos.getX !== 'function' || typeof pos.setX !== 'function') return geo;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (yIsMinusZ) {
      const y = pos.getY(i);
      const k = edgeK(shape, x, -y);
      pos.setX(i, x * k);
      pos.setY(i, y * k);
    } else {
      const z = pos.getZ(i);
      const k = edgeK(shape, x, z);
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  pos.needsUpdate = true;
  if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  if (typeof geo.computeBoundingSphere === 'function') geo.computeBoundingSphere();
  return geo;
}

const byConfig = new WeakMap();
/** world.json 的 island 設定裡，這座島（代號）的形狀；沒有就是 null（圓的）。同一份設定只算一次。 */
export function shapeFor(islandConf, code) {
  if (!islandConf || typeof islandConf !== 'object') return null;
  let all = byConfig.get(islandConf);
  if (!all) { all = shapesOf(islandConf.shapes); byConfig.set(islandConf, all); }
  return all[code] || null;
}
