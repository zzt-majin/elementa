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
const dateText = (v) => v.m + '/' + v.d;

/**
 * dialog：calendar.dialog；text：{ news: {...}, dailyLogin: {...} }。
 * 回傳 { latest(v, onDone, onHistory), history(list, page, onDone), login(status, coin, onClaim) }
 */
export function createNews({ dialog, text = {} }) {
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
  function history(list, page, onDone) {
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
    dialog(nodes, T.historyTitle || '', { cls: 'news news-history', closeLabel: T.close || T.ok, closeCls: 'btn news-ok', onClose: onDone });
    // 焦點放在最新那一版（不然會捲到最下面的「關閉」，看不到標題）
    const head = box.querySelector('.news-ver-head');
    if (head) { head.focus({ preventScroll: true }); head.closest('.cal-dialog')?.scrollTo?.(0, 0); }
  }

  /**
   * 每日登入領獎：一輪 7 格（第 1～7 天各給多少），今天那一格發亮、這一輪領過的打勾。
   * 按「領取 +10 歐巴幣」（或 Esc）才記下今天有來、才加錢（onClaim）。
   * 2026-12-01：右上角叉叉「先不領」（onSkip）：今天照算登入，錢先存著；一輪的最後一天（st.forced）沒有叉叉。
   * 前面有沒領的（st.before）：寫「前面還有 … 沒領，這次一起給你」，按鈕寫全部加起來（st.claim）。
   */
  function login(st, coin, onClaim, onSkip) {
    const T = L();
    const days = el('div', 'login-days');
    st.cycle.forEach((c, i) => {
      const n = i + 1;
      const state = n < st.today.n ? 'done' : n === st.today.n ? 'now' : 'later';
      const cell = el('div', 'login-day ' + state);
      cell.append(el('span', 'login-day-n', fill(T.dayN, { n })), el('b', 'login-day-coins', '+' + c), el('span', 'login-day-mark', state === 'done' ? '✓' : state === 'now' ? (T.todayMark || '') : ''));
      days.append(cell);
    });
    const nodes = [
      el('p', 'login-kicker', T.kicker || ''),
      el('h2', 'login-title', fill(T.title, { n: st.today.n })),
      days,
      el('p', 'login-note', fill(T.note, { count: st.countAfter ?? st.count + 1, next: st.today.next, coin })),
    ];
    if (st.today.n === 1 && st.count > 0 && st.streak === 0) nodes.push(el('p', 'muted login-reset', T.reset || ''));
    if (st.before > 0) nodes.push(el('p', 'login-before', fill(T.before, { p: st.before, coin })));
    if (st.forced && onSkip) nodes.push(el('p', 'login-forced', fill(T.forced, { n: st.today.n })));
    let skipped = false;
    const total = Number.isFinite(st.claim) && st.claim > 0 ? st.claim : st.today.coins;
    dialog(nodes, fill(T.title, { n: st.today.n }), { cls: 'login-gift', closeLabel: fill(T.claim, { coins: total, coin }), closeCls: 'btn login-claim', modal: true, onClose: () => (skipped ? onSkip() : onClaim()) });
    if (!st.forced && onSkip) {
      // 右上角叉叉：先不領，繼續玩
      const box = document.querySelector('.cal-dialog.login-gift');
      const x = el('button', 'login-skip', '×');
      x.type = 'button';
      x.title = T.skip || '';
      x.setAttribute('aria-label', T.skip || '');
      x.addEventListener('click', () => { skipped = true; box?.querySelector('.login-claim')?.click(); });
      box?.prepend(x);
    }
  }

  return { latest, history, login };
}
