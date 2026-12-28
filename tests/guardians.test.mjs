// 用 Node 跑：node tests/guardians.test.mjs
// 十二生肖守護神（engine/guardians.js）：散步不穿過建築、不擋門口和小公主、飛行路線不撞到東西、走近才打招呼。
import { readFileSync } from 'node:fs';
import { guardianRules, flightLoop, onLoop, createGuardians } from '../engine/guardians.js';
import { gameWorldRules } from '../engine/gameworld.js';
import { resolve } from '../avatar/walk.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (c, name) => { if (c) pass++; else fail.push(name); };
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const conf = gameWorldRules(JSON.parse(read('../config/gameworld.json')));
const T = JSON.parse(read('../config/text.json')).gameWorld.guardians;
const R = conf.guardians;
const ZODIAC = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'sheep', 'monkey', 'rooster', 'dog', 'pig'];

// ---- 設定、文字、模型、叫聲都有 12 隻 ----
ok(R.on && JSON.stringify(R.list) === JSON.stringify(ZODIAC), '十二隻都在，順序是鼠牛虎兔龍蛇馬羊猴雞狗豬');
ok(ZODIAC.every((k) => T[k]?.name && T[k]?.call), '每一隻都有名字和叫聲的字');
const model = read('../world/zodiac3d.js');
const calls = read('../world/zodiac-sfx.js');
ok(ZODIAC.every((k) => new RegExp(`^  ${k}\\(`, 'm').test(model)), '每一隻都有模型');
ok(ZODIAC.filter((k) => k !== 'sheep').every((k) => new RegExp(`^  ${k}\\(`, 'm').test(calls)), '每一隻都有叫聲（小羊用 baa）');
ok(!guardianRules({ on: false }).on && guardianRules().on && guardianRules({ scale: 'x' }).scale === 0.62, '設定寫錯用預設值；on false 可以關掉');
ok(guardianRules({ list: ['rat'] }).fly.max === 0, '沒有寫飛行路線就不飛');

// ---- 遊樂園的地形：直接從 world/gameworld-3d.js 讀數字，那邊搬了東西這裡就會檢查到 ----
const src = read('../world/gameworld-3d.js');
const block = (name) => src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\n  \\];`))[1];
const obstacles = [...block('obstacles').matchAll(/x: (-?[\d.]+), z: (-?[\d.]+), r: ([\d.]+)/g)].map((m) => ({ x: +m[1], z: +m[2], r: +m[3] }));
for (const m of block('lampSpots').matchAll(/\[(-?[\d.]+), (-?[\d.]+)\]/g)) obstacles.push({ x: +m[1], z: +m[2], r: 0.48 });
const doors = [...block('doors').matchAll(/x: (-?[\d.]+), z: (-?[\d.]+), face/g)].map((m) => ({ x: +m[1], z: +m[2] }));
ok(obstacles.length === 15 && doors.length === 7, '讀到 15 個擋路的東西、7 個門口');
const r = conf.park.grassR;
const area = { grounds: [{ type: 'circle', cx: 0, cz: 0, r, grassR: r, slopeR: r }], obstacles, doors, top: 0.9 };

// ---- 飛行路線 ----
const loop = flightLoop(R.fly.path);
const clear = (x, z, r2) => loop.pts.every((p) => Math.hypot(p.x - x, p.z - z) > r2);
ok(clear(0, -2.5, 6), '不會撞到牌館');
ok(clear(-12.2, -9, 5.4), '不會撞到旋轉木馬');
// 摩天輪是一面大輪子：左右各伸出 7.2 公尺（半徑 6.2 加車廂），轉了 -0.55
let nearest = Infinity;
for (let u = -7.2; u <= 7.2; u += 0.3) for (const p of loop.pts) nearest = Math.min(nearest, Math.hypot(p.x - (11.8 + u * Math.cos(-0.55)), p.z - (-10.2 - u * Math.sin(-0.55))));
ok(nearest > 2.6, '不會撞到摩天輪（最近 ' + nearest.toFixed(1) + '）');
ok(loop.pts.every((p) => p.y > 3.9 && p.y < 12), '飛的高度在小公主頭上，不會太高');
const j0 = onLoop(loop, 0);
const j1 = onLoop(loop, loop.length);
ok(Math.hypot(j0.x - j1.x, j0.z - j1.z) < 1e-6, '繞一圈剛好回到原點');
let jump = 0;
for (let s = 0; s < loop.length * 1.2; s += 0.1) { const a = onLoop(loop, s); const b = onLoop(loop, s + 0.1); jump = Math.max(jump, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); }
ok(jump < 0.12, '飛的時候不會突然跳一下');

// ---- 沒有人的時候：散步 10 分鐘 ----
const make = (seed, over = {}) => createGuardians({ rules: { ...R, ...over }, area, resolve, rng: createRng(seed).next });
const inside = (o) => obstacles.some((b) => Math.hypot(o.x - b.x, o.z - b.z) < b.r + R.walk.body - 0.02);
let hit = 0; let off = 0; let leap = 0; let maxFly = 0; let overlap = 0; let calledAlone = 0; let stuck = 0;
const flew = new Set();
const walked = new Map();
for (const seed of [1, 2, 3]) {
  const G = make(seed);
  ok(G.pads.length > 10, '有地方可以起飛');
  ok(G.list.every((a, i) => G.list.every((b, k) => k <= i || Math.hypot(a.x - b.x, a.z - b.z) >= R.walk.body * 2)), '一開始不會疊在一起');
  const last = new Map(G.list.map((o) => [o.id, { x: o.x, y: o.y, z: o.z }]));
  for (let i = 0; i < 600 * 30; i++) {
    calledAlone += G.step(1 / 30, {}).length;
    let up = 0;
    for (const o of G.list) {
      const p = last.get(o.id);
      const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
      if (d > 0.35) leap++;
      walked.set(o.id, (walked.get(o.id) || 0) + (o.y <= 0.9 ? d : 0));
      Object.assign(p, { x: o.x, y: o.y, z: o.z });
      if (['rise', 'fly', 'land'].includes(o.mode)) { up++; if (o.mode === 'fly') flew.add(o.id); continue; }
      if (inside(o)) hit++;
      if (Math.hypot(o.x, o.z) > r - R.walk.body + 0.01) off++;
      if (o.y !== 0.9) stuck++;
      for (const q of G.list) if (q.id > o.id && ['rest', 'walk', 'toFly', 'greet'].includes(q.mode) && Math.hypot(o.x - q.x, o.z - q.z) < R.walk.body) overlap++;
    }
    maxFly = Math.max(maxFly, up);
  }
}
ok(hit === 0, '散步不會穿過建築（' + hit + '）');
ok(off === 0, '不會走出平台');
ok(leap === 0, '不會瞬間移動（' + leap + '）');
ok(stuck === 0, '在地上走的時候腳踩在地上');
ok(overlap < 60, '幾乎不會疊在一起（' + overlap + '）');
ok(maxFly >= 1 && maxFly <= R.fly.max, '天上最多 2 隻（' + maxFly + '）');
ok(flew.size === 12, '每一隻都有飛到（' + flew.size + '）');
ok(ZODIAC.every((k) => walked.get(k) > 60), '每一隻都有走動');
ok(calledAlone === 0, '旁邊沒有人就不叫');

// ---- 小公主走過去 ----
const G = make(9, { fly: { ...R.fly, max: 0 } });
const o = G.list[0];
const me = { x: o.x + 1.5, z: o.z };
let all = [];
for (let i = 0; i < 30; i++) all = all.concat(G.step(1 / 30, { player: me }));
ok(all.length === 1, '走近只有一隻先叫一聲（' + all + '）');
const who = G.list.find((x) => x.id === all[0]);
ok(who.mode === 'greet', '停下來打招呼');
for (let i = 0; i < 45; i++) G.step(1 / 30, { player: me });
const want = Math.atan2(me.x - who.x, me.z - who.z);
ok(Math.abs(Math.atan2(Math.sin(who.heading - want), Math.cos(who.heading - want))) < 0.1, '轉過來面對小公主');
let again = 0;
for (let i = 0; i < 60 * 30; i++) again += G.step(1 / 30, { player: { x: who.x + 1, z: who.z } }).filter((k) => k === who.id).length;
ok(again === 0, '一直站在旁邊，不會一直叫');
const quiet = make(9);
let q = 0;
for (let i = 0; i < 300; i++) q += quiet.step(1 / 30, { player: { x: quiet.list[0].x + 1, z: quiet.list[0].z }, free: false }).length;
ok(q === 0, '坐摩天輪、旋轉木馬的時候不打招呼');
const crowd = make(5);
let n = 0;
for (let i = 0; i < 60 * 30; i++) n += crowd.step(1 / 30, { player: { x: Math.sin(i / 200) * 7, z: 6 + Math.cos(i / 200) * 5 } }).length;
ok(n > 3 && n <= 60 / R.greet.gap + 1, '走來走去會遇到好幾隻，叫聲不會擠在一起（1 分鐘 ' + n + ' 次）');
const way = make(4);
let near = Infinity;
for (let i = 0; i < 90; i++) { const a = way.list[2]; way.step(1 / 30, { player: { x: a.x, z: a.z + 0.3 } }); }
for (let i = 0; i < 60; i++) { way.step(1 / 30, { player: { x: 0, z: 6 } }); }
for (const a of way.list) if (a.y <= 0.9) near = Math.min(near, Math.hypot(a.x, a.z - 6));
ok(near > 0.7, '小公主站的地方會讓開（最近 ' + near.toFixed(2) + '）');

console.log(fail.length ? '失敗：\n- ' + fail.join('\n- ') : `${pass} 項全部通過`);
if (fail.length) process.exit(1);
