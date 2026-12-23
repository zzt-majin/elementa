// world/crafts.js
// 魔杖蓋的建築（2026-11-29 第 2 段；2026-12-01 家長確認示意圖精緻升級）：
//   盪鞦韆（圓角安全墊、斜撐與金球收頭、橫樑小彩旗、雙股繩環、圓邊木座）、
//   溜滑梯（白邊涼亭屋頂與柵欄護欄、圓管防滑梯、光澤圓邊滑道與緩衝尾）、
//   溜索（探險木塔斜撐與石柱腳、完整樓梯欄杆、雙層屋頂、金屬滑輪座與握把）。
// 互動掛點：seat / chute / zipTop / handle（裡面的 grips 是吊環）。橫樑、屋頂要多高在 engine/headroom.js（2026-12-22）。
// 顏色從 config/toys.json 的 craft.types[].colors 來；所有 LatheGeometry 由下往上排並相容 fake-three。
import * as THREE from 'three';
import { SWING_H, SWING_ROPE, SLIDE_ROOF, ZIP_LIFT, ZIP_ANCHOR, ZIP_GRIP } from '../engine/headroom.js';
import { smoothMat, shadeHex, mixHex, latheGeo, torusGeo, strutMesh, makeBuntingGarland } from './buildings.js';
import { makeVending } from './vending3d.js';
import { makeCabin } from './cabin3d.js'; // 小木屋（2026-12-16）
import { makeStation, makeCannonSite, makePortal } from './rides3d.js'; // 觀光纜車、人體大砲、傳送門（2026-12-23）
import { edgeK, maxK } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）

function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 從 (x1,y1) 到 (x2,y2) 的平滑圓柱（在 x-y 平面上斜的），z 固定 */
function legXY(r, x1, y1, x2, y2, z, material, segs = 12) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, segs), material, (x1 + x2) / 2, (y1 + y2) / 2, z);
  m.rotation.z = -Math.atan2(x2 - x1, y2 - y1);
  return m;
}

/** 從 (y1,z1) 到 (y2,z2) 的平滑圓柱（在 y-z 平面上斜的），x 固定 */
function legYZ(r, x, y1, z1, y2, z2, material, segs = 12) {
  const len = Math.hypot(z2 - z1, y2 - y1);
  const m = mesh(new THREE.CylinderGeometry(r, r, len, segs), material, x, (y1 + y2) / 2, (z1 + z2) / 2);
  m.rotation.x = Math.atan2(z2 - z1, y2 - y1);
  return m;
}

/** 圓角安全墊（雙層圓潤邊框＋柔和內墊，完全相容 fake-three） */
function makeSafetyPad(w, d, color) {
  const g = new THREE.Group();
  const r = Math.min(0.42, w * 0.22, d * 0.22);
  const h = 0.065;
  const rimM = smoothMat(shadeHex(color, 0.92), { roughness: 0.85 });
  const padM = smoothMat(mixHex(color, '#ffffff', 0.22), { roughness: 0.82 });

  const addRoundedLayer = (lw, ld, lr, lh, ly, material) => {
    const iw = Math.max(0.05, lw - lr * 2);
    const id = Math.max(0.05, ld - lr * 2);
    g.add(mesh(new THREE.BoxGeometry(iw, lh, ld), material, 0, ly, 0, false));
    g.add(mesh(new THREE.BoxGeometry(lw, lh, id), material, 0, ly, 0, false));
    const cyl = new THREE.CylinderGeometry(lr, lr, lh, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(mesh(cyl, material, sx * (iw / 2), ly, sz * (id / 2), false));
      }
    }
  };
  addRoundedLayer(w, d, r, h, h / 2, rimM);
  addRoundedLayer(w - 0.22, d - 0.22, Math.max(0.14, r - 0.1), 0.024, h + 0.008, padM);
  return g;
}

/** 柵欄護欄一段（從 p1 到 p2，固定高度 h，上下橫桿＋等距立柱） */
function makePicketRail(x1, z1, x2, z2, baseY, h, material, count = 5) {
  const g = new THREE.Group();
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.05) return g;
  const ry = Math.atan2(x2 - x1, z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;

  const topRail = mesh(new THREE.CylinderGeometry(0.036, 0.036, len + 0.04, 10), material, cx, baseY + h, cz);
  topRail.rotation.order = 'YXZ';
  topRail.rotation.y = ry;
  topRail.rotation.x = Math.PI / 2;
  g.add(topRail);

  const botRail = mesh(new THREE.CylinderGeometry(0.026, 0.026, len, 8), material, cx, baseY + 0.09, cz);
  botRail.rotation.order = 'YXZ';
  botRail.rotation.y = ry;
  botRail.rotation.x = Math.PI / 2;
  g.add(botRail);

  const postGeo = new THREE.CylinderGeometry(0.024, 0.026, h - 0.08, 8);
  for (let i = 1; i <= count; i++) {
    const k = i / (count + 1);
    g.add(mesh(postGeo, material, x1 + (x2 - x1) * k, baseY + 0.09 + (h - 0.08) / 2, z1 + (z2 - z1) * k));
  }
  return g;
}

/** 盪鞦韆：1×3 格（寬 w、長 d 公尺），圓角安全墊、斜撐與金球收頭、橫樑小彩旗、雙股繩環、圓邊木座 */
export function makeSwing(c = {}, { w = 2, d = 6 } = {}) {
  const g = new THREE.Group();
  g.add(makeSafetyPad(w - 0.1, d - 0.1, c.base || '#f8bbd0'));

  const H = SWING_H;
  const zEnd = d / 2 - 0.4;
  const frameCol = c.frame || '#e2557a';
  const beamCol = c.beam || '#c43d63';
  const frameM = smoothMat(frameCol, { roughness: 0.48, metalness: 0.08 });
  const beamM = smoothMat(beamCol, { roughness: 0.44, metalness: 0.1 });
  const jointM = smoothMat(shadeHex(beamCol, 0.82), { roughness: 0.36, metalness: 0.25 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.25, metalness: 0.45 });
  const metalM = smoothMat('#d8dee6', { roughness: 0.28, metalness: 0.55 });
  const ropeM = smoothMat(c.rope || '#f4e4c1', { roughness: 0.84 });
  const seatCol = c.seat || '#4aa3df';
  const seatM = smoothMat(seatCol, { roughness: 0.52 });
  const seatEdgeM = smoothMat(shadeHex(seatCol, 0.85), { roughness: 0.56 });

  // 兩側 A 字支架＋水平加固橫桿＋頂端對角斜撐＋腳座
  for (const z of [-zEnd, zEnd]) {
    const sgn = Math.sign(z);
    g.add(legXY(0.072, -w * 0.42, 0.06, 0, H, z, frameM, 12));
    g.add(legXY(0.072, w * 0.42, 0.06, 0, H, z, frameM, 12));
    // 接地圓形腳套
    for (const sx of [-1, 1]) {
      g.add(mesh(new THREE.CylinderGeometry(0.10, 0.115, 0.12, 12), jointM, sx * w * 0.42, 0.09, z));
    }
    // A 字中段水平撐桿
    const midY = H * 0.46;
    const midX = w * 0.42 * (1 - midY / H);
    const bar = mesh(new THREE.CylinderGeometry(0.042, 0.042, midX * 2, 10), frameM, 0, midY, z);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    // 頂端連接套筒＋往橫樑內側延伸的斜撐
    g.add(mesh(new THREE.SphereGeometry(0.115, 12, 10), jointM, 0, H, z));
    g.add(strutMesh({ x: 0, y: H - 0.52, z }, { x: 0, y: H, z: z - sgn * 0.52 }, 0.042, frameM, 10));
    g.add(strutMesh({ x: -w * 0.10, y: H - 0.58, z }, { x: 0, y: H, z: z - sgn * 0.48 }, 0.032, frameM, 8));
    g.add(strutMesh({ x: w * 0.10, y: H - 0.58, z }, { x: 0, y: H, z: z - sgn * 0.48 }, 0.032, frameM, 8));
  }

  // 主橫樑＋兩端金球收頭
  const beamLen = zEnd * 2 + 0.44;
  const beam = mesh(new THREE.CylinderGeometry(0.088, 0.088, beamLen, 14), beamM, 0, H, 0);
  beam.rotation.x = Math.PI / 2;
  g.add(beam);
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 14), jointM, 0, H, s * (zEnd + 0.21)));
    const ring = mesh(torusGeo(0.096, 0.018, 8, 16), goldM, 0, H, s * (zEnd + 0.24));
    g.add(ring);
    g.add(mesh(new THREE.SphereGeometry(0.13, 14, 12), goldM, 0, H, s * (zEnd + 0.30)));
  }

  // 橫樑中段可愛小彩旗（懸掛在兩座鞦韆中間空白處，不會與繩索打架）
  g.add(makeBuntingGarland(
    { x: 0, y: H - 0.04, z: -zEnd * 0.2 },
    { x: 0, y: H - 0.04, z: zEnd * 0.2 },
    { sag: 0.16, count: 5, colors: ['#ffd166', '#ff8fb1', '#7ad3f0', '#9be07f', '#ffffff'], flagW: 0.13, flagH: 0.16 }
  ));

  // 兩個鞦韆座位（name = 'seat'、userData.z = z；座位離地 0.68，繩子跟著橫樑變長）
  const drop = H - 0.68;
  for (const z of [-zEnd * 0.45, zEnd * 0.45]) {
    const seat = new THREE.Group();
    seat.name = 'seat'; // 第 3 段：轉 rotation.z 就會盪（橫樑是 z 方向，鞦韆往 ±x 盪）
    seat.userData.z = z;
    seat.position.set(0, H, z);

    for (const dz of [-SWING_ROPE, SWING_ROPE]) { // 繩子比最寬的帽簷還寬，才不會穿過帽子（2026-12-22）
      // 橫樑金屬掛環
      const topRing = mesh(torusGeo(0.105, 0.022, 8, 16), metalM, 0, 0, dz);
      seat.add(topRing);
      const hook = mesh(torusGeo(0.045, 0.014, 6, 12), goldM, 0, -0.12, dz);
      hook.rotation.y = Math.PI / 2;
      seat.add(hook);

      // 雙股繩（從掛環微微分開往下抓住木座前後兩側）
      seat.add(strutMesh({ x: 0, y: -0.14, z: dz }, { x: -0.10, y: -drop + 0.04, z: dz }, 0.018, ropeM, 6));
      seat.add(strutMesh({ x: 0, y: -0.14, z: dz }, { x: 0.10, y: -drop + 0.04, z: dz }, 0.018, ropeM, 6));
      // 繩扣金屬環
      for (const sx of [-0.10, 0.10]) {
        seat.add(mesh(new THREE.SphereGeometry(0.028, 8, 6), goldM, sx, -drop + 0.045, dz));
      }
    }

    // 圓邊木座（中央主座板＋前後光滑圓邊條＋左右收邊蓋）
    seat.add(mesh(new THREE.BoxGeometry(0.34, 0.072, SWING_ROPE * 2 + 0.14), seatM, 0, -drop, 0));
    for (const sx of [-0.17, 0.17]) {
      const edge = mesh(new THREE.CylinderGeometry(0.036, 0.036, SWING_ROPE * 2 + 0.14, 10), seatEdgeM, sx, -drop, 0);
      edge.rotation.x = Math.PI / 2;
      seat.add(edge);
    }
    for (const sz of [-SWING_ROPE - 0.07, SWING_ROPE + 0.07]) {
      const cap = mesh(new THREE.BoxGeometry(0.38, 0.076, 0.035), seatEdgeM, 0, -drop, sz);
      seat.add(cap);
    }
    g.add(seat);
  }
  return g;
}

/** 溜滑梯：2×4 格。白邊涼亭屋頂與柵欄護欄、圓管防滑梯、光澤圓邊滑道與緩衝尾 */
export function makeSlide(c = {}, { w = 4, d = 8 } = {}) {
  const g = new THREE.Group();
  g.add(makeSafetyPad(w - 0.1, d - 0.1, c.base || '#fbc2d6'));

  const H = 2.4;
  const dz = -d / 2 + 1.9; // 平台中心（和 SLIDE_GEO 一致）
  const frameCol = c.frame || '#4aa3df';
  const deckCol = c.deck || '#ffd166';
  const slideCol = c.slide || '#ef5350';
  const ladderCol = c.ladder || '#b07744';

  const frameM = smoothMat(frameCol, { roughness: 0.48 });
  const frameDark = smoothMat(shadeHex(frameCol, 0.82), { roughness: 0.55 });
  const deckM = smoothMat(deckCol, { roughness: 0.65 });
  const deckTrim = smoothMat(shadeHex(deckCol, 0.85), { roughness: 0.7 });
  const whiteM = smoothMat('#fffdf8', { roughness: 0.55 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.28, metalness: 0.4 });
  const ladM = smoothMat(ladderCol, { roughness: 0.58 });
  const gripM = smoothMat(mixHex(deckCol, '#ffffff', 0.2), { roughness: 0.45 });
  const slideM = smoothMat(slideCol, { roughness: 0.18, metalness: 0.08 });
  const slideRimM = smoothMat(mixHex(slideCol, '#ffffff', 0.16), { roughness: 0.24, metalness: 0.06 });

  // 1. 四根圓滑涼亭主柱＋基座套筒
  // 屋頂要比站在平台上的小公主高（2026-12-05 家長：爬上去不能超出屋頂；2026-12-22 改照最高的巫師帽算）
  const roofY = H + SLIDE_ROOF;
  const postH = roofY + 0.04;
  for (const [x, z] of [[-0.84, dz - 0.84], [0.84, dz - 0.84], [-0.84, dz + 0.84], [0.84, dz + 0.84]]) {
    g.add(mesh(new THREE.CylinderGeometry(0.082, 0.092, postH, 12), frameM, x, postH / 2, z));
    g.add(mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.14, 12), frameDark, x, 0.09, z));
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.08, 12), whiteM, x, postH - 0.04, z));
  }

  // 2. 平台木甲板＋柵欄護欄（左右完整護欄＋後方梯口兩旁護欄）
  g.add(mesh(new THREE.BoxGeometry(1.94, 0.16, 1.94), deckM, 0, H, dz));
  g.add(mesh(new THREE.BoxGeometry(2.02, 0.06, 2.02), deckTrim, 0, H - 0.06, dz));
  g.add(makePicketRail(-0.88, dz - 0.84, -0.88, dz + 0.84, H + 0.06, 0.56, frameM, 5));
  g.add(makePicketRail(0.88, dz - 0.84, 0.88, dz + 0.84, H + 0.06, 0.56, frameM, 5));
  g.add(makePicketRail(-0.84, dz - 0.88, -0.40, dz - 0.88, H + 0.06, 0.56, frameM, 2));
  g.add(makePicketRail(0.40, dz - 0.88, 0.84, dz - 0.88, H + 0.06, 0.56, frameM, 2));
  // 滑梯入口上方安全橫桿
  const entryBar = mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.66, 10), whiteM, 0, roofY - 0.04, dz + 0.84);
  entryBar.rotation.z = Math.PI / 2;
  g.add(entryBar);

  // 3. 白邊涼亭屋頂（由下往上排的微凹四坡亭頂＋四周白邊簷口＋金球寶頂）
  const roofGeo = latheGeo([
    [1.62, 0.0],
    [1.18, 0.34],
    [0.64, 0.68],
    [0.18, 0.94],
    [0.002, 1.04],
  ], 4);
  const roof = mesh(roofGeo, frameM, 0, roofY, dz);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  // 白邊簷條（沿四條屋簷邊）
  const eaveHalf = 1.62 * Math.SQRT1_2; // 約 1.145
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(eaveHalf * 2 + 0.08, 0.085, 0.085), whiteM, 0, roofY + 0.01, dz + s * eaveHalf));
    g.add(mesh(new THREE.BoxGeometry(0.085, 0.085, eaveHalf * 2 + 0.08), whiteM, s * eaveHalf, roofY + 0.01, dz));
  }
  g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10), goldM, 0, roofY + 1.06, dz));

  // 4. 圓管防滑梯（後方 -z，含頂部弧形安全扶手與防滑橫桿）
  const lz0 = dz - 1.0;
  const lz1 = dz - 1.9;
  for (const x of [-0.36, 0.36]) {
    g.add(legYZ(0.048, x, H + 0.04, lz0, 0.06, lz1, ladM, 10));
    // 頂端圓弧抓手
    g.add(mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.42, 10), whiteM, x, H + 0.24, lz0 + 0.04));
    const arch = mesh(torusGeo(0.12, 0.034, 8, 14, Math.PI), whiteM, x, H + 0.45, lz0 + 0.16);
    arch.rotation.y = Math.PI / 2;
    g.add(arch);
  }
  for (let i = 1; i <= 5; i++) {
    const k = i / 6;
    const ry = H * (1 - k);
    const rz = lz0 + (lz1 - lz0) * k;
    const rung = mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.72, 10), ladM, 0, ry, rz);
    rung.rotation.z = Math.PI / 2;
    g.add(rung);
    // 中段防滑條紋環
    const grip = mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.44, 10), gripM, 0, ry, rz);
    grip.rotation.z = Math.PI / 2;
    g.add(grip);
  }

  // 5. 光澤圓邊滑道（name = 'chute'）與緩衝尾
  const z0 = dz + 0.95;
  const z1 = d / 2 - 0.5;
  const len = Math.hypot(z1 - z0, H - 0.22);
  const tilt = Math.atan2(H - 0.22, z1 - z0);
  const chute = new THREE.Group();
  chute.position.set(0, (H + 0.22) / 2, (z0 + z1) / 2);
  chute.rotation.x = tilt;
  chute.name = 'chute';
  // 光澤平滑滑面
  chute.add(mesh(new THREE.BoxGeometry(0.96, 0.08, len), slideM, 0, 0, 0));
  // 兩側圓管護緣（高牆＋頂部光滑圓管）
  for (const x of [-0.50, 0.50]) {
    chute.add(mesh(new THREE.BoxGeometry(0.075, 0.22, len), slideM, x, 0.11, 0));
    const topTube = mesh(new THREE.CylinderGeometry(0.052, 0.052, len + 0.04, 12), slideRimM, x, 0.23, 0);
    topTube.rotation.x = Math.PI / 2;
    chute.add(topTube);
    chute.add(mesh(new THREE.SphereGeometry(0.054, 10, 8), slideRimM, x, 0.23, -len / 2));
  }
  g.add(chute);

  // 滑道中段支撐柱
  const midZ = (z0 + z1) * 0.56;
  const midH = (H + 0.22) * 0.42;
  for (const x of [-0.42, 0.42]) {
    g.add(mesh(new THREE.CylinderGeometry(0.048, 0.056, midH, 10), frameDark, x, midH / 2 + 0.05, midZ));
  }

  // 平緩緩衝尾（水平承接區＋圓邊護欄＋圓滑收口）
  const tailZ = z1 + 0.22;
  g.add(mesh(new THREE.BoxGeometry(1.02, 0.09, 0.62), slideM, 0, 0.17, tailZ));
  const endLip = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.02, 12), slideRimM, 0, 0.17, tailZ + 0.31);
  endLip.rotation.z = Math.PI / 2;
  g.add(endLip);
  for (const x of [-0.50, 0.50]) {
    g.add(mesh(new THREE.BoxGeometry(0.075, 0.16, 0.58), slideM, x, 0.24, tailZ - 0.02));
    const tRail = mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.58, 12), slideRimM, x, 0.33, tailZ - 0.02);
    tRail.rotation.x = Math.PI / 2;
    g.add(tRail);
    g.add(mesh(new THREE.SphereGeometry(0.054, 10, 8), slideRimM, x, 0.33, tailZ + 0.27));
  }
  // 緩衝尾底部支撐墊
  g.add(mesh(new THREE.BoxGeometry(0.84, 0.12, 0.42), frameDark, 0, 0.09, tailZ + 0.04));

  return g;
}

/** 溜索的高台：3×4 格。探險木塔斜撐與石柱腳、完整樓梯欄杆、雙層屋頂、金屬滑輪座 */
export function makeZipPlatform(c = {}, { w = 6, d = 8 } = {}) {
  const g = new THREE.Group();
  g.add(makeSafetyPad(w - 0.1, d - 0.1, c.base || '#f48fb1'));

  const H = 4.2;
  const lift = ZIP_LIFT; // 屋頂、立柱、鋼索升高（2026-12-12 家長：小公主頭會穿過屋頂）
  const tz = d / 2 - 1.8; // 高台中心（和 ZIP_GEO 一致）
  const frameCol = c.frame || '#8d6e63';
  const deckCol = c.deck || '#d9a86c';
  const roofCol = c.roof || '#66bb6a';
  const cableCol = c.cable || '#4a4a4a';

  const timberM = smoothMat(frameCol, { roughness: 0.78 });
  const timberDark = smoothMat(shadeHex(frameCol, 0.76), { roughness: 0.82 });
  const deckM = smoothMat(deckCol, { roughness: 0.68 });
  const deckTrim = smoothMat(shadeHex(deckCol, 0.84), { roughness: 0.72 });
  const roofM = smoothMat(roofCol, { roughness: 0.56 });
  const roofTrim = smoothMat('#f5ecd6', { roughness: 0.62 });
  const stoneM = smoothMat('#b9aba0', { roughness: 0.88 });
  const steelM = smoothMat(cableCol, { roughness: 0.32, metalness: 0.6 });
  const steelBright = smoothMat('#cfd8e0', { roughness: 0.24, metalness: 0.72 });
  const goldM = smoothMat('#f6c94c', { roughness: 0.26, metalness: 0.45 });

  // 1. 四根探險木塔立柱＋厚實石柱腳（由下往上排）
  const colR = 1.12;
  const colH = H + 1.32 + lift;
  const footGeo = latheGeo([
    [0.34, 0.0],
    [0.30, 0.28],
    [0.24, 0.52],
    [0.20, 0.62],
  ], 10);
  for (const [x, z] of [[-colR, tz - colR], [colR, tz - colR], [-colR, tz + colR], [colR, tz + colR]]) {
    g.add(mesh(footGeo, stoneM, x, 0.05, z));
    g.add(mesh(new THREE.CylinderGeometry(0.115, 0.135, colH, 12), timberM, x, colH / 2 + 0.06, z));
  }

  // 2. 探險木塔中段橫樑與交叉斜撐（左、右、前側）
  const midY = H * 0.50;
  for (const sx of [-1, 1]) {
    const x = sx * colR;
    // 中層橫樑
    g.add(strutMesh({ x, y: midY, z: tz - colR }, { x, y: midY, z: tz + colR }, 0.068, timberDark, 8));
    // 下層與上層交叉 X 斜撐
    g.add(strutMesh({ x, y: 0.55, z: tz - colR }, { x, y: midY, z: tz + colR }, 0.052, timberDark, 8));
    g.add(strutMesh({ x, y: 0.55, z: tz + colR }, { x, y: midY, z: tz - colR }, 0.052, timberDark, 8));
    g.add(strutMesh({ x, y: midY, z: tz - colR }, { x, y: H - 0.1, z: tz + colR }, 0.052, timberDark, 8));
    g.add(strutMesh({ x, y: midY, z: tz + colR }, { x, y: H - 0.1, z: tz - colR }, 0.052, timberDark, 8));
  }
  // 前側（朝海）橫樑與 X 斜撐
  g.add(strutMesh({ x: -colR, y: midY, z: tz + colR }, { x: colR, y: midY, z: tz + colR }, 0.068, timberDark, 8));
  g.add(strutMesh({ x: -colR, y: 0.55, z: tz + colR }, { x: colR, y: midY, z: tz + colR }, 0.052, timberDark, 8));
  g.add(strutMesh({ x: colR, y: 0.55, z: tz + colR }, { x: -colR, y: midY, z: tz + colR }, 0.052, timberDark, 8));

  // 升高以後屋簷下面加一圈上橫樑，四根立柱才不會看起來空空的（2026-12-12）
  const ringY = H + 1.15 + lift;
  for (const [x1, z1, x2, z2] of [[-colR, tz - colR, colR, tz - colR], [-colR, tz + colR, colR, tz + colR], [-colR, tz - colR, -colR, tz + colR], [colR, tz - colR, colR, tz + colR]]) {
    g.add(strutMesh({ x: x1, y: ringY, z: z1 }, { x: x2, y: ringY, z: z2 }, 0.062, timberDark, 8));
  }

  // 3. 平台木甲板＋護欄（左右＋後方梯口兩側）
  g.add(mesh(new THREE.BoxGeometry(2.74, 0.22, 2.74), deckM, 0, H, tz));
  g.add(mesh(new THREE.BoxGeometry(2.84, 0.08, 2.84), deckTrim, 0, H - 0.09, tz));
  g.add(makePicketRail(-1.26, tz - 1.24, -1.26, tz + 1.24, H + 0.08, 0.68, timberM, 6));
  g.add(makePicketRail(1.26, tz - 1.24, 1.26, tz + 1.24, H + 0.08, 0.68, timberM, 6));
  g.add(makePicketRail(-1.24, tz - 1.26, -0.70, tz - 1.26, H + 0.08, 0.68, timberM, 2));
  g.add(makePicketRail(0.70, tz - 1.26, 1.24, tz - 1.26, H + 0.08, 0.68, timberM, 2));

  // 4. 雙層探險涼亭屋頂（下層寬簷＋中段透氣窗閣樓層＋上層小尖頂，全部由下往上排）
  const lowRoof = mesh(latheGeo([
    [2.32, 0.0],
    [1.68, 0.34],
    [1.06, 0.64],
  ], 4), roofM, 0, H + 1.22 + lift, tz);
  lowRoof.rotation.y = Math.PI / 4;
  g.add(lowRoof);
  // 下層簷口淺木框邊
  const lowHalf = 2.32 * Math.SQRT1_2;
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.BoxGeometry(lowHalf * 2 + 0.08, 0.08, 0.09), roofTrim, 0, H + 1.23 + lift, tz + s * lowHalf));
    g.add(mesh(new THREE.BoxGeometry(0.09, 0.08, lowHalf * 2 + 0.08), roofTrim, s * lowHalf, H + 1.23 + lift, tz));
  }
  // 閣樓通風小柱層
  const clerY = H + 1.84 + lift;
  g.add(mesh(new THREE.BoxGeometry(1.36, 0.32, 1.36), timberDark, 0, clerY + 0.14, tz));
  for (const sx of [-0.66, 0.66]) {
    for (const sz of [-0.66, 0.66]) {
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.36, 8), roofTrim, sx, clerY + 0.15, tz + sz));
    }
  }
  // 上層帽蓋尖頂＋金色寶頂
  const upRoof = mesh(latheGeo([
    [1.36, 0.0],
    [0.72, 0.34],
    [0.18, 0.62],
    [0.002, 0.72],
  ], 4), roofM, 0, clerY + 0.28, tz);
  upRoof.rotation.y = Math.PI / 4;
  g.add(upRoof);
  g.add(mesh(new THREE.SphereGeometry(0.11, 12, 10), goldM, 0, clerY + 1.02, tz));

  // 5. 完整樓梯與樓梯欄杆（雙側斜樑＋9 階木階＋完整立柱與扶手）
  const steps = 9;
  const sz0 = tz - 1.35;
  const sz1 = -d / 2 + 0.4;
  const treadD = (sz0 - sz1) / steps + 0.06;
  // 兩側樓梯斜托樑
  for (const sx of [-0.62, 0.62]) {
    g.add(legYZ(0.068, sx, H - 0.12, sz0, 0.06, sz1, timberDark, 10));
  }
  // 樓梯中段地面支撐腳
  const midStairZ = (sz0 + sz1) * 0.5;
  for (const sx of [-0.62, 0.62]) {
    g.add(mesh(new THREE.CylinderGeometry(0.065, 0.075, H * 0.48, 10), timberDark, sx, H * 0.24 + 0.05, midStairZ));
  }
  for (let i = 0; i < steps; i++) {
    const k = (i + 0.5) / steps;
    const sy = H * (1 - k);
    const sz = sz0 + (sz1 - sz0) * k;
    g.add(mesh(new THREE.BoxGeometry(1.36, 0.14, treadD), deckM, 0, sy, sz));
    g.add(mesh(new THREE.BoxGeometry(1.38, 0.04, 0.05), deckTrim, 0, sy + 0.06, sz - treadD / 2 + 0.02));
    // 每階兩旁補一根欄杆豎柱，串起完整安全樓梯欄杆
    for (const sx of [-0.70, 0.70]) {
      g.add(mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.76, 8), timberM, sx, sy + 0.40, sz));
    }
  }
  // 兩側斜扶手＋上／下端圓頭欄杆立柱
  for (const sx of [-0.70, 0.70]) {
    g.add(legYZ(0.042, sx, H + 0.76, sz0, 0.80, sz1, timberM, 10));
    g.add(legYZ(0.026, sx, H + 0.36, sz0, 0.40, sz1, timberDark, 8));
    g.add(mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.88, 10), timberM, sx, 0.46, sz1));
    g.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), goldM, sx, 0.92, sz1));
    g.add(mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.80, 10), timberM, sx, H + 0.40, sz0));
    g.add(mesh(new THREE.SphereGeometry(0.072, 10, 8), goldM, sx, H + 0.82, sz0));
  }

  // 6. 前側鋼索承重橫樑＋金屬滑輪座（zipTop 在 (0, H + 0.95 + lift, tz + 1.1)，和 ZIP_TOP 一致！）
  const anchorY = H + 0.95 + lift;
  const anchorZ = tz + 1.1;
  const top = new THREE.Group();
  top.name = 'zipTop';
  top.position.set(0, anchorY, anchorZ);
  g.add(top);

  // 承重橫樑（連接前側兩根立柱）
  const frontBeam = mesh(new THREE.CylinderGeometry(0.075, 0.075, colR * 2 + 0.24, 12), timberDark, 0, anchorY + 0.14, anchorZ);
  frontBeam.rotation.z = Math.PI / 2;
  g.add(frontBeam);
  // 金屬滑輪固定座（雙鋼板側框＋金屬凹槽滑輪＋銅質軸心）
  g.add(mesh(new THREE.BoxGeometry(0.36, 0.10, 0.24), steelM, 0, anchorY + 0.14, anchorZ));
  for (const sx of [-0.11, 0.11]) {
    g.add(mesh(new THREE.BoxGeometry(0.055, 0.34, 0.26), steelM, sx, anchorY, anchorZ));
  }
  const wheel = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.09, 16), steelBright, 0, anchorY - 0.02, anchorZ);
  wheel.rotation.z = Math.PI / 2;
  g.add(wheel);
  const axle = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.28, 12), goldM, 0, anchorY - 0.02, anchorZ);
  axle.rotation.z = Math.PI / 2;
  g.add(axle);

  return g;
}

/**
 * 第 3 段（怎麼玩）用的尺寸，在模型自己的座標（原點在地面正中間，+z 是前面）。和上面畫的一樣，改模型要一起改。
 * 盪鞦韆：H 橫樑多高、drop 橫樑到座位多遠、seats 兩個鞦韆的 z。
 * 溜滑梯：H 平台多高、ladderTop／ladderBottom 梯子上下兩頭的 z、deck 平台中心、z0／z1 滑道上下兩頭的 z。
 * 溜索高台：H 平台多高、deck 平台中心的 z、stairTop／stairBottom 樓梯上下兩頭的 z、edge 平台前緣（抓把手的地方）。
 */
export const SWING_GEO = (d = 6) => { const zEnd = d / 2 - 0.4; return { H: SWING_H, drop: SWING_H - 0.68, seats: [-zEnd * 0.45, zEnd * 0.45] }; };
export const SLIDE_GEO = (d = 8) => { const dz = -d / 2 + 1.9; return { H: 2.4, deck: dz, ladderTop: dz - 1.0, ladderBottom: dz - 1.9, z0: dz + 0.95, z1: d / 2 - 0.5 }; };
export const ZIP_GEO = (d = 8) => { const tz = d / 2 - 1.8; return { H: 4.2, deck: tz, stairTop: tz - 1.35, stairBottom: -d / 2 + 0.4, edge: tz + 0.9 }; };

/** 盪鞦韆的黃圈（盪到後面最高點時亮，第 3 段） */
export function makeRing(color = '#ffd166') {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Mesh(torusGeo(0.42, 0.07, 8, 24), m);
  ring.raycast = () => {};
  ring.renderOrder = 3;
  ring.visible = false;
  return ring;
}

/** 溜滑梯落地的煙塵：幾顆白色小球，變大、變淡（第 3 段） */
export function makeDust() {
  const g = new THREE.Group();
  const puffs = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.MeshBasicMaterial({ color: '#f5efe6', transparent: true, opacity: 0, depthWrite: false });
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), m);
    const a = (i / 7) * Math.PI * 2;
    p.userData.dir = { x: Math.cos(a), z: Math.sin(a) };
    p.raycast = () => {};
    puffs.push(p);
    g.add(p);
  }
  g.visible = false;
  let t = -1;
  return {
    group: g,
    puff(x, y, z) { g.position.set(x, y, z); g.visible = true; t = 0; },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const k = Math.min(1, t / 0.8);
      for (const p of puffs) {
        p.position.set(p.userData.dir.x * (0.3 + k * 0.9), 0.15 + k * 0.35, p.userData.dir.z * (0.3 + k * 0.9));
        p.scale.setScalar(0.6 + k * 1.4);
        p.material.opacity = 0.75 * (1 - k);
      }
      if (k >= 1) { t = -1; g.visible = false; }
    },
    get active() { return t >= 0; },
  };
}

/** 溜索高台上綁鋼索的地方，在模型自己的座標（給 world/main.js 算世界座標） */
export const ZIP_TOP = (d = 8) => ({ y: ZIP_ANCHOR, z: d / 2 - 1.8 + 1.1 });

/** 鋼索：從 p 到 q（世界座標 {x, y, z}），中間掛一個雙輪滑輪座和兩個吊環 */
export function makeCable(p, q, c = {}) {
  const g = new THREE.Group();
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const dz = q.z - p.z;
  const h = Math.hypot(dx, dz);
  const len = Math.hypot(h, dy);
  g.position.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  g.rotation.y = Math.atan2(dx, dz);

  const cableM = smoothMat(c.cable || '#4a4a4a', { roughness: 0.32, metalness: 0.62 });
  const wheelM = smoothMat('#d6dfe8', { roughness: 0.22, metalness: 0.74 });
  const bodyM = smoothMat(c.handle || '#ffd166', { roughness: 0.32, metalness: 0.28 });
  const gripM = smoothMat('#3a363c', { roughness: 0.72 });

  const wire = mesh(new THREE.CylinderGeometry(0.036, 0.036, len, 8), cableM);
  wire.rotation.x = Math.atan2(h, dy);
  g.add(wire);

  const handle = new THREE.Group();
  handle.name = 'handle';
  handle.position.set(0, 0, -len / 2 + 1.2);
  // 雙輪滑車外殼
  for (const sx of [-0.085, 0.085]) {
    handle.add(mesh(new THREE.BoxGeometry(0.042, 0.22, 0.36), bodyM, sx, -0.09, 0));
  }
  handle.add(mesh(new THREE.BoxGeometry(0.20, 0.05, 0.34), bodyM, 0, -0.19, 0));
  // 兩顆騎在鋼索上的亮銀滑輪
  for (const sz of [-0.09, 0.09]) {
    const wWheel = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 14), wheelM, 0, -0.04, sz);
    wWheel.rotation.z = Math.PI / 2;
    handle.add(wWheel);
  }
  // 吊環（2026-12-22）：以前是一根橫桿，會從小公主的頭中間穿過去。改成上面一根撐開的橫桿、
  // 左右各一條帶子垂到頭的兩邊，下面是握把；帽簷再寬、帽子再高都碰不到。轉身揮手時 grips 跟著小公主轉（world/main.js 的 turnGrips）
  const grips = new THREE.Group();
  grips.name = 'grips';
  grips.add(mesh(torusGeo(0.052, 0.016, 8, 14), wheelM, 0, -0.23, 0));
  const { side, wide, bar: barY, bend, y: gripY } = ZIP_GRIP;
  const spread = mesh(new THREE.CylinderGeometry(0.03, 0.03, wide * 2, 12), bodyM, 0, barY, 0);
  spread.rotation.z = Math.PI / 2;
  grips.add(spread);
  for (const s of [-1, 1]) {
    grips.add(mesh(new THREE.SphereGeometry(0.044, 10, 8), bodyM, s * wide, barY, 0));
    grips.add(strutMesh({ x: s * wide, y: barY, z: 0 }, { x: s * wide, y: bend, z: 0 }, 0.016, cableM, 8));
    grips.add(strutMesh({ x: s * wide, y: bend, z: 0 }, { x: s * side, y: gripY, z: 0 }, 0.016, cableM, 8));
    const grip = mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 12), gripM, s * side, gripY, 0);
    grip.rotation.x = Math.PI / 2;
    grips.add(grip);
    for (const e of [-0.11, 0.11]) grips.add(mesh(new THREE.SphereGeometry(0.042, 10, 8), bodyM, s * side, gripY, e));
  }
  handle.add(grips);
  g.add(handle);
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}

// 販賣機（2026-12-05，商店買的，world/vending3d.js）：窗戶裡、按鈕的飲料顏色由 world/main.js 先設定好
let vendDrinks = [];
export const setVendingDrinks = (list) => { vendDrinks = Array.isArray(list) ? list : []; };
const MAKERS = { swing: makeSwing, slide: makeSlide, zipline: makeZipPlatform, gondola: makeStation, cannon: makeCannonSite, portal: makePortal, vending: (c, size) => makeVending(c, size, vendDrinks), cabin: makeCabin };
/** 照種類做模型。size：{ w, d } 公尺（照 config 的格數 × 一格多大） */
export function makeCraft(type, colors, size) {
  return (MAKERS[type] || makeSwing)(colors || {}, size);
}

/**
 * 放的時候的半透明樣子：模型＋底下一塊顏色。setOk(true) 綠色、setOk(false) 紅色。
 * ghost：config/toys.json 的 craft.ghost（ok、bad、opacity）
 */
export function makeGhost(model, size, ghost = {}) {
  const ok = new THREE.MeshBasicMaterial({ color: ghost.ok || '#43c46b', transparent: true, opacity: ghost.opacity ?? 0.5, depthWrite: false });
  const bad = new THREE.MeshBasicMaterial({ color: ghost.bad || '#e53935', transparent: true, opacity: ghost.opacity ?? 0.5, depthWrite: false });
  const g = new THREE.Group();
  g.add(model);
  const base = new THREE.Mesh(new THREE.BoxGeometry(size.w, 0.08, size.d), ok);
  base.position.y = 0.06;
  g.add(base);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh || o.geometry) { meshes.push(o); o.castShadow = false; o.raycast = () => {}; } });
  let state = null;
  const setOk = (v) => {
    if (state === !!v) return;
    state = !!v;
    for (const m of meshes) m.material = state ? ok : bad;
  };
  setOk(true);
  g.userData.ghost = true;
  return { group: g, setOk, get ok() { return state; } };
}

/** 選中的建築底下的一塊顏色（調整位置時用），一樣綠色可以、紅色不行 */
export function makeMarker(ghost = {}) {
  const ok = new THREE.MeshBasicMaterial({ color: ghost.ok || '#43c46b', transparent: true, opacity: 0.55, depthWrite: false });
  const bad = new THREE.MeshBasicMaterial({ color: ghost.bad || '#e53935', transparent: true, opacity: 0.55, depthWrite: false });
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1), ok);
  m.raycast = () => {};
  m.renderOrder = 2;
  return {
    mesh: m,
    /** rect：世界座標的方塊 */
    show(rect, good, y = 0.95) {
      m.visible = true;
      m.position.set(rect.cx, y, rect.cz);
      m.rotation.y = rect.a || 0;
      m.scale.set(rect.hw * 2 + 0.3, 1, rect.hh * 2 + 0.3);
      m.material = good ? ok : bad;
    },
    hide() { m.visible = false; },
  };
}

/**
 * 島上的格子：草地裡每 cell 公尺一條細線（島自己的座標，原點在島中心）。
 * shape：島的形狀（2026-12-12，engine/island-shape.js）；草地邊緣 = radius × k，線只畫在草地裡的那幾段（海灣會斷開）。
 */
export function makeGrid(radius, cell, ghost = {}, shape = null) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: ghost.grid || '#ffffff', transparent: true, opacity: ghost.gridOpacity ?? 0.45, depthWrite: false });
  const far = radius * maxK(shape);
  const n = Math.floor(far / cell);
  const inGrass = (x, z) => Math.hypot(x, z) <= radius * edgeK(shape, x, z);
  const stepLen = 0.25;
  for (let i = -n; i <= n; i++) {
    const t = i * cell;
    for (const vertical of [true, false]) {
      // 沿著這條線走，連續在草地裡的一段畫成一根細條
      let start = null;
      for (let u = -far; u <= far + stepLen; u += stepLen) {
        const x = vertical ? t : u;
        const z = vertical ? u : t;
        const ok = u <= far && inGrass(x, z);
        if (ok && start === null) start = u;
        if (!ok && start !== null) {
          const len = u - stepLen - start;
          if (len >= 0.5) {
            const mid = start + len / 2;
            const bar = vertical
              ? new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, len), m)
              : new THREE.Mesh(new THREE.BoxGeometry(len, 0.02, 0.05), m);
            if (vertical) bar.position.set(t, 0.93, mid); else bar.position.set(mid, 0.93, t);
            g.add(bar);
          }
          start = null;
        }
      }
    }
  }
  g.traverse((o) => { o.raycast = () => {}; });
  g.userData.grid = true;
  return g;
}

/** 選溜索時：已經蓋好的橋上面亮起來（line：world/bridges.js 的 bridgeLine） */
export function makeBridgeGlow(line, ghost = {}) {
  const m = new THREE.MeshBasicMaterial({ color: ghost.glow || '#ffd166', transparent: true, opacity: 0.5, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry((line.half || 1.5) * 2 + 0.8, 0.1, line.len), m);
  box.position.set(line.mid.x, 1.35, line.mid.z);
  box.rotation.y = Math.atan2(line.u.x, line.u.z);
  box.raycast = () => {};
  return { mesh: box, update(t) { m.opacity = 0.3 + 0.25 * Math.sin(t * 4); } };
}
