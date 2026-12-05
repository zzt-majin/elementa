// world/rps-ui.js
// 海邊女神猜拳的畫面（2026-12-05）：女神接住飛盤後問「要不要猜拳」→ 上方比分、點剪刀／石頭／布、女神同時出拳 → 贏了拿飛盤／輸了再來一次。
// 規則（誰贏、比分、先贏幾局、這次的獎品）在 engine/rps.js，數字在 config/toys.json 的 rps，文字在 config/text.json 的 toys。
// 這裡只管畫面；贏了記到建設本由 world/main.js 做（onWin）。所有文字都用 textContent，不會被當成 HTML。
import { HANDS, startMatch, playRound, randomHand, bestOf } from '../engine/rps.js';
import { nthZh } from '../engine/diary.js';
import { itemPicture } from './equip.js';

const NS = 'http://www.w3.org/2000/svg';
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
}
function svgEl(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** 三種拳的圖（自己畫的）：石頭＝握拳、布＝張開的手、剪刀＝比 V；'?' 是還沒出 */
export function handPicture(hand, size = 64) {
  const svg = svgEl('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true', class: 'rps-pic' });
  const skin = '#ffd9c2';
  const line = '#c98b6b';
  const st = { fill: skin, stroke: line, 'stroke-width': 2.5, 'stroke-linejoin': 'round' };
  const finger = (x, y, w, h) => svgEl('rect', { x, y, width: w, height: h, rx: w / 2, ...st });
  if (hand === 'rock') {
    svg.append(
      svgEl('rect', { x: 14, y: 22, width: 36, height: 30, rx: 13, ...st }),
      svgEl('path', { d: 'M22 23v8M30 22v9M38 22v9M46 25v7', stroke: line, 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' }),
      svgEl('rect', { x: 9, y: 32, width: 14, height: 10, rx: 5, ...st }),
    );
  } else if (hand === 'paper') {
    svg.append(
      finger(16, 10, 7, 26), finger(24, 6, 7, 28), finger(32, 7, 7, 27), finger(40, 11, 7, 24),
      svgEl('rect', { x: 15, y: 28, width: 33, height: 26, rx: 12, ...st }),
      svgEl('path', { d: 'M15 40 L6 30 C4 27 8 24 11 26 L18 33', ...st }),
    );
  } else if (hand === 'scissors') {
    svg.append(
      svgEl('rect', { x: 19, y: 6, width: 8, height: 30, rx: 4, transform: 'rotate(-12 23 36)', ...st }),
      svgEl('rect', { x: 32, y: 6, width: 8, height: 30, rx: 4, transform: 'rotate(12 36 36)', ...st }),
      svgEl('rect', { x: 15, y: 30, width: 34, height: 24, rx: 11, ...st }),
      svgEl('path', { d: 'M24 38c4 2 10 2 16 0', stroke: line, 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' }),
    );
  } else {
    svg.append(
      svgEl('circle', { cx: 32, cy: 32, r: 26, fill: '#e9f6fb', stroke: '#7cc8f0', 'stroke-width': 3 }),
      Object.assign(svgEl('text', { x: 32, y: 43, 'text-anchor': 'middle', 'font-size': 32, 'font-weight': 900, fill: '#3a8fb8' }), { textContent: '?' }),
    );
  }
  return svg;
}

/**
 * root：放畫面的地方；text：config/text.json 的 toys；rules：engine/rps.js 的 rpsRules()。
 * 回傳 { open, close, isOpen }
 */
export function createRpsUI({ root, text = {}, rules = {} }) {
  let back = null;
  let timers = [];
  let done = null;
  const later = (fn, sec) => { const id = setTimeout(fn, Math.max(0, sec) * 1000); timers.push(id); };
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers = []; };

  function finish() {
    if (!back) return;
    clearTimers();
    back.remove();
    back = null;
    const cb = done;
    done = null;
    cb?.();
  }

  /**
   * 打開：challenge 是 engine/rps.js 的 challengeOf()（item 這次的獎品代號、wins 先贏幾局）；
   * items：裝備的資料（找獎品的名字和圖）；onWin(code)：贏了有獎品（馬上叫，記到建設本）；onClose()：畫面關掉（女神把飛盤丟回來）。
   * rand：女神出拳用的亂數（檢查時可以換）
   */
  function open({ challenge, items = [], onWin = () => {}, onClose = () => {}, rand = Math.random }) {
    if (back) finish();
    const T = text;
    const prize = challenge?.item ? items.find((i) => i.code === challenge.item) || null : null;
    const wins = challenge?.wins || 3;
    done = onClose;
    back = el('div', 'intro-back rps-back');
    const box = el('section', 'intro notice rps');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T.rpsTitle || '');
    back.append(box);
    root.append(back);
    let escape = () => finish();
    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); escape(); }
      e.stopPropagation(); // 猜拳時方向鍵、空白鍵、T 不要動到小公主
    });

    function focusFirst() { box.querySelector('button:not([disabled])')?.focus(); }

    // 1. 女神問要不要猜拳
    function ask() {
      const lead = el('p', 'intro-lead rps-say', prize ? T.rpsAsk : T.rpsAskFree);
      const nodes = [el('h2', '', T.rpsTitle), lead];
      if (prize) {
        const pic = el('div', 'rps-prize');
        pic.append(itemPicture(prize, 96), el('b', '', prize.name));
        nodes.push(pic);
      }
      const row = el('div', 'notice-actions');
      const go = el('button', 'btn intro-ok rps-go', T.rpsGo);
      go.type = 'button';
      const no = el('button', 'btn ghost rps-later', T.rpsLater);
      no.type = 'button';
      go.addEventListener('click', () => play());
      no.addEventListener('click', () => finish());
      row.append(go, no);
      nodes.push(row);
      box.replaceChildren(...nodes);
      escape = () => finish();
      focusFirst();
    }

    // 2. 猜拳
    function play() {
      let m = startMatch(wins);
      const vals = { best: nthZh(bestOf(wins)), wins: nthZh(wins), n: wins, item: prize?.name || '' };
      const rule = el('p', 'rps-rule', fill(prize ? T.rpsRule : T.rpsRuleFree, vals));
      const score = el('div', 'rps-score');
      const meName = el('span', 'rps-who', T.rpsMe);
      const herName = el('span', 'rps-who', T.rpsHer);
      const num = el('b', 'rps-num', fill(T.rpsScore, { me: 0, her: 0 }));
      score.append(meName, num, herName);
      const stage = el('div', 'rps-stage');
      const mineBox = el('div', 'rps-hand mine');
      const herBox = el('div', 'rps-hand hers');
      mineBox.append(handPicture('?', 84));
      herBox.append(handPicture('?', 84));
      stage.append(mineBox, el('span', 'rps-vs', 'VS'), herBox);
      const msg = el('p', 'rps-msg', T.rpsPick);
      msg.setAttribute('aria-live', 'polite');
      const btns = el('div', 'rps-btns');
      const buttons = HANDS.map((h) => {
        const b = el('button', 'btn rps-btn');
        b.type = 'button';
        b.dataset.hand = h;
        b.append(handPicture(h, 54), el('span', '', T.rpsHands?.[h] || h));
        b.addEventListener('click', () => pick(h));
        btns.append(b);
        return b;
      });
      const quit = el('button', 'btn ghost rps-quit', T.rpsQuit);
      quit.type = 'button';
      quit.addEventListener('click', () => finish());
      box.replaceChildren(el('h2', '', T.rpsTitle), rule, score, stage, msg, btns, quit);
      escape = () => finish();
      focusFirst();

      let busy = false;
      function pick(mine) {
        if (busy || m.over) return;
        busy = true;
        for (const b of buttons) b.disabled = true;
        const hers = randomHand(rand);
        mineBox.replaceChildren(handPicture(mine, 84), el('span', 'rps-hname', T.rpsHands?.[mine] || ''));
        herBox.replaceChildren(handPicture(hers, 84), el('span', 'rps-hname', T.rpsHands?.[hers] || ''));
        mineBox.className = 'rps-hand mine show';
        herBox.className = 'rps-hand hers show';
        msg.textContent = '';
        later(() => {
          m = playRound(m, mine, hers);
          const r = m.rounds[m.rounds.length - 1].result;
          num.textContent = fill(T.rpsScore, { me: m.me, her: m.her });
          msg.textContent = r === 1 ? T.rpsWinRound : r === -1 ? T.rpsLoseRound : T.rpsTie;
          msg.className = 'rps-msg ' + (r === 1 ? 'win' : r === -1 ? 'lose' : 'tie');
          mineBox.classList.toggle('won', r === 1);
          herBox.classList.toggle('won', r === -1);
          if (m.over) {
            if (m.won && prize) onWin(prize.code); // 贏了馬上記，關掉畫面也不會不見
            later(() => result(m), rules.nextSeconds ?? 1.2);
            return;
          }
          later(() => {
            busy = false;
            for (const b of buttons) b.disabled = false;
            mineBox.className = 'rps-hand mine';
            herBox.className = 'rps-hand hers';
            mineBox.replaceChildren(handPicture('?', 84));
            herBox.replaceChildren(handPicture('?', 84));
            msg.textContent = T.rpsPick;
            msg.className = 'rps-msg';
            focusFirst();
          }, rules.nextSeconds ?? 1.2);
        }, rules.revealSeconds ?? 0.9);
      }
    }

    // 3. 比完了：最後的比分＋贏了拿飛盤／輸了再來一次
    function result(m) {
      const won = m.won;
      const score = el('div', 'rps-score');
      score.append(el('span', 'rps-who', T.rpsMe), el('b', 'rps-num', fill(T.rpsScore, { me: m.me, her: m.her })), el('span', 'rps-who', T.rpsHer));
      const nodes = [el('h2', '', T.rpsTitle), score];
      const row = el('div', 'notice-actions');
      if (won && prize) {
        const pic = el('div', 'rps-prize got');
        pic.append(itemPicture(prize, 110));
        nodes.push(pic, el('p', 'intro-lead rps-say', fill(T.rpsWin, { item: prize.name })));
        const ok = el('button', 'btn intro-ok rps-take', fill(T.rpsTake, { item: prize.name }));
        ok.type = 'button';
        ok.addEventListener('click', () => finish());
        row.append(ok);
      } else if (won) {
        nodes.push(el('p', 'intro-lead rps-say', T.rpsWinFree));
        const ok = el('button', 'btn intro-ok rps-bye', T.rpsBye);
        ok.type = 'button';
        ok.addEventListener('click', () => finish());
        row.append(ok);
      } else {
        nodes.push(el('p', 'intro-lead rps-say', T.rpsLose));
        const again = el('button', 'btn intro-ok rps-again', T.rpsAgain);
        again.type = 'button';
        again.addEventListener('click', () => play());
        const no = el('button', 'btn ghost rps-quit', T.rpsQuit);
        no.type = 'button';
        no.addEventListener('click', () => finish());
        row.append(again, no);
      }
      nodes.push(row);
      box.replaceChildren(...nodes);
      escape = () => finish();
      focusFirst();
    }

    ask();
  }

  return {
    open,
    /** 換小孩、進地圖：直接關掉（贏了的已經記好了） */
    close: () => finish(),
    isOpen: () => !!back,
  };
}
