// avatar/wardrobe.js
// 3D 小公主造型室紙娃娃部件建構器（2026-12-03 家長決定）：
//   - 全原創 Three.js 幾何組合（零外部模型、零版權素材）。
//   - 涵蓋：20 種 3D 髮型（支援自訂髮色與走路輕擺）、20 種眼鏡、20 種帽子／頭飾、
//     20 種上衣、20 種褲子／下身（長褲與吊帶褲隨膝蓋彎曲）、20 種套裝、20 種鞋子。
import * as THREE from 'three';
import { sealMat } from './seal.js';
import { shadeHex, mixHex } from './face-draw.js';

function capsuleGeo(radius, length, capSegs = 8, radialSegs = 12) {
  if (typeof THREE.CapsuleGeometry === 'function') {
    return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
  }
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, radialSegs);
}

function makeMatFactory() {
  const mats = new Map();
  return function mat(color, extra = {}) {
    const key = color + '|' + (extra.roughness ?? 0.72) + '|' + (extra.metalness ?? 0) + '|' + (extra.transparent ? 1 : 0) + '|' + (extra.opacity ?? 1) + '|' + (extra.side ?? '');
    if (!mats.has(key)) {
      mats.set(key, new THREE.MeshStandardMaterial({
        color,
        roughness: extra.roughness ?? 0.72,
        metalness: extra.metalness ?? 0,
        flatShading: false,
        ...extra,
      }));
    }
    return mats.get(key);
  };
}

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, sealMat(geo, material)); // 有開口的形狀兩面都畫，才不會破洞（avatar/seal.js）
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

/** 釋放卸下部件的幾何體與材質，避免多次換裝累積 GPU 記憶體 */
export function disposeTree(roots) {
  const list = Array.isArray(roots) ? roots : [roots];
  const geos = new Set();
  const mats = new Set();
  for (const r of list) {
    if (!r || typeof r.traverse !== 'function') continue;
    r.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
        else mats.add(o.material);
      }
    });
  }
  for (const g of geos) g.dispose?.();
  for (const m of mats) m.dispose?.();
}

/** 解析設定裡的顏色代號（支援 themeMain / themeSoft / themeDeep） */
export function resolveColor(token, theme = {}) {
  if (token === 'themeMain') return theme.main || '#f27ca0';
  if (token === 'themeSoft') return theme.soft || '#ffd4e2';
  if (token === 'themeDeep') return theme.deep || '#c94c78';
  return token || '#f27ca0';
}

function makeBow(matMain, matCenter, scale = 1) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const wing = mesh(new THREE.SphereGeometry(0.065, 10, 8), matMain, s * 0.072, 0, 0);
    wing.scale.set(1.35, 0.78, 0.45);
    wing.rotation.z = s * 0.22;
    g.add(wing);

    const tail = mesh(capsuleGeo(0.022, 0.09, 5, 8), matMain, s * 0.045, -0.085, -0.005);
    tail.scale.set(1.1, 1, 0.35);
    tail.rotation.z = s * 0.26;
    g.add(tail);
  }
  const knot = mesh(new THREE.SphereGeometry(0.036, 8, 6), matCenter);
  knot.scale.set(1, 0.9, 0.7);
  g.add(knot);
  g.scale.setScalar(scale);
  return g;
}

function makePleatedSkirtGeo(length = 0.52, bottomR = 0.54, pleats = 10, amp = 0.048) {
  const pts = [
    new THREE.Vector2(0.01, -length),
    new THREE.Vector2(bottomR * 0.9, -length - 0.01),
    new THREE.Vector2(bottomR, -length),
    new THREE.Vector2(bottomR * 0.86, -length * 0.72),
    new THREE.Vector2(bottomR * 0.65, -length * 0.42),
    new THREE.Vector2(0.24, -length * 0.16),
    new THREE.Vector2(0.185, 0.02),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  const pos = geo.attributes?.position;
  if (pos && typeof pos.getX === 'function') {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.05) {
        const t = Math.max(0, Math.min(1, (-y) / length));
        const ang = Math.atan2(z, x);
        const ripple = 1 + Math.sin(ang * pleats) * amp * t;
        pos.setXYZ(i, x * ripple, y, z * ripple);
      }
    }
    if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  }
  return geo;
}

// ============================================================
// 1. 20 種 3D 髮型（含走路擺動樞紐 hairBackPivot）
// ============================================================
export function buildHair3D(item, hairHex = '#7a4a32', theme = {}) {
  const style = item?.style || 'classic';
  const mat = makeMatFactory();
  const hairMain = mat(hairHex, { roughness: 0.56, metalness: 0.04 });
  const hairDeep = mat(shadeHex(hairHex, 0.78), { roughness: 0.62, metalness: 0.03 });
  const hairSoft = mat(mixHex(hairHex, '#fff0e0', 0.16), { roughness: 0.52, metalness: 0.05 });
  const tieMat = mat(theme.main || '#ff7ca8', { roughness: 0.55 });
  const tieSub = mat(theme.soft || '#ffe4ec', { roughness: 0.6 });

  const g = new THREE.Group();
  g.name = 'hair-' + style;

  // 基礎頭頂髮帽＋後腦填補（前緣抬高至額頭上方，讓 20 種眉毛完整露出來，後腦仍完全覆蓋不露白）
  const cap = mesh(new THREE.SphereGeometry(0.322, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.50), hairMain, 0, 0.035, -0.03);
  cap.scale.set(1.03, 0.98, 1.02);
  cap.rotation.x = -0.34;
  g.add(cap);

  const occiput = mesh(new THREE.SphereGeometry(0.305, 20, 14), hairDeep, 0, -0.02, -0.075);
  occiput.scale.set(1.0, 0.95, 0.92);
  g.add(occiput);

  // 前瀏海（統一改為可愛眉上瀏海，下緣收在眉毛上方，避免遮住 20 種眉毛造型）
  if (style === 'sidePony' || style === 'lowBun' || style === 'curlyLong') {
    // 優雅斜分眉上瀏海
    const sweeps = [
      { x: -0.04, y: 0.188, z: 0.224, r: 0.044, len: 0.095, rx: -0.60, ry: -0.18, rz: -0.52, m: hairSoft },
      { x: 0.085, y: 0.180, z: 0.218, r: 0.044, len: 0.085, rx: -0.58, ry: 0.26, rz: -0.28, m: hairMain },
      { x: -0.175, y: 0.148, z: 0.194, r: 0.046, len: 0.095, rx: -0.44, ry: -0.62, rz: -0.28, m: hairMain },
      { x: 0.180, y: 0.148, z: 0.194, r: 0.046, len: 0.095, rx: -0.44, ry: 0.62, rz: 0.24, m: hairMain },
    ];
    for (const b of sweeps) {
      const lock = mesh(capsuleGeo(b.r, b.len, 6, 10), b.m, b.x, b.y, b.z);
      lock.scale.set(1.12, 1, 0.54);
      lock.rotation.set(b.rx, b.ry, b.rz);
      g.add(lock);
    }
  } else if (style === 'straightLong' || style === 'braidCrown') {
    // 中分女神瀏海（中央微開露出額頭與完整雙眉）
    for (const s of [-1, 1]) {
      const l1 = mesh(capsuleGeo(0.045, 0.082, 6, 10), hairSoft, s * 0.098, 0.185, 0.218);
      l1.scale.set(1.08, 1, 0.54);
      l1.rotation.set(-0.58, s * 0.36, s * 0.45);
      g.add(l1);
      const l2 = mesh(capsuleGeo(0.046, 0.105, 6, 10), hairMain, s * 0.188, 0.145, 0.190);
      l2.scale.set(1.04, 1, 0.54);
      l2.rotation.set(-0.42, s * 0.66, s * 0.24);
      g.add(l2);
    }
  } else if (style === 'curlyShort') {
    // 蓬鬆羊毛捲眉上瀏海
    for (let i = -2; i <= 2; i++) {
      const puff = mesh(new THREE.SphereGeometry(0.060, 10, 8), i % 2 === 0 ? hairSoft : hairMain, i * 0.084, 0.205 - Math.abs(i) * 0.018, 0.222 - Math.abs(i) * 0.02);
      g.add(puff);
    }
  } else {
    // 空氣感五片眉上瀏海（完整露出眉毛與額頭弧線）
    const bangs = [
      { x: 0.0,    y: 0.186, z: 0.228, r: 0.043, len: 0.062, rx: -0.64, ry: 0,     rz: 0.04,  m: hairSoft },
      { x: -0.088, y: 0.178, z: 0.218, r: 0.044, len: 0.068, rx: -0.60, ry: -0.32, rz: -0.18, m: hairMain },
      { x: 0.088,  y: 0.178, z: 0.218, r: 0.044, len: 0.068, rx: -0.60, ry: 0.32,  rz: 0.18,  m: hairMain },
      { x: -0.175, y: 0.146, z: 0.194, r: 0.046, len: 0.092, rx: -0.44, ry: -0.64, rz: -0.26, m: hairMain },
      { x: 0.175,  y: 0.146, z: 0.194, r: 0.046, len: 0.092, rx: -0.44, ry: 0.64,  rz: 0.26,  m: hairMain },
    ];
    for (const b of bangs) {
      const lock = mesh(capsuleGeo(b.r, b.len, 6, 10), b.m, b.x, b.y, b.z);
      lock.scale.set(1.10, 1, 0.54);
      lock.rotation.set(b.rx, b.ry, b.rz);
      g.add(lock);
    }
  }

  // 兩側鬢髮（短髮與鮑伯自己處理，其餘都有柔和垂落鬢髮）
  if (style !== 'pixie' && style !== 'curlyShort' && style !== 'bob') {
    const sideLen = style === 'shoulderBob' ? 0.20 : 0.25;
    for (const s of [-1, 1]) {
      const sideLock = mesh(capsuleGeo(0.055, sideLen, 6, 10), hairMain, s * 0.285, -0.065, 0.085);
      sideLock.scale.set(0.82, 1.0, 0.92);
      sideLock.rotation.set(-0.08, 0, s * (style === 'shoulderBob' ? 0.12 : -0.08));
      g.add(sideLock);
      if (style !== 'shoulderBob') {
        const tip = mesh(new THREE.ConeGeometry(0.046, 0.11, 8), hairDeep, s * 0.275, -0.245, 0.095);
        tip.rotation.z = Math.PI - s * 0.14;
        g.add(tip);
      }
    }
  }

  // 動態後髮／馬尾樞紐
  const swayPivot = new THREE.Group();
  swayPivot.name = 'hairBack';
  swayPivot.position.set(0, -0.02, -0.14);
  g.add(swayPivot);

  const addBackLong = (lenScale = 1, wavy = false) => {
    const strands = [
      { x: 0.0,   y: -0.24 * lenScale, z: -0.12, r: 0.115, len: 0.34 * lenScale, rz: 0,     m: hairMain },
      { x: -0.14, y: -0.23 * lenScale, z: -0.09, r: 0.105, len: 0.31 * lenScale, rz: -0.10, m: hairMain },
      { x: 0.14,  y: -0.23 * lenScale, z: -0.09, r: 0.105, len: 0.31 * lenScale, rz: 0.10,  m: hairMain },
      { x: -0.24, y: -0.20 * lenScale, z: -0.03, r: 0.092, len: 0.25 * lenScale, rz: -0.18, m: hairDeep },
      { x: 0.24,  y: -0.20 * lenScale, z: -0.03, r: 0.092, len: 0.25 * lenScale, rz: 0.18,  m: hairDeep },
      { x: 0.0,   y: -0.28 * lenScale, z: -0.04, r: 0.15,  len: 0.26 * lenScale, rz: 0,     m: hairDeep },
    ];
    for (const st of strands) {
      const msh = mesh(capsuleGeo(st.r, st.len, 7, 10), st.m, st.x, st.y, st.z);
      msh.scale.set(1.05, 1, 0.62);
      msh.rotation.z = st.rz;
      swayPivot.add(msh);
    }
    if (wavy) {
      for (const x of [-0.22, -0.08, 0.08, 0.22]) {
        swayPivot.add(mesh(new THREE.SphereGeometry(0.095, 10, 8), hairSoft, x, -0.42 * lenScale, -0.09));
        swayPivot.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), hairMain, x * 0.9, -0.52 * lenScale, -0.06));
      }
    }
  };

  const addBraid = (parent, x, y, z, rz, count = 6, r0 = 0.068) => {
    const bg = new THREE.Group();
    bg.position.set(x, y, z);
    bg.rotation.z = rz;
    for (let i = 0; i < count; i++) {
      const r = r0 * (1 - i * 0.08);
      const b = mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 === 0 ? hairMain : hairSoft, (i % 2 === 0 ? -1 : 1) * 0.014, -i * (r0 * 1.35), 0);
      b.scale.set(1.08, 0.9, 0.85);
      bg.add(b);
    }
    const endY = -count * (r0 * 1.35);
    bg.add(mesh(new THREE.TorusGeometry(r0 * 0.55, 0.016, 6, 12), tieMat, 0, endY + 0.03, 0));
    const tip = mesh(new THREE.ConeGeometry(r0 * 0.6, 0.11, 8), hairDeep, 0, endY - 0.04, 0);
    tip.rotation.z = Math.PI;
    bg.add(tip);
    parent.add(bg);
  };

  switch (style) {
    case 'ponytail': {
      const tie = mesh(new THREE.TorusGeometry(0.085, 0.024, 8, 16), tieMat, 0, 0.20, -0.14);
      tie.rotation.x = 0.7;
      swayPivot.add(tie);
      const tail = mesh(capsuleGeo(0.11, 0.36, 8, 12), hairMain, 0, 0.02, -0.28);
      tail.rotation.x = 0.42;
      swayPivot.add(tail);
      const tip = mesh(new THREE.ConeGeometry(0.10, 0.22, 10), hairSoft, 0, -0.24, -0.37);
      tip.rotation.x = Math.PI + 0.2;
      swayPivot.add(tip);
      break;
    }
    case 'twintails': {
      for (const s of [-1, 1]) {
        const tie = mesh(new THREE.TorusGeometry(0.068, 0.02, 8, 14), tieMat, s * 0.31, 0.14, 0.02);
        tie.rotation.y = Math.PI / 2;
        swayPivot.add(tie);
        const t1 = mesh(capsuleGeo(0.09, 0.34, 8, 10), hairMain, s * 0.37, -0.06, -0.02);
        t1.rotation.z = s * 0.22;
        swayPivot.add(t1);
        const t2 = mesh(new THREE.ConeGeometry(0.085, 0.18, 10), hairSoft, s * 0.43, -0.31, -0.02);
        t2.rotation.z = Math.PI + s * 0.18;
        swayPivot.add(t2);
      }
      break;
    }
    case 'bun': {
      const bun = mesh(new THREE.SphereGeometry(0.155, 16, 12), hairMain, 0, 0.34, -0.08);
      bun.scale.set(1.06, 0.92, 1.02);
      g.add(bun);
      const band = mesh(new THREE.TorusGeometry(0.135, 0.022, 8, 18), tieMat, 0, 0.26, -0.08);
      band.rotation.x = Math.PI / 2 - 0.15;
      g.add(band);
      break;
    }
    case 'doubleBun': {
      for (const s of [-1, 1]) {
        g.add(mesh(new THREE.SphereGeometry(0.13, 14, 12), hairMain, s * 0.24, 0.27, -0.03));
        const band = mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 14), tieMat, s * 0.22, 0.22, -0.03);
        band.rotation.set(Math.PI / 2, 0, s * 0.5);
        g.add(band);
      }
      break;
    }
    case 'bob': {
      // 乖巧學生鮑伯：左右兩側順著臉頰往耳下內收，後腦勺圓潤齊耳短髮（完全不遮下巴！）
      for (const s of [-1, 1]) {
        const cheek = mesh(capsuleGeo(0.072, 0.18, 8, 12), hairMain, s * 0.285, -0.04, 0.03);
        cheek.scale.set(0.86, 1.0, 1.18);
        cheek.rotation.set(-0.06, s * -0.18, s * 0.14);
        g.add(cheek);
        const sideBack = mesh(capsuleGeo(0.085, 0.17, 8, 12), hairMain, s * 0.235, -0.06, -0.12);
        sideBack.scale.set(0.95, 1.0, 1.05);
        sideBack.rotation.z = s * 0.10;
        g.add(sideBack);
        const inwardTip = mesh(new THREE.SphereGeometry(0.076, 12, 10), hairSoft, s * 0.248, -0.175, 0.02);
        inwardTip.scale.set(0.92, 0.78, 1.12);
        g.add(inwardTip);
      }
      // 後腦勺圓弧齊短髮層（嚴格留在後腦 z < -0.12，不會跑到臉前面）
      const backStrands = [
        { x: 0.0,   y: -0.09, z: -0.24, r: 0.125, len: 0.15, rz: 0,     m: hairMain },
        { x: -0.14, y: -0.09, z: -0.21, r: 0.115, len: 0.15, rz: -0.08, m: hairMain },
        { x: 0.14,  y: -0.09, z: -0.21, r: 0.115, len: 0.15, rz: 0.08,  m: hairMain },
      ];
      for (const st of backStrands) {
        const b = mesh(capsuleGeo(st.r, st.len, 8, 12), st.m, st.x, st.y, st.z);
        b.scale.set(1.05, 1.0, 0.78);
        b.rotation.set(0.18, 0, st.rz);
        g.add(b);
      }
      break;
    }
    case 'shoulderBob': {
      addBackLong(0.55, false);
      for (const s of [-1, 1]) {
        const curl = mesh(new THREE.SphereGeometry(0.095, 12, 10), hairSoft, s * 0.27, -0.22, 0.02);
        curl.scale.set(0.95, 0.85, 1.1);
        g.add(curl);
      }
      break;
    }
    case 'sideBraid': {
      addBraid(swayPivot, 0.24, -0.04, 0.08, 0.14, 6, 0.072);
      break;
    }
    case 'twinBraids': {
      for (const s of [-1, 1]) {
        addBraid(swayPivot, s * 0.26, -0.04, 0.04, s * 0.12, 5, 0.064);
      }
      break;
    }
    case 'halfUp': {
      addBackLong(0.95, false);
      const topBun = mesh(new THREE.SphereGeometry(0.11, 12, 10), hairSoft, 0, 0.23, -0.18);
      g.add(topBun);
      const bow = makeBow(tieMat, tieSub, 0.72);
      bow.position.set(0, 0.21, -0.27);
      bow.rotation.y = Math.PI;
      g.add(bow);
      break;
    }
    case 'lowBun': {
      const bun = mesh(new THREE.SphereGeometry(0.145, 14, 12), hairDeep, 0, -0.16, -0.26);
      bun.scale.set(1.12, 0.88, 0.95);
      g.add(bun);
      const pin = mesh(capsuleGeo(0.014, 0.26, 4, 8), tieMat, 0, -0.14, -0.27);
      pin.rotation.z = 1.25;
      g.add(pin);
      break;
    }
    case 'pixie': {
      // 俏麗精靈短髮：後腦貼合短層次＋微翹小毛尖
      for (let i = -2; i <= 2; i++) {
        const spike = mesh(new THREE.ConeGeometry(0.055, 0.12, 8), i % 2 === 0 ? hairSoft : hairMain, i * 0.09, -0.14, -0.24 + Math.abs(i) * 0.04);
        spike.rotation.x = Math.PI - 0.35;
        g.add(spike);
      }
      break;
    }
    case 'lowTwins': {
      for (const s of [-1, 1]) {
        const tie = mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 12), tieMat, s * 0.25, -0.12, -0.02);
        tie.rotation.y = Math.PI / 2;
        swayPivot.add(tie);
        const tail = mesh(capsuleGeo(0.085, 0.26, 6, 10), hairMain, s * 0.28, -0.28, -0.02);
        tail.rotation.z = s * 0.14;
        swayPivot.add(tail);
      }
      break;
    }
    case 'curlyLong': {
      addBackLong(1.15, true);
      break;
    }
    case 'curlyShort': {
      const coords = [
        [-0.28, 0.04, 0.02], [0.28, 0.04, 0.02],
        [-0.29, -0.10, -0.04], [0.29, -0.10, -0.04],
        [-0.18, -0.15, -0.20], [0.18, -0.15, -0.20],
        [0, -0.16, -0.25], [-0.14, 0.22, -0.16], [0.14, 0.22, -0.16],
      ];
      coords.forEach(([x, y, z], idx) => {
        g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10), idx % 2 === 0 ? hairMain : hairSoft, x, y, z));
      });
      break;
    }
    case 'straightLong': {
      addBackLong(1.22, false);
      break;
    }
    case 'sidePony': {
      const tie = mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 14), tieMat, 0.29, 0.10, -0.02);
      tie.rotation.y = Math.PI / 2;
      swayPivot.add(tie);
      const t = mesh(capsuleGeo(0.105, 0.36, 8, 12), hairMain, 0.35, -0.10, -0.04);
      t.rotation.z = 0.22;
      swayPivot.add(t);
      break;
    }
    case 'bubbleTwins': {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const r = 0.092 - i * 0.012;
          swayPivot.add(mesh(new THREE.SphereGeometry(r, 12, 10), i % 2 === 0 ? hairMain : hairSoft, s * (0.31 + i * 0.02), 0.06 - i * 0.135, -0.02));
          if (i < 3) {
            const band = mesh(new THREE.TorusGeometry(r * 0.68, 0.015, 6, 12), tieMat, s * (0.32 + i * 0.02), -0.01 - i * 0.135, -0.02);
            band.rotation.x = Math.PI / 2;
            swayPivot.add(band);
          }
        }
      }
      break;
    }
    case 'bowBun': {
      const bow = makeBow(hairSoft, hairDeep, 1.8);
      bow.position.set(0, 0.34, -0.05);
      g.add(bow);
      addBackLong(0.75, false);
      break;
    }
    case 'braidCrown': {
      addBackLong(1.08, true);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.add(mesh(new THREE.SphereGeometry(0.052, 8, 6), i % 2 === 0 ? hairSoft : hairMain, Math.sin(a) * 0.27, 0.22, Math.cos(a) * 0.26));
      }
      break;
    }
    default: // classic
      addBackLong(1.0, false);
  }

  return { object: g, pivot: swayPivot };
}

// ============================================================
// 2. 20 種 3D 眼鏡（glasses 插槽，掛在 head）
// ============================================================
export function buildGlasses3D(item) {
  if (!item) return null;
  const style = item.style || 'round';
  const mat = makeMatFactory();
  const frameMat = mat(item.c1 || '#2f2c34', { roughness: 0.32, metalness: 0.35 });
  const lensMat = mat(item.lens || '#e8f6ff', {
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: item.alpha ?? 0.25,
    ...(THREE.DoubleSide !== undefined ? { side: THREE.DoubleSide } : {}),
  });

  const g = new THREE.Group();
  g.name = 'glasses-' + style;
  const z = 0.295;
  const y = -0.018;
  const dx = 0.112;

  // 鼻樑橋
  if (style !== 'monocle') {
    const bridge = mesh(capsuleGeo(0.008, 0.055, 4, 6), frameMat, 0, y + 0.012, z + 0.015);
    bridge.rotation.z = Math.PI / 2;
    g.add(bridge);
  }

  // 左右鏡腳
  const sides = style === 'monocle' ? [1] : [-1, 1];
  for (const s of sides) {
    const temple = mesh(capsuleGeo(0.007, 0.24, 4, 6), frameMat, s * 0.225, y + 0.012, 0.15);
    temple.rotation.x = Math.PI / 2;
    temple.rotation.y = s * -0.14;
    g.add(temple);

    const eyeG = new THREE.Group();
    eyeG.position.set(s * dx, y, z);
    eyeG.rotation.y = s * 0.24;

    if (style === 'square' || style === 'shades') {
      const w = style === 'shades' ? 0.135 : 0.118;
      const h = style === 'shades' ? 0.095 : 0.092;
      const bar = (bx, by, bw, bh) => mesh(new THREE.BoxGeometry(bw, bh, 0.016), frameMat, bx, by, 0);
      eyeG.add(bar(0, h / 2, w, 0.016));
      eyeG.add(bar(0, -h / 2, w, 0.016));
      eyeG.add(bar(-w / 2, 0, 0.016, h));
      eyeG.add(bar(w / 2, 0, 0.016, h));
      eyeG.add(mesh(new THREE.PlaneGeometry(w - 0.012, h - 0.012), lensMat, 0, 0, -0.002));
    } else if (style === 'heart') {
      for (const hs of [-1, 1]) {
        const lobe = mesh(new THREE.TorusGeometry(0.036, 0.010, 6, 14), frameMat, hs * 0.025, 0.016, 0);
        eyeG.add(lobe);
      }
      const bot = mesh(new THREE.ConeGeometry(0.056, 0.075, 4), lensMat, 0, -0.018, -0.002);
      bot.rotation.z = Math.PI;
      bot.scale.set(1.15, 1, 0.12);
      eyeG.add(bot);
      const lens = mesh(new THREE.CircleGeometry(0.054, 14), lensMat, 0, 0.008, -0.002);
      eyeG.add(lens);
    } else if (style === 'star' || style === 'flower') {
      const segs = style === 'star' ? 5 : 6;
      const ring = mesh(new THREE.TorusGeometry(0.062, 0.012, 6, segs), frameMat);
      eyeG.add(ring);
      eyeG.add(mesh(new THREE.CircleGeometry(0.056, segs), lensMat, 0, 0, -0.002));
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = mesh(new THREE.SphereGeometry(0.018, 6, 6), frameMat, Math.cos(a) * 0.066, Math.sin(a) * 0.066, 0.003);
        eyeG.add(p);
      }
    } else if (style === 'catEye' || style === 'butterfly') {
      const ring = mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 18), frameMat);
      ring.scale.set(1.18, style === 'butterfly' ? 1.05 : 0.85, 1);
      ring.rotation.z = s * 0.22;
      eyeG.add(ring);
      const wing = mesh(new THREE.ConeGeometry(0.024, 0.055, 6), frameMat, s * 0.068, 0.042, 0.002);
      wing.rotation.z = s * -0.9;
      eyeG.add(wing);
      const lens = mesh(new THREE.CircleGeometry(0.054, 16), lensMat, 0, 0, -0.002);
      lens.scale.set(1.16, style === 'butterfly' ? 1.0 : 0.82, 1);
      eyeG.add(lens);
    } else if (style === 'halfRim') {
      const arc = mesh(new THREE.TorusGeometry(0.06, 0.011, 8, 18, Math.PI), frameMat, 0, 0.005, 0);
      eyeG.add(arc);
      eyeG.add(mesh(new THREE.CircleGeometry(0.055, 16), lensMat, 0, 0, -0.002));
    } else if (style === 'goggles') {
      const cup = mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 16, 1, true), frameMat, 0, 0, -0.01);
      cup.rotation.x = Math.PI / 2;
      eyeG.add(cup);
      eyeG.add(mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 18), frameMat, 0, 0, 0.01));
      eyeG.add(mesh(new THREE.CircleGeometry(0.062, 16), lensMat, 0, 0, 0.005));
    } else if (style === 'hex' || style === 'aviator') {
      const segs = style === 'hex' ? 6 : 16;
      const ring = mesh(new THREE.TorusGeometry(0.062, 0.009, 8, segs), frameMat);
      if (style === 'aviator') ring.scale.set(1.12, 0.94, 1);
      eyeG.add(ring);
      const lens = mesh(new THREE.CircleGeometry(0.058, segs), lensMat, 0, 0, -0.002);
      if (style === 'aviator') lens.scale.set(1.12, 0.94, 1);
      eyeG.add(lens);
    } else {
      // round / monocle
      const ring = mesh(new THREE.TorusGeometry(0.062, 0.010, 8, 20), frameMat);
      eyeG.add(ring);
      eyeG.add(mesh(new THREE.CircleGeometry(0.058, 18), lensMat, 0, 0, -0.002));
      if (style === 'monocle') {
        const chain = mesh(capsuleGeo(0.004, 0.14, 4, 6), frameMat, 0.058, -0.08, -0.01);
        chain.rotation.z = 0.25;
        eyeG.add(chain);
      }
    }
    g.add(eyeG);
  }
  return g;
}

// ============================================================
// 3. 20 種 3D 帽子與頭飾（headwear 插槽，掛在 head）
// ============================================================
export function buildHat3D(item, theme = {}) {
  if (!item) return null;
  const style = item.style || 'crown';
  const mat = makeMatFactory();
  const c1 = resolveColor(item.c1, theme);
  const c2 = resolveColor(item.c2, theme);
  const c3 = resolveColor(item.c3, theme);
  const m1 = mat(c1, { roughness: style === 'crown' || style === 'tiara' || style === 'halo' ? 0.28 : 0.65, metalness: style === 'crown' || style === 'tiara' || style === 'halo' ? 0.45 : 0.04 });
  const m2 = mat(c2, { roughness: 0.45, metalness: 0.1 });
  const m3 = mat(c3, { roughness: 0.55 });

  const g = new THREE.Group();
  g.name = 'hat-' + style;

  switch (style) {
    case 'beret': {
      g.position.set(0.04, 0.30, -0.01);
      g.rotation.z = -0.22;
      const puff = mesh(new THREE.SphereGeometry(0.28, 20, 14), m1, 0, 0.02, 0);
      puff.scale.set(1.12, 0.44, 1.08);
      g.add(puff);
      g.add(mesh(capsuleGeo(0.015, 0.05, 4, 8), m3, 0, 0.14, 0));
      const band = mesh(new THREE.TorusGeometry(0.24, 0.026, 8, 22), m3, 0, -0.03, 0);
      band.rotation.x = Math.PI / 2;
      g.add(band);
      break;
    }
    case 'straw': {
      g.position.set(0, 0.29, -0.02);
      g.rotation.x = -0.08;
      const brim = mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.03, 28), m1, 0, 0, 0);
      g.add(brim);
      g.add(mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.18, 22), m1, 0, 0.09, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.258, 0.268, 0.045, 22), m2, 0, 0.04, 0));
      const bow = makeBow(m2, m3, 0.85);
      bow.position.set(0.23, 0.05, 0.12);
      bow.rotation.y = 0.8;
      g.add(bow);
      break;
    }
    case 'wizard': {
      g.position.set(0, 0.28, -0.02);
      g.rotation.x = -0.1;
      g.add(mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 26), m1, 0, 0, 0));
      const cone = mesh(new THREE.ConeGeometry(0.24, 0.50, 20), m1, 0, 0.25, -0.02);
      cone.rotation.x = -0.14;
      g.add(cone);
      g.add(mesh(new THREE.CylinderGeometry(0.235, 0.25, 0.055, 20), m2, 0, 0.04, 0));
      g.add(mesh(new THREE.OctahedronGeometry(0.045, 0), m2, 0, 0.16, 0.19));
      break;
    }
    case 'bunnyEars': {
      const band = mesh(new THREE.TorusGeometry(0.29, 0.022, 8, 24, Math.PI), m3, 0, 0.05, 0.02);
      g.add(band);
      for (const s of [-1, 1]) {
        const ear = mesh(capsuleGeo(0.055, 0.24, 8, 12), m1, s * 0.13, 0.44, 0.02);
        ear.scale.set(1, 1, 0.55);
        ear.rotation.z = s * -0.18;
        g.add(ear);
        const inner = mesh(capsuleGeo(0.032, 0.18, 6, 10), m2, s * 0.13, 0.43, 0.046);
        inner.scale.set(1, 1, 0.4);
        inner.rotation.z = s * -0.18;
        g.add(inner);
      }
      break;
    }
    case 'catEars': {
      const band = mesh(new THREE.TorusGeometry(0.295, 0.02, 8, 24, Math.PI), m1, 0, 0.05, 0.02);
      g.add(band);
      for (const s of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.095, 0.19, 4), m1, s * 0.19, 0.34, 0.03);
        ear.rotation.z = s * -0.32;
        ear.rotation.y = Math.PI / 4;
        g.add(ear);
        const inner = mesh(new THREE.ConeGeometry(0.055, 0.12, 4), m2, s * 0.185, 0.33, 0.06);
        inner.rotation.z = s * -0.32;
        inner.rotation.y = Math.PI / 4;
        g.add(inner);
      }
      g.add(mesh(new THREE.SphereGeometry(0.028, 8, 6), m3, 0, 0.34, 0.03));
      break;
    }
    case 'bigBow': {
      const band = mesh(new THREE.TorusGeometry(0.295, 0.02, 8, 24, Math.PI), m3, 0, 0.05, 0.02);
      g.add(band);
      const bow = makeBow(m1, m2, 1.9);
      bow.position.set(0, 0.36, 0.06);
      g.add(bow);
      break;
    }
    case 'cap': {
      g.position.set(0, 0.25, 0);
      const dome = mesh(new THREE.SphereGeometry(0.32, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), m1, 0, -0.12, -0.01);
      g.add(dome);
      const visor = mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.024, 18, 1, false, -Math.PI * 0.45, Math.PI * 0.9), m3, 0, -0.08, 0.19);
      visor.rotation.x = 0.16;
      g.add(visor);
      g.add(mesh(new THREE.SphereGeometry(0.032, 8, 6), m2, 0, 0.21, -0.01));
      break;
    }
    case 'flowerCrown': {
      g.position.set(0, 0.25, 0);
      const vine = mesh(new THREE.TorusGeometry(0.285, 0.022, 8, 24), m1, 0, 0, 0);
      vine.rotation.x = Math.PI / 2;
      g.add(vine);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const fl = mesh(new THREE.SphereGeometry(0.048, 8, 6), i % 2 === 0 ? m2 : m3, Math.sin(a) * 0.29, 0.02, Math.cos(a) * 0.29);
        fl.scale.set(1, 0.6, 1);
        g.add(fl);
      }
      break;
    }
    case 'sailorHat': {
      g.position.set(0, 0.30, 0.02);
      g.rotation.x = 0.14;
      g.add(mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.11, 20), m1, 0, 0.04, 0));
      const brim = mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 22), m2, 0, -0.01, 0);
      brim.rotation.x = Math.PI / 2;
      g.add(brim);
      g.add(mesh(new THREE.SphereGeometry(0.034, 8, 6), m3, 0, 0.05, 0.22));
      break;
    }
    case 'beanie': {
      g.position.set(0, 0.20, -0.01);
      g.add(mesh(new THREE.SphereGeometry(0.325, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), m1, 0, -0.07, 0));
      const cuff = mesh(new THREE.TorusGeometry(0.30, 0.045, 8, 24), m2, 0, -0.04, 0);
      cuff.rotation.x = Math.PI / 2;
      g.add(cuff);
      g.add(mesh(new THREE.SphereGeometry(0.085, 12, 10), m2, 0, 0.29, -0.02));
      break;
    }
    case 'miniTopHat': {
      g.position.set(0.14, 0.31, 0.04);
      g.rotation.z = -0.32;
      g.add(mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 20), m1, 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.12, 0.105, 0.17, 18), m1, 0, 0.09, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.112, 0.11, 0.038, 18), m2, 0, 0.03, 0));
      g.add(mesh(new THREE.SphereGeometry(0.03, 8, 6), m3, 0.08, 0.04, 0.08));
      break;
    }
    case 'chefHat': {
      g.position.set(0, 0.28, -0.01);
      g.add(mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.12, 20), m1, 0, 0.04, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.03, 20), m2, 0, 0.0, 0));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(mesh(new THREE.SphereGeometry(0.13, 12, 10), m1, Math.sin(a) * 0.12, 0.19, Math.cos(a) * 0.12));
      }
      g.add(mesh(new THREE.SphereGeometry(0.16, 12, 10), m1, 0, 0.24, 0));
      break;
    }
    case 'bearHat': {
      g.position.set(0, 0.20, -0.01);
      g.add(mesh(new THREE.SphereGeometry(0.325, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), m1, 0, -0.07, 0));
      for (const s of [-1, 1]) {
        g.add(mesh(new THREE.SphereGeometry(0.095, 12, 10), m1, s * 0.22, 0.20, 0.02));
        g.add(mesh(new THREE.SphereGeometry(0.056, 10, 8), m2, s * 0.22, 0.20, 0.065));
      }
      break;
    }
    case 'tiara': {
      g.position.set(0, 0.27, 0.08);
      g.rotation.x = 0.22;
      const arc = mesh(new THREE.TorusGeometry(0.20, 0.018, 8, 22, Math.PI), m1, 0, 0, 0);
      arc.rotation.x = Math.PI / 2;
      arc.rotation.z = Math.PI;
      g.add(arc);
      for (let i = -2; i <= 2; i++) {
        const h = 0.13 - Math.abs(i) * 0.025;
        g.add(mesh(new THREE.ConeGeometry(0.022, h, 6), m1, i * 0.055, h * 0.45, 0.16 - Math.abs(i) * 0.02));
      }
      g.add(mesh(new THREE.OctahedronGeometry(0.044, 0), m2, 0, 0.07, 0.18));
      break;
    }
    case 'bucket': {
      g.position.set(0, 0.26, -0.01);
      g.add(mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.15, 22), m1, 0, 0.06, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.29, 0.41, 0.09, 24, 1, true), m1, 0, -0.04, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.285, 0.292, 0.032, 22), m2, 0, 0.0, 0));
      break;
    }
    case 'detective': {
      g.position.set(0, 0.24, -0.01);
      g.add(mesh(new THREE.SphereGeometry(0.32, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), m1, 0, -0.10, 0));
      for (const s of [-1, 1]) {
        const v = mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.024, 14, 1, false, -Math.PI * 0.4, Math.PI * 0.8), m2, 0, -0.06, s * 0.20);
        if (s < 0) v.rotation.y = Math.PI;
        g.add(v);
      }
      g.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), m2, 0, 0.22, 0));
      break;
    }
    case 'halo': {
      const ring = mesh(new THREE.TorusGeometry(0.21, 0.024, 10, 28), m1, 0, 0.46, -0.01);
      ring.rotation.x = Math.PI / 2 - 0.12;
      g.add(ring);
      break;
    }
    case 'unicorn': {
      const band = mesh(new THREE.TorusGeometry(0.295, 0.02, 8, 24, Math.PI), m2, 0, 0.05, 0.02);
      g.add(band);
      const horn = mesh(new THREE.ConeGeometry(0.045, 0.25, 10), m1, 0, 0.44, 0.06);
      horn.rotation.x = 0.25;
      g.add(horn);
      for (const s of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.065, 0.14, 6), m2, s * 0.15, 0.34, 0.03);
        ear.rotation.z = s * -0.35;
        g.add(ear);
      }
      break;
    }
    case 'headphones': {
      const band = mesh(new THREE.TorusGeometry(0.32, 0.024, 8, 24, Math.PI), m1, 0, 0.03, 0);
      g.add(band);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.065, 16), m1, s * 0.325, -0.01, 0);
        cup.rotation.z = Math.PI / 2;
        g.add(cup);
        const pad = mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), m2, s * 0.30, -0.01, 0);
        pad.rotation.y = Math.PI / 2;
        g.add(pad);
      }
      break;
    }
    default: { // crown (經典黃金小皇冠)
      g.position.set(0, 0.30, 0.03);
      g.rotation.x = 0.10;
      const goldMat = mat(c1, { roughness: 0.30, metalness: 0.45, ...(THREE.DoubleSide !== undefined ? { side: THREE.DoubleSide } : {}) });
      const pearlMat = mat(c3, { roughness: 0.25, metalness: 0.25 });
      const gemMat = mat(c2, { roughness: 0.18, metalness: 0.15 });
      const rim = mesh(new THREE.TorusGeometry(0.142, 0.022, 10, 24), goldMat, 0, 0, 0);
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      g.add(mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.075, 20, 1, true), goldMat, 0, 0.035, 0));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const h = 0.085 + Math.max(0, Math.cos(a)) * 0.055;
        const sx = Math.sin(a) * 0.148;
        const sz = Math.cos(a) * 0.148;
        g.add(mesh(new THREE.ConeGeometry(0.032, h, 8), goldMat, sx, 0.068 + h * 0.45, sz));
        g.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), pearlMat, sx, 0.068 + h, sz));
      }
      const gem = mesh(new THREE.OctahedronGeometry(0.042, 0), gemMat, 0, 0.048, 0.158);
      gem.scale.set(0.85, 1.15, 0.55);
      g.add(gem);
    }
  }
  return g;
}

// ============================================================
// 4. 20 種 3D 上衣（掛在 torso, armL, armR, forearmL?, forearmR?）
// ============================================================
export function buildTop3D(item, theme = {}) {
  const style = item?.style || 'classic';
  const mat = makeMatFactory();
  const c1 = resolveColor(item?.c1, theme);
  const c2 = resolveColor(item?.c2, theme);
  const c3 = resolveColor(item?.c3, theme);
  const m1 = mat(c1, { roughness: 0.74 });
  const m2 = mat(c2, { roughness: 0.72 });
  const m3 = mat(c3, { roughness: 0.70 });
  const whiteMat = mat('#fffafd', { roughness: 0.78 });

  const bodice = new THREE.Group();
  bodice.name = 'top-' + style;

  const isWide = style === 'hoodie' || style === 'sweater' || style === 'jacket' || style === 'varsity';
  const pts = [
    new THREE.Vector2(isWide ? 0.21 : 0.185, 0.0),
    new THREE.Vector2(isWide ? 0.205 : 0.175, 0.12),
    new THREE.Vector2(isWide ? 0.215 : 0.192, 0.28),
    new THREE.Vector2(isWide ? 0.175 : 0.158, 0.40),
    new THREE.Vector2(0.09, 0.43),
  ];
  bodice.add(mesh(new THREE.LatheGeometry(pts, 20), m1, 0, 0, 0));

  // 上衣裝飾細節
  if (style === 'classic' || style === 'blouse' || style === 'puff') {
    const panel = mesh(capsuleGeo(0.055, 0.18, 6, 10), style === 'classic' ? whiteMat : m2, 0, 0.22, 0.14);
    panel.scale.set(1.15, 1, 0.35);
    bodice.add(panel);
    for (const s of [-1, 1]) {
      const collar = mesh(new THREE.SphereGeometry(0.075, 10, 8), style === 'classic' ? whiteMat : m2, s * 0.065, 0.39, 0.075);
      collar.scale.set(1.15, 0.42, 0.85);
      collar.rotation.z = s * -0.22;
      bodice.add(collar);
    }
    const bow = makeBow(m2, m3, 0.58);
    bow.position.set(0, 0.34, 0.18);
    bodice.add(bow);
  } else if (style === 'sailorTop') {
    // 水手大方領＋領結
    const backFlap = mesh(new THREE.BoxGeometry(0.32, 0.22, 0.04), m2, 0, 0.30, -0.175);
    bodice.add(backFlap);
    const vFront = mesh(new THREE.ConeGeometry(0.13, 0.18, 4), m2, 0, 0.33, 0.145);
    vFront.rotation.z = Math.PI;
    vFront.scale.set(1, 1, 0.3);
    bodice.add(vFront);
    const bow = makeBow(m3, m2, 0.65);
    bow.position.set(0, 0.26, 0.195);
    bodice.add(bow);
  } else if (style === 'hoodie') {
    // 背後小帽子＋胸前口袋＋抽繩
    const hood = mesh(new THREE.SphereGeometry(0.14, 14, 10), m1, 0, 0.38, -0.15);
    hood.scale.set(1.15, 0.85, 0.9);
    bodice.add(hood);
    const pocket = mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), m3, 0, 0.10, 0.195);
    bodice.add(pocket);
    for (const s of [-1, 1]) {
      bodice.add(mesh(capsuleGeo(0.01, 0.12, 4, 6), m2, s * 0.05, 0.30, 0.205));
    }
  } else if (style === 'jacket' || style === 'cardigan' || style === 'varsity') {
    const inner = mesh(capsuleGeo(0.062, 0.28, 6, 10), m2, 0, 0.20, 0.16);
    inner.scale.set(1.1, 1, 0.32);
    bodice.add(inner);
    for (let i = 0; i < 3; i++) {
      bodice.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), m3, 0.065, 0.10 + i * 0.10, 0.205));
    }
    const hem = mesh(new THREE.TorusGeometry(0.205, 0.024, 6, 20), m3, 0, 0.02, 0);
    hem.rotation.x = Math.PI / 2;
    bodice.add(hem);
  } else if (style === 'vest') {
    const shirt = mesh(new THREE.TorusGeometry(0.11, 0.026, 8, 18), m2, 0, 0.41, 0);
    shirt.rotation.x = Math.PI / 2;
    bodice.add(shirt);
    const tie = mesh(new THREE.ConeGeometry(0.036, 0.22, 4), m3, 0, 0.24, 0.195);
    tie.rotation.z = Math.PI;
    tie.scale.set(1, 1, 0.35);
    bodice.add(tie);
  } else if (style === 'stripe' || style === 'sweater') {
    for (let i = 0; i < 3; i++) {
      const band = mesh(new THREE.CylinderGeometry(0.206 - i * 0.008, 0.208 - i * 0.008, 0.036, 20), m2, 0, 0.10 + i * 0.11, 0);
      bodice.add(band);
    }
  } else if (style === 'capelet') {
    const cape = mesh(new THREE.ConeGeometry(0.32, 0.30, 20, 1, true), m1, 0, 0.28, -0.02);
    bodice.add(cape);
    const clasp = mesh(new THREE.OctahedronGeometry(0.038, 0), m2, 0, 0.37, 0.175);
    bodice.add(clasp);
  } else {
    // tee：胸前可愛圓領與小徽章
    const neck = mesh(new THREE.TorusGeometry(0.102, 0.02, 8, 18), m2, 0, 0.42, 0);
    neck.rotation.x = Math.PI / 2;
    bodice.add(neck);
    bodice.add(mesh(new THREE.SphereGeometry(0.044, 10, 8), m2, 0, 0.24, 0.185));
    bodice.add(mesh(new THREE.SphereGeometry(0.024, 8, 6), m3, 0, 0.24, 0.215));
  }

  // 袖子：泡泡袖 / 短袖 / 長袖（長袖附帶 forearmL / forearmR）
  const isLongSleeve = ['hoodie', 'sweater', 'jacket', 'cardigan', 'varsity', 'stripe'].includes(style);
  const isPuff = ['classic', 'blouse', 'puff'].includes(style);
  const sleeveMat = style === 'varsity' ? m2 : m1;

  const makeUpperSleeve = () => {
    const sg = new THREE.Group();
    if (isPuff) {
      const puff = mesh(new THREE.SphereGeometry(0.102, 14, 10), sleeveMat, 0, 0, 0);
      puff.scale.set(1.05, 0.96, 1.05);
      sg.add(puff);
      const cuff = mesh(new THREE.TorusGeometry(0.062, 0.016, 8, 14), style === 'classic' ? whiteMat : m2, 0, -0.075, 0);
      cuff.rotation.x = Math.PI / 2;
      sg.add(cuff);
    } else if (isLongSleeve) {
      sg.add(mesh(new THREE.SphereGeometry(0.068, 10, 8), sleeveMat, 0, 0.0, 0));
      sg.add(mesh(capsuleGeo(0.055, 0.14, 6, 10), sleeveMat, 0, -0.11, 0));
    } else {
      sg.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), sleeveMat, 0, 0.0, 0));
      sg.add(mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.11, 12), sleeveMat, 0, -0.06, 0));
      const trim = mesh(new THREE.TorusGeometry(0.064, 0.012, 6, 12), m2, 0, -0.115, 0);
      trim.rotation.x = Math.PI / 2;
      sg.add(trim);
    }
    return sg;
  };

  const parts = {
    torso: bodice,
    armL: makeUpperSleeve(),
    armR: makeUpperSleeve(),
  };

  if (isLongSleeve) {
    const makeFore = () => {
      const fg = new THREE.Group();
      fg.add(mesh(capsuleGeo(0.049, 0.12, 6, 10), sleeveMat, 0, -0.09, 0));
      const cuff = mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 12), m3, 0, -0.16, 0);
      cuff.rotation.x = Math.PI / 2;
      fg.add(cuff);
      return fg;
    };
    parts.forearmL = makeFore();
    parts.forearmR = makeFore();
  }

  return { parts };
}

// ============================================================
// 5. 20 種 3D 褲子與下身（掛在 waist, legL?, legR?, kneeL?, kneeR?）
// ============================================================
export function buildBottom3D(item, theme = {}) {
  const style = item?.style || 'classicSkirt';
  const mat = makeMatFactory();
  const c1 = resolveColor(item?.c1, theme);
  const c2 = resolveColor(item?.c2, theme);
  const c3 = resolveColor(item?.c3, theme);
  const m1 = mat(c1, { roughness: 0.76 });
  const m2 = mat(c2, { roughness: 0.72 });
  const m3 = mat(c3, { roughness: 0.70 });
  const whiteMat = mat('#fffafd', { roughness: 0.78 });

  const waist = new THREE.Group();
  waist.name = 'bottom-' + style;

  // 裙類（經典蓬蓬裙、百褶裙、紗裙）
  if (style === 'classicSkirt' || style === 'pleatedSkirt' || style === 'tulleSkirt') {
    const isShort = style === 'pleatedSkirt';
    const len = isShort ? 0.36 : 0.52;
    const rad = isShort ? 0.44 : 0.54;
    waist.add(mesh(makePleatedSkirtGeo(len, rad, isShort ? 14 : 10, isShort ? 0.065 : 0.048), m1, 0, 0, 0));
    if (style === 'classicSkirt' || style === 'tulleSkirt') {
      const laceMat = style === 'classicSkirt' ? whiteMat : m2;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const puff = mesh(new THREE.SphereGeometry(0.066, 8, 6), laceMat, Math.sin(a) * (rad * 0.9), -len - 0.015, Math.cos(a) * (rad * 0.9));
        puff.scale.set(1.15, 0.65, 1.15);
        waist.add(puff);
      }
    } else {
      const stripe = mesh(new THREE.CylinderGeometry(rad * 0.87, rad * 0.96, 0.042, 24, 1, true), m2, 0, -len + 0.055, 0);
      waist.add(stripe);
    }
    waist.add(mesh(new THREE.CylinderGeometry(0.194, 0.212, 0.088, 20), m3, 0, 0, 0));
    const bow = makeBow(m2, m3, isShort ? 1.0 : 1.35);
    bow.position.set(0, -0.02, -0.22);
    bow.rotation.y = Math.PI;
    waist.add(bow);
    return { parts: { waist }, skirtPivot: waist };
  }

  // 褲類：腰頭＋骨盆區（waist 在 y=0.94，髖關節在 y=0.48，距離 0.46m，需完整銜接不留空隙）
  const hipBlock = mesh(new THREE.CylinderGeometry(0.195, 0.218, 0.22, 18), m1, 0, -0.11, 0);
  waist.add(hipBlock);
  const crotch = mesh(new THREE.SphereGeometry(0.205, 16, 12), m1, 0, -0.21, 0);
  crotch.scale.set(1.02, 0.48, 0.92);
  waist.add(crotch);
  const belt = mesh(new THREE.CylinderGeometry(0.20, 0.205, 0.06, 18), m2, 0, 0.0, 0);
  waist.add(belt);
  waist.add(mesh(new THREE.BoxGeometry(0.075, 0.055, 0.03), m3, 0, 0.0, 0.195));

  // 吊帶褲背帶與胸前口袋
  if (style === 'overalls' || style === 'overallsShort') {
    const bib = mesh(new THREE.BoxGeometry(0.24, 0.24, 0.05), m1, 0, 0.15, 0.175);
    waist.add(bib);
    waist.add(mesh(new THREE.BoxGeometry(0.13, 0.09, 0.03), m3, 0, 0.14, 0.20));
    for (const s of [-1, 1]) {
      const strapF = mesh(capsuleGeo(0.018, 0.26, 4, 6), m1, s * 0.095, 0.30, 0.13);
      strapF.rotation.x = 0.22;
      waist.add(strapF);
      const strapB = mesh(capsuleGeo(0.018, 0.36, 4, 6), m1, s * 0.095, 0.22, -0.14);
      strapB.rotation.x = -0.15;
      waist.add(strapB);
      waist.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), m2, s * 0.09, 0.24, 0.205));
    }
  }

  // 決定褲管長短與寬度
  const isLong = ['longPants', 'overalls', 'widePants', 'cargoPants', 'jogger'].includes(style);
  const isCapri = style === 'capri';
  const isWide = style === 'widePants' || style === 'culottes';
  const isBloomer = style === 'bloomers';
  const isShort = ['shorts', 'sportShorts', 'overallsShort'].includes(style);

  // 上段褲管（掛在 waist，從骨盆 y=-0.20 往下銜接到髖關節 y=-0.46，消除腰腿之間透明空隙！）
  // 放在 'thigh-L'、'thigh-R' 裡：走路時跟著大腿一起擺（2026-12-24，avatar/princess.js 的 settleLegs）
  for (const s of [-1, 1]) {
    const thigh = new THREE.Group();
    thigh.name = s < 0 ? 'thigh-L' : 'thigh-R';
    thigh.position.set(s * 0.105, -0.20, 0);
    const inner = new THREE.Group();
    inner.position.set(-s * 0.105, 0.20, 0);
    thigh.add(inner);
    waist.add(thigh);
    if (isBloomer) {
      const puff = mesh(new THREE.SphereGeometry(0.13, 14, 10), m1, s * 0.105, -0.27, 0);
      puff.scale.set(1.06, 1.0, 1.06);
      inner.add(puff);
      const trim = mesh(new THREE.TorusGeometry(0.078, 0.018, 6, 14), m2, s * 0.105, -0.37, 0);
      trim.rotation.x = Math.PI / 2;
      inner.add(trim);
    } else if (style === 'culottes') {
      inner.add(mesh(new THREE.CylinderGeometry(0.095, 0.152, 0.30, 16), m1, s * 0.105, -0.33, 0));
      const trim = mesh(new THREE.TorusGeometry(0.148, 0.015, 6, 16), m2, s * 0.105, -0.47, 0);
      trim.rotation.x = Math.PI / 2;
      inner.add(trim);
    } else if (isShort) {
      inner.add(mesh(new THREE.CylinderGeometry(0.092, 0.086, 0.20, 14), m1, s * 0.105, -0.28, 0));
      if (style === 'sportShorts') {
        inner.add(mesh(new THREE.BoxGeometry(0.022, 0.18, 0.03), m2, s * 0.19, -0.27, 0));
      } else if (style === 'shorts') {
        const cuff = mesh(new THREE.TorusGeometry(0.086, 0.014, 6, 14), m2, s * 0.105, -0.375, 0);
        cuff.rotation.x = Math.PI / 2;
        inner.add(cuff);
      }
    } else {
      // 長褲與七分褲：從骨盆無縫延伸到髖關節（-0.20 → -0.47）
      const rTop = isWide ? 0.102 : 0.088;
      const rBot = isWide ? 0.106 : 0.080;
      inner.add(mesh(new THREE.CylinderGeometry(rTop, rBot, 0.28, 14), m1, s * 0.105, -0.33, 0));
      if (style === 'jogger') {
        inner.add(mesh(new THREE.BoxGeometry(0.02, 0.27, 0.028), m2, s * (0.105 + rBot - 0.004), -0.33, 0));
      } else if (style === 'cargoPants') {
        inner.add(mesh(new THREE.BoxGeometry(0.042, 0.10, 0.08), m2, s * (0.105 + rBot), -0.34, 0));
      }
    }
  }

  const parts = { waist };

  // 中段褲管（掛在 legL / legR，隨大腿擺動）
  if (isLong || isCapri) {
    const makeMidLeg = (side) => {
      const g = new THREE.Group();
      const rTop = isWide ? 0.106 : 0.080;
      const rBot = isWide ? 0.110 : 0.074;
      // 圓潤髖關節球，確保走路抬腿時褲管接縫不斷開
      g.add(mesh(new THREE.SphereGeometry(rTop * 0.98, 12, 10), m1, 0, 0, 0));
      g.add(mesh(new THREE.CylinderGeometry(rTop, rBot, 0.22, 14), m1, 0, -0.105, 0));
      g.add(mesh(new THREE.SphereGeometry(rBot * 0.98, 12, 10), m1, 0, -0.21, 0));
      if (style === 'jogger') {
        g.add(mesh(new THREE.BoxGeometry(0.02, 0.21, 0.028), m2, side * (rBot - 0.002), -0.105, 0));
      }
      return g;
    };
    parts.legL = makeMidLeg(-1);
    parts.legR = makeMidLeg(1);

    // 下段褲管（掛在 kneeL / kneeR，隨膝蓋彎曲；一般長褲略為收腳，穿中筒靴／雪靴／豆豆鞋時穩穩收進靴筒內）
    const makeLowerLeg = (side) => {
      const g = new THREE.Group();
      const h = isCapri ? 0.10 : 0.19;
      const rTop = isWide ? 0.110 : 0.070;
      const rBot = isWide ? 0.120 : (style === 'jogger' ? 0.058 : 0.064);
      g.add(mesh(new THREE.CylinderGeometry(rTop, rBot, h, 14), m1, 0, -h * 0.48, 0));
      if (style === 'jogger') {
        g.add(mesh(new THREE.BoxGeometry(0.02, h * 0.9, 0.028), m2, side * (rBot + 0.002), -h * 0.48, 0));
        const cuff = mesh(new THREE.TorusGeometry(0.058, 0.015, 6, 12), m3, 0, -h * 0.92, 0);
        cuff.rotation.x = Math.PI / 2;
        g.add(cuff);
      } else if (isCapri) {
        const cuff = mesh(new THREE.TorusGeometry(0.066, 0.014, 6, 12), m2, 0, -h * 0.95, 0);
        cuff.rotation.x = Math.PI / 2;
        g.add(cuff);
      }
      return g;
    };
    parts.kneeL = makeLowerLeg(-1);
    parts.kneeR = makeLowerLeg(1);
  }

  return { parts, skirtPivot: null };
}

// ============================================================
// 6. 20 種 3D 套裝（套裝 = 上衣 + 下身一體成型，互斥上衣與褲子）
// ============================================================
export function buildOutfit3D(item, theme = {}) {
  if (!item) return null;
  const style = item.style || 'ballgown';
  const c1 = resolveColor(item.c1, theme);
  const c2 = resolveColor(item.c2, theme);
  const c3 = resolveColor(item.c3, theme);
  const mat = makeMatFactory();
  const m1 = mat(c1, { roughness: 0.72 });
  const m2 = mat(c2, { roughness: 0.72 });
  const m3 = mat(c3, { roughness: 0.68 });

  // 把每種套裝對應到專屬的上身＋下身＋特殊披風／圍裙裝飾
  const isPantsOutfit = ['explorer', 'astronaut', 'tracksuit', 'pajama', 'knight'].includes(style);
  const topKindMap = {
    ballgown: 'classic',
    mage: 'capelet',
    sailor: 'sailorTop',
    fairy: 'puff',
    apron: 'classic',
    sundress: 'puff',
    explorer: 'jacket',
    astronaut: 'hoodie',
    qipao: 'blouse',
    tracksuit: 'varsity',
    chef: 'jacket',
    knight: 'capelet',
    pajama: 'sweater',
    capeDress: 'capelet',
  };
  const topBuilt = buildTop3D({ style: topKindMap[style] || 'classic', c1, c2, c3 }, theme);
  const parts = { ...topBuilt.parts };
  let skirtPivot = null;

  if (isPantsOutfit) {
    const botKind = style === 'explorer' ? 'cargoPants' : style === 'tracksuit' ? 'jogger' : style === 'pajama' ? 'widePants' : 'longPants';
    const botBuilt = buildBottom3D({ style: botKind, c1: style === 'knight' ? c3 : c1, c2, c3 }, theme);
    Object.assign(parts, botBuilt.parts);
    if (style === 'astronaut') {
      // 背後太空氧氣背包
      const pack = mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), m2, 0, 0.22, -0.22);
      parts.torso.add(pack);
    } else if (style === 'knight') {
      // 騎士長披風
      const cape = mesh(new THREE.BoxGeometry(0.42, 0.72, 0.04), m3, 0, 0.04, -0.21);
      cape.rotation.x = 0.14;
      parts.torso.add(cape);
    }
  } else {
    const longSkirt = style === 'ballgown' || style === 'mage' || style === 'fairy' || style === 'capeDress';
    const len = style === 'ballgown' ? 0.62 : longSkirt ? 0.54 : 0.44;
    const rad = style === 'ballgown' ? 0.62 : style === 'qipao' ? 0.34 : 0.50;
    const skirtG = new THREE.Group();
    skirtG.name = 'outfit-skirt-' + style;
    skirtG.add(mesh(makePleatedSkirtGeo(len, rad, style === 'qipao' ? 4 : 12, style === 'qipao' ? 0.01 : 0.055), m1, 0, 0, 0));
    skirtG.add(mesh(new THREE.CylinderGeometry(0.194, 0.212, 0.088, 20), m3, 0, 0, 0));

    if (style === 'ballgown' || style === 'fairy') {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const puff = mesh(new THREE.SphereGeometry(0.072, 8, 6), m2, Math.sin(a) * (rad * 0.9), -len - 0.01, Math.cos(a) * (rad * 0.9));
        puff.scale.set(1.15, 0.68, 1.15);
        skirtG.add(puff);
      }
      if (style === 'fairy') {
        // 背後透亮小仙子翅膀
        const wingMat = mat(c2, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.72 });
        for (const s of [-1, 1]) {
          const wTop = mesh(new THREE.SphereGeometry(0.22, 12, 10), wingMat, s * 0.24, 0.28, -0.22);
          wTop.scale.set(1.2, 0.75, 0.14);
          wTop.rotation.set(0.15, s * -0.45, s * 0.35);
          parts.torso.add(wTop);
          const wBot = mesh(new THREE.SphereGeometry(0.15, 10, 8), wingMat, s * 0.18, 0.12, -0.21);
          wBot.scale.set(1.0, 0.7, 0.14);
          wBot.rotation.set(0.15, s * -0.42, s * -0.28);
          parts.torso.add(wBot);
        }
      }
    } else if (style === 'apron' || style === 'chef') {
      // 正面白色可愛圍裙
      const apron = mesh(new THREE.CylinderGeometry(0.19, rad * 0.84, len * 0.82, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68), m2, 0, -len * 0.42, 0.02);
      skirtG.add(apron);
    } else if (style === 'mage' || style === 'capeDress') {
      const cape = mesh(new THREE.BoxGeometry(0.46, 0.74, 0.04), m3, 0, 0.04, -0.22);
      cape.rotation.x = 0.15;
      parts.torso.add(cape);
    }

    const bow = makeBow(m2, m3, 1.3);
    bow.position.set(0, -0.02, -0.22);
    bow.rotation.y = Math.PI;
    skirtG.add(bow);

    parts.waist = skirtG;
    skirtPivot = skirtG;
  }

  return { parts, skirtPivot };
}

// ============================================================
// 7. 20 種 3D 鞋子（掛在 footL, footR）
// ============================================================
export function buildShoes3D(item, theme = {}) {
  const style = item?.style || 'classic';
  const mat = makeMatFactory();
  const c1 = resolveColor(item?.c1, theme);
  const c2 = resolveColor(item?.c2, theme);
  const c3 = resolveColor(item?.c3, theme);
  const isGlass = style === 'glass';
  const shoeMat = mat(c1, {
    roughness: isGlass ? 0.12 : style === 'rainBoot' ? 0.25 : 0.45,
    metalness: isGlass ? 0.15 : 0.05,
    ...(isGlass ? { transparent: true, opacity: 0.78 } : {}),
  });
  const accentMat = mat(c2, { roughness: 0.5 });
  const thirdMat = mat(c3, { roughness: 0.7 });
  const soleMat = mat(shadeHex(c1, 0.62), { roughness: 0.8 });

  const makeOne = (tag) => {
    const sg = new THREE.Group();
    sg.name = 'shoe-' + style + '-' + tag;

    const isBoot = style === 'boot' || style === 'snowBoot' || style === 'rainBoot' || style === 'hiTop';
    if (isBoot) {
      // 靴筒半徑刻意大於長褲褲管（0.064～0.070），確保穿長褲搭中筒靴／雪靴／豆豆鞋／雨靴時靴筒扎實完整不穿模
      const bootH = style === 'rainBoot' || style === 'boot' ? 0.20 : 0.16;
      const rTop = style === 'snowBoot' ? 0.088 : 0.082;
      const rBot = style === 'snowBoot' ? 0.082 : 0.076;
      sg.add(mesh(new THREE.CylinderGeometry(rTop, rBot, bootH, 16), shoeMat, 0, bootH * 0.46, 0));
      const rim = mesh(new THREE.TorusGeometry(rTop, style === 'snowBoot' ? 0.024 : 0.015, 8, 16), accentMat, 0, bootH * 0.92, 0);
      rim.rotation.x = Math.PI / 2;
      sg.add(rim);
    } else if (style !== 'sandal' && style !== 'slipper') {
      // 可愛短襪
      sg.add(mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.105, 12), thirdMat, 0, 0.048, 0));
      const sockRim = mesh(new THREE.TorusGeometry(0.056, 0.013, 8, 14), thirdMat, 0, 0.098, 0);
      sockRim.rotation.x = Math.PI / 2;
      sg.add(sockRim);
    }

    // 鞋面
    const upper = mesh(new THREE.SphereGeometry(isBoot ? 0.082 : 0.076, 14, 10), shoeMat, 0, -0.012, 0.036);
    upper.scale.set(0.96, style === 'sandal' ? 0.35 : 0.64, style === 'elfShoe' ? 1.65 : 1.44);
    sg.add(upper);

    // 鞋底
    const sole = mesh(new THREE.CylinderGeometry(0.068, 0.074, style === 'sneaker' ? 0.032 : 0.022, 14), style === 'sneaker' || style === 'hiTop' ? thirdMat : soleMat, 0, -0.046, 0.036);
    sole.scale.set(1.0, 1.0, 1.46);
    sg.add(sole);

    // 鞋面特色裝飾
    if (style === 'sneaker' || style === 'hiTop') {
      for (let i = 0; i < 2; i++) {
        sg.add(mesh(new THREE.BoxGeometry(0.07, 0.012, 0.016), accentMat, 0, 0.02 + i * 0.022, 0.065 - i * 0.02));
      }
    } else if (style === 'slipper') {
      for (const es of [-1, 1]) {
        sg.add(mesh(new THREE.ConeGeometry(0.02, 0.045, 4), accentMat, es * 0.038, 0.032, 0.08));
      }
    } else if (style === 'elfShoe') {
      const curl = mesh(new THREE.SphereGeometry(0.024, 8, 6), accentMat, 0, 0.03, 0.16);
      sg.add(curl);
    } else {
      const strap = mesh(new THREE.TorusGeometry(0.054, 0.011, 8, 14, Math.PI), accentMat, 0, -0.014, 0.028);
      strap.scale.set(1.18, 0.88, 1.0);
      sg.add(strap);
      sg.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), accentMat, 0, 0.028, 0.085));
    }

    return sg;
  };

  return {
    parts: {
      footL: makeOne('L'),
      footR: makeOne('R'),
    },
  };
}
