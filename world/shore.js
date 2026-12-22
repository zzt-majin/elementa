// world/shore.js
// 沙灘邊的海浪和沙灘上的足跡。數字都在 config/world.json 的 shore、footprints。
// 2026-12-01 家長確認示意圖升級：
//   海浪：柔邊蕾絲泡沫波紋浪花（取代硬邊純白環），推進拍岸再緩緩退回消散，搭配淺海陽光水面小閃光。
//   足跡：小公主與寵物走在沙灘上，每走一小步留下一個腳印（左右交替），停留幾秒後慢慢消失（維持原規則）。
//   輪子痕跡（2026-12-13）：踩著滑板在沙灘上溜，左右兩排輪子各留一條線（createWheelTracks）。
import * as THREE from 'three';
import { shapeFor, edgeK, warpPositions } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）
import { trackStep } from '../engine/skateboard.js'; // 滑板輪子痕跡（2026-12-13）

export const SHORE_DEFAULTS = { rings: 3, period: 3.6, push: 0.09, width: 0.9, opacity: 0.6, color: '#ffffff', height: 0.22, segments: 72 };
export const FOOTPRINT_DEFAULTS = { stride: 0.55, side: 0.13, stay: 3, fade: 1.5, max: 70, size: [0.12, 0.2], color: '#c9a66b', opacity: 0.75 };

const foamTexCache = new Map();
let sparkleTexCache = null;

/** 把平面環的 UV 設成標準極坐標內外圓映射（確保圓環蕾絲紋均勻不變形） */
function applyRingPlanarUV(geo, outerR) {
  const pos = geo?.attributes?.position;
  const uv = geo?.attributes?.uv;
  if (!pos || !uv || typeof pos.getX !== 'function' || typeof uv.setXY !== 'function') return geo;
  const span = outerR * 2;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / span + 0.5, pos.getY(i) / span + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * 程式繪製柔邊蕾絲泡沫波紋浪花貼圖（512×512）：
 *   innerFrac：環內半徑占外半徑的比例（約 0.85～0.93），在此區間內繪製自然起伏的蕾絲浪花與柔邊泡沫。
 */
function makeFoamRingTexture(innerFrac, variant = 0) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = `${innerFrac.toFixed(2)}|${variant}`;
  if (foamTexCache.has(key)) return foamTexCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const cx = 256;
  const cy = 256;
  const rIn = Math.max(150, Math.min(238, 256 * innerFrac));
  const rOut = 252;
  const band = Math.max(12, rOut - rIn);

  // 1. 柔和底霧光暈（完全沒有硬邊）
  const baseG = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
  baseG.addColorStop(0.0, 'rgba(255,255,255,0)');
  baseG.addColorStop(0.22, 'rgba(230,252,255,0.22)');
  baseG.addColorStop(0.48, 'rgba(255,255,255,0.68)');
  baseG.addColorStop(0.74, 'rgba(235,253,255,0.24)');
  baseG.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = baseG;
  ctx.beginPath();
  ctx.arc(cx, cy, rOut, 0, Math.PI * 2);
  ctx.fill();

  // 2. 兩條交錯波紋蕾絲浪峰曲線
  const steps = 180;
  const ph1 = variant * 1.9;
  const ph2 = variant * 3.1 + 1.1;
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wave = Math.sin(a * 14 + ph1 + layer * 2.1) * 0.12
        + Math.sin(a * 23 - ph2 + layer) * 0.07
        + Math.cos(a * 7 + ph1) * 0.06;
      const rad = rIn + band * ((layer === 0 ? 0.44 : 0.62) + wave);
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = layer === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(240,253,255,0.52)';
    ctx.lineWidth = Math.max(2.5, band * (layer === 0 ? 0.19 : 0.12));
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // 3. 細緻蕾絲泡沫點與輕柔泡泡圈（營造海浪退回時的蕾絲網紋感）
  let s = (variant + 1) * 7919;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 190; i++) {
    const a = rand() * Math.PI * 2;
    const t = 0.16 + rand() * 0.68;
    const rad = rIn + band * t;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    const br = Math.max(1.5, band * (0.045 + rand() * 0.10));
    const alpha = (1 - Math.abs(t - 0.48) * 1.9) * (0.35 + rand() * 0.45);
    if (alpha <= 0.04) continue;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, br, 0, Math.PI * 2);
    ctx.fill();
  }
  // 挖出細小透水孔洞讓泡沫更有蕾絲輕盈感
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 95; i++) {
    const a = rand() * Math.PI * 2;
    const t = 0.24 + rand() * 0.56;
    const rad = rIn + band * t;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    const hr = Math.max(1.2, band * (0.04 + rand() * 0.08));
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.arc(x, y, hr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  foamTexCache.set(key, tex);
  return tex;
}

/** 程式繪製水面陽光小閃光（柔和四角星芒） */
function makeSparkleTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  if (sparkleTexCache) return sparkleTexCache;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 28);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(232,253,255,0.72)');
  g.addColorStop(0.65, 'rgba(185,245,255,0.16)');
  g.addColorStop(1, 'rgba(185,245,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  // 細長四角陽光星芒
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(32, 4); ctx.quadraticCurveTo(34, 30, 60, 32);
  ctx.quadraticCurveTo(34, 34, 32, 60); ctx.quadraticCurveTo(30, 34, 4, 32);
  ctx.quadraticCurveTo(30, 30, 32, 4);
  ctx.fill();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  sparkleTexCache = tex;
  return tex;
}

/** 海浪：build(島的清單, world.json 的 island) 蓋一次；update(t) 每一格呼叫 */
export function createShoreWaves(scene, raw) {
  const cfg = { ...SHORE_DEFAULTS, ...(raw || {}) };
  const group = new THREE.Group();
  group.name = 'shore-waves';
  scene.add(group);
  const rings = [];
  const sparkles = [];

  return {
    build(islands, island) {
      group.clear();
      rings.length = 0;
      sparkles.length = 0;
      const base = island?.radius || 5.2;
      const sparkleTex = makeSparkleTexture();
      const sparkleGeo = new THREE.PlaneGeometry(0.65, 0.65);

      for (const def of islands || []) {
        const r = base * (def.size || 1);
        const shape = shapeFor(island, def.code); // 島的形狀（2026-12-12）
        const innerR = r * 0.96;
        // 寬度稍微加寬讓柔邊蕾絲泡沫有足夠舒展空間
        const outerR = innerR + Math.max(cfg.width * 2.1, r * 0.11);
        const innerFrac = innerR / outerR;

        for (let i = 0; i < cfg.rings; i++) {
          const geo = warpPositions(applyRingPlanarUV(new THREE.RingGeometry(innerR, outerR, Math.max(144, cfg.segments || 0)), outerR), shape, true); // 貼圖照圓算好再推成島的形狀，浪花才會跟著岸邊彎
          const foamTex = makeFoamRingTexture(innerFrac, i % 2);
          const mat = new THREE.MeshBasicMaterial({
            color: cfg.color,
            map: foamTex || null,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const m = new THREE.Mesh(geo, mat);
          m.rotation.x = -Math.PI / 2;
          const rot0 = shape ? 0 : i * 1.15 + def.position[0] * 0.03; // 不是圓的島：浪花不能轉，才會貼著岸邊
          m.rotation.z = rot0;
          m.position.set(def.position[0], cfg.height + i * 0.004, def.position[1]);
          m.raycast = () => {}; // 不擋點擊
          m.renderOrder = 2;
          group.add(m);
          // 每一圈錯開時間，每座島也錯開，自然不死板
          rings.push({ m, mat, rot0, wobble: shape ? 0 : 0.05, phase: i / cfg.rings + (def.position[0] * 0.013 + def.position[1] * 0.007) });
        }

        // 淺海陽光水面小閃光（圍繞每座島的淺水帶輕輕眨亮）
        if (sparkleTex) {
          const count = Math.max(12, Math.round(r * 0.85));
          for (let j = 0; j < count; j++) {
            const a = (j / count) * Math.PI * 2 + (def.position[0] * 0.02 + (j % 3) * 0.11);
            const dist = r * (1.06 + ((j * 37) % 19) / 19 * 0.30) * edgeK(shape, Math.sin(a), Math.cos(a));
            const sm = new THREE.MeshBasicMaterial({
              color: '#ffffff',
              map: sparkleTex,
              transparent: true,
              opacity: 0,
              depthWrite: false,
              side: THREE.DoubleSide,
            });
            const sp = new THREE.Mesh(sparkleGeo, sm);
            sp.rotation.x = -Math.PI / 2;
            sp.rotation.z = j * 0.7;
            sp.position.set(def.position[0] + Math.sin(a) * dist, cfg.height + 0.025, def.position[1] + Math.cos(a) * dist);
            sp.raycast = () => {};
            sp.renderOrder = 3;
            group.add(sp);
            const baseScale = 0.75 + ((j * 17) % 7) * 0.14;
            sparkles.push({ m: sp, mat: sm, baseScale, speed: 1.4 + ((j * 11) % 7) * 0.28, phase: j * 1.37 + def.position[1] * 0.05 });
          }
        }
      }
    },
    update(t) {
      // 推進拍岸（0 → 0.44 往岸邊推近並起浪花）→ 岸邊短暫綻放（0.44 → 0.56）→ 緩緩退回消散（0.56 → 1）
      for (const w of rings) {
        const k = ((t / cfg.period + w.phase) % 1 + 1) % 1;
        let s;
        let op;
        if (k < 0.44) {
          const u = k / 0.44;
          const ease = 1 - (1 - u) * (1 - u); // 先快後緩推進拍岸
          s = 1 + cfg.push * 0.92 * (1 - ease) - 0.014 * ease;
          op = cfg.opacity * Math.sin(u * Math.PI * 0.5);
        } else if (k < 0.56) {
          const u = (k - 0.44) / 0.12;
          s = 1 - 0.014 + 0.010 * u;
          op = cfg.opacity * (1 - 0.08 * u);
        } else {
          const u = (k - 0.56) / 0.44;
          const ease = u * u; // 溫柔退回海面
          s = 1 - 0.004 + cfg.push * 0.68 * ease;
          op = cfg.opacity * 0.92 * (1 - u) * (1 - u * 0.35);
        }
        w.m.scale.set(s, s, 1);
        w.m.rotation.z = w.rot0 + Math.sin(t * 0.35 + w.phase * 6.28) * w.wobble;
        w.mat.opacity = Math.max(0, Math.min(1, op));
        w.m.visible = w.mat.opacity > 0.01; // 看不見的就不畫（2026-12-22）
      }

      // 水面小閃光錯落眨亮
      for (const sp of sparkles) {
        const wave = Math.sin(t * sp.speed + sp.phase);
        const glint = wave > 0 ? Math.pow(wave, 5) : 0;
        sp.mat.opacity = glint * 0.85;
        sp.m.visible = glint > 0.02;
        const sc = sp.baseScale * (0.65 + glint * 0.65);
        sp.m.scale.set(sc, sc, 1);
      }
    },
  };
}

/** 足跡：step(位置, 面向, 在不在沙灘上走, 地面高度) 每一格呼叫；update(t) 讓舊的慢慢消失 */
export function createFootprints(scene, raw) {
  const cfg = { ...FOOTPRINT_DEFAULTS, ...(raw || {}) };
  const group = new THREE.Group();
  group.name = 'footprints';
  scene.add(group);
  const geo = new THREE.CircleGeometry(1, 12);
  const pool = [];
  let next = 0;
  let now = 0;
  let last = null; // 上一個腳印的位置
  let left = true;
  for (let i = 0; i < cfg.max; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(cfg.size[0], cfg.size[1], 1);
    m.visible = false;
    m.raycast = () => {};
    group.add(m);
    pool.push({ m, mat, born: -1 });
  }
  return {
    step(p, heading, active, y) {
      if (!active) { last = null; return; }
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < cfg.stride) return;
      last = { x: p.x, z: p.z };
      // 左右腳交替：往面向的左邊或右邊偏一點
      const sx = Math.cos(heading) * cfg.side * (left ? 1 : -1);
      const sz = -Math.sin(heading) * cfg.side * (left ? 1 : -1);
      left = !left;
      const f = pool[next];
      next = (next + 1) % pool.length;
      f.m.position.set(p.x + sx, y + 0.012, p.z + sz);
      f.m.rotation.z = heading; // 腳印長的那一邊朝走的方向
      f.m.visible = true;
      f.born = now;
      f.mat.opacity = cfg.opacity;
    },
    update(t) {
      now = t;
      for (const f of pool) {
        if (f.born < 0) continue;
        const age = t - f.born;
        if (age <= cfg.stay) continue;
        const k = (age - cfg.stay) / cfg.fade;
        if (k >= 1) { f.m.visible = false; f.born = -1; f.mat.opacity = 0; continue; }
        f.mat.opacity = cfg.opacity * (1 - k);
      }
    },
    clear() { for (const f of pool) { f.m.visible = false; f.born = -1; } last = null; },
    /** 檢查用：現在看得到幾個腳印 */
    count: () => pool.filter((f) => f.born >= 0).length,
  };
}

/**
 * 滑板在沙灘上的輪子痕跡（2026-12-13 家長試玩意見）：step(位置, 面向, 在不在沙灘上溜, 地面高度, 小公主大小) 每一格呼叫；
 * update(t) 讓舊的慢慢消失。每一段怎麼擺照 engine/skateboard.js 的 trackStep，數字在 config/toys.json 的 skateboard.tracks。
 */
export function createWheelTracks(scene, rules) {
  const cfg = rules;
  const group = new THREE.Group();
  group.name = 'wheel-tracks';
  scene.add(group);
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // 平躺在地上：寬是 x、長是 z
  const pool = [];
  let next = 0;
  let now = 0;
  let last = null;
  for (let i = 0; i < cfg.max; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.raycast = () => {};
    group.add(m);
    pool.push({ m, mat, born: -1 });
  }
  return {
    step(p, heading, active, y, scale = 1) {
      if (!active) { last = null; return; }
      const r = trackStep(last, p, heading, cfg, scale);
      last = r.last;
      for (const sg of r.segs) {
        const f = pool[next];
        next = (next + 1) % pool.length;
        f.m.position.set(sg.x, y + 0.011, sg.z);
        f.m.rotation.y = sg.angle;
        f.m.scale.set(sg.width, 1, sg.len + sg.width * 0.5); // 稍微長一點，接起來不會有縫
        f.m.visible = true;
        f.born = now;
        f.mat.opacity = cfg.opacity;
      }
    },
    update(t) {
      now = t;
      for (const f of pool) {
        if (f.born < 0) continue;
        const age = t - f.born;
        if (age <= cfg.stay) continue;
        const k = (age - cfg.stay) / cfg.fade;
        if (k >= 1) { f.m.visible = false; f.born = -1; f.mat.opacity = 0; continue; }
        f.mat.opacity = cfg.opacity * (1 - k);
      }
    },
    clear() { for (const f of pool) { f.m.visible = false; f.born = -1; } last = null; },
    /** 檢查用：現在看得到幾段 */
    count: () => pool.filter((f) => f.born >= 0).length,
  };
}
