// world/sky-birds.js
// 故事島天空飛過的海鷗與鴿子（2026-12-03 家長選方案 C：兩種都有）。
//   海鷗（Seagull）：修長流線白身、淺灰藍長窄折角翼＋深灰翼尖、橘黃喙帶小紅點，大圈滑翔為主偶爾優雅慢拍。
//   鴿子（Dove）：圓潤飽滿身軀（純白／淡粉／淡藍胸光）、寬圓雙翼＋展開扇尾、短粉橘嘴，輕快振翅成對飛過故事島村莊上空。
// 全部以 three.js 原生幾何製作，零外部素材，進入遊戲世界時隱藏；安全相容 fake-three。
import * as THREE from 'three';
import { smoothMat } from './buildings.js';

/** 製作一隻 3D 海鷗（回傳 { group, wingL, wingR }） */
function makeSeagullMesh(scale = 1.2) {
  const g = new THREE.Group();
  const white = smoothMat('#ffffff', { roughness: 0.6 });
  const greyBlue = smoothMat('#a9c3d8', { roughness: 0.62 });
  const darkTip = smoothMat('#3a4856', { roughness: 0.55 });
  const beakMat = smoothMat('#f7b22c', { roughness: 0.45 });
  const redDot = smoothMat('#e5534b', { roughness: 0.45 });
  const eyeMat = smoothMat('#26202b', { roughness: 0.3 });

  // 修長流線身體（朝 +z 飛行）
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), white);
  body.scale.set(0.88, 0.68, 2.05);
  g.add(body);

  // 圓滑頭部
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), white);
  head.position.set(0, 0.14, 0.58);
  g.add(head);

  // 橘黃長喙＋尖端紅點
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.12, 0.86);
  g.add(beak);
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), redDot);
  spot.position.set(0, 0.1, 0.94);
  g.add(spot);

  // 雙眼
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eye.position.set(sx * 0.14, 0.19, 0.68);
    g.add(eye);
  }

  // 白色尾羽
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.36), white);
  tail.position.set(0, 0.03, -0.72);
  g.add(tail);

  // 左右折角海鷗長翼（內段淺灰藍＋外段深灰黑翼尖）
  function makeWing(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.22, 0.08, 0.06);

    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.045, 0.32), greyBlue);
    inner.position.set(side * 0.38, 0.05, -0.02);
    inner.rotation.z = side * 0.14;
    inner.rotation.y = -side * 0.12;
    pivot.add(inner);

    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.036, 0.22), darkTip);
    outer.position.set(side * 0.98, 0.02, -0.14);
    outer.rotation.z = -side * 0.12;
    outer.rotation.y = -side * 0.26;
    pivot.add(outer);

    return pivot;
  }

  const wingL = makeWing(-1);
  const wingR = makeWing(1);
  g.add(wingL, wingR);

  g.scale.setScalar(scale);
  g.traverse((o) => { o.raycast = () => {}; });
  return { group: g, wingL, wingR };
}

/** 製作一隻 3D 可愛圓潤鴿子（回傳 { group, wingL, wingR }） */
function makeDoveMesh(tint = 'white', scale = 1.12) {
  const g = new THREE.Group();
  const bodyHex = tint === 'blue' ? '#e7f2fc' : tint === 'pink' ? '#fff4f8' : '#ffffff';
  const wingHex = tint === 'blue' ? '#c2dbf0' : tint === 'pink' ? '#f7dce8' : '#eef5fc';
  const chestHex = tint === 'blue' ? '#a5cdf2' : '#ffd2e4';

  const bodyMat = smoothMat(bodyHex, { roughness: 0.62 });
  const wingMat = smoothMat(wingHex, { roughness: 0.64 });
  const chestMat = smoothMat(chestHex, { roughness: 0.58 });
  const beakMat = smoothMat('#f59a72', { roughness: 0.45 });
  const eyeMat = smoothMat('#2b2230', { roughness: 0.3 });

  // 圓滾滾飽滿身軀
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
  body.scale.set(0.95, 0.86, 1.48);
  g.add(body);

  // 胸口淡淡粉／藍光澤
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), chestMat);
  chest.position.set(0, -0.02, 0.28);
  chest.scale.set(0.92, 0.85, 0.72);
  g.add(chest);

  // 圓圓小頭
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), bodyMat);
  head.position.set(0, 0.2, 0.42);
  g.add(head);

  // 短粉橘嘴＋白色小鼻瘤
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.19, 0.65);
  g.add(beak);
  const cere = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), smoothMat('#fff8fa'));
  cere.position.set(0, 0.22, 0.59);
  g.add(cere);

  // 可愛圓黑眼
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 6, 6), eyeMat);
    eye.position.set(sx * 0.14, 0.24, 0.52);
    g.add(eye);
  }

  // 可愛展開扇形尾羽（3 片微微張開）
  for (const ang of [-0.26, 0, 0.26]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.42), wingMat);
    f.position.set(Math.sin(ang) * 0.14, 0.02, -0.58);
    f.rotation.y = ang;
    g.add(f);
  }

  // 寬圓雙翼
  function makeWing(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.08, 0.04);

    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), wingMat);
    blade.scale.set(1.18, 0.11, 0.64);
    blade.position.set(side * 0.46, 0.02, -0.06);
    blade.rotation.y = -side * 0.14;
    pivot.add(blade);
    return pivot;
  }

  const wingL = makeWing(-1);
  const wingR = makeWing(1);
  g.add(wingL, wingR);

  g.scale.setScalar(scale);
  g.traverse((o) => { o.raycast = () => {}; });
  return { group: g, wingL, wingR };
}

/**
 * 建立故事島天空的飛鳥群（海鷗海上盤旋滑翔＋鴿子成對飛過故事島村莊上空）。
 * @param {object} cfg  config/world.json 的 skyBirds 設定
 * @param {Array} islands  config/subjects.json 的 islands 清單（用來對準群島分布）
 */
export function createSkyBirds(cfg = {}, islands = []) {
  const group = new THREE.Group();
  group.name = 'sky-birds';

  const gullCount = Math.max(0, Math.min(12, Math.round(cfg.seagulls ?? 5)));
  const doveCount = Math.max(0, Math.min(12, Math.round(cfg.doves ?? 6)));

  // 群島中心點清單，讓鴿子主要在島嶼與海峽之間飛過
  const centers = (Array.isArray(islands) && islands.length)
    ? islands.map((i) => ({ x: i.position?.[0] || 0, z: i.position?.[1] || 0 }))
    : [{ x: 0, z: 0 }];
  const avgX = centers.reduce((s, c) => s + c.x, 0) / centers.length;
  const avgZ = centers.reduce((s, c) => s + c.z, 0) / centers.length;

  const actors = [];

  // 1. 海鷗：大圈優雅滑翔於群島與外圍海面上空
  for (let i = 0; i < gullCount; i++) {
    const sc = 1.15 + (i % 3) * 0.16;
    const mesh = makeSeagullMesh(sc);
    group.add(mesh.group);
    const dir = i % 2 === 0 ? 1 : -1;
    actors.push({
      kind: 'seagull',
      ...mesh,
      cx: avgX + Math.cos(i * 1.4) * 14,
      cz: avgZ + Math.sin(i * 1.4) * 12,
      rx: 38 + (i % 3) * 16,
      rz: 32 + ((i + 1) % 3) * 15,
      baseY: 14.5 + (i % 4) * 2.2,
      bobY: 1.1 + (i % 2) * 0.4,
      speed: (0.11 + (i % 3) * 0.022) * dir,
      phase: (i / Math.max(1, gullCount)) * Math.PI * 2,
    });
  }

  // 2. 鴿子：兩兩成對飛過各座故事島上空，輕快振翅
  const tints = ['white', 'pink', 'blue'];
  for (let i = 0; i < doveCount; i++) {
    const pair = Math.floor(i / 2);
    const mate = i % 2;
    const home = centers[pair % centers.length];
    const sc = 1.0 + (mate === 0 ? 0.12 : 0);
    const mesh = makeDoveMesh(tints[i % tints.length], sc);
    group.add(mesh.group);
    const dir = pair % 2 === 0 ? 1 : -1;
    const baseRx = 20 + (pair % 3) * 8;
    const baseRz = 17 + ((pair + 1) % 3) * 7;
    actors.push({
      kind: 'dove',
      ...mesh,
      cx: home.x + (mate ? 1.8 : 0),
      cz: home.z + (mate ? -1.4 : 0),
      rx: baseRx + (mate ? 1.9 : 0),
      rz: baseRz + (mate ? 1.5 : 0),
      baseY: 10.2 + (pair % 3) * 1.8 + (mate ? 0.65 : 0),
      bobY: 0.75,
      speed: (0.21 + (pair % 3) * 0.03) * dir,
      phase: pair * 2.1 + (mate ? -0.14 * dir : 0), // 成對緊跟飛行
    });
  }

  function posAt(a, t) {
    const ang = t * a.speed + a.phase;
    const x = a.cx + Math.cos(ang) * a.rx + Math.sin(ang * 2) * 3.5;
    const z = a.cz + Math.sin(ang) * a.rz;
    const y = a.baseY + Math.sin(t * 0.9 + a.phase * 1.7) * a.bobY;
    return { x, y, z };
  }

  return {
    group,
    count: () => actors.length,
    update(t) {
      for (const a of actors) {
        const cur = posAt(a, t);
        const nxt = posAt(a, t + 0.08);
        const dx = nxt.x - cur.x;
        const dy = nxt.y - cur.y;
        const dz = nxt.z - cur.z;

        a.group.position.set(cur.x, cur.y, cur.z);
        a.group.rotation.y = Math.atan2(dx, dz);
        a.group.rotation.x = Math.max(-0.22, Math.min(0.22, -dy * 0.45));
        // 轉彎微微側傾
        a.group.rotation.z = (a.speed > 0 ? -1 : 1) * (a.kind === 'seagull' ? 0.2 : 0.14);

        if (a.kind === 'seagull') {
          // 海鷗：滑翔為主，每約 4.5 秒優雅慢拍 2～3 下
          const cyc = (t * 0.85 + a.phase) % 4.5;
          const flap = cyc < 1.7 ? Math.sin(cyc * Math.PI * 2.4) * 0.55 : Math.sin(t * 1.4 + a.phase) * 0.07;
          a.wingL.rotation.z = -flap;
          a.wingR.rotation.z = flap;
        } else {
          // 鴿子：輕快有節奏拍翅
          const flap = Math.sin(t * 7.6 + a.phase * 3.1) * 0.62;
          a.wingL.rotation.z = -flap;
          a.wingR.rotation.z = flap;
        }
      }
    },
  };
}
