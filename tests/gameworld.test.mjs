// 用 Node 跑：node tests/gameworld.test.mjs
// 遊戲世界（任意門、解鎖與每日門票、日記、收支明細、成績統計）＋大老二（完整牌型、三級電腦對手、模擬對戰）測試。
import { readFileSync } from 'node:fs';
import {
  gameWorldRules, entryStateOf, canAffordCost, unlockRecord, dailyEntryRecord,
  bigTwoPayout, bigTwoResultRecord, bigTwoWeekStatus, weekGoods, weekOf, openStateOf, unlockRefund, gameWorldRecords,
  gameWorldWalletAdjust, isGameWorldUnlocked,
} from '../engine/gameworld.js';
import {
  CLUB3, classifyHand, canBeat, validateMove, generateLegalMoves,
  createGame, applyAction, chooseAiMove, getHintMoves,
} from '../engine/bigtwo.js';
import { economyRules, computeWallet, walletStatement } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';
import { NOT_MONEY } from '../engine/harvest.js';
import { ownedItems } from '../engine/toys.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const gwRaw = JSON.parse(readFileSync(new URL('../config/gameworld.json', import.meta.url), 'utf8'));
const econRaw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const textRaw = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const R = gameWorldRules(gwRaw);
const econ = economyRules(econRaw);

// ---- 1. 設定檔規則驗證 ----
ok(R.unlock.coins === 0 && Object.keys(R.unlock.gems).length === 0, '開啟遊戲世界免費（2026-12-27）');
const OLD = { ...R, unlock: { coins: 100, gems: { math: 5, english: 5, chinese: 5 } } }; // 以前要錢的時候
ok(R.dailyEntry.coins === 50 && R.dailyEntry.gems.math === 5 && R.dailyEntry.gems.english === 5 && !R.dailyEntry.gems.chinese, '每日門票：50 歐巴幣＋5 鑽石＋5 黃金');
ok(R.bigTwo.weekendMax === 10 && R.bigTwo.perGood === 1, '大老二每個週末 10 局，每新熟練 1 關多 1 局');
ok(JSON.stringify(R.bigTwo.betOptions) === JSON.stringify([100, 200, 300, 400, 500]), '下注 100～500 每 100 為一單位');

// 賠率驗證：初級 100→150、中級 100→200、高級 100→300
const pEasy = bigTwoPayout(100, 'easy', R);
const pMed = bigTwoPayout(100, 'medium', R);
const pHard = bigTwoPayout(100, 'hard', R);
ok(pEasy.payout === 150 && pEasy.netGain === 50, '初級下注 100 贏得 150（淨賺 50）');
ok(pMed.payout === 200 && pMed.netGain === 100, '中級下注 100 贏得 200（淨賺 100）');
ok(pHard.payout === 300 && pHard.netGain === 200, '高級下注 100 贏得 300（淨賺 200）');
ok(bigTwoPayout(300, 'hard', R).payout === 900 && bigTwoPayout(300, 'hard', R).netGain === 600, '高級下注 300 贏得 900（淨賺 600）');

// ---- 2. 解鎖、當天免費、隔天收門票（每天一次）、日記與裝備不衝突 ----
const tDay1 = Date.parse('2026-12-03T10:00:00+08:00');
const tDay2 = Date.parse('2026-12-04T09:00:00+08:00');
let builds = [];
ok(!isGameWorldUnlocked(builds), '未解鎖前 isGameWorldUnlocked 為 false');
ok(entryStateOf({ builds, now: tDay1 }).state === 'locked', '未解鎖前狀態為 locked');

ok(!canAffordCost({ coins: 80, gems: { math: 5, english: 5, chinese: 5 } }, OLD.unlock).ok, '歐巴幣不夠不能開啟');
ok(!canAffordCost({ coins: 100, gems: { math: 5, english: 4, chinese: 5 } }, OLD.unlock).ok, '黃金不夠不能開啟');
ok(canAffordCost({ coins: 100, gems: { math: 5, english: 5, chinese: 5 } }, OLD.unlock).ok, '剛好夠就能開啟');

const uRec = unlockRecord({ id: 'gw-u1', at: tDay1, rules: OLD });
builds.push(uRec);
ok(isGameWorldUnlocked(builds), '解鎖後 isGameWorldUnlocked 為 true');
ok(entryStateOf({ builds, now: tDay1 }).state === 'free', '首次開啟當天免費進場');
ok(entryStateOf({ builds, now: tDay2 }).state === 'needTicket', '隔天首次進場需付每日門票');

const dRec = dailyEntryRecord({ id: 'gw-d1', at: tDay2, day: '2026-12-04', rules: R });
builds.push(dRec);
ok(entryStateOf({ builds, now: tDay2 }).state === 'free', '付過今日門票後當天免費重複進出');
ok(ownedItems(builds).length === 0, '遊戲世界門票與解鎖不會誤算進裝備欄');

// 日記：只記錄「解鎖遊戲世界」，不記錄每日門票或對戰
const ms = milestones({ builds, text: textRaw.calendar });
ok(ms.length === 1 && ms[0].id === 'gw-unlock' && ms[0].line.includes('遊戲世界'), '解鎖遊戲世界正確寫進日記且不重複記門票');

// ---- 3. 大老二對戰紀錄、每日 3 次上限與錢包收支明細一致性 ----
const m1 = bigTwoResultRecord({ id: 'b2-1', at: tDay2 + 1000, day: '2026-12-04', round: 1, diff: 'easy', won: true, bet: 100, remaining: 0, rules: R });
const m2 = bigTwoResultRecord({ id: 'b2-2', at: tDay2 + 2000, day: '2026-12-04', round: 2, diff: 'medium', won: false, bet: 200, remaining: 4, rules: R });
const m3 = bigTwoResultRecord({ id: 'b2-3', at: tDay2 + 3000, day: '2026-12-04', round: 3, diff: 'hard', won: true, bet: 100, remaining: 0, rules: R });
builds.push(m1, m2, m3);


const recs = gameWorldRecords(builds, R);
ok(recs.summary.total === 3 && recs.summary.wins === 2 && recs.summary.losses === 1 && recs.summary.winRate === 67, '戰績統計正確（3 局 2 勝 1 負 67%）');
ok(recs.summary.netCoins === (50 - 200 + 200), '戰績累計淨盈虧正確（+50）');
ok(recs.records[0].id === 'b2-3' && recs.records[1].remaining === 4, '戰績最新在前並保留剩餘張數');

// 錢包明細一致性：開啟 (-100) + 門票 (-50) + 初級勝 (+50) + 中級負 (-200) + 高級勝 (+200) = 淨 -100 歐巴幣
const adj = gameWorldWalletAdjust(builds, R);
const stmt = walletStatement({
  history: [],
  spends: [...builds.filter((b) => !NOT_MONEY.has(b.kind)), ...adj.spends],
  extraBonuses: adj.bonuses,
  rules: econ,
  now: tDay2 + 5000,
});
ok(stmt.wallet.coins === 0, '歐巴幣明細與錢包總計算完全一致（-100 -50 +50 -200 +200，再退 100 = 0）');
ok(stmt.wallet.gems.math === -5 && stmt.wallet.gems.english === -5 && stmt.wallet.gems.chinese === 0, '開通費的寶石退回來，只剩門票（鑽石 -5、黃金 -5）');
ok(stmt.rows.some((x) => x.key === 'gw-unlock') && stmt.rows.some((x) => x.key === 'gw-day-20261204') && stmt.rows.some((x) => x.type === 'gwWin') && stmt.rows.some((x) => x.kind === 'gwLose'), '所有花費與收入都完整出現在收支明細');

// ---- 3b. 週末才開放、退開通費（2026-12-27 家長決定）----
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
same(unlockRefund(builds, R).map((x) => [x.type, x.coins, x.gems, x.at]), [['gwRefund', 100, { math: 5, english: 5, chinese: 5 }, R.refund.at]], '退還當時花的，寫在退的那一天');
same(unlockRefund([...builds, { ...uRec, id: 'gw-u2', at: tDay2 }], R).length, 1, '兩台裝置都開過也只退一次');
same(unlockRefund([unlockRecord({ id: 'gw-u9', at: tDay2, rules: R })], R), [], '免費開啟的沒有東西可以退');
same(unlockRefund([], R), [], '沒開過的不會退');
const freeStmt = walletStatement({ history: [], spends: [], extraBonuses: gameWorldWalletAdjust([uRec], R).bonuses, rules: econ, now: R.refund.at + 1000 });
ok(freeStmt.rows.some((x) => x.type === 'gwRefund' && x.dir !== 'out'), '收支明細看得到退還');

same(openStateOf('2026-12-26', R), { open: true, why: '', next: '2026-12-26' }, '星期六開門');
same(openStateOf('2026-12-27', R).open, true, '星期日開門');
same(openStateOf('2026-12-28', R), { open: false, why: 'weekday', next: '2027-01-02' }, '星期一沒開，下次是 1/2（跨年）');
same(openStateOf('2027-01-01', R).open, false, '元旦是星期五，沒開');
same(openStateOf('2027-01-09', R), { open: false, why: 'closed', next: '2027-01-16' }, '期末考前最後一個週末不開');
same(openStateOf('2027-01-05', R).why, 'closed', '那一週的平日也說考完再來玩');
same(openStateOf('2027-01-12', R), { open: false, why: 'weekday', next: '2027-01-16' }, '考完的那個週末開門');
same([weekOf('2026-12-27'), weekOf('2026-12-28'), weekOf('2027-01-01')], [{ from: '2026-12-21', to: '2026-12-27' }, { from: '2026-12-28', to: '2027-01-03' }, { from: '2026-12-28', to: '2027-01-03' }], '一週是星期一到星期日');

const b2 = (day, round) => bigTwoResultRecord({ id: 'w-' + day + '-' + round, at: Date.parse(day + 'T12:00:00+08:00') + round, day, round, diff: 'easy', won: true, bet: 100, rules: R });
const week = [b2('2026-12-20', 1), b2('2026-12-23', 1), b2('2026-12-26', 1), b2('2026-12-26', 2), b2('2026-12-27', 1)]; // 上個週末 1 局、平日（舊規則）1 局、這個週末 3 局
const pick = (s) => [s.played, s.max, s.left, s.nextRound, s.open];
same(pick(bigTwoWeekStatus(week, { day: '2026-12-27', goods: 2, rules: R })), [3, 12, 9, 2, true], '六日合計，熟練 2 關多 2 局，上個週末和平日的不算');
same(pick(bigTwoWeekStatus(week, { day: '2026-12-28', goods: 0, rules: R })), [0, 10, 0, 1, false], '新的一週重新算，平日不能玩');
same(bigTwoWeekStatus(Array.from({ length: 14 }, (_, i) => b2('2026-12-26', i + 1)), { day: '2026-12-26', goods: 1, rules: R }).left, 0, '玩超過也不會變負的');
same(pick(bigTwoWeekStatus([], { day: '2027-01-09', goods: 5, rules: R })), [0, 15, 0, 1, false], '考前週末 0 局');

const mk = (s, score = 8) => ({ at: Date.parse(s + '+08:00'), score, total: 8, seconds: 200 });
const goods = (lists, day = '2026-12-27') => weekGoods(lists.map((list) => ({ list, limitOf: () => 480 })), { day, rules: econ.mastery });
same(goods([[mk('2026-12-21T00:00:00')], [mk('2026-12-27T23:59:00')]]), 2, '星期一 0 點到星期日 23:59 都算');
same(goods([[mk('2026-12-20T23:59:00')], [mk('2026-12-28T00:00:00')]]), 0, '前一週、下一週的不算');
same(goods([[mk('2026-12-10T10:00:00'), mk('2026-12-22T10:00:00', 2), mk('2026-12-23T10:00:00'), mk('2026-12-24T10:00:00'), mk('2026-12-25T10:00:00')]]), 0, '以前熟練過、掉下去再熟練的不算');
same(goods([[mk('2026-12-22T10:00:00', 3)]]), 0, '沒有熟練不算');
same(gameWorldRules({}).open, { weekdays: [6, 0], closedDays: [] }, '設定檔讀不到也是週末開放');

// ---- 4. 大老二牌型與規則驗證 ----
const c = (rankStr, suitStr) => {
  const rs = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  const ss = ['♣', '♦', '♥', '♠'];
  return rs.indexOf(rankStr) * 4 + ss.indexOf(suitStr);
};

ok(classifyHand([c('3', '♣')])?.type === 'single', '單張判定');
ok(classifyHand([c('A', '♣'), c('A', '♠')])?.type === 'pair', '對子判定');
ok(classifyHand([c('A', '♣'), c('2', '♠')]) === null, '不同點數兩張不是對子');
ok(classifyHand([c('3', '♣'), c('4', '♦'), c('5', '♥'), c('6', '♠'), c('7', '♣')])?.type === 'straight', '一般順子 3-4-5-6-7');
ok(classifyHand([c('A', '♣'), c('2', '♦'), c('3', '♥'), c('4', '♠'), c('5', '♣')])?.type === 'straight', '台灣順子 A-2-3-4-5');
ok(classifyHand([c('2', '♣'), c('3', '♦'), c('4', '♥'), c('5', '♠'), c('6', '♣')])?.type === 'straight', '台灣最大順子 2-3-4-5-6');
ok(classifyHand([c('J', '♣'), c('Q', '♦'), c('K', '♥'), c('A', '♠'), c('2', '♣')]) === null, 'J-Q-K-A-2 不是合法順子');
ok(classifyHand([c('7', '♣'), c('7', '♦'), c('7', '♥'), c('9', '♠'), c('9', '♣')])?.type === 'fullhouse', '葫蘆判定');
ok(classifyHand([c('8', '♣'), c('8', '♦'), c('8', '♥'), c('8', '♠'), c('3', '♣')])?.type === 'four', '鐵支判定');
ok(classifyHand([c('5', '♠'), c('6', '♠'), c('7', '♠'), c('8', '♠'), c('9', '♠')])?.type === 'straightflush', '同花順判定');

// 大小與怪物牌型壓制
const s2 = classifyHand([c('2', '♠')]);
const four3 = classifyHand([c('3', '♣'), c('3', '♦'), c('3', '♥'), c('3', '♠'), c('4', '♣')]);
const sf37 = classifyHand([c('3', '♣'), c('4', '♣'), c('5', '♣'), c('6', '♣'), c('7', '♣')]);
ok(canBeat(four3, s2), '鐵支可壓 ♠2 單張');
ok(canBeat(sf37, four3), '同花順可壓鐵支');
ok(!canBeat(four3, sf37), '鐵支不能壓同花順');

// 第一手必含 ♣3
ok(!validateMove([c('4', '♣')], { mustIncludeClub3: true }).ok, '第一手不含 ♣3 擋下');
ok(validateMove([CLUB3], { mustIncludeClub3: true }).ok, '第一手出 ♣3 合法');

// 提示清單皆為合法出牌
const sampleHand = [c('3', '♣'), c('3', '♦'), c('5', '♥'), c('8', '♠'), c('2', '♠')];
const hints = getHintMoves(sampleHand, classifyHand([c('7', '♣')]), false);
ok(hints.length === 2 && hints.every((h) => canBeat(h, classifyHand([c('7', '♣')]))), '提示清單只回傳壓得過的合法牌型');

// ---- 5. 三級離線電腦模擬對戰（驗證無死鎖且高級明顯強於初級）----
function simGame(diffs, seed) {
  const r = createRng(seed);
  const rand = () => r.next();
  const g = createGame({ rng: rand, difficulty: 'medium' });
  let steps = 0;
  while (g.winner < 0 && steps < 400) {
    const seat = g.turn;
    const mv = chooseAiMove(g, seat, diffs[seat], rand);
    const res = applyAction(g, seat, mv);
    if (!res.ok) throw new Error('AI 出了不合法的牌：' + res.reason);
    steps += 1;
  }
  return g.winner;
}

let hardWins = 0;
let medWins = 0;
let allFinished = true;
const N = 120;
for (let i = 0; i < N; i++) {
  const wH = simGame(['hard', 'easy', 'easy', 'easy'], 1000 + i);
  if (wH < 0) allFinished = false;
  if (wH === 0) hardWins += 1;
  const wM = simGame(['medium', 'easy', 'easy', 'easy'], 2000 + i);
  if (wM < 0) allFinished = false;
  if (wM === 0) medWins += 1;
}
ok(allFinished, `模擬 ${N * 2} 場四人完整對戰全數正常分出勝負、零不合法出牌`);
ok(medWins > N * 0.30, `中級對戰三位初級勝率明顯高於隨機 25%（實測 ${Math.round((medWins / N) * 100)}%）`);
ok(hardWins > N * 0.35, `高級對戰三位初級勝率明顯強勢（實測 ${Math.round((hardWins / N) * 100)}%）`);

console.log(`gameworld: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
