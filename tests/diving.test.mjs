// 用 Node 跑：node tests/diving.test.mjs
// 潛水衣（2026-12-17 家長 ok）：認領門檻、氧氣（有上線才加、最多存 5 天、認領當天就有）、寶箱 5～15、錢包收入、快捷列。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  diveRules, suitState, claimRecord, hasSuit, o2Record, o2Status, clockText, rollChest, boxRecord, diveBonuses,
  diveFirsts, firstDiveRecord, practiceToday, createO2Clock, createChestTimer, chestSpot, touchedChest, swimSpeed, DIVE_CODE,
  seaBounds, shoreHit, landSpot, waterSpot, nearestShore, insideSea, swimHeight, rescuePhase, createSwimState, swimPose,
} from '../engine/diving.js';
import { computeWallet, economyRules, walletStatement } from '../engine/economy.js';
import { pressSlot, barView, hotbarRules, loadBar } from '../engine/hotbar.js';
import { toyRules, ownedItems, shopItems } from '../engine/toys.js';
import { cleanBuild } from '../engine/build.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗', name, '\n ', err.message); process.exitCode = 1; }
}
const root = new URL('../', import.meta.url);
const toysJson = JSON.parse(await readFile(new URL('config/toys.json', root), 'utf8'));
const textJson = JSON.parse(await readFile(new URL('config/text.json', root), 'utf8'));
const SITE = diveRules(toysJson.diving);
const R = { ...SITE, resetAt: 0 }; // 下面的日子都在重置以前，測試先不重置
const TZ = 'Asia/Taipei';
const at = (s) => Date.parse(s + 'T12:00:00+08:00');
const login = (d) => ({ id: 'l' + d, at: at(d), kind: 'login', key: 'login-' + d.replace(/-/g, ''), coins: 0, gems: {} });
const claim = (d) => claimRecord({ id: 'c1', at: at(d) });
const use = (d, sec, n = 0) => o2Record({ id: 'u' + d + n, at: at(d) + n * 1000, sec, timeZone: TZ });

test('設定：50% 認領、每天 3 分鐘、最多存 15 分鐘、寶箱 5～15、一半寶石', () => {
  assert.equal(R.share, 0.5);
  assert.equal(R.perDay, 180);
  assert.equal(R.cap, 900);
  assert.deepEqual([R.chest.min, R.chest.most, R.chest.gemShare, R.chest.max], [5, 15, 0.5, 3]);
  assert.equal(diveRules({}).cap, 900);
  assert.equal(diveRules({ perDay: 300, cap: 100 }).cap, 300, 'cap 不能比一天少');
});

test('認領門檻：期末考範圍熟練＋精通佔所有科目合起來 50%', () => {
  const rows = [{ total: 10, good: 4 }, { total: 10, good: 5 }];
  let s = suitState(rows, [], R);
  assert.equal(s.ready, false); assert.equal(s.need, 1); assert.equal(s.pct, 45);
  s = suitState([{ total: 10, good: 5 }, { total: 10, good: 5 }], [], R);
  assert.equal(s.ready, true); assert.equal(s.need, 0); assert.equal(s.pct, 50);
  s = suitState([{ total: 10, good: 1 }], [claim('2026-12-18')], R);
  assert.equal(s.claimed, true); assert.equal(s.ready, false, '領過就不再跳，熟練度掉下來也不收回');
  assert.equal(suitState([], [], R).ready, false, '沒有範圍不能領');
});

test('先練習再潛水（2027-01-01）：今天通過 3 關不一樣的測驗才能下水', () => {
  assert.deepEqual(R.practice, { levels: 3, pass: 0.7 });
  const now = at('2027-01-02');
  const e = (level, score, total = 10, over = {}) => ({ level, at: now - 1000, score, total, kind: 'level', ...over });
  const p = (history) => practiceToday({ history, rules: R, now, timeZone: TZ });
  assert.deepEqual(p([]), { need: 3, done: 0, left: 3, ok: false });
  assert.equal(p([e('a', 7), e('a', 10), e('b', 5, 7)]).done, 2, '7 成算通過、同一關只算 1 次');
  assert.equal(p([e('a', 6), e('b', 10, 10, { kind: 'retry' }), e('c', 10, 10, { kind: 'game' }), e('d', 0, 0)]).done, 0, '不到 7 成、錯題重練、搶答賽不算');
  assert.equal(p([e('a', 10, 10, { at: Date.parse('2027-01-01T23:59:00+08:00') }), e('b', 10, 10, { at: Date.parse('2027-01-02T00:01:00+08:00') })]).done, 1, '半夜重新算');
  assert.deepEqual(p(['a', 'b', 'c', 'd'].map((x) => e(x, 9))), { need: 3, done: 4, left: 0, ok: true });
  assert.ok(practiceToday({ rules: diveRules({ practice: { levels: 0 } }), now }).ok, '寫 0 就不用先練習');
  assert.deepEqual(diveRules({ practice: { levels: 'x', pass: 9 } }).practice, { levels: 3, pass: 0.7 }, '亂填用預設');
  for (const k of ['practiceTitle', 'practice', 'practiceGo', 'practiceLater', 'practiceOk', 'practiceLine', 'practiceDone', 'chest', 'chestTitle', 'chestNote', 'unitCoins', 'unitGems', 'chestName', 'chestShort']) assert.ok(textJson.dive[k], k);
  assert.ok(textJson.dive.rules[0].includes('{levels}'), '規則第 1 條先說要練習');
});

test('認領紀錄：不用錢、是道具、試算表收得下、不在商店賣', () => {
  const c = cleanBuild(claim('2026-12-18'));
  assert.ok(c); assert.equal(c.coins, 0); assert.deepEqual(c.gems, {});
  assert.ok(hasSuit([c]));
  assert.ok(ownedItems([c]).includes(DIVE_CODE));
  const toys = toyRules(toysJson);
  const it = toys.items.find((i) => i.code === DIVE_CODE);
  assert.equal(it.type, 'dive'); assert.equal(it.price, 0);
  assert.ok(!shopItems(toys).some((i) => i.code === DIVE_CODE));
});

test('氧氣：認領當天馬上有 3 分鐘', () => {
  const s = o2Status({ builds: [claim('2026-12-18')], rules: R, now: at('2026-12-18'), timeZone: TZ });
  assert.equal(s.left, 180); assert.equal(s.full, false);
  assert.equal(o2Status({ builds: [], rules: R, now: at('2026-12-18') }).left, 0, '沒領就沒有氧氣');
});

test('氧氣重置：resetAt 以前用掉的都還回去，之後照樣扣（2027-01-01）', () => {
  const q = { ...R, resetAt: at('2026-12-20') + 1000 };
  const b = [claim('2026-12-18'), login('2026-12-18'), use('2026-12-18', 170), use('2026-12-20', 100, 0), use('2026-12-20', 60, 5)];
  assert.equal(o2Status({ builds: b, rules: q, now: at('2026-12-20'), timeZone: TZ }).left, 300);
  assert.equal(o2Status({ builds: b, rules: R, now: at('2026-12-20'), timeZone: TZ }).left, 30);
  assert.ok(SITE.resetAt > 0);
});
test('下水的地方在水裡、不會馬上上岸；離岸越遠越深，水線上不埋進沙子（2027-01-01）', () => {
  assert.ok(R.enterOut > R.landOut + 2 && R.deepOut >= R.enterOut);
  assert.equal(swimHeight(R.landOut, R), 0 * R.swimY);
  assert.equal(swimHeight(R.deepOut + 5, R), R.swimY);
  assert.ok(swimHeight(R.enterOut, R) < swimHeight(R.landOut + 1, R));
  const g = { cx: 0, cz: 0, r: 30 };
  assert.equal(shoreHit(waterSpot({ x: 29, z: 0 }, g, R), [g], R.landOut), null);
  for (const k of ['hint', 'hintTouch']) assert.ok(textJson.dive[k]);
});

test('氧氣：有上線的那天才加 3 分鐘，沒來的日子不加', () => {
  const b = [claim('2026-12-18'), login('2026-12-18'), login('2026-12-20')];
  // 18、20、今天 22 有上線（19、21 沒來）
  assert.equal(o2Status({ builds: b, rules: R, now: at('2026-12-22'), timeZone: TZ }).left, 540);
  // 認領以前的登入不算
  assert.equal(o2Status({ builds: [login('2026-12-10'), ...b], rules: R, now: at('2026-12-22'), timeZone: TZ }).left, 540);
});

test('氧氣：沒用完會累計，最多存 15 分鐘（5 天份）', () => {
  const b = [claim('2026-12-18')];
  for (const d of ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']) b.push(login(d));
  const s = o2Status({ builds: b, rules: R, now: at('2026-12-25'), timeZone: TZ });
  assert.equal(s.left, 900); assert.equal(s.full, true);
});

test('氧氣：用掉的會扣，用完了要等明天上線', () => {
  const b = [claim('2026-12-18'), use('2026-12-18', 100), use('2026-12-18', 30, 1)];
  let s = o2Status({ builds: b, rules: R, now: at('2026-12-18'), timeZone: TZ });
  assert.equal(s.left, 50); assert.equal(s.todayUsed, 130);
  b.push(use('2026-12-18', 50, 2));
  assert.equal(o2Status({ builds: b, rules: R, now: at('2026-12-18'), timeZone: TZ }).left, 0);
  assert.equal(o2Status({ builds: b, rules: R, now: at('2026-12-19'), timeZone: TZ }).left, 180);
  // 存滿以後用掉一點，隔天又能加回去（但不超過 15 分鐘）
  const c = [claim('2026-12-01')];
  for (let d = 2; d <= 9; d++) c.push(login('2026-12-0' + d));
  c.push(use('2026-12-09', 200));
  assert.equal(o2Status({ builds: c, rules: R, now: at('2026-12-09'), timeZone: TZ }).left, 700);
  assert.equal(o2Status({ builds: c, rules: R, now: at('2026-12-10'), timeZone: TZ }).left, 880);
});

test('氧氣紀錄：place 不算錢、0 秒不記、試算表收得下', () => {
  assert.equal(o2Record({ at: at('2026-12-18'), sec: 0 }), null);
  const r = cleanBuild(o2Record({ id: 'x', at: at('2026-12-18'), sec: 30, timeZone: TZ }));
  assert.ok(r); assert.equal(r.kind, 'place'); assert.match(r.key, /^dive-o2-20261218-/); assert.equal(r.gems.s, 30);
  assert.deepEqual(diveBonuses([r]), [], '用氧氣的紀錄不是收入');
});

test('氧氣顯示成分:秒', () => {
  assert.equal(clockText(180), '3:00'); assert.equal(clockText(65), '1:05'); assert.equal(clockText(0.2), '0:01'); assert.equal(clockText(-3), '0:00');
});

test('在水裡計時：每 30 秒記一次、最後 30 秒提醒、用完送回岸上', () => {
  const clk = createO2Clock(70, R);
  let saved = 0; let warned = false; let out = false;
  for (let i = 0; i < 200 && !out; i++) { const t = clk.tick(0.5); saved += t.save; warned ||= t.warn; out = t.out; }
  assert.equal(out, true); assert.equal(saved, 70); assert.equal(warned, true);
  const c2 = createO2Clock(100, R);
  for (let i = 0; i < 25; i++) c2.tick(1);
  assert.equal(c2.flush(), 25, '上岸時把還沒記的秒數記下來');
  assert.equal(c2.flush(), 0);
});

test('寶箱：5～15 個，一半歐巴幣、一半寶石（五種都會出現）', () => {
  const keys = ['math', 'chinese', 'english', 'science', 'social'];
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let coinsN = 0; const gemSeen = new Set(); let lo = 99; let hi = 0;
  for (let i = 0; i < 4000; i++) {
    const r = rollChest(rand, R, keys);
    const n = r.coins || Object.values(r.gems)[0];
    lo = Math.min(lo, n); hi = Math.max(hi, n);
    if (r.coins) coinsN++; else gemSeen.add(Object.keys(r.gems)[0]);
    assert.ok((r.coins > 0) !== (Object.keys(r.gems).length > 0));
  }
  assert.equal(lo, 5); assert.equal(hi, 15);
  assert.ok(coinsN > 1700 && coinsN < 2300, '歐巴幣大約一半：' + coinsN);
  assert.equal(gemSeen.size, 5);
  assert.deepEqual(rollChest(() => 0.99, R, []).gems, {}, '沒有寶石種類就給歐巴幣');
});

test('寶箱收入：歐巴幣和寶石都進錢包，收支明細看得到', () => {
  const econ = economyRules({});
  const b = [boxRecord({ id: 'b1', at: at('2026-12-18'), coins: 12 }), boxRecord({ id: 'b2', at: at('2026-12-18') + 1, gems: { english: 7 } })].map(cleanBuild);
  assert.ok(b.every(Boolean));
  const base = computeWallet({ history: [], spends: [], bonuses: [], rules: econ });
  const w = computeWallet({ history: [], spends: [], bonuses: diveBonuses(b), rules: econ });
  assert.equal(w.coins - base.coins, 12);
  assert.equal((w.gems.english || 0) - (base.gems.english || 0), 7);
  const st = walletStatement({ history: [], spends: [], extraBonuses: diveBonuses(b), rules: econ });
  const rows = st.rows.filter((r) => r.type === 'diveChest');
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.id === 'b2').gems.english, 7);
  assert.equal(st.wallet.coins, w.coins);
});

test('日記：第一次潛水、第一次開寶箱', () => {
  const b = [firstDiveRecord({ id: 'f', at: 5 }), boxRecord({ id: 'b9', at: 9, coins: 5 }), boxRecord({ id: 'b8', at: 8, coins: 6 })].map(cleanBuild);
  const f = diveFirsts(b);
  assert.equal(f.dive.id, 'f'); assert.equal(f.box.id, 'b8');
  assert.deepEqual(diveFirsts([]), { dive: null, box: null });
});

test('寶箱出現：下水 6 秒出第一個、之後 25～40 秒一個、最多 3 個', () => {
  const t = createChestTimer(() => 0.5, R);
  let n = 0; let time = 0; let first = -1;
  for (let i = 0; i < 1800; i++) { time += 0.1; if (t.tick(0.1, n)) { n++; if (first < 0) first = time; } }
  assert.ok(Math.abs(first - 6) < 0.15); assert.equal(n, 3);
  const t2 = createChestTimer(() => 0.5, R);
  assert.equal(t2.tick(100, 3), false, '已經 3 個就不再出');
});

test('寶箱位置：在海上、離小公主 8～22 公尺、不擠在一起；碰到才打開', () => {
  let seed = 3; const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const isSea = (x) => x > 0; // 假裝只有右邊是海
  const others = [];
  for (let i = 0; i < 3; i++) {
    const p = chestSpot({ x: 0, z: 0, isSea, others, rand, rules: R });
    assert.ok(p && p.x > 0);
    const d = Math.hypot(p.x, p.z);
    assert.ok(d >= 8 - 1e-9 && d <= 22 + 1e-9);
    assert.ok(others.every((o) => Math.hypot(o.x - p.x, o.z - p.z) >= R.chest.touch * 3));
    others.push(p);
  }
  assert.equal(chestSpot({ isSea: () => false, rand, rules: R }), null);
  assert.equal(touchedChest(others[1].x + 1, others[1].z, others, R), 1);
  assert.equal(touchedChest(100, 100, others, R), -1);
});

test('游泳速度是走路的 1.2 倍', () => {
  assert.equal(swimSpeed(5, R), 6);
});

test('快捷列：潛水衣下水／上岸，潛水時不能用其他道具', () => {
  const items = toyRules(toysJson).items;
  const rules = hotbarRules(toysJson.hotbar, items);
  assert.equal(rules.defaults[6], DIVE_CODE);
  assert.equal(loadBar(null, rules, items)[6], DIVE_CODE);
  assert.deepEqual(pressSlot(DIVE_CODE, { owned: [], items }), { act: 'none', why: 'notOwned' });
  assert.deepEqual(pressSlot(DIVE_CODE, { owned: [DIVE_CODE], items }), { act: 'dive', code: DIVE_CODE });
  assert.deepEqual(pressSlot(DIVE_CODE, { owned: [DIVE_CODE], items, diving: true }), { act: 'surface' });
  assert.deepEqual(pressSlot('bell', { owned: ['bell', DIVE_CODE], items, diving: true }), { act: 'none', why: 'diving' });
  assert.deepEqual(pressSlot('bell', { owned: ['bell'], items }), { act: 'use', code: 'bell' });
  const v = barView(['bell', DIVE_CODE], { owned: ['bell', DIVE_CODE], items, diving: true });
  assert.equal(v[1].held, true); assert.equal(v[0].held, false);
});

test('文字：潛水規則 5 條寫給小孩看、女神的話', () => {
  const t = textJson.dive;
  assert.equal(t.rules.length, 5);
  assert.ok(t.rules.some((s) => s.includes('15 分鐘')));
  assert.equal(t.goddess, '氧氣瓶用完了，下次再來探險吧！');
  assert.ok(t.o2.includes('{time}'));
  assert.ok(JSON.stringify(textJson).includes('"diveChest"'), '收支明細要有「潛水寶箱」的文字');
});

// ---------- 第二段（畫面用的計算） ----------
const isles = [{ cx: 0, cz: 0, r: 38 }, { cx: -108, cz: -51, r: 38 }, { cx: 108, cz: -51, r: 38 }, { cx: -72, cz: 96, r: 38 }, { cx: 72, cz: 96, r: 38 }];

test('第二段設定：下水跳出去 7 公尺（水線外）、游泳到胸口、女神送回去四段', () => {
  assert.equal(R.enterOut, 7);
  assert.ok(R.swimY < -0.5 && R.swimY > -1.6);
  assert.deepEqual(Object.keys(R.rescue), ['rise', 'lift', 'carry', 'down']);
  assert.equal(diveRules({ swimY: 5 }).swimY, -1.05, '亂填用預設');
});

test('外圈邊界：群島中心、最外面那座島再加島半徑 × 1.35', () => {
  const b = seaBounds(isles, R);
  assert.ok(Math.abs(b.cx) < 1e-9);
  assert.ok(Math.abs(b.cz - 18) < 1e-9);
  const far = Math.max(...isles.map((g) => Math.hypot(g.cx - b.cx, g.cz - b.cz)));
  assert.ok(Math.abs(b.r - (far + 38 * 1.35)) < 1e-9);
  assert.ok(insideSea(0, 18, b));
  assert.ok(!insideSea(b.r + 1, 18, b));
  assert.deepEqual(seaBounds([], R), { cx: 0, cz: 0, r: 0 });
});

test('碰到岸邊、上岸和下水的位置', () => {
  assert.equal(shoreHit({ x: 39, z: 0 }, isles), null);
  assert.equal(shoreHit({ x: 38.5, z: 0 }, isles, 0.6), isles[0]);
  assert.equal(shoreHit({ x: -108, z: -51 + 37 }, isles), isles[1]);
  const land = landSpot({ x: 50, z: 0 }, isles[0], R);
  assert.ok(Math.abs(land.x - 38 * R.shoreIn) < 1e-9 && Math.abs(land.z) < 1e-9);
  assert.ok(Math.abs(Math.sin(land.heading) + 1) < 1e-9, '臉朝島中間（往 -x）');
  const sea = waterSpot({ x: 37, z: 0 }, isles[0], R);
  assert.ok(Math.abs(sea.x - (38 + R.enterOut)) < 1e-9);
  assert.equal(shoreHit(sea, isles), null, '下水的地方不會馬上又上岸');
  // 有形狀的島：邊緣跟著形狀走
  const shaped = { cx: 0, cz: 0, r: 38, shape: { waves: [[2, 0.2, 0]], bay: null, norm: 1, min: 0.8, max: 1.2 } };
  const w = waterSpot({ x: 0, z: 30 }, shaped, R);
  assert.equal(shoreHit(w, [shaped]), null);
});

test('最近的沙灘：女神把小公主送回最近的島', () => {
  const n = nearestShore({ x: 60, z: 60 }, isles, R);
  assert.equal(n.g, isles[4]);
  assert.ok(shoreHit(n.land, isles) === isles[4], '放在島上');
  assert.equal(shoreHit(n.sea, isles), null, '女神站在海上');
  assert.equal(nearestShore({ x: 0, z: 0 }, [], R), null);
});

test('女神送回去的四段：浮出來、舉起來、送到岸邊、放下來', () => {
  const r = R.rescue;
  assert.equal(rescuePhase(0, R).phase, 'rise');
  assert.equal(rescuePhase(r.rise + 0.01, R).phase, 'lift');
  const c = rescuePhase(r.rise + r.lift + r.carry / 2, R);
  assert.equal(c.phase, 'carry');
  assert.ok(Math.abs(c.carry - 0.5) < 1e-9);
  assert.equal(rescuePhase(r.rise + r.lift + r.carry + 0.1, R).phase, 'down');
  assert.equal(rescuePhase(99, R).phase, 'done');
});

test('游泳姿勢：游的時候手往前划、腳往後踢；停著踩水', () => {
  const st = createSwimState();
  let p;
  for (let i = 0; i < 60; i++) p = swimPose(st, 0.05, 4);
  assert.ok(p.armLX < -0.8 && p.armRX < -0.8, '手往前');
  assert.ok((p.legLX + p.legRX) / 2 > 0.3, '腳往後');
  const st2 = createSwimState();
  for (let i = 0; i < 60; i++) p = swimPose(st2, 0.05, 0);
  assert.ok(p.armLZ < -0.6 && p.armRZ > 0.6, '停著手往兩邊撥水');
  for (const k of ['bodyY', 'headX', 'legLX', 'legRX', 'kneeLX', 'armLX', 'armRZ', 'elbowLX']) assert.ok(Number.isFinite(p[k]), k);
});

const { milestones } = await import('../engine/diary.js');
test('日記：領潛水衣、第一次潛水、只有第一個海上寶箱', () => {
  const list = [
    claim('2026-12-18'),
    firstDiveRecord({ id: 'f1', at: at('2026-12-18') + 5000 }),
    use('2026-12-18', 30),
    boxRecord({ id: 'b1', at: at('2026-12-18') + 9000, coins: 8 }),
    boxRecord({ id: 'b2', at: at('2026-12-19') + 9000, gems: { math: 5 } }),
  ];
  const ms = milestones({ builds: list, text: textJson.calendar, timeZone: TZ, items: { diving: '潛水衣' } });
  const lines = ms.map((m) => m.line);
  assert.ok(lines.includes('12/18 期末考複習得很認真，領到潛水衣！'), lines.join('｜'));
  assert.ok(lines.includes('12/18 第一次穿潛水衣下海探險！'));
  assert.equal(lines.filter((l) => l.includes('海上打開寶箱')).length, 1);
  assert.ok(!lines.some((l) => l.includes('打開寶箱，拿到')), '領潛水衣不是「打開寶箱拿到」');
  assert.equal(ms.length, 3);
});

const { suitColorOf, currentSuitColor, suitColors, suitColorPrice, suitColorState, suitColorRecord } = await import('../engine/diving.js');
const { salonRules } = await import('../engine/salon.js');
const salonR = salonRules(JSON.parse(await readFile(new URL('config/salon.json', root), 'utf8')));
test('換潛水衣顏色：12 組、第 1 組是原本的樣子、沒換過是第 1 組', () => {
  assert.equal(R.palettes.length, 12);
  const item = toysJson.items.find((i) => i.code === DIVE_CODE);
  for (const k of ['suit', 'stripe', 'tank', 'goggle']) assert.equal(R.palettes[0][k], item.colors[k], k);
  assert.ok(R.palettes.every((p) => p.name && /^#[0-9a-f]{6}$/i.test(p.suit)));
  assert.equal(new Set(R.palettes.map((p) => p.name)).size, 12, '名字不重複');
  assert.equal(currentSuitColor([], R), 0);
  assert.deepEqual(suitColors([], R), { suit: '#1e6fd9', stripe: '#ff8fb1', tank: '#ffd166', goggle: '#7fd8ff' });
  assert.equal(diveRules({}).palettes.length, 1, '設定壞掉也有一組');
});
test('換潛水衣顏色：價錢和換公主造型一樣、要先領潛水衣、錢不夠不能換', () => {
  const rich = { coins: 9999, gems: { math: 99, english: 99 } };
  const p = suitColorPrice({ kid: '妹妹', builds: [], salon: salonR });
  assert.equal(p.coins, salonR.price.coins);
  assert.equal(p.gemCount, salonR.price.gemCount);
  assert.ok(salonR.price.gemPool.includes(p.gemCode));
  assert.equal(suitColorState({ kid: '', wallet: rich, builds: [claim('2026-12-18')], salon: salonR }).state, 'locked');
  assert.equal(suitColorState({ kid: '妹妹', wallet: rich, builds: [], salon: salonR }).state, 'notOwned');
  assert.equal(suitColorState({ kid: '妹妹', wallet: rich, builds: [claim('2026-12-18')], salon: salonR }).state, 'ready');
  const poor = suitColorState({ kid: '妹妹', wallet: { coins: 10, gems: {} }, builds: [claim('2026-12-18')], salon: salonR });
  assert.equal(poor.state, 'short');
  assert.equal(poor.short.coins, salonR.price.coins - 10);
});
test('換潛水衣顏色：紀錄 suit-、換了就是新顏色、錢包扣錢、不和滑板或公主造型混在一起', () => {
  const list = [claim('2026-12-18')];
  const price = suitColorPrice({ kid: '妹妹', builds: list, salon: salonR });
  const rec = suitColorRecord({ id: 's1', at: at('2026-12-18') + 100, palette: 6, price, rules: R, existing: list });
  assert.match(rec.key, /^suit-[0-9a-z]+-6$/);
  assert.equal(rec.kind, 'look');
  assert.ok(cleanBuild(rec), '後台收得下這一筆');
  assert.equal(suitColorOf(rec), 6);
  list.push(rec);
  assert.equal(currentSuitColor(list, R), 6);
  assert.equal(suitColors(list, R).suit, R.palettes[6].suit);
  const again = suitColorRecord({ id: 's2', at: at('2026-12-18') + 100, palette: 2, price, rules: R, existing: list });
  assert.notEqual(again.key, rec.key, '同一毫秒也不會撞 key');
  list.push(again);
  assert.equal(currentSuitColor(list, R), 2);
  assert.equal(suitColorRecord({ id: 's3', palette: 12, price, rules: R }), null, '沒有第 13 組');
  assert.equal(suitColorOf({ kind: 'look', key: 'sk8-abc-3' }), -1, '滑板的不算');
  assert.equal(suitColorOf({ kind: 'place', key: 'suit-abc-3' }), -1);
  const econ = economyRules({});
  const base = computeWallet({ history: [], spends: [], bonuses: [], rules: econ });
  const w = computeWallet({ history: [], spends: [cleanBuild(rec)], bonuses: [], rules: econ });
  assert.equal(w.coins - base.coins, -salonR.price.coins, '扣歐巴幣');
  assert.equal((w.gems[price.gemCode] || 0) - (base.gems[price.gemCode] || 0), -salonR.price.gemCount, '扣寶石');
});
test('換潛水衣顏色：text.json 有造型室和錢包的文字', () => {
  const t = textJson.salon;
  for (const k of ['groupSuit', 'suitIntro', 'suitCost', 'suitApply', 'suitSame', 'suitNow', 'suitDone', 'suitDoneTest', 'suitSheet', 'suitLocked']) assert.ok(t[k], k);
  assert.ok(t.suitLocked.includes('{pct}'));
  assert.ok(textJson.wallet?.suitLook || Object.values(textJson).some((v) => v && v.suitLook), '錢包明細的名字');
});

console.log(`diving: ${passed} 項通過`);
