// world/quiz-ui.js
// 測驗塔的作答畫面和成績畫面。規則全在 engine/quiz.js 與 engine/chinese.js，這裡只負責畫出來和接按鈕。
// 畫面文字從 config/text.json 的 quiz 與 chinese 區讀；從關卡檔來的文字一律用 textContent，不會被當成 HTML。
// 2026-12-02 新增國語島作答介面：系統手寫/鍵盤寫國字、螢幕注音小鍵盤、常用標點快捷鍵、
//   作答前爸媽檢核提醒、系統自動檢核（指定詞/標點/字數）＋ 本機家長 PIN 碼解鎖批改與暫存待檢核。
import {
  createSession, setAnswer, goTo, answered, blankCount, secondsLeft,
  grade, wrongIndices, createCountdown, mmss, joinTiles, isCorrect,
  partitionResultItems, partsOf, partScores, createWrongReview, wrongReviewSecondsLeft,
  confirmWrongItem, wrongReviewProgress, packDraft, resumeDraft,
} from '../engine/quiz.js';
import {
  levelNeedsParentCheck, evaluateForReview, finalizeParentReview,
  createParentPin, createPendingStore,
} from '../engine/chinese.js';
import { speakButtons } from './speech.js';
import { ensureZhuyinFont, appendRubyText, buildZhuyinKeypad, buildPunctBar } from './zhuyin.js';

/**
 * root：放測驗畫面的元素（index.html 的 #quiz）。
 * onResult(result, level)：交卷後呼叫，回傳要顯示的額外資訊（例如 { improved, record }）。
 *   extra.rest（2026-12-25）：{ title, body, go, unlocked, open(backLabel) }，今天寫了好幾次還沒熟練，按鈕上面多一個綠框，「整關再挑戰」放到最後；
 *   go 有字才有「看學習卡」按鈕，按了關掉成績畫面再呼叫 open。
 * onClose()：按「回到測驗塔」時呼叫。
 * onOpenChange(open)：測驗畫面打開或關上時呼叫（3D 場景可以趁這時暫停）。
 * onQuiet(on)：停在有喇叭的題目（聽寫等）時 on=true，讓背景音樂暫停；換到別題、看成績、離開時 false。
 * ruleNote(level)：回傳作答畫面最上面要寫的規則（歐巴幣怎麼拿），空字串就不顯示；錯題重練不顯示。
 * refresh(level)：按「整關再挑戰」時呼叫，回傳同一關的新題目（出題模組用）；不給就用原來的題目。
 * speaker：world/speech.js 的 createSpeaker()；題目有「語音」時顯示喇叭按鈕（聽寫題只有喇叭，不顯示英文）。
 * prepare(level)：按「整關再挑戰」時，照第幾次打折限時（回傳 { level }），今天寫滿了回傳 { block: true }。
 * parentPin / pendingStore / kidOf / onPendingChange：國語造詞造句的家長本機 PIN 驗證與待檢核暫存。
 * remakeRetry(level, wrong)：錯題重練要做的新題目（數學換數字、題庫題選項換位置而且延後，engine/retry.js）；
 *   回傳 null 或不給就照舊（原來的錯題再做一次）。
 * drafts：寫到一半的考卷存在哪裡（2026-12-25）{ level(level, backLabel), state(draft), clear() }；不給就不存。resume(level, draft, backLabel) 接著寫。
 * 戰鬥模式（錯題小怪，2026-12-07 模組 B）：level.meta.battle 有東西時，不計時、一題一題按「確定」、不能回上一題，
 *   最上面放 battle.head(state) 畫的小怪（state：{ hits: [每一題對不對], last: 'hit' | 'miss' | '', total }），
 *   交卷畫面的標題、印章、按鈕照 onResult 回傳的 extra.battle（{ title, stamp, lines, againLabel, again(), backLabel }），
 *   「離開」「回到島上」呼叫 battle.onBack()。文字在 battle.text（confirm、leave、needAnswer）。
 */
export function createQuizUI(root, {
  text, settings, onResult, onClose, onOpenChange, onQuiet, refresh, ruleNote, speaker, prepare, already, remakeRetry,
  retryBonus, parentPin, pendingStore, kidOf, onPendingChange, useCloudParent, verifyParent, drafts, zoom,
}) {
  const T = text.quiz;
  const ZH = text.chinese || {};
  const pinMgr = parentPin || createParentPin(globalThis.localStorage);
  const pendingMgr = pendingStore || createPendingStore(globalThis.localStorage);
  const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
  let level = null;
  let session = null;
  let countdown = null;
  let reviewTimer = null; // 成績畫面錯題閱讀倒數
  let confirm = null; // 'battleBlank'：小怪那一題還沒寫就按確定，寫一行提醒
  let savedAt = 0; // 上次存「寫到一半的考卷」的時間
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
    if (zoom) root.querySelector('.quiz-bar')?.after(zoom.row()); // 放大按鈕（2026-12-28）
    if (root.hidden) { root.hidden = false; onOpenChange?.(true); }
    onQuiet?.(quiet);
  }
  function hide() {
    stopClock();
    stopReviewTimer();
    speaker?.stop();
    onQuiet?.(false);
    root.hidden = true;
    root.replaceChildren();
    onOpenChange?.(false);
  }
  // ---------- 寫到一半的考卷（2026-12-25） ----------
  const writing = () => !!session && !session.finished && !session.battle && !root.hidden;
  function saveDraft() {
    if (!drafts || !writing()) return;
    savedAt = Date.now();
    try { drafts.state(packDraft(session, savedAt)); } catch (err) { console.error(err); }
  }
  function clearDraft() { try { drafts?.clear(); } catch (err) { console.error(err); } }
  // 不小心往下拉、按到上一頁：電腦和安卓的瀏覽器會先問一次
  function guard(e) { if (writing()) { saveDraft(); e.preventDefault(); e.returnValue = ''; } }
  window.addEventListener('beforeunload', guard);
  window.addEventListener('pagehide', saveDraft);

  function stopClock() { if (countdown) { countdown.stop(); countdown = null; } }
  function stopReviewTimer() { if (reviewTimer !== null) { clearInterval(reviewTimer); reviewTimer = null; } }

  // ---------- 作答 ----------

  function start(lv, { only = null, backLabel: back, skipNotice = false } = {}) {
    stopClock();
    stopReviewTimer();
    speaker?.stop();
    if (back !== undefined) backLabel = back || '';
    level = lv;
    if (lv?.meta?.subject === '國語') ensureZhuyinFont();

    // 造詞／造句實戰關：開始計時前先清楚提醒需要爸媽在場輸入 PIN 碼檢核才能領歐巴幣
    if (!only && !skipNotice && !lv?.meta?.battle && levelNeedsParentCheck(lv)) {
      drawParentNotice(lv);
      return;
    }

    session = createSession(lv, { only, settings });
    confirm = null;
    savedAt = 0;
    if (lv?.meta?.battle) {
      // 錯題小怪：不計時
      session.battle = { hits: [], last: '', total: session.order.length };
      drawQuiz();
      return;
    }
    drawQuiz();
    try { drafts?.level(level, backLabel); } catch (err) { console.error(err); }
    saveDraft();
    runClock();
  }
  function runClock() {
    countdown = createCountdown(session, {
      tickMs: settings.tickMs,
      onTick: (left) => { updateClock(left); if (Date.now() - savedAt > 5000) saveDraft(); },
      onEnd: () => finish(true),
    });
  }
  /** 接著寫剛剛寫到一半的考卷；不能接回傳 false */
  function resume(lv, draft, back = '') {
    const s = resumeDraft(draft, lv, { settings });
    if (!s) return false;
    stopClock();
    stopReviewTimer();
    speaker?.stop();
    backLabel = back || '';
    level = lv;
    if (lv.meta.subject === '國語') ensureZhuyinFont();
    session = s;
    confirm = null;
    drawQuiz({ focus: false });
    saveDraft();
    runClock();
    return true;
  }

  /** 開場前提醒：這一關需要爸媽輸入驗證碼檢核語意才能領歐巴幣 */
  function drawParentNotice(lv) {
    const bar = el('div', 'quiz-bar');
    bar.append(el('h2', '', lv.meta.name));
    const card = el('section', 'quiz-card parent-notice');
    card.append(
      el('p', 'pcheck-badge', ZH.badge || '👨‍👩‍👧 需爸媽檢核'),
      el('h3', '', ZH.noticeTitle || '這一關需要爸爸或媽媽檢核才能領歐巴幣喔！'),
      el('p', '', ZH.noticeBody || '寫完造詞和造句後，系統會先幫你檢查指定語詞、標點和字數，再請爸媽輸入「家長 PIN 碼」核對語意通不通順，確認送出後才會發放歐巴幣和寶石。'),
      el('p', 'muted', ZH.noticeTip || '如果爸媽現在剛好在忙，寫完也可以按「先暫存答案」，等爸媽有空再一起打開檢核領獎喔！'),
    );
    const acts = el('div', 'actions');
    acts.append(
      button(ZH.noticeGo || '爸媽在旁邊，開始作答！', 'btn', () => start(lv, { skipNotice: true })),
      button(ZH.noticeBack || '先練習別關', 'btn ghost', () => { hide(); onClose?.(); }),
    );
    card.append(acts);
    show([bar, card]);
    acts.firstChild?.focus();
  }

  let clockEl = null;
  let mockWarn = null;
  const MT = text.exam?.mock || {};
  /** 正在寫（或剛寫完）的是期末模擬考就回傳它的設定；錯題重練不算 */
  const mockOf = () => (level?.meta?.mock && !session?.retry && !level.retryOf ? level.meta.mock : null);
  function updateClock(left) {
    if (!clockEl) return;
    clockEl.textContent = mmss(left);
    clockEl.classList.toggle('low', left <= settings.lowTimeSeconds);
    // 期末模擬考：剩幾分鐘時提醒先把會的寫完
    const mk = mockOf();
    if (mockWarn && mk && left <= mk.warnSec && left > 0) {
      const k = blankCount(session);
      const line = fill(k ? MT.warn : MT.warnDone, { m: mk.warnMin, k });
      if (mockWarn.textContent !== line) mockWarn.textContent = line;
      mockWarn.hidden = false;
    }
  }

  function drawQuiz({ focus = true } = {}) {
    if (savedAt) saveDraft();
    const n = session.order.length;
    const qi = session.order[session.current];
    const q = level.questions[qi];
    const mk = mockOf();
    const seen = (session.seen ||= new Set()); // 看過的題目（模擬考：看過沒寫的題號變黃色）
    seen.add(qi);

    const bar = el('div', 'quiz-bar');
    const title = el('h2', '', level.meta.name);
    if (session.retry) title.append(el('span', 'tag', T.retryTag));
    else if (level.meta.tryText) title.append(el('span', 'tag try-tag', level.meta.tryText));
    const BT = session.battle ? level.meta.battle : null; // 錯題小怪（2026-12-07）
    if (BT) clockEl = null;
    else {
      clockEl = el('div', 'clock');
      clockEl.setAttribute('role', 'timer');
      clockEl.setAttribute('aria-label', T.timeLeft);
    }
    // 上方右邊：重新開始、離開、交卷，最右邊是計時
    const tools = el('div', 'quiz-tools');
    if (BT) tools.append(button(BT.text?.leave || T.leave, 'btn ghost small', () => ask('leave', BT.text?.leaveWarn, () => { const st = { left: true, hits: [...(session?.battle?.hits || [])] }; hide(); BT.onBack?.(st); })));
    else tools.append(
      ...(mk ? [] : [button(T.restart, 'btn ghost small', () => ask('restart', T.restartWarn, () => start(level, { only: session.retry ? session.order : null, skipNotice: true })))]), // 模擬考不能重新開始
      button(T.leave, 'btn ghost small', () => ask('leave', T.leaveWarn, () => { clearDraft(); hide(); onClose?.(); })),
      button(T.submit, 'btn submit', trySubmit),
      clockEl,
    );
    bar.append(title, tools);
    mockWarn = mk ? el('p', 'mock-warn', '') : null;
    if (mockWarn) { mockWarn.hidden = true; mockWarn.setAttribute('aria-live', 'polite'); }
    if (!BT) updateClock(secondsLeft(session));

    const dots = el('div', 'dots');
    dots.setAttribute('role', 'group');
    dots.setAttribute('aria-label', T.questionNumbers);
    session.order.forEach((k, i) => {
      const d = button(String(i + 1), (answered(session, k) ? 'done ' : mk && seen.has(k) && i !== session.current ? 'skip ' : '') + (i === session.current ? 'cur' : ''), () => move(i));
      d.setAttribute('aria-label', fill(T.questionN, { n: i + 1 }));
      if (i === session.current) d.setAttribute('aria-current', 'step');
      dots.append(d);
    });

    const card = el('section', 'quiz-card');
    const isZh = q.lang === 'zh' || level.meta.subject === '國語';
    const promptEl = el('p', 'prompt' + (isZh ? ' zh-prompt' : ''));
    if (isZh) appendRubyText(promptEl, q.text);
    else promptEl.textContent = q.text;
    card.append(el('p', 'muted', fill(T.counter, { n: session.current + 1, total: n })));
    // 一關分好幾種練（長母音：找字、拼法、聽音）：寫現在是哪一種的第幾題
    const seg = BT || session.retry || level.retryOf || level.meta.mix ? null : partsOf(level.questions).find((p) => p.at.includes(qi));
    const segT = seg && T.parts?.kinds?.[seg.part];
    if (segT) card.append(el('p', 'part-tag', fill(T.parts.tag, { ...segT, n: seg.at.indexOf(qi) + 1, total: seg.at.length })));
    // 錯題重練換數字（2026-12-07）：告訴小孩這一題換了什麼
    const remadeText = q.remade === 'shuffle' && q.type !== '選擇' && !Array.isArray(q.tiles) ? T.remade?.again : T.remade?.[q.remade];
    if (remadeText) card.append(el('p', 'remade-tag', remadeText));
    card.append(promptEl);
    if (q.image) card.append(picture(q.image, 'quiz-pic' + (q.widePic ? ' quiz-pic-wide' : '')));
    if (q.speech) {
      card.append(speakButtons(speaker, q.speech, text.speech || {}, {
        again: !!q.speechOnly,
        lang: isZh ? 'zh-TW' : undefined,
      }));
    }

    const warnBox = el('div', 'warns');
    warnBox.setAttribute('aria-live', 'polite');

    let input = null;
    if (q.type === '選擇') {
      const opts = el('div', 'opts');
      q.options.forEach((o, k) => {
        const b = button('', 'opt', () => { setAnswer(session, k); confirm = null; drawQuiz({ focus: false }); focusOption(k); });
        if (isZh) appendRubyText(b, o.text);
        else b.textContent = o.text;
        b.setAttribute('aria-pressed', String(session.answers[qi] === k));
        opts.append(b);
      });
      card.append(opts);
    } else if (Array.isArray(q.tiles) && q.tiles.length) {
      card.append(tileBoard(q, qi));
    } else if (q.lang === 'zh' && q.zhMode === 'zhuyin') {
      // 國語寫注音：上方注音顯示欄＋下方螢幕注音小鍵盤（電腦也可直接鍵盤輸入）
      const row = el('div', 'fill zh-fill');
      const label = el('label', '', ZH.zhuyinLabel || '注音：');
      input = el('input');
      input.id = 'quiz-answer';
      label.htmlFor = input.id;
      input.className = 'zh-zhuyin';
      input.lang = 'zh-Hant';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.placeholder = ZH.zhuyinPlaceholder || '點下方注音鍵盤或直接輸入';
      input.value = session.answers[qi] ?? '';
      const syncZy = (val) => {
        input.value = val;
        setAnswer(session, val);
        confirm = null;
        dots.children[session.current].classList.toggle('done', answered(session, qi));
        warnBox.replaceChildren();
      };
      input.addEventListener('input', () => syncZy(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (BT) battleConfirm(); else if (session.current < n - 1) move(session.current + 1); }
      });
      row.append(label, input);
      card.append(row, buildZhuyinKeypad({
        getValue: () => input.value,
        setValue: syncZy,
        labels: { padLabel: ZH.padLabel, back: ZH.padBack, clear: ZH.padClear },
      }));
    } else if (q.lang === 'zh' && (q.zhMode === 'sentence' || q.zhMode === 'phrase')) {
      // 國語造句／照樣寫短語：寬敞手寫/輸入文字區＋常用中文標點快捷鍵
      const box = el('div', 'zh-write-box');
      const label = el('label', '', ZH.sentenceLabel || '請寫下你的句子：');
      input = el('textarea', 'zh-sentence');
      input.id = 'quiz-answer';
      label.htmlFor = input.id;
      input.rows = 3;
      input.lang = 'zh-Hant';
      input.autocomplete = 'off';
      input.placeholder = q.zhMode === 'phrase'
        ? (ZH.phrasePlaceholder || '用手寫筆或鍵盤寫出短語')
        : (ZH.sentencePlaceholder || '用手寫筆或鍵盤寫出完整句子，記得加標點符號喔！');
      input.value = session.answers[qi] ?? '';
      const syncSent = (val) => {
        input.value = val;
        setAnswer(session, val);
        confirm = null;
        dots.children[session.current].classList.toggle('done', answered(session, qi));
        warnBox.replaceChildren();
      };
      input.addEventListener('input', () => syncSent(input.value));
      box.append(label, input, buildPunctBar({
        label: ZH.punctLabel || '常用標點：',
        onPick: (ch) => {
          const startPos = input.selectionStart ?? input.value.length;
          const endPos = input.selectionEnd ?? input.value.length;
          const next = input.value.slice(0, startPos) + ch + input.value.slice(endPos);
          syncSent(next);
          input.focus();
          try { input.setSelectionRange(startPos + ch.length, startPos + ch.length); } catch { /* 忽略 */ }
        },
      }));
      card.append(box);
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
      } else if (q.lang === 'zh') {
        // 國語寫國字（方案 B）或造詞：平板系統手寫輸入框／一般中文鍵盤
        input.inputMode = 'text';
        input.lang = 'zh-Hant';
        input.className = q.zhMode === 'char' ? 'zh-char' : 'zh-word';
        input.placeholder = q.zhMode === 'char'
          ? (ZH.charPlaceholder || '手寫或輸入國字')
          : (ZH.wordPlaceholder || '寫一個 2～4 字的語詞');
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
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (BT) battleConfirm(); else if (session.current < n - 1) move(session.current + 1); }
      });
      row.append(label, input);
      if (q.unit) row.append(el('span', '', q.unit));
      card.append(row);
    }

    if (confirm === 'battleBlank') warnBox.append(el('p', 'warn', BT?.text?.needAnswer || ''));

    const nav = el('div', 'quiz-nav');
    const side = el('div', 'side');
    side.append(
      button(T.prev, 'btn ghost', () => move(session.current - 1), { disabled: session.current === 0 }),
      button(T.next, 'btn ghost', () => move(session.current + 1), { disabled: session.current === n - 1 }),
    );
    nav.append(side);

    // 規則（錯 3 題以上…）放在最上面，一開始就看得到
    const note = BT ? '' : session.retry ? (level.retryOf ? T.remade?.note || '' : '') : (ruleNote?.(level) || '');
    const noteEl = note ? el('p', 'quiz-rule', note) : null;
    const goalEl = !BT && !session.retry && level.meta.goalText ? el('p', 'quiz-rule quiz-goal', level.meta.goalText) : null; // 想升到精通要多快
    if (BT) {
      // 錯題小怪：上面是小怪和愛心，下面只有「確定」（不能回上一題）
      let head = null;
      try { head = BT.head?.({ ...session.battle }) || null; } catch (err) { console.error(err); }
      const go = el('div', 'quiz-nav battle-nav');
      go.append(button(BT.text?.confirm || T.submit, 'btn submit battle-ok', battleConfirm));
      show([bar, ...(head ? [head] : []), warnBox, card, go], { quiet: !!q.speech });
      if (focus && input && q.zhMode !== 'zhuyin') input.focus();
      return;
    }
    // 提醒（還有幾題沒寫、確定要重新開始嗎…）放在按鈕下面，按了馬上看得到
    show([bar, ...(goalEl ? [goalEl] : []), ...(noteEl ? [noteEl] : []), warnBox, ...(mockWarn ? [mockWarn] : []), dots, card, nav], { quiet: !!q.speech });
    if (focus && input && q.zhMode !== 'zhuyin') input.focus();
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

  /**
   * 交卷、重新開始、離開都先問一次（2026-12-25 小孩反映手機會誤按）：卡片在畫面中間，不會和剛按的按鈕疊在一起；
   * 剛跳出來的半秒按了沒有用，連點兩下也不會直接交卷。時間照樣走，時間到卡片會跟著收掉。
   */
  function ask(kind, body, run) {
    const A = T.ask || {};
    askCard({ title: A[kind + 'Title'], body, keep: A.keep, go: A[kind + 'Go'] }, null, run);
  }
  /** 卡片本身：大按鈕 keep（onKeep，沒給就只是關掉）、小按鈕 go（run） */
  function askCard(c, onKeep, run) {
    root.querySelector('.quiz-ask')?.remove();
    const from = document.activeElement;
    const back = el('div', 'quiz-ask');
    const box = el('section', 'quiz-ask-card');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', c.title || '');
    const openedAt = Date.now();
    const close = () => { back.remove(); if (from?.isConnected) from.focus({ preventScroll: true }); };
    const guarded = (fn) => () => { if (Date.now() - openedAt >= 500) fn(); };
    const keep = button(c.keep || '', 'btn quiz-ask-keep', guarded(() => { close(); onKeep?.(); }));
    const go = button(c.go || '', 'btn ghost quiz-ask-go', guarded(() => { back.remove(); run(); }));
    const row = el('div', 'quiz-ask-row');
    row.append(keep, go);
    box.append(el('h3', '', c.title || ''), el('p', '', c.body || ''), row);
    back.append(box);
    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === keep ? go : keep).focus(); }
    });
    root.append(back);
    keep.focus({ preventScroll: true });
  }

  /** 錯題小怪：這一題按「確定」→ 馬上知道對不對，換下一題；最後一題按了就交卷 */
  function battleConfirm() {
    if (!session?.battle || session.finished) return;
    const qi = session.order[session.current];
    if (!answered(session, qi)) { confirm = 'battleBlank'; drawQuiz({ focus: false }); return; }
    let ok = false;
    try { ok = isCorrect(level.questions[qi], session.answers[qi]); } catch { ok = false; }
    session.battle.hits.push(ok);
    session.battle.last = ok ? 'hit' : 'miss';
    confirm = null;
    if (session.current < session.order.length - 1) {
      goTo(session, session.current + 1);
      drawQuiz();
      return;
    }
    finish(false);
  }

  function trySubmit() {
    if (!session || session.finished) return;
    const n = blankCount(session);
    if (n > 0 && !settings.warnBlankOnSubmit) { finish(false); return; }
    ask('submit', n > 0 ? fill((mockOf() && MT.blankWarn) || T.blankWarn, { n }) : fill(T.doneWarn, { n: session.order.length }), () => finish(false));
  }

  function finish(timeUp) {
    if (!session || session.finished) return;
    stopClock();
    clearDraft();
    // 含有需爸媽檢核題目的關卡：先由系統自動檢查結構／標點／常用詞，再進入家長 PIN 檢核畫面
    if (levelNeedsParentCheck(level)) {
      session.finished = true;
      const review = evaluateForReview(session, level, { timeUp });
      if (review.needsParent) {
        drawParentReview(level, review, { pendingId: null });
        return;
      }
      const result = finalizeParentReview(review, {});
      const extra = onResult?.(result, level) || {};
      lastResult = result;
      drawResult(result, extra);
      return;
    }
    const result = grade(session, level, { timeUp });
    const extra = onResult?.(result, level) || {};
    lastResult = result;
    drawResult(result, extra);
  }

  // ---------- 家長本機 PIN 碼檢核畫面（方案 2） ----------

  function openPendingReview(entry) {
    if (!entry?.level || !entry?.review) return;
    stopClock();
    stopReviewTimer();
    speaker?.stop();
    level = entry.level;
    session = null;
    ensureZhuyinFont();
    drawParentReview(entry.level, entry.review, { pendingId: entry.id });
  }

  function drawParentReview(lv, review, { pendingId = null, unlocked = false, decisions = {}, pinErr = '', showChange = false, busy = false } = {}) {
    const needList = review.items.filter((x) => x.needsParent);
    const decidedCount = needList.filter((x) => decisions[x.index] === true || decisions[x.index] === false).length;
    const allDecided = decidedCount === needList.length;
    const cloudMode = !!(useCloudParent?.() && verifyParent);

    const bar = el('div', 'quiz-bar');
    bar.append(el('h2', '', fill(ZH.reviewTitle || '{name}・家長檢核', { name: lv.meta.name })));

    // 上方解鎖區塊（方案 1：Google 試算表「家長」驗證碼；無雲端後台時自動退回本機 PIN）
    const gate = el('section', 'quiz-card parent-gate');
    if (!unlocked) {
      gate.append(el('p', 'pcheck-badge', cloudMode ? (ZH.cloudLockBadge || '🔒 需輸入家長驗證碼解鎖批改') : (ZH.lockBadge || '🔒 需家長 PIN 碼解鎖批改')));
      const firstTime = !cloudMode && !pinMgr.hasPin();
      gate.append(el('p', '', cloudMode
        ? (ZH.cloudPinDesc || '系統已先檢查指定詞、標點與字數。請爸爸或媽媽輸入 Google 試算表「帳號」工作表裡的「家長」驗證碼，解鎖下方語意批改按鈕：')
        : firstTime
          ? (ZH.pinSetupDesc || '這台裝置尚未設定家長 PIN 碼。請爸爸或媽媽設定一組 4～8 位數字 PIN 碼（只存在這台裝置，用來解鎖造詞／造句批改並發放歐巴幣）：')
          : (ZH.pinEnterDesc || '系統已先檢查指定詞、標點與字數。請爸爸或媽媽輸入家長 PIN 碼，解鎖下方語意批改按鈕：')));

      const form = el('div', 'pin-form');
      const p1 = el('input', 'pin-input');
      p1.type = 'password';
      p1.inputMode = cloudMode ? 'text' : 'numeric';
      p1.maxLength = cloudMode ? 40 : 8;
      p1.autocomplete = 'off';
      p1.disabled = busy;
      p1.placeholder = cloudMode
        ? (ZH.cloudPinPlaceholder || '輸入家長驗證碼')
        : firstTime ? (ZH.pinNewPlaceholder || '輸入 4～8 位數字') : (ZH.pinPlaceholder || '輸入家長 PIN 碼');
      form.append(p1);

      let p2 = null;
      if (firstTime) {
        p2 = el('input', 'pin-input');
        p2.type = 'password';
        p2.inputMode = 'numeric';
        p2.maxLength = 8;
        p2.autocomplete = 'off';
        p2.placeholder = ZH.pinConfirmPlaceholder || '再輸入一次確認';
        form.append(p2);
      }

      const submitPin = async () => {
        if (busy) return;
        if (cloudMode) {
          const val = p1.value.trim();
          if (!val) return;
          drawParentReview(lv, review, { pendingId, unlocked: false, decisions, busy: true });
          const r = await verifyParent(val);
          if (r?.ok) {
            drawParentReview(lv, review, { pendingId, unlocked: true, decisions });
            return;
          }
          const msg = r?.error === 'nopw'
            ? (ZH.cloudErrNopw || '試算表的「帳號」工作表還沒填「家長」驗證碼，請先到試算表加上一列「家長」與密碼，並確認已貼上新版 Code.gs。')
            : r?.error === 'auth'
              ? (ZH.cloudErrAuth || '家長驗證碼不正確，請再試一次（若剛更新功能，請確認 Apps Script 已重新部署最新版 Code.gs）。')
              : (ZH.cloudErrNet || '目前連不上雲端驗證，請檢查網路，或先點下方「先暫存答案」等有網路時再批改！');
          drawParentReview(lv, review, { pendingId, unlocked: false, decisions, pinErr: msg });
          return;
        }
        if (firstTime) {
          if (p1.value.trim() !== p2.value.trim()) {
            drawParentReview(lv, review, { pendingId, unlocked: false, decisions, pinErr: ZH.pinMismatch || '兩次輸入的 PIN 碼不一樣喔！' });
            return;
          }
          const r = pinMgr.setPin(p1.value);
          if (!r.ok) {
            drawParentReview(lv, review, { pendingId, unlocked: false, decisions, pinErr: r.error });
            return;
          }
          drawParentReview(lv, review, { pendingId, unlocked: true, decisions });
        } else {
          if (!pinMgr.verify(p1.value)) {
            drawParentReview(lv, review, { pendingId, unlocked: false, decisions, pinErr: ZH.pinWrong || '家長 PIN 碼不正確，請再試一次。' });
            return;
          }
          drawParentReview(lv, review, { pendingId, unlocked: true, decisions });
        }
      };
      p1.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (p2) p2.focus(); else submitPin(); } });
      p2?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submitPin(); } });
      form.append(button(
        busy ? (ZH.cloudPinBusy || '驗證中…') : firstTime ? (ZH.pinSetupBtn || '設定 PIN 並解鎖') : (ZH.pinUnlockBtn || '解鎖批改'),
        'btn',
        submitPin,
        { disabled: busy },
      ));
      gate.append(form);
      if (pinErr) gate.append(el('p', 'warn', pinErr));

      // 暫存按鈕：如果爸媽剛好不在旁邊，先把妹妹寫好的答案存起來！
      const subActs = el('div', 'actions pin-sub');
      if (!pendingId) {
        subActs.append(button(ZH.savePending || '先暫存答案，等爸媽有空再批改', 'btn ghost', () => {
          pendingMgr.save(kidOf?.() || lv.meta.kid || '', lv, review);
          onPendingChange?.();
          hide();
          onClose?.();
        }));
      } else {
        subActs.append(button(ZH.keepPending || '先返回（保留待檢核）', 'btn ghost', () => { hide(); onClose?.(); }));
      }
      gate.append(subActs);
    } else {
      gate.append(
        el('p', 'pcheck-badge ok', ZH.unlockedBadge || '🔓 家長模式已解鎖'),
        el('p', '', fill(ZH.reviewProgress || '請幫下列 {total} 題確認語意是否通順（已核對 {done} / {total} 題），完成後按下「確認送出成績」就會正式發放歐巴幣！', { done: decidedCount, total: needList.length })),
      );
      const topActs = el('div', 'actions');
      topActs.append(
        button(ZH.confirmSubmit || '確認送出成績並領取獎勵', 'btn', () => {
          const result = finalizeParentReview(review, decisions);
          if (pendingId) {
            pendingMgr.remove(pendingId);
            onPendingChange?.();
          }
          const extra = onResult?.(result, lv) || {};
          lastResult = result;
          drawResult(result, extra);
        }, { disabled: !allDecided }),
      );
      if (!cloudMode) {
        topActs.append(
          button(showChange ? (ZH.cancelChangePin || '取消修改 PIN') : (ZH.changePinBtn || '修改家長 PIN 碼'), 'btn ghost small', () => {
            drawParentReview(lv, review, { pendingId, unlocked: true, decisions, showChange: !showChange });
          }),
        );
      }
      gate.append(topActs);
      if (!cloudMode && showChange) {
        const ch = el('div', 'pin-form pin-change');
        const oldIn = el('input', 'pin-input');
        oldIn.type = 'password'; oldIn.inputMode = 'numeric'; oldIn.maxLength = 8; oldIn.placeholder = ZH.pinOldPlaceholder || '舊 PIN 碼';
        const newIn = el('input', 'pin-input');
        newIn.type = 'password'; newIn.inputMode = 'numeric'; newIn.maxLength = 8; newIn.placeholder = ZH.pinNewPlaceholder || '新 4～8 位數字';
        ch.append(oldIn, newIn, button(ZH.pinSaveNew || '儲存新 PIN', 'btn small', () => {
          const r = pinMgr.changePin(oldIn.value, newIn.value);
          drawParentReview(lv, review, { pendingId, unlocked: true, decisions, showChange: !r.ok, pinErr: r.ok ? (ZH.pinChanged || '已更新這台裝置的家長 PIN 碼！') : r.error });
        }));
        gate.append(ch);
      }
      if (pinErr) gate.append(el('p', pinErr.includes('已更新') ? 'best won' : 'warn', pinErr));
    }

    // 逐題檢視與批改清單
    const list = el('ol', 'review parent-review-list');
    review.items.forEach((x, i) => {
      const dec = decisions[x.index];
      const cls = !x.needsParent
        ? (x.ok ? 'ok' : 'bad')
        : (dec === true ? 'ok' : dec === false ? 'bad' : 'pending');
      const li = el('li', cls);
      const h = el('h3', '');
      appendRubyText(h, (i + 1) + '. ' + x.question.text);
      li.append(h);

      const ans = el('p', 'ans');
      ans.append(T.yourAnswer, el('b', x.givenText ? '' : 'r', x.givenText || T.blank));
      if (!x.needsParent) {
        ans.append('　', el('span', x.ok ? 'auto-tag ok' : 'auto-tag bad', x.ok ? (ZH.autoOk || '✔ 系統已自動通過') : (ZH.autoBad || '✘ 系統判定未通過')));
      }
      li.append(ans);

      // 系統自動檢查明細（指定詞、標點、字數、詞庫）
      if (x.check?.checks?.length) {
        const ul = el('ul', 'zh-checks');
        for (const ck of x.check.checks) {
          ul.append(el('li', ck.ok ? 'ok' : 'bad', (ck.ok ? '✔ ' : '✘ ') + ck.text));
        }
        li.append(ul);
      }

      // 參考範例與寫作提示
      const tip = el('p', 'tip');
      tip.append(el('strong', '', ZH.refLabel || '參考範例：'), ' ' + x.rightText + (x.question.tip ? '\n' + x.question.tip : ''));
      li.append(tip);

      // 家長判定按鈕（解鎖後可點）
      if (x.needsParent) {
        const judge = el('div', 'parent-judge');
        if (!unlocked) {
          judge.append(el('span', 'muted', ZH.waitUnlock || '🔒 解鎖家長 PIN 碼後即可點選通過／再練習'));
        } else {
          const bOk = button(ZH.judgePass || '✔ 語意通過', 'btn small judge-ok' + (dec === true ? ' on' : ''), () => {
            drawParentReview(lv, review, { pendingId, unlocked: true, decisions: { ...decisions, [x.index]: true } });
          });
          const bNo = button(ZH.judgeFail || '✘ 再練習', 'btn ghost small judge-no' + (dec === false ? ' on' : ''), () => {
            drawParentReview(lv, review, { pendingId, unlocked: true, decisions: { ...decisions, [x.index]: false } });
          });
          bOk.setAttribute('aria-pressed', String(dec === true));
          bNo.setAttribute('aria-pressed', String(dec === false));
          judge.append(bOk, bNo);
        }
        li.append(judge);
      }
      list.append(li);
    });

    show([bar, gate, list]);
    if (!unlocked) root.querySelector('.pin-input')?.focus();
  }

  // ---------- 成績 ----------

  function drawResult(r, extra) {
    stopReviewTimer();
    const wrong = wrongIndices(r);
    const { wrong: wrongList, correct: correctList } = partitionResultItems(r);
    const review = createWrongReview(r, { settings });
    const B = level?.meta?.battle ? { ...level.meta.battle, ...(extra.battle || {}) } : null; // 錯題小怪（2026-12-07）
    const bonusCoins = wrong.length && !B ? (Number(retryBonus?.(level)) || 0) : 0;
    const coinName = text.economy?.coinName || '歐巴幣';

    const bar = el('div', 'quiz-bar');
    const title = el('h2', '', B?.title || fill(T.resultTitle, { name: level.meta.name }));
    if (r.retry) title.append(el('span', 'tag', T.retryTag));
    bar.append(title);

    const card = el('section', 'quiz-card result');
    const score = el('div', 'score');
    const mock = !B && !r.retry ? extra.mock || null : null; // 期末模擬考：換算 100 分
    const big = el('div', 'big', String(mock ? mock.points : r.score));
    big.append(el('small', '', mock ? MT.points : ' / ' + r.total));
    let stamp;
    if (B) stamp = el('div', 'stamp' + (r.perfect ? '' : ' miss'), B.stamp || '');
    else if (r.perfect && !r.retry) stamp = el('div', 'stamp', level.meta.lost ? fill(T.stampLost, { n: level.meta.lost }) : T.stampPass);
    else if (r.perfect) stamp = el('div', 'stamp', T.stampAllFixed);
    else stamp = el('div', 'stamp miss', fill(T.stampMiss, { n: wrong.length }));
    score.append(big, stamp);
    card.append(score);

    const timeLine = r.timeUp ? T.timeUp : fill(T.used, { t: mmss(r.used), limit: mmss(r.limit) });
    if (B) for (const line of B.lines || []) card.append(el('p', 'battle-line', line));
    else card.append(el('p', '', timeLine + (r.perfect || review.active ? '' : T.readTips)));
    if (!B && !r.retry && extra.record) {
      card.append(el('p', 'muted', extra.improved && !extra.firstTry ? fill(T.newBest, { n: extra.record.best, total: r.total }) : fill(T.best, { n: extra.record.best, total: r.total, t: mmss(extra.record.used) })));
    }
    if (B) {
      // 錯題小怪：獎勵和說明已經在 B.lines
    } else if (r.retry) {
      if (!r.perfect) card.append(el('p', 'muted', T.retryNeedFix || T.retryNotCounted));
      else if (extra.retryAlreadyGot) card.append(el('p', 'muted', T.retryBonusAlreadyGot || T.retryNotCounted));
      else card.append(el('p', 'muted', T.retryNotCounted));
    } else if (bonusCoins > 0) {
      card.append(el('p', 'muted', fill(T.retryNotCountedWithBonus || '', { coins: bonusCoins, coin: coinName })));
    }
    if (extra.rewardText) card.append(el('p', 'reward', extra.rewardText));
    // 一關分好幾種練：每一種對幾題分開寫，有錯的多一句小提醒（2026-12-25）
    const kinds = B || r.retry || level.retryOf || level.meta.mix ? [] : partScores(r).filter((p) => T.parts?.kinds?.[p.part]);
    if (kinds.length) {
      const ul = el('ul', 'part-scores');
      for (const p of kinds) {
        const k = T.parts.kinds[p.part];
        const all = p.right === p.total;
        const li = el('li', all ? 'ok' : 'no');
        li.append(el('span', '', k.icon), el('strong', '', k.name), el('span', '', fill(all ? T.parts.all : T.parts.some, p)));
        if (!all && k.tip) li.append(el('small', '', fill(T.parts.tip, k)));
        ul.append(li);
      }
      card.append(ul);
    }

    if (mock) {
      const ul = el('ul', 'mock-units');
      for (const u of mock.units) {
        const li = el('li', u.right / u.total >= 0.8 ? 'ok' : 'no');
        const bar2 = el('span', 'mock-bar');
        const fillEl = el('i', '');
        fillEl.style.width = Math.round((u.right / u.total) * 100) + '%';
        bar2.append(fillEl);
        li.append(el('span', '', fill(MT.unit, u)), bar2);
        ul.append(li);
      }
      card.append(ul);
    }

    const guideEl = review.active ? el('p', 'wrong-guide', '') : null;
    if (guideEl) card.append(guideEl);

    // 單題檢視卡片（有錯題時強化對照與解題技巧，並加上「我看懂哪裡錯了」按鈕）
    const ackBtns = [];
    const buildItem = ({ item: x, itemIdx, orderNo }, { isWrong }) => {
      const half = x.credit > 0 && x.credit < 1;
      const isZh = x.question.lang === 'zh' || level.meta.subject === '國語';
      const li = el('li', x.ok ? 'ok' : half ? 'half' : 'bad');
      const h = el('h3', '');
      if (isZh) appendRubyText(h, orderNo + '. ' + x.question.text);
      else h.textContent = orderNo + '. ' + x.question.text;
      if (half) h.append(el('span', 'half-tag', T.halfTag));
      li.append(h);
      if (x.question.image) li.append(picture(x.question.image, 'review-pic' + (x.question.widePic ? ' review-pic-wide' : '')));
      if (x.question.speech && speaker) {
        li.append(speakButtons(speaker, x.question.speech, text.speech || {}, {
          lang: isZh ? 'zh-TW' : undefined,
        }));
      }
      if (isWrong) {
        const cmp = el('div', 'ans-compare');
        const yours = el('div', 'ans-box yours ' + (half ? 'half' : 'bad'));
        yours.append(el('span', 'ans-lbl', T.yourAnswer), el('b', half ? 'o' : 'r', x.givenText || T.blank));
        const right = el('div', 'ans-box right');
        right.append(el('span', 'ans-lbl', T.rightAnswer), el('b', 'g', x.rightText));
        cmp.append(yours, right);
        li.append(cmp);
      } else {
        const ans = el('p', 'ans');
        ans.append(T.yourAnswer, el('b', 'g', x.givenText || T.blank), '　' + T.correct);
        li.append(ans);
      }
      // 英語句子：說清楚哪裡不對（只錯大寫或標點得一半）
      const notes = (x.notes || []).map((k) => T.notes?.[k]).filter(Boolean);
      if (notes.length) li.append(el('p', 'note', notes.join(' ')));
      const tip = el('p', 'tip' + (isWrong ? ' tip-wrong' : ''));
      tip.append(el('strong', '', T.tip), '　' + x.question.tip);
      li.append(tip);

      if (isWrong && review.active) {
        const row = el('div', 'review-ack-row');
        const ack = button('', 'btn review-ack', () => {
          if (confirmWrongItem(review, itemIdx)) syncReviewUI({ fromClickIdx: itemIdx });
        }, { disabled: true });
        row.append(ack);
        li.append(row);
        ackBtns.push({ itemIdx, li, btn: ack });
      }
      return li;
    };

    const rest = !B && !r.retry ? extra.rest || null : null;
    let againBlocked = false;
    const actions = el('div', 'actions');
    const actionBtns = [];
    let retryBtn = null;
    if (wrong.length && !B) {
      // 錯題重練換數字（2026-12-07）：先做好新的題目，按鈕上的題數照新的算（可能多 1 題暖身題）
      let retryLv = null;
      try { retryLv = remakeRetry ? remakeRetry(level, wrong) : null; } catch (err) { console.error(err); retryLv = null; }
      if (retryLv && !retryLv.questions?.length) retryLv = null;
      const retryN = retryLv ? retryLv.questions.length : wrong.length;
      const retryLabel = bonusCoins > 0
        ? fill(T.retryWithBonus || T.retry, { n: retryN, coins: bonusCoins, coin: coinName })
        : fill(T.retry, { n: retryN });
      retryBtn = button(retryLabel, 'btn retry-main', () => (retryLv
        ? start(retryLv, { only: retryLv.questions.map((_, i) => i), skipNotice: true })
        : start(level, { only: wrong, skipNotice: true })));
      actions.append(retryBtn);
      actionBtns.push(retryBtn);
    }
    const againBtn = B || mock ? null : // 模擬考一天 1 次
       button(T.again, 'btn ghost', () => {
      const n = already?.(level); // 已經全對了：先提醒去補不熟的（2026-12-26）
      if (n) askCard({ title: n.title, body: n.body, keep: n.ok, go: n.cancel }, () => { hide(); n.go(); }, again); else again();
    });
    const again = () => {
      let lv = level;
      try { lv = refresh ? refresh(level) || level : level; } catch (err) { console.error(err); }
      const p = prepare ? prepare(lv) : { level: lv };
      if (p?.block) {
        // 今天這一關寫滿了：按鈕變灰，寫「今天這個題型練習夠了…」
        againBlocked = true;
        againBtn.disabled = true;
        const targetBox = footerEl || card;
        if (!targetBox.querySelector('.again-full')) targetBox.append(el('p', 'lock again-full', text.repeat?.full || ''));
        return;
      }
      start(p?.level || lv);
    };
    const backBtn = button(B ? B.backLabel || T.back : backLabel || T.back, 'btn ghost', () => { hide(); if (B) B.onBack?.(); else onClose?.(); });
    if (B) {
      // 錯題小怪打輸：看懂錯題以後「再挑戰一次」（換新題目）
      if (B.againLabel && typeof B.again === 'function') {
        retryBtn = button(B.againLabel, 'btn retry-main', () => { let nl = null; try { nl = B.again(); } catch (err) { console.error(err); } if (nl) start(nl); });
        actions.append(retryBtn);
        actionBtns.push(retryBtn);
      }
      actions.append(backBtn);
      actionBtns.push(backBtn);
    } else {
      // 今天寫了好幾次還沒熟練：「整關再挑戰」放到最後（還是可以按）
      actions.append(...(rest ? [backBtn, againBtn] : [againBtn, backBtn]).filter(Boolean));
      actionBtns.push(...[againBtn, backBtn].filter(Boolean));
    }
    let restEl = null;
    if (rest) {
      restEl = el('div', 'rest-tip');
      restEl.append(el('strong', '', rest.title), el('p', '', rest.body));
      if (rest.go) {
        const goBtn = button(rest.go, 'btn', () => { const back = backLabel || T.back; hide(); rest.open(back); });
        restEl.append(goBtn);
        actionBtns.push(goBtn);
      }
    }

    let footerEl = null;
    let lockHintEl = null;
    const nodes = [bar, card];

    if (wrongList.length > 0) {
      // 有錯題：錯題置頂 → 答對題預設折疊 → 行動按鈕放在最下方
      nodes.push(el('h3', 'review-heading', fill(T.wrongSectionTitle || '先看看錯的這 {n} 題', { n: wrongList.length })));
      const wrongUl = el('ol', 'review review-wrong');
      wrongList.forEach((entry) => wrongUl.append(buildItem(entry, { isWrong: true })));
      nodes.push(wrongUl);

      if (correctList.length > 0) {
        const correctUl = el('ol', 'review review-correct');
        correctList.forEach((entry) => correctUl.append(buildItem(entry, { isWrong: false })));
        correctUl.hidden = true;
        const toggleBtn = button(
          fill(T.correctToggleShow || '▾ 展開答對的 {n} 題', { n: correctList.length }),
          'btn ghost small correct-toggle',
          () => {
            const open = correctUl.hidden;
            correctUl.hidden = !open;
            toggleBtn.textContent = fill(
              open ? (T.correctToggleHide || '▴ 收起答對的 {n} 題') : (T.correctToggleShow || '▾ 展開答對的 {n} 題'),
              { n: correctList.length },
            );
            toggleBtn.setAttribute('aria-expanded', String(open));
          },
        );
        toggleBtn.setAttribute('aria-expanded', 'false');
        nodes.push(toggleBtn, correctUl);
      }

      footerEl = el('section', 'quiz-card result-footer');
      if (review.active) {
        lockHintEl = el('p', 'review-lock-hint', '');
        footerEl.append(lockHintEl);
      }
      if (restEl) footerEl.append(restEl);
      footerEl.append(actions);
      nodes.push(footerEl);
    } else {
      // 全對：沒有門檻，行動按鈕直接放在分數卡下方
      if (restEl) nodes.push(restEl);
      nodes.push(actions);
      const list = el('ol', 'review');
      correctList.forEach((entry) => list.append(buildItem(entry, { isWrong: false })));
      nodes.push(list);
    }

    let wasUnlocked = !review.active;
    function syncReviewUI({ fromClickIdx } = {}) {
      if (!review.active) return;
      const leftSec = wrongReviewSecondsLeft(review);
      const prog = wrongReviewProgress(review);

      if (guideEl) {
        guideEl.textContent = prog.unlocked
          ? fill(T.wrongAllChecked || '', { total: prog.total })
          : fill(T.wrongProgress || '', { total: prog.total, done: prog.done });
        guideEl.classList.toggle('done', prog.unlocked);
      }

      for (const a of ackBtns) {
        const checked = !!review.checked[a.itemIdx];
        a.li.classList.toggle('checked', checked);
        a.btn.classList.toggle('done', checked);
        if (checked) {
          a.btn.textContent = T.reviewConfirmed || '✔ 已看懂';
          a.btn.disabled = true;
        } else if (leftSec > 0) {
          a.btn.textContent = fill(T.reviewWait || '⏳ 先看 {s} 秒…', { s: leftSec });
          a.btn.disabled = true;
        } else {
          a.btn.textContent = T.reviewConfirm || '✔ 我看懂哪裡錯了';
          a.btn.disabled = false;
        }
      }

      if (lockHintEl) {
        lockHintEl.textContent = prog.unlocked
          ? (rest?.unlocked || T.reviewUnlocked || '')
          : fill(T.reviewLocked || '', { n: prog.remaining });
        lockHintEl.classList.toggle('unlocked', prog.unlocked);
      }
      footerEl?.classList.toggle('locked', !prog.unlocked);
      for (const b of actionBtns) {
        if (b === againBtn && againBlocked) b.disabled = true;
        else b.disabled = !prog.unlocked;
      }

      if (leftSec === 0) stopReviewTimer();

      if (fromClickIdx !== undefined) {
        if (prog.unlocked && !wasUnlocked) {
          wasUnlocked = true;
          footerEl?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
          (retryBtn || actions.firstChild)?.focus?.();
        } else {
          const next = ackBtns.find((a) => !review.checked[a.itemIdx]);
          next?.li?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }

    show(nodes);
    root.scrollTop = 0;

    if (review.active) {
      syncReviewUI();
      if (wrongReviewSecondsLeft(review) > 0) {
        reviewTimer = setInterval(() => syncReviewUI(), 250);
      }
    } else {
      actions.firstChild?.focus();
    }
  }

  // 平板切回前景時馬上檢查一次時間，不用等下一次更新
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); else if (countdown) countdown.check(); });

  return {
    start,
    resume,
    openPendingReview,
    close: hide,
    get open() { return !root.hidden; },
    get lastResult() { return lastResult; },
  };
}
