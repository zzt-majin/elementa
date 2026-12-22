// world/harvest.js
// 砍樹、撿粉紅石頭的 3D（2026-11-29）：樹被砍時搖一搖、倒下、留樹樁；石頭被撿走時縮小不見；
// 長回來時樹樁變小樹苗慢慢長大、石頭從地上冒出來；頭上飄「+10 木材」。
// 哪些被砍掉、什麼時候長回來由 engine/harvest.js 算（world/main.js 接起來）；這裡只管看得到的樣子。
import * as THREE from 'three';
import { makeStump, textTexture } from './buildings.js';

/**
 * scene：場景（飄字放這裡）；colors：config/toys.json 的 harvest.colors；growSeconds：小樹苗長大幾秒
 * 回傳 { attach(islandsGroup, cutIds), cut(id), hit(id), fell(id, done), grow(id), float(x, y, z, text),
 *        targets()（全部的樹和石頭，世界座標）, isCut(id), update(dt) }
 */
export function createHarvestView({ scene, colors = {}, growSeconds = 10, label = {} }) {
  let items = new Map(); // id → { id, kind, obj, island（島的 group）, x, z, r, k, stump, anim }
  const cutSet = new Set();
  const floats = [];

  function stumpOf(it) {
    if (!it.stump) {
      it.stump = makeStump(colors, it.k || 1);
      it.stump.position.copy(it.obj.position);
      it.stump.traverse((o) => { o.raycast = () => {}; });
      it.island.add(it.stump);
    }
    return it.stump;
  }
  const size = (it, f) => it.obj.scale.set(it.base.x * f, it.base.y * f, it.base.z * f);
  function show(it, on) {
    it.obj.visible = on;
    size(it, on ? 1 : 0.001);
    it.obj.rotation.x = 0;
    it.obj.rotation.z = 0;
    if (it.kind === 'tree') {
      const s = stumpOf(it);
      s.visible = !on;
    }
  }
  return {
    /** 島重新蓋好（換小孩、蓋好橋）：重新找樹和石頭，砍掉的照樣藏起來 */
    attach(group, cutIds = []) {
      items = new Map();
      cutSet.clear();
      for (const g of group.children) {
        const w = g.userData.walk;
        if (!w) continue;
        for (const [kind, list] of [['tree', w.trees || []], ['stone', w.stones || []]]) {
          for (const o of list) items.set(o.id, { id: o.id, kind, obj: o.obj, island: g, x: o.x + g.position.x, z: o.z + g.position.z, r: o.r, k: o.k, base: { x: o.obj.scale.x, y: o.obj.scale.y, z: o.obj.scale.z }, stump: null, anim: null });
        }
      }
      for (const id of cutIds) if (items.has(id)) { cutSet.add(id); show(items.get(id), false); }
    },
    targets: () => [...items.values()].map((it) => ({ id: it.id, kind: it.kind, island: it.island.userData.island, x: it.x, z: it.z, r: it.r })),
    isCut: (id) => cutSet.has(id),
    has: (id) => items.has(id),
    /** 砍一下：樹搖一搖（石頭抖一下） */
    hit(id) {
      const it = items.get(id);
      if (it && !cutSet.has(id)) it.anim = { kind: 'shake', t: 0 };
    },
    /** 樹倒下（石頭縮小不見），跑完呼叫 done */
    fell(id, done) {
      const it = items.get(id);
      if (!it) { done?.(); return; }
      cutSet.add(id);
      it.anim = { kind: it.kind === 'tree' ? 'fall' : 'pick', t: 0, done };
      if (it.kind === 'tree') stumpOf(it).visible = true;
    },
    /** 直接藏起來（不播動畫） */
    cut(id) {
      const it = items.get(id);
      if (!it) return;
      cutSet.add(id);
      it.anim = null;
      show(it, false);
    },
    /** 長回來：小樹苗慢慢長大、石頭冒出來 */
    grow(id) {
      const it = items.get(id);
      if (!it) return;
      cutSet.delete(id);
      it.obj.visible = true;
      it.obj.rotation.x = 0;
      it.obj.rotation.z = 0;
      it.anim = { kind: 'grow', t: 0 };
      if (it.stump) it.stump.visible = false;
    },
    /** 頭上飄的字（+10 木材），往上飄、慢慢變透明 */
    float(x, y, z, text) {
      const tex = textTexture(text, { fg: label.fg || '#6e4a00', bg: label.bg || 'rgba(255,243,207,0.95)', w: 360, h: 110, size: 60, round: true, border: label.border || '#e0b84a' });
      const mat = new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false, transparent: true });
      const s = new THREE.Sprite(mat);
      s.scale.set(1.6, 0.49, 1);
      s.position.set(x, y, z);
      s.renderOrder = 9;
      s.raycast = () => {};
      scene.add(s);
      floats.push({ s, mat, t: 0, y });
    },
    floating: () => floats.length,
    update(dt) {
      for (const it of items.values()) {
        const a = it.anim;
        if (!a) continue;
        a.t += dt;
        if (a.kind === 'shake') {
          const k = a.t / 0.3;
          it.obj.rotation.z = Math.sin(a.t * 40) * 0.08 * Math.max(0, 1 - k);
          if (k >= 1) { it.obj.rotation.z = 0; it.anim = null; }
        } else if (a.kind === 'fall') {
          const k = Math.min(1, a.t / 0.7);
          it.obj.rotation.x = (k * k) * (Math.PI / 2);
          if (a.t > 1.1) { show(it, false); it.anim = null; a.done?.(); }
        } else if (a.kind === 'pick') {
          const k = Math.min(1, a.t / 0.4);
          size(it, Math.max(0.001, 1 - k));
          it.obj.position.y = 0.9 + k * 0.4;
          if (k >= 1) { show(it, false); it.obj.position.y = 0.9; it.anim = null; a.done?.(); }
        } else if (a.kind === 'grow') {
          const dur = it.kind === 'tree' ? growSeconds : 1;
          const k = Math.min(1, a.t / dur);
          size(it, 0.15 + 0.85 * k);
          if (k >= 1) { size(it, 1); it.anim = null; }
        }
      }
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        f.t += dt;
        f.s.position.y = f.y + f.t * 0.9;
        f.mat.opacity = Math.max(0, 1 - Math.max(0, f.t - 0.8) / 0.7);
        if (f.t > 1.5) { scene.remove(f.s); f.mat.map?.dispose?.(); f.mat.dispose?.(); floats.splice(i, 1); }
      }
    },
  };
}
