// 用 Node 跑：node tests/bake.test.mjs
// 合併小零件（2026-12-22）：位置、方向、顏色、鏡像都要算對；遠遠的小花不畫。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bakeParts, det3, finishOf, decorSeen } from '../engine/bake.js';

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };
const near = (a, b, e = 1e-5) => a.length === b.length && [...a].every((v, i) => Math.abs(v - b[i]) < e);
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const tri = (matrix, extra = {}) => ({ position: [0, 0, 0, 1, 0, 0, 0, 1, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1], matrix, color: [1, 0.5, 0], ...extra });
/** 三角形照頂點順序算出來的正面方向，要和法線同一邊（不然會只看得到裡面） */
function facesOut(b) {
  for (let k = 0; k < b.index.length; k += 3) {
    const p = [0, 1, 2].map((q) => [0, 1, 2].map((d) => b.position[b.index[k + q] * 3 + d]));
    const u = p[1].map((v, d) => v - p[0][d]);
    const w = p[2].map((v, d) => v - p[0][d]);
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const no = [0, 1, 2].map((d) => b.normal[b.index[k] * 3 + d]);
    if (c[0] * no[0] + c[1] * no[1] + c[2] * no[2] <= 0) return false;
  }
  return true;
}

{
  const b = bakeParts([tri(I)]);
  ok(near(b.position, [0, 0, 0, 1, 0, 0, 0, 1, 0]) && near(b.normal, [0, 0, 1, 0, 0, 1, 0, 0, 1]) && near(b.index, [0, 1, 2]), '沒有移動：照原樣');
  ok(near(b.color, [1, 0.5, 0, 1, 0.5, 0, 1, 0.5, 0]) && !b.uv, '顏色寫在頂點上，沒有貼圖就不留貼圖座標');
}
{
  const T = I.slice(); T[12] = 5; T[13] = 6; T[14] = 7;
  const b = bakeParts([tri(I), tri(T, { index: [0, 1, 2], color: [0, 0, 1] })]);
  ok(near(b.position.slice(9, 12), [5, 6, 7]) && near(b.normal.slice(9, 12), [0, 0, 1]), '第二個搬到它的位置，法線不跟著搬');
  ok(near(b.index, [0, 1, 2, 3, 4, 5]) && near(b.color.slice(9, 12), [0, 0, 1]), '編號接著往下、各有各的顏色');
}
// 每個方向轉 90 度（three.js 的矩陣一行一行直的放）：躺下來的環、門口的圓，光影才不會反過來
const RX = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
const RY = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
const RZ = [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
ok(near(bakeParts([tri(RX)]).normal.slice(0, 3), [0, -1, 0]), '繞 x 轉 90 度：+z 變 -y');
ok(near(bakeParts([tri(RY)]).normal.slice(0, 3), [1, 0, 0]), '繞 y 轉 90 度：+z 變 +x');
ok(near(bakeParts([tri(RZ, { normal: [1, 0, 0, 1, 0, 0, 1, 0, 0] })]).normal.slice(0, 3), [0, 1, 0]), '繞 z 轉 90 度：+x 變 +y');
for (const [m, name] of [[RX, 'x'], [RY, 'y'], [RZ, 'z']]) ok(facesOut(bakeParts([tri(m)])), '轉了以後正面還是朝外（' + name + '）');
{
  const S = I.slice(); S[0] = 2; // 往 x 拉長 2 倍：斜面的法線要往 y 靠，不能照著拉
  const b = bakeParts([tri(S, { normal: [1, 1, 0, 1, 1, 0, 1, 1, 0] })]);
  const len = Math.hypot(0.5, 1);
  ok(near(b.normal.slice(0, 3), [0.5 / len, 1 / len, 0]), '拉長的零件法線方向正確、長度是 1');
  const M = I.slice(); M[0] = -1;
  ok(det3(M) < 0 && det3(I) === 1, '看得出來是鏡像');
  ok(near(bakeParts([tri(M)]).normal.slice(0, 3), [0, 0, 1]) && facesOut(bakeParts([tri(M)])) && facesOut(bakeParts([tri(M, { index: [0, 1, 2] })])), '鏡像的零件正面還是朝外');
}
ok(near(bakeParts([tri(I, { uv: [0, 0, 1, 0, 0, 1] })], { uv: true }).uv, [0, 0, 1, 0, 0, 1]), '有貼圖的留貼圖座標');
{
  const big = { position: new Float32Array(66000 * 3), normal: new Float32Array(66000 * 3), matrix: I, color: [1, 1, 1] };
  ok(bakeParts([big]).index instanceof Uint32Array && bakeParts([tri(I)]).index instanceof Uint16Array, '點很多時編號用大一點的數字');
}
ok(finishOf(0.28, 0.06) === 'gloss' && finishOf(0.78, 0) === 'matte' && finishOf(0.3, 0.4) === 'metal' && finishOf() === 'matte', '亮亮的、霧霧的、金屬分開合併');
ok(decorSeen({ x: 0, y: 10, z: 0 }, { x: 0, z: 0, r: 40 }, 130) && decorSeen({ x: 160, y: 2, z: 0 }, { x: 0, z: 0, r: 40 }, 130), '站在島上、附近的島：小花要畫');
ok(!decorSeen({ x: 200, y: 2, z: 0 }, { x: 0, z: 0, r: 40 }, 130) && !decorSeen({ x: 0, y: 217, z: 0 }, { x: 0, z: 0, r: 40 }, 130), '很遠的島、地圖從高高的地方看：不畫');

// 畫面的程式真的有用（以後改島的時候不要又變回幾千個小東西）
const isl = readFileSync(new URL('../world/islands.js', import.meta.url), 'utf8');
ok(/g\.add\(instanceStatic\(decor\)\)/.test(isl) && !/g\.add\((f|tuft|sh|peb|st)\);\n\s*\}\n\n\s*\/\/ (小草叢|沙灘小貝殼|海岸)/.test(isl), '小花、草叢、貝殼、卵石放在 decor 一次畫完');
ok(/mergeStatic\(makeCraft\(/.test(isl) && /sharedModel\('tree\|/.test(isl), '蓋的東西、樹有合併');
ok(/v\.settle\(\)/.test(readFileSync(new URL('../world/main.js', import.meta.url), 'utf8')), '蓋好的橋有合併');
console.log(`bake.test.mjs：${n} 項全部通過`);
