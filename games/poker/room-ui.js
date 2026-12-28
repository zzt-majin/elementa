// games/poker/room-ui.js
// Poker Room 選單（2026-12-28，v5.66.0）：選要玩哪一種牌。還沒開放的看得到、可以先看規則，不能玩。
import { el, fill, button, rulesNode } from './kit.js';

/**
 * games：{ bigtwo: { open, close, isOpen }, reddots: … }，照這個順序排
 * isOpenGame(id)：這種牌開放了沒；fromOf(id)：'2027-01-16'（還沒開放的寫在牌子上）
 * getState()：{ coins, today }
 */
export function createPokerRoom(root, { text = {}, games, isOpenGame, fromOf, getState, onOpenChange }) {
  const GW = text.gameWorld || {};
  const C = GW.cards || {};
  let shown = false;
  let rulesOf = '';

  function setShown(on) {
    if (shown === on) return;
    shown = on;
    root.hidden = !on;
    onOpenChange?.(on);
    if (!on) { rulesOf = ''; root.replaceChildren(); }
  }
  function pick(id) { setShown(false); games[id].open(); }

  function render() {
    const st = getState();
    const shell = el('div', 'b2-shell');
    const wrap = el('div', 'b2-lobby');
    wrap.append(
      el('h1', 'b2-title', C.menuTitle),
      el('div', 'b2-quota', fill(GW.weekend?.quota, { left: st.today.left, played: st.today.played, max: st.today.max, coins: st.coins })),
      el('p', 'pk-note', C.menuNote),
    );
    const grid = el('div', 'pk-grid');
    for (const id of Object.keys(games)) {
      const T = C[id] || {};
      const on = isOpenGame(id);
      const card = el('div', 'pk-game' + (on ? '' : ' locked'));
      const fan = el('div', 'pk-fan');
      fan.setAttribute('aria-hidden', 'true');
      for (const c of T.fan || []) fan.append(el('span', /[♥♦]/.test(c) ? 'red' : '', c));
      card.append(fan, el('h2', '', C.names?.[id]), el('p', '', T.intro));
      if (on) card.append(button('btn', C.play, () => pick(id)));
      else {
        const [, m, d] = String(fromOf(id)).split('-').map(Number);
        card.append(el('p', 'pk-lock', fill(C.lockTag, { m, d })), button('btn ghost', C.rules, () => { rulesOf = id; render(); }));
      }
      grid.append(card);
    }
    const acts = el('div', 'b2-lobby-actions');
    acts.append(button('btn ghost', C.park, () => setShown(false)));
    wrap.append(grid, acts);
    shell.append(wrap);
    if (rulesOf) {
      const back = el('div', 'b2-modal-back');
      const off = () => { rulesOf = ''; render(); };
      back.append(rulesNode(C[rulesOf] || {}, C, off));
      back.addEventListener('click', (e) => { if (e.target === back) off(); });
      shell.append(back);
    }
    root.replaceChildren(shell);
  }

  const list = Object.values(games);
  return {
    open() { setShown(true); render(); },
    close() { setShown(false); for (const g of list) if (g.isOpen) g.close(); },
    get isOpen() { return shown || list.some((g) => g.isOpen); },
  };
}
