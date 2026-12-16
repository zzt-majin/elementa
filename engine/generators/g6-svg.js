// engine/generators/g6-svg.js
// 六上數學第 6 單元的圖：扇形（可以標著色的角或空白的角）、著色部分（半圓、四分之一圓、半圓環、葉形、大半圓挖兩個小半圓）。
// 純字串產生 SVG，回傳 data URI（題目的 image 直接當 <img src>），不碰 DOM，Node 測試也能跑。
// 圖上的數字由出題程式傳進來；測試會從 data-* 屬性讀回數字，和題目文字比對。
import { svgUri } from './g4-svg.js';

const FONT = "font-family='Noto Sans TC, Microsoft JhengHei, PingFang TC, sans-serif'";
const SHADE = '#f6c6d8';
const LINE = '#8a3a5c';
const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
const txt = (x, y, s, size = 13, anchor = 'middle') =>
  `<text x='${r1(x)}' y='${r1(y)}' font-size='${size}' text-anchor='${anchor}' fill='#333' ${FONT}>${esc(s)}</text>`;
const frame = (inner, w, h, data) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' ${data}><rect width='${w}' height='${h}' fill='#fff'/>${inner}</svg>`;
const dataAttr = (o) => Object.entries(o).map(([k, v]) => `data-${k}='${esc(v)}'`).join(' ');

/** 數學角度（逆時針、0 度朝右）→ SVG 座標 */
const pt = (cx, cy, R, deg) => [cx + R * Math.cos((deg * Math.PI) / 180), cy - R * Math.sin((deg * Math.PI) / 180)];
/** 從 a0 逆時針轉到 a1 的扇形路徑 */
function wedge(cx, cy, R, a0, a1) {
  const [x0, y0] = pt(cx, cy, R, a0), [x1, y1] = pt(cx, cy, R, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${r1(cx)} ${r1(cy)} L${r1(x0)} ${r1(y0)} A${R} ${R} 0 ${large} 0 ${r1(x1)} ${r1(y1)} Z`;
}

/**
 * 扇形。angle：著色扇形的圓心角；markBlank：圖上標的是空白那一塊的角（著色＝360－標的角）。
 * rLabel：半徑旁邊的字（例如「12 公分」）。
 */
export function sectorSvg({ angle, rLabel, markBlank = false, rotate = 0 }) {
  const W = 240, H = 200, cx = 120, cy = 104, R = 78;
  const blank = 360 - angle;
  const a0 = rotate, a1 = rotate + angle;
  let inner = '';
  if (markBlank) {
    inner += `<circle cx='${cx}' cy='${cy}' r='${R}' fill='none' stroke='#bbb' stroke-dasharray='4 3'/>`;
  }
  inner += `<path d='${wedge(cx, cy, R, a0, a1)}' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
  // 標角：標著色的角就畫在著色那邊，標空白的角就畫在空白那邊
  const [m0, m1] = markBlank ? [a1, a1 + blank] : [a0, a1];
  const mr = 20;
  const [p0x, p0y] = pt(cx, cy, mr, m0), [p1x, p1y] = pt(cx, cy, mr, m1);
  inner += `<path d='M${r1(p0x)} ${r1(p0y)} A${mr} ${mr} 0 ${m1 - m0 > 180 ? 1 : 0} 0 ${r1(p1x)} ${r1(p1y)}' fill='none' stroke='#333' stroke-width='1.2'/>`;
  const mid = (m0 + m1) / 2;
  const [lx, ly] = pt(cx, cy, m1 - m0 < 50 ? mr + 28 : mr + 16, mid); // 小角度的字往外放，才不會壓到邊
  inner += txt(lx, ly + 4, (markBlank ? blank : angle) + '°', 12);
  // 半徑的字：放在第一條半徑旁邊、和標角的那一邊相反（標著色的角就放外側，標空白的角就放著色那一側）
  const [ex, ey] = pt(cx, cy, R * 0.66, a0);
  const [nx, ny] = pt(0, 0, markBlank ? 28 : 13, markBlank ? a0 + 90 : a0 - 90);
  inner += txt(ex + nx, ey + ny + 4, rLabel, 12);
  inner += `<circle cx='${cx}' cy='${cy}' r='2.5' fill='#333'/>`;
  return svgUri(frame(inner, W, H, dataAttr({ angle, blank: markBlank ? 1 : 0, r: rLabel })));
}

/**
 * 著色部分的圖。kind：
 *   semi（半圓，r）、quarter（四分之一圓，r）、ring（半圓環，外 R、內 r）、
 *   leaf（正方形裡兩個四分之一圓疊出的葉形，邊長 a）、twoSemi（大半圓挖掉直徑上兩個一樣大的小半圓，大半徑 R）
 */
export function shadeSvg(kind, nums, unit = '公分') {
  const W = 260, H = 190;
  let inner = '';
  const u = (n) => n + ' ' + unit;
  if (kind === 'semi') {
    const cx = 130, cy = 140, R = 100;
    inner += `<path d='M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy} Z' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
    inner += `<line x1='${cx}' y1='${cy}' x2='${cx + R}' y2='${cy}' stroke='#333' stroke-dasharray='3 2'/>`;
    inner += txt(cx + R / 2, cy + 18, '半徑 ' + u(nums.r), 12) + `<circle cx='${cx}' cy='${cy}' r='2.5' fill='#333'/>`;
  } else if (kind === 'quarter') {
    const cx = 70, cy = 160, R = 130;
    inner += `<path d='M${cx} ${cy} L${cx + R} ${cy} A${R} ${R} 0 0 0 ${cx} ${cy - R} Z' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
    inner += `<path d='M${cx + 12} ${cy} L${cx + 12} ${cy - 12} L${cx} ${cy - 12}' fill='none' stroke='#333'/>`;
    inner += txt(cx + R / 2, cy + 18, '半徑 ' + u(nums.r), 12);
  } else if (kind === 'ring') {
    const cx = 130, cy = 145, R = 105, r = Math.max(30, Math.round((R * nums.r) / nums.R));
    inner += `<path d='M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy} L${cx + r} ${cy} A${r} ${r} 0 0 0 ${cx - r} ${cy} Z' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
    inner += `<circle cx='${cx}' cy='${cy}' r='2.5' fill='#333'/>`;
    inner += txt((cx + cx + r) / 2, cy + 18, '內半徑 ' + u(nums.r), 11);
    inner += txt((cx + r + cx + R) / 2 + 4, cy + 36, '寬 ' + u(nums.R - nums.r), 11);
    inner += `<line x1='${cx + r}' y1='${cy + 24}' x2='${cx + R}' y2='${cy + 24}' stroke='#333'/>`;
  } else if (kind === 'leaf') {
    const x0 = 65, y0 = 25, S = 140;
    inner += `<rect x='${x0}' y='${y0}' width='${S}' height='${S}' fill='none' stroke='#999' stroke-dasharray='4 3'/>`;
    // 左下角為圓心的弧（右上）＋右上角為圓心的弧（左下）
    inner += `<path d='M${x0} ${y0} A${S} ${S} 0 0 1 ${x0 + S} ${y0 + S} A${S} ${S} 0 0 1 ${x0} ${y0} Z' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
    inner += txt(x0 + S / 2, y0 + S + 18, '正方形邊長 ' + u(nums.a), 12);
  } else if (kind === 'twoSemi') {
    const cx = 130, cy = 140, R = 100, s = R / 2;
    inner += `<path d='M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy} A${s} ${s} 0 0 0 ${cx} ${cy} A${s} ${s} 0 0 0 ${cx - R} ${cy} Z' fill='${SHADE}' stroke='${LINE}' stroke-width='2'/>`;
    inner += txt(cx - s, cy + 18, '小半圓直徑 ' + u(nums.R), 11) + txt(cx + s, cy + 18, '小半圓直徑 ' + u(nums.R), 11);
  } else {
    throw new Error('沒有這種圖：' + kind);
  }
  return svgUri(frame(inner, W, H, dataAttr({ kind, ...nums })));
}
