// world/board-ui.js
// 故事島「家庭留言板」互動介面（2026-12-03 家長決定）：
//   - 看留言：支援依作者篩選（全部／姐姐／妹妹／爸爸）與跨天切換閱讀（較早一天／日期下拉／較晚一天／今天），
//     手寫塗鴉點一下可放大檢視。
//   - 寫留言：支援平板觸控筆／手指流暢手寫畫板（6 色、3 種筆粗、橡皮擦、復原、清空）與打字留言（最多 300 字），
//     可只手寫、只打字或同時送出；爸爸回覆需輸入家長驗證碼確認身分。
//   - 一律使用 textContent，絕不將使用者輸入當成 HTML 插入。
import { BOARD_DEFAULTS, packInk, makeNote } from '../engine/board.js';
import { localDay } from '../engine/economy.js';

const PAPER_BG = '#fffdf6';
const EMOJIS = ['❤️', '🌟', '😊', '🎉', '🐶', '🌸', '👍', '💪'];
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
const el = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};

/** 格式化本地時分 HH:MM */
function fmtTime(at) {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return '';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/** 將精簡向量筆畫繪製到指定 canvas（支援高解析 DPR 與平滑二次貝茲曲線） */
export function renderInkToCanvas(canvas, ink, { bg = PAPER_BG } = {}) {
  if (!canvas || !ink || !Array.isArray(ink.strokes)) return;
  const w = ink.w || BOARD_DEFAULTS.canvasW;
  const h = ink.h || BOARD_DEFAULTS.canvasH;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 淡雅信紙橫線（不影響實際儲存的向量資料）
  ctx.strokeStyle = 'rgba(218, 192, 165, 0.32)';
  ctx.lineWidth = 1;
  for (let y = 48; y < h; y += 44) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(w - 16, y);
    ctx.stroke();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const st of ink.strokes) {
    const p = st?.p;
    if (!Array.isArray(p) || p.length < 2) continue;
    ctx.strokeStyle = st.c || BOARD_DEFAULTS.colors[0];
    ctx.fillStyle = st.c || BOARD_DEFAULTS.colors[0];
    ctx.lineWidth = st.s || 4;
    if (p.length === 2) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], Math.max(1, (st.s || 4) / 2), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    if (p.length === 4) {
      ctx.lineTo(p[2], p[3]);
    } else {
      for (let i = 2; i < p.length - 2; i += 2) {
        const mx = (p[i] + p[i + 2]) / 2;
        const my = (p[i + 1] + p[i + 3]) / 2;
        ctx.quadraticCurveTo(p[i], p[i + 1], mx, my);
      }
      ctx.lineTo(p[p.length - 2], p[p.length - 1]);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function createBoardUI(root, opts) {
  const T = () => opts.text?.() || {};
  const parentName = () => T().parentAuthor || '爸爸';

  let openFlag = false;
  let mode = 'read'; // 'read' | 'write'
  let filterAuthor = ''; // '' = 全部
  let selectedDay = '';
  let writeRole = 'kid'; // 'kid' | 'parent'
  let parentVerified = false;
  let verifying = false;

  // 畫板狀態
  let strokes = [];
  let activeStroke = null;
  let penColor = BOARD_DEFAULTS.colors[0];
  let penSize = BOARD_DEFAULTS.sizes[1];
  let erasing = false;

  // 外層彈窗容器
  const backdrop = el('div', 'board-back');
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  const dialog = el('div', 'board-dialog');
  backdrop.append(dialog);
  root.append(backdrop);

  // 放大看手寫圖的輕量遮罩
  const zoomBack = el('div', 'board-zoom-back');
  zoomBack.hidden = true;
  const zoomCard = el('div', 'board-zoom-card');
  const zoomMeta = el('div', 'board-zoom-meta');
  const zoomCanvas = document.createElement('canvas');
  zoomCanvas.className = 'board-zoom-canvas';
  const zoomClose = el('button', 'btn small ghost board-zoom-close', T().closeZoom || '關閉大圖');
  zoomClose.type = 'button';
  zoomClose.addEventListener('click', () => { zoomBack.hidden = true; });
  zoomBack.addEventListener('click', (e) => { if (e.target === zoomBack) zoomBack.hidden = true; });
  zoomCard.append(zoomMeta, zoomCanvas, zoomClose);
  zoomBack.append(zoomCard);
  root.append(zoomBack);

  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  window.addEventListener('keydown', (e) => {
    if (!openFlag) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!zoomBack.hidden) zoomBack.hidden = true;
      else close();
    }
  }, { capture: true });

  function showZoom(note) {
    if (!note?.ink) return;
    zoomMeta.textContent = `${note.role === 'parent' ? '👨' : '👧'} ${note.author} · ${note.day} ${fmtTime(note.at)}`;
    zoomClose.textContent = T().closeZoom || '關閉大圖';
    renderInkToCanvas(zoomCanvas, note.ink);
    zoomBack.hidden = false;
  }

  function open() {
    if (openFlag) return;
    openFlag = true;
    mode = 'read';
    filterAuthor = '';
    writeRole = 'kid';
    parentVerified = false;
    verifying = false;
    strokes = [];
    activeStroke = null;
    erasing = false;
    selectedDay = opts.book().latestDay('', localDay(Date.now()));
    backdrop.hidden = false;
    render();
    opts.onOpen?.();
    opts.onOpenChange?.(true);
  }

  function close() {
    if (!openFlag) return;
    openFlag = false;
    parentVerified = false;
    zoomBack.hidden = true;
    backdrop.hidden = true;
    opts.onOpenChange?.(false);
  }

  function refresh() {
    if (!openFlag || mode !== 'read') return;
    const book = opts.book();
    if (!selectedDay || !book.notesOn(selectedDay, filterAuthor).length) {
      const latest = book.latestDay(filterAuthor, localDay(Date.now()));
      if (book.notesOn(latest, filterAuthor).length) selectedDay = latest;
    }
    renderRead();
  }

  function render() {
    if (mode === 'write') renderWrite();
    else renderRead();
  }

  // ---------- 📖 看留言 ----------
  function renderRead() {
    const t = T();
    const book = opts.book();
    const today = localDay(Date.now());
    const days = book.days(filterAuthor);
    if (!selectedDay) selectedDay = days[0]?.day || today;

    dialog.replaceChildren();
    dialog.dataset.mode = 'read';

    const head = el('div', 'board-head');
    const titleBox = el('div', 'board-title-box');
    titleBox.append(
      el('h2', 'board-title', t.title || '💌 故事島家庭留言板'),
      el('p', 'board-sub', t.subtitle || '寫給爸爸的話、畫小圖，或是看爸爸的回覆喔！'),
    );
    const headBtns = el('div', 'board-head-btns');
    const writeBtn = el('button', 'btn small board-write-btn', t.writeBtn || '✏️ 我要留言');
    writeBtn.type = 'button';
    writeBtn.addEventListener('click', () => {
      mode = 'write';
      writeRole = 'kid';
      strokes = [];
      activeStroke = null;
      erasing = false;
      renderWrite();
    });
    const closeBtn = el('button', 'btn small ghost board-close-btn', t.close || '關閉');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', close);
    headBtns.append(writeBtn, closeBtn);
    head.append(titleBox, headBtns);

    // 作者篩選列（動態取自 family.kids + 爸爸，絕不寫死名字）
    const filters = el('div', 'board-filters');
    const authorOpts = [
      { value: '', label: t.filterAll || '全部' },
      ...(opts.kids?.() || []).map((k) => ({ value: k, label: '👧 ' + k })),
      { value: parentName(), label: '👨 ' + parentName() },
    ];
    for (const opt of authorOpts) {
      const b = el('button', 'board-pill' + (filterAuthor === opt.value ? ' on' : ''), opt.label);
      b.type = 'button';
      b.addEventListener('click', () => {
        filterAuthor = opt.value;
        selectedDay = book.latestDay(filterAuthor, today);
        renderRead();
      });
      filters.append(b);
    }

    // 跨天日期導覽列
    const nav = el('div', 'board-daynav');
    const prevD = book.adjacentDay(selectedDay, -1, filterAuthor);
    const nextD = book.adjacentDay(selectedDay, 1, filterAuthor);

    const prevBtn = el('button', 'btn small ghost board-day-btn', t.prevDay || '◀ 較早一天');
    prevBtn.type = 'button';
    prevBtn.disabled = !prevD;
    prevBtn.addEventListener('click', () => { if (prevD) { selectedDay = prevD; renderRead(); } });

    const sel = document.createElement('select');
    sel.className = 'board-day-select';
    sel.setAttribute('aria-label', '選擇日期');
    const hasSelectedInDays = days.some((d) => d.day === selectedDay);
    if (!hasSelectedInDays) {
      const o = document.createElement('option');
      o.value = selectedDay;
      o.textContent = `📅 ${selectedDay}${selectedDay === today ? '（今天・0 則）' : '（0 則）'}`;
      sel.append(o);
    }
    for (const d of days) {
      const o = document.createElement('option');
      o.value = d.day;
      o.textContent = '💌 ' + fill(t.dayOption || '{day}（{n} 則）', { day: d.day, n: d.count });
      sel.append(o);
    }
    sel.value = selectedDay;
    sel.addEventListener('change', () => { selectedDay = sel.value; renderRead(); });

    const nextBtn = el('button', 'btn small ghost board-day-btn', t.nextDay || '較晚一天 ▶');
    nextBtn.type = 'button';
    nextBtn.disabled = !nextD;
    nextBtn.addEventListener('click', () => { if (nextD) { selectedDay = nextD; renderRead(); } });

    const todayBtn = el('button', 'btn small ghost board-today-btn', t.todayBtn || '今天');
    todayBtn.type = 'button';
    todayBtn.disabled = selectedDay === today;
    todayBtn.addEventListener('click', () => { selectedDay = today; renderRead(); });

    nav.append(prevBtn, sel, nextBtn, todayBtn);

    // 該日留言列表
    const listWrap = el('div', 'board-list');
    const notes = book.notesOn(selectedDay, filterAuthor);
    if (!notes.length) {
      const emptyMsg = book.count() === 0
        ? (t.emptyAll || '留言板還是空的喔！快拿起觸控筆或鍵盤留言給爸爸吧！')
        : (t.emptyDay || '這一天還沒有留言喔！按右上角「✏️ 我要留言」寫下第一則吧！');
      listWrap.append(el('p', 'board-empty', emptyMsg));
    } else {
      const kidsList = opts.kids?.() || [];
      for (const n of notes) {
        const tone = n.role === 'parent' ? 'parent' : (kidsList.indexOf(n.author) === 1 ? 'kid2' : 'kid1');
        const card = el('article', 'board-card ' + tone);
        const meta = el('div', 'board-card-meta');
        meta.append(
          el('span', 'board-author', `${n.role === 'parent' ? '👨' : '👧'} ${n.author}`),
          el('span', 'board-time', `${n.day} ${fmtTime(n.at)}`),
        );
        card.append(meta);
        if (n.ink) {
          const inkWrap = el('button', 'board-ink-btn');
          inkWrap.type = 'button';
          inkWrap.setAttribute('aria-label', t.zoomHint || '點圖可放大檢視');
          const cv = document.createElement('canvas');
          cv.className = 'board-ink-view';
          renderInkToCanvas(cv, n.ink);
          inkWrap.append(cv, el('span', 'board-zoom-tip', '🔍 ' + (t.zoomHint || '點圖可放大檢視')));
          inkWrap.addEventListener('click', () => showZoom(n));
          card.append(inkWrap);
        }
        if (n.text) {
          card.append(el('p', 'board-card-text', n.text));
        }
        listWrap.append(card);
      }
    }

    dialog.append(head, filters, nav, listWrap);
  }

  // ---------- ✏️ 寫留言 ----------
  function renderWrite() {
    const t = T();
    const kid = opts.kid?.() || '';
    dialog.replaceChildren();
    dialog.dataset.mode = 'write';

    const head = el('div', 'board-head');
    const backBtn = el('button', 'btn small ghost', t.backToRead || '← 回到看留言');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => { mode = 'read'; renderRead(); });
    const title = el('h2', 'board-title', t.writeBtn || '✏️ 我要留言');
    const closeBtn = el('button', 'btn small ghost', t.close || '關閉');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', close);
    head.append(backBtn, title, closeBtn);

    // 身分選擇列（小孩本人 vs 爸爸回覆＋家長驗證碼）
    const whoRow = el('div', 'board-who');
    whoRow.append(el('span', 'board-who-label', t.whoLabel || '我是：'));
    const kidBtn = el('button', 'board-pill' + (writeRole === 'kid' ? ' on' : ''), '👧 ' + (kid || '小公主'));
    kidBtn.type = 'button';
    const dadBtn = el('button', 'board-pill dad' + (writeRole === 'parent' ? ' on' : ''), t.parentTag || '👨 爸爸回覆');
    dadBtn.type = 'button';

    const pinBox = el('div', 'board-pin-box');
    pinBox.hidden = true;
    const pinMsg = el('p', 'board-pin-msg');
    const pinRow = el('div', 'board-pin-row');
    const pinInput = document.createElement('input');
    pinInput.type = 'password';
    pinInput.className = 'board-pin-input';
    pinInput.autocomplete = 'off';
    pinInput.placeholder = t.parentPinPlaceholder || '輸入家長驗證碼';
    const pinOkBtn = el('button', 'btn small', t.parentPinBtn || '確認身分');
    pinOkBtn.type = 'button';
    pinRow.append(pinInput, pinOkBtn);
    pinBox.append(pinMsg, pinRow);

    function syncWhoUI() {
      kidBtn.classList.toggle('on', writeRole === 'kid');
      dadBtn.classList.toggle('on', writeRole === 'parent');
    }

    kidBtn.addEventListener('click', () => {
      writeRole = 'kid';
      pinBox.hidden = true;
      syncWhoUI();
    });

    dadBtn.addEventListener('click', () => {
      if (parentVerified) {
        writeRole = 'parent';
        pinBox.hidden = true;
        syncWhoUI();
        return;
      }
      pinBox.hidden = false;
      pinMsg.className = 'board-pin-msg';
      const cloudOn = !!opts.useCloudParent?.();
      if (cloudOn) {
        pinMsg.textContent = t.parentPinHint || '請輸入家長驗證碼確認是爸爸：';
      } else if (opts.parentPin?.hasPin?.()) {
        pinMsg.textContent = t.parentPinLocal || '目前為離線模式，請輸入本機家長 PIN 碼';
      } else {
        pinMsg.textContent = '目前為離線模式且尚未設定家長 PIN，請輸入 4～8 位數字設定並確認：';
      }
      pinInput.value = '';
      setTimeout(() => pinInput.focus(), 20);
    });

    async function doVerifyParent() {
      if (verifying) return;
      const pw = pinInput.value.trim();
      if (!pw) { pinInput.focus(); return; }
      verifying = true;
      pinOkBtn.disabled = true;
      try {
        let ok = false;
        let err = '';
        if (opts.useCloudParent?.()) {
          const r = await opts.verifyParent(pw);
          ok = !!r?.ok;
          err = r?.error || '';
        } else if (opts.parentPin?.hasPin?.()) {
          ok = !!opts.parentPin.verify(pw);
        } else if (opts.parentPin?.setPin) {
          const setRes = opts.parentPin.setPin(pw);
          ok = !!setRes?.ok;
          err = setRes?.error || '';
        }
        if (ok) {
          parentVerified = true;
          writeRole = 'parent';
          syncWhoUI();
          pinMsg.className = 'board-pin-msg ok';
          pinMsg.textContent = t.parentPinOk || '已確認是爸爸！可以直接手寫或打字回覆囉';
          pinRow.hidden = true;
        } else {
          pinMsg.className = 'board-pin-msg bad';
          pinMsg.textContent = err === 'nopw'
            ? (t.parentPinNoPw || '尚未在 Google 試算表「帳號」設定「家長」驗證碼')
            : (err || t.parentPinBad || '家長驗證碼不正確喔，請再試一次');
          pinInput.select();
        }
      } finally {
        verifying = false;
        pinOkBtn.disabled = false;
      }
    }
    pinOkBtn.addEventListener('click', doVerifyParent);
    pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doVerifyParent(); } });
    whoRow.append(kidBtn, dadBtn);

    // ✏️ 手寫塗鴉畫板
    const drawSection = el('div', 'board-section');
    drawSection.append(el('p', 'board-sec-title', t.drawTitle || '✏️ 手寫塗鴉板（觸控筆或手指都能寫）'));

    const tools = el('div', 'board-tools');
    const colorRow = el('div', 'board-colors');
    const swatchBtns = [];
    for (const col of BOARD_DEFAULTS.colors) {
      const sb = el('button', 'board-swatch' + (!erasing && penColor === col ? ' on' : ''));
      sb.type = 'button';
      sb.style.background = col;
      sb.setAttribute('aria-label', col);
      sb.addEventListener('click', () => {
        penColor = col;
        erasing = false;
        syncTools();
      });
      swatchBtns.push({ btn: sb, col });
      colorRow.append(sb);
    }

    const sizeRow = el('div', 'board-sizes');
    const sizeLabels = [t.sizeThin || '細', t.sizeMed || '中', t.sizeThick || '粗'];
    const sizeBtns = [];
    BOARD_DEFAULTS.sizes.forEach((sz, idx) => {
      const b = el('button', 'board-tool-btn' + (!erasing && penSize === sz ? ' on' : ''), sizeLabels[idx]);
      b.type = 'button';
      b.addEventListener('click', () => {
        penSize = sz;
        erasing = false;
        syncTools();
      });
      sizeBtns.push({ btn: b, sz });
      sizeRow.append(b);
    });

    const actRow = el('div', 'board-acts');
    const eraseBtn = el('button', 'board-tool-btn' + (erasing ? ' on' : ''), '🧽 ' + (t.eraser || '橡皮擦'));
    eraseBtn.type = 'button';
    eraseBtn.addEventListener('click', () => { erasing = !erasing; syncTools(); });

    const undoBtn = el('button', 'board-tool-btn', t.undo || '↩️ 上一步');
    undoBtn.type = 'button';
    undoBtn.addEventListener('click', () => { strokes.pop(); redrawPad(); });

    const clearBtn = el('button', 'board-tool-btn', t.clear || '🗑️ 清空');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => { strokes = []; activeStroke = null; redrawPad(); });

    actRow.append(eraseBtn, undoBtn, clearBtn);
    tools.append(colorRow, sizeRow, actRow);

    function syncTools() {
      for (const x of swatchBtns) x.btn.classList.toggle('on', !erasing && penColor === x.col);
      for (const x of sizeBtns) x.btn.classList.toggle('on', !erasing && penSize === x.sz);
      eraseBtn.classList.toggle('on', erasing);
    }

    const padWrap = el('div', 'board-pad-wrap');
    const padCanvas = document.createElement('canvas');
    padCanvas.className = 'board-pad';
    padWrap.append(padCanvas);

    function redrawPad() {
      const preview = { w: BOARD_DEFAULTS.canvasW, h: BOARD_DEFAULTS.canvasH, strokes: activeStroke ? [...strokes, activeStroke] : strokes };
      renderInkToCanvas(padCanvas, preview);
      undoBtn.disabled = strokes.length === 0;
      clearBtn.disabled = strokes.length === 0;
    }

    function ptOf(e) {
      const r = padCanvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / Math.max(1, r.width)) * BOARD_DEFAULTS.canvasW;
      const y = ((e.clientY - r.top) / Math.max(1, r.height)) * BOARD_DEFAULTS.canvasH;
      return [Math.max(0, Math.min(BOARD_DEFAULTS.canvasW, Math.round(x))), Math.max(0, Math.min(BOARD_DEFAULTS.canvasH, Math.round(y)))];
    }

    let drawingPid = null;
    padCanvas.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      drawingPid = e.pointerId;
      try { padCanvas.setPointerCapture?.(e.pointerId); } catch { /* 測試或舊瀏覽器略過 */ }
      const [x, y] = ptOf(e);
      activeStroke = { c: erasing ? PAPER_BG : penColor, s: erasing ? 18 : penSize, p: [x, y] };
      redrawPad();
    });
    padCanvas.addEventListener('pointermove', (e) => {
      if (drawingPid !== e.pointerId || !activeStroke) return;
      e.preventDefault();
      const [x, y] = ptOf(e);
      const p = activeStroke.p;
      if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) >= 2) {
        p.push(x, y);
        redrawPad();
      }
    });
    const finishStroke = (e) => {
      if (drawingPid !== e.pointerId || !activeStroke) return;
      strokes.push(activeStroke);
      activeStroke = null;
      drawingPid = null;
      redrawPad();
    };
    padCanvas.addEventListener('pointerup', finishStroke);
    padCanvas.addEventListener('pointercancel', finishStroke);

    redrawPad();
    drawSection.append(tools, padWrap);

    // ⌨️ 打字留言區（相容平板觸控筆系統手寫辨識）
    const textSection = el('div', 'board-section');
    const textHead = el('div', 'board-text-head');
    const countLabel = el('span', 'board-char-count', `0 / ${BOARD_DEFAULTS.maxText}`);
    textHead.append(el('p', 'board-sec-title', t.textTitle || '⌨️ 打字留言（也可搭配上面手寫一起送出）'), countLabel);

    const textarea = document.createElement('textarea');
    textarea.className = 'board-textarea';
    textarea.rows = 3;
    textarea.maxLength = BOARD_DEFAULTS.maxText;
    textarea.placeholder = t.textPlaceholder || '想對爸爸或寶貝說什麼呢？可以直接打字或用平板手寫辨識喔！';
    textarea.addEventListener('input', () => {
      countLabel.textContent = `${textarea.value.length} / ${BOARD_DEFAULTS.maxText}`;
      errText.textContent = '';
    });

    const emojiRow = el('div', 'board-emojis');
    for (const em of EMOJIS) {
      const eb = el('button', 'board-emoji-btn', em);
      eb.type = 'button';
      eb.addEventListener('click', () => {
        if (textarea.value.length + em.length > BOARD_DEFAULTS.maxText) return;
        const start = textarea.selectionStart ?? textarea.value.length;
        const end = textarea.selectionEnd ?? textarea.value.length;
        textarea.value = textarea.value.slice(0, start) + em + textarea.value.slice(end);
        textarea.selectionStart = textarea.selectionEnd = start + em.length;
        countLabel.textContent = `${textarea.value.length} / ${BOARD_DEFAULTS.maxText}`;
        errText.textContent = '';
        textarea.focus();
      });
      emojiRow.append(eb);
    }
    textSection.append(textHead, textarea, emojiRow);

    // 底部送出列
    const foot = el('div', 'board-foot');
    const errText = el('p', 'board-err');
    const submitBtn = el('button', 'btn board-submit-btn', t.submit || '📮 貼上留言板');
    submitBtn.type = 'button';
    submitBtn.addEventListener('click', () => {
      const textVal = textarea.value.trim();
      // 若使用者只用橡皮擦抹過但沒留任何筆跡，也算有效筆畫會過濾掉只含背景色的空白畫板
      const hasInk = strokes.some((s) => s.c !== PAPER_BG);
      const ink = hasInk ? packInk({ w: BOARD_DEFAULTS.canvasW, h: BOARD_DEFAULTS.canvasH, strokes }) : null;
      if (!textVal && !ink) {
        errText.textContent = t.emptySubmit || '先在畫板上寫字畫畫，或是打一段話再貼上去喔！';
        return;
      }
      const author = writeRole === 'parent' ? parentName() : (opts.kid?.() || '小公主');
      const note = makeNote({ author, role: writeRole, text: textVal, ink });
      if (!note) return;
      opts.onSubmit?.(note);
      strokes = [];
      activeStroke = null;
      mode = 'read';
      filterAuthor = '';
      selectedDay = note.day;
      renderRead();
    });
    foot.append(errText, submitBtn);

    dialog.append(head, whoRow, pinBox, drawSection, textSection, foot);
  }

  return {
    open,
    close,
    refresh,
    isOpen: () => openFlag,
  };
}
