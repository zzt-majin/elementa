// world/hud.js
// 3D 畫面上方的介面：標題、小孩切換、靜音鍵、島和建築的說明面板。
// 所有從資料來的文字都用 textContent 放進畫面，不會被當成 HTML。

export function createHud(root, text) {
  const $ = (sel) => root.querySelector(sel);
  const panel = $('#panel');
  const panelBody = $('#panel-body');
  const kidsBox = $('#kids');
  const muteBtn = $('#mute');
  const clockTime = $('#clock-time');
  const songName = $('#song-name');
  const prevBtn = $('#song-prev');
  const nextBtn = $('#song-next');
  const clockBox = $('#clock');
  let songFlashTimer = null;
  let clockTimer = null;
  const hint = $('#hint');
  const errorBox = $('#errors');
  const walletBox = $('#wallet');
  const mapBtn = $('#map');
  const resetViewBtn = $('#reset-view');
  const camBtn = $('#cam');
  const enterBtn = $('#enter');
  let enterAction = null;
  let walletAction = null;
  let flashTimer = null;
  let flashBefore = '';
  if (enterBtn) enterBtn.addEventListener('click', () => enterAction?.());
  if (walletBox) {
    walletBox.addEventListener('click', () => walletAction?.());
    walletBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); walletAction?.(); }
    });
  }
  $('#site-title').textContent = text.siteTitle;
  // 上方列多高（時鐘比較高，手機上會換行）：面板和登入卡片放在它下面，不會蓋住時鐘
  const topBar = root.querySelector('.top');
  // 左上角的日曆多寬多高：上方列從日曆右邊開始排，登入卡片放在日曆旁邊或下面
  const calBox = root.querySelector('#calendar');
  const syncTop = () => {
    const css = document.documentElement.style;
    css.setProperty('--hud-top', (topBar ? topBar.offsetHeight : 68) + 'px');
    css.setProperty('--cal-w', (calBox ? calBox.offsetWidth : 0) + 'px');
    css.setProperty('--cal-h', (calBox ? calBox.offsetHeight : 0) + 'px');
  };
  syncTop();
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(syncTop);
    if (topBar) ro.observe(topBar);
    if (calBox) ro.observe(calBox);
  }
  hint.textContent = text.hint;

  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined) e.textContent = content;
    return e;
  }
  const fill = (s, vals) => String(s).replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
  /** 喇叭小圖示：off = 按了會關掉（喇叭打叉）、on = 按了會打開（喇叭有聲波） */
  function icon(kind) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('aria-hidden', 'true');
    const d = ['M4 9h4l5-4v14l-5-4H4z', kind === 'off' ? 'M17 9l5 6M22 9l-5 6' : 'M17 8a5 5 0 0 1 0 8M20 5a9 9 0 0 1 0 14'];
    for (const x of d) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', x); svg.append(p); }
    return svg;
  }

  function open(nodes, onBack) {
    if (enterBtn) enterBtn.hidden = true;
    panelBody.replaceChildren(...nodes);
    const back = el('button', 'btn ghost', text.back);
    back.type = 'button';
    back.addEventListener('click', onBack);
    panelBody.append(back);
    panel.hidden = false;
    hint.hidden = true;
  }

  /** 學習屋清單裡一關的那一列：能看就給「看學習卡」，還沒打開就說要先做什麼 */
  function houseRow(l, extra) {
    const T = text.cards;
    const st = extra.house.state(l);
    if (st.reason === 'empty') return [el('p', 'tag', text.notReady)];
    if (st.open) {
      const row = el('div', 'lv-act');
      const go = el('button', 'btn', fill(T.open, { n: l.cards?.length || l.questions.length }));
      go.type = 'button';
      go.addEventListener('click', () => extra.house.onCards(l));
      row.append(go);
      return [row];
    }
    const best = extra.best ? extra.best(l) : null;
    const msg = st.reason === 'needPerfect'
      ? (best ? fill(T.needPerfect, { n: best.best, total: l.questions.length }) : T.needPerfectNone)
      : T.needQuiz;
    const go = el('button', 'btn ghost', T.goQuiz);
    go.type = 'button';
    go.addEventListener('click', () => extra.onStart(l));
    return [el('p', 'lock', msg), go];
  }

  /** 獎賞說明框：標題、幾行規則、例子、今天還能拿多少 */
  function rewardBox(title, lines, example, today) {
    const box = el('section', 'reward-box');
    if (title) box.append(el('h4', '', title));
    if (lines && lines.length) {
      const ul = el('ul');
      for (const t of lines) ul.append(el('li', '', t));
      box.append(ul);
    }
    if (example) box.append(el('p', 'reward-example', example));
    if (today) box.append(el('p', 'reward-today', today));
    return box;
  }

  /** 遊戲帳篷上方：規則、題庫有幾關、最高紀錄、開始鈕 */
  function tentBlock(tent) {
    const T = text.race;
    const box = el('section', 'tent-box');
    box.append(el('p', 'rule-line muted', tent.ruleText));
    if (tent.reward) box.append(rewardBox(tent.reward.title, tent.reward.lines, tent.reward.example, tent.reward.today));
    if (!tent.poolCount) { box.append(el('p', 'lock', T.poolEmpty)); return box; }
    box.append(el('p', '', fill(T.poolLine, { n: tent.poolCount })));
    if (tent.best) box.append(el('p', 'best won', tent.reward?.bestText || fill(T.bestLine, { n: tent.best.best })));
    const go = el('button', 'btn race-go', T.enter);
    go.type = 'button';
    go.addEventListener('click', () => tent.onStart());
    box.append(go);
    return box;
  }

  /** 遊戲帳篷清單裡的一關：在不在題庫裡；不在的話要先做什麼 */
  function tentRow(l, extra) {
    const T = text.race;
    const st = extra.tent.state(l);
    if (st.inPool) return [el('p', 'in-pool', T.inPool)];
    if (st.reason === 'noChoice') return [el('p', 'muted', T.noChoice)];
    const best = extra.best ? extra.best(l) : null;
    const msg = st.reason === 'needPerfect'
      ? (best ? fill(T.needPerfect, { n: best.best, total: l.questions.length }) : T.needPerfectNone)
      : T.needQuiz;
    const go = el('button', 'btn ghost', T.goQuiz);
    go.type = 'button';
    go.addEventListener('click', () => extra.onStart(l));
    return [el('p', 'lock', msg), go];
  }

  /** 綜合練習：勾單元（可以複選）＋題數按鈕 */
  /** 關卡旁邊的熟練度小圖示：🌳 熟練；14 天沒寫：🌿 該複習了 */
  function masteryBadge(M, l) {
    const m = M.of(l);
    const T = M.text;
    const b = el('span', 'm-badge m-' + m.rank + (m.stale ? ' stale' : ''));
    b.append(el('i', 'm-icon', T.icons?.[m.rank] || ''), el('span', '', m.stale ? T.stale : T.names?.[m.rank] || ''));
    return b;
  }
  /** 還沒寫過的關：🆕 新關卡（2026-12-04 探險新關卡） */
  function newBadge() { return el('span', 'new-badge', text.explore?.newBadge || '新關卡'); }
  /** 今天推薦那一關的小標籤：新關卡寫探險獎勵，不熟寫 +10 */
  function recTagText(M, r, l) {
    const X = M.explore;
    // 今天推薦整天不變：一早是新關卡、今天已經寫過了，就寫「今天寫過了」
    if (r.isNew && l && M.of(l).rank !== 'none') return M.text.doneToday;
    if (r.isNew && X?.on) return fill(X.text.newRecTag, X.vals);
    return r.bonus ? fill(M.text.recBonus, { n: M.rules.bonus }) : M.text.rec;
  }
  /** 測驗塔上方：這座島的探險進度條＋今日探險任務 */
  function exploreHead(island, X, extra) {
    const T = X.text;
    const out = [];
    const pg = el('div', 'ex-progress');
    const row = el('div', 'ex-progress-row');
    row.append(el('span', '', fill(T.progress, { island: island.name || '' })), el('span', '', fill(T.progressCount, { n: X.written, total: X.total })));
    const bar = el('div', 'ex-bar');
    const fillEl = el('div', 'ex-bar-fill');
    fillEl.style.width = (X.total ? Math.round((X.written / X.total) * 100) : 0) + '%';
    bar.append(fillEl);
    pg.append(row, bar);
    out.push(pg);
    if (!X.on) return out;
    const card = el('section', 'ex-task' + (X.mode === 'done' ? ' done' : ''));
    if (X.mode === 'done') card.append(el('p', 'ex-task-title', T.taskDone));
    else if (X.mode === 'none') card.append(el('p', 'ex-task-title', T.taskNone));
    else if (X.monster) {
      // 錯題小怪（2026-12-07 模組 D）：1 關新關卡（或不熟的關）＋打敗 1 隻小怪
      const title = X.mode === 'review' ? T.taskTitleMonsterReview : T.taskTitleMonster;
      card.append(el('p', 'ex-task-title', fill(title, { n: X.taskMax - 1 })), el('p', 'ex-task-body', fill(T.taskBody, { coins: X.vals.per, coin: X.vals.coin })));
      card.append(el('p', 'ex-task-body ex-monster', X.monster.done ? T.taskMonsterDone : fill(X.monster.where ? T.taskMonsterWhere : T.taskMonsterNone, { where: X.monster.where })));
    } else {
      card.append(el('p', 'ex-task-title', fill(X.mode === 'new' ? T.taskTitleNew : T.taskTitleReview, { n: X.taskMax })), el('p', 'ex-task-body', fill(T.taskBody, { coins: X.vals.per, coin: X.vals.coin })));
    }
    if (X.mode !== 'done' && X.mode !== 'none') {
      const r = el('div', 'ex-task-row');
      const b = el('div', 'ex-bar small');
      const f = el('div', 'ex-bar-fill');
      f.style.width = Math.round((X.task / Math.max(1, X.taskMax)) * 100) + '%';
      b.append(f);
      r.append(b, el('span', 'ex-task-count', fill(T.taskCount, { n: X.task, max: X.taskMax })));
      if (X.target) {
        const go = el('button', 'btn small ex-go', X.targetName ? fill(X.targetIsland ? T.taskGoTo : T.taskGoHere, { island: X.targetIsland, name: X.targetName }) : T.taskGo);
        go.type = 'button';
        go.addEventListener('click', () => extra.onStart(X.target));
        r.append(go);
      }
      card.append(r);
    }
    out.push(card);
    return out;
  }

  /** 「我的弱點題型」：每一種題型一行，圓點是答對了幾天（W = { learnDays, showMax, weak, learned }） */
  function weakSection(W, T) {
    const sec = el('section', 'm-weak');
    sec.append(el('h3', '', T.weakTitle || ''));
    sec.append(el('p', 'muted', fill(T.weakHow || '', { d: W.learnDays })));
    if (!W.weak.length) sec.append(el('p', 'muted', W.learned.length ? T.weakAllDone || '' : T.weakNone || ''));
    else {
      const ul = el('ul', 'm-weak-list');
      for (const x of W.weak.slice(0, W.showMax)) {
        const li = el('li');
        const dots = el('span', 'w-dots');
        dots.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < W.learnDays; i++) dots.append(el('i', i < x.days ? 'on' : '', i < x.days ? '●' : '○'));
        li.append(dots, el('strong', '', x.name), el('span', 'w-need', fill(T.weakNeed || '', { n: x.need })));
        if (x.today) li.append(el('span', 'muted w-today', T.weakToday || ''));
        ul.append(li);
      }
      sec.append(ul);
      if (W.weak.length > W.showMax) sec.append(el('p', 'muted', fill(T.weakMore || '', { n: W.weak.length - W.showMax })));
    }
    if (W.learned.length) sec.append(el('p', 'w-learned', fill(T.weakLearned || '', { list: W.learned.map((x) => x.name).join('、') })));
    return sec;
  }

  /** 「我的熟練度」分頁：圖例、今天推薦、怎麼算、一個單元一行小方塊（點了就開始寫） */
  function masteryPage(M, extra) {
    const T = M.text;
    const box = el('div', 'mastery-page');
    const legend = el('div', 'm-legend');
    for (const k of ['none', 'weak', 'learning', 'good', 'master']) {
      const it = el('span', 'm-leg');
      it.append(el('i', 'mq-dot m-' + k, T.icons?.[k] || ''), el('span', '', T.names?.[k] || k));
      legend.append(it);
    }
    const st = el('span', 'm-leg');
    st.append(el('i', 'mq-dot m-learning stale', T.icons?.learning || ''), el('span', '', T.stale));
    legend.append(st);
    box.append(legend);
    // 今天推薦
    const rec = el('section', 'm-rec');
    rec.append(el('h3', '', T.recTitle));
    if (!M.rec.length) rec.append(el('p', 'muted', T.recNone));
    else {
      rec.append(el('p', 'muted', fill(T.bonusLine, { a: M.rules.bonus, b: M.rules.perfectBonus, coin: M.coin })));
      const ul = el('ul', 'm-rec-list');
      for (const r of M.rec) {
        if (!r.level) continue;
        const li = el('li');
        const go = el('button', 'btn small', T.go);
        go.type = 'button';
        go.addEventListener('click', () => extra.onStart(r.level));
        li.append(r.isNew && M.of(r.level).rank === 'none' ? newBadge() : masteryBadge(M, r.level), el('strong', '', r.level.meta.name), el('span', 'rec-tag', recTagText(M, r, r.level)));
        if (r.done && !(r.isNew && M.of(r.level).rank !== 'none')) li.append(el('span', 'muted', T.doneToday));
        li.append(go);
        ul.append(li);
      }
      rec.append(ul);
    }
    box.append(rec);
    // 我的弱點題型（2026-12-07）：答錯過的題型，還要再對幾天才算學會
    if (M.weak) box.append(weakSection(M.weak, T));
    // 熟練度怎麼算？（寫給小孩看）
    const how = el('details', 'm-how');
    how.append(el('summary', '', T.howTitle));
    const R = M.rules;
    const vals = { n: R.recent, weak: Math.round(R.weakBelow * 10), good: Math.round(R.goodFrom * 10), tu: R.timeUpWeak, fast: Math.round(R.masterTime * 10), days: R.staleDays, a: R.bonus, b: R.perfectBonus, coin: M.coin };
    const ul = el('ul', 'm-how-list');
    for (const k of ['none', 'weak', 'learning', 'good', 'master']) {
      const li = el('li');
      li.append(el('i', 'mq-dot m-' + k, T.icons?.[k] || ''), el('b', '', T.names?.[k] || k), document.createTextNode('：' + fill(T.how?.[k] || '', vals)));
      ul.append(li);
    }
    how.append(ul);
    for (const line of T.howMore || []) how.append(el('p', '', fill(line, vals)));
    box.append(how);
    // 一個單元一行
    for (const g of M.groups) {
      const row = el('section', 'm-unit');
      row.append(el('h3', '', g.title));
      const sq = el('div', 'm-squares');
      g.items.forEach((l, i) => {
        const m = M.of(l);
        const b = el('button', 'mq m-' + m.rank + (m.stale ? ' stale' : ''));
        b.type = 'button';
        b.append(el('i', 'mq-icon', T.icons?.[m.rank] || ''), el('span', 'mq-n', String(i + 1)));
        const label = l.meta.name + '：' + (m.stale ? T.stale : T.names?.[m.rank] || '');
        b.title = label;
        b.setAttribute('aria-label', label);
        if (M.recOf(l)) b.classList.add('rec');
        b.addEventListener('click', () => extra.onStart(l));
        sq.append(b);
      });
      row.append(sq);
      box.append(row);
    }
    box.append(el('p', 'muted m-tap', T.tapHint));
    return box;
  }

  function mixBlock(mix) {
    const T = text.mix;
    const box = el('section', 'mix');
    box.append(el('h3', '', T.title), el('p', 'muted', T.body));
    const list = el('div', 'mix-units');
    const warn = el('p', 'lock', T.none);
    const sync = () => { warn.hidden = mix.selected.size > 0; };
    mix.units.forEach((u, i) => {
      const label = el('label', 'mix-unit');
      const cb = el('input');
      cb.type = 'checkbox';
      cb.id = 'mix-' + i;
      cb.checked = mix.selected.has(u);
      cb.addEventListener('change', () => { mix.toggle(u, cb.checked); sync(); });
      label.append(cb, el('span', '', u));
      list.append(label);
    });
    const row = el('div', 'mix-presets');
    for (const p of mix.presets) {
      const wrap = el('div', 'mix-preset');
      const b = el('button', 'btn', fill(T.preset, { n: p.count, m: p.minutes }));
      b.type = 'button';
      b.addEventListener('click', () => { if (!mix.start(p)) { warn.hidden = false; } });
      wrap.append(b);
      if (mix.coinLine) wrap.append(el('span', 'coin-line', mix.coinLine(p)));
      const tl = mix.tryLine ? mix.tryLine(p) : null;
      if (tl && tl.text) wrap.append(el('span', tl.full ? 'try-line full' : 'try-line', tl.text));
      const best = mix.best(p);
      if (best) wrap.append(el('span', best.best >= p.count ? 'best won' : 'best', fill(T.best, { n: best.best, total: p.count })));
      row.append(wrap);
    }
    const how = [];
    if (mix.how) { // 歐巴幣怎麼拿（2026-12-26）
      const h = el('div', 'reward-box mix-how');
      const ul = el('ul');
      ul.append(...mix.how.lines.map((s) => el('li', '', s)));
      h.append(el('h4', '', mix.how.title), ul);
      if (mix.how.example) h.append(el('p', '', mix.how.example));
      how.push(h);
    }
    box.append(list, ...how, row, warn);
    sync();
    return box;
  }

  return {
    setKids(kids, current, onPick) {
      kidsBox.replaceChildren();
      if (kids.length < 2) { kidsBox.hidden = true; return; }
      kidsBox.hidden = false;
      for (const k of kids) {
        const b = el('button', 'chip', k);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(k === current));
        b.addEventListener('click', () => onPick(k));
        kidsBox.append(b);
      }
    },

    /** 上方的歐巴幣和寶石：w = { coins, gems: [{ code, name, color, n }] }；null 就藏起來 */
    setWallet(w) {
      if (!walletBox) return;
      if (!w) { walletBox.hidden = true; return; }
      const T = text.economy || {};
      const WL = text.walletLog || {};
      walletBox.hidden = false;
      const coin = el('span', 'w-item coin');
      coin.title = WL.openHint || T.coinName || '';
      coin.append(el('i', 'w-icon coin-icon'), el('b', '', String(w.coins)));
      const items = [coin];
      for (const g of w.gems) {
        const s = el('span', 'w-item gem');
        s.title = g.name;
        const icon = el('i', 'w-icon gem-icon');
        if (g.color) icon.style.setProperty('--gem', g.color);
        s.append(icon, el('b', '', String(g.n)));
        items.push(s);
      }
      walletBox.replaceChildren(...items);
      walletBox.classList.toggle('clickable', !!walletAction);
      if (walletAction) {
        walletBox.setAttribute('role', 'button');
        walletBox.tabIndex = 0;
        if (WL.openHint) walletBox.title = WL.openHint;
      }
      walletBox.setAttribute('aria-label', [fill(T.coinsLabel || '{n}', { n: w.coins }), ...w.gems.map((g) => g.name + ' ' + g.n), WL.openHint || ''].filter(Boolean).join('，'));
    },
    /** 點選上方歐巴幣區域時呼叫（打開歐巴幣和寶石明細） */
    onWallet(fn) {
      walletAction = typeof fn === 'function' ? fn : null;
      if (!walletBox) return;
      walletBox.classList.toggle('clickable', !!walletAction);
      if (walletAction) {
        walletBox.setAttribute('role', 'button');
        walletBox.tabIndex = 0;
        if (text.walletLog?.openHint) walletBox.title = text.walletLog.openHint;
      } else {
        walletBox.removeAttribute('role');
        walletBox.removeAttribute('tabindex');
      }
    },

    /**
     * 右上角的時鐘＋音樂：m = { muted, index, count, name, flash }；
     * on = { prev, next, toggle }。flash = true 時歌名那行先寫「第 2 首・小海浪」，2 秒後變回「♪ 小海浪」
     */
    setMusic(m, on) {
      const M = text.music || {};
      if (!clockBox) return;
      clockBox.classList.toggle('off', !!m.muted);
      muteBtn.replaceChildren(icon(m.muted ? 'on' : 'off'), el('span', '', m.muted ? M.on : M.off));
      muteBtn.setAttribute('aria-pressed', String(!!m.muted));
      muteBtn.onclick = on.toggle;
      prevBtn.setAttribute('aria-label', M.prev || '');
      nextBtn.setAttribute('aria-label', M.next || '');
      prevBtn.title = M.prev || '';
      nextBtn.title = M.next || '';
      prevBtn.onclick = on.prev;
      nextBtn.onclick = on.next;
      prevBtn.hidden = nextBtn.hidden = m.count < 2;
      clearTimeout(songFlashTimer);
      const plain = m.muted ? (M.mutedLine || '') : fill(M.song || '{name}', { name: m.name });
      if (m.flash && m.name) {
        songName.textContent = fill(M.songFlash || '{name}', { n: m.index + 1, total: m.count, name: m.name });
        songFlashTimer = setTimeout(() => { songName.textContent = plain; }, 2000);
      } else {
        songName.textContent = plain;
      }
    },

    /** 時鐘開始走：format(ms) 回傳 21:05 這樣的字，每換一分鐘更新 */
    startClock(format, label, msToNext) {
      if (!clockTime) return;
      clearTimeout(clockTimer);
      const tick = () => {
        const now = Date.now();
        const t = format(now);
        clockTime.textContent = t;
        clockTime.setAttribute('aria-label', fill(label || '{t}', { t }));
        clockTimer = setTimeout(tick, msToNext(now));
      };
      tick();
    },

    /** 點到島：列出三棟建築 */
    showIsland(island, info, buildings, onBuilding, onBack, visitNote = '') {
      const nodes = [el('h2', '', island.name)];
      if (visitNote) nodes.unshift(el('p', 'visit-note', visitNote));
      if (!info.count) {
        nodes.push(el('p', 'tag', text.construction), el('p', '', text.constructionBody));
      } else {
        nodes.push(el('p', 'muted', fill(text.islandCount, { n: info.count })));
        const row = el('div', 'tiles');
        for (const [kind, b] of Object.entries(buildings)) {
          const t = el('button', 'tile ' + kind);
          t.type = 'button';
          t.append(el('strong', '', b.label), el('span', '', b.does));
          t.addEventListener('click', () => onBuilding(kind));
          row.append(t);
        }
        nodes.push(row);
      }
      open(nodes, onBack);
    },

    /**
     * 點到建築：說明＋這座島的關卡。
     * extra：{ minutes(level), best(level), onStart(level), mix, house, tent, visitNote（在姐妹的島上：最上面的說明） }
     */
    showBuilding(island, kind, building, info, extra, onBack) {
      let nodes = [el('p', 'muted', island.name), el('h2', '', building.label)];
      if (extra.visitNote) nodes.unshift(el('p', 'visit-note', extra.visitNote));
      nodes.push(el('p', '', text[kind + 'Body'] || ''));
      if (kind === 'tent' && extra.tent) nodes.push(tentBlock(extra.tent));
      if (kind === 'house' && extra.house) nodes.push(el('p', 'rule-line muted', extra.house.ruleText));
      // 探險進度和今日探險任務放在最上面（2026-12-04），小孩一打開測驗塔就看得到
      // 期末考（2026-12-14）：還有幾天、範圍，灰色的關考完再開放
      if (kind === 'tower' && extra.exam) nodes.push(el('p', 'exam-note lv-' + extra.exam.level, extra.exam.note));
      if (kind === 'tower' && extra.mastery?.explore) nodes.push(...exploreHead(island, extra.mastery.explore, extra));
      if (kind === 'tower' && extra.towerReward) nodes.push(rewardBox(extra.towerReward.title, [], extra.towerReward.rule, ''));
      // 國語造詞／造句暫存待爸媽檢核通知條（2026-12-02）
      if (kind === 'tower' && extra.pending?.list?.length) {
        const ZH = text.chinese || {};
        const pbox = el('section', 'pending-box');
        pbox.append(el('h4', '', fill(ZH.pendingTitle || '📝 有 {n} 份造詞／造句作業等爸媽檢核', { n: extra.pending.list.length })));
        for (const entry of extra.pending.list) {
          const row = el('div', 'pending-item');
          const d = new Date(entry.at);
          const timeStr = Number.isFinite(d.getTime()) ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
          row.append(el('span', '', `${entry.unit ? entry.unit + '・' : ''}${entry.levelName}${timeStr ? '（' + timeStr + '）' : ''}`));
          const b = el('button', 'btn small', ZH.pendingOpen || '打開檢核');
          b.type = 'button';
          b.addEventListener('click', () => extra.pending.onOpen(entry));
          row.append(b);
          pbox.append(row);
        }
        nodes.push(pbox);
      }
      // 測驗塔：上方兩個分頁「關卡」「我的熟練度」
      const M = kind === 'tower' ? extra.mastery : null;
      const levelNodes = [];
      const before = nodes;
      if (M) nodes = levelNodes;

      const buildLevelItem = (l, unitTitle = '', locked = false) => {
        const li = el('li');
        if (locked) li.classList.add('exam-locked');
        const r = M && l.questions.length ? M.recOf(l) : null;
        if (r) li.classList.add('rec-card');
        if (unitTitle) li.append(el('span', 'lv-unit', unitTitle));
        const head = el('div', 'lv-head');
        head.append(el('strong', '', l.meta.name), el('span', 'muted', fill(text.questionsAndMinutes, { n: l.questions.length, m: extra.minutes(l) })));
        if (l.meta?.parentCheck === true || String(l.meta?.parentCheck) === 'true') {
          head.append(el('span', 'pcheck-pill', text.chinese?.badge || '👨‍👩‍👧 需爸媽檢核'));
        }
        if (!locked && extra.exam && extra.exam.state(l) === 'in') head.append(el('span', 'exam-pill', extra.exam.pill));
        if (M && l.questions.length && !locked) {
          head.append(M.of(l).rank === 'none' && M.explore ? newBadge() : masteryBadge(M, l));
          if (r) head.append(el('span', 'rec-tag', recTagText(M, r, l)));
        }
        li.append(head);
        if (l.meta.why) li.append(el('p', 'why', l.meta.why));
        if (kind === 'tower' && locked) {
          li.append(el('p', 'lock exam-lock', extra.exam.offLock)); // 期末考範圍外：不能寫
        } else if (kind === 'tower') {
          if (!l.questions.length) {
            li.append(el('p', 'tag', text.notReady));
          } else {
            const best = extra.best ? extra.best(l) : null;
            const row = el('div', 'lv-act');
            const go = el('button', 'btn', best ? text.retryQuiz : text.startQuiz);
            go.type = 'button';
            go.addEventListener('click', () => extra.onStart(l));
            row.append(go);
            if (best) {
              const perfect = best.best >= l.questions.length;
              row.append(el('span', perfect ? 'best won' : 'best', (perfect ? text.towerPerfect + '・' : '') + fill(text.towerBest, { n: best.best, total: l.questions.length, t: extra.mmss(best.used) })));
            }
            li.append(row);
            const tl = extra.tryLine ? extra.tryLine(l) : null;
            if (tl && tl.text) li.append(el('p', tl.full ? 'try-line full' : 'try-line', tl.text));
            if (tl?.goal) li.append(el('p', 'try-line goal-line', tl.goal)); // 想升到精通要多快（2026-12-24）
            if (extra.towerReward) li.append(el('p', 'coin-line', extra.towerReward.coinLine(l.meta.id, l.questions.length)));
          }
        }
        if (kind === 'house' && extra.house) li.append(...houseRow(l, extra));
        if (kind === 'tent' && extra.tent) li.append(...tentRow(l, extra));
        return li;
      };

      if (M && M.sections) {
        // 測驗塔（自己的島，2026-12-04 探險新關卡）：探險進度、今日探險任務、今天推薦、其他關卡、收起來的熟練精通
        const XT = text.explore || {};
        const S = M.sections;
        const list = (rows) => { const ul = el('ul', 'levels'); for (const row of rows) ul.append(buildLevelItem(row.level, row.unit)); return ul; };
        if (S.rec.length) nodes.push(el('h3', 'ex-h', fill(XT.recTitle, { n: S.rec.length })), list(S.rec));
        if (S.others.length) nodes.push(el('h3', 'ex-h', XT.othersTitle), list(S.others));
        if (S.folded.length) {
          const fold = el('details', 'ex-fold');
          fold.append(el('summary', '', fill(XT.foldTitle, { n: S.folded.length })));
          if (M.explore?.on) fold.append(el('p', 'muted ex-fold-note', fill(XT.foldNote, M.explore.vals)));
          fold.append(list(S.folded));
          nodes.push(fold);
        }
        // 期末考範圍外的關（2026-12-14）：灰色、不能寫
        if (extra.exam?.off?.length) {
          const ul = el('ul', 'levels exam-off');
          for (const row of extra.exam.off) ul.append(buildLevelItem(row.level, row.unit, true));
          nodes.push(el('h3', 'ex-h exam-off-h', extra.exam.offTitle), ul);
        }
      } else if (M && Array.isArray(M.sorted)) {
        // 測驗塔（自己的島）：跨單元依「今天推薦 → 練習中 → 還沒做 → 不熟 → 熟練 → 精通」排列
        const ul = el('ul', 'levels');
        for (const row of M.sorted) ul.append(buildLevelItem(row.level, row.unit));
        nodes.push(ul);
      } else {
        for (const g of info.groups) {
          nodes.push(el('h3', '', g.title));
          const ul = el('ul', 'levels');
          for (const l of g.items) ul.append(buildLevelItem(l));
          nodes.push(ul);
        }
      }
      if (kind === 'tower' && extra.mix) nodes.push(mixBlock(extra.mix));
      if (M) {
        nodes = before;
        const levelsBox = el('div', 'tower-tab-body');
        levelsBox.append(...levelNodes);
        const mBox = masteryPage(M, extra);
        const tabs = el('div', 'tower-tabs');
        tabs.setAttribute('role', 'tablist');
        const tabBtn = (key, label, box) => {
          const b = el('button', 'tower-tab', label);
          b.type = 'button';
          b.setAttribute('role', 'tab');
          b.dataset.tab = key;
          b.addEventListener('click', () => show(key));
          return b;
        };
        const bL = tabBtn('levels', M.text.tabLevels, levelsBox);
        const bM = tabBtn('mastery', M.text.tab, mBox);
        const show = (key) => {
          levelsBox.hidden = key !== 'levels';
          mBox.hidden = key !== 'mastery';
          bL.setAttribute('aria-selected', String(key === 'levels'));
          bM.setAttribute('aria-selected', String(key === 'mastery'));
          M.setTab(key);
        };
        tabs.append(bL, bM);
        nodes.push(tabs, levelsBox, mBox);
        show(M.tab() === 'mastery' ? 'mastery' : 'levels');
      }
      open(nodes, onBack);
    },

    /**
     * 建設面板（蓋橋）：b = { title, body, note, price, have, short, state: 'ready'|'short'|'locked'|'built', buildLabel, confirmLabel, onBuild }
     * 錢夠的時候按兩次才蓋（第一次按鈕變成「確定要花…嗎？」），避免不小心按到。
     */
    showBridge(b, onBack) {
      const nodes = [el('h2', '', b.title), el('p', '', b.body)];
      const box = el('section', 'build-box');
      if (b.state === 'built') box.append(el('p', 'best won', b.builtText || ''));
      else if (b.state === 'locked') box.append(el('p', 'lock', b.lockedText || ''));
      else {
        box.append(el('p', 'build-price', b.price), el('p', 'muted', b.have));
        if (b.state === 'short') box.append(el('p', 'lock', b.short));
        const go = el('button', 'btn build-go', b.buildLabel);
        go.type = 'button';
        go.disabled = b.state !== 'ready';
        let armed = false;
        go.addEventListener('click', () => {
          if (b.state !== 'ready') return;
          // 重要消費（如開啟遊戲世界）跳出置中二次確認視窗，避免平板／鍵盤誤按兩下
          if (b.confirmModal) {
            this.showNotice(b.confirmModal, () => {
              go.disabled = true;
              b.onBuild();
            });
            return;
          }
          if (!armed) { armed = true; go.textContent = b.confirmLabel; go.classList.add('armed'); return; }
          go.disabled = true;
          b.onBuild();
        });
        box.append(go);
        if (b.whyLabel) {
          const why = el('button', 'btn ghost build-why', b.whyLabel);
          why.type = 'button';
          why.addEventListener('click', b.onWhy);
          box.append(why);
        }
      }
      if (b.nthText) box.prepend(el('p', 'build-nth', b.nthText));
      nodes.push(box);
      if (b.note) nodes.push(el('p', 'muted', b.note));
      open(nodes, onBack);
      panel.querySelector('.build-go:not(:disabled)')?.focus();
    },

    /**
     * 「橋越蓋越貴囉！」說明視窗（蓋在面板上面）：i = { title, lead, rule, rows: [{ n, coins, state: done|now|later }],
     * labels: { done, now, nth }, unit, tipTitle, tip, ok }；按「我知道了」後呼叫 onDone（可以不給）
     */
    showIntro(i, onDone) {
      root.querySelector('.intro-back')?.remove();
      const back = el('div', 'intro-back');
      const box = el('section', 'intro');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', i.title);
      const lead = el('p', 'intro-lead', i.lead);
      lead.append(el('br'), el('b', '', i.rule));
      const bars = el('div', 'intro-bars');
      bars.style.gridTemplateColumns = 'repeat(' + i.rows.length + ', minmax(0, 1fr))';
      const max = Math.max(...i.rows.map((r) => r.coins), 1);
      for (const r of i.rows) {
        const col = el('div', 'intro-col ' + r.state);
        col.append(el('span', 'intro-tag', r.state === 'done' ? i.labels.done : r.state === 'now' ? i.labels.now : ''));
        const bar = el('div', 'intro-bar', String(r.coins));
        bar.style.height = Math.round(36 + 100 * (r.coins / max)) + 'px';
        col.append(bar, el('span', 'intro-n', fill(i.labels.nth, { n: r.n })));
        bars.append(col);
      }
      const tip = el('div', 'intro-tip');
      tip.append(el('b', '', i.tipTitle), i.tip);
      const ok = el('button', 'btn intro-ok', i.ok);
      ok.type = 'button';
      const close = () => { back.remove(); onDone?.(); };
      ok.addEventListener('click', close);
      back.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        if (e.key === 'Tab') { e.preventDefault(); ok.focus(); }
      });
      box.append(el('h2', '', i.title), lead, bars, el('p', 'intro-unit', i.unit), tip, ok);
      back.append(box);
      root.append(back);
      ok.focus();
    },

    /**
     * 提醒視窗（蓋在面板上面）：n = { title, tag, body, ok, cancel }。按 ok 呼叫 onOk；按 cancel 或 Esc 只關掉。
     * 例如在姐妹的島上開始測驗前：「你在妹妹的島上，這裡的活動不記成績」
     */
    showNotice(n, onOk, onNo) {
      root.querySelector('.intro-back')?.remove();
      const back = el('div', 'intro-back');
      const box = el('section', 'intro notice');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', n.title);
      if (n.tag) box.append(el('p', 'notice-tag', n.tag));
      box.append(el('h2', '', n.title), el('p', 'intro-lead', n.body));
      const row = el('div', 'notice-actions');
      const ok = el('button', 'btn intro-ok', n.ok);
      ok.type = 'button';
      const no = el('button', 'btn ghost', n.cancel);
      no.type = 'button';
      row.append(ok);
      if (n.cancel) row.append(no); // 沒有 cancel：只有一個按鈕（例如「今天這個題型練習夠了」）
      box.append(row);
      const close = () => back.remove();
      ok.addEventListener('click', () => { close(); onOk?.(); });
      const nope = () => { close(); onNo?.(); };
      no.addEventListener('click', nope);
      back.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); nope(); }
        if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === ok && n.cancel ? no : ok).focus(); }
      });
      back.append(box);
      root.append(back);
      (n.focusCancel && n.cancel ? no : ok).focus();
    },

    /** 上方中間的小標籤「拜訪中・不記成績」（在姐妹的島上時）；t 是空的就藏起來 */
    setVisit(t) {
      let tag = root.querySelector('.visit-tag');
      if (!t) { if (tag) tag.hidden = true; return; }
      if (!tag) { tag = el('p', 'visit-tag'); tag.setAttribute('aria-live', 'polite'); root.append(tag); }
      tag.textContent = t;
      tag.hidden = false;
    },

    /** 右邊的面板放別的模組做好的內容（例如商店 world/shop.js）；下面會加「返回」 */
    showPanel(nodes, onBack) { open(nodes, onBack); },

    /** 說明視窗是不是打開著 */
    introOpen() { return !!root.querySelector('.intro-back'); },

    /** 下方提示文字暫時換成一句話（例如「橋蓋好了！」），幾秒後換回來 */
    flash(t, ms = 4000) {
      if (!hint.classList.contains('flash')) flashBefore = hint.textContent; // 連續跳兩句時，最後要回到原本的提示，不是前一句
      const before = flashBefore;
      hint.textContent = t;
      hint.classList.add('flash');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => { hint.classList.remove('flash'); if (hint.textContent === t) hint.textContent = before; }, ms);
    },

    close() { panel.hidden = true; hint.hidden = false; root.querySelector('.intro-back')?.remove(); },

    /** 面板（島或建築的清單）是不是打開著 */
    isOpen() { return !panel.hidden || !!root.querySelector('.intro-back'); },

    /** 下方的提示文字 */
    setHint(t) { hint.textContent = t; },

    /** 畫面下方的大按鈕「進入測驗塔」：label 是 null 就藏起來 */
    setEnter(label, onClick) {
      if (!enterBtn) return;
      enterAction = onClick || null;
      if (!label) { enterBtn.hidden = true; return; }
      if (enterBtn.dataset.label !== label) {
        enterBtn.dataset.label = label;
        enterBtn.replaceChildren(el('span', 'enter-label', label), el('kbd', 'enter-key', text.walk?.enterKey || ''));
      }
      enterBtn.hidden = !panel.hidden;
    },

    /** 右上角「地圖」：inMap = true 時按鈕寫「回到小公主」 */
    setMap(inMap, onToggle) {
      if (!mapBtn) return;
      mapBtn.textContent = inMap ? (text.walk?.mapBack || '') : (text.walk?.map || '');
      mapBtn.setAttribute('aria-pressed', String(inMap));
      mapBtn.onclick = onToggle;
    },

    /** 常駐「視角重置」按鈕（走路與地圖模式皆可用，2026-12-03） */
    setResetView(onReset) {
      if (!resetViewBtn) return;
      const label = text.walk?.resetView || '';
      resetViewBtn.textContent = label;
      resetViewBtn.setAttribute('aria-label', text.walk?.resetViewLabel || label);
      resetViewBtn.onclick = onReset;
    },

    /** 「🎥 換鏡頭」：on = 正在用小公主的眼睛看；show = false 藏起來（地圖、遊戲世界、玩設施…） */
    setCam(on, show, onToggle) {
      if (!camBtn) return;
      const label = text.walk?.cam || '';
      const [icon, ...rest] = label.split(' ');
      camBtn.replaceChildren(icon, el('span', '', rest.join(' '))); // 螢幕窄時只留圖示
      camBtn.setAttribute('aria-label', text.walk?.camLabel || label);
      camBtn.setAttribute('aria-pressed', String(!!on));
      camBtn.hidden = !show;
      camBtn.onclick = onToggle;
    },

    showErrors(list) {
      if (!list.length) return;
      errorBox.hidden = false;
      errorBox.textContent = text.loadError + ' ' + list.map((e) => e.file + '（' + e.message + '）').join('、');
    },
  };
}
