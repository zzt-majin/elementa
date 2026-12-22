// 用 Node 跑：node tests/look.test.mjs
// 光影、天空、草、海邊（2026-12-22）：設定亂寫也不會壞、花紋接得起來、草不長在建築和石板上、遠的草畫少一點。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookConf, moodOf, noiseTile, grassSpots, grassShare, calmAt, snapTo } from '../engine/look.js';
import { shapeFor, edgeK } from '../engine/island-shape.js';

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };
const world = JSON.parse(readFileSync(new URL('../config/world.json', import.meta.url), 'utf8'));
const rng = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

// 設定
const L = lookConf(world.look);
ok(L.grass.count === world.look.grass.count && L.mood.zenith === world.look.day.zenith && L.shadow.soft === world.look.shadow.soft, 'world.json 的數字有讀到');
ok(Object.keys(moodOf()).every((k) => k in world.look.day) && Object.keys(world.look.day).every((k) => k in moodOf()), '天空的設定一個都沒漏，也沒有寫錯名字');
for (const k of ['grass', 'sea', 'shadow']) ok(Object.keys(world.look[k]).every((x) => x in L[k]), k + ' 的設定名字都認得');
const bad = lookConf({ day: { zenith: 'red', clouds: 9, sunPower: 'x' }, grass: { count: -5, height: null }, sea: 3 });
ok(bad.mood.zenith === moodOf().zenith && bad.mood.clouds === 1 && bad.mood.sunPower === moodOf().sunPower, '顏色、數字寫錯：用預設值或夾在範圍裡');
ok(bad.grass.count === 0 && bad.grass.height === lookConf().grass.height && bad.sea.calm === lookConf().sea.calm, '草和海也一樣');

// 花紋
{
  const S = 64;
  const d = noiseTile(S, 7);
  const e = noiseTile(S, 7);
  ok(d.length === S * S * 4 && d.every((v, i) => v === e[i]), '同一個種子每次都一樣');
  const at = (x, y, c) => d[(((y + S) % S) * S + ((x + S) % S)) * 4 + c];
  let inner = 0; let seam = 0;
  for (let i = 0; i < S; i++) { seam += Math.abs(at(S - 1, i, 0) - at(0, i, 0)) + Math.abs(at(i, S - 1, 0) - at(i, 0, 0)); inner += Math.abs(at(30, i, 0) - at(31, i, 0)) + Math.abs(at(i, 30, 0) - at(i, 31, 0)); }
  ok(seam < inner * 2.5, '左右、上下接得起來，沒有一條線');
  let lo = 255; let hi = 0; let b = 0; let a = 0;
  for (let i = 0; i < S * S; i++) { lo = Math.min(lo, d[i * 4]); hi = Math.max(hi, d[i * 4]); b += d[i * 4 + 2]; a += d[i * 4 + 3]; }
  ok(lo < 5 && hi > 250, '雲有很濃和很淡的地方');
  ok(Math.abs(b / S / S - 128) < 2 && Math.abs(a / S / S - 128) < 2, '水波平均起來是平的');
}

// 草
{
  const grassR = world.island.radius * 0.84;
  for (const code of Object.keys(world.island.shapes)) {
    const shape = shapeFor(world.island, code);
    const no = (x, z) => Math.hypot(x, z) < 6;
    const spots = grassSpots({ grassR, shape, count: 3000, patch: L.grass.patch, rand: rng(5), blocked: no });
    ok(spots.length === 3000, code + '：種得滿');
    ok(spots.every((p) => Math.hypot(p.x, p.z) < grassR * edgeK(shape, p.x, p.z) && !no(p.x, p.z)), code + '：都在草地裡，不在擋住的地方');
    const q = [0, 0, 0, 0];
    for (const p of spots.slice(0, 400)) q[(p.x > 0 ? 1 : 0) + (p.z > 0 ? 2 : 0)]++;
    ok(Math.min(...q) > 40, code + '：只畫前面一些，四邊也都有草');
  }
  const same = (r) => JSON.stringify(grassSpots({ grassR, count: 50, rand: rng(r) }));
  ok(same(9) === same(9) && same(9) !== same(10), '重畫島的時候草不會換位置');
  ok(grassSpots({ grassR, count: 50, rand: rng(1), blocked: () => true }).length === 0, '全部擋住：不長，也不會當機');
}
{
  const g = L.grass;
  ok(grassShare(-20, g) === 1 && grassShare(g.near, g) === 1 && grassShare(9999, g) === g.least, '在島上全部畫，很遠只畫一點點');
  let last = 2;
  for (let d = 0; d < 200; d += 5) { const v = grassShare(d, g); ok(v <= last && v >= g.least, `離 ${d} 公尺：越遠越少`); last = v; }
}

// 海浪、陰影格子
{
  const isl = [{ x: 0, z: 0, r: 50 }];
  ok(calmAt(10, 0, isl, L.sea) === L.sea.calm && calmAt(500, 0, isl, L.sea) === 1 && calmAt(0, 0, [], L.sea) === 1, '島旁邊浪小、大海浪大');
  const m = calmAt(50 + L.sea.calmWidth / 2, 0, isl, L.sea);
  ok(m > L.sea.calm && m < 1, '中間慢慢變大');
  // 岸邊的浪不能高過淺灘水環（world/islands.js 放在 0.19）
  ok(world.sea.waveHeight * 0.72 * 1.45 * L.sea.calm < 0.19, '岸邊的浪不會蓋過淺灘');
  ok(snapTo(1.23, 0.5) === 1 && snapTo(1.3, 0.5) === 1.5 && snapTo(3, 0) === 3, '對齊格子');
}
console.log(`光影、天空、草、海邊：${n} 項通過`);
