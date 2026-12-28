// world/gameworld-3d.js
// 遊戲世界 3D 物件（2026-12-03 家長確認實作）：
//   1. makeMagicPortal：數學島南岸與遊樂園入口的原創粉紅金色「魔法任意門」（流光星光旋渦，無卡通版權問題）
//   2. buildGameWorldPark：獨立 3D 空中夢幻遊樂園（淡藍色地磚浮空平台、兩層浮動白雲包圍、大老二撲克牌館、旋轉摩天輪、迷你旋轉木馬、神秘「？」攤位、戰績告示牌、星光路燈與氣球）
// 全部以 three.js 原生幾何與 CanvasTexture 繪製，零外部素材，安全相容 fake-three。
import * as THREE from 'three';
import { smoothMat, shadeHex, mixHex, latheGeo, torusGeo, textTexture } from './buildings.js';
import { mergeStatic } from './merge.js';
import { makeRunBooth } from './cloudrun3d.js';

const TOP = 0.9;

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

/** 巴洛克古典拱形對開木門貼圖（酒紅胡桃木描金雕花線板＋撲克小徽飾＋頂部暖光扇形氣窗） */
function makeBaroqueDoorTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 640;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  // 外圍奶油石拱壁底色
  ctx.fillStyle = '#f5ecdc';
  ctx.fillRect(0, 0, 512, 640);

  // 拱門深酒紅門框剪裁區
  const cx = 256;
  const archY = 195;
  const archR = 205;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 632);
  ctx.lineTo(cx - archR, 632);
  ctx.closePath();
  ctx.fillStyle = '#48171c';
  ctx.fill();
  ctx.clip();

  // 1. 頂部暖光扇形氣窗（Fanlight）
  const gGlow = ctx.createRadialGradient(cx, archY, 16, cx, archY - 20, archR);
  gGlow.addColorStop(0, '#fff7cc');
  gGlow.addColorStop(0.55, '#f8cc6d');
  gGlow.addColorStop(1, '#c9853b');
  ctx.fillStyle = gGlow;
  ctx.fillRect(cx - archR, 0, archR * 2, archY);

  // 氣窗金色放射肋條與內拱
  ctx.strokeStyle = '#e5b23a';
  ctx.lineWidth = 10;
  for (let i = 1; i <= 5; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, archY);
    ctx.lineTo(cx + Math.cos(a) * archR, archY + Math.sin(a) * archR);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(cx, archY, archR * 0.48, Math.PI, 0, false);
  ctx.stroke();

  // 2. 酒紅胡桃木對開門片
  const woodG = ctx.createLinearGradient(cx - archR, 0, cx + archR, 0);
  woodG.addColorStop(0, '#5a1f26');
  woodG.addColorStop(0.25, '#792d36');
  woodG.addColorStop(0.5, '#4b181e');
  woodG.addColorStop(0.75, '#792d36');
  woodG.addColorStop(1, '#5a1f26');
  ctx.fillStyle = woodG;
  ctx.fillRect(cx - archR, archY + 14, archR * 2, 632 - archY);

  // 金色橫樑與中央門縫
  ctx.fillStyle = '#e7b944';
  ctx.fillRect(cx - archR, archY - 4, archR * 2, 22);
  ctx.fillStyle = '#330e12';
  ctx.fillRect(cx - 4, archY + 18, 8, 430);

  // 左右對開門片巴洛克描金雙層雕花框
  const drawPanel = (px, py, pw, ph, suit, col) => {
    ctx.fillStyle = '#68242c';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#f0c44d';
    ctx.lineWidth = 7;
    ctx.strokeRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(255, 232, 160, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 12, py + 12, pw - 24, ph - 24);
    if (suit) {
      ctx.font = 'bold 62px "Noto Sans TC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = col;
      ctx.fillText(suit, px + pw / 2, py + ph / 2 + 2);
    }
  };
  drawPanel(82, 244, 146, 164, '♠', '#ffe494');
  drawPanel(284, 244, 146, 164, '♥', '#ffa8be');
  drawPanel(82, 438, 146, 158, '♣', '#ffe494');
  drawPanel(284, 438, 146, 158, '♦', '#ffa8be');

  ctx.restore();

  // 門框描金外拱線
  ctx.strokeStyle = '#e5b33d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 632);
  ctx.moveTo(cx - archR, archY);
  ctx.lineTo(cx - archR, 632);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 巴洛克古典拱形暖光格子窗貼圖（暖光水晶燈透亮感＋十字與扇形窗格＋斜向反光） */
function makeBaroqueWindowTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 384;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8f1e3';
  ctx.fillRect(0, 0, 256, 384);

  const cx = 128;
  const archY = 114;
  const archR = 96;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 366);
  ctx.lineTo(cx - archR, 366);
  ctx.closePath();
  const g = ctx.createRadialGradient(cx, 175, 18, cx, 195, 185);
  g.addColorStop(0, '#fff7cc');
  g.addColorStop(0.55, '#f6c86a');
  g.addColorStop(1, '#c48036');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();

  // 玻璃斜向柔和反光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(42, 290);
  ctx.lineTo(132, 128);
  ctx.lineTo(164, 128);
  ctx.lineTo(74, 290);
  ctx.closePath();
  ctx.fill();

  // 象牙白古典十字與扇形窗格
  ctx.strokeStyle = '#fff9eb';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(cx, 18); ctx.lineTo(cx, 366);
  ctx.moveTo(cx - archR, archY); ctx.lineTo(cx + archR, archY);
  ctx.moveTo(cx - archR, 238); ctx.lineTo(cx + archR, 238);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx, archY); ctx.lineTo(cx - 68, archY - 68);
  ctx.moveTo(cx, archY); ctx.lineTo(cx + 68, archY - 68);
  ctx.stroke();
  ctx.restore();

  // 金色拱窗內邊框
  ctx.strokeStyle = '#dfb03b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 366);
  ctx.lineTo(cx - archR, 366);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 巴洛克描金木製招牌貼圖（滿版酒紅底＋雙層金色邊框＋古典襯線字體「Poker Room」與花色飾紋，零黑角） */
function makeBaroqueSignTexture(titleText) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 640;
  cv.height = 152;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const g = ctx.createLinearGradient(0, 0, 0, 152);
  g.addColorStop(0, '#6e232c');
  g.addColorStop(0.5, '#581b23');
  g.addColorStop(1, '#441319');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 152);

  // 雙層巴洛克描金框
  ctx.strokeStyle = '#f2c64d';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 624, 136);
  ctx.strokeStyle = 'rgba(255, 232, 160, 0.72)';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 600, 112);

  // 四角小金飾圓點
  ctx.fillStyle = '#ffe28a';
  for (const [x, y] of [[30, 30], [610, 30], [30, 122], [610, 122]]) {
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 左右古典撲克花色飾紋
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 38px Georgia, serif';
  ctx.fillStyle = '#ffe28a';
  ctx.fillText('♠', 66, 78);
  ctx.fillStyle = '#ffa8be';
  ctx.fillText('♥', 574, 78);

  const clean = String(titleText || 'Poker Room').replace(/^🃏\s*/, '');
  const isLatin = /^[A-Za-z0-9\s\-&'!.]+$/.test(clean);
  ctx.fillStyle = '#fff6dc';
  ctx.font = isLatin
    ? 'bold 68px Georgia, "Times New Roman", serif'
    : 'bold 62px "LXGW WenKai TC", "Noto Sans TC", serif';
  ctx.fillText(clean, 320, 79);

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
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, depthWrite: false }));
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

  const at = new THREE.Vector3();
  // 牌子收起來時（鏡頭就在門旁邊），牌子和透明點擊區也點不到，不然點地上會突然回家；看得到的門照樣能點
  for (const o of [sign, hit]) {
    const touch = o.raycast;
    o.raycast = function (...a) { if (sign.visible) touch?.apply(this, a); };
  }
  return {
    group: g,
    setSign,
    /** 鏡頭太靠近招牌會蓋住半個畫面（2026-12-28）：near 公尺內先收起來 */
    signFor(cam, near = 7) { sign.visible = sign.getWorldPosition(at).distanceTo(cam) > near; },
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

/** 中央主建築：巴洛克古典風格「大老二撲克牌館」（2026-12-03 家長選方案 1：巴洛克藍金穹頂＋象牙白壁柱外牆＋拱形對開門＋拱心石暖光格子窗） */
function makeBigTwoPavilion(colors, titleText) {
  const g = new THREE.Group();
  const ivory = smoothMat('#fbf5e9', { roughness: 0.68 });
  const warmStone = smoothMat('#e5dac6', { roughness: 0.76 });
  const trimStone = smoothMat('#f2e8d6', { roughness: 0.7 });
  const gold = smoothMat('#e8b83f', { roughness: 0.32, metalness: 0.34 });
  const burgundy = smoothMat('#5c1d25', { roughness: 0.58 });
  const domeBlue = smoothMat('#5c9cc6', { roughness: 0.42, metalness: 0.08 });
  const lampGlow = smoothMat('#fff3b0', { roughness: 0.18, emissive: '#ffca4b', emissiveIntensity: 0.85 });

  // 1. 古典大理石雙層圓形基座＋門前半圓雙階梯
  const baseLow = new THREE.Mesh(new THREE.CylinderGeometry(4.48, 4.65, 0.22, 32), warmStone);
  baseLow.position.y = 0.11;
  baseLow.receiveShadow = true;
  baseLow.castShadow = true;
  g.add(baseLow);

  const baseTop = new THREE.Mesh(new THREE.CylinderGeometry(4.18, 4.32, 0.18, 32), ivory);
  baseTop.position.y = 0.31;
  baseTop.receiveShadow = true;
  baseTop.castShadow = true;
  g.add(baseTop);

  // 門前兩階半圓大理石台階
  for (let s = 0; s < 2; s++) {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75 - s * 0.24, 1.85 - s * 0.24, 0.14, 20, 1, false, -Math.PI / 2, Math.PI),
      s === 0 ? warmStone : ivory,
    );
    step.position.set(0, 0.07 + s * 0.14, 3.85);
    step.receiveShadow = true;
    g.add(step);
  }

  // 2. 象牙白石雕外牆＋底部切石基座帶＋腰線＋古典齒飾簷口
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.68, 3.74, 3.16, 32), ivory);
  wall.position.y = 1.98;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const rusticated = new THREE.Mesh(new THREE.CylinderGeometry(3.82, 3.86, 0.68, 32), warmStone);
  rusticated.position.y = 0.74;
  rusticated.receiveShadow = true;
  g.add(rusticated);

  const belt = new THREE.Mesh(torusGeo(3.84, 0.075, 8, 36), trimStone);
  belt.position.y = 1.1;
  belt.rotation.x = Math.PI / 2;
  g.add(belt);

  // 環繞外牆 10 根立體古典壁柱（避開正前方大門區）
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (Math.cos(a) > 0.82 && Math.abs(Math.sin(a)) < 0.62) continue; // 正面保留給雙柱大門門廊
    const px = Math.sin(a) * 3.74;
    const pz = Math.cos(a) * 3.74;
    const pil = new THREE.Group();
    pil.position.set(px, 0.4, pz);
    pil.rotation.y = a;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.26), warmStone);
    plinth.position.y = 0.36;
    pil.add(plinth);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.22, 0.18), trimStone);
    shaft.position.y = 1.83;
    pil.add(shaft);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.26), gold);
    cap.position.y = 3.0;
    pil.add(cap);
    g.add(pil);
  }

  // 上緣古典簷口、金色飾帶與齒飾（Dentils）
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(4.06, 3.92, 0.26, 32), ivory);
  cornice.position.y = 3.64;
  cornice.castShadow = true;
  g.add(cornice);

  const goldFrieze = new THREE.Mesh(torusGeo(3.88, 0.08, 8, 36), gold);
  goldFrieze.position.y = 3.47;
  goldFrieze.rotation.x = Math.PI / 2;
  g.add(goldFrieze);

  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const dentil = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.16), trimStone);
    dentil.position.set(Math.sin(a) * 3.92, 3.36, Math.cos(a) * 3.92);
    dentil.rotation.y = a;
    g.add(dentil);
  }

  // 3. 巴洛克藍金穹頂（方案 1）：鼓座女兒牆＋藍金肋圓穹頂＋金色小燈籠塔
  const parapet = new THREE.Mesh(new THREE.CylinderGeometry(3.96, 4.02, 0.34, 32), trimStone);
  parapet.position.y = 3.92;
  g.add(parapet);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const urn = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), gold);
    urn.position.set(Math.sin(a) * 3.92, 4.18, Math.cos(a) * 3.92);
    g.add(urn);
  }

  // 優美巴洛克弧線藍穹頂
  const domePts = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const ang = u * (Math.PI / 2);
    const rad = Math.max(0.05, Math.cos(ang) * 3.74);
    const yy = 4.02 + Math.sin(ang) * 2.75 + Math.sin(u * Math.PI) * 0.22;
    domePts.push([rad, yy]);
  }
  const dome = new THREE.Mesh(latheGeo(domePts, 36), domeBlue);
  dome.castShadow = true;
  g.add(dome);

  // 12 條立體金色穹頂肋條
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let k = 0; k < 10; k++) {
      const u = (k + 0.5) / 10;
      const ang = u * (Math.PI / 2);
      const rad = Math.cos(ang) * 3.77;
      const yy = 4.02 + Math.sin(ang) * 2.75 + Math.sin(u * Math.PI) * 0.22;
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), gold);
      seg.position.set(Math.sin(a) * rad, yy, Math.cos(a) * rad);
      g.add(seg);
    }
  }

  // 頂端巴洛克金色小燈籠塔（Cupola）與皇冠尖頂
  const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.22, 16), gold);
  cupBase.position.y = 6.78;
  g.add(cupBase);
  const cupCore = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.72, 14), lampGlow);
  cupCore.position.y = 7.22;
  g.add(cupCore);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.78, 8), ivory);
    col.position.set(Math.sin(a) * 0.62, 7.24, Math.cos(a) * 0.62);
    g.add(col);
  }
  const cupCap = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  cupCap.position.y = 7.58;
  g.add(cupCap);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.68, 10), gold);
  spire.position.y = 8.48;
  g.add(spire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lampGlow);
  orb.position.y = 8.84;
  g.add(orb);

  // 4. 正面巴洛克古典大門門廊（雙凹槽圓柱＋酒紅描金對開拱門＋扇形氣窗＋捲渦斷山花＋皇冠徽章）
  const portal = new THREE.Group();
  portal.position.set(0, 0.4, 3.62);
  g.add(portal);

  // 石雕門廊框座
  const surround = new THREE.Mesh(new THREE.BoxGeometry(2.96, 2.86, 0.52), trimStone);
  surround.position.set(0, 1.43, -0.04);
  surround.castShadow = true;
  portal.add(surround);

  // 酒紅對開雕花木門＋扇形暖光氣窗貼圖
  const doorTex = makeBaroqueDoorTexture();
  const doorMat = doorTex
    ? smoothMat('#ffffff', { map: doorTex, roughness: 0.48 })
    : burgundy;
  const doorFace = new THREE.Mesh(
    new THREE.BoxGeometry(2.04, 2.54, 0.14),
    [burgundy, burgundy, burgundy, burgundy, doorMat, burgundy],
  );
  doorFace.position.set(0, 1.27, 0.2);
  portal.add(doorFace);

  // 立體金色黃銅門把（雙環凸出光澤）
  for (const sx of [-0.14, 0.14]) {
    const handle = new THREE.Mesh(torusGeo(0.065, 0.02, 8, 14), gold);
    handle.position.set(sx, 1.06, 0.3);
    portal.add(handle);
  }

  // 左右古典古典圓柱（大理石柱礎＋象牙白圓柱＋金色捲渦柱頭）
  for (const side of [-1, 1]) {
    const cx = side * 1.28;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.5), warmStone);
    ped.position.set(cx, 0.21, 0.28);
    ped.castShadow = true;
    portal.add(ped);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 2.26, 14), ivory);
    col.position.set(cx, 1.54, 0.28);
    col.castShadow = true;
    portal.add(col);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.46), gold);
    cap.position.set(cx, 2.74, 0.28);
    portal.add(cap);
    for (const vx of [-0.19, 0.19]) {
      const volute = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), gold);
      volute.position.set(cx + vx, 2.66, 0.44);
      portal.add(volute);
    }

    // 兩側復古暖光小壁燈
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.26), gold);
    bracket.position.set(side * 1.66, 1.72, 0.16);
    portal.add(bracket);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lampGlow);
    bulb.position.set(side * 1.66, 1.84, 0.26);
    portal.add(bulb);
  }

  // 門廊上橫樑與巴洛克斷山花＋中央金色皇冠徽章
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.22, 0.64), ivory);
  lintel.position.set(0, 2.94, 0.24);
  lintel.castShadow = true;
  portal.add(lintel);

  for (const side of [-1, 1]) {
    const pedWing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.42), trimStone);
    pedWing.position.set(side * 0.92, 3.22, 0.26);
    pedWing.rotation.z = -side * 0.28;
    portal.add(pedWing);
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.46), gold);
    goldEdge.position.set(side * 0.92, 3.31, 0.26);
    goldEdge.rotation.z = -side * 0.28;
    portal.add(goldEdge);
  }

  const cartoucheRim = new THREE.Mesh(torusGeo(0.32, 0.06, 8, 20), gold);
  cartoucheRim.position.set(0, 3.3, 0.34);
  portal.add(cartoucheRim);
  const cartoucheCore = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18), burgundy);
  cartoucheCore.rotation.x = Math.PI / 2;
  cartoucheCore.position.set(0, 3.3, 0.32);
  portal.add(cartoucheCore);
  const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), gold);
  crownGem.position.set(0, 3.3, 0.4);
  portal.add(crownGem);

  // 巴洛克描金酒紅木製招牌（2026-12-03 家長定改為「Poker Room」，滿版無黑角）
  const signTex = makeBaroqueSignTexture(titleText || 'Poker Room');
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.88, 0.16), gold);
  signFrame.position.set(0, 3.84, 0.32);
  portal.add(signFrame);
  const signMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.42, 0.78, 0.18),
    [burgundy, burgundy, burgundy, burgundy, signTex ? smoothMat('#ffffff', { map: signTex, roughness: 0.42 }) : burgundy, burgundy],
  );
  signMesh.position.set(0, 3.84, 0.34);
  portal.add(signMesh);

  // 5. 四扇巴洛克拱心石暖光格子窗（環繞建築兩側與側後方）
  const winTex = makeBaroqueWindowTexture();
  const winFaceMat = winTex
    ? smoothMat('#ffffff', { map: winTex, roughness: 0.35, emissive: '#ffcf6e', emissiveIntensity: 0.22 })
    : lampGlow;
  const winAngles = [-1.02, 1.02, -2.14, 2.14];
  for (const ang of winAngles) {
    const wg = new THREE.Group();
    wg.position.set(Math.sin(ang) * 3.74, 1.96, Math.cos(ang) * 3.74);
    wg.rotation.y = ang;

    // 象牙白拱窗立體石框
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.66, 0.18), trimStone);
    wg.add(frame);
    // 暖光十字格子窗面
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 1.48, 0.22),
      [trimStone, trimStone, trimStone, trimStone, winFaceMat, trimStone],
    );
    wg.add(pane);
    // 頂部金色拱心石（Keystone）
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.26), gold);
    keystone.position.set(0, 0.84, 0.04);
    wg.add(keystone);
    // 底部凸出雕花窗台與迷你石柱欄杆
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 0.34), ivory);
    sill.position.set(0, -0.86, 0.08);
    wg.add(sill);
    for (const bx of [-0.46, -0.16, 0.16, 0.46]) {
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 8), warmStone);
      bal.position.set(bx, -1.03, 0.1);
      wg.add(bal);
    }
    g.add(wg);
  }

  g.traverse((o) => { o.userData.gwAction = 'gw-bigtwo'; });
  return g;
}

/** 會緩緩旋轉、可實際入座觀景的 3D 粉彩摩天輪（2026-12-03 重設計挑高開放式皇家觀景車廂：內高 2.55m 完整容納小公主與皇冠，輪框不穿車廂） */
function makeFerrisWheel() {
  const g = new THREE.Group();
  const legMat = smoothMat('#c3a6e8', { roughness: 0.55 });
  const rimMat = smoothMat('#f5c443', { roughness: 0.36, metalness: 0.26 });
  const spokeMat = smoothMat('#fff0d6', { roughness: 0.5 });
  const ivoryMat = smoothMat('#fff8ec', { roughness: 0.65 });
  const cushionMat = smoothMat('#ffe3ec', { roughness: 0.6 });
  const cabCols = ['#ff85ad', '#7fd4f5', '#ffd166', '#8be0a4', '#cfa8ff', '#ffad85', '#7fd4f5', '#ffd166'];

  const WHEEL_Y = 9.75;
  const WHEEL_R = 6.2;
  const RIM_Z = 0.98;       // 雙輪框前後距離 1.96m，寬於車廂深度 1.48m，輪框完全不穿過車廂
  const FLOOR_OFF = -2.62;  // 車廂地板相對掛點 y 偏移（內高 2.55m，小公主含皇冠高 2.15m，頭頂保留 0.5m 寬裕空間）

  // 底座與登車小台階＋加高加寬 A 字支架
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.46, 4.0), smoothMat('#f4ede2', { roughness: 0.76 }));
  base.position.y = 0.23;
  base.receiveShadow = true;
  g.add(base);
  const deckRim = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.18, 1.15), cushionMat);
  deckRim.position.set(0, 0.09, 2.35);
  g.add(deckRim);

  for (const zSide of [-1.28, 1.28]) {
    for (const xSide of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 10.6, 10), legMat);
      leg.position.set(xSide * 1.95, 5.15, zSide);
      leg.rotation.z = xSide * 0.36;
      leg.castShadow = true;
      g.add(leg);
    }
    // 支架中間橫撐（更穩固像真實遊樂園摩天輪）
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 8), rimMat);
    brace.rotation.z = Math.PI / 2;
    brace.position.set(0, 4.4, zSide);
    g.add(brace);
  }

  // 轉輪群組
  const wheel = new THREE.Group();
  wheel.position.set(0, WHEEL_Y, 0);
  g.add(wheel);

  for (const zOff of [-RIM_Z, RIM_Z]) {
    const rim = new THREE.Mesh(torusGeo(WHEEL_R, 0.14, 10, 40), rimMat);
    rim.position.z = zOff;
    wheel.add(rim);
    const innerRim = new THREE.Mesh(torusGeo(WHEEL_R * 0.62, 0.08, 8, 32), spokeMat);
    innerRim.position.z = zOff;
    wheel.add(innerRim);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, RIM_Z * 2 + 0.9, 18), smoothMat('#ff8fb1', { roughness: 0.4 }));
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  for (const zSide of [-(RIM_Z + 0.46), RIM_Z + 0.46]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), rimMat);
    cap.position.z = zSide;
    wheel.add(cap);
  }

  const gondolas = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (const zOff of [-RIM_Z, RIM_Z]) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, WHEEL_R * 2, 6), spokeMat);
      spoke.position.z = zOff;
      spoke.rotation.z = a;
      wheel.add(spoke);
    }
    // 連接前後兩輪框的車廂金色吊軸
    const axX = Math.cos(a) * WHEEL_R;
    const axY = Math.sin(a) * WHEEL_R;
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, RIM_Z * 2 + 0.12, 8), rimMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(axX, axY, 0);
    wheel.add(axle);

    // 挑高開放式皇家觀景車廂（寬 1.66 × 深 1.48 × 內高 2.55，圓潤可愛、四周通透看得到小公主）
    const cab = new THREE.Group();
    cab.position.set(axX, axY, 0);
    const colMat = smoothMat(cabCols[i], { roughness: 0.44 });

    // 車廂底盤＋底部圓弧托座
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.16, 1.48), colMat);
    floor.position.y = FLOOR_OFF;
    floor.castShadow = true;
    cab.add(floor);
    const underPan = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.48, 0.18, 12), rimMat);
    underPan.position.y = FLOOR_OFF - 0.16;
    cab.add(underPan);

    // 車內加高靠背軟墊長椅（長椅頂面在 FLOOR_OFF + 0.36，讓小公主自然坐著不沉底）
    const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.48), ivoryMat);
    benchBase.position.set(0, FLOOR_OFF + 0.2, -0.26);
    cab.add(benchBase);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.09, 0.46), cushionMat);
    cushion.position.set(0, FLOOR_OFF + 0.35, -0.26);
    cab.add(cushion);

    // 四面半高彩繪包邊車身（正面矮護欄方便看小公主，附象牙白扶手頂條）
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.72, 0.1), colMat);
    backWall.position.set(0, FLOOR_OFF + 0.44, -0.69);
    cab.add(backWall);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.46, 0.1), colMat);
    frontWall.position.set(0, FLOOR_OFF + 0.31, 0.69);
    cab.add(frontWall);
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.14), ivoryMat);
    frontTrim.position.set(0, FLOOR_OFF + 0.56, 0.69);
    cab.add(frontTrim);
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 0.14), ivoryMat);
    backTrim.position.set(0, FLOOR_OFF + 0.82, -0.69);
    cab.add(backTrim);
    for (const sx of [-0.78, 0.78]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 1.42), colMat);
      sideWall.position.set(sx, FLOOR_OFF + 0.37, 0);
      cab.add(sideWall);
      const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 1.46), ivoryMat);
      sideTrim.position.set(sx, FLOOR_OFF + 0.68, 0);
      cab.add(sideTrim);
    }

    // 四角挑高纖細金色支撐柱（高度 2.55m，視野全開放）
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.64, 0.64]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.55, 8), rimMat);
        post.position.set(sx, FLOOR_OFF + 1.32, sz);
        cab.add(post);
      }
    }

    // 頂部吊架連桿＋優美拱形涼亭遮陽頂篷（頂底在 y = -0.02，離小公主皇冠還有 0.5m 空間！）
    const roofRim = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 1.6), rimMat);
    roofRim.position.y = -0.02;
    cab.add(roofRim);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.26, 0.56, 4), colMat);
    roof.position.y = 0.28;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    cab.add(roof);
    const roofOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), rimMat);
    roofOrb.position.y = 0.58;
    cab.add(roofOrb);

    wheel.add(cab);
    gondolas.push({ mesh: cab, baseAngle: a });
  }

  g.traverse((o) => { o.userData.gwAction = 'gw-ferris'; });

  let angle = 0;
  let speedMult = 1;
  const BASE_SPEED = 0.2;

  function cabSeatWorld(index) {
    const idx = ((index % gondolas.length) + gondolas.length) % gondolas.length;
    const totalA = gondolas[idx].baseAngle + angle;
    const lx = Math.cos(totalA) * WHEEL_R;
    // 坐姿：小公主髖部在 group.y + 0.48，對齊長椅面 FLOOR_OFF + 0.39 → group.y = FLOOR_OFF - 0.09（皇冠頂端在 -0.56，完全低於車頂 -0.02！）
    const ly = WHEEL_Y + Math.sin(totalA) * WHEEL_R + FLOOR_OFF - 0.09;
    const lz = -0.18;
    const ry = g.rotation.y || 0;
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    return {
      x: g.position.x + lx * c + lz * s,
      y: g.position.y + ly,
      z: g.position.z - lx * s + lz * c,
      heading: ry,
    };
  }

  function nearestBottomCab() {
    let best = 0;
    let minY = Infinity;
    for (let i = 0; i < gondolas.length; i++) {
      const y = Math.sin(gondolas[i].baseAngle + angle);
      if (y < minY) { minY = y; best = i; }
    }
    return best;
  }

  return {
    group: g,
    setSpeed(mult = 1) { speedMult = mult > 0 ? mult : 1; },
    speedMult: () => speedMult,
    nearestCab: nearestBottomCab,
    getSeatWorld: cabSeatWorld,
    update(t, dt = 1 / 60) {
      angle += Math.min(dt, 0.1) * BASE_SPEED * speedMult;
      wheel.rotation.z = angle;
      for (const cab of gondolas) cab.mesh.rotation.z = -angle; // 保持車廂永遠水平垂直
    },
  };
}

/** 巴洛克旋轉木馬大理石鑲嵌地板貼圖（512×512：象牙白＋淡粉金放射羅盤花磚） */
function makeCarouselFloorTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const cx = 256;
  const cy = 256;
  ctx.fillStyle = '#fbf4e6';
  ctx.fillRect(0, 0, 512, 512);

  // 16 片象牙白／淡玫瑰粉交錯放射大理石花扇
  const slices = 16;
  for (let i = 0; i < slices; i++) {
    const a0 = (i / slices) * Math.PI * 2;
    const a1 = ((i + 1) / slices) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 248, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#fff9ee' : '#fdeef3';
    ctx.fill();
  }

  // 同心描金鑲嵌圓環與古典花紋點綴
  for (const [r, w, col] of [[242, 8, '#e8b843'], [220, 3, '#f2cf72'], [158, 5, '#e8b843'], [94, 4, '#e8b843']]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(229, 178, 58, 0.55)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < slices; i++) {
    const a = (i / slices) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94);
    ctx.lineTo(cx + Math.cos(a) * 242, cy + Math.sin(a) * 242);
    ctx.stroke();
  }
  // 小金色菱形嵌花
  ctx.fillStyle = '#f0c44d';
  for (let i = 0; i < slices; i++) {
    const a = ((i + 0.5) / slices) * Math.PI * 2;
    const x = cx + Math.cos(a) * 190;
    const y = cy + Math.sin(a) * 190;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(10, 0); ctx.lineTo(0, 6); ctx.lineTo(-10, 0); ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 巴洛克旋轉木馬棚內天頂彩繪貼圖（512×512：暖奶油金放射天頂＋描金花環） */
function makeCarouselCeilingTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const cx = 256;
  const cy = 256;
  const g = ctx.createRadialGradient(cx, cy, 24, cx, cy, 256);
  g.addColorStop(0, '#fff7d6');
  g.addColorStop(0.55, '#fde8be');
  g.addColorStop(1, '#f7d5a8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const rays = 16;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = ((i + 1) / rays) * Math.PI * 2;
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 250, a0, a1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(220, 166, 46, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * 250, cy + Math.sin(a0) * 250);
    ctx.stroke();
  }
  for (const r of [85, 168, 232]) {
    ctx.strokeStyle = '#e5b23a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 巴洛克中央八角柱拱形珠光鏡板貼圖（象牙金框＋拱形閃亮鏡面＋斜向水晶高光） */
function makeBaroqueMirrorTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  // 象牙白宮廷雕花底板
  ctx.fillStyle = '#fbf3e4';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#e8b83f';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 496);

  // 拱形珠光鏡面
  const cx = 128;
  const archY = 124;
  const archR = 82;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 444);
  ctx.lineTo(cx - archR, 444);
  ctx.closePath();
  const mg = ctx.createLinearGradient(40, 60, 220, 440);
  mg.addColorStop(0, '#f2fbff');
  mg.addColorStop(0.35, '#cbe8fc');
  mg.addColorStop(0.7, '#fff3e2');
  mg.addColorStop(1, '#d9eefc');
  ctx.fillStyle = mg;
  ctx.fill();
  ctx.clip();

  // 鏡面斜向閃亮高光條
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.moveTo(20, 260); ctx.lineTo(220, 90); ctx.lineTo(245, 118); ctx.lineTo(45, 288);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.moveTo(40, 355); ctx.lineTo(230, 195); ctx.lineTo(244, 210); ctx.lineTo(54, 370);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 描金拱框與頂端小寶石裝飾
  ctx.strokeStyle = '#e5b23a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, archY, archR, Math.PI, 0, false);
  ctx.lineTo(cx + archR, 444);
  ctx.lineTo(cx - archR, 444);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#ff85ad';
  ctx.beginPath();
  ctx.arc(cx, 32, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2c64d';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 夢幻豪華巴洛克風格、可實際近距離騎乘的 3D 旋轉木馬（2026-12-03 升級八角鏡面雕金柱、暖光水晶燈串、巴洛克天頂與花磚地板） */
function makeCarousel() {
  const g = new THREE.Group();
  const gold = smoothMat('#f2c249', { roughness: 0.3, metalness: 0.34 });
  const ivory = smoothMat('#fbf4e6', { roughness: 0.62 });
  const pink = smoothMat('#ff8aad', { roughness: 0.46 });
  const roseGem = smoothMat('#ff6e9c', { roughness: 0.22, emissive: '#ff6e9c', emissiveIntensity: 0.25 });
  const bulbGlow = smoothMat('#fff8cc', { roughness: 0.15, emissive: '#ffd166', emissiveIntensity: 0.95 });

  // 1. 巴洛克大理石鑲嵌轉盤底座
  const floorTex = makeCarouselFloorTexture();
  const floorTopMat = floorTex ? smoothMat('#ffffff', { map: floorTex, roughness: 0.56 }) : ivory;
  const stageSideMat = smoothMat('#f6ebd8', { roughness: 0.66 });
  const stage = new THREE.Mesh(
    new THREE.CylinderGeometry(3.38, 3.65, 0.48, 32),
    [stageSideMat, floorTopMat, stageSideMat],
  );
  stage.position.y = 0.24;
  stage.receiveShadow = true;
  g.add(stage);

  const stageTrim = new THREE.Mesh(torusGeo(3.42, 0.085, 8, 36), gold);
  stageTrim.position.y = 0.48;
  stageTrim.rotation.x = Math.PI / 2;
  g.add(stageTrim);

  const spin = new THREE.Group();
  spin.position.y = 0.48;
  g.add(spin);

  // 2. 中央巴洛克八角鏡面雕金主柱（近距離視角正後方最華麗焦點！）
  const mirrorTex = makeBaroqueMirrorTexture();
  const mirrorMat = mirrorTex
    ? smoothMat('#ffffff', { map: mirrorTex, roughness: 0.24, metalness: 0.14 })
    : smoothMat('#d8effc', { roughness: 0.25 });

  // 柱底古典大理石與金環基座
  const colBaseLow = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.14, 0.26, 16), ivory);
  colBaseLow.position.y = 0.13;
  spin.add(colBaseLow);
  const colBaseRing = new THREE.Mesh(torusGeo(0.98, 0.065, 8, 24), gold);
  colBaseRing.position.y = 0.28;
  colBaseRing.rotation.x = Math.PI / 2;
  spin.add(colBaseRing);

  // 八角核心柱體＋8 面巴洛克拱形鏡板＋8 根立體金色隅柱
  const coreCol = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 3.1, 8), ivory);
  coreCol.position.y = 1.82;
  spin.add(coreCol);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    // 鏡板朝外貼在八角面上
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.52), mirrorMat);
    const ma = a + Math.PI / 8;
    panel.position.set(Math.sin(ma) * 0.82, 1.82, Math.cos(ma) * 0.82);
    panel.rotation.y = ma;
    spin.add(panel);

    // 轉角細金柱
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 3.12, 8), gold);
    rib.position.set(Math.sin(a) * 0.86, 1.82, Math.cos(a) * 0.86);
    spin.add(rib);

    // 柱頂暖光水晶吊燈點綴
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), bulbGlow);
    drop.position.set(Math.sin(ma) * 1.12, 3.32, Math.cos(ma) * 1.12);
    spin.add(drop);
  }

  // 中央柱頂巴洛克雕金花冠柱頭＋玫瑰粉寶石
  const capRing = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.92, 0.34, 16), gold);
  capRing.position.y = 3.44;
  spin.add(capRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), roseGem);
    gem.position.set(Math.sin(a) * 1.04, 3.44, Math.cos(a) * 1.04);
    spin.add(gem);
  }

  // 3. 粉白條紋巴洛克圓頂＋棚內放射彩繪天頂＋粉金波浪垂簾＋16 顆發光暖黃水晶燈串
  const panels = 12;
  const roofMats = [pink, smoothMat('#fff7ee', { roughness: 0.55 })];
  for (let i = 0; i < panels; i++) {
    const a0 = (i / panels) * Math.PI * 2;
    const wedge = new THREE.Mesh(
      new THREE.ConeGeometry(3.68, 1.92, 12, 1, false, a0, (Math.PI * 2) / panels + 0.02),
      roofMats[i % 2],
    );
    wedge.position.y = 4.62;
    wedge.castShadow = true;
    spin.add(wedge);
  }
  // 棚內天頂彩繪圓盤（朝下，近距離從棚簷下抬頭一看超夢幻！）
  const ceilTex = makeCarouselCeilingTexture();
  const ceilMat = ceilTex
    ? smoothMat('#ffffff', { map: ceilTex, roughness: 0.55, emissive: '#ffe6a8', emissiveIntensity: 0.14 })
    : smoothMat('#fde8be', { roughness: 0.6 });
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(3.54, 32), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 3.65;
  spin.add(ceiling);

  const rim = new THREE.Mesh(torusGeo(3.58, 0.13, 8, 32), gold);
  rim.position.y = 3.66;
  rim.rotation.x = Math.PI / 2;
  spin.add(rim);

  // 16 瓣粉金巴洛克波浪垂簾＋暖黃發光水晶燈串（繞棚簷一整圈）
  const valanceCount = 16;
  for (let i = 0; i < valanceCount; i++) {
    const a = (i / valanceCount) * Math.PI * 2;
    const vx = Math.sin(a) * 3.46;
    const vz = Math.cos(a) * 3.46;
    const swag = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), i % 2 === 0 ? pink : ivory);
    swag.scale.set(1.25, 0.72, 0.35);
    swag.position.set(vx, 3.48, vz);
    swag.rotation.y = a;
    spin.add(swag);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), bulbGlow);
    bulb.position.set(Math.sin(a) * 3.42, 3.24, Math.cos(a) * 3.42);
    spin.add(bulb);
  }

  const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), gold);
  topOrb.position.y = 5.66;
  spin.add(topOrb);

  // 4. 6 匹皇家巴洛克雕塑小木馬（金色雕環立柱＋描金刺繡絨鞍＋頭頂金色羽冠飾）
  const PONY_R = 2.28;
  const PONY_BASE_Y = 1.02;
  const ponies = [];
  const ponyCols = ['#ffffff', '#ffd6e6', '#cfeaff', '#fff0b3', '#e2d1ff', '#d6f5d6'];
  const saddleCols = ['#ff7fa8', '#6ec3f5', '#e8a828', '#b284f0', '#63c78d', '#ff9966'];

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * PONY_R;
    const pz = Math.sin(a) * PONY_R;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 3.64, 10), gold);
    pole.position.set(px, 1.82, pz);
    spin.add(pole);
    // 立柱巴洛克裝飾金環
    for (const cy of [0.22, 2.35, 3.35]) {
      const collar = new THREE.Mesh(torusGeo(0.08, 0.025, 6, 12), gold);
      collar.position.set(px, cy, pz);
      collar.rotation.x = Math.PI / 2;
      spin.add(collar);
    }

    // 圓潤皇家小木馬（沿切線面向前方旋轉方向：heading = Math.PI - a）
    const pony = new THREE.Group();
    pony.position.set(px, PONY_BASE_Y, pz);
    pony.rotation.y = Math.PI - a;

    const bodyMat = smoothMat(ponyCols[i], { roughness: 0.42 });
    const saddleMat = smoothMat(saddleCols[i], { roughness: 0.38 });
    const maneMat = smoothMat(mixHex(saddleCols[i], '#ffffff', 0.35), { roughness: 0.48 });

    // 圓潤馬身
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
    torso.scale.set(0.82, 0.85, 1.68);
    torso.castShadow = true;
    pony.add(torso);

    // 描金刺繡絨布馬鞍＋金邊流蘇帶
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 8), saddleMat);
    saddle.scale.set(0.96, 0.56, 1.06);
    saddle.position.set(0, 0.17, -0.02);
    pony.add(saddle);
    const saddleTrim = new THREE.Mesh(torusGeo(0.28, 0.028, 6, 18), gold);
    saddleTrim.position.set(0, 0.06, -0.02);
    saddleTrim.rotation.x = Math.PI / 2;
    saddleTrim.scale.set(0.95, 1.06, 1);
    pony.add(saddleTrim);

    // 優雅馬頸與圓潤馬頭、小耳朵、金色羽冠飾、鬃毛
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.46, 10), bodyMat);
    neck.position.set(0, 0.28, 0.42);
    neck.rotation.x = 0.42;
    pony.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), bodyMat);
    head.scale.set(0.85, 0.9, 1.38);
    head.position.set(0, 0.5, 0.58);
    head.rotation.x = 0.28;
    pony.add(head);

    for (const ex of [-0.08, 0.08]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 6), bodyMat);
      ear.position.set(ex, 0.65, 0.5);
      pony.add(ear);
    }
    // 頭頂皇家金色小羽冠
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 8), gold);
    plume.position.set(0, 0.72, 0.54);
    plume.rotation.x = -0.22;
    pony.add(plume);

    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.18), maneMat);
    mane.position.set(0, 0.4, 0.34);
    mane.rotation.x = 0.38;
    pony.add(mane);

    // 蓬鬆小尾巴
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), maneMat);
    tail.scale.set(0.75, 1.55, 0.85);
    tail.position.set(0, 0.05, -0.56);
    tail.rotation.x = -0.32;
    pony.add(tail);

    // 四隻活潑踏步小馬腿
    const legPos = [[-0.14, -0.32, 0.28, -0.25], [0.14, -0.32, 0.28, 0.2], [-0.14, -0.34, -0.28, 0.22], [0.14, -0.34, -0.28, -0.2]];
    for (const [lx, ly, lz, rx] of legPos) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 8), bodyMat);
      leg.position.set(lx, ly, lz);
      leg.rotation.x = rx;
      pony.add(leg);
    }

    spin.add(pony);
    ponies.push({ mesh: pony, baseAngle: a, phase: i * 1.05, curY: PONY_BASE_Y });
  }

  g.traverse((o) => { o.userData.gwAction = 'gw-carousel'; });

  let angle = 0;
  let bobTime = 0;
  let speedMult = 1;
  const BASE_SPEED = 0.55;

  function seatWorld(index) {
    const idx = ((index % ponies.length) + ponies.length) % ponies.length;
    const p = ponies[idx];
    const px = Math.cos(p.baseAngle) * PONY_R;
    const pz = Math.sin(p.baseAngle) * PONY_R;
    const totalRot = angle + (g.rotation.y || 0);
    const c = Math.cos(totalRot);
    const s = Math.sin(totalRot);
    return {
      x: g.position.x + px * c + pz * s,
      y: g.position.y + 0.48 + p.curY - 0.24,
      z: g.position.z - px * s + pz * c,
      heading: Math.PI - p.baseAngle + totalRot,
    };
  }

  function nearestPony(wx, wz) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < ponies.length; i++) {
      const s = seatWorld(i);
      const d = Math.hypot(s.x - wx, s.z - wz);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  return {
    group: g,
    centerWorld: () => ({ x: g.position.x, z: g.position.z }),
    setSpeed(mult = 1) { speedMult = mult > 0 ? mult : 1; },
    speedMult: () => speedMult,
    nearestPony,
    getSeatWorld: seatWorld,
    update(t, dt = 1 / 60) {
      const step = Math.min(dt, 0.1);
      angle += step * BASE_SPEED * speedMult;
      bobTime += step * (2.6 * (0.65 + speedMult * 0.35));
      spin.rotation.y = angle;
      for (const p of ponies) {
        p.curY = PONY_BASE_Y + Math.sin(bobTime + p.phase) * 0.22;
        p.mesh.position.y = p.curY;
      }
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
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false }));
  sign.scale.set(1.6, 1.0, 1);
  sign.position.set(0, 3.8, 0);
  sign.renderOrder = 9;
  g.add(sign);

  g.traverse((o) => { o.userData.gwAction = tag; });
  return g;
}

/** 遊樂園裡的「🏆 遊戲成績」告示牌（2026-12-03 修正：木柱收於牌背後方，完全不遮擋文字） */
function makeRecordsStand(labelText = '遊戲成績') {
  const g = new THREE.Group();
  const wood = smoothMat('#a97142', { roughness: 0.75 });
  const darkWood = smoothMat('#8a5830', { roughness: 0.78 });
  // 兩根木柱置於牌板後方（z = -0.11），柱頂收在牌背上緣內，正面零穿模
  for (const sx of [-0.74, 0.74]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 2.1, 10), wood);
    leg.position.set(sx, 1.05, -0.11);
    leg.castShadow = true;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 10), darkWood);
    foot.position.set(sx, 0.06, -0.11);
    g.add(foot);
  }
  // 背面木橫條固定牌板
  for (const ry of [1.66, 2.24]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 0.08), darkWood);
    rail.position.set(0, ry, -0.07);
    g.add(rail);
  }
  const tex = textTexture('🏆 ' + labelText, {
    fg: '#5a3518',
    bg: '#fff9e6',
    w: 560,
    h: 240,
    size: 68,
    sub: '點我看對戰戰績',
    round: true,
    border: '#f2b829',
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.36, 1.08, 0.12),
    [wood, wood, wood, wood, smoothMat('#ffffff', { map: tex, roughness: 0.45 }), wood],
  );
  board.position.set(0, 1.98, 0.03);
  board.castShadow = true;
  g.add(board);
  g.traverse((o) => { o.userData.gwAction = 'gw-records'; });
  return g;
}

/** 空中遊樂園淡藍色地磚貼圖（512×512 無縫 4×4 方磚，柔和天藍微棋盤格＋細白磚縫與星點高光） */
function makeSkyTileTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  // 磚縫底色（淡雪白藍）
  ctx.fillStyle = '#eaf6ff';
  ctx.fillRect(0, 0, 512, 512);

  const cells = 4;
  const step = 512 / cells;
  const palette = ['#bfe4ff', '#cbeaff', '#b7dfff', '#d3efff'];
  const gap = 5;

  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = col * step + gap / 2;
      const y = row * step + gap / 2;
      const w = step - gap;
      const h = step - gap;
      const tone = palette[(row * 3 + col) % palette.length];

      // 圓角淡藍磁磚主體
      ctx.fillStyle = tone;
      ctx.beginPath();
      const rad = 10;
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
      ctx.fill();

      // 左上柔和光澤邊
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + h - 10);
      ctx.lineTo(x + 8, y + 8);
      ctx.lineTo(x + w - 10, y + 8);
      ctx.stroke();

      // 右下微淺藍陰影邊（立體磚感）
      ctx.strokeStyle = 'rgba(116, 175, 224, 0.34)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + w - 8, y + 10);
      ctx.lineTo(x + w - 8, y + h - 8);
      ctx.lineTo(x + 10, y + h - 8);
      ctx.stroke();

      // 隔塊加上小小的柔和菱形星紋
      if ((row + col) % 2 === 0) {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.lineTo(cx + 9, cy);
        ctx.lineTo(cx, cy + 9);
        ctx.lineTo(cx - 9, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (THREE.RepeatWrapping) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
  }
  return tex;
}

/** 單朵蓬鬆白雲團（由多顆柔圓球體組成） */
function makeCloudPuff(scale = 1, tint = '#ffffff') {
  const g = new THREE.Group();
  const topMat = smoothMat(tint, { roughness: 0.94 });
  const lowMat = smoothMat(mixHex(tint, '#d8ecff', 0.38), { roughness: 0.95 });
  const puffs = [
    [0, 0.25, 0, 1.35, 0.95, 1.25, topMat],
    [-1.1, 0.02, 0.15, 1.0, 0.78, 0.95, topMat],
    [1.15, 0.05, -0.1, 1.05, 0.8, 0.98, topMat],
    [-0.45, -0.15, 0.65, 0.92, 0.68, 0.85, lowMat],
    [0.52, -0.18, -0.58, 0.95, 0.66, 0.88, lowMat],
  ];
  for (const [x, y, z, sx, sy, sz, mat] of puffs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
  }
  g.scale.setScalar(scale);
  return mergeStatic(g); // 一朵雲一次畫完（57 朵）
}

/** 圍繞空中遊樂園的兩層浮動雲朵（內圈護邊雲＋外圈與下層空中雲海） */
function makeCloudSurround(walkR) {
  const root = new THREE.Group();
  const clouds = [];

  // 1. 內圈護邊雲：緊貼淡藍地磚邊緣 360° 柔和包圍
  const rimCount = 28;
  for (let i = 0; i < rimCount; i++) {
    const a = (i / rimCount) * Math.PI * 2;
    const dist = walkR + 1.55 + (i % 3) * 0.48;
    const scale = 1.45 + (i % 4) * 0.22;
    const baseY = TOP - 0.55 + (i % 3) * 0.28;
    const c = makeCloudPuff(scale, i % 5 === 0 ? '#f7fbff' : '#ffffff');
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;
    c.position.set(bx, baseY, bz);
    c.rotation.y = -a + (i % 2 ? 0.35 : -0.35);
    root.add(c);
    clouds.push({
      mesh: c,
      bx,
      by: baseY,
      bz,
      phase: i * 0.72,
      speedY: 0.75 + (i % 4) * 0.14,
      ampY: 0.22 + (i % 3) * 0.08,
      driftX: Math.cos(a + 1.57) * 0.28,
      driftZ: Math.sin(a + 1.57) * 0.28,
      speedD: 0.32 + (i % 3) * 0.07,
    });
  }

  // 2. 外圈空中雲朵：漂浮在更遠處不同高度，營造高空立體感
  const outerCount = 22;
  for (let i = 0; i < outerCount; i++) {
    const a = (i / outerCount) * Math.PI * 2 + 0.18;
    const dist = walkR + 8.5 + (i % 4) * 4.8;
    const scale = 2.2 + (i % 3) * 0.75;
    const baseY = -3.8 + (i % 5) * 1.55;
    const c = makeCloudPuff(scale, i % 3 === 0 ? '#f4faff' : '#ffffff');
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;
    c.position.set(bx, baseY, bz);
    c.rotation.y = i * 0.9;
    root.add(c);
    clouds.push({
      mesh: c,
      bx,
      by: baseY,
      bz,
      phase: i * 1.15 + 1.2,
      speedY: 0.55 + (i % 3) * 0.12,
      ampY: 0.45 + (i % 3) * 0.15,
      driftX: Math.cos(a + 1.57) * 0.65,
      driftZ: Math.sin(a + 1.57) * 0.65,
      speedD: 0.22 + (i % 4) * 0.05,
    });
  }

  // 3. 平台下方遠景柔雲海（鏡頭拉遠或地圖模式看下方也是雲海）
  const underSpots = [
    [0, -6.2, 0, 5.2], [-12, -5.8, -10, 4.0], [13, -6.0, -9, 4.2],
    [-11, -5.6, 11, 3.8], [12, -5.9, 12, 4.1], [0, -6.5, -18, 4.4], [0, -6.3, 18, 4.2],
  ];
  underSpots.forEach(([bx, by, bz, sc], i) => {
    const c = makeCloudPuff(sc, '#eef7ff');
    c.position.set(bx, by, bz);
    c.rotation.y = i * 1.3;
    root.add(c);
    clouds.push({
      mesh: c,
      bx,
      by,
      bz,
      phase: i * 1.7,
      speedY: 0.42 + (i % 3) * 0.08,
      ampY: 0.35,
      driftX: 0.5,
      driftZ: 0.35,
      speedD: 0.18,
    });
  });

  root.traverse((o) => { o.raycast = () => {}; });
  return {
    group: root,
    update(t) {
      for (const cl of clouds) {
        const dy = Math.sin(t * cl.speedY + cl.phase) * cl.ampY;
        const dr = Math.sin(t * cl.speedD + cl.phase * 1.3);
        cl.mesh.position.set(cl.bx + cl.driftX * dr, cl.by + dy, cl.bz + cl.driftZ * dr);
      }
    },
  };
}

/** 天空遊樂園星光小路燈（取代原本草地邊緣的樹） */
function makeSkyLamp() {
  const g = new THREE.Group();
  const white = smoothMat('#f7fbff', { roughness: 0.55 });
  const gold = smoothMat('#f4c44e', { roughness: 0.35, metalness: 0.25 });
  const glow = smoothMat('#fff2b2', { roughness: 0.2, emissive: '#ffd166', emissiveIntensity: 0.72 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.32, 10), white);
  base.position.y = 0.16;
  base.castShadow = true;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.35, 10), white);
  pole.position.y = 1.45;
  pole.castShadow = true;
  g.add(pole);

  const collar = new THREE.Mesh(torusGeo(0.14, 0.04, 8, 14), gold);
  collar.position.y = 2.55;
  collar.rotation.x = Math.PI / 2;
  g.add(collar);

  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), glow);
  lamp.position.y = 2.88;
  g.add(lamp);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.26, 8), gold);
  cap.position.y = 3.24;
  g.add(cap);

  return g;
}

/**
 * 建造獨立的 3D 空中遊戲世界遊樂園（位於原點 (0, 0)，淡藍地磚浮空平台＋兩層浮動雲朵包圍）。
 */
export function buildGameWorldPark(colors = {}, cfg = {}, labels = {}) {
  const park = cfg.park || {};
  const walkR = park.grassR || 21.8;
  const g = new THREE.Group();
  g.name = 'game-world-park';

  // 1. 空中淡藍色地磚浮空平台（取代原本綠地＋沙灘）
  const tileTex = makeSkyTileTexture();
  const topMat = tileTex
    ? smoothMat('#ffffff', { map: tileTex, roughness: 0.72 })
    : smoothMat('#c2e6ff', { roughness: 0.74 });
  const sideMat = smoothMat('#f2f8ff', { roughness: 0.65 });
  const bottomMat = smoothMat('#cde6ff', { roughness: 0.82 });

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(walkR + 0.65, walkR + 0.35, 0.9, 64),
    [sideMat, topMat, bottomMat],
  );
  deck.position.y = TOP - 0.45;
  deck.receiveShadow = true;
  g.add(deck);

  // 平台外緣白雲石飾邊＋細金環
  const rimWhite = new THREE.Mesh(
    torusGeo(walkR + 0.56, 0.22, 10, 64),
    smoothMat('#ffffff', { roughness: 0.6 }),
  );
  rimWhite.position.y = TOP - 0.02;
  rimWhite.rotation.x = Math.PI / 2;
  rimWhite.receiveShadow = true;
  rimWhite.raycast = () => {};
  g.add(rimWhite);

  const rimGold = new THREE.Mesh(
    torusGeo(walkR + 0.14, 0.075, 8, 64),
    smoothMat('#f5cf67', { roughness: 0.38, metalness: 0.25 }),
  );
  rimGold.position.y = TOP + 0.03;
  rimGold.rotation.x = Math.PI / 2;
  rimGold.raycast = () => {};
  g.add(rimGold);

  // 浮空平台下方柔和錐底（讓整座遊樂園有飄在空中的立體底座感）
  const underGeo = latheGeo([
    [0.01, -3.6],
    [walkR * 0.48, -2.5],
    [walkR * 0.86, -1.1],
    [walkR + 0.34, 0],
    [0.01, 0],
  ], 40);
  const underBase = new THREE.Mesh(underGeo, smoothMat('#d8ecff', { roughness: 0.86 }));
  underBase.raycast = () => {};
  g.add(underBase);

  // 2. 遊樂園中央珠光圓形廣場＋通往大門的粉彩步道
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(8.6, 8.8, 0.04, 36),
    smoothMat('#f7fbff', { roughness: 0.72 }),
  );
  plaza.position.set(0, TOP + 0.02, 2.8);
  plaza.receiveShadow = true;
  plaza.raycast = () => {};
  g.add(plaza);

  const plazaRim = new THREE.Mesh(
    torusGeo(8.7, 0.07, 8, 48),
    smoothMat('#f6d36b', { roughness: 0.4, metalness: 0.2 }),
  );
  plazaRim.position.set(0, TOP + 0.04, 2.8);
  plazaRim.rotation.x = Math.PI / 2;
  plazaRim.raycast = () => {};
  g.add(plazaRim);

  const walkway = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.04, 12.5),
    smoothMat('#f2e8ff', { roughness: 0.74 }),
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

  // 4. 中央主建築：巴洛克古典「Poker Room」
  // mergeStatic：不會動的小零件合成幾個（2026-12-28 加了守護神，省下來給牠們用）；gwAction 寫在最外層，照樣點得到
  const pavilion = mergeStatic(makeBigTwoPavilion(colors, labels.pokerSign || 'Poker Room'));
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

  // 6. 左邊：雲端快跑的起點亭（2026-12-28）；右邊：預留給未來遊戲的「？」攤位
  const boothL = makeRunBooth('gw-run', labels.runSign || '');
  boothL.position.set(-9.4, TOP, 3.2);
  boothL.rotation.y = 0.65;
  g.add(boothL);

  const boothR = mergeStatic(makeMysteryBooth('gw-soon', '#ffb7ce'));
  boothR.position.set(9.4, TOP, 3.2);
  boothR.rotation.y = -0.65;
  g.add(boothR);

  // 7. 遊戲成績公告牌
  const recStand = mergeStatic(makeRecordsStand(labels.recordsLabel || '遊戲成績'));
  recStand.position.set(-5.6, TOP, 9.8);
  recStand.rotation.y = 0.45;
  g.add(recStand);

  // 8. 星光小路燈與包圍平台的浮動雲朵（2026-12-03：依家長指示移除氣球）
  const clouds = makeCloudSurround(walkR);
  g.add(clouds.group);

  const lampSpots = [
    [-16.2, 4.2], [-13.8, 11.5], [16.2, 4.2], [13.8, 11.5],
    [-16.8, -4.2], [16.8, -4.2], [-6.2, -16.4], [6.2, -16.4],
  ];
  const obstacles = [
    { x: 0, z: -2.5, r: 4.5 },        // 巴洛克大老二撲克牌館
    { x: 11.8, z: -10.2, r: 3.7 },    // 摩天輪
    { x: -12.2, z: -9.0, r: 3.6 },    // 旋轉木馬
    { x: -9.4, z: 3.2, r: 1.55 },     // 雲端快跑起點亭
    { x: 9.4, z: 3.2, r: 1.55 },      // 神秘攤位右
    { x: -5.6, z: 9.8, r: 1.15 },     // 遊戲成績牌
    { x: 0, z: 15.2, r: 1.5 },        // 回歸任意門
  ];
  lampSpots.forEach(([lx, lz]) => {
    const lamp = mergeStatic(makeSkyLamp());
    lamp.position.set(lx, TOP, lz);
    g.add(lamp);
    obstacles.push({ x: lx, z: lz, r: 0.48 });
  });

  // 互動門口（含可實際搭乘的旋轉木馬與摩天輪）
  const doors = [
    { kind: 'gw-bigtwo', id: 'gw-bigtwo', x: 0, z: 3.0, face: Math.PI, reach: 2.5 },
    { kind: 'gw-carousel', id: 'gw-carousel', x: -10.2, z: -5.0, face: -2.5, reach: 2.8 },
    { kind: 'gw-ferris', id: 'gw-ferris', x: 9.6, z: -6.4, face: 2.6, reach: 2.9 },
    { kind: 'gw-records', id: 'gw-records', x: -4.5, z: 10.6, face: -1.1, reach: 2.1 },
    { kind: 'gw-run', id: 'gw-run', x: -7.7, z: 4.4, face: -0.9, reach: 2.0 },
    { kind: 'gw-soon', id: 'gw-soon-r', x: 7.7, z: 4.4, face: 0.9, reach: 2.0 },
    { kind: 'gw-return', id: 'gw-return', x: 0, z: 13.0, face: 0, reach: 2.4 },
  ];

  // 整個淡藍地磚平台高度平坦（TOP）且邊界嚴格夾在 walkR 內，走到雲朵邊緣會自然擋住不會掉下去
  const area = {
    grounds: [{ type: 'circle', cx: 0, cz: 0, r: walkR, grassR: walkR, slopeR: walkR, sandTop: TOP, island: 'gameworld' }],
    obstacles,
    doors,
    top: TOP,
  };

  return {
    group: g,
    area,
    rides: { carousel, ferris },
    spawn: { x: 0, z: 10.8, heading: Math.PI },
    signFor: (cam) => returnPortal.signFor(cam),
    update(t, dt = 1 / 60) {
      returnPortal.update(t);
      ferris.update(t, dt);
      carousel.update(t, dt);
      clouds.update(t);
    },
  };
}
