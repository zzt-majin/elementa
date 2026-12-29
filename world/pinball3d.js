// world/pinball3d.js
// 守護神彈珠台的 3D 模型（2026-12-28 家長看過第二版示意圖）：整台彈珠台、遊樂園的小攤位。全部自己拼的。
// 東西在哪裡都照 engine/pinball.js 的 TABLE、RAMP 擺，不要在這裡另外寫位置。座標：x 左右、z 上下（+z 是下面），台面 y=0。
// 會動的零件取了名字，才不會被 mergeStatic 合併。影子只算一次（台子不會動），球的影子是一片圓。
import * as THREE from 'three';
import { TABLE, RAMP, BALL_R, ZODIAC_N } from '../engine/pinball.js';
import { smoothMat, textTexture } from './buildings.js';
import { mergeStatic } from './merge.js';

const PI = Math.PI;
const M = (c, o = {}) => smoothMat(c, { roughness: 0.5, ...o });
const GOLD = ['#f2bf45', { roughness: 0.3, metalness: 0.3 }];
const CHROME = ['#dfe6f2', { roughness: 0.2, metalness: 0.5 }];
const lit = (c, k = 0.8) => [c, { emissive: c, emissiveIntensity: k, roughness: 0.35 }];
const RB = ['#ff6b81', '#ffa24d', '#ffd84d', '#6fdc8c', '#5cc8ff', '#a98bff'];
const FONT = '"LXGW WenKai TC", "Noto Sans TC", sans-serif';

const put = (geo, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m?.isMaterial ? m : Array.isArray(m) ? M(...m) : M(m));
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const cyl = (a, b, h, m, x, y, z, n = 28) => put(new THREE.CylinderGeometry(a, b, h, n), m, x, y, z);
const box = (w, h, d, m, x, y, z) => put(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const ball = (r, m, x, y, z) => put(new THREE.SphereGeometry(r, 16, 12), m, x, y, z);
const ring = (R, r, m, x, y, z) => { const o = put(new THREE.TorusGeometry(R, r, 8, 36), m, x, y, z); o.rotation.x = PI / 2; return o; };
/** 一條折線的管子（和 engine 的牆一樣是直的，不要彎，球才不會看起來穿過去） */
function rail(pts, r, m, y) {
  const g = new THREE.Group();
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const o = put(new THREE.CylinderGeometry(r, r, Math.hypot(b[0] - a[0], b[1] - a[1]), 8), m, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
    o.rotation.set(PI / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 0, 'YXZ');
    g.add(o);
  }
  for (const p of pts) g.add(put(new THREE.SphereGeometry(r, 8, 6), m, p[0], y, p[1]));
  return g;
}
/** 平面形狀拉高：pts 是 [x, z] */
function slab(pts, h, m, y = 0, bevel = 0.05) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(-PI / 2);
  return put(g, m, 0, y, 0);
}
function starShape(r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2; const q = i % 2 ? r * 0.46 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  return s;
}
function paint(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const again = (...a) => { draw(cv.getContext('2d'), ...a); tex.needsUpdate = true; };
  return { tex, again };
}

/** 台面的畫：星空、彩虹、放射的光、雲 */
function field(T) {
  const K = 76;
  const X = (x) => (x + 5) * K;
  const Z = (z) => (z + 9) * K;
  const p = paint(10 * K, 18 * K, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 18 * K);
    for (const [at, k] of [[0, '#3b2a86'], [0.42, '#5a4bc4'], [0.72, '#4a86dd'], [1, '#7cc7f2']]) g.addColorStop(at, k);
    c.fillStyle = g;
    c.fillRect(0, 0, 10 * K, 18 * K);
    const W = TABLE.wheel;
    c.save();
    c.translate(X(W.x), Z(W.z));
    for (let i = 0; i < 24; i++) { c.rotate(PI / 12); c.fillStyle = i % 2 ? 'rgba(255,255,255,.075)' : 'rgba(255,170,230,.07)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-1.3 * K, -15 * K); c.lineTo(1.3 * K, -15 * K); c.fill(); }
    c.restore();
    for (let i = 0; i < 360; i++) { c.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.14})`; c.beginPath(); c.arc((i * 83.7) % (10 * K), (i * 197 + Math.sin(i * 2.4) * 90) % (12.5 * K), 0.8 + (i % 4) * 0.7, 0, 7); c.fill(); }
    c.globalAlpha = 0.85;
    RB.forEach((k, i) => { c.strokeStyle = k; c.lineWidth = 0.17 * K; c.beginPath(); c.arc(X(-0.35), Z(-5.1), (3 - i * 0.17) * K, PI * 1.02, PI * 1.98); c.stroke(); });
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.85)';
    for (const [x, z, s] of [[-4.2, 7.9, 1.2], [-2.4, 8.5, 1.4], [0, 8.8, 1.3], [2.4, 8.4, 1.4], [3.9, 7.7, 1]]) for (const [a, b, r] of [[0, 0, 0.62], [-0.62, 0.14, 0.44], [0.62, 0.14, 0.46], [-0.28, -0.26, 0.42], [0.32, -0.22, 0.4]]) { c.beginPath(); c.arc(X(x) + a * s * K, Z(z) + b * s * K, r * s * K, 0, 7); c.fill(); }
    // 往滑道入口的箭頭
    const [mx] = TABLE.ramp[0];
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(X(mx - 0.02 * i), Z(1.55 + i * 0.85));
      c.fillStyle = ['#ff7bb0', '#ffb14d', '#ffe45c'][i];
      c.strokeStyle = '#fff';
      c.lineWidth = 4;
      c.beginPath();
      for (const [a, b] of [[0, -0.3], [0.24, 0.1], [0.1, 0.1], [0.1, 0.28], [-0.1, 0.28], [-0.1, 0.1], [-0.24, 0.1]]) c.lineTo(a * K, b * K);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = `700 ${0.46 * K}px ${FONT}`;
    c.fillText(T.collect || '', X(W.x), Z(4.15), 4 * K);
    c.fillStyle = '#fff3a8';
    c.font = `700 ${0.4 * K}px ${FONT}`;
    c.fillText(T.twice || '', X(W.x), Z(4.72), 4 * K);
  });
  p.again();
  return p;
}
/** 十二生肖轉盤：亮了哪幾隻就重畫一次 */
function wheelFace(names) {
  const S = 512;
  return paint(S, S, (c, on) => {
    c.clearRect(0, 0, S, S);
    c.save();
    c.translate(S / 2, S / 2);
    c.fillStyle = '#fff6dc';
    c.beginPath(); c.arc(0, 0, 254, 0, 7); c.fill();
    for (let i = 0; i < ZODIAC_N; i++) {
      const a = i * PI * 2 / ZODIAC_N - PI / 2;
      const l = on[i];
      c.globalAlpha = l ? 1 : 0.62;
      c.fillStyle = RB[i % 6];
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 238, a - PI / ZODIAC_N, a + PI / ZODIAC_N); c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = '#fff6dc'; c.lineWidth = 6; c.stroke();
      const x = Math.cos(a) * 184; const y = Math.sin(a) * 184;
      c.fillStyle = l ? '#fffbe0' : 'rgba(255,255,255,.5)';
      c.beginPath(); c.arc(x, y, 42, 0, 7); c.fill();
      if (l) { c.strokeStyle = '#ffb800'; c.lineWidth = 10; c.stroke(); }
      c.fillStyle = l ? '#b03060' : '#5b4c7c';
      c.font = `700 ${l ? 58 : 52}px ${FONT}`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(names[i] || '', x, y + 3);
    }
    c.restore();
  });
}
/** 城堡計分板：名字、分數、剩下的球 */
function scoreFace(title) {
  return paint(800, 240, (c, score = 0, balls = 0, twice = false) => {
    const g = c.createLinearGradient(0, 0, 800, 0);
    for (const [at, k] of [[0, '#ff7fb2'], [0.5, '#a07bf0'], [1, '#5cb8f5']]) g.addColorStop(at, k);
    c.fillStyle = g;
    c.fillRect(0, 0, 800, 240);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 72px ${FONT}`;
    c.lineWidth = 12;
    c.strokeStyle = 'rgba(110,40,110,.55)';
    c.lineJoin = 'round';
    c.strokeText(title || '', 400, 62);
    c.fillStyle = '#fff';
    c.fillText(title || '', 400, 62);
    c.fillStyle = twice ? '#7a1f4a' : '#22163f';
    c.beginPath(); c.roundRect(90, 116, 620, 102, 24); c.fill();
    c.fillStyle = '#ffd84d';
    c.font = '700 72px "Noto Sans TC", sans-serif';
    c.fillText(Number(score).toLocaleString('en-US'), 320, 170, 420);
    c.fillStyle = '#dfe6f2';
    for (let i = 0; i < Math.min(5, balls); i++) { c.beginPath(); c.arc(665 - i * 42, 167, 17, 0, 7); c.fill(); }
  });
}
function rampRibbon() {
  // 彩虹滑道：一條帶子，六種顏色一次畫完；半透明，才看得到下面的球
  const pos = []; const col = []; const idx = [];
  const W = 0.42;
  const c = new THREE.Color();
  const pts = RAMP.pts;
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; });
  for (let k = 0; k < 6; k++) {
    c.set(RB[k]);
    const base = pos.length / 3;
    pts.forEach((p, i) => { for (const e of [k, k + 1]) { const o = (e / 6 - 0.5) * 2 * W; pos.push(p[0] + side[i][0] * o, p[1] + 0.03 + Math.abs(o) ** 2 * 0.35, p[2] + side[i][1] * o); col.push(c.r, c.g, c.b); } });
    for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.72, roughness: 0.4, depthWrite: false, emissive: '#ffffff', emissiveIntensity: 0.06 }));
  m.name = 'ramp';
  m.renderOrder = 2;
  const edges = [-1, 1].map((s) => {
    const cv = new THREE.CatmullRomCurve3(pts.filter((_, i) => i % 4 === 0 || i === pts.length - 1).map((p) => { const i = pts.indexOf(p); return new THREE.Vector3(p[0] + side[i][0] * 0.46 * s, p[1] + 0.2, p[2] + side[i][1] * 0.46 * s); }));
    return put(new THREE.TubeGeometry(cv, 90, 0.045, 6), CHROME);
  });
  return { ribbon: m, edges };
}

/**
 * 做一台。T：{ sign, collect, twice, zodiac: ['鼠', …] }
 * 回傳 { group, ball, shade, flippers, plunger, spring, gate, spinner, bumpers, lanes, cards, slings, hole, wheel(on), score(n, balls, twice), setFlipper(len) }
 */
export function makePinball(T = {}) {
  const g = new THREE.Group();
  const still = new THREE.Group(); // 不會動的，最後合併
  const add = (...o) => still.add(...o);

  const paper = field(T);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(10, 18), new THREE.MeshStandardMaterial({ map: paper.tex, roughness: 0.6 }));
  top.name = 'field';
  top.rotation.x = -PI / 2;
  top.receiveShadow = true;
  g.add(top);

  // 外框、金邊、燈泡
  add(box(11.6, 1.1, 19.6, '#8a5fd0', 0, -0.62, 0));
  const wall = ['#b98cf2', { roughness: 0.4 }];
  for (const s of [-1, 1]) add(box(0.55, 1.15, 19.1, wall, s * 5.27, 0.5, 0), box(0.62, 0.12, 19.2, GOLD, s * 5.27, 1.12, 0));
  add(box(11.1, 1.15, 0.55, wall, 0, 0.5, 9.27), box(11.2, 0.12, 0.62, GOLD, 0, 1.12, 9.27), box(11.1, 1.6, 0.55, wall, 0, 0.7, -9.27));
  const spots = [];
  for (let i = 0; i < 17; i++) for (const s of [-1, 1]) spots.push([s * 5.27, -8.8 + i * 1.1]);
  for (let i = 0; i < 10; i++) spots.push([-4.95 + i * 1.1, 9.27]);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }), spots.length);
  bulbs.name = 'bulbs';
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, z], i) => { bulbs.setMatrixAt(i, m4.makeTranslation(x, 1.25, z)); bulbs.setColorAt(i, new THREE.Color(RB[i % 6])); });
  g.add(bulbs);

  // 城堡計分板
  const bb = new THREE.Group();
  bb.name = 'castle';
  bb.position.set(0, 1.2, -9.5);
  bb.rotation.x = -0.42;
  bb.add(box(9.2, 2.9, 0.4, '#7a52c4', 0, 1.6, 0));
  for (const s of [-1, 1]) bb.add(cyl(0.62, 0.68, 3.4, '#fff0f8', s * 4.75, 1.7, 0), cyl(0.02, 0.86, 1.2, '#ff7fb2', s * 4.75, 4, 0), ball(0.16, GOLD, s * 4.75, 4.65, 0), ring(0.66, 0.07, GOLD, s * 4.75, 3.35, 0));
  for (let i = 0; i < 7; i++) bb.add(box(0.7, 0.5, 0.42, i % 2 ? '#ff9cc4' : '#7a52c4', -3.6 + i * 1.2, 3.25, 0));
  const sf = scoreFace(T.sign);
  sf.again(0, 0, false);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 2.64), new THREE.MeshBasicMaterial({ map: sf.tex, toneMapped: false }));
  face.name = 'face';
  face.position.set(0, 1.6, 0.21);
  bb.add(face);
  mergeStatic(bb);
  g.add(bb);

  // 上面的弧形牆：弧外面是木板，邊上一條鉻管
  const A = TABLE.arc;
  const arc = [];
  for (let i = 0; i <= 32; i++) { const a = PI * (1 - i / 32); arc.push([A.x + Math.cos(a) * A.a, A.z - Math.sin(a) * A.b]); }
  const L = arc.slice(0, 17);
  const R = arc.slice(16);
  add(slab([...L, [0, -9], [-5, -9]], 0.6, wall, 0, 0), slab([...R, [5, -9], [0, -9]], 0.6, wall, 0, 0), rail(arc, 0.08, CHROME, 0.62));

  // 發射道、彈簧、小門
  const ln = TABLE.lane;
  add(box(ln.r * 2, 0.6, 9 - ln.top, CHROME, ln.x, 0.3, (9 + ln.top) / 2), box(0.22, 0.08, 9 - ln.top, GOLD, ln.x, 0.64, (9 + ln.top) / 2));
  for (let i = 0; i < 6; i++) add(cyl(0.12, 0.12, 0.04, lit(RB[i]), ln.ball.x, 0.02, 4.6 - i * 1.5, 14));
  const plunger = put(new THREE.CylinderGeometry(0.3, 0.3, 0.24, 20), '#ff5b7f', ln.ball.x, 0.33, ln.ball.z + BALL_R + 0.12);
  plunger.rotation.x = PI / 2;
  const coil = [];
  for (let i = 0; i <= 96; i++) { const a = i / 96 * PI * 14; coil.push(new THREE.Vector3(Math.cos(a) * 0.2, Math.sin(a) * 0.2, i / 96)); }
  const spring = put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 180, 0.04, 5), CHROME, ln.ball.x, 0.33, 7.2);
  const gate = new THREE.Group();
  gate.add(rail(TABLE.gate, 0.05, lit('#ffd84d', 0.5), 0.3), rail(TABLE.gate, 0.05, lit('#ffd84d', 0.5), 0.55));
  g.add(plunger, spring, mergeStatic(gate));

  // 星星道
  for (const p of TABLE.posts) {
    const o = put(new THREE.CapsuleGeometry(p.r, p.half * 2, 5, 12), '#ff9cc4', p.x, 0.3, p.z);
    o.rotation.x = PI / 2;
    add(o, ball(0.12, GOLD, p.x, 0.5, p.z));
  }
  const starGeo = new THREE.ShapeGeometry(starShape(0.36));
  starGeo.rotateX(-PI / 2);
  const lamp = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); m.position.set(x, y, z); m.userData.on = new THREE.Color(color); m.userData.off = new THREE.Color(color).lerp(new THREE.Color('#4a3b8a'), 0.68); m.material.color.copy(m.userData.off); g.add(m); return m; };
  const lanes = TABLE.lanes.map((l, i) => lamp(starGeo, ['#ffe04d', '#ff8fc0', '#6fd4ff'][i], l.x, 0.025, l.z + 0.05));

  // 守護神彈跳台：底座合併，上面的蘑菇頭會彈
  const bumpers = TABLE.bumpers.map((b) => {
    const { x, z, r, color: k } = b;
    add(cyl(r * 0.97, r, 0.24, '#ffffff', x, 0.12, z), cyl(r * 0.72, r * 0.72, 0.6, '#fff7ee', x, 0.5, z));
    const glow = lamp(new THREE.TorusGeometry(r * 0.95, 0.09, 8, 36).rotateX(PI / 2), k, x, 0.3, z);
    glow.userData.off = new THREE.Color(k);
    glow.userData.on = new THREE.Color('#fffbe0');
    glow.material.color.copy(glow.userData.off);
    const cap = new THREE.Group();
    cap.name = 'cap';
    cap.position.set(x, 0.78, z);
    cap.add(cyl(r * 0.94, r * 0.78, 0.26, [k, { roughness: 0.3 }], 0, 0.13, 0), ring(r * 0.92, 0.05, GOLD, 0, 0.27, 0));
    for (let i = 0; i < 10; i++) cap.add(ball(0.06, lit('#fff3a0', 0.9), Math.cos(i * PI / 5) * r * 0.78, 0.28, Math.sin(i * PI / 5) * r * 0.78));
    mergeStatic(cap);
    g.add(cap);
    return { cap, glow, r, y: 0.27 };
  });

  // 轉盤
  const W = TABLE.wheel;
  const wf = wheelFace(T.zodiac || []);
  wf.again([]);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(W.r, 48), new THREE.MeshBasicMaterial({ map: wf.tex, transparent: true }));
  disc.rotation.x = -PI / 2;
  disc.position.set(W.x, 0.015, W.z);
  disc.renderOrder = 1;
  g.add(disc);
  add(cyl(W.hub * 0.94, W.hub, 0.3, GOLD, W.x, 0.15, W.z), ring(W.hub * 0.92, 0.05, lit('#fff3a0'), W.x, 0.3, W.z));

  // 彩虹滑道、雲朵拱門、柱子（球從旁邊過，柱子放在牆的外面）
  const { ribbon, edges } = rampRibbon();
  g.add(ribbon);
  add(...edges);
  const mo = TABLE.mouth;
  add(rail(mo.left, 0.05, CHROME, 0.3), rail(mo.right, 0.05, CHROME, 0.3), rail([mo.left[mo.left.length - 1], mo.roof, mo.right[mo.right.length - 1]], 0.05, CHROME, 0.3));
  const [x0, x1] = [mo.left[0][0], mo.right[0][0]];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; add(ball(0.22, ['#ffffff', { emissive: '#dfeaff', emissiveIntensity: 0.25 }], (x0 + x1) / 2 + Math.cos(a) * (x1 - x0) / 2, 0.3 + Math.sin(a) * 0.95, mo.left[0][1])); }

  // 摩天輪：架高，球從下面過去
  const S = TABLE.spinner;
  const spinner = new THREE.Group();
  spinner.position.set(S.x, 1.62, S.z);
  spinner.rotation.x = -0.5;
  const rim = new THREE.Group();
  rim.name = 'rim';
  rim.add(put(new THREE.TorusGeometry(0.68, 0.06, 8, 32), GOLD));
  for (let i = 0; i < 8; i++) { const a = i * PI / 4; if (i < 4) { const b = box(0.05, 1.36, 0.05, CHROME, 0, 0, 0); b.rotation.z = a; rim.add(b); } rim.add(box(0.24, 0.24, 0.2, lit(RB[i % 6], 0.3), Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0)); }
  mergeStatic(rim);
  spinner.add(rim);
  g.add(spinner);
  for (const s of [-1, 1]) add(cyl(0.05, 0.07, 1.6, '#c9b2ff', S.x + s * 0.88, 0.8, S.z - 0.1, 10));
  add(box(1.8, 0.07, 0.07, '#c9b2ff', S.x, 1.6, S.z - 0.1));

  // 撲克牌標靶：斜斜站著讓鏡頭看得到，被打到就倒下去
  const suits = [['♠', '#3a2a55'], ['♥', '#e8415f'], ['♣', '#3a2a55'], ['♦', '#e8415f'], ['★', '#e0a010']];
  const cards = TABLE.cards.map((k, i) => {
    const p = paint(128, 160, (c) => {
      c.fillStyle = '#fffdf6'; c.fillRect(0, 0, 128, 160);
      c.strokeStyle = '#f2bf45'; c.lineWidth = 10; c.strokeRect(5, 5, 118, 150);
      c.fillStyle = suits[i][1]; c.font = '104px "DejaVu Sans", "Segoe UI Symbol", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(suits[i][0], 64, 86);
    });
    p.again();
    const o = new THREE.Group();
    o.position.set(k.x, 0, k.z);
    const w = k.half * 2 + 0.08;
    const c = put(new THREE.BoxGeometry(w, 0.78, 0.09), '#ffe9f2', 0, 0.39, 0);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.78), new THREE.MeshBasicMaterial({ map: p.tex, toneMapped: false }));
    f.position.set(0, 0.39, 0.05);
    const tilt = new THREE.Group();
    tilt.rotation.set(-0.6, -0.5, 0, 'YXZ');
    tilt.add(c, f);
    o.add(tilt);
    g.add(o);
    return o;
  });

  // 星星洞
  const H = TABLE.hole;
  const pit = new THREE.Mesh(new THREE.CircleGeometry(H.r, 28), new THREE.MeshBasicMaterial({ color: '#1b1038' }));
  pit.rotation.x = -PI / 2;
  pit.position.set(H.x, 0.02, H.z);
  const holeGlow = lamp(new THREE.TorusGeometry(H.r + 0.03, 0.08, 8, 32).rotateX(PI / 2), '#c78bff', H.x, 0.05, H.z);
  holeGlow.userData.off = new THREE.Color('#c78bff');
  holeGlow.userData.on = new THREE.Color('#fff3a0');
  holeGlow.material.color.copy(holeGlow.userData.off);
  const star = put(new THREE.ExtrudeGeometry(starShape(0.32), { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), lit('#ffd84d', 0.6), H.x, 1.15, H.z - 0.3);
  star.castShadow = false;
  g.add(pit, star);

  // 三角彈簧（白色那一面會彈）、導軌、小山坡
  const slings = TABLE.slings.map((s) => {
    const q = s.side < 0 ? [s.top, s.low, s.tip] : [s.top, s.tip, s.low];
    add(slab(q, 0.4, ['#ff7fb2', { roughness: 0.35 }], 0.05, 0.04));
    for (const p of [s.top, s.low, s.tip]) add(cyl(0.12, 0.12, 0.55, '#ffffff', p[0], 0.28, p[1], 14), ball(0.12, GOLD, p[0], 0.58, p[1]));
    const band = mergeStatic(rail([s.tip, s.top], 0.085, lit('#fff3a0', 0.75), 0.33));
    g.add(band);
    return { band, n: [-s.side * 0.87, -0.3] };
  });
  for (const k of TABLE.guides) add(rail(k.pts, 0.1, CHROME, 0.3));
  for (const w of TABLE.wedges) add(slab(w[0][0] < 0 ? [...w].reverse() : w, 0.5, '#8be0a4', 0, 0));

  // 擋板：長度看難度，setFlipper 換
  const made = new Map();
  const flippers = TABLE.flippers.map((f) => {
    const o = new THREE.Group();
    o.position.set(f.x, 0.34, f.z);
    g.add(o);
    return o;
  });
  function setFlipper(len) {
    const { r0, r1 } = TABLE.flippers[0];
    if (!made.has(len)) {
      const s = new THREE.Shape();
      const a = Math.asin((r0 - r1) / len);
      s.absarc(0, 0, r0, PI / 2 - a, PI * 1.5 + a, false);
      s.absarc(len, 0, r1, -PI / 2 + a, PI / 2 - a, false);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelOffset: -0.03, bevelSegments: 2, curveSegments: 12 });
      geo.rotateX(-PI / 2);
      const o = new THREE.Group();
      o.add(put(geo, ['#ff4f74', { roughness: 0.3 }], 0, -0.16, 0), cyl(0.17, 0.17, 0.42, '#ffffff', 0, 0.02, 0, 20), cyl(0.09, 0.09, 0.5, GOLD, 0, 0.02, 0, 14));
      made.set(len, mergeStatic(o));
    }
    flippers.forEach((o) => { o.clear(); const c = made.get(len).clone(true); c.traverse((x) => { x.castShadow = false; }); o.add(c); });
  }

  // 球和它的影子
  const b = put(new THREE.SphereGeometry(BALL_R, 28, 18), new THREE.MeshStandardMaterial({ color: '#f4f7ff', roughness: 0.16, metalness: 0.55, emissive: '#aab6d8', emissiveIntensity: 0.35 }), 0, BALL_R, 0);
  b.castShadow = false;
  const shade = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * 1.15, 20), new THREE.MeshBasicMaterial({ color: '#1c1240', transparent: true, opacity: 0.4, depthWrite: false }));
  shade.rotation.x = -PI / 2;
  shade.renderOrder = 2;
  g.add(b, shade);

  mergeStatic(still);
  g.add(still);
  return { group: g, ball: b, shade, flippers, setFlipper, plunger, spring, gate, spinner: rim, bumpers, lanes, cards, slings, holeGlow, star, bulbs, wheel: wf.again, score: sf.again };
}

/** 遊樂園的小攤位（2026-12-28 換掉右邊的「？」攤位，佔的地方差不多大） */
export function makePinBooth(tag, text) {
  const g = new THREE.Group();
  g.add(cyl(1.5, 1.6, 0.22, '#fff7ee', 0, 0.11, 0), cyl(1.25, 1.25, 0.06, '#e6dcff', 0, 0.25, 0));
  const t = new THREE.Group();
  t.position.set(0, 1.12, 0.1);
  t.rotation.x = 0.2;
  t.add(box(1.4, 0.3, 1.9, '#8a5fd0', 0, 0, 0), box(1.22, 0.02, 1.72, '#4a55c4', 0, 0.16, 0));
  for (const s of [-1, 1]) t.add(box(0.1, 0.14, 1.9, GOLD, s * 0.66, 0.2, 0));
  t.add(box(1.4, 0.14, 0.1, GOLD, 0, 0.2, 0.92));
  for (const [x, z, k] of [[-0.3, -0.45, '#ff7bb0'], [0.3, -0.45, '#ff9d3c'], [0, -0.1, '#3fc58f']]) t.add(cyl(0.14, 0.17, 0.16, '#ffffff', x, 0.24, z, 18), cyl(0.18, 0.15, 0.07, k, x, 0.35, z, 18));
  for (const s of [-1, 1]) { const f = box(0.34, 0.07, 0.1, '#ff4f74', s * 0.24, 0.22, 0.66); f.rotation.y = s * 0.42; t.add(f); }
  t.add(ball(0.08, '#ffffff', 0.12, 0.25, 0.28));
  g.add(t);
  for (const [x, z] of [[-0.58, 0.8], [0.58, 0.8], [-0.58, -0.6], [0.58, -0.6]]) g.add(cyl(0.06, 0.08, 0.9, '#c9b2ff', x, 0.68, z, 10));
  g.add(box(2.1, 1, 0.24, '#7a52c4', 0, 2.2, -0.85));
  for (const s of [-1, 1]) g.add(cyl(0.2, 0.24, 2.75, '#fff0f8', s * 1.12, 1.6, -0.85, 18), cyl(0.01, 0.32, 0.5, '#ff7fb2', s * 1.12, 3.2, -0.85, 18), ball(0.07, GOLD, s * 1.12, 3.48, -0.85));
  for (let i = 0; i < 5; i++) g.add(box(0.24, 0.2, 0.24, i % 2 ? '#ff9cc4' : '#7a52c4', -0.8 + i * 0.4, 2.78, -0.85), ball(0.05, lit(RB[i]), -0.8 + i * 0.4, 1.78, -0.7));
  mergeStatic(g);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 0.56), new THREE.MeshBasicMaterial({ toneMapped: false, map: textTexture(text, { fg: '#7a2950', bg: '#fff7ea', w: 560, h: 160, size: 84 }) }));
  p.position.set(0, 2.25, -0.72);
  g.add(p);
  g.traverse((o) => { o.userData.gwAction = tag; });
  return g;
}
