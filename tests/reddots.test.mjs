// 用 Node 跑：node tests/reddots.test.mjs
// 撿紅點（2026-12-28，v5.66.0）：分數、湊 10、出牌翻牌、三級電腦對手、開放日、紀錄和局數、文字。
import { readFileSync } from 'node:fs';
import {
  TOTAL_POINTS, SPADE_ACE, faceOf, pointsOf, sumPoints, isMatch, matchesOn, needsPick, sortHand,
  createGame, playCard, revealFlip, takeFlip, scoresOf, standings, chooseMove, chooseFlip,
} from '../engine/reddots.js';
import { cardInfo } from '../engine/bigtwo.js';
import { gameWorldRules, cardGameOpen, redDotsResultRecord, bigTwoResultRecord, parseCardRecord, gameWorldRecords, gameWorldWalletAdjust, bigTwoWeekStatus, CARD_GAMES } from '../engine/gameworld.js';
import { economyRules, walletStatement } from '../engine/economy.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const R = gameWorldRules(json('gameworld.json'));
const text = json('text.json').gameWorld;
const all = Array.from({ length: 52 }, (_, i) => i);
const c = (label) => all.find((i) => cardInfo(i).label === label);

// ---- 分數 ----
same(sumPoints(all), TOTAL_POINTS, '全部的牌 240 分');
same(['♥A', '♦A', '♠A', '♣A', '♥9', '♦10', '♥J', '♦Q', '♥K', '♥2', '♦8', '♠K', '♣9'].map((x) => pointsOf(c(x))), [20, 20, 30, 0, 10, 10, 10, 10, 10, 2, 8, 0, 0], '每張牌的分數');
ok(cardInfo(SPADE_ACE).label === '♠A', '黑桃 A 的編號');
same(['A', '2', '9', '10', 'J', 'Q', 'K'].map((x) => faceOf(c('♥' + x))), [1, 2, 9, 10, 11, 12, 13], '牌面數字');

// ---- 湊 10 ----
for (const [a, b, yes] of [['♥A', '♣9', 1], ['♥2', '♣8', 1], ['♥3', '♠7', 1], ['♥4', '♠6', 1], ['♥5', '♠5', 1], ['♥10', '♣10', 1], ['♥J', '♠J', 1], ['♥Q', '♠Q', 1], ['♥K', '♠K', 1], ['♥10', '♠K', 0], ['♥J', '♠Q', 0], ['♥3', '♠3', 0], ['♥A', '♠A', 0], ['♥5', '♥5', 0]]) {
  ok(isMatch(c(a), c(b)) === !!yes && isMatch(c(b), c(a)) === !!yes, `${a} 和 ${b} ${yes ? '可以' : '不可以'}一起撿`);
}
same(matchesOn([c('♠7'), c('♥7'), c('♣2')], c('♣3')).map((x) => cardInfo(x).label), ['♥7', '♠7'], '可以撿的牌，分數高的在前');
ok(needsPick([c('♥7'), c('♠7')]) && !needsPick([c('♣7'), c('♠7')]) && !needsPick([c('♥7')]), '分數不一樣才要小孩選');
same(sortHand([c('♠K'), c('♣3'), c('♥3'), c('♠A')]).map((x) => cardInfo(x).label), ['♠A', '♥3', '♣3', '♠K'], '手牌照數字排，紅色在前');

// ---- 出牌、翻牌 ----
const g = { hands: [[c('♥3'), c('♣K')], [c('♣2')], [c('♣4')], [c('♣6')]], table: [c('♠7'), c('♥7'), c('♣Q')], pile: [c('♥Q'), c('♠2')], won: [[], [], [], []], turn: 0, phase: 'play', flipped: null };
ok(playCard(g, 1, c('♣2')) === null && playCard(g, 0, c('♣2')) === null, '沒輪到、不是自己的牌都不能出');
ok(revealFlip(g) === null, '還沒出牌不能先翻牌');
const e1 = playCard(g, 0, c('♥3'), c('♠7'));
same([e1.took, e1.points, g.table.length, g.hands[0].length, g.phase], [c('♠7'), 3, 2, 1, 'flip'], '可以選要撿哪一張');
same(revealFlip(g), { card: c('♥Q'), options: [c('♣Q')] }, '翻牌先給看');
same(revealFlip(g).card, c('♥Q'), '再看一次還是同一張，不會多翻');
const e2 = takeFlip(g);
same([e2.took, e2.points, g.turn, g.phase, scoresOf(g)[0]], [c('♣Q'), 10, 1, 'play', 13], '翻到的牌也能撿，撿完換下一個人');
const e3 = playCard(g, 1, c('♣2'), 999);
same([e3.took, e3.points, g.table.includes(c('♣2'))], [null, 0, true], '撿不到就留在桌上');

// ---- 整局：不會剩牌、240 分、電腦都合規則 ----
function sim(levels, seed, times) {
  const r = createRng(seed);
  const rand = () => r.next();
  const s = createGame({ rng: rand });
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 30) {
    const seat = s.turn;
    const m = chooseMove(s, seat, levels[seat], rand, times);
    if (!playCard(s, seat, m.card, m.pick)) throw new Error('電腦出了不合規則的牌');
    takeFlip(s, chooseFlip(revealFlip(s).options, levels[seat], rand));
  }
  return s;
}
const winOf = (levels, n, seed, times) => {
  let w = 0;
  for (let i = 0; i < n; i++) if (standings(sim(levels, seed + i, times)).some((x) => x.seat === 0 && x.rank === 1)) w++;
  return w / n;
};
let clean = true;
const firsts = new Set();
for (let i = 0; i < 1500; i++) {
  const r = createRng(9000 + i);
  firsts.add(createGame({ rng: () => r.next() }).turn);
  const s = sim(['easy', 'medium', 'easy', 'medium'], i);
  if (s.table.length || s.pile.length || s.hands.flat().length || scoresOf(s).reduce((a, b) => a + b) !== 240 || new Set(s.won.flat()).size !== 52) clean = false;
}
ok(clean, '1500 局都剛好 52 張撿完、總分 240');
ok(firsts.size === 4, '四個人都有機會先出');
const e = winOf(['easy', 'medium', 'medium', 'medium'], 1500, 1);
const m = winOf(['medium', 'easy', 'easy', 'easy'], 1500, 1);
ok(e < 0.2, '初級明顯比中級弱：' + e);
ok(m > 0.34, '中級打初級常常贏：' + m);
const h = winOf(['hard', 'easy', 'easy', 'easy'], 60, 1, 30);
ok(h > 0.25, '高級打初級：' + h);
{ // 高級不可以偷看：把別人的手牌和牌堆換掉，同樣的亂數要出一樣的牌
  const r0 = createRng(5);
  const a = createGame({ rng: () => r0.next(), first: 0 });
  const b = structuredClone(a);
  const hidden = [...b.hands[1], ...b.hands[2], ...b.hands[3], ...b.pile].reverse();
  b.hands = [b.hands[0], hidden.slice(0, 6), hidden.slice(6, 12), hidden.slice(12, 18)];
  b.pile = hidden.slice(18);
  const go = (x) => { const r = createRng(77); return chooseMove(x, 0, 'hard', () => r.next()); };
  same(go(a), go(b), '高級沒有偷看別人的牌');
}
same(standings({ won: [[c('♥A')], [c('♦A')], [], [c('♥2')]] }).map((x) => [x.seat, x.score, x.rank]), [[0, 20, 1], [1, 20, 1], [3, 2, 3], [2, 0, 4]], '同分同名次');

// ---- 開放日、紀錄、局數 ----
same([cardGameOpen('reddots', '2027-01-03', R), cardGameOpen('reddots', '2027-01-16', R), cardGameOpen('reddots', '2027-02-01', R), cardGameOpen('bigtwo', '2027-01-02', R)], [false, true, true, true], '1/16 才開放，大老二照舊');
const at = Date.parse('2027-01-16T12:00:00+08:00');
const win = redDotsResultRecord({ id: 'r1', at, day: '2027-01-16', round: 2, diff: 'hard', won: true, bet: 300, score: 88, rules: R });
const lose = redDotsResultRecord({ id: 'r2', at: at + 9, day: '2027-01-17', round: 1, diff: 'easy', won: false, bet: 100, score: 0, rules: R });
const big = bigTwoResultRecord({ id: 'b1', at: at - 9, day: '2027-01-16', round: 1, diff: 'medium', won: true, bet: 100, rules: R });
same([win.key, win.coins, win.kind], ['gw-rd-20270116-2-hard-win-b300-s88', 600, 'place'], '紀錄代號');
ok([win, lose].every((x) => /^[a-z0-9-]{1,60}$/.test(x.key)), '後台收得下（不用換 Apps Script）');
const p = parseCardRecord(win, R);
same([p.game, p.score, p.netGain, p.payout, p.delta], ['reddots', 88, 600, 900, 600], '讀回來一樣');
const builds = [win, lose, big];
same([gameWorldRecords(builds, R).summary.total, gameWorldRecords(builds, R).summary.netCoins], [3, 600], '成績和大老二放在一起');
const st = bigTwoWeekStatus(builds, { day: '2027-01-16', goods: 1, rules: R });
same([st.played, st.max, st.left, st.nextRound], [3, 11, 8, 3], '每一種牌合起來算局數');
const adj = gameWorldWalletAdjust(builds, R);
const stmt = walletStatement({ history: [], spends: adj.spends, extraBonuses: adj.bonuses, rules: economyRules(json('economy.json')), now: at + 99 });
same(stmt.wallet.coins, 600, '收支明細算得對');
ok(stmt.rows.some((x) => x.game === 'reddots' && x.type === 'gwWin') && stmt.rows.some((x) => x.kind === 'gwLose' && x.key.startsWith('gw-rd-')), '明細分得出是哪一種牌');

// ---- 文字 ----
for (const id of CARD_GAMES) {
  ok(text.cards.names[id] && text.cards[id].rules.length > 3 && text.cards[id].short.length && text.cards[id].recScore, id + ' 的名字、規則、成績文字');
  ok(Object.values(R.cards[id].desc).every(Boolean), id + ' 三種難度的說明');
}
{ // 畫面程式用到的文字，text.json 都要有
  const used = (f, re) => [...new Set([...readFileSync(new URL('../games/poker/' + f, import.meta.url), 'utf8').matchAll(re)].map((x) => x[1]))];
  same(used('reddots-ui.js', /\bT\.(\w+)/g).filter((k) => !(k in text.cards.reddots)), [], '撿紅點牌桌的文字');
  same([...used('kit.js', /\bC\.(\w+)/g), ...used('room-ui.js', /\bC\.(\w+)/g)].filter((k) => !(k in text.cards)), [], '選單和外框的文字');
}

console.log(`reddots: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
