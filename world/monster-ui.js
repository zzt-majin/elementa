// world/monster-ui.js
// 錯題小怪的戰鬥畫面上方：八爪章魚頭像、愛心（答對 1 題少 1 顆）、剛剛那一題的話（2026-12-07 家長看過示意圖）。
// 只用 DOM／SVG 的 createElement，文字一律 textContent。文字在 config/text.json 的 monster。
const NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/** 調暗顏色（#rrggbb） */
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return '#3a9fcf';
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
}

/** 章魚頭像（mood：'' 平常、'hurt' 被打中打叉眼睛、'laugh' 答錯時笑嘻嘻） */
export function octopusSvg(color, mood = '', px = 92) {
  const c = /^#[0-9a-f]{6}$/i.test(String(color)) ? color : '#8fd4f5';
  const svg = svgEl('svg', { viewBox: '0 0 130 100', width: px, height: Math.round(px * 100 / 130), class: 'octo' + (mood ? ' octo-' + mood : ''), 'aria-hidden': 'true' });
  const g = svgEl('g', { transform: 'translate(65,44)' });
  // 八隻腳：從頭底下往外張開，尾巴往外、往上捲（像示意圖的章魚，不是垂直的水母）
  for (let i = 0; i < 8; i++) {
    const k = i - 3.5;
    const s = Math.sign(k);
    const x0 = k * 9;
    const x1 = k * 15;
    const d = `M${x0} 8 Q${k * 13} 34 ${x1} 40 Q${x1 + s * 9} 46 ${x1 + s * 11} 36`;
    g.append(svgEl('path', { d, fill: 'none', stroke: i % 2 ? c : shade(c, 0.88), 'stroke-width': 9, 'stroke-linecap': 'round' }));
  }
  g.append(svgEl('path', { d: 'M-40 12 Q-46 -40 0 -40 Q46 -40 40 12 Q0 22 -40 12Z', fill: c, stroke: shade(c, 0.75), 'stroke-width': 2 }));
  g.append(svgEl('ellipse', { cx: -16, cy: -26, rx: 9, ry: 6, fill: '#ffffff', opacity: 0.55 }));
  const ink = '#3d2a35';
  if (mood === 'hurt') {
    for (const x of [-14, 14]) g.append(svgEl('path', { d: `M${x - 5} -10 L${x + 5} -2 M${x + 5} -10 L${x - 5} -2`, stroke: ink, 'stroke-width': 3, 'stroke-linecap': 'round' }));
    g.append(svgEl('ellipse', { cx: 0, cy: 8, rx: 5, ry: 4, fill: ink }));
  } else if (mood === 'laugh') {
    for (const x of [-14, 14]) g.append(svgEl('path', { d: `M${x - 6} -4 Q${x} -11 ${x + 6} -4`, fill: 'none', stroke: ink, 'stroke-width': 3, 'stroke-linecap': 'round' }));
    g.append(svgEl('path', { d: 'M-8 4 Q0 14 8 4Z', fill: ink }));
  } else {
    for (const x of [-14, 14]) {
      g.append(svgEl('circle', { cx: x, cy: -6, r: 6, fill: ink }));
      g.append(svgEl('circle', { cx: x + 2, cy: -8, r: 2.2, fill: '#ffffff' }));
    }
    g.append(svgEl('path', { d: 'M-5 6 Q0 11 5 6', fill: 'none', stroke: ink, 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
  }
  for (const x of [-27, 27]) g.append(svgEl('ellipse', { cx: x, cy: 4, rx: 6, ry: 4, fill: '#ff9ab8' }));
  svg.append(g);
  return svg;
}

/**
 * 戰鬥畫面上方。name：題型名字；color：章魚顏色；state：{ hits, last, total }；T：text.monster；fill：文字替換。
 */
export function battleHead({ name, color, state, T = {}, fill = (s) => s, coinLine = '', learnLine = '' }) {
  const hits = Array.isArray(state?.hits) ? state.hits : [];
  const total = Number(state?.total) || 3;
  const right = hits.filter(Boolean).length;
  const box = document.createElement('section');
  box.className = 'battle-head';
  const mood = state?.last === 'hit' ? 'hurt' : state?.last === 'miss' ? 'laugh' : '';
  box.append(octopusSvg(color, mood));
  const info = document.createElement('div');
  info.className = 'battle-info';
  const title = document.createElement('p');
  title.className = 'battle-name';
  title.textContent = fill(T.headName || '{name} 小怪', { name });
  const hearts = document.createElement('p');
  hearts.className = 'battle-hearts';
  hearts.setAttribute('aria-label', fill(T.heartsLabel || '小怪還有 {n} 顆愛心', { n: total - right }));
  for (let i = 0; i < total; i++) {
    const h = document.createElement('span');
    h.className = i < right ? 'heart gone' : 'heart';
    h.textContent = '♥';
    hearts.append(h);
  }
  const say = document.createElement('p');
  say.className = 'battle-say' + (state?.last ? ' ' + state.last : '');
  say.setAttribute('aria-live', 'polite');
  say.textContent = state?.last === 'hit' ? (T.hit || '') : state?.last === 'miss' ? (T.miss || '') : (T.start || '');
  info.append(title, hearts, say);
  // 2026-12-15：打贏給幾個歐巴幣、什麼叫「學會」（一直留著，不會跟著答對答錯換掉）
  for (const [cls, line] of [['battle-coin', coinLine], ['battle-learn', learnLine]]) {
    if (!line) continue;
    const p = document.createElement('p');
    p.className = cls;
    p.textContent = line;
    info.append(p);
  }
  box.append(info);
  return box;
}
