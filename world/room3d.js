// world/room3d.js
// 小木屋裡面的房間和六樣家具（2026-12-16，全部自己用方塊拼的）。
//   房間：木頭地板、北東西三面牆（北牆有窗戶和小畫）、南邊牆比較矮（鏡頭從南邊看進來）中間是門、地毯、暖色燈。
//   家具（本身的 +z 是正面，原點在地上中間，大小照 { w, d } 公尺）：書桌和椅子、床、沙發、沙發桌、廚房、浴室。
// 大小在 config/home.json 的 room、furniture，顏色在 config/home.json 的 colors（沒寫用下面的預設）。
import * as THREE from 'three';
import { smoothMat, shadeHex } from './buildings.js';
import { DESK_GEO } from '../engine/reading.js';
import { styleMat, tileBox } from './room-styles.js';

export const ROOM_TOP = 0.9; // 地板高度（和島上小公主站的高度一樣）
export const ROOM_COLORS = {
  floor: '#d9a86c', wall: '#fff3e0', trim: '#c98a4b', rug: '#f8bbd0', rugEdge: '#e2557a',
  window: '#bfe6ff', frame: '#ffffff', picture: '#ffd166', doorway: '#7b4a26', mat: '#8bc34a', light: '#ffe0b2',
};
export const FURN_COLORS = {
  wood: '#b07744', woodDark: '#7b4a26', white: '#ffffff', pink: '#f48fb1', pinkDark: '#e2557a', blue: '#81d4fa', blueDark: '#4aa3df',
  green: '#a5d6a7', yellow: '#ffd166', gray: '#b0bec5', metal: '#cfd8dc', black: '#455a64', water: '#b3e5fc',
};

function box(w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
function cyl(r, h, mat, x, y, z, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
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

// ---------- 家具 ----------
/** 書桌和椅子（2026-12-23 重做：真的坐得下、桌子下面放得下腿；尺寸在 engine/reading.js 的 DESK_GEO） */
function makeDesk(c, { w, d }) {
  const g = new THREE.Group();
  const wood = smoothMat(c.wood);
  const dark = smoothMat(c.woodDark);
  const D = DESK_GEO;
  const z0 = -d / 2 + 0.08;
  const td = D.edgeZ - z0, tz = (D.edgeZ + z0) / 2, tw = w * 0.92;
  g.add(box(tw, 0.07, td, wood, 0, D.top - 0.035, tz));
  // 左邊兩隻桌腳、右邊一排抽屜，中間空著放腿
  for (const sz of [1, -1]) g.add(box(0.08, D.top - 0.07, 0.08, dark, -tw / 2 + 0.08, (D.top - 0.07) / 2, tz + sz * (td / 2 - 0.08)));
  const dx = tw / 2 - 0.24;
  g.add(box(0.44, D.top - 0.13, td - 0.08, wood, dx, (D.top - 0.07) / 2 + 0.03, tz));
  for (let i = 0; i < 3; i++) {
    g.add(box(0.37, 0.19, 0.03, smoothMat(shadeHex(c.wood, 1.12)), dx, 0.17 + i * 0.225, D.edgeZ - 0.03, false));
    g.add(ball(0.025, smoothMat(c.yellow), dx, 0.17 + i * 0.225, D.edgeZ));
  }
  g.add(box(tw - 0.5, 0.3, 0.04, dark, -0.2, D.top - 0.25, z0 + 0.05)); // 後面的擋板
  g.add(box(0.62, 0.05, 0.22, dark, 0, 0.16, tz + 0.12)); // 腳踏的橫板
  // 檯燈、一疊書、筆筒
  const lx = -tw / 2 + 0.2, lz = z0 + 0.2;
  g.add(cyl(0.1, 0.03, smoothMat(c.blueDark), lx, D.top + 0.015, lz));
  g.add(cyl(0.015, 0.38, smoothMat(c.metal), lx, D.top + 0.2, lz, 8));
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.17, 20, 1, true), smoothMat(c.yellow, { side: THREE.DoubleSide, emissive: c.yellow, emissiveIntensity: 0.4 }));
  shade.position.set(lx, D.top + 0.42, lz);
  g.add(shade);
  [[c.pink, 0.34, 0.06], [c.blue, 0.31, -0.08], [c.green, 0.29, 0.12]].forEach(([col, bw, a], i) => {
    const b = box(bw, 0.05, 0.23, smoothMat(col), 0.52, D.top + 0.028 + i * 0.053, z0 + 0.24, false);
    const p = box(bw - 0.03, 0.034, 0.235, smoothMat(c.white), 0.525, D.top + 0.028 + i * 0.053, z0 + 0.24, false);
    b.rotation.y = a; p.rotation.y = a;
    g.add(b, p);
  });
  g.add(cyl(0.045, 0.1, smoothMat(c.pinkDark), 0.18, D.top + 0.05, z0 + 0.16));
  [[c.yellow, -0.15], [c.blueDark, 0.12]].forEach(([col, a]) => { const p = cyl(0.009, 0.17, smoothMat(col), 0.18 - a * 0.12, D.top + 0.13, z0 + 0.16, 6); p.rotation.z = a; g.add(p); });
  // 椅子（面向書桌）：座位高 seat，小公主從旁邊坐上去
  const cz = D.chairZ;
  const seat = smoothMat(c.pink);
  g.add(box(0.62, 0.05, 0.56, dark, 0, D.seat - 0.075, cz + 0.02));
  g.add(box(0.58, 0.05, 0.52, seat, 0, D.seat - 0.025, cz + 0.02));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(box(0.06, D.seat - 0.1, 0.06, dark, sx * 0.26, (D.seat - 0.1) / 2, cz + 0.02 + sz * 0.23));
  const bz = cz + 0.33;
  for (const sx of [1, -1]) g.add(box(0.06, 0.66, 0.06, dark, sx * 0.27, D.seat + 0.23, bz));
  g.add(box(0.5, 0.3, 0.05, seat, 0, D.seat + 0.36, bz));
  // 桌上的書（看書時小公主拿起來，world/play-mode.js 找 'desk-book'）
  const book = makeBook(c);
  book.group.name = 'desk-book';
  book.group.position.set(0, D.top + 0.02, D.edgeZ - 0.22);
  book.group.rotation.x = -Math.PI / 2;
  g.add(book.group);
  g.userData.book = book;
  return g;
}
function ball(r, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
  m.position.set(x, y, z);
  return m;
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
  const c = { ...FURN_COLORS, ...colors };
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
function makeBed(c, { w, d }) {
  const g = new THREE.Group();
  const wood = smoothMat(c.wood);
  const bw = w * 0.9, bd = d * 0.92;
  g.add(box(bw, 0.3, bd, wood, 0, 0.25, 0));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(box(0.1, 0.12, 0.1, smoothMat(c.woodDark), sx * (bw / 2 - 0.08), 0.06, sz * (bd / 2 - 0.08)));
  g.add(box(bw, 1.0, 0.1, wood, 0, 0.6, -bd / 2 + 0.05)); // 床頭板
  g.add(box(bw * 0.7, 0.12, 0.06, smoothMat(c.pinkDark), 0, 0.95, -bd / 2 + 0.12, false));
  g.add(box(bw, 0.35, 0.08, wood, 0, 0.38, bd / 2 - 0.04)); // 床尾板
  g.add(box(bw - 0.12, 0.2, bd - 0.2, smoothMat(c.white), 0, 0.5, 0)); // 床墊
  g.add(box(bw * 0.6, 0.14, 0.4, smoothMat(c.white), 0, 0.67, -bd / 2 + 0.38)); // 枕頭
  g.add(box(bw - 0.06, 0.08, bd * 0.6, smoothMat(c.pink), 0, 0.63, bd * 0.15)); // 棉被
  g.add(box(bw - 0.04, 0.09, 0.12, smoothMat(c.white), 0, 0.64, bd * 0.15 - bd * 0.3 + 0.05, false));
  return g;
}
function makeSofa(c, { w, d }) {
  const g = new THREE.Group();
  const cloth = smoothMat(c.blue, { roughness: 0.95 });
  const dark = smoothMat(c.blueDark, { roughness: 0.95 });
  const sw = w * 0.92, sd = d * 0.85;
  g.add(box(sw, 0.35, sd, dark, 0, 0.25, 0));
  g.add(box(sw, 0.6, 0.22, cloth, 0, 0.6, -sd / 2 + 0.11)); // 椅背
  for (const sx of [1, -1]) g.add(box(0.22, 0.55, sd, cloth, sx * (sw / 2 - 0.11), 0.45, 0)); // 扶手
  const n = 3;
  const cw = (sw - 0.44) / n;
  for (let i = 0; i < n; i++) g.add(box(cw - 0.04, 0.14, sd - 0.28, cloth, -sw / 2 + 0.22 + cw * (i + 0.5), 0.49, 0.08));
  g.add(box(0.36, 0.36, 0.12, smoothMat(c.yellow), -sw / 2 + 0.5, 0.72, -sd / 2 + 0.3, false)); // 抱枕
  g.add(box(0.36, 0.36, 0.12, smoothMat(c.pink), sw / 2 - 0.5, 0.72, -sd / 2 + 0.3, false));
  for (const sx of [1, -1]) for (const sz of [1, -1]) g.add(box(0.08, 0.08, 0.08, smoothMat(c.woodDark), sx * (sw / 2 - 0.1), 0.04, sz * (sd / 2 - 0.1), false));
  return g;
}
function makeCoffee(c, { w, d }) {
  const g = new THREE.Group();
  const wood = smoothMat(c.wood);
  const tw = w * 0.7, td = d * 0.6;
  g.add(box(tw, 0.06, td, wood, 0, 0.42, 0));
  g.add(box(tw - 0.1, 0.04, td - 0.1, wood, 0, 0.12, 0));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(box(0.06, 0.42, 0.06, smoothMat(c.woodDark), sx * (tw / 2 - 0.06), 0.21, sz * (td / 2 - 0.06)));
  g.add(cyl(0.05, 0.1, smoothMat(c.white), -tw * 0.25, 0.5, 0));
  g.add(cyl(0.06, 0.18, smoothMat(c.blueDark), tw * 0.25, 0.54, 0)); // 花瓶
  const flower = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), smoothMat(c.pinkDark));
  flower.position.set(tw * 0.25, 0.7, 0);
  g.add(flower);
  return g;
}
function makeKitchen(c, { w, d }) {
  const g = new THREE.Group();
  const white = smoothMat(c.white);
  const metal = smoothMat(c.metal, { metalness: 0.5, roughness: 0.35 });
  const kw = w * 0.96, kd = d * 0.7, kz = -d / 2 + kd / 2;
  const fw = 0.75; // 冰箱寬
  const cw = kw - fw - 0.05;
  const cx = -kw / 2 + cw / 2;
  g.add(box(cw, 0.85, kd, smoothMat(c.green), cx, 0.425, kz)); // 櫃子
  g.add(box(cw + 0.04, 0.05, kd + 0.04, white, cx, 0.875, kz)); // 檯面
  for (let i = 0; i < 3; i++) g.add(box(0.03, 0.6, 0.02, white, cx - cw / 2 + (cw / 3) * (i + 0.5) + cw / 6 - 0.08, 0.45, kz + kd / 2 + 0.01, false));
  // 水槽
  g.add(box(0.55, 0.04, 0.38, metal, cx - cw * 0.25, 0.9, kz + 0.02, false));
  g.add(box(0.45, 0.02, 0.3, smoothMat(c.water), cx - cw * 0.25, 0.905, kz + 0.02, false));
  g.add(cyl(0.02, 0.3, metal, cx - cw * 0.25, 1.05, kz - kd / 2 + 0.08, 8));
  // 爐子（兩個爐口）
  for (const sx of [0.12, 0.38]) g.add(cyl(0.1, 0.03, smoothMat(c.black), cx + cw * sx, 0.915, kz));
  g.add(cyl(0.12, 0.1, smoothMat(c.pinkDark), cx + cw * 0.12, 0.98, kz)); // 鍋子
  // 上面的吊櫃
  g.add(box(cw, 0.55, 0.32, smoothMat(c.green), cx, 1.75, -d / 2 + 0.16));
  // 冰箱
  const fx = kw / 2 - fw / 2;
  g.add(box(fw, 1.8, kd, white, fx, 0.9, kz));
  g.add(box(fw - 0.02, 0.02, 0.02, smoothMat(c.gray), fx, 1.2, kz + kd / 2 + 0.01, false));
  g.add(box(0.04, 0.35, 0.05, metal, fx + fw / 2 - 0.12, 1.45, kz + kd / 2 + 0.03, false));
  g.add(box(0.04, 0.35, 0.05, metal, fx + fw / 2 - 0.12, 0.85, kz + kd / 2 + 0.03, false));
  return g;
}
function makeBath(c, { w, d }) {
  const g = new THREE.Group();
  const white = smoothMat(c.white, { roughness: 0.35 });
  const metal = smoothMat(c.metal, { metalness: 0.5, roughness: 0.35 });
  // 浴缸（左後）
  const bw = w * 0.55, bd = d * 0.45, bx = -w / 2 + bw / 2 + 0.05, bz = -d / 2 + bd / 2 + 0.05;
  g.add(box(bw, 0.55, bd, white, bx, 0.275, bz));
  g.add(box(bw - 0.16, 0.04, bd - 0.16, smoothMat(c.water, { roughness: 0.1 }), bx, 0.5, bz, false));
  g.add(cyl(0.03, 0.2, metal, bx - bw / 2 + 0.15, 0.65, bz - bd / 2 + 0.06, 8));
  // 小黃鴨
  const duck = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), smoothMat(c.yellow));
  duck.position.set(bx + 0.2, 0.56, bz);
  g.add(duck);
  // 馬桶（右後）
  const tx = w / 2 - 0.35, tz = -d / 2 + 0.4;
  g.add(box(0.4, 0.4, 0.2, white, tx, 0.6, tz - 0.2));
  g.add(cyl(0.2, 0.38, white, tx, 0.19, tz + 0.05));
  g.add(cyl(0.21, 0.04, smoothMat(c.blue), tx, 0.4, tz + 0.05));
  // 洗手台（右前）
  const sx = w / 2 - 0.35, sz = d / 2 - 0.35;
  g.add(cyl(0.08, 0.75, white, sx, 0.375, sz));
  g.add(box(0.5, 0.12, 0.4, white, sx, 0.8, sz));
  g.add(box(0.36, 0.02, 0.26, smoothMat(c.water), sx, 0.865, sz, false));
  g.add(cyl(0.02, 0.18, metal, sx, 0.95, sz - 0.14, 8));
  // 浴室的地墊（藍色）
  g.add(box(w * 0.95, 0.04, d * 0.95, smoothMat(c.blue, { roughness: 0.9 }), 0, 0.02, 0, false)); // 比地板高一點，才不會閃
  g.add(box(0.7, 0.03, 0.45, smoothMat(c.pink), bx, 0.045, bz + bd / 2 + 0.35, false));
  return g;
}
const MAKERS = { desk: makeDesk, bed: makeBed, sofa: makeSofa, coffee: makeCoffee, kitchen: makeKitchen, bath: makeBath };
/** 家具模型。size：{ w, d } 公尺（沒轉之前） */
export function makeFurniture(code, colors = {}, size = { w: 1, d: 1 }) {
  const c = { ...FURN_COLORS, ...(colors || {}) };
  const g = (MAKERS[code] || makeDesk)(c, size);
  g.userData.furniture = code;
  return g;
}
