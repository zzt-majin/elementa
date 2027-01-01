// avatar/costumes.js
// 聖誕老人禮物裡的特殊服裝（2026-12-24 五套、12-25 加聖誕老公公裝、12-27 加小羊天使裝、2027-01-01 加海洋冒險隊 6 套，家長都看過示意圖 ok）。全部自己設計、自己拼的，沒有用外面的素材，也不是卡通角色。
// 一套＝衣服＋帽子（或護目鏡）＋鞋子＋手上的小道具，穿在平常造型的外面，臉和頭髮照小孩自己選的。
//   parts：掛在身體各處的衣服（和 buildOutfit3D 一樣）；腰以下會蓋到腿的放在 skirtPivot，坐下時會跟著裙子一起彎（world/sit-skirt.js）。
//   名字叫 'cape' 的（披風、氧氣瓶）坐下、躺下時先收起來，才不會穿過椅子和床。
import * as THREE from 'three';
import { sealMat } from './seal.js';
import { buildOutfit3D, buildShoes3D } from './wardrobe.js';
import { mergeStatic } from '../world/merge.js';

const PI = Math.PI;
const GOLD = '#f6c94c';
const V2 = (p) => p.map((q) => new THREE.Vector2(q[0], q[1]));

/** 做零件的小工具；每穿一次做一組新的材質，換掉時一起丟掉 */
function kit() {
  const mats = new Map();
  const M = (color, extra = {}) => {
    const k = color + JSON.stringify(extra);
    if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.62, ...extra }));
    return mats.get(k);
  };
  const mesh = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, sealMat(geo, typeof m === 'string' ? M(m) : m));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };
  const gold = M(GOLD, { roughness: 0.28, metalness: 0.45 });
  return {
    M, mesh, gold,
    ball(r, m, x, y, z, s) { const o = mesh(new THREE.SphereGeometry(r, 18, 14), m, x, y, z); if (s) o.scale.set(s[0], s[1], s[2]); return o; },
    box: (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z),
    tube: (a, b, h, m, x = 0, y = 0, z = 0, seg = 24) => mesh(new THREE.CylinderGeometry(a, b, h, seg), m, x, y, z),
    ring: (r, t, m, x = 0, y = 0, z = 0, arc = PI * 2) => mesh(new THREE.TorusGeometry(r, t, 8, 30, arc), m, x, y, z),
    /** 躺平的圈圈：領子、袖口 */
    hoop(r, t, m, y = 0) { const o = mesh(new THREE.TorusGeometry(r, t, 8, 30), m, 0, y, 0); o.rotation.x = PI / 2; return o; },
    /** 繞一圈的布：看得到裡面，所以兩面都畫 */
    cloth(pts, m, from = 0, len = PI * 2, extra = {}) { return mesh(new THREE.LatheGeometry(V2(pts), 32, from, len), typeof m === 'string' ? M(m, { side: 2, ...extra }) : m); },
  };
}

const maps = new Map();
/** 自己畫的布料花紋（只畫一次，一直留著用） */
function pattern(key, w, h, draw, set) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  if (!maps.has(key)) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext?.('2d');
    if (!x) return null;
    draw(x);
    const t = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    set?.(t);
    maps.set(key, t);
  }
  return maps.get(key);
}
const printed = (K, map, plain, roughness = 0.62) => (map ? K.M('#ffffff', { map, roughness, side: 2 }) : K.M(plain, { roughness, side: 2 }));
const stripes = (K, a, b, n) => printed(K, pattern('s' + a + b + n, 256, 8, (x) => { for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 256 / n, 0, 256 / n + 1, 8); } }), a);
const plaid = (K) => printed(K, pattern('plaid', 128, 128, (x) => {
  x.fillStyle = '#a9794e'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(84,52,30,.45)'; x.fillRect(0, 20, 128, 26); x.fillRect(20, 0, 26, 128);
  x.fillStyle = 'rgba(255,236,200,.55)'; x.fillRect(0, 86, 128, 6); x.fillRect(86, 0, 6, 128);
}, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(7, 2); }), '#a9794e', 0.85);

/** 有皺褶的披風：從肩膀垂到 len 公尺 */
function cape(K, color, len, w) {
  const geo = new THREE.PlaneGeometry(1, len, 24, 12);
  const P = geo.attributes?.position;
  for (let i = 0; P && i < P.count; i++) {
    const u = P.getX(i) * 2;
    const v = 0.5 - P.getY(i) / len;
    P.setXYZ(i, u * w * (0.55 + 0.6 * v), -v * len, -0.27 - 0.42 * v + 0.08 * u * u + Math.sin(u * 8) * 0.028 * v);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.name = 'cape';
  g.add(K.mesh(geo, K.M(color, { side: 2 }), 0, 0.4, 0));
  return g;
}

/** 每一套：base 裡面穿的（借造型室的套裝）、shoes 鞋子、make(K, A) 把零件加到 A 的各個地方 */
const SETS = {
  // 霧都偵探：格子斗篷大衣、兩邊有帽簷的獵鹿帽、放大鏡
  detective: {
    base: { style: 'explorer', c1: '#8a6242', c2: '#f4ead4', c3: '#5c3c26' },
    shoes: { style: 'boot', c1: '#7a4c32', c2: '#ffd258', c3: '#4c2c1a' },
    make(K, A) {
      const pl = plaid(K);
      A.torso.add(K.cloth([[0.34, 0.02], [0.31, 0.16], [0.25, 0.3], [0.12, 0.42]], pl), K.hoop(0.135, 0.035, '#5c3c26', 0.42));
      A.skirt.add(K.cloth([[0.42, -0.42], [0.33, -0.2], [0.225, 0.02]], pl));
      for (const y of [0.28, 0.18, 0.08]) A.torso.add(K.ball(0.02, K.gold, 0, y, 0.27 + (0.28 - y) * 0.25));
      A.hat.add(K.mesh(new THREE.SphereGeometry(0.335, 28, 16, 0, PI * 2, 0, PI * 0.47), pl, 0, 0.09, -0.01));
      for (const s of [1, -1]) {
        const v = K.ball(0.2, '#7a5334', 0, 0.115, s * 0.27, [1, 0.12, 0.85]);
        v.rotation.x = s * 0.22;
        A.hat.add(v, K.ball(0.12, pl, s * 0.12, 0.38, -0.01, [1, 0.42, 0.7]));
      }
      A.hat.add(K.ball(0.035, '#5c3c26', 0, 0.43, -0.01));
      const glass = K.mesh(new THREE.CircleGeometry(0.125, 28), K.M('#dff4ff', { transparent: true, opacity: 0.45, roughness: 0.1, side: 2 }), 0, 0.24, 0);
      A.prop.add(K.ring(0.13, 0.018, K.gold, 0, 0.24, 0), K.tube(0.022, 0.026, 0.2, '#5c3c26'), glass);
      A.prop.rotation.x = 1.45;
      A.prop.position.set(0, -0.02, 0.05);
    },
  },
  // 糖果魔術師：條紋蓬蓬裙、紫色小披風、歪歪的高帽子、棒棒糖魔法棒
  candy: {
    base: { style: 'chef', c1: '#ffffff', c2: '#ffffff', c3: '#ff8fb0' },
    shoes: { style: 'maryjane', c1: '#ff789c', c2: '#ffffff', c3: '#d6426c' },
    ownSkirt: true, // 不要裡面那件白裙子，坐下時兩層才不會混在一起
    make(K, A) {
      const purple = '#7b57c4';
      A.torso.add(K.cloth([[0.225, 0.04], [0.222, 0.28], [0.17, 0.4]], purple));
      A.skirt.add(K.cloth([[0.3, -0.1], [0.226, 0.05]], purple), K.cloth([[0.56, -0.5], [0.5, -0.3], [0.36, -0.12], [0.2, 0.02]], stripes(K, '#ff9fc0', '#fff6fa', 24)));
      [[0.26, '#ffd34d'], [0.17, '#7fd6c2'], [0.08, '#ff8fb0']].forEach(([y, c]) => A.torso.add(K.ball(0.028, c, 0, y, 0.225)));
      for (const s of [-1, 1]) {
        const w = K.ball(0.075, '#ffd34d', s * 0.085, 0.385, 0.16, [1.3, 0.85, 0.5]);
        w.rotation.z = s * 0.25;
        A.torso.add(w);
      }
      A.torso.add(K.ball(0.035, '#ff8fb0', 0, 0.385, 0.19), cape(K, purple, 0.95, 0.36));
      A.hat.position.set(0.05, 0.3, -0.02);
      A.hat.rotation.z = -0.14;
      A.hat.add(K.tube(0.36, 0.36, 0.03, purple), K.cloth([[0.2, 0], [0.19, 0.12], [0.21, 0.26], [0, 0.27]], purple), K.tube(0.206, 0.206, 0.07, '#ff9fc0', 0, 0.045, 0), K.ball(0.05, '#ffd34d', -0.09, 0.06, 0.19), K.ball(0.05, '#7fd6c2', 0.03, 0.06, 0.21));
      const back = K.tube(0.13, 0.13, 0.03, '#ffd0e0', 0, 0.42, -0.018);
      back.rotation.x = PI / 2;
      A.prop.add(K.tube(0.014, 0.014, 0.42, '#ffffff', 0, 0.12, 0), back);
      for (let i = 0; i < 14; i++) { const a = i * 0.62; const r = 0.018 + i * 0.0072; A.prop.add(K.ball(0.026, i % 2 ? '#ff7fa8' : '#ffffff', Math.cos(a) * r, 0.42 + Math.sin(a) * r, 0)); }
      A.prop.position.set(0, -0.05, 0.02);
      A.prop.rotation.set(1.3, 0, 0);
      A.prop.scale.setScalar(0.85);
    },
  },
  // 海盜船長：藍綠色長外套、金肩章、三角帽（船錨和羽毛）、望遠鏡
  pirate: {
    base: { style: 'explorer', c1: '#25405f', c2: '#ffffff', c3: '#3a2a20' },
    shoes: { style: 'boot', c1: '#7a4c32', c2: '#ffd258', c3: '#4c2c1a' },
    make(K, A) {
      const teal = '#1f6470';
      const from = PI * 0.12;
      const len = PI * 1.76;
      A.torso.add(K.cloth([[0.235, 0.04], [0.238, 0.27], [0.18, 0.4]], teal, from, len));
      A.skirt.add(K.cloth([[0.4, -0.5], [0.31, -0.2], [0.235, 0.045]], teal, from, len), K.cloth([[0.408, -0.5], [0.402, -0.44]], GOLD, from, len, { roughness: 0.28, metalness: 0.45 }));
      for (const s of [-1, 1]) {
        for (const y of [0.26, 0.16, 0.06]) A.torso.add(K.ball(0.02, K.gold, s * 0.1, y, 0.225));
        A.torso.add(K.ball(0.12, K.gold, s * 0.2, 0.385, 0, [1.1, 0.32, 0.95]));
        for (let k = 0; k < 7; k++) { const a = k / 6 * PI - PI / 2; A.torso.add(K.tube(0.01, 0.01, 0.06, K.gold, s * (0.21 + Math.cos(a) * 0.1), 0.345, Math.sin(a) * 0.1, 8)); }
      }
      for (let k = 0; k < 3; k++) A.torso.add(K.ball(0.07 - 0.01 * k, '#ffffff', 0, 0.37 - 0.075 * k, 0.17 + 0.012 * k, [1.1, 0.6, 0.5]));
      A.torso.add(K.cloth([[0.243, -0.02], [0.25, 0.03], [0.243, 0.07]], '#e0a13a'), K.box(0.1, 0.09, 0.03, K.gold, 0, 0.025, 0.245));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.tube(0.068, 0.075, 0.07, K.gold, 0, -0.15, 0));
      // 三角帽：帽簷往上翻，翻得高的地方剛好是前面和左右後面
      A.hat.position.set(0, 0.25, -0.01);
      A.hat.add(K.ball(0.27, teal, 0, 0.03, 0, [1, 0.85, 1]));
      const N = 72;
      const pos = [];
      const idx = [];
      const edge = [];
      for (let i = 0; i <= N; i++) {
        const a = i / N * PI * 2;
        const c3 = Math.cos(3 * (a - PI / 2));
        const r = 0.36 + 0.09 * Math.max(0, 0.2 - c3);
        const y = Math.max(0.04, 0.16 + 0.09 * c3);
        pos.push(Math.cos(a) * 0.285, 0, Math.sin(a) * 0.285, Math.cos(a) * r, y, Math.sin(a) * r);
        if (i < N) { edge.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const brim = new THREE.BufferGeometry();
      brim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      brim.setIndex(idx);
      brim.computeVertexNormals();
      A.hat.add(K.mesh(brim, K.M(teal, { side: 2 })), K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 90, 0.016, 7), K.gold));
      const hook = K.ring(0.055, 0.011, K.gold, 0, 0.1, 0.385, PI);
      hook.rotation.z = PI;
      A.hat.add(K.ring(0.028, 0.009, K.gold, 0, 0.195, 0.385), K.tube(0.01, 0.01, 0.12, K.gold, 0, 0.12, 0.385, 8), K.box(0.07, 0.014, 0.014, K.gold, 0, 0.155, 0.385), hook);
      for (let k = 0; k < 9; k++) { const t = k / 8; A.hat.add(K.ball(0.05 * (1.2 - Math.abs(t - 0.4)), '#ff9f5a', -0.22 - 0.16 * t, 0.2 + 0.26 * Math.sin(t * 2), -0.1 - 0.1 * t, [1, 0.7, 0.45])); }
      const wood = '#8a5a34';
      A.prop.add(K.tube(0.032, 0.032, 0.13, wood), K.tube(0.042, 0.042, 0.13, wood, 0, 0.13, 0), K.tube(0.05, 0.05, 0.02, K.gold, 0, 0.2, 0), K.tube(0.045, 0.045, 0.018, K.gold, 0, 0.065, 0), K.tube(0.036, 0.036, 0.018, K.gold, 0, -0.065, 0));
      A.prop.rotation.x = 1.9;
      A.prop.position.set(0, -0.02, 0.08);
    },
  },
  // 消防隊員：黃色厚外套、反光條、紅色頭盔（水滴徽章）、氧氣瓶
  firefighter: {
    base: { style: 'tracksuit', c1: '#f0b63c', c2: '#f0b63c', c3: '#d99a22' },
    shoes: { style: 'boot', c1: '#5a4326', c2: '#eaf4f4', c3: '#3f2f1b' },
    make(K, A) {
      const shine = K.M('#eaf4f4', { roughness: 0.25, metalness: 0.35, side: 2 });
      const orange = '#ff7a3c';
      const dark = '#5a4326';
      A.torso.add(K.cloth([[0.258, 0], [0.245, 0.06], [0.25, 0.28], [0.18, 0.4]], '#f0b63c'));
      A.skirt.add(K.cloth([[0.3, -0.3], [0.27, -0.12], [0.256, 0.02]], '#f0b63c'));
      for (const [to, y, r] of [[A.skirt, -0.25, 0.296], [A.torso, 0.12, 0.25]]) to.add(K.cloth([[r + 0.004, y - 0.012], [r + 0.004, y + 0.06]], shine), K.cloth([[r + 0.003, y - 0.034], [r + 0.003, y - 0.01]], orange), K.cloth([[r + 0.003, y + 0.058], [r + 0.003, y + 0.08]], orange));
      A.torso.add(K.box(0.035, 0.33, 0.02, dark, 0, 0.165, 0.255), K.hoop(0.14, 0.05, dark, 0.41));
      A.skirt.add(K.box(0.035, 0.29, 0.02, dark, 0, -0.145, 0.282));
      for (const s of [-1, 1]) A.skirt.add(K.box(0.13, 0.1, 0.03, '#d99a22', s * 0.155, -0.12, 0.255));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.tube(0.066, 0.07, 0.05, shine, 0, -0.1, 0), K.tube(0.06, 0.064, 0.05, dark, 0, -0.165, 0), K.ball(0.06, dark, 0, -0.225, 0));
      for (const k of [A.kneeL, A.kneeR]) k.add(K.tube(0.094, 0.098, 0.05, shine, 0, -0.02, 0));
      const tank = new THREE.Group();
      tank.name = 'cape';
      for (const s of [-1, 1]) tank.add(K.mesh(new THREE.CapsuleGeometry(0.075, 0.26, 8, 16), '#3fa7a0', s * 0.085, 0.15, -0.29));
      A.torso.add(tank);
      const red = K.M('#e8503a', { roughness: 0.3 });
      A.hat.position.set(0, 0.12, -0.01);
      const brim = K.tube(0.43, 0.45, 0.028, red, 0, 0.04, -0.03, 36);
      brim.rotation.x = -0.12;
      A.hat.add(K.mesh(new THREE.SphereGeometry(0.345, 28, 16, 0, PI * 2, 0, PI * 0.5), red, 0, 0.03, 0), brim);
      for (const a of [-0.55, 0, 0.55]) {
        const r = K.ring(0.345, 0.022, K.M('#c93b28', { roughness: 0.3 }), 0, 0.03, 0, PI);
        r.rotation.y = PI / 2;
        const q = new THREE.Group();
        q.add(r);
        q.rotation.z = a;
        A.hat.add(q);
      }
      const badge = K.tube(0.095, 0.095, 0.025, K.gold, 0, 0.21, 0.33);
      badge.rotation.x = PI / 2 - 0.45;
      const drop = K.ball(0.042, '#4aa3df', 0, 0.212, 0.35, [1, 1.3, 0.5]);
      drop.rotation.x = -0.45;
      A.hat.add(badge, drop);
    },
  },
  // 極光小英雄：藍綠色上衣、月亮和極光波浪、紫色長披風、推到頭上的護目鏡
  aurora: {
    base: { style: 'tracksuit', c1: '#2fb8a6', c2: '#2fb8a6', c3: '#6a4bc0' },
    shoes: { style: 'boot', c1: '#b48ee6', c2: '#ffffff', c3: '#7c54b8' },
    make(K, A) {
      const violet = '#6a4bc0';
      const snow = '#f4fbff';
      A.torso.add(K.cloth([[0.215, 0], [0.212, 0.14], [0.232, 0.28], [0.17, 0.4]], '#2fb8a6'), K.cloth([[0.226, -0.03], [0.232, 0.02], [0.226, 0.05]], snow));
      A.skirt.add(K.cloth([[0.4, -0.26], [0.33, -0.12], [0.216, 0.02]], stripes(K, violet, '#8c6fe0', 20)));
      const shape = new THREE.Shape();
      shape.absarc(0, 0, 0.095, 0.6, PI * 2 - 0.6, false);
      shape.absarc(0.05, 0, 0.072, PI * 2 - 0.95, 0.95, true);
      const moon = K.mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelSize: 0.004, bevelThickness: 0.004 }), snow, -0.01, 0.22, 0.215);
      moon.rotation.z = 0.5;
      const wave = [];
      for (let k = 0; k < 30; k++) { const a = -1.1 + k / 29 * 2.2; wave.push(new THREE.Vector3(Math.sin(a) * 0.245, 0.09 + Math.sin(k * 0.6) * 0.018, Math.cos(a) * 0.235)); }
      A.torso.add(moon, K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wave), 60, 0.014, 8), '#b8f5dc'), cape(K, '#7d5ed6', 1.05, 0.4));
      for (const s of [-1, 1]) A.torso.add(K.ball(0.045, snow, s * 0.15, 0.39, 0.1));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.cloth([[0.052, -0.2], [0.064, -0.13], [0.082, -0.05]], violet), K.hoop(0.078, 0.012, snow, -0.05));
      A.hat.position.set(0, 0.17, 0);
      A.hat.rotation.x = -0.16;
      A.hat.add(K.hoop(0.322, 0.024, violet));
      for (const s of [-1, 1]) {
        const lens = K.ball(0.095, K.M('#b8f5dc', { roughness: 0.15 }), s * 0.115, 0.045, 0.285, [1.1, 0.8, 0.35]);
        lens.rotation.y = s * 0.35;
        const rim = K.ring(0.095, 0.018, snow, s * 0.115, 0.045, 0.3);
        rim.scale.set(1.1, 0.8, 1);
        rim.rotation.y = s * 0.35;
        A.hat.add(lens, rim);
      }
    },
  },
  // 聖誕老公公：紅外套白毛邊、黑腰帶金扣環、軟軟的聖誕帽、白鬍子、綠手套、背後一袋禮物、手上拐杖糖
  santa: {
    base: { style: 'tracksuit', c1: '#d8343f', c2: '#d8343f', c3: '#a81f2e' },
    shoes: { style: 'boot', c1: '#3a2f2a', c2: '#fffaf2', c3: '#241c18' },
    make(K, A) {
      const red = K.M('#d8343f', { roughness: 0.85, side: 2 });
      const fur = K.M('#fffaf2', { roughness: 0.95 });
      const black = K.M('#2f2723', { roughness: 0.4, side: 2 });
      const green = '#2f8a5b';
      // 一圈毛邊：很多顆小毛球，每顆的面少一點，平板才不會變慢
      const fluff = (r, x, y, z) => K.mesh(new THREE.SphereGeometry(r, 8, 6), fur, x, y, z);
      const puff = (to, r, t, y, n) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; to.add(fluff(t * (i % 2 ? 1 : 0.9), Math.cos(a) * r, y, Math.sin(a) * r)); } };
      A.torso.add(K.cloth([[0.272, -0.01], [0.285, 0.08], [0.268, 0.22], [0.225, 0.33], [0.15, 0.41]], red));
      A.skirt.add(K.cloth([[0.375, -0.33], [0.33, -0.17], [0.272, 0.01]], red));
      puff(A.skirt, 0.375, 0.052, -0.335, 26);
      puff(A.torso, 0.165, 0.055, 0.4, 14);
      for (let k = 0; k < 5; k++) A.torso.add(fluff(0.043, 0, 0.335 - k * 0.055, 0.225 + [0, 0.028, 0.045, 0.057, 0.06][k]));
      for (let k = 0; k < 5; k++) A.skirt.add(fluff(0.043, 0, -0.07 - k * 0.055, 0.302 + k * 0.016));
      A.torso.add(K.cloth([[0.29, -0.03], [0.297, 0.02], [0.292, 0.07]], black));
      A.torso.add(K.box(0.15, 0.125, 0.03, K.gold, 0, 0.02, 0.305), K.box(0.095, 0.072, 0.034, black, 0, 0.02, 0.308), K.box(0.02, 0.08, 0.036, K.gold, 0.01, 0.02, 0.311));
      for (const a of [A.forearmL, A.forearmR]) { puff(a, 0.06, 0.034, -0.15, 9); a.add(K.ball(0.064, green, 0, -0.225, 0)); }
      for (const k of [A.kneeL, A.kneeR]) puff(k, 0.085, 0.036, -0.1, 11);
      // 背後的禮物袋
      const sack = new THREE.Group();
      sack.name = 'cape';
      const bag = '#b98a58';
      sack.add(K.ball(0.25, bag, 0, 0.08, -0.47, [1, 1.12, 0.86]), K.tube(0.075, 0.13, 0.12, bag, 0, 0.37, -0.45), K.hoop(0.085, 0.02, K.gold, 0));
      sack.children[2].position.set(0, 0.36, -0.45);
      sack.add(K.cloth([[0.07, 0.39], [0.12, 0.47]], bag));
      sack.children[3].position.z = -0.45;
      const gift = (c, r2, w, x, y, z, rz) => { const g = new THREE.Group(); g.add(K.box(w, w, w, c, 0, 0, 0), K.box(w * 1.03, w * 1.03, w * 0.22, r2, 0, 0, 0), K.box(w * 0.22, w * 1.03, w * 1.03, r2, 0, 0, 0)); for (const s of [-1, 1]) { const b = K.ball(w * 0.24, r2, s * w * 0.22, w * 0.6, 0, [1.2, 0.7, 0.6]); b.rotation.z = s * 0.5; g.add(b); } g.position.set(x, y, z); g.rotation.z = rz; return g; };
      sack.add(gift('#4aa3df', '#ffffff', 0.13, -0.05, 0.5, -0.46, 0.3), gift('#ffd34d', '#e8515f', 0.1, 0.075, 0.49, -0.42, -0.35));
      A.torso.add(sack);
      // 軟軟的帽子：往旁邊垂下來
      const hp = [[0, 0.17, -0.01, 0.325], [0, 0.29, -0.03, 0.275], [0.04, 0.4, -0.05, 0.205], [0.12, 0.485, -0.07, 0.145], [0.23, 0.505, -0.08, 0.1], [0.33, 0.45, -0.07, 0.07], [0.38, 0.37, -0.05, 0.05]];
      A.hat.add(K.cloth([[0.338, 0.14], [0.322, 0.23], [0.285, 0.32], [0.225, 0.41], [0.12, 0.5], [0, 0.53]], red));
      for (let i = 2; i < hp.length - 1; i++) for (let k = 0; k < 4; k++) { const t = k / 4; const v = hp[i].map((q, n) => q + (hp[i + 1][n] - q) * t); A.hat.add(K.mesh(new THREE.SphereGeometry(v[3], 14, 10), red, v[0], v[1], v[2])); }
      const band = new THREE.Group();
      puff(band, 0.325, 0.068, 0, 24);
      band.position.set(0, 0.15, -0.01);
      band.rotation.x = -0.12;
      A.hat.add(band, K.ball(0.085, fur, 0.4, 0.32, -0.04));
      // 白鬍子：一團一團，露出笑臉
      for (const s of [-1, 1]) {
        for (const [x, y, z, r] of [[0.29, -0.07, 0.1, 0.055], [0.265, -0.15, 0.15, 0.07], [0.205, -0.225, 0.2, 0.082], [0.11, -0.28, 0.235, 0.09], [0.08, -0.365, 0.225, 0.075]]) { const b = K.mesh(new THREE.SphereGeometry(r, 12, 9), fur, s * x, y, z); b.scale.z = 0.8; A.hat.add(b); }
        const m = K.ball(0.062, fur, s * 0.062, -0.095, 0.302, [1.35, 0.5, 0.6]);
        m.rotation.z = -s * 0.32;
        A.hat.add(m);
      }
      A.hat.add(K.ball(0.09, fur, 0, -0.3, 0.25, [1, 1, 0.8]), K.ball(0.065, fur, 0, -0.42, 0.22, [1, 1.1, 0.8]));
      // 拐杖糖
      const cane = [];
      for (let k = 0; k <= 10; k++) cane.push([0, -0.12 + k * 0.04]);
      for (let k = 1; k <= 8; k++) { const a = PI - k / 8 * PI * 1.05; cane.push([0.075 + Math.cos(a) * 0.075, 0.28 + Math.sin(a) * 0.075]); }
      const path = new THREE.CatmullRomCurve3(cane.map((q) => new THREE.Vector3(0, q[1], q[0])));
      const candy = pattern('cane', 256, 32, (x) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 32); x.fillStyle = '#e23b4b'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 48, 32); x.lineTo(i * 32 + 32, 32); x.fill(); } });
      A.prop.add(K.mesh(new THREE.TubeGeometry(path, 60, 0.024, 10), candy ? K.M('#ffffff', { map: candy, roughness: 0.3 }) : K.M('#e23b4b')));
      A.prop.rotation.x = 1.3;
      A.prop.position.set(0, -0.03, 0.03);
    },
  },
  // 小羊天使：蓬蓬毛小斗篷、羊耳朵毛帽和金色小捲角、光圈、背後的翅膀、脖子的鈴鐺、手上的星星杖
  lamb: {
    base: { style: 'princess', c1: '#ffffff', c2: '#ffd9e2', c3: '#f6c94c' },
    shoes: { style: 'boot', c1: '#fff3e4', c2: '#ffffff', c3: '#d99a86' },
    ownSkirt: true,
    make(K, A) {
      const wool = K.M('#fffaf0', { roughness: 1 });
      const curl = K.M('#ead9bd', { roughness: 1 });
      const sky = K.M('#bfe3fb', { roughness: 0.8, side: 2 });
      const red = '#e8515f';
      const horn = K.M('#ffd966', { roughness: 0.35, metalness: 0.15 });
      const fluff = (r, x, y, z) => K.mesh(new THREE.SphereGeometry(r, 9, 7), wool, x, y, z);
      const swirl = (r, x, y, z, i, out) => { const pts = []; for (let t = 0; t <= 12; t++) { const u = t / 12; const w = u * PI * 3 + i; pts.push(new THREE.Vector3(Math.cos(w) * r * 0.6 * u, Math.sin(w) * r * 0.6 * u, r * (1 - 0.28 * u * u))); } const o = K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r * 0.09, 5), curl); const g = new THREE.Group(); g.add(o); g.position.set(x, y, z); g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(out[0], out[2]); g.rotation.x = -Math.atan2(out[1], Math.hypot(out[0], out[2])); return g; };
      const puff = (to, r, t, y, n, z = 0, sw = 2) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; const c = Math.cos(a), q = Math.sin(a); to.add(fluff(t * (i % 2 ? 1 : 0.92), c * r, y, q * r + z)); if (i % sw === 0) to.add(swirl(t, c * r, y, q * r + z, i, [c, 0.15, q])); } };
      // 天空藍的裙子，下面一圈捲捲毛
      A.torso.add(K.cloth([[0.19, -0.14], [0.212, -0.06], [0.225, -0.03], [0.222, 0.12], [0.24, 0.27], [0.17, 0.4]], sky));
      A.skirt.add(K.cloth([[0.44, -0.36], [0.385, -0.22], [0.3, -0.08], [0.222, 0.02]], sky));
      puff(A.skirt, 0.43, 0.068, -0.37, 24);
      for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2 + 0.2; const st = K.ball(0.022, horn, Math.cos(a) * 0.355, -0.17, Math.sin(a) * 0.355); A.skirt.add(st); }
      // 毛毛小斗篷
      puff(A.torso, 0.265, 0.075, 0.25, 15); puff(A.torso, 0.205, 0.072, 0.33, 13, 0, 3); puff(A.torso, 0.15, 0.06, 0.4, 11, 0, 20);
      for (const s of [-1, 1]) { const b = K.ball(0.062, red, s * 0.068, 0.335, 0.285, [1.25, 0.8, 0.5]); b.rotation.z = s * 0.35; A.torso.add(b); }
      A.torso.add(K.ball(0.055, horn, 0, 0.265, 0.345), K.tube(0.052, 0.072, 0.05, horn, 0, 0.235, 0.345), K.ball(0.02, '#8a5a22', 0, 0.205, 0.345));
      for (const a of [A.forearmL, A.forearmR]) puff(a, 0.055, 0.036, -0.15, 9, 0, 20);
      for (const k of [A.kneeL, A.kneeR]) puff(k, 0.085, 0.042, -0.1, 11, 0, 3);
      // 翅膀（坐下、躺下先收起來）
      const w = new THREE.Group();
      w.name = 'cape';
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        for (const [n, len, y, z, c] of [[5, 0.5, 0, 0, '#ffffff'], [4, 0.34, 0.05, 0.035, '#fff6e2'], [3, 0.2, 0.09, 0.06, '#ffe9b0']]) for (let i = 0; i < n; i++) { const a = 0.85 - i * 0.37; const f = K.ball(0.07, c, Math.cos(a) * len * 0.55, y + Math.sin(a) * len * 0.55, z, [len * 6.2, 0.95, 0.45]); f.rotation.z = a; g.add(f); }
        g.scale.x = s;
        g.position.set(s * 0.1, 0.22, -0.34);
        g.rotation.y = s * 0.3;
        w.add(g);
      }
      A.torso.add(w);
      // 毛帽、耳朵、捲角、光圈
      const N = 92;
      A.hat.add(K.mesh(new THREE.SphereGeometry(0.335, 26, 16, 0, PI * 2, 0, PI * 0.46), wool, 0, 0.09, -0.02));
      for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N; const q = Math.sqrt(1 - y * y); const a = i * 2.39996; const d = [Math.cos(a) * q, y, Math.sin(a) * q]; if (!(y > 0.2 && (d[2] < 0.62 || y > 0.55)) && !(d[2] < -0.1 && y > -0.35)) continue; const p = [d[0] * 0.34, 0.09 + d[1] * 0.34, d[2] * 0.34 - 0.02]; A.hat.add(fluff(0.075, ...p)); if (i % 2) A.hat.add(swirl(0.075, ...p, i, d)); }
      for (const s of [-1, 1]) {
        const e = new THREE.Group();
        e.position.set(s * 0.35, 0.16, 0);
        e.rotation.z = -s * 0.45;
        e.add(K.ball(0.09, '#ffe3cf', s * 0.09, 0, 0, [1.55, 0.72, 0.42]), K.ball(0.062, '#ffb3ac', s * 0.1, -0.003, 0.028, [1.5, 0.62, 0.3]));
        const pts = [];
        for (let i = 0; i <= 18; i++) { const u = i / 18; const a = u * PI * 2.1; pts.push(new THREE.Vector3(s * (0.235 + 0.05 * u), 0.33 + Math.cos(a) * 0.085 * (1 - 0.45 * u), 0.13 + Math.sin(a) * 0.085 * (1 - 0.45 * u))); }
        A.hat.add(e, K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 34, 0.031, 8), horn), K.ball(0.031, horn, pts[18].x, pts[18].y, pts[18].z));
      }
      const halo = K.mesh(new THREE.TorusGeometry(0.2, 0.02, 10, 40), K.M('#ffe07a', { emissive: '#ffc93c', emissiveIntensity: 0.55, roughness: 0.3 }), 0, 0.62, -0.03);
      halo.rotation.x = PI / 2 - 0.2;
      A.hat.add(halo);
      // 星星杖
      const star = new THREE.Shape(V2(Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + i * PI / 5; const r = i % 2 ? 0.058 : 0.125; return [Math.cos(a) * r, Math.sin(a) * r]; })));
      const sg = new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
      A.prop.add(K.tube(0.014, 0.014, 0.46, '#ffffff', 0, 0.08, 0), K.mesh(sg, horn, 0, 0.38, -0.015));
      A.prop.rotation.x = 1.3;
      A.prop.position.set(0, -0.03, 0.03);
    },
  },
  // ---- 海洋冒險隊 6 套（2027-01-01，家長看過示意圖 ok）----
  // 燈塔守護員：紅白橫條長大衣、燈塔造型的帽子（燈會亮）、手提油燈
  lighthouse: {
    base: { style: 'explorer', c1: '#f4ead4', c2: '#ffffff', c3: '#34506e' },
    shoes: { style: 'boot', c1: '#34506e', c2: '#ffd258', c3: '#22364c' },
    make(K, A) {
      const red = '#e2574c', cream = '#fff6e6', navy = '#34506e';
      const lamp = K.M('#ffe27a', { emissive: '#ffc93c', emissiveIntensity: 0.9, roughness: 0.3 });
      A.torso.add(K.cloth([[0.25, 0.02], [0.245, 0.14]], red), K.cloth([[0.246, 0.14], [0.245, 0.26]], cream), K.cloth([[0.245, 0.26], [0.235, 0.32], [0.16, 0.41]], red));
      A.skirt.add(K.cloth([[0.30, -0.14], [0.25, 0.02]], cream), K.cloth([[0.37, -0.3], [0.30, -0.14]], red), K.cloth([[0.44, -0.46], [0.37, -0.3]], cream), K.hoop(0.44, 0.02, navy, -0.46));
      A.torso.add(K.cloth([[0.258, -0.01], [0.262, 0.03], [0.256, 0.07]], navy), K.box(0.1, 0.08, 0.03, K.gold, 0, 0.03, 0.262), K.hoop(0.15, 0.045, navy, 0.4));
      for (const s of [-1, 1]) for (const y of [0.3, 0.2, 0.12]) A.torso.add(K.ball(0.02, K.gold, s * 0.075, y, 0.24));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.tube(0.068, 0.074, 0.06, navy, 0, -0.15, 0));
      A.hat.position.set(0, 0.2, -0.02);
      A.hat.scale.y = 0.9; // 太高會碰到設施的屋頂（engine/headroom.js 的 TALLEST）
      A.hat.add(K.tube(0.4, 0.42, 0.035, navy, 0, 0.02, 0, 36), K.cloth([[0.335, 0.02], [0.305, 0.12]], cream), K.cloth([[0.305, 0.12], [0.27, 0.22]], red), K.cloth([[0.27, 0.22], [0.235, 0.32]], cream));
      A.hat.add(K.tube(0.29, 0.29, 0.03, navy, 0, 0.33, 0), K.tube(0.15, 0.15, 0.16, lamp, 0, 0.42, 0));
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; A.hat.add(K.tube(0.01, 0.01, 0.16, navy, Math.cos(a) * 0.17, 0.42, Math.sin(a) * 0.17, 6), K.tube(0.009, 0.009, 0.07, K.gold, Math.cos(a) * 0.27, 0.375, Math.sin(a) * 0.27, 6)); }
      A.hat.add(K.hoop(0.27, 0.01, K.gold, 0.41), K.cloth([[0.215, 0.5], [0.12, 0.58], [0, 0.63]], red), K.ball(0.035, K.gold, 0, 0.65, 0));
      const door = K.box(0.09, 0.11, 0.02, navy, 0, 0.1, 0.315); door.rotation.x = -0.3; A.hat.add(door);
      A.prop.add(K.tube(0.08, 0.09, 0.03, navy, 0, -0.27, 0), K.tube(0.062, 0.062, 0.14, lamp, 0, -0.185, 0), K.cloth([[0.088, -0.115], [0.03, -0.06], [0, -0.05]], navy), K.ring(0.05, 0.01, K.gold, 0, -0.015, 0));
      for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + 0.78; A.prop.add(K.tube(0.008, 0.008, 0.15, navy, Math.cos(a) * 0.075, -0.19, Math.sin(a) * 0.075, 6)); }
      A.prop.position.set(0, -0.02, 0.03);
    },
  },
  // 鯨魚潛航員：鯨魚帽（會噴水）、圓圓的舷窗、尾鰭背包、海螺號角
  whale: {
    base: { style: 'tracksuit', c1: '#3f7fc4', c2: '#3f7fc4', c3: '#2f629b' },
    shoes: { style: 'boot', c1: '#ffcf5a', c2: '#ffffff', c3: '#d99a22' },
    make(K, A) {
      const blue = '#3f7fc4', belly = '#eaf5ff', water = K.M('#a9e2ff', { roughness: 0.15 });
      A.torso.add(K.cloth([[0.235, -0.02], [0.262, 0.1], [0.25, 0.26], [0.16, 0.41]], blue), K.hoop(0.15, 0.05, belly, 0.4));
      A.skirt.add(K.cloth([[0.33, -0.24], [0.33, -0.16], [0.235, 0.02]], blue), K.hoop(0.33, 0.035, belly, -0.24));
      const port = K.tube(0.105, 0.105, 0.03, water, 0, 0.2, 0.255); port.rotation.x = PI / 2;
      A.torso.add(port, K.ring(0.11, 0.022, K.gold, 0, 0.2, 0.27));
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; A.torso.add(K.ball(0.012, '#8a5a22', Math.cos(a) * 0.11, 0.2 + Math.sin(a) * 0.11, 0.292)); }
      A.torso.add(K.ball(0.022, '#ffffff', -0.035, 0.235, 0.27, [1, 1, 0.4]));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.hoop(0.068, 0.026, belly, -0.15), K.ball(0.062, '#ffcf5a', 0, -0.225, 0));
      for (const k of [A.kneeL, A.kneeR]) k.add(K.hoop(0.088, 0.022, belly, -0.03));
      // 鯨魚帽
      A.hat.add(K.mesh(new THREE.SphereGeometry(0.37, 30, 18, 0, PI * 2, 0, PI * 0.5), blue, 0, 0.12, -0.03), K.hoop(0.365, 0.04, belly, 0.12));
      A.hat.children[1].position.z = -0.03;
      for (const s of [-1, 1]) {
        A.hat.add(K.ball(0.042, '#22324a', s * 0.2, 0.28, 0.255, [1, 1.15, 0.6]), K.ball(0.014, '#ffffff', s * 0.19, 0.298, 0.28), K.ball(0.035, '#ffb3c0', s * 0.265, 0.215, 0.225, [1.2, 0.7, 0.5]));
        const fin = K.ball(0.12, '#2f629b', s * 0.43, 0.13, -0.04, [1.15, 0.28, 0.7]); fin.rotation.z = -s * 0.5; A.hat.add(fin);
      }
      const smile = K.ring(0.06, 0.009, '#22324a', 0, 0.262, 0.322, PI); smile.rotation.order = 'YXZ'; smile.rotation.set(-0.42, 0, PI); A.hat.add(smile);
      for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI * 1.1; pts.push(new THREE.Vector3(s * (0.085 - Math.cos(a) * 0.085), 0.49 + Math.sin(a) * 0.13 + 0.05 * Math.min(1, i / 2), -0.03)); } A.hat.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.027, 8), water), K.ball(0.036, water, s * 0.18, 0.44 + 0.03, -0.03, [1, 1.3, 1])); }
      // 背後的尾鰭
      const tail = new THREE.Group(); tail.name = 'cape';
      tail.add(K.ball(0.12, blue, 0, 0.0, -0.3, [0.9, 0.9, 1.1]), K.ball(0.08, blue, 0, 0.1, -0.42, [0.8, 1.3, 0.8]));
      for (const s of [-1, 1]) { const f = K.ball(0.13, '#2f629b', s * 0.11, 0.24, -0.45, [1.25, 0.55, 0.3]); f.rotation.z = s * 0.55; tail.add(f); }
      A.torso.add(tail);
      // 海螺
      for (let i = 0; i < 9; i++) { const u = i / 8; A.prop.add(K.ball(0.075 * (1 - u * 0.82), i % 2 ? '#ffb59a' : '#fff0dd', Math.sin(i * 1.1) * 0.02 * (1 - u), 0.02 + u * 0.24, 0, [1, 0.62, 1])); }
      A.prop.add(K.ball(0.045, '#ff8f86', 0.045, -0.005, 0.045, [1, 1, 0.5]));
      A.prop.rotation.x = 1.2; A.prop.position.set(0, -0.03, 0.05);
    },
  },
  // 珊瑚舞者：一層一層的海浪裙、珊瑚頭冠、珍珠項鍊、貝殼扇子
  coral: {
    base: { style: 'princess', c1: '#ff8f80', c2: '#fff3ea', c3: '#f6c94c' },
    shoes: { style: 'maryjane', c1: '#ff7f78', c2: '#ffffff', c3: '#d65a58' },
    ownSkirt: true,
    make(K, A) {
      const cor = '#ff7f72', peach = '#ffc2a8', mint = '#8fe0d2';
      const pearl = K.M('#fffaf4', { roughness: 0.18, metalness: 0.1 });
      A.torso.add(K.cloth([[0.19, -0.14], [0.212, -0.06], [0.222, -0.03], [0.216, 0.1], [0.236, 0.26], [0.17, 0.39]], cor));
      const wave = (r1, y1, r2, y2, c, n) => { const geo = new THREE.LatheGeometry(V2([[r1, y1], [(r1 + r2) / 2, (y1 + y2) / 2 - 0.02], [r2, y2]]), 96); const P = geo.attributes?.position; for (let i = 0; P && i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const a = Math.atan2(z, x); const k = Math.max(0, (y2 - y) / (y2 - y1)); const q = 1 + 0.06 * k * Math.sin(a * n); P.setXYZ(i, x * q, y + 0.022 * k * Math.cos(a * n), z * q); } geo.computeVertexNormals(); return K.mesh(geo, K.M(c, { side: 2, roughness: 0.55 })); };
      A.skirt.add(wave(0.52, -0.47, 0.3, -0.16, mint, 14), wave(0.45, -0.33, 0.25, -0.06, peach, 13), wave(0.37, -0.19, 0.2, 0.02, cor, 12));
      for (let i = 0; i < 13; i++) { const a = PI * 0.08 + i / 12 * PI * 0.84; A.torso.add(K.ball(0.024, pearl, Math.cos(a) * 0.185, 0.375 - Math.sin(a) * 0.07, Math.sin(a) * 0.2 + 0.02)); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; A.torso.add(K.ball(0.02, pearl, Math.cos(a) * 0.226, 0.0, Math.sin(a) * 0.226)); }
      const shell = (r, c, to, x, y, z, tilt = 0) => { const g = new THREE.Group(); for (let i = 0; i < 7; i++) { const a = PI * (0.12 + i / 6 * 0.76); const b = K.ball(r * 0.26, i % 2 ? '#ffffff' : c, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0, [2.3, 0.72, 0.5]); b.rotation.z = a; g.add(b); } g.add(K.ball(r * 0.2, K.gold, 0, 0, 0.01)); g.position.set(x, y, z); g.rotation.x = tilt; to.add(g); return g; };
      shell(0.1, peach, A.torso, 0, 0.19, 0.245);
      for (const a of [A.forearmL, A.forearmR]) for (let i = 0; i < 9; i++) { const t = i / 9 * PI * 2; a.add(K.ball(0.018, pearl, Math.cos(t) * 0.062, -0.16, Math.sin(t) * 0.062)); }
      // 珊瑚頭冠
      A.hat.position.set(0, 0.2, 0);
      A.hat.add(K.hoop(0.315, 0.022, K.gold, 0.02));
      const stick = (p, q, r, c) => { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q); A.hat.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b]), 1, r, 8), c), K.ball(r * 1.15, c, q[0], q[1], q[2])); };
      for (let i = 0; i < 7; i++) { const a = PI * (0.1 + i / 6 * 0.8); const c = i % 2 ? '#ff9db0' : cor; const h = 0.17 + 0.13 * Math.sin(i / 6 * PI); const x = Math.cos(a) * 0.31, z = Math.sin(a) * 0.31; const tx = Math.cos(a) * 0.36; stick([x, 0.02, z], [tx, h, z], 0.026, c); stick([(x + tx) / 2, h * 0.5, z], [tx + 0.07, h * 0.85, z], 0.018, c); stick([(x + tx) / 2, h * 0.6, z], [tx - 0.065, h * 1.0, z], 0.018, c); if (i < 6) { const m = a + PI * 0.066; A.hat.add(K.ball(0.03, pearl, Math.cos(m) * 0.325, 0.045, Math.sin(m) * 0.325)); } }
      const fan = shell(0.27, peach, A.prop, 0, 0.1, 0); fan.scale.set(1, 1, 0.7);
      A.prop.add(K.tube(0.018, 0.018, 0.16, K.gold, 0, 0.02, 0));
      A.prop.rotation.x = 1.3; A.prop.position.set(0, -0.03, 0.04);
    },
  },
  // 飛魚信差：背後兩片魚鰭翅膀、斜背信袋、尖尖的魚鰭帽、手上一封信
  flyfish: {
    base: { style: 'explorer', c1: '#22a3a8', c2: '#ffffff', c3: '#2b4a63' },
    shoes: { style: 'boot', c1: '#ff9f43', c2: '#ffffff', c3: '#c96f1c' },
    make(K, A) {
      const teal = '#1f9aa3', orange = '#ff9f43', paper = '#fffaf0';
      const fin = K.M('#a6ecee', { transparent: true, opacity: 0.78, roughness: 0.2, side: 2 });
      A.torso.add(K.cloth([[0.24, 0.0], [0.24, 0.26], [0.165, 0.41]], teal), K.hoop(0.15, 0.04, orange, 0.4));
      A.skirt.add(K.cloth([[0.34, -0.26], [0.29, -0.1], [0.24, 0.03]], teal), K.hoop(0.34, 0.02, orange, -0.26));
      for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const a = PI * 0.12 + (i + (r % 2) / 2) / 9 * PI * 0.76; if (a > PI * 0.9) continue; A.torso.add(K.ball(0.034, r % 2 ? '#62cdd0' : '#3db6bc', Math.cos(a) * 0.236, 0.29 - r * 0.055, Math.sin(a) * 0.236, [1, 0.85, 0.4])); }
      // 背帶和信袋
      const strap = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * PI * 2; strap.push(new THREE.Vector3(Math.cos(a) * 0.262, 0.17 - Math.cos(a) * 0.21, Math.sin(a) * 0.275)); }
      A.torso.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strap, true), 60, 0.02, 6), '#8a5a34'));
      const bag = new THREE.Group(); bag.add(K.box(0.1, 0.21, 0.25, '#b57a46', 0, 0, 0), K.box(0.11, 0.1, 0.26, '#8a5a34', 0.004, 0.06, 0), K.ball(0.024, K.gold, 0.06, 0.02, 0));
      for (const [z, r] of [[-0.05, 0.2], [0.05, -0.15]]) { const l = K.box(0.012, 0.13, 0.15, paper, 0, 0.14, z); l.rotation.x = r; bag.add(l); }
      bag.position.set(0.345, -0.08, 0.02); A.torso.add(bag);
      for (const a of [A.forearmL, A.forearmR]) a.add(K.hoop(0.068, 0.02, orange, -0.15));
      const finGeo = (pts) => { const s = new THREE.Shape(V2(pts)); return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }); };
      const wings = new THREE.Group(); wings.name = 'cape';
      for (const s of [-1, 1]) { const g = new THREE.Group(); g.add(K.mesh(finGeo([[0, 0], [0.25, 0.36], [0.62, 0.52], [0.56, 0.3], [0.6, 0.12], [0.42, 0.02], [0.36, -0.14], [0.16, -0.14]]), fin)); for (const [x, y] of [[0.62, 0.52], [0.6, 0.12], [0.36, -0.14]]) g.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.006), new THREE.Vector3(x, y, 0.006)]), 1, 0.013, 6), teal)); g.scale.x = s; g.position.set(s * 0.08, 0.2, -0.3); g.rotation.y = s * 0.3; wings.add(g); }
      A.torso.add(wings);
      // 帽子：郵差帽加魚鰭
      A.hat.add(K.mesh(new THREE.SphereGeometry(0.345, 28, 16, 0, PI * 2, 0, PI * 0.46), teal, 0, 0.12, -0.02), K.cloth([[0.348, 0.13], [0.345, 0.2]], orange));
      A.hat.children[1].position.z = -0.02;
      const visor = K.ball(0.24, teal, 0, 0.14, 0.27, [1, 0.1, 0.72]); visor.rotation.x = 0.16; A.hat.add(visor);
      for (let i = 0; i < 5; i++) { const t = -0.75 + i * 0.36; const f = K.ball(0.05, fin, 0, 0.43 + Math.cos(t) * 0.085, -0.05 + Math.sin(t) * 0.16, [0.22, 2.3, 0.95]); f.rotation.x = t; A.hat.add(f); }
      const pin = K.ball(0.05, K.gold, 0, 0.262, 0.318, [1.5, 0.75, 0.4]); pin.rotation.x = -0.4; const pinTail = K.mesh(new THREE.ConeGeometry(0.035, 0.05, 3), K.gold, -0.085, 0.262, 0.308); pinTail.rotation.z = -PI / 2; pinTail.scale.z = 0.4; A.hat.add(pin, pinTail, K.ball(0.01, '#22324a', 0.035, 0.272, 0.338));
      const env = new THREE.Group(); env.add(K.box(0.24, 0.16, 0.014, paper, 0, 0.1, 0)); for (const s of [-1, 1]) { const l = K.box(0.145, 0.01, 0.018, '#d9b98a', s * 0.058, 0.138, 0.002); l.rotation.z = s * 0.56; env.add(l); } env.add(K.ball(0.028, '#e8515f', 0, 0.1, 0.006, [1, 1, 0.5]));
      A.prop.add(env); A.prop.rotation.x = 1.3; A.prop.position.set(0, -0.03, 0.04);
    },
  },
  // 月光水母：透明水母傘帽、長長的飄帶、半透明泡泡裙、會亮的月光球
  jelly: {
    base: { style: 'princess', c1: '#a58bea', c2: '#efe6ff', c3: '#8fd9f2' },
    shoes: { style: 'maryjane', c1: '#a58bea', c2: '#ffffff', c3: '#7c62c4' },
    ownSkirt: true,
    make(K, A) {
      const lilac = '#a58bea', glow = K.M('#fff3c0', { emissive: '#ffe68a', emissiveIntensity: 0.8, roughness: 0.3 });
      const veil = (c, o) => K.M(c, { transparent: true, opacity: o, roughness: 0.15, side: 2 });
      A.torso.add(K.cloth([[0.19, -0.14], [0.212, -0.06], [0.222, -0.03], [0.216, 0.1], [0.235, 0.26], [0.17, 0.4]], lilac), K.cloth([[0.33, 0.2], [0.29, 0.3], [0.17, 0.41]], veil('#d8f2ff', 0.7)));
      A.skirt.add(K.cloth([[0.33, -0.34], [0.34, -0.18], [0.222, 0.02]], lilac), K.cloth([[0.4, -0.42], [0.5, -0.33], [0.47, -0.16], [0.3, -0.02], [0.222, 0.03]], veil('#c9dcff', 0.6)));
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; A.skirt.add(K.ball(0.026, glow, Math.cos(a) * 0.495, -0.33, Math.sin(a) * 0.495)); }
      A.torso.add(K.ball(0.05, glow, 0, 0.33, 0.215, [1, 1, 0.6]), K.ring(0.055, 0.01, K.gold, 0, 0.33, 0.235));
      const ribbon = (to, x, z, y0, len, c, ph) => { const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new THREE.Vector3(x + Math.sin(u * 7 + ph) * 0.03 * (0.3 + u), y0 - u * len, z + Math.cos(u * 6 + ph) * 0.02)); } to.add(K.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.016, 6), c), K.ball(0.024, glow, pts[10].x, pts[10].y, pts[10].z)); };
      // 水母傘帽
      A.hat.position.set(0, 0.17, -0.01);
      A.hat.add(K.cloth([[0.43, 0], [0.475, 0.05], [0.45, 0.19], [0.34, 0.33], [0.18, 0.41], [0, 0.435]], veil('#cdb8ff', 0.72)), K.cloth([[0.32, 0.05], [0.3, 0.17], [0.2, 0.27], [0, 0.31]], veil('#ffd3ec', 0.9)));
      for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; A.hat.add(K.ball(0.06, '#e6dbff', Math.cos(a) * 0.445, 0.005, Math.sin(a) * 0.445, [1, 0.6, 1])); }
      for (let i = 0; i < 9; i++) { const a = i * 2.4; const y = 0.4 - i * 0.026; const r = 0.1 + i * 0.037; A.hat.add(K.ball(0.02, glow, Math.cos(a) * r, y, Math.sin(a) * r)); }
      [[0.42, 0.06, 0.52], [0.43, -0.12, 0.62], [0.33, -0.28, 0.7], [0.17, -0.39, 0.74]].forEach(([x, z, l], i) => { for (const s of [-1, 1]) ribbon(A.hat, s * x, z, 0, l, ['#8fd9f2', '#c9b3ff', '#ffb8dc'][i % 3], i * 1.3 + s); });
      A.prop.add(K.tube(0.016, 0.016, 0.34, '#ffffff', 0, 0.05, 0), K.ball(0.085, glow, 0, 0.29, 0), K.cloth([[0.13, 0.27], [0.12, 0.35], [0.06, 0.41], [0, 0.425]], veil('#cdb8ff', 0.75)));
      A.prop.rotation.x = 1.3; A.prop.position.set(0, -0.03, 0.03);
    },
  },
  // 藏寶圖小海盜：羊皮紙地圖斗篷、藍綠頭巾、大羅盤腰帶、金鑰匙
  treasure: {
    base: { style: 'explorer', c1: '#6b4a86', c2: '#fff6e6', c3: '#4a3260' },
    shoes: { style: 'boot', c1: '#8a5a34', c2: '#ffd258', c3: '#5c3c26' },
    make(K, A) {
      const plum = '#6b4a86', teal = '#2c8f8a';
      const map = printed(K, pattern('treasure-map', 1024, 256, (x) => {
        x.fillStyle = '#f0d9a6'; x.fillRect(0, 0, 1024, 256); x.fillStyle = 'rgba(160,110,50,.25)'; x.fillRect(0, 0, 1024, 14); x.fillRect(0, 242, 1024, 14);
        for (let k = 0; k < 4; k++) { const o = k * 256; x.fillStyle = '#a9c98a'; x.beginPath(); x.ellipse(o + 70, 90, 44, 28, 0.3, 0, 7); x.ellipse(o + 190, 170, 40, 30, -0.4, 0, 7); x.fill(); x.strokeStyle = '#8a5a34'; x.lineWidth = 5; x.setLineDash([14, 10]); x.beginPath(); x.moveTo(o + 70, 92); x.bezierCurveTo(o + 130, 40, o + 120, 200, o + 186, 168); x.stroke(); x.setLineDash([]); x.strokeStyle = '#d8403a'; x.lineWidth = 10; x.beginPath(); x.moveTo(o + 176, 156); x.lineTo(o + 204, 184); x.moveTo(o + 204, 156); x.lineTo(o + 176, 184); x.stroke(); x.strokeStyle = '#5c8fb0'; x.lineWidth = 4; for (const [a, b] of [[130, 60], [40, 190], [225, 70]]) { x.beginPath(); x.arc(o + a, b, 9, PI, 0); x.arc(o + a + 18, b, 9, PI, 0); x.stroke(); } }
      }), '#f0d9a6', 0.85);
      A.torso.add(K.cloth([[0.235, 0.02], [0.236, 0.27], [0.18, 0.4]], plum), K.cloth([[0.37, 0.1], [0.32, 0.22], [0.25, 0.33], [0.14, 0.415]], map));
      A.skirt.add(K.cloth([[0.47, -0.46], [0.36, -0.2], [0.235, 0.03]], map), K.hoop(0.47, 0.014, '#8a5a34', -0.46));
      A.torso.add(K.cloth([[0.25, -0.03], [0.258, 0.02], [0.25, 0.07]], teal));
      const dial = K.tube(0.088, 0.088, 0.03, '#fffaf0', 0, 0.015, 0.27); dial.rotation.x = PI / 2;
      A.torso.add(dial, K.ring(0.09, 0.017, K.gold, 0, 0.015, 0.285));
      const nd = (c, s) => { const n = K.mesh(new THREE.ConeGeometry(0.018, 0.065, 4), c, s * 0.022, 0.015 + s * 0.024, 0.292); n.rotation.z = s > 0 ? -0.75 : PI - 0.75; n.scale.z = 0.4; A.torso.add(n); }; nd('#e2574c', 1); nd('#34506e', -1);
      for (const s of [0, 1]) { const t = K.ball(0.05, teal, -0.2 - s * 0.03, -0.09 - s * 0.03, 0.2, [0.7, 2.1, 0.4]); t.rotation.z = -0.25 - s * 0.3; A.skirt.add(t); }
      A.torso.add(K.ball(0.04, K.gold, 0, 0.39, 0.16));
      for (const a of [A.forearmL, A.forearmR]) a.add(K.tube(0.066, 0.072, 0.06, teal, 0, -0.15, 0));
      // 頭巾和金幣
      const cap = K.mesh(new THREE.SphereGeometry(0.345, 28, 16, 0, PI * 2, 0, PI * 0.47), teal, 0, 0.11, -0.02); cap.rotation.x = -0.12; A.hat.add(cap);
      const band = K.hoop(0.345, 0.032, plum, 0.13); band.position.z = -0.02; band.rotation.x = PI / 2 - 0.12; A.hat.add(band);
      for (let i = 0; i < 7; i++) { const a = PI * (0.17 + i / 6 * 0.66); const c = K.ball(0.036, K.gold, Math.cos(a) * 0.376, 0.115 + Math.sin(a) * 0.035, Math.sin(a) * 0.376 - 0.02, [1, 1, 0.3]); c.rotation.y = PI / 2 - a; A.hat.add(c); }
      A.hat.add(K.ball(0.055, teal, 0.33, 0.1, -0.13)); for (const k of [0, 1]) { const t = K.ball(0.06, teal, 0.38 + k * 0.04, -0.03 - k * 0.02, -0.17, [0.6, 2, 0.35]); t.rotation.z = 0.3 + k * 0.35; A.hat.add(t); }
      // 金鑰匙
      A.prop.add(K.tube(0.018, 0.018, 0.3, K.gold, 0, 0.06, 0), K.box(0.08, 0.025, 0.02, K.gold, 0.045, 0.2, 0), K.box(0.06, 0.025, 0.02, K.gold, 0.035, 0.15, 0));
      for (const [x, y] of [[0, -0.1], [-0.055, -0.15], [0.055, -0.15]]) A.prop.add(K.ring(0.04, 0.014, K.gold, x, y, 0));
      A.prop.rotation.x = -1.7; A.prop.position.set(0, -0.03, 0.08); A.prop.scale.setScalar(1.15);
    },
  },
};
export const COSTUME_STYLES = Object.keys(SETS);

/**
 * 做出一套特殊服裝。item：config/salon.json 的 costumes 其中一個（看 style）。
 * 回傳 { parts, skirtPivot, hat, shoes（{ footL, footR }）, prop（拿在右手，沒有就是 null） }；不認得就回傳 null
 */
export function buildCostume3D(item, theme = {}) {
  const def = SETS[item?.style];
  if (!def) return null;
  const K = kit();
  const base = buildOutfit3D(def.base, theme);
  const parts = base.parts;
  for (const k of ['torso', 'forearmL', 'forearmR', 'kneeL', 'kneeR']) if (!parts[k]) parts[k] = new THREE.Group();
  let skirt = base.skirtPivot;
  if (!skirt) { // 裡面穿褲子：外套下襬另外放，坐下時只彎下襬、不彎褲子
    skirt = new THREE.Group();
    skirt.name = 'costume-skirt';
    parts.waist = new THREE.Group().add(parts.waist, skirt);
  }
  if (def.ownSkirt) { skirt = new THREE.Group(); skirt.name = 'costume-skirt'; parts.waist = skirt; }
  const hat = new THREE.Group();
  hat.name = 'costume-hat';
  const prop = new THREE.Group();
  prop.name = 'costume-prop';
  def.make(K, { ...parts, skirt, hat, prop });
  for (const o of [...Object.values(parts), hat, prop]) mergeStatic(o); // 很多小零件合成幾個，平板才不會變慢
  return { parts, skirtPivot: skirt, hat, shoes: buildShoes3D(def.shoes, theme).parts, prop: prop.children.length ? prop : null };
}
