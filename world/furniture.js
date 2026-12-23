// world/furniture.js
// 小木屋的六樣家具（書桌椅、床、沙發、沙發桌、廚房、浴室），每一樣 5 種造型 × 4 組顏色（2026-12-23 家長 ok，全部自己拼的）。
//   造型：country 鄉村木頭、palace 公主宮廷（金邊、彎腳）、simple 簡約白木（細腳）、ocean 海洋貝殼（貝殼、珍珠）、candy 糖果圓圓（圓角、棒棒糖）。
//   顏色 c：[本體, 布, 深色或邊, 裝飾]，寫在 config/home.json 的 styles.furniture。
// 家具本身的 +z 是正面，原點在地上中間，大小照 { w, d } 公尺。零件做好以後合併成幾個（world/merge.js），書桌上的書會動、不合併。
import * as THREE from 'three';
import { smoothMat } from './buildings.js';
import { mergeStatic, freeMerged } from './merge.js';
import { makeBook } from './room3d.js';
import { DESK_GEO } from '../engine/reading.js';
import { FUN_GEO } from '../engine/home-fun.js';
import { kitchenGeo } from '../engine/cook.js';
import { bathGeo } from '../engine/bath.js';
import { makeCurtain } from './bath3d.js';

const TAU = Math.PI * 2;
const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const PLAIN = { w: '#ffffff', metal: '#cfd8dc', water: '#b3e5fc', black: '#455a64' };
const GEM = '#ff5c8a';
const DUCK = '#ffd166';

/** 一種造型的零件：圓角方塊、腳、把手、椅背、花邊、貝殼、棒棒糖…。m 是顏色代號（a 本體、b 布、d 深色、g 裝飾、w 白…）或色碼 */
function kit(style, colors) {
  const [a, b, d, g] = colors;
  const pal = { a, b, d, g, ...PLAIN };
  const gold = (k) => style === 'palace' && (k === 'd' || k === 'g');
  const rough = (k) => (k === 'b' ? 0.95 : style === 'candy' ? 0.35 : gold(k) ? 0.32 : style === 'ocean' && k === 'g' ? 0.2 : 0.65);
  const mat = (k, extra) => smoothMat(pal[k] || k, { roughness: rough(k), metalness: gold(k) ? 0.45 : k === 'metal' ? 0.4 : 0, ...extra });
  const R = { country: 0.015, palace: 0.045, simple: 0.02, ocean: 0.06, candy: 0.1 }[style] ?? 0.02;
  let G = new THREE.Group();
  const add = (geo, m, x, y, z, extra) => {
    const o = new THREE.Mesh(geo, mat(m, extra));
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    G.add(o);
    return o;
  };
  /** 圓角長方形 */
  const roundRect = (w, h, r) => {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return s;
  };
  /** 把形狀擠出厚度 t，前後中間對齊 z = 0 */
  const slab = (shape, t, bevel, o = {}) => {
    const bv = Math.min(bevel, t * 0.45);
    const depth = Math.max(0.001, t - bv * 2);
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bv > 0.001, bevelSize: 0, bevelThickness: bv, bevelSegments: 3, curveSegments: 10, ...o });
    geo.translate(0, 0, -depth / 2);
    return geo;
  };
  /** 圓角方塊：從最薄的那一邊擠出來，邊緣倒圓 */
  const box = (w, h, dd, m, x, y, z, r = R) => {
    const t = Math.min(w, h, dd);
    r = Math.min(r, t * 0.46);
    if (r < 0.012) return add(new THREE.BoxGeometry(w, h, dd), m, x, y, z);
    const [A, B, T, turn] = t === h ? [w, dd, h, 'x'] : t === dd ? [w, h, dd, ''] : [dd, h, w, 'y'];
    const geo = slab(roundRect(A - r * 2, B - r * 2, Math.max(0.001, Math.min(r, (Math.min(A, B) - r * 2) * 0.45))), T, r, { bevelSize: r, bevelSegments: 4, curveSegments: 6 });
    if (turn === 'x') geo.rotateX(Math.PI / 2);
    if (turn === 'y') geo.rotateY(Math.PI / 2);
    return add(geo, m, x, y, z);
  };
  const cyl = (r1, r2, h, m, x, y, z, n = 20) => add(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z);
  const ball = (r, m, x, y, z) => add(new THREE.SphereGeometry(r, 18, 14), m, x, y, z);
  const ring = (r, t, m, x, y, z) => add(new THREE.TorusGeometry(r, t, 8, 20), m, x, y, z);
  const lathe = (pts, m, x, y, z) => add(new THREE.LatheGeometry(pts.map(([r, h]) => V2(r, h)), 20), m, x, y, z);
  const tube = (pts, r, m, x, y, z, seg = 16) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 8), m, x, y, z);

  /** 貝殼：扇形，一條一條的稜（m2 是間隔的顏色） */
  const shell = (r, m, x, y, z, t = 0.05, m2 = '') => {
    for (let i = 0; i < 7; i++) {
      const q = (i - 3) * 0.36;
      const geo = new THREE.CapsuleGeometry(r * 0.17, r * 0.8, 6, 12);
      geo.translate(0, r * 0.5, 0);
      const o = add(geo, m2 && i % 2 ? m2 : m, x, y, z);
      o.rotation.z = -q;
      o.scale.set(1, 1 - Math.abs(q) * 0.12, t / (r * 0.34));
    }
    ball(r * 0.2, m2 || m, x, y + r * 0.04, z).scale.z = t / (r * 0.4);
  };
  /** 棒棒糖：白色圓片加漩渦 */
  const swirl = (r, x, y, z) => {
    cyl(r, r, 0.03, 'w', x, y, z, 28).rotation.x = Math.PI / 2;
    const pts = [];
    for (let i = 0; i <= 60; i++) { const q = (i / 60) * TAU * 2.2; const k = (r * 0.92 * i) / 60; pts.push(V3(Math.cos(q) * k, Math.sin(q) * k, 0)); }
    tube(pts, r * 0.12, 'd', x, y, z + 0.016, 90);
  };
  const heartGem = (x, y, z, r) => {
    for (const s of [1, -1]) ball(r, GEM, x + s * r * 0.6, y, z);
    add(new THREE.ConeGeometry(r * 1.35, r * 2, 16), GEM, x, y - r * 1.05, z).rotation.x = Math.PI;
  };
  /** 一隻腳：高 h，sx、sz 是往外的方向，k 是粗細 */
  const leg = (h, x, z, sx = 1, sz = 1, k = 1) => {
    if (style === 'palace') {
      tube([[0, h], [0.045, h * 0.72], [0, h * 0.35], [0.05, 0.03]].map(([o, y]) => V3(o * sx * 0.9, y, o * sz * 0.9)), 0.03 * k, 'd', x, 0, z);
      ball(0.045 * k, 'd', x + 0.045 * sx, 0.04, z + 0.045 * sz);
      ball(0.05 * k, 'd', x, h - 0.02, z);
    } else if (style === 'simple') {
      cyl(0.028 * k, 0.017 * k, h, 'd', x + sx * 0.03, h / 2, z + sz * 0.03, 14).rotation.set(-sz * 0.1, 0, sx * 0.1);
    } else if (style === 'ocean') { // 一顆一顆珍珠
      const n = Math.max(1, Math.round(h / 0.095));
      for (let i = 0; i < n; i++) ball((h / n) * 0.56, i % 2 ? 'g' : 'd', x, (h / n) * (i + 0.5), z);
    } else if (style === 'candy') { // 拐杖糖
      cyl(0.045 * k, 0.045 * k, h, 'w', x, h / 2, z);
      for (let i = 0; i < h / 0.09; i++) ring(0.044 * k, 0.013, 'd', x, 0.045 + i * 0.09, z).rotation.x = Math.PI / 2 - 0.35;
      ball(0.062 * k, 'd', x, 0.05, z);
    } else box(0.08 * k, h, 0.08 * k, 'd', x, h / 2, z);
  };
  /** 四隻腳：中間在 (cx, cz)，左右 w、前後 dd */
  const legs = (h, w, dd, k = 1, cx = 0, cz = 0) => { for (const sx of [1, -1]) for (const sz of [1, -1]) leg(h, cx + (sx * w) / 2, cz + (sz * dd) / 2, sx, sz, k); };
  /** 抽屜、櫃子的把手 */
  const knob = (x, y, z) => {
    if (style === 'palace') { ball(0.024, 'g', x, y, z); ring(0.04, 0.009, 'g', x, y - 0.035, z + 0.005); }
    else if (style === 'simple') box(0.14, 0.014, 0.022, 'd', x, y, z, 0.005);
    else if (style === 'ocean') shell(0.06, 'g', x, y - 0.03, z, 0.03);
    else if (style === 'candy') ring(0.032, 0.016, 'g', x, y, z);
    else ball(0.025, 'g', x, y, z);
  };
  /** 前面的花邊：寬 w */
  const trim = (w, x, y, z) => {
    if (style === 'palace') box(w, 0.028, 0.028, 'd', x, y, z, 0.012);
    else if (style === 'country') box(w, 0.03, 0.02, 'd', x, y, z);
    else if (style === 'ocean' || style === 'candy') {
      const candy = style === 'candy';
      const n = Math.round(w / (candy ? 0.13 : 0.09));
      for (let i = 0; i < n; i++) ball(candy ? 0.03 : 0.024, candy ? ['d', 'g', 'w'][i % 3] : 'g', x - w / 2 + (w / n) * (i + 0.5), y, z);
    }
  };
  /** 椅背、床頭板：寬 w、高 h、厚 t，底邊在 y */
  const back = (w, h, t, x, y, z) => {
    if (style === 'palace') {
      const crown = (k) => {
        const s = new THREE.Shape();
        const W = w / 2 - k, H = h - k;
        s.moveTo(-W, k); s.lineTo(-W, H * 0.68);
        s.bezierCurveTo(-W, H * 0.86, -W * 0.62, H * 0.72, -W * 0.45, H * 0.86);
        s.bezierCurveTo(-W * 0.3, H, -W * 0.12, H * 0.92, 0, H * 1.08);
        s.bezierCurveTo(W * 0.12, H * 0.92, W * 0.3, H, W * 0.45, H * 0.86);
        s.bezierCurveTo(W * 0.62, H * 0.72, W, H * 0.86, W, H * 0.68);
        s.lineTo(W, k); s.closePath();
        return s;
      };
      add(slab(crown(0), t, 0.012), 'd', x, y, z);
      add(slab(crown(0.035), t + 0.03, 0.012), 'a', x, y, z);
      add(slab(crown(Math.min(0.11, w * 0.14)), t + 0.06, 0.02), 'b', x, y, z);
      ball(0.045, 'g', x, y + h * 1.08, z);
      heartGem(x, y + h * 0.9, z + t / 2 + 0.035, 0.03);
    } else if (style === 'simple') {
      box(w, h * 0.62, t * 0.7, 'b', x, y + h * 0.66, z, 0.03);
      for (const s of [1, -1]) cyl(0.016, 0.016, h * 0.9, 'd', x + s * (w / 2 - 0.07), y + h * 0.45, z - t * 0.4);
    } else if (style === 'ocean') {
      const n = Math.max(5, Math.round(w / 0.17) | 1);
      const r = (w / n) * 0.62;
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) / ((n - 1) / 2);
        const L = h * (1.06 - 0.4 * u * u);
        const px = x + u * (w / 2 - r * 0.8);
        add(new THREE.CapsuleGeometry(r, Math.max(0.01, L - r * 2), 8, 14), i % 2 ? 'b' : 'a', px, y + L / 2, z).scale.z = t / (r * 1.5);
        ball(0.03, 'g', px, y + L + 0.01, z);
      }
    } else if (style === 'candy') {
      const n = Math.max(2, Math.round(w / 0.5));
      const W = w / 2, st = w / n;
      const s = new THREE.Shape();
      s.moveTo(-W, 0); s.lineTo(-W, h * 0.55);
      for (let i = 0; i < n; i++) s.absarc(-W + st * (i + 0.5), h * 0.55, st / 2, Math.PI, 0, true);
      s.lineTo(W, 0); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: t * 0.5, bevelEnabled: true, bevelSize: 0.03, bevelThickness: t * 0.35, bevelSegments: 5, curveSegments: 20 });
      geo.translate(0, 0, -t * 0.25);
      add(geo, 'a', x, y, z);
      for (let i = 0; i < n; i++) swirl(st * 0.3, -W + st * (i + 0.5) + x, y + h * 0.55, z + t * 0.62);
    } else {
      for (const s of [1, -1]) box(0.09, h, t * 1.3, 'd', x + s * (w / 2 - 0.045), y + h / 2, z);
      const n = Math.max(3, Math.round(w / 0.28));
      const pw = (w - 0.18) / n;
      for (let i = 0; i < n; i++) box(pw - 0.02, h * 0.72, t * 0.6, 'a', x - (w - 0.18) / 2 + pw * (i + 0.5), y + h * 0.5, z);
      box(w - 0.1, 0.09, t, 'a', x, y + h * 0.9, z);
    }
  };
  /** 會動的一塊（取名字才不會被合併）：fn 裡面做的零件都放進去 */
  const into = (name, x, y, z, fn) => {
    const main = G;
    G = new THREE.Group();
    G.name = name;
    G.position.set(x, y, z);
    main.add(G);
    fn();
    G = main;
  };
  return { G, into, style, pal, add, box, cyl, ball, lathe, leg, legs, knob, trim, back, shell, swirl };
}

const MAKE = {
  /** 書桌和椅子：尺寸照 engine/reading.js 的 DESK_GEO，小公主才坐得下 */
  desk(k, w, d) {
    const D = DESK_GEO;
    const z0 = -d / 2 + 0.08;
    const td = D.edgeZ - z0, tz = (D.edgeZ + z0) / 2, tw = w * 0.92;
    k.box(tw, 0.075, td, 'a', 0, D.top - 0.037, tz);
    k.trim(tw - 0.06, 0, D.top - 0.04, D.edgeZ + 0.005);
    for (const sz of [1, -1]) k.leg(D.top - 0.07, -tw / 2 + 0.1, tz + sz * (td / 2 - 0.1), -1, sz);
    // 右邊的抽屜櫃
    const dx = tw / 2 - 0.24, lift = k.style === 'country' ? 0.03 : 0.13;
    k.box(0.44, D.top - 0.08 - lift, td - 0.08, 'a', dx, (D.top - 0.08 + lift) / 2, tz);
    if (lift > 0.1) k.legs(lift, 0.32, td - 0.24, 0.9, dx, tz);
    for (let i = 0; i < 3; i++) {
      const y = lift + 0.13 + (i * (D.top - 0.12 - lift)) / 3;
      k.box(0.36, (D.top - 0.2 - lift) / 3, 0.035, i % 2 && k.style !== 'simple' ? 'b' : 'a', dx, y, D.edgeZ - 0.04, 0.012);
      k.knob(dx, y, D.edgeZ - 0.01);
    }
    k.box(tw - 0.5, 0.3, 0.04, 'a', -0.2, D.top - 0.25, z0 + 0.05); // 後面的擋板
    // 檯燈、一疊書
    const lx = -tw / 2 + 0.2, lz = z0 + 0.2;
    k.cyl(0.1, 0.11, 0.03, 'd', lx, D.top + 0.015, lz);
    k.cyl(0.014, 0.014, 0.36, 'd', lx, D.top + 0.2, lz);
    k.add(new THREE.CylinderGeometry(k.style === 'candy' ? 0.1 : 0.05, 0.16, 0.17, 24, 1, true), 'g', lx, D.top + 0.42, lz, { side: THREE.DoubleSide, emissive: k.pal.g, emissiveIntensity: 0.35 });
    [['b', 0.34, 0.06], ['d', 0.31, -0.08], ['g', 0.29, 0.12]].forEach(([c, bw, a], i) => { k.box(bw, 0.05, 0.23, c, 0.5, D.top + 0.028 + i * 0.053, z0 + 0.24, 0.008).rotation.y = a; });
    // 椅子（面向書桌）
    const cz = D.chairZ + 0.02;
    k.box(0.62, 0.06, 0.56, 'a', 0, D.seat - 0.08, cz);
    k.box(0.57, 0.06, 0.51, 'b', 0, D.seat - 0.03, cz, 0.03);
    k.legs(D.seat - 0.1, 0.5, 0.44, 0.85, 0, cz);
    k.back(0.6, 0.62, 0.06, 0, D.seat - 0.02, cz + 0.29);
  },
  /** 床：3×4 格，棉被的高度照 FUN_GEO，小公主在上面跳、躺、滾（2026-12-23 變大） */
  bed(k, w, d) {
    const bw = w * 0.9, bd = d * 0.92, y = FUN_GEO.bed.top - 0.48;
    k.legs(y, bw - 0.2, bd - 0.2, 1.2);
    k.box(bw, 0.26, bd, 'a', 0, y + 0.13, 0);
    k.box(bw - 0.1, 0.2, bd - 0.18, 'w', 0, y + 0.33, 0, 0.07); // 床墊
    k.back(bw, 1.05, 0.1, 0, y, -bd / 2 + 0.02);
    k.box(bw, 0.36, 0.09, 'a', 0, y + 0.2, bd / 2); // 床尾板
    k.trim(bw - 0.1, 0, y + 0.32, bd / 2 + 0.055);
    for (const s of [1, -1]) k.box(bw * 0.37, 0.15, 0.42, s > 0 ? 'w' : 'b', s * bw * 0.22, y + 0.5, -bd / 2 + 0.42, 0.07); // 枕頭
    k.box(bw - 0.02, 0.13, bd * 0.62, 'b', 0, y + 0.41, bd * 0.14, 0.06); // 棉被
    k.box(bw, 0.14, 0.24, 'w', 0, y + 0.42, bd * 0.14 - bd * 0.31 + 0.1, 0.06);
    if (k.style === 'candy') for (const s of [1, -1]) k.swirl(0.13, s * bw * 0.3, y + 0.2, bd / 2 + 0.05);
    if (k.style === 'ocean') k.shell(0.24, 'g', 0, y + 0.08, bd / 2 + 0.07, 0.06, 'b');
  },
  /** 沙發：4×2 格，坐墊的高度照 FUN_GEO（2026-12-23 變大，躺得下小公主） */
  sofa(k, w, d) {
    const sw = w * 0.92, sd = d * 0.85, y = FUN_GEO.sofa.seat - 0.385;
    k.legs(y, sw - 0.24, sd - 0.2, 1.1);
    k.box(sw, 0.24, sd, 'a', 0, y + 0.12, 0);
    k.back(sw, 0.82, 0.16, 0, y + 0.06, -sd / 2 + 0.1);
    for (const s of [1, -1]) { // 扶手
      const x = s * (sw / 2 - 0.1);
      k.box(0.2, 0.46, sd, 'a', x, y + 0.27, 0.02);
      if (k.style === 'candy') k.cyl(0.14, 0.14, sd + 0.02, 'd', x, y + 0.5, 0.02).rotation.x = Math.PI / 2;
      if (k.style === 'palace') { k.cyl(0.12, 0.12, sd + 0.02, 'b', x, y + 0.5, 0.02).rotation.x = Math.PI / 2; k.ball(0.05, 'd', x, y + 0.5, sd / 2 + 0.03); }
      if (k.style === 'ocean') k.shell(0.2, 'g', x, y + 0.24, sd / 2 + 0.03, 0.05);
    }
    const cw = (sw - 0.42) / 3;
    for (let i = 0; i < 3; i++) k.box(cw - 0.02, 0.15, sd - 0.24, 'b', -sw / 2 + 0.21 + cw * (i + 0.5), y + 0.31, 0.08, 0.06); // 坐墊
    k.trim(sw - 0.1, 0, y + 0.1, sd / 2 + 0.01);
    k.box(0.36, 0.36, 0.13, 'g', -sw / 2 + 0.5, y + 0.55, -sd / 2 + 0.34, 0.06).rotation.set(-0.2, 0.1, 0.12); // 抱枕
    k.box(0.34, 0.34, 0.13, 'd', sw / 2 - 0.5, y + 0.54, -sd / 2 + 0.34, 0.06).rotation.set(-0.2, -0.1, -0.1);
  },
  coffee(k, w, d) {
    const tw = w * 0.74, td = d * 0.64;
    const round = k.style === 'candy' || k.style === 'ocean';
    if (round) k.cyl(td / 2, td / 2 - 0.02, 0.07, 'a', 0, 0.42, 0, 40).scale.x = tw / td;
    else { k.box(tw, 0.06, td, 'a', 0, 0.42, 0); k.trim(tw - 0.06, 0, 0.41, td / 2 + 0.005); }
    k.legs(0.39, tw - 0.26, td - 0.2);
    k.cyl(0.05, 0.04, 0.09, 'w', -tw * 0.22, 0.5, 0.02); // 杯子、花瓶和花
    k.lathe([[0, 0], [0.05, 0], [0.07, 0.07], [0.035, 0.15], [0.045, 0.19]], 'd', tw * 0.2, 0.455, 0);
    for (const [x, y, c] of [[0, 0.27, 'b'], [-0.06, 0.23, 'g'], [0.06, 0.23, 'b']]) k.ball(0.05, c, tw * 0.2 + x, 0.455 + y, 0);
  },
  /** 廚房：尺寸照 engine/cook.js 的 kitchenGeo，冰箱門會開（fridge-door）、裡面有一排蛋（fridge-egg 是拿走的那一顆） */
  kitchen(k, w, d) {
    const simple = k.style === 'simple';
    const geo = kitchenGeo({ w, d });
    const { kd, kz, cw, cx, front } = geo;
    const y = 0.1;
    k.legs(y, cw - 0.2, kd - 0.2, 0.9, cx, kz);
    k.box(cw, 0.76, kd, 'a', cx, y + 0.38, kz);
    k.box(cw + 0.05, 0.06, kd + 0.05, simple ? 'd' : 'w', cx, geo.top - 0.03, kz, 0.02); // 檯面
    k.trim(cw, cx, 0.84, front + 0.02);
    for (let i = 0; i < 3; i++) {
      const x = cx - cw / 2 + (cw / 3) * (i + 0.5);
      k.box(cw / 3 - 0.07, 0.58, 0.035, simple ? 'a' : 'b', x, y + 0.36, front + 0.005, 0.015);
      k.knob(x + (simple ? 0 : cw / 6 - 0.12), y + 0.56, front + 0.03);
    }
    // 水槽、爐子、鍋子
    k.box(0.5, 0.03, 0.36, 'metal', cx - cw * 0.25, 0.905, kz, 0.01);
    k.box(0.4, 0.02, 0.27, 'water', cx - cw * 0.25, 0.918, kz, 0.008);
    k.cyl(0.014, 0.014, 0.22, 'metal', cx - cw * 0.25, 1.0, kz - 0.2);
    for (const q of [geo.pot, geo.stove]) k.cyl(0.1, 0.1, 0.025, 'black', q.x, 0.92, q.z);
    k.cyl(0.12, 0.1, 0.11, 'd', geo.pot.x, 0.99, geo.pot.z);
    k.cyl(0.125, 0.125, 0.02, 'g', geo.pot.x, 1.055, geo.pot.z);
    // 上面的吊櫃
    k.box(cw, 0.55, 0.34, 'a', cx, 1.75, -d / 2 + 0.17);
    for (let i = 0; i < 3; i++) {
      const x = cx - cw / 2 + (cw / 3) * (i + 0.5);
      k.box(cw / 3 - 0.07, 0.42, 0.03, simple ? 'a' : 'b', x, 1.75, -d / 2 + 0.35, 0.012);
      k.knob(x, 1.62, -d / 2 + 0.375);
    }
    k.trim(cw, cx, 2.03, -d / 2 + 0.33);
    // 冰箱：五片板子圍起來，裡面有架子和吃的
    const F = geo.fridge;
    const fx = F.x, fw = F.w, body = simple ? 'b' : 'a', y0 = F.y - F.h / 2, y1 = F.y + F.h / 2, zc = kz - 0.03, dd = kd - 0.06;
    for (const s of [1, -1]) k.box(0.05, F.h, dd, body, fx + s * (fw / 2 - 0.025), F.y, zc, 0.012);
    for (const yy of [y0 + 0.03, y1 - 0.03]) k.box(fw, 0.06, dd, body, fx, yy, zc, 0.012);
    k.box(fw - 0.02, F.h - 0.02, 0.05, '#eef8ff', fx, F.y, -d / 2 + 0.025);
    for (const yy of [0.5, 0.85, 1.22, 1.55]) k.box(fw - 0.1, 0.025, dd - 0.06, '#d4ecf7', fx, yy, zc);
    const fz = geo.egg.z;
    for (let i = 1; i < 5; i++) k.ball(0.05, '#fff1dc', geo.egg.x + i * 0.1, geo.egg.y, fz).scale.y = 1.25;
    k.cyl(0.05, 0.05, 0.24, 'w', fx - 0.2, 0.985, fz - 0.06);
    k.cyl(0.05, 0.05, 0.24, '#8ecbf0', fx - 0.07, 0.985, fz - 0.06);
    k.ball(0.09, '#ef5350', fx + 0.14, 0.95, fz - 0.06);
    k.ball(0.09, '#8bc34a', fx + 0.2, 0.6, fz - 0.08);
    k.ball(0.09, '#ffa726', fx - 0.02, 0.6, fz - 0.06);
    k.ball(0.09, '#8bc34a', fx - 0.2, 0.6, fz - 0.1);
    k.cyl(0.12, 0.12, 0.09, '#ffd166', fx - 0.1, 1.607, fz - 0.12);
    k.box(0.2, 0.1, 0.14, '#ffb3cb', fx + 0.17, 1.612, fz - 0.1);
    const egg = k.ball(0.05, '#fff1dc', geo.egg.x, geo.egg.y, fz);
    egg.scale.y = 1.25;
    egg.name = 'fridge-egg';
    // 冰箱門：右邊是鉸鏈，把手在左邊
    k.into('fridge-door', F.hinge, 0, front, () => {
      k.box(fw, F.h, 0.06, body, -fw / 2, F.y, -0.028, k.style === 'candy' ? 0.028 : 0.02);
      k.box(fw - 0.04, 0.02, 0.02, 'd', -fw / 2, 1.22, 0.005, 0.004);
      for (const yy of [1.5, 0.95]) k.box(0.04, 0.3, 0.05, 'g', F.handle - F.hinge, yy, 0.03, 0.018);
      if (k.style === 'ocean') k.shell(0.17, 'g', -fw / 2 + 0.05, 1.4, 0.03, 0.05);
      if (k.style === 'candy') k.swirl(0.14, -fw / 2 + 0.08, 1.52, 0.02);
    });
    if (k.style === 'palace') k.back(fw * 0.7, 0.22, 0.05, fx, 1.82, kz + 0.1);
  },
  /** 浴室：浴缸和門簾桿的尺寸照 engine/bath.js 的 bathGeo，門簾另外做（makeFurniture） */
  bath(k, w, d) {
    k.box(w * 0.97, 0.04, d * 0.97, 'b', 0, 0.02, 0, 0.004); // 地墊：比地板高一點，才不會閃
    const country = k.style === 'country';
    const { bw, bd, bx, bz, y, rail } = bathGeo({ w, d }, country);
    if (!country) k.legs(y, bw - 0.4, bd - 0.3, 1.2, bx, bz);
    k.box(bw, 0.5, bd, k.style === 'simple' ? 'w' : 'a', bx, y + 0.25, bz, country ? 0.02 : 0.2);
    k.box(bw + 0.04, 0.06, bd + 0.04, 'w', bx, y + 0.5, bz, 0.028);
    k.box(bw - 0.16, 0.04, bd - 0.16, 'water', bx, y + 0.515, bz, 0.015);
    k.trim(bw - 0.2, bx, y + 0.42, bz + bd / 2 + 0.02);
    if (k.style === 'ocean') k.shell(0.25, 'g', bx, y + 0.1, bz + bd / 2 + 0.03, 0.06, 'b');
    if (k.style === 'candy') k.swirl(0.14, bx, y + 0.24, bz + bd / 2 + 0.01);
    for (const [x, z, r] of [[0.3, 0.05, 0.09], [0.2, -0.12, 0.07], [0.42, -0.06, 0.06]]) k.ball(r, 'w', bx + x, y + 0.54, bz + z); // 泡泡
    k.ball(0.075, DUCK, bx - 0.5, y + 0.6, bz); // 小黃鴨
    k.ball(0.05, DUCK, bx - 0.45, y + 0.69, bz);
    k.cyl(0.02, 0.02, 0.25, k.style === 'palace' ? 'd' : 'metal', bx - bw / 2 + 0.13, y + 0.62, bz - bd / 2 + 0.08);
    // 門簾桿：四根柱子、四根橫桿
    const pole = k.style === 'palace' || k.style === 'country' ? 'g' : k.style === 'simple' ? 'metal' : 'd';
    const rw = rail.x1 - rail.x0, rd = rail.z1 - rail.z0;
    for (const x of [rail.x0, rail.x1]) {
      for (const z of [rail.z0, rail.z1]) { k.cyl(0.022, 0.022, rail.top, pole, x, rail.top / 2, z, 14); k.ball(0.04, pole, x, rail.top + 0.02, z); }
      k.cyl(0.018, 0.018, rd, pole, x, rail.top, (rail.z0 + rail.z1) / 2, 12).rotation.x = Math.PI / 2;
    }
    for (const z of [rail.z0, rail.z1]) k.cyl(0.018, 0.018, rw, pole, (rail.x0 + rail.x1) / 2, rail.top, z, 12).rotation.z = Math.PI / 2;
    // 馬桶
    const tx = w / 2 - 0.38, tz = -d / 2 + 0.42;
    k.box(0.42, 0.4, 0.2, 'w', tx, 0.62, tz - 0.2, 0.05);
    k.lathe([[0, 0], [0.15, 0], [0.12, 0.15], [0.2, 0.36], [0.2, 0.4]], 'w', tx, 0, tz + 0.05);
    k.cyl(0.215, 0.215, 0.05, 'd', tx, 0.42, tz + 0.05, 28);
    // 洗手台
    const sx = w / 2 - 0.38, sz = d / 2 - 0.38;
    k.box(0.5, 0.5, 0.38, 'a', sx, 0.45, sz);
    k.legs(0.2, 0.36, 0.24, 0.8, sx, sz);
    k.lathe([[0.1, 0], [0.24, 0.1], [0.25, 0.13], [0.2, 0.1], [0.02, 0.04]], 'w', sx, 0.71, sz);
    k.knob(sx, 0.5, sz + 0.2);
    k.cyl(0.014, 0.014, 0.18, 'metal', sx, 0.86, sz - 0.16);
    k.box(0.7, 0.035, 0.45, 'g', bx, 0.055, bz + bd / 2 + 0.42, 0.016);
  },
};

/** 家具模型。look：{ m: 造型, c: [4 個顏色] }（config/home.json 的 styles.furniture 其中一種）；size：{ w, d } 公尺（沒轉之前） */
export function makeFurniture(code, look, size = { w: 1, d: 1 }) {
  const c = Array.isArray(look?.c) && look.c.length >= 4 ? look.c : ['#b07744', '#f48fb1', '#7b4a26', '#ffd166'];
  const k = kit(look?.m || 'country', c);
  (MAKE[code] || MAKE.coffee)(k, size.w, size.d);
  const g = mergeStatic(k.G);
  if (code === 'desk') { // 桌上的書：看書時小公主拿起來翻（world/play-mode.js），不能合併
    const book = makeBook({ pinkDark: c[2] });
    book.group.name = 'desk-book';
    book.group.position.set(0, DESK_GEO.top + 0.02, DESK_GEO.edgeZ - 0.22);
    book.group.rotation.x = -Math.PI / 2;
    g.add(book.group);
    g.userData.book = book;
  }
  if (code === 'bath') { // 門簾會拉開，不能合併
    const geo = bathGeo(size, (look?.m || 'country') === 'country');
    g.add(makeCurtain(geo, c[1]));
    g.userData.bathGeo = geo;
  }
  g.userData.furniture = code;
  g.userData.look = look?.code || '';
  g.userData.colors = c;
  return g;
}

/**
 * 面板上的家具小圖：另外開一個小畫布，一格畫一張（不會卡住），畫好叫 done(網址)。同一種只畫一次。
 * 回傳 { get(家具, 樣式, size, done) 有畫過就直接給網址、沒有就排隊回傳 '', stop() 不畫了、把小畫布關掉 }
 */
export function createFurniturePics(W = 176, H = 116) {
  const urls = new Map();
  let queue = [];
  let ren = null, scene = null, cam = null, timer = 0;
  function boot() {
    ren = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    ren.setSize(W, H, false);
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#e8dccb', 2.2));
    const sun = new THREE.DirectionalLight('#fff4e2', 1.8);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  }
  function draw({ code, look, size, key, done }) {
    if (!ren) boot();
    const g = makeFurniture(code, look, size);
    g.rotation.y = -0.4;
    scene.add(g);
    const b = new THREE.Box3().setFromObject(g);
    const mid = b.getCenter(V3(0, 0, 0));
    const r = b.getSize(V3(0, 0, 0)).length() / 2;
    const far = (r / Math.sin((15 * Math.PI) / 180)) * 0.84;
    cam.position.set(mid.x, mid.y + far * 0.42, mid.z + far * 0.91);
    cam.lookAt(mid);
    ren.render(scene, cam);
    const url = ren.domElement.toDataURL('image/png');
    scene.remove(g);
    freeMerged(g);
    urls.set(key, url);
    done?.(url);
  }
  function tick() {
    timer = 0;
    const job = queue.shift();
    if (job) { try { draw(job); } catch (err) { console.error(err); queue = []; } }
    if (queue.length) timer = requestAnimationFrame(tick);
  }
  return {
    get(code, look, size, done) {
      const key = code + '|' + look.code;
      if (urls.has(key)) return urls.get(key);
      queue.push({ code, look, size, key, done });
      if (!timer) timer = requestAnimationFrame(tick);
      return '';
    },
    /** 換分頁：還沒畫的先不畫 */
    clear() { queue = []; },
    stop() { queue = []; cancelAnimationFrame(timer); timer = 0; ren?.dispose(); ren?.forceContextLoss?.(); ren = scene = cam = null; },
  };
}
