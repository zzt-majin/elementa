// 用 Node 跑：node tests/economy.test.mjs
// 檢查歐巴幣和寶石的帳本：每條規則、每天上限、錯題重練不給、合併本機和雲端紀錄不重複、扣掉花費。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { economyRules, computeWallet, walletStatement, canAfford, createLedger, cleanEntry, localDay, DEFAULTS, previewEarn, isMockId, mixBands, manyWrongCoins, repeatInfo, raceLowAccuracy, raceWeakRight } from '../engine/economy.js';
import { memoryStorage } from '../engine/progress.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const raw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const live = economyRules(raw); // 網站真的在用的規則（有歸零時間）
const rules = economyRules({ ...raw, coinsResetAt: '' }); // 下面大部分測試不歸零，才看得出每條規則
const DAY = 86400000;
const T0 = new Date(2026, 10, 25, 10, 0, 0).getTime(); // 這台裝置時區的 11/25 早上十點
let seq = 0;
const lv = (score, total, at = T0, level = 'jie-6a-math-unit-01', kind = 'level') => ({ id: 'e' + (++seq), at, level, island: 'math', score, total, kind });
const game = (score, at = T0, island = 'math') => ({ id: 'g' + (++seq), at, level: 'game-' + island, island, score, total: Math.max(1, score), kind: 'game' });
const wallet = (history, spends) => computeWallet({ history, spends, rules });

test('config/economy.json 讀得進來，數字和設計決定一樣', () => {
  assert.equal(rules.firstLoginGift, 50);
  assert.equal(rules.levelFirstSubmit, 10);
  assert.equal(rules.gemPerCorrect, 1);
  assert.equal(rules.gemFirstPerfectBonus, 5);
  assert.equal(rules.gemGameEvery, 5);
  assert.equal(rules.gemDailyCapPerIsland, 30);
  assert.deepEqual(rules.build.bridge, { coins: 120, step: 120, gems: {} }); // 第 n 座 = 120 × n（2026-11-27 家長改）
  assert.deepEqual(rules.build.road, { coins: 800, step: 0, gems: { math: 200 } }); // 2026-11-27 家長改成 800＋200
  assert.equal(rules.gems.math.name, '鑽石');
  assert.equal(Object.keys(rules.gems).length, 5);
  assert.ok(!('_說明' in rules.build));
});

test('數字亂填就用預設', () => {
  const r = economyRules({ earn: { firstLoginGift: -3, levelFirstSubmit: 'abc' }, gemEarn: { perCorrect: 9999 } });
  assert.equal(r.firstLoginGift, DEFAULTS.firstLoginGift);
  assert.equal(r.levelFirstSubmit, DEFAULTS.levelFirstSubmit);
  assert.equal(r.gemPerCorrect, DEFAULTS.gemPerCorrect);
});

test('什麼都沒做：只有見面禮 50', () => {
  const w = wallet([]);
  assert.equal(w.coins, 50);
  assert.deepEqual(w.gems, {});
});

test('第一次交卷錯 2 題：完整 45 的 5 折 = 22（無條件捨去），答對幾題給幾顆鑽石', () => {
  const w = wallet([lv(5, 7)]);
  assert.equal(w.coins, 50 + 22);
  assert.equal(w.gems.math, 5);
});

test('第一次全對：+10 +每題 5，鑽石 = 答對題數 + 5', () => {
  const w = wallet([lv(7, 7)]);
  assert.equal(w.coins, 50 + 10 + 35);
  assert.equal(w.gems.math, 7 + 5);
});

test('先 5 題再全對：補發差額，總共還是 45，鑽石只補多答對的', () => {
  const w = wallet([lv(5, 7), lv(7, 7, T0 + 60000)]);
  assert.equal(w.coins, 50 + 10 + 35);
  assert.equal(w.gems.math, 7 + 5);
});

test('同一天一直寫同一關，鑽石不會變多', () => {
  const w = wallet([lv(7, 7), lv(7, 7, T0 + 1000), lv(6, 7, T0 + 2000), lv(7, 7, T0 + 3000)]);
  assert.equal(w.gems.math, 12);
  assert.equal(w.coins, 95); // 第一次全對當天再全對不另外給
});

test('隔天再全對：+5 歐巴幣（每天一次），鑽石重新算當天最好', () => {
  const w = wallet([lv(7, 7), lv(7, 7, T0 + DAY), lv(7, 7, T0 + DAY + 1000)]);
  assert.equal(w.coins, 95 + 5);
  assert.equal(w.gems.math, 12 + 7);
});

test('錯題重練不給資源', () => {
  const w = wallet([lv(5, 7), lv(2, 2, T0 + 1000, 'jie-6a-math-unit-01', 'retry')]);
  assert.equal(w.coins, 72);
  assert.equal(w.gems.math, 5);
});

test('每科每天最多 30 顆鑽石，隔天重新算', () => {
  const h = [];
  for (let i = 1; i <= 6; i++) h.push(lv(7, 7, T0 + i * 1000, 'jie-6a-math-unit-0' + i)); // 每關 12 顆
  const w = wallet(h);
  assert.equal(w.gems.math, 30);
  const w2 = wallet([...h, lv(7, 7, T0 + DAY, 'jie-6a-math-unit-07')]);
  assert.equal(w2.gems.math, 42);
  assert.equal(w2.coins, 50 + 7 * 45); // 歐巴幣沒有每日上限（搶答賽除外）
});

test('搶答賽：每題 +1，第一場不算刷新，之後刷新 +15；每 5 題一顆鑽石', () => {
  const w = wallet([game(8), game(10, T0 + 1000), game(9, T0 + 2000)]);
  assert.equal(w.coins, 50 + 8 + (10 + 15) + 9);
  assert.equal(w.gems.math, 1 + 2 + 1);
});

test('搶答賽一天最多 50 歐巴幣，隔天重新算', () => {
  const h = [game(20), game(25, T0 + 1000), game(25, T0 + 2000)]; // 20 + 40 + 25 = 85 → 50
  assert.equal(wallet(h).coins, 50 + 50);
  assert.equal(wallet([...h, game(10, T0 + DAY)]).coins, 50 + 50 + 10);
});

test('不知道哪一科的紀錄：照給歐巴幣，不給寶石', () => {
  const w = wallet([{ id: 'x1', at: T0, level: 'old-level', score: 3, total: 3, kind: 'level' }]);
  assert.equal(w.coins, 50 + 10 + 15);
  assert.deepEqual(w.gems, {});
});

test('islandOf 可以幫沒有 island 的紀錄找科目', () => {
  const w = computeWallet({ history: [{ id: 'x1', at: T0, level: 'jie-6a-math-unit-01', score: 3, total: 7, kind: 'level' }], rules, islandOf: (e) => (e.level.includes('-math-') ? 'math' : '') });
  assert.equal(w.gems.math, 3);
});

test('順序亂掉也照時間算', () => {
  const a = wallet([lv(5, 7, T0), lv(7, 7, T0 + 1000)]);
  const b = wallet([lv(7, 7, T0 + 1000), lv(5, 7, T0)].map((x, i) => ({ ...x, id: 'z' + i })));
  assert.equal(a.coins, b.coins);
});

test('每一筆賺了多少（交卷畫面用）', () => {
  const e = lv(7, 7);
  const w = wallet([e]);
  assert.deepEqual(w.events.find((x) => x.id === e.id), { id: e.id, coins: 45, gems: { math: 12 } });
});

test('扣掉蓋橋和公路的花費；夠不夠付', () => {
  const h = [];
  for (let i = 1; i <= 5; i++) h.push(lv(7, 7, T0 + i * DAY, 'jie-6a-math-unit-0' + i));
  const w = wallet(h, [{ id: 's1', at: T0 + 9 * DAY, coins: 120 }]);
  assert.equal(w.coins, 50 + 5 * 45 - 120);
  assert.equal(w.gems.math, 60);
  assert.equal(canAfford(w, rules.build.bridge).ok, true);
  assert.deepEqual(canAfford(w, rules.build.road), { ok: false, short: { coins: 645, gems: { math: 140 } } }); // 公路 800＋200 比較貴
  const poor = wallet([lv(5, 7)]);
  assert.deepEqual(canAfford(poor, rules.build.road), { ok: false, short: { coins: 728, gems: { math: 195 } } });
});

test('打折：全對 45、錯 1 題 9 折 40、錯 2 題 5 折 22、錯 3 題以上 0', () => {
  assert.equal(wallet([lv(7, 7)]).coins - 50, 45);
  assert.equal(wallet([lv(6, 7)]).coins - 50, 40); // 45 × 0.9 = 40.5 → 40
  assert.equal(wallet([lv(5, 7)]).coins - 50, 22); // 45 × 0.5 = 22.5 → 22
  assert.equal(wallet([lv(4, 7)]).coins - 50, 0);
  assert.equal(wallet([lv(0, 7)]).coins - 50, 0);
  assert.equal(wallet([lv(9, 10, T0, 'x-10')]).coins - 50, 54); // 10 題：完整 60，9 折 54
  assert.equal(wallet([lv(1, 2, T0, 'x-2')]).coins - 50, 18); // 2 題：完整 20，錯 1 題 18
});

test('寫得更好補差額：0 → 22 → 40 → 45，寫差了不扣', () => {
  const a = lv(3, 7, T0); const b = lv(5, 7, T0 + 1000); const c = lv(6, 7, T0 + 2000); const d = lv(4, 7, T0 + 3000); const e = lv(7, 7, T0 + 4000);
  const w = wallet([a, b, c, d, e]);
  const got = (x) => w.events.find((v) => v.id === x.id).coins;
  assert.deepEqual([got(a), got(b), got(c), got(d), got(e)], [0, 22, 18, 0, 5]);
  assert.equal(w.coins, 50 + 45);
});

test('已全對的關卡隔天再寫：5 枚也照錯幾題打折（錯 1 題 4、錯 2 題 2），當天寫更好補差額', () => {
  const base = [lv(7, 7)];
  assert.equal(wallet([...base, lv(6, 7, T0 + DAY)]).coins, 95 + 4);
  assert.equal(wallet([...base, lv(5, 7, T0 + DAY)]).coins, 95 + 2);
  assert.equal(wallet([...base, lv(4, 7, T0 + DAY)]).coins, 95);
  assert.equal(wallet([...base, lv(5, 7, T0 + DAY), lv(7, 7, T0 + DAY + 1000)]).coins, 95 + 5);
  assert.equal(wallet([...base, lv(7, 7, T0 + DAY), lv(7, 7, T0 + DAY + 1000)]).coins, 95 + 5);
});

test('網站設定：歐巴幣在 2026-11-27 18:00（台灣時間）歸零，錯幾題拿幾成 = [1, 0.9, 0.5]', () => {
  assert.equal(live.coinsResetAt, Date.parse('2026-11-27T10:00:00Z'));
  assert.deepEqual(live.wrongRates, [1, 0.9, 0.5]);
});

test('歸零：以前的作答不算歐巴幣、不給見面禮，寶石照算', () => {
  const R = live.coinsResetAt;
  const old = [lv(7, 7, R - DAY), game(20, R - DAY + 1000)];
  const w = computeWallet({ history: old, rules: live });
  assert.equal(w.coins, 0);
  assert.equal(w.gems.math, 12 + 4);
  assert.equal(computeWallet({ history: [], rules: live }).coins, 0);
});

test('歸零後：以前寫過的關卡可以重新拿第一次的獎勵；搶答賽紀錄照真正的最高分比', () => {
  const R = live.coinsResetAt;
  const h = [lv(7, 7, R - DAY), game(20, R - DAY + 1000), lv(6, 7, R + 1000), game(10, R + 2000), game(12, R + 3000), game(21, R + DAY)];
  const w = computeWallet({ history: h, rules: live });
  assert.equal(w.coins, 40 + 10 + 12 + (21 + 15)); // 12 沒超過以前的 20，不算打破；21 才算
  // 寶石照常：以前全對過，第一次全對的 +5 不再給
  assert.equal(w.gems.math, 12 + 4 + 6 + 2 + 2 + 4);
});

test('歸零時間寫錯或空白：不歸零', () => {
  assert.equal(economyRules({ coinsResetAt: 'abc' }).coinsResetAt, 0);
  assert.equal(economyRules({}).coinsResetAt, 0);
  assert.deepEqual(economyRules({ earn: { wrongRates: [1, 2] } }).wrongRates, [1, 0.9, 0.5]);
  assert.equal(computeWallet({ history: [], rules: economyRules({}) }).coins, 50);
});

test('previewEarn：畫面上「現在交會拿多少」', () => {
  const at = T0 + 5000;
  const p = (h, score, total = 7) => previewEarn({ history: h, rules, entry: { level: 'jie-6a-math-unit-01', island: 'math', score, total, kind: 'level' }, now: at }).coins;
  assert.deepEqual([p([], 7), p([], 6), p([], 5), p([], 4)], [45, 40, 22, 0]);
  assert.deepEqual([p([lv(5, 7)], 7), p([lv(5, 7)], 6), p([lv(5, 7)], 5)], [23, 18, 0]); // 已經拿過 22
  assert.deepEqual([p([lv(7, 7, T0 - DAY)], 7), p([lv(7, 7, T0 - DAY)], 6), p([lv(7, 7, T0 - DAY)], 5)], [5, 4, 2]);
  assert.deepEqual([p([lv(7, 7, T0 - DAY), lv(7, 7, T0)], 7)], [0]); // 今天已拿過
  // 搶答賽今天還能拿多少：用很大的分數試
  const left = (h) => previewEarn({ history: h, rules, entry: { level: 'game-math', island: 'math', score: 1000, total: 1, kind: 'game' }, now: at }).coins;
  assert.equal(left([]), 50);
  assert.equal(left([game(20)]), 30);
  assert.equal(left([game(20), game(25, T0 + 1000)]), 0);
  assert.equal(left([game(20, T0 - DAY)]), 50);
});

test('不合格的紀錄被丟掉', () => {
  assert.equal(cleanEntry({ id: 'a', at: T0, level: 'x', score: 8, total: 7, kind: 'level' }), null);
  assert.equal(cleanEntry({ id: 'a', at: T0, level: 'x', score: 1, total: 0, kind: 'level' }), null);
  assert.equal(cleanEntry({ id: 'a', at: 'abc', level: 'x', score: 1, total: 2, kind: 'level' }), null);
  assert.equal(cleanEntry({ id: 'a', at: T0, level: 'x', score: 1, total: 2, kind: 'hack' }), null);
  assert.equal(wallet([{ id: 'a', at: T0, level: 'x', score: 99, total: 7, kind: 'level' }]).coins, 50);
});

test('紀錄本：本機和雲端同一筆只算一次，姐妹分開', () => {
  const ledger = createLedger(memoryStorage());
  const e = lv(7, 7);
  assert.equal(ledger.add('姐姐', e), true);
  assert.equal(ledger.add('姐姐', e), false);
  assert.equal(ledger.merge('姐姐', [e, lv(3, 7, T0 + 1000, 'jie-6a-math-unit-02')]), true);
  assert.equal(ledger.merge('姐姐', [e]), false);
  assert.equal(ledger.history('姐姐').length, 2);
  assert.equal(ledger.history('妹妹').length, 0);
});

test('紀錄本存起來，重新打開還在', () => {
  const st = memoryStorage();
  createLedger(st).add('姐姐', lv(7, 7));
  assert.equal(createLedger(st).history('姐姐').length, 1);
});

test('哪一天照裝置時區', () => {
  assert.equal(localDay(T0), '2026-11-25');
  assert.equal(localDay(T0 + DAY), '2026-11-26');
});

// ---------- 錯 3 題以上（2026-11-28 家長改）----------
const lvB = (score, total, blanks, timeUp = false, at = T0, level = 'jie-6a-math-unit-01') => ({ ...lv(score, total, at, level), blanks, timeUp });

test('網站設定：錯 3 題以上 寫完 2、時間到沒寫完 1、沒寫完就交卷 0', () => {
  assert.deepEqual(rules.manyWrong, { done: 2, timeUp: 1, submitEarly: 0 });
  assert.deepEqual(economyRules({}).manyWrong, DEFAULTS.manyWrong);
  assert.deepEqual(economyRules({ earn: { manyWrong: { done: -1, timeUp: 'x' } } }).manyWrong, DEFAULTS.manyWrong);
});

test('錯 3 題以上：全部寫完 +2', () => {
  assert.equal(wallet([lvB(4, 7, 0)]).coins - 50, 2);
  assert.equal(wallet([lvB(0, 7, 0)]).coins - 50, 2);
});

test('錯 3 題以上：時間到還沒寫完（沒寫的算錯）+1', () => {
  assert.equal(wallet([lvB(3, 7, 2, true)]).coins - 50, 1);
  assert.equal(wallet([lvB(0, 7, 7, true)]).coins - 50, 1);
});

test('錯 3 題以上：還沒寫完就自己按交卷 0（少一題都不行）', () => {
  assert.equal(wallet([lvB(4, 7, 1, false)]).coins - 50, 0);
  assert.equal(wallet([lvB(0, 7, 7, false)]).coins - 50, 0);
});

test('錯 0～2 題照舊打折（有沒寫完都一樣）', () => {
  assert.equal(wallet([lvB(6, 7, 1, false)]).coins - 50, 40);
  assert.equal(wallet([lvB(5, 7, 2, true)]).coins - 50, 22);
});

test('舊紀錄沒有記沒寫幾題：錯 3 題以上照舊 0', () => {
  assert.equal(wallet([lv(4, 7)]).coins - 50, 0);
  assert.equal(manyWrongCoins({ score: 4, total: 7 }, rules), 0);
});

test('錯 3 題以上的 2 枚同一關只拿一次，之後寫更好補差額', () => {
  const a = lvB(4, 7, 0, false, T0); const b = lvB(3, 7, 0, false, T0 + 1000); const c = lvB(5, 7, 0, false, T0 + 2000);
  const w = wallet([a, b, c]);
  const got = (x) => w.events.find((v) => v.id === x.id).coins;
  assert.deepEqual([got(a), got(b), got(c)], [2, 0, 20]);
  assert.equal(w.coins, 50 + 22);
});

test('時間到 1 → 之後寫完 2：補 1', () => {
  const a = lvB(2, 7, 3, true, T0); const b = lvB(4, 7, 0, false, T0 + 1000);
  const w = wallet([a, b]);
  assert.deepEqual(w.events.map((v) => v.coins), [1, 1]);
});

test('已全對的關卡隔天錯 3 題以上寫完：+2（每天一次）', () => {
  const base = [lv(7, 7)];
  assert.equal(wallet([...base, lvB(4, 7, 0, false, T0 + DAY)]).coins, 95 + 2);
  assert.equal(wallet([...base, lvB(4, 7, 0, false, T0 + DAY), lvB(4, 7, 0, false, T0 + DAY + 1)]).coins, 95 + 2);
  assert.equal(wallet([...base, lvB(4, 7, 0, false, T0 + DAY), lvB(4, 7, 0, false, T0 + 2 * DAY)]).coins, 95 + 4);
});

test('cleanEntry 留下 timeUp 和 blanks，亂填的 blanks 丟掉', () => {
  const e = cleanEntry({ id: 'a', at: T0, level: 'x', score: 3, total: 7, kind: 'level', timeUp: true, blanks: 2 });
  assert.equal(e.timeUp, true); assert.equal(e.blanks, 2);
  assert.ok(!('blanks' in cleanEntry({ id: 'a', at: T0, level: 'x', score: 3, total: 7, kind: 'level', blanks: 9 })));
  assert.ok(!('blanks' in cleanEntry({ id: 'a', at: T0, level: 'x', score: 3, total: 7, kind: 'level', blanks: '' })));
  assert.ok(!('timeUp' in cleanEntry({ id: 'a', at: T0, level: 'x', score: 3, total: 7, kind: 'level', timeUp: '是' })));
});

test('previewEarn 也算得出錯 3 題以上的 2 枚', () => {
  assert.equal(previewEarn({ history: [], rules, entry: { level: 'y', island: 'math', score: 4, total: 7, kind: 'level', blanks: 0 }, now: T0 }).coins, 2);
});

test('半分：打折時半對算錯一題、寶石取整數、要整題都對才算全對', () => {
  const w = wallet([lvB(6.5, 7, 0)]);
  assert.equal(w.coins - 50, 40); // 錯 1 題（半對）9 折
  assert.equal(w.gems.math, 6);
  assert.equal(wallet([lvB(4.5, 7, 0)]).coins - 50, 2); // 7 − 4.5 = 2.5 → 錯 3 題
  assert.equal(cleanEntry({ id: 'h', at: T0, level: 'x', score: 7.5, total: 10, kind: 'level' }).score, 7.5);
  assert.equal(cleanEntry({ id: 'h', at: T0, level: 'game-math', score: 7.5, total: 10, kind: 'game' }).score, 7);
});

// ---------- 歐巴幣和寶石收支明細（2026-12-01）----------
test('walletStatement 列出測驗、搶答賽、每日登入、成就與花費，加總與錢包完全一致', () => {
  const t1 = T0 + 1000;
  const t2 = T0 + 2000;
  const t3 = T0 + 3000;
  const t4 = T0 + 4000;
  const t5 = T0 + 5000;
  const history = [
    lv(7, 7, t1, 'jie-6a-math-unit-01'), // +45 coins, +12 math gems
    lv(7, 7, t1 + 100, 'jie-6a-math-unit-01', 'retry'), // 錯題重練不出現在明細
    game(12, t3, 'math'), // +12 coins, +2 math gems
  ];
  const login = {
    days: [
      { day: '2026-11-25', at: t2, n: 1, coins: 10, paid: true },
      { day: '2026-11-26', at: t5, n: 2, coins: 10, paid: false }, // 先不領：不進明細、算進 pendingLogin
    ],
    milestones: [
      { days: 50, day: '2026-11-25', at: t2 + 10, coins: 100, paid: true },
    ],
    bonuses: [
      { id: 'login-day-2026-11-25', coins: 10 },
      { id: 'login-50', coins: 100 },
    ],
    pending: 10,
  };
  const spends = [
    { id: 'b1', at: t4, kind: 'bridge', key: 'bridge-math-en', coins: 120, gems: {} },
    { id: 'b2', at: t4 + 50, kind: 'look', key: 'look-1', coins: 0, gems: { math: 5 } },
  ];
  const fees = [
    { key: 'pet-tudog-gift', name: '小黑', breed: '臺灣土狗', days: 3, coins: 15 },
  ];
  const st = walletStatement({ history, spends, fees, login, rules, now: t5 });

  // 見面禮 50 + 測驗 45 + 搶答賽 12 + 登入 10 + 成就 100 = 217；花費 120 + 飼料 15 = 135；餘額 82
  assert.equal(st.wallet.earned.coins, 217);
  assert.equal(st.wallet.spent.coins, 135);
  assert.equal(st.wallet.coins, 82);
  assert.equal(st.wallet.gems.math, 9); // 12 + 2 - 5
  assert.equal(st.pendingLogin, 10);

  // 明細加總必須完全等於 wallet
  const sumInCoins = st.earned.reduce((s, r) => s + r.coins, 0);
  const sumOutCoins = st.spent.reduce((s, r) => s + r.coins, 0);
  const sumInMath = st.earned.reduce((s, r) => s + (r.gems.math || 0), 0);
  const sumOutMath = st.spent.reduce((s, r) => s + (r.gems.math || 0), 0);
  assert.equal(sumInCoins, st.wallet.earned.coins);
  assert.equal(sumOutCoins, st.wallet.spent.coins);
  assert.equal(sumInMath - sumOutMath, st.wallet.gems.math);

  // 排序：最新在前
  for (let i = 1; i < st.rows.length; i++) {
    assert.ok(st.rows[i - 1].at >= st.rows[i].at, '明細應由新到舊排序');
  }
  assert.ok(st.earned.some((r) => r.type === 'level' && r.coins === 45 && r.gems.math === 12));
  assert.ok(st.earned.some((r) => r.type === 'game' && r.coins === 12 && r.gems.math === 2));
  assert.ok(st.earned.some((r) => r.type === 'login' && r.n === 1 && r.coins === 10));
  assert.ok(st.earned.some((r) => r.type === 'milestone' && r.days === 50 && r.coins === 100));
  assert.ok(st.earned.some((r) => r.type === 'gift' && r.coins === 50));
  assert.ok(st.spent.some((r) => r.type === 'spend' && r.kind === 'bridge' && r.coins === 120));
  assert.ok(st.spent.some((r) => r.type === 'spend' && r.kind === 'look' && r.gems.math === 5));
  assert.ok(st.spent.some((r) => r.type === 'fee' && r.name === '小黑' && r.coins === 15));
});

test('walletStatement 有歸零時間時不列見面禮，且 0 獎勵不灌水', () => {
  const afterReset = live.coinsResetAt + 5000;
  const st = walletStatement({
    history: [
      lvB(3, 7, 2, false, afterReset), // 沒寫完自己交卷：0 歐巴幣但有 3 顆寶石 → 應列出
      lvB(0, 7, 7, false, afterReset + 1000), // 0 歐巴幣 0 寶石 → 不灌水
    ],
    rules: live,
  });
  assert.ok(!st.earned.some((r) => r.type === 'gift'), '有歸零時間不列見面禮');
  assert.equal(st.earned.length, 1);
  assert.equal(st.earned[0].coins, 0);
  assert.equal(st.earned[0].gems.math, 3);
});

test('walletStatement 畫面預設只保留最近 100 筆，但餘額仍照完整紀錄計算', () => {
  assert.equal(live.statementMax, 100);
  // 造 120 天的每日登入獎勵（10 枚/天）＋ 5 筆消費（共 125 筆）
  const days = [];
  const bonuses = [];
  for (let i = 0; i < 120; i++) {
    const at = T0 + i * DAY;
    const day = localDay(at);
    days.push({ day, at, n: (i % 7) + 1, coins: 10, paid: true });
    bonuses.push({ id: 'login-day-' + day, coins: 10 });
  }
  const spends = Array.from({ length: 5 }, (_, i) => ({
    id: 'sp-' + i, at: T0 + (115 + i) * DAY + 1000, kind: 'bridge', key: 'b-' + i, coins: 20, gems: {},
  }));
  const st = walletStatement({
    spends,
    login: { days, milestones: [], bonuses, pending: 0 },
    rules: live,
  });
  assert.equal(st.limit, 100);
  assert.equal(st.totalRows, 125);
  assert.equal(st.totalEarned, 120);
  assert.equal(st.totalSpent, 5);
  assert.equal(st.truncated, true);
  assert.equal(st.rows.length, 100, '全部明細畫面只留最近 100 筆');
  assert.equal(st.earned.length, 100, '獲得明細畫面只留最近 100 筆');
  assert.equal(st.spent.length, 5, '消費不足 100 筆就全顯示');
  // 第一筆必須是最新的那一筆（第 120 天消費）
  assert.equal(st.rows[0].id, 'sp-4');
  // 錢包餘額必須照完整 120 筆獲得 − 5 筆消費算，不能因為截斷而變少！
  assert.equal(st.wallet.earned.coins, 1200);
  assert.equal(st.wallet.spent.coins, 100);
  assert.equal(st.wallet.coins, 1100);
});

test('walletStatement 納入木材與石材的採集獲得、袋子暫存與魔杖蓋建築消費', () => {
  const t1 = T0 + 1000;
  const t2 = T0 + 2000;
  const t3 = T0 + 3000;
  const materialBuilds = [
    { id: 'h1', at: t1, kind: 'harvest', key: 'harvest-1', coins: 0, gems: { wood: 15, stone: 10 }, name: '木材 15、石材 10' },
    { id: 'c1', at: t2, kind: 'craft', key: 'craft-swing-1', coins: 0, gems: { wood: 6, stone: 4 }, name: '盪鞦韆' },
    { id: 'p1', at: t2 + 10, kind: 'place', key: 'play-swing', coins: 0, gems: {} }, // 非建材應略過
  ];
  const bag = { wood: 5, stone: 0, n: 1, since: t3 };
  const st = walletStatement({
    spends: [{ id: 's1', at: t1 + 500, kind: 'bridge', key: 'b1', coins: 120, gems: {} }],
    materialBuilds,
    bag,
    rules: live,
    now: t3,
  });
  assert.equal(st.materials.earned.wood, 20);
  assert.equal(st.materials.earned.stone, 10);
  assert.equal(st.materials.spent.wood, 6);
  assert.equal(st.materials.spent.stone, 4);
  assert.equal(st.materials.wood, 14);
  assert.equal(st.materials.stone, 6);
  assert.equal(st.byGroup.material.totalRows, 3);
  assert.equal(st.byGroup.material.totalEarned, 2);
  assert.equal(st.byGroup.material.totalSpent, 1);
  assert.equal(st.byGroup.money.totalRows, 1);
  assert.ok(st.byGroup.material.earned.some((r) => r.type === 'harvest' && r.materials.wood === 15 && r.materials.stone === 10));
  assert.ok(st.byGroup.material.earned.some((r) => r.type === 'harvestBag' && r.materials.wood === 5));
  assert.ok(st.byGroup.material.spent.some((r) => r.type === 'craft' && r.name === '盪鞦韆' && r.materials.wood === 6 && r.materials.stone === 4));
});

// ---------- 錯題重練訂正全對獎勵（2026-12-04 家長定）----------
test('錯題重練訂正全對獎勵：設定、時間切點、每關每天 1 次、防刷幣與明細一致', () => {
  assert.equal(live.retryPerfectDaily, 5);
  assert.equal(live.retryBonusFrom, Date.parse('2026-12-04T17:00:00+08:00'));

  const AFTER = live.retryBonusFrom + 60_000;
  const BEFORE = live.retryBonusFrom - 60_000;

  // 1. 切點以前的錯題重練仍為 0 枚（向下相容）
  const oldW = computeWallet({
    history: [
      lvB(5, 7, 0, false, BEFORE - 5000, 'jie-6a-math-unit-01'),
      lv(2, 2, BEFORE, 'jie-6a-math-unit-01', 'retry'),
    ],
    rules: live,
  });
  assert.equal(oldW.events[1].coins, 0);

  // 2. 切點以後：寫錯 → 訂正全對 +5 歐巴幣（不給寶石），同天再錯再訂正不重複領，隔天可再領
  const e1 = lvB(5, 7, 0, false, AFTER, 'jie-6a-math-unit-01');
  const rBad = lv(1, 2, AFTER + 1000, 'jie-6a-math-unit-01', 'retry'); // 沒全對：0
  const rOk1 = lv(2, 2, AFTER + 2000, 'jie-6a-math-unit-01', 'retry'); // 第一次全對：+5
  const e2 = lvB(6, 7, 0, false, AFTER + 3000, 'jie-6a-math-unit-01');
  const rOk2 = lv(1, 1, AFTER + 4000, 'jie-6a-math-unit-01', 'retry'); // 同天第二次：0
  const eOther = lvB(5, 7, 0, false, AFTER + 5000, 'jie-6a-math-unit-02');
  const rOther = lv(2, 2, AFTER + 6000, 'jie-6a-math-unit-02', 'retry'); // 不同關同天：+5
  const eNextDay = lvB(6, 7, 0, false, AFTER + DAY, 'jie-6a-math-unit-01');
  const rNextDay = lv(1, 1, AFTER + DAY + 1000, 'jie-6a-math-unit-01', 'retry'); // 隔天同關：+5
  // 沒先寫錯過、憑空出現的 retry：0（防刷幣）
  const rFake = lv(1, 1, AFTER + 7000, 'jie-6a-math-unit-03', 'retry');

  const hist = [e1, rBad, rOk1, e2, rOk2, eOther, rOther, rFake, eNextDay, rNextDay];
  const w = computeWallet({ history: hist, rules: live });
  const got = (x) => w.events.find((v) => v.id === x.id);
  assert.equal(got(rBad).coins, 0);
  assert.equal(got(rOk1).coins, 5);
  assert.deepEqual(got(rOk1).gems, {});
  assert.equal(got(rOk2).coins, 0);
  assert.equal(got(rOther).coins, 5);
  assert.equal(got(rFake).coins, 0);
  assert.equal(got(rNextDay).coins, 5);

  // 3. previewEarn 預估（尚未領 → 5；同天已領 → 0；無錯題紀錄 → 0）
  const pBefore = previewEarn({
    history: [e1],
    rules: live,
    entry: { level: 'jie-6a-math-unit-01', island: 'math', score: 1, total: 1, kind: 'retry' },
    now: AFTER + 1500,
  });
  assert.equal(pBefore.coins, 5);
  const pAfter = previewEarn({
    history: [e1, rOk1],
    rules: live,
    entry: { level: 'jie-6a-math-unit-01', island: 'math', score: 1, total: 1, kind: 'retry' },
    now: AFTER + 2500,
  });
  assert.equal(pAfter.coins, 0);
  const pNoWrong = previewEarn({
    history: [],
    rules: live,
    entry: { level: 'jie-6a-math-unit-03', island: 'math', score: 1, total: 1, kind: 'retry' },
    now: AFTER + 1500,
  });
  assert.equal(pNoWrong.coins, 0);

  // 4. repeatInfo 每日次數不把 retry 算進去
  const rep = repeatInfo({ history: [e1, rBad, rOk1], levelId: 'jie-6a-math-unit-01', rules: live, now: AFTER + 2500 });
  assert.equal(rep.today, 1);

  // 5. walletStatement 會列出拿到獎勵的 retry，0 獎勵的不灌水，且加總與錢包一致
  const st = walletStatement({ history: hist, rules: live, now: AFTER + DAY + 2000 });
  const retryRows = st.earned.filter((r) => r.type === 'retry');
  assert.equal(retryRows.length, 3, '只有 3 筆真的拿到 +5 的訂正進入明細');
  assert.equal(st.earned.reduce((s, r) => s + r.coins, 0), st.wallet.earned.coins);
});

test('搶答賽（2026-12-07 模組 E）：答對不到一半沒有歐巴幣、弱點題型多給', () => {
  const R0 = rules.raceFrom;
  assert.ok(Number.isFinite(R0), 'economy.json 要有 raceRulesFrom');
  assert.equal(rules.quizGameMinAccuracy, 0.5);
  assert.equal(rules.quizGameWeakBonus, 1);
  const D2 = R0 + 3 * DAY + 3600000; // 新規則開始以後的某一天（每天前 2 場照常給）
  const g = (score, total, at, skills) => ({ id: 'w' + (++seq), at, level: 'game-math', island: 'math', score, total, kind: 'game', ...(skills ? { skills } : {}) });
  const coins = (h) => computeWallet({ history: h, rules }).coins - rules.firstLoginGift;
  // 新規則以前：3/20 照給
  assert.equal(coins([g(3, 20, R0 - DAY)]), 3);
  // 以後：3/20 沒有歐巴幣，寶石照給；剛好一半照給
  let w = computeWallet({ history: [g(10, 30, D2)], rules });
  assert.equal(w.coins - rules.firstLoginGift, 0);
  assert.equal(w.events[0].parts.lowAccuracy, true);
  assert.equal(w.gems.math, 2, '寶石照給');
  assert.equal(coins([g(10, 20, D2)]), 10);
  // 不到一半也記最高紀錄：先 9/20（沒錢，紀錄 9），再 9/9 沒打破 → 只有 9
  assert.equal(coins([g(9, 20, D2), g(9, 9, D2 + 1000)]), 9);
  assert.equal(coins([g(9, 20, D2), g(10, 10, D2 + 1000)]), 10 + rules.quizGameNewRecord);
  // 不到一半打破紀錄也沒有
  assert.equal(coins([g(5, 5, D2), g(6, 20, D2 + 1000)]), 5);
  // 弱點題型答對 3 題 → +3；答錯的不算
  assert.equal(coins([g(10, 12, D2, { 'dec-div': [2, 1], 'frac-div': [1, 0] })]), 10 + 3);
  // 不到一半時弱點題型也沒有
  assert.equal(coins([g(3, 12, D2, { 'dec-div': [3, 0] })]), 0);
  // 一天上限照算
  assert.equal(coins([g(40, 40, D2, { 'dec-div': [20, 0] })]), rules.quizGameDailyCap);
  // 新規則以前的弱點題型不加
  assert.equal(coins([g(10, 12, R0 - DAY, { 'dec-div': [2, 0] })]), 10);
  // 小工具
  assert.equal(raceLowAccuracy({ at: D2, score: 4, total: 9 }, rules), true);
  assert.equal(raceLowAccuracy({ at: D2, score: 5, total: 10 }, rules), false);
  assert.equal(raceLowAccuracy({ at: R0 - 1, score: 0, total: 10 }, rules), false);
  assert.equal(raceLowAccuracy({ at: D2, score: 0, total: 10 }, economyRules({ ...raw, earn: { ...raw.earn, quizGameMinAccuracy: 0 } })), false, '0 = 不管正確率');
  assert.equal(raceWeakRight({ score: 2, skills: { a: [5, 0] } }), 2, '不超過答對題數');
  // 搶答賽的 skills 留得下來，錯題重練的不留
  assert.deepEqual(cleanEntry(g(3, 4, D2, { 'dec-div': [1, 0] })).skills, { 'dec-div': [1, 0] });
  assert.equal(cleanEntry({ ...lv(1, 2, D2, 'x', 'retry'), skills: { 'dec-div': [1, 0] } }).skills, undefined);
});

test('出發探險按鈕寫清楚要去哪一關（2026-12-10）', () => {
  const T = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8')).explore;
  assert.ok(T.taskGoTo.includes('{island}') && T.taskGoTo.includes('{name}'), '去別的島：寫島名和關卡名');
  assert.ok(T.taskGoHere.includes('{name}') && !T.taskGoHere.includes('{island}'), '這座島：只寫關卡名');
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  assert.equal(fill(T.taskGoTo, { island: '英語島', name: '水果聽寫' }), '出發探險：英語島「水果聽寫」→');
});

// ---------- 期末模擬考照分數給（2026-12-26 家長定）----------
const MOCK_AT = Date.parse('2027-01-07T18:00:00+08:00');
const mk = (score, total, blanks = 0, timeUp = false, at = MOCK_AT) => lvB(score, total, blanks, timeUp, at, 'jie-6a-math-mix-' + total);
const mkCoins = (e) => previewEarn({ rules: live, entry: e, now: e.at }).coins;

test('模擬考：100 分每題 5 枚，90、80、60 分以上給 100、60、30', () => {
  assert.deepEqual([mkCoins(mk(25, 25)), mkCoins(mk(35, 35))], [125, 175]);
  // 25 題一題 4 分：96、92、88、80、76、60、56
  assert.deepEqual([24, 23, 22, 20, 19, 15, 14].map((s) => mkCoins(mk(s, 25))), [100, 100, 60, 60, 30, 30, 10]);
  // 35 題：32 → 91、31 → 89、28 → 80、27 → 77、21 → 60、20 → 57、半分 31.5 → 90
  assert.deepEqual([34, 32, 31, 28, 27, 21, 20, 0, 31.5].map((s) => mkCoins(mk(s, 35))), [100, 100, 60, 60, 30, 30, 10, 10, 100]);
});
test('模擬考：不到 60 分又沒寫完，時間到 1、自己先交卷 0；60 分以上沒寫完照分數', () => {
  assert.deepEqual([mkCoins(mk(10, 35, 5, true)), mkCoins(mk(10, 35, 5)), mkCoins(mk(30, 35, 5, true))], [1, 0, 60]);
});
test('模擬考：隔天再考照樣給、寶石和探險獎勵不變；一般綜合練習、規則以前寫的照舊', () => {
  const w = computeWallet({ history: [mk(20, 25), mk(25, 25, 0, false, MOCK_AT + DAY)], rules: live, islandOf: () => 'math' });
  assert.deepEqual(w.events.map((x) => x.coins), [60, 125]);
  assert.equal(w.events[0].gems.math, 20);
  assert.equal(mkCoins(lvB(9, 10, 0, false, MOCK_AT, 'jie-6a-math-mix-10')), 54);
  assert.equal(mkCoins(mk(20, 25, 0, false, live.mockExam.from - 1)), 2);
  assert.ok(isMockId('mei-4a-zh-mix-35', live) && !isMockId('mei-4a-zh-mix-15', live) && !isMockId('jie-6a-math-unit-25', live));
  assert.equal(economyRules({}).mockExam.from, Infinity);
});
test('一般綜合練習：錯 0～2 題照舊，錯 3 題以上 80 分 20、60 分 10、其他寫完 2', () => {
  const m = (score, total, blanks = 0, timeUp = false, at = MOCK_AT) => mkCoins(lvB(score, total, blanks, timeUp, at, 'mei-4a-zh-mix-' + total));
  assert.deepEqual([10, 9, 8, 7, 6, 5, 0].map((s) => m(s, 10)), [60, 54, 30, 10, 10, 2, 2]);
  assert.deepEqual([15, 14, 13, 12, 11, 9, 8].map((s) => m(s, 15)), [85, 76, 42, 20, 10, 10, 2]);
  assert.deepEqual([4, 3, 2, 1].map((s) => m(s, 4)), [30, 27, 15, 2]);
  assert.deepEqual([m(5, 10, 2, true), m(5, 10, 2), m(7, 10, 3)], [1, 0, 10]);
  assert.equal(m(7, 10, 0, false, live.mix.from - 1), 2); // 以前寫的照舊
  const plain = lvB(7, 10, 0, false, MOCK_AT, 'mei-4a-zh-l07-01'); // 一般關卡不看分數
  assert.equal(mkCoins(plain), previewEarn({ rules: { ...live, mix: { from: Infinity, bands: [] } }, entry: plain, now: plain.at }).coins);
  assert.deepEqual([4, 10, 15].map((t) => mixBands('mei-4a-zh-mix-' + t, t, live, MOCK_AT).map((b) => b.min)), [[], [60], [80, 60]]);
  assert.deepEqual([mixBands('mei-4a-zh-mix-35', 35, live, MOCK_AT), mixBands('mei-4a-zh-mix-15', 15, live, live.mix.from - 1), mixBands('mei-4a-zh-l07-01', 15, live, MOCK_AT)], [[], [], []]);
  assert.equal(economyRules({}).mix.from, Infinity);
  const H = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8')).reward.mixHow; // 給小孩看的說明
  assert.ok(H.title && H.lines.length === 4 && ['{n}', '{k}', '{p}', '{c}'].every((k) => H.example.includes(k)));
});
test('模擬考的題數和 exam.json 一樣，綜合練習沒有用到', () => {
  const read = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
  const m = read('exam.json').mock;
  assert.deepEqual([...new Set([m.count, ...Object.values(m.counts)])].sort(), [...live.mockExam.counts].sort());
  for (const c of live.mockExam.counts) assert.ok(!JSON.stringify(read('mix.json')).includes('"count":' + c));
  const T = read('text.json').exam.mock;
  for (const k of ['coinNote', 'coinBand', 'blankWarn']) assert.ok(T[k]);
});

console.log(passed + ' 項通過' + (process.exitCode ? '，有失敗' : ''));
