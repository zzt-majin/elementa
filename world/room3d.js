// world/room3d.js
// 小木屋裡面的房間和六樣家具（2026-12-16，全部自己用方塊拼的）。
//   房間：木頭地板、北東西三面牆（北牆有窗戶和小畫）、南邊牆比較矮（鏡頭從南邊看進來）中間是門、地毯、暖色燈。
//   家具（本身的 +z 是正面，原點在地上中間，大小照 { w, d } 公尺）：書桌和椅子、床、沙發、沙發桌、廚房、浴室。
// 大小在 config/home.json 的 room、furniture，顏色在 config/home.json 的 colors（沒寫用下面的預設）。
import * as THREE from 'three';
import { smoothMat, shadeHex } from './buildings.js';

export const ROOM_TOP = 0.9; // 地板高度（和島上小公主站的高度一樣）
export const ROOM_COLORS = {
  floor: '#d9a86c', floorLine: '#b9864f', wall: '#fff3e0', wallLow: '#f3d9b8', trim: '#c98a4b', rug: '#f8bbd0', rugEdge: '#e2557a',
  window: '#bfe6ff', frame: '#ffffff', picture: '#ffd166', lamp: '#fff59d', doorway: '#7b4a26', mat: '#8bc34a', light: '#ffe0b2',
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
 * area 給 avatar/walk.js 用（和遊戲世界一樣：一塊圓形地面＋四面牆擋路）；doors 有出門的門口 kind 'room-exit'。
 */
export function makeRoom(room, colors = {}, { reach = 1.4 } = {}) {
  const c = { ...ROOM_COLORS, ...(colors || {}) };
  const W = (room.w * room.cell) / 2;
  const H = (room.h * room.cell) / 2;
  const g = new THREE.Group();
  g.name = 'room';
  const T = ROOM_TOP;
  // 地板：一條一條木板
  g.add(box(W * 2 + 0.6, T, H * 2 + 0.6, smoothMat(shadeHex(c.floor, 0.8)), 0, T / 2 - 0.02, 0));
  g.add(box(W * 2, 0.04, H * 2, smoothMat(c.floor, { roughness: 0.8 }), 0, T, 0));
  for (let x = -W + 0.5; x < W; x += 0.5) g.add(box(0.03, 0.01, H * 2, smoothMat(c.floorLine), x, T + 0.025, 0, false));
  // 地毯
  g.add(box(3.2, 0.03, 2.2, smoothMat(c.rugEdge), 0, T + 0.035, 0.6, false));
  g.add(box(2.9, 0.03, 1.9, smoothMat(c.rug), 0, T + 0.045, 0.6, false));
  // 牆：北、東、西高 2.8；南邊矮 0.6（鏡頭看得進來），門口 2 公尺寬
  const WH = 2.8;
  const wall = smoothMat(c.wall, { roughness: 0.9 });
  const low = smoothMat(c.wallLow, { roughness: 0.9 });
  const trim = smoothMat(c.trim);
  const t = 0.3;
  g.add(box(W * 2 + t * 2, WH, t, wall, 0, T + WH / 2, -H - t / 2));
  g.add(box(t, WH, H * 2, wall, -W - t / 2, T + WH / 2, 0));
  g.add(box(t, WH, H * 2, wall, W + t / 2, T + WH / 2, 0));
  const side = W - 1;
  for (const sx of [-1, 1]) g.add(box(side + t, 0.6, t, low, sx * (1 + (side + t) / 2), T + 0.3, H + t / 2));
  // 牆腳的木條
  g.add(box(W * 2, 0.15, 0.05, trim, 0, T + 0.08, -H + 0.03, false));
  g.add(box(0.05, 0.15, H * 2, trim, -W + 0.03, T + 0.08, 0, false));
  g.add(box(0.05, 0.15, H * 2, trim, W - 0.03, T + 0.08, 0, false));
  // 門框（南邊中間）和門口的腳踏墊
  const dw = smoothMat(c.doorway, { roughness: 0.8 });
  for (const sx of [-1, 1]) g.add(box(0.18, 2.2, 0.36, dw, sx * 1.0, T + 1.1, H + t / 2));
  g.add(box(2.18, 0.18, 0.36, dw, 0, T + 2.2, H + t / 2));
  g.add(box(1.4, 0.03, 0.7, smoothMat(c.mat), 0, T + 0.04, H - 0.5, false));
  // 北牆的窗戶和小畫
  const glass = smoothMat(c.window, { roughness: 0.1, emissive: c.window, emissiveIntensity: 0.25 });
  const frame = smoothMat(c.frame);
  for (const x of [-2, 2]) {
    g.add(box(1.4, 1.2, 0.08, frame, x, T + 1.7, -H + 0.04, false));
    g.add(box(1.2, 1.0, 0.08, glass, x, T + 1.7, -H + 0.07, false));
    g.add(box(0.06, 1.0, 0.06, frame, x, T + 1.7, -H + 0.11, false));
  }
  g.add(box(0.8, 0.6, 0.06, frame, 0, T + 1.9, -H + 0.04, false));
  g.add(box(0.66, 0.46, 0.06, smoothMat(c.picture), 0, T + 1.9, -H + 0.07, false));
  // 天花板的燈（暖色）
  g.add(box(0.5, 0.12, 0.5, smoothMat(c.lamp, { emissive: c.lamp, emissiveIntensity: 0.8 }), 0, T + WH + 0.3, 0, false));
  const light = new THREE.PointLight(c.light, 1.2, 14, 1.4);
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
  return { group: g, area, spawn, walls: obstacles.slice() };
}

// ---------- 家具 ----------
function makeDesk(c, { w, d }) {
  const g = new THREE.Group();
  const wood = smoothMat(c.wood);
  const dark = smoothMat(c.woodDark);
  const tw = w * 0.8, td = d * 0.4, tz = -d / 2 + td / 2 + 0.1;
  g.add(box(tw, 0.06, td, wood, 0, 0.75, tz));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(box(0.06, 0.72, 0.06, dark, sx * (tw / 2 - 0.06), 0.36, tz + sz * (td / 2 - 0.06)));
  g.add(box(tw * 0.35, 0.5, td - 0.1, wood, tw * 0.3, 0.45, tz)); // 抽屜
  g.add(box(0.06, 0.06, 0.04, smoothMat(c.yellow), tw * 0.3, 0.55, tz + td / 2 - 0.03, false));
  // 檯燈、書
  g.add(cyl(0.1, 0.03, smoothMat(c.blueDark), -tw * 0.35, 0.795, tz - 0.05));
  g.add(cyl(0.015, 0.35, smoothMat(c.metal), -tw * 0.35, 0.96, tz - 0.05, 8));
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.16, 16, 1, true), smoothMat(c.yellow, { side: THREE.DoubleSide, emissive: c.yellow, emissiveIntensity: 0.4 }));
  shade.position.set(-tw * 0.35, 1.16, tz - 0.05);
  g.add(shade);
  g.add(box(0.32, 0.05, 0.24, smoothMat(c.pink), 0, 0.805, tz, false));
  g.add(box(0.3, 0.04, 0.22, smoothMat(c.blue), 0.02, 0.85, tz, false));
  // 椅子（面向書桌）
  const cz = tz + td / 2 + 0.35;
  const seat = smoothMat(c.pink);
  g.add(box(0.45, 0.06, 0.45, seat, 0, 0.45, cz));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(box(0.05, 0.43, 0.05, dark, sx * 0.19, 0.215, cz + sz * 0.19));
  g.add(box(0.45, 0.45, 0.05, seat, 0, 0.72, cz + 0.2));
  return g;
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
  g.add(box(w * 0.95, 0.02, d * 0.95, smoothMat(c.blue, { roughness: 0.9 }), 0, 0.01, 0, false));
  g.add(box(0.7, 0.03, 0.45, smoothMat(c.pink), bx, 0.025, bz + bd / 2 + 0.35, false));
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
