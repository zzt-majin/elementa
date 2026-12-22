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

/** 測驗塔（2026-12-03 重設計為小公主真實人體比例）：門高 2.48m 雙開石砌大拱門＋門旁暖光雙壁燈、三層挑高塔身、暖光大十字拱窗、雉堞陽台、微凹弧頂與燕尾旗 */
export function makeTower(c) {
  const g = new THREE.Group();
  const stoneM = smoothMat(c.rock, { roughness: 0.86 });
  const stoneLight = smoothMat(mixHex(c.rock, '#ffffff', 0.2), { roughness: 0.82 });
  const stoneDark = smoothMat(shadeHex(c.rock, 0.84), { roughness: 0.88 });
  const wallM = smoothMat(c.wall, { roughness: 0.78 });
  const roofM = smoothMat(c.main, { roughness: 0.55 });
  const trimM = smoothMat(c.soft, { roughness: 0.65 });
  const woodM = smoothMat(shadeHex(c.wood, 0.86), { roughness: 0.74 });
  const woodDark = smoothMat(shadeHex(c.wood, 0.58), { roughness: 0.78 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.28, metalness: 0.42 });
  const glowM = smoothMat('#ffe99d', { roughness: 0.2, emissive: '#ffca50', emissiveIntensity: 0.72 });

  // 1. 寬厚石砌底座＋環繞石塊＋門口兩階寬石階
  g.add(mesh(latheGeo([
    [1.62, 0.0],
    [1.57, 0.32],
    [1.48, 0.64],
    [1.40, 0.78],
    [1.32, 0.80],
  ], 28), stoneM));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.cos(a) > 0.78) continue; // 門口位置留給寬大石階
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.28, 0.2), i % 2 ? stoneLight : stoneDark, {
      x: Math.sin(a) * 1.50, y: 0.15, z: Math.cos(a) * 1.50, ry: a,
    }));
  }
  // 門口寬石階（朝 +z）
  g.add(mesh(new THREE.BoxGeometry(1.56, 0.14, 0.36), stoneLight, { y: 0.07, z: 1.62 }));
  g.add(mesh(new THREE.BoxGeometry(1.42, 0.28, 0.30), stoneM, { y: 0.14, z: 1.44 }));

  // 2. 三層挑高平滑塔身＋雙道石砌腰線帶
  g.add(mesh(latheGeo([
    [1.38, 0.76],
    [1.32, 2.95],
    [1.24, 5.05],
  ], 28), wallM));
  g.add(mesh(torusGeo(1.345, 0.055, 8, 28), stoneLight, { y: 2.92, rx: Math.PI / 2 }));
  g.add(mesh(torusGeo(1.265, 0.05, 8, 28), stoneLight, { y: 4.92, rx: Math.PI / 2 }));

  // 3. 莊嚴寬大雙開圓拱木門＋厚實石砌門框＋雙金環門把＋兩側暖光壁燈（門高 2.16 × 1.15 = 2.48m，寬 1.12 × 1.15 = 1.29m）
  const doorG = new THREE.Group();
  doorG.position.set(0, 0.28, 1.32);
  // 石砌外拱框
  doorG.add(mesh(new THREE.BoxGeometry(1.42, 1.62, 0.24), stoneLight, { y: 0.81 }));
  doorG.add(mesh(new THREE.CylinderGeometry(0.71, 0.71, 0.24, 22), stoneLight, { y: 1.62, rx: Math.PI / 2 }));
  // 雙開拱形實木門片
  doorG.add(mesh(new THREE.BoxGeometry(1.12, 1.56, 0.16), woodM, { y: 0.78, z: 0.075 }));
  doorG.add(mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 22), woodM, { y: 1.56, z: 0.075, rx: Math.PI / 2 }));
  // 中央門縫＋左右門板豎縫＋橫向鍛鐵飾帶
  doorG.add(mesh(new THREE.BoxGeometry(0.036, 2.08, 0.04), woodDark, { y: 1.04, z: 0.155, shadow: false }));
  for (const dx of [-0.28, 0.28]) {
    doorG.add(mesh(new THREE.BoxGeometry(0.022, 1.94, 0.03), woodDark, { x: dx, y: 0.98, z: 0.15, shadow: false }));
  }
  for (const hy of [0.46, 1.38]) {
    doorG.add(mesh(new THREE.BoxGeometry(1.06, 0.06, 0.035), woodDark, { y: hy, z: 0.152, shadow: false }));
  }
  // 雙開金色門環把
  for (const sx of [-0.16, 0.16]) {
    doorG.add(mesh(new THREE.SphereGeometry(0.052, 10, 8), goldM, { x: sx, y: 0.96, z: 0.175 }));
    doorG.add(mesh(torusGeo(0.082, 0.02, 8, 16), goldM, { x: sx, y: 0.89, z: 0.19 }));
  }
  // 門口兩側古典暖光小壁燈
  for (const sx of [-0.90, 0.90]) {
    doorG.add(mesh(new THREE.BoxGeometry(0.07, 0.07, 0.2), woodDark, { x: sx, y: 1.52, z: 0.02, shadow: false }));
    doorG.add(mesh(new THREE.ConeGeometry(0.11, 0.1, 8), woodDark, { x: sx, y: 1.62, z: 0.1, shadow: false }));
    doorG.add(mesh(new THREE.SphereGeometry(0.095, 10, 8), glowM, { x: sx, y: 1.50, z: 0.1, shadow: false }));
  }
  g.add(doorG);

  // 4. 二樓暖光大十字拱窗（4 扇分佈在高層與中層）
  const winAngles = [0, Math.PI * 0.52, Math.PI * 1.05, Math.PI * 1.52];
  winAngles.forEach((a, idx) => {
    const wy = idx % 2 === 0 ? 4.02 : 3.58;
    const rad = 1.29 - (wy - 2.95) * 0.036;
    const win = makeArchedWindow({
      w: 0.56,
      h: 0.82,
      frameCol: mixHex(c.rock, '#ffffff', 0.15),
      woodCol: shadeHex(c.wood, 0.68),
    });
    win.position.set(Math.sin(a) * rad, wy, Math.cos(a) * rad);
    win.rotation.y = a;
    g.add(win);
  });

  // 5. 雉堞陽台（外擴石砌托座＋10 顆圓邊石砌雉堞）
  g.add(mesh(latheGeo([
    [1.22, 4.96],
    [1.40, 5.18],
    [1.58, 5.38],
    [1.58, 5.62],
    [1.22, 5.62],
  ], 28), stoneLight));
  g.add(mesh(torusGeo(1.56, 0.055, 8, 28), trimM, { y: 5.40, rx: Math.PI / 2 }));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10;
    g.add(mesh(new THREE.BoxGeometry(0.38, 0.34, 0.22), stoneLight, {
      x: Math.sin(a) * 1.44, y: 5.78, z: Math.cos(a) * 1.44, ry: a,
    }));
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.07, 0.26), stoneM, {
      x: Math.sin(a) * 1.44, y: 5.96, z: Math.cos(a) * 1.44, ry: a,
    }));
  }

  // 6. 微凹童話高尖頂＋簷邊粉金飾環＋燕尾旗
  g.add(mesh(latheGeo([
    [1.76, 5.70],
    [1.48, 6.08],
    [1.06, 6.64],
    [0.62, 7.26],
    [0.26, 7.82],
    [0.002, 8.26],
  ], 28), roofM));
  g.add(mesh(torusGeo(1.74, 0.06, 8, 28), trimM, { y: 5.72, rx: Math.PI / 2 }));
  g.add(mesh(new THREE.SphereGeometry(0.15, 12, 10), goldM, { y: 8.26 }));
  g.add(makeSwallowtailFlag(c.main, c.soft, 8.26, 1.05));

  return g;
}

/** 學習屋（2026-12-03 重設計為小公主真實人體比例）：門高 2.46m 挑高歐風門廊大木門、一樓牆高 3.15m、正面閣樓小老虎窗、白邊瓦頂與冒煙紅磚煙囪 */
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
  const glowM = smoothMat('#ffe99d', { roughness: 0.22, emissive: '#ffca50', emissiveIntensity: 0.62 });
  const leafM = smoothMat(c.grassDark || '#6ab855', { roughness: 0.75 });

  // 1. 寬敞石磚腰線底座＋挑高暖白半木構牆身（W = 3.44 × 1.15 ≈ 3.96m，D = 2.68 × 1.15 ≈ 3.08m，牆高 2.74 × 1.15 ≈ 3.15m）
  const W = 3.44;
  const D = 2.68;
  const wallH = 2.74;
  g.add(mesh(new THREE.BoxGeometry(W + 0.12, 0.72, D + 0.12), stoneM, { y: 0.36 }));
  g.add(mesh(new THREE.BoxGeometry(W + 0.18, 0.10, D + 0.18), stoneLight, { y: 0.75 }));
  g.add(mesh(new THREE.BoxGeometry(W, wallH - 0.74, D), wallM, { y: 0.74 + (wallH - 0.74) / 2 }));
  // 四角石磚轉角點綴
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), stoneLight, { x: sx * (W / 2 + 0.03), y: 0.22, z: sz * (D / 2 + 0.03) }));
      g.add(mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), stoneLight, { x: sx * (W / 2 + 0.03), y: 0.52, z: sz * (D / 2 + 0.03) }));
    }
  }

  // 2. 歐風半木構樑（四角立柱、腰樑、簷樑、側面斜木撐）
  const upperH = wallH - 0.74;
  const upperMidY = 0.74 + upperH / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(mesh(new THREE.BoxGeometry(0.15, upperH + 0.04, 0.15), timberM, { x: sx * (W / 2 + 0.01), y: upperMidY, z: sz * (D / 2 + 0.01) }));
    }
  }
  for (const sz of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(W + 0.12, 0.12, 0.11), timberM, { y: 0.82, z: sz * (D / 2 + 0.02) }));
    g.add(mesh(new THREE.BoxGeometry(W + 0.12, 0.12, 0.11), timberM, { y: wallH - 0.02, z: sz * (D / 2 + 0.02) }));
  }
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.11, 0.12, D + 0.12), timberM, { x: sx * (W / 2 + 0.02), y: 0.82 }));
    g.add(mesh(new THREE.BoxGeometry(0.11, 0.12, D + 0.12), timberM, { x: sx * (W / 2 + 0.02), y: wallH - 0.02 }));
    g.add(mesh(new THREE.BoxGeometry(0.10, upperH - 0.1, 0.11), timberM, { x: sx * (W / 2 + 0.02), y: upperMidY }));
    g.add(strutMesh(
      { x: sx * (W / 2 + 0.02), y: 0.88, z: -0.04 },
      { x: sx * (W / 2 + 0.02), y: wallH - 0.08, z: -D / 2 + 0.14 },
      0.048, timberM, 6, false
    ));
    g.add(strutMesh(
      { x: sx * (W / 2 + 0.02), y: 0.88, z: 0.04 },
      { x: sx * (W / 2 + 0.02), y: wallH - 0.08, z: D / 2 - 0.14 },
      0.048, timberM, 6, false
    ));
  }

  // 3. 人字形雙坡白邊瓦頂（屋脊沿 x 軸，前後兩坡朝 ±z，兩側山牆）
  const roofH = 1.56;
  const eaveY = wallH - 0.04;
  const ridgeY = eaveY + roofH;
  const halfSpan = D / 2 + 0.36;
  const slopeLen = Math.hypot(halfSpan, roofH);
  const slopeAng = Math.atan2(roofH, halfSpan);
  const roofW = W + 0.56;

  for (const sx of [-1, 1]) {
    for (let s = 0; s < 6; s++) {
      const k = s / 6;
      const wStrip = D * (1 - k * 0.88);
      g.add(mesh(new THREE.BoxGeometry(0.12, roofH / 6 + 0.05, wStrip), wallM, {
        x: sx * (W / 2 - 0.02), y: eaveY + roofH * (k + 0.085),
      }));
    }
    g.add(mesh(new THREE.BoxGeometry(0.12, roofH * 0.82, 0.11), timberM, { x: sx * (W / 2 + 0.02), y: eaveY + roofH * 0.42 }));
  }

  for (const sz of [-1, 1]) {
    const slope = new THREE.Group();
    slope.position.set(0, eaveY + roofH / 2, sz * (halfSpan / 2));
    slope.rotation.x = sz * slopeAng;
    slope.add(mesh(new THREE.BoxGeometry(roofW, 0.14, slopeLen + 0.1), roofM));
    for (let r = -1; r <= 1; r++) {
      slope.add(mesh(new THREE.BoxGeometry(roofW - 0.08, 0.05, 0.16), roofShade, { y: 0.075, z: r * 0.54, shadow: false }));
    }
    slope.add(mesh(new THREE.BoxGeometry(roofW + 0.06, 0.16, 0.12), whiteM, { y: 0.01, z: sz * (slopeLen / 2 + 0.03) }));
    for (const sx of [-1, 1]) {
      slope.add(mesh(new THREE.BoxGeometry(0.12, 0.18, slopeLen + 0.14), whiteM, { x: sx * (roofW / 2 + 0.01), y: 0.01 }));
    }
    g.add(slope);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.10, 0.10, roofW + 0.14, 12), whiteM, { y: ridgeY + 0.04, rz: Math.PI / 2 }));

  // 3b. 正面屋坡可愛歐風「閣樓小老虎窗（Dormer Window）」（2026-12-03 新增）
  const dormer = new THREE.Group();
  dormer.position.set(0, eaveY + 0.62, D / 2 - 0.34);
  dormer.add(mesh(new THREE.BoxGeometry(0.96, 0.78, 0.74), wallM));
  dormer.add(mesh(new THREE.BoxGeometry(0.68, 0.54, 0.08), whiteM, { y: -0.02, z: 0.37 }));
  dormer.add(mesh(new THREE.BoxGeometry(0.56, 0.42, 0.06), glowM, { y: -0.02, z: 0.40, shadow: false }));
  dormer.add(mesh(new THREE.BoxGeometry(0.045, 0.44, 0.075), whiteM, { y: -0.02, z: 0.41, shadow: false }));
  dormer.add(mesh(new THREE.BoxGeometry(0.58, 0.045, 0.075), whiteM, { y: -0.02, z: 0.41, shadow: false }));
  for (const sx of [-1, 1]) {
    const dp = new THREE.Group();
    dp.position.set(sx * 0.32, 0.54, 0.02);
    dp.rotation.z = -sx * 0.62;
    dp.add(mesh(new THREE.BoxGeometry(0.76, 0.09, 0.92), roofM));
    dp.add(mesh(new THREE.BoxGeometry(0.78, 0.11, 0.08), whiteM, { z: 0.45 }));
    dormer.add(dp);
  }
  g.add(dormer);

  // 4. 冒煙紅磚煙囪（右側後方屋坡，煙團 baseY 隨新屋頂挑高）
  const chX = 1.05;
  const chZ = -0.58;
  g.add(mesh(new THREE.BoxGeometry(0.48, 1.32, 0.48), brickM, { x: chX, y: 3.92, z: chZ }));
  g.add(mesh(new THREE.BoxGeometry(0.58, 0.13, 0.58), stoneLight, { x: chX, y: 4.58, z: chZ }));
  g.add(mesh(new THREE.BoxGeometry(0.36, 0.10, 0.36), smoothMat('#4a3a3a'), { x: chX, y: 4.66, z: chZ }));
  const smokeG = new THREE.Group();
  smokeG.name = 'smoke';
  smokeG.position.set(chX, 4.78, chZ);
  smokeG.userData.baseY = 4.78;
  const smokeM = smoothMat('#ffffff', { roughness: 0.9, transparent: true, opacity: 0.78 });
  const puffs = [
    { x: 0.02, y: 0.10, z: -0.02, r: 0.14 },
    { x: 0.11, y: 0.34, z: -0.05, r: 0.19 },
    { x: 0.24, y: 0.64, z: -0.09, r: 0.24 },
    { x: 0.38, y: 0.96, z: -0.12, r: 0.19 },
  ];
  for (const p of puffs) {
    smokeG.add(mesh(new THREE.SphereGeometry(p.r, 10, 8), smokeM, { x: p.x, y: p.y, z: p.z, shadow: false }));
  }
  g.add(smokeG);

  // 5. 挑高歐風拱頂大木門＋石階＋高雨遮＋暖黃小壁燈（門高 2.14 × 1.15 = 2.46m，寬 1.10 × 1.15 = 1.26m）
  const fz = D / 2;
  g.add(mesh(new THREE.BoxGeometry(1.48, 0.14, 0.38), stoneLight, { y: 0.07, z: fz + 0.20 }));
  g.add(mesh(new THREE.BoxGeometry(1.28, 2.22, 0.12), timberM, { y: 1.15, z: fz + 0.03 }));
  g.add(mesh(new THREE.BoxGeometry(1.10, 2.08, 0.09), woodM, { y: 1.11, z: fz + 0.07 }));
  // 門上暖光小格子玻璃窗與金色圓門把
  g.add(mesh(new THREE.BoxGeometry(0.56, 0.48, 0.05), glowM, { y: 1.66, z: fz + 0.11, shadow: false }));
  g.add(mesh(new THREE.BoxGeometry(0.036, 0.50, 0.06), timberM, { y: 1.66, z: fz + 0.12, shadow: false }));
  g.add(mesh(new THREE.BoxGeometry(0.58, 0.036, 0.06), timberM, { y: 1.66, z: fz + 0.12, shadow: false }));
  g.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), goldM, { x: 0.36, y: 1.06, z: fz + 0.14 }));
  // 挑高門廊雨遮（雨遮高 2.48 × 1.15 = 2.85m，完全不撞小公主皇冠）＋斜撐
  g.add(mesh(new THREE.BoxGeometry(1.66, 0.10, 0.62), roofM, { y: 2.46, z: fz + 0.28, rx: 0.30 }));
  g.add(mesh(new THREE.BoxGeometry(1.70, 0.09, 0.09), whiteM, { y: 2.36, z: fz + 0.57 }));
  for (const sx of [-0.66, 0.66]) {
    g.add(strutMesh({ x: sx, y: 2.04, z: fz + 0.05 }, { x: sx, y: 2.40, z: fz + 0.46 }, 0.036, timberM, 6, false));
  }
  // 門旁暖黃復古壁燈
  const lx = 0.80;
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.18), timberM, { x: lx, y: 1.88, z: fz + 0.11, shadow: false }));
  g.add(mesh(new THREE.ConeGeometry(0.11, 0.10, 8), smoothMat('#5d4b40'), { x: lx, y: 1.85, z: fz + 0.21, shadow: false }));
  g.add(mesh(new THREE.SphereGeometry(0.088, 10, 8), glowM, { x: lx, y: 1.75, z: fz + 0.21, shadow: false }));

  // 6. 前面兩扇加大暖光十字窗＋盛開花箱
  const flowerCols = [c.main, '#ffd859', '#ffffff', c.soft];
  for (const sx of [-1.18, 1.18]) {
    g.add(mesh(new THREE.BoxGeometry(0.76, 0.78, 0.09), whiteM, { x: sx, y: 1.76, z: fz + 0.035 }));
    g.add(mesh(new THREE.BoxGeometry(0.64, 0.66, 0.06), glowM, { x: sx, y: 1.76, z: fz + 0.065, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.042, 0.68, 0.08), whiteM, { x: sx, y: 1.76, z: fz + 0.075, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.66, 0.042, 0.08), whiteM, { x: sx, y: 1.76, z: fz + 0.075, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.82, 0.18, 0.24), woodM, { x: sx, y: 1.28, z: fz + 0.14 }));
    for (let i = -2; i <= 2; i++) {
      g.add(mesh(new THREE.SphereGeometry(0.082, 8, 6), leafM, { x: sx + i * 0.145, y: 1.40, z: fz + 0.15, shadow: false }));
      if (i % 2 === 0 || i === -1) {
        g.add(mesh(new THREE.SphereGeometry(0.062, 8, 6), smoothMat(flowerCols[(i + 4) % flowerCols.length]), {
          x: sx + i * 0.15, y: 1.48, z: fz + 0.18, shadow: false,
        }));
      }
    }
  }
  // 兩側各補一扇大暖光窗
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(0.09, 0.72, 0.76), whiteM, { x: sx * (W / 2 + 0.035), y: 1.76, z: 0 }));
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.60, 0.64), glowM, { x: sx * (W / 2 + 0.06), y: 1.76, z: 0, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.075, 0.62, 0.04), whiteM, { x: sx * (W / 2 + 0.07), y: 1.76, z: 0, shadow: false }));
    g.add(mesh(new THREE.BoxGeometry(0.075, 0.04, 0.66), whiteM, { x: sx * (W / 2 + 0.07), y: 1.76, z: 0, shadow: false }));
  }

  return g;
}

/** 遊戲帳篷（2026-12-03 重設計為小公主真實人體比例）：門高 2.62m 寬敞挑高雙片掀簾大門廊、帳壁高 2.83m、波浪流蘇金球邊、微凹馬戲團大傘頂 */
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

  // 1. 挑高圓形直條紋帳篷壁（半徑 1.84 × 1.15 ≈ 2.12m，壁高 2.46 × 1.15 ≈ 2.83m）
  g.add(mesh(latheGeo([
    [1.86, 0.0],
    [1.84, 1.25],
    [1.82, 2.46],
  ], 28), stripedMat));
  g.add(mesh(torusGeo(1.85, 0.06, 8, 28), softM, { y: 0.06, rx: Math.PI / 2 }));

  // 2. 直條紋微凹馬戲團大傘頂（由下往上排確保外層實心，總高 4.75 × 1.15 ≈ 5.46m）
  g.add(mesh(latheGeo([
    [2.08, 2.44],
    [1.70, 2.84],
    [1.20, 3.38],
    [0.68, 3.96],
    [0.25, 4.44],
    [0.002, 4.76],
  ], 28), stripedMat));

  // 3. 波浪流蘇金球邊（20 片圓潤波浪垂片＋金色小流蘇球）
  const scallops = 20;
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * Math.PI * 2;
    const scM = i % 2 === 0 ? mainM : softM;
    const sx = Math.sin(a) * 2.02;
    const sz = Math.cos(a) * 2.02;
    g.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), scM, {
      x: sx, y: 2.38, z: sz, sx: 1.15, sy: 0.9, sz: 0.55, ry: a,
    }));
    g.add(mesh(new THREE.SphereGeometry(0.068, 8, 6), goldM, {
      x: Math.sin(a) * 2.06, y: 2.14, z: Math.cos(a) * 2.06, shadow: false,
    }));
  }

  // 4. 頂部金球＋燕尾旗
  g.add(mesh(new THREE.SphereGeometry(0.18, 12, 10), goldM, { y: 4.78 }));
  g.add(makeSwallowtailFlag(c.soft, c.main, 4.80, 0.96));

  // 5. 寬敞挑高雙片掀簾大門廊（門高 2.28 × 1.15 = 2.62m，寬 1.36 × 1.15 = 1.56m）
  g.add(mesh(new THREE.BoxGeometry(1.36, 1.60, 0.22), deepM, { y: 0.80, z: 1.74, shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 20), deepM, { y: 1.60, z: 1.74, rx: Math.PI / 2, shadow: false }));
  // 粉彩迎賓地毯
  g.add(mesh(new THREE.CylinderGeometry(0.86, 0.90, 0.05, 20), softM, { y: 0.025, z: 1.94, sx: 1.18, sz: 0.68, shadow: false }));
  // 左右兩片厚實掀開布簾＋金色粗繩束帶
  for (const s of [-1, 1]) {
    g.add(mesh(capsuleGeo(0.16, 1.24, 6, 10), mainM, {
      x: s * 0.50, y: 1.54, z: 1.84, rz: s * 0.36, sx: 1.05, sz: 0.65,
    }));
    g.add(mesh(capsuleGeo(0.15, 0.88, 6, 10), mainM, {
      x: s * 0.78, y: 0.50, z: 1.82, rz: -s * 0.10, sx: 1.0, sz: 0.65,
    }));
    g.add(mesh(torusGeo(0.17, 0.036, 8, 14), goldM, {
      x: s * 0.74, y: 0.96, z: 1.84, rx: Math.PI / 2, ry: s * 0.2,
    }));
  }

  // 6. 門口高挑彩旗門柱＋三角彩旗拱門（柱高 2.78 × 1.15 = 3.20m）
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.78, 10), poleM, { x: s * 1.16, y: 1.39, z: 1.56 }));
    g.add(mesh(new THREE.SphereGeometry(0.10, 10, 8), goldM, { x: s * 1.16, y: 2.82, z: 1.56 }));
  }
  g.add(makeBuntingGarland(
    { x: -1.16, y: 2.68, z: 1.56 },
    { x: 1.16, y: 2.68, z: 1.56 },
    { sag: 0.24, count: 7, colors: [c.main, '#ffd166', c.soft, '#7ad3f0', '#ffffff'], flagW: 0.21, flagH: 0.26 }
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
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false, sizeAttenuation: false }));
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

/**
 * 故事島家庭留言板（2026-12-03 家長決定，1×3 格＝寬 w=6m × 深 d=2m，正面朝 +z）：
 *   歐式奶油木作雨棚留言亭、寬版軟木塞板面與可愛粉嫩便條紙貼圖、兩盞暖黃小壁燈、
 *   上方招牌「💌 留言板」、底部溫馨小花圃與木圍欄，整體高度配合 2.15m 小公主比例。
 */
export function makeMessageBoard(c = {}, signText = '💌 留言板', { w = 6, d = 2 } = {}) {
  const g = new THREE.Group();
  const bw = Math.max(3.6, w - 0.4); // 5.6m 寬
  const bd = Math.max(1.2, d - 0.5); // 1.5m 深

  const woodMain = smoothMat('#9a6a42', { roughness: 0.72 });
  const woodDark = smoothMat('#6f4a2d', { roughness: 0.78 });
  const creamWood = smoothMat('#f7eedc', { roughness: 0.62 });
  const stoneM = smoothMat('#d6cdc2', { roughness: 0.84 });
  const roofM = smoothMat(c.roof || '#e06b7c', { roughness: 0.52 });
  const roofTrimM = smoothMat('#fff6e5', { roughness: 0.58 });
  const goldM = smoothMat('#f4c44e', { roughness: 0.28, metalness: 0.45 });
  const lampGlow = smoothMat('#fff0a8', { roughness: 0.25, emissive: '#ffcf66', emissiveIntensity: 0.55 });
  const soilM = smoothMat('#75533a', { roughness: 0.92 });
  const leafM = smoothMat('#5da858', { roughness: 0.74 });
  const flowerMats = ['#ff9db8', '#ffd966', '#9cd8ff', '#ffffff', '#d8b4fe'].map((col) => smoothMat(col, { roughness: 0.52 }));

  // 1. 底部石板小踏階＋木作低矮花圃底座
  g.add(mesh(new THREE.BoxGeometry(bw, 0.14, bd), stoneM, { y: 0.07 }));
  g.add(mesh(new THREE.BoxGeometry(bw - 0.36, 0.34, 0.94), woodMain, { y: 0.31 }));
  g.add(mesh(new THREE.BoxGeometry(bw - 0.28, 0.08, 1.02), creamWood, { y: 0.49 }));
  g.add(mesh(new THREE.BoxGeometry(bw - 0.56, 0.08, 0.74), soilM, { y: 0.47, shadow: false }));

  // 花圃小草叢與五彩小花（前後兩側都看得見）
  const flowerCount = 10;
  for (let i = 0; i < flowerCount; i++) {
    const fx = -bw * 0.40 + (i / (flowerCount - 1)) * (bw * 0.80);
    for (const sz of [-1, 1]) {
      const fz = sz * (0.28 + (i % 2) * 0.06);
      g.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), leafM, { x: fx, y: 0.54, z: fz, sx: 1.2, sy: 0.65, sz: 1.0, shadow: false }));
      g.add(mesh(new THREE.SphereGeometry(0.055, 8, 6), flowerMats[(i + (sz > 0 ? 0 : 2)) % flowerMats.length], { x: fx + (i % 2 ? 0.03 : -0.03), y: 0.61, z: fz, shadow: false }));
    }
  }

  // 2. 兩根主圓木立柱＋石柱腳＋雕花柱頭
  const postX = bw * 0.43;
  const postH = 2.68;
  const footGeo = latheGeo([
    [0.24, 0.0],
    [0.21, 0.22],
    [0.16, 0.42],
    [0.14, 0.48],
  ], 10);
  for (const sx of [-1, 1]) {
    const x = sx * postX;
    g.add(mesh(footGeo, stoneM, { x, y: 0.14 }));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.125, postH, 14), woodMain, { x, y: 0.14 + postH / 2 }));
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.12, 12), creamWood, { x, y: 0.14 + postH - 0.06 }));
    g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10), goldM, { x, y: 0.14 + postH + 0.08 }));
  }

  // 3. 中央寬版軟木塞留言框（正面彩色便利貼貼圖＋背面溫潤木板＋底部粉筆／文具小托盤）
  const boardW = postX * 2 - 0.28;
  const boardH = 1.66;
  const boardY = 1.62;
  // 奶油木外框（上下左右四條厚邊＋實心背板）
  g.add(mesh(new THREE.BoxGeometry(boardW + 0.22, boardH + 0.22, 0.18), creamWood, { y: boardY }));
  g.add(mesh(new THREE.BoxGeometry(boardW + 0.10, boardH + 0.10, 0.21), woodDark, { y: boardY }));
  // 底部文具小托盤（正面＋可愛小粉筆／彩色筆）
  g.add(mesh(new THREE.BoxGeometry(boardW + 0.18, 0.08, 0.26), creamWood, { y: boardY - boardH / 2 - 0.11, z: 0.12 }));
  const penCols = ['#ff7fa8', '#5bb8ff', '#ffd166', '#66c97a'];
  penCols.forEach((pc, idx) => {
    const pen = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), smoothMat(pc, { roughness: 0.45 }), {
      x: -0.75 + idx * 0.5, y: boardY - boardH / 2 - 0.05, z: 0.19, rz: Math.PI / 2, shadow: false,
    });
    g.add(pen);
  });

  // 軟木塞正面貼圖（程式繪製，相容 fake-three）
  let corkMat = smoothMat('#d8a675', { roughness: 0.85 });
  if (typeof document !== 'undefined' && typeof THREE.CanvasTexture === 'function') {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 420;
    const ctx = cv.getContext?.('2d');
    if (ctx) {
      // 暖軟木塞底色與細緻顆粒
      ctx.fillStyle = '#d9a874';
      ctx.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < 900; i++) {
        const rx = ((i * 733 + 97) % 1024);
        const ry = ((i * 419 + 53) % 420);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,240,210,0.28)' : 'rgba(122,78,42,0.22)';
        ctx.fillRect(rx, ry, 4 + (i % 4), 2 + (i % 3));
      }
      // 5 張彩色可愛便條紙＋塗鴉線＋小愛心＋圖釘
      const notes = [
        { x: 118, y: 128, w: 170, h: 158, rot: -0.06, bg: '#fff3a8', pin: '#e85d75', heart: true },
        { x: 318, y: 162, w: 184, h: 168, rot: 0.04, bg: '#ffd6e5', pin: '#f4a236', heart: false },
        { x: 522, y: 138, w: 196, h: 172, rot: -0.02, bg: '#fffdf5', pin: '#4aa3df', heart: true },
        { x: 734, y: 158, w: 176, h: 160, rot: 0.05, bg: '#d6f2ff', pin: '#e85d75', heart: false },
        { x: 905, y: 140, w: 156, h: 152, rot: -0.05, bg: '#dff7d8', pin: '#9b59b6', heart: true },
      ];
      for (const nt of notes) {
        ctx.save();
        ctx.translate(nt.x, nt.y);
        ctx.rotate(nt.rot);
        ctx.fillStyle = 'rgba(70, 42, 22, 0.16)';
        ctx.fillRect(-nt.w / 2 + 5, -nt.h / 2 + 7, nt.w, nt.h);
        ctx.fillStyle = nt.bg;
        ctx.fillRect(-nt.w / 2, -nt.h / 2, nt.w, nt.h);
        // 模擬可愛手寫筆畫線條
        ctx.strokeStyle = 'rgba(92, 66, 54, 0.45)';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (let row = 0; row < 3; row++) {
          const ly = -nt.h * 0.16 + row * 28;
          ctx.beginPath();
          ctx.moveTo(-nt.w * 0.34, ly);
          ctx.quadraticCurveTo(-nt.w * 0.05, ly - 5, nt.w * (row === 2 ? 0.14 : 0.32), ly + 2);
          ctx.stroke();
        }
        if (nt.heart) {
          ctx.fillStyle = '#ef6a8a';
          ctx.beginPath();
          const hx = nt.w * 0.24, hy = nt.h * 0.26;
          ctx.arc(hx - 6, hy - 4, 6, 0, Math.PI * 2);
          ctx.arc(hx + 6, hy - 4, 6, 0, Math.PI * 2);
          ctx.moveTo(hx - 12, hy - 2);
          ctx.lineTo(hx, hy + 12);
          ctx.lineTo(hx + 12, hy - 2);
          ctx.fill();
        }
        // 亮亮圓形圖釘
        ctx.fillStyle = nt.pin;
        ctx.beginPath();
        ctx.arc(0, -nt.h / 2 + 16, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(-3, -nt.h / 2 + 13, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const tex = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      corkMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 });
    }
  }
  g.add(mesh(new THREE.PlaneGeometry(boardW, boardH), corkMat, { y: boardY, z: 0.112, shadow: false }));

  // 4. 人字暖色小斜瓦雨棚＋白花邊屋簷＋中央招牌「💌 留言板」
  const roofW = bw + 0.18;
  const roofD = bd * 0.62;
  const ridgeY = 3.24;
  const eaveY = 2.74;
  const slopeLen = Math.hypot(roofD, ridgeY - eaveY);
  const slopeAng = Math.atan2(ridgeY - eaveY, roofD);
  for (const sz of [-1, 1]) {
    const slab = mesh(new THREE.BoxGeometry(roofW, 0.10, slopeLen + 0.12), roofM, {
      y: (ridgeY + eaveY) / 2,
      z: sz * (roofD / 2),
      rx: sz * slopeAng,
    });
    g.add(slab);
    // 簷口白邊飾條
    g.add(mesh(new THREE.BoxGeometry(roofW + 0.04, 0.08, 0.09), roofTrimM, { y: eaveY - 0.02, z: sz * (roofD + 0.02) }));
  }
  // 屋脊圓木樑與兩端金球
  const ridge = mesh(new THREE.CylinderGeometry(0.075, 0.075, roofW + 0.08, 12), roofTrimM, { y: ridgeY + 0.02, rz: Math.PI / 2 });
  g.add(ridge);
  for (const sx of [-1, 1]) {
    g.add(mesh(new THREE.SphereGeometry(0.10, 10, 8), goldM, { x: sx * (roofW / 2 + 0.04), y: ridgeY + 0.04 }));
  }

  // 中央招牌木牌（正面朝 +z）
  const signW = 2.25;
  const signH = 0.56;
  const signY = 2.72;
  g.add(mesh(new THREE.BoxGeometry(signW + 0.14, signH + 0.12, 0.12), woodDark, { y: signY, z: 0.44 }));
  g.add(mesh(new THREE.BoxGeometry(signW + 0.06, signH + 0.04, 0.14), creamWood, { y: signY, z: 0.44 }));
  if (typeof document !== 'undefined' && typeof THREE.CanvasTexture === 'function') {
    const stex = textTexture(signText || '💌 留言板', { fg: '#7a3348', bg: '#fff8ec', w: 512, h: 136, size: 68, round: true, border: '#e895ad' });
    const sMat = new THREE.MeshStandardMaterial({ map: stex, roughness: 0.52, metalness: 0 });
    g.add(mesh(new THREE.PlaneGeometry(signW, signH), sMat, { y: signY, z: 0.515, shadow: false }));
  }

  // 5. 兩盞垂掛暖黃小壁燈（營造溫馨氣氛）
  for (const sx of [-1, 1]) {
    const lx = sx * (postX - 0.36);
    g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), woodDark, { x: lx, y: eaveY - 0.12, z: 0.56, shadow: false }));
    g.add(mesh(new THREE.ConeGeometry(0.12, 0.10, 10), woodDark, { x: lx, y: eaveY - 0.22, z: 0.56, shadow: false }));
    g.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), lampGlow, { x: lx, y: eaveY - 0.30, z: 0.56, shadow: false }));
  }

  return g;
}
