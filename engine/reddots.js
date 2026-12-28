// engine/reddots.js
// 撲克牌「撿紅點」純計算引擎＋三級離線電腦對手（2026-12-28 家長要的，v5.66.0）。
// 不碰 DOM、不碰 three.js、不用連網，Node 可以直接測試。牌的編碼和 engine/bigtwo.js 一樣（0～51）。
//
// 玩法：4 人，每人 6 張、桌上 4 張、牌堆 24 張。輪到的人出 1 張、再翻牌堆 1 張，
//   能和桌上的牌湊成 10（10、J、Q、K 要一樣的）就一起撿走，不能就放在桌上。
//   紅色的牌才有分數（A 20 分、9～K 10 分、2～8 照點數），黑桃 A 30 分，全部 240 分，最高分的贏。
import { cardInfo, cardRank, cardSuit } from './bigtwo.js';

export const SEATS = 4;
export const HAND = 6;
export const TABLE = 4;
export const TOTAL_POINTS = 240;
export const SPADE_ACE = 47;

/** 牌面數字：A 是 1，2～10 照數字，J 11、Q 12、K 13 */
export const faceOf = (id) => { const r = cardRank(id); return r <= 10 ? r + 3 : r - 10; };
/** 可以一起撿的數字：1～9 湊 10，10、J、Q、K 撿一樣的 */
export const partnerOf = (face) => (face < 10 ? 10 - face : face);
export const isMatch = (a, b) => a !== b && partnerOf(faceOf(a)) === faceOf(b);

/** 一張牌幾分 */
export function pointsOf(id) {
  if (id === SPADE_ACE) return 30;
  const s = cardSuit(id);
  if (s !== 1 && s !== 2) return 0;
  const f = faceOf(id);
  return f === 1 ? 20 : f >= 9 ? 10 : f;
}
export const sumPoints = (cards) => cards.reduce((n, c) => n + pointsOf(c), 0);

/** 手牌照牌面數字排，同數字紅色在前 */
export const sortHand = (cards) => [...cards].sort((a, b) => faceOf(a) - faceOf(b) || pointsOf(b) - pointsOf(a) || a - b);

/** 桌上可以和這張牌一起撿的牌，分數高的在前 */
export const matchesOn = (table, card) => table.filter((t) => isMatch(card, t)).sort((a, b) => pointsOf(b) - pointsOf(a) || a - b);

/** 要不要讓人選：有兩張以上、分數又不一樣才需要 */
export const needsPick = (options) => options.length > 1 && options.some((c) => pointsOf(c) !== pointsOf(options[0]));

/** 桌上一開始有 3 張以上同樣的 5、10、J、Q、K，最後會有牌撿不完，要重新發 */
const stuckTable = (table) => [5, 10, 11, 12, 13].some((f) => table.filter((c) => faceOf(c) === f).length >= 3);

export function createGame({ rng = Math.random, first = -1 } = {}) {
  let deck;
  do {
    deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  } while (stuckTable(deck.slice(SEATS * HAND, SEATS * HAND + TABLE)));
  return {
    hands: Array.from({ length: SEATS }, (_, k) => sortHand(deck.slice(k * HAND, (k + 1) * HAND))),
    table: deck.slice(SEATS * HAND, SEATS * HAND + TABLE),
    pile: deck.slice(SEATS * HAND + TABLE),
    won: Array.from({ length: SEATS }, () => []), // 每個人撿到的牌
    turn: first >= 0 && first < SEATS ? first : Math.floor(rng() * SEATS) % SEATS,
    phase: 'play', // 'play' 出牌 → 'flip' 翻牌 → 換下一個人；'over' 結束
    flipped: null, // 翻出來、還沒決定撿哪一張的牌
  };
}

/** 把一張牌打到桌上：撿走或留下。回傳 { seat, from, card, took, points } */
function settle(game, card, pick, from) {
  const options = matchesOn(game.table, card);
  const took = options.length ? (options.includes(pick) ? pick : options[0]) : null;
  const seat = game.turn;
  if (took === null) game.table.push(card);
  else {
    game.table = game.table.filter((c) => c !== took);
    game.won[seat].push(card, took);
  }
  return { seat, from, card, took, points: took === null ? 0 : pointsOf(card) + pointsOf(took) };
}

/** 出 1 張手牌。pick 是要撿桌上的哪一張（不寫就撿分數最高的） */
export function playCard(game, seat, card, pick = null) {
  if (game.phase !== 'play' || game.turn !== seat || !game.hands[seat].includes(card)) return null;
  game.hands[seat] = game.hands[seat].filter((c) => c !== card);
  const ev = settle(game, card, pick, 'hand');
  game.phase = 'flip';
  return ev;
}

/** 翻開牌堆最上面那一張，回傳 { card, options }（還沒撿） */
export function revealFlip(game) {
  if (game.phase !== 'flip') return null;
  if (game.flipped === null) game.flipped = game.pile.shift();
  return { card: game.flipped, options: matchesOn(game.table, game.flipped) };
}

/** 決定翻出來的牌撿哪一張，再換下一個人 */
export function takeFlip(game, pick = null) {
  if (game.phase !== 'flip' || game.flipped === null) return null;
  const ev = settle(game, game.flipped, pick, 'pile');
  game.flipped = null;
  game.turn = (game.turn + 1) % SEATS;
  game.phase = game.pile.length ? 'play' : 'over';
  return ev;
}

export const scoresOf = (game) => game.won.map(sumPoints);

/** 結束時的名次：[{ seat, score, rank }]，同分同名次；最高分（同分也算）就是贏 */
export function standings(game) {
  const s = scoresOf(game);
  return s.map((score, seat) => ({ seat, score, rank: 1 + s.filter((x) => x > score).length })).sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}

// ---------- 電腦對手 ----------

const pickBy = (list, value) => list.reduce((best, x) => (best === null || value(x) > value(best) ? x : best), null);

/** 高級：記得哪些牌出過了，把看不到的牌隨便猜 times 種發法，每一種都用中級的打法打到最後，看哪一張最容易拿第一 */
function thinkAhead(game, seat, moves, rng, times) {
  const seen = new Set([...game.hands[seat], ...game.table, ...game.won.flat()]);
  const unseen = Array.from({ length: 52 }, (_, i) => i).filter((c) => !seen.has(c));
  const total = moves.map(() => 0);
  for (let t = 0; t < times; t++) {
    for (let i = unseen.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
    }
    let at = 0;
    const hands = game.hands.map((h, k) => (k === seat ? h : unseen.slice(at, at += h.length)));
    const pile = unseen.slice(at);
    moves.forEach((m, i) => {
      const g = { hands: hands.slice(), table: game.table.slice(), pile: pile.slice(), won: game.won.map((w) => w.slice()), turn: seat, phase: 'play', flipped: null };
      let mv = m;
      while (g.phase !== 'over') {
        playCard(g, g.turn, mv.card, mv.pick);
        revealFlip(g);
        takeFlip(g);
        if (g.phase !== 'over') mv = chooseMove(g, g.turn, 'medium', rng);
      }
      const s = scoresOf(g);
      const best = Math.max(...s.filter((_, k) => k !== seat));
      total[i] += (s[seat] >= best ? 100 : 0) + (s[seat] - best) * 0.5;
    });
  }
  return moves[total.indexOf(Math.max(...total))];
}

/** 電腦（和「提示」）選哪一張牌：{ card, pick } */
export function chooseMove(game, seat, difficulty = 'medium', rng = Math.random, times = 60) {
  const moves = game.hands[seat].map((card) => {
    const options = matchesOn(game.table, card);
    return { card, pick: options.length ? options[0] : null, gain: options.length ? pointsOf(card) + pointsOf(options[0]) : 0 };
  });
  const any = (list) => list[Math.floor(rng() * list.length) % list.length];
  const hits = moves.filter((m) => m.pick !== null);
  if (difficulty === 'easy') return any(rng() < 0.45 || !hits.length ? moves : hits); // 常常漏看可以撿的牌
  if (difficulty === 'hard') return moves.length > 1 ? thinkAhead(game, seat, moves, rng, times) : moves[0];
  if (hits.length) return pickBy(hits, (m) => m.gain);
  const low = Math.min(...moves.map((m) => pointsOf(m.card)));
  return any(moves.filter((m) => pointsOf(m.card) === low));
}

/** 翻出來的牌要撿哪一張 */
export function chooseFlip(options, difficulty = 'medium', rng = Math.random) {
  if (!options.length) return null;
  return difficulty === 'easy' ? options[Math.floor(rng() * options.length) % options.length] : options[0];
}

/** 給畫面寫字用：'♥3' */
export const cardName = (id) => cardInfo(id).label;
