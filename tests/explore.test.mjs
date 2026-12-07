// 用 Node 跑：node tests/explore.test.mjs
// 探險新關卡（2026-12-04 家長決定）：熟練舊關遞減、新關卡勇敢獎和首通開荒獎、每日探險任務、搶答賽要先探險才解鎖、
// 今日推薦留名額給新關卡、測驗塔分三塊。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { economyRules, computeWallet, exploreStatus, previewEarn } from '../engine/economy.js';
import { recommend, towerSections, masteryRules } from '../engine/mastery.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const raw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const rules = economyRules({ ...raw, coinsResetAt: '' });
const H = 3600000;
const D = 86400000;
const BEFORE = new Date(2026, 11, 2, 10).getTime(); // 12/2（新規則以前）
const DAY = new Date(2026, 11, 7, 10).getTime(); // 12/7（新規則以後）
let seq = 0;
const lv = (score, total, at, level = 'jie-6a-math-unit-01', extra = {}) => ({ id: 'x' + (++seq), at, level, island: 'math', score, total, kind: 'level', blanks: 0, ...extra });
const game = (score, at) => ({ id: 'g' + (++seq), at, level: 'game-math', island: 'math', score, total: Math.max(1, score), kind: 'game' });
const evOf = (hist, id) => computeWallet({ history: hist, rules }).events.find((e) => e.id === id);
/** 3 次全對 → 精通 */
const mastered = (level, at = BEFORE) => [lv(7, 7, at, level), lv(7, 7, at + H, level), lv(7, 7, at + 2 * H, level)];

test('config 讀得進來：12/5 開始、數字和家長決定一樣', () => {
  assert.equal(rules.exploreFrom, Date.parse('2026-12-05T00:00:00+08:00'));
  assert.deepEqual(rules.explore, { familiarFirstRate: 0.5, familiarFloor: 2, brave: 10, firstClear: 20, taskPerLevel: 20, taskDaily: 2, raceFreeGames: 2, focusSubjects: [] });
  const none = economyRules({});
  assert.equal(none.exploreFrom, Infinity);
});

test('新規則以前：熟練的關重做照舊（7 題 35 枚）', () => {
  const h = [...mastered('a', BEFORE - 2 * D)];
  const e = lv(7, 7, BEFORE, 'a');
  assert.equal(evOf([...h, e], e.id).coins, 35);
});

test('熟練、精通的關：當天第 1 次 5 折，第 2 次起每次 2 枚，隔天重新算', () => {
  const h = mastered('a');
  const e1 = lv(7, 7, DAY, 'a');
  const e2 = lv(7, 7, DAY + H, 'a');
  const e3 = lv(7, 7, DAY + 2 * H, 'a');
  const e4 = lv(7, 7, DAY + D, 'a');
  const all = [...h, e1, e2, e3, e4];
  const w = computeWallet({ history: all, rules });
  const c = (e) => w.events.find((x) => x.id === e.id);
  assert.equal(c(e1).coins, 17); // floor(35 × 0.5)
  assert.equal(c(e1).parts.familiar, 'first');
  assert.equal(c(e2).coins, 2);
  assert.equal(c(e2).parts.familiar, 'floor');
  assert.equal(c(e3).coins, 2);
  assert.equal(c(e4).coins, 17);
});

test('熟練的關錯 1 題：先照錯題打折再 5 折；第 2 次錯很多題也不會超過原本的', () => {
  const h = mastered('a');
  const e1 = lv(6, 7, DAY, 'a');
  const e2 = lv(0, 7, DAY + H, 'a', { blanks: 7, timeUp: true });
  const w = computeWallet({ history: [...h, e1, e2], rules });
  assert.equal(w.events.find((x) => x.id === e1.id).coins, Math.floor(Math.floor(35 * 0.9) * 0.5));
  assert.equal(w.events.find((x) => x.id === e2.id).coins, 1); // 時間到 1 枚 < 保底 2
});

test('該複習了（14 天沒寫）不打折，照樣有熟練度加碼，也算探險任務', () => {
  const h = mastered('a', DAY - 20 * D);
  const e = lv(7, 7, DAY, 'a');
  const ev = evOf([...h, e], e.id);
  assert.equal(ev.parts?.familiar, undefined);
  assert.equal(ev.coins, 35 + 10 + 10 + 20);
  assert.equal(ev.parts.task, 20);
});

test('新關卡第一次寫完（錯很多題、沒有空白）：2 + 勇敢獎 10 + 任務 20；之後全對：45 + 首通 20 + 不熟加碼 20', () => {
  const e1 = lv(2, 7, DAY, 'n1');
  const e2 = lv(7, 7, DAY + H, 'n1');
  const w = computeWallet({ history: [e1, e2], rules });
  const a = w.events.find((x) => x.id === e1.id);
  const b = w.events.find((x) => x.id === e2.id);
  assert.equal(a.coins, 2 + 10 + 20);
  assert.deepEqual(a.parts, { brave: 10, task: 20 });
  assert.equal(b.coins, 45 + 20 + 10 + 10); // 第一次寫完是「不熟」，照熟練度規則多給
  assert.deepEqual(b.parts, { clear: 20 });
});

test('新關卡第一次就全對：45 + 10 + 20 + 20 = 95（7 題）', () => {
  const e = lv(7, 7, DAY, 'n1');
  assert.equal(evOf([e], e.id).coins, 95);
});

test('有空白題不給勇敢獎、不算任務；下次寫完才給', () => {
  const e1 = lv(1, 7, DAY, 'n1', { blanks: 4 });
  const e2 = lv(3, 7, DAY + H, 'n1');
  const w = computeWallet({ history: [e1, e2], rules });
  assert.equal(w.events.find((x) => x.id === e1.id).parts, undefined);
  assert.deepEqual(w.events.find((x) => x.id === e2.id).parts, { brave: 10, task: 20 });
});

test('新規則以前寫過的關不是新關卡：沒有勇敢獎、首通開荒獎', () => {
  const old = lv(2, 7, BEFORE, 'o1');
  const e = lv(7, 7, DAY, 'o1');
  const ev = evOf([old, e], e.id);
  assert.equal(ev.parts?.brave, undefined);
  assert.equal(ev.parts?.clear, undefined);
});

test('探險任務一天最多 2 關，隔天再 2 關', () => {
  const es = ['n1', 'n2', 'n3'].map((id, i) => lv(7, 7, DAY + i * H, id));
  const e4 = lv(7, 7, DAY + D, 'n4');
  const w = computeWallet({ history: [...es, e4], rules });
  const t = (e) => w.events.find((x) => x.id === e.id).parts?.task || 0;
  assert.deepEqual(es.map(t), [20, 20, 0]);
  assert.equal(t(e4), 20);
  assert.equal(w.exploreDays[new Date(DAY).getFullYear() + '-12-07'].task, 2);
});

test('同一關同一天不能算兩次任務', () => {
  const h = [lv(2, 7, DAY - 3 * D, 'w1'), lv(2, 7, DAY - 2 * D, 'w1'), lv(2, 7, DAY - 2 * D + H, 'w1')]; // 不熟
  const e1 = lv(3, 7, DAY, 'w1');
  const e2 = lv(4, 7, DAY + H, 'w1');
  const w = computeWallet({ history: [...h, e1, e2], rules });
  assert.equal(w.events.find((x) => x.id === e1.id).parts.task, 20);
  assert.equal(w.events.find((x) => x.id === e2.id).parts?.task, undefined);
});

test('綜合練習不算探險、也不打熟練折扣', () => {
  const mix = 'jie-6a-math-mix-10';
  const h = mastered(mix);
  const e = lv(7, 7, DAY, mix);
  const ev = evOf([...h, e], e.id);
  assert.equal(ev.parts, undefined);
  assert.equal(ev.coins, 35);
});

test('搶答賽：前 2 場照給，第 3 場沒探險就 0 枚；寫完 1 關新關卡就解鎖', () => {
  const g1 = game(10, DAY);
  const g2 = game(10, DAY + 1000);
  const g3 = game(10, DAY + 2000);
  const n = lv(3, 7, DAY + 3000, 'n1');
  const g4 = game(10, DAY + 4000);
  const w = computeWallet({ history: [g1, g2, g3, n, g4], rules });
  const c = (e) => w.events.find((x) => x.id === e.id);
  assert.equal(c(g1).coins, 10);
  assert.equal(c(g2).coins, 10);
  assert.equal(c(g3).coins, 0);
  assert.equal(c(g3).parts.locked, true);
  assert.equal(c(g4).coins, 10);
  assert.equal(c(g4).parts, undefined);
});

test('搶答賽解鎖以後一天上限還是 50', () => {
  const n = lv(7, 7, DAY, 'n1');
  const gs = Array.from({ length: 7 }, (_, i) => game(10, DAY + (i + 1) * 1000));
  const w = computeWallet({ history: [n, ...gs], rules });
  assert.equal(gs.reduce((s, g) => s + w.events.find((x) => x.id === g.id).coins, 0), 50);
});

test('寫熟練的關不會解鎖搶答賽；練習中的關會', () => {
  const h = mastered('a');
  const m = lv(7, 7, DAY, 'a');
  const gs = [game(5, DAY + 1000), game(5, DAY + 2000), game(5, DAY + 3000)];
  const w = computeWallet({ history: [...h, m, ...gs], rules });
  assert.equal(w.events.find((x) => x.id === gs[2].id).coins, 0);
  const learn = [lv(6, 7, BEFORE, 'b'), lv(6, 7, BEFORE + H, 'b')]; // 8 成多 → 練習中
  const e = lv(6, 7, DAY, 'b');
  const w2 = computeWallet({ history: [...learn, e, ...gs], rules });
  assert.equal(w2.events.find((x) => x.id === gs[2].id).coins, 5);
});

test('新規則以前的搶答賽不受影響', () => {
  const gs = [game(5, BEFORE), game(5, BEFORE + 1000), game(5, BEFORE + 2000)];
  const w = computeWallet({ history: gs, rules });
  assert.equal(w.events.find((x) => x.id === gs[2].id).coins, 5);
});

test('previewEarn 也算得到探險獎勵（測驗塔「全對 +95」）', () => {
  const p = previewEarn({ history: [], rules, entry: { level: 'n9', island: 'math', score: 7, total: 7, kind: 'level', blanks: 0 }, now: DAY });
  assert.equal(p.coins, 95);
});

test('exploreStatus：還沒寫過的關、今天任務幾關、搶答賽解鎖了沒', () => {
  const h = [lv(7, 7, DAY, 'n1'), game(3, DAY + 1000)];
  const w = computeWallet({ history: h, rules });
  const st = exploreStatus({ history: h, levelIds: ['n1', 'n2', 'n3', 'x-mix-10'], wallet: w, rules, now: DAY + 2000 });
  assert.equal(st.on, true);
  assert.deepEqual(st.newIds, ['n2', 'n3']);
  assert.equal(st.written, 1);
  assert.equal(st.total, 3);
  assert.equal(st.task, 1);
  assert.equal(st.taskMax, 2);
  assert.equal(st.games, 1);
  assert.equal(st.unlocked, true);
  assert.equal(exploreStatus({ history: [], levelIds: [], rules, now: BEFORE }).on, false);
});

const M = masteryRules({});
const mk = (rank, avg = 0.5, stale = false) => ({ rank, avg, stale, n: rank === 'none' ? 0 : 3 });

test('今日推薦：至少留 1 個名額給新關卡，放最前面', () => {
  const items = [
    { id: 'w1', m: mk('weak', 0.3) }, { id: 'w2', m: mk('weak', 0.4) }, { id: 'w3', m: mk('weak', 0.5) },
    { id: 'l1', m: mk('learning', 0.8) }, { id: 'n1', m: mk('none', 0) }, { id: 'n2', m: mk('none', 0) },
  ];
  const r = recommend(items, M, { keepNew: 1 });
  assert.deepEqual(r.map((x) => x.id), ['n1', 'w1', 'w2']);
  assert.equal(r[0].isNew, true);
  assert.equal(r[1].bonus, true);
  // 沒有新關卡就照舊
  assert.deepEqual(recommend(items.filter((x) => x.m.rank !== 'none'), M, { keepNew: 1 }).map((x) => x.id), ['w1', 'w2', 'w3']);
  // 不給 keepNew 跟以前一樣
  assert.deepEqual(recommend(items, M).map((x) => x.id), ['w1', 'w2', 'w3']);
});

test('測驗塔分三塊：推薦、其他（新關卡 → 練習中 → 不熟 → 該複習了）、收起來的熟練精通', () => {
  const items = [
    { id: 'g1', m: mk('good') }, { id: 'n1', m: mk('none') }, { id: 'ms', m: mk('good', 1, true) },
    { id: 'w1', m: mk('weak') }, { id: 'l1', m: mk('learning') }, { id: 'm1', m: mk('master') },
    { id: 'n2', m: mk('none') }, { id: 'x', m: mk('none'), ready: false },
  ];
  const s = towerSections(items, [{ id: 'w1' }, 'n2']);
  assert.deepEqual(s.rec.map((x) => x.id), ['w1', 'n2']);
  assert.deepEqual(s.others.map((x) => x.id), ['n1', 'l1', 'ms', 'x']);
  assert.deepEqual(s.folded.map((x) => x.id), ['g1', 'm1']);
});

console.log(process.exitCode ? passed + ' 項通過，有失敗' : 'explore: ' + passed + ' 項通過');
