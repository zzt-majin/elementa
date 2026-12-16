// engine/generators/g4-svg.js
// 四上數學的圖：三角形、兩個全等三角形、長條圖、折線圖。
// 純字串產生 SVG，回傳 data URI（題目的 image 直接當 <img src>），不碰 DOM，Node 測試也能跑。
// 這裡只有畫圖的樣式（顏色、位置），圖上的文字（標題、類別、單位）由出題程式傳進來。

const FONT = "font-family='Noto Sans TC, Microsoft JhengHei, PingFang TC, sans-serif'";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;

/** SVG 字串 → data URI */
export const svgUri = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

function txt(x, y, s, { size = 11, anchor = 'middle', fill = '#333', weight = 'normal' } = {}) {
  return `<text x='${r1(x)}' y='${r1(y)}' font-size='${size}' text-anchor='${anchor}' fill='${fill}' font-weight='${weight}' ${FONT}>${esc(s)}</text>`;
}
function frame(inner, w, h) {
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}'><rect width='${w}' height='${h}' fill='#fff'/>${inner}</svg>`;
}
const unit = (dx, dy) => { const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

// =====================================================================
// 三角形
// =====================================================================

/** 三個角（度）→ 數學座標（y 向上）：第 0 點的角是 A、第 1 點是 B、第 2 點是 180－A－B */
export function ptsFromAngles(A, B) {
  const rad = Math.PI / 180;
  const C = 180 - A - B;
  const b = Math.sin(B * rad) / Math.sin(C * rad);
  return [[0, 0], [1, 0], [b * Math.cos(A * rad), b * Math.sin(A * rad)]];
}

/** 三條邊 → 數學座標：第 0、1 點之間是 c，第 1、2 點之間是 a，第 2、0 點之間是 b */
export function ptsFromSides(a, b, c) {
  const x = (b * b + c * c - a * a) / (2 * c);
  const y = Math.sqrt(Math.max(0, b * b - x * x));
  return [[0, 0], [c, 0], [x, y]];
}

/** 數學座標放進 SVG 的方框（保持形狀、置中、y 轉向下） */
function fitPts(pts, x0, y0, w, h) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(w / (maxX - minX || 1), h / (maxY - minY || 1));
  const ox = x0 + (w - (maxX - minX) * s) / 2;
  const oy = y0 + (h - (maxY - minY) * s) / 2;
  return pts.map(([x, y]) => [ox + (x - minX) * s, oy + (maxY - y) * s]);
}

/**
 * 畫一個三角形。P：3 個 SVG 座標點。
 * o.letters：3 個頂點的名字；o.angles：3 個角的度數（null 不寫）；o.sides：3 條邊的標籤（P0P1、P1P2、P2P0）；o.right：直角在第幾點（-1 沒有）
 */
function drawTri(P, o = {}) {
  const c = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  let s = `<polygon points='${P.map((p) => r1(p[0]) + ',' + r1(p[1])).join(' ')}' fill='#eaf3ff' stroke='#2b5797' stroke-width='2' stroke-linejoin='round'/>`;
  P.forEach((p, i) => {
    const [ux, uy] = unit(c[0] - p[0], c[1] - p[1]);
    if (o.letters) s += txt(p[0] - ux * 13, p[1] - uy * 13 + 5, o.letters[i], { size: 14, weight: 'bold', fill: '#2b5797' });
    if (o.right === i) {
      const a = P[(i + 1) % 3], b = P[(i + 2) % 3];
      const [ax, ay] = unit(a[0] - p[0], a[1] - p[1]);
      const [bx, by] = unit(b[0] - p[0], b[1] - p[1]);
      const k = 10;
      s += `<path d='M${r1(p[0] + ax * k)},${r1(p[1] + ay * k)} L${r1(p[0] + ax * k + bx * k)},${r1(p[1] + ay * k + by * k)} L${r1(p[0] + bx * k)},${r1(p[1] + by * k)}' fill='none' stroke='#c0392b' stroke-width='1.5'/>`;
    }
    if (o.angles && o.angles[i] != null) {
      const d = o.right === i ? 30 : o.angles[i] < 40 ? 44 : 27; // 小的角很尖，字放遠一點才不會壓到邊
      s += txt(p[0] + ux * d, p[1] + uy * d + 4, o.angles[i] + '°', { size: o.angles[i] < 40 ? 10 : 11, fill: '#c0392b' });
    }
  });
  if (o.sides) {
    for (let i = 0; i < 3; i++) {
      if (o.sides[i] == null) continue;
      const a = P[i], b = P[(i + 1) % 3];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [nx, ny] = unit(m[0] - c[0], m[1] - c[1]);
      const d = 12 + Math.abs(nx) * 14; // 斜的邊，橫寫的字要離遠一點
      s += txt(m[0] + nx * d, m[1] + ny * d + 4, o.sides[i], { size: 11 });
    }
  }
  return s;
}

/** 一個三角形的圖（240×180）；pts 是數學座標 */
export function triangleSvg(pts, o = {}) {
  return svgUri(frame(drawTri(fitPts(pts, 40, 28, 160, 124), o), 240, 180));
}

/** 兩個三角形並排（320×200）：左邊 ptsL＋oL，右邊 ptsR＋oR */
export function twoTriSvg(ptsL, oL, ptsR, oR) {
  const inner = drawTri(fitPts(ptsL, 44, 32, 92, 124), oL) + drawTri(fitPts(ptsR, 192, 32, 100, 124), oR)
    + `<line x1='160' y1='20' x2='160' y2='185' stroke='#dde3ea' stroke-dasharray='4 4'/>`;
  return svgUri(frame(inner, 320, 200));
}

// =====================================================================
// 長條圖、折線圖（320×200）
// =====================================================================
const W = 320, H = 200, L = 48, R = 310, T = 40, B = 170;
const COLORS = ['#5b8def', '#f28b82'];
const LINE_COLORS = ['#e8710a', '#1a73e8'];

/**
 * 座標軸：step 每一小格代表多少、start 從多少開始（大於 0 就畫省略符號）、cells 幾小格、unit 單位。
 * 回傳 { s: SVG 片段, y(v): 數值的高度位置, base: start 那條線的位置 }
 */
function axes({ title, unit: u, step, start = 0, cells, legend }) {
  const gap = start > 0 ? 1 : 0;
  const cell = (B - T) / (cells + gap);
  const base = B - gap * cell;
  const y = (v) => base - ((v - start) / step) * cell;
  const every = cells > 7 ? 2 : 1;
  let s = txt(W / 2 + 10, 17, title, { size: 13, weight: 'bold' });
  for (let i = 0; i <= cells; i++) {
    const yy = base - i * cell;
    s += `<line x1='${L}' y1='${r1(yy)}' x2='${R}' y2='${r1(yy)}' stroke='${i ? '#dde3ea' : '#999'}' stroke-width='1'/>`;
    if (i % every === 0) s += txt(L - 5, yy + 4, start + i * step, { size: 10, anchor: 'end' });
  }
  if (gap) {
    s += `<line x1='${L}' y1='${B}' x2='${R}' y2='${B}' stroke='#999' stroke-width='1'/>`;
    s += txt(L - 5, B + 4, 0, { size: 10, anchor: 'end' });
  }
  s += `<line x1='${L}' y1='${T - 8}' x2='${L}' y2='${B}' stroke='#555' stroke-width='1.5'/>`;
  if (gap) {
    const ym = (B + base) / 2;
    s += `<rect x='${L - 3}' y='${r1(ym - 6)}' width='8' height='12' fill='#fff'/>` + txt(L + 1, ym + 4, '≈', { size: 12, weight: 'bold', fill: '#555' });
  }
  s += txt(L - 3, T - 12, '（' + u + '）', { size: 10, anchor: 'end' });
  if (legend) {
    let x = R;
    for (let i = legend.length - 1; i >= 0; i--) {
      const { name, color, dash } = legend[i];
      s += txt(x, T - 4, name, { size: 10, anchor: 'end' });
      x -= name.length * 10 + 4;
      s += dash != null
        ? `<line x1='${x - 14}' y1='${T - 8}' x2='${x}' y2='${T - 8}' stroke='${color}' stroke-width='2.5'${dash ? " stroke-dasharray='4 3'" : ''}/>`
        : `<rect x='${x - 10}' y='${T - 13}' width='10' height='10' fill='${color}'/>`;
      x -= 22;
    }
  }
  return { s, y, base };
}

/**
 * 長條圖。cats：類別；series：[{ name, values }]（1 或 2 組）；step、start、cells、unit、title
 */
export function barChartSvg({ title, cats, series, unit: u, step, start = 0, cells }) {
  const legend = series.length > 1 ? series.map((x, i) => ({ name: x.name, color: COLORS[i] })) : null;
  const ax = axes({ title, unit: u, step, start, cells, legend });
  let s = ax.s;
  const slot = (R - L) / cats.length;
  const bw = series.length > 1 ? slot * 0.3 : slot * 0.5;
  cats.forEach((c, i) => {
    const cx = L + slot * (i + 0.5);
    series.forEach((ser, k) => {
      const x = series.length > 1 ? cx - bw + k * bw : cx - bw / 2;
      const top = ax.y(ser.values[i]);
      s += `<rect x='${r1(x)}' y='${r1(top)}' width='${r1(bw)}' height='${r1(ax.base - top)}' fill='${COLORS[k]}'/>`;
    });
    s += txt(cx, B + 16, c, { size: 11 });
  });
  return svgUri(frame(s, W, H));
}

/** 折線圖。labels：橫軸；series：[{ name, values }]（1 或 2 組） */
export function lineChartSvg({ title, labels, series, unit: u, step, start = 0, cells }) {
  const legend = series.length > 1 ? series.map((x, i) => ({ name: x.name, color: LINE_COLORS[i], dash: i === 1 })) : null;
  const ax = axes({ title, unit: u, step, start, cells, legend });
  let s = ax.s;
  const slot = (R - L) / labels.length;
  const xs = labels.map((_, i) => L + slot * (i + 0.5));
  labels.forEach((c, i) => {
    s += `<line x1='${r1(xs[i])}' y1='${T}' x2='${r1(xs[i])}' y2='${B}' stroke='#eef1f5' stroke-width='1'/>`;
    s += txt(xs[i], B + 16, c, { size: 11 });
  });
  series.forEach((ser, k) => {
    const pts = ser.values.map((v, i) => r1(xs[i]) + ',' + r1(ax.y(v))).join(' ');
    s += `<polyline points='${pts}' fill='none' stroke='${LINE_COLORS[k]}' stroke-width='2.5'${k ? " stroke-dasharray='5 3'" : ''}/>`;
    ser.values.forEach((v, i) => { s += `<circle cx='${r1(xs[i])}' cy='${r1(ax.y(v))}' r='3.5' fill='${LINE_COLORS[k]}'/>`; });
  });
  return svgUri(frame(s, W, H));
}
