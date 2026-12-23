// world/hotbar-ui.js
// 快捷列（畫面下方 10 格，鍵盤 1～9、0）和道具輪盤（按住 E；平板按「全部」）。2026-12-13 家長定。
// 這裡只管畫面；按下去要做什麼由 engine/hotbar.js 決定、world/main.js 執行。
// 所有文字都用 textContent 放進畫面，不會被當成 HTML。
import { itemPicture } from './equip.js';
import { slotLabel } from '../engine/hotbar.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
}

/**
 * root：放快捷列的地方；text：config/text.json 的 toys；touch：平板（不畫數字、空格子後面不畫）
 * onSlot(i)：按了第 i 格；onAll()：平板按「全部」；onPick(code)：輪盤選了一個道具
 */
export function createHotbar({ root, text = {}, touch = false, onSlot = () => {}, onAll = () => {}, onPick = () => {} }) {
  const bar = el('div', 'hotbar');
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', text.hotbarLabel || '');
  root.append(bar);
  let wheel = null;
  let hover = '';
  let tapMode = false;

  /** view：engine/hotbar.js 的 barView；items：全部道具的資料 */
  function render(view, items) {
    bar.replaceChildren();
    let last = -1;
    view.forEach((v, i) => { if (v.code && v.owned) last = i; });
    view.forEach((v, i) => {
      if (touch && i > last) return; // 平板：最後一個有道具的格子後面不畫，省位置
      const item = v.show ? items.find((x) => x.code === v.show) : null;
      const b = el('button', 'hot-slot' + (v.held ? ' held' : '') + (v.code && !v.owned ? ' locked' : '') + (!v.code ? ' empty' : ''));
      b.type = 'button';
      b.dataset.slot = String(i);
      if (item && v.owned) b.append(itemPicture(item, touch ? 30 : 34));
      else if (v.code) b.append(el('span', 'hot-lock', '？'));
      if (!touch) b.append(el('span', 'hot-key', slotLabel(i)));
      const name = item && v.owned ? item.name : (v.code ? text.hotbarLocked : text.hotbarEmptyName) || '';
      b.setAttribute('aria-label', fill(text.hotbarSlotLabel, { n: slotLabel(i), item: name }));
      b.setAttribute('aria-pressed', String(!!v.held));
      b.addEventListener('click', (e) => { e.preventDefault(); b.blur(); onSlot(i); });
      bar.append(b);
    });
    const all = el('button', 'hot-slot hot-all');
    all.type = 'button';
    all.append(el('span', 'hot-all-text', text.hotbarAll || ''));
    if (!touch) all.append(el('span', 'hot-key', 'E'));
    all.setAttribute('aria-label', text.wheelTitle || '');
    all.addEventListener('click', (e) => { e.preventDefault(); all.blur(); onAll(); });
    bar.append(all);
  }
  function show(on) { bar.hidden = !on; root.classList.toggle('hot-on', !!on); if (!on) closeWheel(); }
  // 快捷列多高（手機會排成兩排）：下方提示、進入按鈕照這個往上讓，才不會被蓋住（2026-12-23）
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (bar.offsetHeight) root.style.setProperty('--hot-h', bar.offsetHeight + 'px'); }).observe(bar);

  /**
   * 打開道具輪盤：list 是道具代號（engine/hotbar.js 的 wheelList），held 是手上拿的。
   * tap = true（平板、點「全部」）：點一個就拿出來，點旁邊關掉；false（按住 E）：滑鼠移過去，放開 E 就拿出來
   */
  function openWheel(list, items, held = '', tap = false) {
    closeWheel();
    tapMode = tap;
    hover = '';
    wheel = el('div', 'hotwheel-back');
    const ring = el('div', 'hotwheel');
    ring.setAttribute('role', 'dialog');
    ring.setAttribute('aria-label', text.wheelTitle || '');
    const mid = el('div', 'hotwheel-mid');
    mid.append(el('b', '', text.wheelTitle || ''), el('span', '', (tap ? text.wheelHintTap : text.wheelHint) || ''));
    ring.append(mid);
    // 10 個以內排一圈；超過的排在裡面第二圈
    const outer = list.slice(0, 10);
    const inner = list.slice(10);
    const place = (codes, radius) => codes.forEach((code, k) => {
      const item = items.find((x) => x.code === code);
      if (!item) return;
      const a = -Math.PI / 2 + (k * Math.PI * 2) / codes.length;
      const b = el('button', 'hotwheel-item' + (code === held ? ' held' : ''));
      b.type = 'button';
      b.style.left = `calc(50% + ${(Math.cos(a) * radius).toFixed(1)}%)`;
      b.style.top = `calc(50% + ${(Math.sin(a) * radius).toFixed(1)}%)`;
      b.append(itemPicture(item, 40), el('span', 'hotwheel-name', item.name));
      b.addEventListener('pointerenter', () => setHover(code, b));
      b.addEventListener('focus', () => setHover(code, b));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pick(code); });
      ring.append(b);
    });
    place(outer, inner.length ? 40 : 37);
    place(inner, 22);
    wheel.append(ring);
    wheel.addEventListener('click', (e) => { if (e.target === wheel) closeWheel(); });
    root.append(wheel);
    if (tap) ring.querySelector('.hotwheel-item')?.focus();
  }
  function setHover(code, b) {
    hover = code;
    wheel?.querySelectorAll('.hotwheel-item.hover').forEach((x) => x.classList.remove('hover'));
    b.classList.add('hover');
  }
  function pick(code) { closeWheel(); onPick(code); }
  /** 放開 E：滑鼠停在哪一個就拿出來；沒停在任何一個就只是關掉 */
  function releaseWheel() {
    if (!wheel || tapMode) return;
    const code = hover;
    closeWheel();
    if (code) onPick(code);
  }
  function closeWheel() { wheel?.remove(); wheel = null; hover = ''; }

  return { render, show, openWheel, releaseWheel, closeWheel, wheelOpen: () => !!wheel, isTap: () => tapMode };
}
