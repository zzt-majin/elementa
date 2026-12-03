// world/gameworld-3d.js
// 遊戲世界 3D 物件（2026-12-03 家長確認示意圖實作）：
//   1. makeMagicPortal：數學島南岸與遊樂園入口的原創粉紅金色「魔法任意門」（流光星光旋渦，無卡通版權問題）
//   2. buildGameWorldPark：獨立 3D 夢幻遊樂園島（大老二撲克牌館、旋轉摩天輪、迷你旋轉木馬、神秘「？」攤位、戰績告示牌、氣球花圃）
// 全部以 three.js 原生幾何與 CanvasTexture 繪製，零外部素材，安全相容 fake-three。
import * as THREE from 'three';
import { smoothMat, shadeHex, mixHex, latheGeo, torusGeo, textTexture, makeTree } from './buildings.js';

const TOP = 0.9;
const SAND_TOP = 0.6;

/** 流光星光旋渦貼圖（任意門傳送膜用） */
function makeSwirlTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, '#fffdf0');
  g.addColorStop(0.28, '#ffe69a');
  g.addColorStop(0.6, '#d6a4ff');
  g.addColorStop(0.88, '#9d8df7');
  g.addColorStop(1, '#796ee8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // 柔和星光旋渦條紋
  ctx.save();
  ctx.translate(128, 128);
  for (let arm = 0; arm < 5; arm++) {
    ctx.save();
    ctx.rotate((arm / 5) * Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.05) {
      const a = t * 2.5;
      const r = t * 112;
      if (t === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 小星星點綴
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 28; i++) {
    const a = i * 2.39996;
    const r = 18 + (i * 19) % 98;
    ctx.globalAlpha = 0.55 + (i % 3) * 0.15;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 撲克花色拱門彩繪貼圖 */
function makeCardArchTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 128;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fff5ea';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f2b829';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  const suits = [
    ['♠', '#2d2330'], ['♥', '#e03e52'], ['♣', '#2d2330'], ['♦', '#e03e52'],
    ['♠', '#2d2330'], ['♥', '#e03e52'], ['♣', '#2d2330'], ['♦', '#e03e52'],
  ];
  ctx.font = 'bold 56px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  suits.forEach(([s, col], i) => {
    ctx.fillStyle = col;
    ctx.fillText(s, 32 + i * 64, 66);
  });
  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 原創「魔法任意門」3D 物件（粉紅金色花紋拱門＋流光星光旋渦＋漂浮小星光＋上方告示牌）
 */
export function makeMagicPortal(colors = {}, { labelText = '遊戲世界', labelSub = '', tag = 'gw-portal' } = {}) {
  const g = new THREE.Group();
  const main = colors.main || '#ff7fa8';
  const pink = mixHex(main, '#ffd6e6', 0.45);
  const gold = '#f5c443';
  const cream = '#fff6ec';

  const pinkMat = smoothMat(pink, { roughness: 0.45 });
  const goldMat = smoothMat(gold, { roughness: 0.35, metalness: 0.3 });
  const creamMat = smoothMat(cream, { roughness: 0.65 });

  // 石階底座
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 1.2), creamMat);
  base.position.y = 0.12;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // 左右圓柱＋底座＋柱頂金環
  for (const side of [-1, 1]) {
    const x = side * 1.15;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.56), goldMat);
    plinth.position.set(x, 0.36, 0);
    plinth.castShadow = true;
    g.add(plinth);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 2.3, 12), pinkMat);
    col.position.set(x, 1.62, 0);
    col.castShadow = true;
    g.add(col);

    const ring = new THREE.Mesh(torusGeo(0.25, 0.055, 8, 16), goldMat);
    ring.position.set(x, 2.75, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }

  // 上方雙層拱門（外粉紅拱＋內金邊拱）
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    const ox = Math.cos(a) * 1.15;
    const oy = 2.75 + Math.sin(a) * 1.1;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), i % 2 === 0 ? pinkMat : goldMat);
    bead.position.set(ox, oy, 0);
    bead.castShadow = true;
    g.add(bead);
  }

  // 拱頂小皇冠粉紅寶石
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    smoothMat('#ff6ea6', { roughness: 0.2, emissive: '#ff6ea6', emissiveIntensity: 0.35 }),
  );
  gem.position.set(0, 4.18, 0);
  gem.scale.set(0.9, 1.2, 0.55);
  g.add(gem);

  // 流光星光旋渦傳送膜
  const swirlTex = makeSwirlTexture();
  const swirlMat = swirlTex
    ? new THREE.MeshBasicMaterial({ map: swirlTex, side: THREE.DoubleSide, transparent: true, opacity: 0.94 })
    : new THREE.MeshBasicMaterial({ color: '#c8a6ff', side: THREE.DoubleSide, transparent: true, opacity: 0.88 });
  const portalDisk = new THREE.Mesh(new THREE.CircleGeometry(1.06, 24), swirlMat);
  portalDisk.position.set(0, 2.15, 0);
  portalDisk.scale.set(0.95, 1.52, 1);
  g.add(portalDisk);

  // 環繞漂浮小星星
  const sparks = [];
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fff2a6' });
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), sparkMat);
    g.add(sp);
    sparks.push({ mesh: sp, phase: (i / 6) * Math.PI * 2, r: 1.4 + (i % 2) * 0.28, y: 1.2 + i * 0.42 });
  }

  // 招牌 Sprite（依副標字數自動調整寬度，避免「100 歐巴幣＋5 鑽石＋5 黃金＋5 紅寶石」被壓扁）
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false }));
  sign.position.set(0, 5.1, 0);
  sign.renderOrder = 9;
  g.add(sign);

  function setSign(title, sub = '') {
    const w = sub.length > 14 ? 760 : 512;
    const h = 200;
    const tex = textTexture(title, {
      fg: '#5a2d4c',
      bg: 'rgba(255, 250, 253, 0.95)',
      w,
      h,
      size: 74,
      sub,
      round: true,
      border: main,
    });
    sign.scale.set(1.72 * (w / h), 1.72, 1);
    sign.material.map?.dispose?.();
    sign.material.map = tex;
    sign.material.needsUpdate = true;
  }
  setSign(labelText, labelSub);

  // 寬大透明點擊區（方便平板點）
  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 4.6, 2.2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hit.position.set(0, 2.3, 0);
  g.add(hit);

  g.traverse((o) => { o.userData.gwAction = tag; });

  return {
    group: g,
    setSign,
    update(t) {
      portalDisk.rotation.z = -t * 0.85;
      gem.rotation.y = t * 1.4;
      gem.position.y = 4.18 + Math.sin(t * 2.4) * 0.08;
      for (const s of sparks) {
        const a = t * 1.1 + s.phase;
        s.mesh.position.set(Math.cos(a) * s.r, s.y + Math.sin(t * 2.2 + s.phase) * 0.22, Math.sin(a) * 0.55);
        s.mesh.rotation.y = t * 2;
      }
    },
  };
}

/** 中央主建築：大老二撲克牌館 */
function makeBigTwoPavilion(colors, titleText) {
  const g = new THREE.Group();
  const cream = smoothMat('#fff4e4', { roughness: 0.7 });
  const wood = smoothMat('#b57c4b', { roughness: 0.72 });
  const gold = smoothMat('#f2bf42', { roughness: 0.36, metalness: 0.28 });
  const pink = smoothMat(colors.main || '#ff7fa8', { roughness: 0.5 });
  const blue = smoothMat('#7ec8f2', { roughness: 0.5 });
  const yellow = smoothMat('#ffe07d', { roughness: 0.5 });
  const warmGlow = smoothMat('#ffe499', { roughness: 0.2, emissive: '#ffbe45', emissiveIntensity: 0.75 });

  // 圓形基座＋台階
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.35, 0.34, 24), cream);
  base.position.y = 0.17;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // 主體圓館牆身
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.8, 3.0, 24), smoothMat('#f7d8b5', { roughness: 0.74 }));
  wall.position.y = 1.84;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  // 條紋馬戲團帳篷大屋頂（12 片粉／黃／藍彩條）
  const panels = 12;
  const roofMats = [pink, yellow, blue];
  for (let i = 0; i < panels; i++) {
    const a0 = (i / panels) * Math.PI * 2;
    const wedge = new THREE.Mesh(
      new THREE.ConeGeometry(4.35, 3.3, 12, 1, false, a0, (Math.PI * 2) / panels + 0.02),
      roofMats[i % roofMats.length],
    );
    wedge.position.y = 4.95;
    wedge.castShadow = true;
    g.add(wedge);
  }
  // 屋簷波浪金邊
  const trim = new THREE.Mesh(torusGeo(4.25, 0.13, 8, 28), gold);
  trim.position.y = 3.35;
  trim.rotation.x = Math.PI / 2;
  g.add(trim);

  // 頂端金色尖頂＋小紅旗
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), gold);
  spire.position.y = 6.9;
  g.add(spire);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.05), smoothMat('#ee5a6f', { roughness: 0.5 }));
  flag.position.set(0.45, 7.25, 0);
  flag.name = 'park-flag';
  g.add(flag);

  // 前方發光拱門入口＋撲克花色牌框
  const archTex = makeCardArchTexture();
  const archFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 2.5, 0.7),
    archTex ? smoothMat('#ffffff', { map: archTex, roughness: 0.55 }) : cream,
  );
  archFrame.position.set(0, 1.55, 3.55);
  archFrame.castShadow = true;
  g.add(archFrame);

  const doorGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 16), warmGlow);
  doorGlow.rotation.x = Math.PI / 2;
  doorGlow.position.set(0, 1.35, 3.85);
  doorGlow.scale.set(1, 1.25, 1);
  g.add(doorGlow);

  // 門口上方木製招牌
  const signTex = textTexture(titleText || '大老二撲克牌館', {
    fg: '#fff9ec',
    bg: '#8c532e',
    w: 512,
    h: 140,
    size: 62,
    round: true,
    border: '#f5c443',
  });
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.92, 0.16),
    [wood, wood, wood, wood, smoothMat('#ffffff', { map: signTex, roughness: 0.5 }), wood],
  );
  signMesh.position.set(0, 3.12, 3.92);
  g.add(signMesh);

  // 左右兩扇暖光小窗
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 0.2), warmGlow);
    win.position.set(side * 3.25, 1.85, 1.8);
    win.rotation.y = side * 0.95;
    g.add(win);
  }

  g.traverse((o) => { o.userData.gwAction = 'gw-bigtwo'; });
  return g;
}

/** 會緩緩旋轉的 3D 粉彩摩天輪 */
function makeFerrisWheel() {
  const g = new THREE.Group();
  const legMat = smoothMat('#c3a6e8', { roughness: 0.55 });
  const rimMat = smoothMat('#f5c443', { roughness: 0.4, metalness: 0.22 });
  const spokeMat = smoothMat('#fff0d6', { roughness: 0.5 });
  const cabCols = ['#ff85ad', '#7fd4f5', '#ffd166', '#8be0a4', '#cfa8ff', '#ffad85', '#7fd4f5', '#ffd166'];

  // 底座與 A 字支架
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 3.2), smoothMat('#f2e6dc', { roughness: 0.78 }));
  base.position.y = 0.22;
  g.add(base);
  for (const zSide of [-0.75, 0.75]) {
    for (const xSide of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 8), legMat);
      leg.position.set(xSide * 1.35, 3.85, zSide);
      leg.rotation.z = xSide * 0.34;
      leg.castShadow = true;
      g.add(leg);
    }
  }

  // 轉輪群組
  const wheel = new THREE.Group();
  wheel.position.set(0, 7.1, 0);
  g.add(wheel);

  for (const zOff of [-0.42, 0.42]) {
    const rim = new THREE.Mesh(torusGeo(4.8, 0.12, 8, 32), rimMat);
    rim.position.z = zOff;
    wheel.add(rim);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 16), smoothMat('#ff8fb1', { roughness: 0.4 }));
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  const gondolas = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9.6, 6), spokeMat);
    spoke.rotation.z = a;
    wheel.add(spoke);

    const cab = new THREE.Group();
    cab.position.set(Math.cos(a) * 4.8, Math.sin(a) * 4.8, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.95), smoothMat(cabCols[i], { roughness: 0.45 }));
    body.position.y = -0.62;
    body.castShadow = true;
    cab.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.38, 4), rimMat);
    roof.position.y = 0.05;
    roof.rotation.y = Math.PI / 4;
    cab.add(roof);
    wheel.add(cab);
    gondolas.push(cab);
  }

  return {
    group: g,
    update(t) {
      const ang = t * 0.22;
      wheel.rotation.z = ang;
      for (const cab of gondolas) cab.rotation.z = -ang; // 保持車廂永遠垂直向上
    },
  };
}

/** 迷你旋轉木馬 */
function makeCarousel() {
  const g = new THREE.Group();
  const gold = smoothMat('#f4c44e', { roughness: 0.35, metalness: 0.3 });
  const stage = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.45, 0.48, 24), smoothMat('#fff1da', { roughness: 0.65 }));
  stage.position.y = 0.24;
  stage.receiveShadow = true;
  g.add(stage);

  const spin = new THREE.Group();
  spin.position.y = 0.48;
  g.add(spin);

  const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.4, 12), gold);
  centerPole.position.y = 1.7;
  spin.add(centerPole);

  // 紅白粉條紋圓頂
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.55, 1.85, 16), smoothMat('#ff8ca8', { roughness: 0.5 }));
  roof.position.y = 4.2;
  roof.castShadow = true;
  spin.add(roof);
  const rim = new THREE.Mesh(torusGeo(3.45, 0.12, 8, 24), gold);
  rim.position.y = 3.28;
  rim.rotation.x = Math.PI / 2;
  spin.add(rim);

  const ponies = [];
  const ponyCols = ['#ffffff', '#ffd6e6', '#cfeaff', '#fff0b3', '#e2d1ff', '#d6f5d6'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * 2.25;
    const pz = Math.sin(a) * 2.25;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), gold);
    pole.position.set(px, 1.6, pz);
    spin.add(pole);

    const pony = new THREE.Group();
    pony.position.set(px, 1.05, pz);
    pony.rotation.y = -a;
    const mat = smoothMat(ponyCols[i], { roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.85), mat);
    pony.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.32), mat);
    head.position.set(0, 0.28, 0.42);
    pony.add(head);
    spin.add(pony);
    ponies.push({ mesh: pony, phase: i * 1.05 });
  }

  return {
    group: g,
    update(t) {
      spin.rotation.y = t * 0.55;
      for (const p of ponies) p.mesh.position.y = 1.05 + Math.sin(t * 2.6 + p.phase) * 0.22;
    },
  };
}

/** 預留給未來遊戲的可愛「？」神秘攤位 */
function makeMysteryBooth(tag, accent) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 1.6), smoothMat('#fff4e4', { roughness: 0.7 }));
  base.position.y = 0.62;
  base.castShadow = true;
  g.add(base);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.35, 1.66), smoothMat(accent, { roughness: 0.55 }));
  stripe.position.y = 0.95;
  g.add(stripe);

  for (const x of [-1.05, 1.05]) {
    for (const z of [-0.65, 0.65]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 6), smoothMat('#d9a86c'));
      p.position.set(x, 1.85, z);
      g.add(p);
    }
  }
  const awning = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.85, 4), smoothMat(accent, { roughness: 0.5 }));
  awning.position.y = 2.85;
  awning.rotation.y = Math.PI / 4;
  awning.castShadow = true;
  g.add(awning);

  const tex = textTexture('？', { fg: '#7a4b00', bg: '#fff3c4', w: 256, h: 160, size: 110, round: true, border: '#f5b829' });
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  sign.scale.set(1.6, 1.0, 1);
  sign.position.set(0, 3.8, 0);
  sign.renderOrder = 9;
  g.add(sign);

  g.traverse((o) => { o.userData.gwAction = tag; });
  return g;
}

/** 遊樂園裡的「🏆 遊戲成績」告示牌 */
function makeRecordsStand(labelText = '遊戲成績') {
  const g = new THREE.Group();
  const wood = smoothMat('#a97142', { roughness: 0.75 });
  for (const sx of [-0.75, 0.75]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.2, 8), wood);
    leg.position.set(sx, 1.1, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  const tex = textTexture('🏆 ' + labelText, {
    fg: '#5a3518',
    bg: '#fff9e6',
    w: 512,
    h: 220,
    size: 72,
    sub: '點我看對戰戰績',
    round: true,
    border: '#f2b829',
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.05, 0.14),
    [wood, wood, wood, wood, smoothMat('#ffffff', { map: tex, roughness: 0.45 }), wood],
  );
  board.position.set(0, 1.95, 0);
  board.castShadow = true;
  g.add(board);
  g.traverse((o) => { o.userData.gwAction = 'gw-records'; });
  return g;
}

/** 漂浮氣球串（裝飾） */
function makeBalloonCluster(x, z) {
  const g = new THREE.Group();
  g.position.set(x, TOP, z);
  const cols = ['#ff85ad', '#7fd4f5', '#ffd166'];
  const items = [];
  cols.forEach((col, i) => {
    const bx = (i - 1) * 0.32;
    const by = 2.4 + (i === 1 ? 0.35 : 0);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), smoothMat(col, { roughness: 0.3 }));
    b.scale.set(0.92, 1.15, 0.92);
    b.position.set(bx, by, 0);
    g.add(b);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, by, 4), smoothMat('#ffffff'));
    str.position.set(bx * 0.5, by * 0.5, 0);
    g.add(str);
    items.push({ b, by, phase: x + i });
  });
  g.traverse((o) => { o.raycast = () => {}; });
  return {
    group: g,
    update(t) {
      for (const it of items) it.b.position.y = it.by + Math.sin(t * 2 + it.phase) * 0.12;
    },
  };
}

/**
 * 建造獨立的 3D 遊戲世界遊樂園島（位於原點 (0, 0)，進入遊戲世界時切換顯示）。
 */
export function buildGameWorldPark(colors = {}, cfg = {}, labels = {}) {
  const park = cfg.park || {};
  const r = park.radius || 25.5;
  const grassR = park.grassR || 21.8;
  const beachWalk = park.beachWalk || 0.94;
  const g = new THREE.Group();
  g.name = 'game-world-park';

  // 1. 沙灘與草地圓島
  const beachGeo = latheGeo([
    [r * 0.86, -1.35],
    [r * 1.14, -0.4],
    [r * 1.06, 0.12],
    [r * 0.96, SAND_TOP],
    [0.005, SAND_TOP],
  ], 48);
  const beach = new THREE.Mesh(beachGeo, smoothMat(colors.sand || '#f5dfb8', { roughness: 0.85 }));
  beach.receiveShadow = true;
  g.add(beach);

  const grassGeo = latheGeo([
    [r * 0.885, SAND_TOP - 0.02],
    [r * 0.86, 0.78],
    [grassR, TOP],
    [0.005, TOP],
  ], 48);
  const grass = new THREE.Mesh(grassGeo, smoothMat(colors.grass || '#8fd68a', { roughness: 0.84 }));
  grass.receiveShadow = true;
  g.add(grass);

  // 2. 遊樂園中央粉彩圓形廣場＋通往大門與攤位的石板路
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(8.6, 8.8, 0.04, 32),
    smoothMat('#fff1df', { roughness: 0.78 }),
  );
  plaza.position.set(0, TOP + 0.02, 2.8);
  plaza.receiveShadow = true;
  plaza.raycast = () => {};
  g.add(plaza);

  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.04, 12.5),
    smoothMat('#ffe3ec', { roughness: 0.78 }),
  );
  walkway.position.set(0, TOP + 0.022, 8.2);
  walkway.receiveShadow = true;
  walkway.raycast = () => {};
  g.add(walkway);

  // 3. 回歸任意門（南側入口）
  const returnPortal = makeMagicPortal(colors, {
    labelText: labels.returnPortal || '返回故事島',
    labelSub: labels.returnPortalSub || '穿過任意門回家',
    tag: 'gw-return',
  });
  returnPortal.group.position.set(0, TOP, 15.2);
  returnPortal.group.rotation.y = Math.PI;
  g.add(returnPortal.group);

  // 4. 中央主建築：大老二撲克牌館
  const pavilion = makeBigTwoPavilion(colors, labels.bigTwoTitle || '大老二撲克牌館');
  pavilion.position.set(0, TOP, -2.5);
  g.add(pavilion);

  // 5. 摩天輪與旋轉木馬
  const ferris = makeFerrisWheel();
  ferris.group.position.set(11.8, TOP, -10.2);
  ferris.group.rotation.y = -0.55;
  g.add(ferris.group);

  const carousel = makeCarousel();
  carousel.group.position.set(-12.2, TOP, -9.0);
  g.add(carousel.group);

  // 6. 兩座預留給未來遊戲的「？」攤位
  const boothL = makeMysteryBooth('gw-soon', '#85d4f5');
  boothL.position.set(-9.4, TOP, 3.2);
  boothL.rotation.y = 0.65;
  g.add(boothL);

  const boothR = makeMysteryBooth('gw-soon', '#ffb7ce');
  boothR.position.set(9.4, TOP, 3.2);
  boothR.rotation.y = -0.65;
  g.add(boothR);

  // 7. 遊戲成績公告牌
  const recStand = makeRecordsStand(labels.recordsLabel || '遊戲成績');
  recStand.position.set(-5.6, TOP, 9.8);
  recStand.rotation.y = 0.45;
  g.add(recStand);

  // 8. 氣球與邊緣小樹裝飾
  const balloons = [
    makeBalloonCluster(-4.8, 4.2),
    makeBalloonCluster(4.8, 4.2),
    makeBalloonCluster(6.2, 11.4),
    makeBalloonCluster(-7.8, -2.0),
  ];
  for (const bl of balloons) g.add(bl.group);

  const treeSpots = [
    [-16, 4], [-14, 11], [16, 4], [14, 11], [-17, -4], [17, -4], [0, -16.5], [-6, -16], [6, -16],
  ];
  const obstacles = [
    { x: 0, z: -2.5, r: 4.35 },       // 大老二撲克牌館
    { x: 11.8, z: -10.2, r: 3.3 },    // 摩天輪
    { x: -12.2, z: -9.0, r: 3.6 },    // 旋轉木馬
    { x: -9.4, z: 3.2, r: 1.55 },     // 神秘攤位左
    { x: 9.4, z: 3.2, r: 1.55 },      // 神秘攤位右
    { x: -5.6, z: 9.8, r: 1.15 },     // 遊戲成績牌
    { x: 0, z: 15.2, r: 1.5 },        // 回歸任意門
  ];
  treeSpots.forEach(([tx, tz], i) => {
    const tr = makeTree(colors, 0.95 + (i % 3) * 0.14);
    tr.position.set(tx, TOP, tz);
    tr.rotation.y = i * 1.1;
    g.add(tr);
    obstacles.push({ x: tx, z: tz, r: 0.7 });
  });

  // 互動門口
  const doors = [
    { kind: 'gw-bigtwo', id: 'gw-bigtwo', x: 0, z: 2.8, face: Math.PI, reach: 2.5 },
    { kind: 'gw-records', id: 'gw-records', x: -4.5, z: 10.6, face: -1.1, reach: 2.1 },
    { kind: 'gw-soon', id: 'gw-soon-l', x: -7.7, z: 4.4, face: -0.9, reach: 2.0 },
    { kind: 'gw-soon', id: 'gw-soon-r', x: 7.7, z: 4.4, face: 0.9, reach: 2.0 },
    { kind: 'gw-return', id: 'gw-return', x: 0, z: 13.0, face: 0, reach: 2.4 },
  ];

  const area = {
    grounds: [{ type: 'circle', cx: 0, cz: 0, r: r * beachWalk, grassR, slopeR: r * 0.88, sandTop: SAND_TOP, island: 'gameworld' }],
    obstacles,
    doors,
    top: TOP,
  };

  return {
    group: g,
    area,
    spawn: { x: 0, z: 10.8, heading: Math.PI },
    update(t) {
      returnPortal.update(t);
      ferris.update(t);
      carousel.update(t);
      for (const bl of balloons) bl.update(t);
      const fl = pavilion.getObjectByName('park-flag');
      if (fl) fl.rotation.y = Math.sin(t * 3.2) * 0.32;
    },
  };
}
