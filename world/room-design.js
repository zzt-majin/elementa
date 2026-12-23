// world/room-design.js
// 小木屋「🎨 改變設計」的面板（2026-12-23 家長 ok）：畫面下面一塊，上面看得到房間。
//   分頁（牆壁、地板…）→ 點一種，房間馬上變成那個樣子（還沒存）→「換好了」才存；「取消」變回原本的。
//   還沒解鎖的（🔒）也可以先看樣子；「🔓 選這種」用掉 1 次，解鎖以後才能換上。
// 規則、紀錄在 engine/room-style.js，圖案在 world/room-styles.js，存檔和重畫由 world/main.js 做（ctx）。
import { styleOpen, styleOf } from '../engine/room-style.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

export function createRoomDesign(ctx) {
  const { root, rules, touch } = ctx;
  const T = () => ctx.text() || {};
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const button = (cls, label, fn) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', (e) => { e.preventDefault(); fn(); }); return b; };
  const items = Object.keys(rules.items);

  let open = false;
  let tab = items[0];
  let saved = {}; // 打開面板時用的
  let good = {}; // 換好了會存的（都是能用的）
  let look = {}; // 現在房間裡看到的
  let note = '';

  const box = el('section', 'room-design');
  box.hidden = true;
  const head = el('div', 'rs-head');
  const tabs = el('div', 'rs-tabs');
  const left = el('span', 'rs-left');
  head.append(tabs, left);
  const list = el('div', 'rs-list');
  const status = el('p', 'rs-status');
  status.setAttribute('aria-live', 'polite');
  const btns = el('div', 'rs-btns');
  const pickBtn = button('btn small rs-pick', '', pick);
  const doneBtn = button('btn small rs-done', '', done);
  const cancelBtn = button('btn small ghost rs-cancel', '', cancel);
  btns.append(pickBtn, doneBtn, cancelBtn);
  box.append(head, list, status, btns);
  root.append(box);

  const isOpen = (item, code) => styleOpen(item, code, ctx.builds(), rules);
  const nameOf = (item, code) => T().names?.[item]?.[code] || T().names?.furniture?.[code] || code;

  /** 清單整個重畫（換分頁、解鎖以後）；點一種只改框框，捲到哪裡才不會跑掉 */
  function drawList() {
    ctx.clearPictures?.();
    list.replaceChildren(...rules.items[tab].map((s) => {
      const lock = !isOpen(tab, s.code);
      const b = button('rs-item', undefined, () => choose(s.code));
      b.dataset.code = s.code;
      b.classList.toggle('lock', lock);
      const pic = el('span', 'rs-pic');
      const paint = (url) => { if (url) pic.style.backgroundImage = 'url(' + url + ')'; };
      paint(ctx.picture(tab, s, paint)); // 家具的小圖一張一張慢慢畫好
      if (lock) pic.append(el('i', 'rs-lock', '🔒'));
      b.append(pic, el('span', 'rs-name', nameOf(tab, s.code)));
      if (lock) b.setAttribute('aria-label', nameOf(tab, s.code) + ' ' + (T().locked || ''));
      return b;
    }));
  }
  function sync() {
    const t = T();
    const p = ctx.picks();
    const at = tabs.scrollLeft; // 手機的分頁可以左右滑，重畫以後停在原本的地方
    tabs.replaceChildren(...items.map((it) => {
      const b = button('rs-tab', t.items?.[it] || it, () => setTab(it));
      b.classList.toggle('on', it === tab);
      b.setAttribute('aria-pressed', String(it === tab));
      if (ctx.lockText?.(it)) { b.classList.add('lock'); b.prepend('🔒 '); }
      return b;
    }));
    tabs.scrollLeft = at;
    left.textContent = p.left ? fill(t.left, { n: p.left }) : p.need ? fill(t.leftNone, { n: p.need }) : t.leftAll || '';
    for (const b of list.children) {
      const on = b.dataset.code === look[tab];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('using', b.dataset.code === saved[tab]);
    }
    const name = nameOf(tab, look[tab]);
    const lock = !isOpen(tab, look[tab]);
    status.textContent = note || (lock ? fill(p.left ? t.canPick : p.need ? t.cantPick : t.cantPickAll, { name, n: p.need })
      : ctx.missing?.(tab) ? fill(t.noFurn, { name: t.items?.[tab] || tab })
      : look[tab] === saved[tab] ? fill(t.using, { name }) + (t.tip || '') : fill(t.ok, { name }));
    pickBtn.textContent = t.pick || '';
    pickBtn.hidden = !lock;
    pickBtn.disabled = !p.left;
    doneBtn.textContent = t.done || '';
    doneBtn.disabled = lock;
    cancelBtn.textContent = (touch && t.cancelTouch) || t.cancel || '';
  }
  function show() { ctx.preview(look); }
  function choose(code) {
    if (!open || !styleOf(tab, code, rules)) return;
    note = '';
    look = { ...look, [tab]: code };
    if (isOpen(tab, code)) good = { ...good, [tab]: code };
    show();
    sync();
  }
  function setTab(it) {
    if (!open || !rules.items[it]) return;
    note = ctx.lockText?.(it) || ''; // 這樣家具還沒解鎖：告訴小孩還差幾關，不換分頁
    if (note) { sync(); return; }
    look = { ...good }; // 只是看看的（還沒解鎖）變回來
    tab = it;
    show();
    drawList();
    sync();
    for (const box2 of [tabs, list]) box2.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }
  /** 用 1 次，把現在看的這一種解鎖 */
  function pick() {
    const code = look[tab];
    if (!open || isOpen(tab, code) || !ctx.onPick(tab, code)) return;
    good = { ...good, [tab]: code };
    note = fill(T().picked, { name: nameOf(tab, code) });
    drawList();
    sync();
  }
  function done() {
    if (!open || !isOpen(tab, look[tab])) return;
    const change = items.filter((it) => good[it] !== saved[it]).map((it) => ({ item: it, code: good[it] }));
    close();
    if (change.length) ctx.onSave(change);
    ctx.preview(null);
  }
  function cancel() {
    if (!open) return false;
    close();
    ctx.preview(null); // 變回存好的樣子
    return true;
  }
  function close() {
    open = false;
    box.hidden = true;
    ctx.onToggle?.(false);
    ctx.clearPictures?.(true);
  }

  return {
    isOpen: () => open,
    start() {
      if (open || !items.length) return false;
      saved = ctx.current();
      good = { ...saved };
      look = { ...saved };
      note = '';
      open = true;
      box.hidden = false;
      ctx.onToggle?.(true);
      setTab(rules.items[tab] && !ctx.lockText?.(tab) ? tab : items[0]);
      return true;
    },
    cancel,
    choose,
    setTab,
    pick,
    done,
    debug: () => ({ open, tab, saved, good, look, left: left.textContent, status: status.textContent }),
  };
}
