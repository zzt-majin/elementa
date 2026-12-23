// world/room3d.js
// 小木屋裡面的房間（2026-12-16，全部自己用方塊拼的）和可以翻頁的書。家具在 world/furniture.js（2026-12-23 搬過去、加 5 種造型）。
//   房間：木頭地板、北東西三面牆（北牆有窗戶和小畫）、南邊牆比較矮（鏡頭從南邊看進來）中間是門、地毯、暖色燈。
// 大小在 config/home.json 的 room，牆壁、地板的圖案在 styles，其他顏色在 config/home.json 的 colors（沒寫用下面的預設）。
import * as THREE from 'three';
import { smoothMat, shadeHex } from './buildings.js';
import { styleMat, tileBox } from './room-styles.js';

export const ROOM_TOP = 0.9; // 地板高度（和島上小公主站的高度一樣）
export const ROOM_COLORS = {
  floor: '#d9a86c', wall: '#fff3e0', trim: '#c98a4b', rug: '#f8bbd0', rugEdge: '#e2557a',
  window: '#bfe6ff', frame: '#ffffff', picture: '#ffd166', doorway: '#7b4a26', mat: '#8bc34a', light: '#ffe0b2',
};
const BOOK_COLORS = { pinkDark: '#e2557a', white: '#ffffff' };

function box(w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/**
 * 房間：{ group, area, doorExit }。room：{ cell, w, h }（engine/home.js 的 homeRules().room）。
 * setStyle({ wall, floor })：換牆壁、地板的圖案（config/home.json 的 styles 裡的一種，2026-12-23）。
 * area 給 avatar/walk.js 用（和遊戲世界一樣：一塊圓形地面＋四面牆擋路）；doors 有出門的門口 kind 'room-exit'。
 */
export function makeRoom(room, colors = {}, { reach = 1.4 } = {}) {
  const c = { ...ROOM_COLORS, ...(colors || {}) };
  const W = (room.w * room.cell) / 2;
  const H = (room.h * room.cell) / 2;
  const g = new THREE.Group();
  g.name = 'room';
  const T = ROOM_TOP;
  // 地板：圖案照 setStyle（1.6 公尺貼一張）；地板的 rug 是 true 才鋪地毯
  g.add(box(W * 2 + 0.6, T, H * 2 + 0.6, smoothMat(shadeHex(c.floor, 0.8)), 0, T / 2 - 0.02, 0));
  const floor = tileBox(box(W * 2, 0.04, H * 2, smoothMat(c.floor, { roughness: 0.8 }), 0, T, 0), W * 2, 0.04, H * 2, 1.6);
  g.add(floor);
  // 地毯
  const rw = W * 0.8, rd = H * 0.55, rz = H * 0.15; // 房間變大，地毯跟著變大（2026-12-23）
  const rug = new THREE.Group();
  rug.name = 'rug';
  rug.add(box(rw, 0.03, rd, smoothMat(c.rugEdge), 0, T + 0.035, rz, false));
  rug.add(box(rw - 0.3, 0.03, rd - 0.3, smoothMat(c.rug), 0, T + 0.045, rz, false));
  g.add(rug);
  // 牆：北、東、西高 2.8；南邊矮 0.6（鏡頭看得進來），門口 2 公尺寬
  const WH = 2.8;
  const wall = smoothMat(c.wall, { roughness: 0.9 });
  const walls = []; // 四面牆：圖案 1.1 公尺貼一張
  const wallBox = (w, h, d, x, y, z) => { const m = tileBox(box(w, h, d, wall, x, y, z), w, h, d, 1.1); walls.push(m); return m; };
  const trim = smoothMat(c.trim);
  const t = 0.3;
  // 每一面牆（和牆上的東西）一組：看書的鏡頭跑到牆外面時可以整面藏起來（showWalls，2026-12-23）
  const sides = {};
  for (const k of ['n', 's', 'e', 'w']) { sides[k] = new THREE.Group(); sides[k].name = 'wall-' + k; g.add(sides[k]); }
  sides.n.add(wallBox(W * 2 + t * 2, WH, t, 0, T + WH / 2, -H - t / 2));
  sides.w.add(wallBox(t, WH, H * 2, -W - t / 2, T + WH / 2, 0));
  sides.e.add(wallBox(t, WH, H * 2, W + t / 2, T + WH / 2, 0));
  const side = W - 1;
  for (const sx of [-1, 1]) sides.s.add(wallBox(side + t, 0.6, t, sx * (1 + (side + t) / 2), T + 0.3, H + t / 2));
  // 牆腳的木條
  sides.n.add(box(W * 2, 0.15, 0.05, trim, 0, T + 0.08, -H + 0.03, false));
  sides.w.add(box(0.05, 0.15, H * 2, trim, -W + 0.03, T + 0.08, 0, false));
  sides.e.add(box(0.05, 0.15, H * 2, trim, W - 0.03, T + 0.08, 0, false));
  // 門框（南邊中間）和門口的腳踏墊
  const dw = smoothMat(c.doorway, { roughness: 0.8 });
  for (const sx of [-1, 1]) sides.s.add(box(0.18, 2.2, 0.36, dw, sx * 1.0, T + 1.1, H + t / 2));
  sides.s.add(box(2.18, 0.18, 0.36, dw, 0, T + 2.2, H + t / 2));
  g.add(box(1.4, 0.03, 0.7, smoothMat(c.mat), 0, T + 0.04, H - 0.5, false));
  // 北牆的窗戶和小畫
  const glass = smoothMat(c.window, { roughness: 0.1, emissive: c.window, emissiveIntensity: 0.25 });
  const frame = smoothMat(c.frame);
  for (const x of W >= 5 ? [-W * 0.72, -W * 0.32, W * 0.32, W * 0.72] : [-W / 2, W / 2]) { // 12 格寬：4 扇窗戶
    sides.n.add(box(1.4, 1.2, 0.08, frame, x, T + 1.7, -H + 0.04, false));
    sides.n.add(box(1.2, 1.0, 0.08, glass, x, T + 1.7, -H + 0.07, false));
    sides.n.add(box(0.06, 1.0, 0.06, frame, x, T + 1.7, -H + 0.11, false));
  }
  sides.n.add(box(0.8, 0.6, 0.06, frame, 0, T + 1.9, -H + 0.04, false));
  sides.n.add(box(0.66, 0.46, 0.06, smoothMat(c.picture), 0, T + 1.9, -H + 0.07, false));
  // 房間的暖色燈光：只有光、不畫燈（2026-12-23 家長：沒有天花板，燈像一個黃色方塊浮在半空中）
  const light = new THREE.PointLight(c.light, 1.2, Math.hypot(W, H) * 2.5, 1.4);
  light.position.set(0, T + WH, 0);
  g.add(light);

  // 走路：一塊圓形地面（和遊戲世界一樣），四面牆、門口外面擋住
  const R = Math.hypot(W, H) + 1.2;
  const rect = (x, z, hw, hh, kind) => ({ type: 'rect', x, z, hw, hh, a: 0, r: Math.hypot(hw, hh), kind });
  const obstacles = [
    rect(0, -H - t / 2, W + t, t / 2, 'wall'),
    rect(-W - t / 2, 0, t / 2, H + t, 'wall'),
    rect(W + t / 2, 0, t / 2, H + t, 'wall'),
    rect(-(1 + (side + t) / 2), H + t / 2, (side + t) / 2, t / 2, 'wall'),
    rect(1 + (side + t) / 2, H + t / 2, (side + t) / 2, t / 2, 'wall'),
    rect(0, H + t + 0.2, 1.2, 0.25, 'wall'), // 門口外面：要按「出門」才出去
  ];
  const spawn = { x: 0, z: H - 1.3, heading: Math.PI };
  const doorExit = { kind: 'room-exit', id: 'room-exit', x: 0, z: H - 0.45, face: 0, reach };
  const area = {
    grounds: [{ type: 'circle', cx: 0, cz: 0, r: R, grassR: R, slopeR: R, sandTop: T, island: 'room' }],
    obstacles,
    doors: [doorExit],
    spawn,
    top: T,
    pets: { grounds: [], obstacles: [], spawn },
    visitPets: null,
  };
  const showWalls = (hid = {}) => { for (const k of Object.keys(sides)) sides[k].visible = !hid[k]; };
  function setStyle({ wall: w, floor: f } = {}) {
    if (w) for (const m of walls) m.material = styleMat(w);
    if (f) { floor.material = styleMat(f); rug.visible = !!f.rug; }
  }
  return { group: g, area, spawn, walls: obstacles.slice(), showWalls, setStyle };
}

// ---------- 可以翻頁的書（2026-12-23）：書頁只有圖案，沒有字 ----------
const PAGE_W = 0.2;
const PAGE_H = 0.27;
/** 第 n 頁的圖案（自己畫的，8 種輪流） */
const PAGE_ART = [
  (x) => { x.fillStyle = '#ffd166'; dot(x, 92, 34, 15); x.fillStyle = '#7cc8f0'; x.fillRect(12, 100, 104, 34); x.fillStyle = '#e2557a'; tri(x, 38, 100, 90, 100, 78, 116, 50, 116); x.fillStyle = '#fff'; tri(x, 62, 40, 62, 94, 92, 94); x.fillStyle = '#7b4a26'; x.fillRect(59, 36, 4, 64); }, // 帆船
  (x) => { x.fillStyle = '#5fb56a'; x.fillRect(61, 80, 6, 50); for (let i = 0; i < 6; i++) { x.fillStyle = '#f48fb1'; dot(x, 64 + Math.cos(i * 1.047) * 20, 62 + Math.sin(i * 1.047) * 20, 13); } x.fillStyle = '#ffd166'; dot(x, 64, 62, 12); }, // 花
  (x) => { x.fillStyle = '#a5d6a7'; x.fillRect(12, 112, 104, 22); x.fillStyle = '#fff3e0'; x.fillRect(38, 72, 52, 44); x.fillStyle = '#e2557a'; tri(x, 30, 74, 98, 74, 64, 38); x.fillStyle = '#7b4a26'; x.fillRect(57, 92, 14, 24); }, // 房子
  (x) => { x.fillStyle = '#3f4f9a'; x.fillRect(12, 26, 104, 108); x.fillStyle = '#fff59d'; dot(x, 74, 66, 24); x.fillStyle = '#3f4f9a'; dot(x, 86, 58, 21); x.fillStyle = '#fff'; for (const [a, b] of [[28, 44], [40, 100], [98, 108], [30, 74], [84, 118]]) dot(x, a, b, 3); }, // 月亮
  (x) => { x.fillStyle = '#ffb74d'; dot(x, 64, 78, 30); tri(x, 36, 66, 40, 34, 62, 52); tri(x, 92, 66, 88, 34, 66, 52); x.fillStyle = '#4e342e'; dot(x, 53, 74, 4); dot(x, 75, 74, 4); x.fillStyle = '#e2557a'; dot(x, 64, 84, 4); }, // 貓
  (x) => { x.fillStyle = '#7b4a26'; x.fillRect(57, 84, 14, 46); x.fillStyle = '#5fb56a'; dot(x, 64, 58, 28); dot(x, 42, 74, 18); dot(x, 86, 74, 18); x.fillStyle = '#e53935'; for (const [a, b] of [[54, 52], [76, 60], [44, 76], [86, 78]]) dot(x, a, b, 5); }, // 蘋果樹
  (x) => { const c = ['#e57373', '#ffb74d', '#fff176', '#81c784', '#64b5f6', '#ba68c8']; c.forEach((k, i) => { x.strokeStyle = k; x.lineWidth = 7; x.beginPath(); x.arc(64, 110, 50 - i * 7, Math.PI, 0); x.stroke(); }); x.fillStyle = '#e3f2fd'; for (const a of [16, 112]) { dot(x, a, 110, 11); dot(x, a + (a < 64 ? 12 : -12), 114, 9); } }, // 彩虹
  (x) => { x.fillStyle = '#b3e5fc'; x.fillRect(12, 26, 104, 108); x.fillStyle = '#ff8a65'; x.beginPath(); x.ellipse(60, 80, 28, 18, 0, 0, 7); x.fill(); tri(x, 84, 80, 106, 62, 106, 98); x.fillStyle = '#fff'; dot(x, 46, 75, 5); x.fillStyle = '#333'; dot(x, 45, 75, 2.5); x.fillStyle = '#fff'; for (const [a, b] of [[28, 52], [36, 40], [26, 34]]) dot(x, a, b, 4); }, // 魚
];
function dot(x, a, b, r) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
function tri(x, ...p) { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); x.fill(); }
const pageMats = [];
function pageMat(n) {
  const i = ((n % PAGE_ART.length) + PAGE_ART.length) % PAGE_ART.length;
  if (pageMats[i]) return pageMats[i];
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 172;
  const x = cv.getContext('2d');
  if (x) {
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 128, 172);
    PAGE_ART[i](x);
    x.fillStyle = '#d7ccc8'; // 下面兩條線當作字，看不出寫什麼
    x.fillRect(18, 146, 92, 4); x.fillRect(18, 156, 64, 4);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (pageMats[i] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
}
/**
 * 打開的書：書頁朝 +z、上面是 +y、書背在中間。
 * show(page, flip)：page 第幾頁（1 開始）；flip { dir, k } 正在翻（dir 1 往後翻、-1 往回翻，k 0～1）
 */
export function makeBook(colors = {}) {
  const c = { ...BOOK_COLORS, ...colors };
  const group = new THREE.Group();
  const cover = smoothMat(c.pinkDark);
  const tilt = 0.16; // 兩邊微微往前合
  const sides = {};
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    half.rotation.y = -s * tilt;
    half.add(box(PAGE_W + 0.02, PAGE_H + 0.02, 0.012, cover, s * (PAGE_W + 0.02) / 2, 0, -0.014));
    half.add(box(PAGE_W, PAGE_H, 0.014, smoothMat(c.white), s * PAGE_W / 2, 0, -0.002, false));
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(PAGE_W, PAGE_H), pageMat(0));
    pg.position.set(s * PAGE_W / 2, 0, 0.006);
    half.add(pg);
    group.add(half);
    sides[s] = pg;
  }
  // 正在翻的那一頁：兩面各一張，貼在同一個轉軸上，翻的時候彎彎的
  const leaf = new THREE.Group();
  leaf.name = 'book-leaf';
  leaf.position.z = 0.009;
  const N = 8;
  const faces = [1, -1].map((f) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PAGE_W, PAGE_H, N, 1), pageMat(0));
    m.userData.f = f;
    leaf.add(m);
    return m;
  });
  leaf.visible = false;
  group.add(leaf);
  function bend(a, k) { // a：這一頁轉到幾弧度（0 在右邊、PI 在左邊）
    const curl = Math.sin(k * Math.PI) * 0.9;
    for (const m of faces) {
      const pos = m.geometry.attributes.position;
      let x = 0, z = 0;
      const pts = [[0, 0]];
      for (let i = 1; i <= N; i++) { const t = a + curl * (i / N - 0.5) * -1; x += Math.cos(t) * PAGE_W / N; z += Math.sin(t) * PAGE_W / N; pts.push([x, z]); }
      for (let i = 0; i <= N; i++) for (const r of [0, 1]) {
        const p = m.userData.f > 0 ? pts[i] : pts[N - i]; // 背面那張左右相反，圖案才是正的
        pos.setXYZ(r * (N + 1) + i, p[0], (r ? -1 : 1) * PAGE_H / 2, p[1] );
      }
      pos.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
  }
  // 第 p 頁打開時：左邊圖案 2p-2、右邊 2p-1
  function show(page = 1, flip = null) {
    const lo = flip && flip.dir < 0 ? page - 1 : page; // 翻的時候：比較前面的那一頁
    leaf.visible = !!flip;
    if (!flip) { sides[-1].material = pageMat(2 * page - 2); sides[1].material = pageMat(2 * page - 1); return; }
    sides[-1].material = pageMat(2 * lo - 2);
    sides[1].material = pageMat(2 * lo + 1);
    faces[0].material = pageMat(2 * lo - 1);
    faces[1].material = pageMat(2 * lo);
    const k = flip.dir > 0 ? flip.k : 1 - flip.k;
    const e = k * k * (3 - 2 * k);
    bend(0.16 + (Math.PI - 0.32) * e, k);
  }
  show(1);
  return { group, show };
}
