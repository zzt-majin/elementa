// world/crafts.js
// 魔杖蓋的建築（2026-11-29，第 2 段）：盪鞦韆、溜滑梯、溜索的高台和鋼索；放的時候的半透明樣子（綠色可以、紅色不行）；
// 調整位置時島上的格子；選溜索時橋亮起來。自己畫的低多邊形，不用素材。顏色從 config/toys.json 的 craft.types[].colors 來。
// 模型的原點在佔的那一塊地的正中間、地面上，面向 +z（溜索高台的 +z 朝海）。放在哪裡、能不能放由 world/main.js 和 engine/craft.js 決定。
import * as THREE from 'three';
import { mat } from './buildings.js';

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
/** 從 (x1,y1) 到 (x2,y2) 的一根柱子（在 x-y 平面上斜的），z 固定 */
function legXY(r, x1, y1, x2, y2, z, material) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 6), material, (x1 + x2) / 2, (y1 + y2) / 2, z);
  m.rotation.z = -Math.atan2(x2 - x1, y2 - y1);
  return m;
}
/** 從 (y1,z1) 到 (y2,z2) 的一根柱子（在 y-z 平面上斜的），x 固定 */
function legYZ(r, x, y1, z1, y2, z2, material) {
  const len = Math.hypot(z2 - z1, y2 - y1);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 6), material, x, (y1 + y2) / 2, (z1 + z2) / 2);
  m.rotation.x = Math.atan2(z2 - z1, y2 - y1);
  return m;
}
const plate = (w, d, color) => mesh(new THREE.BoxGeometry(w, 0.06, d), mat(color), 0, 0.03, 0);

/** 盪鞦韆：1×3 格（寬 w、長 d 公尺），兩個 A 字架、上面一根橫樑（沿著 z）、兩個鞦韆（名字 'seat'，往 ±x 盪） */
export function makeSwing(c = {}, { w = 2, d = 6 } = {}) {
  const g = new THREE.Group();
  g.add(plate(w - 0.1, d - 0.1, c.base || '#f8bbd0'));
  const H = 2.6;
  const frame = mat(c.frame || '#e2557a');
  const zEnd = d / 2 - 0.4;
  for (const z of [-zEnd, zEnd]) {
    g.add(legXY(0.07, -w * 0.42, 0, 0, H, z, frame));
    g.add(legXY(0.07, w * 0.42, 0, 0, H, z, frame));
  }
  const beam = mesh(new THREE.CylinderGeometry(0.09, 0.09, zEnd * 2 + 0.3, 8), mat(c.beam || '#c43d63'), 0, H, 0);
  beam.rotation.x = Math.PI / 2;
  g.add(beam);
  const rope = mat(c.rope || '#f4e4c1');
  for (const z of [-zEnd * 0.45, zEnd * 0.45]) {
    const seat = new THREE.Group();
    seat.name = 'seat'; // 第 3 段：轉 rotation.z 就會盪（橫樑是 z 方向，鞦韆往 ±x 盪）
    seat.userData.z = z;
    seat.position.set(0, H, z);
    for (const dz of [-0.32, 0.32]) seat.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, H - 0.7, 4), rope, 0, -(H - 0.7) / 2, dz));
    seat.add(mesh(new THREE.BoxGeometry(0.4, 0.07, 0.78), mat(c.seat || '#4aa3df'), 0, -(H - 0.68), 0));
    g.add(seat);
  }
  return g;
}

/** 溜滑梯：2×4 格。後面（-z）梯子爬上平台，從平台往前（+z）溜下來 */
export function makeSlide(c = {}, { w = 4, d = 8 } = {}) {
  const g = new THREE.Group();
  g.add(plate(w - 0.1, d - 0.1, c.base || '#fbc2d6'));
  const H = 2.4;
  const dz = -d / 2 + 1.9; // 平台中心
  const frame = mat(c.frame || '#4aa3df');
  for (const [x, z] of [[-0.8, dz - 0.8], [0.8, dz - 0.8], [-0.8, dz + 0.8], [0.8, dz + 0.8]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, H + 0.9, 6), frame, x, (H + 0.9) / 2, z));
  }
  g.add(mesh(new THREE.BoxGeometry(1.9, 0.16, 1.9), mat(c.deck || '#ffd166'), 0, H, dz));
  for (const x of [-0.9, 0.9]) g.add(mesh(new THREE.BoxGeometry(0.06, 0.5, 1.8), frame, x, H + 0.35, dz));
  const roof = mesh(new THREE.ConeGeometry(1.5, 0.9, 4), frame, 0, H + 1.35, dz);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  // 梯子
  const lad = mat(c.ladder || '#b07744');
  const lz0 = dz - 1.0;
  const lz1 = dz - 1.9;
  for (const x of [-0.35, 0.35]) g.add(legYZ(0.05, x, H, lz0, 0, lz1, lad));
  for (let i = 1; i <= 5; i++) {
    const k = i / 6;
    const rung = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 4), lad, 0, H * (1 - k), lz0 + (lz1 - lz0) * k);
    rung.rotation.z = Math.PI / 2;
    g.add(rung);
  }
  // 滑道：從平台前緣斜斜溜到前面的地上
  const z0 = dz + 0.95;
  const z1 = d / 2 - 0.5;
  const len = Math.hypot(z1 - z0, H - 0.2);
  const tilt = Math.atan2(H - 0.2, z1 - z0);
  const chute = new THREE.Group();
  chute.position.set(0, (H + 0.2) / 2, (z0 + z1) / 2);
  chute.rotation.x = tilt;
  chute.name = 'chute';
  chute.add(mesh(new THREE.BoxGeometry(0.95, 0.08, len), mat(c.slide || '#ef5350'), 0, 0, 0));
  for (const x of [-0.5, 0.5]) chute.add(mesh(new THREE.BoxGeometry(0.07, 0.22, len), mat(c.slide || '#ef5350'), x, 0.1, 0));
  g.add(chute);
  g.add(mesh(new THREE.BoxGeometry(1.1, 0.1, 0.5), mat(c.slide || '#ef5350'), 0, 0.12, z1 + 0.1));
  return g;
}

/** 溜索的高台：3×4 格。前面（+z，朝海）是有屋頂的高台，後面是樓梯。'zipTop' 是鋼索綁的地方 */
export function makeZipPlatform(c = {}, { w = 6, d = 8 } = {}) {
  const g = new THREE.Group();
  g.add(plate(w - 0.1, d - 0.1, c.base || '#f48fb1'));
  const H = 4.2;
  const tz = d / 2 - 1.8; // 高台中心
  const frame = mat(c.frame || '#8d6e63');
  for (const [x, z] of [[-1.1, tz - 1.1], [1.1, tz - 1.1], [-1.1, tz + 1.1], [1.1, tz + 1.1]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.13, H + 1.2, 6), frame, x, (H + 1.2) / 2, z));
  }
  g.add(mesh(new THREE.BoxGeometry(2.7, 0.22, 2.7), mat(c.deck || '#d9a86c'), 0, H, tz));
  for (const x of [-1.3, 1.3]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.55, 2.6), frame, x, H + 0.38, tz));
  g.add(mesh(new THREE.BoxGeometry(2.6, 0.55, 0.07), frame, 0, H + 0.38, tz - 1.3));
  const roof = mesh(new THREE.ConeGeometry(2.1, 1.1, 4), mat(c.roof || '#66bb6a'), 0, H + 1.75, tz);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  // 樓梯：從高台後面一階一階走下來
  const steps = 9;
  const sz0 = tz - 1.35;
  const sz1 = -d / 2 + 0.4;
  for (let i = 0; i < steps; i++) {
    const k = (i + 0.5) / steps;
    g.add(mesh(new THREE.BoxGeometry(1.3, 0.16, (sz0 - sz1) / steps + 0.05), mat(c.deck || '#d9a86c'), 0, H * (1 - k), sz0 + (sz1 - sz0) * k));
  }
  for (const x of [-0.7, 0.7]) g.add(legYZ(0.04, x, H + 0.7, sz0, 0.7, sz1, frame));
  const top = new THREE.Group();
  top.name = 'zipTop';
  top.position.set(0, H + 0.95, tz + 1.1);
  g.add(top);
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(c.cable || '#4a4a4a'), 0, H + 0.95, tz + 1.1));
  return g;
}
/**
 * 第 3 段（怎麼玩）用的尺寸，在模型自己的座標（原點在地面正中間，+z 是前面）。和上面畫的一樣，改模型要一起改。
 * 盪鞦韆：H 橫樑多高、drop 橫樑到座位多遠、seats 兩個鞦韆的 z。
 * 溜滑梯：H 平台多高、ladderTop／ladderBottom 梯子上下兩頭的 z、deck 平台中心、z0／z1 滑道上下兩頭的 z。
 * 溜索高台：H 平台多高、deck 平台中心的 z、stairTop／stairBottom 樓梯上下兩頭的 z、edge 平台前緣（抓把手的地方）。
 */
export const SWING_GEO = (d = 6) => { const zEnd = d / 2 - 0.4; return { H: 2.6, drop: 2.6 - 0.68, seats: [-zEnd * 0.45, zEnd * 0.45] }; };
export const SLIDE_GEO = (d = 8) => { const dz = -d / 2 + 1.9; return { H: 2.4, deck: dz, ladderTop: dz - 1.0, ladderBottom: dz - 1.9, z0: dz + 0.95, z1: d / 2 - 0.5 }; };
export const ZIP_GEO = (d = 8) => { const tz = d / 2 - 1.8; return { H: 4.2, deck: tz, stairTop: tz - 1.35, stairBottom: -d / 2 + 0.4, edge: tz + 0.9 }; };

/** 盪鞦韆的黃圈（盪到後面最高點時亮，第 3 段） */
export function makeRing(color = '#ffd166') {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 24), m);
  ring.raycast = () => {};
  ring.renderOrder = 3;
  ring.visible = false;
  return ring;
}

/** 溜滑梯落地的煙塵：幾顆白色小球，變大、變淡（第 3 段） */
export function makeDust() {
  const g = new THREE.Group();
  const puffs = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.MeshBasicMaterial({ color: '#f5efe6', transparent: true, opacity: 0, depthWrite: false });
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), m);
    const a = (i / 7) * Math.PI * 2;
    p.userData.dir = { x: Math.cos(a), z: Math.sin(a) };
    p.raycast = () => {};
    puffs.push(p);
    g.add(p);
  }
  g.visible = false;
  let t = -1;
  return {
    group: g,
    puff(x, y, z) { g.position.set(x, y, z); g.visible = true; t = 0; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const k = Math.min(1, t / 0.8);
      for (const p of puffs) {
        p.position.set(p.userData.dir.x * (0.3 + k * 0.9), 0.15 + k * 0.35, p.userData.dir.z * (0.3 + k * 0.9));
        p.scale.setScalar(0.6 + k * 1.4);
        p.material.opacity = 0.75 * (1 - k);
      }
      if (k >= 1) { t = -1; g.visible = false; }
    },
    get active() { return t >= 0; },
  };
}

/** 溜索高台上綁鋼索的地方，在模型自己的座標（給 world/main.js 算世界座標） */
export const ZIP_TOP = (d = 8) => ({ y: 4.2 + 0.95, z: d / 2 - 1.8 + 1.1 });

/** 鋼索：從 p 到 q（世界座標 {x, y, z}），中間掛一個黃色把手 */
export function makeCable(p, q, c = {}) {
  const g = new THREE.Group();
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const dz = q.z - p.z;
  const h = Math.hypot(dx, dz);
  const len = Math.hypot(h, dy);
  g.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  g.rotation.y = Math.atan2(dx, dz);
  const wire = mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 5), mat(c.cable || '#4a4a4a'));
  wire.rotation.x = Math.atan2(h, dy);
  g.add(wire);
  const handle = new THREE.Group();
  handle.name = 'handle';
  handle.position.set(0, 0, -len / 2 + 1.2);
  handle.add(mesh(new THREE.BoxGeometry(0.18, 0.22, 0.3), mat(c.handle || '#ffd166'), 0, -0.12, 0));
  handle.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 4), mat(c.cable || '#4a4a4a'), 0, -0.45, 0));
  const bar = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5), mat(c.handle || '#ffd166'), 0, -0.72, 0);
  bar.rotation.z = Math.PI / 2;
  handle.add(bar);
  g.add(handle);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}

const MAKERS = { swing: makeSwing, slide: makeSlide, zipline: makeZipPlatform };
/** 照種類做模型。size：{ w, d } 公尺（照 config 的格數 × 一格多大） */
export function makeCraft(type, colors, size) {
  return (MAKERS[type] || makeSwing)(colors || {}, size);
}

/**
 * 放的時候的半透明樣子：模型＋底下一塊顏色。setOk(true) 綠色、setOk(false) 紅色。
 * ghost：config/toys.json 的 craft.ghost（ok、bad、opacity）
 */
export function makeGhost(model, size, ghost = {}) {
  const ok = new THREE.MeshBasicMaterial({ color: ghost.ok || '#43c46b', transparent: true, opacity: ghost.opacity ?? 0.5, depthWrite: false });
  const bad = new THREE.MeshBasicMaterial({ color: ghost.bad || '#e53935', transparent: true, opacity: ghost.opacity ?? 0.5, depthWrite: false });
  const g = new THREE.Group();
  g.add(model);
  const base = new THREE.Mesh(new THREE.BoxGeometry(size.w, 0.08, size.d), ok);
  base.position.y = 0.06;
  g.add(base);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh || o.geometry) { meshes.push(o); o.castShadow = false; o.raycast = () => {}; } });
  let state = null;
  const setOk = (v) => {
    if (state === !!v) return;
    state = !!v;
    for (const m of meshes) m.material = state ? ok : bad;
  };
  setOk(true);
  g.userData.ghost = true;
  return { group: g, setOk, get ok() { return state; } };
}

/** 選中的建築底下的一塊顏色（調整位置時用），一樣綠色可以、紅色不行 */
export function makeMarker(ghost = {}) {
  const ok = new THREE.MeshBasicMaterial({ color: ghost.ok || '#43c46b', transparent: true, opacity: 0.55, depthWrite: false });
  const bad = new THREE.MeshBasicMaterial({ color: ghost.bad || '#e53935', transparent: true, opacity: 0.55, depthWrite: false });
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), ok);
  m.raycast = () => {};
  m.renderOrder = 2;
  return {
    mesh: m,
    /** rect：世界座標的方塊 */
    show(rect, good, y = 0.95) {
      m.visible = true;
      m.position.set(rect.cx, y, rect.cz);
      m.rotation.y = rect.a || 0;
      m.scale.set(rect.hw * 2 + 0.3, 1, rect.hh * 2 + 0.3);
      m.material = good ? ok : bad;
    },
    hide() { m.visible = false; },
  };
}

/** 島上的格子：半徑 radius 公尺的圓裡，每 cell 公尺一條細線（島自己的座標，原點在島中心） */
export function makeGrid(radius, cell, ghost = {}) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: ghost.grid || '#ffffff', transparent: true, opacity: ghost.gridOpacity ?? 0.45, depthWrite: false });
  const n = Math.floor(radius / cell);
  for (let i = -n; i <= n; i++) {
    const t = i * cell;
    const half = Math.sqrt(Math.max(0, radius * radius - t * t));
    if (half < 0.5) continue;
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, half * 2), m);
    a.position.set(t, 0.93, 0);
    const b = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.02, 0.05), m);
    b.position.set(0, 0.93, t);
    g.add(a, b);
  }
  g.traverse((o) => { o.raycast = () => {}; });
  g.userData.grid = true;
  return g;
}

/** 選溜索時：已經蓋好的橋上面亮起來（line：world/bridges.js 的 bridgeLine） */
export function makeBridgeGlow(line, ghost = {}) {
  const m = new THREE.MeshBasicMaterial({ color: ghost.glow || '#ffd166', transparent: true, opacity: 0.5, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry((line.half || 1.5) * 2 + 0.8, 0.1, line.len), m);
  box.position.set(line.mid.x, 1.35, line.mid.z);
  box.rotation.y = Math.atan2(line.u.x, line.u.z);
  box.raycast = () => {};
  return { mesh: box, update(t) { m.opacity = 0.3 + 0.25 * Math.sin(t * 4); } };
}
