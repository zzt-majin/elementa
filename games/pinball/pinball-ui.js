// games/pinball/pinball-ui.js
// 守護神彈珠台的畫面（2026-12-28）：規則、選難度、玩的時候的分數和按鍵、最後一顆球掉了答題、成績、紀錄。
// 規則和物理在 engine/pinball.js，3D 在 games/pinball/scene.js。文字全部在 config/text.json 的 gameWorld.pin，一律用 textContent。
import { createPinball, stepPinball, control, letGo, revivePinball, pinCoins, PIN_LEVELS } from '../../engine/pinball.js';
import { newSeed } from '../../engine/rng.js';
import { el, fill, button } from '../poker/kit.js';

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'launch', ArrowDown: 'launch', KeyS: 'launch' };
const CALL_GAP = 2.2; // 守護神叫聲中間至少隔幾秒，才不會太吵
const FLOATS = 8; // 「+100」最多同時幾個
/** 還有幾顆球（正在玩的也算） */
const ballsLeft = (g) => g.balls + (g.mode === 'ready' || g.mode === 'play' ? 1 : 0);
const comma = (n) => Number(n || 0).toLocaleString('en-US');

/**
 * getState()：{ today: pinWeek 的結果, records: pinRecords 的結果, open 開放了沒, from '2027-01-16' }
 * makeScene()：第一次開始玩才做 3D；question()：回傳一題選擇題 { text, options: [{ text, correct }] } 或 null
 * onStart({ level, round })、onEnd({ level, round, score, coins })
 */
export function createPinballUI(root, { rules, text = {}, touch = false, sfx = null, getState, makeScene, question, onStart, onEnd, onOpenChange, body = document.body }) {
  const T = text.gameWorld?.pin || {};
  let active = false;
  let screen = ''; // 'lobby' | 'play' | 'end'
  let modal = ''; // '' | 'records'
  let phase = ''; // 玩的時候：'play'、'pause'、'count' 數 3、2、1、'fall' 最後一顆球剛掉、'ask' 答題
  let level = PIN_LEVELS[0];
  let round = 1;
  let g = null;
  let view = null;
  let timer = 0;
  let countN = 0;
  let last = null;
  let bestWas = null;
  let hud = {};
  let shown = {};
  let msgT = 0;
  let clock = 0;
  let calledAt = -99;
  const fingers = new Map(); // 哪根手指 → 'left' | 'right' | 'launch'
  const keys = new Set(); // 按著的鍵

  const play = (k, o) => sfx?.play?.(k, o);
  function setOpen(on) {
    if (active === on) return;
    active = on;
    root.hidden = !on;
    onOpenChange?.(on);
    if (!on) { stopPlay(); screen = ''; modal = ''; root.replaceChildren(); }
  }
  /** 玩到一半被關掉（換帳號）：不記成績，下次進來由 main 算 0 枚 */
  const close = () => setOpen(false);
  function listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    window[f]('keydown', onKey, true);
    window[f]('keyup', onKeyUp, true);
    window[f]('blur', onHide);
    document[f]('visibilitychange', onHide);
  }
  function stopPlay() {
    if (screen === 'play' || screen === 'end') { view?.leave(); listen(false); }
    body.classList.remove('cr-on', 'pb-on');
    root.classList.remove('cr-see');
    g = null;
    phase = '';
  }

  // ---------- 開始前 ----------
  function openLobby() {
    stopPlay();
    screen = 'lobby';
    modal = '';
    setOpen(true);
    render();
  }
  function start() {
    const st = getState();
    if (!st.open || st.today.left <= 0) return;
    round = st.today.nextRound;
    bestWas = st.records.best[level] || null;
    view = view || makeScene();
    if (screen !== 'play') listen(true);
    onStart?.({ level, round });
    g = createPinball(level, newSeed(), rules);
    screen = 'play';
    phase = 'play';
    modal = '';
    last = null;
    fingers.clear();
    keys.clear();
    view.enter();
    view.begin(g);
    body.classList.add('cr-on', 'pb-on');
    root.classList.add('cr-see');
    drawPlay();
    say(T.tips?.[touch ? 'touch' : 'key'], 6);
  }

  function lobbyNode(st) {
    const wrap = el('div', 'b2-lobby');
    wrap.append(el('h1', 'b2-title', T.title), el('p', 'pk-note', T.intro), el('div', 'b2-quota', fill(T.quota, st.today)));
    const [, m, d] = String(st.from).split('-').map(Number);
    const why = !st.open ? fill(T.locked, { m, d }) : !st.today.open ? T.over : st.today.left <= 0 ? T.full : '';
    const sec = el('section', 'b2-sec');
    const grid = el('div', 'b2-diff-grid');
    for (const k of PIN_LEVELS) {
      const L = rules.levels[k];
      const b = button('b2-diff-btn' + (level === k ? ' active' : ''), undefined, () => { level = k; render(); });
      const best = st.records.best[k];
      b.setAttribute('aria-pressed', String(level === k));
      b.append(el('span', 'b2-diff-name', T.levels?.[k]), el('span', 'b2-diff-rate', fill(T.rate, { per: comma(L.per), max: L.max })), el('span', 'b2-diff-desc cr-desc', L.desc), el('span', 'cr-best', best ? fill(T.best, { n: comma(best.score) }) : T.bestNone));
      grid.append(b);
    }
    sec.append(el('h2', '', T.pick), grid);
    wrap.append(sec);
    if (why) wrap.append(el('p', 'b2-bet-preview warn', why));
    const acts = el('div', 'b2-lobby-actions');
    acts.append(button('btn b2-start-btn', T.start, start, !!why), button('btn ghost', T.records, () => { modal = 'records'; render(); }), button('btn ghost', T.park, close));
    wrap.append(acts, howNode());
    return wrap;
  }
  function howNode() {
    const box = el('section', 'cr-how');
    box.append(el('h2', '', T.rulesTitle));
    const table = el('table', 'cr-keys');
    const row = (tag, cells) => { const tr = el('tr'); for (const c of cells) tr.append(el(tag, '', c)); return tr; };
    table.append(row('th', T.keysHead || []), ...(T.keys || []).map((r) => row('td', r)));
    const list = el('ul', 'cr-obs');
    for (const [icon, name, how] of T.parts || []) { const li = el('li'); const i = el('span', 'cr-ico', icon); i.setAttribute('aria-hidden', 'true'); const p = el('span'); p.append(el('b', '', name), el('span', '', fill(how, { double: rules.double }))); li.append(i, p); list.append(li); }
    const ul = el('ul', 'b2-rules-list');
    for (const line of T.rules || []) ul.append(el('li', '', fill(line, { balls: rules.balls, revives: rules.revives, max: rules.weekendMax, easy: rules.levels.easy.save, medium: rules.levels.medium.save, hard: rules.levels.hard.save })));
    box.append(table, list, ul);
    return box;
  }

  // ---------- 玩的時候 ----------
  function drawPlay() {
    const stage = el('div', 'cr-stage pb-stage');
    hud = { stage, score: el('b', 'cr-pill pb-score'), balls: el('b', 'cr-pill'), coins: el('b', 'cr-pill cr-star'), save: el('b', 'cr-pill cr-item'), twice: el('b', 'cr-pill pb-twice'), tip: el('p', 'cr-tip'), big: el('p', 'cr-big'), floats: [], fi: 0 };
    shown = {};
    const top = el('header', 'cr-top');
    const pills = el('div', 'cr-pills');
    pills.append(hud.score, hud.balls, hud.coins, hud.save, hud.twice);
    top.append(pills, button('btn ghost small', T.pause, doPause));
    hud.top = top;
    hud.tip.setAttribute('aria-live', 'polite');
    const go = el('button', 'pb-launch');
    go.type = 'button';
    hud.fill = el('i');
    go.append(hud.fill, el('span', '', T.launch));
    hud.go = go;
    const air = el('div', 'pb-air');
    for (let i = 0; i < FLOATS; i++) { const s = el('b', 'pb-pt'); hud.floats.push(s); air.append(s); }
    stage.append(top, air, hud.big, hud.tip, go);
    stage.addEventListener('pointerdown', (e) => {
      if (phase !== 'play' || e.target.closest('.btn')) return;
      const k = e.target.closest('.pb-launch') ? 'launch' : e.clientX < window.innerWidth / 2 ? 'left' : 'right';
      e.preventDefault();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fingers.set(e.pointerId, k);
      act(k, true);
    });
    const off = (e) => {
      const k = fingers.get(e.pointerId);
      if (!k) return;
      fingers.delete(e.pointerId);
      if (![...fingers.values()].includes(k)) act(k, false);
    };
    for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, off);
    stage.addEventListener('contextmenu', (e) => e.preventDefault()); // 手機按久了不要跳選單
    root.replaceChildren(stage);
    syncHud();
  }
  function put(k, node, value) { if (shown[k] !== value) { shown[k] = value; node.textContent = value; node.hidden = value === ''; } }
  function syncHud() {
    if (!g) return;
    put('score', hud.score, fill(T.score, { n: comma(g.score) }));
    put('balls', hud.balls, fill(T.balls, { n: ballsLeft(g) }));
    put('coins', hud.coins, fill(T.coins, { n: pinCoins(g.score, level, rules), max: g.level.max }));
    put('save', hud.save, g.save > 0 && !g.saved ? fill(T.save, { n: Math.ceil(g.save) }) : '');
    put('twice', hud.twice, g.double > 0 ? fill(T.twiceLeft, { n: Math.ceil(g.double) }) : '');
    put('big', hud.big, phase === 'count' ? String(countN) : '');
    const ready = g.mode === 'ready' && phase === 'play';
    if (shown.ready !== ready) { shown.ready = ready; hud.go.classList.toggle('on', ready); }
    const w = ready ? Math.round(g.charge * 50) * 2 : 0;
    if (shown.w !== w) { shown.w = w; hud.fill.style.height = w + '%'; }
    if (msgT <= 0) put('tip', hud.tip, '');
  }
  function say(s, sec) { msgT = s ? sec : 0; put('tip', hud.tip, s || ''); }
  function float(x, y, z, s, big) {
    const n = hud.floats[hud.fi++ % FLOATS];
    const p = view.toScreen(x, y, z);
    n.textContent = s;
    n.className = 'pb-pt' + (big ? ' big' : '');
    n.style.left = p.x + 'px';
    n.style.top = p.y + 'px';
    void n.offsetWidth; // 讓動畫從頭開始
    n.classList.add('go');
  }

  function act(k, on) {
    if (!g || phase !== 'play') return;
    for (const e of control(g, k, on)) handle(e);
  }
  function onKey(e) {
    if (screen !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      e.stopPropagation();
      if (phase === 'pause') resume(); else doPause();
      return;
    }
    if (phase === 'ask') {
      const n = Number(e.key);
      if (n >= 1 && n <= (hud.opts?.length || 0)) { e.preventDefault(); hud.opts[n - 1].click(); }
      return;
    }
    const k = KEYS[e.code];
    if (!k || phase === 'pause') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    keys.add(e.code);
    act(k, true);
  }
  function onKeyUp(e) {
    const k = KEYS[e.code];
    if (!k || !keys.delete(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    if (![...keys].some((c) => KEYS[c] === k)) act(k, false);
  }
  function onHide(e) { if (e.type === 'blur' || document.hidden) doPause(); }

  const SOUND = { flip: ['flip', 0.5], launch: ['whoosh', 0.8], bumper: ['ding', 0.6], sling: ['pop', 0.5], lane: ['star', 0.5], lanes: ['win', 0.6], spin: ['card', 0.6], card: ['chip', 0.9], cards: ['win', 0.8], zodiac: ['bubble', 0.5], double: ['fanfare', 0.6], hole: ['portal', 0.6], prize: ['star', 0.9], 'ramp-in': ['whoosh', 0.7], ramp: ['win', 0.6], save: ['bubble', 0.9], drain: ['pass', 0.9], kick: ['hop', 0.6], ask: ['', 0], over: ['', 0] };
  function call(id) {
    if (clock - calledAt < CALL_GAP) return;
    calledAt = clock;
    play('zodiac-' + id, { level: 0.45 });
  }
  function handle(e) {
    const s = SOUND[e.type];
    if (s?.[0]) play(s[0], { level: s[1] });
    view.event(e);
    const b = g.ball;
    if (e.points >= 100) float(b.x, 0.9 + (b.y || 0), b.z, '+' + comma(e.points), e.points >= 1000);
    if (e.type === 'bumper') call(e.id);
    if (e.type === 'guard') { calledAt = -99; call(e.i ? 'monkey' : 'rat'); say(T.guard?.[e.i], 1.8); }
    if (e.type === 'lanes') say(T.lanesDone, 1.8);
    if (e.type === 'cards') say(e.extra ? T.cardsBall : T.cardsDone, 2.4);
    if (e.type === 'double') say(fill(T.doubleOn, { n: rules.double }), 2.6);
    if (e.type === 'ramp') say(T.rampDone, 1.6);
    if (e.type === 'prize') say(e.kind === 'zodiac' ? T.prizeZodiac : fill(T.prizePoints, { n: comma(e.points) }), 2);
    if (e.type === 'save') say(T.saved, 2.4);
    if (e.type === 'drain' && g.mode === 'ready') say(fill(T.next, { n: g.balls + 1 }), 2.4);
    if (e.type === 'ask' || e.type === 'over') { phase = 'fall'; timer = 1; say(T.lastBall, 1.2); }
  }

  /** 四邊留給按鈕和分數的地方；橫的時候放左右兩邊，直的時候放上面和下面 */
  function room() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const wide = w > h * 1.05;
    if (shown.wide !== wide) { shown.wide = wide; hud.stage.classList.toggle('wide', wide); }
    if (wide) { const s = h < 500 ? 150 : 200; return [{ l: s, r: s, t: h < 500 ? 2 : 10, b: h < 500 ? 2 : 10 }, h >= 500]; }
    if (!shown.topH || shown.topW !== w) { shown.topW = w; shown.topH = hud.top.offsetTop + 88; }
    return [{ l: 4, r: 4, t: shown.topH, b: 92 }, true];
  }

  /** 每一格由 main 的動畫叫 */
  function frame(dt) {
    if (!g || !view) return;
    clock += dt;
    if (screen === 'play') {
      if (msgT > 0) msgT -= dt;
      if (phase === 'count') {
        timer -= dt;
        if (timer <= 0) { countN -= 1; timer = 0.7; if (countN > 0) play('hop', { level: 0.5 }); else phase = 'play'; }
      }
      if (phase === 'play') for (const e of stepPinball(g, dt)) { handle(e); if (phase !== 'play') break; }
      else if (phase === 'fall') { timer -= dt; if (timer <= 0) { if (g.mode === 'ask') ask(); else finish('over'); } }
    }
    if (!g) return;
    if (screen === 'play') view.fit(...room());
    if (phase !== 'pause') view.frame(dt, phase === 'play');
    if (screen === 'play') syncHud();
    view.render();
  }

  // ---------- 暫停 ----------
  function release() { fingers.clear(); keys.clear(); if (g) letGo(g); }
  function doPause() {
    if (screen !== 'play' || (phase !== 'play' && phase !== 'count')) return;
    phase = 'pause';
    release();
    const card = el('div', 'b2-modal-card small');
    const acts = el('div', 'b2-modal-actions');
    const go = button('btn', T.resume, resume);
    acts.append(go, button('btn ghost', T.leave, () => { cover(null); finish('leave'); }));
    card.append(el('h2', 'b2-modal-title', T.pauseTitle), el('p', 'b2-modal-body', fill(T.leaveNote, { coins: pinCoins(g.score, level, rules) })), acts);
    cover(card);
    go.focus({ preventScroll: true });
  }
  function resume() {
    if (phase !== 'pause') return;
    cover(null);
    if (g.mode === 'ready') { phase = 'play'; return; } // 球還沒發射，不用倒數
    phase = 'count';
    countN = 3;
    timer = 0.7;
    play('hop', { level: 0.5 });
  }
  function cover(card) {
    hud.stage?.querySelector('.b2-modal-back')?.remove();
    if (!card) return;
    const back = el('div', 'b2-modal-back');
    back.append(card);
    hud.stage.append(back);
  }

  // ---------- 最後一顆球掉了：答對 1 題多 1 顆球 ----------
  function ask() {
    phase = 'ask';
    release();
    let q = null;
    try { q = question?.() || null; } catch (err) { console.error(err); }
    if (!q) { goOn(); return; } // 出不了題（還沒有可以出的關卡）：直接多 1 顆球
    const card = el('div', 'b2-modal-card small cr-ask');
    const opts = el('div', 'opts cr-opts');
    const foot = el('div', 'cr-foot');
    foot.setAttribute('aria-live', 'polite');
    const now = g;
    hud.opts = q.options.map((o, i) => {
      const b = button('opt', o.text, () => {
        hud.opts.forEach((x, k) => { x.disabled = true; if (q.options[k].correct) x.classList.add('right'); });
        if (o.correct) {
          play('star');
          foot.append(el('p', 'cr-ok', T.right));
          setTimeout(() => { if (phase === 'ask' && g === now) goOn(); }, 900);
        } else {
          b.classList.add('wrong');
          play('lose');
          const p = el('p', '', T.wrong);
          p.append(el('b', '', q.options.find((x) => x.correct)?.text || ''));
          const end = button('btn', T.toEnd, () => finish('over'));
          foot.append(p, end);
          end.focus({ preventScroll: true });
        }
      });
      b.dataset.key = String(i + 1);
      return b;
    });
    opts.append(...hud.opts);
    card.append(el('h2', 'b2-modal-title', T.ask), el('p', 'prompt', q.text), opts, foot);
    cover(card);
  }
  function goOn() {
    cover(null);
    hud.opts = null;
    if (!revivePinball(g)) { finish('over'); return; }
    phase = 'play';
    say(T.moreBall, 2.4);
  }

  // ---------- 成績 ----------
  function finish(why) {
    if (screen !== 'play' || !g) return;
    const res = { level, round, score: g.score, coins: pinCoins(g.score, level, rules) };
    last = { ...res, why, fresh: res.score > 0 && res.score > (bestWas?.score || 0) };
    onEnd?.(res);
    play(last.fresh ? 'win' : 'pass');
    listen(false);
    body.classList.remove('pb-on');
    phase = 'end';
    screen = 'end';
    render();
  }
  function endNode(st) {
    const card = el('div', 'b2-end cr-end');
    card.append(el('h1', 'b2-end-title', last.why === 'leave' ? T.endLeave : T.endOver));
    if (last.fresh) card.append(el('p', 'cr-fresh', T.newBest));
    const nums = el('div', 'cr-nums');
    nums.append(el('b', '', fill(T.points, { n: comma(last.score) })));
    const best = st.records.best[level];
    card.append(nums, el('p', 'b2-end-money win', fill(T.endCoins, { coins: last.coins })));
    if (best) card.append(el('p', 'b2-end-bal', T.levels?.[level] + '　' + fill(T.best, { n: comma(best.score) })));
    const acts = el('div', 'b2-lobby-actions');
    acts.append(button('btn b2-start-btn', st.today.left > 0 ? fill(T.again, st.today) : st.today.open ? T.full : T.over, openLobby, st.today.left <= 0), button('btn ghost', T.records, () => { modal = 'records'; render(); }), button('btn ghost', T.park, close));
    card.append(acts);
    return card;
  }

  function render() {
    if (!active || screen === 'play') return;
    const st = getState();
    const old = root.querySelector('.b2-shell');
    const keep = old && old.dataset.screen === screen ? old.scrollTop : 0;
    const shell = el('div', 'b2-shell' + (screen === 'end' ? ' cr-clear' : ''));
    shell.dataset.screen = screen;
    shell.append(screen === 'end' ? endNode(st) : lobbyNode(st));
    if (modal) {
      const off = () => { modal = ''; render(); };
      const back = el('div', 'b2-modal-back');
      const card = el('div', 'b2-modal-card');
      card.append(pinRecordsNode(st.records, rules, text), button('btn b2-modal-close', T.ok, off));
      back.append(card);
      back.addEventListener('click', (e) => { if (e.target === back) off(); });
      shell.append(back);
    }
    root.replaceChildren(shell);
    shell.scrollTop = keep;
  }

  return {
    open: openLobby, close, frame,
    get isOpen() { return active; },
    /** 3D 要不要畫（玩的時候和成績出來的時候） */
    get drawing() { return active && !!g; },
    /** 檢查用 */
    debug: { get g() { return g; }, get phase() { return phase; }, get view() { return view; }, act, start: (l) => { if (l) level = l; start(); } },
    /** 遊樂園裡有空的時候先做一樣；全部做完回傳 false */
    warm() { view = view || makeScene(); return view.warm(); },
  };
}

/** 紀錄：每一種難度最高的一次＋最近幾局（「遊戲成績」也用） */
export function pinRecordsNode({ records, best }, rules, text = {}, max = 30) {
  const T = text.gameWorld?.pin || {};
  const box = el('section', 'cr-recs');
  box.append(el('h2', 'b2-modal-title', T.recordsTitle));
  if (!records.length) { box.append(el('p', 'b2-empty', T.recordsEmpty)); return box; }
  const top = el('div', 'cr-tops');
  for (const k of PIN_LEVELS) { const d = el('div', 'b2-stat'); const b = best[k]; d.append(el('span', '', T.levels?.[k]), el('b', '', b ? comma(b.score) : '—'), el('span', '', b ? T.unit : T.bestNone)); top.append(d); }
  const ul = el('ul', 'b2-rec-list');
  for (const r of records.slice(0, max)) {
    const li = el('li', 'b2-rec-row win');
    const left = el('div', 'b2-rec-main');
    const [, m, d] = r.day.split('-').map(Number);
    left.append(el('span', 'b2-rec-game', fill(T.recRow, { level: T.levels?.[r.level], n: comma(r.score) })), el('div', 'b2-rec-sub', `${m}/${d}`));
    const right = el('div', 'b2-rec-reward');
    right.append(el('b', 'pos', fill(T.recCoins, { coins: r.coins })));
    li.append(left, right);
    ul.append(li);
  }
  box.append(top, ul);
  return box;
}
