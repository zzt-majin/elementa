// 用 Node 跑：node tests/oldmaid.test.mjs
// 抓鬼牌（2026-12-28，v5.68.0）：丟對子、抽牌、名次、三級電腦對手、賠率、退回下注的紀錄、文字。
import { readFileSync } from 'node:fs';
import {
  SEATS, GHOST, STYLE, dropPairs, createGame, targetOf, raise, draw, outcomeOf, standings, chooseUp, chooseIndex, upIndexOf, autoTurn, playOut, sortHand, cardName,
} from '../engine/oldmaid.js';
import { cardInfo } from '../engine/bigtwo.js';
import { gameWorldRules, cardGameOpen, bigTwoPayout, scoreResultRecord, parseCardRecord, cardGameOfKey, gameWorldRecords, gameWorldWalletAdjust, bigTwoWeekStatus } from '../engine/gameworld.js';
import { economyRules, walletStatement } from '../engine/economy.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const R = gameWorldRules(json('gameworld.json'));
const text = json('text.json').gameWorld;
const T = text.cards.oldmaid;
const all = Array.from({ length: 52 }, (_, i) => i);
const c = (label) => (label === '鬼' ? GHOST : all.find((i) => cardInfo(i).label === label));
const h = (s) => s.split(' ').filter(Boolean).map(c);
const rand = (seed) => { const r = createRng(seed); return () => r.next(); };
const table = (hands, turn = 0) => ({ hands: hands.map(h), pairs: [0, 0, 0, 0], up: [null, null, null, null], rank: [0, 0, 0, 0], turn, phase: 'draw' });

// ---- 丟對子 ----
{
  const d = dropPairs(h('♥3 ♠3 ♦3 鬼 ♣K ♥K ♠2'));
  same([d.hand.map((x) => cardName(x, '鬼')), d.pairs.length], [['♦3', '鬼', '♠2'], 2], '3 張一樣的丟 2 張、鬼牌留著');
  same(dropPairs(h('♥3 ♠3 ♦3 ♣3')).hand, [], '4 張一樣的全部丟掉');
  same(sortHand(h('鬼 ♠2 ♣3')).map((x) => cardName(x, '鬼')), ['♣3', '♠2', '鬼'], '手牌照數字排，鬼牌放最後');
}

// ---- 抽牌、過關 ----
{
  const g = table(['♥3 ♠9', '♠3 鬼', '♥9 ♦5', '♣5']);
  same(targetOf(g), 1, '抽下一個人的牌');
  raise(g, 1, GHOST);
  same(upIndexOf(g, 1), 1, '推高的是第幾張');
  raise(g, 1, GHOST);
  same(g.up[1], null, '再推一次就放下來');
  raise(g, 1, c('♥3'));
  same(g.up[1], null, '不能推別人的牌');
  ok(draw(g, 5) === null, '沒有那一張就不能抽');
  const e = draw(g, 0);
  same([cardName(e.card), cardName(e.mate), e.out, g.hands[0].length, g.pairs[0], g.turn], ['♠3', '♥3', [], 1, 1, 1], '湊成一對就丟掉，換下一個人');
  const e2 = draw(g, 0);
  same([e2.from, e2.mate, g.hands[1].length], [2, null, 2], '沒湊成一對就留著');
  const e3 = draw(g, 0);
  same([e3.seat, e3.from, e3.out, g.rank], [2, 3, [3, 2], [0, 0, 1, 1]], '兩個人同時沒牌，名次一樣');
  same([g.turn, targetOf(g)], [0, 1], '過關的人跳過');
  const g2 = table(['♠9', '鬼', '♦5', '♣5'], 2);
  draw(g2, 0);
  const e4 = draw(g2, 0);
  same([e4.card, e4.mate], [GHOST, null], '鬼牌不能湊成一對');
}
{
  const g = table(['♠9', '♥9 鬼', '', ''], 0);
  g.rank = [0, 0, 1, 2];
  draw(g, 0);
  same([g.phase, g.rank], ['over', [3, 4, 1, 2]], '只剩鬼牌的人是第 4 名');
  same(standings(g).map((x) => x.seat), [2, 3, 0, 1], '名次表');
  ok(draw(g, 0) === null && targetOf(g) === -1, '結束就不能再抽');
}
same([1, 2, 3, 4].map(outcomeOf), ['win', 'back', 'back', 'lose'], '第 1 名贏、第 2、3 名退回、拿鬼牌的人輸');

// ---- 整局 ----
function sim(levels, seed) {
  const r = rand(seed);
  const g = createGame({ rng: r });
  let n = 0;
  while (g.phase !== 'over') {
    if (n++ > 3000) throw new Error('打不完');
    autoTurn(g, levels, r);
    const cards = g.hands.flat();
    if (new Set(cards).size !== cards.length || cards.length + g.pairs.reduce((a, b) => a + b) * 2 !== 53 || !cards.includes(GHOST)) throw new Error('牌的數量不對');
  }
  return { g, n };
}
let clean = '';
const firsts = new Set();
let turns = 0;
try {
  for (let i = 0; i < 3000; i++) {
    const { g, n } = sim(['hint', 'easy', 'medium', 'hard'], i);
    turns += n;
    const last = g.rank.indexOf(4);
    if (JSON.stringify(g.hands[last]) !== `[${GHOST}]` || g.rank.filter((x) => x === 4).length !== 1 || !g.rank.includes(1)) clean = '名次不對';
    const s = createGame({ rng: rand(i) });
    firsts.add(s.turn);
    if (s.hands.some((x) => x.length < 3 || dropPairs(x).pairs.length)) clean = '一開始的牌不對';
  }
} catch (e) { clean = e.message; }
ok(!clean, '3000 局都打得完、牌沒有變多變少 ' + clean);
ok(firsts.size === SEATS, '四個人都有機會先抽');
ok(turns / 3000 < 50, '一局不會太久：' + turns / 3000);
{
  const g = createGame({ rng: rand(8) });
  playOut(g, 'medium', rand(8));
  same(g.phase, 'over', '小孩過關以後，其他人可以馬上玩完');
}

// ---- 電腦對手 ----
const share = (n, f) => { let k = 0; const r = rand(3); for (let i = 0; i < n; i++) if (f(r)) k++; return k / n; };
const pulled = (lv) => share(4000, (r) => chooseIndex(5, 2, lv, r) === 2);
ok(pulled('easy') > 0.5 && pulled('medium') > 0.33 && pulled('medium') < 0.45 && Math.abs(pulled('hard') - 0.2) < 0.03, '越初級越容易抽推高的牌');
ok(Math.abs(share(4000, (r) => chooseIndex(4, -1, 'easy', r) === 0) - 0.25) < 0.03, '沒有推高的牌：每張機會一樣');
const hand = h('♥3 ♠4 ♦5 鬼');
ok(share(4000, (r) => chooseUp(hand, 'easy', r) === GHOST) > 0.7, '初級常常推高鬼牌（看得出來）');
{
  const up = share(8000, (r) => chooseUp(hand, 'hard', r) === GHOST);
  const other = share(8000, (r) => chooseUp(hand, 'hard', r) === hand[0]);
  ok(Math.abs(up - other) < 0.02, '高級推高哪一張都一樣多，看不出來');
}
same([chooseUp(h('鬼'), 'easy', rand(1)), chooseUp(h('♥3 ♠4'), 'hint', rand(1)), chooseUp(hand, 'hint', rand(1))], [null, null, GHOST], '剩 1 張不推；提示只推鬼牌');
const rate = (lv) => { const n = 12000; const k = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) k[sim(['hint', lv, lv, lv], i).g.rank[0]]++; return { win: k[1] / n, lose: k[4] / n }; };
const res = Object.fromEntries(['easy', 'medium', 'hard'].map((lv) => [lv, rate(lv)]));
ok(res.easy.lose < res.medium.lose && res.medium.lose < res.hard.lose - 0.05, '越高級越容易拿到鬼牌：' + JSON.stringify(res));
{ // 賠率：照提示玩，高級不會比中級划算（家長 2026-12-28 決定撿紅點高級 2.5 倍，抓鬼牌也很看運氣，一樣）
  const worth = (lv) => res[lv].win * (R.cards.oldmaid.mult[lv] - 1) - res[lv].lose;
  ok(worth('hard') <= worth('medium') + 0.02, `高級不會比中級划算：${worth('medium')}、${worth('hard')}`);
}

// ---- 賠率、開放日、紀錄 ----
const pay = (id) => ['easy', 'medium', 'hard'].map((d) => bigTwoPayout(200, d, R, id).payout);
same([pay('bigtwo'), pay('holdem'), pay('reddots'), pay('oldmaid')], [[300, 400, 600], [300, 400, 600], [300, 400, 500], [300, 400, 500]], '撿紅點、抓鬼牌高級 2.5 倍，其他 3 倍');
same([cardGameOpen('oldmaid', '2027-01-03', R), cardGameOpen('oldmaid', '2027-01-16', R)], [false, true], '1/16 才開放');
const at = Date.parse('2027-01-16T12:00:00+08:00');
const rec = (id, round, o) => scoreResultRecord({ game: 'oldmaid', id, at: at + round, day: '2027-01-16', round, diff: 'hard', bet: 200, rules: R, ...o });
const win = rec('o1', 1, { won: true, score: 1 });
const back = rec('o2', 2, { won: false, back: true, score: 3 });
const lose = rec('o3', 3, { won: false, score: 4 });
const left = rec('o4', 4, { won: false });
same([win, back, lose, left].map((x) => [x.key, x.coins]), [['gw-om-20270116-1-hard-win-b200-s1', 300], ['gw-om-20270116-2-hard-back-b200-s3', 0], ['gw-om-20270116-3-hard-lose-b200-s4', 200], ['gw-om-20270116-4-hard-lose-b200-s0', 200]], '紀錄代號和歐巴幣');
ok([win, back].every((x) => /^[a-z0-9-]{1,60}$/.test(x.key) && x.kind === 'place'), '後台收得下（不用換 Apps Script）');
const p = parseCardRecord(back, R);
same([p.game, p.won, p.back, p.delta, p.payout, p.score, cardGameOfKey(back.key)], ['oldmaid', false, true, 0, 200, 3, 'oldmaid'], '退回下注讀得回來');
const builds = [win, back, lose];
const s = gameWorldRecords(builds, R).summary;
same([s.total, s.wins, s.losses, s.backs, s.netCoins], [3, 1, 1, 1, 100], '退回不算輸');
same(bigTwoWeekStatus(builds, { day: '2027-01-16', goods: 0, rules: R }).left, 7, '退回也算玩了 1 局');
const adj = gameWorldWalletAdjust(builds, R);
same([adj.bonuses.length, adj.spends.length], [1, 1], '收支明細沒有退回的那一局');
same(walletStatement({ history: [], spends: adj.spends, extraBonuses: adj.bonuses, rules: economyRules(json('economy.json')), now: at + 99 }).wallet.coins, 100, '收支算得對');

// ---- 文字 ----
{
  const src = readFileSync(new URL('../games/poker/oldmaid-ui.js', import.meta.url), 'utf8');
  same([...new Set([...src.matchAll(/\bT\.(\w+)/g)].map((x) => x[1]))].filter((k) => !(k in T)), [], '牌桌的文字');
  ok(['preview', 'back', 'recLeft'].every((k) => T[k]) && ['moneyBack', 'backBadge', 'backMoney', 'backCount'].every((k) => text.cards[k]), '退回下注的文字');
  ok(['easy', 'medium', 'hard', 'hint'].every((k) => STYLE[k]), '三種難度和提示');
}

console.log(`oldmaid: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
