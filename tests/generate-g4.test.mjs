// 用 Node 跑：node tests/generate-g4.test.mjs
// 獨立檢查四年級上學期出題模組（engine/generators/math-g4.js）：
//   1. 格式合格（選擇題剛好一個正確、選項不重複、填答有答案、沒有怪字）
//   2. 從題目文字把算式讀出來，另外獨立重算答案驗證
//   3. 妹妹四上 18 個關卡檔都讀得到、題數對、同一關不重複
//   4. 第 6～10 單元（2026-12-17）：每種題型從題目文字（統計圖從圖的座標）另外重算答案、兩步驟題先選併式再填答案
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRng } from '../engine/rng.js';
import { registerTypes, generateQuestion, checkQuestion, questionKey, parseMake, makeCount, materialize, hasType, mixLevel } from '../engine/generate.js';
import { MATH_G4_TYPES } from '../engine/generators/math-g4.js';
import { MATH_G4_FINAL_TYPES, readDec } from '../engine/generators/math-g4-u6u10.js';
import { loadBanks } from '../engine/words.js';
import { isCorrect } from '../engine/quiz.js';
import { loadLevels } from '../engine/levels.js';

registerTypes(MATH_G4_TYPES);

const N = Number(process.env.N || 1500);
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}
const root = fileURLToPath(new URL('../', import.meta.url));
const cfg = JSON.parse(await readFile(root + 'config/generators/math-g4.json', 'utf8'));

for (const type of Object.keys(MATH_G4_TYPES)) {
  test(`${type}：${N} 題都合格、答案重算一致`, () => {
    const rng = createRng(40401);
    const seen = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, cfg);
      const bad = checkQuestion(q);
      assert.equal(bad, '', `第 ${i} 題：${bad}\n${q.text}`);
      seen.add(questionKey(q));

      if (q.type === '填答') {
        for (const a of q.answers) assert.ok(isCorrect(q, a), `標準答案判錯：${a}｜${q.text}`);
      }
      if (type === 'g4-bignum-word') {
        const m = q.text.match(/(\d+) [元本人工個].*?比.*?(少|多) (\d+) 萬(?: (\d+))?/);
        const base = Number(m[1]);
        const diff = Number(m[3]) * 10000 + (m[4] ? Number(m[4]) : 0);
        const want = m[2] === '少' ? base + diff : base - diff;
        assert.equal(Number(q.answers[0]), want, q.text);
      }
      if (type === 'g4-bignum-compare') {
        const m = q.text.match(/(\d+) 個千萬 ＋ (\d+) 個十萬 ○ (\d+)/);
        const L = Number(m[1]) * 10000000 + Number(m[2]) * 100000;
        const R = Number(m[3]);
        const want = L > R ? '大於（＞）' : L < R ? '小於（＜）' : '等於（＝）';
        assert.equal(q.options.find((o) => o.correct).text, want, q.text);
      }
      if (type === 'g4-mul-zeros') {
        const m = q.text.match(/「(\d+) × (\d+)」/);
        let p = Number(m[1]) * Number(m[2]), z = 0;
        while (p > 0 && p % 10 === 0) { z++; p /= 10; }
        assert.equal(q.options.find((o) => o.correct).text, z + ' 個', q.text);
      }
      if (type === 'g4-angle-special' && q.type === '填答') {
        const m = q.text.match(/(\d+) 度/);
        const a = Number(m[1]);
        const want = q.text.includes('直角') ? 90 - a : 180 - a;
        assert.equal(Number(q.answers[0]), want, q.text);
      }
      if (type === 'g4-km-calc') {
        if (q.text.includes('－')) {
          const m = q.text.match(/(\d+) 公里 (\d+) 公尺 － (\d+) 公尺/);
          const want = Number(m[1]) * 1000 + Number(m[2]) - Number(m[3]);
          assert.equal(Number(q.answers[0]), want, q.text);
        } else {
          const m = q.text.match(/全長 (\d+) 公里.*?甲走了 (\d+) 公里 (\d+) 公尺，乙走了 (\d+) 公尺/);
          const want = Number(m[1]) * 1000 - (Number(m[2]) * 1000 + Number(m[3]) + Number(m[4]));
          assert.equal(Number(q.answers[0]), want, q.text);
        }
      }
      if (type === 'g4-div3-zeros') {
        if (q.type === '選擇') {
          const m = q.text.match(/「(\d+) ÷ (\d+)」/);
          const q0 = Number(m[1]) / Number(m[2]);
          for (const o of q.options) {
            const [x, y] = o.text.split(' ÷ ').map(Number);
            assert.equal(o.correct, Math.abs(x / y - q0) < 1e-9, q.text + ' | ' + o.text);
          }
        } else if (q.text.includes(' ÷ ')) {
          const m = q.text.match(/(\d+) ÷ (\d+)/);
          assert.equal(Number(q.answers[0]), Number(m[1]) / Number(m[2]), q.text);
        } else {
          const m = q.text.match(/(\d+) (?:公分|公克|毫升).*?每 (\d+) /);
          const D = Number(m[1]), d = Number(m[2]);
          const want = q.text.includes('剩下') ? D % d : Math.floor(D / d);
          assert.equal(Number(q.answers[0]), want, q.text);
        }
      }
    }
    assert.ok(seen.size > 15, '題目變化太少：' + seen.size);
  });
}

const { levels, errors } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const g4Levels = levels.filter((l) => l.meta.kid === '妹妹' && l.meta.grade === '四上' && l.meta.subject === '數學');
test('四上關卡檔：都讀得到，題型都存在且不重複', () => {
  assert.deepEqual(errors, []);
  assert.equal(g4Levels.length, 18);
  for (const l of g4Levels) {
    for (const { type } of parseMake(l.meta.make)) assert.ok(hasType(type), l.file + ' 題型不存在：' + type);
    for (let s = 1; s <= 20; s++) {
      const m = materialize(l, { seed: s, cfg });
      assert.equal(m.questions.length, makeCount(l.meta.make), l.meta.id);
      assert.equal(new Set(m.questions.map(questionKey)).size, m.questions.length, l.meta.id + ' 有重複題');
    }
  }
});

// ===================================================================
// 第 6～10 單元（2026-12-17）：每種題型另外重算答案
// ===================================================================
const FINAL = Object.keys(MATH_G4_FINAL_TYPES);
const correctOf = (q) => q.options.find((o) => o.correct).text;
const num = (s) => Number(String(s).replace(/,/g, ''));
const H = (s) => Math.round(Number(s) * 100); // 小數 → 幾個 0.01

/** 算式求值：數字、＋－×÷、括號（×÷ 先算） */
function evalExpr(src) {
  const toks = String(src).replace(/\s+/g, '').match(/\d+|[＋－×÷()]/g);
  let i = 0;
  const atom = () => { const t = toks[i++]; if (t === '(') { const v = sum(); i++; return v; } return Number(t); };
  const prod = () => { let v = atom(); while (toks[i] === '×' || toks[i] === '÷') { const op = toks[i++]; const b = atom(); v = op === '×' ? v * b : v / b; } return v; };
  const sum = () => { let v = prod(); while (toks[i] === '＋' || toks[i] === '－') { const op = toks[i++]; const b = prod(); v = op === '＋' ? v + b : v - b; } return v; };
  return sum();
}

/** 從 data URI 讀回圖上的字、長條、點 */
function readSvg(uri) {
  assert.ok(uri.startsWith('data:image/svg+xml;charset=utf-8,'), '圖要是 data URI');
  const svg = decodeURIComponent(uri.slice(uri.indexOf(',') + 1));
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), 'SVG 要完整');
  const texts = [...svg.matchAll(/<text x='([\d.-]+)' y='([\d.-]+)'[^>]*>([^<]*)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], s: m[3] }));
  const rects = [...svg.matchAll(/<rect x='([\d.]+)' y='([\d.]+)' width='([\d.]+)' height='([\d.]+)' fill='(#5b8def|#f28b82)'\/>/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], c: m[5] }));
  const dots = [...svg.matchAll(/<circle cx='([\d.]+)' cy='([\d.]+)' r='3.5' fill='(#[0-9a-f]+)'\/>/g)].map((m) => ({ x: +m[1], y: +m[2], c: m[3] }));
  // 縱軸刻度（靠右對齊、在軸的左邊）：用最上面和最下面的刻度換算高度 → 數值（有省略符號時，最下面的 0 不在刻度上）
  const broken = svg.includes('≈');
  const ticks = texts.filter((t) => Math.abs(t.x - 43) < 0.5 && /^\d+$/.test(t.s) && !(broken && t.s === '0')).map((t) => ({ v: +t.s, y: t.y - 4 })).sort((a, b) => a.y - b.y);
  const t1 = ticks[0], t2 = ticks[ticks.length - 1];
  const valueAt = (y) => t1.v + ((y - t1.y) / (t2.y - t1.y)) * (t2.v - t1.v);
  const near = (y, v) => Math.abs(valueAt(y) - v) < Math.abs(t1.v - t2.v) / 60; // 圖上座標取到 0.1，允許不到 1/4 格的誤差
  return { svg, texts, rects, dots, valueAt, near };
}

for (const type of FINAL) {
  test(`${type}：答案另外重算一致`, () => {
    const rng = createRng(61217);
    for (let i = 0; i < 800; i++) {
      const cfg = i % 2 ? {} : { _batch: {}, _batchCount: 3 };
      const q = generateQuestion(type, rng, cfg);
      const t = q.text;
      const ans = q.type === '填答' ? q.answers[0] : correctOf(q);
      if (q.image) assert.ok(q.noRace, '有圖的題目不進搶答賽：' + t);
      if (type === 'g4-div-long') {
        const m = t.match(/(\d+) ÷ (\d+)，(餘數|商)/);
        const [n, d] = [+m[1], +m[2]];
        assert.equal(num(ans), m[3] === '商' ? Math.floor(n / d) : n % d, t);
      }
      if (type === 'g4-div-word') {
        let m, want;
        if ((m = t.match(/有 (\d+) \S+?，每 (\d+) \S+?裝成一\S，(?:裝完後)?(還剩|最多)/))) want = m[3] === '還剩' ? +m[1] % +m[2] : Math.floor(+m[1] / +m[2]);
        else if ((m = t.match(/有 (\d+) 人.*?最多坐 (\d+) 人/))) want = Math.ceil(+m[1] / +m[2]);
        else if ((m = t.match(/帶 (\d+) 元去買每\S (\d+) 元/))) want = Math.floor(+m[1] / +m[2]);
        else if ((m = t.match(/(\d+) 公尺長的彩帶，每 (\d+) 公分/))) want = Math.floor((+m[1] * 100) / +m[2]);
        else if ((m = t.match(/(\d+) (?:元|張貼紙)，是弟弟的 (\d+) 倍/))) want = +m[1] / +m[2];
        else { m = t.match(/把 (\d+) 本新書平分給 (\d+) 個班級/); want = t.includes('還剩') ? +m[1] % +m[2] : Math.floor(+m[1] / +m[2]); }
        assert.equal(num(ans), want, t);
      }
      if (type === 'g4-div-compare') {
        if (t.startsWith('比大小')) {
          const m = t.match(/比大小：(\d+) ÷ (\d+) ○ (\d+) ÷ (\d+)/);
          const d = Math.sign(+m[1] * +m[4] - +m[3] * +m[2]);
          assert.equal(ans, d > 0 ? '大於（＞）' : d < 0 ? '小於（＜）' : '等於（＝）', t);
        } else {
          const m = t.match(/「(\d+) ÷ (\d+)」/);
          const base = +m[1] / +m[2];
          for (const o of q.options) assert.equal(o.correct, Math.abs(evalExpr(o.text) - base) > 1e-9, t + '｜' + o.text);
        }
      }
      if (type === 'g4-div-best') {
        let m;
        if ((m = t.match(/□(\d+) ÷ (\d+) 的商是(三|二)位數，□ 裡最(小|大)/))) {
          const ds = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((D) => { const qn = Math.floor((D * 1000 + +m[1]) / +m[2]); return m[3] === '三' ? qn >= 100 && qn < 1000 : qn >= 10 && qn < 100; });
          assert.equal(num(ans), m[4] === '小' ? Math.min(...ds) : Math.max(...ds), t);
        } else if ((m = t.match(/有 (\d+) 片餅乾.*?小杯 (\d+) 片賣 (\d+) 元、中杯 (\d+) 片賣 (\d+) 元、大杯 (\d+) 片賣 (\d+) 元/))) {
          const T = +m[1];
          const money = [[+m[2], +m[3]], [+m[4], +m[5]], [+m[6], +m[7]]].map(([n, p]) => Math.floor(T / n) * p);
          assert.equal(ans, ['小杯', '中杯', '大杯'][money.indexOf(Math.max(...money))], t);
        } else if ((m = t.match(/晴天超市 (\d+) 瓶果汁賣 (\d+) 元，彩虹超市 (\d+) 瓶.*?賣 (\d+) 元/))) {
          assert.equal(ans, +m[2] / +m[1] < +m[4] / +m[3] ? '晴天超市' : '彩虹超市', t);
        } else {
          m = t.match(/用 (\d+) 元買了 (\d+) 箱.*?每箱有 (\d+) 朵/);
          assert.equal(num(ans), +m[1] / (+m[2] * +m[3]), t);
        }
      }
      if (type === 'g4-tri-kind' || (type === 'g4-tri-tf' && /三個角是 \d+ 度/.test(t))) {
        let m;
        if ((m = t.match(/三個角(?:分別)?是 (\d+) 度、(\d+) 度、(\d+) 度/))) {
          const a = [+m[1], +m[2], +m[3]];
          assert.equal(a[0] + a[1] + a[2], 180, t);
          const mx = Math.max(...a);
          const kind = mx === 90 ? '直角三角形' : mx > 90 ? '鈍角三角形' : '銳角三角形';
          if (type === 'g4-tri-kind') assert.equal(ans, kind, t);
          else assert.equal(ans, t.endsWith('它是' + kind + '。') ? '對（○）' : '錯（×）', t);
        } else if ((m = t.match(/三條邊分別是 (\d+) 公分、(\d+) 公分、(\d+) 公分/))) {
          const n = new Set([+m[1], +m[2], +m[3]]).size;
          assert.equal(ans, n === 1 ? '正三角形' : n === 2 ? '等腰三角形' : '三邊都不一樣長的三角形', t);
        } else if ((m = t.match(/一個底角是 (\d+) 度/))) assert.equal(num(ans), +m[1], t);
        else if ((m = t.match(/兩條腰都是 (\d+) 公分，底邊是 (\d+) 公分/))) assert.equal(num(ans), 2 * m[1] + +m[2], t);
        else if ((m = t.match(/正三角形的周長是 (\d+) 公分/))) assert.equal(num(ans), m[1] / 3, t);
        else if ((m = t.match(/正三角形的一條邊是 (\d+) 公分/))) assert.equal(num(ans), 3 * m[1], t);
        else if ((m = t.match(/等腰三角形的周長是 (\d+) 公分，底邊是 (\d+) 公分/))) assert.equal(num(ans), (m[1] - m[2]) / 2, t);
        else if (t.includes('正三角形的每一個角')) assert.equal(ans, '60');
        else assert.equal(ans, '45', t);
      }
      if (type === 'g4-tri-cong') {
        const mp = t.match(/A 點的對應點是 ([DEF]) 點，B 點的對應點是 ([DEF]) 點/);
        const map = { A: mp[1], B: mp[2] };
        map.C = ['D', 'E', 'F'].find((x) => x !== map.A && x !== map.B);
        const back = Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k]));
        const ln = t.match(/AB＝(\d+) 公分、BC＝(\d+) 公分、CA＝(\d+) 公分/);
        const len = { AB: +ln[1], BC: +ln[2], CA: +ln[3] };
        const ag = t.match(/∠A＝(\d+) 度、∠B＝(\d+) 度、∠C＝(\d+) 度/);
        const ang = { A: +ag[1], B: +ag[2], C: +ag[3] };
        assert.equal(ang.A + ang.B + ang.C, 180, t);
        const ask = t.slice(t.lastIndexOf('；'));
        let m;
        if ((m = ask.match(/∠([ABC]) 的對應角/))) assert.equal(ans, '∠' + map[m[1]], t);
        else if ((m = ask.match(/邊 ([ABC])([ABC]) 的對應邊/))) assert.equal(ans, '邊 ' + [map[m[1]], map[m[2]]].sort().join(''), t);
        else if ((m = ask.match(/邊 ([DEF])([DEF]) 是幾公分/))) {
          const p = back[m[1]], r = back[m[2]];
          assert.equal(num(ans), len[p + r] ?? len[r + p], t);
        } else if ((m = ask.match(/∠([DEF]) 是幾度/))) assert.equal(num(ans), ang[back[m[1]]], t);
        else if (ask.includes('C 點的對應點')) assert.equal(ans, map.C + ' 點', t);
        else { const mx = Math.max(ang.A, ang.B, ang.C); assert.equal(ans, mx === 90 ? '直角三角形' : mx > 90 ? '鈍角三角形' : '銳角三角形', t); }
      }
      if (type === 'g4-paren-pick') {
        let m;
        if ((m = t.match(/^先算 (.+?) ＝ (\d+)，再算 (.+?) ＝ (\d+)。/))) {
          assert.equal(evalExpr(m[1]), +m[2], t);
          assert.equal(evalExpr(m[3]), +m[4], t);
          assert.equal(evalExpr(ans), +m[4], t + '｜' + ans);
          assert.ok(ans.includes('(' + m[1] + ')'), '先算的要加括號：' + ans);
          for (const o of q.options.filter((x) => !x.correct)) assert.ok(!o.text.includes('(' + m[1] + ')') || evalExpr(o.text) !== +m[4], '錯的選項不能也對：' + o.text);
        } else if ((m = t.match(/^算式「(.+)」要先算/))) {
          assert.equal(ans, '先算 ' + m[1].match(/\(([^)]+)\)/)[1], t);
        } else {
          m = t.match(/^算算看：(.+) ＝ ？/);
          assert.equal(num(ans), evalExpr(m[1]), t);
        }
      }
      if (type === 'g4-expr-match') {
        const exprShown = (t.match(/「(.+)」/) || [])[1] || ans;
        const v = evalExpr(exprShown);
        assert.ok(Number.isInteger(v) && v > 0, '算式要算得出整數：' + exprShown);
        assert.ok(q.tip.includes('＝ ' + v) || q.tip.includes('答案是 ' + v), t);
      }
      if (type === 'g4-two-step') {
        const e = q.type === '選擇' ? ans : q.tip.match(/併式：(.+?) ＝/)[1];
        const v = num(q.type === '選擇' ? q.tip.match(/ ＝ (\d+)/)[1] : ans);
        assert.equal(evalExpr(e), v, t + '｜' + e);
        assert.ok(e.includes('('), '併式要有括號：' + e);
        if (q.type === '選擇') for (const o of q.options.filter((x) => !x.correct)) assert.ok(!o.text.includes('(') || evalExpr(o.text) !== v, '錯的選項不能也對：' + t + '｜' + o.text);
      }
      if (type === 'g4-dec-place') {
        let m;
        if ((m = t.match(/^(?:(\d+) 個 1)?(?:、| 和 )?(?:(\d+) 個 0\.1)?(?:、| 和 )?(?:(\d+) 個 0\.01)? (?:合起來)?是多少/))) {
          assert.equal(H(ans), (+m[1] || 0) * 100 + (+m[2] || 0) * 10 + (+m[3] || 0), t);
        } else if ((m = t.match(/^([\d.]+) 的百分位數字/))) assert.equal(ans, m[1].split('.')[1][1], t);
        else if ((m = t.match(/^([\d.]+) 是 \d+ 個 1、\d 個 0\.1 和幾個 0\.01/))) assert.equal(ans, m[1].split('.')[1][1], t);
        else if ((m = t.match(/^([\d.]+) 裡的「(\d)」在十分位/))) assert.equal(H(ans), +m[2] * 10, t);
        else if ((m = t.match(/^讀作「(.+)」的數/))) assert.equal(readDec(ans), m[1], t);
        else if ((m = t.match(/^([\d.]+) 要怎麼讀/))) assert.equal(ans, readDec(m[1]), t);
        else if ((m = t.match(/^(\d+) 公分是幾公尺/))) assert.equal(H(ans), +m[1], t);
        else if ((m = t.match(/^([\d.]+) 公尺是幾公分/))) assert.equal(num(ans), H(m[1]), t);
        else { m = t.match(/^(\d+) 公尺 (\d+) 公分是幾公尺/); assert.equal(H(ans), m[1] * 100 + +m[2], t); }
      }
      if (type === 'g4-dec-compare') {
        let m;
        const side = (s) => (s.includes('個 0.01') ? +s.match(/(\d+) 個/)[1] : s.includes('公分') ? parseInt(s, 10) : H(s.replace(' 公尺', '')));
        if ((m = t.match(/^比大小：(.+?) ○ (.+?)，/))) {
          const d = Math.sign(side(m[1]) - side(m[2]));
          assert.equal(ans, d > 0 ? '大於（＞）' : d < 0 ? '小於（＜）' : '等於（＝）', t);
        } else if ((m = t.match(/^(\d+)\/100 寫成小數/))) assert.equal(H(ans), +m[1], t);
        else if ((m = t.match(/^(\d+)\/10 寫成小數/))) assert.equal(H(ans), m[1] * 10, t);
        else if ((m = t.match(/^(\d+)又(\d+)\/100 寫成小數/))) assert.equal(H(ans), m[1] * 100 + +m[2], t);
        else if ((m = t.match(/^([\d.]+) ＝ (\d+)又□\/100/))) assert.equal(m[2] * 100 + num(ans), H(m[1]), t);
        else if ((m = t.match(/^照規律填填看：(.+)$/))) {
          const terms = m[1].split('、');
          const k = terms.indexOf('（　）');
          const known = terms.map((x, j) => (j === k ? null : H(x)));
          const a = known.find((x) => x != null), ia = known.indexOf(a);
          const b2 = known.find((x, j) => x != null && j > ia), ib = known.indexOf(b2);
          const step = (b2 - a) / (ib - ia);
          known.forEach((x, j) => { if (x != null) assert.equal(x, a + step * (j - ia), t); });
          assert.equal(H(ans), a + step * (k - ia), t);
        } else {
          m = t.match(/^(\d+)\.□(\d) ＜ ([\d.]+)，□ 裡最大/);
          const ok = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => m[1] * 100 + d * 10 + +m[2] < H(m[3]));
          assert.equal(num(ans), Math.max(...ok), t);
        }
      }
      if (type === 'g4-dec-addsub') {
        let m;
        if ((m = t.match(/^用直式算：([\d.]+) (＋|－) ([\d.]+) ＝/))) assert.equal(H(ans), m[2] === '＋' ? H(m[1]) + H(m[3]) : H(m[1]) - H(m[3]), t);
        else if ((m = t.match(/(\d+) 公分長的竹竿，鋸掉 ([\d.]+) 公尺/))) assert.equal(H(ans), +m[1] - H(m[2]), t);
        else if ((m = t.match(/跳了 ([\d.]+) 公尺，弟弟比哥哥多跳 (\d+) 公分/))) assert.equal(H(ans), H(m[1]) + +m[2], t);
        else if ((m = t.match(/家到書店 ([\d.]+) 公里、書店到公園 ([\d.]+) 公里；乙路線：家到郵局 ([\d.]+) 公里、郵局到公園 ([\d.]+) 公里/))) assert.equal(H(ans), Math.abs(H(m[1]) + H(m[2]) - H(m[3]) - H(m[4])), t);
        else { m = t.match(/到學校是 ([\d.]+) 公里/); assert.equal(H(ans), 2 * H(m[1]), t); }
      }
      if (type === 'g4-bar-chart' && t.includes('縱軸由下往上寫')) {
        const v = t.match(/寫 ([\d、]+)，/)[1].split('、').map(Number);
        assert.equal(num(ans), v[3] + (v[3] - v[2]), t);
      }
      if (type === 'g4-bar-chart' && q.image) {
        const g = readSvg(q.image);
        const m = t.match(/回答：(\S+?)有多少(\S)？$/);
        if (m && !/[的和]/.test(m[1])) {
          const lab = g.texts.find((x) => x.s === m[1] && x.y > 180);
          const bar = lab && g.rects.find((r) => Math.abs(r.x + r.w / 2 - lab.x) < 1);
          if (bar) assert.ok(g.near(bar.y, num(ans)), '長條的高度和答案一樣：' + t + '｜' + g.valueAt(bar.y));
        }
        assert.ok(g.rects.length >= 4, '長條圖要有長條');
      }
      if (type === 'g4-line-chart' && q.image) {
        const g = readSvg(q.image);
        const m = t.match(/回答：(\d+月|第\d週|星期.)的(.+?)是多少/);
        if (m) {
          const lab = g.texts.find((x) => x.s === m[1] && x.y > 180);
          const dot = g.dots.find((d) => Math.abs(d.x - lab.x) < 1);
          assert.ok(g.near(dot.y, num(ans)), '點的高度和答案一樣：' + t + '｜' + g.valueAt(dot.y));
        }
        assert.ok(g.dots.length >= 5, '折線圖要有點');
      }
      if (q.image && type.startsWith('g4-tri')) readSvg(q.image);
    }
  });
}

const FINAL_IDS = ['u6-01', 'u6-02', 'u6-03', 'u7-01', 'u7-02', 'u8-01', 'u8-02', 'u8-03', 'u9-01', 'u9-02', 'u9-03', 'u10-01', 'u10-02'].map((c) => 'mei-4a-math-' + c);
const finalLv = FINAL_IDS.map((id) => g4Levels.find((l) => l.meta.id === id));
const { banks: finalBanks, errors: finalBankErr } = await loadBanks(finalLv.filter(Boolean), root + 'content/words/', (p) => readFile(p, 'utf8'));

test('第 6～10 單元的關卡：13 關、有重點卡、兩步驟題先選併式再填答案、可以出綜合練習、有題目進搶答賽', () => {
  const ids0 = ['u6-01', 'u6-02', 'u6-03', 'u7-01', 'u7-02', 'u8-01', 'u8-02', 'u8-03', 'u9-01', 'u9-02', 'u9-03', 'u10-01', 'u10-02'].map((c) => 'mei-4a-math-' + c);
  const newLv = finalLv;
  assert.ok(newLv.every(Boolean), '13 關都在');
  assert.deepEqual(finalBankErr, []);
  const c2 = { ...cfg, banks: finalBanks };
  for (const l of newLv) {
    const m = materialize(l, { seed: 9, cfg: c2 });
    assert.ok(m.cards.length >= 7, l.meta.id + ' 重點卡至少 7 張');
    assert.ok(m.cards.every((c) => c.front && c.answer && c.tip), l.meta.id + ' 重點卡要有題目、答案、小提醒');
  }
  const two = newLv.find((l) => l.meta.id.endsWith('u8-03'));
  for (let s = 1; s <= 30; s++) {
    const qs = materialize(two, { seed: s, cfg: c2 }).questions;
    for (let k = 0; k < qs.length; k += 2) {
      assert.equal(qs[k].type, '選擇', '第 ' + (k + 1) + ' 題先選併式');
      assert.equal(qs[k + 1].type, '填答', '第 ' + (k + 2) + ' 題再填答案');
      assert.equal(qs[k + 1].text.split('（')[0], qs[k].text.replace('先選出正確的併式：', ''), '同一題：' + qs[k].text);
      assert.equal(evalExpr(correctOf(qs[k])), num(qs[k + 1].answers[0]), '選的併式算出來就是答案');
    }
  }
  for (const id of ['u7-02', 'u10-01', 'u10-02']) {
    const l = newLv.find((x) => x.meta.id.endsWith(id));
    const qs = materialize(l, { seed: 3, cfg: c2 }).questions.filter((q) => q.image);
    const imgs = new Set(qs.map((q) => q.image));
    assert.ok(imgs.size < qs.length, l.meta.id + ' 連續幾題看同一張圖');
  }
  const units = [...new Set(newLv.map((l) => l.meta.unit))].map((u) => ({ unit: u, levels: newLv.filter((l) => l.meta.unit === u) }));
  const mix = mixLevel(units, { count: 20, seed: 5, cfg: c2, meta: { id: 'mix' } });
  assert.equal(mix.questions.length, 20);
  assert.ok(mix.questions.every((q) => !checkQuestion(q)), '綜合練習的題目都合格');
  const raceable = newLv.filter((l) => materialize(l, { seed: 4, cfg: c2 }).questions.some((q) => q.type === '選擇' && !q.noRace));
  assert.ok(raceable.length >= 6, '至少 6 關有選擇題可以進搶答賽：' + raceable.length);
});

console.log(`四上數學出題模組：通過 ${passed} 項（每種題型 ${N} 題，共 ${Object.keys(MATH_G4_TYPES).length} 種）` + (process.exitCode ? '（有失敗）' : ''));
