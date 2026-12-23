// world/bath3d.js
// 洗澡用的東西（2026-12-23 家長 ok，全部自己做的）：門簾（圓點布，四片，會自己拉起來）、頭上的泡泡、水花、飄上去的泡泡。
// 尺寸在 engine/bath.js 的 bathGeo，怎麼動在 world/play-bath.js。
import * as THREE from 'three';
import { smoothMat } from './buildings.js';
import { GATHER, curtainAt, dropAt } from '../engine/bath.js';

const dotTex = new Map();
/** 白點點的布 */
function clothTexture(color) {
  if (dotTex.has(color) || typeof document === 'undefined') return dotTex.get(color) || null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.fillStyle = color;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = 'rgba(255,255,255,.9)';
  for (const [a, b] of [[32, 32], [96, 96]]) { c.beginPath(); c.arc(a, b, 13, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  dotTex.set(color, t);
  return t;
}
/** 一片門簾：寬 w、高 h，一摺一摺的，從 x = 0 往 +x 拉開（改 scale.x 就好） */
function sheet(w, h, mat) {
  const n = Math.max(24, Math.round(w * 70));
  const geo = new THREE.PlaneGeometry(w, h, n, 1);
  geo.translate(w / 2, h / 2, 0);
  const p = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, Math.sin(p.getX(i) * 24) * 0.04);
    uv.setXY(i, p.getX(i) * 2.2, p.getY(i) * 2.2);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** 門簾（浴室的座標），名字叫 bath-curtain。userData.pull(k)：0 收著、1 全部遮住 */
export function makeCurtain(G, color) {
  const g = new THREE.Group();
  g.name = 'bath-curtain';
  const mat = smoothMat('#ffffff', { map: clothTexture(color), side: THREE.DoubleSide, roughness: 0.9 });
  mat.userData.own = true; // 家具換掉時一起放掉（world/merge.js 的 freeMerged）
  const R = G.rail;
  const y0 = 0.08;
  const h = R.top - y0 - 0.05;
  const W = R.x1 - R.x0;
  const D = R.z1 - R.z0;
  const put = (w, x, z, ry, name) => { const m = sheet(w, h, mat); m.position.set(x, y0, z); m.rotation.y = ry; m.name = name; g.add(m); return m; };
  const front = put(W, R.x0, R.z1, 0, 'curtain-front');
  const back = put(W, R.x0, R.z0, 0, 'curtain-back');
  // 旁邊兩片：從後面往前拉
  const left = put(D, R.x0, R.z0, -Math.PI / 2, 'curtain-left');
  const right = put(D, R.x1, R.z0, -Math.PI / 2, 'curtain-right');
  g.userData.pull = (k) => {
    const c = curtainAt(k);
    const f = (v) => GATHER + (1 - GATHER) * v;
    front.scale.x = f(c.front);
    back.scale.x = left.scale.x = right.scale.x = f(c.side);
  };
  g.userData.pull(0);
  return g;
}

/** 水花、頭上的泡泡、飄上去的泡泡 */
export function makeBathFx() {
  const G = new THREE.Group();
  G.name = 'bath-fx';
  const ball = new THREE.SphereGeometry(1, 14, 10);
  const water = smoothMat('#c9efff', { roughness: 0.1 });
  const drops = Array.from({ length: 16 }, (_, i) => { const o = new THREE.Mesh(ball, water); o.scale.setScalar(0.022 + (i % 3) * 0.008); o.visible = false; G.add(o); return o; });
  const film = new THREE.MeshStandardMaterial({ color: '#dff5ff', transparent: true, opacity: 0.55, roughness: 0.08, depthWrite: false });
  const bubbles = Array.from({ length: 10 }, () => { const o = new THREE.Mesh(ball, film); o.visible = false; G.add(o); return o; });
  // 頭上的泡泡：戴在頭上（小公主頭的座標）
  const foam = new THREE.Group();
  const white = smoothMat('#ffffff', { roughness: 0.55 });
  for (const [x, y, z, r] of [[0, 0.33, 0, 0.13], [0.13, 0.28, 0.06, 0.1], [-0.13, 0.28, 0.05, 0.105], [0.05, 0.3, -0.13, 0.11], [-0.07, 0.31, 0.12, 0.085], [0.09, 0.3, 0.14, 0.07], [0, 0.45, 0.01, 0.09], [0.2, 0.2, -0.04, 0.075], [-0.21, 0.2, -0.04, 0.075]]) {
    const o = new THREE.Mesh(ball, white);
    o.position.set(x, y, z);
    o.scale.setScalar(r);
    foam.add(o);
  }
  foam.visible = false;
  return {
    group: G, foam,
    splash(t, geo) { drops.forEach((o, i) => { const p = t === null ? null : dropAt(i, drops.length, t, geo); o.visible = !!p; if (p) o.position.set(...p); }); },
    /** 門簾上面飄出來的泡泡 */
    rise(t, geo, strong) {
      bubbles.forEach((o, i) => {
        const k = (t * 0.22 + i / bubbles.length) % 1;
        o.visible = strong > 0.05;
        o.position.set(geo.bx + (((i * 0.37) % 1) - 0.5) * geo.bw + Math.sin(t * 1.5 + i) * 0.08, geo.rail.top - 0.3 + k * 1.1, geo.bz + (((i * 0.61) % 1) - 0.5) * geo.bd);
        o.scale.setScalar((0.045 + (i % 3) * 0.022) * Math.min(1, strong) * Math.min(1, (1 - k) * 8, k * 8));
      });
    },
    dispose() { G.parent?.remove(G); foam.parent?.remove(foam); ball.dispose(); film.dispose(); },
  };
}
