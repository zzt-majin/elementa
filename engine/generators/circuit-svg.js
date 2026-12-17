// engine/generators/circuit-svg.js
// 四上自然「好玩的電路」的電路圖（2026-12-17）。
// 純字串產生 SVG，回傳 data URI（題目的 image 直接當 <img src>），不碰 DOM，Node 測試也能跑。
// 圖上不畫「亮不亮」（不會露出答案）；每一格的接法寫在 <g data-*>，測試從圖讀回來重算答案。
//
// 一格 160×160。電路分上、中、下三排（y＝50、95、140），左右兩條直線（x＝20、140）把三排接在一起：
//   S1 一個電池一個燈泡、CS 電池串聯、CP 電池並聯、BS 燈泡串聯、BP 燈泡並聯；M1／MCS／MCP 把燈泡換成小馬達。
// 燈泡接法題（light）另外畫：一個燈泡站著、一個電池橫放，兩條電線各接到哪裡。

const FONT = "font-family='Noto Sans TC, Microsoft JhengHei, PingFang TC, sans-serif'";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
const W = 160;
const H = 160;
const XL = 20;
const XR = 140;
const ROW = { top: 50, mid: 88, bot: 145 };
const WIRE = "stroke='#4a4a4a' stroke-width='2.5' fill='none' stroke-linecap='round'";

export const svgUri = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

function txt(x, y, s, { size = 12, fill = '#333', weight = 'normal', anchor = 'middle' } = {}) {
  return `<text x='${x}' y='${y}' font-size='${size}' text-anchor='${anchor}' fill='${fill}' font-weight='${weight}' ${FONT}>${esc(s)}</text>`;
}
const line = (x1, y1, x2, y2) => `<line x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}' ${WIRE}/>`;

/** 電池：中心 (cx, y)，寬 48；plusRight＝正極在右邊 */
function battery(cx, y, plusRight = true) {
  const x0 = cx - 24;
  const capX = plusRight ? cx + 12 : x0;
  const nubX = plusRight ? cx + 24 : x0 - 4;
  return `<rect x='${nubX}' y='${y - 4}' width='4' height='8' fill='#c98a1b'/>`
    + `<rect x='${x0}' y='${y - 10}' width='48' height='20' rx='3' fill='#8fb9e8' stroke='#2b5797' stroke-width='1.5'/>`
    + `<rect x='${capX}' y='${y - 10}' width='12' height='20' fill='#f2c46d' stroke='#2b5797' stroke-width='1.5'/>`
    + txt(plusRight ? cx + 18 : x0 + 6, y + 4.5, '＋', { size: 11, fill: '#5a3c00', weight: 'bold' })
    + txt(plusRight ? x0 + 8 : cx + 16, y + 4.5, '－', { size: 11, fill: '#173a66', weight: 'bold' });
}

/** 燈泡坐在電線上：燈座底部在 (cx, wy)，玻璃罩在上面。broken＝打叉（壞掉） */
function bulb(cx, wy, broken = false) {
  let s = `<circle cx='${cx}' cy='${wy - 23}' r='11' fill='#fff8dc' stroke='#9a7b2f' stroke-width='1.5'/>`
    + `<path d='M${cx - 4} ${wy - 13} L${cx - 3} ${wy - 24} Q${cx} ${wy - 29} ${cx + 3} ${wy - 24} L${cx + 4} ${wy - 13}' stroke='#9a7b2f' stroke-width='1' fill='none'/>`
    + `<rect x='${cx - 7}' y='${wy - 13}' width='14' height='12' fill='#c8c8c8' stroke='#666' stroke-width='1'/>`
    + `<line x1='${cx - 7}' y1='${wy - 9}' x2='${cx + 7}' y2='${wy - 9}' stroke='#888' stroke-width='1'/>`
    + `<line x1='${cx - 7}' y1='${wy - 5}' x2='${cx + 7}' y2='${wy - 5}' stroke='#888' stroke-width='1'/>`;
  if (broken) {
    s += `<path d='M${cx - 9} ${wy - 32} L${cx + 9} ${wy - 14} M${cx + 9} ${wy - 32} L${cx - 9} ${wy - 14}' stroke='#d9302c' stroke-width='3' stroke-linecap='round'/>`
      + txt(cx + 22, wy - 26, '壞了', { size: 10, fill: '#d9302c', weight: 'bold' });
  }
  return s;
}

/** 小馬達坐在電線上；arrow＝1 在軸心上面畫轉動方向箭頭 */
function motor(cx, wy, arrow = 0) {
  let s = `<line x1='${cx}' y1='${wy - 20}' x2='${cx}' y2='${wy - 30}' stroke='#555' stroke-width='2.5'/>`
    + `<rect x='${cx - 12}' y='${wy - 20}' width='24' height='19' rx='3' fill='#d5d5d5' stroke='#555' stroke-width='1.5'/>`
    + `<rect x='${cx - 12}' y='${wy - 6}' width='24' height='5' fill='#7d90b5' stroke='#555' stroke-width='1'/>`;
  if (arrow) {
    s += `<path d='M${cx - 13} ${wy - 32} Q${cx} ${wy - 44} ${cx + 13} ${wy - 32}' stroke='#d9302c' stroke-width='2' fill='none'/>`
      + `<path d='M${cx + 13} ${wy - 32} l-7 -1 l4 -5 z' fill='#d9302c'/>`;
  }
  return s;
}

const PART_W = { bat: 52, bulb: 14, motor: 24 };

/**
 * 一排電線上的零件（由左到右），零件之間和兩端用電線接起來。
 * parts：[{ k: 'bat'|'bulb'|'motor', plusRight, broken, arrow }]；gap＝最左邊那段電線斷開
 */
function rowWire(y, parts, gap = false) {
  const gapOf = (i) => (i > 0 && parts[i].k === 'bulb' && parts[i - 1].k === 'bulb' ? 30 : 6);
  const total = parts.reduce((n, p, i) => n + PART_W[p.k] + (i ? gapOf(i) : 0), 0);
  let x = (XL + XR) / 2 - total / 2;
  let s = '';
  let from = XL;
  const draws = [];
  parts.forEach((p, i) => {
    const w = PART_W[p.k];
    if (i === 0 && gap) {
      const mid = (from + x) / 2;
      s += line(from, y, mid - 8, y) + line(mid + 8, y, x, y)
        + `<circle cx='${mid - 8}' cy='${y}' r='2.5' fill='#4a4a4a'/><circle cx='${mid + 8}' cy='${y}' r='2.5' fill='#4a4a4a'/>`;
    } else s += line(from, y, x, y);
    if (p.k === 'bat') draws.push(battery(p.plusRight ? x + 24 : x + 28, y, p.plusRight));
    else if (p.k === 'bulb') draws.push(bulb(x + w / 2, y, p.broken));
    else draws.push(motor(x + w / 2, y, p.arrow));
    from = x + w;
    x += w + (i + 1 < parts.length ? gapOf(i + 1) : 0);
  });
  s += line(from, y, XR, y);
  return s + draws.join('');
}

/**
 * 電路格的接法。kind：S1、CS、CP、BS、BP、M1、MCS、MCP。
 * o.flip：電池正極改在左邊；o.gap：'bot'／'top'…那一排最左段斷開；o.broken：上排第幾個燈泡壞了（-1 沒有）；o.arrow：馬達畫箭頭
 */
export function loopLayout(kind, o = {}) {
  const pr = !o.flip;
  const load = kind.startsWith('M') ? { k: 'motor', arrow: o.arrow ? 1 : 0 } : { k: 'bulb' };
  const base = kind.startsWith('M') ? kind.slice(1) || 'S1' : kind;
  const b = (k = 'bat') => ({ k, plusRight: pr });
  const rows = {
    S1: { top: [load], bot: [b()] },
    CS: { top: [load], bot: [b(), b()] },
    CP: { top: [load], mid: [b()], bot: [b()] },
    BS: { top: [{ k: 'bulb' }, { k: 'bulb' }], bot: [b()] },
    BP: { top: [{ k: 'bulb' }], mid: [b()], bot: [{ k: 'bulb' }] },
  }[base === '1' ? 'S1' : base];
  if (!rows) throw new Error('不認得的電路 ' + kind);
  if (o.broken >= 0 && o.broken !== undefined) {
    if (base === 'BS') rows.top[o.broken] = { k: 'bulb', broken: true };
    if (base === 'BP') rows[o.broken === 0 ? 'top' : 'bot'][0] = { k: 'bulb', broken: true };
  }
  return rows;
}

function loopInner(kind, o = {}) {
  const rows = loopLayout(kind, o);
  const names = Object.keys(rows);
  const ys = names.map((n) => (names.length === 2 && n === 'bot' ? 135 : ROW[n]));
  let s = line(XL, ys[0], XL, ys[ys.length - 1]) + line(XR, ys[0], XR, ys[ys.length - 1]);
  names.forEach((n, i) => { s += rowWire(ys[i], rows[n], o.gap === n); });
  return s;
}

/** 燈泡接法格：wires＝[{ e: 'L'|'R'（電池哪一端）, t: 'S'|'T'（螺紋金屬體／接點）, gap }]，plusRight＝正極在右邊 */
function lightInner(wires, plusRight) {
  const cx = 80;
  const by = 128;
  const ends = { L: [plusRight ? 54 : 52, by], R: [plusRight ? 108 : 106, by] };
  const term = { S: [89, 55], T: [80, 70] };
  let s = '';
  const used = {};
  wires.forEach((w, i) => {
    const key = w.e + w.t;
    const k2 = 't' + w.t;
    const ke = 'e' + w.e;
    used[k2] = (used[k2] || 0) + 1;
    used[ke] = (used[ke] || 0) + 1;
    const dt = used[k2] > 1 ? 4 : 0;
    const de = used[ke] > 1 ? -5 : 0;
    const [ex, ey] = ends[w.e];
    let [tx, ty] = term[w.t];
    if (w.t === 'S') ty += dt; else tx += dt;
    const c1 = [w.e === 'L' ? 18 : 142, ey + de];
    let c2 = w.t === 'S' ? [132, ty] : [tx, 104];
    if (w.gap) {
      if (w.t === 'S') { tx += 14; c2 = [134, ty]; } else { ty += 14; c2 = [tx, 108]; }
    }
    const color = i === 0 ? '#d9302c' : '#333';
    s += `<path d='M${ex} ${ey + de} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${tx} ${ty}' stroke='${color}' stroke-width='2.5' fill='none' stroke-linecap='round'/>`;
    if (w.gap) s += `<circle cx='${tx}' cy='${ty}' r='2.5' fill='${color}'/>`;
    void key;
  });
  s += battery(cx, by, plusRight);
  s += `<circle cx='${cx}' cy='30' r='16' fill='#fff8dc' stroke='#9a7b2f' stroke-width='1.5'/>`
    + `<path d='M${cx - 5} 46 L${cx - 4} 30 Q${cx} 22 ${cx + 4} 30 L${cx + 5} 46' stroke='#9a7b2f' stroke-width='1.2' fill='none'/>`
    + `<rect x='${cx - 9}' y='46' width='18' height='18' fill='#c8c8c8' stroke='#666' stroke-width='1'/>`
    + [50, 55, 60].map((y) => `<line x1='${cx - 9}' y1='${y}' x2='${cx + 9}' y2='${y}' stroke='#888' stroke-width='1'/>`).join('')
    + `<path d='M${cx - 6} 64 L${cx + 6} 64 L${cx} 70 z' fill='#555'/>`;
  return s;
}

/**
 * 把幾格排成一列。cells：[{ label, kind, o }] 或 [{ label, light: { wires, plusRight } }]。
 * 回傳 data URI；寬度：1 格 240、2 格 400、4 格 640。
 */
export function circuitSvg(cells) {
  const n = cells.length;
  const vw = W * n;
  let inner = `<rect width='${vw}' height='${H}' fill='#fff'/>`;
  cells.forEach((c, i) => {
    const data = c.light
      ? `data-light='${c.light.wires.map((w) => w.e + w.t + (w.gap ? 'x' : '')).join(',')}' data-plus='${c.light.plusRight ? 'R' : 'L'}'`
      : `data-c='${c.kind}' data-gap='${c.o?.gap || ''}' data-broken='${c.o?.broken ?? -1}' data-flip='${c.o?.flip ? 1 : 0}'`;
    inner += `<g transform='translate(${i * W},0)' data-label='${esc(c.label || '')}' ${data}>`;
    if (n > 1) inner += `<rect x='3' y='3' width='${W - 6}' height='${H - 6}' rx='8' fill='none' stroke='#ccc'/>`;
    inner += c.light ? lightInner(c.light.wires, c.light.plusRight) : loopInner(c.kind, c.o || {});
    if (c.label) inner += txt(14, 20, c.label, { size: 14, weight: 'bold', fill: '#2b5797' });
    inner += '</g>';
  });
  const outW = n === 1 ? 240 : n === 2 ? 400 : 640;
  const outH = Math.round(H * outW / vw);
  return svgUri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${vw} ${H}' width='${outW}' height='${outH}'>${inner}</svg>`);
}
