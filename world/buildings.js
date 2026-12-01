// world/buildings.js
// 島上的平滑繪本風 3D 模型（2026-12-01 家長確認示意圖升級）：
//   測驗塔、學習屋、遊戲帳篷、建造中告示牌、多層果樹、半光澤粉紅水晶簇、樹樁、名字牌。
// 顏色全部從參數傳進來，這裡不寫死配色；所有 LatheGeometry 由下往上排確保外層實心，並相容 fake-three。
import * as THREE from 'three';

const mats = new Map();
const smoothMats = new Map();
const texCache = new Map();

/** 調整 #rrggbb 顏色明暗（k > 1 變亮、k < 1 變暗），不依賴 THREE.Color 以相容假場景 */
export function shadeHex(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return hex || '#888888';
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
}

/** 混合兩個 #rrggbb 顏色（t = 0 回傳 a，t = 1 回傳 b） */
export function mixHex(a, b, t) {
  const pa = /^#?([0-9a-f]{6})$/i.exec(String(a || ''));
  const pb = /^#?([0-9a-f]{6})$/i.exec(String(b || ''));
  if (!pa || !pb) return a || b || '#ffffff';
  const na = parseInt(pa[1], 16);
  const nb = parseInt(pb[1], 16);
  const ch = (s) => Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}

/** 同一個顏色共用一個材質（保留舊介面給外部相容） */
export function mat(color, extra = {}) {
  const key = color + '|' + JSON.stringify(extra, (k, v) => (k === 'map' ? (v?.uuid || 'tex') : v));
  if (!mats.has(key)) {
    mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra }));
  }
  return mats.get(key);
}

/** 平滑繪本風材質（flatShading: false，同色共用快取） */
export function smoothMat(color, extra = {}) {
  if (extra.map) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, flatShading: false, ...extra });
  }
  const key = color + '|' + JSON.stringify(extra);
  if (!smoothMats.has(key)) {
    smoothMats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, flatShading: false, ...extra }));
  }
  return smoothMats.get(key);
}

/**
 * 旋轉體（pairs 為 [radius, y] 陣列，必須由下往上排確保外層法線朝外）。
 * 若假 three.js 缺少 LatheGeometry 或 Vector2 則自動退回圓柱。
 */
export function latheGeo(pairs, segs = 24) {
  if (typeof THREE.LatheGeometry === 'function' && typeof THREE.Vector2 === 'function') {
    const pts = pairs.map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, segs);
  }
  const ys = pairs.map((p) => p[1]);
  const rs = pairs.map((p) => p[0]);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const h = Math.max(0.05, maxY - minY);
  const g = new THREE.CylinderGeometry(rs[rs.length - 1] || 0.2, rs[0] || 0.2, h, Math.min(16, segs));
  g.translate?.(0, (minY + maxY) / 2, 0);
  return g;
}

/** 平滑膠囊體（相容缺少 CapsuleGeometry 的假 three.js） */
export function capsuleGeo(radius, length, capSegs = 6, radialSegs = 12) {
  if (typeof THREE.CapsuleGeometry === 'function') {
    return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
  }
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, radialSegs);
}

/** 圓環幾何（相容缺少 TorusGeometry 的假 three.js） */
export function torusGeo(radius, tube, radialSegs = 8, tubularSegs = 20, arc = Math.PI * 2) {
  if (typeof THREE.TorusGeometry === 'function') {
    return new THREE.TorusGeometry(radius, tube, radialSegs, tubularSegs, arc);
  }
  return new THREE.CylinderGeometry(radius, radius, tube * 2, tubularSegs);
}

/** 建立從 p1 到 p2 的細圓柱段（相容假 three.js，可用來拼垂弧繩與斜撐） */
export function strutMesh(p1, p2, radius, material, radialSegs = 8, shadow = true) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dz = p2.z - p1.z;
  const len = Math.hypot(dx, dy, dz) || 0.001;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegs), material);
  m.position.set((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, (p1.z + p2.z) / 2);
  // 讓圓柱原本的 +y 軸轉到 (dx, dy, dz)
  const horiz = Math.hypot(dx, dz);
  m.rotation.order = 'YXZ';
  m.rotation.y = Math.atan2(dx, dz);
  m.rotation.x = Math.atan2(horiz, dy);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 兩點之間的垂弧繩索＋可愛小三角彩旗 */
export function makeBuntingGarland(p1, p2, { sag = 0.28, count = 6, colors = ['#ff7fa8', '#ffd166', '#7ad3f0', '#ffffff'], cordColor = '#e6d3ad', flagW = 0.14, flagH = 0.18, cordRadius = 0.014 } = {}) {
  const g = new THREE.Group();
  const segs = Math.max(6, count * 2);
  const cordMat = smoothMat(cordColor, { roughness: 0.85 });
  const pt = (k) => ({
    x: p1.x + (p2.x - p1.x) * k,
    y: p1.y + (p2.y - p1.y) * k - 4 * sag * k * (1 - k),
    z: p1.z + (p2.z - p1.z) * k,
  });
  let prev = pt(0);
  for (let i = 1; i <= segs; i++) {
    const cur = pt(i / segs);
    g.add(strutMesh(prev, cur, cordRadius, cordMat, 6, false));
    prev = cur;
  }
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;
  const yaw = Math.atan2(dx, dz) + Math.PI / 2;
  const triGeo = new THREE.ConeGeometry(flagW * 0.62, flagH, 3);
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    const pos = pt(k);
    const col = colors[i % colors.length];
    const flag = new THREE.Mesh(triGeo, smoothMat(col, { roughness: 0.55 }));
    flag.position.set(pos.x, pos.y - flagH * 0.52, pos.z);
    flag.rotation.set(Math.PI, yaw, 0);
    flag.scale.set(1, 1, 0.28);
    flag.castShadow = false;
    g.add(flag);
  }
  return g;
}

function mesh(geo, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 燕尾旗（旗面群組命名為 'flag'、軸心在旗桿上，讓 main.js 隨風飄動） */
function makeSwallowtailFlag(color, trimColor, height, poleH = 0.92) {
  const g = new THREE.Group();
  const poleMat = smoothMat('#8e6e52', { roughness: 0.65 });
  const goldMat = smoothMat('#f6c94c', { roughness: 0.3, metalness: 0.38 });
  g.add(mesh(new THREE.CylinderGeometry(0.032, 0.042, poleH, 10), poleMat, { y: height + poleH / 2 }));
  g.add(mesh(new THREE.SphereGeometry(0.068, 12, 10), goldMat, { y: height + poleH + 0.03 }));

  const cloth = new THREE.Group();
  cloth.name = 'flag';
  cloth.position.set(0, height + poleH - 0.19, 0);

  const mainM = smoothMat(color, { roughness: 0.58 });
  const trimM = smoothMat(trimColor || '#fff5d6', { roughness: 0.5 });
  // 旗根主體＋上下兩條往尾端收尖形成燕尾缺口
  cloth.add(mesh(new THREE.BoxGeometry(0.42, 0.28, 0.032), mainM, { x: 0.21 }));
  cloth.add(mesh(new THREE.BoxGeometry(0.06, 0.3, 0.04), trimM, { x: 0.04 }));
  cloth.add(mesh(new THREE.BoxGeometry(0.28, 0.115, 0.03), mainM, { x: 0.52, y: 0.075, rz: 0.14 }));
  cloth.add(mesh(new THREE.BoxGeometry(0.28, 0.115, 0.03), mainM, { x: 0.52, y: -0.075, rz: -0.14 }));
  cloth.add(mesh(new THREE.ConeGeometry(0.062, 0.16, 4), mainM, { x: 0.68, y: 0.095, rz: -Math.PI / 2 + 0.14, sz: 0.45 }));
  cloth.add(mesh(new THREE.ConeGeometry(0.062, 0.16, 4), mainM, { x: 0.68, y: -0.095, rz: -Math.PI / 2 - 0.14, sz: 0.45 }));
  g.add(cloth);
  return g;
}

/** 暖光十字拱窗（測驗塔／學習屋共用） */
function makeArchedWindow({ w = 0.34, h = 0.48, frameCol = '#b8a694', woodCol = '#7a5438', glassCol = '#ffe89c', glowCol = '#ffca55' } = {}) {
  const g = new THREE.Group();
  const frameM = smoothMat(frameCol, { roughness: 0.8 });
  const mullionM = smoothMat(woodCol, { roughness: 0.72 });
  const glassM = smoothMat(glassCol, { roughness: 0.25, emissive: glowCol, emissiveIntensity: 0.5 });

  const rectH = h * 0.62;
  const r = w * 0.5;
  // 外石框＋半圓拱頭＋窗台
  g.add(mesh(new THREE.BoxGeometry(w + 0.1, rectH + 0.06, 0.08), frameM, { y: -r * 0.3 }));
  g.add(mesh(new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.08, 16), frameM, { y: rectH * 0.5 - r * 0.3, rx: Math.PI / 2 }));
  g.add(mesh(new THREE.BoxGeometry(w + 0.16, 0.07, 0.13), frameM, { y: -rectH * 0.5 - r * 0.3 - 0.03, z: 0.02 }));

  // 暖光玻璃
  g.add(mesh(new THREE.BoxGeometry(w, rectH, 0.05), glassM, { y: -r * 0.3, z: 0.028, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(r, r, 0.05, 16), glassM, { y: rectH * 0.5 - r * 0.3, z: 0.028, rx: Math.PI / 2, shadow: false }));

  // 十字窗櫺
  g.add(mesh(new THREE.BoxGeometry(0.034, rectH + r, 0.065), mullionM, { y: 0.01, z: 0.038, shadow: false }));
  g.add(mesh(new THREE.BoxGeometry(w + 0.01, 0.034, 0.065), mullionM, { y: 0.02, z: 0.038, shadow: false }));
  return g;
}

/** 馬戲團帳篷的直條紋程式貼圖（u 繞圓周一圈，畫出 12 條柔和直條紋與布料摺影） */
function makeTentStripeTexture(mainCol, wallCol) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = 'tent|' + mainCol + '|' + wallCol;
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;
  const stripes = 12;
  const sw = cv.width / stripes;
  for (let i = 0; i < stripes; i++) {
    const base = i % 2 === 0 ? mainCol : wallCol;
    const edge = shadeHex(base, 0.91);
    const hi = mixHex(base, '#ffffff', 0.12);
    const grad = ctx.createLinearGradient(i * sw, 0, (i + 1) * sw, 0);
    grad.addColorStop(0, edge);
    grad.addColorStop(0.25, base);
    grad.addColorStop(0.5, hi);
    grad.addColorStop(0.75, base);
    grad.addColorStop(1, edge);
    ctx.fillStyle = grad;
    ctx.fillRect(i * sw, 0, sw + 0.5, cv.height);
  }
  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** 測驗塔：石砌底座石階、拱門金環、暖光十字拱窗、雉堞陽台、微凹弧頂與燕尾旗 */
export function makeTower(c) {
  const g = new THREE.Group();
  const stoneM = smoothMat(c.rock, { roughness: 0.86 });
  const stoneLight = smoothMat(mixHex(c.rock, '#ffffff', 0.2), { roughness: 0.82 });
  const stoneDark = smoothMat(shadeHex(c.rock, 0.84), { roughness: 0.88 });
  const wallM = smoothMat(c.wall, { roughness: 0.78 });
  const roofM = smoothMat(c.main, { roughness: 0.55 });
  const trimM = smoothMat(c.soft, { roughness: 0.65 });
  const woodM = smoothMat(shadeHex(c.wood, 0.86), { roughness: 0.74 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.28, metalness: 0.42 });

  // 1. 石砌底座（由下往上排的平滑錐形台座＋底座石塊＋門口兩階石階）
  g.add(mesh(latheGeo([
    [1.10, 0.0],
    [1.07, 0.24],
    [0.99, 0.46],
    [0.93, 0.56],
    [0.86, 0.58],
  ], 24), stoneM));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.cos(a) > 0.88) continue; // 門口位置留給石階
    g.add(mesh(new THREE.BoxGeometry(0.32, 0.22, 0.16), i % 2 ? stoneLight : stoneDark, {
      x: Math.sin(a) * 1.01, y: 0.12, z: Math.cos(a) * 1.01, ry: a,
    }));
  }
  // 門口石階（朝 +z，留在半徑 1.15 內）
  g.add(mesh(new THREE.BoxGeometry(0.76, 0.14, 0.26), stoneLight, { y: 0.07, z: 1.06 }));
  g.add(mesh(new THREE.BoxGeometry(0.68, 0.28, 0.22), stoneM, { y: 0.14, z: 0.94 }));

  // 2. 平滑塔身＋石砌腰線帶
  g.add(mesh(latheGeo([
    [0.91, 0.54],
    [0.86, 1.85],
    [0.81, 3.25],
  ], 24), wallM));
  g.add(mesh(torusGeo(0.885, 0.042, 8, 24), stoneLight, { y: 1.78, rx: Math.PI / 2 }));
  g.add(mesh(torusGeo(0.835, 0.038, 8, 24), stoneLight, { y: 3.16, rx: Math.PI / 2 }));

  // 3. 圓拱木門＋石砌門框＋金環門把（面向 +z）
  const doorG = new THREE.Group();
  doorG.position.set(0, 0.28, 0.88);
  doorG.add(mesh(new THREE.BoxGeometry(0.64, 0.62, 0.14), stoneLight, { y: 0.31 }));
  doorG.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 18), stoneLight, { y: 0.62, rx: Math.PI / 2 }));
  doorG.add(mesh(new THREE.BoxGeometry(0.48, 0.58, 0.1), woodM, { y: 0.29, z: 0.045 }));
  doorG.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 18), woodM, { y: 0.58, z: 0.045, rx: Math.PI / 2 }));
  // 木板縫與金屬門環
  for (const dx of [-0.11, 0.11]) {
    doorG.add(mesh(new THREE.BoxGeometry(0.018, 0.72, 0.03), smoothMat(shadeHex(c.wood, 0.62)), { x: dx, y: 0.38, z: 0.095, shadow: false }));
  }
  doorG.add(mesh(new THREE.SphereGeometry(0.036, 10, 8), goldM, { x: 0.14, y: 0.44, z: 0.115 }));
  doorG.add(mesh(torusGeo(0.055, 0.014, 8, 16), goldM, { x: 0.14, y: 0.39, z: 0.125 }));
  g.add(doorG);

  // 4. 暖光十字拱窗（4 扇分佈在高層與中層）
  const winAngles = [0, Math.PI * 0.55, Math.PI * 1.1, Math.PI * 1.55];
  winAngles.forEach((a, idx) => {
    const wy = idx % 2 === 0 ? 2.52 : 2.15;
    const rad = 0.84 - (wy - 1.85) * 0.032;
    const win = makeArchedWindow({ frameCol: mixHex(c.rock, '#ffffff', 0.15), woodCol: shadeHex(c.wood, 0.68) });
    win.position.set(Math.sin(a) * rad, wy, Math.cos(a) * rad);
    win.rotation.y = a;
    g.add(win);
  });

  // 5. 雉堞陽台（外擴托座＋8 顆圓邊石砌雉堞）
  g.add(mesh(latheGeo([
    [0.80, 3.20],
    [0.93, 3.36],
    [1.06, 3.50],
    [1.06, 3.68],
    [0.80, 3.68],
  ], 24), stoneLight));
  g.add(mesh(torusGeo(1.04, 0.04, 8, 24), trimM, { y: 3.52, rx: Math.PI / 2 }));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const merlon = mesh(new THREE.BoxGeometry(0.32, 0.26, 0.18), stoneLight, {
      x: Math.sin(a) * 0.96, y: 3.80, z: Math.cos(a) * 0.96, ry: a,
    });
    g.add(merlon);
    g.add(mesh(new THREE.BoxGeometry(0.35, 0.055, 0.21), stoneM, {
      x: Math.sin(a) * 0.96, y: 3.94, z: Math.cos(a) * 0.96, ry: a,
    }));
  }

  // 6. 微凹童話弧頂（由下往上排確保實心）＋簷邊白金飾環＋燕尾旗
  g.add(mesh(latheGeo([
    [1.20, 3.74],
    [1.02, 4.02],
    [0.74, 4.44],
    [0.44, 4.92],
    [0.19, 5.40],
    [0.002, 5.82],
  ], 26), roofM));
  g.add(mesh(torusGeo(1.18, 0.045, 8, 26), trimM, { y: 3.76, rx: Math.PI / 2 }));
  g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10), goldM, { y: 5.80 }));
  g.add(makeSwallowtailFlag(c.main, c.soft, 5.80, 0.82));

  return g;
}

/** 學習屋：石磚腰線與半木構樑、白邊瓦頂與冒煙紅磚煙囪、雨遮小壁燈、窗台花箱 */
export function makeHouse(c) {
  const g = new THREE.Group();
  const wallM = smoothMat(c.wall, { roughness: 0.8 });
  const stoneM = smoothMat(c.rock, { roughness: 0.86 });
  const stoneLight = smoothMat(mixHex(c.rock, '#ffffff', 0.18), { roughness: 0.82 });
  const timberM = smoothMat(shadeHex(c.wood, 0.72), { roughness: 0.75 });
  const woodM = smoothMat(c.wood, { roughness: 0.72 });
  const roofM = smoothMat(c.main, { roughness: 0.56 });
  const roofShade = smoothMat(shadeHex(c.main, 0.88), { roughness: 0.62 });
  const whiteM = smoothMat('#fffdf8', { roughness: 0.62 });
  const brickM = smoothMat('#c96152', { roughness: 0.82 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.28, metalness: 0.4 });
  const glowM = smoothMat('#ffe99d', { roughness: 0.22, emissive: '#ffca50', emissiveIntensity: 0.6 });
  const leafM = smoothMat(c.grassDark || '#6ab855', { roughness: 0.75 });

  // 1. 底座石磚腰線＋上半暖白牆身
  const W = 2.08;
  const D = 1.68;
  g.add(mesh(new THREE.BoxGeometry(W + 0.08, 0.52, D + 0.08), stoneM, { y: 0.26 }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.12, 0.08, D + 0.12), stoneLight, { y: 0.54 }));
  g.add(mesh(new THREE.BoxGeometry(W, 1.06, D), wallM, { y: 1.06 }));
  // 四角石磚轉角點綴
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), stoneLight, { x: sx * (W / 2 + 0.02), y: 0.18, z: sz * (D / 2 + 0.02) }));
      g.add(mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), stoneLight, { x: sx * (W / 2 + 0.02), y: 0.38, z: sz * (D / 2 + 0.02) }));
    }
  }

  // 2. 半木構樑（四角立柱、腰樑、簷樑、斜木撐）
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.11, 1.08, 0.11), timberM, { x: sx * (W / 2 + 0.005), y: 1.08, z: sz * (D / 2 + 0.005) }));
    }
  }
  for (const sz of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(W + 0.08, 0.09, 0.08), timberM, { y: 0.60, z: sz * (D / 2 + 0.01) }));
    g.add(mesh(new THREE.BoxGeometry(W + 0.08, 0.09, 0.08), timberM, { y: 1.54, z: sz * (D / 2 + 0.01) }));
  }
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.08, 0.09, D + 0.08), timberM, { x: sx * (W / 2 + 0.01), y: 0.60 }));
    g.add(mesh(new THREE.BoxGeometry(0.08, 0.09, D + 0.08), timberM, { x: sx * (W / 2 + 0.01), y: 1.54 }));
    // 側面中央立樑＋斜撐
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.96, 0.08), timberM, { x: sx * (W / 2 + 0.01), y: 1.08 }));
    g.add(strutMesh(
      { x: sx * (W / 2 + 0.01), y: 0.62, z: -0.02 },
      { x: sx * (W / 2 + 0.01), y: 1.50, z: -0.74 },
      0.036, timberM, 6, false
    ));
    g.add(strutMesh(
      { x: sx * (W / 2 + 0.01), y: 0.62, z: 0.02 },
      { x: sx * (W / 2 + 0.01), y: 1.50, z: 0.74 },
      0.036, timberM, 6, false
    ));
  }

  // 3. 人字形雙坡白邊瓦頂（屋脊沿 x 軸，前後兩坡朝 ±z，兩側三角形山牆）
  const roofH = 1.02;
  const eaveY = 1.52;
  const ridgeY = eaveY + roofH;
  const halfSpan = D / 2 + 0.28; // 1.12
  const slopeLen = Math.hypot(halfSpan, roofH);
  const slopeAng = Math.atan2(roofH, halfSpan);
  const roofW = W + 0.44;

  // 兩側山牆（用等腰三角錐壓扁貼合 ±x 端面）
  for (const sx of [-1, 1]) {
    // 用兩片梯形疊出乾淨的三角山牆，相容 fake-three
    for (let s = 0; s < 5; s++) {
      const k = s / 5;
      const wStrip = D * (1 - k * 0.88);
      g.add(mesh(new THREE.BoxGeometry(0.08, roofH / 5 + 0.04, wStrip), wallM, {
        x: sx * (W / 2 - 0.02), y: eaveY + roofH * (k + 0.1),
      }));
    }
    // 山牆中央木樑
    g.add(mesh(new THREE.BoxGeometry(0.09, roofH * 0.82, 0.08), timberM, { x: sx * (W / 2 + 0.01), y: eaveY + roofH * 0.42 }));
  }

  // 前後雙坡屋頂＋瓦層橫紋＋白邊收邊
  for (const sz of [-1, 1]) {
    const slope = new THREE.Group();
    slope.position.set(0, eaveY + roofH / 2, sz * (halfSpan / 2));
    slope.rotation.x = sz * slopeAng;
    slope.add(mesh(new THREE.BoxGeometry(roofW, 0.11, slopeLen + 0.08), roofM));
    // 瓦片層疊條紋
    for (let r = -1; r <= 1; r++) {
      slope.add(mesh(new THREE.BoxGeometry(roofW - 0.06, 0.04, 0.12), roofShade, { y: 0.06, z: r * 0.34, shadow: false }));
    }
    // 簷口白邊
    slope.add(mesh(new THREE.BoxGeometry(roofW + 0.04, 0.13, 0.09), whiteM, { y: 0.01, z: sz * (slopeLen / 2 + 0.02) }));
    // 左右白邊山牆封簷板
    for (const sx of [-1, 1]) {
      slope.add(mesh(new THREE.BoxGeometry(0.09, 0.14, slopeLen + 0.12), whiteM, { x: sx * (roofW / 2 + 0.01), y: 0.01 }));
    }
    g.add(slope);
  }
  // 白色屋脊蓋條
  g.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, roofW + 0.1, 12), whiteM, { y: ridgeY + 0.03, rz: Math.PI / 2 }));

  // 4. 冒煙紅磚煙囪（右側後方屋坡）
  const chX = 0.62;
  const chZ = -0.36;
  g.add(mesh(new THREE.BoxGeometry(0.36, 0.88, 0.36), brickM, { x: chX, y: 2.34, z: chZ }));
  g.add(mesh(new THREE.BoxGeometry(0.44, 0.1, 0.44), stoneLight, { x: chX, y: 2.79, z: chZ }));
  g.add(mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), smoothMat('#4a3a3a'), { x: chX, y: 2.86, z: chZ }));
  // 飄逸小煙團（name = 'smoke' 讓 main.js 輕輕上下飄動）
  const smokeG = new THREE.Group();
  smokeG.name = 'smoke';
  smokeG.position.set(chX, 2.94, chZ);
  const smokeM = smoothMat('#ffffff', { roughness: 0.9, transparent: true, opacity: 0.78 });
  const puffs = [
    { x: 0.02, y: 0.08, z: -0.02, r: 0.11 },
    { x: 0.09, y: 0.28, z: -0.05, r: 0.15 },
    { x: 0.19, y: 0.52, z: -0.08, r: 0.19 },
    { x: 0.31, y: 0.78, z: -0.10, r: 0.15 },
  ];
  for (const p of puffs) {
    smokeG.add(mesh(new THREE.SphereGeometry(p.r, 10, 8), smokeM, { x: p.x, y: p.y, z: p.z, shadow: false }));
  }
  g.add(smokeG);

  // 5. 木門＋石階＋雨遮＋暖黃小壁燈（面向 +z）
  const fz = D / 2;
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.24), stoneLight, { y: 0.05, z: fz + 0.14 }));
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.94, 0.09), timberM, { y: 0.48, z: fz + 0.02 }));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.86, 0.07), woodM, { y: 0.45, z: fz + 0.05 }));
  g.add(mesh(new THREE.SphereGeometry(0.036, 10, 8), goldM, { x: 0.16, y: 0.46, z: fz + 0.10 }));
  // 門上小玻璃窗
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.2, 0.04), glowM, { y: 0.72, z: fz + 0.08, shadow: false }));
  // 可愛門廊雨遮＋斜撐
  const awning = mesh(new THREE.BoxGeometry(0.84, 0.07, 0.42), roofM, { y: 1.07, z: fz + 0.20, rx: 0.34 });
  g.add(awning);
  g.add(mesh(new THREE.BoxGeometry(0.86, 0.06, 0.06), whiteM, { y: 1.0, z: fz + 0.39 }));
  for (const sx of [-0.32, 0.32]) {
    g.add(strutMesh({ x: sx, y: 0.84, z: fz + 0.04 }, { x: sx, y: 1.04, z: fz + 0.32 }, 0.025, timberM, 6, false));
  }
  // 門旁暖黃小壁燈
  const lx = 0.42;
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), timberM, { x: lx, y: 0.95, z: fz + 0.09, shadow: false }));
  g.add(mesh(new THREE.ConeGeometry(0.08, 0.07, 8), smoothMat('#5d4b40'), { x: lx, y: 0.93, z: fz + 0.16, shadow: false }));
  g.add(mesh(new THREE.SphereGeometry(0.062, 10, 8), glowM, { x: lx, y: 0.86, z: fz + 0.16, shadow: false }));

  // 6. 前面兩扇暖光窗＋窗台花箱（綻放小花）
  const flowerCols = [c.main, '#ffd859', '#ffffff', c.soft];
  for (const sx of [-0.66, 0.66]) {
    g.add(mesh(new THREE.BoxGeometry(0.46, 0.42, 0.07), whiteM, { x: sx, y: 1.06, z: fz + 0.025 }));
    g.add(mesh(new THREE.BoxGeometry(0.38, 0.34, 0.05), glowM, { x: sx, y: 1.06, z: fz + 0.048, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.028, 0.36, 0.065), whiteM, { x: sx, y: 1.06, z: fz + 0.055, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.4, 0.028, 0.065), whiteM, { x: sx, y: 1.06, z: fz + 0.055, shadow: false }));
    // 木花箱
    g.add(mesh(new THREE.BoxGeometry(0.50, 0.13, 0.17), woodM, { x: sx, y: 0.78, z: fz + 0.10 }));
    for (let i = -2; i <= 2; i++) {
      g.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), leafM, { x: sx + i * 0.09, y: 0.86, z: fz + 0.11, shadow: false }));
      if (i % 2 === 0 || i === -1) {
        g.add(mesh(new THREE.SphereGeometry(0.042, 8, 6), smoothMat(flowerCols[(i + 4) % flowerCols.length]), {
          x: sx + i * 0.095, y: 0.91, z: fz + 0.13, shadow: false,
        }));
      }
    }
  }
  // 兩側各補一扇暖光小窗
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.38, 0.42), whiteM, { x: sx * (W / 2 + 0.025), y: 1.06, z: 0 }));
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.30, 0.34), glowM, { x: sx * (W / 2 + 0.045), y: 1.06, z: 0, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.32, 0.026), whiteM, { x: sx * (W / 2 + 0.052), y: 1.06, z: 0, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.026, 0.36), whiteM, { x: sx * (W / 2 + 0.052), y: 1.06, z: 0, shadow: false }));
  }

  return g;
}

/** 遊戲帳篷：直條紋微凹馬戲團傘頂、波浪流蘇金球邊、雙片掀簾門廊、門口三角彩旗 */
export function makeTent(c) {
  const g = new THREE.Group();
  const stripeTex = makeTentStripeTexture(c.main, c.wall);
  const stripedMat = stripeTex
    ? smoothMat('#ffffff', { map: stripeTex, roughness: 0.62 })
    : smoothMat(c.main, { roughness: 0.62 });
  const mainM = smoothMat(c.main, { roughness: 0.6 });
  const softM = smoothMat(c.soft, { roughness: 0.62 });
  const deepM = smoothMat(shadeHex(c.deep, 0.55), { roughness: 0.9 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.28, metalness: 0.42 });
  const poleM = smoothMat('#fff3dc', { roughness: 0.55 });

  // 1. 圓形直條紋帳篷壁（由下往上排的圓柱壁）
  g.add(mesh(latheGeo([
    [1.34, 0.0],
    [1.32, 0.55],
    [1.30, 1.08],
  ], 24), stripedMat));
  // 底部草邊壓條
  g.add(mesh(torusGeo(1.33, 0.04, 8, 24), softM, { y: 0.04, rx: Math.PI / 2 }));

  // 2. 直條紋微凹馬戲團傘頂（由下往上排確保外層實心！）
  g.add(mesh(latheGeo([
    [1.48, 1.06],
    [1.20, 1.32],
    [0.84, 1.66],
    [0.48, 2.02],
    [0.18, 2.34],
    [0.002, 2.54],
  ], 24), stripedMat));

  // 3. 波浪流蘇金球邊（16 片圓潤波浪垂片＋金色小流蘇球）
  const scallops = 16;
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * Math.PI * 2;
    const scM = i % 2 === 0 ? mainM : softM;
    const sx = Math.sin(a) * 1.44;
    const sz = Math.cos(a) * 1.44;
    g.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), scM, {
      x: sx, y: 1.02, z: sz, sx: 1.15, sy: 0.9, sz: 0.55, ry: a,
    }));
    g.add(mesh(new THREE.SphereGeometry(0.048, 8, 6), goldM, {
      x: Math.sin(a) * 1.47, y: 0.84, z: Math.cos(a) * 1.47, shadow: false,
    }));
  }

  // 4. 頂部金球＋小燕尾旗
  g.add(mesh(new THREE.SphereGeometry(0.14, 12, 10), goldM, { y: 2.56 }));
  g.add(makeSwallowtailFlag(c.soft, c.main, 2.58, 0.72));

  // 5. 雙片掀簾門廊（面向 +z，深色帳篷內影＋左右兩片掀開的布簾＋金繩束帶＋迎賓地墊）
  g.add(mesh(new THREE.BoxGeometry(0.84, 0.88, 0.14), deepM, { y: 0.44, z: 1.24, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), deepM, { y: 0.88, z: 1.24, rx: Math.PI / 2, shadow: false }));
  // 迎賓地墊
  g.add(mesh(new THREE.CylinderGeometry(0.55, 0.58, 0.04, 18), softM, { y: 0.02, z: 1.38, sx: 1.15, sz: 0.65, shadow: false }));
  // 左右掀簾（上端在門頂中央、下端往兩旁拉開並繫上金色束帶）
  for (const s of [-1, 1]) {
    g.add(mesh(capsuleGeo(0.11, 0.68, 6, 10), mainM, {
      x: s * 0.34, y: 0.74, z: 1.32, rz: s * 0.42, sx: 1.05, sz: 0.62,
    }));
    g.add(mesh(capsuleGeo(0.10, 0.44, 6, 10), mainM, {
      x: s * 0.52, y: 0.25, z: 1.30, rz: -s * 0.12, sx: 1.0, sz: 0.62,
    }));
    // 金色束帶
    g.add(mesh(torusGeo(0.11, 0.024, 8, 14), goldM, {
      x: s * 0.49, y: 0.48, z: 1.32, rx: Math.PI / 2, ry: s * 0.2,
    }));
  }

  // 6. 門口兩根裝飾旗桿＋三角彩旗
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.036, 0.044, 1.32, 10), poleM, { x: s * 0.82, y: 0.66, z: 1.12 }));
    g.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), goldM, { x: s * 0.82, y: 1.34, z: 1.12 }));
  }
  g.add(makeBuntingGarland(
    { x: -0.82, y: 1.26, z: 1.12 },
    { x: 0.82, y: 1.26, z: 1.12 },
    { sag: 0.18, count: 6, colors: [c.main, '#ffd166', c.soft, '#7ad3f0', '#ffffff'], flagW: 0.15, flagH: 0.18 }
  ));

  return g;
}

/** 建造中：木頭告示牌＋小木箱＋三角錐 */
export function makeConstruction(c, labelText) {
  const g = new THREE.Group();
  const woodM = smoothMat(c.wood, { roughness: 0.76 });
  g.add(mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.82, 10), woodM, { x: -0.9, y: 0.91 }));
  g.add(mesh(new THREE.CylinderGeometry(0.085, 0.095, 1.82, 10), woodM, { x: 0.9, y: 0.91 }));
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.9),
    new THREE.MeshBasicMaterial({ map: textTexture(labelText, { bg: c.construction, fg: c.label, w: 512, h: 210, size: 104 }) })
  );
  board.position.set(0, 1.45, 0.09);
  g.add(board);
  g.add(mesh(new THREE.BoxGeometry(2.32, 1.02, 0.13), woodM, { y: 1.45, z: 0 }));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), woodM, { x: 1.8, y: 0.35, z: 0.8, ry: 0.4 }));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), smoothMat(c.construction), { x: 1.6, y: 0.95, z: 0.7, ry: 0.9 }));
  g.add(mesh(new THREE.ConeGeometry(0.28, 0.7, 14), smoothMat('#ff9a5a', { roughness: 0.55 }), { x: -1.7, y: 0.35, z: 1 }));
  g.add(mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.12, 14), smoothMat('#ffffff'), { x: -1.7, y: 0.36, z: 1 }));
  return g;
}

/** 樹：平滑微彎樹根樹幹＋多層深淺綠蓬鬆樹冠＋可愛果實 */
export function makeTree(c, scale = 1) {
  const g = new THREE.Group();
  const barkM = smoothMat(shadeHex(c.wood, 0.82), { roughness: 0.86 });
  const barkDark = smoothMat(shadeHex(c.wood, 0.68), { roughness: 0.9 });
  const deepLeaf = smoothMat(shadeHex(c.grassDark, 0.86), { roughness: 0.78 });
  const midLeaf = smoothMat(c.grassDark, { roughness: 0.75 });
  const softLeaf = smoothMat(mixHex(c.grassDark, c.grass, 0.55), { roughness: 0.72 });
  const brightLeaf = smoothMat(mixHex(c.grass, '#ecffaa', 0.22), { roughness: 0.68 });
  const fruitM = smoothMat('#ff7578', { roughness: 0.28, metalness: 0.06 });
  const fruitAlt = smoothMat('#ffb85c', { roughness: 0.28, metalness: 0.06 });

  // 1. 紮根草地的平滑樹根（4 條微彎根腳）
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    g.add(mesh(capsuleGeo(0.065, 0.24, 5, 8), barkDark, {
      x: Math.sin(a) * 0.17, y: 0.06, z: Math.cos(a) * 0.17,
      rx: Math.cos(a) * 0.92, rz: -Math.sin(a) * 0.92,
    }));
  }

  // 2. 平滑微彎樹幹（下半略傾斜＋上半回正＋兩根細枝伸進樹冠）
  const trunk = new THREE.Group();
  trunk.rotation.z = 0.065;
  trunk.add(mesh(latheGeo([
    [0.24, 0.0],
    [0.18, 0.22],
    [0.145, 0.56],
    [0.12, 0.96],
  ], 14), barkM));
  trunk.add(strutMesh({ x: 0, y: 0.72, z: 0 }, { x: 0.24, y: 1.06, z: 0.1 }, 0.052, barkM, 8));
  trunk.add(strutMesh({ x: 0, y: 0.78, z: 0 }, { x: -0.22, y: 1.10, z: -0.08 }, 0.048, barkM, 8));
  g.add(trunk);

  // 3. 多層深淺綠蓬鬆樹冠（8 顆平滑球體疊出豐盈繪本感）
  const puffs = [
    { x: -0.34, y: 1.12, z: 0.16, r: 0.44, m: deepLeaf },
    { x: 0.36,  y: 1.14, z: -0.14, r: 0.42, m: deepLeaf },
    { x: 0.04,  y: 1.16, z: -0.32, r: 0.43, m: midLeaf },
    { x: -0.06, y: 1.18, z: 0.32, r: 0.45, m: midLeaf },
    { x: 0.0,   y: 1.38, z: 0.0,  r: 0.54, m: softLeaf },
    { x: -0.26, y: 1.48, z: -0.12, r: 0.36, m: softLeaf },
    { x: 0.28,  y: 1.50, z: 0.16, r: 0.38, m: brightLeaf },
    { x: 0.02,  y: 1.72, z: 0.04, r: 0.34, m: brightLeaf },
  ];
  for (const p of puffs) {
    g.add(mesh(new THREE.SphereGeometry(p.r, 14, 10), p.m, { x: p.x, y: p.y, z: p.z, sy: 0.92 }));
  }

  // 4. 可愛小果實（5 顆微亮蘋果／小果實點綴在樹冠外緣）
  const fruits = [
    { x: 0.48,  y: 1.34, z: 0.32, alt: false },
    { x: -0.44, y: 1.24, z: 0.42, alt: true },
    { x: 0.18,  y: 1.62, z: 0.42, alt: false },
    { x: -0.38, y: 1.42, z: -0.34, alt: false },
    { x: 0.42,  y: 1.26, z: -0.36, alt: true },
  ];
  for (const f of fruits) {
    g.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), f.alt ? fruitAlt : fruitM, { x: f.x, y: f.y, z: f.z, shadow: false }));
  }

  g.scale.setScalar(scale);
  return g;
}

/** 粉紅水晶簇（2026-12-01 升級，拿鏟子可撿）：半光澤六角粉紅水晶＋溫潤石座 */
export function makePinkStone(c = {}, scale = 1) {
  const g = new THREE.Group();
  const baseCol = c.stone || '#f48fb1';
  const lightCol = c.stoneLight || '#fbc2d6';
  const deepCol = shadeHex(baseCol, 0.8);

  const rockM = smoothMat('#b7a79c', { roughness: 0.88 });
  const cryMain = smoothMat(baseCol, { roughness: 0.22, metalness: 0.12, emissive: '#ff8cb6', emissiveIntensity: 0.14 });
  const cryLight = smoothMat(lightCol, { roughness: 0.18, metalness: 0.14, emissive: '#ffc2d9', emissiveIntensity: 0.16 });
  const cryDeep = smoothMat(deepCol, { roughness: 0.25, metalness: 0.12, emissive: '#e86898', emissiveIntensity: 0.12 });

  // 溫潤圓石小底座
  g.add(mesh(new THREE.SphereGeometry(0.36, 12, 8), rockM, { y: 0.08, sx: 1.15, sy: 0.42, sz: 1.05 }));

  // 6 根由下往上排的六角水晶柱（主晶＋側晶高低錯落）
  const shards = [
    { r: 0.15, h: 0.68, x: 0.0,   z: 0.0,   rx: 0.06,  rz: -0.05, m: cryMain },
    { r: 0.12, h: 0.52, x: 0.18,  z: 0.08,  rx: 0.16,  rz: -0.34, m: cryLight },
    { r: 0.11, h: 0.48, x: -0.17, z: 0.10,  rx: 0.22,  rz: 0.32,  m: cryDeep },
    { r: 0.10, h: 0.44, x: 0.06,  z: -0.18, rx: -0.30, rz: -0.12, m: cryLight },
    { r: 0.09, h: 0.36, x: -0.14, z: -0.14, rx: -0.28, rz: 0.28,  m: cryMain },
    { r: 0.075, h: 0.28, x: 0.22, z: -0.10, rx: -0.22, rz: -0.46, m: cryLight },
  ];
  for (const s of shards) {
    const geo = latheGeo([
      [s.r * 1.12, 0.0],
      [s.r * 0.96, s.h * 0.68],
      [0.002, s.h],
    ], 6);
    g.add(mesh(geo, s.m, { x: s.x, y: 0.05, z: s.z, rx: s.rx, rz: s.rz }));
  }

  g.scale.set(scale, scale * 0.92, scale);
  return g;
}

/** 樹樁（砍掉的樹留下來的，保留原比例與平滑樹根） */
export function makeStump(c = {}, scale = 1) {
  const g = new THREE.Group();
  const barkM = smoothMat(c.stump || '#9a6a3c', { roughness: 0.86 });
  const topM = smoothMat(c.stumpTop || '#d8b27e', { roughness: 0.75 });
  g.add(mesh(latheGeo([
    [0.24, 0.0],
    [0.19, 0.12],
    [0.17, 0.23],
  ], 12), barkM));
  g.add(mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.025, 12), topM, { y: 0.235 }));
  g.add(mesh(torusGeo(0.10, 0.008, 6, 14), barkM, { y: 0.248, rx: Math.PI / 2, shadow: false }));
  g.scale.setScalar(scale);
  return g;
}

/** 浮在島上方的名字牌 */
// screenWidth：名字牌在畫面上的寬度（畫面高度的幾分之幾），遠近都一樣大，不會擋住近的島
export function makeLabel(text, c, { sub = '', screenWidth = 0.15 } = {}) {
  const tex = textTexture(text, { fg: c.label, bg: 'rgba(255,255,255,0.92)', w: 512, h: sub ? 200 : 150, size: 84, sub, round: true, border: c.main });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, sizeAttenuation: false }));
  sprite.scale.set(screenWidth, screenWidth * (tex.image.height / tex.image.width), 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** 用 2D 畫布畫文字，變成貼圖 */
export function textTexture(text, { fg, bg, w, h, size, sub = '', round = false, border = '' }) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  if (round) {
    const r = h * 0.32;
    ctx.beginPath();
    ctx.roundRect(6, 6, w - 12, h - 12, r);
    ctx.fill();
    if (border) {
      ctx.lineWidth = 8;
      ctx.strokeStyle = border;
      ctx.stroke();
    }
  } else {
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${size}px "LXGW WenKai TC", "Noto Sans TC", sans-serif`;
  ctx.fillText(text, w / 2, sub ? h * 0.4 : h / 2 + 4, w - 40);
  if (sub) {
    ctx.font = `500 ${Math.round(size * 0.45)}px "Noto Sans TC", sans-serif`;
    ctx.globalAlpha = 0.8;
    ctx.fillText(sub, w / 2, h * 0.76, w - 40);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
