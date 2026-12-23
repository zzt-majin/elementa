// world/cabin3d.js
// 小木屋（2026-12-16 家長選造型 C，全部自己用方塊拼的）：一層樓西式平房、橫木板牆、綠色斜屋頂、
//   前面有門廊（兩根柱子＋小屋簷）、兩扇方窗、石頭煙囪，門朝 +z（南）。
// 大小照 size（{ w, d } 公尺，config/home.json 的 cabin × toys.json 的 craft.cell），顏色在 config/home.json 的 colors.cabin。
import * as THREE from 'three';
import { smoothMat, shadeHex } from './buildings.js';

export const CABIN_COLORS = {
  wall: '#c98a4b', plank: '#a9703a', roof: '#4caf50', roofEdge: '#2e7d32', trim: '#fff3e0',
  door: '#7b4a26', lamp: '#ffc14d', knob: '#ffd166', glass: '#bfe6ff', porch: '#b98250', post: '#f5e6d3', chimney: '#9e9e9e', step: '#8d6e63', base: '#d7ccc8',
};

function box(w, h, d, mat, x, y, z, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** 小木屋模型。原點在地面中間，本身的 +z 是門那一面 */
export function makeCabin(colors = {}, { w = 8, d = 8 } = {}) {
  const c = { ...CABIN_COLORS, ...(colors || {}) };
  const g = new THREE.Group();
  const s = Math.min(w, d) / 8; // 照 8 公尺畫，再照大小縮放
  const wall = smoothMat(c.wall, { roughness: 0.85 });
  const plank = smoothMat(c.plank, { roughness: 0.9 });
  const trim = smoothMat(c.trim);
  const roof = smoothMat(c.roof, { roughness: 0.6 });
  const roofEdge = smoothMat(c.roofEdge, { roughness: 0.6 });
  const inner = new THREE.Group();
  inner.scale.setScalar(s);
  g.add(inner);

  // 房子本體：寬 6.4、深 5.2、牆高 2.7，往北一點，前面留門廊
  const BW = 6.4, BD = 5.2, WH = 2.7, BZ = -0.9;
  const front = BZ + BD / 2;
  inner.add(box(BW + 0.3, 0.3, BD + 0.3, smoothMat(c.base), 0, 0.15, BZ)); // 地基
  inner.add(box(BW, WH, BD, wall, 0, 0.3 + WH / 2, BZ));
  // 橫木板：牆上一條一條深色的線
  for (let y = 0.6; y < 0.3 + WH; y += 0.38) {
    inner.add(box(BW + 0.04, 0.06, 0.04, plank, 0, y, front + 0.01, false));
    inner.add(box(BW + 0.04, 0.06, 0.04, plank, 0, y, BZ - BD / 2 - 0.01, false));
    inner.add(box(0.04, 0.06, BD + 0.04, plank, BW / 2 + 0.01, y, BZ, false));
    inner.add(box(0.04, 0.06, BD + 0.04, plank, -BW / 2 - 0.01, y, BZ, false));
  }
  // 四個角的白色木條
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) inner.add(box(0.18, WH, 0.18, trim, (x * BW) / 2, 0.3 + WH / 2, BZ + (z * BD) / 2));

  // 門（中間）和兩扇方窗
  inner.add(box(1.3, 2.15, 0.12, trim, 0, 0.3 + 1.07, front + 0.05));
  const door = box(1.05, 1.95, 0.12, smoothMat(c.door, { roughness: 0.8 }), 0, 0.3 + 0.98, front + 0.1);
  door.name = 'cabin-door';
  inner.add(door);
  inner.add(box(0.14, 0.14, 0.08, smoothMat(c.knob, { metalness: 0.4, roughness: 0.3 }), 0.36, 0.3 + 0.95, front + 0.19, false));
  const glass = smoothMat(c.glass, { roughness: 0.15, metalness: 0.1, emissive: c.lamp, emissiveIntensity: 0.02 }); // 晚上會亮（world/scene.js 的 syncLamps）
  for (const x of [-2.1, 2.1]) {
    inner.add(box(1.2, 1.2, 0.1, trim, x, 0.3 + 1.6, front + 0.05));
    inner.add(box(0.95, 0.95, 0.1, glass, x, 0.3 + 1.6, front + 0.09, false));
    inner.add(box(0.07, 0.95, 0.06, trim, x, 0.3 + 1.6, front + 0.14, false));
    inner.add(box(0.95, 0.07, 0.06, trim, x, 0.3 + 1.6, front + 0.14, false));
    inner.add(box(1.4, 0.12, 0.25, trim, x, 0.3 + 0.95, front + 0.12, false)); // 窗台
  }
  // 側面也各一扇小窗
  for (const sx of [1, -1]) {
    inner.add(box(0.1, 0.9, 0.9, trim, sx * (BW / 2 + 0.03), 0.3 + 1.6, BZ));
    inner.add(box(0.1, 0.7, 0.7, glass, sx * (BW / 2 + 0.07), 0.3 + 1.6, BZ, false));
  }

  // 綠色斜屋頂：屋脊東西向，兩片斜板，前後各伸出去一點
  const top = 0.3 + WH;
  const rise = 1.7;
  const half = BD / 2 + 0.45;
  const slope = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  for (const sz of [1, -1]) {
    const p = box(BW + 0.9, 0.16, slope, roof, 0, top + rise / 2, BZ + (sz * half) / 2);
    p.rotation.x = sz * ang;
    inner.add(p);
    // 屋簷的深綠邊
    const e = box(BW + 0.95, 0.2, 0.16, roofEdge, 0, top + 0.02, BZ + sz * half);
    inner.add(e);
  }
  inner.add(box(BW + 1.0, 0.2, 0.24, roofEdge, 0, top + rise + 0.04, BZ)); // 屋脊
  // 東西兩面的三角形山牆
  const tri = new THREE.Shape();
  tri.moveTo(-BD / 2, 0); tri.lineTo(BD / 2, 0); tri.lineTo(0, rise); tri.closePath();
  const triGeo = new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false });
  for (const sx of [1, -1]) {
    const m = new THREE.Mesh(triGeo, wall);
    m.rotation.y = Math.PI / 2;
    m.position.set(sx * (BW / 2) - 0.06, top, BZ);
    m.castShadow = true;
    inner.add(m);
  }
  // 石頭煙囪（屋頂右後方）
  inner.add(box(0.7, 2.2, 0.7, smoothMat(c.chimney, { roughness: 0.95 }), 2.0, top + 1.1, BZ - 1.2));
  inner.add(box(0.85, 0.15, 0.85, smoothMat(shadeHex(c.chimney, 0.8)), 2.0, top + 2.25, BZ - 1.2));

  // 門廊：木頭地板、兩根柱子、小屋簷、兩階樓梯
  const porchD = 3.6 - front;
  const pz = front + porchD / 2;
  inner.add(box(4.2, 0.3, porchD, smoothMat(c.porch, { roughness: 0.85 }), 0, 0.15, pz));
  for (let x = -1.9; x <= 1.91; x += 0.42) inner.add(box(0.04, 0.02, porchD, plank, x, 0.31, pz, false));
  const post = smoothMat(c.post);
  for (const x of [-1.85, 1.85]) inner.add(box(0.18, 2.3, 0.18, post, x, 0.3 + 1.15, 3.35));
  const pr = box(4.6, 0.14, porchD + 0.5, roof, 0, 0.3 + 2.38, pz + 0.1);
  pr.rotation.x = 0.12;
  inner.add(pr);
  // 欄杆（兩邊）
  for (const x of [-1.85, 1.85]) {
    inner.add(box(0.1, 0.08, porchD, post, x, 0.3 + 0.75, pz));
    for (let z = front + 0.25; z < 3.3; z += 0.35) inner.add(box(0.06, 0.75, 0.06, post, x, 0.3 + 0.37, z, false));
  }
  inner.add(box(1.6, 0.18, 0.4, smoothMat(c.step), 0, 0.09, 3.8));
  return g;
}
