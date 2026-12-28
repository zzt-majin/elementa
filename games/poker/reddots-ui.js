// games/poker/reddots-ui.js
// 撿紅點的牌桌（2026-12-28，v5.66.0）。規則和電腦對手在 engine/reddots.js，外框（下注、規則、結算）在 kit.js。
import { cardInfo } from '../../engine/bigtwo.js';
import {
  createGame, playCard, revealFlip, takeFlip, chooseMove, chooseFlip, matchesOn, needsPick,
  pointsOf, faceOf, partnerOf, scoresOf, standings, cardName,
} from '../../engine/reddots.js';
import { el, fill, button } from './kit.js';

function cardNode(id, { cls = '', onClick = null, unit = '' } = {}) {
  const c = cardInfo(id);
  const pts = pointsOf(id);
  const node = el(onClick ? 'button' : 'div', 'b2-card rd-card' + (c.red ? ' red' : ' blk') + (cls ? ' ' + cls : ''));
  if (onClick) {
    node.type = 'button';
    node.setAttribute('aria-label', c.label + (pts ? ` ${pts}${unit}` : ''));
    node.addEventListener('click', onClick);
  }
  const top = el('span', 'b2-c-corner');
  top.append(el('b', '', c.rankStr), el('i', '', c.suitStr));
  node.append(top);
  if (pts) node.append(el('span', 'rd-pts', pts + unit));
  return node;
}

/** 給 createCardGameUI 的 makeTable */
export function createRedDotsTable({ render, finish, later, sfx, opponents, text: T, conf }) {
  let game = null;
  let level = 'medium';
  let sel = null; // 選了哪一張手牌
  let shown = null; // 剛剛發生的事 { seat, from, card, took, points }；翻牌還沒撿時是 { seat, from:'pile', card, wait }
  let choosing = null; // 翻到的牌有好幾張可以撿：讓小孩選
  let tip = '';
  let fast = false;

  const nameOf = (seat) => (seat === 0 ? T.you : opponents[seat - 1].name);
  const wait = (key) => conf.pace[key] * (fast ? conf.pace.fast : 1);
  const mine = () => game.turn === 0 && game.phase === 'play' && !shown;
  const pairText = (card) => { const f = faceOf(card); return f < 10 ? fill(T.sum, { a: f, b: partnerOf(f) }) : fill(T.same, { a: cardInfo(card).rankStr }); };

  function start(difficulty) {
    game = createGame();
    level = difficulty;
    sel = null;
    shown = null;
    choosing = null;
    tip = game.turn === 0 ? T.tipFirst : fill(T.tipWait, { name: nameOf(game.turn) });
    nextTurn(true);
  }

  function nextTurn(first = false) {
    shown = null;
    sel = null;
    if (game.phase === 'over') {
      const won = standings(game).some((x) => x.seat === 0 && x.rank === 1);
      later(() => finish(won), 600);
      return;
    }
    if (game.turn === 0) { if (!first) tip = T.tipTurn; return; }
    if (!first) tip = '';
    later(() => {
      const m = chooseMove(game, game.turn, level);
      afterPlay(playCard(game, game.turn, m.card, m.pick));
    }, wait('think'));
  }

  function afterPlay(ev) {
    shown = ev;
    tip = '';
    sel = null;
    sfx(ev.took === null ? 'pass' : 'card');
    render();
    later(flip, wait('show'));
  }

  function flip() {
    const { card, options } = revealFlip(game);
    shown = { seat: game.turn, from: 'pile', card, wait: true };
    sfx('card');
    if (game.turn === 0 && needsPick(options)) {
      choosing = options;
      tip = T.tipPick;
      render();
      return; // 等小孩點桌上的牌
    }
    render();
    later(() => settleFlip(chooseFlip(options, game.turn === 0 ? 'medium' : level)), wait('flip'));
  }

  function settleFlip(pick) {
    choosing = null;
    tip = '';
    shown = takeFlip(game, pick);
    sfx(shown.took === null ? 'pass' : 'card');
    render();
    later(() => { nextTurn(); render(); }, wait('show'));
  }

  function choose(card) {
    if (!mine()) return;
    sel = sel === card ? null : card;
    const options = sel === null ? [] : matchesOn(game.table, sel);
    tip = sel === null ? T.tipTurn : needsPick(options) ? T.tipPick : options.length ? pairText(sel) + T.tipTake : fill(T.tipNone, { card: cardName(sel) });
    render();
  }
  function tapTable(card) {
    if (choosing) { if (choosing.includes(card)) settleFlip(card); return; }
    if (mine() && sel !== null && matchesOn(game.table, sel).includes(card)) afterPlay(playCard(game, 0, sel, card));
  }
  function hint() {
    if (!mine()) return;
    const m = chooseMove(game, 0, 'medium');
    sel = m.card;
    tip = m.pick === null ? fill(T.hintNone, { card: cardName(m.card) }) : fill(T.hintTake, { card: cardName(m.card), pick: cardName(m.pick), n: m.gain });
    render();
  }

  function seatNode(seat, pos) {
    const opp = opponents[seat - 1];
    const turn = game.turn === seat && game.phase !== 'over';
    const box = el('div', `b2-opp ${pos}` + (turn ? ' turn' : ''));
    const info = el('div', 'b2-opp-info');
    info.append(el('div', 'b2-opp-name', opp.name), el('div', 'b2-opp-cards', fill(T.seat, { score: scoresOf(game)[seat], n: game.hands[seat].length })));
    box.append(el('div', 'b2-opp-av', opp.avatar), info);
    return box;
  }

  /** 中間上面那一條：誰出了什麼、撿到幾分 */
  function eventNode() {
    const row = el('div', 'rd-event');
    if (!shown) {
      row.append(el('span', 'rd-event-text', game.phase === 'over' ? T.over : game.turn === 0 ? T.yourTurn : fill(T.thinking, { name: nameOf(game.turn) })));
      return row;
    }
    const vals = { name: nameOf(shown.seat), card: cardName(shown.card), n: shown.points };
    const cards = el('div', 'rd-event-cards');
    cards.append(cardNode(shown.card, { cls: 'mini', unit: T.unit }));
    if (shown.took !== null && shown.took !== undefined) cards.append(el('i', '', '＋'), cardNode(shown.took, { cls: 'mini', unit: T.unit }));
    const line = shown.wait ? T.evFlip : shown.took === null ? (shown.from === 'pile' ? T.evFlipLeave : T.evLeave) : shown.points ? T.evTake : T.evTakeZero;
    row.append(cards, el('span', 'rd-event-text' + (shown.points ? ' good' : ''), fill(line, vals)));
    return row;
  }

  function node() {
    const table = el('div', 'b2-table rd-table');
    table.append(seatNode(1, 'left'), seatNode(2, 'top'), seatNode(3, 'right'));
    const center = el('div', 'b2-center rd-center');
    const hot = choosing || (sel !== null && mine() ? matchesOn(game.table, sel) : []);
    const row = el('div', 'rd-board');
    for (const c of game.table) {
      const on = hot.includes(c);
      const fresh = shown && !shown.wait && shown.took === null && shown.card === c;
      row.append(cardNode(c, { cls: 'mini' + (on ? ' hot' : '') + (fresh ? ' fresh' : ''), onClick: on ? () => tapTable(c) : null, unit: T.unit }));
    }
    if (!game.table.length) row.append(el('span', 'b2-table-empty', T.emptyTable));
    const pile = el('div', 'rd-pile');
    pile.append(el('span', 'rd-back'), el('span', '', fill(T.pile, { n: game.pile.length })));
    const mid = el('div', 'rd-mid');
    mid.append(pile, row);
    center.append(eventNode(), mid);
    table.append(center);

    const dock = el('div', 'b2-dock');
    const head = el('div', 'rd-me');
    head.append(el('b', '', fill(T.myScore, { n: scoresOf(game)[0] })), el('span', 'b2-tip' + (tip ? ' good' : ''), tip || T.tipWatch));
    const hand = el('div', 'b2-hand rd-hand');
    for (const c of game.hands[0]) {
      const b = cardNode(c, { cls: c === sel ? 'sel' : '', onClick: () => choose(c), unit: T.unit });
      b.setAttribute('aria-pressed', String(c === sel));
      hand.append(b);
    }
    const options = sel === null ? [] : matchesOn(game.table, sel);
    const ask = needsPick(options);
    const ctrl = el('div', 'b2-ctrl');
    const left = el('div', 'b2-left-tools');
    left.append(button('btn ghost small', fast ? T.slow : T.fast, () => { fast = !fast; render(); }));
    const acts = el('div', 'b2-play-acts');
    acts.append(
      button('btn b2-act-hint', T.hint, hint, !mine()),
      button('btn b2-act-play', ask ? T.pick : options.length || sel === null ? T.take : T.put, () => afterPlay(playCard(game, 0, sel)), !mine() || sel === null || ask),
    );
    ctrl.append(left, acts);
    dock.append(head, hand, ctrl);
    return [table, dock];
  }

  function result() {
    const ol = el('ol', 'rd-result');
    for (const x of standings(game)) {
      const li = el('li', x.seat === 0 ? 'me' : '');
      li.append(el('b', '', fill(T.rank, { n: x.rank })), el('span', '', (x.seat ? opponents[x.seat - 1].avatar + ' ' : '👑 ') + nameOf(x.seat)), el('b', '', x.score + T.unit));
      ol.append(li);
    }
    return ol;
  }

  return { start, node, result, score: () => (game ? scoresOf(game)[0] : 0), stop() { game = null; shown = null; choosing = null; sel = null; } };
}
