// world/craft-mode.js
// 用魔杖蓋建築、調整位置的操作（2026-11-29 家長決定，第 2 段）：
//   建造：拿著魔杖，右下角「建造」（B）→ 選盪鞦韆／溜滑梯／溜索 → 半透明建築跟著滑鼠、手指或方向鍵一格一格移，
//         綠色可以、紅色不行；「旋轉」（R）「蓋在這裡」（空白鍵）「取消」（Esc）。按「蓋在這裡」才扣材料。
//         溜索：選一座已經蓋好的橋（橋會亮），高台自己蓋在橋旁邊，「換一邊」（R）。
//   調整位置：右上角「調整位置」→ 島上出現格子，點一棟建築再拖（或方向鍵、Tab 換下一棟），「旋轉」「調整完畢」「取消」。
//         每一棟只能在自己那座島上移；溜索不能移；調整時小公主不動。
// 能不能放、紀錄的格式在 engine/crafts.js；建築的樣子在 world/crafts.js；存檔、重畫島由 world/main.js 做（ctx 的 onCraft、onZip、onPlace、restore）。
import * as THREE from 'three';
import { lackOf, sizeOf, dims, rectOf, cellNear, turnOf, checkSpot, zipCheck, bestZipSpot, ORIGINALS } from '../engine/craft.js';
import { makeCraft, makeGhost, makeMarker, makeGrid, makeBridgeGlow } from './crafts.js';
import { edgeK } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）
import { watchBarHeight } from './bar-height.js';

const TOP = 0.9;
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** 選建築的面板裡的小圖（自己畫的） */
const PICS = {
  swing: '<path d="M8 44 L20 8 L32 44 M40 44 L52 8 L64 44 M18 8 H54" stroke-width="4"/><path d="M30 8 V32 M42 8 V32" stroke-width="2"/><rect x="27" y="32" width="18" height="5" rx="2" class="f"/>',
  slide: '<path d="M14 44 V16 M30 44 V16 M10 16 H34 M14 22 H30 M14 30 H30 M14 38 H30" stroke-width="3"/><path d="M30 16 C44 18 50 40 66 42" stroke-width="6" class="s"/>',
  zipline: '<path d="M6 44 V14 H20 V44 M52 44 V14 H66 V44" stroke-width="3"/><path d="M4 14 L13 6 L22 14 M50 14 L59 6 L68 14" stroke-width="3"/><path d="M13 10 L59 10" stroke-width="2"/><rect x="31" y="11" width="8" height="9" rx="2" class="f"/>',
  gondola: '<path d="M4 12 L68 8" stroke-width="3"/><path d="M36 10 V18" stroke-width="3"/><rect x="20" y="18" width="32" height="26" rx="7" class="s"/><rect x="25" y="23" width="10" height="11" rx="2" class="f"/><rect x="37" y="23" width="10" height="11" rx="2" class="f"/>',
  cannon: '<path d="M10 40 L18 26 L44 8 L52 19 L27 38 Z" class="s"/><circle cx="22" cy="37" r="8" stroke-width="3" fill="none"/><circle cx="60" cy="8" r="4" class="f"/><path d="M50 44 H70 M53 44 V38 M67 44 V38 M51 37 H69" stroke-width="3"/>',
  portal: '<ellipse cx="36" cy="41" rx="24" ry="6" class="s"/><path d="M16 38 C10 22 22 10 32 8 M56 38 C62 22 50 10 40 8" stroke-width="3"/><ellipse cx="36" cy="24" rx="13" ry="4" stroke-width="2"/><path d="M36 2 L40 8 L36 14 L32 8 Z" class="f"/>',
  cabin: '<path d="M8 24 L36 6 L64 24 Z" class="s"/><rect x="14" y="24" width="44" height="20" class="f"/><rect x="31" y="30" width="10" height="14"/><rect x="18" y="28" width="9" height="8"/><rect x="45" y="28" width="9" height="8"/>',
};

export function createCraftMode(ctx) {
  const { scene, canvas, hud, root, rules, ghost: gconf = {}, touch } = ctx;
  const T = () => ctx.text() || {};
  const L = (k) => (touch && T()[k + 'Touch']) || T()[k] || '';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const cell = rules.cell;

  let state = null; // { kind: 'place', … } | { kind: 'zip', … } | { kind: 'adjust', … }
  let ghost = null;
  let ghost2 = null;
  let glows = [];
  let grids = [];
  const marker = makeMarker(gconf);
  marker.hide();
  scene.add(marker.mesh);
  const focusPoint = new THREE.Vector3();

  // ---------- 畫面上的按鈕 ----------
  const buildBtn = el('button', 'btn build-btn');
  buildBtn.type = 'button';
  buildBtn.hidden = true;
  buildBtn.append(el('span', 'build-star', '✦'), el('span', 'build-label', L('buildBtn')));
  buildBtn.addEventListener('click', (e) => { e.preventDefault(); openMenu(); });
  root.append(buildBtn);
  const adjustBtn = el('button', 'btn small adjust-btn');
  adjustBtn.type = 'button';
  adjustBtn.hidden = true;
  adjustBtn.setAttribute('aria-label', T().adjustLabel || T().adjust || '');
  adjustBtn.setAttribute('aria-pressed', 'false');
  adjustBtn.append(el('span', '', T().adjust || ''));
  adjustBtn.addEventListener('click', (e) => { e.preventDefault(); if (state?.kind === 'adjust') done(); else startAdjust(); });
  const mapBtn = root.querySelector('#map');
  if (mapBtn) mapBtn.after(adjustBtn); else (root.querySelector('.top') || root).append(adjustBtn);
  // 下方的操作列：一行狀態（綠色可以／紅色為什麼不行）＋按鈕
  const bar = el('div', 'craftbar');
  bar.hidden = true;
  const status = el('p', 'craft-status');
  status.setAttribute('aria-live', 'polite');
  const btns = el('div', 'craft-btns');
  bar.append(status, btns);
  root.append(bar);
  watchBarHeight(root, bar);
  function setButtons(list) {
    btns.replaceChildren(...list.map(([label, cls, fn]) => {
      const b = el('button', 'btn ' + cls, label);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.preventDefault(); fn(); });
      return b;
    }));
  }
  function setStatus(text, ok) {
    status.textContent = text;
    status.classList.toggle('ok', ok === true);
    status.classList.toggle('bad', ok === false);
    const go = btns.querySelector('.go');
    if (go) go.disabled = ok === false;
  }

  let shownBuild = null;
  let shownAdjust = null;
  /** 每一格：建造、調整位置按鈕要不要出現 */
  function sync() {
    const b = !state && ctx.canBuild();
    if (b !== shownBuild) { shownBuild = b; buildBtn.hidden = !b; }
    // 「調整位置」一直在（手機的直排小圓鈕才不會空一格）；不能用的時候（地圖、正在蓋建築）變灰
    const has = ctx.hasKid();
    const a = state?.kind === 'adjust' || (!state && ctx.showAdjust());
    const key = has + '|' + a;
    if (key !== shownAdjust) { shownAdjust = key; adjustBtn.hidden = !has; adjustBtn.disabled = !a; }
    adjustBtn.setAttribute('aria-pressed', String(state?.kind === 'adjust'));
  }

  // ---------- 選建築的面板 ----------
  /** fromPanel：從溜索選橋那一頁按「返回」回來（面板本來就開著） */
  function openMenu(fromPanel = false) {
    if (state || !ctx.canBuild({ panel: fromPanel === true })) return false;
    ctx.freshUnlock?.(); // 剛達標還沒記的先記（2026-12-23）
    const t = T();
    const mats = ctx.mats();
    const nodes = [el('h2', '', t.buildTitle || ''), el('p', 'craft-lead', t.buildLead || ''), el('p', 'craft-have', fill(t.buildHave, mats))];
    const bridges = ctx.bridges();
    const free = bridges.filter((b) => !b.hasZip);
    const ride = ctx.nextRide(bridges.length > 0 && !free.length); // 溜索、觀光纜車…照蓋的先後（2026-12-23）
    let anyLack = false;
    for (const type of ['swing', 'slide', 'zipline']) {
      const ty = rules.types[type];
      const lack = lackOf(mats, type, rules);
      const card = el('div', 'craft-card');
      card.dataset.type = type;
      const pic = el('div', 'craft-pic ' + type);
      pic.innerHTML = '<svg viewBox="0 0 72 50" aria-hidden="true">' + PICS[type === 'zipline' ? ride.code : type] + '</svg>';
      const info = el('div', 'craft-info');
      info.append(el('b', 'craft-name', type === 'zipline' ? ride.name : ty.name), el('span', 'craft-size', fill(t.buildSize, { w: ty.w, h: ty.h })), el('span', 'craft-cost', fill(t.buildCost, ty)));
      if (type === 'zipline') info.append(el('span', 'craft-tip', fill(t.buildRideTip, ride)), el('span', 'craft-tip', t.buildZipTip || ''));
      let why = '';
      if (!lack.ok) {
        anyLack = true;
        const parts = [];
        if (lack.wood) parts.push(fill(t.buildLackWood, { n: lack.wood }));
        if (lack.stone) parts.push(fill(t.buildLackStone, { n: lack.stone }));
        why = fill(t.buildLack, { list: parts.join('、') });
      } else if (type === 'zipline' && !bridges.length) why = t.buildZipNoBridge || '';
      else if (type === 'zipline' && !free.length) why = t.buildZipAllDone || '';
      const btn = el('button', 'btn small craft-pick', t.buildPick || '');
      btn.type = 'button';
      btn.disabled = !!why;
      if (why) { info.append(el('span', 'craft-lack', why)); card.classList.add('off'); }
      btn.addEventListener('click', () => { if (type === 'zipline') zipList(free); else startPlace(type); });
      card.append(pic, info, btn);
      nodes.push(card);
    }
    // 小木屋（2026-12-16）：期末考複習解鎖，不用木材石材，每人 1 間
    const cab = ctx.homeCabin?.();
    if (cab) {
      const H = ctx.homeText?.() || {};
      const ty = rules.types.cabin;
      const card = el('div', 'craft-card');
      card.dataset.type = 'cabin';
      const pic = el('div', 'craft-pic cabin');
      pic.innerHTML = '<svg viewBox="0 0 72 50" aria-hidden="true">' + PICS.cabin + '</svg>';
      const info = el('div', 'craft-info');
      info.append(el('b', 'craft-name', ty.name), el('span', 'craft-size', fill(t.buildSize, { w: ty.w, h: ty.h })), el('span', 'craft-cost', H.cabinCost || ''));
      const why = !cab.open ? fill(H.locked, { n: cab.need }) + ty.name : cab.built ? H.cabinHave || '' : '';
      const btn = el('button', 'btn small craft-pick', t.buildPick || '');
      btn.type = 'button';
      btn.disabled = !!why;
      if (why) { info.append(el('span', 'craft-lack', why)); card.classList.add('off'); }
      btn.addEventListener('click', () => startPlace('cabin'));
      card.append(pic, info, btn);
      nodes.push(card);
    }
    if (anyLack) nodes.push(el('p', 'craft-hint', t.buildLackTip || ''));
    hud.showPanel(nodes, () => ctx.back());
    return true;
  }
  function zipList(list) {
    const t = T();
    const nodes = [el('h2', '', t.buildZipWhich || ''), el('p', 'craft-lead', t.buildZipTip || '')];
    for (const b of list) {
      const btn = el('button', 'btn craft-bridge', b.name);
      btn.type = 'button';
      btn.dataset.bridge = b.key;
      btn.addEventListener('click', () => startZip(b.key));
      nodes.push(btn);
    }
    hud.showPanel(nodes, () => openMenu(true));
  }

  // ---------- 格子、半透明建築 ----------
  function showGrids() {
    hideGrids();
    for (const code of ctx.ownCodes()) {
      const g = ctx.groupOf(code);
      if (!g) continue;
      const grid = makeGrid(ctx.grassR(code), cell, gconf, ctx.shapeOf?.(code) || null);
      g.add(grid);
      grids.push(grid);
    }
  }
  function hideGrids() { for (const g of grids) g.parent?.remove(g); grids = []; }
  function dropGhosts() {
    for (const gh of [ghost, ghost2]) gh?.group.parent?.remove(gh.group);
    ghost = null;
    ghost2 = null;
    for (const g of glows) g.mesh.parent?.remove(g.mesh);
    glows = [];
  }
  const sizeM = (type) => ({ w: rules.types[type].w * cell, d: rules.types[type].h * cell });
  function newGhost(type, code, ride = null) {
    const t = rules.types[type];
    const gh = makeGhost(makeCraft(ride?.code || type, ride?.colors || t.colors, sizeM(type)), sizeM(type), gconf);
    ctx.groupOf(code)?.add(gh.group);
    return gh;
  }
  const reasonAt = (code, rect, except = new Set()) => checkSpot({ rect, ...ctx.blockers(code, except) }, rules);
  const badText = (why) => (T().spotBad || {})[why] || why;
  const worldRect = (code, rc) => { const p = ctx.islandPos(code); return { ...rc, cx: rc.cx + p.x, cz: rc.cz + p.z }; };

  // ---------- 蓋盪鞦韆、溜滑梯 ----------
  function placeRect(s) {
    const t = rules.types[s.type];
    const d = dims(t.w, t.h, s.r);
    const rc = rectOf(s.ci, s.cj, d.w, d.h, cell);
    return { cx: rc.cx, cz: rc.cz, hw: (t.w * cell) / 2, hh: (t.h * cell) / 2, a: turnOf(s.r) };
  }
  /**
   * 放建築：type 是 swing／slide，或商店買的 vending（2026-12-05）。
   * opts = { here: 確定按鈕的字, hint: 下方提示, ok: 綠色時的字, onCancel: 按取消時呼叫（販賣機：沒有買） }
   */
  function startPlace(type, opts = {}) {
    const code = ctx.princessIsland();
    if (!code) { hud.flash(opts.noIsland || badText('island'), 4000); return false; }
    ctx.back();
    const p = ctx.princess();
    const o = ctx.islandPos(code);
    const d = sizeOf(type, 0, rules);
    // 一開始放在小公主前面一點
    const ahead = Math.max(d.w, d.h) * cell * 0.5 + 2;
    const c = cellNear(p.x + Math.sin(p.heading) * ahead - o.x, p.z + Math.cos(p.heading) * ahead - o.z, d.w, d.h, cell);
    state = { kind: 'place', type, island: code, ci: c.ci, cj: c.cj, r: 0, why: '', opts };
    ghost = newGhost(type, code);
    showGrids();
    ctx.follow(() => focusPoint);
    bar.hidden = false;
    bar.dataset.mode = 'place';
    bar.dataset.type = type;
    setButtons([[L('rotate'), 'ghost rot', rotate], [opts.here || L('buildHere'), 'go', confirm], [L('buildCancel'), 'ghost no', cancel]]);
    ctx.setHint(opts.hint || L('buildPlaceHint'));
    refresh();
    return true;
  }
  function refreshPlace() {
    const s = state;
    const rc = placeRect(s);
    ghost.group.position.set(rc.cx, TOP, rc.cz);
    ghost.group.rotation.y = rc.a;
    let why = reasonAt(s.island, rc);
    if (!why && !lackOf(ctx.mats(), s.type, rules).ok) why = 'money';
    s.why = why;
    ghost.setOk(!why);
    const w = worldRect(s.island, rc);
    focusPoint.set(w.cx, TOP, w.cz);
    setStatus(why ? badText(why) : s.opts?.ok || T().spotOk || '', !why);
  }

  // ---------- 蓋溜索 ----------
  /** 兩頭島上會擋到的東西（蓋的時候小公主不會動，開始時看一次就好） */
  const zipEnds = (s) => ({ from: { ...ctx.islandPos(s.from), ...ctx.blockers(s.from) }, to: { ...ctx.islandPos(s.to), ...ctx.blockers(s.to) } });
  /** 這一邊最好的候選位置（都放不下就回傳 0） */
  const firstFree = (s, side) => bestZipSpot({ line: s.line, side, ends: s.ends }, rules);
  /** 「擋到的 2 棵樹、1 顆石頭會自動移開」 */
  function clearText({ tree, stone }) {
    const parts = [];
    if (tree) parts.push(fill(T().zipClearTree, { n: tree }));
    if (stone) parts.push(fill(T().zipClearStone, { n: stone }));
    return parts.length ? fill(T().zipClear, { list: parts.join('、') }) : '';
  }
  function startZip(key) {
    const b = ctx.bridges().find((x) => x.key === key && !x.hasZip);
    if (!b) return false;
    ctx.back();
    const s = { kind: 'zip', bridge: key, from: b.from, to: b.to, line: b.line, side: 1, n: 1, why: '' };
    s.ends = zipEnds(s);
    const n1 = firstFree(s, 1);
    const n2 = firstFree(s, 2);
    // 先給離橋頭近的那一邊（前 9 個都算近，兩邊一樣就右邊）
    const far = (n) => (n ? Math.max(9, n) : Infinity);
    if (far(n2) < far(n1)) { s.side = 2; s.n = n2; } else if (n1) s.n = n1;
    state = s;
    const ride = ctx.nextRide();
    ghost = newGhost('zipline', b.from, ride);
    ghost2 = newGhost('zipline', b.to, ride);
    const glow = makeBridgeGlow(b.line, gconf);
    scene.add(glow.mesh);
    glows.push(glow);
    showGrids();
    ctx.focus({ x: b.line.mid.x, z: b.line.mid.z }, 0.62);
    bar.hidden = false;
    bar.dataset.mode = 'zip';
    setButtons([[L('zipSide'), 'ghost rot', rotate], [L('buildHere'), 'go', confirm], [L('buildCancel'), 'ghost no', cancel]]);
    ctx.setHint(fill(L('buildZipHint'), ride));
    refresh();
    if (!n1 && !n2) hud.flash(fill(T().zipNoRoom, ride), 7000);
    return true;
  }
  function refreshZip() {
    const s = state;
    const c = zipCheck(s, rules);
    for (const [gh, rc] of [[ghost, c.a], [ghost2, c.b]]) {
      gh.group.position.set(rc.cx, TOP, rc.cz);
      gh.group.rotation.y = rc.a;
    }
    let why = c.why;
    if (!why && !lackOf(ctx.mats(), 'zipline', rules).ok) why = 'money';
    s.why = why;
    ghost.setOk(!why);
    ghost2.setOk(!why);
    setStatus(why ? badText(why) : clearText(c.clear) || T().spotOk || '', !why);
  }

  // ---------- 調整位置 ----------
  function startAdjust() {
    if (state) return false;
    const why = ctx.canAdjust();
    if (why) { hud.flash(T()[why] || '', 4000); return false; }
    ctx.back();
    const items = new Map();
    for (const code of ctx.ownCodes()) {
      const g = ctx.groupOf(code);
      for (const rc of g?.userData.walk?.rects || []) {
        if (!rc.movable || !rc.obj) continue;
        const orig = ORIGINALS.includes(rc.kind) || rc.kind === 'board';
        const r = orig && !rc.a ? 0 : ((Math.round((rc.a || 0) / (Math.PI / 2)) % 4) + 4) % 4;
        const d = sizeOf(rc.kind, r, rules);
        const c = cellNear(rc.cx, rc.cz, d.w, d.h, cell);
        items.set(rc.target, { target: rc.target, island: code, kind: rc.kind, rc, obj: rc.obj, ci: c.ci, cj: c.cj, r, moved: false, why: '' });
      }
    }
    state = { kind: 'adjust', items, sel: null, drag: null };
    showGrids();
    bar.hidden = false;
    bar.dataset.mode = 'adjust';
    setButtons([[L('adjustRotate'), 'ghost rot', rotate], [L('adjustDone'), 'go', done], [L('adjustCancel'), 'ghost no', cancel]]);
    ctx.setHint(L('adjustHint'));
    setStatus(T().adjustPick || '', null);
    sync();
    return true;
  }
  function itemRect(it) {
    const t = it.kind === 'board' ? (rules.board || { w: 3, h: 1 }) : (ORIGINALS.includes(it.kind) ? rules.originals : rules.types[it.kind]);
    const d = dims(t.w, t.h, it.r);
    const rc = rectOf(it.ci, it.cj, d.w, d.h, cell);
    return { cx: rc.cx, cz: rc.cz, hw: (t.w * cell) / 2, hh: (t.h * cell) / 2, a: turnOf(it.r) };
  }
  /** 把建築搬到 (ci, cj)、轉 r：3D 物件跟著動，島上記的那一塊也跟著改（別棟判斷疊到時才會用新的位置） */
  function applyItem(it) {
    const rc = itemRect(it);
    Object.assign(it.rc, rc);
    it.obj.position.x = rc.cx;
    it.obj.position.z = rc.cz;
    it.obj.rotation.y = rc.a;
    it.moved = true;
  }
  function select(it) {
    if (!it) return;
    state.sel = it;
    ctx.follow(() => focusPoint);
    refresh();
  }
  function refreshAdjust() {
    const it = state.sel;
    if (!it) { marker.hide(); return; }
    const w = worldRect(it.island, it.rc);
    it.why = reasonAt(it.island, it.rc, new Set([it.target]));
    marker.show(w, !it.why);
    focusPoint.set(w.cx, TOP, w.cz);
    const name = ctx.nameOf(it.target, it.kind);
    setStatus(it.why ? name + '：' + badText(it.why) : name + '：' + (T().adjustOk || ''), !it.why);
    const go = btns.querySelector('.go');
    if (go) go.disabled = false; // 調整完畢隨時可以按（紅色的會提醒）
  }
  function nextItem() {
    const list = [...state.items.values()];
    if (!list.length) return;
    const p = ctx.princess();
    const pos = (it) => worldRect(it.island, it.rc);
    list.sort((a, b) => Math.hypot(pos(a).cx - p.x, pos(a).cz - p.z) - Math.hypot(pos(b).cx - p.x, pos(b).cz - p.z));
    const i = state.sel ? list.indexOf(state.sel) : -1;
    select(list[(i + 1) % list.length]);
  }
  function done() {
    if (state?.kind !== 'adjust') return false;
    const moved = [...state.items.values()].filter((it) => it.moved);
    for (const it of moved) it.why = reasonAt(it.island, it.rc, new Set([it.target]));
    const bad = moved.find((it) => it.why);
    if (bad) { select(bad); hud.flash(T().adjustBad || '', 5000); return false; }
    const list = moved.map((it) => ({ target: it.target, island: it.island, kind: it.kind, ci: it.ci, cj: it.cj, r: it.r }));
    exitUI();
    if (!list.length) { hud.flash(T().adjustSame || '', 3000); ctx.restore(); return true; }
    ctx.onPlace(list);
    return true;
  }

  // ---------- 共用：移動、旋轉、確定、取消 ----------
  function refresh() {
    if (state?.kind === 'place') refreshPlace();
    else if (state?.kind === 'zip') refreshZip();
    else if (state?.kind === 'adjust') refreshAdjust();
  }
  function step(dx, dz) {
    if (state?.kind === 'place') { state.ci += dx; state.cj += dz; refresh(); }
    else if (state?.kind === 'adjust' && state.sel) { state.sel.ci += dx; state.sel.cj += dz; applyItem(state.sel); refresh(); }
  }
  /** 轉 90 度，中心盡量不動 */
  function turnAbout(s, kind) {
    const before = kind === 'adjust' ? itemRect(s) : placeRect(s);
    s.r = (s.r + 1) % 4;
    const d = sizeOf(kind === 'adjust' ? s.kind : s.type, s.r, rules);
    const c = cellNear(before.cx, before.cz, d.w, d.h, cell);
    s.ci = c.ci;
    s.cj = c.cj;
  }
  function rotate() {
    if (state?.kind === 'place') { turnAbout(state, 'place'); refresh(); }
    else if (state?.kind === 'zip') {
      const side = state.side === 2 ? 1 : 2;
      state.side = side;
      state.n = firstFree(state, side) || 1;
      refresh();
    } else if (state?.kind === 'adjust') {
      if (!state.sel) { hud.flash(T().adjustPick || '', 2500); return; }
      turnAbout(state.sel, 'adjust');
      applyItem(state.sel);
      refresh();
    }
  }
  function confirm() {
    if (state?.kind === 'adjust') return done();
    if (!state || (state.kind !== 'place' && state.kind !== 'zip')) return false;
    refresh();
    if (state.why) return false; // 紅色：下方已經寫了為什麼不行
    const s = state;
    exitUI();
    if (s.kind === 'place') return ctx.onCraft({ type: s.type, island: s.island, ci: s.ci, cj: s.cj, r: s.r });
    return ctx.onZip({ bridge: s.bridge, side: s.side, n: s.n });
  }
  /** 取消：放的時候什麼都不扣；調整位置時建築回到原來的地方 */
  function cancel() {
    if (!state) return false;
    const wasAdjust = state.kind === 'adjust';
    const onCancel = state.kind === 'place' ? state.opts?.onCancel : null;
    exitUI();
    if (wasAdjust) ctx.restore();
    onCancel?.();
    return true;
  }
  function exitUI() {
    state = null;
    dropGhosts();
    hideGrids();
    marker.hide();
    bar.hidden = true;
    ctx.lockDrag(false);
    ctx.followPrincess();
    ctx.restoreHint();
    ctx.placeEnd?.(); // 自己拿出來的魔杖換回原本的道具（2026-12-23）
    sync();
  }

  // ---------- 鍵盤 ----------
  const ARROWS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
  window.addEventListener('keydown', (e) => {
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!state) {
      if (e.code === 'KeyB' && !e.repeat) { if (ctx.canBuild()) { if (openMenu()) e.preventDefault(); } else ctx.buildBlocked?.(); } // 溜滑板時：提示先下來（2026-12-13）
      return;
    }
    let used = true;
    if (ARROWS[e.code]) {
      // 方向鍵照畫面的方向，換成島上的格子方向（東西南北取最接近的）
      const [sx, sy] = ARROWS[e.code];
      const d = ctx.screenDir(sx, sy);
      if (Math.abs(d.x) >= Math.abs(d.z)) step(Math.sign(d.x), 0); else step(0, Math.sign(d.z));
    } else if (e.code === 'KeyR') { if (!e.repeat) rotate(); }
    else if (e.code === 'Tab' && state.kind === 'adjust') nextItem();
    else if (e.code === 'Escape') cancel();
    else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      if (tg && tg.tagName === 'BUTTON') return; // 焦點在按鈕上：讓按鈕自己處理
      confirm();
    } else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });

  // ---------- 滑鼠、手指 ----------
  let down = null;
  const islandAtPoint = (p) => ctx.ownCodes().find((code) => { const o = ctx.islandPos(code); return Math.hypot(p.x - o.x, p.z - o.z) < ctx.grassR(code) * edgeK(ctx.shapeOf?.(code) || null, p.x - o.x, p.z - o.z); }) || '';
  /** 放的時候：建築移到指的地方（指到別座自己的島就換過去） */
  function aimAt(e) {
    const p = ctx.groundPoint(e);
    if (!p || state?.kind !== 'place') return;
    const code = islandAtPoint(p);
    if (!code) return;
    if (code !== state.island) {
      state.island = code;
      ctx.groupOf(code)?.add(ghost.group);
    }
    const o = ctx.islandPos(code);
    const d = sizeOf(state.type, state.r, rules);
    const c = cellNear(p.x - o.x, p.z - o.z, d.w, d.h, cell);
    if (c.ci === state.ci && c.cj === state.cj) return;
    state.ci = c.ci;
    state.cj = c.cj;
    refresh();
  }
  function dragTo(e) {
    const it = state?.drag;
    if (!it) return;
    const p = ctx.groundPoint(e);
    if (!p) return;
    const o = ctx.islandPos(it.island);
    const d = sizeOf(it.kind, it.r, rules);
    const c = cellNear(p.x - o.x, p.z - o.z, d.w, d.h, cell);
    if (c.ci === it.ci && c.cj === it.cj) return;
    it.ci = c.ci;
    it.cj = c.cj;
    applyItem(it);
    refresh();
  }
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY };
    if (state?.kind !== 'adjust') return;
    const hit = ctx.pickTarget(e);
    if (!hit) return;
    if (hit.zip) { hud.flash(T().adjustNoZip || '', 3000); return; }
    const it = state.items.get(hit.target);
    if (!it) return;
    if (state.sel !== it) select(it);
    state.drag = it;
    ctx.lockDrag(true);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (state?.kind === 'place' && e.pointerType === 'mouse') aimAt(e);
    else if (state?.kind === 'adjust' && state.drag) dragTo(e);
  });
  const up = (e) => {
    const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8;
    down = null;
    if (state?.kind === 'adjust' && state.drag) { state.drag = null; ctx.lockDrag(false); return; }
    if (tap && state?.kind === 'place') aimAt(e);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { down = null; if (state?.drag) { state.drag = null; ctx.lockDrag(false); } });

  return {
    /** 正在放建築或調整位置（小公主不走、鍵盤給這裡用） */
    active: () => !!state,
    mode: () => state?.kind || '',
    sync,
    openMenu,
    startPlace,
    startZip,
    startAdjust,
    rotate,
    confirm,
    cancel,
    done,
    step,
    nextItem,
    select: (target) => { if (state?.kind === 'adjust') select(state.items.get(target)); },
    /** 島要重畫了（換小孩、雲端合併）：直接結束，不存 */
    abort() { if (state) exitUI(); },
    update(dt, t) { for (const g of glows) g.update(t); },
    debug: () => {
      if (!state) return { mode: '' };
      if (state.kind === 'adjust') {
        return { mode: 'adjust', sel: state.sel?.target || '', why: state.sel?.why ?? '', items: [...state.items.values()].map((it) => ({ target: it.target, island: it.island, kind: it.kind, ci: it.ci, cj: it.cj, r: it.r, moved: it.moved, why: it.why, x: it.obj.position.x, z: it.obj.position.z })) };
      }
      const base = { mode: state.kind, why: state.why, ok: ghost?.ok ?? null, status: status.textContent };
      return state.kind === 'place' ? { ...base, type: state.type, island: state.island, ci: state.ci, cj: state.cj, r: state.r } : { ...base, bridge: state.bridge, side: state.side, n: state.n };
    },
  };
}
