// world/room-mode.js
// 小木屋房間裡的按鈕和「用魔杖放家具」（2026-12-16 家長 ok）：
//   房間上方一條：「🏠 我的小木屋」「✦ 放家具」「🎨 改變設計」「🚪 出門」。
//   改變設計（2026-12-23）：world/room-design.js，打開時算「正在用」（active），不能走路、放家具。
//   放家具：不用先拿魔杖（2026-12-23），開始放時自己拿出來。選一樣（還沒解鎖的顯示 🔒 和還差幾關）→ 半透明家具跟著滑鼠、手指或方向鍵一格一格移，綠色可以、紅色不行；
//     「旋轉」（R）「放在這裡」（空白鍵）「取消」（Esc）。已經放好的按「搬動」，或拿著魔杖點一下家具。每樣家具 1 個。
// 能不能放、紀錄的格式在 engine/home.js；房間的樣子在 world/room3d.js、家具在 world/furniture.js；存檔、重畫由 world/main.js 做（ctx.onPut）。
import * as THREE from 'three';
import { furnDims, furnRect, furnCellNear, roomSpot, firstFreeSpot } from '../engine/home.js';
import { turnOf } from '../engine/craft.js';
import { makeGhost } from './crafts.js';
import { createRoomDesign } from './room-design.js';
import { ROOM_TOP } from './room3d.js';
import { makeFurniture } from './furniture.js';
import { watchBarHeight } from './bar-height.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** 選家具面板裡的小圖（自己畫的） */
const PICS = {
  desk: '<rect x="10" y="18" width="40" height="5" class="f"/><path d="M14 23 V44 M46 23 V44" stroke-width="3"/><rect x="52" y="26" width="12" height="4" class="f"/><path d="M54 30 V44 M62 30 V44 M62 26 V12" stroke-width="3"/>',
  bed: '<path d="M8 44 V14 M64 44 V30 M8 32 H64" stroke-width="4"/><rect x="10" y="24" width="14" height="8" rx="3" class="f"/><rect x="26" y="26" width="38" height="6" rx="2" class="s"/>',
  sofa: '<rect x="10" y="16" width="52" height="14" rx="4" class="f"/><rect x="6" y="22" width="10" height="18" rx="3" class="s"/><rect x="56" y="22" width="10" height="18" rx="3" class="s"/><rect x="14" y="30" width="44" height="10" rx="2" class="f"/>',
  coffee: '<rect x="12" y="22" width="48" height="5" rx="2" class="f"/><path d="M18 27 V42 M54 27 V42" stroke-width="3"/><circle cx="44" cy="16" r="5" class="s"/>',
  kitchen: '<rect x="6" y="22" width="44" height="22" class="f"/><rect x="52" y="8" width="14" height="36" rx="2" class="s"/><circle cx="18" cy="20" r="4"/><circle cx="34" cy="20" r="4"/>',
  bath: '<path d="M6 26 H50 V34 C50 42 44 44 38 44 H18 C12 44 6 42 6 34 Z" class="s"/><path d="M12 26 V12 H20" stroke-width="3"/><rect x="54" y="20" width="12" height="24" rx="5" class="f"/>',
};

export function createRoomMode(ctx) {
  const { hud, root, canvas, rules, touch, ghost: gconf = {} } = ctx;
  const T = () => ctx.text() || {};
  const L = (k) => (touch && T()[k + 'Touch']) || T()[k] || '';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const cell = rules.room.cell;

  let state = null; // { code, target（搬動時）, ci, cj, r, why }
  let ghost = null;
  let grid = null;

  // ---------- 房間上方的一條 ----------
  const top = el('div', 'room-bar');
  top.hidden = true;
  const tag = el('span', 'room-bar-tag', '');
  const furnBtn = el('button', 'btn small room-furn', '');
  furnBtn.type = 'button';
  furnBtn.addEventListener('click', (e) => { e.preventDefault(); openMenu(); });
  const designBtn = el('button', 'btn small room-look', '');
  designBtn.type = 'button';
  designBtn.addEventListener('click', (e) => { e.preventDefault(); designBtn.blur(); openDesign(); });
  const outBtn = el('button', 'btn small room-out', '');
  outBtn.type = 'button';
  outBtn.addEventListener('click', (e) => { e.preventDefault(); if (state) cancel(); ctx.leave(); });
  top.append(tag, furnBtn, designBtn, outBtn);
  root.append(top);
  const design = ctx.design && createRoomDesign({
    root,
    touch,
    text: () => T().style,
    ...ctx.design,
    onToggle: (on) => { ctx.design.onToggle?.(on); if (on) ctx.setHint(''); else ctx.restoreHint(); sync(); },
  });
  function openDesign() {
    if (!design || state || !ctx.inRoom() || !ctx.canUse() || hud.isOpen()) return false;
    return design.start();
  }
  // 下方的操作列（借魔杖建造的樣式）
  const bar = el('div', 'craftbar room-craftbar');
  bar.hidden = true;
  const status = el('p', 'craft-status');
  status.setAttribute('aria-live', 'polite');
  const btns = el('div', 'craft-btns');
  bar.append(status, btns);
  root.append(bar);
  watchBarHeight(root, bar);

  function sync() {
    const on = ctx.inRoom() && !ctx.busy?.() && !design?.isOpen(); // 看書、改變設計時收起來
    top.hidden = !on;
    if (!on) return;
    tag.textContent = T().roomTag || '';
    furnBtn.textContent = T().furnBtn || '';
    outBtn.textContent = T().leave || '';
    designBtn.textContent = T().style?.btn || '';
    designBtn.hidden = !design;
    furnBtn.disabled = !!state;
    designBtn.disabled = !!state;
  }

  // ---------- 選家具的面板 ----------
  function openMenu() {
    if (state || design?.isOpen() || !ctx.inRoom() || !ctx.canUse()) return false;
    const t = T();
    if (!ctx.hasWand()) { hud.flash(t.noWand || '', 6000); return false; } // 不用先拿在手上（2026-12-23）
    ctx.freshUnlock?.();
    const lay = ctx.layout();
    const nodes = [el('h2', '', t.furnTitle || ''), el('p', 'craft-lead', t.furnLead || '')];
    for (const code of Object.keys(rules.furniture)) {
      const f = rules.furniture[code];
      const st = ctx.unlock(f.unlock);
      const placed = lay.find((x) => x.code === code);
      const card = el('div', 'craft-card');
      card.dataset.type = code;
      const pic = el('div', 'craft-pic furn ' + code);
      pic.innerHTML = '<svg viewBox="0 0 72 50" aria-hidden="true">' + (PICS[code] || '') + '</svg>';
      const info = el('div', 'craft-info');
      info.append(el('b', 'craft-name', ctx.nameOf(code)), el('span', 'craft-size', fill(t.furnSize, { w: f.w, h: f.h })));
      if (placed) info.append(el('span', 'craft-tip', t.furnPlaced || ''));
      const btn = el('button', 'btn small craft-pick', placed ? t.furnMove || '' : t.furnPut || '');
      btn.type = 'button';
      if (!st.open) {
        btn.disabled = true;
        card.classList.add('off');
        info.append(el('span', 'craft-lack', fill(t.locked, { n: st.need }) + ctx.nameOf(code))); // 「…就能蓋廚房」
      }
      btn.addEventListener('click', () => start(code));
      card.append(pic, info, btn);
      nodes.push(card);
    }
    nodes.push(el('p', 'craft-hint', t.furnTip || ''));
    hud.showPanel(nodes, () => hud.close());
    return true;
  }

  // ---------- 放、搬 ----------
  function showGrid() {
    hideGrid();
    const W = (rules.room.w * cell) / 2;
    const H = (rules.room.h * cell) / 2;
    const pts = [];
    for (let x = -W; x <= W + 1e-6; x += cell) pts.push(x, 0, -H, x, 0, H);
    for (let z = -H; z <= H + 1e-6; z += cell) pts.push(-W, 0, z, W, 0, z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: gconf.grid || '#ffffff', transparent: true, opacity: 0.55 }));
    grid.position.y = ROOM_TOP + 0.06;
    grid.raycast = () => {};
    ctx.group().add(grid);
  }
  function hideGrid() { if (grid) { grid.parent?.remove(grid); grid.geometry.dispose(); grid = null; } }
  const others = () => ctx.layout().filter((f) => !state || f.code !== state.code);
  const princessCircle = () => { const p = ctx.princess(); return { x: p.x, z: p.z, r: p.r }; };

  function start(code, opts = {}) {
    if (state || design?.isOpen() || !ctx.inRoom()) return false;
    const st = ctx.unlock(rules.furniture[code]?.unlock);
    if (!rules.furniture[code] || !st.open) return false;
    if (!ctx.hasWand()) { hud.flash(T().noWand || '', 6000); return false; }
    hud.close();
    ctx.lendWand(true); // 自己拿出魔杖，放好或取消就換回原本的道具
    const placed = ctx.layout().find((x) => x.code === code);
    let pos = placed ? { ci: placed.ci, cj: placed.cj, r: placed.r } : null;
    if (!pos) {
      const p = ctx.princess();
      const d = furnDims(code, 0, rules);
      const ahead = Math.max(d.w, d.h) * cell * 0.5 + 0.8;
      const c = furnCellNear(code, p.x + Math.sin(p.heading) * ahead, p.z + Math.cos(p.heading) * ahead, 0, rules);
      pos = { ...c, r: 0 };
      if (roomSpot({ code, ...pos, others: others(), princess: princessCircle() }, rules)) pos = firstFreeSpot(code, others(), rules, princessCircle()) || pos;
    }
    state = { code, target: placed?.target || '', ...pos, why: '' };
    const f = rules.furniture[code];
    const size = { w: f.w * cell, d: f.h * cell };
    ghost = makeGhost(makeFurniture(code, ctx.lookOf(code), size), size, gconf);
    ctx.group().add(ghost.group);
    if (state.target) ctx.hideObj(state.target, true);
    showGrid();
    bar.hidden = false;
    btns.replaceChildren(...[[L('rotate'), 'ghost rot', rotate], [L('furnHere'), 'go', confirm], [L('cancel'), 'ghost no', cancel]].map(([label, cls, fn]) => {
      const b = el('button', 'btn ' + cls, label);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.preventDefault(); fn(); });
      return b;
    }));
    ctx.setHint(L('furnHint'));
    sync();
    refresh();
    return true;
  }
  function refresh() {
    if (!state) return;
    const rc = furnRect(state.code, state.ci, state.cj, state.r, rules);
    ghost.group.position.set(rc.cx, ROOM_TOP, rc.cz);
    ghost.group.rotation.y = turnOf(state.r);
    state.why = roomSpot({ code: state.code, ci: state.ci, cj: state.cj, r: state.r, others: others(), princess: princessCircle() }, rules);
    ghost.setOk(!state.why);
    const t = T();
    status.textContent = state.why ? (t.spot || {})[state.why] || state.why : t.spotOk || '';
    status.classList.toggle('ok', !state.why);
    status.classList.toggle('bad', !!state.why);
    const go = btns.querySelector('.go');
    if (go) go.disabled = !!state.why;
  }
  function step(dx, dz) { if (!state) return; state.ci += dx; state.cj += dz; refresh(); }
  function rotate() {
    if (!state) return;
    const before = furnRect(state.code, state.ci, state.cj, state.r, rules);
    state.r = (state.r + 1) % 4;
    Object.assign(state, furnCellNear(state.code, before.cx, before.cz, state.r, rules));
    refresh();
  }
  function confirm() {
    if (!state) return false;
    refresh();
    if (state.why) return false;
    const s = state;
    exitUI();
    return ctx.onPut({ code: s.code, target: s.target, ci: s.ci, cj: s.cj, r: s.r });
  }
  function cancel() {
    if (!state) return false;
    exitUI();
    return true;
  }
  function exitUI() {
    if (state?.target) ctx.hideObj(state.target, false);
    state = null;
    ghost?.group.parent?.remove(ghost.group);
    ghost = null;
    hideGrid();
    bar.hidden = true;
    ctx.restoreHint();
    ctx.lendWand(false, 900);
    sync();
  }

  // ---------- 鍵盤 ----------
  const ARROWS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
  window.addEventListener('keydown', (e) => {
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    if (e.ctrlKey || e.metaKey || e.altKey || !ctx.inRoom()) return;
    if (design?.isOpen()) { if (e.code === 'Escape') { design.cancel(); e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (!state) {
      if (e.code === 'KeyB' && !e.repeat && ctx.canUse() && !hud.isOpen()) { openMenu(); e.preventDefault(); }
      return;
    }
    let used = true;
    if (ARROWS[e.code]) {
      const [sx, sy] = ARROWS[e.code];
      const d = ctx.screenDir(sx, sy);
      if (Math.abs(d.x) >= Math.abs(d.z)) step(Math.sign(d.x), 0); else step(0, Math.sign(d.z));
    } else if (e.code === 'KeyR') { if (!e.repeat) rotate(); }
    else if (e.code === 'Escape') cancel();
    else if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      if (tg && tg.tagName === 'BUTTON') return;
      confirm();
    } else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });

  // ---------- 滑鼠、手指 ----------
  let down = null;
  function aimAt(e) {
    const p = ctx.floorPoint(e);
    if (!p || !state) return;
    const c = furnCellNear(state.code, p.x, p.z, state.r, rules);
    if (c.ci === state.ci && c.cj === state.cj) return;
    state.ci = c.ci;
    state.cj = c.cj;
    refresh();
  }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', (e) => { if (state && e.pointerType === 'mouse') aimAt(e); });
  canvas.addEventListener('pointerup', (e) => {
    const tap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8;
    down = null;
    if (!tap || !ctx.inRoom()) return;
    if (state) { aimAt(e); return; }
    // 拿著魔杖點一下家具：搬動它
    if (design?.isOpen() || !ctx.canUse() || hud.isOpen()) return;
    const code = ctx.pickFurniture(e);
    if (code) { if (ctx.holdingWand()) start(code); else hud.flash(T().needWand || '', 5000); }
  });

  return {
    active: () => !!state || !!design?.isOpen(),
    sync,
    openMenu,
    start,
    rotate,
    confirm,
    cancel,
    step,
    abort() { if (state) exitUI(); design?.cancel(); },
    openDesign,
    design,
    debug: () => (state ? { code: state.code, target: state.target, ci: state.ci, cj: state.cj, r: state.r, why: state.why, status: status.textContent } : null),
  };
}
