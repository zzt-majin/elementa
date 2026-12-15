// world/monster-arrows-ui.js
// 小怪箭頭的畫面（2026-12-13 家長 ok；2026-12-15 改善方案 A、B）：最近的一隻在邊緣畫箭頭＋「名字 距離」（edge），
// 其他畫面外的畫小圓點＋一個字＋小箭頭（dot），畫面裡的小怪頭上畫上下跳的小三角形（head）。
// 位置怎麼算在 engine/monster-arrows.js；這裡只把算好的標示畫出來（文字用 textContent）。

function el(tag, cls) {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

/** root：#hud；rules：engine/monster-arrows.js 的 arrowRules */
export function createMonsterArrows({ root, rules }) {
  const layer = el('div', 'mon-arrows');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--bob', -rules.bob + 'px');
  root.append(layer);
  const pool = new Map(); // key → { box, tip, lbl, kind, text, color, faded }

  /** marks：arrowMarks() 的回傳值 */
  function show(marks) {
    const seen = new Set();
    for (const k of marks || []) {
      seen.add(k.key);
      let v = pool.get(k.key);
      if (!v) {
        const box = el('div', 'mon-arrow');
        const tip = el('div', 'tip');
        const lbl = el('div', 'lbl');
        box.append(tip, lbl);
        layer.append(box);
        v = { box, tip, lbl, kind: '', text: null, color: '', faded: null };
        pool.set(k.key, v);
      }
      if (v.kind !== k.kind) { v.kind = k.kind; v.box.className = 'mon-arrow ' + k.kind; if (k.kind === 'head') v.tip.style.transform = ''; }
      if (v.color !== k.color) { v.color = k.color; v.box.style.setProperty('--c', k.color); }
      if (v.faded !== k.faded) { v.faded = k.faded; v.box.style.opacity = k.faded ? String(rules.fade) : '1'; }
      if (v.text !== k.text) { v.text = k.text; v.lbl.textContent = k.text; }
      v.box.style.transform = `translate(${k.x.toFixed(1)}px, ${k.y.toFixed(1)}px)`;
      if (k.kind === 'edge' || k.kind === 'dot') {
        v.tip.style.transform = `rotate(${k.angle.toFixed(3)}rad)`;
        // 文字（小圓點）放在箭頭往畫面中間那一邊
        const dot = k.kind === 'dot';
        const ox = -Math.cos(k.angle) * (dot ? 20 : 46);
        const oy = -Math.sin(k.angle) * (dot ? 20 : 30);
        v.lbl.style.transform = `translate(-50%, -50%) translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)`;
      }
    }
    for (const [key, v] of pool) if (!seen.has(key)) { v.box.remove(); pool.delete(key); }
  }
  return { show, hide: () => show([]), debug: () => [...pool.entries()].map(([key, v]) => ({ key, kind: v.kind, text: v.text, faded: v.faded, color: v.color })) };
}
