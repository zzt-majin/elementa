// engine/oldmaid.js
// 撲克牌「抓鬼牌」純計算引擎＋三級離線電腦對手（2026-12-28 家長要的，v5.68.0）。
// 不碰 DOM、不碰 three.js、不用連網，Node 可以直接測試。牌的編碼和 engine/bigtwo.js 一樣（0～51），鬼牌是 52。
//
// 玩法：4 人把 52 張加 1 張鬼牌發完，先丟掉成對的牌。輪到的人抽下一個人的 1 張牌，湊成一對就丟掉。
//   手上沒有牌就過關；最後只剩鬼牌的人輸。被抽以前可以把 1 張牌推高，騙別人來抽（或不敢抽）。
import { cardInfo, cardRank } from './bigtwo.js';

export const SEATS = 4;
export const GHOST = 52;

const isPair = (a, b) => a !== GHOST && b !== GHOST && a !== b && cardRank(a) === cardRank(b);
const shuffle = (list, rng) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

/** 丟掉成對的牌：{ hand: 剩下的, pairs: [[a, b]…] }，3 張一樣的丟 2 張 */
export function dropPairs(cards) {
  const hand = [];
  const pairs = [];
  for (const c of cards) {
    const i = hand.findIndex((x) => isPair(x, c));
    if (i < 0) hand.push(c);
    else pairs.push([hand.splice(i, 1)[0], c]);
  }
  return { hand, pairs };
}

export function createGame({ rng = Math.random, first = -1 } = {}) {
  let hands;
  let dealt;
  do { // 一開始就快要沒牌的很少見，重新發比較好玩
    const deck = shuffle(Array.from({ length: 53 }, (_, i) => i), rng);
    const from = Math.floor(rng() * SEATS); // 多拿 1 張的人每次不一樣
    dealt = Array.from({ length: SEATS }, () => []);
    deck.forEach((c, i) => dealt[(from + i) % SEATS].push(c));
    hands = dealt.map(dropPairs);
  } while (hands.some((h) => h.hand.length < 3));
  return {
    hands: hands.map((h) => shuffle(h.hand, rng)),
    pairs: hands.map((h) => h.pairs.length), // 每個人丟了幾對
    up: Array(SEATS).fill(null), // 每個人推高的那張牌
    rank: Array(SEATS).fill(0), // 第幾名；0 是還在玩
    turn: first >= 0 && first < SEATS ? first : Math.floor(rng() * SEATS) % SEATS,
    phase: 'draw', // 'draw' 抽牌；'over' 結束
  };
}

const nextOf = (game, seat) => {
  for (let i = 1; i < SEATS; i++) { const s = (seat + i) % SEATS; if (!game.rank[s]) return s; }
  return -1;
};
/** 現在輪到的人要抽誰的牌 */
export const targetOf = (game) => (game.phase === 'draw' ? nextOf(game, game.turn) : -1);

/** 推高一張牌（再推一次就放下來）；只剩 1 張的時候不用推 */
export function raise(game, seat, card) {
  if (game.rank[seat] || (card !== null && !game.hands[seat].includes(card)) || game.hands[seat].length < 2) { game.up[seat] = null; return; }
  game.up[seat] = game.up[seat] === card ? null : card;
}

/** 輪到的人抽下一個人的第 index 張。回傳 { seat, from, card, mate（湊成一對的牌，沒有是 null）, out: [過關的人] } */
export function draw(game, index, rng = Math.random) {
  const seat = game.turn;
  const from = targetOf(game);
  const card = from < 0 ? undefined : game.hands[from][index];
  if (card === undefined) return null;
  game.hands[from] = game.hands[from].filter((c) => c !== card);
  game.up[from] = null;
  game.up[seat] = null;
  const mate = game.hands[seat].find((c) => isPair(c, card)) ?? null;
  if (mate === null) game.hands[seat].splice(Math.floor(rng() * (game.hands[seat].length + 1)), 0, card); // 插在隨便一個位置，別人看不出來
  else { game.hands[seat] = game.hands[seat].filter((c) => c !== mate); game.pairs[seat] += 1; }
  // 同時沒有牌的兩個人，名次一樣
  const out = [from, seat].filter((s) => !game.hands[s].length);
  const place = 1 + game.rank.filter(Boolean).length;
  for (const s of out) game.rank[s] = place;
  const left = game.rank.flatMap((r, s) => (r ? [] : [s]));
  if (left.length === 1) {
    game.rank[left[0]] = SEATS;
    game.phase = 'over';
  } else game.turn = nextOf(game, seat);
  return { seat, from, card, mate, out };
}

/** 名次 → 輸贏：第 1 名贏、拿鬼牌的人輸、其他退回下注 */
export const outcomeOf = (rank) => (rank === 1 ? 'win' : rank === SEATS ? 'lose' : 'back');

/** 名次表：[{ seat, rank }] */
export const standings = (game) => game.rank.map((rank, seat) => ({ seat, rank })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);

// ---------- 電腦對手 ----------
// pull：推高的那張有多想抽（1 是和別張一樣）；ghost：有鬼牌的時候推高鬼牌的機會；other：推高別張的機會
// 高級推高哪一張都是隨便挑的，也不會被推高的牌騙，所以看不出來
export const STYLE = {
  easy: { pull: 6, ghost: 0.8, other: 0.08 },
  medium: { pull: 2.5, ghost: 0.5, other: 0.2 },
  hard: { pull: 1, blind: 0.5 },
  hint: { pull: 0.15, ghost: 1, other: 0 }, // 「提示」和小孩的好打法
};

/** 被抽以前，電腦要推高哪一張（null 是不推） */
export function chooseUp(hand, level = 'medium', rng = Math.random) {
  const S = STYLE[level] || STYLE.medium;
  if (hand.length < 2) return null;
  const any = (list) => list[Math.floor(rng() * list.length) % list.length];
  if (S.blind) return rng() < S.blind ? any(hand) : null;
  if (hand.includes(GHOST) && rng() < S.ghost) return GHOST;
  return rng() < S.other ? any(hand.filter((c) => c !== GHOST)) : null;
}

/** 電腦要抽第幾張。只給「有幾張、推高的是第幾張」，不會看到牌 */
export function chooseIndex(count, upIndex = -1, level = 'medium', rng = Math.random) {
  const pull = upIndex >= 0 ? (STYLE[level] || STYLE.medium).pull : 1;
  let x = rng() * (count - 1 + pull);
  for (let i = 0; i < count; i++) { x -= i === upIndex ? pull : 1; if (x < 0) return i; }
  return count - 1;
}
export const upIndexOf = (game, seat) => (game.up[seat] === null ? -1 : game.hands[seat].indexOf(game.up[seat]));

/** 電腦自己抽完一次（包含被抽的電腦推高牌） */
export function autoTurn(game, levels, rng = Math.random) {
  const from = targetOf(game);
  game.up[from] = chooseUp(game.hands[from], levels[from], rng);
  return draw(game, chooseIndex(game.hands[from].length, upIndexOf(game, from), levels[game.turn], rng), rng);
}

/** 小孩過關以後，其他人馬上玩完，看看鬼牌最後在誰手上 */
export function playOut(game, level, rng = Math.random) {
  while (game.phase !== 'over') autoTurn(game, Array(SEATS).fill(level), rng);
}

/** 手牌照數字排（給小孩看的順序），鬼牌放最後 */
export const sortHand = (cards) => [...cards].sort((a, b) => a - b);

/** 給畫面寫字用：'♥3'；鬼牌的名字由 text.json 給 */
export const cardName = (id, ghost = '') => (id === GHOST ? ghost : cardInfo(id).label);
