// world/equip.js
// 右上角「裝備」（商店左邊）：我的裝備格子、使用／收起來；打開寶箱時的「獲得飛盤！」視窗。
// 這裡只管畫面；有哪些裝備由 engine/toys.js 從建設本算，收下由 world/main.js 記到建設本。
// 所有文字都用 textContent 放進畫面，不會被當成 HTML。

const NS = 'http://www.w3.org/2000/svg';
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
}
function svgEl(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** 五角星的頂點（中心 cx, cy） */
function starPoints(cx, cy, R, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r : R;
    pts.push((cx + Math.cos(a) * k).toFixed(2) + ',' + (cy + Math.sin(a) * k).toFixed(2));
  }
  return pts.join(' ');
}

/** 裝備的圖（自己畫的）：飛盤 = 外圈紅、內圈藍、正中央白色五角星；寵物鈴鐺 = 金色鐘形鈴鐺＋粉紅蝴蝶結；斧頭、鏟子、魔杖照示意圖 */
/** 滑板的圖（側面斜斜的）：c = { deck, stripe, wheel }；造型室的顏色卡也用這個 */
export function boardPicture(c = {}, size = 64) {
  const svg = svgEl('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true', class: 'item-pic' });
  const g = svgEl('g', { transform: 'rotate(-18 32 34)' });
  g.append(
    svgEl('rect', { x: 6, y: 26, width: 52, height: 12, rx: 6, fill: c.deck || '#ff8fb1', stroke: 'rgba(0,0,0,.25)', 'stroke-width': 1.5 }),
    svgEl('rect', { x: 12, y: 30.5, width: 40, height: 3, rx: 1.5, fill: c.stripe || '#ffffff' }),
    svgEl('rect', { x: 14, y: 38, width: 10, height: 3, fill: '#9aa6b2' }),
    svgEl('rect', { x: 40, y: 38, width: 10, height: 3, fill: '#9aa6b2' }),
    svgEl('circle', { cx: 19, cy: 45, r: 5, fill: c.wheel || '#ffd166', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 1.5 }),
    svgEl('circle', { cx: 45, cy: 45, r: 5, fill: c.wheel || '#ffd166', stroke: 'rgba(0,0,0,.3)', 'stroke-width': 1.5 }),
  );
  svg.append(g);
  return svg;
}
/** 潛水衣的小圖（2026-12-17）：後面一支氧氣筒、前面一副蛙鏡；c = { suit, stripe, tank, goggle, strap }，造型室也用 */
export function divePicture(c = {}, size = 64) {
  const svg = svgEl('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true', class: 'item-pic' });
  svg.append(
    svgEl('rect', { x: 23, y: 6, width: 18, height: 34, rx: 9, fill: c.tank || '#ffd166', stroke: '#c9971a', 'stroke-width': 2 }),
    svgEl('rect', { x: 29, y: 2, width: 6, height: 6, rx: 1.5, fill: c.strap || '#263238' }),
    svgEl('path', { d: 'M6 40 Q32 26 58 40', fill: 'none', stroke: c.strap || '#263238', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgEl('rect', { x: 8, y: 36, width: 48, height: 22, rx: 11, fill: c.suit || '#1e6fd9' }),
    svgEl('ellipse', { cx: 21, cy: 47, rx: 9, ry: 7.5, fill: c.goggle || '#7fd8ff', stroke: c.strap || '#263238', 'stroke-width': 2.5 }),
    svgEl('ellipse', { cx: 43, cy: 47, rx: 9, ry: 7.5, fill: c.goggle || '#7fd8ff', stroke: c.strap || '#263238', 'stroke-width': 2.5 }),
    svgEl('ellipse', { cx: 18, cy: 44, rx: 2.5, ry: 2, fill: '#ffffff', opacity: 0.85 }),
    svgEl('ellipse', { cx: 40, cy: 44, rx: 2.5, ry: 2, fill: '#ffffff', opacity: 0.85 }),
    svgEl('rect', { x: 29, y: 45, width: 6, height: 4, rx: 2, fill: c.stripe || '#ff8fb1' }),
  );
  return svg;
}
export function itemPicture(item, size = 64) {
  const c = item?.colors || {};
  const svg = svgEl('svg', { viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': 'true', class: 'item-pic' });
  if (item?.code === 'bell') {
    svg.append(
      svgEl('path', { d: 'M32 12c-10 0-15 8-15 18v8l-5 8h40l-5-8v-8c0-10-5-18-15-18z', fill: c.bell || '#f4c430', stroke: c.dark || '#c9971a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
      svgEl('rect', { x: 10, y: 45, width: 44, height: 5, rx: 2.5, fill: c.dark || '#c9971a' }),
      svgEl('circle', { cx: 32, cy: 54, r: 5, fill: c.dark || '#c9971a' }),
      svgEl('ellipse', { cx: 25, cy: 27, rx: 3, ry: 6, fill: c.shine || '#fff3b0', opacity: 0.9 }),
      svgEl('path', { d: 'M32 12l-11-7v12zM32 12l11-7v12z', fill: c.ribbon || '#e2557a', stroke: '#b8355a', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
      svgEl('circle', { cx: 32, cy: 12, r: 3.5, fill: c.ribbon || '#e2557a', stroke: '#b8355a', 'stroke-width': 1.5 }),
    );
    return svg;
  }
  if (item?.code === 'skateboard') return boardPicture(c, size); // 滑板（2026-12-13）
  if (item?.type === 'dive') return divePicture(c, size); // 潛水衣（2026-12-17）
  // 斧頭、鏟子、魔杖（2026-11-29，和示意圖一樣）
  if (item?.code === 'axe') {
    const g = svgEl('g', { transform: 'rotate(35 32 35)' });
    g.append(
      svgEl('rect', { x: 29, y: 10, width: 6, height: 48, rx: 3, fill: c.handle || '#b07744' }),
      svgEl('path', { d: 'M18 8 C28 3 40 7 45 16 L36 23 C33 19 27 17 21 18 Z', fill: c.head || '#9aa6b2' }),
      svgEl('path', { d: 'M21 18 C27 17 33 19 36 23 L34 25 C30 21 26 20 22 21 Z', fill: c.edge || '#e6ecf2' }),
      svgEl('circle', { cx: 32, cy: 16, r: 2.2, fill: c.dark || '#6c7885' }),
    );
    svg.append(g);
    return svg;
  }
  if (item?.code === 'shovel') {
    const g = svgEl('g', { transform: 'rotate(25 32 32)' });
    g.append(
      svgEl('rect', { x: 23, y: 3, width: 18, height: 5, rx: 2.5, fill: c.handle || '#b07744' }),
      svgEl('rect', { x: 30, y: 5, width: 4.5, height: 31, rx: 2.2, fill: c.handle || '#b07744' }),
      svgEl('rect', { x: 28.5, y: 34, width: 7.5, height: 5.5, rx: 1.5, fill: c.dark || '#6c7885' }),
      svgEl('path', { d: 'M23 38 L41 38 L41 49 C41 55 37 60 32 61 C27 60 23 55 23 49 Z', fill: c.head || '#9aa6b2' }),
      svgEl('path', { d: 'M26.5 40.5 L29.5 40.5 L29.5 53 C28 51.5 26.5 49.5 26.5 47 Z', fill: c.edge || '#e6ecf2' }),
    );
    svg.append(g);
    return svg;
  }
  if (item?.code === 'wand') {
    const g = svgEl('g', { transform: 'rotate(20 32 40)' });
    g.append(
      svgEl('rect', { x: 30, y: 22, width: 4.5, height: 38, rx: 2.2, fill: c.stick || '#f5e6b8', stroke: '#d8c48a', 'stroke-width': 0.8 }),
      svgEl('rect', { x: 30, y: 50, width: 4.5, height: 10, rx: 2.2, fill: c.grip || '#c99a3a' }),
    );
    svg.append(g,
      svgEl('polygon', { points: starPoints(38, 16, 13, 5.5), fill: c.star || '#ff8fb1', stroke: c.starEdge || '#e8608a', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
      svgEl('circle', { cx: 18, cy: 13, r: 1.8, fill: c.spark || '#ffd166' }),
      svgEl('circle', { cx: 53, cy: 33, r: 1.8, fill: c.spark || '#ffd166' }),
      svgEl('circle', { cx: 15, cy: 30, r: 1.2, fill: c.spark || '#ffd166' }),
    );
    return svg;
  }
  svg.append(
    svgEl('circle', { cx: 32, cy: 33.5, r: 29, fill: c.rim || '#a82424' }),
    svgEl('circle', { cx: 32, cy: 32, r: 29, fill: c.outer || '#d32f2f', stroke: c.rim || '#a82424', 'stroke-width': 2 }),
    svgEl('circle', { cx: 32, cy: 32, r: 18.5, fill: c.inner || '#1e6fd9' }),
    svgEl('polygon', { points: starPoints(32, 33, 13.5, 5.4), fill: c.star || '#ffffff' }),
  );
  return svg;
}

/** 右上角「裝備」按鈕的小圖示（星星背包） */
function equipIcon() {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', { d: 'M6 8h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z' }),
    svgEl('path', { d: 'M9 8V6a3 3 0 0 1 6 0v2' }),
    svgEl('polygon', { points: starPoints(12, 14.6, 3.6, 1.5), class: 'fillstar' }),
  );
  return svg;
}

export function createEquip({ button, root, hud, text = {}, onOpen = () => {} }) {
  if (button) {
    button.replaceChildren(equipIcon(), el('span', '', text.button || ''));
    button.setAttribute('aria-label', text.button || '');
    button.addEventListener('click', () => onOpen());
  }

  /**
   * 「我的裝備」：st = { items（全部裝備的資料）, owned（有的代號）, slots, inHand（拿在手上的代號）, onUse(code), onPutAway() }
   */
  function show(st, onBack, pick = '') {
    const T = text;
    const nodes = [el('h2', '', T.title), el('p', 'shop-intro', st.owned.length ? T.intro : T.empty)];
    const grid = el('div', 'equip-grid');
    const n = Math.max(st.slots, Math.ceil(st.owned.length / st.slots) * st.slots);
    const chosen = pick || st.inHand || st.owned[0] || '';
    for (let i = 0; i < n; i++) {
      const code = st.owned[i];
      const item = code ? st.items.find((x) => x.code === code) : null;
      if (!item) {
        const empty = el('div', 'equip-slot empty');
        empty.setAttribute('aria-label', T.emptySlot || '');
        grid.append(empty);
        continue;
      }
      const onFeet = (item.type === 'board' && !!st.riding) || (item.type === 'dive' && !!st.dive?.on); // 滑板踩在腳下（2026-12-13）、潛水中（2026-12-17）
      const b = el('button', 'equip-slot' + (code === chosen ? ' on' : '') + (code === st.inHand || onFeet ? ' held' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(code === chosen));
      b.append(itemPicture(item, 54), el('span', 'equip-name', item.name));
      if (code === st.inHand) b.append(el('span', 'equip-held', T.held));
      else if (onFeet) b.append(el('span', 'equip-held', item.type === 'dive' ? (T.diving || T.held) : (T.riding || T.held)));
      b.addEventListener('click', () => show(st, onBack, code));
      grid.append(b);
    }
    nodes.push(grid);
    const item = st.items.find((x) => x.code === chosen);
    if (item && st.owned.includes(chosen)) {
      const box = el('section', 'equip-detail');
      box.append(el('b', 'equip-d-name', item.name), el('p', '', item.blurb));
      const board = item.type === 'board';
      if (item.type === 'dive' && st.dive) {
        // 潛水衣（2026-12-17）：氧氣還剩多少、規則 4 條、「🤿 下水」／「🏖️ 上岸」
        const d = st.dive;
        box.append(el('p', 'equip-d-held dive-o2-line', d.o2));
        if (d.practice) box.append(el('p', 'equip-d-held dive-o2-line', d.practice)); // 先練習再潛水（2027-01-01）
        box.append(el('b', 'dive-rules-title', d.rulesTitle || ''));
        const ul = el('ul', 'dive-rules');
        for (const r of d.rules) ul.append(el('li', '', r));
        box.append(ul);
        const go = el('button', 'btn ' + (d.on ? 'ghost equip-off' : 'equip-use'), d.on ? d.up : d.go);
        go.type = 'button';
        go.addEventListener('click', () => d.onDive());
        box.append(go);
      }
      const held = board ? !!st.riding : st.inHand === chosen;
      if (item.type !== 'dive') {
        if (held) box.append(el('p', 'equip-d-held', board ? T.ridingLine : T.heldLine));
        const go = el('button', 'btn ' + (held ? 'ghost equip-off' : 'equip-use'), board ? (held ? T.rideStop : T.rideUse) : held ? T.putAway : T.use);
        go.type = 'button';
        go.addEventListener('click', () => (board ? st.onRide?.() : held ? st.onPutAway() : st.onUse(chosen)));
        box.append(go);
      }
      // 放到快捷列（2026-12-13）：按數字放進那一格，再按一次拿掉；別的道具占著的格子顏色淡一點（放進去會換掉）
      if (st.hot) {
        const hot = st.hot(chosen);
        const wrap = el('div', 'equip-hot');
        wrap.append(el('p', 'equip-hot-title', hot.title));
        const row = el('div', 'equip-hot-row');
        hot.labels.forEach((lab, i) => {
          const nb = el('button', 'hot-num' + (i === hot.at ? ' on' : hot.taken[i] ? ' taken' : ''), lab);
          nb.type = 'button';
          nb.setAttribute('aria-pressed', String(i === hot.at));
          nb.setAttribute('aria-label', fill(i === hot.at ? T.hotRemoveLabel : T.hotPutLabel, { n: lab }));
          nb.addEventListener('click', () => hot.onSet(i));
          row.append(nb);
        });
        wrap.append(row, el('p', 'equip-hot-tip', T.hotTip || ''));
        box.append(wrap);
      }
      nodes.push(box);
    }
    // 2026-12-15 改善方案 C：小怪提示開關（有小怪的時候才有）
    if (st.monTip) {
      const tip = el('section', 'equip-montip');
      tip.append(el('b', 'equip-d-name', T.monTipTitle || ''), el('p', '', st.monTip.on ? T.monTipOnNote || '' : T.monTipOffNote || ''));
      const tb = el('button', 'btn small ' + (st.monTip.on ? 'ghost' : ''), st.monTip.on ? T.monTipTurnOff || '' : T.monTipTurnOn || '');
      tb.type = 'button';
      tb.setAttribute('aria-pressed', String(!!st.monTip.on));
      tb.addEventListener('click', () => st.monTip.onToggle());
      tip.append(tb);
      nodes.push(tip);
    }
    hud.showPanel(nodes, onBack);
    root.querySelector('#panel .equip-use, #panel .equip-off')?.focus();
  }

  /** 打開寶箱：「獲得飛盤！已經放進『裝備』」＋「收下」；按「等一下」或 Esc 只關掉，寶箱留在原地 */
  function showChest(item, onTake, onLater) {
    const T = text;
    root.querySelector('.intro-back')?.remove();
    const back = el('div', 'intro-back chest-back');
    const box = el('section', 'intro notice chest-got');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const title = fill(T.gotTitle, { item: item.name });
    box.setAttribute('aria-label', title);
    // 飛盤像硬幣一樣翻轉；斧頭、鏟子、魔杖翻轉時側面太細，改成左右輕輕搖（2026-12-05）
    const pic = el('div', 'chest-pic' + (['axe', 'shovel', 'wand'].includes(item.code) ? ' sway' : ''));
    pic.append(itemPicture(item, 110));
    box.append(pic, el('h2', '', title), el('p', 'intro-lead', fill(T.gotBody, { item: item.name })));
    const row = el('div', 'notice-actions');
    const ok = el('button', 'btn intro-ok chest-take', T.take);
    ok.type = 'button';
    const no = el('button', 'btn ghost chest-later', T.later);
    no.type = 'button';
    row.append(ok, no);
    box.append(row);
    let done = false;
    const close = (took) => {
      if (done) return;
      done = true;
      back.remove();
      if (took) onTake?.(); else onLater?.();
    };
    ok.addEventListener('click', () => close(true));
    no.addEventListener('click', () => close(false));
    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
      if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === ok ? no : ok).focus(); }
    });
    back.append(box);
    root.append(back);
    ok.focus();
  }

  return { show, showChest };
}
