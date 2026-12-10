// world/vending-ui.js
// 販賣機的畫面（2026-12-05 事件 2）：商店裡販賣機的小圖、走到販賣機前按「買飲料」的面板（三種口味的大按鈕）。
// 圖都是自己畫的 SVG；文字都從 config/text.json 的 vending 來，用 textContent 放進畫面。
// 買不買得起、效果還剩多久由 engine/vending.js 算；按下去由 world/main.js 記到建設本、播動畫。

const NS = 'http://www.w3.org/2000/svg';
const INK = '#3b2a30';
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
}
function svgOf(viewBox, w, h, shapes, label) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('role', 'img');
  if (label) svg.setAttribute('aria-label', label); else svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of shapes) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    svg.append(e);
  }
  return svg;
}

/** 水果（標籤上的小圖），中心在 (cx, cy) */
function fruitShapes(code, c, cx, cy, s = 1) {
  const line = { stroke: INK, 'stroke-width': 1.2 * s };
  if (code === 'g') {
    const out = [];
    for (const [dx, dy] of [[-5, -4], [0, -4], [5, -4], [-2.5, 0.5], [2.5, 0.5], [0, 5]]) out.push(['circle', { cx: cx + dx * s, cy: cy + dy * s, r: 2.9 * s, fill: c.fruit, ...line }]);
    out.push(['path', { d: `M${cx} ${cy - 7 * s} l3 -4`, stroke: c.leaf, 'stroke-width': 2 * s, fill: 'none' }]);
    return out;
  }
  if (code === 's') {
    return [
      ['path', { d: `M${cx - 7 * s} ${cy - 3 * s} Q${cx} ${cy - 7 * s} ${cx + 7 * s} ${cy - 3 * s} Q${cx + 5 * s} ${cy + 7 * s} ${cx} ${cy + 9 * s} Q${cx - 5 * s} ${cy + 7 * s} ${cx - 7 * s} ${cy - 3 * s}z`, fill: c.fruit, ...line }],
      ['path', { d: `M${cx - 5 * s} ${cy - 5 * s} l5 -4 5 4z`, fill: c.leaf }],
      ['circle', { cx: cx - 2 * s, cy: cy + 1 * s, r: 0.8 * s, fill: '#fff3b0' }],
      ['circle', { cx: cx + 2.5 * s, cy: cy + 3 * s, r: 0.8 * s, fill: '#fff3b0' }],
    ];
  }
  return [
    ['circle', { cx, cy: cy + 1 * s, r: 7 * s, fill: c.fruit, ...line }],
    ['path', { d: `M${cx} ${cy - 6 * s} l1 -4`, stroke: '#7a4a2a', 'stroke-width': 1.6 * s }],
    ['path', { d: `M${cx + 1 * s} ${cy - 8 * s} q5 -3 7 1 q-4 2 -7 -1z`, fill: c.leaf }],
  ];
}

/** 蘇打餅乾的圖（藍色包裝、白標籤、上面疊兩片有小洞的餅乾；viewBox 0 0 40 80） */
function crackerPicture(drink, h = 72) {
  const c = { biscuit: '#f3cf8a', edge: '#d9a55a', hole: '#b9813f', pack: '#4aa3df', packDark: '#2f7fb8', label: '#ffffff', ...(drink?.colors || {}) };
  const biscuit = (x, y, rot) => {
    const out = [['rect', { x, y, width: 22, height: 22, rx: 2.5, fill: c.biscuit, stroke: c.edge, 'stroke-width': 2, transform: `rotate(${rot} ${x + 11} ${y + 11})` }]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push(['circle', { cx: x + 5 + i * 6, cy: y + 5 + j * 6, r: 1.2, fill: c.hole, transform: `rotate(${rot} ${x + 11} ${y + 11})` }]);
    return out;
  };
  const shapes = [
    ['rect', { x: 5, y: 30, width: 30, height: 46, rx: 4, fill: c.pack, stroke: INK, 'stroke-width': 2.2 }],
    ['rect', { x: 5, y: 30, width: 30, height: 7, rx: 3, fill: c.packDark, stroke: INK, 'stroke-width': 1.6 }],
    ['rect', { x: 9, y: 44, width: 22, height: 20, rx: 3, fill: c.label, stroke: INK, 'stroke-width': 1.2 }],
    ['circle', { cx: 20, cy: 54, r: 6, fill: c.biscuit, stroke: c.edge, 'stroke-width': 1.4 }],
    ...biscuit(6, 8, -12),
    ...biscuit(13, 4, 10),
  ];
  return svgOf('0 0 40 80', Math.round(h / 2), h, shapes, drink?.name || '');
}

/** 一瓶飲料的圖（viewBox 0 0 40 80） */
export function bottlePicture(drink, h = 72) {
  if (drink?.effect === 'parade') return crackerPicture(drink, h); // 蘇打餅乾（2026-12-10）
  const c = { bottle: '#ff8fb1', cap: '#e2557a', label: '#ffffff', fruit: '#e53950', leaf: '#43a047', ...(drink?.colors || {}) };
  const shapes = [
    ['rect', { x: 14, y: 2, width: 12, height: 9, rx: 2, fill: c.cap, stroke: INK, 'stroke-width': 2 }],
    ['path', { d: 'M15 11 h10 v6 q9 4 9 14 v40 q0 6 -6 6 h-16 q-6 0 -6 -6 v-40 q0 -10 9 -14z', fill: c.bottle, stroke: INK, 'stroke-width': 2.2 }],
    ['rect', { x: 6, y: 36, width: 28, height: 24, rx: 3, fill: c.label, stroke: INK, 'stroke-width': 1.4 }],
    ...fruitShapes(drink?.code, c, 20, 47.5, 1),
    ['path', { d: 'M10 24 v8', stroke: '#ffffff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: 0.7 }],
  ];
  return svgOf('0 0 40 80', Math.round(h / 2), h, shapes, drink?.name || '');
}

/** 販賣機的圖（viewBox 0 0 80 110） */
export function vendingPicture(colors = {}, drinks = [], w = 72) {
  const c = { body: '#f8a5c2', top: '#e2557a', trim: '#ffffff', window: '#dff4ff', slot: '#5b3a46', ...colors };
  const list = drinks.length ? drinks : [{ code: 's', colors: {} }, { code: 'g', colors: {} }, { code: 'a', colors: {} }];
  const shapes = [
    ['rect', { x: 6, y: 14, width: 68, height: 90, rx: 8, fill: c.body, stroke: INK, 'stroke-width': 2.5 }],
    ['rect', { x: 3, y: 4, width: 74, height: 16, rx: 6, fill: c.top, stroke: INK, 'stroke-width': 2.5 }],
    ['path', { d: 'M40 15 c-3 -4 -8 -1 -5 3 l5 4 l5 -4 c3 -4 -2 -7 -5 -3z', fill: c.trim }],
    ['rect', { x: 11, y: 26, width: 40, height: 48, rx: 3, fill: c.window, stroke: c.trim, 'stroke-width': 3 }],
    ['path', { d: 'M13 50 h36 M13 72 h36', stroke: c.trim, 'stroke-width': 2 }],
    ['rect', { x: 55, y: 26, width: 14, height: 48, rx: 3, fill: c.trim }],
    ['rect', { x: 60, y: 30, width: 4, height: 9, rx: 1, fill: c.slot }],
    ['rect', { x: 14, y: 82, width: 38, height: 13, rx: 2, fill: c.slot, stroke: c.trim, 'stroke-width': 2.5 }],
  ];
  // 窗戶裡兩排飲料
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 3; i++) {
      const d = list[i % list.length];
      const col = d.colors?.bottle || ['#ff8fb1', '#9c6ade', '#8bd36b'][i];
      const x = 18 + i * 12;
      const y = 31 + row * 22;
      shapes.push(['path', { d: `M${x - 1.5} ${y} h3 v2 q3 1.5 3 5 v10 h-9 v-10 q0 -3.5 3 -5z`, fill: col, stroke: INK, 'stroke-width': 1 }]);
    }
  }
  list.slice(0, 3).forEach((d, i) => shapes.push(['circle', { cx: 62, cy: 46 + i * 9, r: 3.4, fill: d.colors?.button || ['#e53935', '#8e44ad', '#43a047'][i], stroke: INK, 'stroke-width': 1 }]));
  return svgOf('0 0 80 110', w, Math.round(w * 1.375), shapes, '');
}

/**
 * 買飲料的面板。st = { rules（vendingRules）, coin, coins, state: drinkState() 的結果, effectText(drink) }
 * onBuy(code) 按了某一瓶（按兩次才買：第一次「確定嗎？再按一次」）
 */
export function drinkPanel(st, T, onBuy) {
  const R = st.rules;
  const nodes = [el('h2', '', T.title || '')];
  const head = el('div', 'vend-head');
  head.append(vendingPicture(st.colors, R.drinks, 64), el('p', 'vend-lead', fill(T.lead, { price: R.drinkCoins, coin: st.coin, min: R.minutes })));
  nodes.push(head);
  const s = st.state;
  if (s.state === 'busy') {
    const d = R.drinks.find((x) => x.code === s.code);
    nodes.push(el('p', 'vend-busy', fill(T.busy, { icon: d?.icon || '', left: st.formatLeft(s.left) })));
  }
  if (s.state === 'short') nodes.push(el('p', 'pet-short vend-short', fill(T.short, { n: s.short, coin: st.coin })));
  const list = el('div', 'vend-list');
  for (const d of R.drinks) {
    const card = el('section', 'vend-card' + (s.state === 'ready' ? '' : ' dim'));
    card.dataset.code = d.code;
    card.style.setProperty('--vend', d.colors?.button || '#e2557a');
    const pic = el('div', 'vend-pic');
    pic.append(bottlePicture(d, 76));
    const info = el('div', 'vend-info');
    info.append(el('b', 'vend-name', (d.icon ? d.icon + ' ' : '') + d.name), el('span', 'vend-blurb', st.blurb(d)));
    const btn = el('button', 'btn vend-buy', fill(T.buy, { price: R.drinkCoins, coin: st.coin }));
    btn.type = 'button';
    btn.disabled = s.state !== 'ready';
    let armed = false;
    btn.addEventListener('click', () => {
      if (!armed) { armed = true; btn.textContent = st.sure || btn.textContent; btn.classList.add('sure'); return; }
      btn.disabled = true;
      onBuy(d.code);
    });
    card.append(pic, info, btn);
    list.append(card);
  }
  nodes.push(list);
  return nodes;
}
