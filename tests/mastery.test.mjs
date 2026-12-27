// 用 Node 跑：node tests/mastery.test.mjs
// 檢查重做同一關的新規則（每次照每題給、第一次交卷只給一次、限時 9 折／8 折、一天 5 次）和熟練度（5 級、14 天降級、不熟多給錢、推薦、升級）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { economyRules, computeWallet, repeatInfo, previewEarn, isMixId } from '../engine/economy.js';
import { masteryRules, masteryOf, recommend, sortTowerLevels, masteryUps, masterGoal, restKind, alreadyPerfect, needsBonus, MASTERY_DEFAULTS, rankIndex, subjectProgress } from '../engine/mastery.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const raw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const rules = economyRules({ ...raw, coinsResetAt: '', exploreRulesFrom: '' }); // 探險新關卡另外在 explore.test.mjs 測
const DAY = 86400000;
const NEW = Date.parse('2026-12-01T10:00:00+08:00'); // 新規則以後
const OLD = Date.parse('2026-11-29T10:00:00+08:00'); // 新規則以前
let seq = 0;
const lv = (score, at, { total = 7, level = 'jie-6a-math-unit-01', timeUp = false, blanks = 0, used, limit } = {}) => ({ id: 'e' + (++seq), at, level, island: 'math', score, total, kind: 'level', timeUp, blanks, ...(used !== undefined ? { used } : {}), ...(limit !== undefined ? { limit } : {}) });
const coinsOf = (history) => computeWallet({ history, rules }).coins - rules.firstLoginGift;
const evs = (history) => computeWallet({ history, rules }).events.map((x) => x.coins);

test('config：新規則時間、一天 5 次、9 折、第 50 次起 8 折、熟練度數字', () => {
  assert.equal(rules.repeatFrom, Date.parse('2026-12-01T00:00:00+08:00'));
  assert.deepEqual(rules.repeat, { dailyMax: 5, restAfter: 2, rate: 0.9, lateRate: 0.8, lateFrom: 50 });
  assert.equal(rules.mastery.recent, 3);
  assert.equal(rules.mastery.bonus, 10);
  assert.equal(rules.mastery.perfectBonus, 10);
  assert.equal(rules.mastery.staleDays, 14);
  assert.equal(economyRules({}).repeatFrom, Infinity); // 沒寫就照舊規則
});

test('新規則：第一次全對 45，之後每次全對 35（不是 5）', () => {
  assert.deepEqual(evs([lv(7, NEW), lv(7, NEW + 1000), lv(7, NEW + DAY)]), [45, 35, 35]);
});

test('新規則：錯題照原本打折（錯 1 題 9 折、錯 2 題 5 折、錯 3 題以上寫完 2 枚）', () => {
  assert.deepEqual(evs([lv(7, NEW), lv(6, NEW + 1), lv(5, NEW + 2), lv(3, NEW + 3)]), [45, 31, 17, 2]);
});

test('第一次交卷的 +10 只給一次；錯太多題只拿 2 枚時，+10 留到下次', () => {
  assert.deepEqual(evs([lv(6, NEW), lv(7, NEW + 1)]), [40, 35]); // 第一次 45 × 0.9 = 40
  assert.deepEqual(evs([lv(2, NEW, { level: 'b' }), lv(7, NEW + 1, { level: 'b' })]), [2, 65]); // 45 ＋ 不熟的 20
});

test('舊紀錄照舊算，錢不會突然變多；新規則以後才每次給', () => {
  // 11/29 第一次全對 45、同一天再全對 0、隔天 5；12/01 起每次 35
  assert.deepEqual(evs([lv(7, OLD), lv(7, OLD + 1000), lv(7, OLD + DAY), lv(7, NEW), lv(7, NEW + 1000)]), [45, 0, 5, 35, 35]);
  // 舊規則已拿過第一次交卷的錢：新規則不再給 +10
  assert.deepEqual(evs([lv(6, OLD, { level: 'c' }), lv(6, NEW, { level: 'c' })]), [40, 31]);
});

test('一天最多 5 次：第 6 次以後不給歐巴幣（寶石照舊）', () => {
  const h = [0, 1, 2, 3, 4, 5, 6].map((i) => lv(7, NEW + i * 60000));
  assert.deepEqual(evs(h), [45, 35, 35, 35, 35, 0, 0]);
  const tomorrow = Date.parse('2026-12-02T08:00:00+08:00');
  assert.equal(evs([...h, lv(7, tomorrow)]).at(-1), 35); // 隔天又可以
});

test('綜合練習同規則（照代號算）', () => {
  const id = 'jie-6a-math-mix-10';
  assert.ok(isMixId(id) && !isMixId('jie-6a-math-unit-01'));
  const h = [0, 1, 2, 3, 4, 5].map((i) => lv(10, NEW + i, { total: 10, level: id }));
  assert.deepEqual(evs(h), [60, 50, 50, 50, 50, 0]);
});

test('repeatInfo：第幾次、9 折、第 50 次起 8 折、今天幾次、擋第 6 次', () => {
  const at = NEW + 3600000;
  let i = repeatInfo({ history: [], levelId: 'x', rules, now: at });
  assert.deepEqual([i.nth, i.rate, i.blocked], [1, 1, false]);
  i = repeatInfo({ history: [lv(5, NEW, { level: 'x' })], levelId: 'x', rules, now: at });
  assert.deepEqual([i.nth, i.rate], [2, 1]); // 還沒全對過不打折
  i = repeatInfo({ history: [lv(7, NEW, { level: 'x' }), lv(5, NEW + 1, { level: 'x' })], levelId: 'x', rules, now: at });
  assert.deepEqual([i.nth, i.rate, i.today], [3, 0.9, 2]);
  const many = Array.from({ length: 49 }, (_, k) => lv(7, OLD - k * DAY, { level: 'x' }));
  assert.equal(repeatInfo({ history: many, levelId: 'x', rules, now: at }).rate, 0.8); // 第 50 次
  assert.equal(repeatInfo({ history: many.slice(1), levelId: 'x', rules, now: at }).rate, 0.9); // 第 49 次
  const five = [0, 1, 2, 3, 4].map((k) => lv(7, NEW + k, { level: 'x' }));
  assert.equal(repeatInfo({ history: five, levelId: 'x', rules, now: at }).blocked, true);
  assert.equal(repeatInfo({ history: five.slice(1), levelId: 'x', rules, now: at }).blocked, false);
  assert.equal(repeatInfo({ history: five, levelId: 'x', rules, now: at + DAY }).blocked, false); // 隔天
  // 錯題重練不算次數
  assert.equal(repeatInfo({ history: [{ ...lv(7, NEW, { level: 'x' }), kind: 'retry' }], levelId: 'x', rules, now: at }).nth, 1);
});

test('限時：7 分鐘 9 折 = 6 分 18 秒、8 折 = 5 分 36 秒', () => {
  assert.equal(Math.round(7 * 60 * 0.9), 378);
  assert.equal(Math.round(7 * 60 * 0.8), 336);
});

const M = masteryRules(raw.mastery);
const T = NEW;
const at = (k) => T + k * 60000;
test('熟練度：還沒練、不熟、練習中、熟練、精通', () => {
  assert.equal(masteryOf([], { now: T, rules: M }).rank, 'none');
  assert.equal(masteryOf([lv(4, at(0))], { now: at(9), rules: M }).rank, 'weak');
  assert.equal(masteryOf([lv(5, at(0)), lv(6, at(1))], { now: at(9), rules: M }).rank, 'learning'); // 11/14 = 0.79
  assert.equal(masteryOf([lv(7, at(0))], { now: at(9), rules: M }).rank, 'good');
  assert.equal(masteryOf([lv(7, at(0), { used: 100, limit: 420 }), lv(7, at(1), { used: 100, limit: 378 }), lv(7, at(2), { used: 200, limit: 378 })], { now: at(9), rules: M }).rank, 'master');
  // 只看最近 3 次
  assert.equal(masteryOf([lv(1, at(0)), lv(7, at(1)), lv(7, at(2)), lv(7, at(3))], { now: at(9), rules: M }).rank !== 'weak', true);
});

test('精通要時間不到 7 成；常常時間到算不熟', () => {
  assert.equal(masteryOf([lv(7, at(0), { used: 300, limit: 378 }), lv(7, at(1), { used: 100, limit: 378 }), lv(7, at(2), { used: 100, limit: 378 })], { now: at(9), rules: M }).rank, 'good');
  // 沒記 limit：照 limitOf 算
  const limitOf = () => 378;
  assert.equal(masteryOf([lv(7, at(0), { used: 200 }), lv(7, at(1), { used: 200 }), lv(7, at(2), { used: 200 })], { now: at(9), rules: M, limitOf }).rank, 'master');
  assert.equal(masteryOf([lv(7, at(0), { used: 300 }), lv(7, at(1), { used: 200 }), lv(7, at(2), { used: 200 })], { now: at(9), rules: M, limitOf }).rank, 'good');
  // 沒記用時：看有沒有時間到
  assert.equal(masteryOf([lv(7, at(0)), lv(7, at(1)), lv(7, at(2))], { now: at(9), rules: M }).rank, 'master');
  assert.equal(masteryOf([lv(6, at(0), { timeUp: true }), lv(7, at(1)), lv(6, at(2), { timeUp: true })], { now: at(9), rules: M }).rank, 'weak');
});

test('熟練、精通 14 天沒寫降一級（該複習了）', () => {
  const g = [lv(7, at(0))];
  let m = masteryOf(g, { now: at(0) + 13 * DAY, rules: M });
  assert.deepEqual([m.rank, m.stale], ['good', false]);
  m = masteryOf(g, { now: at(0) + 14 * DAY, rules: M });
  assert.deepEqual([m.rank, m.base, m.stale], ['learning', 'good', true]);
  const ms = [lv(7, at(0)), lv(7, at(1)), lv(7, at(2))];
  m = masteryOf(ms, { now: at(2) + 20 * DAY, rules: M });
  assert.deepEqual([m.rank, m.stale], ['good', true]);
  assert.equal(needsBonus(m), true);
  assert.equal(masteryOf([lv(5, at(0))], { now: at(0) + 30 * DAY, rules: M }).stale, false); // 練習中不降
});

test('不熟的關多給：+10，全對再 +10，每關每天一次；升到練習中以後不加', () => {
  // 第一次 4/7 (2 枚，+10 留著)；第二次（不熟）全對：45 + 20
  assert.deepEqual(evs([lv(4, at(0), { level: 'w' }), lv(7, at(1), { level: 'w' })]), [2, 65]);
  // 同一天第二次又不熟：不再加；第一次沒全對拿 +10、同一天全對補 +10
  assert.deepEqual(evs([lv(3, at(0), { level: 'v' }), lv(3, at(1), { level: 'v' }), lv(3, at(2), { level: 'v' })]), [2, 12, 2]);
  // 隔天還是不熟：又可以拿
  assert.deepEqual(evs([lv(3, at(0), { level: 'u' }), lv(3, at(1), { level: 'u' }), lv(3, at(1) + DAY, { level: 'u' })]), [2, 12, 12]);
  // 該複習了（熟練 14 天沒寫）也多給
  assert.deepEqual(evs([lv(7, at(0), { level: 's' }), lv(7, at(0) + 15 * DAY, { level: 's' })]), [45, 55]);
  // 綜合練習沒有熟練度，不多給
  assert.deepEqual(evs([lv(3, at(0), { level: 'jie-mix-4', total: 4 }), lv(3, at(1), { level: 'jie-mix-4', total: 4 })]), [27, 18]);
  // 舊規則的作答不多給
  assert.deepEqual(evs([lv(3, OLD, { level: 't' }), lv(3, OLD + 1, { level: 't' })]), [2, 0]);
});

test('previewEarn 算得出重做的錢和不熟的獎勵', () => {
  const h = [lv(7, at(0), { level: 'p' })];
  assert.equal(previewEarn({ history: h, rules, entry: { level: 'p', island: 'math', score: 7, total: 7, kind: 'level', blanks: 0 }, now: at(5) }).coins, 35);
  const w = [lv(3, at(0), { level: 'q' })];
  assert.equal(previewEarn({ history: w, rules, entry: { level: 'q', island: 'math', score: 7, total: 7, kind: 'level', blanks: 0 }, now: at(5) }).coins, 65);
});

test('推薦：不熟／該複習了先（平均低的先），再練習中，再還沒練；熟練、精通不推薦', () => {
  const mk = (rank, avg, stale = false) => ({ rank, avg, stale });
  const items = [
    { id: 'a', m: mk('good', 1) }, { id: 'b', m: mk('weak', 0.5) }, { id: 'c', m: mk('none', 0) },
    { id: 'd', m: mk('learning', 0.8) }, { id: 'e', m: mk('weak', 0.3) }, { id: 'f', m: mk('learning', 1, true) },
  ];
  assert.deepEqual(recommend(items, M), [{ id: 'e', bonus: true }, { id: 'b', bonus: true }, { id: 'f', bonus: true }]);
  assert.deepEqual(recommend(items.filter((x) => !['b', 'e', 'f'].includes(x.id)), M), [{ id: 'd', bonus: false }, { id: 'c', bonus: false }]);
  assert.deepEqual(recommend([{ id: 'a', m: mk('master', 1) }], M), []);
});

test('升級的時刻：第一次寫不算、同一關同一等級只記一次、上線以前的不算', () => {
  const list = [lv(4, at(0)), lv(7, at(1)), lv(7, at(2)), lv(7, at(3)), lv(3, at(4)), lv(7, at(5)), lv(7, at(6)), lv(7, at(7))];
  const ups = masteryUps([{ id: 'x', name: '質數', list }], { rules: M });
  // 4 → (4,7)=0.79 練習中 → (4,7,7)=0.86 練習中 → 7,7,7 精通（沒記用時）→ 7,7,3 = 0.81 練習中 → 7,3,7 → 3,7,7 → 7,7,7 精通（已記過）
  assert.deepEqual(ups.map((u) => u.rank), ['learning', 'master']);
  assert.equal(ups[0].id, 'mastery-x-learning');
  assert.deepEqual(masteryUps([{ id: 'x', name: '質數', list }], { rules: M, from: at(2) }).map((u) => u.rank), ['master']);
  assert.ok(rankIndex('master') > rankIndex('good') && rankIndex('none') === 0);
  assert.equal(MASTERY_DEFAULTS.recent, 3);
});

test('測驗塔關卡排序：今天推薦 → 練習中 → 還沒做 → 不熟 → 熟練 → 精通（同級照原順序）', () => {
  const mk = (id, rank, stale = false, ready = true) => ({ id, m: { rank, stale }, ready });
  const items = [
    mk('m1', 'master'),
    mk('g1', 'good'),
    mk('w1', 'weak'),
    mk('n1', 'none'),
    mk('l1', 'learning'),
    mk('w-rec2', 'weak'),
    mk('stale-rec1', 'learning', true),
    mk('draft', 'none', false, false),
    mk('l2', 'learning'),
    mk('n2', 'none'),
    mk('w2', 'weak'),
    mk('g2', 'good'),
    mk('m2', 'master'),
  ];
  // 假設今天推薦是 [stale-rec1, w-rec2]（照 recommend 順序）
  const rec = [{ id: 'stale-rec1', bonus: true }, { id: 'w-rec2', bonus: true }];
  const sorted = sortTowerLevels(items, rec);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['stale-rec1', 'w-rec2', 'l1', 'l2', 'n1', 'n2', 'w1', 'w2', 'g1', 'g2', 'm1', 'm2', 'draft'],
  );
  // 不更動原陣列
  assert.equal(items[0].id, 'm1');
});

test('想升到精通要多快：照這次的限時算，照著寫就真的會精通', () => {
  const t0 = Date.parse('2026-12-24T10:00:00+08:00');
  const e = (i, score, used, limit = 420) => ({ at: t0 + i * 60000, score, total: 8, used, limit });
  const opt = (limit) => ({ now: t0 + 9e6, rules: M, limit });
  for (const [min, sec] of [[6, 252], [7, 294], [8, 336], [9, 378], [10, 420], [12, 504]]) assert.deepEqual(masterGoal([], opt(min * 60)), { sec, left: 3 });
  assert.equal(masterGoal([], opt(378)).sec, 265, '9 折的限時照 9 折算');
  assert.equal(masterGoal([e(1, 8, 100)], opt(378)).left, 2);
  assert.equal(masterGoal([e(1, 8, 100), e(2, 8, 100)], opt(378)).left, 1);
  assert.equal(masterGoal([e(1, 8, 100), e(2, 7, 100)], opt(420)).left, 3, '沒全對重新算');
  assert.equal(masterGoal([e(1, 8, 100), e(2, 8, 400)], opt(420)).left, 3, '太慢重新算');
  assert.equal(masterGoal([e(1, 8, 100), e(2, 8, 100), e(3, 8, 100)], opt(420)), null, '已經精通');
  for (const limit of [360, 420, 378, 340, 480, 432]) {
    const list = [];
    for (let i = 1; i <= 3; i++) { const g = masterGoal(list, opt(limit)); assert.equal(g.left, 4 - i); list.push(e(i, 8, g.sec - 1, limit)); }
    assert.equal(masteryOf(list, { now: t0 + 9e6, rules: M }).rank, 'master', '限時 ' + limit);
    list[2] = e(3, 8, masterGoal([], opt(limit)).sec, limit);
    if (Number.isInteger(limit * 0.7)) assert.equal(masteryOf(list, { now: t0 + 9e6, rules: M }).rank, 'good');
  }
});

test('各科學習進度（2026-12-10 每日登入視窗）', () => {
  const subs = [{ code: 'math', subject: '數學' }, { code: 'english', subject: '英語' }, { code: 'chinese', subject: '國語' }];
  const items = [
    { subject: '數學', rank: 'master' }, { subject: '數學', rank: 'good' }, { subject: '數學', rank: 'weak' }, { subject: '數學', rank: 'none' },
    { subject: '英語', rank: 'learning' }, { subject: '英語', rank: 'xx' },
  ];
  const p = subjectProgress(subs, items);
  assert.equal(p.rows.length, 2, '沒有關卡的國語不列');
  assert.deepEqual(p.rows[0], { code: 'math', subject: '數學', counts: { master: 1, good: 1, learning: 0, weak: 1, none: 1 }, total: 4, good: 2 });
  assert.equal(p.rows[1].counts.none, 1, '看不懂的等級算還沒寫');
  assert.equal(p.total, 6);
  assert.equal(p.good, 2);
  assert.deepEqual(subjectProgress(null, null), { rows: [], total: 0, good: 0 });
});

test('今天寫 2 次還沒熟練：建議先看學習卡、明天再寫（2026-12-25）', () => {
  const after = rules.repeat.restAfter;
  assert.equal(restKind({ today: 1, after, rank: 'weak' }), '', '第 1 次不提醒');
  assert.equal(restKind({ today: 2, after, rank: 'weak' }), 'cards');
  assert.equal(restKind({ today: 4, after, rank: 'learning' }), 'cards', '第 3、4 次也提醒');
  assert.equal(restKind({ today: 2, after, rank: 'learning', perfect: true }), 'perfect', '這次全對但平均還不到熟練');
  assert.equal(restKind({ today: 2, after, rank: 'good', perfect: true }), '', '熟練了不提醒');
  assert.equal(restKind({ today: 3, after, rank: 'master', perfect: true }), '');
  assert.equal(restKind({ today: 5, after: 0, rank: 'weak' }), '', '0 = 不提醒');
  assert.equal(restKind(), '');
  assert.equal(economyRules({}).repeat.restAfter, 0, '沒寫就不提醒');
  const T = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8')).repeat.rest;
  for (const k of ['title', 'body', 'noCards', 'go', 'perfectTitle', 'perfectBody', 'allKnown']) assert.ok(T[k], '文字 ' + k);
  assert.ok(T.title.includes('{n}'));
});

test('已經全對的關又要寫：提醒去補不熟的（2026-12-26）', () => {
  const day = 1000;
  const e = (at, score) => ({ at, score, total: 8 });
  assert.equal(alreadyPerfect({ list: [e(1, 8)], m: { rank: 'good' }, dayStart: day }), true, '熟練而且最後一次全對');
  assert.equal(alreadyPerfect({ list: [e(1, 8), e(2, 7)], m: { rank: 'good' }, dayStart: day }), false, '最後一次有錯：讓她寫');
  assert.equal(alreadyPerfect({ list: [e(1, 4), e(2, 8)], m: { rank: 'learning' }, dayStart: day }), false, '還不到熟練，隔天可以再寫');
  assert.equal(alreadyPerfect({ list: [e(1, 4), e(day, 8)], m: { rank: 'learning' }, dayStart: day }), true, '今天才剛全對');
  assert.equal(alreadyPerfect({ list: [e(1, 8)], m: { rank: 'learning', stale: true }, dayStart: day }), false, '該複習了不提醒');
  assert.equal(alreadyPerfect(), false);
  const T = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8')).repeat.already;
  for (const k of ['title', 'body', 'bodyNew', 'ok', 'okNew', 'cancel']) assert.ok(T[k], '文字 ' + k);
});

console.log(passed + ' 項通過' + (process.exitCode ? '，有失敗' : ''));
