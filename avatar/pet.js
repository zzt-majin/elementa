// avatar/pet.js
// 3D 寵物（原創，平滑圓潤立體版，2026-12-01 家長確認示意圖升級）：
//   狗（tudog 土狗、shepherd 狼犬、husky 哈士奇、lab 拉不拉多）：圓潤膠囊身體、項圈吊牌、立體吻部、眼神光＋眨眼、粉嫩內耳、品種特色尾巴與肉球腳掌。
//   貓（cat）：嬌小流線身體、柔弧條紋、白手套肉球、圓臉粉鼻＋鬍鬚、M 字額紋、S 型兩節捲尾。
// 肚子餓（歐巴幣為負）時：整隻趴在地上不動（前腳前伸、後腳後收貼地、下巴靠前爪、垂耳垂尾掉淚）；吃飽會平順站起來。
// 顏色完全從 config/pets.json（含 20 組改毛色 palettes）讀取，不寫死。
import * as THREE from 'three';
import { createPetMotionState, stepPetPose } from './pet-pose.js';
import { makeSeaPet } from './sea-creatures.js';
import { makeDragon } from './dragon.js';

const INK = '#2f2127';
const PINK_EAR = '#ffd0dc';
const PINK_TONGUE = '#ff8da1';
const COLLAR_DOG = '#e85d75';
const COLLAR_CAT = '#ff88a8';
const GOLD_TAG = '#ffd34d';

/** 平滑膠囊體（相容無 CapsuleGeometry 的測試用假 three.js） */
function capsuleGeo(radius, length, capSegs = 8, radialSegs = 14) {
  if (typeof THREE.CapsuleGeometry === 'function') {
    return new THREE.CapsuleGeometry(radius, length, capSegs, radialSegs);
  }
  return new THREE.CylinderGeometry(radius, radius, length + radius * 2, radialSegs);
}

/** 共用：平滑材質、建立部件、外層 group（腳底在 y = 0，面向 +z） */
function kit(breed, scale) {
  const mats = new Map();
  const m = (color, extra = {}) => {
    const key = color + '|' + (extra.roughness ?? 0.8) + '|' + (extra.metalness ?? 0);
    if (!mats.has(key)) {
      mats.set(key, new THREE.MeshStandardMaterial({
        color,
        roughness: extra.roughness ?? 0.8,
        metalness: extra.metalness ?? 0,
        flatShading: false,
        ...extra,
      }));
    }
    return mats.get(key);
  };
  const mesh = (geo, color, x = 0, y = 0, z = 0, extra = {}) => {
    const o = new THREE.Mesh(geo, m(color, extra));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };
  const group = new THREE.Group();
  group.name = 'pet';
  const body = new THREE.Group(); // 跑步微彈、點了跳一下、肚子餓整隻降到草地趴著
  body.name = 'body';
  group.add(body);
  const s = (breed.size || 1) * scale;
  body.scale.set(s, s, s);
  return { mesh, group, body };
}

/** 帶雙重白色眼神光的可愛大眼睛（自動眨眼時縮放整個眼群組） */
function makeEye(mesh, irisColor, r = 0.032) {
  const g = new THREE.Group();
  // 眼白底
  const sclera = mesh(new THREE.SphereGeometry(r * 1.08, 12, 10), '#ffffff', 0, 0, -r * 0.14, { roughness: 0.35 });
  sclera.scale.set(1, 1.08, 0.72);
  g.add(sclera);
  // 虹膜（吃 config/pets.json 的 eye 顏色，哈士奇藍眼特別亮眼！）
  const iris = mesh(new THREE.SphereGeometry(r * 0.92, 12, 10), irisColor, 0, 0, r * 0.12, { roughness: 0.25 });
  iris.scale.set(1, 1.08, 0.65);
  g.add(iris);
  // 雙重白色眼神光
  const hi1 = mesh(new THREE.SphereGeometry(r * 0.34, 8, 6), '#ffffff', -r * 0.32, r * 0.34, r * 0.64, { roughness: 0.1 });
  hi1.castShadow = false;
  const hi2 = mesh(new THREE.SphereGeometry(r * 0.17, 6, 4), '#ffffff', r * 0.3, -r * 0.28, r * 0.64, { roughness: 0.1 });
  hi2.castShadow = false;
  g.add(hi1, hi2);
  return g;
}

/** 晶瑩眼淚（肚子餓時滑落） */
function addTears(head, mesh, xs, y, z) {
  const tears = [];
  for (const x of xs) {
    const t = mesh(new THREE.SphereGeometry(0.022, 10, 8), '#6cc4ff', x, y, z, { roughness: 0.18, metalness: 0.08 });
    t.scale.set(0.82, 1.45, 0.82);
    t.visible = false;
    t.castShadow = false;
    head.add(t);
    tears.push({ mesh: t, baseY: y });
  }
  return tears;
}

/** 可愛小項圈＋閃亮金色小吊牌 */
function addCollar(body, mesh, collarColor, y, z, r = 0.135) {
  const ring = mesh(new THREE.TorusGeometry(r, 0.024, 10, 22), collarColor, 0, y, z, { roughness: 0.55 });
  ring.rotation.x = Math.PI / 2 - 0.52;
  body.add(ring);
  const tag = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 14), GOLD_TAG, 0, y - 0.085, z + r * 0.88, { roughness: 0.28, metalness: 0.45 });
  tag.rotation.x = Math.PI / 2;
  body.add(tag);
}

/** 綁定純姿勢計算（avatar/pet-pose.js）到 3D 骨架 */
function bindAnimator({ legs, body, head, headBase, ears, tail, eyes, tongue, tears, mouth = null, cfg }) {
  const motion = createPetMotionState();
  const baseBodyY = body.position.y;

  function apply(p) {
    body.position.y = baseBodyY + p.bodyY;
    body.rotation.x = p.bodyPitch || 0; // 伸懶腰：前低後高
    body.rotation.z = p.bodyRoll || 0;  // 快快搖尾巴：屁股扭

    // 0: 左前、1: 右前、2: 左後、3: 右後
    legs[0].rotation.x = p.legFLX; legs[0].rotation.z = p.legFLZ;
    legs[1].rotation.x = p.legFRX; legs[1].rotation.z = p.legFRZ;
    legs[2].rotation.x = p.legBLX; legs[2].rotation.z = p.legBLZ;
    legs[3].rotation.x = p.legBRX; legs[3].rotation.z = p.legBRZ;

    head.position.y = headBase.y + p.headDropY;
    head.position.z = headBase.z + p.headFwdZ;
    head.rotation.x = p.headRotX;

    for (const e of ears) {
      e.pivot.rotation.x = e.baseX - p.earDroop * e.droopX;
      e.pivot.rotation.z = e.baseZ + e.side * p.earDroop * e.droopZ;
    }

    tail.rotation.x = p.tailX;
    tail.rotation.z = p.tailZ;

    const eyeY = p.blink ? 0.14 : (p.lie > 0.5 ? 0.82 : 1);
    for (const ey of eyes) ey.scale.y = eyeY;

    if (tongue) tongue.visible = p.showTongue;
    if (mouth) {
      // 打哈欠：平常藏起來，張嘴時慢慢變大
      mouth.visible = p.mouthOpen > 0.02;
      if (mouth.visible) mouth.scale.set(1, Math.max(0.05, p.mouthOpen), 1);
    }

    for (const tr of tears) {
      tr.mesh.visible = p.showTears;
      if (p.showTears) tr.mesh.position.y = tr.baseY - p.tearDrop;
    }
  }

  return {
    hop() { motion.hopT = 0.4; },
    /** mods：休息時的小動作（avatar/pet-tricks.js 的 trickMods） */
    animate(dt, speed, hungry, mods = null) {
      apply(stepPetPose(motion, dt, speed, hungry, cfg, mods));
    },
  };
}

/**
 * 一隻狗（tudog 土狗、shepherd 狼犬、husky 哈士奇、lab 拉不拉多）。
 * breed：petRules() 的一種（look、colors、size）；scale：config/world.json 的 pets.scale。
 * 回傳 { group, animate(dt, speed, hungry, mods), hop() }
 */
export function makeDog(breed, scale = 1) {
  const c = breed.colors;
  const look = breed.look;
  const isLab = look === 'lab';
  const isHusky = look === 'husky';
  const isShep = look === 'shepherd';
  const { mesh, group, body } = kit(breed, scale);

  // 1. 四肢：平滑圓潤膠囊＋可愛小肉球腳掌（腳底貼齊 y = 0）
  const legColor = isHusky ? c.light : c.body;
  const pawColor = c.light;
  const legR = isLab ? 0.056 : 0.048;
  const legs = [];
  for (const [x, z] of [[-0.115, 0.21], [0.115, 0.21], [-0.115, -0.21], [0.115, -0.21]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.30, z);
    pivot.add(mesh(capsuleGeo(legR, 0.17, 6, 12), legColor, 0, -0.135, 0));
    const paw = mesh(new THREE.SphereGeometry(legR * 1.12, 12, 10), pawColor, 0, -0.268, 0.025);
    paw.scale.set(1.02, 0.62, 1.32);
    pivot.add(paw);
    body.add(pivot);
    legs.push(pivot);
  }

  // 2. 圓潤流線身體（平滑膠囊橫放，告別方塊盒子！）
  const torsoR = isLab ? 0.172 : 0.152;
  const torso = mesh(capsuleGeo(torsoR, 0.36, 10, 18), c.body, 0, 0.42, 0);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.02, 1.0, 0.96);
  body.add(torso);

  // 柔和淺色肚子與蓬鬆胸毛
  if (!isShep) {
    const belly = mesh(capsuleGeo(torsoR * 0.72, 0.30, 8, 14), c.light, 0, 0.33, 0.01);
    belly.rotation.x = Math.PI / 2;
    belly.scale.set(1.0, 1.0, 0.55);
    body.add(belly);
  } else {
    // 德國狼犬經典深色背鞍
    const saddle = mesh(capsuleGeo(torsoR * 0.96, 0.24, 8, 16), c.dark, 0, 0.46, -0.04);
    saddle.rotation.x = Math.PI / 2;
    saddle.scale.set(1.03, 1.0, 0.62);
    body.add(saddle);
  }

  // 胸口蓬鬆毛（哈士奇大白圍脖、土狗與拉不拉多柔白胸毛）
  if (isHusky || look === 'tudog' || isLab) {
    const chest = mesh(new THREE.SphereGeometry(isHusky ? 0.15 : 0.125, 14, 12), c.light, 0, 0.43, 0.25);
    chest.scale.set(1.05, 1.05, 0.85);
    body.add(chest);
  }

  // 脖子＋可愛紅色小項圈與金色小吊牌
  const neck = mesh(capsuleGeo(0.095, 0.11, 6, 12), isHusky ? c.light : c.body, 0, 0.52, 0.27);
  neck.rotation.x = 0.42;
  body.add(neck);
  addCollar(body, mesh, COLLAR_DOG, 0.50, 0.27, isLab ? 0.145 : 0.13);

  // 3. 圓潤頭部＋立體吻部＋雙重眼神光＋品種耳朵
  const headBase = { x: 0, y: 0.61, z: 0.36 };
  const head = new THREE.Group();
  head.position.set(headBase.x, headBase.y, headBase.z);
  body.add(head);

  const headR = isLab ? 0.19 : 0.175;
  const cranium = mesh(new THREE.SphereGeometry(headR, 20, 16), c.body, 0, 0, 0);
  cranium.scale.set(1.04, 0.98, 1.02);
  head.add(cranium);

  if (isHusky) {
    // 哈士奇招牌白臉面罩＋額頭深色三火紋
    const mask = mesh(new THREE.SphereGeometry(0.155, 18, 14), c.light, 0, -0.025, 0.048);
    mask.scale.set(1.04, 0.92, 0.95);
    head.add(mask);
    for (const [bx, by, br, bl] of [[0, 0.115, 0.032, 0.055], [-0.055, 0.10, 0.024, 0.045], [0.055, 0.10, 0.024, 0.045]]) {
      const blaze = mesh(capsuleGeo(br, bl, 6, 8), c.dark, bx, by, 0.125);
      blaze.rotation.x = -0.35;
      head.add(blaze);
    }
  }

  // 圓潤吻部（告別生硬方塊嘴！）＋兩側小嘴邊肉
  const snoutCol = isShep ? c.dark : c.light;
  const snout = mesh(new THREE.SphereGeometry(isLab ? 0.095 : 0.084, 16, 12), snoutCol, 0, -0.048, 0.155);
  snout.scale.set(1.05, 0.82, 1.18);
  head.add(snout);
  for (const s of [-1, 1]) {
    const puff = mesh(new THREE.SphereGeometry(0.048, 10, 8), snoutCol, s * 0.044, -0.068, 0.185);
    puff.scale.set(1.05, 0.85, 0.95);
    head.add(puff);
  }

  // 微亮圓潤黑鼻子
  const nose = mesh(new THREE.SphereGeometry(0.038, 12, 10), INK, 0, -0.018, 0.248, { roughness: 0.28, metalness: 0.05 });
  nose.scale.set(1.22, 0.85, 0.88);
  head.add(nose);

  // 開心微露的小粉紅舌頭（肚子餓自動收起來）
  const tongue = mesh(capsuleGeo(0.026, 0.036, 6, 10), PINK_TONGUE, 0, -0.105, 0.205, { roughness: 0.45 });
  tongue.scale.set(1.05, 1.0, 0.42);
  tongue.rotation.x = -0.25;
  tongue.castShadow = false;
  head.add(tongue);

  // 雙重眼神光大眼睛＋可愛豆豆眉
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = makeEye(mesh, c.eye, 0.033);
    eye.position.set(s * 0.078, 0.038, 0.145);
    eye.rotation.y = s * 0.28;
    head.add(eye);
    eyes.push(eye);

    const brow = mesh(new THREE.SphereGeometry(0.022, 8, 6), isHusky ? c.light : c.light, s * 0.072, 0.096, 0.132);
    brow.scale.set(1.2, 0.65, 0.55);
    brow.castShadow = false;
    head.add(brow);
  }

  // 品種耳朵（支援肚子餓向後垂！）
  const ears = [];
  if (isLab) {
    // 拉不拉多：軟綿綿圓弧垂耳
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.165, 0.06, -0.01);
      const ear = mesh(capsuleGeo(0.056, 0.12, 8, 12), c.dark, 0, -0.085, 0);
      ear.scale.set(0.48, 1.0, 1.05);
      pivot.add(ear);
      pivot.rotation.z = s * 0.22;
      head.add(pivot);
      ears.push({ pivot, side: s, baseX: 0, baseZ: s * 0.22, droopX: 0.15, droopZ: -0.16 });
    }
  } else {
    // 立耳（土狗、德國狼犬、哈士奇）＋粉嫩內耳
    const earCol = isShep ? c.dark : c.body;
    const earH = isShep ? 0.19 : 0.145;
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.095, 0.13, -0.015);
      const outer = mesh(new THREE.ConeGeometry(0.062, earH, 12), earCol, 0, earH * 0.45, 0);
      outer.scale.set(1.0, 1.0, 0.62);
      pivot.add(outer);
      const inner = mesh(new THREE.ConeGeometry(0.038, earH * 0.72, 10), PINK_EAR, 0, earH * 0.38, 0.018);
      inner.scale.set(1.0, 1.0, 0.45);
      inner.castShadow = false;
      pivot.add(inner);
      const baseZ = s * -0.22;
      pivot.rotation.z = baseZ;
      head.add(pivot);
      ears.push({ pivot, side: s, baseX: 0, baseZ, droopX: 1.15, droopZ: -0.75 });
    }
  }

  const tears = addTears(head, mesh, [-0.08, 0.08], -0.005, 0.158);

  // 4. 品種特色蓬鬆尾巴（兩段有弧度！）
  const tail = new THREE.Group();
  tail.position.set(0, 0.48, -0.32);
  body.add(tail);
  const tailCol = isShep ? c.dark : c.body;
  const tailR = isHusky ? 0.062 : isLab ? 0.052 : 0.042;
  tail.add(mesh(capsuleGeo(tailR, 0.14, 8, 12), tailCol, 0, 0.09, 0));
  const tip = new THREE.Group();
  tip.position.set(0, 0.17, 0);
  tip.rotation.x = (isHusky || look === 'tudog') ? 0.65 : isShep ? -0.35 : 0.15;
  tail.add(tip);
  tip.add(mesh(capsuleGeo(tailR * (isHusky ? 1.08 : 0.82), 0.13, 8, 12), isHusky ? c.light : tailCol, 0, 0.08, 0));

  const tailUp = isShep ? -2.05 : isLab ? -1.45 : -0.68;
  return {
    group,
    ...bindAnimator({
      legs, body, head, headBase, ears, tail, eyes, tongue, tears,
      cfg: { tailUp, tailLie: -2.08, bodyDrop: 0.24, headDrop: 0.16, headFwd: 0.05 },
    }),
  };
}

/**
 * 一隻貓（look: 'cat'）：流線圓潤身體、柔弧虎斑條紋、白手套肉球、圓臉粉鼻與鬍鬚、S 型優雅長尾。
 */
export function makeCat(breed, scale = 1) {
  const c = breed.colors;
  const { mesh, group, body } = kit(breed, scale);

  // 1. 嬌小四肢＋白色小手套肉球
  const legs = [];
  for (const [x, z] of [[-0.085, 0.18], [0.085, 0.18], [-0.085, -0.18], [0.085, -0.18]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.26, z);
    pivot.add(mesh(capsuleGeo(0.036, 0.14, 6, 12), c.body, 0, -0.11, 0));
    const paw = mesh(new THREE.SphereGeometry(0.043, 12, 10), c.light, 0, -0.232, 0.018);
    paw.scale.set(1.02, 0.65, 1.25);
    pivot.add(paw);
    body.add(pivot);
    legs.push(pivot);
  }

  // 2. 圓潤貓身＋白肚皮＋背上柔弧虎斑條紋＋小項圈吊牌
  const torso = mesh(capsuleGeo(0.125, 0.28, 10, 18), c.body, 0, 0.36, 0);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.0, 1.0, 0.94);
  body.add(torso);

  const belly = mesh(capsuleGeo(0.092, 0.23, 8, 12), c.light, 0, 0.29, 0.01);
  belly.rotation.x = Math.PI / 2;
  belly.scale.set(1.0, 1.0, 0.55);
  body.add(belly);

  // 貼合背脊弧度的三道虎斑條紋
  for (const z of [-0.11, 0.0, 0.11]) {
    const stripe = mesh(new THREE.TorusGeometry(0.116, 0.018, 8, 18, Math.PI), c.dark, 0, 0.365, z);
    stripe.rotation.z = 0;
    stripe.scale.set(1.02, 0.96, 1.0);
    body.add(stripe);
  }
  addCollar(body, mesh, COLLAR_CAT, 0.43, 0.21, 0.105);

  // 3. 圓潤貓頭＋粉紅小鼻＋可愛 ω 嘴邊肉＋M 字額紋＋細鬍鬚＋粉嫩內耳
  const headBase = { x: 0, y: 0.54, z: 0.29 };
  const head = new THREE.Group();
  head.position.set(headBase.x, headBase.y, headBase.z);
  body.add(head);

  const cranium = mesh(new THREE.SphereGeometry(0.155, 20, 16), c.body, 0, 0, 0);
  cranium.scale.set(1.08, 0.96, 0.98);
  head.add(cranium);

  // 兩顆澎澎白嘴邊肉（ω 貓嘴感）
  for (const s of [-1, 1]) {
    const cheek = mesh(new THREE.SphereGeometry(0.048, 12, 10), c.light, s * 0.036, -0.052, 0.125);
    cheek.scale.set(1.05, 0.88, 0.88);
    head.add(cheek);
  }
  // 粉紅三角形小鼻
  const nose = mesh(new THREE.SphereGeometry(0.023, 10, 8), '#f08d99', 0, -0.018, 0.162, { roughness: 0.35 });
  nose.scale.set(1.18, 0.85, 0.78);
  head.add(nose);

  // 亮晶晶大貓眼（雙眼神光）
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = makeEye(mesh, c.eye, 0.034);
    eye.position.set(s * 0.068, 0.025, 0.122);
    eye.rotation.y = s * 0.30;
    head.add(eye);
    eyes.push(eye);
  }

  // 額頭三道小虎斑紋
  for (const [fx, rz] of [[-0.038, 0.16], [0, 0], [0.038, -0.16]]) {
    const mark = mesh(capsuleGeo(0.010, 0.036, 4, 8), c.dark, fx, 0.11, 0.105);
    mark.rotation.set(-0.55, 0, rz);
    mark.castShadow = false;
    head.add(mark);
  }

  // 粉嫩內耳貓耳（支援肚子餓向後垂）
  const ears = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.09, 0.115, -0.01);
    const outer = mesh(new THREE.ConeGeometry(0.058, 0.13, 12), c.body, 0, 0.055, 0);
    outer.scale.set(1.0, 1.0, 0.62);
    pivot.add(outer);
    const inner = mesh(new THREE.ConeGeometry(0.036, 0.09, 10), PINK_EAR, 0, 0.048, 0.016);
    inner.scale.set(1.0, 1.0, 0.45);
    inner.castShadow = false;
    pivot.add(inner);
    const baseZ = s * -0.28;
    pivot.rotation.z = baseZ;
    head.add(pivot);
    ears.push({ pivot, side: s, baseX: 0, baseZ, droopX: 1.05, droopZ: -0.82 });
  }

  // 兩邊各三根優雅微翹小鬍鬚
  for (const side of [-1, 1]) {
    for (const [dy, rz] of [[-0.028, 0.12], [-0.048, 0], [-0.068, -0.12]]) {
      const w = mesh(capsuleGeo(0.0035, 0.11, 4, 6), INK, side * 0.105, dy, 0.125);
      w.rotation.z = Math.PI / 2 + side * rz;
      w.castShadow = false;
      head.add(w);
    }
  }
  const tears = addTears(head, mesh, [-0.068, 0.068], -0.015, 0.135);

  // 打哈欠的粉紅嘴巴：放在鼻子下面、兩顆嘴邊肉中間，平常藏起來（2026-12-09）
  const mouth = new THREE.Group();
  mouth.position.set(0, -0.07, 0.15);
  const mouthIn = mesh(new THREE.SphereGeometry(0.032, 12, 10), '#c4566f', 0, -0.03, 0, { roughness: 0.5 });
  mouthIn.scale.set(1.0, 1.0, 0.45);
  mouthIn.castShadow = false;
  mouth.add(mouthIn);
  const yawnTongue = mesh(new THREE.SphereGeometry(0.02, 10, 8), PINK_TONGUE, 0, -0.048, 0.006, { roughness: 0.45 });
  yawnTongue.scale.set(1.1, 0.55, 0.6);
  yawnTongue.castShadow = false;
  mouth.add(yawnTongue);
  mouth.visible = false;
  head.add(mouth);

  // 4. 優雅兩節 S 型貓尾巴
  const tail = new THREE.Group();
  tail.position.set(0, 0.41, -0.24);
  body.add(tail);
  tail.add(mesh(capsuleGeo(0.030, 0.18, 6, 10), c.body, 0, 0.11, 0));
  const tip = new THREE.Group();
  tip.position.set(0, 0.21, 0);
  tip.rotation.x = 0.58;
  tail.add(tip);
  tip.add(mesh(capsuleGeo(0.026, 0.16, 6, 10), c.dark, 0, 0.095, 0));

  return {
    group,
    ...bindAnimator({
      legs, body, head, headBase, ears, tail, eyes, tongue: null, tears, mouth,
      cfg: { tailUp: -0.35, tailLie: -2.02, wagFast: 4.5, wagSize: 0.35, stride: 0.62, bounce: 0.032, bodyDrop: 0.20, headDrop: 0.14, headFwd: 0.045 },
    }),
  };
}

/** 照 look 做一隻：cat 是貓，sea 是收服的海洋寵物（avatar/sea-creatures.js），dragon 是黑龍（avatar/dragon.js，2026-12-10），其他是狗 */
export function makePet(breed, scale = 1) {
  if (breed?.look === 'sea') return makeSeaPet(breed, scale);
  if (breed?.look === 'dragon') return makeDragon(breed, scale);
  return breed?.look === 'cat' ? makeCat(breed, scale) : makeDog(breed, scale);
}
