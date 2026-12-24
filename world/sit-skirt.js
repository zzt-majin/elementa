// world/sit-skirt.js
// 坐著的時候裙子怎麼擺（2026-12-23 家長：裙子穿透桌子）。
// 裙襬往前翻，再把每一個點壓到大腿上、從桌面底下過去；規則（多高）在 engine/reading.js 的 lapX、lapY。
// 躺下、滾、側躺也用同一套（2026-12-23，engine/home-fun.js 的 lieSkirt）：bendSkirt(小公主, 0～1, 'back'／'round'／'side')；站在櫃子前面是 'front'（engine/cook.js）。
// 壓的是複製出來的形狀，站起來就換回原本的，所以每一套裙子都能用，也不會弄壞造型室的衣服。
import * as THREE from 'three';
import { lapX, lapY } from '../engine/reading.js';
import { lieSkirt } from '../engine/home-fun.js';
import { frontSkirt } from '../engine/cook.js';

const TILT = -0.62;
const saved = new WeakMap(); // 裙子 → { k, list: [{ mesh, geo（原本的）, bent, p0, p1, n0, n1 }] }
const lean = (s, k, mode) => { if (mode !== 'sit') k = 0; s.rotation.x = TILT * k; s.scale.set(1, 1 - 0.15 * k, 1 + 0.1 * k); };

function bend(skirt, group, mode) {
  const list = [];
  const z = skirt.rotation.z;
  skirt.rotation.z = 0;
  lean(skirt, 1, mode);
  // 小公主可能正躺著：從裙子往上乘到小公主自己為止，不管她在世界上怎麼轉
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const m = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  const v = new THREE.Vector3();
  skirt.traverse((o) => {
    const pos = o.isMesh && o.geometry?.attributes?.position;
    if (!pos || !o.geometry.attributes.normal) return;
    m.multiplyMatrices(inv, o.matrixWorld); // 零件 → 小公主自己的座標
    back.copy(m).invert();
    const bent = o.geometry.clone();
    const p1 = new Float32Array(pos.count * 3);
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const [x, y, z2] = mode === 'sit' ? [lapX(v.z, v.x), lapY(v.z, v.y), v.z] : mode === 'front' ? [v.x, v.y, frontSkirt(v.z)] : lieSkirt(mode, v.x, v.y, v.z);
      if (y !== v.y || x !== v.x || z2 !== v.z) moved = true;
      v.set(x, y, z2);
      v.applyMatrix4(back).toArray(p1, i * 3);
    }
    if (!moved) { bent.dispose(); return; }
    const p0 = Float32Array.from(bent.attributes.position.array);
    const n0 = Float32Array.from(bent.attributes.normal.array);
    bent.attributes.position.array.set(p1);
    bent.computeVertexNormals();
    const n1 = Float32Array.from(bent.attributes.normal.array);
    list.push({ mesh: o, geo: o.geometry, bent, p0, p1, n0, n1 });
    o.geometry = bent;
  });
  skirt.rotation.z = z;
  return { k: -1, mode, list };
}

/** 坐下去多少：k 0 站著～1 坐好。每一格叫都可以（一樣的 k 不會重算）；穿褲子沒有裙子就不用做 */
export function sitSkirt(princess, k) { bendSkirt(princess, k, 'sit'); }
export function bendSkirt(princess, k, mode) {
  for (const c of princess?.parts?.capes || []) c.visible = mode === 'front' || !(k > 0.02); // 披風先收起來，不要穿過椅子、床（2026-12-24）
  const s = princess?.parts?.skirt;
  if (!s) return;
  let r = saved.get(s);
  if (r && (!(k > 0) || r.mode !== mode)) { // 站起來、換一種姿勢：先換回原本的裙子
    for (const q of r.list) { q.mesh.geometry = q.geo; q.bent.dispose(); }
    saved.delete(s);
    r = null;
  }
  if (!(k > 0) || !mode) { lean(s, 0, 'sit'); return; }
  if (!r) saved.set(s, (r = bend(s, princess.group, mode)));
  lean(s, k, mode);
  if (r.k === k) return;
  r.k = k;
  for (const q of r.list) {
    const P = q.bent.attributes.position;
    const N = q.bent.attributes.normal;
    for (let i = 0; i < P.array.length; i++) {
      P.array[i] = q.p0[i] + (q.p1[i] - q.p0[i]) * k;
      N.array[i] = q.n0[i] + (q.n1[i] - q.n0[i]) * k;
    }
    P.needsUpdate = N.needsUpdate = true;
    q.bent.computeBoundingSphere();
  }
}
