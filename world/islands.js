// world/islands.js
// 依 config/subjects.json 蓋出每一座島。有關卡的島在中間蓋一個小村子（三棟建築），沒有的蓋「建造中」。
// 2026-12-01 家長確認示意圖升級：程式繪製光斑草地與柔和草坡、小草叢、5 瓣小花、村莊石板步道、
//   斜坡入水沙灘（乾沙→濕沙帶→透亮湖水藍淺灘漸層）、小貝殼與海岸／草坡溫潤天然卵石。
// 所有碰撞範圍、門口座標、砍樹與撿石頭邏輯完全不變；LatheGeometry 由下往上排並相容 fake-three。
// 每座島的 userData.walk 記下小公主走路要用的資料（島自己的座標）：
//   { radius 草地半徑, obstacles [{ x, z, r, id? }] 擋路的圓, doors [{ kind, x, z, face }] 門口, spawn {x, z}, top 地面高度,
//     trees / stones [{ id, x, z, r, obj }] 可以砍的樹、可以撿的粉紅石頭（2026-11-29；id 是「島代號:t3」「島代號:s2」，obj 是 3D 物件），
//     rects [{ target, kind, movable, cx, cz, hw, hh, a, obj }] 每棟建築佔的那一塊（2026-11-29 第 2 段；engine/craft.js 判斷能不能蓋、調整位置），
//     buried [id] 被建築蓋住的樹和石頭（藏起來、不擋路、不長回來） }
import * as THREE from 'three';
import {
  smoothMat, shadeHex, mixHex, latheGeo,
  makeTower, makeHouse, makeTent, makeConstruction, makeTree, makeLabel, makePinkStone, makeMessageBoard,
} from './buildings.js';
import { stoneSpots } from '../engine/harvest.js';
import { rectHitsCircle, rectCircles } from '../engine/craft.js';
import { makeCraft } from './crafts.js';
import { mergeStatic, instanceStatic, sharedModel } from './merge.js'; // 合併小零件（2026-12-22）
import { grassSpots } from '../engine/look.js'; // 草（2026-12-22）
import { makeGrass } from './grass.js';
import { patchMat } from './fx.js';
import { shapeFor, edgeK, warpPositions } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）

const MAKERS = { tower: makeTower, house: makeHouse, tent: makeTent };
// 每種建築在 scale = 1 時的碰撞範圍與門口距離（模型面向 +z；2026-12-03 配合真實比例建築與旋轉長方形碰撞更新）
// 學習屋為長方形（hw × hh），採用精準旋轉長方形碰撞，徹底避免小公主穿入四個屋角；測驗塔與帳篷補上裙擺／石階／旗桿安全餘裕
const SHAPE = {
  tower: { r: 1.76, door: 0.88 },
  house: { type: 'rect', hw: 1.94, hh: 1.56, r: 1.80, door: 0.96 },
  tent: { r: 2.02, door: 0.92 },
};
const TOP = 0.9; // 草地表面的高度
const SAND_TOP = 0.6; // 沙灘表面的高度（小公主與寵物足跡的高度）

const texCache = new Map();
const geoCache = {};

/** 穩定的小偽亂數（讓每座島的花草、貝殼、卵石重畫時位置一致） */
function makeRng(seed) {
  let s = (seed | 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashCode(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 將 XZ 平面座標映射到 UV（避免圓頂極點貼圖拉扯，並安全相容 fake-three） */
function applyPlanarUV(geo, span) {
  const pos = geo?.attributes?.position;
  const uv = geo?.attributes?.uv;
  if (!pos || !uv || typeof pos.getX !== 'function' || typeof uv.setXY !== 'function') return geo;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / span + 0.5, pos.getZ(i) / span + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 程式繪製柔和深淺綠光斑草地貼圖（可無縫平鋪） */
function makeGrassTexture(grass, grassDark) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = 'grass|' + grass + '|' + grassDark;
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, 512, 512);

  const rand = makeRng(1201);
  const sunCol = mixHex(grass, '#f4ffaa', 0.34);
  const deepCol = mixHex(grassDark, grass, 0.32);
  // 繪製跨邊界無縫的柔和光斑
  const drawBlob = (x, y, rad, col, alpha) => {
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const bx = x + ox;
        const by = y + oy;
        if (bx + rad < 0 || bx - rad > 512 || by + rad < 0 || by - rad > 512) continue;
        const g = ctx.createRadialGradient(bx, by, rad * 0.1, bx, by, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };
  for (let i = 0; i < 24; i++) drawBlob(rand() * 512, rand() * 512, 34 + rand() * 64, deepCol, 0.28);
  for (let i = 0; i < 20; i++) drawBlob(rand() * 512, rand() * 512, 28 + rand() * 54, sunCol, 0.28);
  // 細微草葉點彩
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.strokeStyle = i % 2 ? deepCol : sunCol;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 6, y - 4 - rand() * 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (THREE.RepeatWrapping) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** 程式繪製沙灘徑向漸層貼圖：內圈暖乾沙 → 濕沙帶 → 透亮湖水藍淺灘砂床 */
function makeBeachTexture(sand) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = 'beach|' + sand;
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const dryLight = mixHex(sand, '#fffaf0', 0.18);
  const wetSand = mixHex(shadeHex(sand, 0.80), '#c89b62', 0.35);
  const shallowAqua = '#68d8dc';
  const outerAqua = '#48bdd6';

  const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
  g.addColorStop(0, dryLight);
  g.addColorStop(0.76, sand);
  g.addColorStop(0.815, sand); // r * 0.96 乾沙邊界
  g.addColorStop(0.86, wetSand); // r * 1.01 濕沙帶
  g.addColorStop(0.91, mixHex(wetSand, shallowAqua, 0.58)); // r * 1.07 入水交界
  g.addColorStop(0.96, shallowAqua);
  g.addColorStop(1.0, outerAqua);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // 細膩暖沙顆粒感
  const rand = makeRng(2026);
  for (let i = 0; i < 650; i++) {
    const a = rand() * Math.PI * 2;
    const d = 140 + rand() * 82;
    const x = 256 + Math.cos(a) * d;
    const y = 256 + Math.sin(a) * d;
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : shadeHex(sand, 0.84);
    ctx.globalAlpha = 0.22;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  texCache.set(key, tex);
  return tex;
}

/** 透亮湖水藍淺灘水環漸層貼圖（內外緣皆柔邊漸隱，完全不出現生硬邊界） */
function makeShallowWaterTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = 'shallow-water';
  if (texCache.has(key)) return texCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  // 環的內半徑約 0.97r、外半徑約 1.24r，對應畫布半徑比例 0.78 → 1.0
  const g = ctx.createRadialGradient(256, 256, 256 * 0.76, 256, 256, 256);
  g.addColorStop(0.0, 'rgba(138, 245, 240, 0)');
  g.addColorStop(0.24, 'rgba(128, 240, 238, 0.48)');
  g.addColorStop(0.55, 'rgba(84, 218, 232, 0.34)');
  g.addColorStop(0.84, 'rgba(72, 198, 224, 0.12)');
  g.addColorStop(1.0, 'rgba(72, 198, 224, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** 共用小物幾何體（省記憶體） */
function sharedGeos() {
  if (!geoCache.petal) {
    geoCache.petal = new THREE.SphereGeometry(0.056, 7, 5);
    geoCache.center = new THREE.SphereGeometry(0.048, 7, 5);
    geoCache.stem = new THREE.CylinderGeometry(0.012, 0.015, 0.13, 6);
    geoCache.leaf = new THREE.SphereGeometry(0.045, 6, 4);
    geoCache.blade = new THREE.ConeGeometry(0.036, 0.24, 5);
    geoCache.pebble = new THREE.SphereGeometry(0.14, 10, 8);
    geoCache.shellFan = new THREE.CylinderGeometry(0.095, 0.03, 0.03, 7);
    geoCache.shellCone = new THREE.ConeGeometry(0.048, 0.16, 8);
    geoCache.stepStone = new THREE.CylinderGeometry(0.32, 0.35, 0.036, 12);
  }
  return geoCache;
}

/** 5 瓣小花（裝飾，不擋點擊、不擋路） */
function makeFlower(petalColor, grassDark) {
  const geo = sharedGeos();
  const g = new THREE.Group();
  const stemM = smoothMat(grassDark, { roughness: 0.8 });
  const petalM = smoothMat(petalColor, { roughness: 0.52 });
  const centerM = smoothMat('#ffd859', { roughness: 0.42 });

  const stem = new THREE.Mesh(geo.stem, stemM);
  stem.position.y = 0.065;
  g.add(stem);

  for (const s of [-1, 1]) {
    const lf = new THREE.Mesh(geo.leaf, stemM);
    lf.position.set(s * 0.05, 0.04, 0);
    lf.scale.set(1.4, 0.4, 0.7);
    lf.rotation.z = s * 0.45;
    g.add(lf);
  }

  const head = new THREE.Group();
  head.position.y = 0.13;
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const pet = new THREE.Mesh(geo.petal, petalM);
    pet.position.set(Math.sin(a) * 0.068, 0, Math.cos(a) * 0.068);
    pet.scale.set(1.0, 0.48, 1.0);
    head.add(pet);
  }
  const ctr = new THREE.Mesh(geo.center, centerM);
  ctr.position.y = 0.015;
  ctr.scale.set(1.0, 0.65, 1.0);
  head.add(ctr);
  g.add(head);

  g.traverse((o) => { o.castShadow = false; o.receiveShadow = true; o.raycast = () => {}; });
  return g;
}

/** 可愛小草叢（3～4 株向外微傾的柔綠草葉，不擋路） */
function makeGrassTuft(grass, grassDark, scale = 1) {
  const geo = sharedGeos();
  const g = new THREE.Group();
  const cols = [grassDark, grass, mixHex(grass, '#ebff9e', 0.25)];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const b = new THREE.Mesh(geo.blade, smoothMat(cols[i % cols.length], { roughness: 0.78 }));
    b.position.set(Math.sin(a) * 0.05, 0.10, Math.cos(a) * 0.05);
    b.rotation.set(Math.cos(a) * 0.28, a, -Math.sin(a) * 0.28);
    b.scale.set(0.9, 0.8 + (i % 3) * 0.22, 0.9);
    b.castShadow = false;
    b.receiveShadow = true;
    b.raycast = () => {};
    g.add(b);
  }
  g.scale.setScalar(scale);
  return g;
}

/** 溫潤天然卵石小群組（海岸／草坡點綴，不擋路） */
function makePebbleCluster(rockCol, sandCol, rand) {
  const geo = sharedGeos();
  const g = new THREE.Group();
  const palette = [
    mixHex(rockCol, '#ffffff', 0.22),
    rockCol,
    shadeHex(rockCol, 0.86),
    mixHex(rockCol, sandCol, 0.42),
  ];
  const n = 2 + (rand() > 0.45 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo.pebble, smoothMat(palette[Math.floor(rand() * palette.length)], { roughness: 0.64 }));
    const a = (i / n) * Math.PI * 2 + rand() * 0.8;
    const d = i === 0 ? 0 : 0.16 + rand() * 0.14;
    const s = i === 0 ? (0.9 + rand() * 0.45) : (0.55 + rand() * 0.4);
    m.position.set(Math.sin(a) * d, 0.045 * s, Math.cos(a) * d);
    m.rotation.y = rand() * Math.PI;
    m.scale.set(s * (1.1 + rand() * 0.35), s * 0.56, s * (0.9 + rand() * 0.25));
    m.castShadow = false;
    m.receiveShadow = true;
    m.raycast = () => {};
    g.add(m);
  }
  return g;
}

/** 沙灘小貝殼（扇貝或小螺貝，純裝飾） */
function makeShell(rand) {
  const geo = sharedGeos();
  const cols = ['#fff6ec', '#ffd8cc', '#ffe3ec', '#e8ddff', '#fff0c8'];
  const col = cols[Math.floor(rand() * cols.length)];
  const m = smoothMat(col, { roughness: 0.42, metalness: 0.06 });
  let obj;
  if (rand() > 0.38) {
    // 小扇貝
    obj = new THREE.Mesh(geo.shellFan, m);
    obj.scale.set(1.25, 0.8, 0.9);
    obj.rotation.set(0.15, rand() * Math.PI * 2, 0);
  } else {
    // 小螺旋貝
    obj = new THREE.Mesh(geo.shellCone, m);
    obj.rotation.set(Math.PI / 2 - 0.15, rand() * Math.PI * 2, 0);
  }
  obj.castShadow = false;
  obj.receiveShadow = true;
  obj.raycast = () => {};
  return obj;
}

/** 村莊石板步道：從中央廣場串連到三棟建築門口、出生點與橋口 */
/** 回傳石板的位置 [{ x, z }]（草不長在石板上） */
function buildVillagePaths(g, colors, walk, paths, grassR, shape = null) {
  const geo = sharedGeos();
  const stoneCols = [
    mixHex(colors.rock, '#fff8ec', 0.42),
    mixHex(colors.rock, '#fff4df', 0.25),
    mixHex(colors.sand, colors.rock, 0.55),
  ];
  const hub = { x: 0, z: 1.35 };
  const placed = [];
  const blocked = (x, z) => {
    if (Math.hypot(x, z) > grassR * edgeK(shape, x, z) - 0.65) return true;
    if (walk.rects.some((rc) => rectHitsCircle(rc, { x, z, r: 0.28 }))) return true;
    return placed.some((p) => Math.hypot(p.x - x, p.z - z) < 0.72);
  };
  const layLine = (from, to, step = 1.05, curve = 0) => {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    const nx = -dz / len;
    const nz = dx / len;
    const count = Math.max(2, Math.floor(len / step));
    for (let i = 0; i <= count; i++) {
      const k = i / count;
      const sway = Math.sin(k * Math.PI) * curve;
      const jitter = ((i * 19) % 5 - 2) * 0.04;
      const x = from.x + dx * k + nx * (sway + jitter);
      const z = from.z + dz * k + nz * (sway + jitter);
      if (blocked(x, z)) continue;
      placed.push({ x, z });
      const st = new THREE.Mesh(geo.stepStone, smoothMat(stoneCols[i % stoneCols.length], { roughness: 0.82 }));
      const sc = 0.82 + ((i * 13) % 5) * 0.08;
      st.position.set(x, TOP + 0.012, z);
      st.rotation.y = Math.atan2(dx, dz) + ((i * 7) % 5 - 2) * 0.14;
      st.scale.set(sc * 1.12, 1, sc * 0.88);
      st.castShadow = false;
      st.receiveShadow = true;
      st.raycast = () => {};
      g.add(st);
    }
  };

  // 中央小圓石廣場
  if (!blocked(hub.x, hub.z)) {
    const ctr = new THREE.Mesh(geo.stepStone, smoothMat(stoneCols[0], { roughness: 0.82 }));
    ctr.position.set(hub.x, TOP + 0.014, hub.z);
    ctr.scale.set(1.85, 1, 1.85);
    ctr.castShadow = false;
    ctr.receiveShadow = true;
    ctr.raycast = () => {};
    g.add(ctr);
    placed.push({ x: hub.x, z: hub.z });
  }
  // 連向每棟原建築門口
  for (const d of walk.doors) {
    if (d.kind === 'tower' || d.kind === 'house' || d.kind === 'tent') {
      layLine(hub, { x: d.x, z: d.z }, 1.05, d.kind === 'tent' ? 0 : (d.x < 0 ? -0.45 : 0.45));
    }
  }
  // 連向小公主出生點
  if (walk.spawn) layLine(hub, walk.spawn, 1.15, 0.25);
  // 連向各座橋口（停在橋頭伸入草地的重疊區外側，避免石板與橋板重疊閃爍）
  for (const p of paths || []) {
    const er = grassR * edgeK(shape, p.x, p.z) - 2.2;
    const edge = { x: p.x * er, z: p.z * er };
    layLine(hub, edge, 1.35, 0.35);
  }
  return placed;
}

/**
 * def：subjects.json 的一筆島；colors：場景色＋公主色
 * opts：{ island（world.json 的 island）, village（world.json 的 village）, labels, levelCount,
 *         paths：橋的方向 [{ x, z, half }]（島自己的座標，長度 1），那條路上不種樹，橋頭才不會被擋住，
 *         layout：建築擺在哪裡（2026-11-29 第 2 段，world/main.js 照建設本算好）：
 *           { spots: { tower: { x, z, ry } }（調整過位置的原本建築）, half（調整過的原本建築佔的一半寬，公尺）,
 *             crafts: [{ target, type, x, z, ry, rect, size, colors, name }]（魔杖蓋的，rect 是島自己座標的方塊）,
 *             zips: [{ target, type: 'zipline', bridge, end, x, z, ry, rect, size, colors, name }]（溜索的高台） } }
 * 回傳 THREE.Group，userData.island = 島代號；每棟建築 userData.building = 'tower' | 'house' | 'tent'
 */
export function buildIsland(def, colors, opts) {
  const isl = opts.island || {};
  const vil = opts.village || {};
  const r = (isl.radius || 5.2) * (def.size || 1);
  const seg = Math.max(32, isl.segments || 24);
  const g = new THREE.Group();
  const grassR = r * 0.84;
  // 島的形狀（2026-12-12 家長看示意圖決定）：草地、沙灘、走路範圍都照方向乘上 k（engine/island-shape.js）
  const shape = shapeFor(isl, def.code);
  const kOf = (x, z) => edgeK(shape, x, z);
  // 小公主可以走到沙灘上（草地邊緣往下一個小坡到沙灘），海浪那邊停住
  const beach = isl.beachWalk ?? 0.95;
  const walk = {
    radius: r * beach,
    grassR,
    slopeR: r * 0.88,
    sandTop: SAND_TOP,
    obstacles: [],
    doors: [],
    trees: [],
    stones: [],
    rects: [],
    buried: [],
    spawn: { ...(vil.spawn || { x: 0, z: r * 0.4 }) },
    top: TOP,
    shape,
  };
  g.userData = { island: def.code, radius: r, walk, shape };
  g.position.set(def.position[0], 0, def.position[1]);

  // 1. 沙灘底座（由下往上排的平滑旋轉體：斜坡入水、乾沙→濕沙帶→湖水藍淺灘漸層）
  const beachTex = makeBeachTexture(colors.sand);
  const beachMat = beachTex
    ? smoothMat('#ffffff', { map: beachTex, roughness: 0.84 })
    : smoothMat(colors.sand, { roughness: 0.84 });
  if (beachTex) wetSand(beachMat);
  const beachGeo = warpPositions(applyPlanarUV(latheGeo([
    [r * 0.86, -1.35],
    [r * 1.15, -0.42],
    [r * 1.095, -0.02],
    [r * 1.05, 0.16],
    [r * 1.01, 0.34],
    [r * 0.978, 0.52],
    [r * 0.955, SAND_TOP],
    [r * 0.78, SAND_TOP],
    [0.005, SAND_TOP],
  ], seg), r * 2.36), shape); // 貼圖照圓算好再推成島的形狀（乾沙→濕沙的顏色帶才會跟著岸邊）
  g.add(part(beachGeo, beachMat, 0, 'island'));

  // 透亮湖水藍淺灘漸層水環（柔邊浮於淺灘水面，不擋點擊）
  const shallowTex = makeShallowWaterTexture();
  if (shallowTex) {
    const outerR = r * 1.24;
    const shallowGeo = new THREE.RingGeometry(r * 0.96, outerR, Math.max(48, seg));
    shallowGeo.rotateX(-Math.PI / 2);
    applyPlanarUV(shallowGeo, outerR * 2);
    warpPositions(shallowGeo, shape);
    const shallowMesh = new THREE.Mesh(
      shallowGeo,
      new THREE.MeshBasicMaterial({ map: shallowTex, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    );
    shallowMesh.position.y = 0.19;
    shallowMesh.raycast = () => {};
    shallowMesh.renderOrder = 1;
    g.add(shallowMesh);
  }

  // 2. 綠色草地（柔和草坡＋程式繪製深淺綠光斑草地貼圖，由下往上排）
  const grassTex = makeGrassTexture(colors.grass, colors.grassDark);
  const grassMat = grassTex
    ? smoothMat('#ffffff', { map: grassTex, roughness: 0.84 })
    : smoothMat(colors.grass, { roughness: 0.84 });
  if (grassTex) groundGrain(grassMat);
  const grassGeo = warpPositions(applyPlanarUV(latheGeo([
    [r * 0.885, SAND_TOP - 0.03],
    [r * 0.876, 0.68],
    [r * 0.862, 0.80],
    [r * 0.849, 0.875],
    [grassR, TOP],
    [grassR * 0.5, TOP],
    [0.005, TOP],
  ], seg), grassR * 0.72), shape);
  g.add(part(grassGeo, grassMat, 0, 'island'));

  // 3. 水下礁石（平滑圓錐底座）
  const rockGeo = warpPositions(latheGeo([
    [0.02, -3.7 - r * 0.1],
    [r * 0.45, -2.5 - r * 0.06],
    [r * 0.88, -1.1],
  ], Math.max(12, Math.round(seg / 2))), shape);
  g.add(part(rockGeo, smoothMat(colors.rock, { roughness: 0.92 }), 0, 'island'));

  const s = vil.buildingScale || 1; // 建築維持原本大小，不跟著島放大
  const lay = opts.layout || {};
  // 粉紅石頭照「沒調整過」的建築位置避開，這樣搬了建築，石頭的位置（和代號）還是一樣
  const defaultObs = [];
  if (opts.levelCount > 0) {
    for (const kind of ['tower', 'house', 'tent']) {
      const home = vil[kind] || { x: 0, z: 0, ry: 0 };
      const moved = lay.spots?.[kind] || null;
      const spot = moved || home;
      const b = sharedModel(kind + '|' + JSON.stringify(colors), () => MAKERS[kind](colors));
      b.position.set(spot.x, TOP, spot.z);
      b.rotation.y = spot.ry || 0;
      b.scale.setScalar(s);
      const target = def.code + '-' + kind;
      b.userData = { island: def.code, building: kind, target };
      b.traverse((o) => { o.userData.building = kind; o.userData.island = def.code; o.userData.target = target; });
      g.add(b);
      const shape = SHAPE[kind];
      const ry = spot.ry || 0;
      if (shape.type === 'rect') {
        const hw = shape.hw * s;
        const hh = shape.hh * s;
        walk.obstacles.push({ type: 'rect', x: spot.x, z: spot.z, hw, hh, a: ry, r: Math.hypot(hw, hh), kind });
      } else {
        walk.obstacles.push({ x: spot.x, z: spot.z, r: shape.r * s, kind });
      }
      defaultObs.push({ x: home.x, z: home.z, r: (shape.type === 'rect' ? Math.hypot(shape.hw, shape.hh) : shape.r) * s });
      // 佔的那一塊：調整過的照格子（2×2 格），沒調整過的是包住建築本體的矩形
      const half = moved ? lay.half || shape.r * s : shape.r * s;
      walk.rects.push({ target, kind, movable: true, cx: spot.x, cz: spot.z, hw: moved ? half : (shape.hw || shape.r) * s, hh: moved ? half : (shape.hh || shape.r) * s, a: ry, obj: b });
      // 門口：建築前面（轉過 ry 之後的 +z 方向）
      const front = shape.type === 'rect' ? shape.hh : shape.r;
      const dz = (front + shape.door) * s;
      walk.doors.push({ kind, x: spot.x + Math.sin(ry) * dz, z: spot.z + Math.cos(ry) * dz, face: ry + Math.PI });
    }
  } else {
    const at = vil.construction || { x: 0, z: 0 };
    const sign = mergeStatic(makeConstruction(colors, opts.labels.construction));
    sign.position.set(at.x, TOP, at.z);
    sign.scale.setScalar(s * 1.1);
    sign.traverse((o) => { o.userData.island = def.code; });
    g.add(sign);
    walk.obstacles.push({ x: at.x, z: at.z, r: 2.1 * s });
    defaultObs.push({ x: at.x, z: at.z, r: 2.1 * s });
    walk.rects.push({ target: def.code + '-sign', kind: 'sign', movable: false, cx: at.x, cz: at.z, hw: 2.1 * s, hh: 2.1 * s, a: 0, obj: sign });
  }

  // 故事島家庭留言板（2026-12-03 家長決定：1×3 格、可透過調整位置移動與旋轉，預設擺在數學島）
  if (opts.board) {
    const bw = opts.board.w || 6;
    const bd = opts.board.h || 2;
    const home = opts.board.home || { x: 7, z: 7, ry: 0 };
    const moved = lay.spots?.board;
    const spot = moved || home;
    const ry = spot.ry || 0;
    const mb = mergeStatic(makeMessageBoard(colors, opts.board.sign, { w: bw, d: bd }));
    mb.position.set(spot.x, TOP, spot.z);
    mb.rotation.y = ry;
    const target = def.code + '-board';
    mb.userData = { island: def.code, building: 'board', target };
    mb.traverse((o) => { o.userData.island = def.code; o.userData.building = 'board'; o.userData.target = target; });
    g.add(mb);
    const bRect = { cx: spot.x, cz: spot.z, hw: bw / 2, hh: bd / 2, a: ry };
    const homeRect = { cx: home.x, cz: home.z, hw: bw / 2, hh: bd / 2, a: home.ry || 0 };
    walk.rects.push({ target, kind: 'board', movable: true, ...bRect, obj: mb });
    walk.obstacles.push({ type: 'rect', x: bRect.cx, z: bRect.cz, hw: bRect.hw + 0.08, hh: bRect.hh + 0.08, a: bRect.a || 0, r: Math.hypot(bRect.hw, bRect.hh), kind: 'board' });
    for (const o of rectCircles(homeRect)) defaultObs.push({ x: o.x, z: o.z, r: o.r });
    const out = bd / 2 + 0.95;
    walk.doors.push({ kind: 'board', target, x: spot.x + Math.sin(ry) * out, z: spot.z + Math.cos(ry) * out, face: ry + Math.PI });
  }

  // 魔杖蓋的建築和溜索的高台（2026-11-29 第 2 段）：擋路用幾個圓，前面（溜索是樓梯那頭）是「玩」的門口
  for (const c of [...(lay.crafts || []), ...(lay.zips || [])]) {
    const m = mergeStatic(makeCraft(c.ride || c.type, c.colors, c.size));
    m.position.set(c.x, TOP, c.z);
    m.rotation.y = c.ry || 0;
    const zip = c.type === 'zipline';
    m.userData = { island: def.code, craft: c.type, target: c.target, zip };
    m.traverse((o) => { o.userData.island = def.code; o.userData.craft = c.type; o.userData.target = c.target; o.userData.zip = zip; });
    g.add(m);
    walk.rects.push({ target: c.target, kind: c.type, movable: !zip, cx: c.rect.cx, cz: c.rect.cz, hw: c.rect.hw, hh: c.rect.hh, a: c.rect.a || 0, obj: m, end: c.end || '', bridge: c.bridge || '' });
    walk.obstacles.push({ type: 'rect', x: c.rect.cx, z: c.rect.cz, hw: c.rect.hw + 0.08, hh: c.rect.hh + 0.08, a: c.rect.a || 0, r: Math.hypot(c.rect.hw, c.rect.hh), craft: c.target });
    const ry = c.ry || 0;
    const out = c.rect.hh + 0.9;
    const k = zip ? -1 : 1; // 溜索從後面的樓梯上去
    // 販賣機（2026-12-05）：前面是「買飲料」的門口；其他是「玩」的門口
    walk.doors.push({ kind: c.type === 'vending' ? 'vending' : c.type === 'cabin' ? 'cabin' : 'play', // 小木屋（2026-12-16）：門口按空白鍵進房間
      craft: c.type, ride: c.ride || '', target: c.target, name: c.name || '', end: c.end || '', bridge: c.bridge || '', x: c.x + Math.sin(ry) * out * k, z: c.z + Math.cos(ry) * out * k, face: zip ? ry : ry + Math.PI });
    // 溜滑梯（2026-12-05 家長）、盪鞦韆（2026-12-16 家長試玩意見）：後面、左邊、右邊也能開始玩（side 讓每個門口的 id 不一樣）
    if (c.type === 'slide' || c.type === 'swing') {
      const sideOut = c.rect.hw + 0.9;
      for (const [lx, lz, side] of [[0, -out, 'back'], [sideOut, 0, 'right'], [-sideOut, 0, 'left']]) {
        const x = c.x + lx * Math.cos(ry) + lz * Math.sin(ry);
        const z = c.z - lx * Math.sin(ry) + lz * Math.cos(ry);
        walk.doors.push({ kind: 'play', craft: c.type, target: c.target, name: c.name || '', end: '', bridge: '', side, x, z, face: Math.atan2(c.x - x, c.z - z) });
      }
    }
  }
  // 沒調整過的原本建築、建造中告示牌本來就不會蓋到樹和石頭；搬過的和魔杖蓋的才要看
  const covers = walk.rects.filter((rc) => rc.kind !== 'sign' && (!SHAPE[rc.kind] || lay.spots?.[rc.kind]));
  const buried = (x, z, r0) => covers.some((rc) => rectHitsCircle(rc, { x, z, r: r0 }));

  const paths = opts.paths || [];
  const onBridgePath = (x, z, pad = 1.0) => paths.some((p) => {
    const t = x * p.x + z * p.z;
    return t > 0 && Math.abs(-x * p.z + z * p.x) < p.half + pad;
  });

  // 小裝飾（石板、小花、草叢、貝殼、卵石）都放在 decor，最後同一種一次畫完；鏡頭很遠時整組不畫（world/main.js）
  const decor = new THREE.Group();
  g.userData.decor = decor;

  // 村莊石板步道（僅有關卡的島，純裝飾、不擋路）
  const steps = opts.levelCount > 0 ? buildVillagePaths(decor, colors, walk, paths, grassR, shape) : [];

  // 樹：種在島邊一圈
  const trees = isl.trees ?? 5;
  const treeObs = []; // 全部的樹（包含被蓋住的），粉紅石頭照這個避開，位置才不會變
  for (let i = 0; i < trees; i++) {
    const a = (i / trees) * Math.PI * 2 + 0.35 + def.code.length * 0.2;
    const d = grassR * (0.72 + 0.12 * ((i * 7) % 3) / 2) * kOf(Math.sin(a), Math.cos(a));
    const k = (0.8 + 0.3 * ((i * 5) % 4) / 3) * s;
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    // 橋要接過來的那條路上不種樹（不管橋蓋了沒，樹的位置都一樣）
    if (paths.some((p) => { const t = x * p.x + z * p.z; return t > 0 && Math.abs(-x * p.z + z * p.x) < p.half + 0.5 * k + 1.2; })) continue;
    const t = sharedModel('tree|' + JSON.stringify(colors), () => makeTree(colors, 1));
    t.scale.setScalar(k);
    t.position.set(x, TOP, z);
    t.rotation.y = i;
    g.add(t);
    const id = def.code + ':t' + i;
    t.userData.harvest = id;
    t.userData.harvestKind = 'tree';
    treeObs.push({ x, z, r: 0.5 * k });
    // 被建築蓋住（別台裝置還沒砍的樹、樹樁上蓋了建築）：藏起來
    if (buried(x, z, 0.5 * k)) { t.visible = false; walk.buried.push(id); continue; }
    walk.obstacles.push({ x, z, r: 0.5 * k, id });
    walk.trees.push({ id, x, z, r: 0.5 * k, k, obj: t });
  }

  // 粉紅色的石頭（升級為半光澤粉紅水晶簇，拿鏟子可以撿；opts.stones = { count, colors }）
  const sc = opts.stones?.count ?? 0;
  if (sc > 0) {
    const spots = stoneSpots({ code: def.code, grassR, shape, count: sc, village: 6 * s, avoid: [...defaultObs, ...treeObs], paths });
    spots.forEach((p, j) => {
      const st = sharedModel('stone|' + JSON.stringify(opts.stones.colors || {}), () => makePinkStone(opts.stones.colors || {}, 1));
      st.scale.setScalar(p.k);
      st.position.set(p.x, TOP, p.z);
      st.rotation.y = j * 1.7;
      g.add(st);
      const id = def.code + ':s' + j;
      st.userData.harvest = id;
      st.userData.harvestKind = 'stone';
      if (buried(p.x, p.z, 0.42 * p.k)) { st.visible = false; walk.buried.push(id); return; }
      walk.obstacles.push({ x: p.x, z: p.z, r: 0.42 * p.k, id });
      walk.stones.push({ id, x: p.x, z: p.z, r: 0.42 * p.k, k: p.k, obj: st });
    });
  }

  // 裝飾：5 瓣小花、小草叢、沙灘小貝殼、海岸／草坡溫潤卵石（全部不擋路、不擋點擊）
  const rand = makeRng(hashCode(def.code + ':decor'));
  const hitsRect = (x, z, pad = 0.4) => walk.rects.some((rc) => rectHitsCircle(rc, { x, z, r: pad }));

  // 5 瓣小花
  const flowers = isl.flowers ?? 7;
  const flowerPalette = [def.accent || colors.main, '#ffffff', '#ffe07d', colors.soft || '#ffd3e0', '#b8e8ff'];
  for (let i = 0; i < flowers; i++) {
    const a = i * 2.39996 + def.code.length * 0.7;
    const d = grassR * (0.26 + 0.68 * (((i * 37) % 23) / 23)) * kOf(Math.sin(a), Math.cos(a));
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    if (hitsRect(x, z, 0.45)) continue;
    const f = makeFlower(flowerPalette[i % flowerPalette.length], colors.grassDark);
    f.position.set(x, TOP, z);
    f.rotation.y = rand() * Math.PI * 2;
    f.scale.setScalar(0.9 + rand() * 0.5);
    decor.add(f);
  }

  // 小草叢（草地邊緣與開闊草坡點綴）
  const tuftCount = Math.max(12, Math.round(grassR * 1.35));
  for (let i = 0; i < tuftCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = grassR * (0.35 + rand() * 0.61) * kOf(Math.sin(a), Math.cos(a));
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    if (hitsRect(x, z, 0.5) || onBridgePath(x, z, 0.6)) continue;
    const tuft = makeGrassTuft(colors.grass, colors.grassDark, 0.85 + rand() * 0.55);
    tuft.position.set(x, TOP, z);
    tuft.rotation.y = rand() * Math.PI * 2;
    decor.add(tuft);
  }

  // 沙灘小貝殼（散落於乾沙與潮濕沙緣，避開橋路）
  const shellCount = Math.max(10, Math.round(r * 0.75));
  for (let i = 0; i < shellCount; i++) {
    const a = rand() * Math.PI * 2;
    const d = r * (0.895 + rand() * 0.068) * kOf(Math.sin(a), Math.cos(a));
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    if (onBridgePath(x, z, 1.1)) continue;
    const sh = makeShell(rand);
    sh.position.set(x, SAND_TOP + 0.018, z);
    sh.scale.multiplyScalar(0.85 + rand() * 0.5);
    decor.add(sh);
  }

  // 海岸與草坡溫潤天然卵石（純裝飾不擋路）
  const pebbleCount = Math.max(10, Math.round(r * 0.65));
  for (let i = 0; i < pebbleCount; i++) {
    const a = rand() * Math.PI * 2;
    const onSlope = i % 2 === 0;
    const ka = kOf(Math.sin(a), Math.cos(a));
    const d = (onSlope ? r * (0.878 + rand() * 0.018) : r * (0.962 + rand() * 0.036)) * ka;
    const x = Math.sin(a) * d;
    const z = Math.cos(a) * d;
    if (onBridgePath(x, z, 1.2)) continue;
    const peb = makePebbleCluster(colors.rock, colors.sand, rand);
    // 沿著草坡腳或入水緩坡貼合高度
    const py = onSlope ? SAND_TOP + 0.01 : SAND_TOP - Math.max(0, (d - r * ka * 0.955) / (r * ka * 0.055)) * 0.24;
    peb.position.set(x, py, z);
    decor.add(peb);
  }
  g.add(instanceStatic(decor));

  // 短短的草（2026-12-22）：不長在建築、石板、橋頭上；不擋路、不擋點擊
  const G = opts.grass;
  if (G?.count > 0) {
    const nearEdge = (x, z) => Math.hypot(x, z) > grassR * kOf(x, z) - 3;
    const onStep = stepFinder(steps, 0.5);
    const spots = grassSpots({
      grassR, shape, count: Math.round(G.count * (def.size || 1) ** 2), patch: G.patch, rand: makeRng(hashCode(def.code + ':grass')),
      blocked: (x, z) => onStep(x, z) || (nearEdge(x, z) && onBridgePath(x, z, 0.3)) || hitsRect(x, z, 0.12) || (opts.keepOff || []).some((k) => Math.hypot(k.x - x, k.z - z) < k.r),
    });
    const grass = makeGrass(spots, { top: TOP, height: G.height, sway: G.sway, grass: colors.grass, grassDark: colors.grassDark });
    if (grass) { decor.add(grass); g.userData.grass = grass; }
  }

  const label = makeLabel(def.name, colors, { sub: opts.levelCount > 0 ? opts.labels.count.replace('{n}', opts.levelCount) : opts.labels.construction });
  label.position.set(0, 9.5 * s + 2, 0);
  label.userData.island = def.code;
  g.add(label);
  g.userData.label = label;
  return g;
}

function part(geo, material, y, tag, rx = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.y = y;
  m.rotation.x = rx;
  m.castShadow = tag !== 'island' || y > 0;
  m.receiveShadow = true;
  return m;
}

/** 快快找：這個點離任何一塊石板夠不夠近（先分格子，不用每塊都量） */
function stepFinder(steps, r) {
  const grid = new Map();
  for (const s of steps) {
    const k = Math.round(s.x) + ',' + Math.round(s.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  return (x, z) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const s of grid.get((Math.round(x) + i) + ',' + (Math.round(z) + j)) || []) if (Math.hypot(s.x - x, s.z - z) < r) return true;
    }
    return false;
  };
}

/** 沙灘：細細的沙粒；海浪碰得到的地方濕濕的、比較深色、會反光，跟著海浪一進一退（2026-12-22） */
function wetSand(m) {
  patchMat(m, 'sand', {
    vertexHead: 'varying vec3 vLand;',
    vertex: { begin_vertex: 'vLand = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' },
    fragmentHead: 'varying vec3 vLand;',
    fragment: {
      color_fragment: `
        float grain = texture2D( fxNoise, vLand.xz * 0.35 ).g;
        float dune = texture2D( fxNoise, vLand.xz * 0.03 ).r;
        float tide = 0.40 + 0.055 * sin( fxTime * 0.9 + dune * 9.0 ) + ( dune - 0.5 ) * 0.10;
        float wet = smoothstep( tide + 0.07, tide - 0.05, vLand.y );
        diffuseColor.rgb *= ( 0.93 + 0.10 * grain + 0.07 * dune ) * mix( vec3( 1.0 ), vec3( 0.80, 0.76, 0.70 ), wet );`,
      roughnessmap_fragment: 'roughnessFactor = mix( roughnessFactor, 0.28, wet );',
    },
  });
}

/** 草地：加一點細細的深淺，近看才不會糊糊一片 */
function groundGrain(m) {
  patchMat(m, 'ground', {
    vertexHead: 'varying vec3 vLand;',
    vertex: { begin_vertex: 'vLand = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' },
    fragmentHead: 'varying vec3 vLand;',
    fragment: { color_fragment: 'diffuseColor.rgb *= 0.94 + 0.12 * texture2D( fxNoise, vLand.xz * 0.22 ).g;' },
  });
}

/** 從被點到的物件往上找，得到 { island, building, bridge, harvest?, harvestKind? } */
export function whatWasHit(object) {
  let o = object;
  let harvest = null;
  let harvestKind = null;
  while (o) {
    if (!harvest && o.userData && o.userData.harvest) {
      harvest = o.userData.harvest;
      harvestKind = o.userData.harvestKind || null;
    }
    if (o.userData && o.userData.bridge) return { island: null, building: null, bridge: o.userData.bridge };
    if (o.userData && (o.userData.building || o.userData.island)) {
      if (o.userData.craft) return { island: o.userData.island, building: null, bridge: null, craft: o.userData.craft, target: o.userData.target || '' };
      return { island: o.userData.island, building: o.userData.building || null, bridge: null, ...(harvest ? { harvest, harvestKind } : {}) };
    }
    o = o.parent;
  }
  return null;
}

/** 島自己的座標 → 世界座標的走路區域（給 avatar/walk.js 用） */
export function walkAreaOf(group) {
  const w = group.userData.walk;
  const ox = group.position.x;
  const oz = group.position.z;
  return {
    island: group.userData.island,
    cx: ox,
    cz: oz,
    radius: w.radius,
    grassR: w.grassR,
    slopeR: w.slopeR,
    sandTop: w.sandTop,
    shape: w.shape || null,
    obstacles: w.obstacles.map((o) => {
      const base = o.type === 'rect'
        ? { type: 'rect', x: o.x + ox, z: o.z + oz, hw: o.hw, hh: o.hh, a: o.a || 0, r: o.r }
        : { x: o.x + ox, z: o.z + oz, r: o.r };
      return o.id ? { ...base, id: o.id } : base;
    }),
    trees: (w.trees || []).map((o) => ({ id: o.id, x: o.x + ox, z: o.z + oz, r: o.r })),
    stones: (w.stones || []).map((o) => ({ id: o.id, x: o.x + ox, z: o.z + oz, r: o.r })),
    doors: w.doors.map((d) => ({ ...d, island: group.userData.island, x: d.x + ox, z: d.z + oz, face: d.face })),
    spawn: { x: w.spawn.x + ox, z: w.spawn.z + oz },
    top: w.top,
  };
}
