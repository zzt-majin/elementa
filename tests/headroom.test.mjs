// 用 Node 跑：node tests/headroom.test.mjs
// 衣服不破洞、頭不穿過屋頂（2026-12-22）。用一個很小的假 three.js 把造型室每一款都真的做出來：
//   1. 有開口的形狀（看得到裡面）一定要兩面都畫；2. 量每一頂帽子多高，遊樂設施頭上的空間都要夠。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const STUB = `
class V { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z = 0) { this.x = x; this.y = y; this.z = z; return this; } setScalar(s) { return this.set(s, s, s); } copy(v) { return this.set(v.x, v.y, v.z); } }
export class Vector2 extends V {} export class Vector3 extends V {}
export class Object3D {
  constructor() { this.position = new V(); this.rotation = new V(); this.scale = new V(1, 1, 1); this.children = []; this.userData = {}; }
  add(...o) { for (const c of o) { c.parent = this; this.children.push(c); } return this; }
  traverse(f) { f(this); for (const c of this.children) c.traverse(f); }
}
export class Group extends Object3D {}
export class Mesh extends Object3D { constructor(g, m) { super(); this.isMesh = true; this.geometry = g; this.material = m; } }
export const DoubleSide = 2; export const FrontSide = 0;
class Mat { constructor(p = {}) { Object.assign(this, { side: 0, userData: {} }, p); this.color = { v: p.color, set() {} }; } clone() { const m = new Mat(this); m.color = this.color; return m; } dispose() {} }
export class MeshStandardMaterial extends Mat {} export class MeshBasicMaterial extends Mat {}
const geo = (type, names) => class { constructor(...a) { this.type = type; this.parameters = {}; names.forEach((n, i) => { this.parameters[n] = a[i]; }); } computeVertexNormals() {} dispose() {} translate() { return this; } scale() { return this; } rotateX() { return this; } };
export const SphereGeometry = geo('SphereGeometry', ['radius', 'ws', 'hs', 'phiStart', 'phiLength', 'thetaStart', 'thetaLength']);
export const CylinderGeometry = geo('CylinderGeometry', ['radiusTop', 'radiusBottom', 'height', 'rs', 'hs', 'openEnded', 'thetaStart', 'thetaLength']);
export const ConeGeometry = geo('ConeGeometry', ['radius', 'height', 'rs', 'hs', 'openEnded', 'thetaStart', 'thetaLength']);
export const BoxGeometry = geo('BoxGeometry', ['width', 'height', 'depth']);
export const TorusGeometry = geo('TorusGeometry', ['radius', 'tube', 'rs', 'ts', 'arc']);
export const OctahedronGeometry = geo('OctahedronGeometry', ['radius']);
export const CapsuleGeometry = geo('CapsuleGeometry', ['radius', 'length']);
export const LatheGeometry = geo('LatheGeometry', ['points']);
export const CircleGeometry = geo('CircleGeometry', ['radius']);
export const PlaneGeometry = geo('PlaneGeometry', ['width', 'height']);
export const ExtrudeGeometry = geo('ExtrudeGeometry', ['shape']);
export const TubeGeometry = geo('TubeGeometry', ['path', 'seg', 'radius']);
export class CatmullRomCurve3 { constructor(p) { this.points = p; } }
export class Shape { absarc() { return this; } }
export class Float32BufferAttribute { constructor(a) { this.array = a; } }
export class BufferGeometry { constructor() { this.type = 'BufferGeometry'; this.parameters = {}; this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } setIndex() {} computeVertexNormals() {} dispose() {} }
`;
const stubUrl = 'data:text/javascript,' + encodeURIComponent(STUB);
register('data:text/javascript,' + encodeURIComponent(
  `export const resolve = (s, c, n) => (s === 'three' ? { url: ${JSON.stringify(stubUrl)}, shortCircuit: true } : n(s, c));`));

const W = await import('../avatar/wardrobe.js');
const CO = await import('../avatar/costumes.js');
const { isOpenGeo, sealMat } = await import('../avatar/seal.js');
const { createMotionState, stepPrincessPose } = await import('../avatar/slots.js');
const H = await import('../engine/headroom.js');
const salon = JSON.parse(readFileSync(new URL('../config/salon.json', import.meta.url), 'utf8'));
const catalog = salon.catalog;

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };

// ---- 有開口的形狀 ----
ok(isOpenGeo({ type: 'CylinderGeometry', parameters: { openEnded: true } }) && !isOpenGeo({ type: 'CylinderGeometry', parameters: {} }), '沒有蓋子的圓筒是開口');
ok(isOpenGeo({ type: 'SphereGeometry', parameters: { thetaLength: Math.PI / 2 } }) && !isOpenGeo({ type: 'SphereGeometry', parameters: { thetaLength: Math.PI } }), '半顆球是開口、整顆球不是');
ok(!isOpenGeo(null) && !isOpenGeo({ type: 'BoxGeometry' }), '沒有形狀、方塊不是開口');
{
  let made = 0;
  const m = { side: 0, clone() { made++; return { side: 0 }; } };
  const open = { type: 'PlaneGeometry' };
  ok(sealMat(open, m).side === 2 && sealMat(open, m) === sealMat(open, m) && made === 1 && m.side === 0, '同一個材質只複製一次、原本的不變');
  ok(sealMat({ type: 'BoxGeometry' }, m) === m, '封起來的形狀用原本的材質');
}

// ---- 每一款都做出來 ----
const theme = { main: '#ff7fa8', soft: '#ffd6e4', deep: '#c43d63' };
const BUILD = {
  hair: (i) => [W.buildHair3D(i, '#7a4a32', theme).object],
  glasses: (i) => [W.buildGlasses3D(i)],
  hat: (i) => [W.buildHat3D(i, theme)],
  top: (i) => Object.values(W.buildTop3D(i, theme).parts),
  bottom: (i) => Object.values(W.buildBottom3D(i, theme).parts),
  outfit: (i) => Object.values(W.buildOutfit3D(i, theme).parts),
  shoes: (i) => Object.values(W.buildShoes3D(i, theme).parts),
};
for (const [cat, build] of Object.entries(BUILD)) {
  for (const item of catalog[cat].filter((x) => x.id > 0)) {
    let meshes = 0;
    const holes = [];
    for (const root of build(item)) {
      root?.traverse?.((o) => {
        if (!o.isMesh) return;
        meshes++;
        if (isOpenGeo(o.geometry) && o.material.side !== 2) holes.push(o.geometry.type);
      });
    }
    ok(meshes > 0 && holes.length === 0, `${item.name}（${cat} ${item.id}）沒有破洞 ${holes.join('、')}`);
  }
}

// 聖誕禮物的特殊服裝（2026-12-24）：每一套都做得出來、沒有破洞、有帽子和鞋子
const costumes = salon.costumes.map((item) => ({ item, made: CO.buildCostume3D(item, theme) }));
for (const { item, made } of costumes) {
  ok(made && made.hat.children.length && made.shoes.footL && made.shoes.footR && made.skirtPivot, `${item.name}做得出來`);
  const holes = [];
  for (const root of [...Object.values(made.parts), made.hat, made.prop, ...Object.values(made.shoes)]) root?.traverse((o) => { if (o.isMesh && isOpenGeo(o.geometry) && o.material.side !== 2) holes.push(o.geometry.type); });
  ok(!holes.length, `${item.name}沒有破洞 ${holes.join('、')}`);
}
ok(CO.buildCostume3D({ style: '沒有這一套' }, theme) === null && new Set(salon.costumes.map((c) => c.style)).size === CO.COSTUME_STYLES.length, '設定和 3D 對得起來');

// ---- 帽子多高 ----
/** 形狀表面的點（高度抓得到最高的地方就好） */
function points(g) {
  const p = g.parameters;
  const ring = (r, y) => Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * r, y, Math.sin(i * Math.PI / 8) * r]);
  switch (g.type) {
    case 'SphereGeometry':
    case 'OctahedronGeometry': return Array.from({ length: 13 }, (_, i) => ring(p.radius * Math.sin(i * Math.PI / 12), p.radius * Math.cos(i * Math.PI / 12))).flat();
    case 'CylinderGeometry': return [...ring(p.radiusTop, p.height / 2), ...ring(p.radiusBottom, -p.height / 2)];
    case 'ConeGeometry': return [[0, p.height / 2, 0], ...ring(p.radius, -p.height / 2)];
    case 'CapsuleGeometry': return [-1, 1].flatMap((s) => Array.from({ length: 7 }, (_, i) => ring(p.radius * Math.cos(i * Math.PI / 12), s * (p.length / 2 + p.radius * Math.sin(i * Math.PI / 12)))).flat());
    case 'TorusGeometry': return Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8) * (p.radius + p.tube), Math.sin(i * Math.PI / 8) * (p.radius + p.tube), 0]);
    case 'LatheGeometry': return p.points.flatMap((q) => ring(q.x, q.y));
    case 'TubeGeometry': return p.path.points.flatMap((q) => [[q.x, q.y + p.radius, q.z], [q.x * 1.04, q.y, q.z * 1.04]]);
    case 'BufferGeometry': { const a = g.attributes.position.array; return Array.from({ length: a.length / 3 }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]); }
    case 'BoxGeometry': return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * p.width / 2, y * p.height / 2, z * p.depth / 2])));
    default: throw new Error('量高度還不認得這個形狀：' + g.type);
  }
}
/** three.js 的 XYZ 順序：先轉 z、再 y、再 x */
function toParent([x, y, z], o) {
  x *= o.scale.x; y *= o.scale.y; z *= o.scale.z;
  let c = Math.cos(o.rotation.z), s = Math.sin(o.rotation.z);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(o.rotation.y); s = Math.sin(o.rotation.y);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(o.rotation.x); s = Math.sin(o.rotation.x);
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x + o.position.x, y + o.position.y, z + o.position.z];
}
const all = (o) => [...(o.isMesh ? points(o.geometry) : []), ...o.children.flatMap(all)].map((p) => toParent(p, o));
const HEAD_Y = 1.66; // avatar/princess.js 頭的高度
let bob = 0;
{
  const st = createMotionState();
  for (let i = 0; i < 400; i++) bob = Math.max(bob, stepPrincessPose(st, 0.02, i < 200 ? 0 : 5).bodyY);
}
let tallest = { y: 0 };
let widest = 0;
for (const [item, hat] of [...catalog.hat.filter((x) => x.id > 0).map((x) => [x, W.buildHat3D(x, theme)]), ...costumes.map((c) => [c.item, c.made.hat])]) {
  const pts = all(hat);
  const y = HEAD_Y + bob + Math.max(...pts.map((p) => p[1]));
  if (y > tallest.y) tallest = { y, name: item.name };
  // 帽簷：吊環的帶子那一段高度（握把斜上來的地方以上）
  for (const p of pts) if (HEAD_Y + p[1] > H.ZIP_GRIP.hand - H.ZIP_GRIP.y + H.ZIP_GRIP.bend) widest = Math.max(widest, Math.hypot(p[0], p[2]));
}
ok(tallest.y > 2.4 && tallest.y <= H.TALLEST, `最高的是${tallest.name}：${tallest.y.toFixed(2)} 公尺（TALLEST ${H.TALLEST}）`);
for (const [k, room] of Object.entries(H.ROOMS)) ok(room > H.TALLEST, `${k} 頭上有 ${room.toFixed(2)} 公尺`);
ok(widest < H.ZIP_GRIP.wide - 0.02, `最寬的帽簷 ${widest.toFixed(2)}，碰不到溜索吊環的帶子 ${H.ZIP_GRIP.wide}`);
ok(widest < H.SWING_ROPE - 0.02, `也碰不到盪鞦韆的繩子 ${H.SWING_ROPE}`);

// ---- 溜索：腳剛好在平台上、手抓得到吊環 ----
ok(Math.abs(H.ZIP_ANCHOR - H.zipHang(1) - H.ZIP_DECK) < 0.02, '抓著吊環時腳剛好在平台上');
const reach = Math.hypot(H.ZIP_GRIP.side - 0.215, H.ZIP_GRIP.hand - 1.3);
ok(Math.abs(reach - 0.43) < 0.05, `手臂伸直 0.43 公尺，吊環離肩膀 ${reach.toFixed(2)} 公尺`);
ok(H.ZIP_GRIP.side > 0.36, '吊環在頭（半徑約 0.31）的外側');

console.log(`headroom: ${n} 項通過（最高 ${tallest.name} ${tallest.y.toFixed(2)} 公尺、最寬帽簷 ${widest.toFixed(2)} 公尺）`);
