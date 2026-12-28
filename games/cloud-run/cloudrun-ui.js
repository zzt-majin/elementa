// games/cloud-run/cloudrun-ui.js
// 雲端快跑的畫面（2026-12-28）：規則、選難度、跑的時候的字和按鍵、撞到答題、成績、紀錄。
// 規則在 engine/cloudrun.js，3D 在 games/cloud-run/scene.js。文字全部在 config/text.json 的 gameWorld.run，一律用 textContent。
import { createRun, stepRun, press, reviveRun, practiceTip, metersOf, runCoins, betterRun, RUN_LEVELS } from '../../engine/cloudrun.js';
import { newSeed } from '../../engine/rng.js';
import { el, fill, button } from '../poker/kit.js';

const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', ArrowDown: 'slide', KeyS: 'slide' };
const SWIPE = 22; // 手指滑多遠才算（像素）

/**
 * getState()：{ today: runWeek 的結果, records: runRecords 的結果, open 開放了沒, from '2027-01-16', weekendOpen }
 * makeScene()：第一次開始跑才做 3D；question()：回傳一題選擇題 { text, options: [{ text, correct }] } 或 null
 * onStart({ level, round })、onEnd({ level, round, meters, stars, coins })
 */
export function createCloudRunUI(root, { rules, text = {}, touch = false, sfx = null, getState, makeScene, question, onStart, onEnd, onOpenChange, body = document.body }) {
  const T = text.gameWorld?.run || {};
  let active = false;
  let screen = ''; // 'lobby' | 'play' | 'end'
  let modal = ''; // '' | 'rules' | 'records'
  let phase = ''; // 玩的時候：'count' 數 3、2、1、'run'、'pause'、'fall' 剛撞到、'ask' 答題、'cheer' 到終點
  let level = RUN_LEVELS[0];
  let round = 1;
  let run = null;
  let view = null;
  let timer = 0;
  let countN = 0;
  let last = null;
  let bestWas = null;
  let hud = {};
  let shown = {};
  let swipe = null;
  let msgT = 0;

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
  function stopPlay() {
    if (screen === 'play' || screen === 'end') {
      view?.leave();
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('blur', onHide);
    }
    body.classList.remove('cr-on');
    root.classList.remove('cr-see');
    run = null;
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
    if (screen !== 'play') {
      window.addEventListener('keydown', onKey, true);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('blur', onHide);
    }
    onStart?.({ level, round });
    run = createRun(level, newSeed(), rules);
    screen = 'play';
    modal = '';
    last = null;
    view.enter({ sfx: play });
    view.begin(run);
    body.classList.add('cr-on');
    root.classList.add('cr-see');
    drawPlay();
    count();
  }
  function count() { phase = 'count'; countN = 3; timer = 0.8; play('hop', { level: 0.5 }); syncHud(); }

  function lobbyNode(st) {
    const wrap = el('div', 'b2-lobby');
    wrap.append(el('h1', 'b2-title', T.title), el('p', 'pk-note', T.intro), el('div', 'b2-quota', fill(T.quota, st.today)));
    const [, m, d] = String(st.from).split('-').map(Number);
    const why = !st.open && st.weekendOpen ? fill(T.locked, { m, d }) : !st.today.open ? T.over : st.today.left <= 0 ? T.full : '';
    const sec = el('section', 'b2-sec');
    const grid = el('div', 'b2-diff-grid');
    for (const k of RUN_LEVELS) {
      const L = rules.levels[k];
      const b = button('b2-diff-btn' + (level === k ? ' active' : ''), undefined, () => { level = k; render(); });
      const best = st.records.best[k];
      b.setAttribute('aria-pressed', String(level === k));
      b.append(el('span', 'b2-diff-name', T.levels?.[k]), el('span', 'b2-diff-rate', fill(T.goalLine, { goal: L.goal, coins: runCoins(L.goal, k, rules) })), el('span', 'b2-diff-desc cr-desc', L.desc), el('span', 'cr-best', best ? fill(T.best, { n: best.meters, stars: best.stars }) : T.bestNone));
      grid.append(b);
    }
    sec.append(el('h2', '', T.pick), grid);
    wrap.append(sec);
    if (why) wrap.append(el('p', 'b2-bet-preview warn', why));
    const acts = el('div', 'b2-lobby-actions');
    acts.append(button('btn b2-start-btn', T.start, start, !!why), button('btn ghost', T.records, () => { modal = 'records'; render(); }), button('btn ghost', T.park, close));
    wrap.append(acts, howNode()); // 出發按鈕放在規則上面，手機也不用往下捲
    return wrap;
  }
  function howNode() {
    const box = el('section', 'cr-how');
    box.append(el('h2', '', T.rulesTitle));
    const table = el('table', 'cr-keys');
    const row = (tag, cells) => { const tr = el('tr'); for (const c of cells) tr.append(el(tag, '', c)); return tr; };
    table.append(row('th', T.keysHead || []), ...(T.keys || []).map((r) => row('td', r)));
    const obs = el('ul', 'cr-obs');
    for (const [icon, name, how] of T.obstacles || []) { const li = el('li'); const i = el('span', 'cr-ico', icon); i.setAttribute('aria-hidden', 'true'); const p = el('span'); p.append(el('b', '', name), el('span', '', how)); li.append(i, p); obs.append(li); }
    const ul = el('ul', 'b2-rules-list');
    for (const line of T.rules || []) ul.append(el('li', '', fill(line, { per: rules.perMeters, practice: rules.practice, revives: rules.revives, max: rules.weekendMax })));
    box.append(table, obs, ul);
    return box;
  }

  // ---------- 跑的時候 ----------
  function drawPlay() {
    const stage = el('div', 'cr-stage');
    const top = el('header', 'cr-top');
    hud = {
      m: el('b', 'cr-pill'), s: el('b', 'cr-pill cr-star'), b: el('b', 'cr-pill cr-item', T.bubble), g: el('b', 'cr-pill cr-item'),
      bar: el('i'), tip: el('p', 'cr-tip'), big: el('p', 'cr-big'),
    };
    shown = {};
    const pills = el('div', 'cr-pills');
    pills.append(hud.m, hud.s, hud.b, hud.g);
    const pause = button('btn ghost small', T.pause, doPause);
    top.append(pills, pause);
    const bar = el('div', 'cr-bar');
    bar.append(hud.bar);
    hud.tip.setAttribute('aria-live', 'polite');
    stage.append(top, bar, hud.big, hud.tip);
    stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; swipe = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    stage.addEventListener('pointermove', (e) => {
      if (!swipe || e.pointerId !== swipe.id) return;
      const dx = e.clientX - swipe.x;
      const dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
      swipe = null; // 滑一次算一下，手指離開再滑
      act(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'jump' : 'slide');
    });
    const off = () => { swipe = null; };
    stage.addEventListener('pointerup', off);
    stage.addEventListener('pointercancel', off);
    hud.stage = stage;
    root.replaceChildren(stage);
    syncHud();
  }
  /** 只改有變的字 */
  function put(k, node, value) { if (shown[k] !== value) { shown[k] = value; node.textContent = value; node.hidden = value === ''; } }
  function syncHud() {
    if (!run) return;
    put('m', hud.m, fill(T.meters, { n: metersOf(run) }));
    put('s', hud.s, fill(T.stars, { n: run.stars }));
    put('b', hud.b, run.safe > 0 && !run.bubble ? T.safeOn : run.bubble ? T.bubble : '');
    put('g', hud.g, run.magnet > 0 ? fill(T.magnet, { n: Math.ceil(run.magnet) }) : '');
    const w = Math.round(run.d / run.course.goal * 200) / 2;
    if (shown.w !== w) { shown.w = w; hud.bar.style.width = w + '%'; }
    put('big', hud.big, phase === 'count' ? (countN > 0 ? String(countN) : T.go) : '');
    if (msgT <= 0) { const tip = phase === 'run' || phase === 'count' ? practiceTip(run) : ''; put('tip', hud.tip, tip ? T.tips?.[touch ? 'touch' : 'key']?.[tip] || '' : ''); }
  }
  function say(s, sec) { msgT = sec; put('tip', hud.tip, s || ''); }

  function act(key) {
    if (!run || phase !== 'run') return;
    for (const e of press(run, key)) handle(e);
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
    if (!e.repeat) act(k);
  }
  function onHide(e) { if (e.type === 'blur' || document.hidden) doPause(); }

  const SOUND = { star: ['star', 0.5], jump: ['hop', 0.7], slide: ['whoosh', 0.7], item: ['bubble', 0.9], stumble: ['bump', 0.6], pop: ['pop', 0.9], hit: ['bump', 1] };
  function handle(e) {
    if (SOUND[e.type]) play(SOUND[e.type][0], { level: SOUND[e.type][1] });
    view.event(e);
    if (e.type === 'stumble') say(T.stumble, 1.6);
    if (e.type === 'pop') say(T.pop, 1.6);
    if (e.type === 'hit') { phase = 'fall'; timer = 0.9; say(T.hits?.[e.cause], 1); }
    if (e.type === 'goal') { phase = 'cheer'; hud.stage.classList.add('done'); timer = 3.4; play('win'); play('firework', { delay: 0.5, level: 0.7 }); say('', 0); }
  }

  /** 每一格由 main 的動畫叫 */
  function frame(dt) {
    if (!run || !view) return;
    if (msgT > 0) msgT -= dt;
    let moving = false;
    if (phase === 'count') {
      timer -= dt;
      if (timer <= 0) {
        if (countN <= 0) phase = 'run';
        else { countN -= 1; timer = countN > 0 ? 0.8 : 0.45; play(countN > 0 ? 'hop' : 'star', { level: 0.6 }); if (countN === 0) phase = 'run'; }
      }
    }
    if (phase === 'run') {
      moving = true;
      for (const e of stepRun(run, dt)) handle(e);
      if (countN === 0 && timer > 0) { timer -= dt; put('big', hud.big, timer > 0 ? T.go : ''); }
    } else if (phase === 'fall') {
      timer -= dt;
      if (timer <= 0) { if (run.revives > 0) ask(); else finish('hit'); }
    } else if (phase === 'cheer') {
      timer -= dt;
      if (timer <= 0) finish('goal');
    }
    if (!run) return;
    if (phase !== 'pause') view.frame(dt, moving);
    if (screen === 'play' && !(phase === 'run' && timer > 0)) syncHud();
    view.render();
  }

  // ---------- 暫停 ----------
  function doPause() {
    if (screen !== 'play' || (phase !== 'run' && phase !== 'count')) return;
    phase = 'pause';
    const coins = runCoins(metersOf(run), level, rules);
    const card = el('div', 'b2-modal-card small');
    const acts = el('div', 'b2-modal-actions');
    const go = button('btn', T.resume, resume);
    acts.append(go, button('btn ghost', T.leave, () => { cover(null); finish('leave'); }));
    card.append(el('h2', 'b2-modal-title', T.pauseTitle), el('p', 'b2-modal-body', fill(T.leaveNote, { coins })), acts);
    cover(card);
    go.focus({ preventScroll: true });
  }
  function resume() { if (phase !== 'pause') return; cover(null); count(); }
  function cover(card) {
    hud.stage?.querySelector('.b2-modal-back')?.remove();
    if (!card) return;
    const back = el('div', 'b2-modal-back');
    back.append(card);
    hud.stage.append(back);
  }

  // ---------- 撞到：答對 1 題接著跑 ----------
  function ask() {
    phase = 'ask';
    let q = null;
    try { q = question?.() || null; } catch (err) { console.error(err); }
    if (!q) { goOn(); return; } // 出不了題（還沒有可以出的關卡）：直接接著跑
    const card = el('div', 'b2-modal-card small cr-ask');
    const opts = el('div', 'opts cr-opts');
    const foot = el('div', 'cr-foot');
    foot.setAttribute('aria-live', 'polite');
    hud.opts = q.options.map((o, i) => {
      const b = button('opt', o.text, () => {
        hud.opts.forEach((x, k) => { x.disabled = true; if (q.options[k].correct) x.classList.add('right'); });
        if (o.correct) {
          play('star');
          foot.append(el('p', 'cr-ok', T.right));
          setTimeout(() => { if (phase === 'ask') goOn(); }, 900);
        } else {
          b.classList.add('wrong');
          play('lose');
          const p = el('p', '', T.wrong);
          p.append(el('b', '', q.options.find((x) => x.correct)?.text || ''));
          const end = button('btn', T.toEnd, () => finish('hit'));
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
    if (!reviveRun(run)) { finish('hit'); return; }
    view.revive();
    count();
  }

  // ---------- 成績 ----------
  function finish(why) {
    if (screen !== 'play' || !run) return;
    const meters = metersOf(run);
    const res = { level, round, meters, stars: run.stars, coins: runCoins(meters, level, rules) };
    last = { ...res, why, fresh: meters > rules.practice && (!bestWas || betterRun(res, bestWas)) };
    onEnd?.(res);
    if (why !== 'goal') play('pass');
    phase = 'end';
    screen = 'end';
    render();
  }
  function endNode(st) {
    const card = el('div', 'b2-end cr-end');
    card.append(el('h1', 'b2-end-title', last.why === 'goal' ? T.endGoal : last.why === 'leave' ? T.endLeave : T.endHit));
    if (last.fresh) card.append(el('p', 'cr-fresh', T.newBest));
    const nums = el('div', 'cr-nums');
    nums.append(el('b', '', fill(T.meters, { n: last.meters })), el('b', '', fill(T.stars, { n: last.stars })));
    const best = st.records.best[level];
    card.append(nums, el('p', 'b2-end-money win', fill(T.endCoins, { coins: last.coins })));
    if (best) card.append(el('p', 'b2-end-bal', T.levels?.[level] + '　' + fill(T.best, { n: best.meters, stars: best.stars })));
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
      card.append(runRecordsNode(st.records, rules, text), button('btn b2-modal-close', T.ok, off));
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
    /** 3D 要不要畫（跑的時候和成績出來的時候） */
    get drawing() { return active && !!run; },
    /** 檢查用 */
    debug: { get run() { return run; }, get phase() { return phase; }, get view() { return view; }, act, start: (l) => { if (l) level = l; start(); }, warm: () => { view = view || makeScene(); return view.warm(); } },
    /** 遊樂園裡有空的時候先做一隻守護神，開始跑才不會等 */
    warm() { view = view || makeScene(); return view.warm(); },
  };
}

/** 紀錄：每一種難度最好的一次＋最近幾局（「遊戲成績」也用） */
export function runRecordsNode({ records, best }, rules, text = {}, max = 30) {
  const T = text.gameWorld?.run || {};
  const box = el('section', 'cr-recs');
  box.append(el('h2', 'b2-modal-title', T.recordsTitle));
  if (!records.length) { box.append(el('p', 'b2-empty', T.recordsEmpty)); return box; }
  const top = el('div', 'cr-tops');
  for (const k of RUN_LEVELS) { const d = el('div', 'b2-stat'); const b = best[k]; d.append(el('span', '', T.levels?.[k]), el('b', '', b ? fill(T.meters, { n: b.meters }) : '—'), el('span', '', b ? fill(T.stars, { n: b.stars }) : T.bestNone)); top.append(d); }
  const ul = el('ul', 'b2-rec-list');
  for (const r of records.slice(0, max)) {
    const li = el('li', 'b2-rec-row ' + (r.goal ? 'win' : 'back'));
    const left = el('div', 'b2-rec-main');
    const [, m, d] = r.day.split('-').map(Number);
    left.append(el('span', 'b2-rec-game', fill(T.recRow, { level: T.levels?.[r.level], n: r.meters, stars: r.stars })), el('div', 'b2-rec-sub', `${m}/${d}` + (r.goal ? ' ・ ' + T.recGoal : '')));
    const right = el('div', 'b2-rec-reward');
    right.append(el('b', 'pos', fill(T.recCoins, { coins: r.coins })));
    li.append(left, right);
    ul.append(li);
  }
  box.append(top, ul);
  return box;
}
