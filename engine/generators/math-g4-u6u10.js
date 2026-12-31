// engine/generators/math-g4-u6u10.js
// 四上數學第 6～10 單元（期末考範圍）的題型：除法、三角形與全等、兩步驟問題與併式、二位小數、統計圖表。
// 依妹妹第 14 回作業的錯法和自修題型設計（整理在專案文件「妹妹_四上數學_U6U10整理」）。
// 由 math-g4.js 併進 MATH_G4_TYPES，代號都用 g4- 開頭。回傳格式和 engine/generate.js 相同。
// 四上的併式規定：先算的那一步一定要加括號（「先乘除後加減」是以後才學）。
import { retry } from './math.js';
import { triangleSvg, twoTriSvg, ptsFromAngles, ptsFromSides, barChartSvg, lineChartSvg } from './g4-svg.js';

function choice(rng, right, wrongs, { keepOrder = false } = {}) {
  const seen = new Set([right]);
  const ws = [];
  for (const w of wrongs) if (w != null && !seen.has(w)) { seen.add(w); ws.push(w); }
  if (!ws.length) retry();
  const opts = [{ text: right, correct: true }, ...ws.slice(0, 3).map((t) => ({ text: t, correct: false }))];
  return keepOrder ? opts : rng.shuffle(opts);
}
/** keepOrder 用：固定的選項表，標出正確的那一個 */
const fixed = (list, right) => {
  if (!list.includes(right)) retry();
  return list.map((t) => ({ text: t, correct: t === right }));
};
const fill = (text, answers, unit, tip, extra = {}) => ({ type: '填答', text, answers, unit: unit || '', tip, ...extra });
const pick = (text, options, tip, extra = {}) => ({ type: '選擇', text, options, tip, ...extra });

const SIGN_OPTS = ['大於（＞）', '小於（＜）', '等於（＝）'];
const signText = (d) => (d > 0 ? '大於（＞）' : d < 0 ? '小於（＜）' : '等於（＝）');
const signMark = (d) => (d > 0 ? '＞' : d < 0 ? '＜' : '＝');

// ---------- 算式 ----------
const OPS = {
  '＋': (a, b) => a + b,
  '－': (a, b) => a - b,
  '×': (a, b) => a * b,
  '÷': (a, b) => (b !== 0 && a % b === 0 ? a / b : NaN),
};
const ex = (a, op, b) => a + ' ' + op + ' ' + b;
const par = (a, op, b) => '(' + ex(a, op, b) + ')';
const ok = (v) => Number.isInteger(v) && v > 0;
/** 算式求值（數字、＋－×÷、括號；×÷ 先算）：用來挑掉「其實也對」的錯選項 */
function evalExpr(src) {
  const toks = String(src).replace(/\s+/g, '').match(/\d+|[＋－×÷()]/g) || [];
  let i = 0;
  const atom = () => { const t = toks[i++]; if (t === '(') { const v = sum(); i++; return v; } return Number(t); };
  const prod = () => { let v = atom(); while (toks[i] === '×' || toks[i] === '÷') { const op = toks[i++]; const b = atom(); v = op === '×' ? v * b : v / b; } return v; };
  const sum = () => { let v = prod(); while (toks[i] === '＋' || toks[i] === '－') { const op = toks[i++]; const b = prod(); v = op === '＋' ? v + b : v - b; } return v; };
  return sum();
}
/** 有括號、算出來又和正確答案一樣的錯選項要拿掉（沒加括號的是「格式不對」，留著） */
const notAlsoRight = (wrongs, v) => wrongs.filter((w) => !w.includes('(') || Math.abs(evalExpr(w) - v) > 1e-9);

// ---------- 小數（用「幾個 0.01」的整數來算，不會有浮點誤差） ----------
/** 245 → 2.45、250 → 2.5、300 → 3 */
export function dec(h) {
  const i = Math.floor(h / 100), r = h % 100;
  if (r === 0) return String(i);
  return r % 10 === 0 ? i + '.' + (r / 10) : i + '.' + String(r).padStart(2, '0');
}
/** 一定寫到百分位：250 → 2.50 */
const dec2 = (h) => Math.floor(h / 100) + '.' + String(h % 100).padStart(2, '0');
/** 一定寫到十分位（h 要是 10 的倍數） */
const dec1 = (h) => Math.floor(h / 100) + '.' + ((h % 100) / 10);
const ZH = '零一二三四五六七八九';
function intZh(n) {
  if (n < 10) return ZH[n];
  const t = Math.floor(n / 10), o = n % 10;
  return (t === 1 ? '十' : ZH[t] + '十') + (o ? ZH[o] : '');
}
/** 小數的讀法：小數點右邊只讀數字（8.11 讀八點一一） */
export function readDec(str) {
  const [a, b] = String(str).split('.');
  return intZh(Number(a)) + (b ? '點' + [...b].map((d) => ZH[Number(d)]).join('') : '');
}

// =====================================================================
// 第六單元 除法
// =====================================================================
const divUnit = {
  /** 直式除法：÷一位、÷二位（商中間有 0、試商要修正）、÷三位，問商或餘數 */
  'g4-div-long'(rng) {
    const v = rng.int(0, 3);
    let d, q, r, hint;
    if (v === 0) {
      d = rng.int(3, 9); q = rng.int(112, 3299); r = rng.int(0, d - 1);
    } else if (v === 1) {
      d = rng.chance(0.3) ? rng.pick([30, 40, 50, 60, 70]) : rng.int(21, 89);
      q = rng.int(1, 9) * 100 + rng.int(1, 9); r = rng.int(0, d - 1);
    } else if (v === 2) {
      d = rng.int(2, 8) * 10 + rng.int(5, 9); q = rng.int(3, 9); r = rng.int(0, d - 1);
    } else {
      d = rng.int(121, 899); if (d % 100 === 0) retry();
      q = rng.int(2, 29); r = rng.int(0, d - 1);
    }
    const n = d * q + r;
    if (n > 9999 || (v !== 2 && n < 1000) || n < 100) retry();
    if (v === 0) {
      hint = Number(String(n)[0]) < d ? '千位的 ' + String(n)[0] + ' 不夠分 ' + d + '，就看前兩位，商從百位開始寫。' : '從千位開始，一位一位往下分。';
    } else if (v === 1) {
      hint = '十位不夠商 1 的時候，商的十位要寫 0 占位，不然商會少一位。';
    } else if (v === 2) {
      const est = Math.ceil(d / 10) * 10;
      const g = Math.floor(n / est);
      if (g === q && rng.chance(0.6)) retry();
      hint = '把 ' + d + ' 看成 ' + est + ' 來估商' + (g < q
        ? '：先估 ' + g + '，' + d + ' × ' + g + ' ＝ ' + (d * g) + '，餘數 ' + (n - d * g) + ' 比 ' + d + ' 還大，表示商太小，要改大一點。'
        : '，估 ' + g + ' 剛好。');
    } else {
      const est = Math.round(d / 100) * 100;
      hint = '把 ' + d + ' 看成 ' + est + ' 來估商，乘回去比一比，太大就改小、餘數比除數大就改大。';
    }
    const askRem = r > 0 && rng.chance(0.4);
    return fill(
      '用直式算算看：' + n + ' ÷ ' + d + '，' + (askRem ? '餘數是多少？' : '商是多少？'),
      [String(askRem ? r : q)],
      '',
      hint + n + ' ÷ ' + d + ' ＝ ' + q + (r ? ' … ' + r : '') + '。驗算：' + d + ' × ' + q + (r ? ' ＋ ' + r : '') + ' ＝ ' + n + '。'
    );
  },

  /** 除法應用題：裝滿幾盒還剩幾個、至少幾輛（多 1）、最多買幾個、先換單位、幾倍求一倍、平均分 */
  'g4-div-word'(rng) {
    const v = rng.int(0, 5);
    if (v === 0) {
      const per = rng.pick([6, 7, 8, 9, 12, 15, 24]);
      const n = rng.int(1200, 9800);
      const q = Math.floor(n / per), r = n % per;
      if (!r) retry();
      const [name, u, box] = rng.pick([['草莓', '顆', '盒'], ['雞蛋', '顆', '盒'], ['餅乾', '片', '包'], ['彈珠', '顆', '袋']]);
      const askR = rng.chance(0.5);
      return fill(
        '有 ' + n + ' ' + u + name + '，每 ' + per + ' ' + u + '裝成一' + box + '，' + (askR ? '裝完後還剩幾' + u + '？' : '最多可以裝滿幾' + box + '？'),
        [String(askR ? r : q)], askR ? u : box,
        n + ' ÷ ' + per + ' ＝ ' + q + ' … ' + r + '，可以裝滿 ' + q + ' ' + box + '，還剩 ' + r + ' ' + u + '（剩下的不夠裝一' + box + '）。'
      );
    }
    if (v === 1) {
      const seat = rng.pick([36, 38, 40, 42, 45, 48]);
      const n = rng.int(800, 1990);
      const q = Math.floor(n / seat), r = n % seat;
      if (!r) retry();
      return fill(
        '學校有 ' + n + ' 人要去校外教學，每輛遊覽車最多坐 ' + seat + ' 人，至少要租幾輛遊覽車？',
        [String(q + 1)], '輛',
        n + ' ÷ ' + seat + ' ＝ ' + q + ' … ' + r + '。坐滿 ' + q + ' 輛以後還剩 ' + r + ' 人，這些人也要坐車，所以要再多 1 輛：' + q + ' ＋ 1 ＝ ' + (q + 1) + ' 輛。'
      );
    }
    if (v === 2) {
      const money = rng.pick([500, 800, 1000, 1500, 2000]);
      const price = rng.int(23, 89);
      const q = Math.floor(money / price), r = money % price;
      if (!r || q < 6) retry();
      const [u, name] = rng.pick([['枝', '原子筆'], ['本', '筆記本'], ['個', '髮夾'], ['盒', '黏土']]);
      return fill(
        '帶 ' + money + ' 元去買每' + u + ' ' + price + ' 元的' + name + '，最多可以買幾' + u + '？',
        [String(q)], u,
        money + ' ÷ ' + price + ' ＝ ' + q + ' … ' + r + '。買 ' + q + ' ' + u + '後剩 ' + r + ' 元，不夠再買 1 ' + u + '，所以最多買 ' + q + ' ' + u + '（這一題不用加 1）。'
      );
    }
    if (v === 3) {
      const m = rng.int(3, 12);
      const per = rng.int(18, 45);
      const q = Math.floor((m * 100) / per), r = (m * 100) % per;
      return fill(
        '一條 ' + m + ' 公尺長的彩帶，每 ' + per + ' 公分可以打一個蝴蝶結，最多可以打幾個蝴蝶結？',
        [String(q)], '個',
        '單位不一樣要先換：' + m + ' 公尺 ＝ ' + (m * 100) + ' 公分。' + (m * 100) + ' ÷ ' + per + ' ＝ ' + q + (r ? ' … ' + r : '') + '，最多打 ' + q + ' 個。'
      );
    }
    if (v === 4) {
      const k = rng.int(12, 28), x = rng.int(25, 89);
      const [who, what] = rng.pick([['哥哥', '存了'], ['爸爸', '買書花了'], ['姐姐', '收集了']]);
      const u = what === '收集了' ? '張貼紙' : '元';
      return fill(
        who + what + ' ' + (k * x) + ' ' + u + '，是弟弟的 ' + k + ' 倍，弟弟' + what + '多少' + (u === '元' ? '元' : '張') + '？',
        [String(x)], u === '元' ? '元' : '張',
        (k * x) + ' 是 ' + k + ' 倍，要求 1 倍就用除法：' + (k * x) + ' ÷ ' + k + ' ＝ ' + x + '。'
      );
    }
    const books = rng.int(5000, 9900), p = rng.int(150, 480);
    const q = Math.floor(books / p), r = books % p;
    if (!r) retry();
    const askR = rng.chance(0.5);
    return fill(
      '圖書館把 ' + books + ' 本新書平分給 ' + p + ' 個班級，' + (askR ? '分完後還剩幾本？' : '每班最多可以分到幾本？'),
      [String(askR ? r : q)], '本',
      books + ' ÷ ' + p + ' ＝ ' + q + ' … ' + r + '，每班分到 ' + q + ' 本，還剩 ' + r + ' 本。'
    );
  },

  /** 商的大小：比大小（被除數一樣、除數一樣、消 0）、哪一個算式的商不一樣 */
  'g4-div-compare'(rng) {
    const v = rng.pick([0, 1, 2, 3, 4, 4]);
    if (v === 4) {
      // 2026-12-31 妹妹考卷：7200 ÷ 60 和 72 ÷ 6（一個消 2 個 0、一個消 1 個 0）以為商一樣
      const y = rng.int(2, 9), k = rng.int(11, 24);
      if (y * k > 99 || (y * k) % 10 === 0) retry();
      const same = rng.chance(0.4);
      const X = y * k * 100, Y = same ? y * 100 : y * 10;
      const left = ex(X, '÷', Y), rightE = ex(y * k, '÷', y);
      const right = signText(X / Y - k);
      return pick(
        '比大小：' + left + ' ○ ' + rightE + '，○ 裡要填什麼？',
        fixed(SIGN_OPTS, right),
        '先數一數消掉幾個 0：被除數消掉 2 個，除數消掉 ' + (same ? 2 : 1) + ' 個，' + (same ? '一樣多，商不變。' : '不一樣多，商就不一樣！') + left + ' ＝ ' + (X / Y) + '，' + rightE + ' ＝ ' + k + '，所以填' + right + '。'
      );
    }
    const cmpFrac = (a, b, c, d) => Math.sign(a * d - c * b); // a/b 和 c/d 比
    if (v === 0) {
      const d = rng.int(12, 90), qa = rng.int(20, 150), qb = qa + rng.pick([-3, -2, -1, 1, 2, 3]);
      const A = d * qa, B = d * qb;
      if (B > 9999 || A > 9999) retry();
      const right = signText(A - B);
      return pick(
        '比大小：' + A + ' ÷ ' + d + ' ○ ' + B + ' ÷ ' + d + '，○ 裡要填什麼？',
        fixed(SIGN_OPTS, right),
        '除數一樣，被除數比較大的，商就比較大。' + A + ' ÷ ' + d + ' ＝ ' + qa + '，' + B + ' ÷ ' + d + ' ＝ ' + qb + '，所以填' + right + '。'
      );
    }
    if (v === 1) {
      const n = rng.int(300, 9999), d1 = rng.int(12, 60), d2 = d1 + rng.pick([2, 4, 5, 8, 10, -2, -4, -5]);
      if (d2 < 11 || Math.floor(n / d1) === Math.floor(n / d2)) retry();
      const right = signText(cmpFrac(n, d1, n, d2));
      return pick(
        '比大小：' + n + ' ÷ ' + d1 + ' ○ ' + n + ' ÷ ' + d2 + '，○ 裡要填什麼？（不用算出來，想想看）',
        fixed(SIGN_OPTS, right),
        '被除數一樣，除數比較小的，商反而比較大（一樣多的東西分給比較少人，每人分得多）。' + Math.min(d1, d2) + ' 比 ' + Math.max(d1, d2) + ' 小，所以填' + right + '。'
      );
    }
    if (v === 2) {
      const y = rng.int(2, 9), k = rng.int(3, 24);
      const X = y * k * 100, Y = y * 100;
      if (X > 9900) retry();
      const forms = [
        { e: ex(X / 10, '÷', Y / 10), a: X / 10, b: Y / 10, why: '被除數和除數同時消掉 1 個 0，商不變' },
        { e: ex(X, '÷', Y / 10), a: X, b: Y / 10, why: '只有除數消掉 1 個 0（除數變小），商會變大' },
        { e: ex(X / 10, '÷', Y), a: X / 10, b: Y, why: '只有被除數消掉 1 個 0（被除數變小），商會變小' },
      ];
      const f = rng.pick(forms);
      const swap = rng.chance(0.5);
      const d = swap ? cmpFrac(f.a, f.b, X, Y) : cmpFrac(X, Y, f.a, f.b);
      const left = swap ? f.e : ex(X, '÷', Y), rightE = swap ? ex(X, '÷', Y) : f.e;
      const right = signText(d);
      return pick(
        '比大小：' + left + ' ○ ' + rightE + '，○ 裡要填什麼？',
        fixed(SIGN_OPTS, right),
        f.why + '。' + ex(X, '÷', Y) + ' 的商是 ' + k + '，所以填' + right + '。'
      );
    }
    const y = rng.int(2, 9), k = rng.int(3, 24);
    const X = y * k * 100, Y = y * 100;
    if (X > 9900) retry();
    const same = [ex(X / 10, '÷', Y / 10), ex(X / 100, '÷', Y / 100)];
    const diff = rng.pick([ex(X, '÷', Y / 10), ex(X / 10, '÷', Y)]);
    return pick(
      '下面哪一個算式的商和「' + ex(X, '÷', Y) + '」不一樣？',
      choice(rng, diff, same),
      '被除數和除數要同時消掉一樣多個 0，商才不變。' + diff + ' 只消了其中一個的 0，商就不一樣了；' + same.join('、') + ' 的商都是 ' + k + '。'
    );
  },

  /** 除法的推理和比較：□ 裡填什麼、分裝賺最多、哪一家比較便宜、連除兩次 */
  'g4-div-best'(rng) {
    const v = rng.int(0, 3);
    if (v === 0) {
      const div = rng.int(41, 95), rest = rng.int(100, 999);
      const three = rng.chance(0.5);
      const need = div * 100;
      if (three) {
        let D = 1;
        while (D <= 9 && D * 1000 + rest < need) D++;
        if (D < 2 || D > 9) retry();
        return fill(
          '□' + rest + ' ÷ ' + div + ' 的商是三位數，□ 裡最小可以填多少？',
          [String(D)], '',
          '商是三位數，被除數至少要有 ' + div + ' 個 100，也就是大於或等於 ' + div + ' × 100 ＝ ' + need + '。' + (D - 1) + rest + ' 比 ' + need + ' 小（商只有兩位數），' + D + rest + ' 就夠了，所以最小填 ' + D + '。'
        );
      }
      let D = 9;
      while (D >= 1 && D * 1000 + rest >= need) D--;
      if (D < 1 || D > 8) retry();
      return fill(
        '□' + rest + ' ÷ ' + div + ' 的商是二位數，□ 裡最大可以填多少？',
        [String(D)], '',
        '商是二位數，被除數要比 ' + div + ' × 100 ＝ ' + need + ' 小。' + D + rest + ' 比 ' + need + ' 小，' + (D + 1) + rest + ' 就不比它小了（商會變三位數），所以最大填 ' + D + '。'
      );
    }
    if (v === 1) {
      const T = rng.int(24, 36) * 100;
      const cups = [
        { name: '小杯', n: rng.int(10, 14), p: rng.int(30, 40) },
        { name: '中杯', n: rng.int(20, 25), p: rng.int(62, 78) },
        { name: '大杯', n: rng.int(32, 38), p: rng.int(92, 108) },
      ].map((c) => ({ ...c, k: Math.floor(T / c.n), money: Math.floor(T / c.n) * c.p }));
      const best = [...cups].sort((a, b) => b.money - a.money);
      if (best[0].money === best[1].money) retry();
      return pick(
        '有 ' + T + ' 片餅乾要分裝來賣：小杯 ' + cups[0].n + ' 片賣 ' + cups[0].p + ' 元、中杯 ' + cups[1].n + ' 片賣 ' + cups[1].p + ' 元、大杯 ' + cups[2].n + ' 片賣 ' + cups[2].p + ' 元。如果全部只裝同一種杯子，裝滿的全部賣完，裝哪一種賺最多錢？',
        fixed(['小杯', '中杯', '大杯'], best[0].name),
        cups.map((c) => c.name + '：' + T + ' ÷ ' + c.n + ' ＝ ' + c.k + (T % c.n ? ' … ' + (T % c.n) : '') + '，裝 ' + c.k + ' 杯，' + c.k + ' × ' + c.p + ' ＝ ' + c.money + ' 元').join('；') + '。' + best[0].name + '賺最多。',
        { noRace: true }
      );
    }
    if (v === 2) {
      const ua = rng.int(18, 60), ub = ua + rng.pick([-4, -3, -2, -1, 1, 2, 3, 4]);
      const ca = rng.int(3, 12), cb = rng.int(3, 12);
      if (ca === cb) retry();
      const cheap = ua < ub ? '晴天超市' : '彩虹超市';
      return pick(
        '晴天超市 ' + ca + ' 瓶果汁賣 ' + (ua * ca) + ' 元，彩虹超市 ' + cb + ' 瓶一樣的果汁賣 ' + (ub * cb) + ' 元。哪一家一瓶比較便宜？',
        fixed(['晴天超市', '彩虹超市', '一樣便宜'], cheap),
        '先算一瓶多少錢：晴天 ' + (ua * ca) + ' ÷ ' + ca + ' ＝ ' + ua + ' 元，彩虹 ' + (ub * cb) + ' ÷ ' + cb + ' ＝ ' + ub + ' 元。' + cheap + '一瓶比較便宜（不能只看總價）。'
      );
    }
    const u = rng.int(12, 85), n = rng.pick([12, 15, 20, 24, 25]), b = rng.int(3, 9);
    const total = u * n * b;
    if (total > 9999) retry();
    return fill(
      '花店用 ' + total + ' 元買了 ' + b + ' 箱玫瑰花，每箱有 ' + n + ' 朵，平均一朵多少元？',
      [String(u)], '元',
      '先算一箱多少元：' + total + ' ÷ ' + b + ' ＝ ' + (u * n) + '，再算一朵：' + (u * n) + ' ÷ ' + n + ' ＝ ' + u + ' 元。（也可以先算一共幾朵：' + b + ' × ' + n + ' ＝ ' + (b * n) + '，' + total + ' ÷ ' + (b * n) + ' ＝ ' + u + '）'
    );
  },
};

// =====================================================================
// 第七單元 三角形與全等
// =====================================================================
const KIND3 = ['銳角三角形', '直角三角形', '鈍角三角形'];
const kindOf = (angs) => { const m = Math.max(...angs); return m === 90 ? '直角三角形' : m > 90 ? '鈍角三角形' : '銳角三角形'; };
const angleWord = (m) => (m === 90 ? '直角' : m > 90 ? '鈍角' : '銳角');

/** 三個角（加起來 180），kind：acute、right、obtuse；回傳的順序打亂 */
function triAngles(rng, kind) {
  let a, b, c;
  if (kind === 'acute') { a = rng.int(50, 80); b = rng.int(40, 80); c = 180 - a - b; if (c >= 90 || c < 30) retry(); }
  else if (kind === 'right') { a = 90; b = rng.int(25, 65); c = 90 - b; }
  else { a = rng.int(100, 140); b = rng.int(15, 180 - a - 15); c = 180 - a - b; if (c < 15) retry(); }
  return rng.shuffle([a, b, c]);
}

const TF = ['對（○）', '錯（×）'];
const TF_LIST = [
  ['一個三角形最多只有 1 個鈍角。', true, '如果有 2 個鈍角，兩個角加起來就超過 180 度，畫不出三角形。'],
  ['一個三角形可以有 2 個鈍角。', false, '一個三角形最多只有 1 個鈍角。'],
  ['一個三角形最多只有 1 個直角。', true, '2 個直角的兩條邊會平行，接不起來。'],
  ['一個三角形可以有 2 個直角。', false, '一個三角形最多只有 1 個直角。'],
  ['有一個直角、又有兩邊一樣長的三角形，叫做等腰直角三角形。', true, '有直角又是等腰，所以叫等腰直角三角形。'],
  ['有一個直角、又有兩邊一樣長的三角形，叫做正三角形。', false, '它叫等腰直角三角形；正三角形是三邊都一樣長，三個角都是 60 度。'],
  ['正三角形的三個角都是 60 度。', true, '正三角形三邊一樣長，三個角也一樣大，都是 60 度。'],
  ['正三角形的三個角都是 90 度。', false, '正三角形的三個角都是 60 度。'],
  ['等腰三角形的兩個底角一樣大。', true, '等腰三角形兩個底角一定一樣大。'],
  ['等腰三角形的頂角和底角一定一樣大。', false, '只有兩個底角一定一樣大；頂角不一定（三個角都一樣才是正三角形）。'],
  ['三個角都是銳角的三角形，是銳角三角形。', true, '三個角都是銳角才是銳角三角形。'],
  ['只要有一個角是銳角，就是銳角三角形。', false, '每個三角形都至少有 2 個銳角，要三個角都是銳角才是銳角三角形。'],
  ['看三角形最大的那個角，就知道它是銳角、直角還是鈍角三角形。', true, '最大的角是鈍角就是鈍角三角形，是直角就是直角三角形，是銳角就是銳角三角形。'],
  ['等腰直角三角形的兩個底角都是 45 度。', true, '兩個底角一樣大，合起來是 90 度，所以各是 45 度。'],
  ['正三角形的三條邊都一樣長。', true, '三邊一樣長的三角形叫正三角形。'],
  ['兩個全等的三角形，對應邊一樣長、對應角一樣大。', true, '全等就是能完全疊在一起，所以對應邊一樣長、對應角一樣大。'],
  ['一個三角形翻過來以後才能和另一個完全疊在一起，就不算全等。', false, '轉過或翻過來以後能完全疊在一起，都算全等。'],
  ['等腰三角形裡，兩腰夾的角叫做頂角。', true, '兩腰夾的角是頂角，腰和底邊夾的角是底角。'],
  ['等腰三角形裡，兩腰夾的角叫做底角。', false, '兩腰夾的角是頂角；腰和底邊夾的角才是底角。'],
];

/** 全等的兩個三角形（三個角都不一樣）：角、邊長、對應點、兩個三角形的座標 */
function congPair(rng) {
  const ang = triAngles(rng, rng.pick(['acute', 'right', 'obtuse']));
  if (new Set(ang).size < 3) retry();
  const [A, B, C] = ang;
  const rad = Math.PI / 180;
  const sa = Math.sin(A * rad), sb = Math.sin(B * rad), sc = Math.sin(C * rad);
  const k = rng.int(4, 7) / Math.min(sa, sb, sc);
  const len = { AB: Math.round(sc * k), BC: Math.round(sa * k), CA: Math.round(sb * k) };
  if (new Set(Object.values(len)).size < 3) retry();
  const L = rng.shuffle(['D', 'E', 'F']);
  const map = { A: L[0], B: L[1], C: L[2] };
  const flip = rng.chance(0.5);
  const t = rng.int(40, 320) * rad;
  const pts = ptsFromAngles(A, B);
  const pts2 = pts.map(([x, y]) => { const X = flip ? -x : x; return [X * Math.cos(t) - y * Math.sin(t), X * Math.sin(t) + y * Math.cos(t)]; });
  const image = twoTriSvg(
    pts, { letters: ['A', 'B', 'C'], sides: [len.AB + ' 公分', len.BC + ' 公分', len.CA + ' 公分'], right: ang.indexOf(90) },
    pts2, { letters: [map.A, map.B, map.C], right: ang.indexOf(90) }
  );
  return { ang: { A, B, C }, len, map, flip, image };
}
const sideName = (x, y) => [x, y].sort().join('');

const triUnit = {
  /** 三角形分類：看角、看邊；等腰、正三角形、等腰直角三角形的邊和角 */
  'g4-tri-kind'(rng) {
    const v = rng.int(0, 2);
    if (v === 0) {
      const angs = triAngles(rng, rng.pick(['acute', 'right', 'obtuse']));
      const right = kindOf(angs);
      const m = Math.max(...angs);
      return pick(
        '三角形的三個角分別是 ' + angs.join(' 度、') + ' 度，這是哪一種三角形？',
        fixed(KIND3, right),
        '看最大的角就知道：最大的角是 ' + m + ' 度，是' + angleWord(m) + '，所以是' + right + '。',
        { image: triangleSvg(ptsFromAngles(angs[0], angs[1]), { angles: angs, right: angs.indexOf(90) }), noRace: true }
      );
    }
    if (v === 1) {
      const kind = rng.int(0, 2);
      let s;
      if (kind === 0) { const x = rng.int(4, 9); s = [x, x, x]; }
      else if (kind === 1) { const x = rng.int(4, 9), y = rng.int(3, 2 * x - 1); if (y === x) retry(); s = rng.shuffle([x, x, y]); }
      else { s = [rng.int(3, 9), rng.int(3, 9), rng.int(3, 9)]; const [p, q, r] = [...s].sort((a, b) => a - b); if (new Set(s).size < 3 || p + q <= r) retry(); }
      const NAMES = { 0: '正三角形', 1: '等腰三角形', 2: '三邊都不一樣長的三角形' };
      const right = NAMES[kind];
      const opts = kind === 0 ? ['正三角形', '直角三角形', '三邊都不一樣長的三角形'] : ['正三角形', '等腰三角形', '三邊都不一樣長的三角形'];
      return pick(
        '三角形的三條邊分別是 ' + s.join(' 公分、') + ' 公分，它最正確的名稱是哪一個？',
        fixed(opts, right),
        kind === 0 ? '三條邊都一樣長，是正三角形（三個角也都是 60 度）。'
          : kind === 1 ? '有兩條邊一樣長，是等腰三角形（一樣長的兩邊叫腰）。'
            : '三條邊都不一樣長，不是等腰三角形，也不是正三角形。',
        { image: triangleSvg(ptsFromSides(s[1], s[2], s[0]), { sides: s.map((x) => x + ' 公分') }), noRace: true }
      );
    }
    const w = rng.int(0, 6);
    if (w === 0) {
      const x = rng.int(30, 80);
      return fill('等腰三角形的一個底角是 ' + x + ' 度，另一個底角是幾度？', [String(x)], '度', '等腰三角形的兩個底角一樣大，所以也是 ' + x + ' 度。');
    }
    if (w === 1) {
      const a = rng.int(5, 15), b = rng.int(3, 2 * a - 1);
      if (a === b) retry();
      return fill('等腰三角形的兩條腰都是 ' + a + ' 公分，底邊是 ' + b + ' 公分，周長是幾公分？', [String(2 * a + b)], '公分', '周長是三條邊加起來：' + a + ' ＋ ' + a + ' ＋ ' + b + ' ＝ ' + (2 * a + b) + ' 公分。');
    }
    if (w === 2) {
      const s = rng.int(4, 33);
      return fill('正三角形的周長是 ' + (3 * s) + ' 公分，一條邊是幾公分？', [String(s)], '公分', '正三角形三條邊一樣長：' + (3 * s) + ' ÷ 3 ＝ ' + s + ' 公分。');
    }
    if (w === 3) {
      const s = rng.int(4, 33);
      return fill('正三角形的一條邊是 ' + s + ' 公分，周長是幾公分？', [String(3 * s)], '公分', '正三角形三條邊一樣長：' + s + ' × 3 ＝ ' + (3 * s) + ' 公分。');
    }
    if (w === 4) {
      const a = rng.int(5, 20), b = rng.int(3, 2 * a - 1);
      if (a === b) retry();
      return fill('等腰三角形的周長是 ' + (2 * a + b) + ' 公分，底邊是 ' + b + ' 公分，一條腰是幾公分？', [String(a)], '公分', '兩條腰一樣長：(' + (2 * a + b) + ' － ' + b + ') ÷ 2 ＝ ' + a + ' 公分。');
    }
    if (w === 5) return fill('正三角形的每一個角是幾度？', ['60'], '度', '正三角形三個角一樣大，都是 60 度。');
    return fill('等腰直角三角形的兩個底角，每一個是幾度？', ['45'], '度', '兩個底角一樣大，合起來是 90 度，所以每一個是 45 度。');
  },

  /** 三角形是非題 */
  'g4-tri-tf'(rng) {
    if (rng.chance(0.3)) {
      const angs = triAngles(rng, rng.pick(['acute', 'right', 'obtuse']));
      const real = kindOf(angs);
      const say = rng.chance(0.5) ? real : rng.pick(KIND3.filter((k) => k !== real));
      const m = Math.max(...angs);
      return pick(
        '是非題：一個三角形的三個角是 ' + angs.join(' 度、') + ' 度，它是' + say + '。',
        fixed(TF, say === real ? TF[0] : TF[1]),
        '最大的角是 ' + m + ' 度，是' + angleWord(m) + '，所以它是' + real + '。'
      );
    }
    const [s, truth, tip] = rng.pick(TF_LIST);
    return pick('是非題：' + s, fixed(TF, truth ? TF[0] : TF[1]), tip);
  },

  /** 全等：對應點、對應邊、對應角，再求長度、度數、是哪一種三角形（同一關連續 3 題用同一組圖） */
  'g4-tri-cong'(rng, cfg) {
    const bt = cfg?._batch;
    let st = bt?.cong;
    if (!st || st.used.length >= 3) {
      st = { pair: congPair(rng), used: [] };
      if (bt) bt.cong = st;
    }
    const { ang, len, map, flip, image } = st.pair;
    const kinds = [0, 1, 2, 3, 4, 5].filter((k) => !st.used.includes(k));
    const k = rng.pick(kinds);
    st.used.push(k);
    const head = '三角形 ABC 和三角形 DEF 全等：把三角形 ABC 轉一轉' + (flip ? '、翻過來' : '') + '，就能和三角形 DEF 完全疊在一起。A 點的對應點是 ' + map.A + ' 點，B 點的對應點是 ' + map.B + ' 點。'
      + '三角形 ABC 的邊長：AB＝' + len.AB + ' 公分、BC＝' + len.BC + ' 公分、CA＝' + len.CA + ' 公分；角：∠A＝' + ang.A + ' 度、∠B＝' + ang.B + ' 度、∠C＝' + ang.C + ' 度。';
    const extra = { image, widePic: true, noRace: true };
    const tipMap = '對應點：A 對 ' + map.A + '、B 對 ' + map.B + '、C 對 ' + map.C + '。';
    const v = rng.pick(['A', 'B', 'C']);
    const pairs = [['A', 'B'], ['B', 'C'], ['C', 'A']];
    if (k === 0) {
      return pick(head + '∠' + v + ' 的對應角是哪一個？', fixed(['∠D', '∠E', '∠F'], '∠' + map[v]), tipMap + v + ' 點對應 ' + map[v] + ' 點，所以 ∠' + v + ' 的對應角是 ∠' + map[v] + '。', extra);
    }
    if (k === 1) {
      const [p, q] = rng.pick(pairs);
      const right = '邊 ' + sideName(map[p], map[q]);
      return pick(head + '邊 ' + p + q + ' 的對應邊是哪一條？', fixed(['邊 DE', '邊 EF', '邊 DF'], right), tipMap + p + ' 對 ' + map[p] + '、' + q + ' 對 ' + map[q] + '，所以邊 ' + p + q + ' 的對應邊是' + right + '。', extra);
    }
    if (k === 2) {
      const [p, q] = rng.pick(pairs);
      const nm = sideName(map[p], map[q]);
      const L = len[p + q];
      return fill(head + '邊 ' + nm + ' 是幾公分？', [String(L)], '公分', tipMap + '邊 ' + nm + ' 的對應邊是邊 ' + p + q + '，對應邊一樣長，所以是 ' + L + ' 公分。', extra);
    }
    if (k === 3) {
      return fill(head + '∠' + map[v] + ' 是幾度？', [String(ang[v])], '度', tipMap + '∠' + map[v] + ' 的對應角是 ∠' + v + '，對應角一樣大，所以是 ' + ang[v] + ' 度。', extra);
    }
    if (k === 4) {
      const angs = [ang.A, ang.B, ang.C];
      const right = kindOf(angs);
      return pick(head + '三角形 DEF 是哪一種三角形？', fixed(KIND3, right), '全等的三角形角都一樣大。最大的角是 ' + Math.max(...angs) + ' 度，所以兩個都是' + right + '。', extra);
    }
    return pick(head + 'C 點的對應點是哪一點？', fixed(['D 點', 'E 點', 'F 點'], map.C + ' 點'), 'A 對 ' + map.A + '、B 對 ' + map.B + '，剩下的 C 就對 ' + map.C + '。', extra);
  },
};

// =====================================================================
// 第八單元 兩步驟問題與併式（妹妹最需要練：先算的要加括號）
// =====================================================================

/** 一步算式 a op b 的兩個數（a、b 都由程式挑） */
function stepNums(rng, op) {
  if (op === '＋') return [rng.int(12, 480), rng.int(12, 480)];
  if (op === '－') { const a = rng.int(60, 999); return [a, rng.int(5, a - 5)]; }
  if (op === '×') return rng.chance(0.5) ? [rng.int(12, 99), rng.int(2, 9)] : [rng.int(2, 9), rng.int(12, 99)];
  const b = rng.int(2, 9); return [b * rng.int(3, 99), b];
}
/** 第二步：M 在左邊（M op c）或右邊（c op M），挑 c */
function secondNum(rng, op, M, left) {
  if (op === '＋') return rng.int(10, 500);
  if (op === '×') return M > 300 ? rng.int(2, 9) : rng.int(2, 30);
  if (op === '－') { if (left) { if (M < 3) retry(); return rng.int(1, M - 1); } return M + rng.int(5, 600); }
  if (left) { const ds = []; for (let d = 2; d <= 30; d++) if (M % d === 0 && d !== M) ds.push(d); if (!ds.length) retry(); return rng.pick(ds); }
  return M * rng.int(2, 30);
}
/** 照順序（由左往右）算三個數，看「沒加括號」會被誤會成多少 */
const lr = (a, op1, b, op2, c) => OPS[op2](OPS[op1](a, b), c);

function parenProblem(rng) {
  const ops = ['＋', '－', '×', '÷'];
  const op1 = rng.pick(ops), op2 = rng.pick(ops);
  const [a, b] = stepNums(rng, op1);
  const M = OPS[op1](a, b);
  if (!ok(M)) retry();
  const left = rng.chance(0.5);
  const c = secondNum(rng, op2, M, left);
  const V = left ? OPS[op2](M, c) : OPS[op2](c, M);
  if (!ok(V) || V > 99999 || c > 9999) retry();
  const correct = left ? par(a, op1, b) + ' ' + op2 + ' ' + c : c + ' ' + op2 + ' ' + par(a, op1, b);
  const second = left ? ex(M, op2, c) : ex(c, op2, M);
  return { a, b, c, op1, op2, M, V, left, correct, second };
}

const parenUnit = {
  /** 加上括號：先算、再算，選出合併好的算式；看算式選先算的部分；算出有括號的算式 */
  'g4-paren-pick'(rng) {
    const P = parenProblem(rng);
    const { a, b, c, op1, op2, M, V, left, correct, second } = P;
    const v = rng.int(0, 2);
    if (v === 0) {
      const noParen = left ? ex(a, op1, b) + ' ' + op2 + ' ' + c : c + ' ' + op2 + ' ' + ex(a, op1, b);
      const wrongs = [noParen];
      // 2026-12-31 妹妹作業：先算 108 ÷ 12 ＝ 9、再算 126 ÷ 9，寫成 108 ÷ 12 ÷ 9，把 126 弄丟了
      const lost = left ? NaN : OPS[op2](M, M);
      if (!left && lost !== V) wrongs.push(par(a, op1, b) + ' ' + op2 + ' ' + M);
      const mis = left ? { e: a + ' ' + op1 + ' ' + par(b, op2, c), v: OPS[op1](a, OPS[op2](b, c)) } : { e: par(c, op2, a) + ' ' + op1 + ' ' + b, v: OPS[op1](OPS[op2](c, a), b) };
      if (mis.v !== V) wrongs.push(mis.e);
      if (op2 === '－' || op2 === '÷') {
        const sw = left ? c + ' ' + op2 + ' ' + par(a, op1, b) : par(a, op1, b) + ' ' + op2 + ' ' + c;
        const sv = left ? OPS[op2](c, M) : OPS[op2](M, c);
        if (sv !== V) wrongs.push(sw);
      }
      for (const alt of ['＋', '－', '×', '÷']) {
        if (wrongs.length >= 3) break;
        const av = left ? OPS[alt](M, c) : OPS[alt](c, M);
        if (alt !== op2 && Number.isFinite(av) && av !== V) wrongs.push(left ? par(a, op1, b) + ' ' + alt + ' ' + c : c + ' ' + alt + ' ' + par(a, op1, b));
      }
      const naive = left ? V : lr(c, op2, a, op1, b);
      return pick(
        '先算 ' + ex(a, op1, b) + ' ＝ ' + M + '，再算 ' + second + ' ＝ ' + V + '。把兩個算式合成一個算式（先算的要加括號），哪一個是對的？',
        choice(rng, correct, wrongs),
        '先算的 ' + ex(a, op1, b) + ' 要加括號，再放回 ' + second + ' 裡 ' + M + ' 的位置：' + correct + ' ＝ ' + V + '。'
          + (Number.isFinite(naive) && naive !== V ? '沒加括號寫成「' + noParen + '」，照順序算會變成 ' + naive + '，意思就錯了！' : '四上的規定：先算的部分一定要加括號，沒加括號就不完整。')
      );
    }
    if (v === 1) {
      const right = '先算 ' + ex(a, op1, b);
      const wrongs = left ? ['先算 ' + ex(b, op2, c), '先算 ' + ex(a, op2, c)] : ['先算 ' + ex(c, op2, a), '先算 ' + ex(c, op2, b)];
      return pick(
        '算式「' + correct + '」要先算哪一個部分？',
        choice(rng, right, wrongs),
        '括號裡的要先算：' + ex(a, op1, b) + ' ＝ ' + M + '，再算 ' + second + ' ＝ ' + V + '。'
      );
    }
    return fill(
      '算算看：' + correct + ' ＝ ？',
      [String(V)], '',
      '括號裡的先算：' + ex(a, op1, b) + ' ＝ ' + M + '，再算 ' + second + ' ＝ ' + V + '。'
    );
  },

  /** 算式配題目：看算式選題目、看題目選算式（像 400 ÷ (20 ÷ 4)） */
  'g4-expr-match'(rng) {
    const fam = rng.int(0, 2);
    let items;
    if (fam === 0) {
      const c = rng.pick([2, 3, 4, 5]), k = rng.int(2, 6), b = c * k, m = rng.int(2, 9), a = b * c * m;
      if (a > 2000) retry();
      items = [
        { e: par(a, '÷', b) + ' ÷ ' + c, v: m, s: '有 ' + a + ' 顆糖果，每 ' + b + ' 顆裝成一袋，再把這些袋子平分給 ' + c + ' 個人，每人分到幾袋？' },
        { e: a + ' ÷ ' + par(b, '÷', c), v: a / k, s: '有 ' + b + ' 個小朋友，每 ' + c + ' 人一組，把 ' + a + ' 個花片平分給每一組，每組分到幾個？' },
        { e: a + ' ÷ ' + par(b, '×', c), v: m, s: '把 ' + a + ' 張貼紙平分給 ' + b + ' 組，每組有 ' + c + ' 個人，每個人分到幾張？' },
        { e: par(a, '÷', b) + ' × ' + c, v: c * m * c, s: b + ' 枝鉛筆賣 ' + a + ' 元，買 ' + c + ' 枝鉛筆要幾元？' },
      ];
    } else if (fam === 1) {
      const a = rng.int(12, 60), b = rng.int(3, 9), c = rng.int(3, 9);
      if (b === c) retry();
      items = [
        { e: par(a, '×', b) + ' ＋ ' + c, v: a * b + c, s: '每盒有 ' + a + ' 塊餅乾，買了 ' + b + ' 盒，又多買了 ' + c + ' 塊，一共有幾塊餅乾？' },
        { e: a + ' × ' + par(b, '＋', c), v: a * (b + c), s: '門票每人 ' + a + ' 元，大人有 ' + b + ' 人、小孩有 ' + c + ' 人，一共要付幾元？' },
        { e: par(a, '＋', b) + ' × ' + c, v: (a + b) * c, s: '一枝筆 ' + a + ' 元、一塊橡皮擦 ' + b + ' 元，各買 ' + c + ' 個，一共要幾元？' },
        { e: a + ' ＋ ' + par(b, '×', c), v: a + b * c, s: '小明原本有 ' + a + ' 張卡片，又買了 ' + b + ' 包，每包 ' + c + ' 張，現在有幾張？' },
      ];
    } else {
      const a = rng.int(300, 990), b = rng.int(20, 90), c = rng.int(3, 9);
      if (a <= b * c + 10 || a <= b + c) retry();
      items = [
        { e: a + ' － ' + par(b, '＋', c), v: a - (b + c), s: '帶了 ' + a + ' 元，買了 ' + b + ' 元的書和 ' + c + ' 元的貼紙，還剩幾元？' },
        { e: par(a, '－', b) + ' ＋ ' + c, v: a - b + c, s: '書架上有 ' + a + ' 本書，借出 ' + b + ' 本，又還回來 ' + c + ' 本，現在有幾本？' },
        { e: a + ' － ' + par(b, '×', c), v: a - b * c, s: '帶了 ' + a + ' 元，買了 ' + c + ' 個 ' + b + ' 元的便當，還剩幾元？' },
        { e: par(a, '－', b) + ' × ' + c, v: (a - b) * c, s: '一個蛋糕原價 ' + a + ' 元，每個便宜 ' + b + ' 元，買 ' + c + ' 個要幾元？' },
      ];
    }
    const it = rng.pick(items);
    const others = items.filter((x) => x !== it && x.v !== it.v); // 答案一樣的（像 (a ÷ b) ÷ c 和 a ÷ (b × c)）兩種都對，不能當錯的選項
    if (rng.chance(0.5)) {
      return pick(
        '哪一個題目可以用「' + it.e + '」來算？',
        choice(rng, it.s, others.map((x) => x.s)),
        '括號裡的先算。' + it.e + ' 的意思是：' + it.s.replace(/？$/, '') + '，答案是 ' + it.v + '。其他題目的算式：' + others.map((x) => x.e).join('、') + '。',
        { noRace: true }
      );
    }
    return pick(
      it.s + '哪一個算式是對的？',
      choice(rng, it.e, others.map((x) => x.e)),
      '先想清楚先算什麼，先算的要加括號：' + it.e + ' ＝ ' + it.v + '。'
    );
  },

  /** 兩步驟應用題：同一題先選併式、下一題再填答案（_batch 連著出；綜合練習單獨出也看得懂） */
  'g4-two-step'(rng, cfg) {
    const bt = cfg?._batch;
    if (bt?.twoStep) {
      const p = bt.twoStep;
      bt.twoStep = null;
      return fill(p.s + '（用上一題選的併式算算看）', [String(p.v)], p.u, '併式：' + p.e + ' ＝ ' + p.v + ' ' + p.u + '。' + p.why);
    }
    const p = twoStepProblem(rng);
    const asChoice = bt && cfg._batchCount > 1 ? true : rng.chance(0.5);
    if (!asChoice) return fill(p.s + '（先列出併式，再算出答案）', [String(p.v)], p.u, '併式：' + p.e + ' ＝ ' + p.v + ' ' + p.u + '。' + p.why);
    if (bt && cfg._batchCount > 1) bt.twoStep = p;
    return pick(
      p.s + '先選出正確的併式：',
      choice(rng, p.e, notAlsoRight(p.wrongs, p.v)),
      p.e + ' ＝ ' + p.v + ' ' + p.u + '。' + p.why
    );
  },
};

const MENU = [['漢堡', 60, 95], ['薯條', 20, 45], ['冰淇淋', 25, 55], ['果汁', 20, 40], ['三明治', 35, 65], ['雞塊', 40, 70]];
const PAREN_WHY = '先算的部分要加括號。';
/** 兩步驟應用題：{ s 題目, e 正確併式, wrongs, v 答案, u 單位, why } */
function twoStepProblem(rng) {
  const t = rng.int(0, 15);
  const [X, Y] = rng.shuffle(MENU).slice(0, 2).map(([n, lo, hi]) => ({ n, p: rng.int(lo, hi) }));
  if (X.p === Y.p) retry();
  const menu = '價目表：' + X.n + ' ' + X.p + ' 元、' + Y.n + ' ' + Y.p + ' 元。';
  const x = X.p, y = Y.p;
  let r;
  if (t === 14) {
    // 2026-12-31 妹妹作業：問「幾片」，卻拿價錢來算（題目給了用不到的數）
    const [thing, u] = rng.pick([['口罩', '片'], ['貼紙', '張'], ['色紙', '張'], ['餅乾', '片']]);
    const per = rng.pick([20, 24, 25, 30, 36]), n = rng.int(3, 9), k = rng.int(2, 6), price = rng.int(11, 29) * 10;
    if ((per * n) % k || n === k) retry();
    r = { s: '1 盒' + thing + '有 ' + per + ' ' + u + '，賣 ' + price + ' 元。姐姐買了 ' + n + ' 盒，平分給 ' + k + ' 個人，每人分到幾' + u + '？', e: par(per, '×', n) + ' ÷ ' + k, v: per * n / k, u,
      wrongs: [par(price, '×', n) + ' ÷ ' + k, ex(per, '×', n) + ' ÷ ' + k, par(price, '÷', per) + ' × ' + n], why: '問的是「幾' + u + '」，要用一盒有幾' + u + '來算；' + price + ' 元用不到！先算 ' + n + ' 盒一共有幾' + u + '。' };
  } else if (t === 15) {
    // 先算 1 盒多少錢，再算可以買幾盒：除數那一步要加括號
    const [thing, u] = rng.pick([['巧克力', '盒'], ['果凍', '袋'], ['口罩', '盒'], ['毛巾', '條']]);
    const one = rng.int(4, 30) * 5, m = rng.int(2, 6), n = rng.int(3, 12);
    if (m === n) retry();
    r = { s: thing + ' ' + m + ' ' + u + '賣 ' + (one * m) + ' 元。小安買' + thing + '一共花了 ' + (one * n) + ' 元，他買了幾' + u + '？', e: (one * n) + ' ÷ ' + par(one * m, '÷', m), v: n, u,
      wrongs: [ex(one * n, '÷', one * m) + ' ÷ ' + m, par(one * n, '÷', m) + ' ÷ ' + one * m, par(one * m, '÷', m) + ' × ' + one * n], why: '先算 1 ' + u + '多少錢，要加括號：' + par(one * m, '÷', m) + ' ＝ ' + one + '，再看 ' + (one * n) + ' 元裡有幾個 ' + one + ' 元。' };
  } else if (t === 0) {
    const n = rng.int(2, 5);
    r = { s: menu + '買 ' + n + ' 個' + X.n + '和 1 份' + Y.n + '，一共要幾元？', e: par(x, '×', n) + ' ＋ ' + y, v: x * n + y, u: '元',
      wrongs: [ex(x, '×', n) + ' ＋ ' + y, x + ' × ' + par(n, '＋', y), par(x, '＋', y) + ' × ' + n], why: '先算 ' + n + ' 個' + X.n + '多少錢，再加上' + Y.n + '。' };
  } else if (t === 1) {
    const n = rng.int(3, 9);
    if (x * n >= 1000) retry();
    r = { s: menu + '帶 1000 元買 ' + n + ' 個' + X.n + '，可以找回幾元？', e: '1000 － ' + par(x, '×', n), v: 1000 - x * n, u: '元',
      wrongs: ['1000 － ' + ex(x, '×', n), par(1000, '－', x) + ' × ' + n, '1000 － ' + par(x, '＋', n)], why: '先算 ' + n + ' 個' + X.n + '多少錢，再從 1000 元裡減掉。' };
  } else if (t === 2) {
    const n = rng.int(2, 9);
    r = { s: menu + '買 ' + n + ' 組「' + X.n + '＋' + Y.n + '」，一共要幾元？', e: par(x, '＋', y) + ' × ' + n, v: (x + y) * n, u: '元',
      wrongs: [x + ' ＋ ' + ex(y, '×', n), x + ' ＋ ' + par(y, '×', n), par(x, '×', n) + ' ＋ ' + y], why: '先算一組多少錢，再乘 ' + n + ' 組。' };
  } else if (t === 3) {
    const n = rng.int(2, 9);
    const [H, Lo] = x > y ? [X, Y] : [Y, X];
    r = { s: menu + '各買 ' + n + ' 個' + H.n + '和' + Lo.n + '，買' + H.n + '比買' + Lo.n + '多付幾元？', e: par(H.p, '－', Lo.p) + ' × ' + n, v: (H.p - Lo.p) * n, u: '元',
      wrongs: [H.p + ' － ' + ex(Lo.p, '×', n), H.p + ' － ' + par(Lo.p, '×', n), par(H.p, '＋', Lo.p) + ' × ' + n], why: '先算一個貴多少元，再乘 ' + n + ' 個。' };
  } else if (t === 4) {
    const m = rng.pick([500, 1000, 2000]), a = rng.int(120, Math.floor(m * 0.5)), b = rng.int(80, Math.floor(m * 0.4));
    if (a + b >= m) retry();
    r = { s: '帶 ' + m + ' 元去買一個 ' + a + ' 元的書包和一雙 ' + b + ' 元的鞋子，還剩幾元？', e: m + ' － ' + par(a, '＋', b), v: m - a - b, u: '元',
      wrongs: [m + ' － ' + ex(a, '＋', b), par(m, '－', a) + ' ＋ ' + b, m + ' ＋ ' + par(a, '－', b)], why: '先算兩樣一共多少錢，再從 ' + m + ' 元裡減掉（也可以寫 ' + par(m, '－', a) + ' － ' + b + '）。不加括號寫成 ' + m + ' － ' + ex(a, '＋', b) + '，就變成「減掉書包、又把鞋子的錢加回來」了。' };
  } else if (t === 5) {
    const n = rng.int(4, 9), k = rng.int(8, 30), a = rng.int(Math.ceil(n * k * 0.3), Math.floor(n * k * 0.7)), b = n * k - a;
    if (a < 5 || b < 5) retry();
    r = { s: '四年甲班有 ' + a + ' 人、四年乙班有 ' + b + ' 人，每 ' + n + ' 人坐一排，剛好坐滿，一共要坐幾排？', e: par(a, '＋', b) + ' ÷ ' + n, v: k, u: '排',
      wrongs: [a + ' ＋ ' + ex(b, '÷', n), a + ' ＋ ' + par(b, '÷', n), par(a, '＋', b) + ' × ' + n], why: '先算兩班一共幾人，再除以每排 ' + n + ' 人。' };
  } else if (t === 6) {
    const n = rng.int(3, 9), k = rng.int(12, 60), b = rng.int(10, 90), a = n * k + b;
    r = { s: '一條 ' + a + ' 公分的緞帶，先剪掉 ' + b + ' 公分，剩下的平分成 ' + n + ' 段，每段幾公分？', e: par(a, '－', b) + ' ÷ ' + n, v: k, u: '公分',
      wrongs: [a + ' － ' + ex(b, '÷', n), a + ' － ' + par(b, '÷', n), par(a, '÷', n) + ' － ' + b], why: '先算剩下幾公分，再平分成 ' + n + ' 段。' };
  } else if (t === 7) {
    const b = rng.int(3, 9), c = rng.int(2, 6), m = rng.int(3, 25), a = b * c * m;
    r = { s: a + ' 顆彈珠平分給 ' + b + ' 組，每組有 ' + c + ' 個人，每個人分到幾顆？', e: a + ' ÷ ' + par(b, '×', c), v: m, u: '顆',
      wrongs: [ex(a, '÷', b) + ' × ' + c, par(a, '÷', b) + ' × ' + c, a + ' ÷ ' + par(b, '＋', c)], why: '先算一共幾個人，再平分（也可以寫 ' + par(a, '÷', b) + ' ÷ ' + c + '）。' };
  } else if (t === 8) {
    const b = rng.int(3, 9), p = rng.int(12, 45), c = rng.int(2, 12);
    if (b === c) retry();
    r = { s: b + ' 個布丁賣 ' + (b * p) + ' 元，買 ' + c + ' 個要幾元？', e: par(b * p, '÷', b) + ' × ' + c, v: p * c, u: '元',
      wrongs: [ex(b * p, '÷', b) + ' × ' + c, (b * p) + ' ÷ ' + par(b, '×', c), par(b * p, '×', b) + ' ÷ ' + c], why: '先算 1 個多少元，再乘 ' + c + ' 個。' };
  } else if (t === 9) {
    const a = rng.int(120, 500), b = rng.int(8, 60);
    r = { s: '姐姐有 ' + a + ' 張貼紙，妹妹比姐姐少 ' + b + ' 張，兩人一共有幾張？', e: a + ' ＋ ' + par(a, '－', b), v: 2 * a - b, u: '張',
      wrongs: [a + ' ＋ ' + ex(a, '－', b), par(a, '＋', b) + ' ＋ ' + a, a + ' ＋ ' + par(a, '＋', b)], why: '先算妹妹有幾張（比姐姐少，用減的），再和姐姐的合起來。' };
  } else if (t === 10) {
    const n = rng.int(3, 9), each = rng.int(40, 150), c = rng.int(10, each - 5);
    r = { s: (n * each) + ' 元平分給 ' + n + ' 個人，每個人再拿去買 ' + c + ' 元的文具，每個人還剩幾元？', e: par(n * each, '÷', n) + ' － ' + c, v: each - c, u: '元',
      wrongs: [ex(n * each, '÷', n) + ' － ' + c, (n * each) + ' ÷ ' + par(n, '＋', c), par(n * each, '－', c) + ' ÷ ' + n], why: '先算每人分到幾元，再減掉買文具的錢。' };
  } else if (t === 11) {
    const b = rng.int(6, 24), a = rng.int(3, 12), c = rng.int(5, a * b - 5);
    r = { s: '每箱有 ' + b + ' 瓶水，買了 ' + a + ' 箱，喝掉 ' + c + ' 瓶，還剩幾瓶？', e: par(b, '×', a) + ' － ' + c, v: a * b - c, u: '瓶',
      wrongs: [ex(b, '×', a) + ' － ' + c, b + ' × ' + par(a, '＋', c), par(b, '＋', c) + ' × ' + a], why: '先算一共有幾瓶，再減掉喝掉的。' };
  } else if (t === 12) {
    const a = rng.int(10, 50), w = rng.int(2, 6);
    r = { s: '每天存 ' + a + ' 元，存了 ' + w + ' 個星期，一共存了幾元？', e: a + ' × ' + par(7, '×', w), v: a * 7 * w, u: '元',
      wrongs: [ex(a, '×', 7) + ' ＋ ' + w, par(a, '×', 7) + ' ＋ ' + w, a + ' × ' + par(7, '＋', w)], why: '1 個星期有 7 天，先算一共幾天：7 × ' + w + ' ＝ ' + (7 * w) + '，再乘每天 ' + a + ' 元（也可以寫 ' + par(a, '×', 7) + ' × ' + w + '）。' };
  } else {
    const a = rng.int(50, 90), b = rng.int(45, 85), n = rng.int(5, 30);
    if (a === b) retry();
    r = { s: '小安和小華背對背出發，小安每分鐘走 ' + a + ' 公尺，小華每分鐘走 ' + b + ' 公尺，' + n + ' 分鐘後兩人相距幾公尺？', e: par(a, '＋', b) + ' × ' + n, v: (a + b) * n, u: '公尺',
      wrongs: [a + ' ＋ ' + ex(b, '×', n), par(Math.max(a, b), '－', Math.min(a, b)) + ' × ' + n, par(a, '×', n) + ' ＋ ' + b], why: '背對背走，兩人每分鐘一共拉開 ' + a + ' ＋ ' + b + ' ＝ ' + (a + b) + ' 公尺，再乘 ' + n + ' 分鐘。' };
  }
  if (!ok(r.v)) retry();
  r.why += PAREN_WHY;
  return r;
}

// =====================================================================
// 第九單元 二位小數
// =====================================================================
const decUnit = {
  /** 位值和讀法：幾個 1、0.1、0.01 合起來（進位、補 0）、某一位的數字、讀法、公分和公尺 */
  'g4-dec-place'(rng) {
    const v = rng.int(0, 3);
    if (v === 0) {
      const w = rng.int(0, 3);
      let a, b, c;
      if (w === 0) { a = rng.int(1, 9); b = rng.int(10, 19); c = rng.int(0, 19); }
      else if (w === 1) { a = rng.int(1, 9); b = rng.int(0, 9); c = rng.int(10, 19); }
      else if (w === 2) { a = rng.int(1, 19); b = 0; c = rng.int(1, 9); }
      else { a = 0; b = 0; c = rng.int(11, 99); }
      const h = a * 100 + b * 10 + c;
      const parts = [];
      if (a) parts.push(a + ' 個 1');
      if (b) parts.push(b + ' 個 0.1');
      if (c) parts.push(c + ' 個 0.01');
      const text = parts.length > 1 ? parts.slice(0, -1).join('、') + ' 和 ' + parts[parts.length - 1] + ' 合起來是多少？' : parts[0] + ' 是多少？';
      return fill(text, [dec(h)], '',
        (b >= 10 ? b + ' 個 0.1 是 ' + dec(b * 10) + '（10 個 0.1 是 1）。' : '') + (c >= 10 ? c + ' 個 0.01 是 ' + dec(c) + '（10 個 0.01 是 0.1）。' : '') + (b === 0 && a && c ? '沒有 0.1，十分位要寫 0 占位。' : '') + '合起來是 ' + dec(h) + '。'
      );
    }
    if (v === 1) {
      const h = rng.int(101, 9999);
      if (h % 10 === 0 || Math.floor(h / 10) % 10 === 0) retry();
      const s = dec2(h);
      const [ip, fp] = s.split('.');
      const w = rng.int(0, 2);
      if (w === 0) return fill(s + ' 的百分位數字是多少？', [fp[1]], '', '小數點右邊第一位是十分位，第二位是百分位。' + s + ' 的百分位是 ' + fp[1] + '。');
      if (w === 1) return fill(s + ' 是 ' + ip + ' 個 1、' + fp[0] + ' 個 0.1 和幾個 0.01？', [fp[1]], '個', '百分位是 ' + fp[1] + '，就是 ' + fp[1] + ' 個 0.01。');
      return fill(s + ' 裡的「' + fp[0] + '」在十分位，代表多少？', ['0.' + fp[0]], '', '十分位的 ' + fp[0] + ' 代表 ' + fp[0] + ' 個 0.1，也就是 0.' + fp[0] + '。');
    }
    if (v === 2) {
      const i = rng.int(1, 30);
      const lead = rng.chance(0.4);
      const f = lead ? rng.int(1, 9) : rng.int(11, 99);
      if (!lead && f % 10 === 0) retry();
      const s = i + '.' + String(f).padStart(2, '0');
      const right = readDec(s);
      const wrongs = lead
        ? [intZh(i) + '點' + ZH[f], intZh(i) + '點零' + ZH[f] + '零', intZh(i) + '點' + intZh(f * 10)]
        : [intZh(i) + '點' + intZh(f), intZh(i) + '點' + ZH[Math.floor(f / 10)] + '十' + ZH[f % 10], intZh(i) + '點' + ZH[f % 10] + ZH[Math.floor(f / 10)]];
      if (rng.chance(0.3)) {
        return fill('讀作「' + right + '」的數，寫成小數是多少？', [s], '', '小數點右邊一個數字一個數字讀：' + right + ' 寫成 ' + s + '。');
      }
      return pick(s + ' 要怎麼讀？', choice(rng, right, wrongs), '小數點右邊只讀數字，一個一個唸：' + s + ' 讀作「' + right + '」。');
    }
    const w = rng.int(0, 2);
    if (w === 0) {
      const cm = rng.int(3, 999);
      return fill(cm + ' 公分是幾公尺？', [dec(cm)], '公尺', '1 公分 ＝ 0.01 公尺，' + cm + ' 公分就是 ' + cm + ' 個 0.01 公尺 ＝ ' + dec(cm) + ' 公尺。');
    }
    if (w === 1) {
      const h = rng.int(101, 999);
      if (h % 10 === 0) retry();
      return fill(dec(h) + ' 公尺是幾公分？', [String(h)], '公分', '1 公尺 ＝ 100 公分，' + dec(h) + ' 公尺 ＝ ' + h + ' 公分（' + Math.floor(h / 100) + ' 公尺 ' + (h % 100) + ' 公分）。');
    }
    const m = rng.int(1, 9), cm = rng.int(1, 99);
    return fill(m + ' 公尺 ' + cm + ' 公分是幾公尺？', [dec(m * 100 + cm)], '公尺', cm + ' 公分 ＝ ' + dec(cm) + ' 公尺，' + (cm < 10 ? '十分位要補 0，' : '') + '合起來是 ' + dec(m * 100 + cm) + ' 公尺。');
  },

  /** 比大小、分數和小數、跨過整數的數列、□ 裡最大填多少 */
  'g4-dec-compare'(rng) {
    const v = rng.pick([0, 1, 2, 3, 4]);
    if (v === 4) {
      // 2026-12-31 妹妹考卷：71 公分和 1.7 公尺沒有寫（單位不一樣，要先換成一樣）
      const m = rng.int(1, 9), t = rng.int(1, 9);
      const b = m * 100 + t * 10;
      const a = rng.pick([t * 10 + m, b, m * 10 + t, b + rng.int(1, 9), b - rng.int(1, 9)]);
      const right = signText(a - b);
      return pick('比大小：' + a + ' 公分 ○ ' + dec(b) + ' 公尺，○ 裡要填什麼？', fixed(SIGN_OPTS, right),
        '單位不一樣，先換成一樣的再比：1 公尺 ＝ 100 公分，' + dec(b) + ' 公尺 ＝ ' + b + ' 公分。' + a + ' 和 ' + b + ' 比，所以填' + right + '。');
    }
    if (v === 0) {
      const w = rng.int(0, 5);
      let a, b, sa, sb;
      if (w === 0) { a = rng.int(11, 49); b = rng.int(5, 9) * 10; if (a % 10 === 0) retry(); sa = dec2(a); sb = dec1(b); }
      else if (w === 1) { a = rng.int(1, 19) * 100 + rng.int(1, 9) * 10; b = a; sa = dec1(a); sb = dec2(b); }
      else if (w === 2) { const i = rng.int(1, 9), p = rng.int(1, 9); a = i * 100 + p; b = i * 100 + p * 10; sa = dec2(a); sb = dec2(b); }
      else if (w === 3) { const i = rng.int(2, 19); a = i * 100 + rng.int(1, 9); b = (i - 1) * 100 + rng.int(90, 99); sa = dec2(a); sb = dec2(b); }
      else if (w === 4) { a = rng.int(60, 99); b = a + rng.pick([-3, -2, -1, 1, 2, 3]); if (b > 99 || b < 1) retry(); sa = a + ' 個 0.01'; sb = dec2(b); }
      else { a = rng.int(101, 2999); b = a + rng.pick([-11, -9, -1, 1, 9, 11, 10, -10]); if (b < 101) retry(); sa = dec(a); sb = dec(b); }
      const swap = rng.chance(0.5);
      const [L, Rr, la, rb] = swap ? [sb, sa, b, a] : [sa, sb, a, b];
      const right = signText(la - rb);
      return pick('比大小：' + L + ' ○ ' + Rr + '，○ 裡要填什麼？', fixed(SIGN_OPTS, right),
        la === rb
          ? '小數最後面的 0 寫不寫都一樣：' + L + ' 和 ' + Rr + ' 一樣大。'
          : '先比整數部分，一樣再比十分位，再比百分位（位數多的不一定比較大）。' + (L !== dec(la) ? L + ' 是 ' + dec(la) + '，' : '') + (Rr !== dec(rb) ? Rr + ' 是 ' + dec(rb) + '，' : '') + dec(la) + ' ' + signMark(la - rb) + ' ' + dec(rb) + '。');
    }
    if (v === 1) {
      const w = rng.int(0, 3);
      if (w === 0) { const n = rng.int(1, 99); return fill(n + '/100 寫成小數是多少？', [dec(n)], '', n + '/100 就是 ' + n + ' 個 0.01，是 ' + dec(n) + '。'); }
      if (w === 1) { const n = rng.int(11, 99); if (n % 10 === 0) retry(); return fill(n + '/10 寫成小數是多少？', [dec(n * 10)], '', n + '/10 就是 ' + n + ' 個 0.1，是 ' + dec(n * 10) + '。'); }
      if (w === 2) { const i = rng.int(1, 9), n = rng.int(1, 99); return fill(i + '又' + n + '/100 寫成小數是多少？', [dec(i * 100 + n)], '', i + '又' + n + '/100 是 ' + i + ' 和 ' + n + ' 個 0.01，寫成 ' + dec(i * 100 + n) + (n < 10 ? '（十分位要補 0）' : '') + '。'); }
      const i = rng.int(1, 9), n = rng.int(11, 99);
      if (n % 10 === 0) retry();
      return fill(dec(i * 100 + n) + ' ＝ ' + i + '又□/100，□ 是多少？', [String(n)], '', dec(i * 100 + n) + ' 的小數部分是 ' + n + ' 個 0.01，也就是 ' + n + '/100。');
    }
    if (v === 2) {
      const step = rng.pick([1, 1, 10]);
      const up = rng.chance(0.65);
      const target = rng.int(1, 20) * 100;
      const blank = rng.int(1, 3);
      const startIdx = -rng.int(1, 3);
      const terms = [];
      for (let i = 0; i < 5; i++) terms.push(target + (up ? 1 : -1) * (startIdx + i) * step);
      if (terms.some((h) => h <= 0)) retry();
      const show = terms.map((h, i) => (i === blank ? '（　）' : dec(h)));
      return fill('照規律填填看：' + show.join('、'), [dec(terms[blank])], '',
        '每次' + (up ? '加' : '減') + ' ' + dec(step) + '。' + (step === 1 ? '0.99 再加 0.01 就是 1，' : '0.9 再加 0.1 就是 1，') + '跨過整數的時候要進位（或退位）。答案是 ' + dec(terms[blank]) + '。');
    }
    const i = rng.int(1, 19), t1 = rng.int(1, 9), t2 = rng.int(0, 9), u2 = rng.int(0, 9);
    const target = i * 100 + t1 * 10 + t2;
    let D = -1;
    for (let d = 0; d <= 9; d++) if (i * 100 + d * 10 + u2 < target) D = d;
    if (D < 1 || D > 8) retry();
    return fill(i + '.□' + u2 + ' ＜ ' + dec2(target) + '，□ 裡最大可以填多少？', [String(D)], '',
      '整數部分一樣，比十分位：□ 填 ' + D + ' 時是 ' + dec2(i * 100 + D * 10 + u2) + '，比 ' + dec2(target) + ' 小；填 ' + (D + 1) + ' 就是 ' + dec2(i * 100 + (D + 1) * 10 + u2) + '，不比它小了。所以最大填 ' + D + '。');
  },

  /** 小數加減：直式（補 0）、單位不一樣要先換、路線比遠近、來回 */
  'g4-dec-addsub'(rng) {
    const v = rng.int(0, 3);
    if (v === 0) {
      const add = rng.chance(0.45);
      const mk = () => { const k = rng.pick([0, 1, 2]); return k === 0 ? rng.int(1, 19) * 100 : k === 1 ? rng.int(11, 199) * 10 : rng.int(101, 1999); };
      let a = mk(), b = mk();
      if (!add && a < b) [a, b] = [b, a];
      if (a === b || (a % 10 === 0 && b % 10 === 0 && rng.chance(0.6))) retry();
      const res = add ? a + b : a - b;
      if (res <= 0) retry();
      const op = add ? '＋' : '－';
      return fill('用直式算：' + dec(a) + ' ' + op + ' ' + dec(b) + ' ＝ ？', [dec(res)], '',
        '小數點要對齊，位數不一樣的在後面補 0：' + dec2(a) + ' ' + op + ' ' + dec2(b) + ' ＝ ' + dec2(res) + (res % 100 === 0 || res % 10 === 0 ? '，最後的 0 可以不寫，寫成 ' + dec(res) : '') + '。');
    }
    if (v === 1) {
      if (rng.chance(0.5)) {
        const cm = rng.int(300, 999), mh = rng.int(11, Math.floor(cm / 10) - 5) * 10;
        if (cm - mh <= 0) retry();
        return fill('一根 ' + cm + ' 公分長的竹竿，鋸掉 ' + dec(mh) + ' 公尺，還剩幾公尺？', [dec(cm - mh)], '公尺',
          '單位要先換成一樣：' + cm + ' 公分 ＝ ' + dec(cm) + ' 公尺。' + dec(cm) + ' － ' + dec(mh) + ' ＝ ' + dec(cm - mh) + ' 公尺。');
      }
      const mh = rng.int(150, 420), cm = rng.int(5, 60);
      return fill('哥哥跳遠跳了 ' + dec(mh) + ' 公尺，弟弟比哥哥多跳 ' + cm + ' 公分，弟弟跳了幾公尺？', [dec(mh + cm)], '公尺',
        cm + ' 公分 ＝ ' + dec(cm) + ' 公尺。' + dec(mh) + ' ＋ ' + dec(cm) + ' ＝ ' + dec(mh + cm) + ' 公尺。');
    }
    if (v === 2) {
      const p = rng.int(35, 260), q = rng.int(35, 260), r = rng.int(35, 260), s = rng.int(35, 260);
      const A = p + q, Bv = r + s;
      if (A === Bv) retry();
      const near = A < Bv ? '甲' : '乙';
      return fill('從家到公園有兩條路。甲路線：家到書店 ' + dec(p) + ' 公里、書店到公園 ' + dec(q) + ' 公里；乙路線：家到郵局 ' + dec(r) + ' 公里、郵局到公園 ' + dec(s) + ' 公里。走比較近的路線，比另一條少走幾公里？', [dec(Math.abs(A - Bv))], '公里',
        '甲：' + dec(p) + ' ＋ ' + dec(q) + ' ＝ ' + dec(A) + ' 公里；乙：' + dec(r) + ' ＋ ' + dec(s) + ' ＝ ' + dec(Bv) + ' 公里。' + near + '路線比較近，少走 ' + dec(Math.max(A, Bv)) + ' － ' + dec(Math.min(A, Bv)) + ' ＝ ' + dec(Math.abs(A - Bv)) + ' 公里。');
    }
    const d = rng.int(35, 480);
    if (d % 10 === 0 && rng.chance(0.5)) retry();
    return fill('從家到學校是 ' + dec(d) + ' 公里，上學再回家（來回一趟）一共走幾公里？', [dec(2 * d)], '公里', '來回是走兩次：' + dec(d) + ' ＋ ' + dec(d) + ' ＝ ' + dec(2 * d) + ' 公里。');
  },
};

// =====================================================================
// 第十單元 統計圖表（圖由程式當場畫，每次數字都不一樣；同一關連續 3 題看同一張圖）
// =====================================================================
const BAR_THEMES = [
  { title: '四年級最喜歡的水果', cats: ['蘋果', '香蕉', '芭樂', '葡萄', '西瓜'], unit: '人', what: '人數', steps: [1, 2, 5] },
  { title: '各班回收的寶特瓶', cats: ['一班', '二班', '三班', '四班', '五班'], unit: '個', what: '個數', steps: [5, 10, 20] },
  { title: '圖書館一星期借出的書', cats: ['星期一', '星期二', '星期三', '星期四', '星期五'], unit: '本', what: '本數', steps: [10, 20, 50] },
  { title: '商店一天賣出的飲料', cats: ['紅茶', '綠茶', '奶茶', '果汁'], unit: '杯', what: '杯數', steps: [5, 10, 20] },
  { title: '各區的參觀人數', cats: ['東區', '西區', '南區', '北區'], unit: '人', what: '人數', steps: [100, 200, 500] },
];
const BROKEN_THEMES = [
  { title: '班長選舉得票數', cats: ['小安', '小明', '小華', '小美'], unit: '票', what: '票數', starts: [200, 500] },
  { title: '各班募集的發票張數', cats: ['甲班', '乙班', '丙班', '丁班'], unit: '張', what: '張數', starts: [500, 1000] },
];
const DOUBLE_THEMES = [
  { title: '各班參加運動會的人數', cats: ['一班', '二班', '三班', '四班'], unit: '人', what: '人數', series: ['男生', '女生'], steps: [1, 2] },
  { title: '兩家店一星期賣出的麵包', cats: ['星期一', '星期二', '星期三', '星期四'], unit: '個', what: '個數', series: ['甲店', '乙店'], steps: [5, 10] },
];

function uniqVals(rng, n, lo, hi) {
  const out = new Set();
  let guard = 0;
  while (out.size < n && guard++ < 200) out.add(rng.int(lo, hi));
  if (out.size < n) retry();
  return [...out];
}

function makeBar(rng) {
  const r = rng.next();
  if (r < 0.55) {
    const th = rng.pick(BAR_THEMES);
    const step = rng.pick(th.steps);
    const ks = uniqVals(rng, th.cats.length, 1, 10);
    const cells = Math.max(...ks) + rng.int(1, 2);
    return { kind: 'single', th, step, start: 0, cells, cats: th.cats, vals: ks.map((k) => k * step) };
  }
  if (r < 0.8) {
    const th = rng.pick(DOUBLE_THEMES);
    const step = rng.pick(th.steps);
    const a = th.cats.map(() => rng.int(2, 10)), b = th.cats.map(() => rng.int(2, 10));
    if (a.some((x, i) => x === b[i])) retry();
    const cells = Math.max(...a, ...b) + 1;
    return { kind: 'double', th, step, start: 0, cells, cats: th.cats, vals: a.map((k) => k * step), vals2: b.map((k) => k * step) };
  }
  const th = rng.pick(BROKEN_THEMES);
  const start = rng.pick(th.starts);
  const step = rng.pick([10, 20, 50]);
  const kB = rng.int(1, 3);
  const ks = rng.shuffle([kB, 2 * kB, ...uniqVals(rng, 6, 1, 8).filter((k) => k !== kB && k !== 2 * kB).slice(0, th.cats.length - 2)]);
  if (ks.length < th.cats.length) retry();
  const cells = Math.max(...ks) + 1;
  return { kind: 'broken', th, step, start, cells, cats: th.cats, vals: ks.map((k) => start + k * step), twice: [ks.indexOf(2 * kB), ks.indexOf(kB)] };
}
function barImage(c) {
  const series = c.kind === 'double' ? [{ name: c.th.series[0], values: c.vals }, { name: c.th.series[1], values: c.vals2 }] : [{ name: '', values: c.vals }];
  return barChartSvg({ title: c.th.title, cats: c.cats, series, unit: c.th.unit, step: c.step, start: c.start, cells: c.cells });
}

const LINE_THEMES = [
  { title: '小樹每週的高度', labels: ['第1週', '第2週', '第3週', '第4週', '第5週', '第6週'], unit: '公分', what: '高度', steps: [1, 2], time: '週', grow: true },
  { title: '商店每個月賣出的冰淇淋', labels: ['1月', '2月', '3月', '4月', '5月', '6月'], unit: '個', what: '賣出的個數', steps: [10, 20, 50], time: '月' },
  { title: '圖書館每個月的借書人數', labels: ['7月', '8月', '9月', '10月', '11月', '12月'], unit: '人', what: '借書人數', steps: [10, 20, 50], time: '月' },
];
const TEMP_THEME = { title: '一星期每天的最高氣溫', labels: ['星期一', '星期二', '星期三', '星期四', '星期五'], unit: '度', what: '最高氣溫', time: '天' };
const DOUBLE_LINE = { title: '臺北和高雄每個月的平均氣溫', labels: ['1月', '2月', '3月', '4月', '5月', '6月'], unit: '度', what: '平均氣溫', series: ['臺北', '高雄'], time: '月' };

function makeLine(rng) {
  const r = rng.next();
  if (r < 0.55) {
    const th = rng.pick(LINE_THEMES);
    const step = rng.pick(th.steps);
    const ks = [th.grow ? rng.int(1, 3) : rng.int(2, 6)];
    const moves = th.grow ? [0, 1, 1, 2] : [-2, -1, 0, 1, 2, 3]; // 小樹只會長高或不變
    for (let i = 1; i < th.labels.length; i++) ks.push(Math.max(1, Math.min(10, ks[i - 1] + rng.pick(moves))));
    return { kind: 'single', th, step, start: 0, cells: Math.max(...ks) + 1, vals: ks.map((k) => k * step) };
  }
  if (r < 0.75) {
    const ks = [rng.int(3, 8)];
    for (let i = 1; i < 5; i++) ks.push(Math.max(1, Math.min(10, ks[i - 1] + rng.pick([-3, -2, -1, 0, 1, 2, 3]))));
    return { kind: 'single', th: TEMP_THEME, step: 1, start: 20, cells: Math.max(...ks) + 1, vals: ks.map((k) => 20 + k) };
  }
  const a = [rng.pick([14, 16, 18])], b = [rng.pick([18, 20])];
  for (let i = 1; i < 6; i++) { a.push(a[i - 1] + rng.pick([0, 2, 2, 4])); b.push(b[i - 1] + rng.pick([0, 2])); }
  if (Math.max(...a, ...b) > 32 || a.some((x, i) => x === b[i])) retry();
  return { kind: 'double', th: DOUBLE_LINE, step: 2, start: 10, cells: 11, vals: a, vals2: b };
}
function lineImage(c) {
  const series = c.kind === 'double' ? [{ name: c.th.series[0], values: c.vals }, { name: c.th.series[1], values: c.vals2 }] : [{ name: '', values: c.vals }];
  return lineChartSvg({ title: c.th.title, labels: c.th.labels, series, unit: c.th.unit, step: c.step, start: c.start, cells: c.cells });
}

/** 同一關連續幾題共用一張圖：回傳 { c: 圖的資料, used: 用過的問法 } */
function sharedChart(cfg, key, make, rng) {
  const bt = cfg?._batch;
  let st = bt?.[key];
  if (!st || st.used.length >= 3) {
    st = { c: make(rng), used: [] };
    if (bt) bt[key] = st;
  }
  return st;
}
function pickAsk(rng, st, asks) {
  const left = asks.filter((a) => !st.used.includes(a));
  const a = rng.pick(left.length ? left : asks);
  st.used.push(a);
  return a;
}

/** 自己畫長條圖最容易漏掉的地方：標題沒寫、縱軸的數寫錯（2026-12-31 妹妹考卷） */
function barFinish(rng) {
  const t = rng.pick(['校園小鳥命名票選', '班級旅行地點票選', '圖書館各月借書數量', '運動會各班得分', '園遊會攤位收入']);
  if (rng.chance(0.5)) return pick(
    '小晴把「' + t + '統計表」畫成長條圖，數字和長條都畫好了，只剩下面的「(　　) 長條圖」沒寫。(　　) 裡要填什麼？',
    choice(rng, t, ['得票數', '統計表', '省略符號']),
    '長條圖一定要有標題，別人才知道這張圖在統計什麼。照統計表的名字寫「' + t + '」就對了。畫完檢查 4 件事：標題、橫軸、縱軸、單位！', { noRace: true });
  const step = rng.pick([10, 20, 25, 50, 100]);
  const end = 1000;
  const list = [4, 3, 2, 1].map((n) => end - n * step);
  return fill('畫長條圖時，縱軸由下往上寫 ' + list.join('、') + '，再往上一格要寫多少？', [String(end)], '',
    '每一格多 ' + step + '：' + (end - step) + ' ＋ ' + step + ' ＝ ' + end + '。要進位到千位，數一數有 4 個數字，不要少寫一個 0。', { noRace: true });
}

const chartUnit = {
  /** 長條圖：讀數值、每小格代表多少、相差、合計、最多最少、雙色長條、省略符號（高 2 倍不是 2 倍）、選每小格代表多少、被咖啡滴到的統計表 */
  'g4-bar-chart'(rng, cfg) {
    if (rng.chance(0.25)) return rng.pick([barStepChoice, spillTable, barFinish])(rng);
    const st = sharedChart(cfg, 'bar', makeBar, rng);
    const c = st.c, th = c.th, u = th.unit;
    const image = barImage(c);
    const extra = { image, widePic: true, noRace: true };
    const head = '看長條圖「' + th.title + '」回答：';
    const V = c.vals;
    if (c.kind === 'double') {
      const ask = pickAsk(rng, st, ['read', 'diff', 'sum', 'most']);
      const i = rng.int(0, c.cats.length - 1);
      const [s1, s2] = th.series;
      if (ask === 'read') { const second = rng.chance(0.5); return fill(head + c.cats[i] + '的' + (second ? s2 : s1) + '有多少' + u + '？', [String(second ? c.vals2[i] : V[i])], u, '先看顏色找到' + (second ? s2 : s1) + '的長條，每一小格代表 ' + c.step + ' ' + u + '，所以是 ' + (second ? c.vals2[i] : V[i]) + ' ' + u + '。', extra); }
      if (ask === 'diff') { const d = Math.abs(V[i] - c.vals2[i]); const more = V[i] > c.vals2[i] ? s1 : s2; return fill(head + c.cats[i] + '的' + s1 + '和' + s2 + '相差多少' + u + '？', [String(d)], u, s1 + ' ' + V[i] + '、' + s2 + ' ' + c.vals2[i] + '，' + more + '比較多，相差 ' + d + ' ' + u + '。', extra); }
      if (ask === 'sum') return fill(head + c.cats[i] + s1 + '和' + s2 + '一共有多少' + u + '？', [String(V[i] + c.vals2[i])], u, V[i] + ' ＋ ' + c.vals2[i] + ' ＝ ' + (V[i] + c.vals2[i]) + ' ' + u + '。', extra);
      const tot = V.map((x, k) => x + c.vals2[k]);
      const mx = Math.max(...tot);
      if (tot.filter((x) => x === mx).length > 1) { st.used.pop(); st.used.push('most'); return fill(head + c.cats[i] + '的' + s1 + '有多少' + u + '？', [String(V[i])], u, '每一小格代表 ' + c.step + ' ' + u + '，所以是 ' + V[i] + ' ' + u + '。', extra); }
      return pick(head + s1 + '和' + s2 + '合起來，哪一個最多？', choice(rng, c.cats[tot.indexOf(mx)], c.cats.filter((_, k) => k !== tot.indexOf(mx))), c.cats.map((x, k) => x + ' ' + tot[k]).join('、') + '，' + c.cats[tot.indexOf(mx)] + '最多。', extra);
    }
    if (c.kind === 'broken') {
      const ask = pickAsk(rng, st, ['read', 'symbol', 'twice']);
      const i = rng.int(0, c.cats.length - 1);
      if (ask === 'read') return fill(head + c.cats[i] + '有多少' + u + '？', [String(V[i])], u, '縱軸從 ' + c.start + ' 開始（下面用 ≈ 省略），每一小格代表 ' + c.step + ' ' + u + '，所以是 ' + V[i] + ' ' + u + '。', extra);
      if (ask === 'symbol') return pick(head + '縱軸下面的「≈」叫做什麼？為什麼要畫它？', fixed(['省略符號，下面的部分省略不畫', '等於符號，表示每一條都一樣多', '波浪線，表示數量在變多', '刪除線，表示畫錯了'], '省略符號，下面的部分省略不畫'), '每一個數量都超過 ' + c.start + '，' + c.start + ' 以下省略不畫，用「≈」省略符號表示，長條圖才不會太高。', extra);
      const [ia, ib] = c.twice;
      return pick(head + c.cats[ia] + '的長條看起來是' + c.cats[ib] + '的 2 倍高，' + c.cats[ia] + '的' + th.what + '也是' + c.cats[ib] + '的 2 倍嗎？',
        fixed(['是，長條高 2 倍，數量就是 2 倍', '不是，因為縱軸沒有從 0 開始', '不一定，要看顏色'], '不是，因為縱軸沒有從 0 開始'),
        c.cats[ia] + ' ' + V[ia] + ' ' + u + '、' + c.cats[ib] + ' ' + V[ib] + ' ' + u + '，不是 2 倍。縱軸從 ' + c.start + ' 開始，長條只畫出超過 ' + c.start + ' 的部分，所以不能只看高度。', extra);
    }
    const ask = pickAsk(rng, st, ['read', 'step', 'diff', 'sum2', 'most', 'least', 'total']);
    const i = rng.int(0, c.cats.length - 1);
    const mx = Math.max(...V), mn = Math.min(...V);
    if (ask === 'read') return fill(head + c.cats[i] + '有多少' + u + '？', [String(V[i])], u, '縱軸每一小格代表 ' + c.step + ' ' + u + '，' + c.cats[i] + '的長條有 ' + (V[i] / c.step) + ' 格，是 ' + V[i] + ' ' + u + '。', extra);
    if (ask === 'step') return fill(head + '縱軸每一小格代表多少' + u + '？', [String(c.step)], u, '看縱軸上寫的數字，相鄰兩條線差 ' + c.step + '，所以每一小格代表 ' + c.step + ' ' + u + '。', extra);
    if (ask === 'diff') return fill(head + '最多的和最少的相差多少' + u + '？', [String(mx - mn)], u, '最多是' + c.cats[V.indexOf(mx)] + ' ' + mx + '，最少是' + c.cats[V.indexOf(mn)] + ' ' + mn + '，相差 ' + mx + ' － ' + mn + ' ＝ ' + (mx - mn) + ' ' + u + '。', extra);
    if (ask === 'sum2') { const j = (i + 1 + rng.int(0, c.cats.length - 2)) % c.cats.length; return fill(head + c.cats[i] + '和' + c.cats[j] + '合起來有多少' + u + '？', [String(V[i] + V[j])], u, V[i] + ' ＋ ' + V[j] + ' ＝ ' + (V[i] + V[j]) + ' ' + u + '。', extra); }
    if (ask === 'most') return pick(head + '哪一個的' + th.what + '最多？', choice(rng, c.cats[V.indexOf(mx)], c.cats.filter((x) => x !== c.cats[V.indexOf(mx)])), '長條最高的是' + c.cats[V.indexOf(mx)] + '（' + mx + ' ' + u + '）。', extra);
    if (ask === 'least') return pick(head + '哪一個的' + th.what + '最少？', choice(rng, c.cats[V.indexOf(mn)], c.cats.filter((x) => x !== c.cats[V.indexOf(mn)])), '長條最矮的是' + c.cats[V.indexOf(mn)] + '（' + mn + ' ' + u + '）。', extra);
    const tot = V.reduce((s, x) => s + x, 0);
    return fill(head + '全部合起來一共有多少' + u + '？', [String(tot)], u, V.join(' ＋ ') + ' ＝ ' + tot + ' ' + u + '。', extra);
  },

  /** 折線圖：讀數值、上升／下降／不變、變化最大的時段、平均、雙折線相差 */
  'g4-line-chart'(rng, cfg) {
    const st = sharedChart(cfg, 'line', makeLine, rng);
    const c = st.c, th = c.th, u = th.unit, Lb = th.labels, V = c.vals;
    const extra = { image: lineImage(c), widePic: true, noRace: true };
    const head = '看折線圖「' + th.title + '」回答：';
    const i = rng.int(0, Lb.length - 1);
    if (c.kind === 'double') {
      const [s1, s2] = th.series;
      const ask = pickAsk(rng, st, ['read', 'diff', 'more', 'gap']);
      if (ask === 'read') { const second = rng.chance(0.5); const val = second ? c.vals2[i] : V[i]; return fill(head + Lb[i] + (second ? s2 : s1) + '的' + th.what + '是幾度？', [String(val)], u, '先看線的樣子找到' + (second ? s2 : s1) + '（' + (second ? '虛線' : '實線') + '），' + Lb[i] + '那一點是 ' + val + ' 度。', extra); }
      if (ask === 'diff') { const d = Math.abs(V[i] - c.vals2[i]); return fill(head + Lb[i] + s1 + '和' + s2 + '的' + th.what + '相差幾度？', [String(d)], u, s1 + ' ' + V[i] + ' 度、' + s2 + ' ' + c.vals2[i] + ' 度，相差 ' + d + ' 度。', extra); }
      if (ask === 'more') { const hi = V[i] > c.vals2[i] ? s1 : s2; return pick(head + Lb[i] + '哪一個地方比較熱？', fixed([s1, s2, '一樣熱'], hi), Lb[i] + s1 + ' ' + V[i] + ' 度、' + s2 + ' ' + c.vals2[i] + ' 度，' + hi + '比較熱。', extra); }
      const g = V.map((x, k) => Math.abs(x - c.vals2[k]));
      const mx = Math.max(...g);
      if (g.filter((x) => x === mx).length > 1) { const d = Math.abs(V[i] - c.vals2[i]); return fill(head + Lb[i] + s1 + '和' + s2 + '的' + th.what + '相差幾度？', [String(d)], u, s1 + ' ' + V[i] + ' 度、' + s2 + ' ' + c.vals2[i] + ' 度，相差 ' + d + ' 度。', extra); }
      return pick(head + '哪一個月兩地的' + th.what + '相差最多？', choice(rng, Lb[g.indexOf(mx)], Lb.filter((_, k) => k !== g.indexOf(mx))), '兩條線離得最遠的是 ' + Lb[g.indexOf(mx)] + '，相差 ' + mx + ' 度。', extra);
    }
    const ask = pickAsk(rng, st, ['read', 'trend', 'change', 'avg']);
    if (ask === 'read') return fill(head + Lb[i] + '的' + th.what + '是多少' + u + '？', [String(V[i])], u, '找到' + Lb[i] + '那一點，往左看縱軸' + (c.start ? '（從 ' + c.start + ' 開始，下面用 ≈ 省略）' : '') + '，是 ' + V[i] + ' ' + u + '。', extra);
    if (ask === 'trend') {
      const j = rng.int(0, Lb.length - 2);
      const d = V[j + 1] - V[j];
      const right = d > 0 ? '上升' : d < 0 ? '下降' : '不變';
      return pick(head + '從' + Lb[j] + '到' + Lb[j + 1] + '，' + th.what + '是上升、下降還是不變？', fixed(['上升', '下降', '不變'], right), Lb[j] + ' ' + V[j] + '、' + Lb[j + 1] + ' ' + V[j + 1] + '，線往' + (d > 0 ? '上' : d < 0 ? '下' : '旁邊平平的') + '，是' + right + '。', extra);
    }
    if (ask === 'change') {
      const ds = V.slice(1).map((x, k) => Math.abs(x - V[k]));
      const mx = Math.max(...ds);
      const names = Lb.slice(1).map((x, k) => Lb[k] + '到' + x);
      if (ds.filter((x) => x === mx).length === 1 && mx > 0) {
        const at = ds.indexOf(mx);
        const opts = rng.shuffle(names.filter((_, k) => k !== at)).slice(0, 3);
        return pick(head + '哪兩個相鄰的' + th.time + '之間，' + th.what + '變化最大？', choice(rng, names[at], opts), '線最斜的那一段變化最大：' + names[at] + '相差 ' + mx + ' ' + u + '。', extra);
      }
    }
    const j = rng.int(0, Lb.length - 3);
    const s3 = V[j] + V[j + 1] + V[j + 2];
    if (s3 % 3 === 0) return fill(head + Lb[j] + '、' + Lb[j + 1] + '、' + Lb[j + 2] + '這 3 個' + th.time + '，平均' + th.what + '是多少' + u + '？', [String(s3 / 3)], u, '先合起來：' + V[j] + ' ＋ ' + V[j + 1] + ' ＋ ' + V[j + 2] + ' ＝ ' + s3 + '，再平分成 3 份：' + s3 + ' ÷ 3 ＝ ' + (s3 / 3) + ' ' + u + '。', extra);
    const mx = Math.max(...V), mn = Math.min(...V);
    return fill(head + th.what + '最多和最少相差多少' + u + '？', [String(mx - mn)], u, '最高的點是 ' + mx + '，最低的點是 ' + mn + '，相差 ' + (mx - mn) + ' ' + u + '。', extra);
  },
};

/** 畫長條圖時每小格代表多少最適合（不用圖） */
function barStepChoice(rng) {
  const th = rng.pick(BAR_THEMES);
  const scale = rng.pick([1, 10, 100]);
  const vals = th.cats.slice(0, 4).map(() => rng.int(8, 58) * scale);
  const mx = Math.max(...vals);
  const pool = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter((x) => x >= scale / 10 && x <= scale * 100);
  const okStep = pool.find((x) => Math.ceil(mx / x) <= 12);
  if (!okStep) retry();
  const idx = pool.indexOf(okStep);
  const smaller = pool.slice(Math.max(0, idx - 2), idx);
  const bigger = pool.slice(idx + 1, idx + 3);
  const opts = [...smaller, ...bigger].slice(0, 3).map((x) => x + ' ' + th.unit);
  if (opts.length < 2) retry();
  return pick(
    '統計表「' + th.title + '」：' + th.cats.slice(0, 4).map((x, k) => x + ' ' + vals[k] + ' ' + th.unit).join('、') + '。畫長條圖時，縱軸最多只能畫 12 小格，又要畫得越清楚越好（每小格代表的數越小越清楚），每一小格代表多少最適合？',
    choice(rng, okStep + ' ' + th.unit, opts),
    '最多的是 ' + mx + ' ' + th.unit + '。每小格 ' + okStep + ' 要畫 ' + Math.ceil(mx / okStep) + ' 格，沒有超過 12 格' + (smaller.length ? '；每小格 ' + smaller[smaller.length - 1] + ' 要畫 ' + Math.ceil(mx / smaller[smaller.length - 1]) + ' 格，太多了' : '') + '。所以選 ' + okStep + ' ' + th.unit + '。',
    { noRace: true }
  );
}

/** 被咖啡滴到看不見的統計表，推回來 */
function spillTable(rng) {
  const d = rng.int(2, 6), x = rng.int(2, 6), a = rng.int(x + 1, 12), b = rng.int(x + 1, 12);
  const T = a + b + x + (x + d);
  return fill(
    '全班 ' + T + ' 人投票選最想當的職業，統計表上有兩格被咖啡滴到看不見：醫生 ' + a + ' 人、運動員 ' + b + ' 人、老師（看不見）、網紅（看不見）。已知網紅比老師多 ' + d + ' 人，老師有幾人？',
    [String(x)], '人',
    '先算老師和網紅一共幾人：' + T + ' － ' + a + ' － ' + b + ' ＝ ' + (2 * x + d) + '。網紅比老師多 ' + d + ' 人，先拿掉多的 ' + d + ' 人：' + (2 * x + d) + ' － ' + d + ' ＝ ' + (2 * x) + '，剩下兩人一樣多：' + (2 * x) + ' ÷ 2 ＝ ' + x + ' 人。',
    { noRace: true }
  );
}

/** 第 6～10 單元全部題型 */
export const MATH_G4_FINAL_TYPES = { ...divUnit, ...triUnit, ...parenUnit, ...decUnit, ...chartUnit };
