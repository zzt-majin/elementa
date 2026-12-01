// avatar/goddess.js
// 海邊女神（原創，平滑繪本風升級版，2026-12-01 家長確認示意圖）：
//   湖水綠波浪分層長髮與中分長瀏海、珍珠扇貝小皇冠、珍珠耳環與項鍊、白底粉紅貝殼上衣、水藍波浪裙、兩段關節優雅揮手、程式繪製溫柔笑臉貼圖。
// 浮出海面到腰：group 的 y = 0 是腰，裙子在 y < 0（泡在海裡）。顏色從 config/toys.json 的 goddess.colors 來。
import * as THREE from 'three';

/** 調整 #rrggbb 顏色明暗（不依賴 THREE.Color，相容假場景） */
function shadeHex(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return hex || '#888888';
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
}

/** 混合兩個 #rrggbb 顏色 */
function mixHex(a, b, t) {
  const pa = /^#?([0-9a-f]{6})$/i.exec(String(a || ''));
  const pb = /^#?([0-9a-f]{6})$/i.exec(String(b || ''));
  if (!pa || !pb) return a || b || '#ffffff';
  const na = parseInt(pa[1], 16);
  const nb = parseInt(pb[1], 16);
  const ch = (s) => Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}

/** 平滑膠囊體（相容缺少 CapsuleGeometry 的假 three.js） */
function capsuleGeo(radius, length, capSegs = 8, radialSegs = 14) {
  if (typeof THREE.CapsuleGeometry === 'function') {
    return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
  }
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, radialSegs);
}

/** 程式繪製海邊女神的溫柔微笑臉部貼圖（1024x512，中央 u = 0.5 對應正面 +z） */
function makeGoddessFaceTexture(c) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.fillStyle = c.skin;
  ctx.fillRect(0, 0, cv.width, cv.height);

  const cx = 512;
  const cy = 256;
  const eyeDX = 64;
  const eyeY = cy + 10;

  // 柔邊漸層腮紅
  const m = /^#?([0-9a-f]{6})$/i.exec(c.cheek || '#ff8fa8');
  const cr = m ? parseInt(m[1].slice(0, 2), 16) : 255;
  const cg = m ? parseInt(m[1].slice(2, 4), 16) : 143;
  const cb = m ? parseInt(m[1].slice(4, 6), 16) : 168;
  for (const s of [-1, 1]) {
    const bx = cx + s * 98;
    const by = cy + 42;
    const rg = ctx.createRadialGradient(bx, by, 3, bx, by, 34);
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},0.56)`);
    rg.addColorStop(0.6, `rgba(${cr},${cg},${cb},0.22)`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(bx, by, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 溫柔彎彎笑眼＋細長睫毛＋湖水綠柔眉
  const eyeCol = c.eye || '#2d4b52';
  const browCol = c.hairDark || '#249e8e';
  for (const s of [-1, 1]) {
    const ex = cx + s * eyeDX;
    // 柔眉
    ctx.strokeStyle = browCol;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - s * 18, eyeY - 34);
    ctx.quadraticCurveTo(ex, eyeY - 43, ex + s * 18, eyeY - 33);
    ctx.stroke();

    // 彎彎笑眼（溫柔親切的 ^_^ 弧度）
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, eyeY + 10, 23, Math.PI * 1.14, Math.PI * 1.86);
    ctx.stroke();
    // 眼尾兩根柔美睫毛
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(ex + s * 20, eyeY - 2);
    ctx.lineTo(ex + s * 29, eyeY - 8);
    ctx.moveTo(ex + s * 22, eyeY + 3);
    ctx.lineTo(ex + s * 29, eyeY + 0);
    ctx.stroke();
  }

  // 柔和鼻影點
  ctx.fillStyle = shadeHex(c.skin, 0.90);
  ctx.beginPath();
  ctx.ellipse(cx, cy + 32, 4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 優雅微笑
  ctx.strokeStyle = '#dc6b82';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy + 46, 15, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 回傳 { group, parts, animate(dt) }；group 面向 +z，y = 0 在腰部 */
export function makeGoddess(colors = {}, size = 1) {
  const c = {
    hair: '#3cc8b4',
    hairDark: '#249e8e',
    skin: '#ffe3cf',
    shell: '#ffffff',
    shellPink: '#ffd0dc',
    top: '#ffffff',
    skirt: '#7cc8f0',
    eye: '#2d4b52',
    cheek: '#ff8fa8',
    ...colors,
  };
  const mats = new Map();
  const m = (col, extra = {}) => {
    const key = col + '|' + (extra.roughness ?? 0.72) + '|' + (extra.metalness ?? 0);
    if (!mats.has(key)) {
      mats.set(key, new THREE.MeshStandardMaterial({
        color: col,
        roughness: extra.roughness ?? 0.72,
        metalness: extra.metalness ?? 0,
        flatShading: false,
        ...extra,
      }));
    }
    return mats.get(key);
  };
  const mesh = (geo, col, x = 0, y = 0, z = 0, extra = {}) => {
    const o = new THREE.Mesh(geo, m(col, extra));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };

  const pearlExtra = { roughness: 0.22, metalness: 0.18 };
  const hairLight = mixHex(c.hair, '#e6fffb', 0.24);
  const skinShade = shadeHex(c.skin, 0.94);

  const group = new THREE.Group();
  group.name = 'goddess';
  const body = new THREE.Group();
  group.add(body);

  // 1. 水藍波浪裙（泡在海裡，LatheGeometry 由下往上排讓法線朝外）
  const skirtPts = [
    new THREE.Vector2(0.60, -1.0),
    new THREE.Vector2(0.49, -0.60),
    new THREE.Vector2(0.36, -0.25),
    new THREE.Vector2(0.24, 0.02),
  ];
  body.add(mesh(new THREE.LatheGeometry(skirtPts, 24), c.skirt, 0, 0, 0, { roughness: 0.65 }));

  // 腰間一圈白蕾絲波浪裝飾
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const puff = mesh(new THREE.SphereGeometry(0.068, 10, 8), c.top, Math.sin(a) * 0.225, 0.01, Math.cos(a) * 0.225, { roughness: 0.7 });
    puff.scale.set(1.05, 0.75, 1.05);
    body.add(puff);
  }

  // 2. 平滑柔白修身上衣（由下往上排）＋粉紅立體扇貝胸飾＋細脖子＋珍珠項鍊
  const topPts = [
    new THREE.Vector2(0.225, 0.0),
    new THREE.Vector2(0.205, 0.14),
    new THREE.Vector2(0.220, 0.30),
    new THREE.Vector2(0.175, 0.45),
    new THREE.Vector2(0.095, 0.49),
  ];
  body.add(mesh(new THREE.LatheGeometry(topPts, 22), c.top, 0, 0, 0, { roughness: 0.72 }));

  // 胸前小扇貝＋小珍珠
  for (let i = -2; i <= 2; i++) {
    const petal = mesh(capsuleGeo(0.018, 0.045, 6, 8), i % 2 === 0 ? c.shellPink : c.shell, i * 0.022, 0.365 - Math.abs(i) * 0.006, 0.205, { roughness: 0.45 });
    petal.rotation.z = -i * 0.24;
    petal.scale.set(0.9, 1, 0.5);
    body.add(petal);
  }
  body.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), c.shell, 0, 0.35, 0.22, pearlExtra));

  // 細脖子＋白色珍珠項鍊
  body.add(mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.16, 14), skinShade, 0, 0.54, 0, { roughness: 0.72 }));
  for (let i = 0; i < 9; i++) {
    const a = -0.95 + (i / 8) * 1.9;
    body.add(mesh(new THREE.SphereGeometry(0.020, 8, 6), c.shell, Math.sin(a) * 0.125, 0.495 - Math.cos(a) * 0.03, Math.cos(a) * 0.125, pearlExtra));
  }

  // 3. 兩段關節優雅手臂（肩 → 上臂 → 手肘 → 前臂 → 小手）
  function buildArm(side, waveUp) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 0.45, 0);
    body.add(shoulder);

    // 輕盈柔白泡泡袖
    const sleeve = mesh(new THREE.SphereGeometry(0.098, 14, 12), c.top, 0, 0, 0, { roughness: 0.72 });
    sleeve.scale.set(1.05, 0.95, 1.05);
    shoulder.add(sleeve);

    // 上臂
    shoulder.add(mesh(capsuleGeo(0.042, 0.14, 8, 12), c.skin, 0, -0.115, 0, { roughness: 0.72 }));

    // 手肘 → 前臂 → 小手
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.225, 0);
    shoulder.add(elbow);
    elbow.add(mesh(capsuleGeo(0.037, 0.13, 8, 12), c.skin, 0, -0.105, 0, { roughness: 0.72 }));
    const palm = mesh(new THREE.SphereGeometry(0.046, 12, 10), c.skin, 0, -0.225, 0, { roughness: 0.72 });
    palm.scale.set(0.92, 1.1, 0.85);
    elbow.add(palm);

    if (waveUp) {
      shoulder.rotation.set(-0.22, 0, 2.02);
      elbow.rotation.set(-0.25, 0, 0.45);
    } else {
      shoulder.rotation.set(0.06, 0, -0.32);
      elbow.rotation.set(-0.56, 0, 0.28);
    }
    return { shoulder, elbow };
  }
  const armL = buildArm(-1, false);
  const armR = buildArm(1, true);

  // 4. 平滑圓潤頭＋溫柔笑臉貼圖＋耳朵珍珠耳環＋中分波浪長髮＋珍珠貝殼冠
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0);
  body.add(head);

  const faceTex = makeGoddessFaceTexture(c);
  const headMat = new THREE.MeshStandardMaterial({
    color: faceTex ? '#ffffff' : c.skin,
    map: faceTex || null,
    roughness: 0.72,
    metalness: 0,
    flatShading: false,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.31, 32, 24, -Math.PI / 2, Math.PI * 2, 0, Math.PI), headMat);
  headMesh.scale.set(1.02, 0.96, 0.98);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  // 小耳朵＋發亮珍珠耳環
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.05, 10, 8), c.skin, s * 0.305, -0.02, -0.01, { roughness: 0.72 });
    ear.scale.set(0.55, 1.0, 0.78);
    head.add(ear);
    head.add(mesh(new THREE.SphereGeometry(0.028, 10, 8), c.shell, s * 0.305, -0.085, 0.01, pearlExtra));
  }

  // 頭頂平滑髮帽（略向後仰，正面由優雅中分長瀏海修飾）
  const cap = mesh(new THREE.SphereGeometry(0.335, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), c.hair, 0, 0.025, -0.025, { roughness: 0.55, metalness: 0.05 });
  cap.scale.set(1.03, 0.98, 1.02);
  cap.rotation.x = -0.22;
  head.add(cap);

  const occiput = mesh(new THREE.SphereGeometry(0.315, 22, 16), c.hairDark, 0, -0.02, -0.08, { roughness: 0.6 });
  occiput.scale.set(1.0, 0.95, 0.92);
  head.add(occiput);

  // 優雅中分弧形長瀏海（貼合額頭球面，負 rx 收進髮帽）
  const bangs = [
    { x: -0.095, y: 0.160, z: 0.244, r: 0.050, len: 0.105, rx: -0.46, ry: -0.32, rz: -0.34, col: hairLight },
    { x: 0.095,  y: 0.160, z: 0.244, r: 0.050, len: 0.105, rx: -0.46, ry: 0.32,  rz: 0.34,  col: hairLight },
    { x: -0.205, y: 0.105, z: 0.200, r: 0.052, len: 0.145, rx: -0.32, ry: -0.68, rz: -0.30, col: c.hair },
    { x: 0.205,  y: 0.105, z: 0.200, r: 0.052, len: 0.145, rx: -0.32, ry: 0.68,  rz: 0.30,  col: c.hair },
  ];
  for (const b of bangs) {
    const lock = mesh(capsuleGeo(b.r, b.len, 6, 10), b.col, b.x, b.y, b.z, { roughness: 0.55 });
    lock.scale.set(1.1, 1, 0.56);
    lock.rotation.set(b.rx, b.ry, b.rz);
    head.add(lock);
  }

  // 兩側波浪垂髮（修飾臉型）
  for (const s of [-1, 1]) {
    const side1 = mesh(capsuleGeo(0.058, 0.34, 8, 12), c.hair, s * 0.295, -0.14, 0.085, { roughness: 0.56 });
    side1.scale.set(0.85, 1.0, 0.92);
    side1.rotation.z = s * -0.06;
    head.add(side1);
    const side2 = mesh(capsuleGeo(0.052, 0.28, 8, 10), c.hairDark, s * 0.285, -0.42, 0.075, { roughness: 0.6 });
    side2.scale.set(0.85, 1.0, 0.88);
    side2.rotation.z = s * 0.08;
    head.add(side2);
  }

  // 分層飄逸波浪長後髮（隨海風微擺）
  const hairBack = new THREE.Group();
  hairBack.position.set(0, -0.02, -0.15);
  head.add(hairBack);
  const backStrands = [
    { x: 0.0,   y: -0.46, z: -0.14, r: 0.135, len: 0.72, rz: 0,     col: c.hair },
    { x: -0.17, y: -0.44, z: -0.10, r: 0.120, len: 0.68, rz: -0.08, col: c.hair },
    { x: 0.17,  y: -0.44, z: -0.10, r: 0.120, len: 0.68, rz: 0.08,  col: c.hair },
    { x: -0.29, y: -0.38, z: -0.03, r: 0.102, len: 0.56, rz: -0.14, col: c.hairDark },
    { x: 0.29,  y: -0.38, z: -0.03, r: 0.102, len: 0.56, rz: 0.14,  col: c.hairDark },
    { x: 0.0,   y: -0.52, z: -0.05, r: 0.175, len: 0.58, rz: 0,     col: c.hairDark },
  ];
  for (const st of backStrands) {
    const lock = mesh(capsuleGeo(st.r, st.len, 8, 12), st.col, st.x, st.y, st.z, { roughness: 0.56 });
    lock.scale.set(1.05, 1, 0.58);
    lock.rotation.z = st.rz;
    hairBack.add(lock);
  }

  // 5. 精緻珍珠扇貝小皇冠（圓潤扇貝瓣＋發亮小珍珠）
  const crown = new THREE.Group();
  crown.position.set(0, 0.305, 0.075);
  crown.rotation.x = 0.12;
  head.add(crown);
  const addShell = (x, s, tilt) => {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    g.rotation.z = tilt;
    for (let i = -2; i <= 2; i++) {
      const len = (0.14 - Math.abs(i) * 0.018) * s;
      const rib = mesh(capsuleGeo(0.022 * s, len, 6, 8), i % 2 === 0 ? c.shell : c.shellPink, i * 0.028 * s, len * 0.55, 0, { roughness: 0.38 });
      rib.rotation.z = -i * 0.24;
      rib.scale.set(1, 1, 0.5);
      g.add(rib);
    }
    g.add(mesh(new THREE.SphereGeometry(0.032 * s, 10, 8), c.shell, 0, 0.015 * s, 0.022 * s, pearlExtra));
    crown.add(g);
  };
  addShell(0, 1.25, 0);
  addShell(-0.145, 0.78, 0.34);
  addShell(0.145, 0.78, -0.34);
  // 皇冠底座一排小珍珠
  for (const px of [-0.18, -0.09, 0.09, 0.18]) {
    crown.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), c.shell, px, 0, 0.018, pearlExtra));
  }

  group.scale.setScalar(size);
  let t = 0;
  return {
    group,
    parts: { body, head, armL: armL.shoulder, armR: armR.shoulder, elbowL: armL.elbow, elbowR: armR.elbow, crown, hairBack },
    /** 隨海浪輕輕起伏、優雅彎肘揮手、長髮輕飄 */
    animate(dt) {
      t += dt;
      body.position.y = Math.sin(t * 2.4) * 0.038;
      armR.shoulder.rotation.z = 2.02 + Math.sin(t * 5.2) * 0.12;
      armR.elbow.rotation.z = 0.45 + Math.sin(t * 5.2 - 0.5) * 0.34;
      head.rotation.z = Math.sin(t * 2.0) * 0.045;
      hairBack.rotation.x = 0.08 + Math.sin(t * 2.6) * 0.06;
      hairBack.rotation.z = Math.sin(t * 2.1) * 0.05;
    },
  };
}
