// world/cook3d.js
// 煎蛋用的東西（2026-12-23 家長 ok，全部自己拼的）：蛋、蛋殼、煎蛋（切 4 塊，一口吃一塊）、平底鍋、鍋鏟、盤子、叉子、愛心，還有熱氣。
// 顏色跟著廚房的樣式（布的顏色當把手）。怎麼動在 engine/cook.js、world/play-cook.js。
import * as THREE from 'three';
import { smoothMat } from './buildings.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const SHELL = '#fff1dc';
const mesh = (geo, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};
const group = (...list) => { const g = new THREE.Group(); g.add(...list); return g; };

/** 煎蛋：4 塊，蛋白的邊邊彎彎的，中間是蛋黃 */
function makeFried(slices = 4) {
  const g = new THREE.Group();
  const white = smoothMat('#fffdf6', { roughness: 0.4 });
  const yolk = smoothMat('#ffb300', { roughness: 0.25 });
  const step = (Math.PI * 2) / slices;
  const edge = (a) => 0.125 + 0.016 * Math.sin(a * 3) + 0.009 * Math.cos(a * 5);
  for (let i = 0; i < slices; i++) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    for (let j = 0; j <= 14; j++) { const a = i * step + (j / 14) * step; s.lineTo(Math.cos(a) * edge(a), Math.sin(a) * edge(a)); }
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 4 });
    geo.rotateX(-Math.PI / 2);
    const y = new THREE.SphereGeometry(0.046, 8, 8, i * step, step, 0, Math.PI / 2);
    y.scale(-1, 0.6, 1); // 球的經度方向和上面的蛋白對齊
    y.index && y.setIndex([...y.index.array].reverse());
    y.computeVertexNormals();
    const p = group(mesh(geo, white), mesh(y, yolk, 0, 0.01, 0));
    p.children[1].material = yolk;
    g.add(p);
  }
  return g;
}

/** 全部的東西放在一個群組（廚房的座標）。colors：廚房樣式的 4 個顏色 */
export function makeCookware(colors = []) {
  const accent = colors[1] || '#f48fb1';
  const G = new THREE.Group();
  G.name = 'cookware';
  const metal = smoothMat('#cfd8dc', { roughness: 0.35, metalness: 0.4 });
  const grip = smoothMat(accent, { roughness: 0.6 });
  const shellMat = smoothMat(SHELL, { roughness: 0.6, side: THREE.DoubleSide });
  const add = (o) => { o.visible = false; G.add(o); return o; };

  const egg = add(mesh(new THREE.SphereGeometry(0.05, 20, 16), smoothMat(SHELL, { roughness: 0.6 })));
  egg.scale.y = 1.25;
  const shells = [-1, 1].map((s) => {
    const geo = new THREE.SphereGeometry(0.052, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    geo.rotateZ(-s * Math.PI / 2); // 碗口朝中間
    return add(mesh(geo, shellMat));
  });
  const drop = add(mesh(new THREE.SphereGeometry(0.038, 16, 12), smoothMat('#ffb300', { roughness: 0.25 })));
  // 平底鍋：把手往右前方（小公主的左手邊）
  const panMat = smoothMat('#4a5560', { roughness: 0.35, side: THREE.DoubleSide });
  const handle = mesh(new THREE.BoxGeometry(0.045, 0.03, 0.3), grip, 0, 0.055, 0.34);
  const pan = add(group(mesh(new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.21, 0.055], [0.2, 0.055], [0.165, 0.014], [0, 0.014]].map(([a, b]) => V2(a, b)), 40), panMat), handle));
  pan.rotation.y = Math.atan2(0.23, 0.36);
  const fried = add(makeFried());
  // 鍋鏟、叉子：原點在手的地方，尖尖在 -y
  const blade = mesh(new THREE.BoxGeometry(0.1, 0.12, 0.012), metal, 0, -0.36, 0);
  const spat = add(group(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 12), grip), mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.26, 10), metal, 0, -0.18, 0), blade));
  const plate = add(group(
    mesh(new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.18, 0.03], [0.175, 0.036], [0.1, 0.012], [0, 0.012]].map(([a, b]) => V2(a, b)), 40), smoothMat('#ffffff', { roughness: 0.25, side: THREE.DoubleSide })),
    mesh(new THREE.TorusGeometry(0.168, 0.006, 8, 40).rotateX(Math.PI / 2), grip, 0, 0.034, 0)));
  const fork = add(group(mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.15, 10), metal, 0, -0.04, 0), mesh(new THREE.BoxGeometry(0.05, 0.014, 0.01), metal, 0, -0.12, 0)));
  for (let i = 0; i < 4; i++) fork.add(mesh(new THREE.BoxGeometry(0.007, 0.065, 0.008), metal, -0.021 + i * 0.014, -0.155, 0));
  const bite = add(group(mesh(new THREE.BoxGeometry(0.055, 0.012, 0.05), smoothMat('#fffdf6', { roughness: 0.4 })), mesh(new THREE.SphereGeometry(0.02, 10, 8), smoothMat('#ffb300', { roughness: 0.25 }), 0, 0.01, 0)));
  // 愛心
  const h = new THREE.Shape();
  h.moveTo(0, -0.09); h.bezierCurveTo(-0.17, 0.03, -0.08, 0.14, 0, 0.06); h.bezierCurveTo(0.08, 0.14, 0.17, 0.03, 0, -0.09);
  const hg = new THREE.ExtrudeGeometry(h, { depth: 0.02, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 });
  const hearts = ['#ff5c8a', '#ff9fbb', '#ffd166', '#ff5c8a', '#ffd166', '#ff9fbb'].map((c) => { const o = add(mesh(hg, smoothMat(c, { roughness: 0.4 }))); o.castShadow = false; return o; });
  const steam = createSteam(9);
  G.add(steam.group);
  return {
    group: G, egg, shells, drop, pan, fried, spat, plate, fork, bite, hearts, steam,
    /** 拿掉、放掉形狀（材質是大家共用的，不放） */
    dispose() { G.parent?.remove(G); G.traverse((o) => o.geometry?.dispose?.()); steam.dispose(); },
  };
}

/** 冒出來的熱氣：一團一團往上飄、越高越淡。show(t, { x, y, z, spread, height, size, strong }) 每一格叫，strong 0 就不見 */
export function createSteam(n = 9, color = '#ffffff') {
  const g = new THREE.Group();
  g.name = 'steam';
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const list = Array.from({ length: n }, () => {
    const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    o.raycast = () => {};
    o.visible = false;
    g.add(o);
    return o;
  });
  return {
    group: g,
    show(t, { x = 0, y = 0, z = 0, spread = 0.1, height = 0.55, size = 0.05, strong = 0.5, speed = 0.45 } = {}) {
      list.forEach((o, i) => {
        const k = (t * speed + i / n) % 1;
        const a = i * 2.4 + t * 0.4;
        o.visible = strong > 0.01;
        o.position.set(x + Math.cos(a) * spread * (0.4 + 0.6 * k), y + height * k, z + Math.sin(a) * spread * 0.5);
        o.scale.setScalar(size * (0.6 + k * 0.9));
        o.material.opacity = strong * Math.min(1, k * 6) * (1 - k);
      });
    },
    dispose() { geo.dispose(); for (const o of list) o.material.dispose(); },
  };
}
