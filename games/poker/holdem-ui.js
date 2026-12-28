// games/poker/holdem-ui.js
// 德州撲克的牌桌（2026-12-28，v5.67.0）。規則和電腦對手在 engine/holdem.js，外框（下注、規則、結算）在 kit.js。
// 小孩只要會四個按鈕：放棄、過／跟、加碼、提示；現在是什麼牌型由畫面寫出來。
import { cardInfo, SUITS } from '../../engine/bigtwo.js';
import {
  SEATS, createMatch, startHand, optionsOf, act, dealBoard, settleHand, chooseAct, readHand, faceName, inHand, potOf, standings,
} from '../../engine/holdem.js';
import { el, fill, button } from './kit.js';

const OPPONENT_SEATS = Array.from({ length: SEATS - 1 }, (_, i) => i + 1);

function cardNode(id, cls = '') {
  const c = cardInfo(id);
  const node = el('div', 'b2-card th-card ' + (c.red ? 'red' : 'blk') + (cls ? ' ' + cls : ''));
  node.append(el('b', '', c.rankStr), el('i', '', c.suitStr));
  return node;
}

/** 給 createCardGameUI 的 makeTable */
export function createHoldemTable({ render, finish, later, sfx, opponents, text: T, conf }) {
  let g = null;
  let level = 'medium';
  let said = []; // 每個人剛剛做了什麼：{ kind, line }
  let end = null; // 這一手的結果：{ lines, hot }
  let tip = '';
  let fast = false;

  const nameOf = (seat) => (seat === 0 ? T.you : opponents[seat - 1].name);
  const wait = (key) => conf.pace[key] * (fast || g.folded?.[0] ? conf.pace.fast : 1); // 放棄以後自動快一點
  const mine = () => g.phase === 'act' && g.turn === 0;
  const handOf = (seat) => readHand([...g.hole[seat], ...g.board]);
  const kindText = (h) => fill(T.kinds[h.kind], { a: faceName(h.a), b: faceName(h.b), s: SUITS[h.suit] });
  const say = (kind, n) => ({ kind, line: fill(T.said[kind], { n }) });

  function start(difficulty) {
    level = difficulty;
    g = createMatch({ rules: conf.play });
    deal();
  }

  /** 發下一手 */
  function deal() {
    end = null;
    startHand(g);
    said = [];
    for (const s of [g.small, g.big]) said[s] = say('blind', g.bet[s]);
    step();
  }

  /** 看現在該誰、該做什麼 */
  function step() {
    tip = g.folded[0] ? T.tipFold : T.tipWatch;
    if (mine()) {
      const { call } = optionsOf(g);
      tip = call ? fill(T.tipCall, { n: call }) : T.tipCheck;
    } else if (g.phase === 'act') later(() => decide(g.turn, chooseAct(g, g.turn, level).act), wait('think'));
    else if (g.phase === 'deal') later(turnCards, wait('flip'));
    else if (g.phase === 'show') later(showdown, inHand(g).length > 1 ? wait('show') : 0);
  }

  function decide(seat, what) {
    const ev = act(g, seat, what);
    if (!ev) return;
    said[seat] = ev.all ? say('all') : say(ev.act, ev.n);
    sfx(ev.n ? 'chip' : 'pass');
    step();
    render();
  }

  function turnCards() {
    dealBoard(g);
    said = said.map((x) => (x?.kind === 'fold' || x?.kind === 'all' ? x : undefined));
    sfx('card');
    step();
    render();
  }

  function showdown() {
    const r = settleHand(g);
    const hot = r.shown ? r.wins.flatMap((w) => handOf(w.seat).cards) : [];
    const [w] = r.wins;
    let line;
    if (r.wins.length > 1) line = fill(T.evSplit, { list: r.wins.map((x) => fill(T.evShare, { name: nameOf(x.seat), n: x.n })).join(T.join) });
    else if (r.shown) line = fill(T.evWin, { name: nameOf(w.seat), n: w.n, kind: kindText(handOf(w.seat)) });
    else line = fill(T.evWinFold, { name: nameOf(w.seat), n: w.n });
    end = { line, hot, wins: r.wins.map((x) => x.seat), shown: r.shown };
    said = said.map((x) => (x?.kind === 'fold' ? x : undefined));
    tip = g.phase === 'over' ? T.tipOver : T.tipNext;
    sfx('chip');
    render();
  }

  function hint() {
    if (!mine()) return;
    const m = chooseAct(g, 0, 'hint');
    const n = Math.round(m.chance * 10);
    const line = m.act === 'raise' ? T.hintRaise : m.act === 'fold' ? T.hintFold : optionsOf(g).call ? T.hintCall : T.hintCheck;
    tip = fill(line, { n: n || T.few });
    render();
  }

  function seatNode(seat) {
    const opp = opponents[seat - 1];
    const out = !g.hole[seat].length;
    const gone = out || g.folded[seat];
    const box = el('div', 'th-seat' + (g.turn === seat ? ' turn' : '') + (gone ? ' gone' : '') + (end?.wins.includes(seat) ? ' won' : ''));
    const cards = el('div', 'th-mini');
    if (!gone) for (const c of g.hole[seat]) cards.append(end?.shown ? cardNode(c, 'tiny' + (end.hot.includes(c) ? ' hot' : '')) : el('span', 'rd-back th-back'));
    const line = out ? T.out : end?.shown && !gone ? kindText(handOf(seat)) : said[seat]?.line || '';
    box.append(
      el('div', 'th-name', `${opp.avatar} ${opp.name}`),
      el('div', 'th-chips', fill(T.chips, { n: g.chips[seat] })),
      cards,
      el('div', 'th-said' + (said[seat] && !end ? ' ' + said[seat].kind : ''), line),
    );
    return box;
  }

  function centerNode() {
    const box = el('div', 'th-center');
    const info = el('div', 'th-info');
    info.append(el('span', '', fill(T.hand, { n: g.hand, max: g.rules.hands })));
    if (!end) info.append(el('span', '', fill(T.pot, { n: potOf(g) })));
    const board = el('div', 'th-board');
    const hot = end ? end.hot : g.folded[0] ? [] : handOf(0).cards;
    for (let i = 0; i < 5; i++) board.append(i < g.board.length ? cardNode(g.board[i], hot.includes(g.board[i]) ? 'hot' : '') : el('span', 'th-empty'));
    const line = end ? end.line : mine() ? T.yourTurn : g.phase === 'act' ? fill(T.thinking, { name: nameOf(g.turn) }) : g.phase === 'deal' ? T.dealing : T.showing;
    const ev = el('div', 'th-event' + (end ? ' end' : mine() ? ' mine' : ''), line);
    ev.setAttribute('role', 'status');
    box.append(info, board, ev);
    return box;
  }

  function dockNode() {
    const dock = el('div', 'b2-dock th-dock');
    const me = el('div', 'th-me');
    const cards = el('div', 'th-hole');
    const h = handOf(0);
    const hot = end ? end.hot : g.folded[0] ? [] : h.cards;
    for (const c of g.hole[0]) cards.append(cardNode(c, (g.folded[0] ? 'off' : '') + (hot.includes(c) ? ' hot' : '')));
    const side = el('div', 'th-side');
    const top = el('div', 'th-mine');
    top.append(el('b', '', fill(T.myChips, { n: g.chips[0] })));
    if (said[0] && !end) top.append(el('span', 'th-said ' + said[0].kind, said[0].line));
    side.append(top, el('div', 'th-kind', g.folded[0] ? T.kindFold : fill(T.kindNow, { kind: kindText(h) })), el('div', 'th-tip', tip));
    me.append(cards, side);

    const ctrl = el('div', 'th-ctrl');
    const tools = el('div', 'th-tools');
    tools.append(
      button('btn ghost small', fast ? T.slow : T.fast, () => { fast = !fast; render(); }),
      button('btn b2-act-hint', T.hint, hint, !mine()),
    );
    const acts = el('div', 'th-acts');
    if (end) {
      const over = g.phase === 'over';
      acts.append(button('btn b2-act-play', over ? T.finish : T.next, () => {
        if (over) finish(standings(g).some((x) => x.seat === 0 && x.rank === 1));
        else { sfx('card'); deal(); render(); }
      }));
    } else {
      const o = mine() ? optionsOf(g) : { call: 0, raise: 0 };
      const put = (line, n) => (n && n === g.chips[0] ? fill(T.allIn, { n }) : fill(line, { n }));
      acts.append(
        button('btn ghost th-fold', T.fold, () => decide(0, 'fold'), !o.call), // 不用跟的時候按「過」就好，不讓小孩白白放棄
        button('btn th-call', o.call ? put(T.call, o.call) : T.check, () => decide(0, 'call'), !mine()),
        button('btn th-raise', put(T.raise, o.raise || g.rules.raise[g.street]), () => decide(0, 'raise'), !o.raise),
      );
    }
    ctrl.append(tools, acts);
    dock.append(me, ctrl);
    return dock;
  }

  function node() {
    const table = el('div', 'b2-table th-table');
    const seats = el('div', 'th-seats');
    for (const s of OPPONENT_SEATS) seats.append(seatNode(s));
    table.append(seats, centerNode());
    return [table, dockNode()];
  }

  function result() {
    const ol = el('ol', 'rd-result');
    for (const x of standings(g)) {
      const li = el('li', x.seat === 0 ? 'me' : '');
      li.append(el('b', '', fill(T.rank, { n: x.rank })), el('span', '', (x.seat ? opponents[x.seat - 1].avatar + ' ' : '👑 ') + nameOf(x.seat)), el('b', '', fill(T.chips, { n: x.score })));
      ol.append(li);
    }
    return ol;
  }

  return { start, node, result, score: () => (g ? g.chips[0] : 0), stop() { g = null; end = null; said = []; } };
}
