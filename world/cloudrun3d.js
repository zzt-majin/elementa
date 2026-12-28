// world/cloudrun3d.js
// 雲端快跑的 3D 模型（2026-12-28 家長看過示意圖）：障礙物、星星、道具、雲、彩虹、終點門、遊樂園的起點亭。全部自己拼的。
// 怎麼跑在 engine/cloudrun.js，整個場景在 games/cloud-run/scene.js。每樣東西腳底在 y=0，小公主往 -z 跑。
import * as THREE from 'three';
import { smoothMat, textTexture } from './buildings.js';
import { mergeStatic } from './merge.js';

const GOLD = '#ffd34d';
const mesh = (geo, color, x = 0, y = 0, z = 0, opt = { roughness: 0.7 }) => {
  const o = new THREE.Mesh(geo, smoothMat(color, opt));
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
};
const box = (w, h, d, c, ...p) => mesh(new THREE.BoxGeometry(w, h, d), c, ...p);
const cyl = (a, b, h, c, ...p) => mesh(new THREE.CylinderGeometry(a, b, h, 14), c, ...p);
const ball = (r, c, ...p) => mesh(new THREE.SphereGeometry(r, 14, 10), c, ...p);
const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };

/** 書堆：跳過去 */
function makeBooks() {
  const g = new THREE.Group();
  ['#e4576b', '#3f8fd2', '#f4b53a'].forEach((c, i) => {
    const b = group(box(1.42, 0.035, 0.9, c, 0, 0.1, 0), box(1.42, 0.035, 0.9, c, 0, -0.1, 0), box(0.04, 0.23, 0.9, c, -0.7, 0, 0), box(1.34, 0.17, 0.82, '#fffaf0', 0.02, 0, 0), box(0.05, 0.24, 0.16, '#ffffff', -0.71, 0, 0.22));
    b.position.set(i * 0.03 - 0.03, 0.12 + i * 0.235, 0);
    b.rotation.y = [0.04, -0.08, 0.06][i];
    g.add(b);
  });
  return g;
}
/** 彩帶門：坐雲從下面滑過去 */
function makeGate() {
  const g = new THREE.Group();
  const w = 1.7;
  for (const s of [-1, 1]) g.add(cyl(0.08, 0.1, 2.85, '#fff6e8', s * (w / 2 - 0.1), 1.42, 0), ball(0.17, GOLD, s * (w / 2 - 0.1), 2.92, 0));
  g.add(box(w - 0.2, 0.34, 0.16, '#7b5cd0', 0, 2.55, 0));
  for (let i = 0; i < 9; i++) g.add(box(0.15, 0.72, 0.05, ['#ff7fa8', '#ffd45e', '#69cfe0', '#ffffff'][i % 4], -w / 2 + 0.2 + i * (w - 0.4) / 8, 2.08 - 0.05 * (i % 2), 0));
  return g;
}
/** 大鉛筆：太高了，要換邊 */
function makePencils() {
  const g = new THREE.Group();
  const hex = (a, b, h, c, x, y) => { const o = mesh(new THREE.CylinderGeometry(a, b, h, 6), c, x, y, 0, { roughness: 0.6, flatShading: true }); g.add(o); };
  for (const [c, x, h] of [['#ffca3a', -0.42, 2.3], ['#4fb286', 0.08, 2.75], ['#ee6c8a', 0.52, 2.1]]) {
    hex(0.25, 0.25, h, c, x, h / 2);
    hex(0.07, 0.25, 0.42, '#ffe2bd', x, h + 0.21);
    hex(0.005, 0.075, 0.14, '#3c3040', x, h + 0.47);
  }
  return g;
}
const MAKE = { book: makeBooks, gate: makeGate, pencil: makePencils };
export const makeObstacle = (kind) => mergeStatic(MAKE[kind]());

export function starGeometry(r = 0.32, depth = 0.1) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5;
    const q = i % 2 ? r * 0.52 : r;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 1 });
  g.center();
  return g;
}
export const starMaterial = () => smoothMat('#ffc928', { roughness: 0.32, emissive: '#ff9d00', emissiveIntensity: 0.3 });

export function makeBubble(r = 0.62, opacity = 0.34, gloss = true) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: '#bfeeff', emissive: '#7fd4f5', emissiveIntensity: 0.25, transparent: true, opacity, roughness: 0.08, depthWrite: false }));
  o.name = 'bubble';
  if (!gloss) return o;
  const shine = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
  shine.position.set(-r * 0.42, r * 0.5, r * 0.62);
  o.add(shine);
  return o;
}
export function makeMagnet() {
  const g = group(mesh(new THREE.TorusGeometry(0.34, 0.13, 10, 20, Math.PI), '#e9435e'));
  for (const s of [-1, 1]) g.add(cyl(0.13, 0.13, 0.26, '#e9435e', s * 0.34, -0.13, 0), cyl(0.132, 0.132, 0.17, '#ffffff', s * 0.34, -0.34, 0));
  return mergeStatic(g);
}
/** 一朵雲的形狀（合成一個，很多朵可以一次畫完） */
export function cloudGeometry() {
  const g = new THREE.Group();
  for (const [x, y, z, r] of [[0, 0, 0, 1], [-1, -0.15, 0.1, 0.72], [1, -0.12, 0, 0.76], [-0.45, 0.35, -0.1, 0.7], [0.5, 0.3, 0.1, 0.66], [1.7, -0.3, 0, 0.42], [-1.65, -0.3, 0, 0.45]]) {
    const b = mesh(new THREE.SphereGeometry(r, 12, 8), '#ffffff', x, y, z);
    b.scale.y = 0.7;
    g.add(b);
  }
  mergeStatic(g);
  return g.children[0].geometry;
}
export const cloudMaterial = () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.12 });
function cloud(x, y, z, s) {
  const o = new THREE.Mesh(cloudGeometry(), cloudMaterial());
  o.position.set(x, y, z);
  o.scale.setScalar(s);
  return o;
}
const RAINBOW = ['#f2657a', '#ff9d4d', '#ffd84f', '#62c98a', '#54aef0', '#9c78dd'];
export function makeRainbow(r = 4.6, gap = 0.27, tube = 0.15) {
  const g = new THREE.Group();
  RAINBOW.forEach((c, i) => g.add(mesh(new THREE.TorusGeometry(r - i * gap, tube, 7, 36, Math.PI), c, 0, 0, 0, { roughness: 0.6, emissive: c, emissiveIntensity: 0.15 })));
  for (const o of g.children) o.castShadow = false;
  return g;
}
function plate(text, w, h, size) {
  const px = 600;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ toneMapped: false, map: textTexture(text, { fg: '#7a2950', bg: '#fff7ea', w: px, h: Math.round(px * h / w), size }) }));
}
/** 終點門：彩虹、雲、牌子；門前 4 公尺是黑白格線（線才是終點） */
export function makeFinish(text) {
  const g = makeRainbow(4.3);
  for (const s of [-1, 1]) g.add(cloud(s * 3.7, 0.1, 0.1, 0.75));
  g.add(box(3, 0.8, 0.14, '#f58fb2', 0, 3.05, 0.4));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) g.add(box(0.45, 0.02, 0.45, (i + j) % 2 ? '#ffffff' : '#6b4a80', -2.55 + 0.225 + i * 0.425, 0.02, 4 + j * 0.45));
  mergeStatic(g);
  const t = plate(text, 2.8, 0.64, 100);
  t.position.set(0, 3.05, 0.48);
  g.add(t);
  return g;
}
/** 遊樂園的起點亭（2026-12-28 換掉左邊的「？」攤位，佔的地方差不多大） */
export function makeRunBooth(tag, text) {
  const g = new THREE.Group();
  g.add(cyl(1.5, 1.6, 0.22, '#fff7ee', 0, 0.11, 0), cyl(1.25, 1.25, 0.06, '#ffdfea', 0, 0.25, 0));
  for (const s of [-1, 1]) g.add(cyl(0.1, 0.12, 2.6, '#ffffff', s * 1.15, 1.5, -0.1), cloud(s * 1.15, 2.85, 0, 0.33));
  ['#f2657a', '#ffd84f', '#62c98a', '#54aef0'].forEach((c, i) => g.add(mesh(new THREE.TorusGeometry(1.15 - i * 0.13, 0.068, 7, 28, Math.PI), c, 0, 2.75, -0.1)));
  g.add(box(2.5, 0.62, 0.12, '#f58fb2', 0, 2.45, 0.12));
  for (let i = 0; i < 5; i++) g.add(box(1.5 - i * 0.13, 0.12, 0.42, i % 2 ? '#ffdfea' : '#fff8f2', 0, 0.32 + i * 0.24, -0.1 - i * 0.24)); // 往天上去的小階梯
  g.add(cloud(0, 1.55, -1.05, 0.42));
  const star = starGeometry();
  for (const [x, y, z] of [[-0.55, 1, 0.1], [0, 1.35, -0.2], [0.55, 1, 0.1]]) { const o = new THREE.Mesh(star, starMaterial()); o.position.set(x, y, z); g.add(o); }
  mergeStatic(g);
  const t = plate(text, 2.34, 0.5, 92);
  t.position.set(0, 2.45, 0.19);
  g.add(t);
  g.traverse((o) => { o.userData.gwAction = tag; });
  return g;
}
