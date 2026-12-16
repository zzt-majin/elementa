// 用 Node 跑：node tests/island-shape.test.mjs
// 島的形狀和大小（2026-12-12 家長看示意圖決定）：島不是正圓、每座島一個開口的海灣、面積變 2 倍、
// 走路速度快 1.2 倍；走路、橋、寵物、黑龍、建築都照新的岸邊算。
import { readFileSync } from 'node:fs';
import { shapeOf, shapesOf, shapeFor, kAt, edgeK, edgeR, inside, outside, toEdge, areaRatio, pullInside, maxK, minK, warpPositions, outline } from '../engine/island-shape.js';
import { resolve, surfaceAt, groundAt, routeVia } from '../avatar/walk.js';
import { pickSpot } from '../avatar/pet-walk.js';
import { islandOf, edgeSpot, islandFlight } from '../engine/dragon.js';
import { insideGrass, checkSpot, craftRules, fitCell, rectOf } from '../engine/craft.js';
import { stoneSpots } from '../engine/harvest.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const read = (p) => JSON.parse(readFileSync(new URL('../config/' + p, import.meta.url), 'utf8'));
const world = read('world.json');
const subjects = read('subjects.json');
const isl = world.island;

// ---------- 設定 ----------
ok(near(isl.radius, 40.5, 0.05) && near((isl.radius / 33.1) ** 2, 1.5, 0.01), '半徑 33.1 → 40.5：面積再變 1.5 倍（2026-12-16）');
ok(near(world.avatar.speed, 4.2 * 1.2, 1e-9), '小公主走路快 1.2 倍（4.2 → 5.04）');
const pos = Object.fromEntries(subjects.islands.map((d) => [d.code, d.position]));
ok(JSON.stringify(pos) === JSON.stringify({ math: [0, 0], chinese: [-108, -51], english: [108, -51], science: [-72, 96], social: [72, 96] }), '島的位置一起乘 √1.5（海一樣寬）');
const all = shapesOf(isl.shapes);
ok(['math', 'chinese', 'english', 'science', 'social'].every((c) => all[c] && all[c].bay), '五座島都有形狀和海灣');
ok(Object.values(all).every((s) => near(areaRatio(s), 1, 1e-3)), '形狀不改面積：面積和同半徑的圓一樣');
ok(Object.values(all).every((s) => minK(s) > 0.45 && maxK(s) < 1.3), '最凹不到半徑一半、最凸不超過 1.3 倍');
ok(shapeFor(isl, 'math') === shapeFor(isl, 'math') && shapeFor(isl, 'nope') === null && shapeFor(null, 'math') === null, 'shapeFor：同一份設定只算一次，沒有的島是圓');

// ---------- 海灣不能對著橋、魔法任意門 ----------
const byCode = Object.fromEntries(subjects.islands.map((d) => [d.code, d]));
for (const b of subjects.bridges) {
  const A = byCode[b.from].position, B = byCode[b.to].position;
  const dx = B[0] - A[0], dz = B[1] - A[1];
  ok(edgeK(all[b.from], dx, dz) > 0.85, `橋 ${b.from}→${b.to}：${b.from} 那頭不在海灣裡`);
  ok(edgeK(all[b.to], -dx, -dz) > 0.85, `橋 ${b.from}→${b.to}：${b.to} 那頭不在海灣裡`);
}
ok(edgeK(all.math, 0, 1) > 0.9, '數學島南岸（魔法任意門）不在海灣裡');
// 村子（三棟建築、留言板、出生點）都在草地裡
const v = world.village;
for (const k of ['tower', 'house', 'tent', 'board', 'spawn']) {
  ok(Object.values(all).every((s) => Math.hypot(v[k].x, v[k].z) + 3 < isl.radius * 0.84 * 0.95 * edgeK(s, v[k].x, v[k].z)), `村子的 ${k} 在每座島的草地裡`);
}

// ---------- 形狀的計算 ----------
ok(shapeOf(null) === null && shapeOf({}) === null && shapeOf({ waves: [['x', 1, 2]] }) === null, '亂填的形狀當成圓');
ok(kAt(null, 1) === 1 && edgeK(null, 3, 4) === 1, '沒有形狀：k 永遠是 1');
const S = shapeOf({ bay: [0, 0.4, 0.3] });
ok(kAt(S, 0) < kAt(S, Math.PI) - 0.3, '海灣那個方向比較凹');
ok(near(edgeK(S, 1, 0), kAt(S, 0)) && near(edgeK(S, 0, 1), kAt(S, Math.PI / 2)), '方向：+x 是 0、+z（南）是 π/2');
const g = { cx: 10, cz: 5, r: 20, grassR: 16, slopeR: 17, shape: S };
ok(!inside(g, 10 + 17, 5) && inside(g, 10 - 17, 5), '海灣那邊 17 公尺已經在海裡，對面還在島上');
ok(near(outside(g, 10 + 30, 5), 30 - 20 * kAt(S, 0)), 'outside：離岸邊多遠');
const e = toEdge(g, 10 + 3, 5, -1);
ok(near(Math.hypot(e.x - 10, e.z - 5), 20 * kAt(S, 0) - 1), 'toEdge：照方向找岸邊');
const pi = pullInside(S, 16, 15, 0, 0.5);
ok(pi.moved && near(Math.hypot(pi.x, pi.z), 16 * kAt(S, 0) - 0.5), 'pullInside：海灣裡的點拉回草地');
ok(!pullInside(S, 16, 0, 3).moved, 'pullInside：本來就在草地上的不動');
ok(outline(S, 10, 8).length === 8, 'outline：一圈的點');
// 假的幾何：頂點照形狀推
const P = [10, 0, 0, 0, 0, 10];
const fakeGeo = { attributes: { position: { count: 2, getX: (i) => P[i * 3], getY: (i) => P[i * 3 + 1], getZ: (i) => P[i * 3 + 2], setX: (i, x) => { P[i * 3] = x; }, setY: (i, y) => { P[i * 3 + 1] = y; }, setZ: (i, z) => { P[i * 3 + 2] = z; } } } };
warpPositions(fakeGeo, S);
ok(near(P[0], 10 * kAt(S, 0)) && near(P[5], 10 * kAt(S, Math.PI / 2)), 'warpPositions：頂點照方向乘 k');

// ---------- 走路 ----------
const area = { grounds: [{ type: 'circle', cx: 10, cz: 5, r: 20, grassR: 16, slopeR: 17, sandTop: 0.6, shape: S }], obstacles: [] };
const p1 = resolve({ x: 10 + 18, z: 5 }, area, 0.35);
ok(Math.hypot(p1.x - 10, p1.z - 5) <= 20 * kAt(S, 0) - 0.35 + 1e-6, '走進海灣會被擋回岸邊');
const p2 = resolve({ x: 10 - 18, z: 5 }, area, 0.35);
ok(near(p2.x, 10 - 18) && near(p2.z, 5), '對面 18 公尺還在島上，不會被擋');
ok(surfaceAt({ x: 10 - 15, z: 5 }, area).y === 0.9 && surfaceAt({ x: 10 + 15, z: 5 }, area).beach, '腳下高度：海灣那邊 15 公尺已經是沙灘');
ok(groundAt({ x: 10, z: 5 }, area) === area.grounds[0], 'groundAt 還找得到島');
const two = { grounds: [{ type: 'circle', cx: 0, cz: 0, r: 20, shape: S }, { type: 'circle', cx: 0, cz: -60, r: 20, shape: S }, { type: 'strip', ax: 0, az: -14, bx: 0, bz: -46, half: 1.5 }], obstacles: [] };
ok(routeVia({ x: 0, z: 0 }, { x: 0, z: -60 }, two).length === 2, '有形狀的島之間也能過橋');
let allOn = true;
let seed = 1;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (let i = 0; i < 300; i++) { const sp = pickSpot(area, { x: 10, z: 5 }, { rand, hop: 0 }); if (!inside(area.grounds[0], sp.x, sp.z, 'r', 0.3)) allOn = false; }
ok(allOn, '寵物亂跑挑的地方都在島上（不會跑進海灣）');

// ---------- 黑龍 ----------
const circles = [area.grounds[0]];
ok(islandOf(circles, { x: 10 - 18, z: 5 }) === area.grounds[0], '黑龍：站在凸出去的地方也算在島上');
const es = edgeSpot(circles, { x: 15, z: 5 }, 1);
ok(near(Math.hypot(es.x - 10, es.z - 5), 20 * kAt(S, 0) - 1), '黑龍肚子餓：趴在那個方向的岸邊');
const fl = islandFlight({ x: 10, z: 5 }, area.grounds[0], { out: 4, height: 9, speed: 7 });
ok(fl.points.slice(3, -3).every((q) => Math.hypot(q.x - 10, q.z - 5) >= 20 * maxK(S) + 4 - 1e-6), '黑龍繞島飛：照最凸出去的地方繞');

// ---------- 建築、石頭 ----------
const rules = craftRules(read('toys.json').craft || {});
const rcSea = { cx: 13, cz: 0, hw: 1.5, hh: 1.5, a: 0 };
ok(insideGrass(rcSea, 16) && !insideGrass(rcSea, 16, 0, S), '同一個位置：圓的島可以蓋、海灣那邊不能蓋');
ok(checkSpot({ rect: rcSea, grassR: 16, shape: S }, rules) === 'sea', 'checkSpot：海灣裡回 sea');
const f = fitCell(4, -1, 2, 2, 2, 16, S, 0.4);
ok(f.moved && insideGrass(rectOf(f.ci, f.cj, 2, 2, 2), 16, 0.4, S), 'fitCell：以前擺在海灣裡的往島中間挪');
const f2 = fitCell(-2, -1, 2, 2, 2, 16, S, 0.4);
ok(!f2.moved && f2.ci === -2 && f2.cj === -1, 'fitCell：本來就在草地上的不動');
const st = stoneSpots({ code: 'math', grassR: 16, shape: S, count: 12 });
ok(st.length === 12 && st.every((q) => inside({ cx: 0, cz: 0, r: 16, shape: S }, q.x, q.z, 'r', 0.5)), '粉紅石頭都長在草地上（不會在海灣裡）');

console.log(`island-shape: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
