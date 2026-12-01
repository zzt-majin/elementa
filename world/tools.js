// world/tools.js
// 斧頭、鏟子、魔杖（2026-11-29）：3D 的樣子、拿在小公主右手上、砍一下／撿一下的揮動。自己畫的，不用素材。
// 什麼時候拿、砍哪一棵由 world/main.js 和 world/harvest.js 決定。
import * as THREE from 'three';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true, ...extra });
function part(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** 斧頭：木頭把手（沿 +y），頂端一片鐵斧頭往 +x 張開 */
export function makeAxe(c = {}, size = 1) {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.03, 0.035, 0.75, 6), std(c.handle || '#b07744'), 0, 0.27, 0));
  g.add(part(new THREE.BoxGeometry(0.22, 0.17, 0.045), std(c.head || '#9aa6b2', { metalness: 0.5, roughness: 0.35 }), 0.1, 0.56, 0));
  g.add(part(new THREE.BoxGeometry(0.04, 0.2, 0.05), std(c.edge || '#e6ecf2', { metalness: 0.6, roughness: 0.25 }), 0.22, 0.56, 0));
  g.add(part(new THREE.BoxGeometry(0.07, 0.1, 0.06), std(c.dark || '#6c7885'), -0.02, 0.56, 0));
  g.scale.setScalar(size);
  g.name = 'axe';
  return g;
}

/** 鏟子：木頭把手、下面 T 字握把，頂端一片尖尖的鐵鏟 */
export function makeShovel(c = {}, size = 1) {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.028, 0.03, 0.78, 6), std(c.handle || '#b07744'), 0, 0.25, 0));
  const grip = part(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), std(c.handle || '#b07744'), 0, -0.15, 0);
  grip.rotation.z = Math.PI / 2;
  g.add(grip);
  g.add(part(new THREE.CylinderGeometry(0.045, 0.04, 0.08, 6), std(c.dark || '#6c7885'), 0, 0.66, 0));
  g.add(part(new THREE.BoxGeometry(0.2, 0.22, 0.03), std(c.head || '#9aa6b2', { metalness: 0.5, roughness: 0.35 }), 0, 0.8, 0));
  const tip = part(new THREE.ConeGeometry(0.1, 0.12, 4), std(c.head || '#9aa6b2', { metalness: 0.5, roughness: 0.35 }), 0, 0.97, 0);
  tip.rotation.y = Math.PI / 4;
  tip.scale.set(1, 1, 0.22);
  g.add(tip);
  g.add(part(new THREE.BoxGeometry(0.05, 0.18, 0.035), std(c.edge || '#e6ecf2', { metalness: 0.6, roughness: 0.25 }), -0.05, 0.8, 0.002));
  g.scale.setScalar(size);
  g.name = 'shovel';
  return g;
}

/** 魔杖：奶油色的杖、金色握把，頂端一顆粉紅星星和小亮點 */
export function makeWand(c = {}, size = 1) {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.02, 0.025, 0.55, 6), std(c.stick || '#f5e6b8'), 0, 0.22, 0));
  g.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6), std(c.grip || '#c99a3a', { metalness: 0.4 }), 0, 0.02, 0));
  const star = part(new THREE.OctahedronGeometry(0.11, 0), std(c.star || '#ff8fb1', { emissive: c.star || '#ff8fb1', emissiveIntensity: 0.35 }), 0, 0.56, 0);
  star.scale.set(1, 1, 0.35);
  star.name = 'star';
  g.add(star);
  for (const [x, y] of [[0.12, 0.66], [-0.1, 0.5], [0.06, 0.42]]) {
    g.add(part(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: c.spark || '#ffd166' }), x, y, 0.02));
  }
  g.scale.setScalar(size);
  g.name = 'wand';
  return g;
}

const MAKERS = { axe: makeAxe, shovel: makeShovel, wand: makeWand };
export const TOOL_CODES = Object.keys(MAKERS);

/**
 * 拿在手上：hand 是小公主的右手（three.js 物件，手臂往下長），items 是 config/toys.json 的 items。
 * 回傳 { setHeld(code 或 ''), held, swing(秒) 揮一下, swinging, update(dt, t) }
 */
export function createHandTools({ hand, items = [] }) {
  const models = new Map();
  let held = '';
  let swingT = 0;
  let swingDur = 0.45;
  const modelOf = (code) => {
    if (!models.has(code)) {
      const it = items.find((x) => x.code === code);
      const m = MAKERS[code](it?.colors || {}, 0.85);
      m.traverse((o) => { o.raycast = () => {}; });
      const holder = new THREE.Group();
      holder.add(m);
      models.set(code, holder);
    }
    return models.get(code);
  };
  function place() {
    for (const h of models.values()) h.parent?.remove(h);
    if (!held) return;
    const h = modelOf(held);
    hand.add(h);
    if (hand.name === 'handR') h.position.set(0, -0.02, 0.03);
    else h.position.set(0, -0.4, 0.04);
    h.rotation.set(Math.PI / 2 - 0.5, 0, 0); // 往前、稍微往上
  }
  return {
    setHeld(code) {
      const c = MAKERS[code] ? code : '';
      if (c === held) return;
      held = c;
      swingT = 0;
      place();
    },
    get held() { return held; },
    get swinging() { return swingT > 0; },
    /** 揮一下（砍樹、鏟石頭） */
    swing(seconds = 0.45) {
      if (!held) return false;
      swingDur = seconds;
      swingT = seconds;
      return true;
    },
    update(dt, t = 0) {
      if (!held) return;
      const h = modelOf(held);
      if (swingT > 0) {
        swingT = Math.max(0, swingT - dt);
        const k = 1 - swingT / swingDur;
        // 先舉起來（往後），再用力往前下
        const a = k < 0.45 ? -1.1 * (k / 0.45) : -1.1 + 2.0 * ((k - 0.45) / 0.55);
        h.rotation.x = Math.PI / 2 - 0.5 + a * (k < 0.9 ? 1 : (1 - k) * 10);
      } else {
        h.rotation.x = Math.PI / 2 - 0.5;
      }
      if (held === 'wand') { const st = h.getObjectByName?.('star'); if (st) st.rotation.y = t * 2; }
    },
  };
}
