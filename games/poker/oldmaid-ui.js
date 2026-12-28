// games/poker/oldmaid-ui.js
// 抓鬼牌的牌桌（2026-12-28，v5.68.0）。規則和電腦對手在 engine/oldmaid.js，外框（下注、規則、結算）在 kit.js。
// 小孩只要做兩件事：輪到自己就點一張牌背；有人要抽自己的牌時，可以先把一張推高，再按「給他抽」。
import { cardInfo } from '../../engine/bigtwo.js';
import {
  SEATS, GHOST, createGame, targetOf, raise, draw, chooseUp, chooseIndex, upIndexOf, playOut, outcomeOf, standings, sortHand, cardName,
} from '../../engine/oldmaid.js';
import { el, fill, button } from './kit.js';

const OPPONENT_SEATS = Array.from({ length: SEATS - 1 }, (_, i) => i + 1);

/** 給 createCardGameUI 的 makeTable */
export function createOldMaidTable({ render, finish, later, sfx, opponents, text: T, conf }) {
  let g = null;
  let level = 'medium';
  let asking = false; // 有人要抽小孩的牌，等小孩按「給他抽」
  let shown = null; // 剛剛抽了什麼（draw 的結果）
  let tip = '';
  let fast = false;

  const nameOf = (seat) => (seat === 0 ? T.you : opponents[seat - 1].name);
  const wait = (key) => conf.pace[key] * (fast ? conf.pace.fast : 1);
  const mine = () => g.phase === 'draw' && g.turn === 0 && !shown;

  function cardNode(id, { cls = '', onClick = null } = {}) {
    const ghost = id === GHOST;
    const c = ghost ? null : cardInfo(id);
    const node = el(onClick ? 'button' : 'div', 'b2-card th-card ' + (ghost ? 'om-ghost' : c.red ? 'red' : 'blk') + (cls ? ' ' + cls : ''));
    if (onClick) { node.type = 'button'; node.setAttribute('aria-label', cardName(id, T.ghost)); node.addEventListener('click', onClick); }
    if (ghost) node.append(el('i', '', T.ghostIcon), el('b', '', T.ghost));
    else node.append(el('b', '', c.rankStr), el('i', '', c.suitStr));
    return node;
  }

  function start(difficulty) {
    level = difficulty;
    g = createGame();
    next();
    tip = fill(T.tipFirst, { n: g.pairs[0] }) + tip;
  }

  /** 看現在輪到誰 */
  function next() {
    shown = null;
    asking = false;
    if (g.rank[0]) { // 小孩的名次出來了：其他人馬上玩完
      tip = T.tipOver;
      playOut(g, level);
      later(() => finish(outcomeOf(g.rank[0])), 300);
      return;
    }
    const from = targetOf(g);
    if (from === 0) {
      asking = g.hands[0].length > 1;
      tip = fill(asking ? T.tipAsk : T.tipLast, { name: nameOf(g.turn) });
      if (!asking) later(pull, wait('think'));
      return;
    }
    g.up[from] = chooseUp(g.hands[from], level);
    tip = g.turn === 0 ? fill(T.tipDraw, { name: nameOf(from) }) : T.tipWatch;
    if (g.turn !== 0) later(pull, wait('think'));
  }

  /** 電腦抽牌 */
  function pull() {
    const from = targetOf(g);
    after(draw(g, chooseIndex(g.hands[from].length, upIndexOf(g, from), level)));
  }
  function give() {
    if (!asking) return;
    asking = false;
    tip = T.tipWatch;
    later(pull, wait('flip'));
    render();
  }
  function pick(index) {
    if (mine()) after(draw(g, index));
  }
  function after(ev) {
    if (!ev) return;
    shown = ev;
    tip = ev.card === GHOST && ev.seat === 0 ? T.tipGhost : T.tipWatch;
    sfx(ev.mate === null ? 'pass' : 'card');
    render();
    later(() => { next(); render(); }, wait('show'));
  }

  function toggle(card) {
    if (!asking) return;
    raise(g, 0, card);
    tip = fill(g.up[0] === null ? T.tipAsk : T.tipRaised, { name: nameOf(g.turn) });
    render();
  }
  function hint() {
    if (asking) {
      const up = chooseUp(g.hands[0], 'hint');
      g.up[0] = up;
      tip = up === null ? T.hintKeep : level === 'hard' ? T.hintRaiseHard : T.hintRaise;
    } else if (mine()) {
      const from = targetOf(g);
      tip = level === 'hard' ? T.hintAnyHard : upIndexOf(g, from) >= 0 ? T.hintAvoid : T.hintAny;
    }
    render();
  }

  function seatNode(seat) {
    const opp = opponents[seat - 1];
    const n = g.hands[seat].length;
    const out = g.rank[seat] > 0 && !n;
    const turn = g.phase === 'draw' && !shown && g.turn === seat;
    const box = el('div', 'th-seat om-seat' + (turn ? ' turn' : '') + (out ? ' won' : ''));
    const backs = el('div', 'th-mini om-mini');
    for (let i = 0; i < n; i++) backs.append(el('span', 'rd-back th-back'));
    if (out) backs.append(el('span', 'om-star', T.outIcon));
    box.append(
      el('div', 'th-name', `${opp.avatar} ${opp.name}`),
      backs,
      el('div', 'th-chips', out ? fill(T.out, { n: g.rank[seat] }) : fill(T.left, { n })),
    );
    return box;
  }

  /** 剛剛抽到什麼：湊成一對的大家都看得到；沒湊成的只有抽的人和被抽的人知道 */
  function eventNode() {
    const { seat, from, card, mate, out } = shown;
    const know = seat === 0 || from === 0;
    const vals = { name: nameOf(seat), from: nameOf(from), card: cardName(card, T.ghost) };
    const cards = el('div', 'om-cards');
    if (mate !== null) cards.append(cardNode(card, { cls: 'hot' }), cardNode(mate, { cls: 'hot' }));
    else cards.append(know ? cardNode(card) : el('span', 'rd-back om-back'));
    let line = mate !== null ? T.evPair : !know ? T.evDraw : card !== GHOST ? (seat === 0 ? T.evMine : T.evTaken) : seat === 0 ? T.evGhost : T.evGhostGone;
    line = fill(line, vals) + out.map((s) => fill(T.evOut, { name: nameOf(s) })).join('');
    return [cards, el('div', 'th-event' + (out.length || mate !== null || (card === GHOST && from === 0) ? ' end' : ''), line)];
  }

  function centerNode() {
    const box = el('div', 'th-center om-center');
    if (shown) box.append(...eventNode());
    else if (g.phase === 'over') box.append(el('div', 'th-event end', T.over));
    else {
      const from = targetOf(g);
      const fan = el('div', 'om-fan');
      if (from === 0) fan.append(el('span', 'om-point', T.pointIcon));
      else {
        const up = upIndexOf(g, from);
        g.hands[from].forEach((_, i) => {
          const cls = 'rd-back om-back' + (i === up ? ' up' : '');
          if (!mine()) { fan.append(el('span', cls)); return; }
          const b = button(cls + ' pick', undefined, () => pick(i));
          b.setAttribute('aria-label', fill(i === up ? T.pickUp : T.pickOne, { n: i + 1 }));
          fan.append(b);
        });
      }
      box.append(fan, el('div', 'th-event' + (g.turn === 0 || from === 0 ? ' mine' : ''), fill(g.turn === 0 ? T.yourTurn : T.drawing, { name: nameOf(g.turn), from: nameOf(from) })));
    }
    box.lastChild.setAttribute('role', 'status');
    return box;
  }

  function dockNode() {
    const dock = el('div', 'b2-dock th-dock om-dock');
    const head = el('div', 'om-head');
    head.append(el('b', '', fill(T.myLeft, { n: g.hands[0].length })), el('span', 'om-tip', tip));
    const hand = el('div', 'om-hand');
    const fresh = shown?.seat === 0 && shown.mate === null ? shown.card : null;
    for (const c of sortHand(g.hands[0])) {
      const b = cardNode(c, { cls: (g.up[0] === c ? 'sel' : '') + (c === fresh ? ' hot' : ''), onClick: asking ? () => toggle(c) : null });
      if (asking) b.setAttribute('aria-pressed', String(g.up[0] === c));
      hand.append(b);
    }
    const ctrl = el('div', 'th-ctrl');
    const tools = el('div', 'th-tools');
    tools.append(
      button('btn ghost small', fast ? T.slow : T.fast, () => { fast = !fast; render(); }),
      button('btn b2-act-hint', T.hint, hint, !asking && !mine()),
    );
    const acts = el('div', 'th-acts');
    acts.append(button('btn b2-act-play', T.give, give, !asking));
    ctrl.append(tools, acts);
    dock.append(head, hand, ctrl);
    return dock;
  }

  function node() {
    const table = el('div', 'b2-table th-table om-table');
    const seats = el('div', 'th-seats');
    for (const s of OPPONENT_SEATS) seats.append(seatNode(s));
    table.append(seats, centerNode());
    return [table, dockNode()];
  }

  function result() {
    const ol = el('ol', 'rd-result');
    for (const x of standings(g)) {
      const li = el('li', x.seat === 0 ? 'me' : '');
      li.append(el('b', '', fill(T.rank, { n: x.rank })), el('span', '', (x.seat ? opponents[x.seat - 1].avatar + ' ' : '👑 ') + nameOf(x.seat)), el('b', '', x.rank === SEATS ? T.holdGhost : T.safe));
      ol.append(li);
    }
    return ol;
  }

  return { start, node, result, score: () => (g ? g.rank[0] : 0), stop() { g = null; shown = null; asking = false; } };
}
