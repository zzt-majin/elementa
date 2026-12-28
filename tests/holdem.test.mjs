// 用 Node 跑：node tests/holdem.test.mjs
// 德州撲克（2026-12-28，v5.67.0）：牌型大小、下注順序、分籌碼（邊池）、整局不會多出籌碼、三級電腦對手、紀錄、文字。
import { readFileSync } from 'node:fs';
import {
  KINDS, scoreOf, readHand, valueOf, holdemRules, createMatch, startHand, optionsOf, act, dealBoard, settleHand, standings, chooseAct, chanceOf, inHand, potOf,
} from '../engine/holdem.js';
import { cardInfo } from '../engine/bigtwo.js';
import { gameWorldRules, cardGameOpen, scoreResultRecord, redDotsResultRecord, parseCardRecord, cardGameOfKey, gameWorldRecords, gameWorldWalletAdjust, bigTwoWeekStatus } from '../engine/gameworld.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const R = gameWorldRules(json('gameworld.json'));
const T = json('text.json').gameWorld.cards.holdem;
const P = R.cards.holdem.play;
const all = Array.from({ length: 52 }, (_, i) => i);
const byLabel = new Map(all.map((i) => [cardInfo(i).label, i]));
const h = (s) => s.split(' ').map((x) => { if (!byLabel.has(x)) throw new Error(x); return byLabel.get(x); });
const labels = (l) => l.map((i) => cardInfo(i).label).sort().join(' ');
const rand = (seed) => { const r = createRng(seed); return () => r.next(); };

// ---- 牌型 ----
const ladder = [ // 從小到大
  ['high', '♠2 ♥4 ♦6 ♣8 ♠10'], ['high', '♠2 ♥4 ♦6 ♣8 ♠A'],
  ['pair', '♠2 ♥2 ♦6 ♣8 ♠10'], ['pair', '♠A ♥A ♦3 ♣4 ♠5'], ['pair', '♠A ♥A ♦3 ♣4 ♠K'],
  ['twoPair', '♠3 ♥3 ♦2 ♣2 ♠A'], ['twoPair', '♠A ♥A ♦2 ♣2 ♠3'],
  ['three', '♠2 ♥2 ♦2 ♣4 ♠5'], ['three', '♠A ♥A ♦A ♣4 ♠5'],
  ['straight', '♠A ♥2 ♦3 ♣4 ♠5'], ['straight', '♠2 ♥3 ♦4 ♣5 ♠6'], ['straight', '♠10 ♥J ♦Q ♣K ♠A'],
  ['flush', '♦2 ♦4 ♦6 ♦8 ♦10'], ['flush', '♦2 ♦4 ♦6 ♦8 ♦A'],
  ['full', '♠2 ♥2 ♦2 ♣A ♠A'], ['full', '♠3 ♥3 ♦3 ♣2 ♠2'],
  ['four', '♠2 ♥2 ♦2 ♣2 ♠A'], ['four', '♠3 ♥3 ♦3 ♣3 ♠4'],
  ['straightFlush', '♥A ♥2 ♥3 ♥4 ♥5'], ['straightFlush', '♥5 ♥6 ♥7 ♥8 ♥9'], ['straightFlush', '♥10 ♥J ♥Q ♥K ♥A'],
];
ladder.forEach(([k, s], i) => {
  ok(readHand(h(s)).kind === k, `${s} 是 ${k}`);
  if (i) ok(scoreOf(h(s)) > scoreOf(h(ladder[i - 1][1])), `${s} 比 ${ladder[i - 1][1]} 大`);
});
same(scoreOf(h('♠K ♥Q ♠2 ♥3 ♦9 ♣J ♦4')), scoreOf(h('♦K ♣Q ♦2 ♣3 ♦9 ♣J ♠4')), '花色不比大小，一樣就平手');
ok(readHand(h('♠Q ♥K ♦A ♣2 ♠3')).kind === 'high', 'Q K A 2 3 不是順子');
for (const [s, kind, cards] of [
  ['♠K ♥K ♦9 ♣9 ♠4 ♥4 ♦2', 'twoPair', '♠K ♥K ♦9 ♣9'], ['♠K ♥K ♦K ♣9 ♠9 ♥9 ♦2', 'full', null], ['♥2 ♥5 ♥9 ♥J ♥K ♥A ♠K', 'flush', '♥5 ♥9 ♥J ♥K ♥A'],
  ['♠A ♥2 ♦3 ♣4 ♠5 ♥K ♦K', 'straight', '♠A ♥2 ♦3 ♣4 ♠5'], ['♥3 ♥4 ♥5 ♥6 ♥7 ♠8 ♥K', 'straightFlush', '♥3 ♥4 ♥5 ♥6 ♥7'], ['♠A ♥A', 'pair', '♠A ♥A'], ['♠A ♥7', 'high', '♠A'],
]) {
  const r = readHand(h(s));
  ok(r.kind === kind && (!cards || labels(r.cards) === labels(h(cards))), `${s} → ${kind}：${r.kind} ${labels(r.cards)}`);
}
{ // 7 張挑 5 張：和「21 種挑法一個一個比」的答案一樣（另外寫一份簡單的 5 張比法）
  const five = (cs) => {
    const v = cs.map(valueOf).sort((a, b) => b - a);
    const groups = [...new Set(v)].map((x) => [v.filter((y) => y === x).length, x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    const shape = groups.map((x) => x[0]).join('');
    const flush = cs.every((c) => c % 4 === cs[0] % 4);
    const wheel = v.join() === '14,5,4,3,2';
    const straight = groups.length === 5 && (v[0] - v[4] === 4 || wheel);
    const kind = straight && flush ? 8 : shape === '41' ? 7 : shape === '32' ? 6 : flush ? 5 : straight ? 4 : shape === '311' ? 3 : shape === '221' ? 2 : shape === '2111' ? 1 : 0;
    return [kind, ...(straight ? [wheel ? 5 : v[0]] : groups.map((x) => x[1]))];
  };
  const cmp = (a, b) => { for (let i = 0; i < 6; i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return Math.sign(d); } return 0; };
  const slow = (cs) => { let m = null; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const f = five(cs.filter((_, k) => k !== i && k !== j)); if (!m || cmp(f, m) > 0) m = f; } return m; };
  const rnd = rand(3);
  const draw = (deck) => Array.from({ length: 7 }, () => deck.splice(Math.floor(rnd() * deck.length), 1)[0]);
  let bad = 0;
  const kinds = new Set();
  for (let t = 0; t < 6000; t++) {
    const deck = t % 2 ? all.slice() : all.filter((c) => (t % 4 ? c % 4 < 2 : valueOf(c) > 9)); // 一半用小副牌，大牌型才夠多
    const a = draw(deck);
    const b = draw(deck);
    kinds.add(slow(a)[0]);
    if (Math.sign(scoreOf(a) - scoreOf(b)) !== cmp(slow(a), slow(b)) || KINDS.indexOf(readHand(a).kind) !== slow(a)[0]) bad++;
  }
  ok(!bad && kinds.size === 9, `6000 組 7 張牌都比對：錯 ${bad}，牌型 ${kinds.size} 種`);
}

// ---- 一手牌的順序 ----
{
  const g = createMatch({ rules: P, rng: rand(1), dealer: 0 });
  ok(act(g, 0, 'call') === null && dealBoard(g) === null && settleHand(g) === null, '還沒發牌什麼都不能做');
  startHand(g, rand(2));
  same([g.small, g.big, g.turn, g.chips], [1, 2, 3, [1000, 980, 960, 1000]], '底注和第一個決定的人');
  same(optionsOf(g), { call: 40, raise: 80 }, '跟 40、加碼到 80');
  ok(act(g, 0, 'call') === null, '沒輪到不能動');
  act(g, 3, 'call'); act(g, 0, 'call'); act(g, 1, 'call');
  same([g.turn, optionsOf(g).call], [2, 0], '放大底注的人最後決定，不用再放');
  act(g, 2, 'raise');
  same([g.turn, optionsOf(g).call], [3, 40], '有人加碼，大家要再決定一次');
  act(g, 3, 'raise'); act(g, 0, 'raise');
  ok(optionsOf(g).raise === 0 && act(g, 1, 'raise') === null, '一輪最多加碼 3 次');
  same(g.turn, 1, '不能加碼的時候還是輪到同一個人');
  act(g, 1, 'fold'); act(g, 2, 'call'); act(g, 3, 'call');
  same([g.phase, potOf(g), g.board.length], ['deal', 160 * 3 + 40, 0], '都決定好了，等翻牌');
  same(dealBoard(g).length, 3, '先翻 3 張');
  same([g.turn, optionsOf(g)], [2, { call: 0, raise: 40 }], '翻牌以後從莊家的下一個人開始，跳過放棄的人');
  act(g, 2, 'call'); act(g, 3, 'call'); act(g, 0, 'call');
  same(dealBoard(g).length, 1, '第 4 張');
  same(optionsOf(g).raise, 80, '後 2 輪加碼一次 80');
  act(g, 2, 'raise'); act(g, 3, 'fold'); act(g, 0, 'fold');
  same(g.phase, 'show', '只剩 1 個人就結束');
  const r = settleHand(g);
  same([r.wins, r.back, r.shown], [[{ seat: 2, n: 520 }], { seat: 2, n: 80 }, false], '不用攤牌，沒人跟的 80 退回');
  same([g.chips.reduce((a, b) => a + b), g.phase, g.hand], [4000, 'next', 1], '籌碼總數不變');
  startHand(g, rand(5));
  same([g.dealer, g.small, g.big], [1, 2, 3], '下一手換人放底注');
}

// ---- 分籌碼 ----
const table = (hole, board, put, chips, extra = {}) => ({
  rules: P, hand: 1, dealer: 3, phase: 'show', board: h(board), hole: hole.map((x) => (x ? h(x) : [])), folded: hole.map((x) => !x), put, chips, ...extra,
});
{
  const board = '♠2 ♥5 ♦9 ♣J ♠K';
  let g = table(['♥A ♦A', '♥K ♦3', '♥Q ♦7', null], board, [100, 300, 300, 40], [0, 500, 500, 500]);
  same([settleHand(g).wins, g.chips], [[{ seat: 0, n: 340 }, { seat: 1, n: 400 }], [340, 900, 500, 500]], '籌碼少的人贏，只能從每個人拿一樣多');
  g = table(['♥A ♦3', '♠A ♦4', '♥Q ♦7', null], board, [100, 100, 100, 10], [0, 0, 0, 0]);
  same(settleHand(g).wins, [{ seat: 0, n: 155 }, { seat: 1, n: 155 }], '一樣大就平分');
  g = table(['♥A ♦3', '♠A ♦4', '♥3 ♦4', '♣A ♣3'], board, [25, 25, 25, 25], [0, 0, 0, 0]);
  const w = settleHand(g).wins;
  same([w.length, w.reduce((a, x) => a + x.n, 0)], [3, 100], '分不完的零頭也有人拿');
  g = table(['♥A ♦A', '♥K ♦3', null, null], board, [100, 400, 0, 0], [0, 600, 900, 900]);
  same([settleHand(g).back, g.chips], [{ seat: 1, n: 300 }, [200, 900, 900, 900]], '多放的退回來');
  g = table(['♥3 ♦4', '♥K ♦3', null, null], board, [100, 100, 0, 0], [0, 600, 900, 900]);
  settleHand(g);
  same(g.phase, 'over', '小孩的籌碼用完，這局就結束');
}
{ // 籌碼不夠跟：全部放進去，之後不再問他
  const g = createMatch({ rules: P, rng: rand(1), dealer: 0 });
  g.chips = [30, 1000, 1000, 1970];
  startHand(g, rand(4));
  act(g, 3, 'raise');
  same(optionsOf(g), { call: 30, raise: 0 }, '只剩 30 個就只能放 30');
  same(act(g, 0, 'call'), { seat: 0, act: 'call', n: 30, all: true }, '全部放進去');
  act(g, 1, 'call'); act(g, 2, 'call');
  let asked = 0;
  while (g.phase !== 'show') { if (g.phase === 'deal') dealBoard(g); else { if (g.turn === 0) asked++; act(g, g.turn, 'call'); } }
  same([asked, g.board.length], [0, 5], '全部放進去以後直接看到攤牌');
  settleHand(g);
  same(g.chips.reduce((a, b) => a + b), 4000, '籌碼總數不變');
}
{ // 大家都沒籌碼可以加了：直接翻完
  const g = createMatch({ rules: P, rng: rand(1), dealer: 0 });
  g.chips = [2000, 20, 0, 0];
  startHand(g, rand(4));
  same([g.small, g.big, g.phase], [0, 1, 'deal'], '兩個人玩：對手只剩底注，不用再問');
}

// ---- 整局 ----
function play(levels, seed, times = 40, rules = P) {
  const r = rand(seed);
  const g = createMatch({ rules, rng: r });
  let n = 0;
  while (g.phase !== 'over') {
    if (n++ > 3000) throw new Error('打不完');
    if (g.phase === 'next') startHand(g, r);
    else if (g.phase === 'deal') dealBoard(g);
    else if (g.phase === 'show') settleHand(g);
    else { const s = g.turn; if (!act(g, s, chooseAct(g, s, levels[s], r, times).act)) throw new Error('電腦做了不合規則的事'); }
    const inPot = g.phase === 'next' || g.phase === 'over' ? 0 : potOf(g);
    if (g.chips.some((x) => x < 0) || g.chips.reduce((a, b) => a + b) + inPot !== rules.chips * 4) throw new Error('籌碼數量不對');
    if (g.phase === 'act' && (!inHand(g).includes(g.turn) || g.chips[g.turn] <= 0)) throw new Error('問錯人');
  }
  return g;
}
let clean = '';
let short = 0;
try {
  for (let i = 0; i < 300; i++) { const g = play(['hint', 'easy', 'medium', 'hard'], i, 8); if (g.hand > P.hands) clean = '太多手'; }
  const tiny = holdemRules({ ...P, chips: 130 }); // 籌碼很少：常常有人全部放進去
  for (let i = 0; i < 600; i++) if (play(['easy', 'easy', 'medium', 'hard'], i, 4, tiny).hand < P.hands) short++;
} catch (e) { clean = e.message; }
ok(!clean, '900 局都合規則、籌碼沒有變多變少 ' + clean);
ok(short > 50, '有人籌碼用完會提早結束：' + short);
const rate = (levels, n) => { let w = 0; for (let i = 0; i < n; i++) if (standings(play(levels, i)).some((x) => x.seat === 0 && x.rank === 1)) w++; return w / n; };
const easy = rate(['hint', 'easy', 'easy', 'easy'], 300);
const hard = rate(['hint', 'hard', 'hard', 'hard'], 300);
ok(easy > 0.32 && easy > hard + 0.06, `照提示打，初級比高級好贏：${easy}、${hard}`);
{ // 不可以偷看：換掉別人的牌和牌堆，同樣的亂數要做一樣的決定
  let peek = 0;
  for (const lv of ['easy', 'medium', 'hard', 'hint']) for (let i = 0; i < 20; i++) {
    const a = createMatch({ rules: P, rng: rand(i), dealer: 1 });
    startHand(a, rand(i));
    const b = structuredClone(a);
    const s = a.turn;
    const hidden = [...b.hole.filter((_, k) => k !== s).flat(), ...b.deck].reverse();
    b.hole = b.hole.map((x, k) => (k === s ? x : hidden.splice(0, 2)));
    b.deck = hidden;
    if (JSON.stringify(chooseAct(a, s, lv, rand(9))) !== JSON.stringify(chooseAct(b, s, lv, rand(9)))) peek++;
  }
  same(peek, 0, '電腦和提示都沒有偷看別人的牌');
  const g = createMatch({ rules: P, rng: rand(1), dealer: 0 });
  startHand(g, rand(1));
  g.hole[0] = h('♠A ♥A');
  const aa = chanceOf(g, 0, rand(1), 4000);
  ok(aa > 0.6 && aa < 0.68, '一對 A 對 3 個人，贏的機會大約 64%：' + aa);
}

// ---- 開放日、紀錄 ----
same([cardGameOpen('holdem', '2027-01-03', R), cardGameOpen('holdem', '2027-01-16', R)], [false, true], '1/16 才開放');
const at = Date.parse('2027-01-16T12:00:00+08:00');
const win = scoreResultRecord({ game: 'holdem', id: 't1', at, day: '2027-01-16', round: 2, diff: 'medium', won: true, bet: 200, score: 1880, rules: R });
const lose = scoreResultRecord({ game: 'holdem', id: 't2', at: at + 5, day: '2027-01-16', round: 3, diff: 'hard', won: false, bet: 100, rules: R });
const rd = redDotsResultRecord({ id: 'r1', at: at + 9, day: '2027-01-16', round: 1, diff: 'easy', won: true, bet: 100, score: 90, rules: R });
same([win.key, win.kind, win.coins, lose.key], ['gw-th-20270116-2-medium-win-b200-s1880', 'place', 200, 'gw-th-20270116-3-hard-lose-b100-s0'], '紀錄代號');
ok(/^[a-z0-9-]{1,60}$/.test(win.key), '後台收得下（不用換 Apps Script）');
const p = parseCardRecord(win, R);
same([p.game, p.score, p.netGain, p.round], ['holdem', 1880, 200, 2], '讀回來一樣');
same([cardGameOfKey(win.key), cardGameOfKey(rd.key), cardGameOfKey('gw-b2-20270116-1-easy-win-b100-r0')], ['holdem', 'reddots', 'bigtwo'], '從代號看是哪一種牌');
ok(scoreResultRecord({ game: 'nope', id: 'x', at, day: '2027-01-16', rules: R }) === null, '不認得的牌不寫紀錄');
same(gameWorldRecords([win, lose, rd], R).summary.netCoins, 200 - 100 + 50, '成績合起來算');
same(bigTwoWeekStatus([win, lose, rd], { day: '2027-01-16', goods: 0, rules: R }).left, 7, '局數和其他牌合起來算');
const adj = gameWorldWalletAdjust([win, lose], R);
same([adj.bonuses[0].game, adj.bonuses[0].coins, adj.spends[0].coins], ['holdem', 200, 100], '遊戲籌碼不會變成歐巴幣，只算下注');

// ---- 文字 ----
{
  const src = readFileSync(new URL('../games/poker/holdem-ui.js', import.meta.url), 'utf8');
  same([...new Set([...src.matchAll(/\bT\.(\w+)/g)].map((x) => x[1]))].filter((k) => !(k in T)), [], '牌桌的文字');
  ok(KINDS.every((k) => T.kinds[k]) && ['blind', 'fold', 'check', 'call', 'raise', 'all'].every((k) => T.said[k]), '牌型和動作的名字');
  const rules = [...T.rules, ...T.short].join('\n');
  ok([`${P.chips} 個遊戲籌碼`, `${P.hands} 手牌`, `${P.small} 個和 ${P.big} 個`, `前 2 輪加碼一次加 ${P.raise[0]} 個，後 2 輪一次加 ${P.raise[2]} 個`, `最多加碼 ${P.raises} 次`].every((x) => rules.includes(x)), '規則文字的數字和設定檔一樣');
  const eg = T.rules.filter((x) => /^[①-⑨]/.test(x)).map((x) => /（([♠♥♦♣][^）]+)）/.exec(x)?.[1]);
  same(eg.slice(0, 8).map((x) => readHand(h(x)).kind), [...KINDS].reverse().slice(0, 8), '規則裡牌型的例子和順序都對');
}

console.log(`holdem: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
