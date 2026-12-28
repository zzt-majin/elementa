// world/guardians.js
// 十二生肖守護神在遊樂園的畫面（2026-12-28 家長要的）：散步、坐雲飛一圈、走近時揮手叫一聲，腳邊跳出名字的小牌子。
// 走去哪裡、什麼時候飛、什麼時候打招呼都在 engine/guardians.js；模型在 world/zodiac3d.js；數字在 config/gameworld.json 的 guardians。
import * as THREE from 'three';
import { createGuardians } from '../engine/guardians.js';
import { resolve } from '../avatar/walk.js';
import { makeGuardian } from './zodiac3d.js';

const STEP = 8.5; // 走 1 公尺，腳擺幾弧度
/** 名字的小牌子：上面叫聲、下面名字，兩行都大大的 */
function signTexture({ name, call = '' }) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 220;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(255, 250, 253, 0.96)';
  c.strokeStyle = '#f5c443';
  c.lineWidth = 10;
  c.beginPath();
  c.roundRect(8, 8, 496, 204, 60);
  c.fill();
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '700 78px "LXGW WenKai TC", "Noto Sans TC", sans-serif';
  c.fillStyle = '#d3487c';
  c.fillText(call, 256, 74, 460);
  c.fillStyle = '#5a2d4c';
  c.font = '700 66px "LXGW WenKai TC", "Noto Sans TC", sans-serif';
  c.fillText(name, 256, 156, 460);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const noTouch = (o) => { o.raycast = () => {}; }; // 點到牠＝點到地上：小公主會走過去

/** h：{ parent, area, rules, text(id) → { name, call }, sfx(kind, { level }), camera } */
export function createGuardianView(h) {
  const R = h.rules;
  const group = new THREE.Group();
  group.name = 'guardians';
  h.parent.add(group);
  const G = createGuardians({ rules: R, area: h.area, resolve });
  const views = new Map();
  const queue = [...G.list]; // 一格做一隻，進遊戲世界時才不會卡一下

  // 影子：一片圓圓的，12 隻一次畫完
  const shade = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#5a6b86', transparent: true, opacity: 0.24, depthWrite: false }), Math.max(1, G.list.length));
  shade.frustumCulled = false;
  noTouch(shade);
  group.add(shade);
  const m4 = new THREE.Matrix4();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const v = new THREE.Vector3();
  const size = new THREE.Vector3();

  // 名字的小牌子：放在腳邊（放頭上會被上面的按鈕列擋住），一次只會有一塊
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, depthWrite: false, depthTest: false, transparent: true }));
  sign.renderOrder = 9;
  sign.visible = false;
  noTouch(sign);
  group.add(sign);
  const signs = new Map();
  let talking = null;
  function talk(o) {
    const T = h.text(o.id) || {};
    if (T.name) {
      if (!signs.has(o.id)) signs.set(o.id, signTexture(T));
      sign.material.map = signs.get(o.id);
      sign.material.needsUpdate = true;
      talking = o;
    }
    h.sfx(o.id === 'sheep' ? 'baa' : 'zodiac-' + o.id, { level: R.greet.level });
  }

  function build(o) {
    const m = makeGuardian(o.id);
    if (!m) return;
    m.group.scale.setScalar(R.scale);
    m.group.traverse(noTouch);
    m.pose = 'stand';
    m.stride = 0; // 腳擺多大：停下來慢慢收回
    m.last = o.phase;
    group.add(m.group);
    views.set(o.id, m);
  }

  function draw(o, m, dt, t, i) {
    const air = o.mode === 'rise' || o.mode === 'fly' || o.mode === 'land';
    const pose = air ? 'sit' : 'stand';
    if (pose !== m.pose) { m.pose = pose; m.setPose(pose); }
    const beat = t * 1.7 + i * 1.9;
    const moving = o.phase !== m.last;
    m.last = o.phase;
    m.stride += ((moving ? 1 : 0) - m.stride) * Math.min(1, dt * 8);
    const swing = Math.sin(o.phase * STEP);
    m.legs.forEach((l, k) => { l.rotation.x = (k ? -1 : 1) * swing * 0.6 * m.stride; });
    const hop = o.mode === 'greet' && o.t < 1.2 ? Math.abs(Math.sin(o.t * Math.PI / 0.6)) * 0.16 : 0;
    const lift = air ? 0.32 * R.scale * Math.min(1, (o.mode === 'land' ? R.fly.rise - o.t : o.mode === 'rise' ? o.t : 1) / 0.4) : 0;
    m.group.position.set(o.x, o.y + 0.045 + lift + hop + (o.mode === 'fly' ? Math.sin(beat) * 0.12 : Math.abs(swing) * 0.035 * m.stride), o.z);
    const wiggle = m.legs.length ? 0 : swing * 0.28 * m.stride; // 小蛇沒有腳：扭著走
    m.group.rotation.set(0, o.heading + wiggle, m.legs.length ? swing * 0.05 * m.stride : 0);
    if (m.nod) m.nod.rotation.set(Math.sin(beat) * 0.05, o.mode === 'rest' ? Math.sin(beat * 0.6) * 0.4 : 0, o.mode === 'greet' ? Math.sin(o.t * 4) * 0.12 : Math.sin(beat * 0.8) * 0.05);
    const flap = air ? 7.5 : o.mode === 'greet' ? 9 : 2.4;
    m.flap = (m.flap || i) + dt * flap;
    for (const w of m.wings) w.rotation.y = Math.sign(w.scale.x) * (0.35 + Math.sin(m.flap) * (air ? 0.42 : 0.22));
    const W = m.wave;
    if (W) {
      const waving = o.mode === 'greet' || (o.mode === 'fly' && Math.sin(t * 0.7 + i) > 0.55); // 飛的時候也會偶爾揮手
      m.up = (m.up || 0) + ((waving ? 1 : 0) - (m.up || 0)) * Math.min(1, dt * 7);
      const [sx, sz] = W.userData.stand ? W.userData[pose] : [0, 0];
      const [ux, uz] = W.userData.sit || [0, 0];
      const up = waving ? Math.sin(t * 11) * 0.34 : 0;
      W.rotation.x = sx + (ux - sx) * m.up + (W.userData.stand ? swing * 0.4 * m.stride : 0);
      W.rotation.z = sz + (uz - sz) * m.up + up * m.up;
    }
    if (m.armR) m.armR.rotation.x = m.armR.userData[pose][0] - swing * 0.4 * m.stride;
    // 剛好飛到鏡頭前面會擋住整個畫面：先藏起來
    m.group.visible = !air || h.camera.position.distanceTo(m.group.position) > 2.4;
    return air;
  }

  return {
    group,
    list: G.list,
    /** player：小公主站的地方（在坐設施、看地圖時給 null） */
    update(dt, t, player) {
      if (queue.length) build(queue.shift());
      for (const id of G.step(dt, { player, free: !!player })) {
        const o = G.list.find((x) => x.id === id);
        if (views.has(id)) talk(o);
      }
      G.list.forEach((o, i) => {
        const m = views.get(o.id);
        if (m) draw(o, m, dt, t, i);
        const far = Math.max(0, o.y - h.area.top);
        const on = m && Math.hypot(o.x, o.z) < h.area.grounds[0].r; // 飛到平台外面沒有影子
        const s = on ? R.scale * 0.62 * Math.max(0.55, 1 - far * 0.06) : 0;
        shade.setMatrixAt(i, m4.compose(v.set(o.x, h.area.top + 0.052, o.z), flat, size.set(s, s, s)));
      });
      shade.instanceMatrix.needsUpdate = true;
      sign.visible = !!talking && talking.mode === 'greet';
      if (sign.visible) {
        const k = Math.min(1, talking.t / 0.2, (R.greet.time - talking.t) / 0.25);
        const p = views.get(talking.id).group.position;
        const c = h.camera.position;
        const d = Math.hypot(c.x - p.x, c.z - p.z) || 1;
        sign.position.set(p.x + (c.x - p.x) / d * 0.75, h.area.top + 0.1, p.z + (c.z - p.z) / d * 0.75);
        sign.scale.set(1.86 * k, 0.8 * k, 1);
      } else talking = null;
    },
  };
}
