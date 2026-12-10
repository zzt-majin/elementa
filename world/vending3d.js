// world/vending3d.js
// 販賣機、飲料瓶、天使翅膀、煙火的 3D（2026-12-05 事件 2，全部自己畫的）。
//   販賣機：粉紅色機身、上方深粉紅頂、窗戶裡兩排飲料（草莓、葡萄、蘋果）、右邊投幣孔＋三顆口味按鈕（紅、紫、綠）、下面取物口。
//   飲料瓶：草莓（粉紅瓶身、白標籤上紅草莓）、葡萄（紫色瓶身、葡萄串）、蘋果（綠色瓶身、紅蘋果）。
// 顏色都從 config/toys.json 來（craft.types.vending.colors、vending.drinks[].colors、vending.colors）。
import * as THREE from 'three';
import { smoothMat, shadeHex, latheGeo } from './buildings.js';

function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 水果的小圖（瓶子標籤上、販賣機按鈕旁邊）：s 草莓、g 葡萄、a 蘋果 */
function makeFruit(code, c, s = 1) {
  const g = new THREE.Group();
  const fruit = smoothMat(c.fruit || '#e53935', { roughness: 0.5 });
  const leaf = smoothMat(c.leaf || '#43a047', { roughness: 0.7 });
  if (code === 'g') {
    // 葡萄串：一顆顆小圓排成倒三角
    const geo = new THREE.SphereGeometry(0.018 * s, 10, 8);
    const rows = [[-0.03, 0, 0.03], [-0.015, 0.015], [0]];
    rows.forEach((xs, i) => xs.forEach((x) => g.add(mesh(geo, fruit, x * s, -i * 0.028 * s + 0.02 * s, 0, false))));
    g.add(mesh(new THREE.BoxGeometry(0.03 * s, 0.014 * s, 0.006 * s), leaf, 0.012 * s, 0.048 * s, 0, false));
  } else if (code === 's') {
    // 草莓：倒過來的圓錐＋上面的葉子
    const body = mesh(new THREE.ConeGeometry(0.035 * s, 0.07 * s, 12), fruit, 0, -0.005 * s, 0, false);
    body.rotation.x = Math.PI;
    g.add(body);
    g.add(mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.01 * s, 10), leaf, 0, 0.033 * s, 0, false));
  } else {
    // 蘋果：圓圓的＋梗＋一片葉子
    g.add(mesh(new THREE.SphereGeometry(0.036 * s, 14, 10), fruit, 0, 0, 0, false));
    g.add(mesh(new THREE.CylinderGeometry(0.004 * s, 0.004 * s, 0.025 * s, 6), smoothMat('#7a4a2a'), 0, 0.042 * s, 0, false));
    g.add(mesh(new THREE.BoxGeometry(0.03 * s, 0.006 * s, 0.014 * s), leaf, 0.016 * s, 0.045 * s, 0, false));
  }
  return g;
}

/**
 * 一瓶飲料（高約 0.24 公尺，底部在原點，瓶口朝 +y，標籤朝 +z）。drink：vending.drinks 的一種
 */
export function makeBottle(drink, scale = 1, opts = {}) {
  if (drink?.effect === 'parade') return makeCracker(drink, scale, opts); // 蘇打餅乾（2026-12-10）
  const c = drink?.colors || {};
  const g = new THREE.Group();
  const glass = smoothMat(c.bottle || '#ff8fb1', { roughness: 0.25, metalness: 0.05 });
  g.add(mesh(latheGeo([[0.001, 0], [0.052, 0.004], [0.058, 0.02], [0.058, 0.15], [0.04, 0.19], [0.022, 0.205], [0.022, 0.215]], 18), glass, 0, 0, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 14), smoothMat(c.cap || '#e2557a', { roughness: 0.5 }), 0, 0.228, 0, false));
  // 白色標籤一圈＋前面的水果
  g.add(mesh(new THREE.CylinderGeometry(0.0595, 0.0595, 0.075, 18, 1, true), smoothMat(c.label || '#ffffff', { roughness: 0.6, side: THREE.DoubleSide }), 0, 0.09, 0, false));
  const f = makeFruit(drink?.code, c, 0.9);
  f.position.set(0, 0.09, 0.064);
  g.add(f);
  // 瓶身亮光
  g.add(mesh(new THREE.BoxGeometry(0.008, 0.1, 0.004), smoothMat('#ffffff', { transparent: true, opacity: 0.6 }), -0.03, 0.1, 0.05, false));
  g.scale.setScalar(scale);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}

/**
 * 蘇打餅乾（2026-12-10）：淡黃色方形餅乾、上面一排排小洞（底部在原點、朝 +y 立著、正面朝 +z，和飲料瓶一樣）。
 * opts.pack：販賣機窗戶裡的藍色包裝（中間白色標籤上畫一片餅乾）。
 */
export function makeCracker(drink, scale = 1, opts = {}) {
  const c = drink?.colors || {};
  const g = new THREE.Group();
  const biscuit = smoothMat(c.biscuit || '#f3cf8a', { roughness: 0.85 });
  const edge = smoothMat(c.edge || '#d9a55a', { roughness: 0.85 });
  const hole = smoothMat(c.hole || '#b9813f', { roughness: 0.9 });
  const cracker = (s, z) => {
    const k = new THREE.Group();
    k.add(mesh(new THREE.BoxGeometry(0.12 * s, 0.12 * s, 0.016 * s), biscuit, 0, 0, 0, false));
    // 一圈深一點的邊（四條細長方塊）
    for (const [w, h, x, y] of [[0.124, 0.012, 0, 0.056], [0.124, 0.012, 0, -0.056], [0.012, 0.124, 0.056, 0], [0.012, 0.124, -0.056, 0]]) k.add(mesh(new THREE.BoxGeometry(w * s, h * s, 0.018 * s), edge, x * s, y * s, 0, false));
    const geo = new THREE.CylinderGeometry(0.0055 * s, 0.0055 * s, 0.004 * s, 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const d = mesh(geo, hole, i * 0.032 * s, j * 0.032 * s, 0.008 * s, false);
      d.rotation.x = Math.PI / 2;
      k.add(d);
    }
    k.position.z = z;
    return k;
  };
  if (opts.pack) {
    const pack = smoothMat(c.pack || '#4aa3df', { roughness: 0.4 });
    g.add(mesh(new THREE.BoxGeometry(0.15, 0.2, 0.05), pack, 0, 0.1, 0, false));
    g.add(mesh(new THREE.BoxGeometry(0.155, 0.02, 0.055), smoothMat(c.packDark || '#2f7fb8', { roughness: 0.5 }), 0, 0.19, 0, false)); // 上面封口
    g.add(mesh(new THREE.BoxGeometry(0.12, 0.1, 0.004), smoothMat(c.label || '#ffffff', { roughness: 0.6 }), 0, 0.09, 0.026, false));
    const k = cracker(0.7, 0.03);
    k.position.y = 0.09;
    g.add(k);
  } else {
    const k = cracker(1, 0);
    k.position.y = 0.06;
    g.add(k);
  }
  g.scale.setScalar(scale);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}

/**
 * 販賣機（佔 size.w × size.d 公尺，正面朝 +z）。drinks：vending.drinks（窗戶裡的飲料、右邊的按鈕顏色）
 */
export function makeVending(c = {}, size = { w: 2, d: 2 }, drinks = []) {
  const g = new THREE.Group();
  const body = smoothMat(c.body || '#f8a5c2', { roughness: 0.55 });
  const top = smoothMat(c.top || '#e2557a', { roughness: 0.5 });
  const trim = smoothMat(c.trim || '#ffffff', { roughness: 0.6 });
  const dark = smoothMat(c.slot || '#5b3a46', { roughness: 0.8 });
  const W = Math.min(1.35, size.w * 0.72);
  const D = Math.min(0.85, size.d * 0.45);
  const H = 1.95;
  const z0 = -0.08;
  // 底座（淡粉紅圓角平台）
  g.add(mesh(new THREE.BoxGeometry(W + 0.3, 0.06, D + 0.4), smoothMat(c.base || '#fbc2d6', { roughness: 0.85 }), 0, 0.03, z0 + 0.1, false));
  // 機身＋四個圓角
  g.add(mesh(new THREE.BoxGeometry(W - 0.12, H, D), body, 0, 0.06 + H / 2, z0));
  g.add(mesh(new THREE.BoxGeometry(W, H, D - 0.12), body, 0, 0.06 + H / 2, z0));
  const corner = new THREE.CylinderGeometry(0.06, 0.06, H, 12);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(corner, body, sx * (W / 2 - 0.06), 0.06 + H / 2, z0 + sz * (D / 2 - 0.06)));
  // 上方深粉紅頂（往前凸一點）＋白色小愛心
  g.add(mesh(new THREE.BoxGeometry(W + 0.1, 0.24, D + 0.12), top, 0, 0.06 + H + 0.1, z0 + 0.03));
  const heart = new THREE.Group();
  heart.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), trim, -0.045, 0.02, 0, false));
  heart.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), trim, 0.045, 0.02, 0, false));
  const tip = mesh(new THREE.ConeGeometry(0.083, 0.11, 12), trim, 0, -0.055, 0, false);
  tip.rotation.x = Math.PI;
  heart.add(tip);
  heart.position.set(0, 0.06 + H + 0.1, z0 + D / 2 + 0.1);
  g.add(heart);
  // 窗戶（左邊大大的，裡面兩排飲料）
  const fz = z0 + D / 2;
  const winW = W * 0.6;
  const winX = -W * 0.14;
  const winY0 = 0.75;
  const winH = 0.95;
  g.add(mesh(new THREE.BoxGeometry(winW + 0.08, winH + 0.08, 0.03), trim, winX, winY0 + winH / 2, fz + 0.005));
  g.add(mesh(new THREE.BoxGeometry(winW, winH, 0.02), smoothMat(c.window || '#dff4ff', { roughness: 0.2 }), winX, winY0 + winH / 2, fz + 0.012, false));
  const list = drinks.length ? drinks : [{ code: 's' }, { code: 'g' }, { code: 'a' }];
  for (let row = 0; row < 2; row++) {
    const y = winY0 + 0.06 + row * 0.46;
    g.add(mesh(new THREE.BoxGeometry(winW - 0.06, 0.02, 0.12), trim, winX, y - 0.01, fz + 0.04, false)); // 架子
    for (let i = 0; i < 3; i++) {
      const b = makeBottle(list[(row * 3 + i) % list.length], 1.25, { pack: true });
      b.position.set(winX + (i - 1) * (winW / 3.2), y, fz + 0.05);
      g.add(b);
    }
  }
  // 右邊：投幣孔＋口味按鈕（紅、紫、綠；2026-12-10 多一顆藍色蘇打餅乾）
  const px = W / 2 - W * 0.17;
  g.add(mesh(new THREE.BoxGeometry(W * 0.24, 1.0, 0.03), trim, px, 1.25, fz + 0.005));
  g.add(mesh(new THREE.BoxGeometry(0.05, 0.14, 0.03), dark, px, 1.6, fz + 0.022, false));
  const nBtn = Math.min(4, list.length);
  list.slice(0, nBtn).forEach((d, i) => {
    const btn = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), smoothMat(d.colors?.button || ['#e53935', '#8e44ad', '#43a047', '#4aa3df'][i], { roughness: 0.35 }), px, 1.4 - i * (nBtn > 3 ? 0.16 : 0.2), fz + 0.03, false);
    btn.rotation.x = Math.PI / 2;
    btn.name = 'vend-btn-' + (d.code || i);
    g.add(btn);
  });
  // 下面的取物口
  g.add(mesh(new THREE.BoxGeometry(W * 0.62, 0.28, 0.03), trim, -W * 0.08, 0.38, fz + 0.005));
  g.add(mesh(new THREE.BoxGeometry(W * 0.55, 0.2, 0.03), dark, -W * 0.08, 0.38, fz + 0.015, false));
  g.add(mesh(new THREE.BoxGeometry(W + 0.02, 0.05, D + 0.02), shadeHex ? smoothMat(shadeHex(c.body || '#f8a5c2', 0.85)) : body, 0, 0.09, z0, false));
  return g;
}

/**
 * 天使翅膀（掛在小公主背後 anchors.back，翅膀往 -z 後面、往兩邊張開）。
 * 回傳 { group, flap(t) }：flap 讓翅膀拍動
 */
export function makeWings(colors = {}, size = 1) {
  const g = new THREE.Group();
  const white = smoothMat(colors.wing || '#ffffff', { roughness: 0.6, side: THREE.DoubleSide });
  const edge = smoothMat(colors.wingEdge || '#ffd6e5', { roughness: 0.6, side: THREE.DoubleSide });
  const sides = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.05, 0, -0.03);
    // 三層羽毛：大的在上、越往下越短
    const feathers = [[0.36, 0.13, 0.1, 0.0], [0.3, 0.11, 0.0, -0.08], [0.22, 0.09, -0.06, -0.16]];
    feathers.forEach(([len, wid, y, z], i) => {
      const f = mesh(new THREE.SphereGeometry(1, 14, 10), i === 0 ? white : (i === 1 ? white : edge), sx * len * 0.55, y, z - 0.04, false);
      f.scale.set(len * 0.55, wid, 0.025);
      f.rotation.z = sx * (0.35 - i * 0.18);
      pivot.add(f);
    });
    pivot.rotation.y = sx * 0.5; // 往後張開
    g.add(pivot);
    sides.push({ pivot, sx });
  }
  g.scale.setScalar(size);
  g.traverse((o) => { o.raycast = () => {}; });
  return {
    group: g,
    flap(t, speed = 3.2) {
      const a = Math.sin(t * speed * Math.PI * 2) * 0.38;
      for (const s of sides) s.pivot.rotation.y = s.sx * (0.55 + a);
    },
  };
}

/**
 * 煙火：一朵一朵在天上開花。burst(x, y, z, color) 開一朵；update(dt) 每一格呼叫；clear() 全部收掉。
 */
export function makeFireworks(scene) {
  const group = new THREE.Group();
  group.name = 'fireworks';
  scene.add(group);
  const geo = new THREE.SphereGeometry(0.06, 6, 5);
  const live = [];
  return {
    group,
    burst(x, y, z, color = '#ffd166', n = 22) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false });
      const parts = [];
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.raycast = () => {};
        m.position.set(x, y, z);
        const a = (i / n) * Math.PI * 2;
        const up = Math.random() * 1.6 - 0.6;
        const sp = 2.4 + Math.random() * 1.2;
        parts.push({ m, vx: Math.cos(a) * sp, vy: up * sp * 0.6, vz: Math.sin(a) * sp });
        group.add(m);
      }
      live.push({ parts, mat, t: 0, life: 1.4 });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i];
        b.t += dt;
        for (const p of b.parts) {
          p.vy -= 2.2 * dt;
          p.m.position.x += p.vx * dt;
          p.m.position.y += p.vy * dt;
          p.m.position.z += p.vz * dt;
          p.vx *= 0.97;
          p.vz *= 0.97;
        }
        b.mat.opacity = Math.max(0, 1 - b.t / b.life);
        if (b.t >= b.life) {
          for (const p of b.parts) group.remove(p.m);
          live.splice(i, 1);
        }
      }
    },
    get count() { return live.length; },
    clear() { for (const b of live) for (const p of b.parts) group.remove(p.m); live.length = 0; },
  };
}
