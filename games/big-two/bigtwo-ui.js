// games/big-two/bigtwo-ui.js
// 大老二撲克牌介面（2026-12-03 家長需求）：準備下注、四人對戰牌桌、貼心提示、規則說明、勝負結算與遊戲成績。
// 所有文字一律用 textContent，不當 HTML；純邏輯在 engine/bigtwo.js 與 engine/gameworld.js。
import {
  cardInfo, sortByRank, sortBySuit, createGame, applyAction,
  validateMove, chooseAiMove, getHintMoves,
} from '../../engine/bigtwo.js';
import { bigTwoPayout } from '../../engine/gameworld.js';

const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
};
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

function formatRecordTime(ms, timeZone = 'Asia/Taipei') {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    const hh = p.hour === '24' ? '00' : p.hour;
    return `${p.year}/${p.month}/${p.day} ${hh}:${p.minute}`;
  } catch {
    const d = new Date(ms);
    return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

/** 畫一張撲克牌元素（可點選或只供桌上顯示） */
function makeCardNode(id, { selected = false, mini = false, onClick = null } = {}) {
  const c = cardInfo(id);
  const tag = onClick ? 'button' : 'div';
  const node = el(tag, 'b2-card' + (c.red ? ' red' : ' blk') + (selected ? ' sel' : '') + (mini ? ' mini' : ''));
  if (onClick) {
    node.type = 'button';
    node.setAttribute('aria-pressed', String(selected));
    node.setAttribute('aria-label', c.label);
    node.addEventListener('click', onClick);
  }
  const top = el('span', 'b2-c-corner');
  top.append(el('b', '', c.rankStr), el('i', '', c.suitStr));
  const mid = el('span', 'b2-c-suit', c.suitStr);
  node.append(top, mid);
  return node;
}

/**
 * 產生「遊戲成績」內容節點（遊樂園上方按鈕與大老二大廳共用）
 */
export function buildRecordsNodes({ recordsData, text = {}, timeZone = 'Asia/Taipei', onClose }) {
  const T = text.gameWorld || {};
  const { records, summary } = recordsData || { records: [], summary: { total: 0, wins: 0, losses: 0, winRate: 0, netCoins: 0 } };
  const box = el('div', 'b2-modal-card');
  box.append(el('h2', 'b2-modal-title', T.recordsTitle || '🏆 遊戲世界成績紀錄'));

  const stats = el('div', 'b2-stats');
  stats.append(
    statTile(T.statTotal || '總場數', String(summary.total) + ' 局'),
    statTile(T.statWins || '勝／負', `${summary.wins} 勝 ${summary.losses} 負` + (summary.backs ? ` ${fill(T.cards?.backCount, { n: summary.backs })}` : '')),
    statTile(T.statRate || '勝率', `${summary.winRate}%`),
    statTile(T.statNet || '累計淨盈虧', (summary.netCoins >= 0 ? '+' : '') + summary.netCoins + ' 歐巴幣'),
  );
  box.append(stats);

  if (!records.length) {
    box.append(el('p', 'b2-empty', T.recordsEmpty || '還沒有玩過遊戲喔！快進大老二撲克牌館挑戰第一局吧！'));
  } else {
    const list = el('ul', 'b2-rec-list');
    for (const r of records) {
      const li = el('li', 'b2-rec-row ' + (r.won ? 'win' : r.back ? 'back' : 'lose'));
      const left = el('div', 'b2-rec-main');
      const head = el('div', 'b2-rec-head');
      head.append(
        el('span', 'b2-rec-game', `🃏 ${T.cards?.names?.[r.game] || '大老二'}・${r.diffIcon} ${r.diffLabel}`),
        el('span', 'b2-rec-badge ' + (r.won ? 'win' : r.back ? 'back' : 'lose'), r.won ? '🏆 勝' : r.back ? T.cards?.backBadge : '💪 負'),
      );
      const sub = el('div', 'b2-rec-sub');
      const scoreTxt = r.score !== undefined ? fill((!r.score && T.cards?.[r.game]?.recLeft) || T.cards?.[r.game]?.recScore, { n: r.score }) : r.won ? '率先清空手牌！' : `剩餘 ${r.remaining} 張`;
      sub.textContent = `${formatRecordTime(r.at, timeZone)} ・ 第 ${r.round} 局 ・ ${scoreTxt}`;
      left.append(head, sub);

      const right = el('div', 'b2-rec-reward');
      if (r.won) {
        right.append(
          el('b', 'pos', `+${r.netGain} 歐巴幣`),
          el('span', '', `下注 ${r.bet} → 得 ${r.payout}`),
        );
      } else if (r.back) {
        right.append(el('b', '', T.cards?.backMoney), el('span', '', `下注 ${r.bet}`));
      } else {
        right.append(
          el('b', 'neg', `-${r.bet} 歐巴幣`),
          el('span', '', `下注 ${r.bet}`),
        );
      }
      li.append(left, right);
      list.append(li);
    }
    box.append(list);
  }

  if (onClose) {
    const closeBtn = el('button', 'btn b2-modal-close', T.close || '關閉');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', onClose);
    box.append(closeBtn);
  }
  return box;
}

function statTile(label, value) {
  const d = el('div', 'b2-stat');
  d.append(el('span', '', label), el('b', '', value));
  return d;
}

/** 週末規則和這週的局數（大老二大廳、任意門前面的說明共用）；st 是 bigTwoWeekStatus 的結果 */
export function buildWeekNode(st, text = {}) {
  const T = text.gameWorld?.weekend || {};
  const box = el('div', 'gw-week');
  const sum = el('div', 'gw-week-sum');
  const part = (n, label, cls = '') => { const d = el('div', 'gw-week-n ' + cls); d.append(el('b', '', String(n)), el('span', '', label)); return d; };
  sum.append(part(st.base, T.base), el('i', '', '＋'), part(st.extra, fill(T.extra, { goods: st.goods })), el('i', '', '＝'), part(st.max, T.max, 'total'));
  const ul = el('ul', 'gw-week-rules');
  for (const line of T.rules || []) ul.append(el('li', '', fill(line, { base: st.base })));
  box.append(sum, ul);
  return box;
}

/**
 * root：掛載點（#game）
 * rules：gameWorldRules()
 * text：config/text.json
 * getState()：回傳 { coins, today: bigTwoWeekStatus()（這個週末）, recordsData }
 * onMatchStart({ bet, diff, round })：開始發牌時呼叫（記下進行中狀態防重整逃跑）
 * onMatchEnd({ bet, diff, round, won, remaining })：對戰結束（或中途認輸）時呼叫並回傳最新 coins 與 today
 * onMenu()：回到 Poker Room 選單換一種牌（可選，2026-12-28）
 * onClose()：回到 3D 遊樂園
 * onOpenChange(open)：通知主場景暫停／恢復
 * sfx：world/sfx.js 的 toolSfx（可選）
 */
export function createBigTwoUI(root, { rules, text = {}, timeZone = 'Asia/Taipei', getState, onMatchStart, onMatchEnd, onMenu, onClose, onOpenChange, sfx = null }) {
  const cfg = rules.bigTwo;
  const T = text.gameWorld || {};
  const W = T.weekend || {};
  let active = false;
  let screen = ''; // 'lobby' | 'play' | 'end'
  let difficulty = cfg.defaultDifficulty || 'medium';
  let bet = cfg.minBet;
  let sortMode = 'rank'; // 'rank' | 'suit'
  let game = null;
  let currentRound = 1;
  let weekRound = ''; // 牌桌上寫「這個週末第 3 / 12 局」
  let selected = new Set();
  let hintList = [];
  let hintIdx = 0;
  let tipText = '';
  let tipKind = ''; // '' | 'warn' | 'good'
  let aiTimer = null;
  let modal = null; // null | 'rules' | 'records' | 'leave'
  let lastResult = null;

  function clearTimer() {
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
  }

  function setOpen(on) {
    active = on;
    root.hidden = !on;
    onOpenChange?.(on);
    if (!on) {
      clearTimer();
      game = null;
      modal = null;
      root.replaceChildren();
    }
  }

  function openLobby() {
    clearTimer();
    game = null;
    modal = null;
    lastResult = null;
    screen = 'lobby';
    const st = getState();
    // 預設下注挑目前餘額付得起的最小單位
    bet = cfg.minBet;
    setOpen(true);
    render();
  }

  function closeToPark() {
    setOpen(false);
    onClose?.();
  }

  /** 「換一種牌」：回 Poker Room 選單 */
  function menuButton() {
    if (!onMenu) return [];
    const b = el('button', 'btn ghost', T.cards?.menuBack);
    b.type = 'button';
    b.addEventListener('click', () => { setOpen(false); onMenu(); });
    return [b];
  }

  function startMatch() {
    const st = getState();
    if (st.today.left <= 0) return;
    if (st.coins < bet) return;
    currentRound = st.today.nextRound;
    weekRound = fill(W.round, { n: st.today.played + 1, max: st.today.max });
    game = createGame({ difficulty });
    selected = new Set();
    hintList = [];
    hintIdx = 0;
    tipText = game.turn === 0 ? '你拿到 ♣3！請先出包含 ♣3 的牌型。' : `由持有 ♣3 的 ${cfg.opponents[game.turn - 1].name} 先出牌！`;
    tipKind = 'good';
    modal = null;
    screen = 'play';
    onMatchStart?.({ bet, diff: difficulty, round: currentRound });
    sfx?.play?.('card');
    render();
    scheduleAiIfNeeded();
  }

  function finishMatch(won, forfeit = false) {
    clearTimer();
    const remaining = won ? 0 : Math.max(1, game ? game.hands[0].length : 13);
    const p = bigTwoPayout(bet, difficulty, rules);
    const res = onMatchEnd?.({ bet: p.bet, diff: p.diff, round: currentRound, won, remaining, forfeit }) || {};
    sfx?.play?.(won ? 'win' : 'lose');
    lastResult = {
      won,
      forfeit,
      bet: p.bet,
      payout: p.payout,
      netGain: p.netGain,
      diff: cfg.difficulties[p.diff],
      winnerSeat: won ? 0 : (game ? game.winner : -1),
      remaining,
      handsLeft: game ? game.hands.map((h) => h.length) : [remaining, 0, 0, 0],
      coinsAfter: res.coins,
      todayAfter: res.today,
    };
    game = null;
    modal = null;
    screen = 'end';
    render();
  }

  function scheduleAiIfNeeded() {
    clearTimer();
    if (!active || screen !== 'play' || !game || game.winner >= 0) return;
    if (game.turn === 0) return;
    const seat = game.turn;
    const delay = 650 + Math.floor(Math.random() * 450);
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (!active || screen !== 'play' || !game || game.turn !== seat) return;
      const cards = chooseAiMove(game, seat, difficulty);
      const act = applyAction(game, seat, cards);
      if (act.ok) {
        if (act.passed) sfx?.play?.('pass');
        else sfx?.play?.('card');
        if (game.winner >= 0) {
          render();
          aiTimer = setTimeout(() => finishMatch(game.winner === 0), 750);
          return;
        }
        if (game.turn === 0) {
          hintList = [];
          hintIdx = 0;
          tipText = game.tablePlay
            ? `輪到你出牌！桌上目前是「${game.tablePlay.label}」，也可以按「提示」幫忙挑牌喔！`
            : '大家都 PASS！輪到你自由出牌！';
          tipKind = 'good';
        }
        render();
        scheduleAiIfNeeded();
      }
    }, delay);
  }

  function onPlayerPlay() {
    if (!game || game.turn !== 0 || game.winner >= 0) return;
    const chosen = [...selected];
    const check = validateMove(chosen, { tablePlay: game.tablePlay, mustIncludeClub3: game.firstTurn });
    if (!check.ok) {
      tipText = check.reason;
      tipKind = 'warn';
      render();
      return;
    }
    const act = applyAction(game, 0, chosen);
    if (!act.ok) {
      tipText = act.reason;
      tipKind = 'warn';
      render();
      return;
    }
    selected.clear();
    hintList = [];
    hintIdx = 0;
    tipText = `出了${act.play.label}！`;
    tipKind = '';
    sfx?.play?.('card');
    if (game.winner === 0) {
      render();
      aiTimer = setTimeout(() => finishMatch(true), 650);
      return;
    }
    render();
    scheduleAiIfNeeded();
  }

  function onPlayerPass() {
    if (!game || game.turn !== 0 || game.winner >= 0) return;
    const act = applyAction(game, 0, []);
    if (!act.ok) {
      tipText = act.reason;
      tipKind = 'warn';
      render();
      return;
    }
    selected.clear();
    hintList = [];
    hintIdx = 0;
    tipText = '你選擇 PASS，等下一輪吧！';
    tipKind = '';
    sfx?.play?.('pass');
    render();
    scheduleAiIfNeeded();
  }

  function onPlayerHint() {
    if (!game || game.turn !== 0 || game.winner >= 0) return;
    if (!hintList.length) {
      hintList = getHintMoves(game.hands[0], game.tablePlay, game.firstTurn);
      hintIdx = 0;
    }
    if (!hintList.length) {
      selected.clear();
      tipText = '目前手牌沒有壓得過的組合，可以按「PASS」跳過這一輪喔！';
      tipKind = 'warn';
      render();
      return;
    }
    const pick = hintList[hintIdx % hintList.length];
    hintIdx += 1;
    selected = new Set(pick.cards);
    tipText = `💡 建議出「${pick.label}」（再按一次「提示」可以看下一組）`;
    tipKind = 'good';
    render();
  }

  function renderRulesModal() {
    const card = el('div', 'b2-modal-card');
    card.append(el('h2', 'b2-modal-title', '📖 台灣大老二玩法說明'));
    const ul = el('ul', 'b2-rules-list');
    const lines = [
      '每人發 13 張牌，最先把手牌全部出完的人獲勝！',
      '點數由大到小：2 ＞ A ＞ K ＞ Q ＞ J ＞ 10 ＞ 9 ＞ 8 ＞ 7 ＞ 6 ＞ 5 ＞ 4 ＞ 3。',
      '花色由大到小：♠ 黑桃 ＞ ♥ 紅心 ＞ ♦ 方塊 ＞ ♣ 梅花（♠2 最大、♣3 最小）。',
      '開局由拿到 ♣3 的人先出，第一手一定要包含 ♣3。',
      '合法牌型：單張、對子（同點數比最大花色）、順子（5 張連號：包含 3-4-5-6-7 到 10-J-Q-K-A、A-2-3-4-5、2-3-4-5-6；J-Q-K-A-2 不算順子）、葫蘆（3+2，比三張那組的點數）、鐵支（4+1）、同花順。',
      '順子大小排序：2-3-4-5-6 最大 ＞ A-2-3-4-5 ＞ 10-J-Q-K-A ＞ … ＞ 3-4-5-6-7 最小（同樣順子時，2-3-4-5-6 與 A-2-3-4-5 比 2 的花色，其餘比最大那張牌的花色）。',
      '怪物牌型（可無視牌型直接蓋過）：鐵支可直接壓過任何單張、對子、順子、葫蘆（同為鐵支比四張那組點數）；同花順最大，可壓過所有牌型（包含鐵支，同為同花順照順子大小比）。',
      '不知道怎麼出時，可以點「💡 提示」按鈕讓小幫手幫你亮出建議牌型喔！',
      '賠率規則：初級贏得 1.5 倍（下 100 得 150）、中級 2 倍（下 100 得 200）、高級 3 倍（下 100 得 300）。',
    ];
    for (const ln of lines) ul.append(el('li', '', ln));
    const closeBtn = el('button', 'btn b2-modal-close', '我知道了！');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => { modal = null; render(); });
    card.append(ul, closeBtn);
    return card;
  }

  function renderLeaveModal() {
    const card = el('div', 'b2-modal-card small');
    card.append(
      el('h2', 'b2-modal-title', '確定要中途離開嗎？'),
      el('p', 'b2-modal-body', `這局已經下注 ${bet} 歐巴幣，也算玩了 1 局。現在離開會直接算認輸、失去這 ${bet} 歐巴幣喔！`),
    );
    const row = el('div', 'b2-modal-actions');
    const stay = el('button', 'btn', '繼續打完這局');
    stay.type = 'button';
    stay.addEventListener('click', () => { modal = null; render(); });
    const leave = el('button', 'btn ghost', '認輸並離開');
    leave.type = 'button';
    leave.addEventListener('click', () => finishMatch(false, true));
    row.append(stay, leave);
    card.append(row);
    return card;
  }

  function renderLobby(st) {
    const wrap = el('div', 'b2-lobby');
    const head = el('div', 'b2-lobby-head');
    head.append(
      el('h1', 'b2-title', T.bigTwoTitle || '🃏 大老二撲克牌館'),
      el('div', 'b2-quota', fill(W.quota, { left: st.today.left, played: st.today.played, max: st.today.max, coins: st.coins })),
    );
    wrap.append(head, buildWeekNode(st.today, text));

    // 開局前給小孩看的簡明規則說明卡（可展開／收合，沒玩過的先展開）
    const rulesBox = el('details', 'b2-lobby-rules');
    rulesBox.open = !st.recordsData?.summary?.total; // 玩過的先收起來
    rulesBox.append(el('summary', 'b2-lobby-rules-sum', '📖 規則說明（開局前先看懂！）'));
    const rList = el('ul', 'b2-lobby-rules-list');
    for (const ln of [
      '每人發 13 張牌，最先把手牌出完就贏！拿到 ♣3（梅花 3）的人先出第一手。',
      '點數大小：2 ＞ A ＞ K ＞ Q ＞ J ＞ 10 ＞ … ＞ 3；花色大小：♠ 黑桃 ＞ ♥ 紅心 ＞ ♦ 方塊 ＞ ♣ 梅花。',
      '可出牌型：單張、對子、順子（5 張連號）、葫蘆（3+2）、鐵支（4+1）與同花順（最大！）。',
      '輪到你出牌時，點「💡 提示」就會自動幫你挑出可以壓過桌上的牌喔！',
    ]) {
      rList.append(el('li', '', ln));
    }
    rulesBox.append(rList);
    wrap.append(rulesBox);

    // 1. 選電腦難度
    const diffSec = el('section', 'b2-sec');
    diffSec.append(el('h2', '', '1. 選擇電腦對手程度'));
    const diffGrid = el('div', 'b2-diff-grid');
    for (const key of ['easy', 'medium', 'hard']) {
      const d = cfg.difficulties[key];
      const ex = bigTwoPayout(100, key, rules);
      const b = el('button', 'b2-diff-btn' + (difficulty === key ? ' active' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(difficulty === key));
      b.append(
        el('span', 'b2-diff-name', `${d.icon} ${d.label}`),
        el('span', 'b2-diff-rate', `下 100 得 ${ex.payout}`),
        el('span', 'b2-diff-desc', d.desc || ''),
      );
      b.addEventListener('click', () => { difficulty = key; render(); });
      diffGrid.append(b);
    }
    diffSec.append(diffGrid);
    wrap.append(diffSec);

    // 2. 選下注歐巴幣（100～500，每 100 為單位）
    const betSec = el('section', 'b2-sec');
    betSec.append(el('h2', '', '2. 選擇本局下注歐巴幣'));
    const betRow = el('div', 'b2-bet-row');
    for (const amt of cfg.betOptions) {
      const can = st.coins >= amt;
      const b = el('button', 'b2-bet-btn' + (bet === amt ? ' active' : ''), `${amt} 枚`);
      b.type = 'button';
      b.disabled = !can;
      b.setAttribute('aria-pressed', String(bet === amt));
      b.addEventListener('click', () => { bet = amt; render(); });
      betRow.append(b);
    }
    betSec.append(betRow);

    const preview = bigTwoPayout(bet, difficulty, rules);
    const pv = el('p', 'b2-bet-preview');
    if (st.today.left <= 0) {
      pv.textContent = st.today.open ? T.bigTwoLimit : W.over;
      pv.classList.add('warn');
    } else if (st.coins < cfg.minBet) {
      pv.textContent = fill(T.bigTwoNoCoins || '歐巴幣不夠 {min} 枚喔！先回故事島寫題目賺歐巴幣再來玩吧！', { min: cfg.minBet });
      pv.classList.add('warn');
    } else {
      pv.textContent = `本局下注 ${preview.bet} 歐巴幣 → 贏了領回 ${preview.payout} 歐巴幣（淨賺 +${preview.netGain}），輸了失去 ${preview.bet} 歐巴幣。`;
    }
    betSec.append(pv);
    wrap.append(betSec);

    // 底部動作鈕
    const acts = el('div', 'b2-lobby-actions');
    const go = el('button', 'btn b2-start-btn', '🃏 開始發牌！');
    go.type = 'button';
    go.disabled = st.today.left <= 0 || st.coins < bet;
    go.addEventListener('click', startMatch);
    const rulesBtn = el('button', 'btn ghost', '📖 規則說明');
    rulesBtn.type = 'button';
    rulesBtn.addEventListener('click', () => { modal = 'rules'; render(); });
    const recBtn = el('button', 'btn ghost', '🏆 遊戲成績');
    recBtn.type = 'button';
    recBtn.addEventListener('click', () => { modal = 'records'; render(); });
    const backBtn = el('button', 'btn ghost', '返回遊樂園');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeToPark);
    acts.append(go, rulesBtn, recBtn, ...menuButton(), backBtn);
    wrap.append(acts);
    return wrap;
  }

  function renderOpponent(seat, posCls) {
    const opp = cfg.opponents[seat - 1];
    const d = cfg.difficulties[difficulty];
    const isTurn = game.turn === seat && game.winner < 0;
    const box = el('div', `b2-opp ${posCls}` + (isTurn ? ' turn' : ''));
    const av = el('div', 'b2-opp-av', opp.avatar);
    const info = el('div', 'b2-opp-info');
    info.append(
      el('div', 'b2-opp-name', `${d.icon} ${opp.name}`),
      el('div', 'b2-opp-cards', `🂠 剩 ${game.hands[seat].length} 張`),
    );
    box.append(av, info);

    const last = game.lastAction[seat];
    if (isTurn) {
      box.append(el('span', 'b2-bubble thinking', '思考中…'));
    } else if (last?.type === 'pass') {
      box.append(el('span', 'b2-bubble pass', 'PASS'));
    } else if (last?.type === 'play') {
      box.append(el('span', 'b2-bubble play', last.play.label + '！'));
    }
    return box;
  }

  function renderPlay() {
    const p = bigTwoPayout(bet, difficulty, rules);
    const d = cfg.difficulties[difficulty];
    const wrap = el('div', 'b2-stage');

    // 上方資訊條
    const top = el('header', 'b2-topbar');
    const info = el('div', 'b2-pills');
    info.append(
      el('span', 'b2-pill', weekRound),
      el('span', 'b2-pill diff', `${d.icon} ${d.label}對手`),
      el('span', 'b2-pill stake', `💰 下注 ${p.bet} → 贏得 ${p.payout}`),
    );
    const rightBtns = el('div', 'b2-top-btns');
    const rBtn = el('button', 'btn ghost small', '規則說明');
    rBtn.type = 'button';
    rBtn.addEventListener('click', () => { modal = 'rules'; render(); });
    const lBtn = el('button', 'btn ghost small', '離開');
    lBtn.type = 'button';
    lBtn.addEventListener('click', () => { modal = 'leave'; render(); });
    rightBtns.append(rBtn, lBtn);
    top.append(info, rightBtns);
    wrap.append(top);

    // 牌桌本體
    const table = el('div', 'b2-table');
    table.append(
      renderOpponent(1, 'left'),
      renderOpponent(2, 'top'),
      renderOpponent(3, 'right'),
    );

    // 中央出牌區
    const center = el('div', 'b2-center');
    if (game.tablePlay) {
      const whoName = game.lastPlayer === 0 ? '你' : cfg.opponents[game.lastPlayer - 1].name;
      center.append(el('div', 'b2-table-tag', `${whoName} 出了：${game.tablePlay.label}`));
      const row = el('div', 'b2-table-cards');
      for (const cid of game.tablePlay.cards) row.append(makeCardNode(cid, { mini: true }));
      center.append(row);
    } else {
      center.append(el('div', 'b2-table-empty', game.firstTurn ? '等待 ♣3 開局…' : '自由出牌回合！'));
    }

    const turnTxt = game.winner >= 0
      ? (game.winner === 0 ? '🎉 你贏了！' : `${cfg.opponents[game.winner - 1].name} 先出完牌了！`)
      : (game.turn === 0 ? '✨ 輪到你出牌' : `輪到 ${cfg.opponents[game.turn - 1].name}…`);
    center.append(el('div', 'b2-turn-pill' + (game.turn === 0 && game.winner < 0 ? ' mine' : ''), turnTxt));
    table.append(center);
    wrap.append(table);

    // 提示條
    if (tipText) {
      wrap.append(el('p', 'b2-tip ' + tipKind, tipText));
    }

    // 玩家手牌與操作列
    const dock = el('div', 'b2-dock');
    const handList = sortMode === 'suit' ? sortBySuit(game.hands[0]) : sortByRank(game.hands[0]);
    const handRow = el('div', 'b2-hand');
    for (const cid of handList) {
      const isSel = selected.has(cid);
      handRow.append(makeCardNode(cid, {
        selected: isSel,
        onClick: () => {
          if (game.winner >= 0) return;
          if (selected.has(cid)) selected.delete(cid);
          else selected.add(cid);
          render();
        },
      }));
    }
    dock.append(handRow);

    const ctrl = el('div', 'b2-ctrl');
    const leftTools = el('div', 'b2-left-tools');
    const sortBtn = el('button', 'btn ghost small', sortMode === 'rank' ? '🔀 改依花色排序' : '🔀 改依點數排序');
    sortBtn.type = 'button';
    sortBtn.addEventListener('click', () => { sortMode = sortMode === 'rank' ? 'suit' : 'rank'; render(); });
    const clrBtn = el('button', 'btn ghost small', '取消選牌');
    clrBtn.type = 'button';
    clrBtn.disabled = selected.size === 0;
    clrBtn.addEventListener('click', () => { selected.clear(); render(); });
    leftTools.append(sortBtn, clrBtn);

    const actions = el('div', 'b2-play-acts');
    const myTurn = game.turn === 0 && game.winner < 0;
    const playBtn = el('button', 'btn b2-act-play', '出牌');
    playBtn.type = 'button';
    playBtn.disabled = !myTurn || selected.size === 0;
    playBtn.addEventListener('click', onPlayerPlay);

    const hintBtn = el('button', 'btn b2-act-hint', '💡 提示');
    hintBtn.type = 'button';
    hintBtn.disabled = !myTurn;
    hintBtn.addEventListener('click', onPlayerHint);

    const passBtn = el('button', 'btn ghost b2-act-pass', 'PASS');
    passBtn.type = 'button';
    passBtn.disabled = !myTurn || !game.tablePlay || game.firstTurn;
    passBtn.addEventListener('click', onPlayerPass);

    actions.append(hintBtn, passBtn, playBtn);
    ctrl.append(leftTools, actions);
    dock.append(ctrl);
    wrap.append(dock);
    return wrap;
  }

  function renderEnd(st) {
    const r = lastResult;
    const card = el('div', 'b2-end');
    card.append(el('div', 'b2-end-emoji', r.won ? '🏆' : '🃏'));
    card.append(el('h1', 'b2-end-title', r.won ? '恭喜獲勝！你先出完手牌了！' : (r.forfeit ? '本局已認輸結束' : '差一點點！下次再贏回來！')));

    const summary = el('p', 'b2-end-money ' + (r.won ? 'win' : 'lose'));
    if (r.won) {
      summary.textContent = `${r.diff.icon} ${r.diff.label}挑戰成功！下注 ${r.bet} → 領回 ${r.payout} 歐巴幣（淨賺 +${r.netGain} 歐巴幣）`;
    } else {
      const who = r.winnerSeat > 0 ? cfg.opponents[r.winnerSeat - 1].name : '對手';
      summary.textContent = r.forfeit
        ? `中途離開失去本局下注 -${r.bet} 歐巴幣`
        : `${who} 先出完手牌（你剩 ${r.remaining} 張），失去本局下注 -${r.bet} 歐巴幣`;
    }
    card.append(summary);

    const bal = el('p', 'b2-end-bal', fill(W.quota, { left: st.today.left, played: st.today.played, max: st.today.max, coins: st.coins }));
    card.append(bal);

    const acts = el('div', 'b2-lobby-actions');
    const again = el('button', 'btn b2-start-btn', fill(st.today.left > 0 ? W.again : st.today.open ? W.full : W.over, { left: st.today.left }));
    again.type = 'button';
    again.disabled = st.today.left <= 0 || st.coins < cfg.minBet;
    again.addEventListener('click', () => { screen = 'lobby'; render(); });
    const recBtn = el('button', 'btn ghost', '🏆 看遊戲成績');
    recBtn.type = 'button';
    recBtn.addEventListener('click', () => { modal = 'records'; render(); });
    const backBtn = el('button', 'btn ghost', '返回遊樂園');
    backBtn.type = 'button';
    backBtn.addEventListener('click', closeToPark);
    acts.append(again, recBtn, ...menuButton(), backBtn);
    card.append(acts);
    return card;
  }

  function render() {
    if (!active) return;
    const st = getState();
    const shell = el('div', 'b2-shell');
    if (screen === 'lobby') shell.append(renderLobby(st));
    else if (screen === 'play' && game) shell.append(renderPlay());
    else if (screen === 'end' && lastResult) shell.append(renderEnd(st));

    if (modal) {
      const ov = el('div', 'b2-modal-back');
      if (modal === 'rules') ov.append(renderRulesModal());
      else if (modal === 'records') ov.append(buildRecordsNodes({ recordsData: st.recordsData, text, timeZone, onClose: () => { modal = null; render(); } }));
      else if (modal === 'leave') ov.append(renderLeaveModal());
      ov.addEventListener('click', (e) => { if (e.target === ov) { modal = null; render(); } });
      shell.append(ov);
    }
    root.replaceChildren(shell);
  }

  return {
    open: openLobby,
    close: closeToPark,
    get isOpen() { return active; },
    get inMatch() { return active && screen === 'play' && !!game; },
  };
}
