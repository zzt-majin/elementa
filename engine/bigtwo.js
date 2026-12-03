// engine/bigtwo.js
// 台灣標準四人「大老二（Big Two）」純計算引擎＋三級離線電腦對手（初級／中級／高級）。
// 不碰 DOM、不碰 three.js、不用連網或串 AI，Node 可以直接測試與跑模擬對戰。
//
// 牌編碼（0～51）：id = rank * 4 + suit
//   rank：0=3, 1=4, 2=5, 3=6, 4=7, 5=8, 6=9, 7=10, 8=J, 9=Q, 10=K, 11=A, 12=2
//   suit：0=♣, 1=♦, 2=♥, 3=♠
//   → ♣3 = 0（最小），♠2 = 51（最大）。

export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export const SUITS = ['♣', '♦', '♥', '♠'];
export const CLUB3 = 0;

export const TYPE_NAMES = {
  single: '單張',
  pair: '對子',
  straight: '順子',
  fullhouse: '葫蘆',
  four: '鐵支',
  straightflush: '同花順',
};

export const cardRank = (id) => Math.floor(id / 4);
export const cardSuit = (id) => id % 4;
export const cardInfo = (id) => {
  const rank = cardRank(id);
  const suit = cardSuit(id);
  return {
    id,
    rank,
    suit,
    rankStr: RANKS[rank],
    suitStr: SUITS[suit],
    label: SUITS[suit] + RANKS[rank],
    red: suit === 1 || suit === 2,
  };
};

export const sortByRank = (cards) => [...cards].sort((a, b) => a - b);
export const sortBySuit = (cards) => [...cards].sort((a, b) => (cardSuit(a) - cardSuit(b)) || (cardRank(a) - cardRank(b)));

/** 產生並洗牌 52 張，回傳四家各 13 張（hands[0] 是玩家，hands[1..3] 是電腦對手） */
export function dealHands(rng = Math.random) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, 1, 2, 3].map((k) => sortByRank(deck.slice(k * 13, (k + 1) * 13)));
}

/** 找出順子的順子階級與定大小關鍵牌；非順子回傳 null */
function detectStraight(sorted) {
  if (sorted.length !== 5) return null;
  const ranks = sorted.map(cardRank);
  // 五張點數必須各不相同
  for (let i = 1; i < 5; i++) if (ranks[i] === ranks[i - 1]) return null;
  // 1. 一般順子：3-4-5-6-7 (0..4) 到 10-J-Q-K-A (7..11)
  if (ranks[4] <= 11 && ranks[4] - ranks[0] === 4) {
    return { straightRank: ranks[0] + 1, keyCard: sorted[4] }; // 1..8
  }
  // 2. A-2-3-4-5：{0,1,2,11,12}（台灣規則次大順子，以 2 的花色定大小）
  if (ranks[0] === 0 && ranks[1] === 1 && ranks[2] === 2 && ranks[3] === 11 && ranks[4] === 12) {
    return { straightRank: 9, keyCard: sorted[4] };
  }
  // 3. 2-3-4-5-6：{0,1,2,3,12}（台灣規則最大順子，以 2 的花色定大小）
  if (ranks[0] === 0 && ranks[1] === 1 && ranks[2] === 2 && ranks[3] === 3 && ranks[4] === 12) {
    return { straightRank: 10, keyCard: sorted[4] };
  }
  return null;
}

/**
 * 判斷一組牌是否為合法牌型。合法回傳 { type, cards, power, label, monster }，不合法回傳 null。
 */
export function classifyHand(rawCards) {
  if (!Array.isArray(rawCards) || !rawCards.length) return null;
  const cards = sortByRank(rawCards);
  // 檢查沒有重複牌且都在 0..51
  for (let i = 0; i < cards.length; i++) {
    if (!Number.isInteger(cards[i]) || cards[i] < 0 || cards[i] > 51) return null;
    if (i > 0 && cards[i] === cards[i - 1]) return null;
  }

  if (cards.length === 1) {
    return { type: 'single', cards, power: cards[0], label: TYPE_NAMES.single, monster: 0 };
  }
  if (cards.length === 2) {
    if (cardRank(cards[0]) !== cardRank(cards[1])) return null;
    return { type: 'pair', cards, power: cards[1], label: TYPE_NAMES.pair, monster: 0 };
  }
  if (cards.length !== 5) return null;

  // 統計各點數張數
  const counts = new Map();
  for (const c of cards) {
    const r = cardRank(c);
    counts.set(r, (counts.get(r) || 0) + 1);
  }
  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  // 鐵支（4 + 1）
  if (entries.length === 2 && entries[0][1] === 4) {
    return { type: 'four', cards, power: entries[0][0] * 4, label: TYPE_NAMES.four, monster: 1 };
  }
  // 葫蘆（3 + 2）
  if (entries.length === 2 && entries[0][1] === 3 && entries[1][1] === 2) {
    return { type: 'fullhouse', cards, power: entries[0][0] * 4, label: TYPE_NAMES.fullhouse, monster: 0 };
  }
  // 順子 / 同花順
  const st = detectStraight(cards);
  if (st) {
    const sameSuit = cards.every((c) => cardSuit(c) === cardSuit(cards[0]));
    const power = st.straightRank * 4 + cardSuit(st.keyCard);
    if (sameSuit) {
      return { type: 'straightflush', cards, power, label: TYPE_NAMES.straightflush, monster: 2 };
    }
    return { type: 'straight', cards, power, label: TYPE_NAMES.straight, monster: 0 };
  }
  return null;
}

/** candidate 是否能壓過 tablePlay（tablePlay 為 null 時表示自由出牌） */
export function canBeat(candidate, tablePlay) {
  if (!candidate) return false;
  if (!tablePlay) return true;
  if (candidate.monster > tablePlay.monster) return true;
  if (candidate.monster < tablePlay.monster) return false;
  if (candidate.type !== tablePlay.type) return false;
  return candidate.power > tablePlay.power;
}

/** 驗證玩家選取的牌並給出友善中文說明 */
export function validateMove(selectedCards, { tablePlay = null, mustIncludeClub3 = false } = {}) {
  if (!Array.isArray(selectedCards) || !selectedCards.length) {
    return { ok: false, play: null, reason: '請先點選要出的牌喔！' };
  }
  const play = classifyHand(selectedCards);
  if (!play) {
    return { ok: false, play: null, reason: '這不是合法牌型（可出單張、對子、順子、葫蘆、鐵支或同花順）。' };
  }
  if (mustIncludeClub3 && !play.cards.includes(CLUB3)) {
    return { ok: false, play: null, reason: '開局第一手必須包含 ♣3（梅花 3）喔！' };
  }
  if (tablePlay && !canBeat(play, tablePlay)) {
    if (play.type !== tablePlay.type && !play.monster) {
      return { ok: false, play: null, reason: `桌上出的是「${tablePlay.label}」，要出同樣的牌型（或鐵支／同花順）才能壓喔！` };
    }
    return { ok: false, play: null, reason: '這組牌比桌上的小一點，換大一點的試試看！' };
  }
  return { ok: true, play, reason: '' };
}

/** 列出這副手牌中所有可出的合法牌型（可依 tablePlay 與 mustIncludeClub3 篩選） */
export function generateLegalMoves(hand, tablePlay = null, mustIncludeClub3 = false) {
  const sorted = sortByRank(hand);
  const byRank = new Map();
  for (const c of sorted) {
    const r = cardRank(c);
    if (!byRank.has(r)) byRank.set(r, []);
    byRank.get(r).push(c);
  }

  const moves = [];
  const pushIfValid = (cards) => {
    if (mustIncludeClub3 && !cards.includes(CLUB3)) return;
    const p = classifyHand(cards);
    if (p && canBeat(p, tablePlay)) moves.push(p);
  };

  // 1. 單張
  if (!tablePlay || tablePlay.type === 'single') {
    for (const c of sorted) pushIfValid([c]);
  }

  // 2. 對子
  if (!tablePlay || tablePlay.type === 'pair') {
    for (const list of byRank.values()) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          pushIfValid([list[i], list[j]]);
        }
      }
    }
  }

  // 3. 順子與同花順（所有可能 5 連點數組合）
  const wantStraight = !tablePlay || tablePlay.type === 'straight' || tablePlay.type === 'straightflush' || tablePlay.monster <= 1;
  if (sorted.length >= 5 && wantStraight) {
    const seqs = [];
    for (let r = 0; r <= 7; r++) seqs.push([r, r + 1, r + 2, r + 3, r + 4]);
    seqs.push([0, 1, 2, 11, 12]); // A-2-3-4-5
    seqs.push([0, 1, 2, 3, 12]);  // 2-3-4-5-6
    const seen = new Set();
    for (const seq of seqs) {
      const groups = seq.map((r) => byRank.get(r) || []);
      if (groups.some((g) => !g.length)) continue;
      // 展開合法組合（限制每個位置最多挑代表，若同點數多張也能覆蓋同花與最小/最大花色）
      const rec = (idx, acc) => {
        if (idx === 5) {
          const key = sortByRank(acc).join(',');
          if (seen.has(key)) return;
          seen.add(key);
          const p = classifyHand(acc);
          if (p && (!mustIncludeClub3 || p.cards.includes(CLUB3)) && canBeat(p, tablePlay)) {
            moves.push(p);
          }
          return;
        }
        for (const c of groups[idx]) rec(idx + 1, [...acc, c]);
      };
      rec(0, []);
    }
  }

  // 4. 葫蘆（三條＋對子）
  if (sorted.length >= 5 && (!tablePlay || tablePlay.type === 'fullhouse')) {
    const triples = [];
    const pairs = [];
    for (const [r, list] of byRank.entries()) {
      if (list.length >= 3) triples.push({ r, cards: list.slice(0, 3) });
      if (list.length >= 2) pairs.push({ r, cards: list.slice(0, 2) });
    }
    for (const tr of triples) {
      for (const pr of pairs) {
        if (tr.r === pr.r) continue;
        // 若需含 ♣3，改挑含 ♣3 的版本
        const tc = (mustIncludeClub3 && tr.r === 0) ? [CLUB3, ...byRank.get(0).filter((c) => c !== CLUB3).slice(0, 2)] : tr.cards;
        const pc = (mustIncludeClub3 && pr.r === 0) ? [CLUB3, byRank.get(0).find((c) => c !== CLUB3)] : pr.cards;
        pushIfValid([...tc, ...pc]);
      }
    }
  }

  // 5. 鐵支（四條＋最小單張踢腳，若需含 ♣3 則優先帶 ♣3）
  if (sorted.length >= 5 && (!tablePlay || tablePlay.monster <= 1)) {
    for (const [r, list] of byRank.entries()) {
      if (list.length < 4) continue;
      const others = sorted.filter((c) => cardRank(c) !== r);
      if (!others.length) continue;
      const kicker = (mustIncludeClub3 && r !== 0 && others.includes(CLUB3)) ? CLUB3 : others[0];
      pushIfValid([...list, kicker]);
    }
  }

  // 去重並依溫和度排序（非怪物小牌在前、怪物牌在後）
  const uniq = new Map();
  for (const m of moves) {
    const k = m.cards.join(',');
    if (!uniq.has(k)) uniq.set(k, m);
  }
  return [...uniq.values()].sort((a, b) => (a.monster - b.monster) || (a.cards.length - b.cards.length) || (a.power - b.power));
}

// ---------- 牌局狀態管理 ----------

/** 建立一場新的四人台灣大老二對局 */
export function createGame({ rng = Math.random, difficulty = 'medium' } = {}) {
  const hands = dealHands(rng);
  const starter = hands.findIndex((h) => h.includes(CLUB3));
  return {
    hands,
    difficulty,
    turn: starter >= 0 ? starter : 0,
    firstTurn: true,
    tablePlay: null,
    lastPlayer: -1,
    passCount: 0,
    playedCards: [],
    lastAction: [null, null, null, null], // 各家上一動作（顯示「出牌！」「PASS」氣泡用）
    winner: -1,
  };
}

/** 執行一位玩家的出牌或 PASS，回傳 { ok, reason, play, passed, winner } */
export function applyAction(game, seat, selectedCards) {
  if (game.winner >= 0) return { ok: false, reason: '本局已經結束囉！' };
  if (game.turn !== seat) return { ok: false, reason: '還沒輪到你出牌喔！' };

  // PASS
  if (!selectedCards || selectedCards.length === 0) {
    if (!game.tablePlay || game.firstTurn) {
      return { ok: false, reason: '現在輪到你自由出牌，不能 PASS 喔！' };
    }
    game.passCount += 1;
    game.lastAction[seat] = { type: 'pass' };
    if (game.passCount >= 3) {
      game.tablePlay = null;
      game.passCount = 0;
      game.turn = game.lastPlayer;
    } else {
      game.turn = (seat + 1) % 4;
    }
    return { ok: true, passed: true, play: null, winner: game.winner };
  }

  // 確認手牌裡都有這些牌
  const handSet = new Set(game.hands[seat]);
  if (!selectedCards.every((c) => handSet.has(c))) {
    return { ok: false, reason: '選到的牌不在你的手牌裡喔！' };
  }

  const check = validateMove(selectedCards, {
    tablePlay: game.tablePlay,
    mustIncludeClub3: game.firstTurn,
  });
  if (!check.ok) return { ok: false, reason: check.reason };

  const remove = new Set(check.play.cards);
  game.hands[seat] = game.hands[seat].filter((c) => !remove.has(c));
  game.playedCards.push(...check.play.cards);
  game.tablePlay = check.play;
  game.lastPlayer = seat;
  game.passCount = 0;
  game.firstTurn = false;
  game.lastAction[seat] = { type: 'play', play: check.play };

  if (game.hands[seat].length === 0) {
    game.winner = seat;
  } else {
    game.turn = (seat + 1) % 4;
  }
  return { ok: true, passed: false, play: check.play, winner: game.winner };
}

// ---------- 手牌拆解評估與記牌器（給中級、高級電腦與「提示」按鈕用）----------

/** 估算一副剩餘手牌大概還要出幾手、剩幾張高牌，以及結構分數（分數越高代表殘牌越順） */
function evaluateRemainingHand(hand) {
  if (!hand.length) return { turns: 0, score: 10000 };
  let rem = sortByRank(hand);
  let turns = 0;

  // 貪婪提取最強五張組合（同花順 → 鐵支 → 葫蘆 → 順子）
  const take = (cards) => {
    const s = new Set(cards);
    rem = rem.filter((c) => !s.has(c));
    turns += 1;
  };
  let found5 = true;
  while (found5 && rem.length >= 5) {
    found5 = false;
    const all5 = generateLegalMoves(rem, null, false).filter((m) => m.cards.length === 5);
    if (!all5.length) break;
    // 優先保留怪物牌、其次葫蘆、其次順子（且不輕易消耗 2）
    all5.sort((a, b) => {
      const rankType = (t) => (t === 'straightflush' ? 4 : t === 'four' ? 3 : t === 'fullhouse' ? 2 : 1);
      const aTwos = a.cards.filter((c) => cardRank(c) === 12).length;
      const bTwos = b.cards.filter((c) => cardRank(c) === 12).length;
      return (rankType(b.type) - rankType(a.type)) || (aTwos - bTwos) || (a.power - b.power);
    });
    take(all5[0].cards);
    found5 = true;
  }

  // 提取對子
  const byRank = new Map();
  for (const c of rem) {
    const r = cardRank(c);
    if (!byRank.has(r)) byRank.set(r, []);
    byRank.get(r).push(c);
  }
  let pairs = 0;
  let singles = 0;
  let lowSingles = 0;
  let controlCards = 0;
  for (const [r, list] of byRank.entries()) {
    if (list.length >= 2) {
      pairs += Math.floor(list.length / 2);
      turns += Math.floor(list.length / 2);
      if (list.length % 2 === 1) {
        singles += 1;
        turns += 1;
        if (r <= 6) lowSingles += 1;
      }
    } else {
      singles += 1;
      turns += 1;
      if (r <= 6) lowSingles += 1;
    }
    if (r === 12) controlCards += list.length * 2.2;
    else if (r === 11) controlCards += list.length * 1.1;
  }

  // 分數：手數越少越好、零散小單張越少越好、高控制牌留著越好
  const score = -turns * 28 - lowSingles * 6 - singles * 2 + controlCards * 12 + pairs * 2;
  return { turns, score };
}

/** 記牌器（高級用）：判斷某張單張／對子是不是目前全場外面沒有更大牌的「必勝控制牌（Boss）」 */
function isBossMove(play, hand, playedCards) {
  const seen = new Set([...hand, ...playedCards]);
  if (play.type === 'single') {
    for (let id = play.power + 1; id < 52; id++) {
      if (!seen.has(id)) return false;
    }
    return true;
  }
  if (play.type === 'pair') {
    // 外面若找不到同點數大花色對或更高點數的兩張，就是最大對子
    const myRank = cardRank(play.cards[1]);
    for (let r = myRank; r <= 12; r++) {
      let unseen = 0;
      let maxSuit = -1;
      for (let s = 0; s < 4; s++) {
        const id = r * 4 + s;
        if (!seen.has(id)) { unseen += 1; maxSuit = s; }
      }
      if (unseen >= 2 && (r > myRank || r * 4 + maxSuit > play.power)) return false;
    }
    return true;
  }
  if (play.type === 'straightflush') return true;
  if (play.type === 'four') return play.power >= 10 * 4;
  return false;
}

/**
 * 離線三級電腦對手出牌決策：
 * - easy（初級）：出最小可壓牌，自由出牌只出小單／小對，不特別組大牌或防禦
 * - medium（中級）：透過手牌拆解最小化剩餘手數，優先消五張組合與弱牌，保留 2 與 A，不輕易拆散好牌
 * - hard（高級）：記牌器判斷 Boss 控制牌＋殘局兩手必勝收尾＋偵測對手剩 1～2 張立刻頂大牌卡位
 * 回傳出牌陣列（[] 代表 PASS）
 */
export function chooseAiMove(game, seat, difficulty = game.difficulty || 'medium', rng = Math.random) {
  const hand = game.hands[seat];
  const tablePlay = game.tablePlay;
  const mustClub3 = game.firstTurn;
  const legal = generateLegalMoves(hand, tablePlay, mustClub3);

  if (!legal.length) return [];

  // 如果有一手牌可以直接清空手牌獲勝，任何難度都直接贏！
  const winNow = legal.find((m) => m.cards.length === hand.length);
  if (winNow) return winNow.cards;

  // ---------- 🌱 初級（easy）----------
  if (difficulty === 'easy') {
    if (!tablePlay) {
      // 自由出牌：初學者常只出最小單張或小對子，不太會主動湊五張大牌型
      const simple = legal.filter((m) => m.cards.length <= 2);
      const pool = simple.length ? simple : legal;
      return pool[0].cards;
    }
    // 跟牌：若只有怪物牌就保留；面對較大點數（Q/K/A/2）偶爾選擇 PASS，讓小朋友較好上手
    const nonMonster = legal.filter((m) => !m.monster);
    const pick = nonMonster.length ? nonMonster[0] : legal[0];
    if (pick.monster && hand.length > 5) return [];
    const pickTop = cardRank(pick.cards[pick.cards.length - 1]);
    if (pickTop >= 11 && hand.length > 5 && rng() < 0.35) return [];
    return pick.cards;
  }

  // ---------- ⭐ 中級（medium）與 🔥 高級（hard）----------
  const oppCounts = [0, 1, 2, 3].filter((i) => i !== seat).map((i) => game.hands[i].length);
  const minOpp = Math.min(...oppCounts);
  const nextOpp = game.hands[(seat + 1) % 4].length;
  const isHard = difficulty === 'hard';

  // 高級殘局必勝檢查：出完這一手後，剩下的牌本身是一手合法牌型，且這一手是全場最大 Boss 牌 → 穩贏！
  if (isHard) {
    for (const m of legal) {
      const rem = hand.filter((c) => !m.cards.includes(c));
      if (rem.length > 0 && classifyHand(rem) && isBossMove(m, hand, game.playedCards)) {
        return m.cards;
      }
    }
  }

  const baseEval = evaluateRemainingHand(hand);
  const hasFiveCombo = isHard && hand.length >= 6 && generateLegalMoves(hand, null, false).some((x) => x.cards.length === 5 && !x.monster);
  let bestMove = null;
  let bestScore = -Infinity;

  for (const m of legal) {
    const rem = hand.filter((c) => !m.cards.includes(c));
    const after = evaluateRemainingHand(rem);
    const highRank = cardRank(m.cards[m.cards.length - 1]);
    const twoCount = m.cards.filter((c) => cardRank(c) === 12).length;
    const boss = isHard && isBossMove(m, hand, game.playedCards);
    let sc = after.score;

    // 自由出牌策略
    if (!tablePlay) {
      // 優先消掉五張組合與弱牌，保留大單張當控制權
      if (m.cards.length === 5 && !m.monster) sc += (isHard ? 44 : 32);
      else if (m.cards.length === 2) sc += (isHard ? 14 : 10);
      sc -= highRank * 2.6;
      sc -= twoCount * 26;
      if (m.monster) sc -= 48;

      // 高級防禦：有對手只剩 1 張時，絕對優先帶五張／對子；被迫出單張就頂最大張！
      if (isHard && minOpp === 1) {
        if (m.cards.length >= 2) sc += 65;
        else sc += highRank * 9 + (boss ? 35 : 0);
      } else if (isHard && minOpp === 2) {
        if (m.cards.length === 5) sc += 40;
        if (m.cards.length === 2) sc -= 18;
      }
    } else {
      // 跟牌策略：希望用最小代價拿回出牌權，並避免拆散好牌
      sc -= highRank * 2.0;
      sc -= twoCount * (minOpp <= 2 ? 2 : hasFiveCombo ? 10 : 24);
      if (m.monster) sc -= (minOpp <= 3 ? 8 : 55);

      // 高級搶權：手上握有五張牌型等待傾倒時，積極用 Boss 牌搶回出牌權！
      if (isHard && hasFiveCombo && boss && after.turns <= baseEval.turns) {
        sc += 28;
      }
      // 高級防禦：對手剩 1 張且桌上出單張時，強力鼓勵頂最大牌／Boss 牌卡死對手！
      if (isHard && minOpp === 1 && tablePlay.type === 'single') {
        sc += highRank * 8;
        if (nextOpp === 1) sc += highRank * 6;
        if (boss) sc += 50;
      } else if (isHard && minOpp <= 2) {
        sc += 24 + (boss ? 25 : 0);
      }
    }

    if (sc > bestScore) {
      bestScore = sc;
      bestMove = m;
    }
  }

  // 跟牌時評估要不要策略性 PASS（保護大牌與完整組合，不白白浪費）
  if (tablePlay && bestMove) {
    const rem = hand.filter((c) => !bestMove.cards.includes(c));
    const after = evaluateRemainingHand(rem);
    const turnsGained = baseEval.turns - after.turns;
    const isUrgent = minOpp <= 2 || hand.length <= 3;

    if (!isUrgent) {
      // 沒減少手數（拆牌了）而且還要交出 2 或怪物牌 → 選擇 PASS
      if (bestMove.monster && hand.length >= 5) return [];
      const usesTwo = bestMove.cards.some((c) => cardRank(c) === 12);
      if (usesTwo && turnsGained <= 0 && tablePlay.power < 40 && !isHard) return [];
      if (usesTwo && turnsGained < 0 && hand.length >= 6) return [];
      // 拆散五張好牌只為壓一張普通單張／對子 → PASS
      if (turnsGained < -1 && hand.length >= 6) return [];
    }
  }

  return bestMove ? bestMove.cards : [];
}

/**
 * 給玩家的「提示」清單：依實用程度排序，讓小朋友按「提示」就能輪流預覽合理出法。
 */
export function getHintMoves(hand, tablePlay = null, mustIncludeClub3 = false) {
  const legal = generateLegalMoves(hand, tablePlay, mustIncludeClub3);
  if (!legal.length) return [];
  // 依殘牌結構＋溫和度排序（能直接贏排第一，接著五張或省力小牌，怪物牌最後）
  return [...legal].sort((a, b) => {
    const aWin = a.cards.length === hand.length ? 1 : 0;
    const bWin = b.cards.length === hand.length ? 1 : 0;
    if (aWin !== bWin) return bWin - aWin;
    if (a.monster !== b.monster) return a.monster - b.monster;
    if (!tablePlay && a.cards.length !== b.cards.length) return b.cards.length - a.cards.length;
    return a.power - b.power;
  });
}
