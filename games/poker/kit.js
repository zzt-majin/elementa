// games/poker/kit.js
// 撲克牌共用外框（2026-12-28，v5.66.0）：規則、選難度、下注、離開、勝負結算、遊戲成績。
// 每一種新的牌只要寫自己的牌桌（makeTable），例如 games/poker/reddots-ui.js；大老二比較早做，用自己的 games/big-two/bigtwo-ui.js。
// 文字全部在 config/text.json 的 gameWorld.cards，一律用 textContent。
import { buildRecordsNodes, buildWeekNode } from '../big-two/bigtwo-ui.js';
import { bigTwoPayout } from '../../engine/gameworld.js';

export const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
};
export const fill = (s, vals = {}) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
export function button(cls, label, onClick, disabled = false) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/**
 * id：牌的代號（config/gameworld.json 的 cards、text.json 的 gameWorld.cards 都用它）
 * makeTable(api)：回傳 { start(difficulty), node(), score(), result(), stop() }
 *   finish 的 result：true 或 'win' 是贏、'back' 是退回下注（抓鬼牌第 2、3 名）、其他是輸
 *   api：{ render, finish(result), later(fn, ms), sfx, opponents, text（這種牌的文字）, conf（這種牌的設定） }
 * getState()：{ coins, today（bigTwoWeekStatus）, recordsData, open（這種牌開放了沒） }
 */
export function createCardGameUI(root, { id, rules, text = {}, timeZone, getState, onMatchStart, onMatchEnd, onMenu, onClose, onOpenChange, sfx = null, makeTable }) {
  const cfg = rules.bigTwo;
  const conf = rules.cards[id];
  const GW = text.gameWorld || {};
  const W = GW.weekend || {};
  const C = GW.cards || {};
  const T = C[id] || {};
  let active = false;
  let screen = ''; // 'lobby' | 'play' | 'end'
  let modal = ''; // '' | 'rules' | 'records' | 'leave'
  let difficulty = cfg.defaultDifficulty;
  let bet = cfg.minBet;
  let round = 1;
  let roundText = '';
  let last = null;
  let timer = null;

  const payoutOf = (amt, diff) => bigTwoPayout(amt, diff, rules, id);
  const stopTimer = () => { clearTimeout(timer); timer = null; };
  const table = makeTable({
    render: () => render(),
    finish: (result) => finish(result),
    /** 等一下再做；離開、結束時自動取消。看規則的時候也先停住 */
    later(fn, ms) {
      stopTimer();
      timer = setTimeout(function run() {
        if (!active || screen !== 'play') return;
        if (modal) { timer = setTimeout(run, 300); return; }
        timer = null;
        fn();
      }, ms);
    },
    sfx: (k) => sfx?.play?.(k),
    opponents: cfg.opponents,
    text: T,
    conf,
  });

  function setOpen(on) {
    if (active === on) return;
    active = on;
    root.hidden = !on;
    onOpenChange?.(on);
    if (!on) { stopTimer(); table.stop(); screen = ''; modal = ''; root.replaceChildren(); }
  }
  /** 打到一半被關掉（例如換帳號）：不結算，下次進來由 main 的 settleAbandonedMatch 算認輸 */
  function close() { setOpen(false); onClose?.(); }
  function toMenu() { setOpen(false); onMenu?.(); }
  function openLobby() {
    stopTimer();
    screen = 'lobby';
    modal = '';
    last = null;
    bet = cfg.minBet;
    setOpen(true);
    render();
  }

  function start() {
    const st = getState();
    if (!st.open || st.today.left <= 0 || st.coins < bet) return;
    round = st.today.nextRound;
    roundText = fill(W.round, { n: st.today.played + 1, max: st.today.max });
    screen = 'play';
    modal = '';
    onMatchStart?.({ game: id, bet, diff: difficulty, round });
    sfx?.play?.('card');
    table.start(difficulty);
    render();
  }

  function finish(result, forfeit = false) {
    if (screen !== 'play') return;
    stopTimer();
    const won = result === true || result === 'win';
    const back = result === 'back';
    const p = payoutOf(bet, difficulty);
    onMatchEnd?.({ game: id, bet: p.bet, diff: p.diff, round, won, back, score: table.score() });
    sfx?.play?.(won ? 'win' : back ? 'card' : 'lose');
    last = { ...p, won, back, forfeit, node: forfeit ? null : table.result(), score: table.score() };
    table.stop();
    screen = 'end';
    modal = '';
    render();
  }

  const show = (m) => () => { modal = m; render(); };

  function lobbyNode(st) {
    const wrap = el('div', 'b2-lobby');
    wrap.append(
      el('h1', 'b2-title', T.title),
      el('div', 'b2-quota', fill(W.quota, { left: st.today.left, played: st.today.played, max: st.today.max, coins: st.coins })),
      buildWeekNode(st.today, text),
    );
    const box = el('details', 'b2-lobby-rules');
    box.open = !st.recordsData.records.some((r) => r.game === id); // 沒玩過這種牌的先展開
    const ul = el('ul', 'b2-lobby-rules-list');
    for (const line of T.short || []) ul.append(el('li', '', line));
    box.append(el('summary', 'b2-lobby-rules-sum', C.shortTitle), ul);
    wrap.append(box);

    const ds = el('section', 'b2-sec');
    const grid = el('div', 'b2-diff-grid');
    for (const key of Object.keys(cfg.difficulties)) {
      const d = cfg.difficulties[key];
      const b = button('b2-diff-btn' + (difficulty === key ? ' active' : ''), undefined, () => { difficulty = key; render(); });
      b.setAttribute('aria-pressed', String(difficulty === key));
      b.append(
        el('span', 'b2-diff-name', `${d.icon} ${d.label}`),
        el('span', 'b2-diff-rate', fill(C.rate, { bet: 100, payout: payoutOf(100, key).payout })),
        el('span', 'b2-diff-desc', conf.desc[key]),
      );
      grid.append(b);
    }
    ds.append(el('h2', '', C.pickLevel), grid);

    const bs = el('section', 'b2-sec');
    const row = el('div', 'b2-bet-row');
    for (const amt of cfg.betOptions) {
      const b = button('b2-bet-btn' + (bet === amt ? ' active' : ''), fill(C.betUnit, { n: amt }), () => { bet = amt; render(); }, st.coins < amt);
      b.setAttribute('aria-pressed', String(bet === amt));
      row.append(b);
    }
    const p = payoutOf(bet, difficulty);
    const warn = !st.open ? T.locked : st.today.left <= 0 ? (st.today.open ? GW.bigTwoLimit : W.over) : st.coins < cfg.minBet ? fill(GW.bigTwoNoCoins, { min: cfg.minBet }) : '';
    bs.append(el('h2', '', C.pickBet), row, el('p', 'b2-bet-preview' + (warn ? ' warn' : ''), warn || fill(T.preview || C.preview, { bet: p.bet, payout: p.payout, net: p.netGain })));
    wrap.append(ds, bs);

    const acts = el('div', 'b2-lobby-actions');
    acts.append(
      button('btn b2-start-btn', C.start, start, !st.open || st.today.left <= 0 || st.coins < bet),
      button('btn ghost', C.rules, show('rules')),
      button('btn ghost', C.records, show('records')),
      button('btn ghost', C.menuBack, toMenu),
      button('btn ghost', C.park, close),
    );
    wrap.append(acts);
    return wrap;
  }

  function playNode() {
    const d = cfg.difficulties[difficulty];
    const p = payoutOf(bet, difficulty);
    const wrap = el('div', 'b2-stage');
    const top = el('header', 'b2-topbar');
    const pills = el('div', 'b2-pills');
    pills.append(
      el('span', 'b2-pill', roundText),
      el('span', 'b2-pill diff', `${d.icon} ${d.label}`),
      el('span', 'b2-pill stake', fill(C.stake, { bet: p.bet, payout: p.payout })),
    );
    const btns = el('div', 'b2-top-btns');
    btns.append(button('btn ghost small', C.rules, show('rules')), button('btn ghost small', C.leave, show('leave')));
    top.append(pills, btns);
    wrap.append(top, ...table.node());
    return wrap;
  }

  function endNode(st) {
    const card = el('div', 'b2-end');
    card.append(
      el('div', 'b2-end-emoji', last.won ? '🏆' : last.back ? '😊' : '🃏'),
      el('h1', 'b2-end-title', last.won ? T.win : last.forfeit ? C.forfeit : last.back ? T.back : T.lose),
    );
    if (last.node) card.append(last.node);
    card.append(
      el('p', 'b2-end-money ' + (last.won ? 'win' : last.back ? 'back' : 'lose'), fill(last.won ? C.moneyWin : last.back ? C.moneyBack : C.moneyLose, { bet: last.bet, payout: last.payout, net: last.netGain })),
      el('p', 'b2-end-bal', fill(W.quota, { left: st.today.left, played: st.today.played, max: st.today.max, coins: st.coins })),
    );
    const acts = el('div', 'b2-lobby-actions');
    acts.append(
      button('btn b2-start-btn', fill(st.today.left > 0 ? W.again : st.today.open ? W.full : W.over, { left: st.today.left }), openAgain, st.today.left <= 0 || st.coins < cfg.minBet),
      button('btn ghost', C.records, show('records')),
      button('btn ghost', C.menuBack, toMenu),
      button('btn ghost', C.park, close),
    );
    card.append(acts);
    return card;
  }
  function openAgain() {
    const coins = getState().coins;
    if (coins < bet) bet = cfg.minBet;
    screen = 'lobby';
    render();
  }

  function modalNode(st) {
    if (modal === 'records') return buildRecordsNodes({ recordsData: st.recordsData, text, timeZone, onClose: show('') });
    if (modal === 'rules') return rulesNode(T, C, show(''));
    const card = el('div', 'b2-modal-card small');
    const row = el('div', 'b2-modal-actions');
    row.append(button('btn', C.stay, show('')), button('btn ghost', C.quit, () => finish(false, true)));
    card.append(el('h2', 'b2-modal-title', C.leaveTitle), el('p', 'b2-modal-body', fill(C.leaveBody, { bet })), row);
    return card;
  }

  function render() {
    if (!active) return;
    const st = getState();
    const old = root.querySelector('.b2-shell');
    const keep = old && old.dataset.screen === screen ? old.scrollTop : 0;
    const shell = el('div', 'b2-shell');
    shell.dataset.screen = screen;
    shell.append(screen === 'play' ? playNode() : screen === 'end' ? endNode(st) : lobbyNode(st));
    if (modal) {
      const back = el('div', 'b2-modal-back');
      back.append(modalNode(st));
      back.addEventListener('click', (e) => { if (e.target === back) show('')(); });
      shell.append(back);
    }
    root.replaceChildren(shell);
    shell.scrollTop = keep;
  }

  return { open: openLobby, close, get isOpen() { return active; }, get inMatch() { return active && screen === 'play'; } };
}

/** 規則說明（選單和牌桌共用） */
export function rulesNode(T, C, onClose) {
  const card = el('div', 'b2-modal-card');
  const ul = el('ul', 'b2-rules-list');
  for (const line of T.rules || []) ul.append(el('li', '', line));
  card.append(el('h2', 'b2-modal-title', T.rulesTitle), ul, button('btn b2-modal-close', C.ok, onClose));
  return card;
}
