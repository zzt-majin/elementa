// world/read-zoom.js
// 「🔍＋」「🔍－」（2026-12-28 家長 ok）：作答、看答案、學習卡、期末考卡片的字和圖一起放大，文字自動換行。
// 只記在這台裝置（elementa.zoom，兩個小孩共用），不送到試算表。放大的是 CSS 變數 --read，哪些東西會變大寫在 world/quiz.css。
// 全站不能用兩指放大（world/world.css 的 touch-action；舊的 iPhone、iPad 靠下面的 gesturestart），才不會畫面放大以後縮不回來。
import { zoomSteps, cleanZoom, nextZoom } from '../engine/zoom.js';

/** store：{ get, set }；text：config/text.json；回傳 row()：一排按鈕 */
export function createReadZoom({ config, text = {}, store }) {
  const T = text.zoom || {};
  const steps = zoomSteps(config);
  let now = cleanZoom(store.get('zoom'), steps);
  const root = document.documentElement;
  const rows = new Set();
  const fill = (s) => String(s ?? '').replace(/\{n\}/g, String(now));

  function apply() {
    root.style.setProperty('--read', String(now / 100));
    for (const r of rows) { if (r.node.isConnected) r.sync(); else rows.delete(r); }
  }
  function press(dir) {
    const to = nextZoom(now, dir, steps);
    if (to === now) return;
    now = to;
    store.set('zoom', String(now));
    apply();
  }
  function row() {
    const node = document.createElement('div');
    node.className = 'read-zoom';
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', T.group || '');
    const make = (label, name, dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ghost small';
      b.textContent = label;
      b.setAttribute('aria-label', name || label);
      b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') press(dir); });
      return b;
    };
    const less = make(T.less, T.lessName, -1);
    const more = make(T.more, T.moreName, 1);
    const n = document.createElement('span');
    n.className = 'read-zoom-n';
    n.setAttribute('aria-live', 'polite');
    const sync = () => {
      n.textContent = fill(T.now);
      less.setAttribute('aria-disabled', String(now === steps[0])); // 不用 disabled：按到底時焦點才不會跑掉
      more.setAttribute('aria-disabled', String(now === steps[steps.length - 1]));
    };
    node.append(less, n, more);
    rows.add({ node, sync });
    for (const r of rows) if (r.node !== node && !r.node.isConnected) rows.delete(r);
    sync();
    return node;
  }
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  apply();
  return { row, press, get now() { return now; } };
}
