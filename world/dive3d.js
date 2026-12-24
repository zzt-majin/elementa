// world/dive3d.js
// 潛水衣的 3D（2026-12-17，原創）：蛙鏡、潛水衣（身體、袖子、褲管）、氧氣筒、蛙鞋，穿在小公主身上；
// 水裡冒的泡泡；海上漂的寶箱。顏色在 config/toys.json 的 items（code diving）的 colors：
//   { suit 潛水衣, stripe 條紋和蛙鞋, tank 氧氣筒, goggle 鏡片, strap 鏡帶和背帶 }
// 尺寸照 avatar/princess.js 的身體（頭在 1.66、肩膀 1.30、腳 0.48 以下），穿上時把原本的衣服、裙子、鞋子藏起來。
import * as THREE from 'three';
import { capsuleGeo } from './buildings.js';
import { makeChest, makeGlow } from './toys3d.js';

const HIDE_SLOTS = ['top', 'skirt', 'outfit', 'shoes', 'prop'];

/** 穿在小公主身上的潛水裝備：wear(on) 穿上／脫下 */
export function createDiveGear(model, colors = {}) {
  const c = { suit: '#1e6fd9', stripe: '#ff8fb1', tank: '#ffd166', goggle: '#7fd8ff', strap: '#263238', ...colors };
  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra }));
    return mats.get(key);
  };
  const suitMat = mat(c.suit, { roughness: 0.45 });
  const stripeMat = mat(c.stripe, { roughness: 0.5 });
  const strapMat = mat(c.strap, { roughness: 0.7 });
  const tankMat = mat(c.tank, { roughness: 0.35, metalness: 0.25 });
  const lensMat = mat(c.goggle, { roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 });
  const P = model.parts || {};
  const A = P.anchors || {};
  const pieces = []; // [parent, mesh]
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => {
    if (!parent) return null;
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.name = 'dive-gear';
    o.raycast = () => {};
    pieces.push([parent, o]);
    return o;
  };
  // 身體
  const body = P.body;
  put(body, new THREE.CylinderGeometry(0.19, 0.182, 0.62, 18), suitMat, 0, 1.02, 0);
  const chest = put(body, new THREE.SphereGeometry(0.19, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), suitMat, 0, 1.33, 0);
  if (chest) chest.scale.set(1.12, 0.42, 1);
  put(body, new THREE.CylinderGeometry(0.194, 0.194, 0.06, 18), stripeMat, 0, 1.14, 0);
  const pelvis = put(body, new THREE.SphereGeometry(0.18, 16, 10), suitMat, 0, 0.74, 0);
  if (pelvis) pelvis.scale.set(1.02, 0.64, 0.95);
  for (const s of [-1, 1]) put(body, new THREE.CylinderGeometry(0.072, 0.066, 0.28, 14), suitMat, s * 0.105, 0.61, 0);
  // 袖子、褲管
  for (const tag of ['L', 'R']) {
    put(P['arm' + tag], capsuleGeo(0.05, 0.14, 6, 12), suitMat, 0, -0.11, 0);
    put(P['elbow' + tag], capsuleGeo(0.044, 0.11, 6, 12), suitMat, 0, -0.09, 0);
    put(P['leg' + tag], capsuleGeo(0.068, 0.12, 6, 12), suitMat, 0, -0.10, 0);
    put(P['knee' + tag], capsuleGeo(0.06, 0.12, 6, 12), suitMat, 0, -0.10, 0);
    // 蛙鞋：腳底往前伸的扁扁一片
    const fin = put(A['foot' + tag], new THREE.BoxGeometry(0.13, 0.03, 0.34), stripeMat, 0, -0.01, 0.1);
    if (fin) fin.scale.set(1, 1, 1);
    put(A['foot' + tag], new THREE.SphereGeometry(0.06, 12, 8), suitMat, 0, 0.01, 0);
  }
  // 氧氣筒（背上）＋兩條背帶
  const back = A.back;
  put(back, new THREE.CylinderGeometry(0.085, 0.085, 0.42, 16), tankMat, 0, -0.02, -0.07);
  put(back, new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), tankMat, 0, 0.19, -0.07);
  put(back, new THREE.CylinderGeometry(0.02, 0.02, 0.08, 8), strapMat, 0, 0.28, -0.07);
  put(back, new THREE.BoxGeometry(0.06, 0.04, 0.04), strapMat, 0.03, 0.31, -0.07);
  for (const s of [-1, 1]) {
    const band = put(body, new THREE.TorusGeometry(0.2, 0.014, 6, 20, Math.PI), strapMat, s * 0.1, 1.12, 0);
    if (band) { band.rotation.y = Math.PI / 2; band.rotation.z = Math.PI / 2; }
  }
  // 蛙鏡
  const head = P.head;
  for (const s of [-1, 1]) {
    const rim = put(head, new THREE.TorusGeometry(0.068, 0.018, 8, 20), strapMat, s * 0.1, 0.03, 0.285);
    if (rim) rim.rotation.y = s * 0.22;
    const lens = put(head, new THREE.CircleGeometry(0.066, 20), lensMat, s * 0.1, 0.03, 0.292);
    if (lens) lens.rotation.y = s * 0.22;
  }
  put(head, new THREE.BoxGeometry(0.05, 0.02, 0.02), strapMat, 0, 0.03, 0.3);
  const strap = put(head, new THREE.TorusGeometry(0.3, 0.016, 6, 32), strapMat, 0, 0.03, 0);
  if (strap) strap.rotation.x = Math.PI / 2;

  let on = false;
  const slots = model.slots;
  function hideClothes(hidden) {
    if (!slots) return;
    for (const id of HIDE_SLOTS) {
      if (slots.hasSlot && !slots.hasSlot(id)) continue;
      for (const o of slots.objectsOf?.(id) || []) o.visible = !hidden;
    }
    for (const o of slots.objectsOf?.('headwear') || []) if (o.name === 'costume-hat') o.visible = !hidden; // 特殊服裝的帽子會撞到蛙鏡
  }
  return {
    get on() { return on; },
    wear(want) {
      want = !!want;
      if (want === on) return;
      on = want;
      for (const [parent, o] of pieces) { if (on) parent.add(o); else parent.remove(o); }
      hideClothes(on);
    },
    /** 換造型時衣服會重新掛上去：每一格再藏一次 */
    keep() { if (on) hideClothes(true); },
    /** 換顏色（造型室，2026-12-17）：{ suit, stripe, tank, goggle }，鏡帶不換 */
    paint(colors = {}) {
      const set = (m, v) => { if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) m.color.set(v); };
      set(suitMat, colors.suit);
      set(stripeMat, colors.stripe);
      set(tankMat, colors.tank);
      set(lensMat, colors.goggle);
    },
  };
}

/** 水裡的泡泡：spawn(x, y, z) 冒一顆，update(dt) 往上飄、到海面破掉 */
export function createBubbles(scene, max = 40) {
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const m = new THREE.MeshStandardMaterial({ color: '#e8fbff', roughness: 0.1, transparent: true, opacity: 0.6, depthWrite: false });
  const list = [];
  for (let i = 0; i < max; i++) {
    const o = new THREE.Mesh(geo, m);
    o.visible = false;
    o.raycast = () => {};
    o.userData.life = 0;
    scene.add(o);
    list.push(o);
  }
  let next = 0;
  return {
    spawn(x, y, z, size = 0.05) {
      const o = list[next];
      next = (next + 1) % list.length;
      o.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.25);
      o.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      o.userData.life = 1;
      o.userData.vy = 0.6 + Math.random() * 0.5;
      o.visible = true;
    },
    update(dt, t) {
      for (const o of list) {
        if (!o.visible) continue;
        o.position.y += o.userData.vy * dt;
        o.position.x += Math.sin(t * 6 + o.id) * 0.004;
        if (o.position.y >= 0.12) { o.userData.life -= dt * 4; o.scale.multiplyScalar(1 + dt * 2); }
        if (o.userData.life <= 0) o.visible = false;
      }
    },
    clear() { for (const o of list) o.visible = false; },
    count: () => list.filter((o) => o.visible).length,
  };
}

/** 海上漂的寶箱：{ group, x, z, open() 打開（之後沉下去）, update(dt, t) 回傳 false 表示可以拿掉 } */
export function makeSeaChest(x, z) {
  const chest = makeChest();
  const group = new THREE.Group();
  group.name = 'dive-chest';
  chest.group.scale.setScalar(0.85);
  group.add(chest.group);
  const glow = makeGlow('rgba(255,232,120,0.85)', 2.6);
  glow.position.y = 0.5;
  group.add(glow);
  // 海面上一圈白色水波
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }));
  ring.position.y = 0.32;
  ring.raycast = () => {};
  group.add(ring);
  group.position.set(x, -1.2, z);
  group.rotation.y = Math.random() * Math.PI * 2;
  let t0 = 0;
  let opened = -1;
  return {
    group, x, z,
    get opened() { return opened >= 0; },
    open() { if (opened < 0) opened = 0; },
    update(dt, t) {
      t0 += dt;
      glow.material.opacity = opened >= 0 ? Math.max(0, 0.9 - opened) : 0.55 + Math.sin(t * 3) * 0.25;
      ring.scale.setScalar(1 + Math.sin(t * 2) * 0.08);
      if (opened < 0) {
        const up = Math.min(1, t0 / 1.2); // 剛浮出來：從水裡冒上來
        group.position.y = -1.2 + up * 1.0 + Math.sin(t * 1.8 + x) * 0.08;
        group.rotation.z = Math.sin(t * 1.3 + z) * 0.05;
        chest.animate?.(dt, t);
        return true;
      }
      opened += dt;
      chest.setOpen(Math.min(1, opened * 2.5));
      chest.animate?.(dt, t);
      if (opened > 0.9) group.position.y -= dt * 1.4; // 打開以後沉下去
      return opened < 2.2;
    },
  };
}
