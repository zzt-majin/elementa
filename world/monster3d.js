// world/monster3d.js
// 錯題小怪的 3D 模型（2026-12-07 家長看過示意圖：原創八爪章魚，顏色跟島的寶石一樣，頭上掛題型牌子）。
// 2026-12-09：改成五種（章魚、烏賊、水母、海星、海鰻，模型在 avatar/sea-creatures.js），def.species 決定哪一種；
// 學會了、等著被收服的（def.waiting）站在岸邊不太走動，牌子寫「學會了！」。
// 只負責畫和動：在草地外圈慢慢爬、八隻腳輪流擺、打贏時爬到岸邊「撲通」跳回海裡。
// 哪些小怪要出現、大小多少由外面（world/main.js 照 engine/monsters.js 算好）用 sync() 給。
import * as THREE from 'three';
import { smoothMat, textTexture, torusGeo, shadeHex } from './buildings.js';
import { makeSeaCreature } from '../avatar/sea-creatures.js';
import { kAt } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）
/** 從島中心往角度 a（x = cos、z = sin）那邊，草地邊緣是 grassR 的幾倍 */
const kOf = (def, a) => kAt(def.shape || null, a);

const TAU = Math.PI * 2;

/** 題型代號 → 0～1 的固定亂數（同一隻小怪每次出現在差不多的地方） */
function hash01(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

/** 一隻章魚（舊的名字，留給以前的程式用）：現在五種動物都在 avatar/sea-creatures.js */
export function makeOctopus(color) { return makeSeaCreature('octopus', color); }

/** 頭上的牌子：題型名字＋答對幾天（●●○） */
function makeSign(name, days, need, color, sub = '') {
  const dots = sub || '●'.repeat(days) + '○'.repeat(Math.max(0, need));
  const tex = textTexture(name, { fg: '#5a3d4f', bg: 'rgba(255,248,240,0.95)', w: 512, h: 190, size: 60, sub: dots, round: true, border: color });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false }));
  s.scale.set(2.3, 2.3 * (190 / 512), 1);
  s.renderOrder = 9;
  return s;
}

/**
 * scene：要放進去的場景；look：config/monsters.json 的 look。
 * 回傳 { group, sync(list), update(dt, t), doors(), pickOf(object), flee(key), debug() }
 *   list：[{ key, code, island, name, days, need, scale, color, species, waiting, waitSign, door, cx, cz, grassR, shape（島的形狀，2026-12-12）, top, obstacles, reachable, today（今天算過連勝，箭頭變淡） }]
 */
export function createMonsterView({ scene, look = {} }) {
  const group = new THREE.Group();
  group.name = 'monsters';
  scene.add(group);
  const size = Number(look.size) > 0 ? Number(look.size) : 1.5;
  const speed = Number(look.speed) > 0 ? Number(look.speed) : 0.55;
  const ring = Array.isArray(look.wander) && look.wander.length === 2 ? look.wander.map(Number) : [0.5, 0.8];
  const keepAway = Number(look.keepAway) >= 0 ? Number(look.keepAway) : 1.2;
  const signY = Number(look.signY) >= 0 ? Number(look.signY) : 0.6;
  const views = new Map(); // key → { def, root, body, sign, x, z, tx, tz, face, wait, flee }

  /** 這個點離建築、樹夠遠嗎 */
  function clear(def, x, z) {
    for (const o of def.obstacles || []) if (Math.hypot(x - o.x, z - o.z) < (Number(o.r) || 1) + keepAway) return false;
    return true;
  }
  /** 在草地外圈找一個可以去的點（從 angle 附近找） */
  function spot(def, angle) {
    for (let t = 0; t < 24; t++) {
      const a = angle + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.35;
      const r = def.grassR * kOf(def, a) * (ring[0] + (ring[1] - ring[0]) * ((t * 0.37 + hash01(def.key + t)) % 1));
      const x = def.cx + Math.cos(a) * r;
      const z = def.cz + Math.sin(a) * r;
      if (clear(def, x, z)) return { x, z };
    }
    const rr = def.grassR * kOf(def, angle) * ring[1];
    return { x: def.cx + Math.cos(angle) * rr, z: def.cz + Math.sin(angle) * rr };
  }

  /** 岸邊（草地外緣的沙灘）找一個點：等著被收服的小怪站這裡 */
  function shoreSpot(def, angle) {
    for (let t = 0; t < 24; t++) {
      const a = angle + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.3;
      const r = def.grassR * kOf(def, a) * (0.92 + 0.05 * hash01(def.key + 's' + t));
      const x = def.cx + Math.cos(a) * r;
      const z = def.cz + Math.sin(a) * r;
      if (clear(def, x, z)) return { x, z };
    }
    const rr = def.grassR * kOf(def, angle) * 0.95;
    return { x: def.cx + Math.cos(angle) * rr, z: def.cz + Math.sin(angle) * rr };
  }

  function build(def) {
    const root = new THREE.Group();
    root.userData.monster = def.key;
    const body = makeSeaCreature(def.species || 'octopus', def.color || '#8fd4f5');
    body.scale.setScalar(size * def.scale);
    root.add(body);
    const sign = makeSign(def.name, def.days, def.need, shadeHex(def.color || '#8fd4f5', 0.75), def.waiting ? def.waitSign || '' : '');
    sign.position.y = size * def.scale + signY;
    root.add(sign);
    // 等著被收服的：站在岸邊（草地外面一點的沙灘），在原地附近晃
    const start = def.waiting ? shoreSpot(def, hash01(def.key) * TAU) : spot(def, hash01(def.key) * TAU);
    root.position.set(start.x, def.top, start.z);
    group.add(root);
    return { def, root, body, sign, x: start.x, z: start.z, tx: start.x, tz: start.z, face: 0, wait: Math.random() * 2, flee: null };
  }
  function drop(v) {
    group.remove(v.root);
    v.sign.material.map?.dispose?.();
    v.sign.material.dispose?.();
  }

  return {
    group,
    /** 換成這一份清單（不在清單裡的拿掉；正在跳回海裡的讓牠跳完） */
    sync(list) {
      const want = new Map((list || []).map((d) => [d.key, d]));
      for (const [key, v] of views) {
        if (v.flee) continue;
        const d = want.get(key);
        if (!d) { drop(v); views.delete(key); continue; }
        if (d.scale !== v.def.scale || d.days !== v.def.days || d.name !== v.def.name || d.color !== v.def.color || d.species !== v.def.species || !!d.waiting !== !!v.def.waiting) {
          drop(v); views.delete(key);
        } else v.def = d;
      }
      for (const [key, d] of want) if (!views.has(key)) views.set(key, build(d));
    },
    /** 每一格：慢慢爬、腳擺動；跳回海裡的照動畫走 */
    update(dt, t) {
      const step = Math.min(dt, 0.1);
      for (const [key, v] of views) {
        if (v.flee) {
          const f = v.flee;
          f.t += step;
          if (f.t < 1.4) {
            // 爬到岸邊
            const k = f.t / 1.4;
            v.x = f.x0 + (f.x1 - f.x0) * k;
            v.z = f.z0 + (f.z1 - f.z0) * k;
            v.root.position.set(v.x, v.def.top + Math.abs(Math.sin(f.t * 9)) * 0.15, v.z);
          } else if (f.t < 2.2) {
            // 撲通：往海裡跳
            const k = (f.t - 1.4) / 0.8;
            v.x = f.x1 + f.ox * k * 2.4;
            v.z = f.z1 + f.oz * k * 2.4;
            v.root.position.set(v.x, v.def.top + Math.sin(k * Math.PI) * 1.4 - k * (v.def.top + 1.2), v.z);
            v.sign.visible = false;
          } else {
            if (!f.splash) {
              const ringMesh = new THREE.Mesh(torusGeo(0.5, 0.06, 6, 24), smoothMat('#ffffff', { transparent: true, opacity: 0.85 }));
              ringMesh.rotation.x = Math.PI / 2;
              ringMesh.position.set(v.x, 0.15, v.z);
              group.add(ringMesh);
              f.splash = ringMesh;
              v.body.visible = false;
            }
            const k = (f.t - 2.2) / 1.0;
            f.splash.scale.setScalar(1 + k * 3);
            if (f.splash.material) f.splash.material.opacity = Math.max(0, 0.85 * (1 - k));
            if (k >= 1) { group.remove(f.splash); drop(v); views.delete(key); f.done?.(); }
          }
          v.body.userData.anim?.(t * 2, true);
          continue;
        }
        // 慢慢爬：到了就停一下，再找下一個地方
        const dx = v.tx - v.x;
        const dz = v.tz - v.z;
        const dist = Math.hypot(dx, dz);
        let moving = false;
        if (v.wait > 0) v.wait -= step;
        else if (dist < 0.15) {
          v.wait = 1 + Math.random() * 2.5;
          const a = Math.atan2(v.z - v.def.cz, v.x - v.def.cx) + (Math.random() - 0.5) * (v.def.waiting ? 0.25 : 1.2);
          const p = v.def.waiting ? shoreSpot(v.def, a) : spot(v.def, a);
          v.tx = p.x; v.tz = p.z;
        } else {
          const s = Math.min(dist, speed * step);
          v.x += (dx / dist) * s;
          v.z += (dz / dist) * s;
          const want = Math.atan2(dx, dz);
          let d = want - v.face;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          v.face += d * Math.min(1, step * 4);
          moving = true;
        }
        const bob = Math.sin(t * (moving ? 6 : 2.5) + hash01(key) * 6);
        v.root.position.set(v.x, v.def.top, v.z);
        v.body.rotation.y = v.face;
        v.body.position.y = Math.max(0, bob) * 0.06 * v.def.scale;
        v.body.scale.set(size * v.def.scale * (1 + bob * 0.03), size * v.def.scale * (1 - bob * 0.04), size * v.def.scale * (1 + bob * 0.03));
        v.body.userData.anim?.(t + hash01(key) * 6, moving);
        if (v.def.waiting) v.sign.position.y = size * v.def.scale + signY + Math.sin(t * 2.4) * 0.08; // 學會了：牌子輕輕上下跳
      }
    },
    /** 走過去可以挑戰的門口（只有走得到的島；正在跳海的不算） */
    doors(reach = 1.4) {
      const out = [];
      for (const v of views.values()) {
        if (v.flee || !v.def.reachable) continue;
        out.push({ kind: 'monster', id: 'mon:' + v.def.key, key: v.def.key, code: v.def.code, island: v.def.island, name: v.def.name, waiting: !!v.def.waiting, label: v.def.door || '', x: v.x, z: v.z, reach: reach + size * v.def.scale * 0.45 });
      }
      return out;
    },
    /** 點到的東西是哪一隻小怪（沒有回傳 null） */
    pickOf(object) {
      for (let o = object; o; o = o.parent) {
        if (o.userData?.monster) { const v = views.get(o.userData.monster); return v && !v.flee ? v.def : null; }
        if (o === group) break;
      }
      return null;
    },
    /** 打贏了：爬到岸邊跳回海裡（done 在水花消失後呼叫） */
    flee(key, done) {
      const v = views.get(key);
      if (!v || v.flee) { done?.(); return false; }
      const a = Math.atan2(v.z - v.def.cz, v.x - v.def.cx);
      const ox = Math.cos(a);
      const oz = Math.sin(a);
      const edge = v.def.grassR * kOf(v.def, a) * 1.08;
      v.flee = { t: 0, x0: v.x, z0: v.z, x1: v.def.cx + ox * edge, z1: v.def.cz + oz * edge, ox, oz, done, splash: null };
      v.face = Math.atan2(ox, oz);
      v.body.rotation.y = v.face;
      return true;
    },
    /** 小怪箭頭用：每一隻（正在跳海的不算）的位置，y 是牌子上面一點（世界座標） */
    marks() {
      const out = [];
      for (const v of views.values()) {
        if (v.flee) continue;
        out.push({ key: v.def.key, name: v.def.name, species: v.def.species || 'octopus', color: v.def.color || '#8fd4f5', today: !!v.def.today, x: v.x, y: v.def.top + size * v.def.scale + signY + 0.75, z: v.z });
      }
      return out;
    },
    has(key) { return views.has(key); },
    debug() {
      return [...views.values()].map((v) => ({ key: v.def.key, code: v.def.code, island: v.def.island, name: v.def.name, scale: v.def.scale, species: v.def.species || 'octopus', waiting: !!v.def.waiting, x: +v.x.toFixed(2), z: +v.z.toFixed(2), fleeing: !!v.flee, reachable: !!v.def.reachable }));
    },
  };
}
