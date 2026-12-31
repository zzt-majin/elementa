// 用 Node 跑：node tests/generate-g6.test.mjs
// 六上數學第 6～8 單元（期末考範圍，2026-12-17）：engine/generators/math-g6-u6u8.js
//   1. 每種題型出 N 題都合格（選擇題剛好一個正確、選項不重複、標準答案判得對、沒有長串小數）
//   2. 從題目文字（扇形、著色部分從圖的 data-* 數字）另外重算答案
//   3. 姐姐 10 個新關卡讀得到、有重點卡、算進期末考範圍、有題目進搶答賽、可以出綜合練習
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRng } from '../engine/rng.js';
import { generateQuestion, checkQuestion, materialize, mixLevel, parseMake, hasType } from '../engine/generate.js';
import { MATH_G6_FINAL_TYPES } from '../engine/generators/math-g6-u6u8.js';
import { loadBanks } from '../engine/words.js';
import { isCorrect } from '../engine/quiz.js';
import { loadLevels } from '../engine/levels.js';

const N = Number(process.env.N || 1200);
let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}
const root = fileURLToPath(new URL('../', import.meta.url));
const cfg = JSON.parse(await readFile(root + 'config/generators/math.json', 'utf8'));
const r2 = (x) => Math.round(x * 100) / 100;
const num = (s) => Number(String(s).replace(/[^\d.]/g, ''));
const right = (q) => q.options.find((o) => o.correct).text;
/** 讀圖上的 data-* 數字 */
function svgData(uri) {
  const svg = decodeURIComponent(uri.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), '圖要是完整的 SVG');
  const o = {};
  for (const m of svg.matchAll(/data-(\w+)='([^']*)'/g)) o[m[1]] = m[2];
  return o;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const frac = (deg) => { const g = gcd(deg, 360); return deg / g + '/' + 360 / g; };

for (const type of Object.keys(MATH_G6_FINAL_TYPES)) {
  test(`${type}：${N} 題都合格、答案重算一致`, () => {
    const rng = createRng(60601);
    let pics = 0;
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, cfg);
      assert.equal(checkQuestion(q), '', q.text);
      const all = q.text + q.tip + q.answers.join() + q.options.map((o) => o.text).join();
      assert.ok(!/\d\.\d{3,}/.test(all), '不能有長串小數：' + all);
      if (q.type === '填答') for (const a of q.answers) assert.ok(isCorrect(q, a), '標準答案判錯：' + a + '｜' + q.text);
      const t = q.text, ans = q.answers[0];
      let m;

      if (q.image) {
        pics++;
        assert.ok(q.noRace, '有圖的題目不進搶答賽');
        const d = svgData(q.image);
        if (d.angle) {
          const deg = +d.angle, r = num(d.r);
          if (d.blank === '1') assert.ok(t.includes('標的 ' + (360 - deg) + '°'), '圖上標的空白角和題目一樣：' + t);
          else if (type !== 'g6-sec-frac') assert.ok(t.includes('圓心角 ' + deg + '°'), '圖上的角和題目一樣：' + t);
          assert.ok(t.includes('半徑是 ' + r + ' 公分') || type === 'g6-sec-frac', '圖上的半徑和題目一樣：' + t);
          const arc = r2(r * 2 * 3.14 * deg / 360);
          if (type === 'g6-sec-arc') assert.equal(num(ans), arc, t);
          if (type === 'g6-sec-peri') assert.equal(num(ans), r2(arc + 2 * r), t);
          if (type === 'g6-sec-frac') assert.equal(num(ans), deg, t);
        }
        if (d.kind) {
          const k = d.kind;
          const want = k === 'semi' ? r2(+d.r * 3.14 + 2 * d.r)
            : k === 'quarter' ? r2(+d.r * 2 * 3.14 / 4 + 2 * d.r)
            : k === 'ring' ? r2(+d.R * 3.14 + +d.r * 3.14 + 2 * (d.R - d.r))
            : k === 'leaf' ? r2(+d.a * 2 * 3.14 / 4 * 2)
            : r2(+d.R * 2 * 3.14);
          assert.equal(num(ans), want, k + '：' + t);
        }
      }

      if (type === 'g6-sec-frac' && !q.image) {
        if ((m = t.match(/^圓心角是 (\d+)° 的扇形/))) assert.equal(right(q), frac(+m[1]), t);
        else { m = t.match(/^(\d+)\/(\d+) 圓/); assert.equal(num(ans), 360 / m[2] * m[1], t); }
      }
      if (type === 'g6-sec-peri' && !q.image) {
        if ((m = t.match(/直徑 (\d+) 公分的圓形.+平分成 (\d+)/))) assert.equal(num(ans), r2(m[1] * 3.14 / m[2] + +m[1]), t);
        else if ((m = t.match(/半徑 (\d+) 公分、圓心角 (\d+)°/))) assert.equal(num(ans), r2(m[1] * 2 * 3.14 * m[2] / 360 + 2 * m[1]), t);
        else { m = t.match(/圓心角 (\d+)° 的扇形，弧長是 ([\d.]+)/); assert.equal(r2(num(ans) * 2 * 3.14 * m[1] / 360), +m[2], t); }
      }
      if (type === 'g6-sec-unit') {
        assert.ok(right(q).startsWith('大約'), '正確答案要寫大約：' + t);
        if ((m = t.match(/操場一圈大約是 ([\d.]+) 公尺/))) assert.equal(right(q), '大約 ' + r2(m[1] / 3.14 / 2) + ' 公尺', t);
        if ((m = t.match(/轉動 (\d+) 圈大約是 ([\d.]+) 公尺/))) assert.equal(right(q), '大約 ' + r2(m[2] * 100 / m[1] / 3.14) + ' 公分', t);
      }
      if (type === 'g6-sim-corr') {
        if ((m = t.match(/是乙三角形的 ([\d./]+) 倍.+一條邊長 (\d+) 公分/))) {
          const k = m[1].includes('/') ? 1 / +m[1].split('/')[1] : +m[1];
          assert.equal(num(ans), r2(m[2] * k), t);
        }
        if ((m = t.match(/邊長 (\d+) 公分的正方形圖片，放大成 (\d+) 倍/))) assert.equal(num(ans), (m[1] * m[2]) ** 2, t);
        if ((m = t.match(/∠B 是 (\d+) 度/))) assert.equal(num(ans), +m[1], t);
        if ((m = t.match(/邊長 (\d+) 公分，甲圖形對應的邊長 (\d+) 公分/))) { const a = q.answers[0]; const v = a.includes('/') ? a.split('/')[0] / a.split('/')[1] : +a; assert.equal(r2(v), r2(m[2] / m[1]), t); }
      }
      if (type === 'g6-scale-form') {
        if ((m = t.match(/^比例尺 1：(\d+) 改成用比值/))) assert.equal(right(q), '1/' + m[1], t);
        if ((m = t.match(/^比例尺 1\/(\d+) 改成數線/))) {
          const [n, u] = right(q).split(' ');
          assert.equal(n * { 公分: 1, 公尺: 100, 公里: 100000 }[u], +m[1], t);
          for (const o of q.options.filter((x) => !x.correct)) {
            const [n2, u2] = o.text.split(' ');
            assert.notEqual(n2 * { 公分: 1, 公尺: 100, 公里: 100000 }[u2], +m[1], '錯的選項其實也對：' + o.text);
          }
        }
        if (t.includes('不是」比例尺')) assert.ok(/kg/.test(right(q)), t);
      }
      if (type === 'g6-scale-calc') {
        if ((m = t.match(/1：(\d+) 的地圖上，.+長 ([\d.]+) 公分，實際長是幾(公里|公尺)/))) assert.equal(num(ans), r2(m[1] * m[2] / (m[3] === '公里' ? 100000 : 100)), t);
        if ((m = t.match(/地圖上 (\d+) 公分的路，實際長 (\d+) 公尺/))) assert.equal(num(ans), m[2] * 100 / m[1], t);
        if ((m = t.match(/比例尺 1：(\d+) 畫地圖，實際長 (\d+) 公尺/))) assert.equal(num(ans), r2(m[2] * 100 / m[1]), t);
        if ((m = t.match(/「0—(\d+)m」（全長 (\d+) 公分）畫地圖，實際長 (\d+) 公尺/))) assert.equal(num(ans), r2(m[3] / (m[1] / m[2])), t);
        if ((m = t.match(/圖上長 ([\d.]+) 公分、寬 ([\d.]+) 公分，比例尺是「0—(\d+)m」（全長 5 公分）。實際的(長|寬)/))) assert.equal(num(ans), r2((m[4] === '長' ? m[1] : m[2]) * m[3] / 5), t);
      }
      if (type === 'g6-even') {
        if ((m = t.match(/有 (\d+) .*?，.+有 (\d+) .*?。.+要給.+多少/))) assert.equal(num(ans), (m[1] - m[2]) / 2, t);
        if ((m = t.match(/有 (\d+) [^，]*，.+給.+ (\d+) \S+後，兩人就一樣多。.+原來有多少/)) && !t.includes('一共')) assert.equal(num(ans), +m[1] + 2 * m[2], t);
        if ((m = t.match(/牛奶.+有 (\d+) 毫升牛奶，弟弟的杯子裡有 (\d+) 毫升/))) assert.equal(num(ans), (m[1] - m[2]) / 2, t);
      }
      if (type === 'g6-age' && (m = t.match(/大 (\d+) 歲，兩人的年齡和是 (\d+) 歲/))) {
        const big = (+m[2] + +m[1]) / 2;
        assert.ok([big, big - m[1]].includes(num(ans)), t);
      }
      if (type === 'g6-age' && (m = t.match(/大明比二林大 (\d+) 歲，二林比小陸大 (\d+) 歲，三人的年齡和是 (\d+) 歲/))) {
        const c = (m[3] - m[1] - 2 * m[2]) / 3;
        assert.ok([c, c + +m[2], c + +m[2] + +m[1], +m[1] + +m[2]].includes(num(ans)), t);
      }
      if (type === 'g6-sumdiff') {
        if ((m = t.match(/周長 (\d+) 公分的長方形，長比寬多 (\d+)/))) { const s = m[1] / 2, l = (s + +m[2]) / 2; assert.equal(num(ans), l * (s - l), t); }
        if ((m = t.match(/長和寬的和是 (\d+) 公分，長比寬多 (\d+)/))) { const l = (+m[1] + +m[2]) / 2; assert.equal(num(ans), l * (m[1] - l), t); }
        if ((m = t.match(/長 (\d+) 公尺、寬 (\d+) 公尺的長方形花圃/))) { const s = (+m[1] + +m[2]) / 2; assert.equal(num(ans), t.includes('面積') ? s * s : s, t); }
        if ((m = t.match(/大小兩數的和是 (\d+)，差是 (\d+)/))) assert.equal(+right(q), (m[1] - m[2]) / 2, t);
      }
      if (type === 'g6-gap-line' && (m = t.match(/長 (\d+) 公尺的直線步道(「兩側」|一側)，每隔 (\d+) 公尺.+，(頭尾兩端都要放|頭尾兩端都不放|起點不放、終點要放)/))) {
        const seg = m[1] / m[3];
        const per = { 頭尾兩端都要放: seg + 1, 頭尾兩端都不放: seg - 1, '起點不放、終點要放': seg }[m[4]];
        assert.equal(num(ans), per * (m[2] === '一側' ? 1 : 2), t);
      }
      if (type === 'g6-gap-line' && (m = t.match(/周長 (\d+) 公尺的圓形花圃周圍，每隔 (\d+)/))) assert.equal(num(ans), m[1] / m[2], t);
      if (type === 'g6-gap-cut') {
        if ((m = t.match(/鋸成 (\d+) 段，每鋸斷一次要 (\d+) 分鐘/))) assert.equal(num(ans), (m[1] - 1) * m[2], t);
        if ((m = t.match(/鋸成 (\d+) 段要 (\d+) 分鐘。.+鋸成 (\d+) 段/))) assert.equal(num(ans), m[2] / (m[1] - 1) * (m[3] - 1), t);
        if ((m = t.match(/敲 (\d+) 下要 (\d+) 秒。.+敲 (\d+) 下/))) assert.equal(num(ans), m[2] / (m[1] - 1) * (m[3] - 1), t);
        if ((m = t.match(/到 (\d+) 樓花了 (\d+) 秒。.+爬到 (\d+) 樓/))) assert.equal(num(ans), m[2] / (m[1] - 1) * (m[3] - 1), t);
        if ((m = t.match(/1 樓到 (\d+) 樓共有 (\d+) 階.+爬到 (\d+) 樓/))) assert.equal(num(ans), m[2] / (m[1] - 1) * (m[3] - 1), t);
      }
      if (type === 'g6-count') {
        if ((m = t.match(/從 (\d+) 位同學中選出正班長和副班長/))) assert.equal(num(ans), m[1] * (m[1] - 1), t);
        if ((m = t.match(/^(\d+) 個好朋友見面|有 (\d+) 支球隊|從 (\d+) 位同學中選出兩名值日生|準備了 (\d+) 種顏色/))) { const n = +(m[1] || m[2] || m[3] || m[4]); assert.equal(num(ans), n * (n - 1) / 2, t); }
        if ((m = t.match(/有 (\d+) 種\S+和 (\d+) 種\S+，選 1/))) assert.equal(right(q), m[1] * m[2] + ' 種', t);
        if ((m = t.match(/第 (\d+) 個，從後面數過來他排第 (\d+) 個/))) assert.equal(num(ans), +m[1] + +m[2] - 1, t);
      }
      if (type === 'g6-pattern') {
        if ((m = t.match(/編號 (\d+) 號在第幾組/))) {
          const at = [...t.matchAll(/第 (\d) 組：(\d+)、(\d+)……/g)].find((g) => (m[1] - g[2]) % (g[3] - g[2]) === 0);
          assert.equal(q.options.find((o) => o.correct).text, '第 ' + at[1] + ' 組', t);
        }
        if ((m = t.match(/每邊排 (\d+) 顆，一共/))) assert.equal(num(ans), 4 * m[1] - 4, t);
        if ((m = t.match(/排 (\d+) 個相連的正方形要幾根火柴/))) assert.equal(num(ans), 3 * m[1] + 1, t);
        if ((m = t.match(/排 (\d+) 個相連的正六邊形要幾根吸管/))) assert.equal(num(ans), 5 * m[1] + 1, t);
        if ((m = t.match(/併 (\d+) 張可以坐幾人/))) assert.equal(num(ans), 2 * m[1] + 2, t);
        if ((m = t.match(/第 1 排有 (\d+) 個，之後每一排都比前一排多 (\d+) 個。第 (\d+) 排/))) assert.equal(num(ans), +m[1] + m[2] * (m[3] - 1), t);
      }
    }
    if (['g6-sec-arc', 'g6-shade-peri'].includes(type)) assert.equal(pics, N, type + ' 每題都有圖');
  });
}

test('搶答賽（_race）：有選擇題問法的題型，只出可以搶答的選擇題', () => {
  const rng = createRng(777);
  for (const type of ['g6-sec-frac', 'g6-sec-unit', 'g6-sec-concept', 'g6-sim-corr', 'g6-scale-form', 'g6-scale-clear', 'g6-even', 'g6-age', 'g6-sumdiff', 'g6-pattern', 'g6-count']) {
    for (let i = 0; i < 300; i++) {
      const q = generateQuestion(type, rng, { ...cfg, _race: true });
      assert.ok(q.type === '選擇' && !q.noRace, type + ' 搶答賽要出選擇題：' + q.text);
    }
  }
});

// ---------- 關卡 ----------
const IDS = ['u6-01', 'u6-02', 'u6-03', 'u7-01', 'u7-02', 'u7-03', 'u8-01', 'u8-02', 'u8-03', 'u8-04'].map((c) => 'jie-6a-math-' + c);
const { levels, errors } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const lv = IDS.map((id) => levels.find((l) => l.meta.id === id));
const { banks, errors: bankErr } = await loadBanks(lv.filter(Boolean), root + 'content/words/', (p) => readFile(p, 'utf8'));

test('姐姐第 6～8 單元 10 關：讀得到、題型都有、重點卡、整關不重複', () => {
  assert.deepEqual(errors, []);
  assert.ok(lv.every(Boolean), '10 關都在：' + IDS.filter((id, i) => !lv[i]).join('、'));
  assert.deepEqual(bankErr, []);
  const c2 = { ...cfg, banks };
  const used = new Set();
  for (const l of lv) {
    assert.equal(l.meta.kid, '姐姐');
    assert.equal(l.meta.bank, 'jie-6a-math-u6u8');
    for (const { type } of parseMake(l.meta.make)) { assert.ok(hasType(type), '沒有這種題型：' + type); used.add(type); }
    for (let s = 1; s <= 20; s++) {
      const m = materialize(l, { seed: s, cfg: c2 });
      assert.ok(m.questions.length >= 7, l.meta.id + ' 至少 7 題');
      assert.ok(m.questions.every((q) => !checkQuestion(q)), l.meta.id + ' 題目都合格');
      const texts = m.questions.map((q) => q.text);
      assert.equal(new Set(texts).size, texts.length, l.meta.id + ' 同一關不重複');
      if (s === 1) {
        assert.ok(m.cards.length >= 9, l.meta.id + ' 重點卡至少 9 張');
        assert.ok(m.cards.every((c) => c.front && c.answer && c.tip), l.meta.id + ' 重點卡要有題目、答案、小提醒');
      }
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(MATH_G6_FINAL_TYPES).sort(), '17 種題型都有關卡在用');
});

test('比例尺「1：( )」：寫 50000 或 1:50000 都對，數字錯就不對（2026-12-29）', () => {
  const seen = {};
  for (let s = 1; s <= 400; s++) for (const type of ['g6-scale-calc', 'g6-scale-form']) {
    const q = generateQuestion(type, createRng(s), { ...cfg });
    if (q.type !== '填答' || !/1：\(　\)/.test(q.text)) continue;
    const n = q.answers[0];
    seen[type] = (seen[type] || 0) + 1;
    for (const good of [n, '1:' + n, '1：' + n, '1 : ' + n]) assert.ok(isCorrect(q, good), good + ' 要算對：' + q.text);
    for (const bad of [n + '0', '1:' + n + '0', '1/' + n, n + ':1']) assert.ok(!isCorrect(q, bad), bad + ' 不能算對：' + q.text);
  }
  assert.ok(seen['g6-scale-calc'] > 20 && seen['g6-scale-form'] > 20, '兩種題型都有試到');
});

const exam = JSON.parse(await readFile(root + 'config/exam.json', 'utf8'));
test('期末考範圍：10 關的代號開頭都在 exam.json 姐姐數學裡', () => {
  const pre = exam.kids.姐姐.數學.levels;
  for (const id of IDS) assert.ok(pre.some((p) => id.startsWith(p)), id + ' 要在期末考範圍');
});

test('搶答賽和綜合練習：每個單元都有可以搶答的選擇題、綜合練習 20 題都合格', () => {
  const c2 = { ...cfg, banks };
  for (const u of ['扇形周長', '放大、縮小和比例尺', '怎樣解題']) {
    const ls = lv.filter((l) => l.meta.unit === u);
    assert.ok(ls.length >= 3, u + ' 至少 3 關');
    const ok = ls.some((l) => materialize(l, { seed: 4, cfg: c2 }).questions.some((q) => q.type === '選擇' && !q.noRace));
    assert.ok(ok, u + ' 要有題目進搶答賽');
  }
  const units = [...new Set(lv.map((l) => l.meta.unit))].map((u) => ({ unit: u, levels: lv.filter((l) => l.meta.unit === u) }));
  const mix = mixLevel(units, { count: 20, seed: 5, cfg: c2, meta: { id: 'mix' } });
  assert.equal(mix.questions.length, 20);
  assert.ok(mix.questions.every((q) => !checkQuestion(q)), '綜合練習的題目都合格');
});

console.log(`六上數學第 6～8 單元：通過 ${passed} 項（每種題型 ${N} 題，共 ${Object.keys(MATH_G6_FINAL_TYPES).length} 種）` + (process.exitCode ? '（有失敗）' : ''));
