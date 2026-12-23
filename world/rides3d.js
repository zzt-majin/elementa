// world/rides3d.js
// 橋旁邊的新設施（2026-12-23 家長 ok 設計圖）：觀光纜車、人體大砲、傳送門。每一頭 3×4 格，和溜索的高台一樣大。
// 模型自己的座標：原點在地上中間，+z 朝對面的島。尺寸照 engine/rides.js，顏色在 config/toys.json 的 craft.rides。
// 會動的零件（車門、砲管、彈簧墊、光圈）都有名字，才不會被 world/merge.js 合併。全部自己拼的，沒有用外面的素材。
import * as THREE from 'three';
import { smoothMat as M, torusGeo, strutMesh, shadeHex } from './buildings.js';
import { mergeStatic } from './merge.js';
import { makeStreamers } from './streamers.js';
import { gondolaGeo, CANNON, PORTAL } from '../engine/rides.js';

const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (r1, r2, h, m, x = 0, y = 0, z = 0, s = 20) => mesh(new THREE.CylinderGeometry(r1, r2, h, s), m, x, y, z);
/** 前後看是圓角的長方塊 */
function rbox(w, h, d, r, m, x = 0, y = 0, z = 0) {
  const s = new THREE.Shape();
  const a = w / 2;
  const b = h / 2;
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r);
  s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b);
  s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r);
  s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -d / 2);
  return mesh(g, m, x, y, z);
}
const mats = (c) => ({
  main: M(c.main || '#ff8fb3', { roughness: 0.42 }),
  dark: M(shadeHex(c.main || '#ff8fb3', 0.75), { roughness: 0.6 }),
  white: M('#fffaf2', { roughness: 0.48 }),
  wood: M(c.wood || '#e9c89a', { roughness: 0.7 }),
  woodDark: M(shadeHex(c.wood || '#e9c89a', 0.78), { roughness: 0.75 }),
  gold: M(c.gold || '#f6c94c', { roughness: 0.28, metalness: 0.4 }),
  steel: M('#c9d4dd', { roughness: 0.28, metalness: 0.6 }),
  stone: M('#c5b8ac', { roughness: 0.85 }),
});
/** 地上的底座 */
function pad(g, m, w, d) {
  g.add(box(w - 0.1, 0.08, d - 0.1, m.main, 0, 0.04, 0), box(w - 0.4, 0.1, d - 0.4, M('#fff6e8', { roughness: 0.85 }), 0, 0.05, 0));
}
/** 樓梯和扶手：從 (H, z0) 往下到 (0, z1) */
function stairs(g, m, H, z0, z1, n, w = 1.4, x = 0) {
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    g.add(box(w, 0.14, Math.abs(z0 - z1) / n + 0.06, m.wood, x, H * (1 - k), z0 + (z1 - z0) * k));
  }
  for (const s of [-1, 1]) {
    const sx = x + (s * w) / 2;
    g.add(strutMesh({ x: sx, y: H - 0.1, z: z0 }, { x: sx, y: 0.05, z: z1 }, 0.07, m.woodDark));
    g.add(strutMesh({ x: sx, y: H + 0.8, z: z0 }, { x: sx, y: 0.9, z: z1 }, 0.045, m.main));
    for (let i = 0; i <= 4; i++) { const k = i / 4; g.add(cyl(0.035, 0.035, 0.85, m.main, sx, H * (1 - k) + 0.42, z0 + (z1 - z0) * k, 8)); }
  }
}

/** 纜車站：高台、後面的樓梯、圓弧屋頂、大轉輪 */
export function makeStation(c = {}, { w = 6, d = 8 } = {}) {
  const g = new THREE.Group();
  const m = mats(c);
  const G = gondolaGeo(d);
  const { H, deck: tz } = G;
  const cableY = G.floor + G.cableUp;
  pad(g, m, w, d);
  for (const x of [-1.5, 1.5]) {
    for (const z of [tz - 1.2, tz + 1.2]) g.add(cyl(0.16, 0.2, H, m.white, x, H / 2, z), cyl(0.3, 0.34, 0.4, m.stone, x, 0.22, z));
    g.add(strutMesh({ x, y: 0.5, z: tz - 1.2 }, { x, y: H - 0.2, z: tz + 1.2 }, 0.06, m.main));
    g.add(strutMesh({ x, y: 0.5, z: tz + 1.2 }, { x, y: H - 0.2, z: tz - 1.2 }, 0.06, m.main));
  }
  g.add(box(3.5, 0.24, 2.9, m.wood, 0, H, tz), box(3.6, 0.12, 3.0, m.main, 0, H - 0.14, tz));
  // 四根柱子撐屋頂，前面空出來讓車廂進出
  for (const x of [-1.62, 1.62]) for (const z of [tz - 1.3, tz + 0.5]) g.add(strutMesh({ x, y: H, z }, { x, y: cableY + 0.1, z }, 0.11, m.white));
  const roofM = M(c.main || '#ff8fb3', { roughness: 0.5, side: THREE.DoubleSide });
  const arc = new THREE.CylinderGeometry(1.95, 1.95, 4.4, 28, 1, true, Math.PI / 2, Math.PI);
  arc.rotateX(Math.PI / 2);
  arc.scale(1, 0.55, 1);
  g.add(mesh(arc, roofM, 0, cableY + 0.12, tz + 0.3));
  for (const z of [tz - 1.9, tz + 2.5]) { const rim = mesh(torusGeo(1.95, 0.09, 8, 30, Math.PI), m.white, 0, cableY + 0.12, z); rim.scale.y = 0.55; g.add(rim); }
  // 大轉輪（鋼索繞過去）
  const wheel = new THREE.Group();
  wheel.add(mesh(torusGeo(0.62, 0.09, 10, 30), m.steel), mesh(new THREE.SphereGeometry(0.13, 14, 10), m.gold));
  for (let i = 0; i < 3; i++) { const s = cyl(0.035, 0.035, 1.2, m.steel, 0, 0, 0, 8); s.rotation.z = (i * Math.PI) / 3; wheel.add(s); }
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0, cableY, G.wheel);
  g.add(wheel);
  for (const x of [-1.68, 1.68]) {
    g.add(strutMesh({ x, y: H + 0.9, z: tz - 1.35 }, { x, y: H + 0.9, z: tz + 1.35 }, 0.05, m.main));
    for (let i = 0; i <= 6; i++) g.add(cyl(0.03, 0.03, 0.8, m.white, x, H + 0.5, tz - 1.35 + i * 0.45, 8));
  }
  stairs(g, m, H, G.stairTop, G.stairBottom, 10);
  return g;
}

/** 觀光車廂：原點在地板中間；前後都有兩片自動門（名字 door-front、door-back，各左右一片） */
function makeCabin(c = {}) {
  const { L, W, T, cableUp } = gondolaGeo();
  const g = new THREE.Group();
  const m = mats(c);
  const seatM = M(c.seat || '#ff9fbb', { roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.2, roughness: 0.08, depthWrite: false });
  const pane = (w, h, d, x, y, z) => { const o = box(w, h, d, glass, x, y, z); o.castShadow = false; return o; };
  g.add(rbox(W, 0.5, L, 0.2, m.main, 0, -0.28, 0), box(W - 0.2, 0.05, L - 0.1, m.wood, 0, -0.025, 0)); // 車底、地板
  g.add(rbox(W, 0.34, L, 0.16, m.main, 0, T + 0.14, 0), rbox(W - 0.5, 0.22, L - 0.6, 0.1, m.white, 0, T + 0.4, 0));
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) g.add(cyl(0.07, 0.07, T, m.main, x * (W / 2 - 0.08), T / 2, z * (L / 2 - 0.08), 12));
    g.add(box(0.08, 0.62, L - 0.2, m.main, x * (W / 2 - 0.05), 0.31, 0), box(0.1, 0.07, L - 0.2, m.white, x * (W / 2 - 0.05), 0.64, 0));
    g.add(pane(0.03, T - 0.66, L - 0.24, x * (W / 2 - 0.05), T / 2 + 0.33, 0));
    const lamp = mesh(new THREE.SphereGeometry(0.13, 14, 10), M('#fff3c4'), (x * W) / 2, 0.32, 0);
    lamp.scale.set(0.3, 1, 1);
    g.add(lamp);
  }
  // 長椅：靠一邊，面向另一邊的大窗
  g.add(box(0.62, 0.12, 1.9, seatM, -W / 2 + 0.45, 0.46, 0), box(0.12, 0.6, 1.9, seatM, -W / 2 + 0.17, 0.82, 0));
  for (const z of [-0.8, 0.8]) g.add(box(0.5, 0.4, 0.08, m.white, -W / 2 + 0.45, 0.22, z));
  // 吊臂、夾在鋼索上的滑輪
  g.add(cyl(0.07, 0.09, cableUp - T - 0.45, m.steel, 0, (T + 0.45 + cableUp) / 2, 0, 12), box(0.2, 0.24, 1.0, m.gold, 0, cableUp - 0.06, 0));
  for (const z of [-0.35, 0, 0.35]) { const w = cyl(0.13, 0.13, 0.08, m.steel, 0, cableUp, z, 16); w.rotation.z = Math.PI / 2; g.add(w); }
  const doors = {};
  for (const [side, z] of [['front', 1], ['back', -1]]) {
    doors[side] = [-1, 1].map((s) => {
      const q = new THREE.Group();
      q.name = 'door-' + side;
      q.userData.s = s;
      q.userData.z = z;
      q.add(pane(0.9, T - 0.1, 0.03, 0, T / 2, 0));
      for (const e of [-1, 1]) q.add(box(0.06, T - 0.06, 0.06, m.white, e * 0.45, T / 2, 0));
      q.add(box(0.92, 0.06, 0.06, m.white, 0, 0.05, 0), box(0.92, 0.06, 0.06, m.white, 0, T - 0.05, 0), box(0.92, 0.05, 0.05, m.white, 0, 0.9, 0));
      g.add(q);
      return q;
    });
  }
  mergeStatic(g);
  /** 門開多少：0 關～1 全開 */
  const door = (side, k) => { for (const q of doors[side]) q.position.set(q.userData.s * (0.48 + k * 0.5), 0, q.userData.z * (L / 2 + (k > 0 ? 0.05 : -0.02))); };
  door('front', 0);
  door('back', 0);
  return { group: g, door };
}

/**
 * 兩頭中間的東西（掛在世界座標）。a、b：兩頭的方塊 { cx, cz, a }；top：島面高度。
 * 回傳 { group, len（過海幾公尺）, yaw（從 a 看向 b）, set(k)（車廂在哪裡：0 是 a 那頭、1 是 b 那頭）, k(), at(k, x, y)（車廂裡的一點 → 世界座標）, door('a'|'b', 開多少) }
 */
function gondolaLink(a, b, c, top, d) {
  const G = gondolaGeo(d);
  const g = new THREE.Group();
  const end = (rc, z, y) => ({ x: rc.cx + Math.sin(rc.a) * z, y: top + y, z: rc.cz + Math.cos(rc.a) * z });
  const p = end(a, G.dock, G.floor);
  const q = end(b, G.dock, G.floor);
  const yaw = Math.atan2(q.x - p.x, q.z - p.z);
  g.add(strutMesh(end(a, G.wheel, G.floor + G.cableUp), end(b, G.wheel, G.floor + G.cableUp), 0.045, M(c.cable || '#59606a', { roughness: 0.4, metalness: 0.5 })));
  const cabin = makeCabin(c);
  cabin.group.rotation.y = yaw;
  g.add(cabin.group);
  let now = 0;
  const at = (k, x = 0, y = 0) => ({ x: p.x + (q.x - p.x) * k + Math.cos(yaw) * x, y: p.y + (q.y - p.y) * k + y, z: p.z + (q.z - p.z) * k - Math.sin(yaw) * x });
  const set = (k) => { now = k; const v = at(k); cabin.group.position.set(v.x, v.y, v.z); };
  set(0);
  return { group: g, len: Math.hypot(q.x - p.x, q.z - p.z), yaw, set, k: () => now, at, door: (e, k) => cabin.door(e === 'a' ? 'back' : 'front', k) };
}

/** 大砲場：左邊大砲（砲管叫 barrel，會轉）、右邊彈簧墊（bounce，會往下凹）和體操墊 */
export function makeCannonSite(c = {}, { w = 6, d = 8 } = {}) {
  const g = new THREE.Group();
  const m = mats(c);
  const C = CANNON;
  const woodM = M(c.frame || '#b98252', { roughness: 0.7 });
  pad(g, m, w, d);
  // 砲座和兩個大輪子
  g.add(box(1.0, 0.35, 2.3, woodM, C.x, 0.5, C.pivotZ));
  for (const s of [-1, 1]) {
    g.add(box(0.16, 1.3, 1.1, woodM, C.x + s * 0.76, 1.05, C.pivotZ));
    const wheel = new THREE.Group();
    wheel.add(mesh(torusGeo(0.72, 0.11, 10, 30), woodM), mesh(new THREE.SphereGeometry(0.17, 14, 10), m.gold));
    for (let i = 0; i < 4; i++) { const sp = cyl(0.045, 0.045, 1.4, m.gold, 0, 0, 0, 8); sp.rotation.z = (i * Math.PI) / 4; wheel.add(sp); }
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(C.x + s * 0.98, 0.86, C.pivotZ);
    g.add(wheel);
  }
  // 砲管：空心的，看得到小公主探頭
  const barrel = new THREE.Group();
  barrel.name = 'barrel';
  barrel.position.set(C.x, C.pivotY, C.pivotZ);
  const prof = [[0.002, -0.95], [0.4, -0.88], [0.66, -0.6], [0.76, -0.2], [0.74, 0.2], [0.71, 1.4], [0.72, 2.0], [0.86, 2.25], [0.86, 2.45], [0.68, 2.45], [0.66, 2.2], [0.64, 0.0]];
  barrel.add(mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32), M(c.main || '#ff7f6b', { roughness: 0.38, side: THREE.DoubleSide })));
  for (const y of [0.15, 1.25]) { const b = mesh(torusGeo(0.75, 0.07, 10, 30), m.gold, 0, y, 0); b.rotation.x = Math.PI / 2; barrel.add(b); }
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; barrel.add(mesh(new THREE.SphereGeometry(0.11, 10, 8), m.white, Math.sin(a) * 0.72, 0.7, Math.cos(a) * 0.72)); }
  barrel.add(strutMesh({ x: 0, y: -0.9, z: 0 }, { x: 0, y: -1.15, z: -0.3 }, 0.03, M('#4a4358', { roughness: 0.6 }), 6));
  barrel.rotation.x = Math.PI / 2 - C.aim;
  g.add(barrel);
  // 後面的樓梯和站台
  const H = C.deck - 0.09;
  stairs(g, m, H, C.stairTop, C.stairBottom, 8, 1.1, C.x);
  g.add(box(1.4, 0.18, 1.1, m.wood, C.x, H, -0.85));
  for (const x of [-0.6, 0.6]) for (const z of [-1.3, -0.42]) g.add(cyl(0.08, 0.1, H, m.white, C.x + x, H / 2, z, 12));
  for (const x of [-0.66, 0.66]) { g.add(strutMesh({ x: C.x + x, y: H + 0.85, z: -1.35 }, { x: C.x + x, y: H + 0.85, z: -0.4 }, 0.045, m.main), cyl(0.035, 0.035, 0.8, m.main, C.x + x, H + 0.45, -0.4, 8)); }
  // 彈簧墊
  const blue = M(c.ring || '#5bb8f0', { roughness: 0.45 });
  const ring = mesh(torusGeo(1.3, 0.13, 12, 40), blue, C.px, 0.95, C.bounceZ);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.add(cyl(0.06, 0.06, 0.9, m.steel, C.px + Math.sin(a) * 1.28, 0.45, C.bounceZ + Math.cos(a) * 1.28, 10)); }
  const net = new THREE.Group();
  net.name = 'bounce';
  net.position.set(C.px, 0.93, C.bounceZ);
  const star = mesh(torusGeo(0.5, 0.06, 8, 30), m.gold, 0, 0.04, 0);
  star.rotation.x = Math.PI / 2;
  net.add(cyl(1.22, 1.22, 0.05, M('#38425e', { roughness: 0.8 }), 0, 0, 0, 40), star);
  g.add(net);
  // 體操墊
  g.add(box(2.3, 0.22, 2.9, M(c.mat || '#5b8def', { roughness: 0.85 }), C.px, 0.2, C.matZ));
  for (const z of [-1, 1]) g.add(box(2.0, 0.02, 0.08, m.white, C.px, 0.32, C.matZ + z));
  return g;
}

/** 安全帽：戴在頭上（白色、中間一條色帶） */
export function makeHelmet(c = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.385, 26, 16, 0, Math.PI * 2, 0, 1.72), M('#ffffff', { roughness: 0.3, side: THREE.DoubleSide })));
  const band = mesh(torusGeo(0.382, 0.045, 8, 30, Math.PI), M(c.main || '#ff5c7f', { roughness: 0.4 }));
  band.rotation.y = Math.PI / 2;
  g.add(band);
  g.position.set(0, 0.05, -0.04);
  g.rotation.x = -0.28;
  return g;
}

/** 白煙和彩帶：puff（白煙）、confetti（彩色小片）。burst(位置, { smoke, paper, r }) 放一次，update(dt) 每一格 */
export function makeBurst() {
  const g = new THREE.Group();
  g.name = 'burst';
  g.visible = false;
  const bits = [];
  const paper = ['#ffd166', '#ff7fa8', '#7ad3f0', '#8ed081', '#ffffff'];
  for (let i = 0; i < 54; i++) {
    const smoke = i < 14;
    const o = new THREE.Mesh(smoke ? new THREE.SphereGeometry(0.42, 12, 8) : new THREE.OctahedronGeometry(0.1),
      new THREE.MeshBasicMaterial({ color: smoke ? (i % 3 ? '#ffffff' : '#ffe9f0') : paper[i % 5], transparent: true, depthWrite: !smoke }));
    const a = i * 2.4;
    const b = ((i * 7) % 11) / 11;
    bits.push({ o, smoke, v: { x: Math.sin(a) * (0.5 + b), y: 0.4 + b * 1.6, z: Math.cos(a) * (0.5 + b) }, spin: 3 + b * 6 });
    g.add(o);
  }
  let t = -1;
  let opt = {};
  return {
    group: g,
    burst(p, o = {}) { opt = { smoke: true, paper: true, r: 1.6, ...o }; g.position.set(p.x, p.y, p.z); g.visible = true; t = 0; for (const q of bits) q.o.visible = q.smoke ? opt.smoke : opt.paper; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const k = Math.min(1, t / (opt.smoke && !opt.paper ? 1 : 2));
      for (const q of bits) {
        const out = opt.r * (q.smoke ? 0.4 + 0.6 * Math.sqrt(k) : 1.2 * Math.sqrt(k));
        q.o.position.set(q.v.x * out, q.v.y * out * (q.smoke ? 0.5 : 1) - (q.smoke ? 0 : 2.6 * k * k), q.v.z * out);
        if (q.smoke) q.o.scale.setScalar(0.6 + k * 1.5); else q.o.rotation.set(t * q.spin, t * q.spin * 0.7, 0);
        q.o.material.opacity = q.smoke ? 0.9 * (1 - Math.min(1, k * 1.7)) : 1 - Math.max(0, k * 2.5 - 1.5);
      }
      if (k >= 1) { t = -1; g.visible = false; }
    },
  };
}

/** 大砲：中間沒有東西，只有白煙和彩帶（第一次發射才做） */
function cannonLink(a, b, c) {
  const g = new THREE.Group();
  const fx = makeBurst();
  g.add(fx.group);
  let party = null;
  return {
    group: g, fx, len: Math.hypot(b.cx - a.cx, b.cz - a.cz),
    party(conf) { if (!party) { party = makeStreamers(conf, c.paper); party.group.traverse((o) => { o.raycast = () => {}; }); g.add(party.group); } return party; },
  };
}

/**
 * 傳送門（造型自己設計的）：花瓣水晶台、四根彎彎的水晶柱、會上下掃的光圈（ring）、光束（beam，平常看不到）。
 * 會發光的零件都在 glow、ring 裡面，材質是自己的一份，power 才能調亮度（powerPortal）。
 */
export function makePortal(c = {}, { w = 6, d = 8 } = {}) {
  const g = new THREE.Group();
  const m = mats(c);
  const P = PORTAL;
  pad(g, m, w, d);
  const lights = new Map();
  const light = (col) => { if (!lights.has(col)) lights.set(col, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.2, roughness: 0.25, userData: { own: true } })); return lights.get(col); };
  const glow = new THREE.Group();
  glow.name = 'glow';
  const cyan = c.glow || '#8fe9ff';
  const pink = c.glow2 || '#ffb3d1';
  g.add(cyl(2.55, 2.7, 0.22, m.main, 0, 0.2, 0, 8), cyl(2.1, 2.2, 0.22, m.white, 0, 0.42, 0, 8));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const p = cyl(0.5, 0.5, 0.05, light(i % 2 ? pink : c.petal || '#b9a6ff'), Math.sin(a) * 1.25, 0.555, Math.cos(a) * 1.25, 24);
    p.scale.set(0.8, 1, 1.25);
    p.rotation.y = a;
    glow.add(p);
  }
  glow.add(cyl(0.72, 0.72, 0.06, light(cyan), 0, 0.57, 0, 32));
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const line = (off) => new THREE.CatmullRomCurve3([[2.0, 0.5], [2.25, 1.5], [2.1, 2.7], [1.45, 3.7], [0.75, P.crown]].map(([r, y]) => new THREE.Vector3(Math.sin(a) * (r - off), y, Math.cos(a) * (r - off))));
    g.add(mesh(new THREE.TubeGeometry(line(0), 24, 0.13, 10), m.main));
    glow.add(mesh(new THREE.TubeGeometry(line(0.1), 24, 0.06, 8), light(cyan)));
    const gem = mesh(new THREE.OctahedronGeometry(0.3), light(pink), Math.sin(a) * 2.22, 0.75, Math.cos(a) * 2.22);
    gem.scale.y = 1.5;
    glow.add(gem);
  }
  const top = mesh(torusGeo(0.78, 0.13, 12, 36), m.gold, 0, P.crown, 0);
  top.rotation.x = Math.PI / 2;
  g.add(top);
  const gem = mesh(new THREE.OctahedronGeometry(0.42), light(cyan), 0, P.gem, 0);
  gem.scale.y = 1.4;
  glow.add(gem);
  g.add(glow);
  const ring = new THREE.Group();
  ring.name = 'ring';
  const hoop = mesh(torusGeo(1.05, 0.07, 10, 48), light(cyan));
  hoop.rotation.x = Math.PI / 2;
  ring.add(hoop);
  ring.position.y = P.ringHigh;
  g.add(ring);
  const beam = new THREE.Group();
  beam.name = 'beam';
  for (const [r, o] of [[0.95, 0.2], [0.72, 0.16]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3.5, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#b8f3ff', transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, userData: { own: true } }));
    b.position.y = 2.33;
    b.userData.o = o;
    beam.add(b);
  }
  beam.visible = false;
  g.add(beam);
  // 上台階
  for (let i = 0; i < 2; i++) g.add(box(1.5, 0.15 * (2 - i), 0.45, m.white, 0, 0.075 * (2 - i) + 0.05, -2.75 - i * 0.42));
  return g;
}
/** 傳送門多亮：0 平常～1 全亮；y 是光圈的高度 */
export function powerPortal(obj, k, y = PORTAL.ringHigh) {
  for (const name of ['glow', 'ring']) obj?.getObjectByName(name)?.traverse((o) => { if (o.material?.emissive) o.material.emissiveIntensity = 0.2 + k * 0.85; });
  const ring = obj?.getObjectByName('ring');
  if (ring) ring.position.y = y;
  const beam = obj?.getObjectByName('beam');
  if (beam) { beam.visible = k > 0.02; for (const b of beam.children) b.material.opacity = b.userData.o * k; }
}

/** 傳送門：一長串會飛的光點（stream）。fly(at, k)：at(0～1) 是路線，k 是最前面飛到哪裡 */
function portalLink(a, b, c) {
  const g = new THREE.Group();
  const fx = makeBurst();
  g.add(fx.group);
  const stream = new THREE.Group();
  stream.name = 'stream';
  stream.visible = false;
  const cols = [c.glow || '#8fe9ff', '#ffffff', c.glow2 || '#ffb3d1', '#ffe08a'];
  const bits = [];
  for (let i = 0; i < 80; i++) {
    const core = i % 4 === 0;
    const o = new THREE.Mesh(core ? new THREE.SphereGeometry(i ? 0.36 : 0.62, 14, 10) : new THREE.OctahedronGeometry(0.1 + 0.08 * ((i * 5) % 4) / 4),
      new THREE.MeshBasicMaterial({ color: core ? (i ? cols[(i / 4) % 2 ? 0 : 2] : '#fff2a8') : cols[i % 4], transparent: true, opacity: core && i ? 0.75 : 1, depthWrite: !core }));
    bits.push({ o, core, back: (i / 80) ** 1.4 * 0.32, a: i * 2.4, r: core ? 0 : 0.25 + 0.55 * (((i * 7) % 10) / 10) });
    stream.add(o);
  }
  g.add(stream);
  return {
    group: g, fx, len: Math.hypot(b.cx - a.cx, b.cz - a.cz),
    fly(at, k) {
      stream.visible = k >= 0 && k < 1;
      if (!stream.visible) return;
      for (const q of bits) {
        const e = k - q.back;
        q.o.visible = e >= 0;
        if (e < 0) continue;
        const p = at(e);
        const s = 1 - q.back / 0.36;
        const t = q.a + k * 16;
        q.o.position.set(p.x + Math.sin(t) * q.r, p.y + Math.cos(t) * q.r, p.z + Math.cos(t * 0.7) * q.r);
        q.o.scale.setScalar(s);
        q.o.rotation.set(t, t * 0.6, 0);
      }
    },
  };
}

const LINKS = { portal: portalLink, gondola: gondolaLink, cannon: cannonLink };
export function makeRideLink(code, a, b, colors = {}, top = 0.9, d = 8) {
  const r = LINKS[code]?.(a, b, colors, top, d) || null;
  r?.group.traverse((o) => { o.raycast = () => {}; });
  return r;
}
