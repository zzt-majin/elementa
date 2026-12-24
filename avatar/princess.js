// avatar/princess.js
// 3D 小公主（原創，平滑立體＋關節＋手繪感貼圖臉）：
// 2026-12-01 家長決定改善外觀並為紙娃娃系統打底：
//   1. 四肢改為兩段關節（肩→上臂→手肘→前臂→手掌、髖→大腿→膝蓋→小腿→腳），站立時手肘自然微彎不再一直線。
//   2. 臉部改用平滑圓潤頭型＋程式即時繪製的 Canvas 五官貼圖（眼神光、睫毛、眉毛、微笑、漸層腮紅）並自動眨眼。
//   3. 補上立體前瀏海、兩側鬢髮、波浪分層後長髮、蓬蓬摺裙、腰間蝴蝶結、白短襪與圓頭瑪莉珍鞋。
//   4. 骨架以「掛點（anchors）＋動態插槽（slots）」架構實作：先內建六格（hair、headwear、face、top、skirt、shoes），
//      並預留 neck、back、forearmL/R、handL/R、aura 等掛點，日後新增翅膀／眼鏡／光環不需大改骨架。
import * as THREE from 'three';
import { ANCHOR_NAMES, DEFAULT_SLOTS, createMotionState, stepPrincessPose, createSlotManager } from './slots.js';
import { shadeHex, mixHex, renderFaceCanvas } from './face-draw.js';
import { sealMat } from './seal.js';
import {
  buildHair3D,
  buildGlasses3D,
  buildHat3D,
  buildTop3D,
  buildBottom3D,
  buildOutfit3D,
  buildShoes3D,
  disposeTree,
} from './wardrobe.js';
import { buildCostume3D } from './costumes.js';
import { normalizeStyle, itemOf } from '../engine/salon.js';
import { LEG, LEG_REST, naturalLeg } from '../engine/legs.js';

/** 平滑膠囊體（相容缺少 CapsuleGeometry 的測試用假 three.js） */
function capsuleGeo(radius, length, capSegs = 8, radialSegs = 14) {
  if (typeof THREE.CapsuleGeometry === 'function') {
    return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
  }
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, radialSegs);
}

/**
 * 程式繪製臉部貼圖（1024x512 等距球面貼圖，中央 u = 0.5 對應臉部正前方 +z）。
 * 純瀏覽器 Canvas 繪製，零外部圖片、零版權問題；支援造型室 20 種眼眉鼻嘴臉型與自訂瞳色。
 */
function makeFaceTexture(lookState, closed = false) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const c = renderFaceCanvas(lookState, closed);
  if (!c) return null;
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 建立帶柔和波浪縐褶的蓬蓬鐘形裙幾何體（LatheGeometry 須由下往上排，法線才會朝外！） */
function makePleatedSkirtGeo() {
  const pts = [
    new THREE.Vector2(0.01, -0.52), // 底部內封，不讓視角看到裙底空洞
    new THREE.Vector2(0.49, -0.53),
    new THREE.Vector2(0.55, -0.52),
    new THREE.Vector2(0.47, -0.38),
    new THREE.Vector2(0.35, -0.22),
    new THREE.Vector2(0.24, -0.08),
    new THREE.Vector2(0.185, 0.02),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  const pos = geo.attributes?.position;
  if (pos && typeof pos.getX === 'function') {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.05) {
        const t = Math.max(0, Math.min(1, (-y) / 0.52)); // 越靠近裙擺縐褶越明顯
        const ang = Math.atan2(z, x);
        const ripple = 1 + Math.sin(ang * 10) * 0.048 * t;
        pos.setXYZ(i, x * ripple, y, z * ripple);
      }
    }
    if (typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
  }
  return geo;
}

/** 小巧立體蝴蝶結（可用於腰後、領口、鞋面） */
function makeBow(matMain, matCenter, scale = 1) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), matMain);
    wing.scale.set(1.35, 0.78, 0.45);
    wing.position.set(s * 0.072, 0, 0);
    wing.rotation.z = s * 0.22;
    wing.castShadow = true;
    g.add(wing);

    const tail = new THREE.Mesh(capsuleGeo(0.022, 0.09, 6, 8), matMain);
    tail.scale.set(1.1, 1, 0.35);
    tail.position.set(s * 0.045, -0.085, -0.005);
    tail.rotation.z = s * 0.26;
    tail.castShadow = true;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), matCenter);
  knot.scale.set(1, 0.9, 0.7);
  knot.castShadow = true;
  g.add(knot);
  g.scale.setScalar(scale);
  return g;
}

/**
 * colors：{ main, soft, deep }；look：{ skin, hair, crown, eye, cheek, scale }
 * 回傳 { group, parts, slots, setLook(nextLook), animate(dt, speed) }；
 * group 的腳底在 y = 0，面向 +z。
 */
export function makePrincess(colors, look = {}) {
  const stateLook = {
    skin: look.skin || '#ffe0c8',
    hair: look.hair || '#7a4a32',
    crown: look.crown || '#ffd34d',
    eye: look.eye || '#4a3343',
    cheek: look.cheek || '#ff9fb5',
  };

  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = color + '|' + (extra.roughness ?? 0.75) + '|' + (extra.metalness ?? 0) + '|' + (extra.side ?? '');
    if (!mats.has(key)) {
      mats.set(key, new THREE.MeshStandardMaterial({
        color,
        roughness: extra.roughness ?? 0.75,
        metalness: extra.metalness ?? 0,
        flatShading: false,
        ...extra,
      }));
    }
    return mats.get(key);
  };
  const mesh = (geo, material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, sealMat(geo, material));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };

  const skinMat = mat(stateLook.skin, { roughness: 0.72 });
  const skinShadeMat = mat(shadeHex(stateLook.skin, 0.94), { roughness: 0.75 });
  const whiteMat = mat('#fffafd', { roughness: 0.78 });

  const group = new THREE.Group();
  group.name = 'princess';
  const body = new THREE.Group(); // 呼吸與走路上下微彈
  body.name = 'body';
  group.add(body);

  // ---------- 預留所有骨架掛點（anchors） ----------
  const anchors = {};
  const makeAnchor = (name, parent, x = 0, y = 0, z = 0) => {
    const a = new THREE.Group();
    a.name = name;
    a.position.set(x, y, z);
    parent.add(a);
    anchors[name] = a;
    return a;
  };

  // 周身特效掛點（留在 group 上，不隨走路上下抖動）
  makeAnchor('aura', group, 0, 0.02, 0);

  // ---------- 兩段關節腿部（髖 → 大腿 → 膝蓋 → 小腿 → 腳掌掛點） ----------
  function buildLeg(side) {
    const tag = side < 0 ? 'L' : 'R';
    const hip = new THREE.Group();
    hip.name = 'leg' + tag;
    hip.position.set(side * 0.105, 0.48, 0);
    body.add(hip);

    const legAnchor = makeAnchor('leg' + tag, hip, 0, 0, 0);
    const hipSkin = new THREE.Group();
    hipSkin.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), skinMat, 0, 0, 0));
    hipSkin.add(mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.21, 14), skinMat, 0, -0.105, 0));
    hip.add(hipSkin);

    const knee = new THREE.Group();
    knee.name = 'knee' + tag;
    knee.position.set(0, -0.21, 0);
    hip.add(knee);
    const kneeAnchor = makeAnchor('knee' + tag, knee, 0, 0, 0);

    const kneeSkin = new THREE.Group();
    kneeSkin.add(mesh(new THREE.SphereGeometry(0.055, 12, 10), skinMat, 0, 0, 0));
    kneeSkin.add(mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.21, 14), skinMat, 0, -0.105, 0));
    knee.add(kneeSkin);
    const foot = makeAnchor('foot' + tag, knee, 0, -0.21, 0);
    return { hip, knee, foot, legAnchor, side, stretch: [hipSkin, legAnchor, kneeSkin, kneeAnchor], thigh: null };
  }
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // 基礎骨盆與大腿上段（銜接腰部 y=0.94 到髖關節 y=0.48，穿短裙、短褲、長褲都完全不露空隙）
  body.add(mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.20, 16), whiteMat, 0, 0.84, 0));
  const pelvisRound = mesh(new THREE.SphereGeometry(0.172, 14, 10), whiteMat, 0, 0.74, 0);
  pelvisRound.scale.set(1.0, 0.62, 0.92);
  body.add(pelvisRound);
  for (const s of [-1, 1]) {
    // 大腿上段：走路時從真正的胯下（高 0.74）開始擺（2026-12-24）
    const thigh = new THREE.Group();
    thigh.position.set(s * 0.105, LEG.top, 0);
    thigh.add(mesh(new THREE.CylinderGeometry(0.064, 0.060, 0.26, 14), skinMat, 0, 0.61 - LEG.top, 0));
    body.add(thigh);
    (s < 0 ? leftLeg : rightLeg).thigh = thigh;
  }

  // ---------- 上身、腰、背後、脖子掛點 ----------
  makeAnchor('waist', body, 0, 0.94, 0);
  makeAnchor('torso', body, 0, 0.94, 0);
  makeAnchor('back', body, 0, 1.18, -0.17);
  makeAnchor('neck', body, 0, 1.38, 0);

  // 細脖子（接在頭和上衣之間，自然立體）
  body.add(mesh(new THREE.CylinderGeometry(0.064, 0.075, 0.14, 14), skinShadeMat, 0, 1.40, 0));

  // ---------- 兩段關節手臂（肩 → 上臂 → 手肘 → 前臂 → 小手掛點） ----------
  function buildArm(side) {
    const tag = side < 0 ? 'L' : 'R';
    const shoulder = new THREE.Group();
    shoulder.name = 'arm' + tag;
    shoulder.position.set(side * 0.215, 1.30, 0);
    body.add(shoulder);

    makeAnchor('arm' + tag, shoulder, 0, 0, 0);
    // 上臂（平滑膠囊，自然銜接手肘）
    shoulder.add(mesh(capsuleGeo(0.043, 0.135, 8, 14), skinMat, 0, -0.11, 0));

    const elbow = new THREE.Group();
    elbow.name = 'elbow' + tag;
    elbow.position.set(0, -0.22, 0);
    shoulder.add(elbow);

    makeAnchor('forearm' + tag, elbow, 0, 0, 0);
    // 前臂（略細於上臂，柔和流線）
    elbow.add(mesh(capsuleGeo(0.038, 0.125, 8, 14), skinMat, 0, -0.10, 0));

    // 小手與大拇指（handR 同時是飛盤、鈴鐺、工具的標準掛點）
    const hand = makeAnchor('hand' + tag, elbow, 0, -0.21, 0);
    const palm = mesh(new THREE.SphereGeometry(0.046, 12, 10), skinMat, 0, -0.015, 0);
    palm.scale.set(0.92, 1.08, 0.88);
    hand.add(palm);

    const thumb = mesh(capsuleGeo(0.014, 0.022, 6, 8), skinMat, -side * 0.034, 0.002, 0.024);
    thumb.rotation.z = side * 0.45;
    thumb.rotation.x = -0.35;
    hand.add(thumb);

    return { shoulder, elbow, hand };
  }
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ---------- 平滑頭部與貼圖五官 ----------
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.66, 0);
  body.add(head);
  anchors.head = head;

  // 確保 ANCHOR_NAMES 都有對應掛點
  for (const name of ANCHOR_NAMES) {
    if (!anchors[name]) makeAnchor(name, body, 0, 0, 0);
  }

  let faceTexOpen = null;
  let faceTexClosed = null;
  const headMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0,
    flatShading: false,
  });

  function applyFaceTextures(nextLook) {
    Object.assign(stateLook, nextLook || {});
    const oldOpen = faceTexOpen;
    const oldClosed = faceTexClosed;
    faceTexOpen = makeFaceTexture(stateLook, false);
    faceTexClosed = makeFaceTexture(stateLook, true);
    if (faceTexOpen) {
      headMat.color?.set?.('#ffffff');
      headMat.map = faceTexOpen;
    } else {
      headMat.map = null;
      headMat.color?.set?.(stateLook.skin);
    }
    headMat.needsUpdate = true;
    oldOpen?.dispose?.();
    oldClosed?.dispose?.();
  }

  // phiStart = -PI/2 讓 u = 0.5 正好面向 +z（臉部正中央），接縫藏在後腦勺頭髮下
  const headMesh = mesh(new THREE.SphereGeometry(0.30, 32, 24, -Math.PI / 2, Math.PI * 2, 0, Math.PI), headMat);
  headMesh.scale.set(1.02, 0.96, 0.98);
  head.add(headMesh);

  // 兩側可愛小耳朵
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.SphereGeometry(0.05, 12, 10), skinMat, s * 0.295, -0.02, -0.01);
    ear.scale.set(0.55, 1.0, 0.78);
    head.add(ear);
  }

  // ---------- 預設六格紙娃娃部件建構函式 ----------
  let hairBackPivot = null;
  let skirtPivot = null;

  /** ① 預設髮型：頭頂蓬鬆弧度＋五片空氣感前瀏海＋兩側鬢髮＋分層波浪後長髮 */
  function buildDefaultHair(hairHex) {
    const g = new THREE.Group();
    g.name = 'hair-default';
    const hairMain = mat(hairHex, { roughness: 0.58, metalness: 0.04 });
    const hairDeep = mat(shadeHex(hairHex, 0.78), { roughness: 0.62, metalness: 0.03 });
    const hairSoft = mat(mixHex(hairHex, '#fff0e0', 0.14), { roughness: 0.54, metalness: 0.05 });

    // 頭頂與後腦勺髮帽（前緣抬高讓眉毛清楚露出）
    const cap = mesh(new THREE.SphereGeometry(0.322, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.50), hairMain, 0, 0.035, -0.03);
    cap.scale.set(1.03, 0.98, 1.02);
    cap.rotation.x = -0.34;
    g.add(cap);

    // 後腦填補層，確保側看無空隙
    const occiput = mesh(new THREE.SphereGeometry(0.305, 22, 16), hairDeep, 0, -0.02, -0.075);
    occiput.scale.set(1.0, 0.95, 0.92);
    g.add(occiput);

    // 五片層次感眉上空氣瀏海（收在眉毛上方，不遮雙眉）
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

    // 兩側修飾臉型的垂落鬢髮
    for (const s of [-1, 1]) {
      const sideLock = mesh(capsuleGeo(0.056, 0.26, 8, 12), hairMain, s * 0.285, -0.075, 0.085);
      sideLock.scale.set(0.82, 1.0, 0.92);
      sideLock.rotation.set(-0.08, 0, s * -0.08);
      g.add(sideLock);

      const tip = mesh(new THREE.ConeGeometry(0.048, 0.12, 10), hairDeep, s * 0.275, -0.255, 0.095);
      tip.rotation.z = Math.PI - s * 0.14;
      g.add(tip);
    }

    // 分層波浪後長髮（走路時跟著輕輕擺動）
    hairBackPivot = new THREE.Group();
    hairBackPivot.name = 'hairBack';
    hairBackPivot.position.set(0, -0.02, -0.14);
    g.add(hairBackPivot);

    const strands = [
      { x: 0.0,   y: -0.24, z: -0.12, r: 0.115, len: 0.34, rz: 0,     m: hairMain },
      { x: -0.14, y: -0.23, z: -0.09, r: 0.105, len: 0.31, rz: -0.10, m: hairMain },
      { x: 0.14,  y: -0.23, z: -0.09, r: 0.105, len: 0.31, rz: 0.10,  m: hairMain },
      { x: -0.24, y: -0.20, z: -0.03, r: 0.092, len: 0.25, rz: -0.18, m: hairDeep },
      { x: 0.24,  y: -0.20, z: -0.03, r: 0.092, len: 0.25, rz: 0.18,  m: hairDeep },
      { x: 0.0,   y: -0.28, z: -0.04, r: 0.15,  len: 0.26, rz: 0,     m: hairDeep },
    ];
    for (const st of strands) {
      const msh = mesh(capsuleGeo(st.r, st.len, 8, 12), st.m, st.x, st.y, st.z);
      msh.scale.set(1.05, 1, 0.62);
      msh.rotation.z = st.rz;
      hairBackPivot.add(msh);
    }
    return g;
  }

  /** ② 預設頭飾：帶金屬光澤的小皇冠＋珍珠尖頂＋代表色寶石 */
  function buildDefaultCrown(crownHex) {
    const crown = new THREE.Group();
    crown.name = 'crown-default';
    crown.position.set(0, 0.30, 0.03);
    crown.rotation.x = 0.10;
    const goldMat = mat(crownHex, { roughness: 0.30, metalness: 0.45, ...(THREE.DoubleSide !== undefined ? { side: THREE.DoubleSide } : {}) });
    const pearlMat = mat('#fff6cc', { roughness: 0.25, metalness: 0.25 });
    const gemMat = mat(colors.main, { roughness: 0.18, metalness: 0.15 });

    // 圓潤底座環
    const rim = mesh(new THREE.TorusGeometry(0.142, 0.022, 10, 24), goldMat, 0, 0.0, 0);
    rim.rotation.x = Math.PI / 2;
    crown.add(rim);
    crown.add(mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.075, 20, 1, true), goldMat, 0, 0.035, 0));

    // 五根高低錯落的皇冠尖＋頂端小珍珠（正前方最高）
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const front = Math.cos(a); // 1 = 正前方
      const h = 0.085 + Math.max(0, front) * 0.055;
      const sx = Math.sin(a) * 0.148;
      const sz = Math.cos(a) * 0.148;
      crown.add(mesh(new THREE.ConeGeometry(0.032, h, 8), goldMat, sx, 0.068 + h * 0.45, sz));
      crown.add(mesh(new THREE.SphereGeometry(0.018, 8, 6), pearlMat, sx, 0.068 + h, sz));
    }

    // 正面代表色寶石
    const gem = mesh(new THREE.OctahedronGeometry(0.042, 0), gemMat, 0, 0.048, 0.158);
    gem.scale.set(0.85, 1.15, 0.55);
    crown.add(gem);
    return crown;
  }

  /** ④ 預設上衣：平滑馬甲＋白色荷葉領口＋胸前小蝴蝶結＋雙肩蓬鬆泡泡袖 */
  function buildDefaultTop() {
    const bodice = new THREE.Group();
    bodice.name = 'top-default';
    const topMat = mat(colors.soft, { roughness: 0.76 });
    const accentMat = mat(colors.main, { roughness: 0.72 });
    const deepMat = mat(colors.deep, { roughness: 0.72 });

    // 圓潤上身馬甲
    const pts = [
      new THREE.Vector2(0.185, 0.0),
      new THREE.Vector2(0.175, 0.12),
      new THREE.Vector2(0.190, 0.28),
      new THREE.Vector2(0.155, 0.40),
      new THREE.Vector2(0.085, 0.43),
    ];
    bodice.add(mesh(new THREE.LatheGeometry(pts, 20), topMat, 0, 0, 0));

    // 胸前柔白小面板
    const panel = mesh(capsuleGeo(0.055, 0.18, 6, 10), whiteMat, 0, 0.22, 0.14);
    panel.scale.set(1.15, 1, 0.35);
    bodice.add(panel);

    // 白色圓潤荷葉領（兩片弧形領片）
    for (const s of [-1, 1]) {
      const collar = mesh(new THREE.SphereGeometry(0.075, 12, 10), whiteMat, s * 0.065, 0.39, 0.075);
      collar.scale.set(1.15, 0.42, 0.85);
      collar.rotation.z = s * -0.22;
      bodice.add(collar);
    }
    const backCollar = mesh(new THREE.TorusGeometry(0.105, 0.024, 8, 18), whiteMat, 0, 0.40, 0);
    backCollar.rotation.x = Math.PI / 2;
    bodice.add(backCollar);

    // 胸前迷你蝴蝶結
    const frontBow = makeBow(accentMat, deepMat, 0.58);
    frontBow.position.set(0, 0.34, 0.175);
    bodice.add(frontBow);

    // 雙肩圓潤泡泡袖＋白花邊袖口
    const makeSleeve = (tag) => {
      const sg = new THREE.Group();
      sg.name = 'sleeve-' + tag;
      const puff = mesh(new THREE.SphereGeometry(0.102, 16, 12), topMat, 0, 0.0, 0);
      puff.scale.set(1.05, 0.96, 1.05);
      sg.add(puff);
      const cuff = mesh(new THREE.TorusGeometry(0.062, 0.016, 8, 16), whiteMat, 0, -0.075, 0);
      cuff.rotation.x = Math.PI / 2;
      sg.add(cuff);
      return sg;
    };

    return {
      parts: {
        torso: bodice,
        armL: makeSleeve('L'),
        armR: makeSleeve('R'),
      },
    };
  }

  /** ⑤ 預設裙子：3D 波浪縐褶蓬蓬裙＋白蕾絲裙撐下擺＋腰帶與背後大蝴蝶結 */
  function buildDefaultSkirt() {
    skirtPivot = new THREE.Group();
    skirtPivot.name = 'skirt-default';
    const mainMat = mat(colors.main, { roughness: 0.76 });
    const deepMat = mat(colors.deep, { roughness: 0.70 });
    const softMat = mat(colors.soft, { roughness: 0.76 });

    // 主裙身（帶柔和縐褶）
    skirtPivot.add(mesh(makePleatedSkirtGeo(), mainMat, 0, 0.0, 0));

    // 白色波浪蕾絲底裙（細緻一圈從粉紅裙擺下方微微露出）
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const puff = mesh(new THREE.SphereGeometry(0.068, 10, 8), whiteMat, Math.sin(a) * 0.49, -0.535, Math.cos(a) * 0.49);
      puff.scale.set(1.15, 0.65, 1.15);
      skirtPivot.add(puff);
    }

    // 緞面腰帶
    skirtPivot.add(mesh(new THREE.CylinderGeometry(0.194, 0.212, 0.088, 22), deepMat, 0, 0.0, 0));

    // 背後大蝴蝶結（跟隨鏡頭常看背影，特別可愛！）
    const backBow = makeBow(softMat, deepMat, 1.35);
    backBow.position.set(0, -0.02, -0.22);
    backBow.rotation.y = Math.PI;
    skirtPivot.add(backBow);

    return skirtPivot;
  }

  /** ⑥ 預設鞋子：白色短襪＋圓頭瑪莉珍小皮鞋（含鞋帶與小裝飾） */
  function buildDefaultShoes() {
    const shoeMat = mat(colors.deep, { roughness: 0.42, metalness: 0.06 });
    const strapMat = mat(colors.main, { roughness: 0.52 });
    const soleMat = mat(shadeHex(colors.deep, 0.62), { roughness: 0.8 });
    const accentMat = mat(colors.soft, { roughness: 0.6 });

    const makeShoe = (tag) => {
      const sg = new THREE.Group();
      sg.name = 'shoe-' + tag;
      // 白色短襪＋上緣小波浪花邊
      sg.add(mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.105, 14), whiteMat, 0, 0.048, 0));
      const sockRim = mesh(new THREE.TorusGeometry(0.056, 0.013, 8, 16), whiteMat, 0, 0.098, 0);
      sockRim.rotation.x = Math.PI / 2;
      sg.add(sockRim);

      // 圓頭鞋身
      const upper = mesh(new THREE.SphereGeometry(0.076, 16, 12), shoeMat, 0, -0.012, 0.036);
      upper.scale.set(0.95, 0.62, 1.44);
      sg.add(upper);

      // 平整鞋底（貼齊 y = 0）
      const sole = mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.022, 14), soleMat, 0, -0.048, 0.036);
      sole.scale.set(1.0, 1.0, 1.46);
      sg.add(sole);

      // 瑪莉珍鞋帶＋小圓飾釦（貼合鞋背弧度）
      const strap = mesh(new THREE.TorusGeometry(0.054, 0.011, 8, 16, Math.PI), strapMat, 0, -0.014, 0.028);
      strap.scale.set(1.18, 0.88, 1.0);
      sg.add(strap);
      sg.add(mesh(new THREE.SphereGeometry(0.015, 8, 6), accentMat, 0, 0.028, 0.085));
      return sg;
    };

    return {
      parts: {
        footL: makeShoe('L'),
        footR: makeShoe('R'),
      },
    };
  }

  // ---------- 啟用可擴充紙娃娃插槽管理器（原六格＋造型室動態註冊 glasses、outfit） ----------
  const slots = createSlotManager({
    anchors,
    initialSlots: DEFAULT_SLOTS,
    onFace: applyFaceTextures,
  });
  slots.registerSlot('glasses', { anchors: ['head'], kind: 'mesh' });
  slots.registerSlot('outfit', { anchors: ['torso', 'armL', 'armR', 'forearmL', 'forearmR', 'waist', 'legL', 'legR', 'kneeL', 'kneeR'], kind: 'mesh' });

  slots.registerSlot('prop', { anchors: ['handR'], kind: 'mesh' }); // 特殊服裝手上的小道具（2026-12-24）
  let propObj = null;
  let propOn = true;
  const handOwn = new Set(anchors.handR.children); // 手掌和大拇指

  const baseSkinHex = stateLook.skin;
  const defaultHair = buildDefaultHair(stateLook.hair);
  const defaultCrown = buildDefaultCrown(stateLook.crown);
  slots.mount('face', { id: 'default', look: stateLook });
  slots.mount('hair', { id: 'default', object: defaultHair });
  slots.mount('headwear', { id: 'default', object: defaultCrown });
  slots.mount('top', { id: 'default', ...buildDefaultTop() });
  slots.mount('skirt', { id: 'default', object: buildDefaultSkirt() });
  slots.mount('shoes', { id: 'default', ...buildDefaultShoes() });

  /**
   * 套用造型室完整造型（臉部 6 項＋自訂眼色／髮色＋服裝 6 項含套裝互斥）。
   * costume：聖誕禮物的特殊服裝（config/salon.json 的 costumes 其中一個，avatar/costumes.js），穿在外面，換掉衣服、帽子、鞋子
   */
  function applyStyle(rawStyle, rules, costume = null) {
    if (!rules) return;
    const special = costume ? buildCostume3D(costume, colors) : null;
    const s = normalizeStyle(rawStyle, rules);
    const eyeItem = itemOf(rules, 'eye', s.eye);
    const browItem = itemOf(rules, 'brow', s.brow);
    const noseItem = itemOf(rules, 'nose', s.nose);
    const mouthItem = itemOf(rules, 'mouth', s.mouth);
    const faceItem = itemOf(rules, 'faceShape', s.faceShape);
    const hairItem = itemOf(rules, 'hair', s.hair);
    const outfitItem = s.outfit > 0 ? itemOf(rules, 'outfit', s.outfit) : null;
    const topItem = s.top > 0 ? itemOf(rules, 'top', s.top) : null;
    const bottomItem = s.bottom > 0 ? itemOf(rules, 'bottom', s.bottom) : null;
    const glassesItem = s.glasses > 0 ? itemOf(rules, 'glasses', s.glasses) : null;
    const hatItem = s.hat > 0 ? itemOf(rules, 'hat', s.hat) : null;
    const shoesItem = itemOf(rules, 'shoes', s.shoes);

    // 1. 臉型 3D 頭型比例與膚色連動（臉和身體顏色一致）
    const sc = Array.isArray(faceItem?.scale) && faceItem.scale.length === 3 ? faceItem.scale : [1.02, 0.96, 0.98];
    headMesh.scale.set(sc[0], sc[1], sc[2]);
    const activeSkin = faceItem?.skin || baseSkinHex;
    skinMat.color?.set?.(activeSkin);
    skinShadeMat.color?.set?.(shadeHex(activeSkin, 0.94));

    // 2. 五官 Canvas 貼圖
    slots.mount('face', {
      id: `face-${s.eye}-${s.brow}-${s.nose}-${s.mouth}-${s.faceShape}`,
      look: {
        ...stateLook,
        skin: activeSkin,
        eye: s.eyeColor,
        hair: s.hairColor,
        eyeShape: eyeItem?.shape || 'classic',
        browShape: browItem?.shape || 'classic',
        noseShape: noseItem?.shape || 'classic',
        mouthShape: mouthItem?.shape || 'classic',
        faceShape: faceItem || {},
      },
    });
    lastBlink = false;

    // 3. 3D 髮型（含走路擺動樞紐）
    const builtHair = buildHair3D(hairItem, s.hairColor, colors);
    hairBackPivot = builtHair.pivot || null;
    slots.mount('hair', {
      id: 'hair-' + s.hair,
      object: builtHair.object,
      dispose: () => disposeTree(builtHair.object),
    });

    // 4. 3D 眼鏡（0 = 不戴）
    if (glassesItem && !(special && costume.style === 'aurora')) { // 護目鏡會撞到眼鏡
      const glObj = buildGlasses3D(glassesItem);
      slots.mount('glasses', {
        id: 'glasses-' + s.glasses,
        object: glObj,
        dispose: () => disposeTree(glObj),
      });
    } else {
      slots.clear('glasses');
    }

    // 5. 3D 帽子／頭飾（0 = 不戴）
    if (special) {
      slots.mount('headwear', { id: 'costume-' + costume.id, object: special.hat, dispose: () => disposeTree(special.hat) });
    } else if (hatItem) {
      const hatObj = buildHat3D(hatItem, colors);
      slots.mount('headwear', {
        id: 'hat-' + s.hat,
        object: hatObj,
        dispose: () => disposeTree(hatObj),
      });
    } else {
      slots.clear('headwear');
    }

    // 6. 套裝 vs 上衣＋褲子（嚴格互斥）
    skirtPivot = null;
    if (special) {
      slots.clear('top');
      slots.clear('skirt');
      skirtPivot = special.skirtPivot;
      slots.mount('outfit', { id: 'costume-' + costume.id, parts: special.parts, dispose: () => disposeTree(Object.values(special.parts)) });
    } else if (outfitItem) {
      slots.clear('top');
      slots.clear('skirt');
      const builtOutfit = buildOutfit3D(outfitItem, colors);
      skirtPivot = builtOutfit.skirtPivot || null;
      slots.mount('outfit', {
        id: 'outfit-' + s.outfit,
        parts: builtOutfit.parts,
        dispose: () => disposeTree(Object.values(builtOutfit.parts)),
      });
    } else {
      slots.clear('outfit');
      const builtTop = buildTop3D(topItem, colors);
      slots.mount('top', {
        id: 'top-' + s.top,
        parts: builtTop.parts,
        dispose: () => disposeTree(Object.values(builtTop.parts)),
      });
      const builtBottom = buildBottom3D(bottomItem, colors);
      skirtPivot = builtBottom.skirtPivot || null;
      slots.mount('skirt', {
        id: 'bottom-' + s.bottom,
        parts: builtBottom.parts,
        dispose: () => disposeTree(Object.values(builtBottom.parts)),
      });
    }

    // 7. 3D 鞋子
    const builtShoes = special ? { parts: special.shoes } : buildShoes3D(shoesItem, colors);
    slots.mount('shoes', {
      id: special ? 'costume-' + costume.id : 'shoes-' + s.shoes,
      parts: builtShoes.parts,
      dispose: () => disposeTree(Object.values(builtShoes.parts)),
    });

    // 8. 特殊服裝手上的小道具、披風
    propObj = special?.prop || null;
    if (propObj) { const o = propObj; slots.mount('prop', { id: 'costume-' + costume.id, object: o, dispose: () => disposeTree(o) }); } else slots.clear('prop');
    thighs = [];
    for (const o of anchors.waist.children) o.traverse((x) => { if (x.name === 'thigh-L' || x.name === 'thigh-R') thighs.push(x); });
    capes = [];
    if (special) for (const o of Object.values(special.parts)) o.traverse((x) => { if (x.name === 'cape') capes.push(x); });
    syncProp();
  }
  let capes = []; // 披風、氧氣瓶：坐下、躺下時先收起來
  let thighs = []; // 褲子的大腿上段（avatar/wardrobe.js 的 'thigh-L'、'thigh-R'）
  /**
   * 腿擺得像真人（2026-12-24 家長：走路、坐著的腳怪怪的）。所有動作都照舊寫「髖、膝」兩個角度，擺好以後叫這個換算（engine/legs.js）：
   * 走路時整條大腿從胯下一起擺；坐著時大腿、小腿變成正常的長度。on = false：照原本的（潛水衣是另外一套衣服）。
   */
  function settleLegs(on = true) {
    let drop = LEG.drop;
    for (const g of [leftLeg, rightLeg]) {
      const q = on ? naturalLeg(g.hip.rotation.x, g.knee.rotation.x) : LEG_REST;
      if (on) { g.hip.rotation.x = q.hip; g.knee.rotation.x = q.knee; }
      g.hip.position.y = q.y;
      g.hip.position.z = q.z;
      g.knee.position.y = g.foot.position.y = -LEG.part * q.long;
      for (const o of g.stretch) o.scale.y = q.long;
      g.thigh.rotation.x = q.thigh;
      g.thigh.scale.y = q.thighLong;
      for (const o of thighs) if ((o.name === 'thigh-L') === (g.side < 0)) { o.rotation.x = q.thigh; o.scale.y = q.thighLong; }
      drop = Math.min(drop, q.drop);
    }
    if (drop) body.position.y -= drop; // animate() 每一格都會先放回原本的高度
  }
  /** 手上拿了別的東西（飛盤、斧頭、飲料…）或正在玩設施，小道具先收起來 */
  function syncProp() {
    if (propObj) propObj.visible = propOn && !anchors.handR.children.some((o) => o !== propObj && !handOwn.has(o) && o.visible);
  }

  const scale = look.scale || 1;
  group.scale.setScalar(scale);

  // ---------- 動作與自動眨眼 ----------
  const motion = createMotionState();
  let lastBlink = false;

  function applyPose(pose) {
    syncProp();
    body.position.y = pose.bodyY;
    body.rotation.y = 0;
    head.rotation.x = pose.headX;
    head.rotation.y = 0;
    head.rotation.z = pose.headZ;

    leftLeg.hip.rotation.x = pose.legLX;
    rightLeg.hip.rotation.x = pose.legRX;
    leftLeg.knee.rotation.x = pose.kneeLX;
    rightLeg.knee.rotation.x = pose.kneeRX;

    leftArm.shoulder.rotation.x = pose.armLX;
    rightArm.shoulder.rotation.x = pose.armRX;
    leftArm.shoulder.rotation.z = pose.armLZ;
    rightArm.shoulder.rotation.z = pose.armRZ;
    leftArm.elbow.rotation.x = pose.elbowLX;
    rightArm.elbow.rotation.x = pose.elbowRX;
    leftArm.elbow.rotation.z = pose.elbowLZ;
    rightArm.elbow.rotation.z = pose.elbowRZ;

    if (hairBackPivot) {
      hairBackPivot.rotation.x = pose.hairBackX;
      hairBackPivot.rotation.z = pose.hairBackZ;
    }
    if (skirtPivot) {
      skirtPivot.rotation.z = pose.skirtZ;
    }

    if (pose.blink !== lastBlink && faceTexOpen && faceTexClosed) {
      lastBlink = pose.blink;
      headMat.map = pose.blink ? faceTexClosed : faceTexOpen;
      headMat.needsUpdate = true;
    }
  }

  // 一開場就套用自然的站立微彎姿勢（避免第 0 格呈現僵直）
  applyPose(stepPrincessPose(motion, 0, 0));

  return {
    group,
    slots,
    parts: {
      body,
      head,
      hair: defaultHair,
      crown: defaultCrown,
      legL: leftLeg.hip,
      legR: rightLeg.hip,
      kneeL: leftLeg.knee,
      kneeR: rightLeg.knee,
      footL: leftLeg.foot,
      footR: rightLeg.foot,
      armL: leftArm.shoulder,
      armR: rightArm.shoulder,
      elbowL: leftArm.elbow,
      elbowR: rightArm.elbow,
      handL: leftArm.hand,
      handR: rightArm.hand,
      anchors,
      slots,
      /** 現在穿的裙子（褲子沒有）：坐著時裙襬往前翻（2026-12-23） */
      get skirt() { return skirtPivot; },
      /** 特殊服裝的披風、氧氣瓶（沒有就是空的） */
      get capes() { return capes; },
    },
    /** 更新臉部顏色或表情 */
    setLook(nextLook) {
      slots.mount('face', { id: nextLook?.id || 'custom', look: { ...stateLook, ...nextLook } });
      lastBlink = false;
    },
    /** 現在的臉（換表情以前先記下來，玩完再用 setLook 換回去，2026-12-23） */
    lookNow: () => ({ eyeShape: 'classic', mouthShape: 'classic', ...stateLook }),
    /** 套用造型室完整造型 */
    applyStyle,
    /** 每一格全部動作都擺好以後叫一次 */
    settleLegs,
    /** 特殊服裝手上的小道具要不要拿著（玩設施時收起來） */
    showProp(v) { propOn = !!v; syncProp(); },
    /** 釋放小公主佔用的貼圖與幾何資源（造型室預覽關閉時使用） */
    dispose() {
      for (const s of slots.listSlots()) slots.clear(s.id);
      faceTexOpen?.dispose?.();
      faceTexClosed?.dispose?.();
      disposeTree(group);
    },
    /** speed：每秒走幾公尺（0 = 停著）；pose：外面算好的姿勢（溜滑板，engine/skateboard.js 的 skatePose），有給就用它 */
    animate(dt, speed, pose = null) {
      if (pose) { stepPrincessPose(motion, dt, 0); applyPose(pose); return; }
      applyPose(stepPrincessPose(motion, dt, speed));
    },
  };
}
