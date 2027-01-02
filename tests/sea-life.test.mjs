// 用 Node 跑：node tests/sea-life.test.mjs
// 外海的鯨魚、海豚和大彩虹（2027-01-01 家長 ok）：時間、地點（不碰到島和橋）、動作、彩虹、第一次看到寫日記。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  seaLifeRules, createSeaClock, seaSpot, segDist, segGap, halfWay, whaleAt, dolphinPod, dolphinAt, rainbowAt, canRainbow, canShow, dropAt, watchBack,
  firstSeaRecord, isFirstSea, sawSea, SEA_KINDS,
} from '../engine/sea-life.js';
import { milestones } from '../engine/diary.js';
import { cleanBuild, bridgePlan } from '../engine/build.js';
import { shapeFor } from '../engine/island-shape.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗', name, '\n ', err.message); process.exitCode = 1; }
}
const root = new URL('../', import.meta.url);
const json = async (p) => JSON.parse(await readFile(new URL(p, root), 'utf8'));
const world = await json('config/world.json');
const subjects = await json('config/subjects.json');
const text = await json('config/text.json');
const R = seaLifeRules(world.seaLife);
const rng = (seed) => { let s = (seed * 2654435761) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const islands = subjects.islands.map((d) => ({ cx: d.position[0], cz: d.position[1], r: world.island.radius * (d.size || 1), shape: shapeFor(world.island, d.code) }));
const at = Object.fromEntries(subjects.islands.map((d) => [d.code, { x: d.position[0], z: d.position[1] }]));
const lines = bridgePlan(subjects, world.avatar.homeIsland).map((b) => ({ a: at[b.from], b: at[b.to] })); // 從島中心到島中心，比真的橋長
/** 一直玩 sec 秒，把出現的時間記下來 */
function play(clock, sec, { dur = { whale: R.whale.time, dolphin: 15 }, diveAt = -1, diveFor = 0, dt = 0.25 } = {}) {
  const out = []; let now = null;
  for (let t = 0; t < sec; t += dt) {
    const diving = diveAt >= 0 && t >= diveAt && t < diveAt + diveFor;
    const k = clock.step(dt, { diving, busy: !!now });
    if (k) { assert.equal(now, null, '兩種不能同時出現'); clock.started(k); now = { k, end: t + dur[k] }; out.push({ k, t }); }
    if (now && t >= now.end) { clock.ended(now.k); now = null; }
  }
  return out;
}

test('設定：海豚 2 倍、鯨魚 10 倍大，時間和家長說好的一樣', () => {
  assert.equal(R.dolphin.length, 14); assert.equal(R.whale.length, 70);
  assert.deepEqual([R.dolphin.first, ...R.dolphin.gap], [60, 180, 300]);
  assert.deepEqual([R.whale.first, ...R.whale.gap, R.whale.time], [240, 600, 900, 40]);
  assert.deepEqual(R.dolphin.count, [3, 5]); assert.equal(R.rainbow.stay, 60);
  assert.ok(R.diveWithin[1] + 1 <= 40);
  assert.equal(seaLifeRules().whale.length, 70, '沒寫設定也有預設值');
  assert.equal(seaLifeRules({ whale: { length: '大' } }).whale.length, 70);
});
test('海豚第 1 分鐘、鯨魚第 4 分鐘左右第一次出現，之後照間隔，不會同時', () => {
  for (let s = 1; s <= 30; s++) {
    const log = play(createSeaClock(R, rng(s)), 3600);
    const d = log.filter((x) => x.k === 'dolphin').map((x) => x.t); const w = log.filter((x) => x.k === 'whale').map((x) => x.t);
    assert.ok(Math.abs(d[0] - 60) < 1); assert.ok(w[0] >= 239 && w[0] <= 300, '鯨魚 ' + w[0]);
    for (let i = 1; i < d.length; i++) assert.ok(d[i] - d[i - 1] >= 195 && d[i] - d[i - 1] <= 315 + 85, '海豚間隔 ' + (d[i] - d[i - 1]));
    for (let i = 1; i < w.length; i++) assert.ok(w[i] - w[i - 1] >= 639 && w[i] - w[i - 1] <= 940 + 40, '鯨魚間隔 ' + (w[i] - w[i - 1]));
  }
});
test('潛水：下水 40 秒內一定有一次海豚（就算鯨魚也剛好要來）', () => {
  for (let s = 1; s <= 60; s++) {
    const diveAt = 100 + s * 7;
    const log = play(createSeaClock(R, rng(s)), diveAt + 200, { diveAt, diveFor: 180 });
    const busy = log.some((x) => x.k === 'whale' && x.t < diveAt && x.t + 40 > diveAt); // 下水時鯨魚已經在了：等牠走
    const hit = log.some((x) => x.k === 'dolphin' && x.t > diveAt - 15 && x.t <= diveAt + (busy ? 60 : 40));
    assert.ok(hit, '下水 ' + diveAt + ' ' + JSON.stringify(log));
  }
});
test('關掉就不會出現；起霧先不出來；找不到地方會再試', () => {
  assert.equal(play(createSeaClock(seaLifeRules({ on: false })), 3600).length, 0);
  assert.equal(canShow({ kind: 'fog', part: 'day' }, R), false);
  assert.equal(canShow(null, R), true);
  const c = createSeaClock(R); c.later('dolphin'); assert.equal(c.waits().dolphin, 5);
});
test('彩虹：晚上、下雨沒有；慢慢出現、停 60 秒、慢慢淡掉', () => {
  assert.equal(canRainbow({ kind: 'sunny', part: 'day' }, R), true);
  assert.equal(canRainbow(null, R), true);
  for (const kind of ['rain', 'storm', 'thunder', 'fog']) assert.equal(canRainbow({ kind, part: 'day' }, R), false);
  assert.equal(canRainbow({ kind: 'sunny', part: 'night' }, R), false);
  assert.equal(rainbowAt(-1, R), 0); assert.equal(rainbowAt(0, R), 0);
  assert.equal(rainbowAt(30, R), R.rainbow.alpha);
  assert.ok(rainbowAt(70, R) < R.rainbow.alpha && rainbowAt(70, R) > 0);
  assert.equal(rainbowAt(76, R), -1);
});
test('線段距離：交叉是 0、平行是中間的距離', () => {
  assert.equal(segDist({ x: 0, z: 5 }, { x: -3, z: 0 }, { x: 3, z: 0 }), 5);
  assert.equal(segDist({ x: 6, z: 4 }, { x: -3, z: 0 }, { x: 3, z: 0 }), 5);
  assert.equal(segGap({ x: -1, z: 0 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: 0, z: 1 }), 0);
  assert.equal(segGap({ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 0, z: 3 }, { x: 5, z: 3 }), 3);
});
test('地點：站在哪座島都找得到，整趟都不碰到島和橋，距離剛好', () => {
  const rand = rng(7); let bad = 0; let n = 0; let seen = 0;
  for (const kind of SEA_KINDS) for (const g of islands) for (let i = 0; i < 40; i++) {
    const a = rand() * 6.28; const d = Math.sqrt(rand()) * g.r * 0.9;
    const from = { x: g.cx + Math.sin(a) * d, z: g.cz + Math.cos(a) * d };
    let s = null;
    for (let again = 0; again < 4 && !s; again++) s = seaSpot(kind, { from, look: rand() * 6.28, islands, lines, rules: R, rand }); // 找不到會過 5 秒再試
    n++; if (!s) { bad++; continue; }
    const h = halfWay(kind, R); const u = { x: Math.sin(s.heading) * h, z: Math.cos(s.heading) * h };
    const p = { x: s.x - u.x, z: s.z - u.z }; const q = { x: s.x + u.x, z: s.z + u.z };
    for (const k of islands) assert.ok(segDist({ x: k.cx, z: k.cz }, p, q) >= k.r * k.shape.max + R[kind].clear - 0.01);
    for (const l of lines) assert.ok(segGap(p, q, l.a, l.b) >= R[kind].clear - 0.01);
    const far = Math.hypot(s.x - from.x, s.z - from.z);
    assert.ok(far >= R[kind].dist[0] - 0.01 && far <= R[kind].dist[1] + 0.01);
    if (!islands.some((k) => k !== g && segDist({ x: k.cx, z: k.cz }, from, s) < k.r)) seen++;
  }
  assert.equal(bad, 0, '找不到地方 ' + bad + '／' + n);
  assert.ok(seen / n > 0.95, '沒被別的島擋住 ' + seen + '／' + n);
});
test('地點：潛水時在海上任何地方都找得到海豚出現的地方', () => {
  const rand = rng(11); let bad = 0; let n = 0;
  while (n < 300) {
    const from = { x: (rand() - 0.5) * 300, z: (rand() - 0.5) * 300 };
    if (islands.some((g) => Math.hypot(from.x - g.cx, from.z - g.cz) < g.r * g.shape.max)) continue;
    n++; if (!seaSpot('dolphin', { from, islands, lines, rules: R, diving: true, rand })) bad++;
  }
  assert.ok(bad <= 3, '找不到 ' + bad + '／' + n);
});
const village = [{ x: -5.5, z: -2.5, r: 3 }, { x: 5.5, z: -1.5, r: 3 }, { x: 0, z: 4.5, r: 2.9 }, { x: 12, z: 20, r: 0.5 }];
test('地點：站在帳篷門口，不會出現在塔和房子後面', () => {
  const rand = rng(5); let hid = 0;
  for (const kind of SEA_KINDS) for (let i = 0; i < 60; i++) {
    const from = { x: 0, z: 10 };
    const s = seaSpot(kind, { from, islands, lines, blocks: village, rules: R, rand });
    if (s && village.slice(0, 3).some((o) => segDist(o, from, s) < o.r)) hid++;
  }
  assert.ok(hid <= 3, '被擋住 ' + hid + '／120');
});
test('看過去的鏡頭：後面沒東西就退 11 公尺，有帳篷就靠近，不會跑進屋頂裡', () => {
  assert.equal(watchBack({ x: 0, z: 30 }, Math.PI, []), 11);
  const p = { x: 0, z: 10 };
  const back = watchBack(p, 0, village); // 往南看，帳篷在背後
  assert.ok(back >= 1 && back < 3, '退 ' + back);
  assert.equal(watchBack({ x: 30, z: 30 }, 0, village, 8), 8);
});
test('鯨魚：從海裡浮出來、背在海面上、最後尾巴朝上潛下去不見', () => {
  const r = R.whale.length * 0.165;
  assert.ok(whaleAt(0, R).y + r < -5, '一開始整隻在海裡');
  const mid = whaleAt(20, R);
  assert.ok(mid.y > 0 && mid.y < 8 && Math.abs(mid.pitch) < 0.2);
  const dive = whaleAt(R.whale.time - R.whale.down * 0.4, R);
  assert.ok(dive.pitch > 0.7 && dive.y + Math.sin(dive.pitch) * R.whale.length * 0.47 > 3, '尾巴在海面上');
  const end = whaleAt(R.whale.time, R);
  assert.ok(end.done && end.y + Math.sin(end.pitch) * R.whale.length * 0.5 < -3, '最後整隻都不見');
  for (let t = 0; t < 40; t += 0.1) assert.ok(Math.abs(whaleAt(t + 0.1, R).y - whaleAt(t, R).y) < 2.5, '不會突然跳');
});
test('海豚：3～5 隻、每隻跳 2～3 次、大約 15 秒、跳得比身長高、從海裡開始到海裡結束', () => {
  const sizes = new Set();
  for (let s = 1; s <= 80; s++) {
    const pod = dolphinPod(R, rng(s)); sizes.add(pod.length);
    let last = 0;
    for (const d of pod) {
      assert.ok(d.jumps >= 2 && d.jumps <= 3);
      let top = 0; const jumps = new Set();
      for (let t = 0; t < 25; t += 0.05) { const p = dolphinAt(d, t, R); if (p.up) { jumps.add(p.no); top = Math.max(top, p.y); if (p.k < 0.02 || p.k > 0.98) assert.ok(p.y < -3); last = Math.max(last, t); } }
      assert.equal(jumps.size, d.jumps); assert.ok(top > 10);
    }
    assert.ok(last <= 17, '最久 ' + last);
  }
  assert.deepEqual([...sizes].sort(), [3, 4, 5]);
  const p = dolphinPod(R, rng(1))[0];
  assert.ok(dolphinAt(p, p.delay + 0.2, R).pitch < -0.5, '跳出來時頭朝上');
  assert.ok(dolphinAt(p, p.delay + R.dolphin.jumpTime - 0.2, R).pitch > 0.5, '掉下去時頭朝下');
});
test('水滴：往上噴再掉下來', () => {
  assert.equal(dropAt(0.5).h, 1); assert.equal(dropAt(-0.1).size, 0); assert.equal(dropAt(1).size, 0);
});
test('第一次看到：寫進日記，一種一次，不算花費', () => {
  const t = Date.parse('2027-01-02T10:00:00+08:00');
  const b = SEA_KINDS.map((kind, i) => firstSeaRecord({ id: 's' + i, at: t + i, kind }));
  for (const x of b) assert.ok(cleanBuild(x), '建設本收得下');
  assert.equal(isFirstSea(b[0]), 'dolphin'); assert.equal(sawSea(b, 'whale'), true); assert.equal(sawSea([], 'whale'), false);
  assert.equal(isFirstSea({ kind: 'place', key: 'play-swing' }), '');
  const days = milestones({ builds: b, text: text.calendar });
  assert.deepEqual(days.map((d) => d.line), ['1/2 第一次看到海豚跳出海面！', '1/2 第一次看到鯨魚噴水！']);
});
test('文字都有寫', () => {
  for (const k of SEA_KINDS) for (const f of ['name', 'short', 'hello', 'watch', 'diary']) assert.ok(text.seaLife[k][f], k + '.' + f);
  assert.ok(text.seaLife.back);
});
console.log('鯨魚和海豚：' + passed + ' 項通過');
