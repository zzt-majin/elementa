// world/rides3d.js
// 橋旁邊的新設施（2026-12-23 家長 ok 設計圖）：觀光纜車。每一頭 3×4 格，和溜索的高台一樣大。
// 模型自己的座標：原點在地上中間，+z 朝對面的島。尺寸照 engine/rides.js，顏色在 config/toys.json 的 craft.rides。
// 會動的零件（車門）都有名字，才不會被 world/merge.js 合併。全部自己拼的，沒有用外面的素材。
import * as THREE from 'three';
import { smoothMat as M, torusGeo, strutMesh, shadeHex } from './buildings.js';
import { mergeStatic } from './merge.js';
import { gondolaGeo } from '../engine/rides.js';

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

const LINKS = { gondola: gondolaLink };
export function makeRideLink(code, a, b, colors = {}, top = 0.9, d = 8) {
  const r = LINKS[code]?.(a, b, colors, top, d) || null;
  r?.group.traverse((o) => { o.raycast = () => {}; });
  return r;
}
