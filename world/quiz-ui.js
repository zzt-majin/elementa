// world/quiz-ui.js
// 測驗塔的作答畫面和成績畫面。規則全在 engine/quiz.js，這裡只負責畫出來和接按鈕。
// 畫面文字從 config/text.json 的 quiz 區讀；從關卡檔來的文字一律用 textContent，不會被當成 HTML。
import {
  createSession, setAnswer, goTo, answered, blankCount, secondsLeft,
  grade, wrongIndices, createCountdown, mmss, joinTiles,
} from '../engine/quiz.js';
import { speakButtons } from './speech.js';

/**
 * root：放測驗畫面的元素（index.html 的 #quiz）。
 * onResult(result, level)：交卷後呼叫，回傳要顯示的額外資訊（例如 { improved, record }）。
 * onClose()：按「回到測驗塔」時呼叫。
 * onOpenChange(open)：測驗畫面打開或關上時呼叫（3D 場景可以趁這時暫停）。
 * onQuiet(on)：停在有喇叭的題目（聽寫等）時 on=true，讓背景音樂暫停；換到別題、看成績、離開時 false。
 * ruleNote()：回傳作答畫面最上面要寫的規則（歐巴幣怎麼拿），空字串就不顯示；錯題重練不顯示。
 * refresh(level)：按「整關再挑戰」時呼叫，回傳同一關的新題目（出題模組用）；不給就用原來的題目。
 * speaker：world/speech.js 的 createSpeaker()；題目有「語音」時顯示喇叭按鈕（聽寫題只有喇叭，不顯示英文）。
 * prepare(level)：按「整關再挑戰」時，照第幾次打折限時（回傳 { level }），今天寫滿了回傳 { block: true }。
 * 關卡的 meta.tryText（「第 3 次挑戰・限時 6 分 18 秒（9 折）」）會寫在作答畫面上方。
 */
export function createQuizUI(root, { text, settings, onResult, onClose, onOpenChange, onQuiet, refresh, ruleNote, speaker, prepare }) {
  const T = text.quiz;
  const fill = (s, vals) => String(s).replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
  let level = null;
  let session = null;
  let countdown = null;
  let confirm = null; // 'submit' | 'restart' | 'leave'：再按一次才會執行
  let lastResult = null;
  let backLabel = ''; // 成績畫面「回到…」按鈕的字；從學習屋來的測驗會換成「回到學習屋」

  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined) e.textContent = content;
    return e;
  }
  function button(label, cls, onClick, { disabled = false } = {}) {
    const b = el('button', cls, label);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function show(nodes, { quiet = false } = {}) {
    root.replaceChildren(el('div', 'quiz-wrap'));
    root.firstChild.append(...nodes);
    if (root.hidden) { root.hidden = false; onOpenChange?.(true); }
    onQuiet?.(quiet);
  }
  function hide() {
    stopClock();
    speaker?.stop();
    onQuiet?.(false);
    root.hidden = true;
    root.replaceChildren();
    onOpenChange?.(false);
  }
  function stopClock() { if (countdown) { countdown.stop(); countdown = null; } }

  // ---------- 作答 ----------

  function start(lv, { only = null, backLabel: back } = {}) {
    stopClock();
    if (back !== undefined) backLabel = back || '';
    level = lv;
    session = createSession(lv, { only, settings });
    confirm = null;
    drawQuiz();
    countdown = createCountdown(session, {
      tickMs: settings.tickMs,
      onTick: updateClock,
      onEnd: () => finish(true),
    });
  }

  let clockEl = null;
  function updateClock(left) {
    if (!clockEl) return;
    clockEl.textContent = mmss(left);
    clockEl.classList.toggle('low', left <= settings.lowTimeSeconds);
  }

  function drawQuiz({ focus = true } = {}) {
    const n = session.order.length;
    const qi = session.order[session.current];
    const q = level.questions[qi];

    const bar = el('div', 'quiz-bar');
    const title = el('h2', '', level.meta.name);
    if (session.retry) title.append(el('span', 'tag', T.retryTag));
    else if (level.meta.tryText) title.append(el('span', 'tag try-tag', level.meta.tryText));
    clockEl = el('div', 'clock');
    clockEl.setAttribute('role', 'timer');
    clockEl.setAttribute('aria-label', T.timeLeft);
    // 上方右邊：重新開始、離開、交卷，最右邊是計時
    const tools = el('div', 'quiz-tools');
    tools.append(
      button(T.restart, 'btn ghost small', () => ask('restart', () => start(level, { only: session.retry ? session.order : null }))),
      button(T.leave, 'btn ghost small', () => ask('leave', () => { hide(); onClose?.(); })),
      button(T.submit, 'btn submit', trySubmit),
      clockEl,
    );
    bar.append(title, tools);
    updateClock(secondsLeft(session));

    const dots = el('div', 'dots');
    dots.setAttribute('role', 'group');
    dots.setAttribute('aria-label', T.questionNumbers);
    session.order.forEach((k, i) => {
      const d = button(String(i + 1), (answered(session, k) ? 'done ' : '') + (i === session.current ? 'cur' : ''), () => move(i));
      d.setAttribute('aria-label', fill(T.questionN, { n: i + 1 }));
      if (i === session.current) d.setAttribute('aria-current', 'step');
      dots.append(d);
    });

    const card = el('section', 'quiz-card');
    card.append(el('p', 'muted', fill(T.counter, { n: session.current + 1, total: n })), el('p', 'prompt', q.text));
    if (q.image) card.append(picture(q.image, 'quiz-pic'));
    if (q.speech) card.append(speakButtons(speaker, q.speech, text.speech || {}, { again: !!q.speechOnly }));
    let input = null;
    if (q.type === '選擇') {
      const opts = el('div', 'opts');
      q.options.forEach((o, k) => {
        const b = button(o.text, 'opt', () => { setAnswer(session, k); confirm = null; drawQuiz({ focus: false }); focusOption(k); });
        b.setAttribute('aria-pressed', String(session.answers[qi] === k));
        opts.append(b);
      });
      card.append(opts);
    } else if (Array.isArray(q.tiles) && q.tiles.length) {
      card.append(tileBoard(q, qi));
    } else {
      const row = el('div', 'fill');
      const label = el('label', '', T.answerLabel);
      input = el('input');
      input.id = 'quiz-answer';
      label.htmlFor = input.id;
      input.autocomplete = 'off';
      input.spellcheck = false;
      if (q.lang === 'en') {
        // 英語：一般鍵盤，不要自動大寫、自動修正（判分要看小孩自己有沒有大寫）
        input.inputMode = 'text';
        input.lang = 'en';
        input.className = 'en';
        input.setAttribute('autocapitalize', 'off');
        input.setAttribute('autocorrect', 'off');
      } else {
        input.inputMode = 'decimal';
      }
      input.value = session.answers[qi] ?? '';
      input.addEventListener('input', () => {
        setAnswer(session, input.value);
        confirm = null;
        dots.children[session.current].classList.toggle('done', answered(session, qi));
        warnBox.replaceChildren();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); if (session.current < n - 1) move(session.current + 1); }
      });
      row.append(label, input);
      if (q.unit) row.append(el('span', '', q.unit));
      card.append(row);
    }

    const warnBox = el('div', 'warns');
    warnBox.setAttribute('aria-live', 'polite');
    if (confirm === 'submit') warnBox.append(el('p', 'warn', fill(T.blankWarn, { n: blankCount(session) })));
    if (confirm === 'restart') warnBox.append(el('p', 'warn', T.restartWarn));
    if (confirm === 'leave') warnBox.append(el('p', 'warn', T.leaveWarn));

    const nav = el('div', 'quiz-nav');
    const side = el('div', 'side');
    side.append(
      button(T.prev, 'btn ghost', () => move(session.current - 1), { disabled: session.current === 0 }),
      button(T.next, 'btn ghost', () => move(session.current + 1), { disabled: session.current === n - 1 }),
    );
    nav.append(side);

    // 規則（錯 3 題以上…）放在最上面，一開始就看得到
    const note = session.retry ? '' : (ruleNote?.() || '');
    const noteEl = note ? el('p', 'quiz-rule', note) : null;
    // 提醒（還有幾題沒寫、確定要重新開始嗎…）放在按鈕下面，按了馬上看得到
    show([bar, ...(noteEl ? [noteEl] : []), warnBox, dots, card, nav], { quiet: !!q.speech });
    if (focus && input) input.focus();
  }

  // 點字卡：點下面的字卡排到上面，點上面的字卡拿回來；排好的句子就是答案
  function tileBoard(q, qi) {
    if (!session.tilePicks) session.tilePicks = {};
    const picks = session.tilePicks[qi] || (session.tilePicks[qi] = []);
    const update = (focusSel) => {
      setAnswer(session, joinTiles(picks.map((k) => q.tiles[k])));
      confirm = null;
      drawQuiz({ focus: false });
      const f = (focusSel && root.querySelector(focusSel)) || root.querySelector('.tile-bank .tile:not(:disabled)') || root.querySelector('.tile-built');
      f?.focus();
    };
    const box = el('div', 'tiles');
    const built = el('div', 'tile-built');
    built.setAttribute('role', 'group');
    built.setAttribute('aria-label', T.tilesBuilt);
    built.tabIndex = -1;
    if (!picks.length) built.append(el('span', 'tile-empty', T.tilesEmpty));
    picks.forEach((k, i) => {
      const b = button(q.tiles[k], 'tile on', () => { picks.splice(i, 1); update('.tile-built .tile:nth-child(' + (i + 1) + ')'); });
      built.append(b);
    });
    const bank = el('div', 'tile-bank');
    bank.setAttribute('role', 'group');
    bank.setAttribute('aria-label', T.tilesBank);
    q.tiles.forEach((t, k) => {
      const used = picks.includes(k);
      const b = button(t, 'tile' + (/^[.?!,]$/.test(t) ? ' mark' : ''), () => { picks.push(k); update(''); }, { disabled: used });
      b.dataset.k = String(k);
      bank.append(b);
    });
    const tools = el('div', 'tile-tools');
    tools.append(el('span', 'muted', T.tilesHint), button(T.tilesClear, 'btn ghost small', () => { picks.length = 0; update(''); }, { disabled: !picks.length }));
    box.append(el('p', 'tile-label', T.tilesBuilt), built, bank, tools);
    return box;
  }

  function picture(src, cls) {
    const img = el('img', cls);
    img.src = src;
    img.alt = T.picAlt || '';
    img.decoding = 'async';
    return img;
  }

  function focusOption(k) {
    const b = root.querySelectorAll('.opt')[k];
    if (b) b.focus();
  }

  function move(i) {
    if (i < 0 || i >= session.order.length) return;
    goTo(session, i);
    confirm = null;
    drawQuiz();
  }

  function ask(kind, run) {
    if (confirm === kind) { confirm = null; run(); return; }
    confirm = kind;
    drawQuiz({ focus: false });
  }

  function trySubmit() {
    if (settings.warnBlankOnSubmit && blankCount(session) > 0 && confirm !== 'submit') {
      confirm = 'submit';
      drawQuiz({ focus: false });
      return;
    }
    finish(false);
  }

  function finish(timeUp) {
    if (!session || session.finished) return;
    stopClock();
    const result = grade(session, level, { timeUp });
    const extra = onResult?.(result, level) || {};
    lastResult = result;
    drawResult(result, extra);
  }

  // ---------- 成績 ----------

  function drawResult(r, extra) {
    const wrong = wrongIndices(r);
    const bar = el('div', 'quiz-bar');
    const title = el('h2', '', fill(T.resultTitle, { name: level.meta.name }));
    if (r.retry) title.append(el('span', 'tag', T.retryTag));
    bar.append(title);

    const card = el('section', 'quiz-card result');
    const score = el('div', 'score');
    const big = el('div', 'big', String(r.score));
    big.append(el('small', '', ' / ' + r.total));
    let stamp;
    if (r.perfect && !r.retry) stamp = el('div', 'stamp', level.meta.lost ? fill(T.stampLost, { n: level.meta.lost }) : T.stampPass);
    else if (r.perfect) stamp = el('div', 'stamp', T.stampAllFixed);
    else stamp = el('div', 'stamp miss', fill(T.stampMiss, { n: wrong.length }));
    score.append(big, stamp);
    card.append(score);
    card.append(el('p', '', (r.timeUp ? T.timeUp : fill(T.used, { t: mmss(r.used), limit: mmss(r.limit) })) + (r.perfect ? '' : T.readTips)));
    if (!r.retry && extra.record) {
      card.append(el('p', 'muted', extra.improved && !extra.firstTry ? fill(T.newBest, { n: extra.record.best, total: r.total }) : fill(T.best, { n: extra.record.best, total: r.total, t: mmss(extra.record.used) })));
    }
    if (r.retry) card.append(el('p', 'muted', T.retryNotCounted));
    if (extra.rewardText) card.append(el('p', 'reward', extra.rewardText));

    const actions = el('div', 'actions');
    if (wrong.length) actions.append(button(fill(T.retry, { n: wrong.length }), 'btn', () => start(level, { only: wrong })));
    actions.append(
      button(T.again, 'btn ghost', (ev) => {
        let lv = level;
        try { lv = refresh ? refresh(level) || level : level; } catch (err) { console.error(err); }
        const p = prepare ? prepare(lv) : { level: lv };
        if (p?.block) {
          // 今天這一關寫滿了：按鈕變灰，寫「今天這個題型練習夠了…」
          ev.currentTarget.disabled = true;
          if (!card.querySelector('.again-full')) card.append(el('p', 'lock again-full', text.repeat?.full || ''));
          return;
        }
        start(p?.level || lv);
      }),
      button(backLabel || T.back, 'btn ghost', () => { hide(); onClose?.(); }),
    );

    const list = el('ol', 'review');
    r.items.forEach((x, i) => {
      const half = x.credit > 0 && x.credit < 1;
      const li = el('li', x.ok ? 'ok' : half ? 'half' : 'bad');
      const h = el('h3', '', (i + 1) + '. ' + x.question.text);
      if (half) h.append(el('span', 'half-tag', T.halfTag));
      li.append(h);
      if (x.question.image) li.append(picture(x.question.image, 'review-pic'));
      const ans = el('p', 'ans');
      ans.append(T.yourAnswer, el('b', x.ok ? 'g' : half ? 'o' : 'r', x.givenText || T.blank));
      if (x.ok) ans.append('　' + T.correct);
      else ans.append('　' + T.rightAnswer, el('b', 'g', x.rightText));
      li.append(ans);
      // 英語句子：說清楚哪裡不對（只錯大寫或標點得一半）
      const notes = (x.notes || []).map((k) => T.notes?.[k]).filter(Boolean);
      if (notes.length) li.append(el('p', 'note', notes.join(' ')));
      const tip = el('p', 'tip');
      tip.append(el('strong', '', T.tip), '　' + x.question.tip);
      li.append(tip);
      list.append(li);
    });

    show([bar, card, actions, list]);
    root.scrollTop = 0;
    actions.firstChild.focus();
  }

  // 平板切回前景時馬上檢查一次時間，不用等下一次更新
  document.addEventListener('visibilitychange', () => { if (!document.hidden && countdown) countdown.check(); });

  return {
    start,
    close: hide,
    get open() { return !root.hidden; },
    get lastResult() { return lastResult; },
  };
}
