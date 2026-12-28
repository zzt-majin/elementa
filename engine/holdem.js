// engine/holdem.js
// 撲克牌「德州撲克」純計算引擎＋三級離線電腦對手（2026-12-28 家長要的，v5.67.0）。
// 不碰 DOM、不碰 three.js、不用連網，Node 可以直接測試。牌的編碼和 engine/bigtwo.js 一樣（0～51）。
//
// 玩法：4 人，每人先有一樣多的「遊戲籌碼」，打固定手數，最後籌碼最多的贏。
//   一手牌：每人 2 張 → 下注 → 翻 3 張 → 下注 → 翻 1 張 → 下注 → 翻 1 張 → 下注 → 攤牌。
//   為了讓小孩好懂，加碼一次加多少是固定的，一輪最多加 raises 次；籌碼不夠跟時可以把剩下的全部放進去。
// 遊戲籌碼只在這一局裡用，和歐巴幣沒有關係。
import { cardInfo, cardRank, cardSuit } from './bigtwo.js';

export const SEATS = 4;
/** 牌型，數字越大越大 */
export const KINDS = ['high', 'pair', 'twoPair', 'three', 'straight', 'flush', 'full', 'four', 'straightFlush'];

const num = (v, def, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : def; };
/** 整理 config/gameworld.json 的 cards.holdem.play */
export function holdemRules(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const steps = Array.isArray(r.raise) ? r.raise : [];
  return {
    chips: num(r.chips, 1000, 100, 9999),
    hands: num(r.hands, 8, 1, 30),
    small: num(r.small, 20, 1, 500),
    big: num(r.big, 40, 1, 1000),
    raise: [40, 40, 80, 80].map((d, i) => num(steps[i], d, 1, 2000)), // 第 1～4 輪，加碼一次加多少
    raises: num(r.raises, 3, 1, 9),
  };
}

// ---------- 牌型 ----------

/** 比大小用的數字：2～10 照數字，J 11、Q 12、K 13、A 14 */
export const valueOf = (id) => { const r = cardRank(id); return r === 12 ? 2 : r + 3; };

/** 順子最大那張（A-2-3-4-5 算 5），沒有順子是 0 */
function straightTop(mask) {
  const m = mask & (1 << 14) ? mask | 2 : mask;
  for (let t = 14; t >= 5; t--) if (((m >> (t - 4)) & 31) === 31) return t;
  return 0;
}
const pack = (kind, d) => (((((kind * 15 + (d[0] || 0)) * 15 + (d[1] || 0)) * 15 + (d[2] || 0)) * 15 + (d[3] || 0)) * 15 + (d[4] || 0));

/** 2～7 張牌裡最大的牌型：{ kind, digits }（digits 是比大小的順序） */
function best(cards) {
  const count = new Uint8Array(15);
  const suitN = [0, 0, 0, 0];
  const suitMask = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const v = valueOf(c);
    const s = cardSuit(c);
    count[v]++;
    suitN[s]++;
    suitMask[s] |= 1 << v;
    mask |= 1 << v;
  }
  const fs = suitN.findIndex((n) => n >= 5);
  if (fs >= 0) { const t = straightTop(suitMask[fs]); if (t) return { kind: 8, digits: [t], suit: fs }; }
  let four = 0;
  const threes = [];
  const pairs = [];
  const singles = [];
  for (let v = 14; v >= 2; v--) {
    if (count[v] === 4) four = four || v;
    else if (count[v] === 3) threes.push(v);
    else if (count[v] === 2) pairs.push(v);
    else if (count[v] === 1) singles.push(v);
  }
  const rest = (not, n) => { const out = []; for (let v = 14; v >= 2 && out.length < n; v--) if (count[v] && !not.includes(v)) out.push(v); return out; };
  if (four) return { kind: 7, digits: [four, ...rest([four], 1)] };
  if (threes.length > 1 || (threes.length && pairs.length)) return { kind: 6, digits: [threes[0], Math.max(threes[1] || 0, pairs[0] || 0)] };
  if (fs >= 0) { const d = []; for (let v = 14; v >= 2 && d.length < 5; v--) if (suitMask[fs] & (1 << v)) d.push(v); return { kind: 5, digits: d, suit: fs }; }
  const t = straightTop(mask);
  if (t) return { kind: 4, digits: [t] };
  if (threes.length) return { kind: 3, digits: [threes[0], ...rest([threes[0]], 2)] };
  if (pairs.length > 1) return { kind: 2, digits: [pairs[0], pairs[1], ...rest([pairs[0], pairs[1]], 1)] };
  if (pairs.length) return { kind: 1, digits: [pairs[0], ...rest([pairs[0]], 3)] };
  return { kind: 0, digits: singles.slice(0, 5) };
}

/** 比大小的分數，越大越贏，一樣就是平手 */
export const scoreOf = (cards) => { const b = best(cards); return pack(b.kind, b.digits); };

/** 給畫面用：{ kind: 'twoPair', a, b, cards }；a、b 是牌面數字（2～14），cards 是湊成這個牌型的那幾張 */
export function readHand(cards) {
  const { kind, digits, suit } = best(cards);
  const [a, b] = digits;
  let use;
  if (kind === 8 || kind === 4) {
    use = [];
    for (let v = a; v > a - 5; v--) use.push(cards.find((c) => valueOf(c) === (v === 1 ? 14 : v) && (kind === 4 || cardSuit(c) === suit)));
  } else if (kind === 5) use = digits.map((v) => cards.find((c) => cardSuit(c) === suit && valueOf(c) === v));
  else if (kind === 6) use = [...cards.filter((c) => valueOf(c) === a), ...cards.filter((c) => valueOf(c) === b).slice(0, 2)];
  else if (kind === 2) use = cards.filter((c) => valueOf(c) === a || valueOf(c) === b);
  else use = cards.filter((c) => valueOf(c) === a);
  return { kind: KINDS[kind], a, b: b || 0, suit: suit ?? -1, cards: use };
}
export const faceName = (v) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }[v] || String(v));

// ---------- 一局 ----------

const next = (seat) => (seat + 1) % SEATS;
/** 這一手還沒放棄的人 */
export const inHand = (g) => [0, 1, 2, 3].filter((s) => g.hole[s].length && !g.folded[s]);
export const potOf = (g) => g.put.reduce((a, b) => a + b, 0);
const canAct = (g) => inHand(g).filter((s) => g.chips[s] > 0);

export function createMatch({ rules, rng = Math.random, dealer = -1 } = {}) {
  const r = holdemRules(rules);
  const g = {
    rules: r,
    chips: Array(SEATS).fill(r.chips),
    hand: 0, // 第幾手
    dealer: dealer >= 0 && dealer < SEATS ? dealer : Math.floor(rng() * SEATS) % SEATS,
    phase: 'next', // 'next' 等發牌 → 'act' 有人要決定 → 'deal' 等翻牌 → 'show' 等攤牌 → 'next'…；'over' 打完了
  };
  return g;
}

function pay(g, seat, want) {
  const n = Math.min(g.chips[seat], want);
  g.chips[seat] -= n;
  g.bet[seat] += n;
  g.put[seat] += n;
  return n;
}

/** 排出這一輪要決定的人，從 from 開始照順序 */
function askFrom(g, from) {
  const able = canAct(g);
  g.asking = [];
  for (let i = 0, s = from; i < SEATS; i++, s = next(s)) if (able.includes(s)) g.asking.push(s);
  settlePhase(g);
}
function settlePhase(g) {
  const live = inHand(g);
  // 只剩 1 個人還有籌碼、又不用再跟：不用問了
  if (g.asking.length && canAct(g).length === 1 && g.bet[g.asking[0]] >= Math.max(...g.bet)) g.asking = [];
  if (live.length === 1) { g.asking = []; g.phase = 'show'; } else if (g.asking.length) g.phase = 'act';
  else g.phase = g.street < 3 ? 'deal' : 'show';
  g.turn = g.phase === 'act' ? g.asking[0] : -1;
}

/** 發下一手牌：換莊、放底注、每人 2 張 */
export function startHand(g, rng = Math.random) {
  if (g.phase !== 'next') return false;
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const seats = [0, 1, 2, 3].filter((s) => g.chips[s] > 0);
  if (g.hand) do g.dealer = next(g.dealer); while (!seats.includes(g.dealer));
  else if (!seats.includes(g.dealer)) g.dealer = seats[0];
  g.hand++;
  g.street = 0;
  g.board = [];
  g.hole = [0, 1, 2, 3].map((s) => (seats.includes(s) ? deck.splice(0, 2).sort((a, b) => valueOf(b) - valueOf(a) || b - a) : []));
  g.deck = deck;
  g.folded = Array(SEATS).fill(false);
  g.bet = Array(SEATS).fill(0); // 這一輪放了多少
  g.put = Array(SEATS).fill(0); // 這一手一共放了多少
  g.raised = Array(SEATS).fill(0); // 這一手加碼過幾次（電腦猜牌用，大家都看得到）
  g.raises = 0;
  g.last = null;
  const after = (s) => { do s = next(s); while (!seats.includes(s)); return s; };
  g.small = seats.length === 2 ? g.dealer : after(g.dealer);
  g.big = after(g.small);
  pay(g, g.small, g.rules.small);
  pay(g, g.big, g.rules.big);
  g.level = g.rules.big;
  askFrom(g, after(g.big));
  return true;
}

/** 輪到的人可以做什麼：{ call 要跟多少（0 就是過）, raise 加碼一共要放多少（0 就是不能加） } */
export function optionsOf(g) {
  if (g.phase !== 'act') return null;
  const s = g.turn;
  const others = canAct(g).some((x) => x !== s); // 別人都全部放進去了，就只要放到和他們一樣多
  const call = Math.min(g.chips[s], (others ? g.level : Math.max(...g.bet)) - g.bet[s]);
  const raise = g.raises < g.rules.raises && others && g.chips[s] > call ? Math.min(g.chips[s], call + g.rules.raise[g.street]) : 0;
  return { call, raise };
}

/** 決定：'fold' 放棄、'call' 跟（不用跟就是過）、'raise' 加碼。回傳 { seat, act, n, all } */
export function act(g, seat, what) {
  if (g.phase !== 'act' || g.turn !== seat) return null;
  const o = optionsOf(g);
  if (what === 'raise' && !o.raise) return null;
  let ev;
  g.asking.shift();
  if (what === 'fold') { g.folded[seat] = true; ev = { seat, act: 'fold', n: 0, all: false }; }
  else if (what === 'raise') {
    const n = pay(g, seat, o.raise);
    const by = g.bet[seat] - g.level;
    g.level = g.bet[seat];
    g.raises++;
    g.raised[seat]++;
    ev = { seat, act: 'raise', n, by, all: g.chips[seat] === 0 };
    g.asking = [];
    for (let s = next(seat); s !== seat; s = next(s)) if (canAct(g).includes(s)) g.asking.push(s);
  } else if (what === 'call') {
    const n = pay(g, seat, o.call);
    ev = { seat, act: n ? 'call' : 'check', n, all: n > 0 && g.chips[seat] === 0 };
  } else { g.asking.unshift(seat); return null; }
  g.last = ev;
  settlePhase(g);
  return ev;
}

/** 翻桌上的牌：第一次 3 張，後來每次 1 張 */
export function dealBoard(g) {
  if (g.phase !== 'deal') return null;
  g.street++;
  const cards = g.deck.splice(0, g.street === 1 ? 3 : 1);
  g.board.push(...cards);
  g.bet = Array(SEATS).fill(0);
  g.level = 0;
  g.raises = 0;
  askFrom(g, next(g.dealer));
  return cards;
}

/** 攤牌分籌碼：{ wins: [{ seat, n }], back: 退回沒人跟的, shown 有沒有攤牌, pot } */
export function settleHand(g) {
  if (g.phase !== 'show') return null;
  const live = inHand(g);
  const put = g.put.slice();
  // 放最多的人，多出來沒人跟的先退回
  const top = Math.max(...put);
  const second = [...put].sort((a, b) => b - a)[1];
  const lone = put.indexOf(top);
  const back = top > second ? { seat: lone, n: top - second } : null;
  if (back) { put[lone] = second; g.chips[lone] += back.n; }
  const pot = put.reduce((a, b) => a + b, 0);
  const score = Object.fromEntries(live.map((s) => [s, live.length > 1 ? scoreOf([...g.hole[s], ...g.board]) : 1]));
  const got = Array(SEATS).fill(0);
  // 有人籌碼不夠、全部放進去時，一層一層分（邊池）
  let floor = 0;
  for (const cap of [...new Set(live.map((s) => put[s]))].sort((a, b) => a - b)) {
    const share = put.reduce((a, p) => a + Math.max(0, Math.min(p, cap) - floor), 0);
    const over = cap === Math.max(...live.map((s) => put[s])) ? put.reduce((a, p) => a + Math.max(0, p - cap), 0) : 0;
    const who = live.filter((s) => put[s] >= cap);
    const m = Math.max(...who.map((s) => score[s]));
    const tops = who.filter((s) => score[s] === m);
    const all = share + over;
    const each = Math.floor(all / tops.length);
    let odd = all - each * tops.length;
    for (let i = 0, s = next(g.dealer); i < SEATS; i++, s = next(s)) if (tops.includes(s)) got[s] += each + (odd-- > 0 ? 1 : 0);
    floor = cap;
  }
  got.forEach((n, s) => { g.chips[s] += n; });
  const alive = g.chips.filter((n) => n > 0).length;
  g.phase = g.hand >= g.rules.hands || alive < 2 || g.chips[0] <= 0 ? 'over' : 'next'; // 小孩沒有籌碼了也結束
  g.result = { wins: got.map((n, seat) => ({ seat, n })).filter((x) => x.n > 0), back, shown: live.length > 1, pot };
  return g.result;
}

/** 名次：[{ seat, score, rank }]，籌碼一樣同名次；最多（同分也算）就是贏 */
export const standings = (g) => g.chips.map((score, seat) => ({ seat, score, rank: 1 + g.chips.filter((x) => x > score).length }))
  .sort((a, b) => a.rank - b.rank || a.seat - b.seat);

// ---------- 電腦對手 ----------

/** 猜贏的機會（0～1）：看不到的牌隨機發 times 次。只用自己的牌、桌上的牌，和大家都看得到的「誰加碼過」 */
export function chanceOf(g, seat, rng = Math.random, times = 160, careful = false) {
  const mine = g.hole[seat];
  const seen = new Set([...mine, ...g.board]);
  const pool = Array.from({ length: 52 }, (_, i) => i).filter((c) => !seen.has(c));
  const foes = inHand(g).filter((s) => s !== seat);
  let sum = 0;
  for (let t = 0; t < times; t++) {
    let at = 0;
    const draw = () => { const j = at + Math.floor(rng() * (pool.length - at)); [pool[at], pool[j]] = [pool[j], pool[at]]; return pool[at++]; };
    const hands = foes.map((s) => {
      const h = [draw(), draw()];
      if (!careful || !g.raised[s]) return h;
      const h2 = [draw(), draw()]; // 加碼過的人牌通常比較好：發兩份，留比較好的那份
      return scoreOf([...h2, ...g.board]) > scoreOf([...h, ...g.board]) ? h2 : h;
    });
    const board = g.board.slice();
    while (board.length < 5) board.push(draw());
    const me = scoreOf([...mine, ...board]);
    let tie = 1;
    let lose = false;
    for (const h of hands) { const s = scoreOf([...h, ...board]); if (s > me) { lose = true; break; } if (s === me) tie++; }
    if (!lose) sum += 1 / tie;
  }
  return sum / times;
}

/**
 * 三種電腦（和「提示」）的個性。看的是 r＝贏的機會 × 還在玩的人數，1 就是和大家差不多。
 *   miss 看錯多少、raise／reraise 多好才加碼（不用跟／要跟的時候）、often 夠好時真的加碼的機會、stay 多好才跟
 *   高級不看 stay：比「要放的籌碼」和「桌上的籌碼」划不划算；bluff 是牌普通也假裝很好的機會。
 * 數字是用電腦模擬幾千局調的，結果寫在 docs/遊戲世界與大老二.md。
 */
const STYLE = {
  easy: { miss: 1, raise: 2.6, reraise: 2.6, often: 0.5, stay: 0.4 },
  medium: { miss: 1, raise: 1.8, reraise: 2.2, often: 1, stay: 0.8 },
  hard: { miss: 0, raise: 1, reraise: 1.2, often: 1, bluff: 0.2, edge: 0.05 },
  hint: { miss: 0, raise: 1.4, reraise: 1.5, often: 1, stay: 0.95 },
};

/** 電腦（和「提示」用的 'hint'）的決定：{ act, chance } */
export function chooseAct(g, seat, difficulty = 'medium', rng = Math.random, times = 160) {
  const o = optionsOf(g);
  const p = STYLE[difficulty] || STYLE.medium;
  const foes = inHand(g).length - 1;
  const chance = chanceOf(g, seat, rng, times, difficulty === 'hard');
  const r = chance * (foes + 1) + (rng() - 0.5) * p.miss;
  const bluff = p.bluff && !o.call && foes <= 2 && g.street > 0 && rng() < p.bluff;
  if (o.raise && (bluff || (r > (o.call ? p.reraise : p.raise) && rng() < p.often))) return { act: 'raise', chance };
  const stay = p.stay === undefined ? chance > o.call / (potOf(g) + o.call) + p.edge : r > p.stay;
  return { act: stay || !o.call ? 'call' : 'fold', chance }; // 不用跟的時候不會放棄
}

/** 給畫面寫字用：'♥3' */
export const cardName = (id) => cardInfo(id).label;
