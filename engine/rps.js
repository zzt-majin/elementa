// engine/rps.js
// 海邊女神猜拳換飛盤（2026-12-05 家長定案）：純計算，不碰畫面、不含小孩名字。
// 飛盤丟向海邊 → 女神接住 → 跟女神猜拳。平手不算、重猜；先贏 wins 局的人贏。
// 第一次挑戰先贏 3 局拿銀飛盤，有銀飛盤以後先贏 4 局拿金飛盤（數字在 config/toys.json 的 rps）。
// 輸了可以再來，次數不限、不花任何資源；兩個都拿到以後還能玩，沒有獎品。猜拳過程不存。
// 拿到的飛盤照寶箱的寫法記在建設本（engine/toys.js 的 itemRecord，kind 'item'，coins 0）。

/** 三種拳：剪刀、石頭、布 */
export const HANDS = ['scissors', 'rock', 'paper'];
const BEATS = { scissors: 'paper', rock: 'scissors', paper: 'rock' };

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** 把 config/toys.json 的 rps 讀成規則；數字不合理就用預設 */
export function rpsRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const prizes = (Array.isArray(r.prizes) ? r.prizes : [])
    .filter((p) => isObj(p) && /^[a-z0-9-]{1,30}$/.test(String(p.item || '')))
    .map((p) => ({ item: String(p.item), wins: Math.round(num(p.wins, 3, 1, 9)) }))
    .filter((p, i, a) => a.findIndex((q) => q.item === p.item) === i);
  const last = prizes[prizes.length - 1];
  return {
    prizes,
    freeWins: Math.round(num(r.freeWins, last ? last.wins : 3, 1, 9)),
    revealSeconds: num(r.revealSeconds, 0.9, 0, 10),
    nextSeconds: num(r.nextSeconds, 1.2, 0, 10),
    catchSeconds: num(r.catchSeconds, 0.6, 0.1, 10),
    returnSeconds: num(r.returnSeconds, 0.8, 0.1, 10),
  };
}

/** 誰贏：1 小公主贏、-1 女神贏、0 平手（拳不對也算平手，重猜） */
export function judge(mine, hers) {
  if (!BEATS[mine] || !BEATS[hers] || mine === hers) return 0;
  return BEATS[mine] === hers ? 1 : -1;
}

/** 女神出拳：完全隨機，三種各 1/3，不看小孩出什麼（rand 是 0～1 的亂數，測試可以換） */
export function randomHand(rand = Math.random) {
  const k = Math.floor((Number(rand()) || 0) * 3);
  return HANDS[Math.max(0, Math.min(2, k))];
}

/**
 * 這次挑戰什麼：owned 是已經有的裝備代號（engine/toys.js 的 ownedItems）。
 * 回傳 { item（贏了得到的代號，沒有獎品就是 ''）, wins（先贏幾局）, nth（第幾種獎品，從 1 開始，沒有獎品是 0） }
 */
export function challengeOf(owned, rules) {
  const have = new Set(Array.isArray(owned) ? owned : []);
  const list = rules?.prizes || [];
  const i = list.findIndex((p) => !have.has(p.item));
  if (i < 0) return { item: '', wins: rules?.freeWins || 3, nth: 0 };
  return { item: list[i].item, wins: list[i].wins, nth: i + 1 };
}

/** 開始一場：先贏 wins 局的人贏 */
export function startMatch(wins = 3) {
  const w = Math.max(1, Math.round(Number(wins) || 3));
  return { wins: w, me: 0, her: 0, rounds: [], over: false, won: false };
}

/**
 * 出一拳：回傳新的比分（不改舊的）。平手不算分、要重猜；比完了再出拳不會變。
 * 每一局記在 rounds：{ mine, hers, result（1、-1、0） }
 */
export function playRound(state, mine, hers) {
  const s = state || startMatch();
  if (s.over) return s;
  const result = judge(mine, hers);
  const me = s.me + (result === 1 ? 1 : 0);
  const her = s.her + (result === -1 ? 1 : 0);
  const over = me >= s.wins || her >= s.wins;
  return { ...s, me, her, rounds: [...s.rounds, { mine, hers, result }], over, won: over && me >= s.wins };
}

/** 「五戰三勝」「七戰四勝」：先贏 wins 局 → 最多 2×wins−1 局 */
export const bestOf = (wins) => Math.max(1, Math.round(Number(wins) || 1)) * 2 - 1;
