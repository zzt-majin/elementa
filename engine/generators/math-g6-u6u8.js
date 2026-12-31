// engine/generators/math-g6-u6u8.js
// 六上數學第 6～8 單元（期末考範圍）的題型：扇形周長、放大縮小和比例尺、怎樣解題。
// 依姐姐第 13 回作業的錯法（單位寫錯、忘了寫大約、標空白角的扇形沒寫完）和第 16～20 回評量題型設計
// （整理在專案文件「姐姐_六上數學_U6U8整理」）。圓周長本身在 math.js 的 circle-*。
// 由 engine/generate.js 併進題庫，代號都用 g6- 開頭。回傳格式和 engine/generate.js 相同。
import { retry } from './math.js';
import { sectorSvg, shadeSvg } from './g6-svg.js';

function choice(rng, right, wrongs) {
  const seen = new Set([String(right)]);
  const ws = [];
  for (const w of wrongs) if (w != null && !seen.has(String(w))) { seen.add(String(w)); ws.push(String(w)); }
  if (!ws.length) retry();
  return rng.shuffle([{ text: String(right), correct: true }, ...ws.slice(0, 3).map((t) => ({ text: t, correct: false }))]);
}
const fill = (text, answers, unit, tip, extra = {}) => ({ type: '填答', text, answers: answers.map(String), unit: unit || '', tip, ...extra });
const pick = (text, options, tip, extra = {}) => ({ type: '選擇', text, options, tip, ...extra });
const TF = ['對（○）', '錯（✗）'];
const tf = (text, truth, tip) => pick(text, TF.map((t, i) => ({ text: t, correct: (i === 0) === truth })), tip);
/** 搶答賽（cfg._race）只出選擇題的問法 raceVs；平常 0～n 隨機 */
const variant = (rng, cfg, n, raceVs) => (cfg?._race ? rng.pick(raceVs) : rng.int(0, n));
const UNIT_TIP = '寫答案前再看一次：題目問的是公分還是公尺？用 3.14 算的要寫「大約」。';

// ---------- 用「幾個 0.01」的整數算，不會有浮點誤差 ----------
/** 2512 → 25.12、6280 → 62.8、300 → 3 */
export function h2s(h) {
  const neg = h < 0; h = Math.abs(h);
  const i = Math.floor(h / 100), r = h % 100;
  const s = r === 0 ? String(i) : r % 10 === 0 ? i + '.' + r / 10 : i + '.' + String(r).padStart(2, '0');
  return (neg ? '-' : '') + s;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** 圓心角 → 最簡分數 [分子, 分母] */
const part = (deg) => { const g = gcd(deg, 360); return [deg / g, 360 / g]; };
const partText = (deg) => { const [a, b] = part(deg); return a + '/' + b; };
/** 直徑 d（公分）、圓心角 deg 的弧長（0.01 公分）；除不盡就換數字 */
function arcH(d, deg) {
  const v = d * 314 * deg;
  if (v % 360) retry();
  return v / 360;
}
const NICE = [30, 36, 40, 45, 60, 72, 90, 120, 135, 144, 150, 180, 210, 216, 225, 240, 270, 300, 315];

// =====================================================================
// 第六單元 扇形周長
// =====================================================================
const sectorUnit = {
  /** 圓心角和「幾分之幾圓」互換；看圖時標的是空白的角，著色要用 360 減 */
  'g6-sec-frac'(rng, cfg) {
    const v = variant(rng, cfg, 2, [0]);
    if (v === 0) {
      const deg = rng.pick(NICE.filter((x) => x !== 180));
      const [a, b] = part(deg);
      const wrongs = [(b - a) + '/' + b, a + '/' + (b * 2), (a + 1) + '/' + b, partText(360 - deg)];
      return pick(
        '圓心角是 ' + deg + '° 的扇形，是幾分之幾圓？',
        choice(rng, a + '/' + b, wrongs),
        '一整個圓是 360°。' + deg + '/360 約分：' + deg + ' 和 360 同除以 ' + gcd(deg, 360) + '，得 ' + a + '/' + b + ' 圓。'
      );
    }
    if (v === 1) {
      const [a, b] = rng.pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [1, 6], [5, 6], [1, 8], [3, 8], [5, 8], [1, 9], [1, 10], [1, 12], [5, 12]]);
      const deg = (360 / b) * a;
      return fill(
        a + '/' + b + ' 圓的扇形，圓心角是幾度？',
        [deg], '度',
        '一整個圓是 360°，' + a + '/' + b + ' 圓就是 360 × ' + a + '/' + b + ' ＝ ' + deg + '°。'
      );
    }
    // 看圖：標的是空白的角
    const blank = rng.pick([30, 45, 60, 72, 90, 120, 135, 150]);
    const deg = 360 - blank;
    const r = rng.int(3, 20);
    return fill(
      '看圖：半徑 ' + r + ' 公分的圓，圖上標的 ' + blank + '° 是「空白」那一塊。著色扇形的圓心角是幾度？',
      [deg], '度',
      '著色的不是標出來的那一塊！著色的角 ＝ 360° － ' + blank + '° ＝ ' + deg + '°，也就是 ' + partText(deg) + ' 圓。',
      { image: sectorSvg({ angle: deg, rLabel: r + ' 公分', markBlank: true, rotate: rng.int(0, 3) * 90 }), noRace: true }
    );
  },

  /** 看圖算弧長（有一半的圖標的是空白的角） */
  'g6-sec-arc'(rng) {
    const deg = rng.pick(NICE);
    const markBlank = deg > 180 ? rng.chance(0.7) : false;
    const r = rng.int(3, 30);
    const h = arcH(r * 2, deg);
    const [a, b] = part(deg);
    const shown = markBlank ? 360 - deg : deg;
    return fill(
      '看圖：扇形的半徑是 ' + r + ' 公分' + (markBlank ? '，圖上標的 ' + shown + '° 是空白的那一塊' : '，圓心角 ' + deg + '°') + '。著色扇形的「弧長」大約是幾公分？（圓周率用 3.14）',
      [h2s(h)], '公分',
      (markBlank ? '著色的角是 360 － ' + shown + ' ＝ ' + deg + '°。' : '') +
        '弧長 ＝ 直徑 × 3.14 × 圓心角/360 ＝ ' + r + ' × 2 × 3.14 × ' + a + '/' + b + ' ＝ ' + h2s(h) + ' 公分。先約分再乘比較快。' + UNIT_TIP,
      { image: sectorSvg({ angle: deg, rLabel: r + ' 公分', markBlank, rotate: rng.int(0, 7) * 45 }), noRace: true }
    );
  },

  /** 扇形周長＝弧長＋2 個半徑；看圖、切蛋糕、摺扇、從弧長反求半徑 */
  'g6-sec-peri'(rng) {
    const v = rng.int(0, 3);
    if (v === 0) {
      const deg = rng.pick(NICE);
      const markBlank = deg > 180 ? rng.chance(0.6) : false;
      const r = rng.int(3, 30);
      const arc = arcH(r * 2, deg);
      const per = arc + r * 200;
      const shown = markBlank ? 360 - deg : deg;
      return fill(
        '看圖：扇形的半徑是 ' + r + ' 公分' + (markBlank ? '，圖上標的 ' + shown + '° 是空白的那一塊' : '，圓心角 ' + deg + '°') + '。著色扇形的「周長」大約是幾公分？（圓周率用 3.14）',
        [h2s(per)], '公分',
        (markBlank ? '著色的角是 360 － ' + shown + ' ＝ ' + deg + '°。' : '') + '弧長 ＝ ' + (r * 2) + ' × 3.14 × ' + partText(deg) + ' ＝ ' + h2s(arc) + '；周長還要加 2 個半徑：' + h2s(arc) + ' ＋ ' + r + ' × 2 ＝ ' + h2s(per) + ' 公分。' + UNIT_TIP,
        { image: sectorSvg({ angle: deg, rLabel: r + ' 公分', markBlank, rotate: rng.int(0, 7) * 45 }), noRace: true }
      );
    }
    if (v === 1) {
      const d = rng.pick([12, 16, 18, 20, 24, 28, 30, 32, 36, 40]);
      const n = rng.pick([2, 3, 4, 6, 8]);
      const arc = d * 314;
      if (arc % n) retry();
      const per = arc / n + d * 100;
      const [food, u] = rng.pick([['鬆餅', '塊'], ['披薩', '片'], ['蛋糕', '塊'], ['餅乾', '片']]);
      return fill(
        '一個直徑 ' + d + ' 公分的圓形' + food + '，從中心平分成 ' + n + ' ' + u + '。每一' + u + '扇形' + food + '的周長大約是幾公分？（圓周率用 3.14）',
        [h2s(per)], '公分',
        '整個圓周長 ' + d + ' × 3.14 ＝ ' + h2s(arc) + '，平分成 ' + n + ' 份，弧長 ' + h2s(arc) + ' ÷ ' + n + ' ＝ ' + h2s(arc / n) + '。每一' + u + '還有 2 個半徑 ＝ 1 個直徑 ' + d + ' 公分：' + h2s(arc / n) + ' ＋ ' + d + ' ＝ ' + h2s(per) + ' 公分。' + (n === 2 ? '半圓的周長別忘了加直徑！' : ''),
      );
    }
    if (v === 2) {
      const r = rng.pick([10, 12, 15, 18, 20, 24, 25, 30]);
      const deg = rng.pick([90, 120, 135, 150, 180]);
      const arc = arcH(r * 2, deg);
      const per = arc + r * 200;
      return fill(
        '一把摺扇完全打開是半徑 ' + r + ' 公分、圓心角 ' + deg + '° 的扇形。要在扇子的最外圈（弧邊和兩邊的直邊）貼一圈金色邊條，大約要幾公分？（圓周率用 3.14）',
        [h2s(per)], '公分',
        '弧邊 ' + (r * 2) + ' × 3.14 × ' + partText(deg) + ' ＝ ' + h2s(arc) + ' 公分，兩邊直邊各 ' + r + ' 公分：' + h2s(arc) + ' ＋ ' + (r * 2) + ' ＝ ' + h2s(per) + ' 公分。'
      );
    }
    // 從弧長反求半徑
    const deg = rng.pick([45, 60, 90, 120, 180]);
    const r = rng.int(2, 25);
    const arc = arcH(r * 2, deg);
    return fill(
      '一個圓心角 ' + deg + '° 的扇形，弧長是 ' + h2s(arc) + ' 公分。這個扇形的半徑是幾公分？（圓周率用 3.14）',
      [r], '公分',
      deg + '° 是 ' + partText(deg) + ' 圓，整個圓周長 ＝ ' + h2s(arc) + ' ÷ ' + partText(deg) + ' ＝ ' + h2s(r * 2 * 314) + '。直徑 ＝ 圓周長 ÷ 3.14 ＝ ' + (r * 2) + '，半徑還要 ÷ 2 ＝ ' + r + ' 公分。'
    );
  },

  /** 單位和「大約」：算完答案要寫對單位（姐姐把 40 公尺寫成 40 公分） */
  'g6-sec-unit'(rng, cfg) {
    const v = variant(rng, cfg, 2, [2]);
    if (v === 0) {
      const r = rng.pick([20, 25, 30, 35, 40, 45, 50, 60]);
      const c = r * 2 * 314;
      return pick(
        '跑圓形操場一圈大約是 ' + h2s(c) + ' 公尺，操場的半徑大約是多少？',
        choice(rng, '大約 ' + r + ' 公尺', ['大約 ' + r + ' 公分', '大約 ' + (r * 2) + ' 公尺', '大約 ' + (r * 2) + ' 公分']),
        h2s(c) + ' ÷ 3.14 ＝ ' + (r * 2) + ' 是直徑，半徑還要 ÷ 2 ＝ ' + r + '。題目給的是「公尺」，答案也是公尺，不是公分！',
        { noRace: true }
      );
    }
    if (v === 1) {
      const d = rng.pick([40, 50, 60, 64, 70, 80]);
      const turns = rng.pick([50, 100, 200]);
      const mH = (d * 314 * turns) / 100; // 幾個 0.01 公尺（turns 是 50 的倍數，一定整除）
      return pick(
        '腳踏車的後輪轉動 ' + turns + ' 圈大約是 ' + h2s(mH) + ' 公尺，後輪的直徑大約是多少？',
        choice(rng, '大約 ' + d + ' 公分', ['大約 ' + d + ' 公尺', '大約 ' + (d * 2) + ' 公分', '大約 ' + (d / 2) + ' 公分']),
        h2s(mH) + ' 公尺 ＝ ' + h2s(mH * 100) + ' 公分，÷ ' + turns + ' 圈 ＝ ' + h2s(d * 314) + ' 公分（一圈），再 ÷ 3.14 ＝ ' + d + ' 公分。公尺換公分要 × 100。',
        { noRace: true }
      );
    }
    const d = rng.int(4, 60);
    const c = h2s(d * 314);
    return pick(
      '直徑 ' + d + ' 公分的圓，圓周長用 3.14 來算。答案怎麼寫最完整？',
      choice(rng, '大約 ' + c + ' 公分', [c + ' 公分', '大約 ' + c, c]),
      '3.14 只是圓周率的近似值，所以算出來的圓周長要寫「大約」；也不能忘了寫單位「公分」。' + d + ' × 3.14 ＝ ' + c + '。'
    );
  },

  /** 著色部分的周長：半圓、四分之一圓、半圓環、葉形、大半圓挖兩個小半圓 */
  'g6-shade-peri'(rng) {
    const kind = rng.pick(['semi', 'quarter', 'ring', 'leaf', 'twoSemi']);
    const ask = '求著色部分的周長，大約是幾公分？（圓周率用 3.14）';
    if (kind === 'semi') {
      const r = rng.int(3, 25);
      const arc = r * 314, per = arc + r * 200;
      return fill('看圖：半圓的半徑是 ' + r + ' 公分。' + ask, [h2s(per)], '公分',
        '半圓的弧 ＝ ' + (r * 2) + ' × 3.14 ÷ 2 ＝ ' + h2s(arc) + '，再加下面的直徑 ' + (r * 2) + '：' + h2s(arc) + ' ＋ ' + (r * 2) + ' ＝ ' + h2s(per) + ' 公分。',
        { image: shadeSvg('semi', { r }), noRace: true });
    }
    if (kind === 'quarter') {
      const r = rng.int(3, 30);
      const arc = r * 157, per = arc + r * 200;
      return fill('看圖：四分之一圓的半徑是 ' + r + ' 公分。' + ask, [h2s(per)], '公分',
        '弧 ＝ ' + (r * 2) + ' × 3.14 × 1/4 ＝ ' + h2s(arc) + '，再加 2 個半徑：' + h2s(arc) + ' ＋ ' + (r * 2) + ' ＝ ' + h2s(per) + ' 公分。',
        { image: shadeSvg('quarter', { r }), noRace: true });
    }
    if (kind === 'ring') {
      const r = rng.int(3, 15), w = rng.int(2, 12), R = r + w;
      const big = R * 314, small = r * 314, per = big + small + w * 200;
      return fill('看圖：半圓環的內半徑是 ' + r + ' 公分、寬是 ' + w + ' 公分。' + ask, [h2s(per)], '公分',
        '外半徑 ＝ ' + r + ' ＋ ' + w + ' ＝ ' + R + '。外弧 ' + (R * 2) + ' × 3.14 ÷ 2 ＝ ' + h2s(big) + '，內弧 ' + (r * 2) + ' × 3.14 ÷ 2 ＝ ' + h2s(small) + '，下面還有兩段寬 ' + w + ' × 2 ＝ ' + (w * 2) + '：' + h2s(big) + ' ＋ ' + h2s(small) + ' ＋ ' + (w * 2) + ' ＝ ' + h2s(per) + ' 公分。',
        { image: shadeSvg('ring', { R, r }), noRace: true });
    }
    if (kind === 'leaf') {
      const a = rng.int(4, 30);
      const one = a * 157, per = one * 2;
      return fill('看圖：正方形的邊長是 ' + a + ' 公分，著色部分是兩個四分之一圓疊出來的葉子形狀。' + ask, [h2s(per)], '公分',
        '葉子的邊是 2 段四分之一圓的弧（半徑都是 ' + a + '），裡面沒有直線：' + (a * 2) + ' × 3.14 × 1/4 × 2 ＝ ' + h2s(per) + ' 公分。正方形的邊不算！',
        { image: shadeSvg('leaf', { a }), noRace: true });
    }
    const R = rng.int(2, 15) * 2;
    const per = R * 2 * 314;
    return fill('看圖：大半圓的直徑上，挖掉兩個一樣大的小半圓，小半圓的直徑都是 ' + R + ' 公分。' + ask, [h2s(per)], '公分',
      '大半圓的直徑 ＝ ' + R + ' × 2 ＝ ' + (R * 2) + '，大弧 ' + (R * 2) + ' × 3.14 ÷ 2 ＝ ' + h2s(R * 314) + '；兩個小弧 ' + R + ' × 3.14 ÷ 2 × 2 ＝ ' + h2s(R * 314) + '。周長 ＝ ' + h2s(per) + ' 公分（下面沒有直線）。',
      { image: shadeSvg('twoSemi', { R }), noRace: true });
  },

  /** 圓和扇形的觀念是非題 */
  'g6-sec-concept'(rng) {
    const k = rng.pick([2, 3, 4, 5, 10, 50]);
    const deg = rng.pick([45, 60, 72, 90, 120, 135, 150, 240, 270]);
    const [a, b] = part(deg);
    const wrongFrac = rng.pick([(b - a) + '/' + b, a + '/' + (b + 1), (a + 1) + '/' + b].filter((x) => x !== a + '/' + b));
    const pool = [
      ['圓的半徑變成原來的 ' + k + ' 倍，圓周長也會變成原來的 ' + k + ' 倍。', true, '圓周長 ＝ 半徑 × 2 × 3.14，半徑變 ' + k + ' 倍，圓周長也變 ' + k + ' 倍。'],
      ['圓的直徑變成原來的 ' + k + ' 倍，圓周率也會變成原來的 ' + k + ' 倍。', false, '圓周率不管圓多大都一樣（大約 3.14），不會變。'],
      ['越大的圓，圓周長越大，圓周率也越大。', false, '圓周長會變大，但圓周率永遠大約是 3.14。'],
      ['圓的周長和半徑的比值就是圓周率。', false, '圓周率是圓周長和「直徑」的比值，不是半徑。'],
      ['圓的周長和直徑的比值就是圓周率。', true, '圓周率 ＝ 圓周長 ÷ 直徑，大約是 3.14。'],
      ['一個圓滾一周的長度，大約是半徑的 3.14 倍。', false, '滾一周的長度是圓周長，大約是「直徑」的 3.14 倍（半徑的 6.28 倍）。'],
      ['圓心角 ' + deg + '° 的扇形是 ' + a + '/' + b + ' 圓。', true, deg + '/360 約分是 ' + a + '/' + b + '。'],
      ['圓心角 ' + deg + '° 的扇形是 ' + wrongFrac + ' 圓。', false, deg + '/360 約分是 ' + a + '/' + b + '，不是 ' + wrongFrac + '。'],
      ['扇形的周長就是它的弧長。', false, '扇形的周長 ＝ 弧長 ＋ 2 個半徑。'],
      ['扇形的弧長 ＝ 圓周長 × 圓心角/360。', true, '圓心角佔 360° 的幾分之幾，弧長就佔圓周長的幾分之幾。'],
      ['圓心角 ' + deg + '° 的扇形，面積是同半徑圓面積的 ' + a + '/' + b + ' 倍。', true, '扇形佔整個圓的 ' + deg + '/360 ＝ ' + a + '/' + b + '，面積也是 ' + a + '/' + b + ' 倍。'],
      ['我們可以用扇形的圓心角，判斷這個扇形是幾分之幾圓。', true, '圓心角 ÷ 360 就是幾分之幾圓。'],
      ['把一個圓縮小成 1/' + k + ' 倍，圓周率也變成 1/' + k + ' 倍。', false, '放大縮小都不會改變圓周率。'],
    ];
    const [s, truth, why] = rng.pick(pool);
    return tf('判斷對錯：' + s, truth, why);
  },
};

// =====================================================================
// 第七單元 放大、縮小和比例尺
// =====================================================================
/** 實際長度（公分）寫成好讀的單位 */
function lenText(cm) {
  if (cm % 100000 === 0) return { n: cm / 100000, u: '公里', s: cm / 100000 + ' 公里' };
  if (cm % 100 === 0) return { n: cm / 100, u: '公尺', s: cm / 100 + ' 公尺' };
  return { n: cm, u: '公分', s: cm + ' 公分' };
}
const SCALES = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 40000, 50000, 100000, 200000, 250000, 300000, 500000, 800000, 1000000];
/** 數線比例尺（每一小段 1 公分）：「0—60m—120m」 */
const barText = (N) => { const a = lenText(N), b = lenText(N * 2); return '0—' + a.n + mark(a.u) + '—' + b.n + mark(b.u); };
const mark = (u) => ({ 公里: 'km', 公尺: 'm', 公分: 'cm' }[u]);

const scaleUnit = {
  /** 放大圖、縮小圖：對應邊、角度不變、周長、面積（倍數×倍數）、方格數、反推倍數 */
  'g6-sim-corr'(rng, cfg) {
    const v = variant(rng, cfg, 6, [4]);
    // [分子, 分母, 寫法]：倍數用分數存，乘起來不會有浮點誤差
    const KS = [[2, 1, '2'], [3, 1, '3'], [4, 1, '4'], [3, 2, '1.5'], [1, 2, '1/2'], [1, 3, '1/3'], [1, 4, '1/4']];
    const ks = KS.map(([p, q, t]) => [p / q, t, p, q]);
    /** x × 倍數，要是整數或 .5 */
    const times = (x, p, q) => { if ((x * p * 2) % q) retry(); return (x * p) / q; };
    if (v === 0) {
      const [k, kt, p, q] = rng.pick(ks);
      const x = rng.int(2, 24);
      const y = times(x, p, q);
      const big = k > 1;
      return fill(
        '甲三角形是乙三角形的 ' + kt + ' 倍' + (big ? '放大圖' : '縮小圖') + '。乙的一條邊長 ' + x + ' 公分，甲對應的邊長是幾公分？',
        [String(y)], '公分',
        (big ? '放大圖' : '縮小圖') + '的每一條邊都是原來的 ' + kt + ' 倍：' + x + ' × ' + kt + ' ＝ ' + y + ' 公分。'
      );
    }
    if (v === 1) {
      const [k, kt] = rng.pick(ks);
      const ang = rng.int(25, 130);
      return fill(
        '把四邊形 ABCD 畫成 ' + kt + ' 倍的' + (k > 1 ? '放大圖' : '縮小圖') + '。原來的 ∠B 是 ' + ang + ' 度，新圖上 ∠B 的對應角是幾度？',
        [ang], '度',
        '放大圖、縮小圖的形狀一樣，對應角的角度「不會變」，還是 ' + ang + ' 度。會變的是邊長。'
      );
    }
    if (v === 2) {
      const [, kt, p, q] = rng.pick(ks.filter(([k]) => k >= 1.5));
      const sides = [rng.int(3, 12), rng.int(3, 12), rng.int(3, 12)];
      const P = sides.reduce((s, x) => s + x, 0);
      if (sides[0] + sides[1] <= sides[2] || sides[1] + sides[2] <= sides[0] || sides[0] + sides[2] <= sides[1]) retry();
      const y = times(P, p, q);
      return fill(
        '三角形的三條邊是 ' + sides.join('、') + ' 公分，把它放大成 ' + kt + ' 倍，放大圖的周長是幾公分？',
        [String(y)], '公分',
        '每條邊都變 ' + kt + ' 倍，周長也變 ' + kt + ' 倍：(' + sides.join(' ＋ ') + ') × ' + kt + ' ＝ ' + P + ' × ' + kt + ' ＝ ' + y + ' 公分。'
      );
    }
    if (v === 3) {
      const s = rng.int(3, 15), k = rng.pick([2, 3, 4, 5]);
      const S = s * k;
      return fill(
        '邊長 ' + s + ' 公分的正方形圖片，放大成 ' + k + ' 倍印成海報，海報的面積是幾平方公分？',
        [S * S], '平方公分',
        '先算放大後的邊長：' + s + ' × ' + k + ' ＝ ' + S + ' 公分，面積 ' + S + ' × ' + S + ' ＝ ' + (S * S) + ' 平方公分。面積變成原來的 ' + k + ' × ' + k + ' ＝ ' + (k * k) + ' 倍，不是 ' + k + ' 倍！'
      );
    }
    if (v === 4) {
      const circle = rng.chance(0.5);
      const [k, kt] = rng.pick(ks);
      const word = k > 1 ? '放大' : '縮小';
      if (circle) {
        return pick(
          '把一個圓' + word + '成 ' + kt + ' 倍，哪一樣「不會」改變？',
          choice(rng, '圓周率', ['半徑', '直徑', '圓周長']),
          word + '後半徑、直徑、圓周長都變成 ' + kt + ' 倍，只有圓周率永遠大約是 3.14。'
        );
      }
      const [sh, ang, e1, e2] = rng.pick([['三角形 ABC', '∠A', 'BC', 'AB'], ['四邊形 ABCD', '∠B', 'CD', 'AD'], ['梯形 EFGH', '∠F', 'EF', 'GH'], ['五邊形 ABCDE', '∠C', 'DE', 'AE']]);
      return pick(
        '把' + sh + word + '成 ' + kt + ' 倍，哪一樣「不會」改變？',
        choice(rng, ang + ' 的角度', [e1 + ' 的長度', e2 + ' 的長度', '周長']),
        word + '圖的邊長、周長都變 ' + kt + ' 倍，角度不會變。'
      );
    }
    if (v === 5) {
      const [k, kt, p, q] = rng.pick(ks.filter(([, t]) => t !== '1.5'));
      const n = k > 1 ? rng.int(1, 6) : rng.int(1, 4) * q;
      const y = (n * p) / q;
      return fill(
        '在方格紙上，一個圖形的底邊長 ' + n + ' 格。畫它的 ' + kt + ' 倍' + (k > 1 ? '放大圖' : '縮小圖') + '，底邊要畫幾格？',
        [y], '格',
        n + ' × ' + kt + ' ＝ ' + y + ' 格。每一條邊都要照同樣的倍數畫，斜的邊就數「往右幾格、往上幾格」，兩個都乘 ' + kt + '。'
      );
    }
    // 反推倍數
    const [x, y, ans, alts] = rng.pick([
      [4, 6, '1.5', ['3/2', '1又1/2']], [2, 6, '3', []], [3, 12, '4', []], [6, 3, '1/2', ['0.5']], [9, 3, '1/3', []],
      [8, 2, '1/4', ['0.25']], [10, 25, '2.5', ['5/2', '2又1/2']], [4, 10, '2.5', ['5/2', '2又1/2']], [5, 15, '3', []], [12, 4, '1/3', []],
    ]);
    return fill(
      '乙圖形的一條邊長 ' + x + ' 公分，甲圖形對應的邊長 ' + y + ' 公分，甲和乙形狀一樣。甲是乙的幾倍' + (y > x ? '放大圖' : '縮小圖') + '？',
      [ans, ...alts], '倍',
      '甲的邊長 ÷ 乙對應的邊長 ＝ ' + y + ' ÷ ' + x + ' ＝ ' + ans + '，所以是 ' + ans + ' 倍' + (y > x ? '放大圖' : '縮小圖') + '。注意是誰除以誰！'
    );
  },

  /** 比例尺的三種寫法互換（數線、比、比值），哪一個不是比例尺，哪兩個相等 */
  'g6-scale-form'(rng, cfg) {
    const v = variant(rng, cfg, 4, [1, 2, 3, 4]);
    const N = rng.pick(SCALES.filter((x) => x % 100 === 0 && x >= 1000));
    const bt = cfg?._batch; // 同一關不重複用同一個比例尺
    if (bt) { bt.ns ||= new Set(); if (v !== 3 && bt.ns.has(N)) retry(); if (v !== 3) bt.ns.add(N); }
    if (v === 0) {
      return fill(
        '數線比例尺「' + barText(N) + '」（每一小段長 1 公分），改成用比表示是 1：(　)，(　) 要填多少？',
        [N, '1:' + N], '', // 寫成整個比「1:50000」也算對（2026-12-29）
        '圖上 1 公分代表實際 ' + lenText(N).s + ' ＝ ' + N + ' 公分，所以是 1：' + N + '。換成公分時：1 公尺 ＝ 100 公分、1 公里 ＝ 100000 公分。'
      );
    }
    if (v === 1) {
      return pick(
        '比例尺 1：' + N + ' 改成用比值表示，是哪一個？',
        choice(rng, '1/' + N, [String(N), '1/' + (N * 10), '1/' + (N / 10)]),
        '比 1：' + N + ' 的比值 ＝ 1 ÷ ' + N + ' ＝ 1/' + N + '。前項 ÷ 後項。'
      );
    }
    if (v === 2) {
      const a = lenText(N);
      const CM = { 公分: 1, 公尺: 100, 公里: 100000 };
      const cands = [];
      for (const n of [a.n, N, a.n * 10, a.n / 10, a.n * 100]) {
        for (const u of ['公里', '公尺', '公分']) {
          if (Number.isInteger(n) && n * CM[u] !== N) cands.push(n + ' ' + u);
        }
      }
      const wrongs = rng.shuffle(cands.filter((s) => s.startsWith(a.n + ' ') || s.startsWith(N + ' '))).concat(rng.shuffle(cands));
      return pick(
        '比例尺 1/' + N + ' 改成數線比例尺時，每一小段（1 公分）代表實際多長？',
        choice(rng, a.s, wrongs),
        '1/' + N + ' 是圖上 1 公分代表實際 ' + N + ' 公分 ＝ ' + a.s + '。' + N + ' 公分換公尺要 ÷ 100，換公里再 ÷ 1000。'
      );
    }
    if (v === 3) {
      // 同一關只出一次「哪一個不是比例尺」
      if (bt?.notScale) retry();
      if (bt) bt.notScale = true;
      const ok1 = barText(rng.pick([100000, 200000, 500000])), ok2 = barText(rng.pick([100, 1000, 2000, 5000])), ok3 = '1/' + rng.pick([500, 5000, 6000, 20000]);
      const k = rng.pick([1, 2, 5]);
      const bad = '0—' + k + 'kg—' + (2 * k) + 'kg';
      return pick(
        '下面哪一個「不是」比例尺的表示方式？',
        choice(rng, bad, [ok1, ok2, ok3]),
        '比例尺是「圖上長度和實際長度」的關係，一定是長度單位（cm、m、km）。' + bad + ' 是重量，不是比例尺。'
      );
    }
    // 哪一個和它相等（連連看）
    const show = cfg?._race ? rng.int(0, 1) : rng.int(0, 2);
    const forms = ['1：' + N, '1/' + N, barText(N)];
    const right = forms[(show + 1 + rng.int(0, 1)) % 3];
    const others = SCALES.filter((x) => x !== N && x % 100 === 0 && x >= 1000);
    const wrongs = rng.shuffle(others.slice()).slice(0, 3).map((M) => [('1：' + M), ('1/' + M), barText(M)][(show + 1 + rng.int(0, 1)) % 3]);
    return pick(
      '哪一個比例尺和「' + forms[show] + '」' + (show === 2 ? '（每一小段長 1 公分）' : '') + '一樣？',
      choice(rng, right, wrongs),
      '都換成「圖上 1 公分代表實際幾公分」來比：' + forms[show] + ' 是 1 公分代表 ' + N + ' 公分（' + lenText(N).s + '），' + right + ' 也是。',
      { noRace: show === 2 }
    );
  },

  /** 比例尺應用：圖上↔實際、求比例尺 */
  'g6-scale-calc'(rng) {
    const v = rng.int(0, 3);
    if (v === 0) {
      const N = rng.pick([500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 40000, 50000]);
      const map10 = rng.chance(0.5) ? rng.int(2, 30) * 10 : rng.int(20, 300); // 圖上長度 × 10
      const cm = (map10 * N) / 10; // 實際公分（N 都是 10 的倍數，一定是整數）
      const map = h2s(map10 * 10);
      const unitKm = cm % 100000 === 0 && rng.chance(0.5);
      const ans = unitKm ? String(cm / 100000) : h2s(cm);
      const who = rng.pick(['家到學校的路', '一條直線道路', '公園的步道', '河堤自行車道']);
      return fill(
        '在比例尺 1：' + N + ' 的地圖上，' + who + '長 ' + map + ' 公分，實際長是幾' + (unitKm ? '公里' : '公尺') + '？',
        [ans], unitKm ? '公里' : '公尺',
        map + ' × ' + N + ' ＝ ' + cm + ' 公分 ＝ ' + h2s(cm) + ' 公尺' + (unitKm ? ' ＝ ' + ans + ' 公里' : '') + '。公分換公尺 ÷ 100，公尺換公里 ÷ 1000。'
      );
    }
    if (v === 1) {
      const per = rng.pick([20, 25, 40, 50, 60, 75, 80, 100, 150, 200, 250, 500]); // 每公分代表幾公尺
      const real = rng.int(2, 400) * 10; // 公尺
      if ((real * 10) % per || real / per > 40 || real < per) retry();
      const map = h2s((real * 100) / per);
      const segs = rng.pick([2, 3, 4]);
      const useBar = rng.chance(0.5);
      return fill(
        (useBar ? '用數線比例尺「0—' + (per * segs) + 'm」（全長 ' + segs + ' 公分）畫地圖' : '用比例尺 1：' + (per * 100) + ' 畫地圖') + '，實際長 ' + real + ' 公尺的路，在地圖上長幾公分？',
        [String(map)], '公分',
        (useBar ? per * segs + ' 公尺畫 ' + segs + ' 公分，' : '') + '圖上 1 公分代表 ' + per + ' 公尺，' + real + ' ÷ ' + per + ' ＝ ' + map + ' 公分。實際 → 圖上用除法。'
      );
    }
    if (v === 2) {
      const N = rng.pick([1000, 2000, 5000, 10000, 15000, 20000, 25000, 50000, 60000]);
      const map = rng.int(2, 20);
      const cm = map * N;
      const inM = cm / 100;
      return fill(
        '地圖上 ' + map + ' 公分的路，實際長 ' + inM + ' 公尺。這張地圖的比例尺是 1：(　)，(　) 要填多少？',
        [N, '1:' + N], '', // 寫成整個比「1:50000」也算對（2026-12-29）
        '先把實際長度換成公分：' + inM + ' 公尺 ＝ ' + cm + ' 公分。' + map + '：' + cm + ' ＝ 1：' + N + '（前後都 ÷ ' + map + '）。比例尺的前後項單位要一樣！'
      );
    }
    // 平面圖：圖上長寬 → 實際
    const per = rng.pick([10, 20, 25, 50]);
    const L = rng.int(4, 12), W = rng.int(4, 2 * L - 1) / 2;
    if (W >= L) retry();
    const askW = rng.chance(0.5);
    const val = (askW ? W : L) * per;
    const place = rng.pick(['快樂國小', '社區公園', '運動中心', '動物園']);
    return fill(
      place + '的平面圖是長方形，圖上長 ' + L + ' 公分、寬 ' + W + ' 公分，比例尺是「0—' + (per * 5) + 'm」（全長 5 公分）。實際的' + (askW ? '寬' : '長') + '是幾公尺？',
      [String(val)], '公尺',
      per * 5 + ' 公尺畫成 5 公分，1 公分代表 ' + per + ' 公尺（比例尺 1：' + (per * 100) + '）。' + (askW ? W : L) + ' × ' + per + ' ＝ ' + val + ' 公尺。',
      { noRace: true }
    );
  },

  /** 哪一張地圖比較清楚、畫得比較長 */
  'g6-scale-clear'(rng) {
    const v = rng.int(0, 1);
    let a, b;
    do { a = rng.pick(SCALES); b = rng.pick(SCALES); } while (a === b);
    if (v === 0) {
      const barA = rng.chance(0.5);
      const tA = barA ? '「' + barText(a) + '」（每一小段 1 公分）' : ' 1：' + a;
      const tB = !barA ? '「' + barText(b) + '」（每一小段 1 公分）' : ' 1：' + b;
      return pick(
        '甲地圖的比例尺是' + tA + '，乙地圖的比例尺是' + tB + '。想看清楚街道的細節，應該選哪一張？',
        a < b ? [{ text: '甲地圖', correct: true }, { text: '乙地圖', correct: false }] : [{ text: '甲地圖', correct: false }, { text: '乙地圖', correct: true }],
        '比較圖上 1 公分代表多遠：甲 ' + lenText(a).s + '、乙 ' + lenText(b).s + '。1 公分代表的距離越短，東西畫得越大、越清楚，所以選' + (a < b ? '甲' : '乙') + '。'
      );
    }
    const real = rng.pick(['學校到車站', '同一條河', '兩個公園之間']);
    return pick(
      real + '的距離，畫在比例尺 1：' + a + ' 的甲地圖和 1：' + b + ' 的乙地圖上，畫在哪一張上面比較長？',
      a < b ? [{ text: '甲地圖', correct: true }, { text: '乙地圖', correct: false }, { text: '一樣長', correct: false }] : [{ text: '甲地圖', correct: false }, { text: '乙地圖', correct: true }, { text: '一樣長', correct: false }],
      '1：' + a + ' 是 1 公分代表 ' + lenText(a).s + '，1：' + b + ' 是 1 公分代表 ' + lenText(b).s + '。每公分代表的越短，同樣的距離要畫越多公分，所以' + (a < b ? '甲' : '乙') + '比較長。'
    );
  },
};

// =====================================================================
// 第八單元 怎樣解題
// =====================================================================
const NAMES = [['哥哥', '弟弟'], ['姐姐', '妹妹'], ['小安', '小樂'], ['阿豪', '小英'], ['大元', '小山'], ['文強', '幼祥'], ['和旻', '弟弟']];
const THINGS = [['彈珠', '顆'], ['卡片', '張'], ['元', ''], ['藍莓', '顆'], ['巧克力', '顆'], ['貼紙', '張']];
const has = (n, th) => (th[1] ? n + ' ' + th[1] + th[0] : n + ' 元');
const unitOf = (th) => th[1] || '元';

const solveUnit = {
  /** 移多補少：給多少才一樣多、給了以後一樣多求原有、總數和給了以後一樣多 */
  'g6-even'(rng, cfg) {
    const v = variant(rng, cfg, 4, [4]);
    const [A, B] = rng.pick(NAMES), th = rng.pick(THINGS), u = unitOf(th);
    if (v === 0) {
      const b = rng.int(5, 200), d = rng.int(1, 60) * 2, a = b + d;
      return fill(A + '有 ' + has(a, th) + '，' + B + '有 ' + has(b, th) + '。' + A + '要給' + B + '多少' + (th[1] ? u : '元') + '，兩人才會一樣多？',
        [d / 2], u,
        '兩人相差 ' + a + ' － ' + b + ' ＝ ' + d + '。給出去的 ' + A + '少了、' + B + '多了，差距一次少 2 倍，所以只要給相差的一半：' + d + ' ÷ 2 ＝ ' + (d / 2) + '。驗算：' + (a - d / 2) + ' 和 ' + (b + d / 2) + ' 一樣多。');
    }
    if (v === 1) {
      const b = rng.int(10, 300), c = rng.int(2, 150), a = b + 2 * c;
      return fill(B + '有 ' + has(b, th) + '，' + A + '給' + B + ' ' + c + ' ' + u + '後，兩人就一樣多。' + A + '原來有多少' + u + '？',
        [a], u,
        A + '給了 ' + c + ' 以後，' + B + '變成 ' + b + ' ＋ ' + c + ' ＝ ' + (b + c) + '，這時' + A + '也是 ' + (b + c) + '。' + A + '原來 ＝ ' + (b + c) + ' ＋ ' + c + ' ＝ ' + a + '（原本相差 ' + c + ' 的 2 倍）。');
    }
    if (v === 2) {
      const half = rng.int(40, 400), c = rng.int(5, half - 5), T = half * 2;
      const askB = rng.chance(0.5);
      return fill(A + '和' + B + '一共有 ' + has(T, th) + '，' + A + '給' + B + ' ' + c + ' ' + u + '後，兩人就一樣多。' + (askB ? B : A) + '原來有多少' + u + '？',
        [askB ? half - c : half + c], u,
        '給了以後兩人一樣多，各有 ' + T + ' ÷ 2 ＝ ' + half + '。' + (askB ? B + '是拿到 ' + c + ' 才變 ' + half + '，原來 ＝ ' + half + ' － ' + c + ' ＝ ' + (half - c) : A + '是給出 ' + c + ' 才剩 ' + half + '，原來 ＝ ' + half + ' ＋ ' + c + ' ＝ ' + (half + c)) + '。');
    }
    if (v === 3) {
      const b = rng.int(100, 400) * 10, d = rng.int(2, 40) * 20, a = b + d;
      return fill('哥哥的杯子裡有 ' + a + ' 毫升牛奶，弟弟的杯子裡有 ' + b + ' 毫升。哥哥要倒多少毫升給弟弟，兩杯才會一樣多？',
        [d / 2], '毫升',
        '相差 ' + d + ' 毫升，倒一半過去：' + d + ' ÷ 2 ＝ ' + (d / 2) + ' 毫升。不是倒 ' + d + ' 毫升，那樣弟弟反而多了！');
    }
    const b = rng.int(5, 40), d = rng.int(2, 20) * 2, a = b + d;
    const right = A + '給' + B + ' ' + (d / 2) + ' ' + u;
    return pick(B + '有 ' + has(b, th) + '，' + A + '有 ' + has(a, th) + '。要怎麼分配，兩人才會一樣多？',
      choice(rng, right, [A + '給' + B + ' ' + d + ' ' + u, B + '給' + A + ' ' + (d / 2) + ' ' + u, B + '給' + A + ' ' + d + ' ' + u]),
      '多的給少的，給相差的一半：(' + a + ' － ' + b + ') ÷ 2 ＝ ' + (d / 2) + '。');
  },

  /** 年齡差不變、三人年齡 */
  'g6-age'(rng, cfg) {
    const v = variant(rng, cfg, 2, [0]);
    if (v === 0) {
      const d = rng.int(3, 40), later = rng.int(d + 10, 80);
      const [o, y] = rng.pick([['舅舅', '明和'], ['媽媽', '小晴'], ['爺爺', '爸爸'], ['老師', '小宇']]);
      return pick(o + '比' + y + '大 ' + d + ' 歲。當' + o + ' ' + later + ' 歲時，' + y + '和' + o + '相差幾歲？',
        choice(rng, d + ' 歲', [later + ' 歲', (later - d) + ' 歲', (later + d) + ' 歲']),
        '每過一年兩個人都長 1 歲，所以年齡差永遠不變，一直都是 ' + d + ' 歲。');
    }
    if (v === 1) {
      const d = rng.int(2, 12), y = rng.int(30, 60), o = y + d;
      const [P, Q] = rng.pick([['大伯', '二伯'], ['爸爸', '媽媽'], ['舅舅', '阿姨'], ['爺爺', '奶奶']]);
      const askO = rng.chance(0.5);
      return fill(P + '比' + Q + '大 ' + d + ' 歲，兩人的年齡和是 ' + (o + y) + ' 歲。' + (askO ? P : Q) + '幾歲？',
        [askO ? o : y], '歲',
        askO ? P + ' ＝ (和 ＋ 差) ÷ 2 ＝ (' + (o + y) + ' ＋ ' + d + ') ÷ 2 ＝ ' + o + ' 歲。' : Q + ' ＝ (和 － 差) ÷ 2 ＝ (' + (o + y) + ' － ' + d + ') ÷ 2 ＝ ' + y + ' 歲。');
    }
    const x = rng.int(1, 6), y = rng.int(1, 6), c = rng.int(2, 15);
    const b = c + y, a = b + x, S = a + b + c;
    const ask = rng.int(0, 3);
    const names = ['大明', '二林', '小陸'];
    const q = ask === 3 ? '大明比小陸大幾歲？' : names[ask] + '幾歲？';
    const ans = ask === 3 ? x + y : [a, b, c][ask];
    return fill('大明比二林大 ' + x + ' 歲，二林比小陸大 ' + y + ' 歲，三人的年齡和是 ' + S + ' 歲。' + q,
      [ans], '歲',
      '大明比小陸大 ' + x + ' ＋ ' + y + ' ＝ ' + (x + y) + ' 歲。把大家都變成小陸：' + S + ' － ' + (x + y) + ' － ' + y + ' ＝ ' + (3 * c) + '，小陸 ＝ ' + (3 * c) + ' ÷ 3 ＝ ' + c + ' 歲，二林 ' + b + ' 歲，大明 ' + a + ' 歲。');
  },

  /** 和差問題：大＝(和＋差)÷2、小＝(和－差)÷2；周長求面積；繩子改圍正方形 */
  'g6-sumdiff'(rng, cfg) {
    const v = variant(rng, cfg, 4, [4]);
    if (v === 0) {
      const small = rng.int(10, 500), d = rng.int(2, 300), big = small + d, S = big + small;
      const askBig = rng.chance(0.5);
      const ctx = rng.pick([
        ['哥哥和弟弟的撲滿裡共有 ' + S + ' 元，哥哥比弟弟多 ' + d + ' 元。', '哥哥', '弟弟', '元'],
        ['糧食和飲用水共重 ' + S + ' 公斤，飲用水比糧食多 ' + d + ' 公斤。', '飲用水', '糧食', '公斤'],
        ['甲、乙兩數的和是 ' + S + '，差是 ' + d + '，甲比較大。', '甲數', '乙數', ''],
        ['媽媽給姐姐和妹妹零用錢共 ' + S + ' 元，姐姐比妹妹多 ' + d + ' 元。', '姐姐', '妹妹', '元'],
      ]);
      return fill(ctx[0] + (askBig ? ctx[1] : ctx[2]) + '是多少？', [askBig ? big : small], ctx[3],
        askBig ? '大的 ＝ (和 ＋ 差) ÷ 2 ＝ (' + S + ' ＋ ' + d + ') ÷ 2 ＝ ' + big + '。驗算：' + big + ' － ' + small + ' ＝ ' + d + '。' : '小的 ＝ (和 － 差) ÷ 2 ＝ (' + S + ' － ' + d + ') ÷ 2 ＝ ' + small + '。驗算：' + big + ' ＋ ' + small + ' ＝ ' + S + '。');
    }
    if (v === 1) {
      const w = rng.int(5, 60), d = rng.int(2, 30), l = w + d, P = 2 * (l + w);
      const sumOnly = rng.chance(0.4);
      return fill(sumOnly ? '一張長方形卡紙的長和寬的和是 ' + (l + w) + ' 公分，長比寬多 ' + d + ' 公分。它的面積是多少平方公分？' : '一個周長 ' + P + ' 公分的長方形，長比寬多 ' + d + ' 公分。它的面積是多少平方公分？',
        [l * w], '平方公分',
        (sumOnly ? '' : '長 ＋ 寬 ＝ 周長的一半 ＝ ' + P + ' ÷ 2 ＝ ' + (l + w) + '。') + '長 ＝ (' + (l + w) + ' ＋ ' + d + ') ÷ 2 ＝ ' + l + '，寬 ＝ ' + l + ' － ' + d + ' ＝ ' + w + '。面積 ' + l + ' × ' + w + ' ＝ ' + (l * w) + ' 平方公分。');
    }
    if (v === 2) {
      const l = rng.int(6, 40), w = rng.int(2, l - 2);
      if ((l + w) % 2) retry();
      const s = (l + w) / 2;
      const askArea = rng.chance(0.5);
      return fill('用一條繩子圍成長 ' + l + ' 公尺、寬 ' + w + ' 公尺的長方形花圃。用同一條繩子改圍成正方形，正方形的' + (askArea ? '面積是幾平方公尺？' : '邊長是幾公尺？'),
        [askArea ? s * s : s], askArea ? '平方公尺' : '公尺',
        '繩子長 ＝ 長方形周長 ＝ (' + l + ' ＋ ' + w + ') × 2 ＝ ' + (2 * (l + w)) + '，正方形邊長 ＝ ' + (2 * (l + w)) + ' ÷ 4 ＝ ' + s + ' 公尺' + (askArea ? '，面積 ' + s + ' × ' + s + ' ＝ ' + (s * s) + ' 平方公尺' : '') + '。');
    }
    if (v === 3) {
      const small = rng.int(20, 300), c = rng.int(3, 40), big = small + 2 * c, T = big + small;
      return fill('探險隊分成先鋒小隊和搜救小隊，兩隊共 ' + T + ' 人。從先鋒小隊調 ' + c + ' 人去搜救小隊後，兩隊人數一樣多。先鋒小隊原來有幾人？',
        [big], '人',
        '調完以後兩隊各 ' + T + ' ÷ 2 ＝ ' + (T / 2) + ' 人。先鋒小隊調走了 ' + c + ' 人才剩 ' + (T / 2) + '，原來 ＝ ' + (T / 2) + ' ＋ ' + c + ' ＝ ' + big + ' 人。');
    }
    const small = rng.int(10, 120), d = rng.int(2, 60), big = small + d, S = big + small;
    return pick('大小兩數的和是 ' + S + '，差是 ' + d + '，小數是多少？',
      choice(rng, String(small), [String(big), String(S - d), String((S + d) / 2 + d), String(small + 1)]),
      '小數 ＝ (和 － 差) ÷ 2 ＝ (' + S + ' － ' + d + ') ÷ 2 ＝ ' + small + '。只算 ' + S + ' － ' + d + ' ＝ ' + (S - d) + ' 是忘了 ÷ 2。');
  },

  /** 植樹問題：直線（頭尾都種、都不種、種一端）、兩側、圓形、相鄰兩站之間放幾盆 */
  'g6-gap-line'(rng) {
    const v = rng.int(0, 4);
    const g = rng.pick([2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 40, 50]);
    const seg = rng.int(4, 40);
    const L = g * seg;
    const [thing, u] = rng.pick([['盆栽', '盆'], ['樹', '棵'], ['路燈', '盞'], ['旗子', '面'], ['指引牌', '個']]);
    if (v <= 2 || v === 3) {
      const mode = v === 3 ? rng.int(0, 2) : v;
      const sides = v === 3 ? 2 : 1;
      const word = ['頭尾兩端都要放', '頭尾兩端都不放', '起點不放、終點要放'][mode];
      const per = [seg + 1, seg - 1, seg][mode];
      const ans = per * sides;
      return fill('在一條長 ' + L + ' 公尺的直線步道' + (sides === 2 ? '「兩側」' : '一側') + '，每隔 ' + g + ' 公尺放一' + u + thing + '，' + word + '。一共要幾' + u + '？',
        [ans], u,
        '先算有幾段：' + L + ' ÷ ' + g + ' ＝ ' + seg + ' 段。' + ['頭尾都放：棵數 ＝ 段數 ＋ 1 ＝ ' + (seg + 1), '頭尾都不放：棵數 ＝ 段數 － 1 ＝ ' + (seg - 1), '只放一端：棵數 ＝ 段數 ＝ ' + seg][mode] + '。' + (sides === 2 ? '兩側要再 × 2 ＝ ' + ans + '。' : '') + '畫小圖數一數最不會錯！');
    }
    const ring = rng.chance(0.5);
    if (ring) {
      return fill('在周長 ' + L + ' 公尺的圓形花圃周圍，每隔 ' + g + ' 公尺種一棵櫻花樹，一共種幾棵？',
        [seg], '棵',
        '圍成一圈時，頭和尾是同一棵，所以棵數 ＝ 段數 ＝ ' + L + ' ÷ ' + g + ' ＝ ' + seg + ' 棵（不用 ＋ 1）。');
    }
    const k = rng.int(2, 5);
    return fill('一條環形軌道全長 ' + L + ' 公尺，每隔 ' + g + ' 公尺設一個停靠站。在相鄰的兩個停靠站之間，各放 ' + k + ' 盆植物（停靠站不放）。一共要放幾盆植物？',
      [seg * k], '盆',
      '環形軌道：停靠站之間的空隙數 ＝ 段數 ＝ ' + L + ' ÷ ' + g + ' ＝ ' + seg + '。每段放 ' + k + ' 盆：' + seg + ' × ' + k + ' ＝ ' + (seg * k) + ' 盆。');
  },

  /** 鋸木頭、敲鐘、爬樓梯：都是「間隔數 ＝ 個數 － 1」 */
  'g6-gap-cut'(rng) {
    const v = rng.int(0, 4);
    if (v === 0) {
      const n = rng.int(3, 12), t = rng.int(2, 9);
      return fill('木匠把一根木頭鋸成 ' + n + ' 段，每鋸斷一次要 ' + t + ' 分鐘，全部鋸完要幾分鐘？',
        [(n - 1) * t], '分鐘',
        '鋸成 ' + n + ' 段只要鋸 ' + n + ' － 1 ＝ ' + (n - 1) + ' 次：' + (n - 1) + ' × ' + t + ' ＝ ' + ((n - 1) * t) + ' 分鐘。');
    }
    if (v === 1) {
      const n = rng.int(3, 8), each = rng.int(2, 8), m = rng.int(n + 1, 15);
      const T = (n - 1) * each;
      return fill('師傅把一根木頭鋸成 ' + n + ' 段要 ' + T + ' 分鐘。用同樣的速度，鋸成 ' + m + ' 段要幾分鐘？',
        [(m - 1) * each], '分鐘',
        n + ' 段鋸 ' + (n - 1) + ' 次，每次 ' + T + ' ÷ ' + (n - 1) + ' ＝ ' + each + ' 分鐘；' + m + ' 段鋸 ' + (m - 1) + ' 次：' + (m - 1) + ' × ' + each + ' ＝ ' + ((m - 1) * each) + ' 分鐘。不是 ' + T + ' ÷ ' + n + ' × ' + m + '！');
    }
    if (v === 2) {
      const n = rng.int(3, 6), each = rng.int(1, 4), m = rng.int(n + 1, 12);
      return fill('寺廟的鐘敲 ' + n + ' 下要 ' + ((n - 1) * each) + ' 秒。用同樣的速度敲 ' + m + ' 下要幾秒？',
        [(m - 1) * each], '秒',
        '敲 ' + n + ' 下中間只有 ' + (n - 1) + ' 個空檔，每個空檔 ' + each + ' 秒；敲 ' + m + ' 下有 ' + (m - 1) + ' 個空檔：' + (m - 1) + ' × ' + each + ' ＝ ' + ((m - 1) * each) + ' 秒。');
    }
    if (v === 3) {
      const a = rng.int(2, 4), each = rng.int(6, 20), b = rng.int(a + 2, 9);
      return fill('弟弟從 1 樓爬樓梯到 ' + a + ' 樓花了 ' + ((a - 1) * each) + ' 秒。用同樣的速度，從 1 樓爬到 ' + b + ' 樓要幾秒？',
        [(b - 1) * each], '秒',
        '1 樓到 ' + a + ' 樓只爬了 ' + (a - 1) + ' 層，每層 ' + each + ' 秒；1 樓到 ' + b + ' 樓要爬 ' + (b - 1) + ' 層：' + (b - 1) + ' × ' + each + ' ＝ ' + ((b - 1) * each) + ' 秒。');
    }
    const a = rng.int(3, 5), step = rng.int(12, 25), b = rng.int(a + 2, 10);
    return fill('百貨公司 1 樓到 ' + a + ' 樓共有 ' + ((a - 1) * step) + ' 階樓梯，每層樓的階數都一樣。從 1 樓爬到 ' + b + ' 樓一共要爬幾階？',
      [(b - 1) * step], '階',
      '1 樓到 ' + a + ' 樓是 ' + (a - 1) + ' 層：每層 ' + ((a - 1) * step) + ' ÷ ' + (a - 1) + ' ＝ ' + step + ' 階；1 樓到 ' + b + ' 樓是 ' + (b - 1) + ' 層：' + (b - 1) + ' × ' + step + ' ＝ ' + ((b - 1) * step) + ' 階。');
  },

  /** 圖形和數的規律 */
  'g6-pattern'(rng, cfg) {
    const v = variant(rng, cfg, 8, [7, 8]);
    const n = rng.int(5, 20);
    const lin = (name, a, d, unitWord, how) => {
      const s = [1, 2, 3].map((k) => a + d * (k - 1));
      const ans = a + d * (n - 1);
      return fill(name.replace('{s}', s.join('、')).replace('{n}', n), [ans], unitWord,
        '每多 1 個就多 ' + d + '。第 ' + n + ' 個 ＝ ' + a + ' ＋ ' + d + ' × (' + n + ' － 1) ＝ ' + ans + '。' + how);
    };
    if (v === 0) return lin('用火柴棒排相連的正方形：排 1、2、3 個分別用 {s} 根。排 {n} 個相連的正方形要幾根火柴？', 4, 3, '根', '也可以想成：先放 1 根，每個正方形再加 3 根 → 3 × ' + n + ' ＋ 1。');
    if (v === 1) return lin('用吸管排相連的正六邊形：排 1、2、3 個分別用 {s} 根。排 {n} 個相連的正六邊形要幾根吸管？', 6, 5, '根', '先放 1 根，每個六邊形再加 5 根 → 5 × ' + n + ' ＋ 1。');
    if (v === 2) return lin('把正方形桌子併成一長條：1 張坐 4 人、2 張坐 6 人、3 張坐 8 人……併 {n} 張可以坐幾人？'.replace('{s}', ''), 4, 2, '人', '兩頭各 1 人，每張桌子的上下各 1 人 → 2 × ' + n + ' ＋ 2。');
    if (v === 3) {
      const k = rng.int(5, 25);
      return fill('用棋子排正方形的邊框：每邊排 3 顆要 8 顆，每邊排 4 顆要 12 顆。每邊排 ' + k + ' 顆，一共要幾顆棋子？', [4 * k - 4], '顆',
        '4 邊 × ' + k + ' ＝ ' + (4 * k) + '，但 4 個角各被算了 2 次，要減 4：' + (4 * k) + ' － 4 ＝ ' + (4 * k - 4) + ' 顆。');
    }
    if (v === 4) {
      const m = rng.int(5, 9);
      return fill('用積木排金字塔，由上往下：第 1 層 1 個、第 2 層 3 個、第 3 層 6 個、第 4 層 10 個……第 ' + m + ' 層要排幾個？', [m * (m + 1) / 2], '個',
        '每一層比上一層多的數是 2、3、4……：10 ＋ 5 ＝ 15、15 ＋ 6 ＝ 21……第 ' + m + ' 層 ＝ 1 ＋ 2 ＋ … ＋ ' + m + ' ＝ ' + (m * (m + 1) / 2) + ' 個。');
    }
    if (v === 5) {
      const a = rng.pick([2, 3, 5]), m = rng.int(5, 8);
      return fill('一種植物會倍增：第 1 天 ' + a + ' 株、第 2 天 ' + (a * 2) + ' 株、第 3 天 ' + (a * 4) + ' 株、第 4 天 ' + (a * 8) + ' 株……第 ' + m + ' 天有幾株？', [a * 2 ** (m - 1)], '株',
        '每天都是前一天的 2 倍，不是每天多 ' + a + '：' + [...Array(m)].map((_, i) => a * 2 ** i).join('、') + '，第 ' + m + ' 天 ' + (a * 2 ** (m - 1)) + ' 株。');
    }
    if (v === 6) {
      const a = rng.int(10, 30), d = rng.int(1, 4), m = rng.int(8, 25);
      return fill('音樂廳的座位，第 1 排有 ' + a + ' 個，之後每一排都比前一排多 ' + d + ' 個。第 ' + m + ' 排有幾個座位？', [a + d * (m - 1)], '個',
        '第 ' + m + ' 排比第 1 排多了 ' + (m - 1) + ' 次：' + a + ' ＋ ' + d + ' × ' + (m - 1) + ' ＝ ' + (a + d * (m - 1)) + ' 個。不是 × ' + m + '！');
    }
    if (v === 8) {
      // 2026-12-31 姐姐作業：33 ÷ 5 ＝ 6…3，直接寫第 3 組，沒有回去看表（3 號其實在第 4 組）
      const g = rng.pick([4, 5]);
      const first = rng.shuffle([...Array(g)].map((_, k) => k + 1));
      const n2 = rng.int(g * 4 + 1, g * 9);
      const r = n2 % g;
      const at = first.indexOf(r || g) + 1;
      if (at === (r || g)) retry();
      const rows = first.map((x, k) => '第 ' + (k + 1) + ' 組：' + x + '、' + (x + g) + '……').join('\n');
      const others = [...Array(g)].map((_, k) => k + 1).filter((x) => x !== (r || g));
      return pick('營隊照編號的規律分成 ' + g + ' 組：\n' + rows + '\n編號 ' + n2 + ' 號在第幾組？',
        choice(rng, '第 ' + at + ' 組', ['第 ' + (r || g) + ' 組', ...rng.shuffle(others).map((x) => '第 ' + x + ' 組')]),
        n2 + ' ÷ ' + g + ' ＝ ' + Math.floor(n2 / g) + (r ? ' … ' + r + '，餘數是 ' + r + '，表示和 ' + r + ' 號同一組' : '，剛好除完，表示和 ' + g + ' 號同一組') + '。' + '餘數不是組別！要回去看 ' + (r || g) + ' 號在哪裡：在第 ' + at + ' 組。');
    }
    const kind = rng.int(0, 2);
    const m = rng.int(5, 7);
    let seq, how;
    if (kind === 0) {
      const st = rng.int(1, 5);
      seq = [...Array(m)].map((_, i) => (st + i) ** 2);
      how = '這些數是 ' + st + '×' + st + '、' + (st + 1) + '×' + (st + 1) + '……，一個一個往上乘。';
    } else if (kind === 1) {
      const a = rng.int(1, 30), d = rng.int(2, 12);
      seq = [...Array(m)].map((_, i) => a + d * i);
      how = '每次都多 ' + d + '。';
    } else {
      const a = rng.int(1, 6), r = rng.pick([2, 3]);
      seq = [...Array(m)].map((_, i) => a * r ** i);
      how = '每次都是前一個的 ' + r + ' 倍。';
    }
    const hole = rng.int(2, m - 2);
    const ansN = seq[hole], prevStep = seq[hole - 1] - seq[hole - 2];
    const show = seq.map((x, i) => (i === hole ? 'A' : x)).join('、');
    return pick('觀察數列的規律：' + show + '。A 應該是多少？',
      choice(rng, String(ansN), [String(seq[hole - 1] + prevStep), String(ansN + 1), String(ansN - 1), String(ansN + prevStep)]),
      how + 'A 是第 ' + (hole + 1) + ' 個：' + ansN + '。驗算：A 後面那個數 ' + seq[hole + 1] + ' 也要合規律。');
  },

  /** 排列組合：搭配、排除一種、正副班長、選兩個（握手、循環賽）、可重複密碼、排一列、硬幣、排隊 */
  'g6-count'(rng, cfg) {
    const v = variant(rng, cfg, 8, [0]);
    if (v === 0) {
      const a = rng.int(2, 6), b = rng.int(2, 6);
      const [x, y, xs] = rng.pick([['蛋餅', '飲料', '份蛋餅配一杯飲料'], ['茶底', '配料', '種茶底和 1 種配料'], ['漢堡', '飲料', '個漢堡配一杯飲料'], ['帽子', '襪子', '頂帽子和 1 雙襪子']]);
      return pick('有 ' + a + ' 種' + x + '和 ' + b + ' 種' + y + '，選 1 ' + xs + '，共有幾種不同的搭配？',
        choice(rng, (a * b) + ' 種', [(a + b) + ' 種', (a * b * 2) + ' 種', (a * b - 1) + ' 種']),
        '每一種' + x + '都可以配 ' + b + ' 種' + y + '：' + a + ' × ' + b + ' ＝ ' + (a * b) + ' 種。用乘法，不是加法。');
    }
    if (v === 1) {
      const a = rng.int(3, 5), b = rng.int(3, 5);
      return fill('抽屜裡有 ' + a + ' 雙不同顏色的襪子（有一雙紅襪）和 ' + b + ' 頂不同的帽子（有一頂紅帽）。出門戴 1 頂帽子、穿 1 雙襪子，但小明不想要「紅襪配紅帽」，他有幾種搭配？',
        [a * b - 1], '種',
        '全部 ' + a + ' × ' + b + ' ＝ ' + (a * b) + ' 種，拿掉紅襪配紅帽這 1 種：' + (a * b) + ' － 1 ＝ ' + (a * b - 1) + ' 種。');
    }
    if (v === 2) {
      const n = rng.int(3, 8);
      return fill('從 ' + n + ' 位同學中選出正班長和副班長各一名，共有幾種選法？',
        [n * (n - 1)], '種',
        '正班長有 ' + n + ' 種選法，選完後副班長剩 ' + (n - 1) + ' 種：' + n + ' × ' + (n - 1) + ' ＝ ' + (n * (n - 1)) + ' 種。正、副不一樣，A正B副和B正A副是不同的選法。');
    }
    if (v === 3) {
      const n = rng.int(3, 10);
      const ctx = rng.pick([
        [n + ' 個好朋友見面，每兩個人都互相握手一次，一共握了幾次手？', '次'],
        ['有 ' + n + ' 支球隊進行單循環賽（每兩隊只打一場），一共要打幾場比賽？', '場'],
        ['從 ' + n + ' 位同學中選出兩名值日生（不分職位），共有幾種選法？', '種'],
        ['準備了 ' + n + ' 種顏色的煙火，每次同時發射 2 種不同顏色，共有幾種顏色組合？', '種'],
      ]);
      return fill(ctx[0], [n * (n - 1) / 2], ctx[1],
        '先算 ' + n + ' × ' + (n - 1) + ' ＝ ' + (n * (n - 1)) + '，可是甲和乙、乙和甲是同一組，被算了 2 次，所以 ÷ 2 ＝ ' + (n * (n - 1) / 2) + '。也可以一個一個數：' + [...Array(n - 1)].map((_, i) => n - 1 - i).join(' ＋ ') + '。');
    }
    if (v === 4) {
      const [k, m, digits] = rng.pick([[3, 2, 'A、B、C 三個字母'], [4, 3, '2、4、6、8 四個數字'], [3, 3, '1、2、3 三個數字'], [5, 2, '1～5 五個數字'], [2, 4, '0、1 兩個數字']]);
      return fill('保險箱的密碼是 ' + m + ' 位，每一位都可以用' + digits + '，而且可以重複（例如 ' + (k === 3 && m === 2 ? 'AA' : '同一個用兩次') + '）。一共有幾種不同的密碼？',
        [k ** m], '種',
        '每一位都有 ' + k + ' 種選法，' + m + ' 位就是 ' + Array(m).fill(k).join(' × ') + ' ＝ ' + (k ** m) + ' 種。可以重複，所以每一位都是 ' + k + ' 種。');
    }
    if (v === 5) {
      const n = rng.int(3, 4);
      return fill((n === 3 ? '甲、乙、丙 3 人' : '甲、乙、丙、丁 4 人') + '排成一列拍照，共有幾種不同的排法？',
        [n === 3 ? 6 : 24], '種',
        '第一個位置 ' + n + ' 種，第二個 ' + (n - 1) + ' 種……：' + [...Array(n)].map((_, i) => n - i).join(' × ') + ' ＝ ' + (n === 3 ? 6 : 24) + ' 種。');
    }
    if (v === 6) {
      const c = rng.int(2, 3);
      return fill('口袋裡有 ' + (c === 2 ? '10 元和 50 元硬幣各一枚' : '1 元、5 元、10 元硬幣各一枚') + '，同時投擲，可能出現的正反面組合共有幾種？',
        [2 ** c], '種',
        '每一枚都有正、反 2 種：' + Array(c).fill(2).join(' × ') + ' ＝ ' + (2 ** c) + ' 種。');
    }
    if (v === 7) {
      const f = rng.int(3, 20), b = rng.int(3, 20);
      return fill('走廊上排成一列，從前面數過來小明排第 ' + f + ' 個，從後面數過來他排第 ' + b + ' 個，這一排共有幾人？',
        [f + b - 1], '人',
        f + ' ＋ ' + b + ' ＝ ' + (f + b) + '，小明被算了 2 次，要減 1：' + (f + b - 1) + ' 人。');
    }
    const a = rng.int(2, 4), b = rng.int(3, 5);
    const pairs = b * (b - 1) / 2;
    return fill('午餐有 ' + a + ' 種主食和 ' + b + ' 種配菜。每人要選 1 種主食搭配 2 種「不同」的配菜，一共有幾種午餐搭配？',
      [a * pairs], '種',
      '2 種不同配菜的選法：' + b + ' × ' + (b - 1) + ' ÷ 2 ＝ ' + pairs + ' 種（不分先後）。再配主食：' + a + ' × ' + pairs + ' ＝ ' + (a * pairs) + ' 種。');
  },
};

/** 第 6～8 單元全部題型 */
export const MATH_G6_FINAL_TYPES = { ...sectorUnit, ...scaleUnit, ...solveUnit };
