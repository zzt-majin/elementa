// world/streamers.js
// 人體大砲發射的彩帶（2026-12-23 家長需求）：砰的一聲，捲捲的彩帶和小紙片從砲口噴出來，小公主飛的時候後面還會拖一條。
// 全部自己拼的，沒有用外面的素材。捲彩帶、小紙片各一次畫完（InstancedMesh），平板也不會變慢。
// 數量和顏色在 config/toys.json：play.cannon.party、craft.rides 裡 cannon 的 colors.paper。
import * as THREE from 'three';

const COLORS = ['#ff5c8a', '#ffd23f', '#3fc1f0', '#6fd66b', '#b57bff', '#ff9a3c'];

/** 一條捲捲的彩帶：繞圈往下的長條 */
function curlGeo(turns = 2.2, r = 0.13, long = 1.05, wide = 0.1, n = 30) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const a = k * turns * Math.PI * 2;
    const y = (0.5 - k) * long;
    const x = Math.cos(a) * r * (0.5 + k);
    const z = Math.sin(a) * r * (0.5 + k);
    pos.push(x, y + wide / 2, z, x, y - wide / 2, z);
    if (i < n) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * 回傳 { group, fire(砲口, 方向, 初速), trail(位置, 速度, dt), update(dt), clear(), count（正在飛幾片） }
 * party：{ curls 捲彩帶幾條, flakes 小紙片幾片, trail 飛的時候每秒多幾片, life 飄幾秒 }
 */
export function makeStreamers(party, colors) {
  const paper = Array.isArray(colors) && colors.length ? colors : COLORS;
  const group = new THREE.Group();
  group.name = 'streamers';
  group.visible = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const kinds = [[curlGeo(), Math.round(party.curls), 0.9], [new THREE.PlaneGeometry(0.2, 0.13), Math.round(party.flakes), 1.6]].map(([geo, n, sway]) => {
    // 一半留給噴出來的、一半留給後面拖的
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n * 2);
    mesh.name = 'paper';
    mesh.frustumCulled = false; // 飛得很遠，不能照原點判斷看不看得到
    const c = new THREE.Color();
    for (let i = 0; i < n * 2; i++) mesh.setColorAt(i, c.set(paper[i % paper.length]));
    group.add(mesh);
    return { mesh, n, sway, next: 0, bits: Array.from({ length: n * 2 }, () => ({ t: -1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: new THREE.Vector3(), w: 0, big: 1 })) };
  });
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  let owe = 0;

  function spawn(k, p, v, spread, drag) {
    const b = k.bits[k.next];
    k.next = (k.next + 1) % k.bits.length;
    b.t = 0;
    b.drag = drag;
    b.p.set(p.x + rnd(-0.2, 0.2), p.y + rnd(-0.2, 0.2), p.z + rnd(-0.2, 0.2));
    b.v.set(v.x + rnd(-spread, spread), v.y + rnd(-spread, spread), v.z + rnd(-spread, spread));
    b.r.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
    b.s.set(rnd(-7, 7), rnd(-7, 7), rnd(-7, 7));
    b.w = rnd(0, 6);
    b.big = rnd(0.8, 1.35);
    group.visible = true;
  }

  return {
    group,
    fire(p, dir, speed) {
      for (const k of kinds) for (let i = 0; i < k.n; i++) { const s = speed * rnd(0.55, 1.2); spawn(k, p, { x: dir.x * s, y: dir.y * s, z: dir.z * s }, speed * 0.13, 0.75); } // 跟著小公主飛一段才散開
    },
    trail(p, v, dt) {
      owe = Math.min(8, owe + dt * party.trail);
      for (; owe >= 1; owe -= 1) spawn(kinds[Math.random() < 0.4 ? 0 : 1], p, { x: v.x * 0.45, y: v.y * 0.45, z: v.z * 0.45 }, 1.3, 1.9);
    },
    update(dt) {
      if (!group.visible) return;
      let live = 0;
      for (const k of kinds) {
        k.bits.forEach((b, i) => {
          let size = 0;
          if (b.t >= 0) {
            b.t += dt;
            if (b.t >= party.life) b.t = -1;
            else {
              live += 1;
              b.v.multiplyScalar(Math.exp(-b.drag * dt));
              b.v.y -= 4.2 * dt; // 紙很輕，慢慢飄下來
              b.p.addScaledVector(b.v, dt);
              b.p.x += Math.sin(b.t * 3 + b.w) * k.sway * dt;
              b.p.z += Math.cos(b.t * 2.6 + b.w) * k.sway * dt;
              b.r.set(b.r.x + b.s.x * dt, b.r.y + b.s.y * dt, b.r.z + b.s.z * dt);
              size = b.big * Math.min(1, b.t * 9) * Math.min(1, (party.life - b.t) * 2.5);
            }
          }
          k.mesh.setMatrixAt(i, m4.compose(b.p, q4.setFromEuler(b.r), sc.setScalar(size)));
        });
        k.mesh.instanceMatrix.needsUpdate = true;
      }
      if (!live) group.visible = false;
    },
    clear() { for (const k of kinds) for (const b of k.bits) b.t = -1; owe = 0; group.visible = false; },
    get count() { return kinds.reduce((s, k) => s + k.bits.filter((b) => b.t >= 0).length, 0); },
  };
}
