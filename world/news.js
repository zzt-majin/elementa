// world/news.js
// 版本更新公告、歷史更新清單、每日登入領獎的小視窗（2026-11-30 家長要的）。
// 小視窗借用日曆的（calendar.dialog：Esc、焦點、彩帶都一樣），內容的字在 config/text.json 的 news、dailyLogin。
// 公告的內容和「今天要不要跳」在 engine/news.js；登入的獎勵在 engine/login.js。

const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
};
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** 一版的內容：每一項一行，「：」前面粗體 */
function itemList(v) {
  const ul = el('ul', 'news-items');
  for (const it of v.items) {
    const li = el('li', '');
    if (it.head) li.append(el('b', '', it.head + '：'));
    li.append(it.text);
    ul.append(li);
  }
  return ul;
}
/** 給爸媽看的重新整理紀錄（2026-12-29，engine/updater.js 的 readLoadLog）：平常摺起來 */
function loadLogBox({ text: T, list = [] }) {
  const box = el('details', 'load-log');
  box.append(el('summary', '', T.title || ''));
  if (!list.length) { box.append(el('p', '', T.empty || '')); return box; }
  const ul = el('ul', '');
  const two = (n) => String(n).padStart(2, '0');
  for (const x of list) {
    const d = new Date(x.at);
    ul.append(el('li', x.why, fill(T.line, { date: `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`, why: T.why?.[x.why] || x.why, min: x.min, v: x.v })));
  }
  box.append(ul);
  return box;
}
const dateText = (v) => v.m + '/' + v.d;

/**
 * dialog：calendar.dialog；text：{ news: {...}, dailyLogin: {...} }。
 * 回傳 { latest(v, onDone, onHistory), history(list, page, onDone), login(status, coin, onClaim) }
 */
export function createNews({ dialog, text = {}, zoom = null }) {
  const N = () => text.news || {};
  const L = () => text.dailyLogin || {};

  /** 最近一版的公告：按「確定」（或 Esc）回到遊戲；「以前的更新」打開歷史清單（關掉後才呼叫 onDone） */
  function latest(v, onDone, onHistory) {
    const T = N();
    const head = el('div', 'news-head');
    head.append(el('span', 'news-kicker', T.kicker || ''), el('span', 'news-date', dateText(v)));
    const nodes = [head, el('h2', 'news-title', v.title), itemList(v)];
    if (onHistory) {
      const more = el('button', 'news-more', T.more || '');
      more.type = 'button';
      more.addEventListener('click', () => onHistory());
      nodes.push(more);
    }
    dialog(nodes, T.kicker + ' ' + v.title, { cls: 'news', closeLabel: T.ok, closeCls: 'btn news-ok', modal: true, onClose: onDone });
  }

  /**
   * 歷史更新：摺疊清單，最新的在最上面。每一版一行「11/30 遊樂設施開放了！」，點了才展開（第一版一開始就展開）。
   * page(all)：engine/news.js 的 historyPage；最後「看更早的」再列出全部。
   */
  function history(list, page, onDone, log = null) {
    const T = N();
    const box = el('div', 'news-list');
    const row = (v, open) => {
      const sec = el('section', 'news-ver' + (open ? ' open' : ''));
      const b = el('button', 'news-ver-head');
      b.type = 'button';
      b.setAttribute('aria-expanded', String(open));
      b.append(el('span', 'news-ver-date', dateText(v)), el('span', 'news-ver-title', v.title), el('span', 'news-ver-arrow', '▾'));
      const body = itemList(v);
      body.classList.add('news-ver-body');
      body.hidden = !open;
      b.addEventListener('click', () => {
        const now = body.hidden;
        body.hidden = !now;
        b.setAttribute('aria-expanded', String(now));
        sec.classList.toggle('open', now);
      });
      sec.append(b, body);
      return sec;
    };
    const first = page(false);
    first.shown.forEach((v, i) => box.append(row(v, i === 0)));
    const nodes = [el('h2', 'news-title', T.historyTitle || ''), box];
    if (!list.length) nodes.push(el('p', 'muted', T.empty || ''));
    if (first.more) {
      const older = el('button', 'news-older', fill(T.older, { n: first.more }));
      older.type = 'button';
      older.addEventListener('click', () => {
        for (const v of page(true).shown.slice(first.shown.length)) box.append(row(v, false));
        older.remove();
      });
      nodes.push(older);
    }
    if (log?.text) nodes.push(loadLogBox(log));
    dialog(nodes, T.historyTitle || '', { cls: 'news news-history', closeLabel: T.close || T.ok, closeCls: 'btn news-ok', onClose: onDone });
    // 焦點放在最新那一版（不然會捲到最下面的「關閉」，看不到標題）
    const head = box.querySelector('.news-ver-head');
    if (head) { head.focus({ preventScroll: true }); head.closest('.cal-dialog')?.scrollTo?.(0, 0); }
  }

  /**
   * 各科學習進度（2026-12-10）：每一科一個按鈕（科目名字）＋一條進度條（精通、熟練、練習中、不熟、還沒寫），右邊「熟練以上／全部」。
   * progress：{ rows: [{ code, subject, counts, total, good }], total, good, ranks: { names, icons } }；onPick(code)：按科目按鈕
   */
  function progressBox(progress, onPick) {
    const T = L();
    const box = el('div', 'login-prog');
    if (!progress || !progress.rows?.length) return box;
    const head = el('div', 'login-prog-head');
    head.append(el('b', 'login-prog-title', T.progressTitle || ''), el('span', 'login-prog-sum', fill(T.progressSum, { good: progress.good, total: progress.total })));
    box.append(head);
    const order = ['master', 'good', 'learning', 'weak', 'none'];
    const names = progress.ranks?.names || {};
    const icons = progress.ranks?.icons || {};
    for (const r of progress.rows) {
      const row = el('div', 'login-prog-row');
      const b = el('button', 'login-prog-sub', r.subject);
      b.type = 'button';
      b.dataset.code = r.code;
      b.setAttribute('aria-label', fill(T.progressGo, { subject: r.subject }));
      b.title = fill(T.progressGo, { subject: r.subject });
      if (onPick) b.addEventListener('click', () => onPick(r.code));
      const bar = el('div', 'login-prog-bar');
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', order.filter((k) => r.counts[k]).map((k) => (names[k] || k) + ' ' + r.counts[k]).join('、'));
      for (const k of order) {
        if (!r.counts[k]) continue;
        const seg = el('span', 'login-prog-seg ' + k);
        seg.style.width = ((r.counts[k] / r.total) * 100).toFixed(2) + '%';
        bar.append(seg);
      }
      row.append(b, bar, el('span', 'login-prog-num', fill(T.progressRow, { good: r.good, total: r.total })));
      box.append(row);
    }
    const legend = el('div', 'login-prog-legend');
    for (const k of order) {
      const it = el('span', 'login-prog-key');
      it.append(el('i', 'login-prog-seg ' + k), document.createTextNode((icons[k] ? icons[k] + ' ' : '') + (names[k] || k)));
      legend.append(it);
    }
    box.append(legend, el('p', 'login-prog-hint', T.progressHint || ''));
    return box;
  }

  /** 7 格天數（第 1～7 天各給多少），今天那一格發亮、這一輪領過的打勾；mark 是今天那一格下面的字 */
  function dayCells(st, todayN, mark) {
    const T = L();
    const days = el('div', 'login-days');
    st.cycle.forEach((c, i) => {
      const n = i + 1;
      const state = n < todayN ? 'done' : n === todayN ? 'now' : 'later';
      const cell = el('div', 'login-day ' + state);
      cell.append(el('span', 'login-day-n', fill(T.dayN, { n })), el('b', 'login-day-coins', '+' + c), el('span', 'login-day-mark', state === 'done' ? '✓' : state === 'now' ? mark : ''));
      days.append(cell);
    });
    return days;
  }

  /** 右上角叉叉 */
  function addX(box, label, onClick) {
    const x = el('button', 'login-skip', '×');
    x.type = 'button';
    x.title = label;
    x.setAttribute('aria-label', label);
    x.addEventListener('click', onClick);
    box?.prepend(x);
  }

  /**
   * 每日登入領獎：一輪 7 格，按「領取 +10 歐巴幣」（或 Esc）才記下今天有來、才加錢（onClaim）。
   * 2026-12-01：右上角叉叉「先不領」（onSkip）：今天照算登入，錢先存著。
   * 2026-12-10：第 7 天也有叉叉（明天從第 1 天重新算）；視窗變小，下面加各科學習進度（progress），
   *   按科目按鈕：先領取，再到那座島的測驗塔（progress.onPick）。
   * 前面有沒領的（st.before）：寫「前面還有 … 沒領，這次一起給你」，按鈕寫全部加起來（st.claim）。
   */
  function login(st, coin, onClaim, onSkip, progress = null) {
    const T = L();
    const nodes = [
      el('p', 'login-kicker', T.kicker || ''),
      el('h2', 'login-title', fill(T.title, { n: st.today.n })),
      dayCells(st, st.today.n, T.todayMark || ''),
      el('p', 'login-note', fill(T.note, { count: st.countAfter ?? st.count + 1, next: st.today.next, coin })),
    ];
    if (st.today.n === 1 && st.count > 0 && st.streak === 0) nodes.push(el('p', 'muted login-reset', T.reset || ''));
    if (st.before > 0) nodes.push(el('p', 'login-before', fill(T.before, { p: st.before, coin })));
    if (st.lastDay && onSkip) nodes.push(el('p', 'login-forced', fill(T.lastSkipNote, { n: st.today.n })));
    let skipped = false;
    let picked = '';
    const box0 = progressBox(progress, (code) => { picked = code; document.querySelector('.cal-dialog.login-gift .login-claim')?.click(); });
    const total = Number.isFinite(st.claim) && st.claim > 0 ? st.claim : st.today.coins;
    // 領取按鈕放在進度上面（日曆的小視窗把關閉鈕放最後，這裡搬上來）
    dialog([...nodes, box0], fill(T.title, { n: st.today.n }), { cls: 'login-gift', closeLabel: fill(T.claim, { coins: total, coin }), closeCls: 'btn login-claim', modal: true, onClose: () => {
      if (skipped) onSkip(); else onClaim();
      if (picked) progress?.onPick?.(picked);
    } });
    const box = document.querySelector('.cal-dialog.login-gift');
    const claimBtn = box?.querySelector('.login-claim');
    if (claimBtn && box0.parentNode === box) box.insertBefore(claimBtn, box0);
    if (onSkip) addX(box, T.skip || '', () => { skipped = true; claimBtn?.click(); });
  }

  /**
   * 從日曆的「每日登入」打開（今天已經領過了）：累計、連續天數、這一輪的 7 格，加上各科學習進度（2026-12-10）。
   * 按科目按鈕：關掉視窗，到那座島的測驗塔。
   */
  function loginInfo(st, coin, progress = null) {
    const T = L();
    const n = st.streak || st.today.n;
    let picked = '';
    const nodes = [
      el('p', 'login-kicker', T.infoKicker || ''),
      el('h2', 'login-title small', fill(T.infoTitle, { count: st.count, n })),
      dayCells(st, n, '✓'),
      el('p', 'login-note', fill(T.infoClaimed, { next: st.today.next, coin })),
      progressBox(progress, (code) => { picked = code; document.querySelector('.cal-dialog.login-gift .login-close')?.click(); }),
    ];
    dialog(nodes, T.infoKicker || '', { cls: 'login-gift login-info', closeLabel: T.infoClose || '', closeCls: 'btn ghost login-close', onClose: () => { if (picked) progress?.onPick?.(picked); } });
    const box = document.querySelector('.cal-dialog.login-gift');
    addX(box, T.infoClose || '', () => box?.querySelector('.login-close')?.click());
  }

  /** 倒數卡的日程表（2026-12-24）：一天一行，寫日期、考哪幾科；今天、明天、考完了有小標籤 */
  function scheduleBox(v) {
    const box = el('section', 'exam-sched');
    box.append(el('b', 'exam-sched-title', v.scheduleTitle));
    const ul = el('ul', 'exam-sched-list');
    for (const d of v.schedule) {
      const li = el('li', 'exam-sched-day ' + d.when);
      const day = el('span', 'exam-sched-date', d.day);
      if (d.tag) day.append(el('i', 'exam-sched-tag', d.tag));
      li.append(day, el('span', 'exam-sched-subs', d.subjects));
      ul.append(li);
    }
    box.append(ul);
    return box;
  }

  /** 倒數卡的今天計畫（2026-12-23）：要寫幾關、寫了幾關（圓點）、現在輪到哪一科、「去寫」按鈕 */
  function planBox(p, onGo) {
    const box = el('section', 'exam-plan' + (p.finished ? ' done' : ''));
    box.append(el('b', 'exam-plan-title', p.title));
    if (p.target) {
      const row = el('div', 'exam-plan-count');
      const dots = el('span', 'exam-plan-dots');
      dots.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < p.target; i++) dots.append(el('i', i < p.done ? 'on' : '', i < p.done ? '✓' : ''));
      row.append(dots, el('span', '', p.count));
      box.append(row);
    }
    // 今天要寫的每一關（2026-12-26 家長要的）：名字、寫過打勾；還沒寫的按一下就開始
    if (p.list?.length) {
      const ol = el('ol', 'exam-plan-list');
      for (const x of p.list) {
        const li = el('li', x.more ? 'more' : x.done ? 'done' : '');
        const b = el(x.press ? 'button' : 'span', 'exam-plan-item');
        b.append(el('span', '', x.text), el('span', 'exam-plan-mark', x.note));
        if (x.press) { b.type = 'button'; b.setAttribute('aria-label', x.text + ' ' + x.note); b.addEventListener('click', () => onGo(x.code, x.id)); }
        li.append(b);
        ol.append(li);
      }
      box.append(ol);
    }
    box.append(el('p', 'exam-plan-now', p.line));
    if (p.where) box.append(el('p', 'exam-plan-where', p.where));
    if (p.code) {
      const b = el('button', 'btn exam-plan-go', p.go);
      b.type = 'button';
      b.addEventListener('click', () => onGo(p.code, p.id));
      box.append(b);
    }
    return box;
  }
  /** 給這個小孩的小提醒（2026-12-26；文字 text.json 的 exam.plan.tips） */
  function tipsBox(p) {
    const box = el('section', 'exam-plan exam-tips');
    const ul = el('ul', '');
    for (const t of p.tips) ul.append(el('li', '', t));
    box.append(el('b', 'exam-plan-title', p.tipsTitle), ul);
    return box;
  }

  /** 期末模擬考（2026-12-25）：今天考哪一科、五天的表（分數、補考） */
  function mockBox(m, onGo) {
    const box = el('section', 'exam-plan exam-mock' + (m.finished ? ' done' : ''));
    box.append(el('b', 'exam-plan-title', m.title), el('p', 'exam-plan-now', m.line));
    if (m.go) {
      const b = el('button', 'btn exam-mock-go', m.go);
      b.type = 'button';
      b.addEventListener('click', () => onGo(m.code));
      box.append(b);
    }
    const ul = el('ul', 'exam-mock-days');
    for (const r of m.rows) {
      const li = el('li', r.today ? 'today' : '');
      li.append(el('span', 'exam-mock-name', r.name), el('span', 'exam-mock-note', r.done ? r.note + '・' + r.done : r.note));
      if (r.go) {
        const b = el('button', 'btn small ghost', r.go);
        b.type = 'button';
        b.setAttribute('aria-label', r.name + ' ' + r.go);
        b.addEventListener('click', () => onGo(r.code));
        li.append(b);
      }
      ul.append(li);
    }
    box.append(ul);
    return box;
  }

  /** 今天也要補 1 關（2026-12-25）：關卡名稱、小提醒、「去補這一關」；補過了就只寫一句話 */
  function fixBox(f, onGo) {
    const box = el('section', 'exam-plan exam-fix' + (f.finished ? ' done' : ''));
    box.append(el('b', 'exam-plan-title', f.title));
    if (f.list) { // 一天補好幾關（2026-12-29）：每一關一行，下面寫小提醒
      const ol = el('ol', 'exam-plan-list');
      for (const x of f.list) {
        const li = el('li', x.done ? 'done' : '');
        const b = el(x.done ? 'span' : 'button', 'exam-plan-item');
        b.append(el('span', '', x.text), el('span', 'exam-plan-mark', x.note));
        if (!x.done) { b.type = 'button'; b.setAttribute('aria-label', x.text); b.addEventListener('click', () => onGo(x.code, x.id)); }
        li.append(b);
        if (x.tip) li.append(el('p', 'exam-fix-tip', x.tip));
        ol.append(li);
      }
      box.append(ol, el('p', 'exam-plan-where', f.line));
    } else box.append(el('p', 'exam-plan-now', f.level), el('p', 'exam-fix-tip', f.line));
    if (f.go && f.code) {
      const b = el('button', 'btn exam-fix-go', f.go);
      b.type = 'button';
      b.addEventListener('click', () => onGo(f.code, f.id));
      box.append(b);
    }
    return box;
  }

  /**
   * 期末考倒數（2026-12-14）：進故事島前跳出來。v 是 world/main.js 的 examView()：
   * 還有幾天（越近顏色越醒目）、哪一天考哪幾科、每一科的範圍和複習進度（按科目到那座島的測驗塔）。
   */
  function exam(v, onPick, onDone) {
    let picked = '';
    let pickedLevel = '';
    const nodes = [el('p', 'exam-kicker', v.kicker), el('h2', 'exam-big', v.big)];
    if (v.bigNote) nodes.push(el('p', 'exam-big exam-big-note', v.bigNote)); // 2026-12-17：和「還有 N 天」一樣大
    if (v.dates) nodes.push(el('p', 'exam-dates', v.dates));
    if (zoom) nodes.push(zoom.row()); // 放大按鈕（2026-12-28）
    if (v.schedule?.length) nodes.push(scheduleBox(v));
    if (v.mine) { // 小孩自己的複習進度表，今天寫什麼（2026-12-31）
      const box = el('section', 'exam-plan exam-mine');
      box.append(el('b', 'exam-plan-title', v.mineTitle), el('p', 'exam-plan-now', v.mine));
      nodes.push(box);
    }
    if (v.mock) nodes.push(mockBox(v.mock, (code) => { picked = code; pickedLevel = 'mock'; document.querySelector('.cal-dialog.exam-card .exam-close')?.click(); }));
    if (v.fix) nodes.push(fixBox(v.fix, (code, id) => { picked = code; pickedLevel = id; document.querySelector('.cal-dialog.exam-card .exam-close')?.click(); }));
    if (v.plan) nodes.push(planBox(v.plan, (code, id) => { picked = code; pickedLevel = id || ''; document.querySelector('.cal-dialog.exam-card .exam-close')?.click(); }));
    if (v.plan?.tips?.length) nodes.push(tipsBox(v.plan));
    if (v.rows.length) {
      const box = el('div', 'login-prog exam-prog');
      const order = ['master', 'good', 'old', 'learning', 'weak', 'none'].filter((k) => k !== 'old' || v.rows.some((r) => r.counts.old)); // old：本來熟練、太久沒寫（2026-12-29），沒有就不寫
      for (const r of v.rows) {
        const row = el('div', 'login-prog-row exam-row');
        const b = el('button', 'login-prog-sub', r.subject);
        b.type = 'button';
        b.title = v.goLabel ? fill(v.goLabel, { subject: r.subject }) : r.subject;
        b.setAttribute('aria-label', b.title);
        b.addEventListener('click', () => { picked = r.code; document.querySelector('.cal-dialog.exam-card .exam-close')?.click(); });
        const mid = el('div', 'exam-mid');
        mid.append(el('span', 'exam-scope', r.label));
        if (r.total) {
          const bar = el('div', 'login-prog-bar');
          for (const k of order) {
            if (!r.counts[k]) continue;
            const seg = el('span', 'login-prog-seg ' + k);
            seg.style.width = ((r.counts[k] / r.total) * 100).toFixed(2) + '%';
            bar.append(seg);
          }
          mid.append(bar);
          if (r.counts.old) mid.append(el('span', 'exam-old', fill(v.oldText, { n: r.counts.old })));
        }
        row.append(b, mid, el('span', 'login-prog-num', r.total ? fill(v.rowText, { good: r.good, total: r.total }) : v.prep));
        box.append(row);
      }
      const legend = el('div', 'login-prog-legend');
      for (const k of order) {
        const it = el('span', 'login-prog-key');
        it.append(el('i', 'login-prog-seg ' + k), document.createTextNode((v.ranks.icons[k] ? v.ranks.icons[k] + ' ' : '') + (v.ranks.names[k] || k)));
        legend.append(it);
      }
      box.append(legend);
      nodes.push(box);
    }
    if (v.body) nodes.push(el('p', 'exam-body', v.body));
    if (v.home) nodes.push(el('p', 'exam-home', v.home)); // 蓋房子（2026-12-16）：「🏠 再熟練 N 關期末考的關卡，就能蓋床！」
    if (v.dive) nodes.push(el('p', 'exam-home exam-dive', v.dive)); // 潛水衣（2026-12-17）：「🤿 期末考熟練度到 50% 可以領潛水衣（現在 N%，還差 M 關）」
    dialog(nodes, v.kicker, { cls: 'exam-card lv-' + v.level, closeLabel: v.close, closeCls: 'btn exam-close', modal: true, onClose: () => { onDone?.(); if (picked) onPick?.(picked, pickedLevel); } });
    const box = document.querySelector('.cal-dialog.exam-card');
    // 卡片比螢幕高的時候，焦點在最下面的按鈕會自動捲到底：改成停在最上面，先看到還有幾天、今天寫幾關（2026-12-23）
    const toTop = () => { for (let e = box; e && e !== document.body; e = e.parentElement) if (e.scrollTop) e.scrollTop = 0; };
    (box?.querySelector('.exam-mock-go') || box?.querySelector('.exam-plan-go') || box?.querySelector('.exam-close'))?.focus({ preventScroll: true });
    toTop();
    setTimeout(toTop, 60);
    addX(box, v.close, () => box?.querySelector('.exam-close')?.click());
  }

  return { latest, history, login, loginInfo, exam };
}
