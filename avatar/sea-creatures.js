// avatar/sea-creatures.js
// 五種海洋小怪的 3D 模型（2026-12-09 家長看過示意圖）：章魚、烏賊、水母、海星、海鰻。全部自己用圓球、膠囊組的，沒有外部素材。
// 島上的錯題小怪（world/monster3d.js）和收服後的海洋寵物（avatar/pet.js 的 makePet，look: 'sea'）共用。
// 每隻高度約 1、底部在 y = 0、臉朝 +z；group.userData.anim(t, moving) 每一格叫一次讓牠動起來。
import * as THREE from 'three';

const TAU = Math.PI * 2;
export const SEA_SPECIES = ['octopus', 'squid', 'jelly', 'star', 'eel'];

/** #rrggbb 乘上 k 變深（k < 1）或變淺（k > 1） */
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function kit() {
  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra }));
    return mats.get(key);
  };
  const ball = (r, color, x = 0, y = 0, z = 0, extra) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat(color, extra));
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  };
  const capsule = (r, len, color, extra) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 10), mat(color, extra));
    m.castShadow = true;
    return m;
  };
  return { mat, ball, capsule };
}

/** 一雙可愛的大眼睛＋腮紅＋微笑：y 眼睛高度、z 臉的前面、gap 兩眼距離、r 眼睛大小 */
function face(g, k, { y, z, gap, r = 0.07, smile = true }) {
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = k.ball(r, '#3d2a35', s * gap, y, z);
    eye.castShadow = false;
    g.add(eye);
    eyes.push(eye);
    const dot = k.ball(r * 0.35, '#ffffff', s * gap + r * 0.3, y + r * 0.35, z + r * 0.75);
    dot.castShadow = false;
    g.add(dot);
    const blush = k.ball(r * 0.9, '#ff9ab8', s * (gap + r * 1.6), y - r * 1.4, z - r * 0.5);
    blush.scale.set(1, 0.6, 0.35);
    blush.castShadow = false;
    g.add(blush);
  }
  if (smile) {
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, r * 0.2, 6, 14, Math.PI), k.mat('#3d2a35'));
    mouth.position.set(0, y - r * 1.5, z);
    mouth.rotation.z = Math.PI;
    g.add(mouth);
  }
  return eyes;
}

/** 章魚：圓頭、八隻往上捲的腳（一串越來越小的圓球） */
function octopus(color) {
  const k = kit();
  const g = new THREE.Group();
  const deep = shade(color, 0.86);
  const head = k.ball(0.42, color, 0, 0.62, 0);
  head.scale.set(1, 1.1, 1);
  g.add(head);
  const shine = k.ball(0.08, '#ffffff', -0.16, 0.86, 0.28, { transparent: true, opacity: 0.6 });
  shine.scale.set(1.3, 0.8, 0.6);
  shine.castShadow = false;
  g.add(shine);
  face(g, k, { y: 0.64, z: 0.37, gap: 0.15, r: 0.075 });
  const legs = [];
  const seg = [[0.09, -0.06, 0.115], [0.19, -0.16, 0.095], [0.29, -0.22, 0.075], [0.37, -0.2, 0.058], [0.41, -0.13, 0.045]];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const leg = new THREE.Group();
    leg.position.set(Math.cos(a) * 0.24, 0.3, Math.sin(a) * 0.24);
    leg.rotation.y = -a;
    for (const [x, y, r] of seg) leg.add(k.ball(r, i % 2 ? color : deep, x, y, 0));
    g.add(leg);
    legs.push(leg);
  }
  g.userData.anim = (t, moving) => {
    for (let i = 0; i < legs.length; i++) legs[i].rotation.z = Math.sin(t * (moving ? 7 : 2.5) + i * 0.8) * (moving ? 0.35 : 0.15);
  };
  return g;
}

/** 烏賊：長長的身體、頭頂兩片三角鰭、下面一排細腳 */
function squid(color) {
  const k = kit();
  const g = new THREE.Group();
  const deep = shade(color, 0.82);
  const body = new THREE.Group();
  body.position.y = 0.36;
  g.add(body);
  const torso = k.capsule(0.2, 0.34, color);
  torso.position.y = 0.3;
  body.add(torso);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.22, 16), k.mat(color));
  tip.position.y = 0.72;
  tip.castShadow = true;
  body.add(tip);
  const fins = [];
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 3), k.mat(deep));
    fin.position.set(s * 0.2, 0.6, 0);
    fin.rotation.z = -s * 1.1;
    fin.scale.set(1, 1, 0.35);
    body.add(fin);
    fins.push({ fin, s });
  }
  face(body, k, { y: 0.24, z: 0.19, gap: 0.085, r: 0.055 });
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const leg = new THREE.Group();
    leg.position.set(Math.cos(a) * 0.11, 0.38, Math.sin(a) * 0.11);
    const long = i === 1 || i === 4;
    const c = k.capsule(0.03, long ? 0.34 : 0.24, i % 2 ? color : deep);
    c.position.y = -(long ? 0.2 : 0.15);
    leg.add(c);
    g.add(leg);
    legs.push({ leg, a });
  }
  g.userData.anim = (t, moving) => {
    // 一縮一伸往前：身體上下伸縮，腳一起張開再合起來
    const pump = Math.sin(t * (moving ? 6 : 2.2));
    body.scale.set(1 - pump * 0.04, 1 + pump * 0.06, 1 - pump * 0.04);
    for (const { leg, a } of legs) { leg.rotation.x = Math.sin(a) * (0.25 + pump * 0.15); leg.rotation.z = -Math.cos(a) * (0.25 + pump * 0.15); }
    for (const { fin, s } of fins) fin.rotation.y = Math.sin(t * 5) * 0.3 * s;
  };
  return g;
}

/** 水母：半透明的圓傘、傘緣一圈波浪、下面飄飄的觸手 */
function jelly(color) {
  const k = kit();
  const g = new THREE.Group();
  const bell = new THREE.Group();
  bell.position.y = 0.55;
  g.add(bell);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, TAU, 0, Math.PI / 2), k.mat(color, { transparent: true, opacity: 0.85 }));
  dome.scale.y = 0.85;
  dome.castShadow = true;
  bell.add(dome);
  const under = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), k.mat(shade(color, 1.25), { transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  under.rotation.x = Math.PI / 2;
  bell.add(under);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    bell.add(k.ball(0.06, color, Math.cos(a) * 0.4, -0.02, Math.sin(a) * 0.4, { transparent: true, opacity: 0.85 }));
  }
  const shine = k.ball(0.1, '#ffffff', -0.14, 0.26, 0.2, { transparent: true, opacity: 0.55 });
  shine.scale.set(1.4, 0.6, 0.6);
  shine.castShadow = false;
  bell.add(shine);
  face(bell, k, { y: 0.14, z: 0.36, gap: 0.12, r: 0.06 });
  const tents = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const t = new THREE.Group();
    t.position.set(Math.cos(a) * 0.22, 0.52, Math.sin(a) * 0.22);
    for (let j = 0; j < 4; j++) t.add(k.ball(0.035 - j * 0.005, shade(color, 1.1), 0, -0.1 - j * 0.11, 0, { transparent: true, opacity: 0.8 }));
    g.add(t);
    tents.push(t);
  }
  g.userData.anim = (t, moving) => {
    // 一飄一飄：傘一張一縮，整隻上下飄，觸手跟著擺
    const p = Math.sin(t * (moving ? 4.5 : 2));
    bell.scale.set(1 + p * 0.07, 1 - p * 0.08, 1 + p * 0.07);
    bell.position.y = 0.55 + Math.max(0, p) * 0.06;
    tents.forEach((x, i) => { x.rotation.x = Math.sin(t * 3 + i) * 0.25; x.rotation.z = Math.cos(t * 2.6 + i) * 0.25; });
  };
  return g;
}

/** 海星：五個圓圓的角、站起來面向前面，身上有小圓點 */
function star(color) {
  const k = kit();
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.5;
  g.add(body);
  body.add(k.ball(0.2, color));
  body.children[0].scale.set(1, 1, 0.55);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i / 5) * TAU;
    const arm = k.capsule(0.11, 0.24, color);
    arm.position.set(Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0);
    arm.rotation.z = a - Math.PI / 2;
    arm.scale.set(1, 1, 0.55);
    body.add(arm);
    const dot = k.ball(0.03, shade(color, 1.35), Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.06);
    dot.castShadow = false;
    body.add(dot);
  }
  face(body, k, { y: 0.02, z: 0.11, gap: 0.075, r: 0.05 });
  g.userData.anim = (t, moving) => {
    // 翻滾前進：左右搖、走路時轉得比較大
    body.rotation.z = Math.sin(t * (moving ? 5 : 1.8)) * (moving ? 0.45 : 0.12);
    body.position.y = 0.5 + Math.abs(Math.sin(t * (moving ? 5 : 1.8))) * (moving ? 0.05 : 0.01);
  };
  return g;
}

/** 海鰻：長長的身體一節一節，S 形扭著前進，頭抬起來 */
function eel(color) {
  const k = kit();
  const g = new THREE.Group();
  const light = shade(color, 1.3);
  const segs = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const r = 0.13 - i * 0.008;
    const s = k.ball(r, i % 3 === 1 ? light : color, 0, 0.16, 0.25 - i * 0.12);
    s.scale.set(1, 0.95, 1.2);
    g.add(s);
    segs.push(s);
  }
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), k.mat(shade(color, 0.82)));
  fin.rotation.x = -Math.PI / 2;
  fin.scale.set(0.3, 1, 1);
  g.add(fin);
  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.36);
  g.add(head);
  const skull = k.ball(0.17, color);
  skull.scale.set(1, 0.9, 1.15);
  head.add(skull);
  face(head, k, { y: 0.04, z: 0.17, gap: 0.08, r: 0.05 });
  g.userData.anim = (t, moving) => {
    const sp = moving ? 7 : 2.5;
    const amp = moving ? 0.12 : 0.05;
    segs.forEach((s, i) => { s.position.x = Math.sin(t * sp - i * 0.7) * amp * (0.4 + i / n); });
    const last = segs[segs.length - 1];
    fin.position.set(last.position.x, 0.16, last.position.z - 0.15);
    head.position.x = Math.sin(t * sp + 0.7) * amp * 0.4;
    head.rotation.z = Math.sin(t * sp) * 0.1;
  };
  return g;
}

const MAKERS = { octopus, squid, jelly, star, eel };

/** 做一隻（species 不認得就做章魚） */
export function makeSeaCreature(species, color = '#8fd4f5') {
  const g = (MAKERS[species] || octopus)(color);
  g.name = 'sea-' + (MAKERS[species] ? species : 'octopus');
  return g;
}

/**
 * 收服後的海洋寵物（avatar/pet.js 的 makePet 遇到 look: 'sea' 叫這個）。
 * breed：{ species, size, colors: { body } }；scale：config/world.json 的 pets.scale。
 * 回傳 { group, animate(dt, speed, hungry), hop() }（和貓狗一樣，world/main.js 才能一起管）
 */
export function makeSeaPet(breed, scale = 1) {
  const group = new THREE.Group();
  group.name = 'pet';
  const body = new THREE.Group();
  group.add(body);
  const s = (breed?.size || 1) * scale;
  const creature = makeSeaCreature(breed?.species, breed?.colors?.body || '#8fd4f5');
  creature.scale.setScalar(s);
  body.add(creature);
  let t = Math.random() * 10;
  let hopT = 0;
  return {
    group,
    hop() { hopT = 0.4; },
    animate(dt, speed = 0, hungry = false) {
      const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
      // 沒力氣：動作很慢
      t += step * (hungry ? 0.3 : 1);
      hopT = Math.max(0, hopT - step);
      body.position.y = hopT > 0 ? Math.sin((hopT / 0.4) * Math.PI) * 0.2 * s : 0;
      creature.userData.anim?.(t, !hungry && speed > 0.2);
    },
  };
}
