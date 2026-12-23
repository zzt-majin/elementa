// world/merge.js
// 合併不會動的小零件（2026-12-22 家長 ok：讓畫面變順）。形狀怎麼算在 engine/bake.js。
//   mergeStatic(root)   一棟建築、一棵樹、一座橋：幾十個零件合成幾個，看起來一樣。
//   instanceStatic(root) 幾百個一樣的小東西（小花、草叢、石板、貝殼、卵石）：同一種一次畫完。
//   cloneShared(root)   複製一份，形狀和材質共用（30 棵樹只佔一棵的記憶體）。
// 會動的零件要取名字（obj.name，例如 'flag'、'seat'、'handle'）：有名字的不會被合併進別人，裡面自己合併。
// 透明的、有特別畫圖順序的也不合併。假的 three.js（檢查工具）沒有真的頂點，直接原樣還回去。
import * as THREE from 'three';
import { bakeParts, finishOf } from '../engine/bake.js';

const off = () => {}; // 點不到
const real = typeof THREE.BufferGeometry === 'function' && typeof THREE.BufferAttribute === 'function' && typeof THREE.Matrix4 === 'function';
const NO_MAPS = ['alphaMap', 'normalMap', 'bumpMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'envMap', 'lightMap', 'displacementMap'];

function usable(o) {
  const m = o.material;
  const g = o.geometry;
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || o.renderOrder || Array.isArray(m)) return false;
  if (!m?.isMeshStandardMaterial && !m?.isMeshBasicMaterial) return false;
  if (m.transparent || m.vertexColors || m.isMeshPhysicalMaterial || NO_MAPS.some((k) => m[k])) return false;
  const p = g?.attributes?.position;
  return !!(p?.array && g.attributes.normal?.array && !p.isInterleavedBufferAttribute);
}
const noTouch = (o) => Object.prototype.hasOwnProperty.call(o, 'raycast');
/** 哪些零件可以用同一個材質 */
function groupKey(o, exact) {
  const m = o.material;
  const glow = m.emissive && m.emissiveIntensity ? m.emissive.getHexString() : '';
  return [m.type, exact ? m.roughness + '/' + m.metalness : finishOf(m.roughness, m.metalness), m.side, !!m.flatShading, m.fog, m.map?.uuid || '',
    glow === '000000' ? '' : glow + (glow ? m.emissiveIntensity : ''), o.castShadow, o.receiveShadow, noTouch(o)].join('|');
}
/** 顏色改寫在頂點（或每一個）上，材質本身變白色 */
function whiteMat(list, vertexColors) {
  const m = list[0].material.clone();
  m.color.set('#ffffff');
  m.vertexColors = vertexColors;
  if (m.isMeshStandardMaterial) {
    let sum = 0; let r = 0; let k = 0;
    for (const o of list) { const n = o.geometry.attributes.position.count; sum += n; r += o.material.roughness * n; k += o.material.metalness * n; }
    m.roughness = r / sum;
    m.metalness = k / sum;
  }
  m.userData = { ...m.userData, own: true };
  return m;
}
function dress(mesh, sample) {
  mesh.castShadow = sample.castShadow;
  mesh.receiveShadow = sample.receiveShadow;
  if (noTouch(sample)) mesh.raycast = off;
  return mesh;
}
/** 從 root 往下找可以合併的零件（位置都換算成 root 的座標），收走原本的；有名字的那一塊自己合併 */
function gather(root, buckets, exact, onNamed) {
  const walk = (node, matrix) => {
    for (const c of [...node.children]) {
      if (!c.visible) continue;
      if (c.name) { onNamed?.(c); continue; }
      c.updateMatrix();
      const m = new THREE.Matrix4().multiplyMatrices(matrix, c.matrix);
      walk(c, m);
      if (c.children.length) continue;
      if (usable(c)) {
        const key = groupKey(c, exact) + (exact ? '|' + c.geometry.uuid : '');
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push({ o: c, m });
        node.remove(c);
      } else if (c.type === 'Group') node.remove(c); // 零件都收走了，空的群組不留
    }
  };
  walk(root, new THREE.Matrix4());
}

/** 把 root 裡不會動的零件合成幾個（root 自己的位置不變）。回傳 root */
export function mergeStatic(root) {
  if (!real) return root;
  const buckets = new Map();
  gather(root, buckets, false, (named) => { if (named.children.length) mergeStatic(named); });
  for (const list of buckets.values()) {
    if (list.length === 1) { // 只有一個：放回去就好
      const { o, m } = list[0];
      m.decompose(o.position, o.quaternion, o.scale);
      root.add(o);
      continue;
    }
    const uv = !!list[0].o.material.map;
    const b = bakeParts(list.map(({ o, m }) => {
      const a = o.geometry.attributes;
      const c = o.material.color;
      return { position: a.position.array, normal: a.normal.array, uv: a.uv?.array, index: o.geometry.index?.array, matrix: m.elements, color: [c.r, c.g, c.b] };
    }), { uv });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(b.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(b.normal, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(b.color, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
    geo.setIndex(new THREE.BufferAttribute(b.index, 1));
    root.add(dress(new THREE.Mesh(geo, whiteMat(list.map((x) => x.o), true)), list[0].o));
  }
  return root;
}

/** 把 root 裡同一種形狀的小東西變成「一次畫完」（每一個可以不同顏色、位置、大小）。回傳 root */
export function instanceStatic(root) {
  if (!real || typeof THREE.InstancedMesh !== 'function') return root;
  const buckets = new Map();
  gather(root, buckets, true);
  for (const list of buckets.values()) {
    const s = list[0].o;
    const im = new THREE.InstancedMesh(s.geometry, whiteMat(list.map((x) => x.o), false), list.length);
    list.forEach(({ o, m }, i) => { im.setMatrixAt(i, m); im.setColorAt(i, o.material.color); });
    im.castShadow = s.castShadow;
    im.receiveShadow = s.receiveShadow;
    if (noTouch(s)) im.raycast = off;
    root.add(im);
  }
  return root;
}

/** 複製一份：形狀和材質共用；「點不到」的設定也一起帶過去 */
export function cloneShared(src) {
  const copy = src.clone(true);
  const walk = (a, b) => {
    if (noTouch(a)) b.raycast = a.raycast;
    a.children.forEach((c, i) => walk(c, b.children[i]));
  };
  walk(src, copy);
  return copy;
}

const templates = new Map();
/** 同一種（key 一樣）只做一次、合併好，之後都用複製的 */
export function sharedModel(key, make) {
  if (!real) return make();
  if (!templates.has(key)) {
    const t = mergeStatic(make());
    t.traverse((o) => { o.userData.shared = true; });
    templates.set(key, t);
  }
  return cloneShared(templates.get(key));
}

/** 整組要丟掉重蓋之前：把這一組的形狀從顯示卡放掉（sharedModel 做的還會一直用，不動），重蓋很多次記憶體也不會越來越滿 */
export function freeMerged(root) {
  root.traverse((o) => {
    if (o.userData?.shared) return;
    if (o.isMesh) o.geometry?.dispose?.();
    if (o.material?.userData?.own) o.material.dispose();
    if (o.isInstancedMesh) o.dispose?.();
  });
}
